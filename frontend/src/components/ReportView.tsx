import React from "react";
import { FinalReport } from "../types";

function fmt(n: number | null | undefined, prefix = "", suffix = "", decimals = 1): string {
  if (n == null) return "N/A";
  return `${prefix}${n.toFixed(decimals)}${suffix}`;
}

function fmtLarge(n: number | null | undefined): string {
  if (n == null) return "N/A";
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  return `$${n.toLocaleString()}`;
}

const ACTION_COLORS: Record<string, string> = {
  "STRONG BUY": "text-emerald-400 bg-emerald-400/10 border-emerald-500",
  "BUY": "text-green-400 bg-green-400/10 border-green-500",
  "HOLD": "text-yellow-400 bg-yellow-400/10 border-yellow-500",
  "SELL": "text-orange-400 bg-orange-400/10 border-orange-500",
  "STRONG SELL": "text-red-400 bg-red-400/10 border-red-500",
};

const SENTIMENT_COLORS: Record<string, string> = {
  "Very Bullish": "text-emerald-400",
  "Bullish": "text-green-400",
  "Neutral": "text-yellow-400",
  "Bearish": "text-orange-400",
  "Very Bearish": "text-red-400",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-slate-800 rounded-xl p-5 border border-slate-700">
      <h3 className="text-slate-300 font-semibold text-sm uppercase tracking-wider mb-4">{title}</h3>
      {children}
    </div>
  );
}

function Pill({ text, color = "bg-slate-700 text-slate-300" }: { text: string; color?: string }) {
  return <span className={`inline-block px-2 py-0.5 rounded text-xs ${color}`}>{text}</span>;
}

export const ReportView: React.FC<{ report: FinalReport }> = ({ report }) => {
  const rec = report.recommendation;
  const fin = report.fundamental;
  const sent = report.sentiment;
  const tech = report.technical;
  const news = report.news;
  const ind = tech.raw_indicators;
  const metrics = fin.metrics;
  const actionColor = ACTION_COLORS[rec.action] ?? "text-white bg-slate-700 border-slate-600";

  return (
    <div className="space-y-4">
      {/* ── Header ── */}
      <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl font-bold text-white">{report.ticker}</h2>
              <span className="text-slate-400 text-lg">{report.company_name}</span>
            </div>
            <p className="text-slate-500 text-sm mt-1">{metrics.sector} · {rec.time_horizon}</p>
            {report.current_price && (
              <p className="text-slate-300 text-xl font-semibold mt-2">
                ${report.current_price.toFixed(2)}
                {metrics.target_price && (
                  <span className="text-slate-500 text-sm ml-2">
                    → Target: ${metrics.target_price.toFixed(0)}
                  </span>
                )}
              </p>
            )}
          </div>

          {/* Action badge */}
          <div className={`border-2 rounded-2xl px-6 py-4 text-center ${actionColor}`}>
            <p className="text-2xl font-bold">{rec.action}</p>
            <p className="text-sm mt-1 opacity-80">Confidence: {(rec.confidence * 100).toFixed(0)}%</p>
            <p className="text-sm mt-0.5 opacity-70">Allocation: {rec.allocation_pct}%</p>
          </div>
        </div>

        {/* Thesis */}
        <div className="mt-4 bg-slate-900/60 rounded-lg p-4">
          <p className="text-slate-300 text-sm leading-relaxed">{rec.thesis}</p>
        </div>

        {/* Score bar */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-slate-500 text-xs">Very Bearish</span>
            <span className="text-slate-400 text-xs font-semibold">Overall Score: {(rec.overall_score * 100).toFixed(0)}/100</span>
            <span className="text-slate-500 text-xs">Very Bullish</span>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-2.5">
            <div
              className="h-2.5 rounded-full bg-gradient-to-r from-red-500 via-yellow-500 to-emerald-500 transition-all"
              style={{ width: `${(rec.overall_score * 100).toFixed(0)}%` }}
            />
          </div>
        </div>
      </div>

      {/* ── 4-column agent summary ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">📰 News Tone</p>
          <p className={`font-bold text-lg ${SENTIMENT_COLORS[news.overall_tone] ?? "text-white"}`}>
            {news.overall_tone}
          </p>
          <p className="text-slate-500 text-xs mt-1">{news.raw_articles?.length ?? 0} articles analyzed</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">📊 Fundamentals</p>
          <p className="font-bold text-lg text-white">{fin.valuation}</p>
          <p className="text-slate-500 text-xs mt-1">Growth: {fin.growth_outlook}</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">💬 Sentiment</p>
          <p className={`font-bold text-lg ${SENTIMENT_COLORS[sent.label] ?? "text-white"}`}>{sent.label}</p>
          <p className="text-slate-500 text-xs mt-1">Score: {(sent.score * 100).toFixed(0)}/100</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">📈 Technical</p>
          <p className="font-bold text-lg text-white">{tech.trend}</p>
          <p className="text-slate-500 text-xs mt-1">RSI: {ind.rsi_14 ?? "N/A"}</p>
        </div>
      </div>

      {/* ── Key metrics grid ── */}
      <Section title="Key Metrics">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Market Cap", value: fmtLarge(metrics.market_cap) },
            { label: "P/E Ratio", value: fmt(metrics.pe_ratio, "", "x") },
            { label: "Forward P/E", value: fmt(metrics.forward_pe, "", "x") },
            { label: "Revenue Growth", value: metrics.revenue_growth != null ? `${(metrics.revenue_growth * 100).toFixed(1)}%` : "N/A" },
            { label: "Profit Margin", value: metrics.profit_margin != null ? `${(metrics.profit_margin * 100).toFixed(1)}%` : "N/A" },
            { label: "Debt/Equity", value: fmt(metrics.debt_to_equity, "", "x") },
            { label: "Beta", value: fmt(metrics.beta, "", "", 2) },
            { label: "52W Range", value: metrics["52w_low"] && metrics["52w_high"] ? `$${metrics["52w_low"]?.toFixed(0)} – $${metrics["52w_high"]?.toFixed(0)}` : "N/A" },
          ].map(({ label, value }) => (
            <div key={label}>
              <p className="text-slate-500 text-xs mb-0.5">{label}</p>
              <p className="text-white font-semibold">{value}</p>
            </div>
          ))}
        </div>
        {metrics.analyst_recommendation && (
          <div className="mt-4 pt-4 border-t border-slate-700">
            <p className="text-slate-500 text-xs mb-1">Analyst Consensus</p>
            <Pill
              text={metrics.analyst_recommendation.toUpperCase()}
              color="bg-blue-900/50 text-blue-300"
            />
          </div>
        )}
      </Section>

      {/* ── Technical indicators ── */}
      <Section title="Technical Indicators">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
          {[
            { label: "RSI (14)", value: `${ind.rsi_14 ?? "N/A"}`, note: tech.rsi_interpretation },
            { label: "Trend", value: tech.trend, note: tech.momentum },
            { label: "MACD Signal", value: tech.raw_indicators.macd_histogram != null ? (tech.raw_indicators.macd_histogram > 0 ? "Bullish" : "Bearish") : "N/A", note: tech.macd_interpretation },
            { label: "EMA 50", value: fmt(ind.ema_50, "$", "", 2), note: ind.current_price && ind.ema_50 ? (ind.current_price > ind.ema_50 ? "Price above" : "Price below") : "" },
            { label: "EMA 200", value: fmt(ind.ema_200, "$", "", 2), note: ind.current_price && ind.ema_200 ? (ind.current_price > ind.ema_200 ? "Price above" : "Price below") : "" },
            { label: "ADX (14)", value: `${ind.adx_14 ?? "N/A"}`, note: ind.adx_14 ? (ind.adx_14 > 25 ? "Strong trend" : "Weak trend") : "" },
          ].map(({ label, value, note }) => (
            <div key={label}>
              <p className="text-slate-500 text-xs mb-0.5">{label}</p>
              <p className="text-white font-semibold">{value}</p>
              {note && <p className="text-slate-500 text-xs">{note}</p>}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-700">
          <div>
            <p className="text-slate-500 text-xs mb-1">Entry Zone</p>
            <p className="text-white text-sm">{tech.entry_zone}</p>
          </div>
          <div>
            <p className="text-slate-500 text-xs mb-1">Risk Zone / Stop</p>
            <p className="text-white text-sm">{tech.risk_zone}</p>
          </div>
        </div>
      </Section>

      {/* ── Bull / Bear cases ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Section title="Bull Case 🐂">
          <p className="text-slate-300 text-sm leading-relaxed">{rec.bull_case}</p>
          {rec.key_catalysts.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {rec.key_catalysts.map((c, i) => (
                <Pill key={i} text={c} color="bg-emerald-900/40 text-emerald-300" />
              ))}
            </div>
          )}
        </Section>
        <Section title="Bear Case 🐻">
          <p className="text-slate-300 text-sm leading-relaxed">{rec.bear_case}</p>
          {rec.key_risks.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {rec.key_risks.map((r, i) => (
                <Pill key={i} text={r} color="bg-red-900/40 text-red-300" />
              ))}
            </div>
          )}
        </Section>
      </div>

      {/* ── News headlines ── */}
      {news.raw_articles && news.raw_articles.length > 0 && (
        <Section title="Recent Headlines">
          <div className="space-y-3">
            {news.raw_articles.slice(0, 5).map((a, i) => (
              <div key={i} className="flex items-start gap-3">
                <span className="text-slate-600 text-xs mt-0.5 shrink-0">{i + 1}</span>
                <div>
                  <p className="text-slate-300 text-sm leading-snug">{a.title}</p>
                  <p className="text-slate-600 text-xs mt-0.5">{a.source} · {a.published?.slice(0, 10)}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* ── Sentiment themes ── */}
      {sent.key_themes?.length > 0 && (
        <Section title="Market Sentiment Themes">
          <div className="flex flex-wrap gap-2 mb-3">
            {sent.key_themes.map((t, i) => (
              <Pill key={i} text={t} color="bg-blue-900/40 text-blue-300" />
            ))}
          </div>
          <p className="text-slate-400 text-sm">{sent.summary}</p>
          {sent.contrarian_note && (
            <p className="text-amber-400 text-xs mt-2 italic">⚠️ {sent.contrarian_note}</p>
          )}
        </Section>
      )}

      {/* Disclaimer */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <p className="text-slate-600 text-xs">
          ⚠️ This report is generated by AI agents for informational purposes only. It does not constitute
          financial advice. Past performance does not guarantee future results. Always conduct your own
          due diligence before making investment decisions.
        </p>
      </div>
    </div>
  );
};
