import React, { useState, useRef, useEffect, useCallback } from "react";
import { apiPost } from "../api/client";
import { AgentCard } from "../components/AgentCard";
import { ReportView } from "../components/ReportView";
import { CompareView } from "../components/CompareView";
import { streamChat } from "../api/chat";
import type { ChatMsg } from "../api/chat";
import type {
  AgentState,
  CreateResearchResponse,
  FinalReport,
  ReportSlot,
  SSEEvent,
} from "../types";

// ── Feed item types ──────────────────────────────────────────────────────────
type Mode = "chat" | "research";

interface UserItem     { id: string; kind: "user";     text: string; mode: Mode }
interface ChatItem     { id: string; kind: "chat";     toolCalls: string[]; text: string; streaming: boolean }
interface ResearchItem { id: string; kind: "research"; slots: ReportSlot[]; comparison: boolean; log: string[]; done: boolean }
type FeedItem = UserItem | ChatItem | ResearchItem;

// ── Routing heuristic ────────────────────────────────────────────────────────
const RESEARCH_KEYWORDS = [
  "analyze", "analysis", "research", "recommend", "recommendation",
  "buy", "sell", "hold", "invest", "investing", "portfolio",
  "report", "outlook", "forecast", "predict", "should i",
  "compare", " vs ", " versus ", "better buy", "better stock",
  "bullish", "bearish", "target price", "full analysis", "deep dive",
  "long term", "short term", "upside", "downside",
];

const COMPANY_NAMES = [
  "apple", "microsoft", "google", "alphabet", "amazon", "meta", "facebook",
  "tesla", "nvidia", "netflix", "salesforce", "adobe", "intel", "amd",
  "qualcomm", "broadcom", "paypal", "uber", "lyft", "airbnb", "shopify",
  "spotify", "snap", "palantir", "coinbase", "robinhood", "oracle", "cisco",
  "disney", "visa", "mastercard", "jpmorgan", "goldman", "berkshire",
];

function detectMode(query: string): Mode {
  const lower = query.toLowerCase();
  const hasIntent = RESEARCH_KEYWORDS.some((kw) => lower.includes(kw));
  const hasTicker =
    /\$[A-Z]{2,5}/.test(query) ||
    COMPANY_NAMES.some((n) => lower.includes(n)) ||
    /\b[A-Z]{3,5}\b/.test(query);
  return hasIntent && hasTicker ? "research" : "chat";
}

// ── Constants ────────────────────────────────────────────────────────────────
const BLANK_AGENTS: AgentState[] = [
  { id: "news",      label: "News",      icon: "📰", status: "idle", message: "", summary: "" },
  { id: "financial", label: "Financial", icon: "📊", status: "idle", message: "", summary: "" },
  { id: "technical", label: "Technical", icon: "📈", status: "idle", message: "", summary: "" },
  { id: "sentiment", label: "Sentiment", icon: "💬", status: "idle", message: "", summary: "" },
  { id: "portfolio", label: "Portfolio", icon: "💼", status: "idle", message: "", summary: "" },
];

const EXAMPLES: { label: string; q: string; mode: Mode }[] = [
  { label: "🔬", q: "Should I buy NVDA right now?",       mode: "research" },
  { label: "🔬", q: "Compare Apple vs Microsoft",         mode: "research" },
  { label: "🔬", q: "Is Tesla a good long-term hold?",    mode: "research" },
  { label: "🔬", q: "Analyze Amazon stock",               mode: "research" },
  { label: "💬", q: "What is P/E ratio?",                 mode: "chat" },
  { label: "💬", q: "Explain RSI and overbought signals", mode: "chat" },
  { label: "💬", q: "What's Apple's current price?",      mode: "chat" },
  { label: "💬", q: "Latest news for Tesla",              mode: "chat" },
];

function makeSlot(id: number, ticker: string): ReportSlot {
  return {
    id,
    ticker,
    agents: BLANK_AGENTS.map((a) => ({ ...a })),
    report: null,
    done: false,
    error: null,
  };
}

// ── Mini markdown renderer ───────────────────────────────────────────────────
function renderInline(text: string): React.ReactNode {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={i} className="text-white font-semibold">{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`"))
      return <code key={i} className="bg-slate-700 text-emerald-300 px-1 rounded text-xs font-mono">{part.slice(1, -1)}</code>;
    return part;
  });
}

function Markdown({ text }: { text: string }) {
  return (
    <div className="space-y-0.5">
      {text.split("\n").map((line, i) => {
        if (line.startsWith("### ")) return <p key={i} className="font-bold text-white text-sm mt-2">{line.slice(4)}</p>;
        if (line.startsWith("## "))  return <p key={i} className="font-bold text-white mt-2">{line.slice(3)}</p>;
        if (line.match(/^[-*] /))    return <div key={i} className="flex gap-2"><span className="text-slate-400 shrink-0">•</span><span>{renderInline(line.slice(2))}</span></div>;
        const nm = line.match(/^(\d+)\. (.+)/);
        if (nm) return <div key={i} className="flex gap-2"><span className="text-slate-400 shrink-0 w-4">{nm[1]}.</span><span>{renderInline(nm[2])}</span></div>;
        if (!line.trim()) return <div key={i} className="h-1" />;
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

// ── Sub-renderers ────────────────────────────────────────────────────────────
function ChatBubble({ item }: { item: ChatItem }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] flex gap-3">
        <div className="shrink-0 w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-sm mt-0.5">
          🤖
        </div>
        <div className="flex-1">
          {item.toolCalls.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {item.toolCalls.map((label, i) => (
                <span key={i} className="inline-flex items-center gap-1.5 bg-blue-900/40 border border-blue-700/50 text-blue-300 text-xs px-2.5 py-1 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                  {label}
                </span>
              ))}
            </div>
          )}
          <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-slate-200 leading-relaxed">
            {item.streaming && !item.text ? (
              <span className="inline-flex gap-1 items-center">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
                ))}
              </span>
            ) : (
              <Markdown text={item.text} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ResearchBlock({ item }: { item: ResearchItem }) {
  const [logOpen, setLogOpen] = useState(false);
  const allDone = item.done;
  const completed = item.slots.filter((s) => s.report != null).map((s) => s.report!);
  const showCompare = allDone && item.comparison && completed.length === 2;
  const showSingle  = allDone && !item.comparison && completed.length === 1;

  return (
    <div className="flex justify-start w-full">
      <div className="w-full max-w-[95%]">
        {/* Research header */}
        <div className="flex items-center gap-2 mb-3 ml-11">
          <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-sm shrink-0">🤖</div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">
              {item.comparison ? "Comparing" : "Analyzing"}
            </span>
            {item.slots.map((s) => (
              <span key={s.id} className="bg-blue-900/60 border border-blue-700 text-blue-300 text-xs font-mono font-bold px-2 py-0.5 rounded-full">
                {s.ticker}
              </span>
            ))}
            {!allDone && (
              <span className="text-slate-500 text-xs animate-pulse">running 5 agents...</span>
            )}
          </div>
        </div>

        <div className="ml-11 space-y-4">
          {/* Agent grids */}
          {item.slots.map((slot, si) => (
            <div key={slot.id}>
              {item.comparison && (
                <p className="text-slate-500 text-xs uppercase tracking-wider mb-2">{slot.ticker}</p>
              )}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2">
                {slot.agents.map((a) => <AgentCard key={a.id} agent={a} />)}
              </div>
              {slot.error && (
                <div className="mt-2 bg-red-950 border border-red-800 rounded-lg p-3 text-red-400 text-sm">
                  {slot.ticker}: {slot.error}
                </div>
              )}
            </div>
          ))}

          {/* Activity log toggle */}
          {item.log.length > 0 && (
            <div>
              <button
                onClick={() => setLogOpen((v) => !v)}
                className="text-slate-600 hover:text-slate-400 text-xs transition-colors"
              >
                {logOpen ? "▲ Hide log" : "▼ Show activity log"}
              </button>
              {logOpen && (
                <div className="mt-2 bg-slate-900 border border-slate-800 rounded-lg p-3 font-mono text-xs text-slate-500 max-h-28 overflow-y-auto">
                  {item.log.map((line, i) => (
                    <div key={i} className={
                      line.startsWith("✓") ? "text-emerald-600" :
                      line.startsWith("❌") ? "text-red-500" : ""
                    }>{line}</div>
                  ))}
                  {!allDone && <div className="text-blue-400 animate-pulse">▋</div>}
                </div>
              )}
            </div>
          )}

          {/* Results */}
          {showCompare && <CompareView reports={[completed[0], completed[1]]} />}
          {showSingle  && <ReportView  report={completed[0]} />}
        </div>
      </div>
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────
export const Home: React.FC = () => {
  const [feed, setFeed]     = useState<FeedItem[]>([]);
  const [input, setInput]   = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef  = useRef<HTMLDivElement>(null);
  const esRefs     = useRef<Map<string, EventSource[]>>(new Map());
  const pendingRef = useRef<Map<string, number>>(new Map());
  const cancelRef  = useRef<(() => void) | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [feed]);

  // ── State helpers ────────────────────────────────────────────────────
  const addItem = useCallback((item: FeedItem) => setFeed((p) => [...p, item]), []);

  const patchChat = useCallback((id: string, patch: Partial<ChatItem>) =>
    setFeed((p) => p.map((it) => it.id === id && it.kind === "chat" ? { ...it, ...patch } : it)), []);

  const appendChatTool = useCallback((id: string, label: string) =>
    setFeed((p) => p.map((it) =>
      it.id === id && it.kind === "chat" ? { ...it, toolCalls: [...it.toolCalls, label] } : it
    )), []);

  const patchResearch = useCallback((id: string, patch: Partial<ResearchItem>) =>
    setFeed((p) => p.map((it) => it.id === id && it.kind === "research" ? { ...it, ...patch } : it)), []);

  const patchResearchSlot = useCallback((id: string, si: number, patch: Partial<ReportSlot>) =>
    setFeed((p) => p.map((it) =>
      it.id === id && it.kind === "research"
        ? { ...it, slots: it.slots.map((s, i) => i === si ? { ...s, ...patch } : s) }
        : it
    )), []);

  const patchResearchAgent = useCallback((id: string, si: number, agentId: string, patch: Partial<AgentState>) =>
    setFeed((p) => p.map((it) => {
      if (it.id !== id || it.kind !== "research") return it;
      return {
        ...it,
        slots: it.slots.map((s, i) =>
          i !== si ? s : { ...s, agents: s.agents.map((a) => a.id === agentId ? { ...a, ...patch } : a) }
        ),
      };
    })), []);

  const appendResearchLog = useCallback((id: string, msg: string) =>
    setFeed((p) => p.map((it) =>
      it.id === id && it.kind === "research" ? { ...it, log: [...it.log, msg] } : it
    )), []);

  const slotFinished = useCallback((feedId: string, si: number, report: FinalReport | null, error: string | null) => {
    setFeed((p) => {
      const updated = p.map((it) => {
        if (it.id !== feedId || it.kind !== "research") return it;
        const slots = it.slots.map((s, i) =>
          i === si ? { ...s, report, done: true, error } : s
        );
        const allDone = slots.every((s) => s.done || s.error != null);
        return { ...it, slots, done: allDone };
      });
      return updated;
    });

    const pending = (pendingRef.current.get(feedId) ?? 1) - 1;
    if (pending <= 0) {
      pendingRef.current.delete(feedId);
      setLoading(false);
    } else {
      pendingRef.current.set(feedId, pending);
    }
  }, []);

  // ── Research stream ──────────────────────────────────────────────────
  const openResearchStream = useCallback((feedId: string, slot: ReportSlot, si: number) => {
    const es = new EventSource(`/api/research/${slot.id}/stream`);
    const arr = esRefs.current.get(feedId) ?? [];
    arr[si] = es;
    esRefs.current.set(feedId, arr);

    es.onmessage = (e) => {
      try {
        const evt: SSEEvent = JSON.parse(e.data);
        if (evt.event === "start") {
          appendResearchLog(feedId, evt.message ?? "Starting...");
        } else if (evt.event === "agent_start" && evt.agent) {
          patchResearchAgent(feedId, si, evt.agent, { status: "running", message: evt.message ?? "" });
          appendResearchLog(feedId, `${evt.agent}: ${evt.message}`);
        } else if (evt.event === "agent_done" && evt.agent) {
          const d = evt.data as { summary?: string; thesis?: string } | undefined;
          const summary = d?.summary || d?.thesis || evt.message || "";
          patchResearchAgent(feedId, si, evt.agent, { status: "done", message: evt.message ?? "", summary });
          appendResearchLog(feedId, `✓ ${evt.agent}: ${evt.message}`);
        } else if (evt.event === "report_ready" && evt.data) {
          const report = evt.data as unknown as FinalReport;
          appendResearchLog(feedId, `✅ [${slot.ticker}] Report ready!`);
          es.close();
          slotFinished(feedId, si, report, null);
        } else if (evt.event === "error") {
          appendResearchLog(feedId, `❌ ${evt.message}`);
          es.close();
          slotFinished(feedId, si, null, evt.message ?? "Error");
        }
      } catch { /* ignore */ }
    };

    es.onerror = () => {
      es.close();
      slotFinished(feedId, si, null, "Connection lost.");
    };
  }, [appendResearchLog, patchResearchAgent, slotFinished]);

  // ── Submit ───────────────────────────────────────────────────────────
  const handleSubmit = useCallback(async (text: string) => {
    if (!text.trim() || loading) return;
    setInput("");
    setLoading(true);

    const mode   = detectMode(text);
    const baseId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    addItem({ id: `${baseId}-u`, kind: "user", text: text.trim(), mode });

    if (mode === "research") {
      const replyId = `${baseId}-r`;
      addItem({ id: replyId, kind: "research", slots: [], comparison: false, log: ["Connecting to agents..."], done: false });

      try {
        const created = await apiPost<CreateResearchResponse>("/research", { query: text.trim() });
        const initialSlots = created.reports.map((r) => makeSlot(r.id, r.ticker));
        patchResearch(replyId, {
          slots: initialSlots,
          comparison: created.comparison,
          log: created.comparison
            ? [`Comparing ${created.reports.map((r) => r.ticker).join(" vs ")}...`]
            : [`Analyzing ${created.reports[0].ticker}...`],
        });
        pendingRef.current.set(replyId, created.reports.length);
        created.reports.forEach((ref, i) => openResearchStream(replyId, makeSlot(ref.id, ref.ticker), i));
      } catch (err) {
        patchResearch(replyId, {
          log: [`❌ ${err instanceof Error ? err.message : "Failed to start research"}`],
          done: true,
        });
        setLoading(false);
      }
    } else {
      // Build chat history from previous exchanges
      const history: ChatMsg[] = [];
      setFeed((prev) => {
        for (const it of prev) {
          if (it.kind === "user")   history.push({ role: "user",      content: it.text });
          if (it.kind === "chat" && it.text) history.push({ role: "assistant", content: it.text });
        }
        return prev; // no change, just reading
      });

      const replyId = `${baseId}-c`;
      addItem({ id: replyId, kind: "chat", toolCalls: [], text: "", streaming: true });

      const cancel = streamChat(
        text.trim(),
        history,
        (evt) => {
          if (evt.event === "tool_call" && evt.message) appendChatTool(replyId, evt.message);
          else if (evt.event === "answer" && evt.text)  patchChat(replyId, { text: evt.text, streaming: false });
          else if (evt.event === "error")               patchChat(replyId, { text: `Error: ${evt.message ?? "Unknown"}`, streaming: false });
        },
        () => setLoading(false),
        (err) => {
          patchChat(replyId, { text: `Connection error: ${err}`, streaming: false });
          setLoading(false);
        }
      );
      cancelRef.current = cancel;
    }
  }, [loading, addItem, patchResearch, patchChat, appendChatTool, openResearchStream]);

  const handleStop = () => {
    cancelRef.current?.();
    esRefs.current.forEach((arr) => arr.forEach((es) => es?.close()));
    esRefs.current.clear();
    pendingRef.current.clear();
    setLoading(false);
    setFeed((p) => p.map((it) =>
      (it.kind === "chat" && it.streaming)     ? { ...it, streaming: false, text: it.text || "(stopped)" } :
      (it.kind === "research" && !it.done)     ? { ...it, done: true } :
      it
    ));
  };

  const isEmpty = feed.length === 0;
  const detectedMode = input.trim() ? detectMode(input) : null;

  return (
    <div className="flex flex-col h-screen bg-slate-950">
      {/* Header */}
      <div className="shrink-0 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🤖</span>
          <div>
            <h1 className="text-white font-bold text-lg leading-tight">Stock Predictor</h1>
            <p className="text-slate-500 text-xs">Ask anything • Deep analysis • Live data</p>
          </div>
        </div>
        {feed.length > 0 && !loading && (
          <button
            onClick={() => setFeed([])}
            className="text-slate-600 hover:text-slate-400 text-xs transition-colors"
          >
            Clear chat
          </button>
        )}
      </div>

      {/* Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-5xl mx-auto space-y-6">

          {/* Empty state */}
          {isEmpty && (
            <div className="text-center py-10">
              <p className="text-slate-500 text-sm mb-6">
                Type anything below — quick questions go to Chat, analysis queries run all 5 agents.
              </p>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 max-w-2xl mx-auto text-left">
                <div>
                  <p className="text-xs text-slate-600 uppercase tracking-wider font-semibold mb-2 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" /> Deep Analysis
                  </p>
                  {EXAMPLES.filter((e) => e.mode === "research").map((ex) => (
                    <button
                      key={ex.q}
                      onClick={() => handleSubmit(ex.q)}
                      className="block w-full text-left text-xs text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/50 px-3 py-2 rounded-lg mb-1.5 transition-colors"
                    >
                      🔬 {ex.q}
                    </button>
                  ))}
                </div>
                <div>
                  <p className="text-xs text-slate-600 uppercase tracking-wider font-semibold mb-2 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" /> Quick Q&amp;A
                  </p>
                  {EXAMPLES.filter((e) => e.mode === "chat").map((ex) => (
                    <button
                      key={ex.q}
                      onClick={() => handleSubmit(ex.q)}
                      className="block w-full text-left text-xs text-slate-400 hover:text-white bg-slate-800/60 hover:bg-slate-800 border border-slate-700/50 px-3 py-2 rounded-lg mb-1.5 transition-colors"
                    >
                      💬 {ex.q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Feed items */}
          {feed.map((item) => {
            if (item.kind === "user") {
              return (
                <div key={item.id} className="flex justify-end">
                  <div className="flex flex-col items-end gap-1">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      item.mode === "research"
                        ? "bg-blue-900/50 text-blue-400"
                        : "bg-slate-800 text-slate-500"
                    }`}>
                      {item.mode === "research" ? "🔬 Deep Analysis" : "💬 Quick Answer"}
                    </span>
                    <div className="max-w-[70%] bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm">
                      {item.text}
                    </div>
                  </div>
                </div>
              );
            }
            if (item.kind === "chat")     return <ChatBubble     key={item.id} item={item} />;
            if (item.kind === "research") return <ResearchBlock  key={item.id} item={item} />;
            return null;
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-slate-800 px-4 py-4 bg-slate-950">
        <div className="max-w-5xl mx-auto">
          <div className="flex gap-3 items-end">
            <div className="flex-1 relative">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(input); }
                }}
                placeholder='Ask anything — "Analyze AAPL", "What is RSI?", "Compare Tesla vs Ford"...'
                rows={1}
                disabled={loading}
                className="w-full bg-slate-800 border border-slate-700 focus:border-blue-500 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm resize-none outline-none transition-colors pr-24"
                style={{ minHeight: "44px", maxHeight: "120px" }}
              />
              {/* Mode badge inside input */}
              {detectedMode && !loading && (
                <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs px-2 py-0.5 rounded-full font-medium pointer-events-none ${
                  detectedMode === "research"
                    ? "bg-blue-900/70 text-blue-400"
                    : "bg-slate-700 text-slate-400"
                }`}>
                  {detectedMode === "research" ? "🔬 Analysis" : "💬 Chat"}
                </span>
              )}
            </div>
            {loading ? (
              <button
                onClick={handleStop}
                className="shrink-0 bg-red-600 hover:bg-red-500 text-white rounded-xl px-4 py-3 text-sm font-medium transition-colors"
              >
                Stop
              </button>
            ) : (
              <button
                onClick={() => handleSubmit(input)}
                disabled={!input.trim()}
                className="shrink-0 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-xl px-4 py-3 text-sm font-medium transition-colors"
              >
                Send
              </button>
            )}
          </div>
          <p className="text-slate-700 text-xs mt-2">
            Enter to send • Shift+Enter for new line • Mode auto-detected from your query
          </p>
        </div>
      </div>
    </div>
  );
};
