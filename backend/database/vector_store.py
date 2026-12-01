from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Optional
import uuid

from dotenv import load_dotenv
from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    MatchValue,
    PayloadSchemaType,
    PointStruct,
    Range,
    ScoredPoint,
    VectorParams,
)

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_ENV_PATH, override=False)

QDRANT_URL = os.getenv("QDRANT_URL")
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY")
QDRANT_PATH = str(Path(__file__).resolve().parent.parent / "qdrant_data")
COLLECTION_NAME = os.getenv("QDRANT_COLLECTION", "vision_intel")
EMBED_DIM = 384

_client: Optional[QdrantClient] = None


def point_id_for_link(link: str) -> str:
    """Return a deterministic UUIDv5 point ID for an article or video URL."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, link))


def get_qdrant_client() -> QdrantClient:
    """Return the singleton Qdrant client (local persistent disk or remote URL)."""
    global _client
    if _client is None:
        if QDRANT_URL:
            _client = QdrantClient(url=QDRANT_URL, api_key=QDRANT_API_KEY)
        else:
            Path(QDRANT_PATH).mkdir(parents=True, exist_ok=True)
            _client = QdrantClient(path=QDRANT_PATH)
    return _client


def init_vector_store() -> None:
    """Ensure the Qdrant collection (and remote payload indexes) exist."""
    client = get_qdrant_client()
    if not client.collection_exists(COLLECTION_NAME):
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=EMBED_DIM, distance=Distance.COSINE),
        )

    # Remote Qdrant benefits from explicit payload indexes; local mode handles filters directly.
    if QDRANT_URL:
        index_fields: list[tuple[str, PayloadSchemaType]] = [
            ("doc_type", PayloadSchemaType.KEYWORD),
            ("published_ts", PayloadSchemaType.INTEGER),
            ("importance", PayloadSchemaType.INTEGER),
            ("country_lower", PayloadSchemaType.KEYWORD),
            ("category_lower", PayloadSchemaType.KEYWORD),
            ("cluster_id", PayloadSchemaType.KEYWORD),
        ]
        for field_name, schema_type in index_fields:
            client.create_payload_index(
                collection_name=COLLECTION_NAME,
                field_name=field_name,
                field_schema=schema_type,
            )


def close_vector_store() -> None:
    """Close the singleton Qdrant client cleanly on server shutdown/reload."""
    global _client
    if _client is not None:
        try:
            _client.close()
        finally:
            _client = None


def upsert_intel_points(points: list[PointStruct]) -> None:
    """Upsert a batch of vector points into the collection."""
    if not points:
        return
    client = get_qdrant_client()
    client.upsert(collection_name=COLLECTION_NAME, points=points)


def build_payload_filter(
    doc_type: Optional[str] = None,
    since_ts: Optional[int] = None,
    country: Optional[str] = None,
    category: Optional[str] = None,
    min_importance: Optional[int] = None,
) -> Optional[Filter]:
    """Build a Qdrant Filter from optional metadata constraints."""
    conditions: list[Any] = []

    if doc_type:
        conditions.append(
            FieldCondition(key="doc_type", match=MatchValue(value=doc_type))
        )
    if since_ts is not None:
        conditions.append(
            FieldCondition(key="published_ts", range=Range(gte=int(since_ts)))
        )
    if country and country.strip():
        conditions.append(
            FieldCondition(
                key="country_lower",
                match=MatchValue(value=country.strip().lower()),
            )
        )
    if category and category.strip():
        conditions.append(
            FieldCondition(
                key="category_lower",
                match=MatchValue(value=category.strip().lower()),
            )
        )
    if min_importance is not None and min_importance > 0:
        conditions.append(
            FieldCondition(key="importance", range=Range(gte=int(min_importance)))
        )

    return Filter(must=conditions) if conditions else None


def query_intel_points(
    query_vector: list[float],
    limit: int = 25,
    doc_type: Optional[str] = None,
    since_ts: Optional[int] = None,
    country: Optional[str] = None,
    category: Optional[str] = None,
    min_importance: Optional[int] = None,
) -> list[ScoredPoint]:
    """Run cosine HNSW similarity search with optional metadata filters."""
    client = get_qdrant_client()
    qfilter = build_payload_filter(
        doc_type=doc_type,
        since_ts=since_ts,
        country=country,
        category=category,
        min_importance=min_importance,
    )
    response = client.query_points(
        collection_name=COLLECTION_NAME,
        query=query_vector,
        query_filter=qfilter,
        limit=limit,
        with_payload=True,
    )
    return list(response.points)
