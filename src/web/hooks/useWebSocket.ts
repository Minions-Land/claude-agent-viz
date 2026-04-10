import { useState, useEffect, useRef, useCallback } from "react";
import type { SessionState, WSEvent, AgentNode } from "@shared/types";

interface UseWebSocketReturn {
  session: SessionState | null;
  connected: boolean;
  lastEvent: WSEvent | null;
}

function findNodeById(root: AgentNode, id: string): AgentNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNodeById(child, id);
    if (found) return found;
  }
  return null;
}

function addNodeToParent(root: AgentNode, node: AgentNode): AgentNode {
  if (node.parentId === root.id) {
    return {
      ...root,
      children: [...root.children, node],
    };
  }
  return {
    ...root,
    children: root.children.map((child) => addNodeToParent(child, node)),
  };
}

function updateNodeInTree(
  root: AgentNode,
  nodeId: string,
  changes: Partial<AgentNode>,
): AgentNode {
  if (root.id === nodeId) {
    return { ...root, ...changes };
  }
  return {
    ...root,
    children: root.children.map((child) =>
      updateNodeInTree(child, nodeId, changes),
    ),
  };
}

function countAgents(
  root: AgentNode,
): { total: number; active: number; completed: number; failed: number } {
  let total = 1;
  let active = root.status === "active" || root.status === "spawning" ? 1 : 0;
  let completed = root.status === "completed" ? 1 : 0;
  let failed = root.status === "failed" ? 1 : 0;
  for (const child of root.children) {
    const childCounts = countAgents(child);
    total += childCounts.total;
    active += childCounts.active;
    completed += childCounts.completed;
    failed += childCounts.failed;
  }
  return { total, active, completed, failed };
}

export function useWebSocket(): UseWebSocketReturn {
  const [session, setSession] = useState<SessionState | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState<WSEvent | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const retryCountRef = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl =
      import.meta.env.DEV
        ? "ws://localhost:7890/ws"
        : `${protocol}//${window.location.host}/ws`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      retryCountRef.current = 0;
    };

    ws.onclose = () => {
      setConnected(false);
      wsRef.current = null;

      // Exponential backoff: 1s, 2s, 4s, max 10s
      const delay = Math.min(
        1000 * Math.pow(2, retryCountRef.current),
        10000,
      );
      retryCountRef.current += 1;
      retryTimerRef.current = setTimeout(connect, delay);
    };

    ws.onerror = () => {
      ws.close();
    };

    ws.onmessage = (event: MessageEvent) => {
      try {
        const wsEvent: WSEvent = JSON.parse(event.data as string);
        setLastEvent(wsEvent);

        switch (wsEvent.type) {
          case "session:snapshot":
            setSession(wsEvent.session);
            break;

          case "agent:spawned":
            setSession((prev) => {
              if (!prev || prev.sessionId !== wsEvent.sessionId) return prev;
              const newRoot = addNodeToParent(prev.rootAgent, wsEvent.node);
              const stats = countAgents(newRoot);
              return {
                ...prev,
                rootAgent: newRoot,
                stats: {
                  totalAgents: stats.total,
                  activeAgents: stats.active,
                  completedAgents: stats.completed,
                  failedAgents: stats.failed,
                },
              };
            });
            break;

          case "agent:completed":
            setSession((prev) => {
              if (!prev || prev.sessionId !== wsEvent.sessionId) return prev;
              const newRoot = updateNodeInTree(prev.rootAgent, wsEvent.nodeId, {
                status: "completed",
                result: wsEvent.result,
                endTime: wsEvent.endTime,
              });
              const stats = countAgents(newRoot);
              return {
                ...prev,
                rootAgent: newRoot,
                stats: {
                  totalAgents: stats.total,
                  activeAgents: stats.active,
                  completedAgents: stats.completed,
                  failedAgents: stats.failed,
                },
              };
            });
            break;

          case "agent:failed":
            setSession((prev) => {
              if (!prev || prev.sessionId !== wsEvent.sessionId) return prev;
              const newRoot = updateNodeInTree(prev.rootAgent, wsEvent.nodeId, {
                status: "failed",
                result: wsEvent.error,
                endTime: wsEvent.endTime,
              });
              const stats = countAgents(newRoot);
              return {
                ...prev,
                rootAgent: newRoot,
                stats: {
                  totalAgents: stats.total,
                  activeAgents: stats.active,
                  completedAgents: stats.completed,
                  failedAgents: stats.failed,
                },
              };
            });
            break;

          case "agent:updated":
            setSession((prev) => {
              if (!prev || prev.sessionId !== wsEvent.sessionId) return prev;
              const newRoot = updateNodeInTree(
                prev.rootAgent,
                wsEvent.nodeId,
                wsEvent.changes,
              );
              const stats = countAgents(newRoot);
              return {
                ...prev,
                rootAgent: newRoot,
                stats: {
                  totalAgents: stats.total,
                  activeAgents: stats.active,
                  completedAgents: stats.completed,
                  failedAgents: stats.failed,
                },
              };
            });
            break;

          case "session:ended":
            // Keep the session data visible but mark as ended
            break;
        }
      } catch {
        // Ignore malformed messages
      }
    };
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connect]);

  return { session, connected, lastEvent };
}
