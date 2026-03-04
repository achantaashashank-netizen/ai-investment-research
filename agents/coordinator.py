"""
Coordinator Agent — orchestrates all specialized agents and streams progress via an asyncio queue.
"""
import asyncio
import json
import traceback
from agents.news_agent import run_news_agent
from agents.financial_agent import run_financial_agent
from agents.sentiment_agent import run_sentiment_agent
from agents.technical_agent import run_technical_agent
from agents.portfolio_agent import run_portfolio_agent


async def run_research(ticker: str, query: str, queue: asyncio.Queue) -> dict:
    """
    Full research pipeline. Puts SSE events into `queue`.
    Returns the complete assembled report dict.
    """

    async def emit(event: str, agent: str = "", message: str = "", data: dict = None):
        payload = {"event": event, "agent": agent, "message": message}
        if data:
            payload["data"] = data
        await queue.put(json.dumps(payload))

    ticker = ticker.upper().strip()

    try:
        await emit("start", message=f"Starting research on {ticker}...")

        # ── Phase 1: Parallel agents ──────────────────────────────────────────
        await emit("agent_start", "news", "Scanning recent news headlines...")
        await emit("agent_start", "financial", "Pulling fundamental data from market APIs...")
        await emit("agent_start", "technical", "Computing technical indicators (RSI, MACD, EMA)...")

        news_task = asyncio.create_task(run_news_agent(ticker))
        financial_task = asyncio.create_task(run_financial_agent(ticker))
        technical_task = asyncio.create_task(run_technical_agent(ticker))

        news_result, financial_result, technical_result = await asyncio.gather(
            news_task, financial_task, technical_task
        )

        await emit("agent_done", "news",
                   f"Found {len(news_result.get('raw_articles', []))} articles · Tone: {news_result.get('overall_tone')}",
                   {"summary": news_result.get("summary", "")})

        await emit("agent_done", "financial",
                   f"Valuation: {financial_result.get('valuation')} · Growth: {financial_result.get('growth_outlook')}",
                   {"summary": financial_result.get("summary", "")})

        await emit("agent_done", "technical",
                   f"Trend: {technical_result.get('trend')} · RSI: {technical_result.get('raw_indicators', {}).get('rsi_14')}",
                   {"summary": technical_result.get("summary", "")})

        # ── Phase 2: Sentiment (depends on news + financial) ─────────────────
        await emit("agent_start", "sentiment", "Analyzing market sentiment and investor mood...")
        sentiment_result = await run_sentiment_agent(ticker, news_result, financial_result)
        await emit("agent_done", "sentiment",
                   f"Sentiment: {sentiment_result.get('label')} (score: {sentiment_result.get('score', 0):.2f})",
                   {"summary": sentiment_result.get("summary", "")})

        # ── Phase 3: Compute objective composite score ────────────────────────
        # Map each agent output to a 0-1 bullish score, then weight them
        tone_map  = {"Very Bullish": 0.90, "Bullish": 0.72, "Neutral": 0.50,
                     "Bearish": 0.28, "Very Bearish": 0.10}
        val_map   = {"Undervalued": 0.90, "Fair": 0.65, "Premium": 0.55, "Overvalued": 0.30}
        growth_map = {"Strong": 0.85, "Moderate": 0.60, "Weak": 0.35, "Declining": 0.15}

        news_score  = tone_map.get(news_result.get("overall_tone", "Neutral"), 0.50)
        tech_score  = float(technical_result.get("technical_score", 0.50))
        sent_score  = float(sentiment_result.get("score", 0.50))
        val_score   = val_map.get(financial_result.get("valuation", "Fair"), 0.55)
        grow_score  = growth_map.get(financial_result.get("growth_outlook", "Moderate"), 0.60)
        fin_score   = (val_score + grow_score) / 2

        composite_score = round(
            news_score  * 0.20 +
            tech_score  * 0.25 +
            sent_score  * 0.25 +
            fin_score   * 0.30,
            3
        )

        # Count how many agents lean bullish (score > 0.55)
        bullish_count = sum(1 for s in [news_score, tech_score, sent_score, fin_score] if s > 0.55)
        bearish_count = sum(1 for s in [news_score, tech_score, sent_score, fin_score] if s < 0.45)

        # ── Phase 4: Portfolio synthesis ──────────────────────────────────────
        await emit("agent_start", "portfolio",
                   f"Synthesizing signals (composite score: {composite_score:.2f}, "
                   f"{bullish_count}/4 agents bullish)...")
        portfolio_result = await run_portfolio_agent(
            ticker=ticker,
            query=query,
            news=news_result,
            financial=financial_result,
            sentiment=sentiment_result,
            technical=technical_result,
            composite_score=composite_score,
            bullish_count=bullish_count,
            bearish_count=bearish_count,
        )
        await emit("agent_done", "portfolio",
                   f"Recommendation: {portfolio_result.get('action')} · Confidence: {portfolio_result.get('confidence', 0):.0%}",
                   {"thesis": portfolio_result.get("thesis", "")})

        # ── Assemble final report ──────────────────────────────────────────────
        company_name = financial_result.get("metrics", {}).get("company_name", ticker)
        current_price = technical_result.get("raw_indicators", {}).get("current_price")

        report = {
            "ticker": ticker,
            "company_name": company_name,
            "query": query,
            "current_price": current_price,
            "news": news_result,
            "fundamental": financial_result,
            "sentiment": sentiment_result,
            "technical": technical_result,
            "recommendation": portfolio_result,
        }

        await emit("report_ready", message="Research complete!", data=report)
        await queue.put("__DONE__")
        return report

    except Exception as e:
        tb = traceback.format_exc()
        await emit("error", message=f"Research failed: {str(e)}")
        await queue.put("__DONE__")
        raise
