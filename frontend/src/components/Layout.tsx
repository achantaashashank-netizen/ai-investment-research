import React from "react";

interface Props {
  page: "home" | "history";
  onNav: (p: "home" | "history") => void;
  children: React.ReactNode;
}

export const Layout: React.FC<Props> = ({ page, onNav, children }) => (
  <div className="min-h-screen flex bg-slate-950">
    {/* Sidebar */}
    <aside className="w-56 shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col py-6 px-4">
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-2xl">🤖</span>
          <span className="font-bold text-white text-sm leading-tight">Stock<br />Predictor</span>
        </div>
        <p className="text-slate-500 text-xs mt-2">Powered by Claude AI</p>
      </div>

      <nav className="space-y-1">
        <button
          onClick={() => onNav("home")}
          className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
            page === "home"
              ? "bg-blue-600 text-white"
              : "text-slate-400 hover:bg-slate-800 hover:text-white"
          }`}
        >
          🏠 Assistant
        </button>
        <button
          onClick={() => onNav("history")}
          className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
            page === "history"
              ? "bg-blue-600 text-white"
              : "text-slate-400 hover:bg-slate-800 hover:text-white"
          }`}
        >
          📋 Report History
        </button>
      </nav>

      <div className="mt-auto">
        <div className="bg-slate-800 rounded-lg p-3 text-xs text-slate-500">
          <p className="font-medium text-slate-400 mb-1">Modes</p>
          <p>🔬 Deep Analysis</p>
          <p className="text-slate-600 text-xs ml-2">5 agents, full report</p>
          <p className="mt-1">💬 Quick Q&amp;A</p>
          <p className="text-slate-600 text-xs ml-2">Live data + chat</p>
        </div>
      </div>
    </aside>

    {/* Main content */}
    <main className="flex-1 overflow-auto">{children}</main>
  </div>
);
