import React, { useMemo, useState, useEffect, useRef } from "react";
import type { AgentNode, AgentStatus } from "@shared/types";
import { formatDuration, getStatusHex, truncateText } from "../utils/format";

interface TimelineProps {
  rootAgent: AgentNode | null;
  sessionStartTime: number;
  onSelectNode: (nodeId: string) => void;
  selectedNodeId: string | null;
}

interface FlatRow {
  agent: AgentNode;
  depth: number;
}

function flattenAgents(agent: AgentNode, depth: number): FlatRow[] {
  const rows: FlatRow[] = [{ agent, depth }];
  for (const child of agent.children) {
    rows.push(...flattenAgents(child, depth + 1));
  }
  return rows;
}

export default function Timeline({
  rootAgent,
  sessionStartTime,
  onSelectNode,
  selectedNodeId,
}: TimelineProps) {
  const [now, setNow] = useState(Date.now());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const rows = useMemo(() => {
    if (!rootAgent) return [];
    return flattenAgents(rootAgent, 0);
  }, [rootAgent]);

  // Calculate total time span for scaling
  const totalDuration = now - sessionStartTime;

  // Time axis markers
  const timeMarkers = useMemo(() => {
    if (totalDuration <= 0) return [];
    const markers: { label: string; percent: number }[] = [];
    // Aim for ~5-8 markers
    const interval = totalDuration / 6;
    for (let i = 0; i <= 6; i++) {
      const ms = interval * i;
      markers.push({
        label: formatDuration(Math.round(ms)),
        percent: (ms / totalDuration) * 100,
      });
    }
    return markers;
  }, [totalDuration]);

  if (!rootAgent || rows.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-slate-500">
        No agents to display
      </div>
    );
  }

  const LABEL_WIDTH = 200;

  return (
    <div className="h-full overflow-auto" ref={containerRef}>
      {/* Time axis */}
      <div className="flex sticky top-0 bg-slate-800 z-10 border-b border-slate-700">
        <div
          className="shrink-0 text-[10px] text-slate-500 px-2 py-1"
          style={{ width: LABEL_WIDTH }}
        >
          Agent
        </div>
        <div className="flex-1 relative h-6">
          {timeMarkers.map((m, i) => (
            <span
              key={i}
              className="absolute text-[10px] text-slate-500 -translate-x-1/2 top-1"
              style={{ left: `${m.percent}%` }}
            >
              {m.label}
            </span>
          ))}
        </div>
      </div>

      {/* Rows */}
      {rows.map(({ agent, depth }) => {
        const agentStart = agent.startTime - sessionStartTime;
        const agentEnd = (agent.endTime ?? now) - sessionStartTime;
        const isActive =
          agent.status === "active" || agent.status === "spawning";
        const isSelected = agent.id === selectedNodeId;

        const leftPercent =
          totalDuration > 0 ? (agentStart / totalDuration) * 100 : 0;
        const widthPercent =
          totalDuration > 0
            ? ((agentEnd - agentStart) / totalDuration) * 100
            : 0;

        const barColor = getStatusHex(agent.status);

        return (
          <div
            key={agent.id}
            className={`flex items-center h-8 hover:bg-slate-750 cursor-pointer transition-colors ${
              isSelected ? "bg-slate-700" : "hover:bg-slate-800/50"
            }`}
            onClick={() => onSelectNode(agent.id)}
          >
            {/* Label */}
            <div
              className="shrink-0 text-xs text-slate-300 truncate px-2"
              style={{
                width: LABEL_WIDTH,
                paddingLeft: `${8 + depth * 16}px`,
              }}
              title={agent.description}
            >
              {truncateText(agent.description || agent.subagentType, 24)}
            </div>

            {/* Bar area */}
            <div className="flex-1 relative h-full">
              <div
                className={`absolute top-1.5 h-5 rounded-sm ${isActive ? "bar-animate-end" : ""}`}
                style={{
                  left: `${Math.max(0, leftPercent)}%`,
                  width: `${Math.max(0.5, widthPercent)}%`,
                  backgroundColor: barColor,
                  opacity: 0.8,
                }}
              >
                {/* Duration label inside bar if wide enough */}
                {widthPercent > 5 && (
                  <span className="absolute inset-0 flex items-center justify-center text-[9px] text-white font-medium">
                    {formatDuration(Math.max(0, agentEnd - agentStart))}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
