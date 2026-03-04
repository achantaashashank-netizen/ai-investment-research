"""
News fetching tools using yfinance's built-in news endpoint.
"""
import yfinance as yf
from langchain_core.tools import tool


@tool
def fetch_recent_news(ticker: str, max_articles: int = 10) -> dict:
    """Fetch recent financial news headlines for a stock ticker."""
    try:
        t = yf.Ticker(ticker.upper())
        news = t.news or []

        articles = []
        for item in news[:max_articles]:
            content = item.get("content", {})
            title = content.get("title", item.get("title", "No title"))
            summary = content.get("summary", "")
            provider = content.get("provider", {})
            if isinstance(provider, dict):
                source = provider.get("displayName", "Unknown")
            else:
                source = str(provider)
            pub_date = content.get("pubDate", "")
            url = content.get("canonicalUrl", {})
            if isinstance(url, dict):
                link = url.get("url", "")
            else:
                link = str(url)

            articles.append({
                "title": title,
                "summary": summary[:300] if summary else "",
                "source": source,
                "published": pub_date,
                "url": link,
            })

        return {
            "ticker": ticker.upper(),
            "article_count": len(articles),
            "articles": articles,
        }
    except Exception as e:
        return {"error": str(e), "ticker": ticker, "articles": []}
