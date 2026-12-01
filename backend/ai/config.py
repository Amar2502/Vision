import os
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import SecretStr

_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=_ENV_PATH, override=True)
os.environ.setdefault("USER_AGENT", "VisionDashboard/1.0")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
EMBED_MODEL = os.getenv("EMBED_MODEL", "BAAI/bge-small-en-v1.5")
MAX_RETRIEVAL_RESULTS = int(os.getenv("MAX_RETRIEVAL_RESULTS", "7"))
INGESTION_BATCH_SIZE = int(os.getenv("INGESTION_BATCH_SIZE", "20"))


def extract_text_content(content: Any) -> str:
    """Normalize string or multimodal content-block list responses into plain text."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict) and block.get("type") == "text":
                text = block.get("text")
                if text:
                    parts.append(str(text))
        return "".join(parts)
    return str(content) if content else ""


def get_chat_llm(
    temperature: float | None = None,
    max_retries: int = 2,
    timeout: float = 30.0,
) -> ChatGoogleGenerativeAI:
    """Create a configured ChatGoogleGenerativeAI client."""
    kwargs: dict[str, Any] = {
        "model": GEMINI_MODEL,
        "google_api_key": SecretStr(GEMINI_API_KEY) if GEMINI_API_KEY else None,
        "max_retries": max_retries,
        "timeout": timeout,
    }
    if temperature is not None:
        kwargs["temperature"] = temperature
    return ChatGoogleGenerativeAI(**kwargs)
