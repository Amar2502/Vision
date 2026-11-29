from langchain.agents import create_agent

from .config import get_chat_llm
from .tools import *

_agent = None


def _build_agent():
    tools = [
        get_date_and_time,
        search_web,
        get_latest_news_for_country,
        get_latest_news_for_category,
        get_latest_news_for_source,
        get_latest_news_for_importance,
        get_latest_news,
        get_earthquakes,
        read_article_url,
        wiki,
        arxiv,
        yahoo_finance_news,
    ]

    llm = get_chat_llm(temperature=0.0)

    return create_agent(
        model=llm,
        tools=tools,
        name="Vision",
    )


async def get_agent():
    global _agent
    if _agent is None:
        _agent = _build_agent()
    return _agent
