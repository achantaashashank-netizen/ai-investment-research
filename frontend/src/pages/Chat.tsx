import React, { useState, useRef, useEffect, useCallback } from "react";
import { streamChat, type ChatMsg } from "../api/chat";

interface DisplayMsg {
  role: "user" | "assistant";
  content: string;
  toolCalls?: string[];   // labels shown during streaming
  isStreaming?: boolean;
}

const SUGGESTED_QUESTIONS = [
  "What is P/E ratio and how do I use it?",
  "Explain RSI and when a stock is overbought",
  "What's the difference between growth and value investing?",
  "What are the key metrics to evaluate a tech stock?",
  "How does the Fed interest rate affect stock prices?",
  "What is short selling and what are the risks?",
  "Fetch Apple's current fundamentals",
  "What's NVDA's technical trend right now?",
  "Compare MSFT and GOOGL revenue growth",
  "Latest news for Tesla",
];

function ToolCallChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 bg-blue-900/40 border border-blue-700/50 text-blue-300 text-xs px-2.5 py-1 rounded-full">
      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
      {label}
    </span>
  );
}

function ThinkingDots() {
  return (
    <span className="inline-flex gap-1 items-center">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </span>
  );
}

// Simple markdown-like renderer: bold, bullets, inline code
function RenderMarkdown({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1">
      {lines.map((line, i) => {
        // Heading
        if (line.startsWith("### ")) {
          return <p key={i} className="font-bold text-white text-sm mt-2">{line.slice(4)}</p>;
        }
        if (line.startsWith("## ")) {
          return <p key={i} className="font-bold text-white mt-2">{line.slice(3)}</p>;
        }
        // Bullet
        if (line.startsWith("- ") || line.startsWith("* ")) {
          return (
            <div key={i} className="flex gap-2">
              <span className="text-slate-400 shrink-0 mt-0.5">•</span>
              <span>{renderInline(line.slice(2))}</span>
            </div>
          );
        }
        // Numbered list
        const numMatch = line.match(/^(\d+)\. (.+)/);
        if (numMatch) {
          return (
            <div key={i} className="flex gap-2">
              <span className="text-slate-400 shrink-0 w-4">{numMatch[1]}.</span>
              <span>{renderInline(numMatch[2])}</span>
            </div>
          );
        }
        // Empty line
        if (!line.trim()) return <div key={i} className="h-1" />;
        // Normal paragraph
        return <p key={i}>{renderInline(line)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  // Split on **bold** and `code`
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i} className="text-white font-semibold">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={i} className="bg-slate-700 text-emerald-300 px-1 rounded text-xs font-mono">{part.slice(1, -1)}</code>;
    }
    return part;
  });
}

export const Chat: React.FC = () => {
  const [messages, setMessages] = useState<DisplayMsg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = useCallback((text: string) => {
    if (!text.trim() || loading) return;

    const userMsg: DisplayMsg = { role: "user", content: text.trim() };
    const assistantMsg: DisplayMsg = {
      role: "assistant",
      content: "",
      toolCalls: [],
      isStreaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setLoading(true);

    // Build history from existing messages (excluding the new ones)
    const history: ChatMsg[] = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const cancel = streamChat(
      text.trim(),
      history,
      (evt) => {
        if (evt.event === "thinking") {
          // already showing dots
        } else if (evt.event === "tool_call" && evt.message) {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            last.toolCalls = [...(last.toolCalls ?? []), evt.message!];
            updated[updated.length - 1] = last;
            return updated;
          });
        } else if (evt.event === "answer" && evt.text) {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            last.content = evt.text!;
            last.isStreaming = false;
            updated[updated.length - 1] = last;
            return updated;
          });
        } else if (evt.event === "error") {
          setMessages((prev) => {
            const updated = [...prev];
            const last = { ...updated[updated.length - 1] };
            last.content = `Error: ${evt.message ?? "Something went wrong"}`;
            last.isStreaming = false;
            updated[updated.length - 1] = last;
            return updated;
          });
        }
      },
      () => {
        setLoading(false);
      },
      (err) => {
        setMessages((prev) => {
          const updated = [...prev];
          const last = { ...updated[updated.length - 1] };
          last.content = `Connection error: ${err}`;
          last.isStreaming = false;
          updated[updated.length - 1] = last;
          return updated;
        });
        setLoading(false);
      }
    );

    cancelRef.current = cancel;
  }, [loading, messages]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleStop = () => {
    cancelRef.current?.();
    setLoading(false);
    setMessages((prev) => {
      const updated = [...prev];
      const last = { ...updated[updated.length - 1] };
      if (last.isStreaming) {
        last.isStreaming = false;
        if (!last.content) last.content = "(Stopped)";
      }
      updated[updated.length - 1] = last;
      return updated;
    });
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="flex flex-col h-screen bg-slate-950">
      {/* Header */}
      <div className="shrink-0 border-b border-slate-800 px-6 py-4 flex items-center gap-3">
        <span className="text-2xl">💬</span>
        <div>
          <h1 className="text-white font-bold text-lg leading-tight">Ask Anything</h1>
          <p className="text-slate-500 text-xs">Stock market Q&A — concepts, live data, strategies, comparisons</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {isEmpty && (
            <div className="text-center py-12">
              <div className="text-5xl mb-4">📈</div>
              <h2 className="text-white text-xl font-bold mb-2">What would you like to know?</h2>
              <p className="text-slate-500 text-sm mb-8">
                Ask about any stock, concept, strategy, or market topic.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-left max-w-2xl mx-auto">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => sendMessage(q)}
                    className="bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 text-slate-300 text-xs px-3 py-2.5 rounded-lg text-left transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              {msg.role === "user" ? (
                <div className="max-w-[75%] bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 text-sm">
                  {msg.content}
                </div>
              ) : (
                <div className="max-w-[85%] flex gap-3">
                  <div className="shrink-0 w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center text-sm mt-0.5">
                    🤖
                  </div>
                  <div className="flex-1">
                    {/* Tool calls */}
                    {msg.toolCalls && msg.toolCalls.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {msg.toolCalls.map((label, ti) => (
                          <ToolCallChip key={ti} label={label} />
                        ))}
                      </div>
                    )}

                    {/* Content */}
                    <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-slate-200 leading-relaxed">
                      {msg.isStreaming && !msg.content ? (
                        <ThinkingDots />
                      ) : msg.content ? (
                        <RenderMarkdown text={msg.content} />
                      ) : null}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Input bar */}
      <div className="shrink-0 border-t border-slate-800 px-4 py-4">
        <div className="max-w-3xl mx-auto flex gap-3 items-end">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about any stock, market concept, or investment strategy..."
            rows={1}
            className="flex-1 bg-slate-800 border border-slate-700 focus:border-blue-500 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm resize-none outline-none transition-colors"
            style={{ minHeight: "44px", maxHeight: "140px", overflowY: "auto" }}
            disabled={loading}
          />
          {loading ? (
            <button
              onClick={handleStop}
              className="shrink-0 bg-red-600 hover:bg-red-500 text-white rounded-xl px-4 py-3 text-sm font-medium transition-colors"
            >
              Stop
            </button>
          ) : (
            <button
              onClick={() => sendMessage(input)}
              disabled={!input.trim()}
              className="shrink-0 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-xl px-4 py-3 text-sm font-medium transition-colors"
            >
              Send
            </button>
          )}
        </div>
        <p className="max-w-3xl mx-auto text-slate-600 text-xs mt-2 px-1">
          Press Enter to send • Shift+Enter for new line • Live data fetched automatically when needed
        </p>
      </div>
    </div>
  );
};
