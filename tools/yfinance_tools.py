"""
Pure data-fetching tools using yfinance.
No Claude calls here — just data retrieval used by agents.
"""
import yfinance as yf
import pandas as pd
from typing import Optional
from langchain_core.tools import tool


@tool
def get_stock_info(ticker: str) -> dict:
    """Fetch key fundamental metrics for a stock ticker."""
    try:
        t = yf.Ticker(ticker.upper())
        info = t.info
        return {
            "ticker": ticker.upper(),
            "company_name": info.get("longName", ticker),
            "sector": info.get("sector", "Unknown"),
            "industry": info.get("industry", "Unknown"),
            "market_cap": info.get("marketCap"),
            "pe_ratio": info.get("trailingPE"),
            "forward_pe": info.get("forwardPE"),
            "price_to_book": info.get("priceToBook"),
            "price_to_sales": info.get("priceToSalesTrailing12Months"),
            "ev_to_ebitda": info.get("enterpriseToEbitda"),
            "dividend_yield": info.get("dividendYield"),
            "beta": info.get("beta"),
            "52w_high": info.get("fiftyTwoWeekHigh"),
            "52w_low": info.get("fiftyTwoWeekLow"),
            "current_price": info.get("currentPrice") or info.get("regularMarketPrice"),
            "target_mean_price": info.get("targetMeanPrice"),
            "analyst_recommendation": info.get("recommendationKey"),
            "short_ratio": info.get("shortRatio"),
            "description": (info.get("longBusinessSummary") or "")[:500],
        }
    except Exception as e:
        return {"error": str(e), "ticker": ticker}


@tool
def get_financials(ticker: str) -> dict:
    """Fetch income statement, balance sheet highlights and growth metrics."""
    try:
        t = yf.Ticker(ticker.upper())
        info = t.info
        fin = t.financials  # annual income statement

        revenue_growth = info.get("revenueGrowth")
        earnings_growth = info.get("earningsGrowth")

        # Get last 2 years of revenue if available
        revenues = []
        if fin is not None and not fin.empty and "Total Revenue" in fin.index:
            rev_row = fin.loc["Total Revenue"]
            revenues = [
                {"year": str(col.year), "value": int(v)}
                for col, v in rev_row.items()
                if pd.notna(v)
            ][:4]

        return {
            "ticker": ticker.upper(),
            "revenue_growth_yoy": revenue_growth,
            "earnings_growth_yoy": earnings_growth,
            "profit_margin": info.get("profitMargins"),
            "operating_margin": info.get("operatingMargins"),
            "return_on_equity": info.get("returnOnEquity"),
            "return_on_assets": info.get("returnOnAssets"),
            "debt_to_equity": info.get("debtToEquity"),
            "current_ratio": info.get("currentRatio"),
            "free_cashflow": info.get("freeCashflow"),
            "total_cash": info.get("totalCash"),
            "total_debt": info.get("totalDebt"),
            "revenue_history": revenues,
            "eps_trailing": info.get("trailingEps"),
            "eps_forward": info.get("forwardEps"),
        }
    except Exception as e:
        return {"error": str(e), "ticker": ticker}


@tool
def get_price_history(ticker: str, period: str = "1y") -> dict:
    """Fetch OHLCV price history. Period: 1mo, 3mo, 6mo, 1y, 2y."""
    try:
        t = yf.Ticker(ticker.upper())
        hist = t.history(period=period)
        if hist.empty:
            return {"error": "No price data", "ticker": ticker}

        closes = hist["Close"].tolist()
        dates = [str(d.date()) for d in hist.index]
        volumes = hist["Volume"].tolist()

        return {
            "ticker": ticker.upper(),
            "period": period,
            "dates": dates[-30:],        # last 30 for context
            "closes": [round(c, 2) for c in closes[-30:]],
            "volumes": volumes[-30:],
            "current_price": round(closes[-1], 2),
            "price_30d_ago": round(closes[-30], 2) if len(closes) >= 30 else None,
            "price_1y_ago": round(closes[0], 2),
            "return_1y": round((closes[-1] / closes[0] - 1) * 100, 2),
            "return_1m": round((closes[-1] / closes[-21] - 1) * 100, 2) if len(closes) >= 21 else None,
            "all_closes": [round(c, 2) for c in closes],
            "all_dates": dates,
        }
    except Exception as e:
        return {"error": str(e), "ticker": ticker}
