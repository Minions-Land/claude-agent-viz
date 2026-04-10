import React, { useState, useEffect } from "react";
import type { SessionState } from "@shared/types";

interface SessionListProps {
  onSessionSelect: (session: SessionState) => void;
}

interface SessionSummary {
  sessionId: string;
  projectName: string;
}

export default function SessionList({ onSessionSelect }: SessionListProps) {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sessions");
      if (res.ok) {
        const data: SessionSummary[] = await res.json();
        setSessions(data);
      }
    } catch {
      // API might not be available yet
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = async (sessionId: string) => {
    try {
      const res = await fetch(`/api/sessions/${sessionId}`);
      if (res.ok) {
        const session: SessionState = await res.json();
        onSessionSelect(session);
      }
    } catch {
      // ignore
    }
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        onClick={() => {
          setOpen(!open);
          if (!open) fetchSessions();
        }}
        className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 transition-colors"
      >
        Sessions
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 w-64 bg-slate-800 border border-slate-600 rounded shadow-lg z-50 max-h-60 overflow-y-auto">
          {loading && (
            <div className="px-3 py-2 text-xs text-slate-400">Loading...</div>
          )}
          {!loading && sessions.length === 0 && (
            <div className="px-3 py-2 text-xs text-slate-500">
              No sessions found
            </div>
          )}
          {sessions.map((s) => (
            <button
              key={s.sessionId}
              onClick={() => handleSelect(s.sessionId)}
              className="w-full text-left px-3 py-2 text-xs hover:bg-slate-700 transition-colors border-b border-slate-700 last:border-b-0"
            >
              <div className="text-slate-200 font-medium truncate">
                {s.projectName}
              </div>
              <div className="text-slate-500 font-mono text-[10px]">
                {s.sessionId.slice(0, 12)}...
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
