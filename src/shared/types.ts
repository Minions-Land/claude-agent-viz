// ============================================
// Shared types — contract between server & web
// ============================================

// --- Agent Tree ---

export type AgentStatus = "spawning" | "active" | "completed" | "failed";

export interface ToolCall {
  name: string;
  inputSummary: string;
  status: "running" | "success" | "error";
  startTime: number;
  endTime?: number;
}

export interface AgentNode {
  id: string;
  sessionId: string;
  parentId: string | null;
  description: string;
  subagentType: string; // "Explore" | "Plan" | "general-purpose" | etc
  status: AgentStatus;
  prompt: string;
  result: string;
  runInBackground: boolean;
  startTime: number;
  endTime?: number;
  toolCalls: ToolCall[];
  children: AgentNode[];
}

export interface SessionStats {
  totalAgents: number;
  activeAgents: number;
  completedAgents: number;
  failedAgents: number;
}

export interface SessionState {
  sessionId: string;
  projectPath: string;
  projectName: string;
  rootAgent: AgentNode;
  stats: SessionStats;
  startTime: number;
}

// --- WebSocket Events (server → client) ---

export type WSEvent =
  | { type: "session:snapshot"; session: SessionState }
  | { type: "agent:spawned"; sessionId: string; node: AgentNode }
  | { type: "agent:updated"; sessionId: string; nodeId: string; changes: Partial<AgentNode> }
  | { type: "agent:completed"; sessionId: string; nodeId: string; result: string; endTime: number }
  | { type: "agent:failed"; sessionId: string; nodeId: string; error: string; endTime: number }
  | { type: "session:ended"; sessionId: string };

// --- Hook Payloads (from Claude Code stdin) ---

export interface HookPayload {
  tool_name: string;
  tool_input: Record<string, unknown>;
  session_id: string;
}

// --- API Responses ---

export interface ProjectInfo {
  path: string;
  name: string;
  sessions: string[];
}
