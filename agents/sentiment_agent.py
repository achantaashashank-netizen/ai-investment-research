"""
Sentiment Agent — synthesizes news, analyst sentiment, and market mood into a score.
"""
import os
import json
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage, SystemMessage

SYSTEM_PROMPT = """You are a market sentiment analyst. Given news events and financial context,
your job is to produce a holistic sentiment assessment for an investment.

Always respond in valid JSON with this exact structure:
{
  "score": 0.0,
  "label": "Very Bullish|Bullish|Neutral|Bearish|Very Bearish",
  "institutional_bias": "Bullish|Neutral|Bearish",
  "retail_mood": "Excited|Cautious|Fearful|Neutral",
  "key_themes": ["theme1", "theme2", "theme3"],
  "momentum_bias": "Positive|Neutral|Negative",
  "contrarian_note": "Any contrarian perspective worth noting",
  "summary": "2-3 sentence sentiment analysis"
}
score: 0.0 (Very Bearish) to 1.0 (Very Bullish), 0.5 = neutral"""


async def run_sentiment_agent(ticker: str, news_data: dict, financial_data: dict) -> dict:
    llm = ChatAnthropic(
        model="claude-sonnet-4-6",
        api_key=os.environ["ANTHROPIC_API_KEY"],
        max_tokens=1024,
    )

    prompt = f"""
Analyze the overall market sentiment for {ticker} based on this data:

NEWS ANALYSIS:
- Overall tone: {news_data.get("overall_tone", "Unknown")}
- Key events: {json.dumps(news_data.get("key_events", [])[:5])}
- Catalysts: {json.dumps(news_data.get("catalysts", []))}
- Risk flags: {json.dumps(news_data.get("risk_flags", []))}
- News summary: {news_data.get("summary", "")}

FUNDAMENTAL CONTEXT:
- Growth outlook: {financial_data.get("growth_outlook", "Unknown")}
- Valuation: {financial_data.get("valuation", "Unknown")}
- Revenue growth: {financial_data.get("metrics", {}).get("revenue_growth")}
- Analyst recommendation: {financial_data.get("metrics", {}).get("analyst_recommendation")}
- Target price: {financial_data.get("metrics", {}).get("target_price")}

Generate a comprehensive sentiment score and analysis in the specified JSON format.
"""

    msg = await llm.ainvoke([
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ])

    try:
        text = msg.content
        start = text.find("{")
        end = text.rfind("}") + 1
        return json.loads(text[start:end])
    except Exception:
        return {
            "score": 0.5,
            "label": "Neutral",
            "institutional_bias": "Neutral",
            "retail_mood": "Neutral",
            "key_themes": [],
            "momentum_bias": "Neutral",
            "contrarian_note": "",
            "summary": "Sentiment analysis unavailable.",
        }
