"""
Financial Data Agent — analyzes fundamentals and produces investment-relevant metrics.
"""
import os
import json
from langchain_anthropic import ChatAnthropic
from langchain_core.messages import HumanMessage, SystemMessage
from tools.yfinance_tools import get_stock_info, get_financials

SYSTEM_PROMPT = """You are a decisive fundamental analyst. Assess the stock and commit to a clear verdict.

PROFITABILITY SCORE RULES — apply strictly:
- Revenue growth > 30% + profit margin > 20% + analyst strong buy → 0.80-0.95
- Revenue growth 10-30% + profit margin > 10% → 0.65-0.79
- Revenue growth 0-10% + decent margins → 0.50-0.64
- Flat or declining revenue or thin margins → 0.35-0.49
- Declining revenue + losses → 0.10-0.34

VALUATION RULES:
- Forward P/E < 15 with strong growth → Undervalued
- Forward P/E 15-25 moderate growth → Fair
- Forward P/E 25-40 high growth → Premium (justified by growth)
- Forward P/E > 40 slowing growth → Overvalued

Always respond in valid JSON:
{
  "valuation": "Undervalued|Fair|Premium|Overvalued",
  "growth_outlook": "Strong|Moderate|Weak|Declining",
  "financial_health": "Excellent|Good|Fair|Poor",
  "key_strengths": ["specific strength with data point"],
  "key_risks": ["specific risk with data point"],
  "summary": "2-3 sentence direct verdict on the fundamental investment case",
  "pe_assessment": "One sentence: is the valuation justified by growth?",
  "revenue_trend": "Growing|Stable|Declining",
  "profitability_score": 0.0
}
profitability_score: follow the rules above strictly. Do not default to 0.5."""


async def run_financial_agent(ticker: str) -> dict:
    llm = ChatAnthropic(
        model="claude-sonnet-4-6",
        api_key=os.environ["ANTHROPIC_API_KEY"],
        max_tokens=1024,
    )

    # Fetch data with tools
    info_data = get_stock_info.invoke({"ticker": ticker})
    fin_data = get_financials.invoke({"ticker": ticker})

    analysis_prompt = f"""
Analyze the fundamentals for {ticker}:

STOCK INFO:
{json.dumps(info_data, indent=2)}

FINANCIALS:
{json.dumps(fin_data, indent=2)}

Return a JSON analysis as specified. Be concise and precise.
If data is missing, make reasonable assessments based on available data.
"""

    final_msg = await llm.ainvoke([
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=analysis_prompt),
    ])

    try:
        text = final_msg.content
        start = text.find("{")
        end = text.rfind("}") + 1
        result = json.loads(text[start:end])
    except Exception:
        result = {
            "valuation": "Unknown",
            "growth_outlook": "Unknown",
            "financial_health": "Unknown",
            "key_strengths": [],
            "key_risks": [],
            "summary": "Financial data analysis unavailable.",
            "pe_assessment": "N/A",
            "revenue_trend": "Unknown",
            "profitability_score": 0.5,
        }

    # Attach raw metrics for frontend display
    result["metrics"] = {
        "current_price": info_data.get("current_price"),
        "market_cap": info_data.get("market_cap"),
        "pe_ratio": info_data.get("pe_ratio"),
        "forward_pe": info_data.get("forward_pe"),
        "revenue_growth": fin_data.get("revenue_growth_yoy"),
        "profit_margin": fin_data.get("profit_margin"),
        "debt_to_equity": fin_data.get("debt_to_equity"),
        "beta": info_data.get("beta"),
        "52w_high": info_data.get("52w_high"),
        "52w_low": info_data.get("52w_low"),
        "analyst_recommendation": info_data.get("analyst_recommendation"),
        "target_price": info_data.get("target_mean_price"),
        "company_name": info_data.get("company_name"),
        "sector": info_data.get("sector"),
    }
    return result
