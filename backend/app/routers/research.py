import asyncio
import difflib
import json
import re
import sys
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

sys.path.insert(0, "/app")

from app.database import get_db
from app.models import ResearchReport
from app.schemas import ResearchRequest, CreateResearchResponse, ReportRef

router = APIRouter()

# ── Ticker extraction ──────────────────────────────────────────────────────────

COMPANY_MAP = {
    "apple": "AAPL", "microsoft": "MSFT", "google": "GOOGL", "alphabet": "GOOGL",
    "amazon": "AMZN", "meta": "META", "facebook": "META", "nvidia": "NVDA",
    "tesla": "TSLA", "netflix": "NFLX", "adobe": "ADBE", "salesforce": "CRM",
    "intel": "INTC", "amd": "AMD", "qualcomm": "QCOM", "broadcom": "AVGO",
    "oracle": "ORCL", "ibm": "IBM", "cisco": "CSCO", "paypal": "PYPL",
    "uber": "UBER", "lyft": "LYFT", "airbnb": "ABNB", "doordash": "DASH",
    "spotify": "SPOT", "snap": "SNAP", "pinterest": "PINS",
    "shopify": "SHOP", "block": "SQ", "palantir": "PLTR",
    "coinbase": "COIN", "robinhood": "HOOD", "sofi": "SOFI",
    "berkshire": "BRK-B", "jpmorgan": "JPM", "goldman": "GS",
    "morgan stanley": "MS", "bank of america": "BAC", "wells fargo": "WFC",
    "citigroup": "C", "visa": "V", "mastercard": "MA", "american express": "AXP",
    "exxon": "XOM", "chevron": "CVX", "johnson": "JNJ", "pfizer": "PFE",
    "moderna": "MRNA", "unitedhealth": "UNH", "walmart": "WMT", "target": "TGT",
    "costco": "COST", "home depot": "HD", "disney": "DIS",
    "comcast": "CMCSA", "at&t": "T", "verizon": "VZ", "tmobile": "TMUS",
    "boeing": "BA", "caterpillar": "CAT", "3m": "MMM", "general electric": "GE",
    "ford": "F", "general motors": "GM", "rivian": "RIVN", "lucid": "LCID",
    "nio": "NIO", "xpeng": "XPEV", "polestar": "PSNY",
    "alibaba": "BABA", "baidu": "BIDU", "tencent": "TCEHY",
    "snowflake": "SNOW", "datadog": "DDOG", "cloudflare": "NET",
    "crowdstrike": "CRWD", "palo alto": "PANW", "fortinet": "FTNT",
    "servicenow": "NOW", "workday": "WDAY", "twilio": "TWLO", "okta": "OKTA",
    "mongodb": "MDB", "confluent": "CFLT", "arista": "ANET",
    "zoom": "ZM", "docusign": "DOCU", "dropbox": "DBX",
    "hubspot": "HUBS", "asana": "ASAN", "advanced micro devices": "AMD",
}

ENGLISH_STOP = {
    "A", "I", "AN", "AM", "AS", "AT", "BE", "BY", "DO", "GO", "IF",
    "IN", "IS", "IT", "ME", "MY", "NO", "OF", "OK", "ON", "OR", "SO",
    "TO", "UP", "US", "WE", "AI", "IPO", "CEO", "CFO", "CTO", "ETF",
    "FOR", "THE", "AND", "BUT", "BUY", "SELL", "HOLD", "LONG", "SHORT",
    "VS", "NOT", "ITS", "ARE", "WAS", "HAS", "HAD", "CAN", "NOW",
    "STOCK", "SHARE", "MARKET", "PRICE", "TERM", "YEAR", "MONTH",
    "GOOD", "BEST", "BETTER", "WHICH", "BOTH", "EACH", "MORE",
}


_COMPANY_NAMES = list(COMPANY_MAP.keys())  # cached for difflib


def _fuzzy_company(word: str) -> str | None:
    """
    Fuzzy-match a single word against company names using difflib.
    Requires word length >= 5 to avoid false positives on short words.
    Also handles prefix matches (e.g. 'qualcom' → 'qualcomm').
    """
    if len(word) < 5:
        return None

    # Prefix match first: 'qualcom' starts 'qualcomm'
    for name in sorted(_COMPANY_NAMES, key=lambda x: -len(x)):
        if name.startswith(word) and len(word) >= 5:
            return COMPANY_MAP[name]

    # Fuzzy match: catches middle-of-word typos
    matches = difflib.get_close_matches(word, _COMPANY_NAMES, n=1, cutoff=0.82)
    if matches:
        return COMPANY_MAP[matches[0]]

    return None


def extract_single_ticker(text: str) -> str | None:
    """Extract one ticker from a short text fragment."""
    text = text.strip()
    t_lower = text.lower()

    # 1. $TICKER format — highest priority
    m = re.search(r'\$([A-Z]{1,5}(?:-[A-Z])?)\b', text.upper())
    if m:
        return m.group(1)

    # 2. Exact company name substring match
    for name, ticker in sorted(COMPANY_MAP.items(), key=lambda x: -len(x[0])):
        if name in t_lower:
            return ticker

    # 3. Fuzzy / prefix company name match (handles typos like "Qualcom", "Microsft")
    for word in re.findall(r'\b[a-z]{5,}\b', t_lower):
        result = _fuzzy_company(word)
        if result:
            return result

    # 4. Standalone uppercase ticker (2-5 chars, not a common English word)
    for candidate in re.findall(r'\b([A-Z]{2,5}(?:-[A-Z])?)\b', text.upper()):
        if candidate not in ENGLISH_STOP:
            return candidate

    return None


def extract_tickers(query: str) -> list[str]:
    """
    Extract 1 or 2 tickers from a natural language query.
    Returns a list with 1 ticker (normal) or 2 tickers (comparison).
    """
    q = query.strip()

    # ── Comparison patterns ────────────────────────────────────────────────────
    comparison_patterns = [
        # "compare apple and tesla", "compare AAPL vs TSLA"
        r'compare\s+(.+?)\s+(?:and|vs\.?|versus)\s+(.+?)(?:\s+(?:stock|shares?|for|to)|[?!.]|$)',
        # "apple vs tesla", "AAPL vs TSLA", "apple versus microsoft"
        r'(.+?)\s+vs\.?\s+(.+?)(?:\s+(?:stock|shares?|for|to|in)|[?!.]|$)',
        r'(.+?)\s+versus\s+(.+?)(?:\s+(?:stock|shares?|for|to)|[?!.]|$)',
        # "between apple and tesla"
        r'between\s+(.+?)\s+and\s+(.+?)(?:\s+(?:stock|shares?|for|to)|[?!.]|$)',
        # "which is better apple or tesla"
        r'(?:which|what).*?(?:better|prefer|choose|pick)\s+(.+?)\s+or\s+(.+?)(?:[?!.]|$)',
        # "apple or tesla" at the end (short form)
        r'(.+?)\s+or\s+(.+?)\s*[?!.]?\s*$',
    ]

    for pattern in comparison_patterns:
        m = re.search(pattern, q, re.IGNORECASE)
        if m:
            t1 = extract_single_ticker(m.group(1))
            t2 = extract_single_ticker(m.group(2))
            if t1 and t2 and t1 != t2:
                return [t1, t2]

    # ── Single ticker ──────────────────────────────────────────────────────────
    single = extract_single_ticker(q)
    return [single] if single else ["UNKNOWN"]


# ── Routes ─────────────────────────────────────────────────────────────────────

@router.post("/research", response_model=CreateResearchResponse)
def create_research(req: ResearchRequest, db: Session = Depends(get_db)):
    """
    Create one or two research jobs.
    If the query asks to compare two stocks, creates 2 jobs and returns comparison=True.
    """
    if req.ticker:
        tickers = [req.ticker.upper().strip()]
    else:
        tickers = extract_tickers(req.query)

    reports = []
    for ticker in tickers[:2]:  # max 2
        row = ResearchReport(ticker=ticker, query=req.query, status="pending")
        db.add(row)
        db.commit()
        db.refresh(row)
        reports.append(ReportRef(id=row.id, ticker=row.ticker))

    return CreateResearchResponse(
        reports=reports,
        query=req.query,
        comparison=len(reports) > 1,
    )


@router.get("/research/{report_id}/stream")
async def stream_research(report_id: int, db: Session = Depends(get_db)):
    """SSE endpoint — streams agent progress events for a single research job."""
    report = db.query(ResearchReport).filter(ResearchReport.id == report_id).first()
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    ticker = report.ticker
    query = report.query

    report.status = "running"
    db.commit()

    queue: asyncio.Queue = asyncio.Queue()

    async def generator():
        from agents.coordinator import run_research
        research_task = asyncio.create_task(run_research(ticker, query, queue))

        from app.database import SessionLocal
        async_db = SessionLocal()

        try:
            while True:
                try:
                    item = await asyncio.wait_for(queue.get(), timeout=120.0)
                except asyncio.TimeoutError:
                    yield "data: {\"event\": \"error\", \"message\": \"Timeout\"}\n\n"
                    break

                if item == "__DONE__":
                    break

                yield f"data: {item}\n\n"

                try:
                    parsed = json.loads(item)
                    if parsed.get("event") == "report_ready" and parsed.get("data"):
                        report_data = parsed["data"]
                        row = async_db.query(ResearchReport).filter(ResearchReport.id == report_id).first()
                        if row:
                            row.status = "done"
                            row.news_output = json.dumps(report_data.get("news", {}))
                            row.financial_output = json.dumps(report_data.get("fundamental", {}))
                            row.sentiment_output = json.dumps(report_data.get("sentiment", {}))
                            row.technical_output = json.dumps(report_data.get("technical", {}))
                            row.final_report = json.dumps(report_data.get("recommendation", {}))
                            async_db.commit()
                    elif parsed.get("event") == "error":
                        row = async_db.query(ResearchReport).filter(ResearchReport.id == report_id).first()
                        if row:
                            row.status = "error"
                            row.error_message = parsed.get("message", "Unknown error")
                            async_db.commit()
                except Exception:
                    pass

        finally:
            async_db.close()
            if not research_task.done():
                research_task.cancel()

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )
