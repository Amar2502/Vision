import json
import time

from langchain_core.messages import HumanMessage

from .config import extract_text_content
from .llm import get_agent


def _sse_event(payload: dict) -> str:
    return f"data: {json.dumps(payload, default=str)}\n\n"


async def chat(input_query: str, thread_id: str | None = None):
    agent = await get_agent()
    resolved_thread_id = (thread_id or "").strip() or "default"

    input_data = {
        "messages": [HumanMessage(content=input_query)],
        "needs_web_fallback": False,
        "fallback_prompted": False,
        "tool_steps": 0,
    }
    config = {"configurable": {"thread_id": resolved_thread_id}}

    started_at = time.perf_counter()
    first_token_at: float | None = None
    tools_used = 0
    input_tokens = 0
    output_tokens = 0

    try:
        async for event in agent.astream_events(
            input_data,
            config=config,
            version="v2",
        ):
            event_type = event.get("event")

            if event_type == "on_tool_start":
                tools_used += 1
                yield _sse_event({
                    "event": "on_tool_start",
                    "name": event["name"],
                })

            if event_type == "on_tool_end":
                yield _sse_event({
                    "event": "on_tool_end",
                    "name": event["name"],
                    "output": event.get("data", {}).get("output", ""),
                })

            if event_type == "on_chat_model_stream":
                chunk = event["data"]["chunk"]
                token = extract_text_content(getattr(chunk, "content", ""))
                if token:
                    if first_token_at is None:
                        first_token_at = time.perf_counter()
                    yield _sse_event({
                        "event": "on_chat_model_stream",
                        "data": {
                            "chunk": {
                                "content": token,
                            }
                        },
                    })

            if event_type == "on_chat_model_end":
                output_msg = event.get("data", {}).get("output")
                usage = getattr(output_msg, "usage_metadata", None)
                if isinstance(usage, dict):
                    input_tokens += int(usage.get("input_tokens") or 0)
                    output_tokens += int(usage.get("output_tokens") or 0)
                yield _sse_event({"event": "on_chat_model_end"})

        total_ms = round((time.perf_counter() - started_at) * 1000)
        ttft_ms = (
            round((first_token_at - started_at) * 1000)
            if first_token_at is not None
            else total_ms
        )
        yield _sse_event({
            "event": "trace",
            "ttft_ms": ttft_ms,
            "total_ms": total_ms,
            "tools_used": tools_used,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "thread_id": resolved_thread_id,
        })

    except Exception as exc:
        yield _sse_event({
            "event": "error",
            "message": str(exc),
        })
