import React from "react";
import { FinalReport } from "../types";

// ── helpers ───────────────────────────────────────────────────────────────────

function fmt(n: number | null | undefined, prefix = "", suffix = "", dec = 1): string {
  if (n == null) return "N/A";
  return `${prefix}${n.toFixed(dec)}${suffix}`;
}

function fmtLarge(n: number | null | undefined): string {
  if (n == null) return "N/A";
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9)  return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6)  return `$${(n / 1e6).toFixed(1)}M`;
  return `$${n.toLocaleString()}`;
}

const ACTION_COLORS: Record<string, string> = {
  "STRONG BUY":  "text-emerald-400 bg-emerald-400/10 border-emerald-500",
  "BUY":         "text-green-400 bg-green-400/10 border-green-500",
  "HOLD":        "text-yellow-400 bg-yellow-400/10 border-yellow-500",
  "SELL":        "text-orange-400 bg-orange-400/10 border-orange-500",
  "STRONG SELL": "text-red-400 bg-red-400/10 border-red-500",
};

const SENTIMENT_COLORS: Record<string, string> = {
  "Very Bullish": "text-emerald-400",
  "Bullish":      "text-green-400",
  "Neutral":      "text-yellow-400",
  "Bearish":      "text-orange-400",
  "Very Bearish": "text-red-400",
};

function actionScore(action: string): number {
  return { "STRONG BUY": 5, "BUY": 4, "HOLD": 3, "SELL": 2, "STRONG SELL": 1 }[action] ?? 3;
}

// ── sub-components ────────────────────────────────────────────────────────────

function CompareHeader({ a, b }: { a: FinalReport; b: FinalReport }) {
  const aRec = a.recommendation;
  const bRec = b.recommendation;
  const aWins = aRec.overall_score > bRec.overall_score;
  const bWins = bRec.overall_score > aRec.overall_score;

  return (
    <div className="bg-slate-800 rounded-xl p-6 border border-slate-700">
      <div className="flex items-center justify-between flex-wrap gap-4">

        {/* Left ticker */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold text-white">{a.ticker}</h2>
            {aWins && <span className="text-xs bg-emerald-900/50 border border-emerald-700 text-emerald-300 px-2 py-0.5 rounded-full font-semibold">Higher Score</span>}
          </div>
          <p className="text-slate-400 text-sm truncate">{a.company_name}</p>
          {a.current_price && <p className="text-slate-300 font-semibold mt-1">${a.current_price.toFixed(2)}</p>}
        </div>

        {/* VS divider */}
        <div className="text-slate-600 font-bold text-xl px-4">VS</div>

        {/* Right ticker */}
        <div className="flex-1 min-w-0 text-right">
          <div className="flex items-center justify-end gap-2">
            {bWins && <span className="text-xs bg-emerald-900/50 border border-emerald-700 text-emerald-300 px-2 py-0.5 rounded-full font-semibold">Higher Score</span>}
            <h2 className="text-2xl font-bold text-white">{b.ticker}</h2>
          </div>
          <p className="text-slate-400 text-sm truncate">{b.company_name}</p>
          {b.current_price && <p className="text-slate-300 font-semibold mt-1">${b.current_price.toFixed(2)}</p>}
        </div>
      </div>
    </div>
  );
}

function ScoreBar({ score, flip = false }: { score: number; flip?: boolean }) {
  const pct = Math.round(score * 100);
  const color = score >= 0.68 ? "bg-emerald-500" : score >= 0.55 ? "bg-green-500" : score >= 0.45 ? "bg-yellow-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2 w-full">
      {flip && <span className="text-slate-300 text-sm font-semibold w-8 text-right">{pct}</span>}
      <div className={`flex-1 bg-slate-700 rounded-full h-2 ${flip ? "" : ""}`}>
        <div className={`${color} h-2 rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
      {!flip && <span className="text-slate-300 text-sm font-semibold w-8">{pct}</span>}
    </div>
  );
}

// ── main comparison table ─────────────────────────────────────────────────────

function CompareTable({ a, b }: { a: FinalReport; b: FinalReport }) {
  const aRec = a.recommendation;
  const bRec = b.recommendation;
  const aFin = a.fundamental.metrics;
  const bFin = b.fundamental.metrics;
  const aTech = a.technical.raw_indicators;
  const bTech = b.technical.raw_indicators;

  // "better" helpers — returns "a" | "b" | "tie"
  const higherIsBetter = (av: number | null, bv: number | null) =>
    av == null || bv == null ? "tie" : av > bv ? "a" : bv > av ? "b" : "tie";
  const lowerIsBetter = (av: number | null, bv: number | null) =>
    av == null || bv == null ? "tie" : av < bv ? "a" : bv < av ? "b" : "tie";

  const winClass = "text-emerald-400 font-bold";
  const loseClass = "text-slate-400";
  const neutralClass = "text-slate-300 font-semibold";

  function Cell({ val, winner, side }: { val: string; winner: "a" | "b" | "tie"; side: "a" | "b" }) {
    const cls = winner === "tie" ? neutralClass : winner === side ? winClass : loseClass;
    return <td className={`py-3 px-4 text-sm ${cls}`}>{val}</td>;
  }

  const rows: {
    label: string;
    aVal: string;
    bVal: string;
    winner: "a" | "b" | "tie";
  }[] = [
    {
      label: "Recommendation",
      aVal: aRec.action,
      bVal: bRec.action,
      winner: higherIsBetter(actionScore(aRec.action), actionScore(bRec.action)),
    },
    {
      label: "Confidence",
      aVal: `${(aRec.confidence * 100).toFixed(0)}%`,
      bVal: `${(bRec.confidence * 100).toFixed(0)}%`,
      winner: higherIsBetter(aRec.confidence, bRec.confidence),
    },
    {
      label: "Overall Score",
      aVal: `${(aRec.overall_score * 100).toFixed(0)}/100`,
      bVal: `${(bRec.overall_score * 100).toFixed(0)}/100`,
      winner: higherIsBetter(aRec.overall_score, bRec.overall_score),
    },
    {
      label: "Market Cap",
      aVal: fmtLarge(aFin.market_cap),
      bVal: fmtLarge(bFin.market_cap),
      winner: "tie",
    },
    {
      label: "P/E Ratio",
      aVal: fmt(aFin.pe_ratio, "", "x"),
      bVal: fmt(bFin.pe_ratio, "", "x"),
      winner: lowerIsBetter(aFin.pe_ratio, bFin.pe_ratio),
    },
    {
      label: "Forward P/E",
      aVal: fmt(aFin.forward_pe, "", "x"),
      bVal: fmt(bFin.forward_pe, "", "x"),
      winner: lowerIsBetter(aFin.forward_pe, bFin.forward_pe),
    },
    {
      label: "Revenue Growth",
      aVal: aFin.revenue_growth != null ? `${(aFin.revenue_growth * 100).toFixed(1)}%` : "N/A",
      bVal: bFin.revenue_growth != null ? `${(bFin.revenue_growth * 100).toFixed(1)}%` : "N/A",
      winner: higherIsBetter(aFin.revenue_growth, bFin.revenue_growth),
    },
    {
      label: "Profit Margin",
      aVal: aFin.profit_margin != null ? `${(aFin.profit_margin * 100).toFixed(1)}%` : "N/A",
      bVal: bFin.profit_margin != null ? `${(bFin.profit_margin * 100).toFixed(1)}%` : "N/A",
      winner: higherIsBetter(aFin.profit_margin, bFin.profit_margin),
    },
    {
      label: "Beta",
      aVal: fmt(aFin.beta, "", "", 2),
      bVal: fmt(bFin.beta, "", "", 2),
      winner: lowerIsBetter(aFin.beta, bFin.beta),
    },
    {
      label: "Valuation",
      aVal: a.fundamental.valuation,
      bVal: b.fundamental.valuation,
      winner: ((): "a" | "b" | "tie" => {
        const map: Record<string, number> = { Undervalued: 4, Fair: 3, Premium: 2, Overvalued: 1 };
        return higherIsBetter(map[a.fundamental.valuation] ?? 2, map[b.fundamental.valuation] ?? 2);
      })(),
    },
    {
      label: "RSI (14)",
      aVal: `${aTech.rsi_14 ?? "N/A"}`,
      bVal: `${bTech.rsi_14 ?? "N/A"}`,
      winner: "tie",
    },
    {
      label: "Trend",
      aVal: a.technical.trend,
      bVal: b.technical.trend,
      winner: (() => {
        const av = a.technical.trend === "Uptrend" ? 1 : 0;
        const bv = b.technical.trend === "Uptrend" ? 1 : 0;
        return higherIsBetter(av, bv);
      })(),
    },
    {
      label: "Sentiment",
      aVal: a.sentiment.label,
      bVal: b.sentiment.label,
      winner: higherIsBetter(a.sentiment.score, b.sentiment.score),
    },
    {
      label: "News Tone",
      aVal: a.news.overall_tone,
      bVal: b.news.overall_tone,
      winner: "tie",
    },
    {
      label: "Analyst Target",
      aVal: aFin.target_price ? `$${aFin.target_price.toFixed(0)}` : "N/A",
      bVal: bFin.target_price ? `$${bFin.target_price.toFixed(0)}` : "N/A",
      winner: "tie",
    },
    {
      label: "Risk Level",
      aVal: aRec.risk_level,
      bVal: bRec.risk_level,
      winner: (() => {
        const map: Record<string, number> = { Low: 4, Medium: 3, High: 2, "Very High": 1 };
        return higherIsBetter(map[aRec.risk_level] ?? 2, map[bRec.risk_level] ?? 2);
      })(),
    },
  ];

  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-700">
        <h3 className="text-slate-300 font-semibold text-sm uppercase tracking-wider">Head-to-Head Comparison</h3>
        <p className="text-slate-600 text-xs mt-0.5">Green = better value for that metric</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-700">
              <th className="py-3 px-4 text-left text-slate-500 text-xs uppercase tracking-wide w-40">Metric</th>
              <th className="py-3 px-4 text-left text-slate-400 text-sm font-bold">{a.ticker}</th>
              <th className="py-3 px-4 text-left text-slate-400 text-sm font-bold">{b.ticker}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, aVal, bVal, winner }, i) => (
              <tr key={label} className={i % 2 === 0 ? "bg-slate-800/50" : "bg-slate-900/30"}>
                <td className="py-3 px-4 text-slate-500 text-xs">{label}</td>
                <Cell val={aVal} winner={winner} side="a" />
                <Cell val={bVal} winner={winner} side="b" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── side-by-side thesis + bull/bear ──────────────────────────────────────────

function SideBySide({ a, b }: { a: FinalReport; b: FinalReport }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {/* AAPL column */}
      <div className="space-y-4">
        {/* Action badge */}
        <div className={`border-2 rounded-xl px-5 py-4 ${ACTION_COLORS[a.recommendation.action] ?? "border-slate-600 text-white"}`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs opacity-70 uppercase tracking-wide">{a.ticker} · {a.company_name}</p>
              <p className="text-xl font-bold mt-0.5">{a.recommendation.action}</p>
            </div>
            <div className="text-right">
              <p className="text-xs opacity-70">Confidence</p>
              <p className="font-bold">{(a.recommendation.confidence * 100).toFixed(0)}%</p>
            </div>
          </div>
        </div>

        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Investment Thesis</p>
          <p className="text-slate-300 text-sm leading-relaxed">{a.recommendation.thesis}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-emerald-950/40 border border-emerald-900/60 rounded-xl p-4">
            <p className="text-xs text-emerald-500 uppercase tracking-wide mb-2">Bull Case 🐂</p>
            <p className="text-slate-300 text-sm leading-relaxed">{a.recommendation.bull_case}</p>
          </div>
          <div className="bg-red-950/40 border border-red-900/60 rounded-xl p-4">
            <p className="text-xs text-red-500 uppercase tracking-wide mb-2">Bear Case 🐻</p>
            <p className="text-slate-300 text-sm leading-relaxed">{a.recommendation.bear_case}</p>
          </div>
        </div>
      </div>

      {/* TSLA column */}
      <div className="space-y-4">
        <div className={`border-2 rounded-xl px-5 py-4 ${ACTION_COLORS[b.recommendation.action] ?? "border-slate-600 text-white"}`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs opacity-70 uppercase tracking-wide">{b.ticker} · {b.company_name}</p>
              <p className="text-xl font-bold mt-0.5">{b.recommendation.action}</p>
            </div>
            <div className="text-right">
              <p className="text-xs opacity-70">Confidence</p>
              <p className="font-bold">{(b.recommendation.confidence * 100).toFixed(0)}%</p>
            </div>
          </div>
        </div>

        <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Investment Thesis</p>
          <p className="text-slate-300 text-sm leading-relaxed">{b.recommendation.thesis}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-emerald-950/40 border border-emerald-900/60 rounded-xl p-4">
            <p className="text-xs text-emerald-500 uppercase tracking-wide mb-2">Bull Case 🐂</p>
            <p className="text-slate-300 text-sm leading-relaxed">{b.recommendation.bull_case}</p>
          </div>
          <div className="bg-red-950/40 border border-red-900/60 rounded-xl p-4">
            <p className="text-xs text-red-500 uppercase tracking-wide mb-2">Bear Case 🐻</p>
            <p className="text-slate-300 text-sm leading-relaxed">{b.recommendation.bear_case}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Score bars ────────────────────────────────────────────────────────────────

function ScoreComparison({ a, b }: { a: FinalReport; b: FinalReport }) {
  const aScore = a.recommendation.overall_score;
  const bScore = b.recommendation.overall_score;

  return (
    <div className="bg-slate-800 rounded-xl p-5 border border-slate-700">
      <h3 className="text-slate-300 font-semibold text-sm uppercase tracking-wider mb-4">Overall Bullish Score</h3>
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-slate-300 text-sm font-bold">{a.ticker}</span>
            <span className="text-slate-400 text-sm">{(aScore * 100).toFixed(0)}/100</span>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-3">
            <div
              className="h-3 rounded-full bg-gradient-to-r from-red-500 via-yellow-500 to-emerald-500 transition-all"
              style={{ width: `${(aScore * 100).toFixed(0)}%` }}
            />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-slate-300 text-sm font-bold">{b.ticker}</span>
            <span className="text-slate-400 text-sm">{(bScore * 100).toFixed(0)}/100</span>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-3">
            <div
              className="h-3 rounded-full bg-gradient-to-r from-red-500 via-yellow-500 to-emerald-500 transition-all"
              style={{ width: `${(bScore * 100).toFixed(0)}%` }}
            />
          </div>
        </div>
        <p className="text-slate-500 text-xs mt-2">
          {aScore > bScore
            ? `${a.ticker} scores ${((aScore - bScore) * 100).toFixed(0)} points higher overall`
            : bScore > aScore
            ? `${b.ticker} scores ${((bScore - aScore) * 100).toFixed(0)} points higher overall`
            : "Both stocks have identical overall scores"}
        </p>
      </div>
    </div>
  );
}

// ── root export ───────────────────────────────────────────────────────────────

export const CompareView: React.FC<{ reports: [FinalReport, FinalReport] }> = ({ reports }) => {
  const [a, b] = reports;

  return (
    <div className="space-y-4">
      <CompareHeader a={a} b={b} />
      <ScoreComparison a={a} b={b} />
      <CompareTable a={a} b={b} />
      <SideBySide a={a} b={b} />

      {/* Disclaimer */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
        <p className="text-slate-600 text-xs">
          ⚠️ This comparison is generated by AI agents for informational purposes only. It does not constitute
          financial advice. Always conduct your own due diligence before making investment decisions.
        </p>
      </div>
    </div>
  );
};
