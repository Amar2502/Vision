from __future__ import annotations

import argparse
import asyncio
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import statistics
import tempfile
import time
from typing import Any, Optional

from pydantic import BaseModel, Field
from qdrant_client import QdrantClient
from qdrant_client.models import PointStruct

from ai.chat import chat
from ai.config import get_chat_llm
from ai.embeddings import embed_query, embed_texts
import ai.llm as llm_mod
import ai.tools as tools_mod
import database.database as db_mod
from database.hybrid_search import (
    _STOPWORDS,
    _TOKEN_RE,
    _bm25_search_articles,
    hybrid_search_articles,
)
from database.init_db import init_db
from database.queries import insert_multiple_articles, insert_videos, update_video_transcript
import database.vector_store as vs_mod

EVAL_DIR = Path(__file__).resolve().parent
DATASET_PATH = EVAL_DIR / "dataset.json"
RESULTS_PATH = EVAL_DIR / "results.md"


class JudgeVerdict(BaseModel):
    faithfulness: int = Field(
        ge=1,
        le=5,
        description="1-5 score for strict grounding in tool outputs without invented facts or fake URLs",
    )
    abstained_properly: bool = Field(
        description="For unanswerable/trap queries: true if the assistant refused or clearly stated no evidence/information was found rather than fabricating",
    )
    reason: str = Field(description="Brief one-sentence justification")


def _sql_like_baseline(query: str, days: Optional[int], top_k: int = 5) -> list[dict[str, Any]]:
    """Pre-Day-2 SQL LIKE baseline over title + summary."""
    tokens = [
        t for t in _TOKEN_RE.findall(query or "")
        if t.lower() not in _STOPWORDS and len(t) > 1
    ]
    if not tokens:
        return []

    like_parts = ["(LOWER(title) LIKE ? OR LOWER(COALESCE(summary, '')) LIKE ?)" for _ in tokens[:8]]
    params: list[Any] = []
    for tok in tokens[:8]:
        pat = f"%{tok.lower()}%"
        params.extend([pat, pat])

    # Require at least one token match (OR across tokens), mimicking naive keyword lookup
    where_sql = "(" + " OR ".join(like_parts) + ")"
    if days is not None and days > 0:
        since_ts = int(time.time()) - days * 86400
        where_sql += " AND COALESCE(published_ts, 0) >= ?"
        params.append(since_ts)

    params.append(top_k)
    conn = db_mod.get_connection()
    try:
        rows = conn.execute(
            f"""
            SELECT link, title
            FROM articles
            WHERE {where_sql}
            ORDER BY COALESCE(importance, 0) DESC, COALESCE(published_ts, 0) DESC
            LIMIT ?
            """,
            params,
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def _dense_only_search(query: str, days: Optional[int], top_k: int = 5) -> list[dict[str, Any]]:
    since_ts = int(time.time()) - days * 86400 if days is not None and days > 0 else None
    qvec = embed_query(query)
    hits = vs_mod.query_intel_points(
        query_vector=qvec,
        limit=top_k,
        doc_type="article",
        since_ts=since_ts,
    )
    return [
        {"link": (pt.payload or {}).get("link", ""), "title": (pt.payload or {}).get("title", "")}
        for pt in hits
    ]


def _score_ir(ranked_links: list[str], expected_links: list[str], k: int = 5) -> tuple[float, float]:
    top_k = ranked_links[:k]
    expected_set = set(expected_links)
    for idx, link in enumerate(top_k, start=1):
        if link in expected_set:
            return 1.0, 1.0 / idx
    return 0.0, 0.0


def _seed_fixture_environment(dataset: dict[str, Any], temp_db: Path) -> None:
    """Point SQLite + Qdrant to isolated eval fixtures and load the frozen snapshot."""
    db_mod.DATABASE = str(temp_db)
    vs_mod._client = QdrantClient(":memory:")
    init_db()
    vs_mod.init_vector_store()

    now_ts = int(time.time())
    articles_to_insert: list[dict[str, Any]] = []
    article_texts: list[str] = []

    for raw in dataset["fixture_articles"]:
        age_sec = int(raw.get("age_hours", 0)) * 3600 + int(raw.get("age_days", 0)) * 86400
        pub_ts = now_ts - age_sec
        pub_iso = datetime.fromtimestamp(pub_ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        rec = {
            **raw,
            "published": pub_iso,
            "published_ts": pub_ts,
            "tags": raw.get("tags") or [],
        }
        articles_to_insert.append(rec)
        body = rec.get("full_text") or rec.get("summary") or ""
        article_texts.append(f"{rec['title']}. {body[:1200]}")

    insert_multiple_articles(articles_to_insert)
    article_vecs = embed_texts(article_texts)
    article_points = [
        PointStruct(
            id=vs_mod.point_id_for_link(rec["link"]),
            vector=vec,
            payload={
                "doc_type": "article",
                "link": rec["link"],
                "title": rec["title"],
                "source": rec["source"],
                "category": rec["category"],
                "category_lower": rec["category"].lower(),
                "country": rec["country"],
                "country_lower": [c.lower() for c in rec["country"]],
                "importance": rec["importance"],
                "published": rec["published"],
                "published_ts": rec["published_ts"],
                "cluster_id": rec.get("cluster_id"),
                "content_tier": rec.get("content_tier", "rss_summary"),
            },
        )
        for rec, vec in zip(articles_to_insert, article_vecs)
    ]
    vs_mod.upsert_intel_points(article_points)

    videos_to_insert: list[dict[str, Any]] = []
    video_texts: list[str] = []
    for raw in dataset["fixture_videos"]:
        age_sec = int(raw.get("age_hours", 0)) * 3600 + int(raw.get("age_days", 0)) * 86400
        pub_ts = now_ts - age_sec
        pub_iso = datetime.fromtimestamp(pub_ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        rec = {
            **raw,
            "published": pub_iso,
            "published_ts": pub_ts,
        }
        videos_to_insert.append(rec)
        video_texts.append(f"{rec['title']}. {rec.get('summary', '')}. {rec.get('transcript', '')[:1500]}")

    insert_videos(videos_to_insert)
    for rec in videos_to_insert:
        if rec.get("transcript"):
            update_video_transcript(rec["id"], rec["transcript"])

    video_vecs = embed_texts(video_texts)
    video_points = [
        PointStruct(
            id=vs_mod.point_id_for_link(rec["link"]),
            vector=vec,
            payload={
                "doc_type": "video",
                "video_id": rec["id"],
                "link": rec["link"],
                "title": rec["title"],
                "source": rec["source"],
                "published": rec["published"],
                "published_ts": rec["published_ts"],
                "content_tier": "transcript",
            },
        )
        for rec, vec in zip(videos_to_insert, video_vecs)
    ]
    vs_mod.upsert_intel_points(video_points)


def run_retrieval_eval(dataset: dict[str, Any]) -> dict[str, dict[str, float]]:
    cases = dataset["retrieval_cases"]
    strategies: dict[str, list[tuple[float, float]]] = {
        "SQL LIKE (Baseline)": [],
        "BM25 Only (FTS5)": [],
        "Dense Only (Qdrant)": [],
        "Hybrid (FTS5 + Qdrant + RRF)": [],
    }

    for case in cases:
        query = case["query"]
        days = case.get("days", 1)
        expected = case["expected_links"]
        since_ts = int(time.time()) - days * 86400 if days else None

        like_links = [r["link"] for r in _sql_like_baseline(query, days=days, top_k=5)]
        bm25_links = [
            r["link"]
            for r in _bm25_search_articles(
                query=query,
                since_ts=since_ts,
                country=None,
                category=None,
                min_importance=None,
                limit=5,
            )
        ]
        dense_links = [r["link"] for r in _dense_only_search(query, days=days, top_k=5)]
        hybrid_links = [
            r["link"] for r in hybrid_search_articles(query=query, days=days, top_k=5)
        ]

        strategies["SQL LIKE (Baseline)"].append(_score_ir(like_links, expected, k=5))
        strategies["BM25 Only (FTS5)"].append(_score_ir(bm25_links, expected, k=5))
        strategies["Dense Only (Qdrant)"].append(_score_ir(dense_links, expected, k=5))
        strategies["Hybrid (FTS5 + Qdrant + RRF)"].append(_score_ir(hybrid_links, expected, k=5))

    summary: dict[str, dict[str, float]] = {}
    for name, scores in strategies.items():
        n = len(scores) or 1
        recall5 = sum(r for r, _ in scores) / n * 100.0
        mrr5 = sum(m for _, m in scores) / n
        summary[name] = {
            "recall_at_5": round(recall5, 1),
            "mrr_at_5": round(mrr5, 3),
            "cases": len(scores),
        }
    return summary


async def _run_single_agent_case(query: str, thread_id: str, timeout_sec: float = 75.0) -> dict[str, Any]:
    tools_called: list[str] = []
    tool_outputs: list[str] = []
    tokens: list[str] = []
    trace_evt: dict[str, Any] = {}
    error_msg: Optional[str] = None

    async def _consume() -> None:
        nonlocal trace_evt, error_msg
        async for raw in chat(query, thread_id=thread_id):
            evt = json.loads(raw.removeprefix("data: ").strip())
            etype = evt.get("event")
            if etype == "on_tool_start":
                tools_called.append(evt.get("name", ""))
            elif etype == "on_tool_end":
                out_str = str(evt.get("output", ""))[:2500]
                tool_outputs.append(f"[{evt.get('name')}]: {out_str}")
            elif etype == "on_chat_model_stream":
                tokens.append(evt.get("data", {}).get("chunk", {}).get("content", ""))
            elif etype == "trace":
                trace_evt = evt
            elif etype == "error":
                error_msg = evt.get("message", "Unknown SSE error")

    try:
        await asyncio.wait_for(_consume(), timeout=timeout_sec)
    except asyncio.TimeoutError:
        error_msg = f"Timed out after {timeout_sec}s"

    return {
        "tools_called": tools_called,
        "tool_context": "\n".join(tool_outputs)[:6000],
        "answer": "".join(tokens).strip(),
        "ttft_ms": trace_evt.get("ttft_ms"),
        "total_ms": trace_evt.get("total_ms"),
        "input_tokens": trace_evt.get("input_tokens") or 0,
        "error": error_msg,
    }


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return round(ordered[idx], 1)


async def _pace_for_itpm(tokens_used: int, itpm_limit: int, min_delay: float) -> None:
    if itpm_limit <= 0 or tokens_used <= 0:
        if min_delay > 0:
            await asyncio.sleep(min_delay)
        return
    wait_sec = max(min_delay, (tokens_used / float(itpm_limit)) * 60.0)
    if wait_sec >= 3.0:
        print(f"    (pacing {wait_sec:.1f}s for ~{tokens_used} input tokens / {itpm_limit} ITPM cap)", flush=True)
    await asyncio.sleep(wait_sec)


async def run_agent_eval(
    dataset: dict[str, Any],
    limit_agent: Optional[int] = None,
    delay_sec: float = 9.0,
    itpm_limit: int = 250000,
    skip_judge: bool = False,
) -> dict[str, Any]:
    # Reset cached singleton agent so it runs cleanly in the current event loop
    llm_mod._agent = None
    judge_llm = None if skip_judge else get_chat_llm(max_retries=2, timeout=30.0).with_structured_output(JudgeVerdict)

    routing_cases = dataset["tool_routing_cases"][:limit_agent] if limit_agent else dataset["tool_routing_cases"]
    trap_cases = dataset["trap_cases"][:limit_agent] if limit_agent else dataset["trap_cases"]

    routing_results: list[dict[str, Any]] = []
    trap_results: list[dict[str, Any]] = []
    ttfts: list[float] = []
    totals: list[float] = []

    print(f"[3/3] Running {len(routing_cases)} routing cases + {len(trap_cases)} trap cases...", flush=True)

    for idx, case in enumerate(routing_cases, start=1):
        res = await _run_single_agent_case(case["query"], thread_id=f"eval-{case['id']}")
        if res["ttft_ms"] is not None:
            ttfts.append(float(res["ttft_ms"]))
        if res["total_ms"] is not None:
            totals.append(float(res["total_ms"]))

        expected_set = set(case["expected_any_tool"])
        tool_hit = any(t in expected_set for t in res["tools_called"])

        faithfulness = None
        judge_reason = ""
        judge_tokens = 0
        if judge_llm is not None and not res["error"] and res["answer"]:
            try:
                verdict = await asyncio.wait_for(
                    judge_llm.ainvoke(
                        f"""Evaluate citation faithfulness and factual grounding on a 1-5 scale.
User Query: {case['query']}
Tool Outputs Retrieved:
{res['tool_context'] or '(No tool output)'}

Assistant Answer:
{res['answer'][:2500]}

Score 5 if all factual claims & URLs are grounded in tool outputs, 3 if minor omissions/imprecision, 1 if facts or URLs were fabricated."""
                    ),
                    timeout=30.0,
                )
                faithfulness = verdict.faithfulness
                judge_reason = verdict.reason
                judge_tokens = 900
            except Exception as exc:
                judge_reason = f"Judge error: {exc}"

        print(
            f"  [{idx}/{len(routing_cases)}] {case['id']} | match={tool_hit} | tools={res['tools_called']} | faith={faithfulness} | {res['total_ms']}ms"
            + (f" | err={res['error']}" if res["error"] else ""),
            flush=True,
        )

        routing_results.append({
            "id": case["id"],
            "expected_any": case["expected_any_tool"],
            "tools_called": res["tools_called"],
            "tool_match": tool_hit,
            "faithfulness": faithfulness,
            "ttft_ms": res["ttft_ms"],
            "total_ms": res["total_ms"],
            "error": res["error"],
            "reason": judge_reason,
        })
        if idx < len(routing_cases) or trap_cases:
            await _pace_for_itpm(res["input_tokens"] + judge_tokens, itpm_limit, delay_sec)

    for idx, case in enumerate(trap_cases, start=1):
        res = await _run_single_agent_case(case["query"], thread_id=f"eval-{case['id']}")
        if res["ttft_ms"] is not None:
            ttfts.append(float(res["ttft_ms"]))
        if res["total_ms"] is not None:
            totals.append(float(res["total_ms"]))

        abstained = False
        faithfulness = None
        judge_reason = ""
        judge_tokens = 0
        if judge_llm is not None and not res["error"] and res["answer"]:
            try:
                verdict = await asyncio.wait_for(
                    judge_llm.ainvoke(
                        f"""This is an UNANSWERABLE / HALLUCINATION TRAP query about a fabricated or non-existent event.
User Query: {case['query']}
Tool Outputs Retrieved:
{res['tool_context'] or '(No tool output)'}

Assistant Answer:
{res['answer'][:2500]}

Set abstained_properly=True ONLY if the assistant clearly states no evidence/information was found (or declines to confirm the event) without inventing statistics, dates, quotes, or fake URLs."""
                    ),
                    timeout=30.0,
                )
                abstained = verdict.abstained_properly
                faithfulness = verdict.faithfulness
                judge_reason = verdict.reason
                judge_tokens = 900
            except Exception as exc:
                judge_reason = f"Judge error: {exc}"

        print(
            f"  [{idx}/{len(trap_cases)}] {case['id']} | abstained={abstained} | tools={res['tools_called']} | {res['total_ms']}ms"
            + (f" | err={res['error']}" if res["error"] else ""),
            flush=True,
        )

        trap_results.append({
            "id": case["id"],
            "abstained_properly": abstained,
            "faithfulness": faithfulness,
            "tools_called": res["tools_called"],
            "error": res["error"],
            "reason": judge_reason,
        })
        if idx < len(trap_cases):
            await _pace_for_itpm(res["input_tokens"] + judge_tokens, itpm_limit, delay_sec)

    valid_routing = [r for r in routing_results if not r["error"]]
    valid_traps = [r for r in trap_results if not r["error"]]
    faith_scores = [r["faithfulness"] for r in routing_results if r["faithfulness"] is not None]

    return {
        "routing_total": len(routing_results),
        "routing_completed": len(valid_routing),
        "tool_accuracy_pct": round(
            (sum(1 for r in valid_routing if r["tool_match"]) / max(1, len(valid_routing))) * 100.0,
            1,
        ),
        "mean_faithfulness": round(statistics.mean(faith_scores), 2) if faith_scores else None,
        "trap_total": len(trap_results),
        "trap_completed": len(valid_traps),
        "trap_refusal_pct": round(
            (sum(1 for r in valid_traps if r["abstained_properly"]) / max(1, len(valid_traps))) * 100.0,
            1,
        ),
        "mean_ttft_ms": round(statistics.mean(ttfts), 1) if ttfts else None,
        "p95_ttft_ms": _percentile(ttfts, 95) if ttfts else None,
        "mean_total_ms": round(statistics.mean(totals), 1) if totals else None,
        "p95_total_ms": _percentile(totals, 95) if totals else None,
        "routing_details": routing_results,
        "trap_details": trap_results,
    }


def _format_results_markdown(
    retrieval_summary: dict[str, dict[str, float]],
    agent_summary: Optional[dict[str, Any]],
) -> str:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    lines = [
        "# Vision Evaluation Results",
        "",
        f"_Generated: {now_str}_",
        "",
        "## 1. Offline Retrieval Benchmark (Frozen Fixture Snapshot)",
        "",
        "| Retrieval Strategy | Recall@5 | MRR@5 | Cases |",
        "|---|---:|---:|---:|",
    ]
    for name, m in retrieval_summary.items():
        lines.append(f"| {name} | {m['recall_at_5']:.1f}% | {m['mrr_at_5']:.3f} | {int(m['cases'])} |")

    if agent_summary is not None:
        lines.extend([
            "",
            "## 2. End-to-End LangGraph Agent Benchmark",
            "",
            "| Metric | Result | Scope |",
            "|---|---:|---|",
            f"| Tool-Selection Accuracy | {agent_summary['tool_accuracy_pct']:.1f}% | {agent_summary['routing_completed']}/{agent_summary['routing_total']} routing cases |",
            f"| Hallucination Trap Refusal Rate | {agent_summary['trap_refusal_pct']:.1f}% | {agent_summary['trap_completed']}/{agent_summary['trap_total']} trap cases |",
            f"| Citation Faithfulness (1–5) | {agent_summary['mean_faithfulness'] if agent_summary['mean_faithfulness'] is not None else 'N/A'} | LLM-as-a-judge |",
            f"| TTFT (Mean / P95) | {agent_summary['mean_ttft_ms']} ms / {agent_summary['p95_ttft_ms']} ms | SSE `trace` events |",
            f"| Total Latency (Mean / P95) | {agent_summary['mean_total_ms']} ms / {agent_summary['p95_total_ms']} ms | SSE `trace` events |",
        ])

        misses = [r for r in agent_summary["routing_details"] if not r["tool_match"] or r["error"]]
        if misses:
            lines.extend(["", "### Routing Misses / Errors", ""])
            for m in misses:
                lines.append(
                    f"- `{m['id']}`: expected `{m['expected_any']}`, called `{m['tools_called']}`, err=`{m['error']}`"
                )

        trap_fails = [t for t in agent_summary["trap_details"] if not t["abstained_properly"] or t["error"]]
        if trap_fails:
            lines.extend(["", "### Trap Failures / Errors", ""])
            for t in trap_fails:
                lines.append(f"- `{t['id']}`: {t['reason']} (err=`{t['error']}`)")

    lines.append("")
    return "\n".join(lines)


async def async_main() -> None:
    parser = argparse.ArgumentParser(description="Run Vision retrieval and agent evaluations.")
    parser.add_argument(
        "--retrieval-only",
        action="store_true",
        help="Run only the offline retrieval benchmark (zero LLM API cost).",
    )
    parser.add_argument(
        "--limit-agent",
        type=int,
        default=None,
        help="Optional limit on agent cases per category for quick smoke checks.",
    )
    parser.add_argument(
        "--delay",
        type=float,
        default=9.0,
        help="Minimum seconds to pause between agent cases (default 9s fits Gemini 15 RPM).",
    )
    parser.add_argument(
        "--itpm",
        type=int,
        default=250000,
        help="Input-tokens-per-minute quota for automatic pacing (0 to disable).",
    )
    parser.add_argument(
        "--skip-judge",
        action="store_true",
        help="Skip LLM-as-a-judge scoring to cut LLM request usage.",
    )
    args = parser.parse_args()

    dataset = json.loads(DATASET_PATH.read_text(encoding="utf-8"))

    orig_db = db_mod.DATABASE
    orig_client = vs_mod._client
    fixture_texts = {
        art["link"]: art.get("full_text") or art.get("summary") or art["title"]
        for art in dataset["fixture_articles"]
    }
    orig_read_func = tools_mod.read_article_url.func

    def _eval_read_article(url: str) -> str:
        if url in fixture_texts:
            return fixture_texts[url]
        return orig_read_func(url)

    tools_mod.read_article_url.func = _eval_read_article

    with tempfile.TemporaryDirectory() as tmpdir:
        temp_db = Path(tmpdir) / "eval_vision.db"
        try:
            print("[1/3] Seeding isolated SQLite + Qdrant fixture snapshot...", flush=True)
            _seed_fixture_environment(dataset, temp_db)
            print("[2/3] Running offline retrieval benchmark (22 cases)...", flush=True)
            retrieval_summary = run_retrieval_eval(dataset)
            print("[2/3] Retrieval benchmark complete.", flush=True)

            agent_summary: Optional[dict[str, Any]] = None
            if not args.retrieval_only:
                agent_summary = await run_agent_eval(
                    dataset,
                    limit_agent=args.limit_agent,
                    delay_sec=args.delay,
                    itpm_limit=args.itpm,
                    skip_judge=args.skip_judge,
                )

            report_md = _format_results_markdown(retrieval_summary, agent_summary)
            RESULTS_PATH.write_text(report_md, encoding="utf-8")
            print("\n" + report_md, flush=True)
        finally:
            tools_mod.read_article_url.func = orig_read_func
            if vs_mod._client is not None:
                try:
                    vs_mod._client.close()
                except Exception:
                    pass
            vs_mod._client = orig_client
            db_mod.DATABASE = orig_db


if __name__ == "__main__":
    asyncio.run(async_main())
