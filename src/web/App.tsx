import React, { useState, useMemo, useCallback } from "react";
import type { AgentNode, SessionState } from "@shared/types";
import { useWebSocket } from "./hooks/useWebSocket";
import { useAgentTree } from "./hooks/useAgentTree";
import StatusBar from "./components/StatusBar";
import AgentTree from "./components/AgentTree";
import DetailPanel from "./components/DetailPanel";
import Timeline from "./components/Timeline";

type ViewMode = "tree" | "timeline";

function findNodeById(root: AgentNode, id: string): AgentNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

export default function App() {
  const { session: wsSession, connected } = useWebSocket();
  const [manualSession, setManualSession] = useState<SessionState | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [timelineOpen, setTimelineOpen] = useState(false);

  // Use manual session if set, otherwise use WebSocket session
  const session = manualSession ?? wsSession;

  // When a new WS session arrives, clear the manual override
  // (but only if the manual session is from a different session ID)
  const effectiveSession = useMemo(() => {
    if (manualSession && wsSession && manualSession.sessionId !== wsSession.sessionId) {
      return manualSession;
    }
    return wsSession ?? manualSession;
  }, [wsSession, manualSession]);

  const { nodes, edges, onNodesChange, onEdgesChange } =
    useAgentTree(effectiveSession);

  const selectedAgent = useMemo(() => {
    if (!selectedNodeId || !effectiveSession) return null;
    return findNodeById(effectiveSession.rootAgent, selectedNodeId);
  }, [selectedNodeId, effectiveSession]);

  const handleSelectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
  }, []);

  const handleSessionSelect = useCallback((newSession: SessionState) => {
    setManualSession(newSession);
    setSelectedNodeId(null);
  }, []);

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-900 text-slate-200 overflow-hidden">
      {/* Top: StatusBar */}
      <StatusBar
        session={effectiveSession}
        connected={connected}
        onSessionSelect={handleSessionSelect}
      />

      {/* Middle: AgentTree + DetailPanel */}
      <div className="flex-1 flex min-h-0">
        {/* AgentTree (left ~70%) */}
        <div className="flex-[7] min-w-0 relative">
          {effectiveSession ? (
            <AgentTree
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onSelectNode={handleSelectNode}
            />
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-slate-500">
              <div className="text-lg mb-2">No active session</div>
              <div className="text-sm">
                {connected
                  ? "Waiting for agent activity..."
                  : "Connecting to server..."}
              </div>
              {!connected && (
                <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
                  <span className="w-2 h-2 rounded-full bg-agent-failed animate-pulse" />
                  Attempting to reconnect
                </div>
              )}
            </div>
          )}
        </div>

        {/* DetailPanel (right ~30%) */}
        <div className="flex-[3] min-w-[280px] max-w-[400px] border-l border-slate-700 bg-slate-800/50">
          <DetailPanel agent={selectedAgent} />
        </div>
      </div>

      {/* Bottom: Timeline toggle */}
      <div className="shrink-0">
        <button
          onClick={() => setTimelineOpen(!timelineOpen)}
          className="w-full h-7 bg-slate-800 border-t border-slate-700 flex items-center justify-center gap-2 text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-750 transition-colors"
        >
          <span className="text-[10px]">
            {timelineOpen ? "\u25BC" : "\u25B2"}
          </span>
          Timeline
          <span className="text-[10px]">
            {timelineOpen ? "\u25BC" : "\u25B2"}
          </span>
        </button>
        {timelineOpen && (
          <div className="h-48 bg-slate-850 border-t border-slate-700 bg-slate-900">
            <Timeline
              rootAgent={effectiveSession?.rootAgent ?? null}
              sessionStartTime={effectiveSession?.startTime ?? Date.now()}
              onSelectNode={handleSelectNode}
              selectedNodeId={selectedNodeId}
            />
          </div>
        )}
      </div>
    </div>
  );
}
