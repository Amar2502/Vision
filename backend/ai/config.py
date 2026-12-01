import os
from pathlib import Path

from dotenv import load_dotenv
from langchain_groq import ChatGroq  # type: ignore
from pydantic import SecretStr

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_ENV_PATH, override=True)

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
GROQ_MODEL = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")
EMBED_MODEL = os.getenv("EMBED_MODEL", "BAAI/bge-small-en-v1.5")
MAX_RETRIEVAL_RESULTS = int(os.getenv("MAX_RETRIEVAL_RESULTS", "7"))
INGESTION_BATCH_SIZE = int(os.getenv("INGESTION_BATCH_SIZE", "20"))


def get_chat_llm(
    temperature: float = 0.0,
    max_retries: int = 3,
    timeout: float = 30.0,
) -> ChatGroq:
    """Create a configured ChatGroq client with native SDK retry/backoff."""
    return ChatGroq(
        model=GROQ_MODEL,
        groq_api_key=SecretStr(GROQ_API_KEY) if GROQ_API_KEY else None,
        temperature=temperature,
        max_retries=max_retries,
        timeout=timeout,
    )
