import asyncio
from datetime import datetime, timedelta, timezone
import json
import os

import arxiv as arxiv_client  # type: ignore
from exa_py import Exa  # type: ignore
import httpx
from langchain_core.tools import tool
import trafilatura  # type: ignore

from .config import MAX_RETRIEVAL_RESULTS
from database.database import get_connection
from database.hybrid_search import ahybrid_search_articles, ahybrid_search_videos

from langchain_community.tools import WikipediaQueryRun, YahooFinanceNewsTool
from langchain_community.utilities import WikipediaAPIWrapper

EXA_API_KEY = os.getenv("EXA_AI_API_KEY") or os.getenv("EXA_API_KEY")
MAX_NEWS_RESULTS = MAX_RETRIEVAL_RESULTS

wiki = WikipediaQueryRun(api_wrapper=WikipediaAPIWrapper())
yahoo_finance_news = YahooFinanceNewsTool()


@tool("arxiv")
async def arxiv(query: str) -> str:
    """
    Search arXiv for recent scientific and AI research papers.
    """
    def _search_arxiv():
        client = arxiv_client.Client()
        search = arxiv_client.Search(query=query, max_results=3)
        return [
            {
                "title": r.title,
                "published": r.published.strftime("%Y-%m-%d") if r.published else "",
                "authors": [a.name for a in (r.authors or [])[:3]],
                "url": r.entry_id,
                "summary": (r.summary or "").replace("\n", " ")[:350],
            }
            for r in client.results(search)
        ]

    try:
        papers = await asyncio.wait_for(asyncio.to_thread(_search_arxiv), timeout=12.0)
        return json.dumps(papers, default=str)
    except Exception as exc:
        return json.dumps([{"error": f"arXiv search failed: {exc}"}])


def _row_to_article(row) -> dict:
    data = dict(row)
    data.pop("id", None)

    country = data.get("country")
    if isinstance(country, str):
        try:
            data["country"] = json.loads(country)
        except json.JSONDecodeError:
            pass

    return data


def _fetch_articles(where_clause: str, params: tuple) -> str:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        f"""
        SELECT title, summary, link, source, published, category, country, importance
        FROM articles
        WHERE {where_clause}
          AND datetime(published) >= datetime('now', '-1 day')
        ORDER BY importance DESC, published DESC
        LIMIT ?
        """,
        (*params, MAX_NEWS_RESULTS),
    )
    rows = cursor.fetchall()
    conn.close()

    return json.dumps([_row_to_article(row) for row in rows], default=str)


@tool
def get_date_and_time() -> str:
    """
    Get the current date and time.
    """
    return json.dumps({"date": str(datetime.now().date()), "time": str(datetime.now().time())})


@tool
async def search_web(query: str) -> str:
    """
    Search the web for live or external information.
    """
    if not EXA_API_KEY:
        return json.dumps([{"error": "EXA_AI_API_KEY is not configured"}])

    def _run_exa():
        exa = Exa(EXA_API_KEY)
        return exa.search(
            query,
            num_results=5,
            type="auto",
            contents={"highlights": {"max_characters": 400}},
        )

    try:
        response = await asyncio.wait_for(asyncio.to_thread(_run_exa), timeout=10.0)
    except Exception as exc:
        return json.dumps([{"error": f"Web search unavailable: {exc}"}])

    compact_results = []
    for item in getattr(response, "results", []) or []:
        highlights = getattr(item, "highlights", None) or []
        compact_results.append({
            "title": getattr(item, "title", "") or "",
            "url": getattr(item, "url", "") or "",
            "published_date": getattr(item, "published_date", "") or "",
            "highlights": [str(h)[:400] for h in highlights[:2]],
        })
    return json.dumps(compact_results, default=str)


@tool
def get_latest_news_for_country(country: str) -> str:
    """
    Get the latest last 24 hours news for a specific country.
    """
    return _fetch_articles("country LIKE ?", (f"%{country}%",))


@tool
def get_latest_news_for_category(category: str) -> str:
    """
    Get the latest last 24 hours news for a specific category.
    """
    return _fetch_articles("category LIKE ?", (f"%{category}%",))


@tool
def get_latest_news_for_source(source: str) -> str:
    """
    Get the latest last 24 hours news for a specific source.
    """
    return _fetch_articles("source LIKE ?", (f"%{source}%",))


@tool
def get_latest_news_for_importance(importance: int) -> str:
    """
    Get the latest last 24 hours news for a specific importance.
    """
    return _fetch_articles("importance = ?", (importance,))


@tool
def get_latest_news() -> str:
    """
    Get the latest last 24 hours news.
    """
    return _fetch_articles("1 = 1", ())


@tool
async def search_intelligence(
    query: str,
    country: str = "",
    category: str = "",
    min_importance: int = 0,
    days: int = 1,
) -> str:
    """
    Hybrid semantic + keyword (Qdrant + SQLite FTS5 BM25) search over Vision's news archive.
    Use days=1 for last 24h news, days=7 or 30 for recent history, or days=0 for all history.
    Supports optional country, category, and min_importance filters.
    """
    results = await ahybrid_search_articles(
        query=query,
        country=country or None,
        category=category or None,
        min_importance=min_importance if min_importance > 0 else None,
        days=days if days > 0 else None,
        top_k=min(5, MAX_NEWS_RESULTS),
    )
    compact = [
        {
            "title": r["title"],
            "link": r["link"],
            "source": r["source"],
            "published": r["published"],
            "country": r["country"],
            "corroborating_sources": r["corroborating_sources"],
            "content_tier": r["content_tier"],
            "snippet": r["snippet"][:500],
        }
        for r in results
    ]
    return json.dumps(compact, default=str)


@tool
async def search_video_briefings(query: str, days: int = 7) -> str:
    """
    Hybrid semantic + keyword search across YouTube news briefing videos and transcripts.
    Set days=0 to search all stored video transcripts.
    """
    results = await ahybrid_search_videos(
        query=query,
        days=days if days > 0 else None,
        top_k=3,
    )
    compact = [
        {
            "title": r["title"],
            "link": r["link"],
            "source": r["source"],
            "published": r["published"],
            "snippet": r["snippet"][:350],
        }
        for r in results
    ]
    return json.dumps(compact, default=str)


@tool
def get_earthquakes(min_magnitude: float = 2.5, country_or_place: str = "") -> str:
    """
    Get real-time earthquake and seismic hazard telemetry from the USGS seismic network within the last 24 hours.
    Filter optionally by minimum magnitude (e.g., 4.0 or 5.5) or country/place name (e.g., 'Japan', 'California', 'Taiwan', 'Indonesia').
    """
    now = datetime.now(timezone.utc)
    params = {
        "format": "geojson",
        "starttime": (now - timedelta(days=1)).isoformat(),
        "endtime": now.isoformat(),
        "minmagnitude": min_magnitude,
    }

    try:
        with httpx.Client(timeout=10) as client:
            response = client.get(
                "https://earthquake.usgs.gov/fdsnws/event/1/query",
                params=params,
            )
            if response.status_code != 200:
                return json.dumps([{"error": f"Failed to fetch USGS earthquake data: HTTP {response.status_code}"}])
            data = response.json()
    except Exception as e:
        return json.dumps([{"error": f"Error fetching earthquake data: {e}"}])

    quakes = []
    place_query = country_or_place.strip().lower()

    for feature in data.get("features", []):
        props = feature.get("properties", {})
        geometry = feature.get("geometry", {})
        mag = props.get("mag")
        place = props.get("place", "") or "Unknown location"
        time_ms = props.get("time")
        coords = geometry.get("coordinates", [])

        if mag is None or mag < min_magnitude:
            continue

        if place_query and place_query not in place.lower():
            continue

        time_str = (
            datetime.fromtimestamp(time_ms / 1000).strftime("%Y-%m-%d %H:%M:%S UTC")
            if time_ms
            else "Unknown time"
        )

        quakes.append({
            "magnitude": round(float(mag), 1),
            "place": place,
            "time": time_str,
            "coordinates": coords[:2] if len(coords) >= 2 else coords,
            "felt_reports": props.get("felt"),
            "tsunami_alert": bool(props.get("tsunami")),
        })

    quakes.sort(key=lambda x: x["magnitude"], reverse=True)
    return json.dumps(quakes[:12], default=str)


@tool
def read_article_url(url: str) -> str:
    """
    Fetch and extract the full readable text content of a news article or webpage URL using Trafilatura.
    Use this to read, browse, and quote the actual body of an article when a headline or summary is not enough.
    """
    try:
        downloaded = trafilatura.fetch_url(url)
        if not downloaded:
            return f"Error: Could not download webpage content from {url}."

        text = trafilatura.extract(downloaded)
        if not text:
            return f"Error: Could not extract readable article text from {url}."

        max_chars = 3500
        if len(text) > max_chars:
            return f"{text[:max_chars]}\n\n[Content truncated. Showing first {max_chars} characters...]"
        return text
    except Exception as e:
        return f"Error reading article from {url}: {e}"
