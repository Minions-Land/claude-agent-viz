import type { WebSocket } from "ws";
import type {
  AgentNode,
  SessionState,
  SessionStats,
  WSEvent,
  ToolCall,
} from "../shared/types.js";

// ============================================
// WS client registry & Broadcasting
// ============================================

const wsClients = new Set<WebSocket>();

export function addClient(ws: WebSocket): void {
  wsClients.add(ws);
}

export function removeClient(ws: WebSocket): void {
  wsClients.delete(ws);
}

export function broadcast(event: WSEvent): void {
  const data = JSON.stringify(event);
  for (const ws of wsClients) {
    if (ws.readyState === 1 /* OPEN */) {
      ws.send(data);
    }
  }
}

// ============================================
// State Management
// ============================================

const sessions = new Map<string, SessionState>();

export function getSessions(): SessionState[] {
  return Array.from(sessions.values());
}

export function getSession(sessionId: string): SessionState | undefined {
  return sessions.get(sessionId);
}

export function setSession(session: SessionState): void {
  sessions.set(session.sessionId, session);
  broadcast({ type: "session:snapshot", session });
}

export function removeSession(sessionId: string): void {
  sessions.delete(sessionId);
  broadcast({ type: "session:ended", sessionId });
}

// ---------------------------------------------------------------------------
// Tree helpers
// ---------------------------------------------------------------------------

export function computeStats(root: AgentNode): SessionStats {
  let totalAgents = 0;
  let activeAgents = 0;
  let completedAgents = 0;
  let failedAgents = 0;

  function walk(node: AgentNode): void {
    totalAgents++;
    if (node.status === "active" || node.status === "spawning") activeAgents++;
    else if (node.status === "completed") completedAgents++;
    else if (node.status === "failed") failedAgents++;
    for (const child of node.children) walk(child);
  }
  walk(root);
  return { totalAgents, activeAgents, completedAgents, failedAgents };
}

export function findNode(root: AgentNode, id: string): AgentNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Mutation Helpers for Watcher/Parser
// ---------------------------------------------------------------------------

export function createOrUpdateAgentNode(
  sessionId: string,
  node: AgentNode,
): void {
  let session = sessions.get(sessionId);

  // If session doesn't exist, this node becomes the root
  if (!session) {
    session = {
      sessionId,
      projectPath: "",
      projectName: "Session " + sessionId.substring(0, 8),
      rootAgent: node,
      stats: computeStats(node),
      startTime: node.startTime,
    };
    sessions.set(sessionId, session);
    broadcast({ type: "session:snapshot", session });
    return;
  }

  // Update existing node or add as child
  const existingNode = findNode(session.rootAgent, node.id);

  if (existingNode) {
    Object.assign(existingNode, node);
    session.stats = computeStats(session.rootAgent);
    broadcast({
      type: "agent:updated",
      sessionId,
      nodeId: node.id,
      changes: node,
    });
  } else if (node.parentId) {
    const parentNode = findNode(session.rootAgent, node.parentId);
    if (parentNode) {
      parentNode.children.push(node);
      session.stats = computeStats(session.rootAgent);
      broadcast({ type: "agent:spawned", sessionId, node });
    }
  } else {
    // New root? Replace existing.
    session.rootAgent = node;
    session.stats = computeStats(node);
    broadcast({ type: "session:snapshot", session });
  }
}

export function addToolCall(sessionId: string, nodeId: string, toolCall: ToolCall): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  const node = findNode(session.rootAgent, nodeId);
  if (!node) return;

  node.toolCalls.push(toolCall);
  broadcast({
    type: "agent:updated",
    sessionId,
    nodeId,
    changes: { toolCalls: [...node.toolCalls] },
  });
}

export function updateToolCall(sessionId: string, nodeId: string, toolCallName: string, updates: Partial<ToolCall>): void {
  const session = sessions.get(sessionId);
  if (!session) return;
  const node = findNode(session.rootAgent, nodeId);
  if (!node) return;

  const tc = [...node.toolCalls].reverse().find(t => t.name === toolCallName && t.status === "running");
  if (tc) {
    Object.assign(tc, updates);
    broadcast({
      type: "agent:updated",
      sessionId,
      nodeId,
      changes: { toolCalls: [...node.toolCalls] },
    });
  }
}
