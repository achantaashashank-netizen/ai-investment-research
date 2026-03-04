import React, { useEffect, useState } from "react";
import { apiFetch } from "../api/client";
import { SavedReport, RecommendationOutput } from "../types";

const ACTION_COLORS: Record<string, string> = {
  "STRONG BUY": "text-emerald-400 bg-emerald-400/10",
  "BUY":        "text-green-400 bg-green-400/10",
  "HOLD":       "text-yellow-400 bg-yellow-400/10",
  "SELL":       "text-orange-400 bg-orange-400/10",
  "STRONG SELL":"text-red-400 bg-red-400/10",
};

export const Reports: React.FC = () => {
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<SavedReport[]>("/reports")
      .then(setReports)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading)
    return <div className="text-slate-400 text-center mt-20">Loading reports…</div>;

  if (!reports.length)
    return (
      <div className="text-center mt-20 space-y-2">
        <p className="text-slate-400 text-xl">No reports yet</p>
        <p className="text-slate-600 text-sm">Run a research query to generate your first report</p>
      </div>
    );

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-6">Report History</h1>
      <div className="space-y-3">
        {reports.map(r => {
          let rec: RecommendationOutput | null = null;
          try { if (r.final_report) rec = JSON.parse(r.final_report); } catch {}

          const actionColor = rec ? ACTION_COLORS[rec.action] ?? "text-white bg-slate-700" : "";

          return (
            <div key={r.id} className="bg-slate-800 rounded-xl p-5 border border-slate-700 hover:border-slate-600 transition-colors">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-bold text-white">{r.ticker}</span>
                  {r.status === "done" && rec && (
                    <span className={`text-sm font-semibold px-2 py-0.5 rounded ${actionColor}`}>
                      {rec.action}
                    </span>
                  )}
                  {r.status === "running" && (
                    <span className="text-blue-400 text-xs animate-pulse">Running…</span>
                  )}
                  {r.status === "error" && (
                    <span className="text-red-400 text-xs">Failed</span>
                  )}
                </div>
                <div className="text-right">
                  {rec && <p className="text-slate-400 text-sm">Confidence: {(rec.confidence * 100).toFixed(0)}%</p>}
                  <p className="text-slate-600 text-xs">{new Date(r.created_at).toLocaleString()}</p>
                </div>
              </div>

              <p className="text-slate-500 text-sm mt-2 italic">"{r.query}"</p>

              {rec && (
                <p className="text-slate-400 text-xs mt-2 leading-relaxed line-clamp-2">
                  {rec.thesis}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
