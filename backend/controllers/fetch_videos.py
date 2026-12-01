import asyncio
import feedparser  # type: ignore
import httpx
from qdrant_client.models import PointStruct
from youtube_transcript_api import YouTubeTranscriptApi  # type: ignore

from ai.embeddings import aembed_texts
from database.queries import (
    get_videos_missing_transcript,
    insert_videos,
    parse_published_ts,
    update_video_transcript,
)
from database.vector_store import point_id_for_link, upsert_intel_points
from ingestion_source.videos import VIDEOS_URLS
from models import video

_TRANSCRIPT_SEMAPHORE = asyncio.Semaphore(3)
_BACKGROUND_TASKS: set[asyncio.Task] = set()


def _track_background_task(coro) -> asyncio.Task:
    task = asyncio.create_task(coro)
    _BACKGROUND_TASKS.add(task)
    task.add_done_callback(_BACKGROUND_TASKS.discard)
    return task


async def _index_video_transcripts_background(video_records: list[dict]) -> None:
    """Fetch missing YouTube transcripts in background, save to SQLite FTS5 & Qdrant."""
    if not video_records:
        return

    ytt_api = YouTubeTranscriptApi()

    async def _process_one(rec: dict) -> None:
        video_id = rec["id"]
        async with _TRANSCRIPT_SEMAPHORE:
            try:
                fetched = await asyncio.wait_for(
                    asyncio.to_thread(ytt_api.fetch, video_id),
                    timeout=15.0,
                )
                transcript = " ".join(s.text for s in fetched).strip() if fetched else ""
                if not transcript:
                    return

                update_video_transcript(video_id, transcript)
                embed_input = f"{rec['title']}. {rec.get('summary') or ''}. {transcript[:1500]}"
                vecs = await aembed_texts([embed_input])
                if not vecs:
                    return

                upsert_intel_points(
                    [
                        PointStruct(
                            id=point_id_for_link(rec["link"]),
                            vector=vecs[0],
                            payload={
                                "doc_type": "video",
                                "video_id": video_id,
                                "link": rec["link"],
                                "title": rec["title"],
                                "source": rec.get("source", ""),
                                "published": rec.get("published", ""),
                                "published_ts": rec.get("published_ts") or 0,
                                "content_tier": "transcript",
                            },
                        )
                    ]
                )
            except Exception:
                # Captions disabled / rate-limited / shutdown: skip silently
                return

    await asyncio.gather(*(_process_one(rec) for rec in video_records), return_exceptions=True)


async def fetch_videos():
    videos: list[video] = []
    db_records: list[dict] = []

    async with httpx.AsyncClient(timeout=15) as client:
        for feed_cfg in VIDEOS_URLS:
            try:
                response = await client.get(feed_cfg["url"])
                if response.status_code != 200:
                    continue
            except Exception:
                continue

            parsed_feed = feedparser.parse(response.text)

            for entry in parsed_feed.entries:
                vid_id = entry.get("yt_videoid")
                link = entry.get("link")
                title = entry.get("title")
                published = entry.get("published")
                summary = entry.get("summary") or ""
                if not vid_id or not link or not title:
                    continue

                item = video(
                    id=vid_id,
                    link=link,
                    title=title,
                    published=published or "",
                    summary=summary,
                    source=feed_cfg["source"],
                )
                videos.append(item)
                db_records.append(
                    {
                        "id": vid_id,
                        "title": title,
                        "link": link,
                        "source": feed_cfg["source"],
                        "published": published or "",
                        "published_ts": parse_published_ts(published),
                        "summary": summary,
                        "transcript": None,
                    }
                )

    if db_records:
        insert_videos(db_records)
        missing_transcripts = get_videos_missing_transcript([r["id"] for r in db_records])
        if missing_transcripts:
            _track_background_task(
                _index_video_transcripts_background(missing_transcripts)
            )

    return videos
