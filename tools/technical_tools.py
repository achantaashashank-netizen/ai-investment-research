"""
Technical analysis computation tools using the `ta` library.
"""
import pandas as pd
import ta
import yfinance as yf
from langchain_core.tools import tool


@tool
def compute_technical_indicators(ticker: str, period: str = "1y") -> dict:
    """
    Compute RSI, MACD, EMA, Bollinger Bands, ATR, ADX for a ticker.
    Returns indicator values and derived signals.
    """
    try:
        t = yf.Ticker(ticker.upper())
        hist = t.history(period=period)
        if hist.empty or len(hist) < 30:
            return {"error": "Insufficient price data", "ticker": ticker}

        df = hist[["Open", "High", "Low", "Close", "Volume"]].copy()
        df.columns = ["open", "high", "low", "close", "volume"]
        df = df.dropna()

        close = df["close"]
        high  = df["high"]
        low   = df["low"]

        # RSI
        rsi_ind = ta.momentum.RSIIndicator(close=close, window=14)
        rsi_val = round(float(rsi_ind.rsi().iloc[-1]), 1)

        # MACD
        macd_ind = ta.trend.MACD(close=close, window_slow=26, window_fast=12, window_sign=9)
        macd_val      = round(float(macd_ind.macd().iloc[-1]), 4)
        macd_sig_val  = round(float(macd_ind.macd_signal().iloc[-1]), 4)
        macd_hist_val = round(float(macd_ind.macd_diff().iloc[-1]), 4)

        # EMAs
        ema20_val  = round(float(ta.trend.EMAIndicator(close=close, window=20).ema_indicator().iloc[-1]), 2)
        ema50_val  = round(float(ta.trend.EMAIndicator(close=close, window=50).ema_indicator().iloc[-1]), 2)
        ema200_series = ta.trend.EMAIndicator(close=close, window=200).ema_indicator()
        ema200_val = round(float(ema200_series.dropna().iloc[-1]), 2) if not ema200_series.dropna().empty else None

        # Bollinger Bands
        bb_ind   = ta.volatility.BollingerBands(close=close, window=20, window_dev=2)
        bb_upper = round(float(bb_ind.bollinger_hband().iloc[-1]), 2)
        bb_mid   = round(float(bb_ind.bollinger_mavg().iloc[-1]), 2)
        bb_lower = round(float(bb_ind.bollinger_lband().iloc[-1]), 2)
        bb_pct   = round(float(bb_ind.bollinger_pband().iloc[-1]), 3)

        # ATR
        atr_val = round(float(
            ta.volatility.AverageTrueRange(high=high, low=low, close=close, window=14)
            .average_true_range().iloc[-1]
        ), 2)

        # ADX
        adx_val = round(float(
            ta.trend.ADXIndicator(high=high, low=low, close=close, window=14)
            .adx().iloc[-1]
        ), 1)

        current_price = round(float(close.iloc[-1]), 2)
        high_52w = round(float(close.max()), 2)
        low_52w  = round(float(close.min()), 2)

        trend       = "Uptrend" if current_price > ema50_val else "Downtrend"
        rsi_signal  = "Overbought" if rsi_val > 70 else "Oversold" if rsi_val < 30 else "Neutral"
        macd_signal = "Bullish" if macd_hist_val > 0 else "Bearish"
        above_200ema = (current_price > ema200_val) if ema200_val else None

        return {
            "ticker": ticker.upper(),
            "current_price": current_price,
            "rsi_14": rsi_val,
            "rsi_signal": rsi_signal,
            "macd": macd_val,
            "macd_signal_line": macd_sig_val,
            "macd_histogram": macd_hist_val,
            "macd_signal": macd_signal,
            "ema_20": ema20_val,
            "ema_50": ema50_val,
            "ema_200": ema200_val,
            "bb_upper": bb_upper,
            "bb_mid": bb_mid,
            "bb_lower": bb_lower,
            "bb_pct": bb_pct,
            "atr_14": atr_val,
            "adx_14": adx_val,
            "support": low_52w,
            "resistance": high_52w,
            "trend": trend,
            "above_200ema": above_200ema,
        }
    except Exception as e:
        return {"error": str(e), "ticker": ticker}
