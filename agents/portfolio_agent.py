"""
Portfolio Agent — synthesizes all 4 agent outputs into a final investment report.
Confidence is anchored to the objective composite score computed by the coordinator.
"""
import os
import json
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage, SystemMessage

SYSTEM_PROMPT = """You are a decisive senior portfolio manager at a top-tier hedge fund.
You receive analysis from 4 specialized agents PLUS a pre-computed composite score.

CONFIDENCE RULES — you MUST follow these exactly:
- composite_score >= 0.80 AND bullish_count = 4  -> action = STRONG BUY,  confidence = 0.88-0.95
- composite_score >= 0.68 AND bullish_count >= 3  -> action = BUY,         confidence = 0.74-0.87
- composite_score >= 0.58 AND bullish_count >= 2  -> action = BUY,         confidence = 0.62-0.73
- composite_score 0.45-0.57                       -> action = HOLD,        confidence = 0.50-0.61
- composite_score 0.35-0.44 AND bearish_count >= 2-> action = SELL,        confidence = 0.62-0.73
- composite_score < 0.35 AND bearish_count >= 3   -> action = STRONG SELL, confidence = 0.74-0.90

ALLOCATION RULES:
- STRONG BUY  -> 15-22%
- BUY         -> 8-14%
- HOLD        -> 0-5%
- SELL        -> 0%
- STRONG SELL -> 0%

STYLE RULES:
- Be direct and decisive. No hedging phrases.
- State the thesis with conviction.
- Price target = analyst consensus if available, else derive from fundamentals.

Always respond in valid JSON with this exact structure:
{
  "action": "STRONG BUY|BUY|HOLD|SELL|STRONG SELL",
  "allocation_pct": 0,
  "confidence": 0.0,
  "time_horizon": "Short-term (< 3mo)|Medium-term (3-12mo)|Long-term (> 1yr)",
  "price_target": 0.0,
  "thesis": "3-4 sentence decisive investment thesis.",
  "bull_case": "Specific upside scenario with price levels",
  "bear_case": "Specific downside scenario with price levels",
  "key_catalysts": ["specific upcoming catalyst"],
  "key_risks": ["specific risk"],
  "risk_level": "Low|Medium|High|Very High",
  "overall_score": 0.0
}"""


async def run_portfolio_agent(
    ticker: str,
    query: str,
    news: dict,
    financial: dict,
    sentiment: dict,
    technical: dict,
    composite_score: float = 0.5,
    bullish_count: int = 2,
    bearish_count: int = 2,
) -> dict:
    llm = ChatAnthropic(
        model="claude-sonnet-4-6",
        api_key=os.environ["ANTHROPIC_API_KEY"],
        max_tokens=2048,
    )

    metrics = financial.get("metrics", {})
    indicators = technical.get("raw_indicators", {})

    # Deterministically compute action + confidence from composite score
    if composite_score >= 0.80 and bullish_count == 4:
        suggested_action = "STRONG BUY"
        conf = round(min(0.88 + (composite_score - 0.80) * 0.7, 0.95), 2)
    elif composite_score >= 0.68 and bullish_count >= 3:
        suggested_action = "BUY"
        conf = round(min(0.74 + (composite_score - 0.68) * 1.0, 0.87), 2)
    elif composite_score >= 0.58 and bullish_count >= 2:
        suggested_action = "BUY"
        conf = round(min(0.62 + (composite_score - 0.58) * 1.1, 0.73), 2)
    elif composite_score >= 0.45:
        suggested_action = "HOLD"
        conf = round(0.50 + (composite_score - 0.45) * 0.7, 2)
    elif composite_score >= 0.35 and bearish_count >= 2:
        suggested_action = "SELL"
        conf = round(min(0.62 + (0.45 - composite_score) * 1.0, 0.73), 2)
    else:
        suggested_action = "STRONG SELL"
        conf = round(min(0.74 + (0.35 - composite_score) * 1.5, 0.90), 2)

    prompt = f"""
User Query: "{query}"
Stock: {ticker} | Company: {metrics.get("company_name", ticker)} | Sector: {metrics.get("sector", "Unknown")}
Current Price: ${indicators.get("current_price")}

=== PRE-COMPUTED SIGNAL METRICS ===
composite_score: {composite_score}  (0=very bearish, 1=very bullish)
bullish_agents: {bullish_count}/4
bearish_agents: {bearish_count}/4
REQUIRED action: {suggested_action}
REQUIRED confidence: {conf}
REQUIRED overall_score: {composite_score}

=== NEWS AGENT ===
Tone: {news.get("overall_tone")} | Summary: {news.get("summary")}
Catalysts: {json.dumps(news.get("catalysts", []))}
Risk flags: {json.dumps(news.get("risk_flags", []))}

=== FINANCIAL AGENT ===
Valuation: {financial.get("valuation")} | Growth: {financial.get("growth_outlook")} | Health: {financial.get("financial_health")}
P/E={metrics.get("pe_ratio")}, Forward P/E={metrics.get("forward_pe")}, Revenue Growth={metrics.get("revenue_growth")},
Profit Margin={metrics.get("profit_margin")}, Beta={metrics.get("beta")}
Analyst rec={metrics.get("analyst_recommendation")}, Analyst target=${metrics.get("target_price")}
Summary: {financial.get("summary")}

=== SENTIMENT AGENT ===
Score: {sentiment.get("score")} ({sentiment.get("label")}) | Institutional: {sentiment.get("institutional_bias")}
Themes: {json.dumps(sentiment.get("key_themes", []))}
Summary: {sentiment.get("summary")}

=== TECHNICAL AGENT ===
Trend: {technical.get("trend")} | Technical score: {technical.get("technical_score")}
RSI={indicators.get("rsi_14")}, MACD histogram={indicators.get("macd_histogram")}
EMA50={indicators.get("ema_50")}, EMA200={indicators.get("ema_200")}
Support=${indicators.get("support")}, Resistance=${indicators.get("resistance")}
Entry zone: {technical.get("entry_zone")} | Risk zone: {technical.get("risk_zone")}
Summary: {technical.get("summary")}

INSTRUCTIONS:
1. Use action="{suggested_action}" and confidence={conf} exactly — do not change these.
2. Set overall_score={composite_score} exactly.
3. Write a decisive thesis — state the dominant reason to act, no hedging.
4. Provide specific price targets with numbers from analyst data or your own estimate.
5. Produce the JSON report now.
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
        # Hard-enforce the computed values
        result["action"] = suggested_action
        result["confidence"] = conf
        result["overall_score"] = composite_score
        return result
    except Exception:
        return {
            "action": suggested_action,
            "allocation_pct": 10 if "BUY" in suggested_action else 0,
            "confidence": conf,
            "time_horizon": "Medium-term (3-12mo)",
            "price_target": metrics.get("target_price"),
            "thesis": f"Composite signal score {composite_score:.2f} with {bullish_count}/4 agents bullish supports {suggested_action}.",
            "bull_case": "Upside driven by dominant bullish signals.",
            "bear_case": "Downside if key risks materialize.",
            "key_catalysts": news.get("catalysts", []),
            "key_risks": news.get("risk_flags", []),
            "risk_level": "Medium",
            "overall_score": composite_score,
        }
