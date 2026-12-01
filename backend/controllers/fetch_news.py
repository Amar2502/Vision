import asyncio
from datetime import date, datetime, timedelta, timezone
import html
import json
import os
import re
import time
import uuid

from bs4 import BeautifulSoup
import feedparser  # type: ignore
import httpx
from qdrant_client.models import PointStruct
import trafilatura  # type: ignore

from ai.config import INGESTION_BATCH_SIZE, get_chat_llm
from ai.embeddings import aembed_texts, cosine_similarity
from database.queries import (
    get_links,
    get_multiple_articles,
    get_recent_articles_for_sync,
    insert_multiple_articles,
    parse_published_ts,
    update_article_full_text,
)
from database.vector_store import (
    COLLECTION_NAME,
    get_qdrant_client,
    point_id_for_link,
    query_intel_points,
    upsert_intel_points,
)
from ingestion_source.news import NEWS_URLS
from models import feed
from utils.country_list import extract_countries_fast
from utils.get_countries import get_countries_batch
from utils.get_importance import get_importance

CLUSTER_SIMILARITY_THRESHOLD = 0.82
CLUSTER_LOOKBACK_SECONDS = 48 * 3600
_BACKGROUND_TASKS: set[asyncio.Task] = set()
_TIER3_SEMAPHORE = asyncio.Semaphore(4)


def _track_background_task(coro) -> asyncio.Task:
    task = asyncio.create_task(coro)
    _BACKGROUND_TASKS.add(task)
    task.add_done_callback(_BACKGROUND_TASKS.discard)
    return task


def _clean_html(raw_text: str) -> str:
    if not raw_text:
        return ""
    unescaped = html.unescape(raw_text)
    plain = BeautifulSoup(unescaped, "html.parser").get_text(" ", strip=True)
    return re.sub(r"\s+", " ", plain).strip()


def _extract_rss_body_and_tags(entry) -> tuple[str, str, list[str], str | None, str]:
    """Tier 1 extraction: pull summary, content:encoded, and tags from RSS XML."""
    summary_raw = entry.get("summary", "") or ""
    summary_clean = _clean_html(summary_raw)

    content_blocks = entry.get("content") or []
    content_parts = [
        b.get("value", "")
        for b in content_blocks
        if isinstance(b, dict) and b.get("value")
    ]
    content_clean = _clean_html(" ".join(content_parts)) if content_parts else ""

    tags = list(
        dict.fromkeys(
            t.get("term", "").strip()
            for t in (entry.get("tags") or [])
            if isinstance(t, dict) and (t.get("term") or "").strip()
        )
    )

    rich_body = content_clean if len(content_clean) > len(summary_clean) else summary_clean
    if content_clean and len(content_clean) > len(summary_clean) or len(rich_body) >= 600:
        full_text: str | None = rich_body
        content_tier = "rss_rich"
    else:
        full_text = None
        content_tier = "rss_summary"

    return summary_raw, rich_body, tags, full_text, content_tier


def _build_article_payload(record: dict) -> dict:
    countries = record.get("country") or []
    category = record.get("category") or ""
    return {
        "doc_type": "article",
        "link": record["link"],
        "title": record["title"],
        "source": record.get("source", ""),
        "category": category,
        "category_lower": category.lower(),
        "country": countries,
        "country_lower": [c.lower() for c in countries],
        "importance": record.get("importance", 0),
        "published": record.get("published", ""),
        "published_ts": record.get("published_ts") or 0,
        "cluster_id": record.get("cluster_id"),
        "content_tier": record.get("content_tier", "rss_summary"),
        "tags": record.get("tags") or [],
    }


def _assign_clusters_and_upsert(
    records: list[dict],
    vectors: list[list[float]],
) -> None:
    """Assign cluster_id via Qdrant + intra-batch cosine similarity and upsert points."""
    if not records or not vectors:
        return

    lookback_ts = int(time.time()) - CLUSTER_LOOKBACK_SECONDS
    local_clusters: list[tuple[list[float], str]] = []
    points: list[PointStruct] = []

    for record, vec in zip(records, vectors):
        cluster_id: str | None = None

        # 1. Check earlier items in this batch first
        best_local_score = 0.0
        for prev_vec, prev_cid in local_clusters:
            score = cosine_similarity(vec, prev_vec)
            if score >= CLUSTER_SIMILARITY_THRESHOLD and score > best_local_score:
                best_local_score = score
                cluster_id = prev_cid

        # 2. Check recent 48h articles already stored in Qdrant
        if cluster_id is None:
            try:
                hits = query_intel_points(
                    query_vector=vec,
                    limit=3,
                    doc_type="article",
                    since_ts=lookback_ts,
                )
                if hits and hits[0].score >= CLUSTER_SIMILARITY_THRESHOLD:
                    payload = hits[0].payload or {}
                    cluster_id = payload.get("cluster_id")
            except Exception:
                cluster_id = None

        if not cluster_id:
            cluster_id = uuid.uuid4().hex[:12]

        record["cluster_id"] = cluster_id
        local_clusters.append((vec, cluster_id))

        points.append(
            PointStruct(
                id=point_id_for_link(record["link"]),
                vector=vec,
                payload=_build_article_payload(record),
            )
        )

    upsert_intel_points(points)


async def _enrich_articles_background(
    candidates: list[dict],
    vector_lock: asyncio.Lock,
) -> None:
    """Tier 3 best-effort Trafilatura enrichment for high-importance summary-only items."""
    if not candidates:
        return

    async def _enrich_one(record: dict) -> None:
        link = record["link"]
        async with _TIER3_SEMAPHORE:
            try:
                downloaded = await asyncio.wait_for(
                    asyncio.to_thread(trafilatura.fetch_url, link),
                    timeout=12.0,
                )
                if not downloaded:
                    return
                extracted = await asyncio.to_thread(trafilatura.extract, downloaded)
                if not extracted:
                    return
                cleaned = re.sub(r"\s+", " ", extracted).strip()
                if len(cleaned) <= max(200, len(record.get("rich_body") or "")):
                    return

                update_article_full_text(link, cleaned, content_tier="full_article")
                record["full_text"] = cleaned
                record["content_tier"] = "full_article"

                embed_text = f"{record['title']}. {cleaned[:1500]}"
                vecs = await aembed_texts([embed_text])
                if vecs:
                    async with vector_lock:
                        upsert_intel_points(
                            [
                                PointStruct(
                                    id=point_id_for_link(link),
                                    vector=vecs[0],
                                    payload=_build_article_payload(record),
                                )
                            ]
                        )
            except Exception:
                # 403s, paywalls, timeouts, or shutdown: gracefully keep Tier 1 metadata
                return

    await asyncio.gather(*(_enrich_one(item) for item in candidates), return_exceptions=True)


async def sync_missing_articles_to_qdrant(limit: int = 300) -> int:
    """Backfill any existing SQLite articles not yet stored in Qdrant."""
    rows = get_recent_articles_for_sync(limit=limit)
    if not rows:
        return 0

    client = get_qdrant_client()
    id_to_row = {point_id_for_link(r["link"]): r for r in rows if r.get("link")}
    if not id_to_row:
        return 0

    try:
        existing_pts = client.retrieve(
            collection_name=COLLECTION_NAME,
            ids=list(id_to_row.keys()),
            with_payload=False,
            with_vectors=False,
        )
        existing_ids = {str(p.id) for p in existing_pts}
    except Exception:
        existing_ids = set()

    missing = [row for pid, row in id_to_row.items() if pid not in existing_ids]
    if not missing:
        return 0

    records: list[dict] = []
    texts: list[str] = []
    for row in missing:
        raw_country = row.get("country")
        if isinstance(raw_country, str):
            try:
                countries = json.loads(raw_country) if raw_country else []
            except json.JSONDecodeError:
                countries = []
        else:
            countries = raw_country or []

        raw_tags = row.get("tags")
        if isinstance(raw_tags, str):
            try:
                tags = json.loads(raw_tags) if raw_tags else []
            except json.JSONDecodeError:
                tags = []
        else:
            tags = raw_tags or []

        body = _clean_html(row.get("full_text") or row.get("summary") or "")
        record = {
            **row,
            "country": countries,
            "tags": tags,
            "published_ts": row.get("published_ts")
            or parse_published_ts(row.get("published")),
        }
        records.append(record)
        texts.append(f"{row['title']}. {body[:1200]}")

    vectors = await aembed_texts(texts)
    _assign_clusters_and_upsert(records, vectors)
    return len(records)


async def fetch_single_news(
    news_urls,
    client,
    seen_titles,
    seen_links,
    llm,
    lock: asyncio.Lock,
    llm_semaphore: asyncio.Semaphore,
    vector_lock: asyncio.Lock,
):
    print(f"Fetching feeds for {news_urls['category']}")

    source = news_urls["source"]
    url = news_urls["url"]

    new_feeds: list[feed] = []
    db_records: list[dict] = []
    unresolved: list[dict] = []

    try:
        response = await client.get(url, timeout=20)
        response.raise_for_status()
    except Exception as e:
        print(f"Error fetching feed {url}: {e}")
        return {
            "source": source,
            "feeds": [],
        }

    parsed_feed = feedparser.parse(response.text)

    for entry in parsed_feed.entries:
        link = entry.get("link", "")
        if not link:
            continue

        # Prevent duplicate processing across all running tasks
        async with lock:
            if link in seen_links:
                continue
            seen_links.add(link)

        title = entry.get("title", "")

        async with lock:
            if title in seen_titles:
                continue
            seen_titles.add(title)

        if not entry.get("published_parsed"):
            continue

        published_dt = datetime(*entry.published_parsed[:6], tzinfo=timezone.utc)
        if published_dt.date() < date.today() - timedelta(days=1):
            continue

        published_str = published_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        published_ts = int(published_dt.timestamp())

        summary_raw, rich_body, tags, full_text, content_tier = _extract_rss_body_and_tags(entry)

        # Fast offline country/capital/city/demonym extraction over title + richest RSS body
        countries = extract_countries_fast(f"{title} {rich_body}")
        importance = get_importance(title, rich_body)

        article_idx = len(new_feeds)
        article = feed(
            source=source,
            title=title,
            summary=summary_raw,
            link=link,
            published=published_str,
            category=news_urls["category"],
            country=countries,
            importance=importance,
        )
        new_feeds.append(article)
        db_records.append(
            {
                "source": source,
                "title": title,
                "summary": summary_raw,
                "rich_body": rich_body,
                "link": link,
                "published": published_str,
                "published_ts": published_ts,
                "category": news_urls["category"],
                "country": countries,
                "importance": importance,
                "tags": tags,
                "full_text": full_text,
                "content_tier": content_tier,
                "cluster_id": None,
            }
        )

        if not countries:
            unresolved.append(
                {
                    "idx": article_idx,
                    "title": title,
                    "summary": rich_body,
                }
            )

    # Batch remaining unresolved articles into serialized Groq requests (same model)
    if unresolved and llm is not None:
        for start in range(0, len(unresolved), INGESTION_BATCH_SIZE):
            batch = unresolved[start : start + INGESTION_BATCH_SIZE]
            try:
                async with llm_semaphore:
                    batch_results = await asyncio.wait_for(
                        get_countries_batch(batch, llm),
                        timeout=15.0,
                    )
                for idx, enriched in batch_results.items():
                    if 0 <= idx < len(new_feeds):
                        if enriched.countries:
                            new_feeds[idx].country = enriched.countries
                            db_records[idx]["country"] = enriched.countries
                        if enriched.importance:
                            new_imp = max(new_feeds[idx].importance, enriched.importance)
                            new_feeds[idx].importance = new_imp
                            db_records[idx]["importance"] = new_imp
            except Exception:
                # Silently fall back to heuristic importance without stalling the feed
                pass

    # Batch-embed, cluster against Qdrant, and persist to SQLite + Qdrant
    if db_records:
        embed_inputs = [
            f"{rec['title']}. {(rec['rich_body'] or '')[:1200]}"
            for rec in db_records
        ]
        try:
            vectors = await aembed_texts(embed_inputs)
            async with vector_lock:
                _assign_clusters_and_upsert(db_records, vectors)
        except Exception as e:
            print(f"Embedding/Qdrant sync warning for {source}: {e}")

        async with lock:
            insert_multiple_articles(db_records)

        # Tier 3 non-blocking background Trafilatura enrichment for high-priority summaries
        tier3_candidates = [
            rec
            for rec in db_records
            if rec["content_tier"] == "rss_summary" and (rec["importance"] or 0) >= 3
        ]
        if tier3_candidates:
            _track_background_task(
                _enrich_articles_background(tier3_candidates, vector_lock)
            )

    return {
        "source": source,
        "feeds": new_feeds,
    }


def _create_ingestion_llm():
    if not os.getenv("GROQ_API_KEY"):
        return None
    try:
        return get_chat_llm(temperature=0.0, timeout=15.0)
    except Exception:
        return None


async def fetch_news():
    """
    Stream format:

    First message:
    {
        "type": "cached",
        "feeds": [...]
    }

    Then:
    {
        "type": "new",
        "source": "...",
        "feeds": [...]
    }
    """

    # Phase 1: immediately stream cached articles
    cached_articles = get_multiple_articles()

    yield (
        json.dumps(
            {
                "type": "cached",
                "feeds": cached_articles,
            },
            default=str,
        )
        + "\n"
    )

    # Existing DB links
    seen_links = set(get_links())
    seen_titles: set[str] = set()

    llm = _create_ingestion_llm()

    lock = asyncio.Lock()
    llm_semaphore = asyncio.Semaphore(1)
    vector_lock = asyncio.Lock()

    # Backfill any pre-existing SQLite articles into Qdrant without blocking feeds
    async def _backfill():
        try:
            async with vector_lock:
                await sync_missing_articles_to_qdrant(limit=300)
        except Exception:
            pass

    _track_background_task(_backfill())

    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/136.0 Safari/537.36"
        )
    }

    async with httpx.AsyncClient(headers=headers) as client:
        tasks = [
            asyncio.create_task(
                fetch_single_news(
                    news_url,
                    client,
                    seen_titles,
                    seen_links,
                    llm,
                    lock,
                    llm_semaphore,
                    vector_lock,
                )
            )
            for news_url in NEWS_URLS
        ]

        for task in asyncio.as_completed(tasks):
            result = await task

            if not result["feeds"]:
                continue

            yield (
                json.dumps(
                    {
                        "type": "new",
                        "source": result["source"],
                        "feeds": [
                            article.model_dump()
                            for article in result["feeds"]
                        ],
                    },
                    default=str,
                )
                + "\n"
            )
