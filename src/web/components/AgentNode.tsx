import React, { useState, useEffect, memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { AgentNode as AgentNodeType } from "@shared/types";
import {
  formatDuration,
  getStatusBgColor,
  getStatusColor,
  getStatusIcon,
} from "../utils/format";

interface AgentNodeData extends Record<string, unknown> {
  id: string;
  description: string;
  subagentType: string;
  status: "spawning" | "active" | "completed" | "failed";
  startTime: number;
  endTime?: number;
  parentId: string | null;
}

function AgentNodeComponent({ data }: NodeProps) {
  const nodeData = data as unknown as AgentNodeData;
  const [now, setNow] = useState(Date.now());
  const isActive =
    nodeData.status === "active" || nodeData.status === "spawning";

  useEffect(() => {
    if (!isActive) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isActive]);

  const duration = (nodeData.endTime ?? now) - nodeData.startTime;

  const statusBarColors: Record<string, string> = {
    active: "bg-agent-active",
    completed: "bg-agent-completed",
    failed: "bg-agent-failed",
    spawning: "bg-agent-spawning",
  };

  const typeBadgeColors: Record<string, string> = {
    Explore: "bg-purple-900 text-purple-300",
    Plan: "bg-blue-900 text-blue-300",
    Code: "bg-green-900 text-green-300",
    Review: "bg-amber-900 text-amber-300",
  };

  const badgeColor =
    typeBadgeColors[nodeData.subagentType] ?? "bg-slate-700 text-slate-300";

  return (
    <div
      className={`w-[220px] rounded-lg border border-slate-600 bg-slate-800 shadow-lg overflow-hidden cursor-pointer hover:border-slate-500 transition-colors ${
        isActive ? "agent-pulse" : ""
      }`}
    >
      {/* Target handle (top) */}
      {nodeData.parentId !== null && (
        <Handle
          type="target"
          position={Position.Top}
          className="!bg-slate-500 !w-2 !h-2 !border-0"
        />
      )}

      {/* Status bar */}
      <div
        className={`h-1 ${statusBarColors[nodeData.status] ?? "bg-agent-waiting"}`}
      />

      {/* Content */}
      <div className="px-3 py-2">
        {/* Description */}
        <div
          className="text-sm font-semibold text-slate-200 truncate"
          title={nodeData.description}
        >
          {nodeData.description || "Agent"}
        </div>

        {/* Type badge + status */}
        <div className="flex items-center gap-2 mt-1.5">
          <span
            className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${badgeColor}`}
          >
            {nodeData.subagentType}
          </span>
          <span
            className={`text-[10px] font-medium ${getStatusColor(nodeData.status)}`}
          >
            {getStatusIcon(nodeData.status)} {nodeData.status}
          </span>
        </div>

        {/* Duration */}
        <div className="text-[10px] text-slate-500 mt-1">
          {formatDuration(Math.max(0, duration))}
        </div>
      </div>

      {/* Source handle (bottom) */}
      <Handle
        type="source"
        position={Position.Bottom}
        className="!bg-slate-500 !w-2 !h-2 !border-0"
      />
    </div>
  );
}

export default memo(AgentNodeComponent);
