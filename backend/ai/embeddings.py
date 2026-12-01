from __future__ import annotations

import asyncio
import os
from pathlib import Path
import threading
from typing import Optional, Sequence

import numpy as np

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
from fastembed import TextEmbedding

from .config import EMBED_MODEL

_embedder: Optional[TextEmbedding] = None
_embedder_lock = threading.Lock()


def get_embedder() -> TextEmbedding:
    """Return a thread-safe lazy singleton FastEmbed TextEmbedding model."""
    global _embedder
    if _embedder is None:
        with _embedder_lock:
            if _embedder is None:
                default_cache = Path.home() / ".cache" / "fastembed"
                cache_dir = os.getenv("FASTEMBED_CACHE_PATH") or str(default_cache)
                Path(cache_dir).mkdir(parents=True, exist_ok=True)
                _embedder = TextEmbedding(
                    model_name=EMBED_MODEL,
                    cache_dir=cache_dir,
                )
    return _embedder


def embed_texts(texts: Sequence[str], batch_size: int = 32) -> list[list[float]]:
    """Embed document passages in batches into L2-normalized float vectors."""
    if not texts:
        return []

    cleaned = [(t or "").strip() or " " for t in texts]
    model = get_embedder()
    vectors = model.passage_embed(cleaned, batch_size=batch_size)
    return [vec.astype(np.float32).tolist() for vec in vectors]


def embed_query(query: str) -> list[float]:
    """Embed a search query using BGE query prompting into an L2-normalized vector."""
    cleaned = (query or "").strip() or " "
    model = get_embedder()
    vec = next(iter(model.query_embed([cleaned])))
    return vec.astype(np.float32).tolist()


async def aembed_texts(
    texts: Sequence[str],
    batch_size: int = 32,
) -> list[list[float]]:
    """Non-blocking async wrapper around embed_texts for FastAPI/ingestion tasks."""
    return await asyncio.to_thread(embed_texts, list(texts), batch_size)


async def aembed_query(query: str) -> list[float]:
    """Non-blocking async wrapper around embed_query for async search tools."""
    return await asyncio.to_thread(embed_query, query)


def cosine_similarity(vec_a: Sequence[float], vec_b: Sequence[float]) -> float:
    """Compute cosine similarity between two embedding vectors."""
    a = np.asarray(vec_a, dtype=np.float32)
    b = np.asarray(vec_b, dtype=np.float32)
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0.0:
        return 0.0
    return float(np.dot(a, b) / denom)
