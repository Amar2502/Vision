# Vision Evaluation Results

_Generated: 2026-12-01 11:18 UTC_

## 1. Offline Retrieval Benchmark (Frozen Fixture Snapshot)

| Retrieval Strategy | Recall@5 | MRR@5 | Cases |
|---|---:|---:|---:|
| SQL LIKE (Baseline) | 81.8% | 0.657 | 22 |
| BM25 Only (FTS5) | 95.5% | 0.909 | 22 |
| Dense Only (Qdrant) | 100.0% | 1.000 | 22 |
| Hybrid (FTS5 + Qdrant + RRF) | 100.0% | 0.970 | 22 |

## 2. End-to-End LangGraph Agent Benchmark

| Metric | Result | Scope |
|---|---:|---|
| Tool-Selection Accuracy | 100.0% | 16/16 routing cases |
| Hallucination Trap Refusal Rate | 100.0% | 10/10 trap cases |
| Citation Faithfulness (1–5) | 4.88 | LLM-as-a-judge |
| TTFT (Mean / P95) | 4675.7 ms / 14336.0 ms | SSE `trace` events |
| Total Latency (Mean / P95) | 5353.5 ms / 15995.0 ms | SSE `trace` events |
