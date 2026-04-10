import React, { useState, useMemo } from "react";
import type { AgentNode, ToolCall } from "@shared/types";
import {
  formatDuration,
  formatTime,
  truncateText,
  getStatusColor,
  getStatusBgColor,
  getStatusIcon,
} from "../utils/format";

interface DetailPanelProps {
  agent: AgentNode | null;
}

function ToolCallList({ toolCalls }: { toolCalls: ToolCall[] }) {
  // Group tool calls by name
  const grouped = useMemo(() => {
    const map = new Map<string, { count: number; statuses: ToolCall["status"][] }>();
    for (const tc of toolCalls) {
      const entry = map.get(tc.name) ?? { count: 0, statuses: [] };
      entry.count += 1;
      entry.statuses.push(tc.status);
      map.set(tc.name, entry);
    }
    return Array.from(map.entries());
  }, [toolCalls]);

  if (grouped.length === 0) {
    return <span className="text-xs text-slate-500">No tool calls</span>;
  }

  const statusIndicator = (status: ToolCall["status"]) => {
    switch (status) {
      case "running":
        return "text-agent-active";
      case "success":
        return "text-agent-completed";
      case "error":
        return "text-agent-failed";
    }
  };

  return (
    <div className="space-y-1">
      {grouped.map(([name, { count, statuses }]) => {
        const hasError = statuses.includes("error");
        const hasRunning = statuses.includes("running");
        const displayStatus = hasError
          ? "error"
          : hasRunning
            ? "running"
            : "success";
        return (
          <div
            key={name}
            className="flex items-center gap-2 text-xs"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                displayStatus === "error"
                  ? "bg-agent-failed"
                  : displayStatus === "running"
                    ? "bg-agent-active"
                    : "bg-agent-completed"
              }`}
            />
            <span className="text-slate-300 font-mono">{name}</span>
            {count > 1 && (
              <span className="text-slate-500">{"\u00D7"}{count}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function CollapsibleSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-t border-slate-700 pt-3">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors w-full text-left"
      >
        <span className="text-[10px]">{open ? "\u25BC" : "\u25B6"}</span>
        {title}
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}

export default function DetailPanel({ agent }: DetailPanelProps) {
  if (!agent) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-slate-500">
        Click an agent node to view details
      </div>
    );
  }

  const now = Date.now();
  const duration = (agent.endTime ?? now) - agent.startTime;
  const isActive = agent.status === "active" || agent.status === "spawning";

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4">
      {/* Header */}
      <div>
        <h2 className="text-base font-semibold text-slate-200">
          {agent.description || "Agent"}
        </h2>
        <div className="flex items-center gap-2 mt-2">
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 font-medium">
            {agent.subagentType}
          </span>
          <span
            className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${getStatusBgColor(agent.status)} text-white bg-opacity-20`}
          >
            {getStatusIcon(agent.status)} {agent.status}
          </span>
          {agent.runInBackground && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700 text-slate-400">
              background
            </span>
          )}
        </div>
      </div>

      {/* Timing */}
      <div className="border-t border-slate-700 pt-3">
        <h3 className="text-xs font-medium text-slate-400 mb-2">Timing</h3>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="text-slate-500">Started</span>
            <div className="text-slate-300 font-mono">
              {formatTime(agent.startTime)}
            </div>
          </div>
          <div>
            <span className="text-slate-500">Duration</span>
            <div className={`font-mono ${isActive ? "text-agent-active" : "text-slate-300"}`}>
              {formatDuration(Math.max(0, duration))}
              {isActive && " ..."}
            </div>
          </div>
          {agent.endTime && (
            <div>
              <span className="text-slate-500">Ended</span>
              <div className="text-slate-300 font-mono">
                {formatTime(agent.endTime)}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Prompt */}
      {agent.prompt && (
        <CollapsibleSection title="Prompt">
          <pre className="text-xs text-slate-400 whitespace-pre-wrap break-words font-mono bg-slate-900 rounded p-2 max-h-40 overflow-y-auto">
            {agent.prompt}
          </pre>
        </CollapsibleSection>
      )}

      {/* Tool Calls */}
      <CollapsibleSection title={`Tool Calls (${agent.toolCalls.length})`} defaultOpen>
        <ToolCallList toolCalls={agent.toolCalls} />
      </CollapsibleSection>

      {/* Result */}
      {agent.result && (
        <CollapsibleSection title="Result">
          <pre className="text-xs text-slate-400 whitespace-pre-wrap break-words font-mono bg-slate-900 rounded p-2 max-h-40 overflow-y-auto">
            {agent.result}
          </pre>
        </CollapsibleSection>
      )}

      {/* Children */}
      {agent.children.length > 0 && (
        <CollapsibleSection
          title={`Children (${agent.children.length})`}
          defaultOpen
        >
          <div className="space-y-1">
            {agent.children.map((child) => (
              <div key={child.id} className="flex items-center gap-2 text-xs">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${getStatusBgColor(child.status)}`}
                />
                <span className="text-slate-300 truncate">
                  {child.description || child.subagentType}
                </span>
                <span className={`ml-auto text-[10px] ${getStatusColor(child.status)}`}>
                  {child.status}
                </span>
              </div>
            ))}
          </div>
        </CollapsibleSection>
      )}
    </div>
  );
}
