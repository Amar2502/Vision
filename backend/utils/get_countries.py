from typing import List
from langchain_core.language_models import BaseChatModel
from pydantic import BaseModel, Field

from utils.country_list import normalize_country_name


class ArticleCountryResult(BaseModel):
    idx: int = Field(description="0-based index matching the input article")
    countries: List[str] = Field(
        default_factory=list,
        description="Standard English names of countries explicitly or implicitly mentioned",
    )
    importance: int = Field(
        ge=0,
        le=5,
        description="Importance score from 0 (low) to 5 (very high)",
    )


class BatchCountrySchema(BaseModel):
    results: List[ArticleCountryResult]


async def get_countries_batch(
    articles: List[dict],
    llm: BaseChatModel,
) -> dict[int, ArticleCountryResult]:
    """Extract countries and importance for a batch of unresolved articles in one LLM call."""
    if not articles:
        return {}

    structured_model = llm.with_structured_output(BatchCountrySchema)

    formatted_items = "\n".join(
        f"[{item['idx']}] Title: {item['title']}\nSummary: {(item.get('summary') or '')[:260]}"
        for item in articles
    )

    prompt = f"""
    You are a geopolitical intelligence extraction system.

    For each numbered news item below, extract structured metadata using ONLY the provided text (no external knowledge):
    1. `idx`: exact integer index from `[idx]`.
    2. `countries`: standard English names of countries explicitly or implicitly mentioned (empty list if none or purely non-geographic tech/science).
    3. `importance`: integer score 0-5:
       0 = trivial local news
       1 = minor event
       2 = national news
       3 = major national event
       4 = international attention
       5 = global crisis / war / major conflict

    Articles:
    {formatted_items}
    """

    output = await structured_model.ainvoke(prompt)
    results_by_idx: dict[int, ArticleCountryResult] = {}

    for entry in getattr(output, "results", []) or []:
        normalized = [
            c
            for c in (normalize_country_name(raw) for raw in entry.countries)
            if c
        ]
        # Preserve order while deduplicating
        entry.countries = list(dict.fromkeys(normalized))
        results_by_idx[entry.idx] = entry

    return results_by_idx


async def get_countries(heading: str, summary: str, llm: BaseChatModel):
    """Single-article convenience wrapper around get_countries_batch."""
    batch = await get_countries_batch(
        [{"idx": 0, "title": heading, "summary": summary}],
        llm,
    )
    return batch.get(0)