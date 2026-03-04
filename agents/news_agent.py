"""
News Agent — fetches recent headlines and extracts key investment-relevant events.
"""
import os
import json
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage, SystemMessage
from tools.news_tools import fetch_recent_news

SYSTEM_PROMPT = """You are a financial news analyst. Your job is to:
1. Review the recent news headlines and summaries for a stock
2. Identify the most important events affecting the investment case
3. Categorize events (earnings, product launches, regulatory, macro, competition, etc.)
4. Assess the overall news sentiment

Always respond in valid JSON with this exact structure:
{
  "key_events": [{"event": "...", "category": "...", "impact": "positive|negative|neutral"}],
  "overall_tone": "Bullish|Bearish|Neutral",
  "summary": "2-3 sentence summary of the news landscape",
  "risk_flags": ["any red-flag news items"],
  "catalysts": ["any upcoming positive catalysts mentioned"]
}"""


async def run_news_agent(ticker: str) -> dict:
    llm = ChatAnthropic(
        model="claude-sonnet-4-6",
        api_key=os.environ["ANTHROPIC_API_KEY"],
        max_tokens=1024,
    )
    llm_with_tools = llm.bind_tools([fetch_recent_news])

    # First: fetch the actual news
    tool_call_msg = await llm_with_tools.ainvoke([
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=f"Fetch and analyze recent news for {ticker}. Call the fetch_recent_news tool first."),
    ])

    news_data = {}
    if tool_call_msg.tool_calls:
        tc = tool_call_msg.tool_calls[0]
        news_data = fetch_recent_news.invoke(tc["args"])

    # Second: analyze the fetched news
    analysis_prompt = f"""
Here is the recent news data for {ticker}:
{json.dumps(news_data, indent=2)}

Now analyze this and return the JSON structure as specified.
If there are no articles, return neutral sentiment with empty lists.
"""
    final_msg = await llm.ainvoke([
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=analysis_prompt),
    ])

    try:
        text = final_msg.content
        # Extract JSON from response
        start = text.find("{")
        end = text.rfind("}") + 1
        result = json.loads(text[start:end])
    except Exception:
        result = {
            "key_events": [],
            "overall_tone": "Neutral",
            "summary": "Could not analyze news at this time.",
            "risk_flags": [],
            "catalysts": [],
        }

    result["raw_articles"] = news_data.get("articles", [])[:5]
    return result
