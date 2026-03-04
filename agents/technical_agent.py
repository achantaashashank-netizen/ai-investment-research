"""
Technical Analysis Agent — interprets computed indicators and derives trading signals.
"""
import os
import json
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage, SystemMessage
from tools.technical_tools import compute_technical_indicators

SYSTEM_PROMPT = """You are a decisive technical analyst. Given computed indicators, produce a clear technical verdict.

SCORING RULES for technical_score — apply these strictly:
- Price above EMA50 AND EMA200, RSI 50-70, MACD histogram positive, ADX > 25 → 0.78-0.92
- Price above EMA50, RSI 45-70, MACD positive → 0.62-0.77
- Mixed signals (above some EMAs but not all, RSI near 50) → 0.45-0.61
- Price below EMA50, RSI < 50, MACD negative → 0.28-0.44
- Price below EMA200, RSI < 40, strong downtrend signals → 0.10-0.27

Always respond in valid JSON with this exact structure:
{
  "trend": "Strong Uptrend|Uptrend|Sideways|Downtrend|Strong Downtrend",
  "momentum": "Accelerating|Positive|Neutral|Negative|Decelerating",
  "rsi_interpretation": "One sentence: what RSI value means right now",
  "macd_interpretation": "One sentence: what MACD histogram direction means",
  "key_levels": {"support": 0.0, "resistance": 0.0, "target": 0.0},
  "signals": ["specific signal 1", "specific signal 2"],
  "entry_zone": "Specific price range e.g. $180-$185",
  "risk_zone": "Specific stop loss level e.g. below $172",
  "technical_score": 0.0,
  "summary": "2 sentence direct verdict — state the dominant signal, then the key risk"
}
technical_score: must follow the scoring rules above. Do not default to 0.5."""


async def run_technical_agent(ticker: str) -> dict:
    llm = ChatAnthropic(
        model="claude-sonnet-4-6",
        api_key=os.environ["ANTHROPIC_API_KEY"],
        max_tokens=1024,
    )

    # Fetch indicators
    indicators = compute_technical_indicators.invoke({"ticker": ticker, "period": "1y"})

    prompt = f"""
Analyze the technical indicators for {ticker}:

COMPUTED INDICATORS:
{json.dumps(indicators, indent=2)}

Provide a comprehensive technical analysis in the specified JSON format.
Be specific about what RSI={indicators.get('rsi_14')} and MACD={indicators.get('macd')} mean.
"""

    msg = await llm.ainvoke([
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ])

    try:
        text = msg.content
        start = text.find("{")
        end = text.rfind("}") + 1
        result = json.loads(text[start:end])
    except Exception:
        result = {
            "trend": "Unknown",
            "momentum": "Neutral",
            "rsi_interpretation": "N/A",
            "macd_interpretation": "N/A",
            "key_levels": {"support": None, "resistance": None, "target": None},
            "signals": [],
            "entry_zone": "N/A",
            "risk_zone": "N/A",
            "technical_score": 0.5,
            "summary": "Technical analysis unavailable.",
        }

    result["raw_indicators"] = indicators
    return result
