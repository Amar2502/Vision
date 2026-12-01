from __future__ import annotations

import asyncio
import json
import re
import time
from typing import Any, Optional

from bs4 import BeautifulSoup

from ai.embeddings import embed_query
from .database import get_connection
from .vector_store import query_intel_points

RRF_K = 60

_STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from",
    "has", "have", "how", "in", "is", "it", "of", "on", "or", "that",
    "the", "this", "to", "was", "were", "what", "when", "where", "which",
    "who", "why", "will", "with", "about", "into", "over", "after",
    "recent", "latest", "news", "today", "tell", "me", "give", "show",
}

_TOKEN_RE = re.compile(r"[A-Za-z0-9]+")


def _clean_snippet(raw_text: str | None, max_chars: int = 600) -> str:
    if not raw_text:
        return ""
    plain = BeautifulSoup(raw_text, "html.parser").get_text(" ", strip=True)
    compact = re.sub(r"\s+", " ", plain).strip()
    if len(compact) <= max_chars:
        return compact
    return compact[:max_chars].rstrip() + "..."


def _build_fts_query(query: str) -> Optional[str]:
    """Sanitize a natural-language query into a safe FTS5 OR expression."""
    tokens = _TOKEN_RE.findall(query or "")
    if not tokens:
        return None

    filtered = [t for t in tokens if t.lower() not in _STOPWORDS and len(t) > 1]
    terms = filtered if filtered else tokens

    # Deduplicate preserving order while avoiding FTS5 syntax errors on reserved words
    unique_terms = list(dict.fromkeys(terms))[:12]
    return " OR ".join(f'"{term}"' for term in unique_terms)


def _bm25_search_articles(
    query: str,
    since_ts: Optional[int],
    country: Optional[str],
    category: Optional[str],
    min_importance: Optional[int],
    limit: int,
) -> list[dict[str, Any]]:
    fts_query = _build_fts_query(query)
    if not fts_query:
        return []

    where_clauses = ["articles_fts MATCH ?"]
    params: list[Any] = [fts_query]

    if since_ts is not None:
        where_clauses.append("COALESCE(a.published_ts, 0) >= ?")
        params.append(since_ts)
    if country and country.strip():
        where_clauses.append("LOWER(COALESCE(a.country, '')) LIKE ?")
        params.append(f"%{country.strip().lower()}%")
    if category and category.strip():
        where_clauses.append("LOWER(COALESCE(a.category, '')) LIKE ?")
        params.append(f"%{category.strip().lower()}%")
    if min_importance is not None and min_importance > 0:
        where_clauses.append("COALESCE(a.importance, 0) >= ?")
        params.append(int(min_importance))

    where_sql = " AND ".join(where_clauses)
    params.append(limit)

    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT a.title, a.summary, a.link, a.source, a.published, a.published_ts,
                   a.category, a.country, a.importance, a.tags, a.full_text,
                   a.content_tier, a.cluster_id,
                   bm25(articles_fts) AS bm25_score
            FROM articles_fts
            JOIN articles a ON a.id = articles_fts.rowid
            WHERE {where_sql}
            ORDER BY bm25(articles_fts) ASC, COALESCE(a.importance, 0) DESC
            LIMIT ?
            """,
            params,
        ).fetchall()
        return [dict(row) for row in rows]
    except Exception:
        return []
    finally:
        conn.close()


def _fetch_articles_by_links(links: list[str]) -> dict[str, dict[str, Any]]:
    if not links:
        return {}
    placeholders = ",".join("?" for _ in links)
    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT title, summary, link, source, published, published_ts,
                   category, country, importance, tags, full_text,
                   content_tier, cluster_id
            FROM articles
            WHERE link IN ({placeholders})
            """,
            links,
        ).fetchall()
        return {row["link"]: dict(row) for row in rows}
    finally:
        conn.close()


def _fetch_corroborating_sources(cluster_ids: list[str]) -> dict[str, list[str]]:
    if not cluster_ids:
        return {}
    placeholders = ",".join("?" for _ in cluster_ids)
    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT cluster_id, source
            FROM articles
            WHERE cluster_id IN ({placeholders})
              AND source IS NOT NULL AND source != ''
            """,
            cluster_ids,
        ).fetchall()
    finally:
        conn.close()

    grouped: dict[str, list[str]] = {}
    for row in rows:
        cid = row["cluster_id"]
        src = row["source"]
        sources = grouped.setdefault(cid, [])
        if src not in sources:
            sources.append(src)
    return grouped


def _parse_json_list(raw_val: Any) -> list[str]:
    if isinstance(raw_val, list):
        return [str(x) for x in raw_val if x]
    if isinstance(raw_val, str) and raw_val.strip():
        try:
            parsed = json.loads(raw_val)
            if isinstance(parsed, list):
                return [str(x) for x in parsed if x]
        except json.JSONDecodeError:
            pass
    return []


def hybrid_search_articles(
    query: str,
    country: Optional[str] = None,
    category: Optional[str] = None,
    min_importance: Optional[int] = None,
    days: Optional[int] = 1,
    top_k: int = 8,
) -> list[dict[str, Any]]:
    """
    Hybrid search over news articles combining SQLite FTS5 (BM25) + Qdrant (Dense HNSW),
    fused via Reciprocal Rank Fusion (RRF) and deduplicated by event cluster_id.
    Pass days=None to search full historical memory across all stored articles.
    """
    if not (query or "").strip():
        return []

    candidate_limit = max(25, top_k * 4)
    since_ts = int(time.time()) - (days * 86400) if days is not None and days > 0 else None

    # 1. Sparse BM25 retrieval (SQLite FTS5)
    bm25_rows = _bm25_search_articles(
        query=query,
        since_ts=since_ts,
        country=country,
        category=category,
        min_importance=min_importance,
        limit=candidate_limit,
    )

    # 2. Dense HNSW retrieval (Qdrant)
    dense_hits = []
    try:
        qvec = embed_query(query)
        dense_hits = query_intel_points(
            query_vector=qvec,
            limit=candidate_limit,
            doc_type="article",
            since_ts=since_ts,
            country=country,
            category=category,
            min_importance=min_importance,
        )
    except Exception:
        dense_hits = []

    # Hydrate full SQLite fields (summary, full_text) for Qdrant hits
    dense_links = [
        (pt.payload or {}).get("link")
        for pt in dense_hits
        if (pt.payload or {}).get("link")
    ]
    bm25_by_link = {row["link"]: row for row in bm25_rows}
    missing_links = [lnk for lnk in dense_links if lnk not in bm25_by_link]
    hydrated = _fetch_articles_by_links(missing_links)

    # 3. Reciprocal Rank Fusion (RRF)
    fused: dict[str, dict[str, Any]] = {}

    for rank, row in enumerate(bm25_rows, start=1):
        link = row["link"]
        entry = fused.setdefault(link, {"record": row, "rrf": 0.0})
        entry["rrf"] += 1.0 / (RRF_K + rank)
        entry["bm25_rank"] = rank

    for rank, pt in enumerate(dense_hits, start=1):
        payload = pt.payload or {}
        link = payload.get("link")
        if not link:
            continue
        record = bm25_by_link.get(link) or hydrated.get(link) or payload
        # Prefer cluster_id from Qdrant payload if SQLite legacy row lacks it
        if not record.get("cluster_id") and payload.get("cluster_id"):
            record = {**record, "cluster_id": payload.get("cluster_id")}

        entry = fused.setdefault(link, {"record": record, "rrf": 0.0})
        entry["rrf"] += 1.0 / (RRF_K + rank)
        entry["dense_rank"] = rank
        entry["dense_score"] = round(float(pt.score), 4)

    ranked = sorted(
        fused.values(),
        key=lambda item: (
            item["rrf"],
            item["record"].get("importance") or 0,
            item["record"].get("published_ts") or 0,
        ),
        reverse=True,
    )

    # 4. Cluster deduplication + corroborating sources enrichment
    cluster_ids = list(
        dict.fromkeys(
            item["record"].get("cluster_id")
            for item in ranked
            if item["record"].get("cluster_id")
        )
    )
    corroborating_map = _fetch_corroborating_sources(cluster_ids)

    seen_clusters: set[str] = set()
    results: list[dict[str, Any]] = []

    for item in ranked:
        rec = item["record"]
        dedup_key = rec.get("cluster_id") or rec["link"]
        if dedup_key in seen_clusters:
            continue
        seen_clusters.add(dedup_key)

        cid = rec.get("cluster_id")
        corroborating = list(corroborating_map.get(cid, [])) if cid else []
        primary_source = rec.get("source") or ""
        if primary_source and primary_source not in corroborating:
            corroborating.insert(0, primary_source)

        body_text = rec.get("full_text") or rec.get("summary") or ""
        results.append(
            {
                "title": rec.get("title", ""),
                "link": rec["link"],
                "source": primary_source,
                "published": rec.get("published", ""),
                "category": rec.get("category", ""),
                "country": _parse_json_list(rec.get("country")),
                "importance": rec.get("importance") or 0,
                "content_tier": rec.get("content_tier", "rss_summary"),
                "cluster_id": cid,
                "corroborating_sources": corroborating,
                "snippet": _clean_snippet(body_text, max_chars=600),
                "rrf_score": round(item["rrf"], 5),
                "bm25_rank": item.get("bm25_rank"),
                "dense_rank": item.get("dense_rank"),
                "dense_score": item.get("dense_score"),
            }
        )
        if len(results) >= top_k:
            break

    return results


def _bm25_search_videos(
    query: str,
    since_ts: Optional[int],
    limit: int,
) -> list[dict[str, Any]]:
    fts_query = _build_fts_query(query)
    if not fts_query:
        return []

    where_clauses = ["videos_fts MATCH ?"]
    params: list[Any] = [fts_query]
    if since_ts is not None:
        where_clauses.append("COALESCE(v.published_ts, 0) >= ?")
        params.append(since_ts)

    where_sql = " AND ".join(where_clauses)
    params.append(limit)

    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT v.id, v.title, v.link, v.source, v.published, v.published_ts,
                   v.summary, v.transcript,
                   bm25(videos_fts) AS bm25_score
            FROM videos_fts
            JOIN videos v ON v.rowid = videos_fts.rowid
            WHERE {where_sql}
            ORDER BY bm25(videos_fts) ASC
            LIMIT ?
            """,
            params,
        ).fetchall()
        return [dict(row) for row in rows]
    except Exception:
        return []
    finally:
        conn.close()


def _fetch_videos_by_links(links: list[str]) -> dict[str, dict[str, Any]]:
    if not links:
        return {}
    placeholders = ",".join("?" for _ in links)
    conn = get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT id, title, link, source, published, published_ts, summary, transcript
            FROM videos
            WHERE link IN ({placeholders})
            """,
            links,
        ).fetchall()
        return {row["link"]: dict(row) for row in rows}
    finally:
        conn.close()


def hybrid_search_videos(
    query: str,
    days: Optional[int] = None,
    top_k: int = 4,
) -> list[dict[str, Any]]:
    """Hybrid BM25 + Dense RRF search across YouTube briefing titles, summaries, and transcripts."""
    if not (query or "").strip():
        return []

    candidate_limit = max(15, top_k * 4)
    since_ts = int(time.time()) - (days * 86400) if days is not None and days > 0 else None

    bm25_rows = _bm25_search_videos(query=query, since_ts=since_ts, limit=candidate_limit)

    dense_hits = []
    try:
        qvec = embed_query(query)
        dense_hits = query_intel_points(
            query_vector=qvec,
            limit=candidate_limit,
            doc_type="video",
            since_ts=since_ts,
        )
    except Exception:
        dense_hits = []

    bm25_by_link = {row["link"]: row for row in bm25_rows}
    dense_links = [
        (pt.payload or {}).get("link")
        for pt in dense_hits
        if (pt.payload or {}).get("link")
    ]
    missing_links = [lnk for lnk in dense_links if lnk not in bm25_by_link]
    hydrated = _fetch_videos_by_links(missing_links)

    fused: dict[str, dict[str, Any]] = {}
    for rank, row in enumerate(bm25_rows, start=1):
        link = row["link"]
        entry = fused.setdefault(link, {"record": row, "rrf": 0.0})
        entry["rrf"] += 1.0 / (RRF_K + rank)
        entry["bm25_rank"] = rank

    for rank, pt in enumerate(dense_hits, start=1):
        payload = pt.payload or {}
        link = payload.get("link")
        if not link:
            continue
        record = bm25_by_link.get(link) or hydrated.get(link) or payload
        entry = fused.setdefault(link, {"record": record, "rrf": 0.0})
        entry["rrf"] += 1.0 / (RRF_K + rank)
        entry["dense_rank"] = rank
        entry["dense_score"] = round(float(pt.score), 4)

    ranked = sorted(
        fused.values(),
        key=lambda item: (item["rrf"], item["record"].get("published_ts") or 0),
        reverse=True,
    )

    results: list[dict[str, Any]] = []
    for item in ranked[:top_k]:
        rec = item["record"]
        text = rec.get("transcript") or rec.get("summary") or ""
        results.append(
            {
                "id": rec.get("id") or rec.get("video_id", ""),
                "title": rec.get("title", ""),
                "link": rec["link"],
                "source": rec.get("source", ""),
                "published": rec.get("published", ""),
                "has_transcript": bool(rec.get("transcript")),
                "snippet": _clean_snippet(text, max_chars=700),
                "rrf_score": round(item["rrf"], 5),
                "bm25_rank": item.get("bm25_rank"),
                "dense_rank": item.get("dense_rank"),
            }
        )
    return results


async def ahybrid_search_articles(**kwargs: Any) -> list[dict[str, Any]]:
    """Non-blocking async wrapper around hybrid_search_articles."""
    return await asyncio.to_thread(hybrid_search_articles, **kwargs)


async def ahybrid_search_videos(**kwargs: Any) -> list[dict[str, Any]]:
    """Non-blocking async wrapper around hybrid_search_videos."""
    return await asyncio.to_thread(hybrid_search_videos, **kwargs)
