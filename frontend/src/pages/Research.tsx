import React, { useState, useRef, useEffect, useCallback } from "react";
import { apiPost } from "../api/client";
import { AgentCard } from "../components/AgentCard";
import { ReportView } from "../components/ReportView";
import { CompareView } from "../components/CompareView";
import {
  AgentState,
  CreateResearchResponse,
  FinalReport,
  ReportSlot,
  SSEEvent,
} from "../types";

const BLANK_AGENTS: AgentState[] = [
  { id: "news",      label: "News Agent",      icon: "📰", status: "idle", message: "", summary: "" },
  { id: "financial", label: "Financial Agent", icon: "📊", status: "idle", message: "", summary: "" },
  { id: "technical", label: "Technical Agent", icon: "📈", status: "idle", message: "", summary: "" },
  { id: "sentiment", label: "Sentiment Agent", icon: "💬", status: "idle", message: "", summary: "" },
  { id: "portfolio", label: "Portfolio Agent", icon: "💼", status: "idle", message: "", summary: "" },
];

const EXAMPLE_QUERIES = [
  "Should I buy Apple stock right now?",
  "Is NVDA a good long-term investment?",
  "Compare Apple and Tesla stock",
  "MSFT vs GOOGL — which is better?",
  "Analyze Amazon for medium-term hold",
  "TSLA or NIO — which has better upside?",
];

function makeSlot(id: number, ticker: string): ReportSlot {
  return { id, ticker, agents: [...BLANK_AGENTS.map(a => ({ ...a }))], report: null, done: false, error: null };
}

export const Research: React.FC = () => {
  const [query, setQuery]         = useState("");
  const [running, setRunning]     = useState(false);
  const [comparison, setComparison] = useState(false);
  const [slots, setSlots]         = useState<ReportSlot[]>([]);
  const [log, setLog]             = useState<string[]>([]);
  const esRefs = useRef<(EventSource | null)[]>([]);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [log]);

  function patchSlot(index: number, patch: Partial<ReportSlot>) {
    setSlots(prev => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  function patchAgent(slotIndex: number, agentId: string, patch: Partial<AgentState>) {
    setSlots(prev =>
      prev.map((s, i) =>
        i === slotIndex
          ? { ...s, agents: s.agents.map(a => (a.id === agentId ? { ...a, ...patch } : a)) }
          : s
      )
    );
  }

  function reset() {
    esRefs.current.forEach(es => es?.close());
    esRefs.current = [];
    setSlots([]);
    setLog([]);
    setComparison(false);
    setRunning(false);
  }

  const openStream = useCallback((slot: ReportSlot, slotIndex: number) => {
    const es = new EventSource(`/api/research/${slot.id}/stream`);
    esRefs.current[slotIndex] = es;

    es.onmessage = (e) => {
      try {
        const evt: SSEEvent = JSON.parse(e.data);
        const prefix = `[${slot.ticker}]`;

        if (evt.event === "start") {
          setLog(l => [...l, `${prefix} ${evt.message ?? "Starting..."}`]);
        }

        else if (evt.event === "agent_start" && evt.agent) {
          patchAgent(slotIndex, evt.agent, { status: "running", message: evt.message ?? "" });
          setLog(l => [...l, `${prefix} [${evt.agent}] ${evt.message}`]);
        }

        else if (evt.event === "agent_done" && evt.agent) {
          const d = evt.data as { summary?: string; thesis?: string } | undefined;
          const summary = d?.summary || d?.thesis || evt.message || "";
          patchAgent(slotIndex, evt.agent, { status: "done", message: evt.message ?? "", summary });
          setLog(l => [...l, `✓ ${prefix} [${evt.agent}] ${evt.message}`]);
        }

        else if (evt.event === "report_ready" && evt.data) {
          const report = evt.data as unknown as FinalReport;
          patchSlot(slotIndex, { report, done: true });
          setLog(l => [...l, `✅ ${prefix} Report ready!`]);
          es.close();
          esRefs.current[slotIndex] = null;

          // Check if all slots done
          setSlots(prev => {
            const updated = prev.map((s, i) => (i === slotIndex ? { ...s, report, done: true } : s));
            if (updated.every(s => s.done || s.error != null)) {
              setRunning(false);
            }
            return updated;
          });
        }

        else if (evt.event === "error") {
          patchSlot(slotIndex, { error: evt.message ?? "Unknown error", done: true });
          setLog(l => [...l, `❌ ${prefix} ${evt.message}`]);
          es.close();
          esRefs.current[slotIndex] = null;
          setSlots(prev => {
            const updated = prev.map((s, i) => (i === slotIndex ? { ...s, done: true } : s));
            if (updated.every(s => s.done || s.error != null)) setRunning(false);
            return updated;
          });
        }
      } catch {
        // ignore parse errors
      }
    };

    es.onerror = () => {
      patchSlot(slotIndex, { error: "Connection lost.", done: true });
      es.close();
      esRefs.current[slotIndex] = null;
      setSlots(prev => {
        const updated = prev.map((s, i) => (i === slotIndex ? { ...s, done: true } : s));
        if (updated.every(s => s.done)) setRunning(false);
        return updated;
      });
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim() || running) return;
    reset();
    setRunning(true);

    try {
      const created = await apiPost<CreateResearchResponse>("/research", { query: query.trim() });
      const isCompare = created.comparison;
      setComparison(isCompare);

      const initialSlots = created.reports.map(r => makeSlot(r.id, r.ticker));
      setSlots(initialSlots);

      if (isCompare) {
        setLog([`Comparing ${created.reports.map(r => r.ticker).join(" vs ")} — running agents in parallel...`]);
      } else {
        setLog([`Analyzing ${created.reports[0].ticker}...`]);
      }

      // Open SSE stream for each slot
      created.reports.forEach((ref, i) => {
        openStream(makeSlot(ref.id, ref.ticker), i);
      });

    } catch (err: unknown) {
      setLog(l => [...l, `❌ ${err instanceof Error ? err.message : "Failed to start research"}`]);
      setRunning(false);
    }
  }

  // Derived state
  const allDone = slots.length > 0 && slots.every(s => s.done);
  const hasError = slots.some(s => s.error != null);
  const completedReports = slots.filter(s => s.report != null).map(s => s.report!);
  const showCompare = allDone && comparison && completedReports.length === 2;
  const showSingle  = allDone && !comparison && completedReports.length === 1;

  return (
    <div className="p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white">Stock Predictor</h1>
        <p className="text-slate-400 mt-1">
          Ask anything about a stock — or compare two stocks side-by-side
        </p>
      </div>

      {/* Query form */}
      <form onSubmit={handleSubmit} className="bg-slate-800 rounded-2xl p-6 border border-slate-700 mb-6">
        <div className="mb-4">
          <label className="text-slate-400 text-xs block mb-1.5">Your Question</label>
          <div className="flex gap-3">
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder='e.g. "Is NVDA worth buying?" or "Compare Apple vs Tesla"'
              className="flex-1 bg-slate-900 border border-slate-600 rounded-lg px-4 py-3 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-blue-500"
              disabled={running}
              autoFocus
            />
            <button
              type="submit"
              disabled={running || !query.trim()}
              className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white font-semibold px-6 py-3 rounded-lg transition-colors text-sm whitespace-nowrap"
            >
              {running ? "Researching..." : "Analyze →"}
            </button>
          </div>

          {/* Detected tickers chips */}
          {slots.length > 0 && (
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="text-slate-500 text-xs">{comparison ? "Comparing:" : "Analyzing:"}</span>
              {slots.map(s => (
                <span key={s.id} className="bg-blue-900/60 border border-blue-700 text-blue-300 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full">
                  {s.ticker}
                </span>
              ))}
              {comparison && <span className="text-slate-600 text-xs">running both in parallel</span>}
            </div>
          )}
        </div>

        {/* Examples */}
        <div className="flex flex-wrap gap-2 mb-4">
          <span className="text-slate-500 text-xs self-center">Try:</span>
          {EXAMPLE_QUERIES.map(q => (
            <button
              key={q}
              type="button"
              onClick={() => setQuery(q)}
              className="text-xs bg-slate-700 hover:bg-slate-600 text-slate-300 px-3 py-1 rounded-full transition-colors"
              disabled={running}
            >
              {q}
            </button>
          ))}
        </div>

        {/* Secondary actions */}
        <div className="flex items-center gap-3">
          {running && (
            <button type="button" onClick={reset} className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
              Cancel
            </button>
          )}
          {!running && (allDone || hasError) && (
            <button type="button" onClick={reset} className="text-slate-500 hover:text-slate-300 text-sm transition-colors">
              New Research
            </button>
          )}
        </div>
      </form>

      {/* Agent grids — one per slot */}
      {slots.length > 0 && (running || allDone || hasError) && (
        <div className={`mb-6 ${comparison ? "space-y-4" : ""}`}>
          {slots.map((slot, i) => (
            <div key={slot.id}>
              {comparison && (
                <p className="text-slate-400 text-xs uppercase tracking-wider mb-2">
                  {slot.ticker} — Agent Status
                </p>
              )}
              {!comparison && (
                <p className="text-slate-400 text-xs uppercase tracking-wider mb-3">Agent Status</p>
              )}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                {slot.agents.map(agent => <AgentCard key={agent.id} agent={agent} />)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Activity log */}
      {log.length > 0 && (
        <div
          ref={logRef}
          className="bg-slate-900 border border-slate-800 rounded-xl p-4 font-mono text-xs text-slate-500 max-h-36 overflow-y-auto mb-6"
        >
          {log.map((line, i) => (
            <div key={i} className={line.startsWith("✓") ? "text-emerald-600" : line.startsWith("❌") ? "text-red-500" : ""}>
              {line}
            </div>
          ))}
          {running && <div className="text-blue-400 animate-pulse">▋</div>}
        </div>
      )}

      {/* Errors */}
      {slots.filter(s => s.error).map(s => (
        <div key={s.id} className="bg-red-950 border border-red-800 rounded-xl p-4 mb-4">
          <p className="text-red-400 text-sm font-medium">{s.ticker} — Research failed</p>
          <p className="text-red-500 text-xs mt-1">{s.error}</p>
        </div>
      ))}

      {/* Results */}
      {showCompare && (
        <CompareView reports={[completedReports[0], completedReports[1]]} />
      )}
      {showSingle && (
        <ReportView report={completedReports[0]} />
      )}
    </div>
  );
};
