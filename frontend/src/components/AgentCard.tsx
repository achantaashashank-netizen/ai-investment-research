import React from "react";
import { AgentState, AgentStatus } from "../types";

const STATUS_CONFIG: Record<AgentStatus, { ring: string; dot: string; label: string }> = {
  idle:    { ring: "border-slate-700",  dot: "bg-slate-600",   label: "Waiting" },
  running: { ring: "border-blue-500",   dot: "bg-blue-500",    label: "Running" },
  done:    { ring: "border-emerald-500", dot: "bg-emerald-400", label: "Done" },
  error:   { ring: "border-red-500",    dot: "bg-red-500",     label: "Error" },
};

export const AgentCard: React.FC<{ agent: AgentState }> = ({ agent }) => {
  const cfg = STATUS_CONFIG[agent.status];

  return (
    <div className={`bg-slate-800 rounded-xl p-4 border-2 transition-all duration-300 ${cfg.ring} ${
      agent.status === "running" ? "agent-running" : ""
    }`}>
      <div className="flex items-center gap-3 mb-2">
        <span className="text-2xl">{agent.icon}</span>
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-sm">{agent.label}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className={`w-2 h-2 rounded-full ${cfg.dot} ${
              agent.status === "running" ? "animate-pulse" : ""
            }`} />
            <span className="text-xs text-slate-400">{cfg.label}</span>
          </div>
        </div>
      </div>

      {agent.message && (
        <p className="text-slate-400 text-xs leading-relaxed line-clamp-2">
          {agent.message}
        </p>
      )}

      {agent.status === "done" && agent.summary && (
        <p className="text-emerald-400 text-xs mt-2 leading-relaxed">
          ✓ {agent.summary}
        </p>
      )}
    </div>
  );
};
