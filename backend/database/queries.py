from datetime import datetime, timezone
import json
from typing import Any

from .database import get_connection
from models import feed


def parse_published_ts(published: str | None) -> int | None:
    """Convert an ISO-8601 timestamp string into a UTC Unix epoch integer."""
    if not published:
        return None
    try:
        dt = datetime.fromisoformat(published.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.timestamp())
    except ValueError:
        return None


def _read_field(item: Any, name: str, default: Any = None) -> Any:
    if isinstance(item, dict):
        return item.get(name, default)
    return getattr(item, name, default)


def insert_multiple_articles(articles):
    conn = get_connection()
    cursor = conn.cursor()

    for article in articles:
        published = _read_field(article, "published")
        published_ts = _read_field(article, "published_ts")
        if published_ts is None:
            published_ts = parse_published_ts(published)

        country = _read_field(article, "country")
        country_json = json.dumps(country) if isinstance(country, list) or country is None else country

        tags = _read_field(article, "tags")
        tags_json = json.dumps(tags) if isinstance(tags, list) else tags

        cursor.execute(
            """
            INSERT OR IGNORE INTO articles
            (title, summary, link, source, published, published_ts, category, country, importance, tags, full_text, content_tier, cluster_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                _read_field(article, "title", ""),
                _read_field(article, "summary", ""),
                _read_field(article, "link", ""),
                _read_field(article, "source", ""),
                published,
                published_ts,
                _read_field(article, "category", ""),
                country_json,
                _read_field(article, "importance", 0),
                tags_json,
                _read_field(article, "full_text"),
                _read_field(article, "content_tier", "rss_summary"),
                _read_field(article, "cluster_id"),
            ),
        )

    conn.commit()
    conn.close()

    return "Articles inserted successfully"


def insert_article(article: feed):
    insert_multiple_articles([article])
    return "Article inserted successfully"


def update_article_full_text(
    link: str,
    full_text: str,
    content_tier: str = "full_article",
) -> None:
    conn = get_connection()
    conn.execute(
        """
        UPDATE articles
        SET full_text = ?, content_tier = ?
        WHERE link = ?
        """,
        (full_text, content_tier, link),
    )
    conn.commit()
    conn.close()


def _row_to_feed_dict(row) -> dict:
    data = dict(row)
    data.pop("id", None)

    country = data.get("country")
    if isinstance(country, str):
        data["country"] = json.loads(country) if country else None

    return feed(**data).model_dump()


def get_multiple_articles():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM articles where datetime(published) >= datetime('now', '-1 day')")

    articles = [_row_to_feed_dict(row) for row in cursor.fetchall()]

    conn.close()

    return articles


def get_article(link: str):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM articles WHERE link = ?", (link,))
    article = cursor.fetchone()

    conn.close()

    return article


def get_links():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT link FROM articles where datetime(published) >= datetime('now', '-1 day')")

    links = {row[0] for row in cursor.fetchall()}

    conn.close()

    return links


def get_recent_articles_for_sync(limit: int = 500) -> list[dict]:
    """Fetch articles from SQLite for backfilling into Qdrant if needed."""
    conn = get_connection()
    rows = conn.execute(
        """
        SELECT title, summary, link, source, published, published_ts,
               category, country, importance, tags, full_text, content_tier, cluster_id
        FROM articles
        ORDER BY COALESCE(published_ts, 0) DESC, id DESC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


def insert_videos(videos_data: list[dict]) -> None:
    if not videos_data:
        return
    conn = get_connection()
    cursor = conn.cursor()
    for v in videos_data:
        published = v.get("published")
        published_ts = v.get("published_ts")
        if published_ts is None:
            published_ts = parse_published_ts(published)
        cursor.execute(
            """
            INSERT OR IGNORE INTO videos
            (id, title, link, source, published, published_ts, summary, transcript)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                v.get("id"),
                v.get("title", ""),
                v.get("link", ""),
                v.get("source", ""),
                published,
                published_ts,
                v.get("summary", ""),
                v.get("transcript"),
            ),
        )
    conn.commit()
    conn.close()


def get_videos_missing_transcript(video_ids: list[str]) -> list[dict]:
    if not video_ids:
        return []
    placeholders = ",".join("?" for _ in video_ids)
    conn = get_connection()
    rows = conn.execute(
        f"""
        SELECT id, title, link, source, published, published_ts, summary
        FROM videos
        WHERE id IN ({placeholders}) AND (transcript IS NULL OR transcript = '')
        """,
        video_ids,
    ).fetchall()
    conn.close()
    return [dict(row) for row in rows]


def update_video_transcript(video_id: str, transcript: str) -> None:
    conn = get_connection()
    conn.execute(
        "UPDATE videos SET transcript = ? WHERE id = ?",
        (transcript, video_id),
    )
    conn.commit()
    conn.close()
