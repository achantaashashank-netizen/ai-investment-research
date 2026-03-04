import os
import json
import asyncio
import sys
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import List

import anthropic

router = APIRouter()

SYSTEM_PROMPT = """You are an expert stock market analyst and financial educator with 20+ years of experience.
You have deep knowledge of:
- Stock valuation (P/E, P/B, EV/EBITDA, DCF, PEG ratios)
- Technical analysis (RSI, MACD, Bollinger Bands, moving averages, candlestick patterns, support/resistance)
- Fundamental analysis (income statements, balance sheets, cash flow, ratio analysis)
- Market concepts (indices, sectors, ETFs, options, bonds, futures, short selling, dividends)
- Investment strategies (value investing, growth investing, momentum, dividend investing, dollar-cost averaging)
- Risk management (position sizing, stop-loss, portfolio diversification, correlation)
- Macroeconomic factors (interest rates, inflation, Fed policy, earnings seasons, sector rotation)
- Crypto, REITs, commodities, and global markets

You have real-time data tools. Use them whenever the user asks about:
- Current stock prices, market cap, or recent performance
- Live fundamental metrics (P/E, revenue, margins, debt, EPS)
- Recent news or analyst ratings for a specific company
- Technical indicators for a specific stock (RSI, MACD, trend)

For conceptual or educational questions, answer directly from your expert knowledge — no tools needed.

Response style:
- Be concise, direct, and actionable
- Use data and numbers when available from tools
- Format with markdown (bold, bullets, tables) for readability
- For multi-part questions, structure your answer clearly
- Always note: "This is not financial advice" at the end of investment recommendations

Never refuse to answer stock market questions. If you're uncertain, say so clearly."""

TOOLS = [
    {
        "name": "get_stock_info",
        "description": "Get current stock price, market cap, P/E ratio, forward P/E, 52-week range, beta, analyst recommendation, and target price for a stock",
        "input_schema": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "Stock ticker symbol (e.g., AAPL, TSLA, MSFT, NVDA)"
                }
            },
            "required": ["ticker"]
        }
    },
    {
        "name": "get_financials",
        "description": "Get revenue growth, profit margins, operating margins, ROE, debt/equity ratio, free cash flow, EPS (trailing and forward), and financial health metrics",
        "input_schema": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "Stock ticker symbol"
                }
            },
            "required": ["ticker"]
        }
    },
    {
        "name": "get_price_history",
        "description": "Get historical price data including 1-month and 1-year returns for a stock",
        "input_schema": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "Stock ticker symbol"
                },
                "period": {
                    "type": "string",
                    "description": "Period: 1mo, 3mo, 6mo, 1y, 2y",
                    "default": "1y"
                }
            },
            "required": ["ticker"]
        }
    },
    {
        "name": "fetch_recent_news",
        "description": "Get recent financial news headlines and summaries for a stock",
        "input_schema": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "Stock ticker symbol"
                },
                "max_articles": {
                    "type": "integer",
                    "description": "Maximum number of articles to return (default 5)",
                    "default": 5
                }
            },
            "required": ["ticker"]
        }
    },
    {
        "name": "compute_technical_indicators",
        "description": "Compute RSI, MACD, EMA (20/50/200), Bollinger Bands, ATR, and ADX technical indicators for a stock",
        "input_schema": {
            "type": "object",
            "properties": {
                "ticker": {
                    "type": "string",
                    "description": "Stock ticker symbol"
                },
                "period": {
                    "type": "string",
                    "description": "Historical period for calculation: 1y, 2y",
                    "default": "1y"
                }
            },
            "required": ["ticker"]
        }
    }
]

TOOL_LABELS = {
    "get_stock_info": lambda inp: f"Fetching stock data for {inp.get('ticker', '')}...",
    "get_financials": lambda inp: f"Loading financials for {inp.get('ticker', '')}...",
    "get_price_history": lambda inp: f"Getting price history for {inp.get('ticker', '')}...",
    "fetch_recent_news": lambda inp: f"Fetching latest news for {inp.get('ticker', '')}...",
    "compute_technical_indicators": lambda inp: f"Computing technical indicators for {inp.get('ticker', '')}...",
}


def _execute_tool(tool_name: str, tool_input: dict) -> str:
    # Ensure project root is in path for tool imports
    project_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__))))
    if project_root not in sys.path:
        sys.path.insert(0, project_root)

    try:
        from tools.yfinance_tools import get_stock_info, get_financials, get_price_history
        from tools.news_tools import fetch_recent_news
        from tools.technical_tools import compute_technical_indicators

        dispatch = {
            "get_stock_info": get_stock_info,
            "get_financials": get_financials,
            "get_price_history": get_price_history,
            "fetch_recent_news": fetch_recent_news,
            "compute_technical_indicators": compute_technical_indicators,
        }

        fn = dispatch.get(tool_name)
        if fn is None:
            return f"Unknown tool: {tool_name}"

        result = fn.invoke(tool_input)
        return json.dumps(result) if isinstance(result, dict) else str(result)
    except Exception as e:
        return f"Error fetching data: {str(e)}"


async def _run_chat(message: str, history: list, queue: asyncio.Queue):
    client = anthropic.AsyncAnthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

    # Build message history
    messages = []
    for h in history:
        messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": message})

    await queue.put(json.dumps({"event": "thinking", "message": "Thinking..."}))

    # Agentic tool loop
    while True:
        response = await client.messages.create(
            model="claude-sonnet-4-6",
            max_tokens=8096,
            system=SYSTEM_PROMPT,
            tools=TOOLS,
            messages=messages,
        )

        if response.stop_reason == "tool_use":
            tool_uses = [b for b in response.content if b.type == "tool_use"]
            tool_results = []

            for tu in tool_uses:
                label = TOOL_LABELS.get(tu.name, lambda i: f"Running {tu.name}...")(tu.input)
                await queue.put(json.dumps({
                    "event": "tool_call",
                    "tool": tu.name,
                    "message": label
                }))

                # Run tool in thread pool so it doesn't block the event loop
                result = await asyncio.get_event_loop().run_in_executor(
                    None, _execute_tool, tu.name, tu.input
                )
                tool_results.append({
                    "type": "tool_result",
                    "tool_use_id": tu.id,
                    "content": result
                })

            # Serialize content blocks to plain dicts (avoids Pydantic/SDK version conflicts)
            content_dicts = []
            for block in response.content:
                if block.type == "text":
                    content_dicts.append({"type": "text", "text": block.text})
                elif block.type == "tool_use":
                    content_dicts.append({
                        "type": "tool_use",
                        "id": block.id,
                        "name": block.name,
                        "input": block.input,
                    })
            messages.append({"role": "assistant", "content": content_dicts})
            messages.append({"role": "user", "content": tool_results})

        elif response.stop_reason in ("end_turn", "max_tokens"):
            answer = "".join(b.text for b in response.content if hasattr(b, "text"))
            await queue.put(json.dumps({"event": "answer", "text": answer}))
            break

        else:
            await queue.put(json.dumps({
                "event": "error",
                "message": f"Unexpected response from AI: {response.stop_reason}"
            }))
            break

    await queue.put("__DONE__")


class ChatMessage(BaseModel):
    role: str   # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    message: str
    history: List[ChatMessage] = []


@router.post("/chat")
async def chat_endpoint(req: ChatRequest):
    """Conversational AI endpoint for any stock market question."""
    queue: asyncio.Queue = asyncio.Queue()

    history_dicts = [{"role": h.role, "content": h.content} for h in req.history]

    async def generator():
        task = asyncio.create_task(_run_chat(req.message, history_dicts, queue))
        try:
            while True:
                try:
                    item = await asyncio.wait_for(queue.get(), timeout=90.0)
                    if item == "__DONE__":
                        break
                    yield f"data: {item}\n\n"
                except asyncio.TimeoutError:
                    yield f"data: {json.dumps({'event': 'error', 'message': 'Request timed out'})}\n\n"
                    break
        finally:
            if not task.done():
                task.cancel()

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )
