import React, { useState, useEffect } from "react";
import type { SessionState } from "@shared/types";
import { formatDuration } from "../utils/format";
import SessionList from "./SessionList";

interface StatusBarProps {
  session: SessionState | null;
  connected: boolean;
  onSessionSelect: (session: SessionState) => void;
}

export default function StatusBar({
  session,
  connected,
  onSessionSelect,
}: StatusBarProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const duration = session ? now - session.startTime : 0;
  const sessionIdShort = session
    ? session.sessionId.slice(0, 8) + "..."
    : "---";

  return (
    <div className="h-12 bg-slate-800 border-b border-slate-700 flex items-center px-4 gap-4 shrink-0">
      {/* Connection status */}
      <div className="flex items-center gap-2">
        <span
          className={`w-2.5 h-2.5 rounded-full ${
            connected ? "bg-agent-active" : "bg-agent-failed"
          }`}
        />
        <span className="text-xs text-slate-400">
          {connected ? "Connected" : "Disconnected"}
        </span>
      </div>

      {/* Divider */}
      <div className="w-px h-6 bg-slate-600" />

      {/* Project name and session */}
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-sm font-medium text-slate-200 truncate">
          {session?.projectName ?? "No project"}
        </span>
        <span className="text-xs text-slate-500 font-mono">
          {sessionIdShort}
        </span>
      </div>

      {/* Session selector */}
      <SessionList onSessionSelect={onSessionSelect} />

      {/* Spacer */}
      <div className="flex-1" />

      {/* Agent counts */}
      {session && (
        <div className="flex items-center gap-3 text-xs">
          <span className="text-agent-active font-medium">
            {session.stats.activeAgents} active
          </span>
          <span className="text-slate-400">/</span>
          <span className="text-slate-300">
            {session.stats.totalAgents} total
          </span>
          {session.stats.failedAgents > 0 && (
            <>
              <span className="text-slate-400">/</span>
              <span className="text-agent-failed">
                {session.stats.failedAgents} failed
              </span>
            </>
          )}
        </div>
      )}

      {/* Divider */}
      <div className="w-px h-6 bg-slate-600" />

      {/* Duration */}
      <div className="text-xs text-slate-400 font-mono">
        {session ? formatDuration(duration) : "--:--"}
      </div>
    </div>
  );
}
