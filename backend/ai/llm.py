from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition

from .config import get_chat_llm
from .systemprompt import system_prompt
from .tools import *

_INTERNAL_NEWS_TOOLS = {
    "search_intelligence",
    "search_video_briefings",
    "get_latest_news",
    "get_latest_news_for_country",
    "get_latest_news_for_category",
    "get_latest_news_for_source",
    "get_latest_news_for_importance",
}

_agent = None
_checkpointer = MemorySaver()
MAX_TOOL_STEPS = 3


class VisionAgentState(MessagesState):
    needs_web_fallback: bool
    fallback_prompted: bool
    tool_steps: int


def _build_agent():
    tools = [
        get_date_and_time,
        search_intelligence,
        search_video_briefings,
        search_web,
        get_latest_news,
        get_earthquakes,
        read_article_url,
        wiki,
        arxiv,
        yahoo_finance_news,
    ]

    plain_llm = get_chat_llm()
    llm_with_tools = plain_llm.bind_tools(tools)

    async def agent_node(state: VisionAgentState, config: RunnableConfig):
        sys_text = system_prompt
        tool_steps = state.get("tool_steps", 0)

        if tool_steps >= MAX_TOOL_STEPS:
            sys_text += (
                "\n\n[BUDGET NOTE: Maximum tool calls reached for this turn. "
                "Synthesize your final cited answer now using ONLY the tool outputs already retrieved.]"
            )
            messages = [SystemMessage(content=sys_text), *state["messages"]]
            response = await plain_llm.ainvoke(messages, config=config)
            return {"messages": [response], "needs_web_fallback": False}

        if state.get("needs_web_fallback"):
            sys_text += (
                "\n\n[RETRIEVAL NOTE: Internal news database returned no matching "
                "articles for this query. Call `search_web` if live/external web "
                "information can answer the user, or clearly state nothing was found.]"
            )

        messages = [SystemMessage(content=sys_text), *state["messages"]]
        response = await llm_with_tools.ainvoke(messages, config=config)
        return {"messages": [response], "needs_web_fallback": False}

    def grade_retrieval_node(state: VisionAgentState):
        next_step = state.get("tool_steps", 0) + 1
        if state.get("fallback_prompted"):
            return {"needs_web_fallback": False, "tool_steps": next_step}

        # Inspect only tool messages from the current user turn
        turn_messages = []
        for msg in reversed(state["messages"]):
            if isinstance(msg, HumanMessage):
                break
            turn_messages.append(msg)

        tool_msgs = [m for m in turn_messages if isinstance(m, ToolMessage)]
        used_web = any(m.name == "search_web" for m in tool_msgs)
        internal_msgs = [m for m in turn_messages if m.name in _INTERNAL_NEWS_TOOLS]

        def _is_empty(content) -> bool:
            return (
                content is None
                or content == []
                or (isinstance(content, str) and content.strip() in ("", "[]", "null"))
            )

        all_internal_empty = bool(internal_msgs) and all(
            _is_empty(m.content) for m in internal_msgs
        )

        if all_internal_empty and not used_web and next_step < MAX_TOOL_STEPS:
            return {
                "needs_web_fallback": True,
                "fallback_prompted": True,
                "tool_steps": next_step,
            }

        return {"needs_web_fallback": False, "tool_steps": next_step}

    graph = StateGraph(VisionAgentState)
    graph.add_node("agent", agent_node)
    graph.add_node("tools", ToolNode(tools))
    graph.add_node("grade_retrieval", grade_retrieval_node)

    graph.add_edge(START, "agent")
    graph.add_conditional_edges("agent", tools_condition)
    graph.add_edge("tools", "grade_retrieval")
    graph.add_edge("grade_retrieval", "agent")

    return graph.compile(checkpointer=_checkpointer, name="Vision")


async def get_agent():
    global _agent
    if _agent is None:
        _agent = _build_agent()
    return _agent
