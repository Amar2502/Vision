<div align="center">

# VISION

### AI Geopolitical Intelligence & Situational Awareness Platform

A real-time intelligence command center combining a **3D WebGL globe**, **streaming RSS & seismic feeds**, **persistent Hybrid RAG (`SQLite FTS5` + `Qdrant`)**, **semantic event clustering**, and a **stateful LangGraph analyst agent** with **100% evaluated tool-routing and trap-refusal accuracy**.

<br />

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![LangGraph](https://img.shields.io/badge/LangGraph-Stateful_Agent-1C3C3C?style=for-the-badge&logo=langchain)](https://www.langchain.com/langgraph)
[![Qdrant](https://img.shields.io/badge/Qdrant-Vector_Memory-DC244C?style=for-the-badge)](https://qdrant.tech/)
[![Gemini](https://img.shields.io/badge/Gemini-3.5_Flash_Lite-4285F4?style=for-the-badge&logo=google)](https://ai.google.dev/)

<br />

[Architecture](#-architecture) · [Benchmarks](#-evaluation-benchmarks) · [Screenshots](#-screenshots) · [Quick Start](#-quick-start) · [API](#-api-reference)

</div>

---

## What Makes Vision Different

Most AI news projects are stateless wrappers around an LLM prompt. **Vision** is engineered as a full-stack intelligence system:

- **Stateful LangGraph Agent with Corrective RAG (CRAG):** Maintains multi-turn conversation memory per `thread_id` (`MemorySaver`), caps tool-call loops (`MAX_TOOL_STEPS = 3`), enforces clickable inline citations, and automatically triggers **Exa** web fallback when local coverage is missing.
- **Persistent Hybrid Search (`SQLite FTS5` + `Qdrant` + `RRF`):** Combines BM25 sparse keyword matching (`IAEA`, `TSMC`, `M7.4`) with 384-dim `BAAI/bge-small-en-v1.5` (`fastembed`) HNSW dense search via **Reciprocal Rank Fusion**—delivering both 24h breaking news and multi-week historical memory (`days=1 | 7 | 30 | all`) with zero Docker required locally.
- **Semantic Event Clustering:** Groups differently worded headlines from multiple outlets (e.g., BBC + Al Jazeera + TechCrunch) into unified stories with `corroborating_sources` using Qdrant cosine similarity (`>= 0.82`).
- **3-Tier Anti-Block Ingestion & Rate-Limit Resilience:** Extracts rich RSS `content:encoded` + `<category>` tags immediately, indexes YouTube transcripts (`YouTubeTranscriptApi`) and permissive `trafilatura` bodies asynchronously in the background without blocking streams, and resolves countries offline first (`geonamescache`) before batching only ambiguous edge cases (`BATCH_SIZE=20`) to Gemini.
- **Live Observability:** Streams `on_tool_start`, `on_tool_end`, token chunks, and a final `trace` SSE telemetry event (`TTFT`, total latency, tool count, and token usage) directly into the UI.

---

## Architecture

```mermaid
flowchart LR
    Ingest["RSS & YouTube\nTier 1-3 + geonamescache"] --> SQLite["SQLite FTS5\nBM25 + Metadata"]
    Ingest --> Qdrant["Qdrant HNSW\n384-dim Vectors"]
    SQLite --> Hybrid["Hybrid RRF\n+ Event Clustering"]
    Qdrant --> Hybrid
    Hybrid --> Agent["LangGraph Agent\nthread_id + CRAG"]
    Tools["Exa · USGS · arXiv\nWiki · YFinance"] --> Agent
    Agent --> UI["Next.js 16 UI\n3D Globe + SSE"]
```

---

## Evaluation Benchmarks

Benchmarked reproducibly on a 48-case frozen evaluation suite ([`backend/evals/dataset.json`](backend/evals/dataset.json) & [`backend/evals/run_evals.py`](backend/evals/run_evals.py)) using isolated SQLite + in-memory Qdrant fixtures and `gemini-3.5-flash-lite` (see [`backend/evals/results.md`](backend/evals/results.md)).

### 1. Offline Retrieval Benchmark (22 Cases)

| Retrieval Strategy | Recall@5 | MRR@5 | Cases |
|---|---:|---:|---:|
| SQL `LIKE` (Baseline) | 81.8% | 0.657 | 22 |
| BM25 Only (`SQLite FTS5`) | 95.5% | 0.909 | 22 |
| Dense Only (`Qdrant` + `bge-small-en-v1.5`) | 100.0% | 1.000 | 22 |
| **Hybrid (`FTS5` + `Qdrant` + `RRF`)** | **100.0%** | **0.970** | **22** |

### 2. End-to-End LangGraph Agent Benchmark (26 Live Cases)

| Metric | Result | Scope |
|---|---:|---|
| **Tool-Selection Accuracy** | **100.0%** | 16/16 routing cases |
| **Hallucination Trap Refusal Rate** | **100.0%** | 10/10 false-premise traps |
| **Citation Faithfulness (1–5)** | **4.88** | LLM-as-a-judge |
| **TTFT (Mean / P95)** | **4.68 s / 14.34 s** | SSE `trace` events (includes tool execution) |
| **Total Latency (Mean / P95)** | **5.35 s / 15.99 s** | SSE `trace` events |

Reproduce anytime from `backend/`:

```bash
# Offline retrieval comparison only (0 API calls, ~3 seconds)
python -m evals.run_evals --retrieval-only

# Full retrieval + LangGraph agent + LLM-as-a-judge suite
python -m evals.run_evals --delay 9.0
```

---

## Screenshots

### Global Live Globe — news heatmap & earthquake overlay

<p align="center">
  <img src="docs/images/dashboard-globe.png" alt="Vision 3D globe with country-tagged news heatmap and USGS earthquake markers" width="92%" />
</p>

<p align="center">
  <em>Interactive WebGL globe with country-level news density, USGS earthquake markers (M ≥ 2.5), and click-to-filter by country.</em>
</p>

### News Dashboard — live feeds, categories & video panel

<p align="center">
  <img src="docs/images/dashboard-news.png" alt="Vision News Dashboard — category columns, importance tags, country labels, and YouTube video panel" width="92%" />
</p>

<p align="center">
  <em>Streaming RSS headlines grouped by region and topic — with importance badges, country tags, AI summarize actions, and a live YouTube briefing panel.</em>
</p>

### Vision Agent — stateful analyst with tool logs & telemetry

<p align="center">
  <img src="docs/images/dashboard-chat.png" alt="Vision Chat Agent — streaming AI intelligence analyst with tool calls" width="92%" />
</p>

<p align="center">
  <em>Conversational LangGraph analyst — queries Hybrid FTS5 + Qdrant memory, searches live APIs, cites sources, and streams TTFT/token telemetry.</em>
</p>

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · `react-globe.gl` · Three.js · `react-markdown` |
| **Backend** | FastAPI · `httpx` · `feedparser` · `beautifulsoup4` · `trafilatura` · `youtube-transcript-api` |
| **AI & Agents** | LangGraph (`StateGraph` + `MemorySaver`) · Google Gemini (`gemini-3.5-flash-lite`) · `fastembed` (`BAAI/bge-small-en-v1.5`) · Exa |
| **Storage & Search** | SQLite (`vision.db`, WAL mode + **FTS5 BM25**) · **Qdrant** (`qdrant-client` local disk or remote URL) |
| **NLP & Telemetry** | `geonamescache` offline gazetteer · Heuristic + structured importance scoring · USGS · arXiv · Wikipedia · Yahoo Finance |

---

## Quick Start

### Prerequisites

- **Node.js** 18+ and **npm**
- **Python** 3.11+
- **Gemini API key** — [Google AI Studio](https://aistudio.google.com/)
- **Exa API key** *(recommended for `search_web` fallback)* — [exa.ai](https://exa.ai/)

### 1. Clone & install

```bash
git clone https://github.com/Amar2502/Vision.git
cd Vision

# Backend
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS / Linux
pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

### 2. Configure environment

Create `backend/.env` (see `backend/.env.example`):

```env
GEMINI_API_KEY=your_gemini_api_key_here
EXA_AI_API_KEY=your_exa_api_key_here
```

### 3. Run

**Windows (one-click):**

```bat
start_all.bat
```

**Manual (any OS):**

```bash
# Terminal 1 — backend
cd backend
uvicorn main:app --reload --host 127.0.0.1 --port 8000

# Terminal 2 — frontend
cd frontend
npm run dev
```

Open **http://localhost:3000** in your browser. Both SQLite (`vision.db` + FTS5) and Qdrant (`backend/qdrant_data/`) initialize automatically on server startup.

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GEMINI_API_KEY` | Yes | — | Google Gemini API key for agent, summaries & batch enrichment |
| `EXA_AI_API_KEY` | Recommended | — | Exa API key for `search_web` CRAG fallback (`EXA_API_KEY` also supported) |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Override Gemini model ID |
| `EMBED_MODEL` | No | `BAAI/bge-small-en-v1.5` | Local FastEmbed ONNX model |
| `QDRANT_URL` | No | Local disk (`backend/qdrant_data/`) | Optional remote Qdrant server or Qdrant Cloud URL |
| `QDRANT_API_KEY` | No | — | API key when connecting to Qdrant Cloud |

---

## API Reference

| Method | Endpoint | Response | Description |
|---|---|---|---|
| `GET` | `/` | JSON | API health check |
| `GET` | `/feeds` | NDJSON stream | Cached 24h articles first, then per-source live batches + background clustering |
| `GET` | `/earthquakes` | JSON array | USGS earthquakes M ≥ 2.5, last 24 h |
| `GET` | `/videos` | JSON array | Latest videos from YouTube channels + background transcript indexing |
| `POST` | `/summarize` | JSON string | Trafilatura extraction + Gemini bulletin summary |
| `POST` | `/videos/summarize` | JSON string | YouTube transcript extraction + Gemini bulletin summary |
| `POST` | `/chat` | SSE stream | Stateful LangGraph agent (`{"input_query", "thread_id"}`) |

### Chat SSE Events

`on_tool_start` · `on_tool_end` · `on_chat_model_stream` · `on_chat_model_end` · `trace` · `error`

---

## AI Agent Tools

Vision's LangGraph agent orchestrates **10 specialized tools** (bounded by `MAX_TOOL_STEPS = 3` per turn):

| Tool | Source | Purpose |
|---|---|---|
| `search_intelligence` | Qdrant + SQLite FTS5 | Hybrid semantic + BM25 search with `days` temporal window (`1`, `7`, `30`, `0` all-time), country, category & importance filters |
| `search_video_briefings` | Qdrant + SQLite FTS5 | Hybrid search across YouTube titles, summaries & transcripts |
| `get_latest_news` | SQLite | Broad chronological headlines from the last 24 h |
| `get_earthquakes` | USGS GeoJSON | Real-time seismic hazards (`min_magnitude`, `country_or_place`) |
| `read_article_url` | Trafilatura | Extract full readable article text from a URL |
| `search_web` | Exa | Live web search fallback with compact highlights |
| `wikipedia` | Wikipedia | Encyclopedic background context |
| `arxiv` | arXiv (`arxiv` Client) | Scientific & AI research papers |
| `yahoo_finance_news` | Yahoo Finance (`yfinance`) | Company & ticker financial headlines |
| `get_date_and_time` | Local | Current system date and time |

---

## News Sources

**RSS feeds** (11 active):

| Outlet | Categories |
|---|---|
| BBC | World · Asia · Africa · Europe |
| The Hindu | India States · Business |
| Firstpost | India |
| Al Jazeera | Middle East |
| Ars Technica | Science |
| TechCrunch | Technology |
| Foreign Policy | Foreign Policy |

**YouTube channels:** Firstpost · TLDR

---

## Project Structure

```text
Vision/
├── start_all.bat                  # Windows launcher (backend + frontend + browser)
├── docs/images/                   # README screenshots
│
├── backend/
│   ├── main.py                    # FastAPI app + lifespan (SQLite & Qdrant init/shutdown)
│   ├── models.py                  # Pydantic schemas
│   ├── ai/
│   │   ├── config.py              # Centralized Gemini config + multimodal text normalization
│   │   ├── embeddings.py          # FastEmbed singleton (BAAI/bge-small-en-v1.5)
│   │   ├── llm.py                 # LangGraph StateGraph (MemorySaver + CRAG + step cap)
│   │   ├── chat.py                # SSE streamer + TTFT/token trace telemetry
│   │   ├── tools.py               # 10 JSON-safe agent tools
│   │   └── systemprompt.py        # Grounded intelligence analyst prompt
│   ├── controllers/               # Async feeds + clustering, videos + transcripts, USGS quakes
│   ├── database/
│   │   ├── schema.sql             # Articles, videos, FTS5 virtual tables & sync triggers
│   │   ├── init_db.py             # Idempotent schema creation, migrations & FTS5 rebuild
│   │   ├── vector_store.py        # Qdrant singleton (local persistent disk or QDRANT_URL)
│   │   ├── hybrid_search.py       # FTS5 BM25 + Qdrant HNSW + RRF + cluster dedup
│   │   └── queries.py             # SQLite read/write helpers
│   ├── evals/
│   │   ├── dataset.json           # 48-case frozen retrieval, routing & trap benchmark
│   │   ├── run_evals.py           # Offline IR + live LangGraph agent + LLM-judge evaluator
│   │   └── results.md             # Latest measured benchmark report
│   ├── ingestion_source/          # RSS & YouTube feed configs
│   └── utils/                     # geonamescache country matcher, batched extraction, importance
│
└── frontend/
    ├── next.config.ts             # API rewrites → localhost:8000
    ├── public/custom.geo.json     # Country boundaries for 3D globe
    └── src/
        ├── app/page.tsx           # Main situational workspace
        ├── components/workspace/  # GlobePanel, FeedList, VideosPanel, AgentDrawer
        └── components/vision/     # GlobeView, ToolCallsLog, ChatMarkdown, ChatView
```

---

## Roadmap

- [x] Stateful multi-turn conversation memory (`LangGraph` `thread_id`)
- [x] Real-time USGS earthquake tool for the chat agent
- [x] Hybrid RAG (`SQLite FTS5` + `Qdrant` + `RRF`) & semantic event clustering
- [x] Automated retrieval & agent evaluation suite (`Recall@5`, faithfulness, TTFT)
- [x] Voice input (Web Speech API), TTS read-aloud & cross-panel "Ask Vision" prompts
- [ ] Persistent disk checkpointing (`langgraph-checkpoint-sqlite`) across server restarts
- [ ] Docker Compose deployment bundle (backend + frontend + Qdrant)

---

## Author

Built by **[Amar2502](https://github.com/Amar2502)**

If Vision helps you stay informed, consider giving the repo a star.

---

<div align="center">

**VISION** — *See the world. Understand it.*

</div>
