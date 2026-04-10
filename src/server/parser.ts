// ============================================
// JSONL Transcript Parser
// ============================================
//
// Parses Claude Code JSONL transcript files and reconstructs an AgentTree.
//
// JSONL format (one JSON object per line):
//   { type: "user"|"assistant"|"queue-operation", parentUuid, uuid, message, timestamp, sessionId, ... }
//
// Assistant messages may contain tool_use blocks in message.content[].
// When tool_use.name === "Agent" (or "Task"), a subagent was spawned.
// The tool_use.input has: { prompt, description, subagent_type }
//
// User messages may contain tool_result blocks referencing a tool_use_id.
// When a tool_result corresponds to an Agent tool_use, it carries:
//   toolUseResult: { status, agentId, agentType, content, totalDurationMs }

import { readFileSync } from "fs";
import type { AgentNode, SessionState, ToolCall } from "../shared/types.js";
import { computeStats } from "./state.js";

// ---------------------------------------------------------------------------
// Raw JSONL line shape (loose typing — real files have many optional fields)
// ---------------------------------------------------------------------------

interface JsonlToolUse {
  id: string;
  name: string;
  type: "tool_use";
  input: Record<string, unknown>;
}

interface JsonlToolResult {
  tool_use_id: string;
  type: "tool_result";
  content?: Array<{ text?: string; type?: string }> | string;
}

interface JsonlToolUseResult {
  status?: string;
  agentId?: string;
  agentType?: string;
  content?: Array<{ text?: string }>;
  totalDurationMs?: number;
}

interface JsonlLine {
  type: "user" | "assistant" | "queue-operation" | string;
  parentUuid?: string | null;
  uuid?: string;
  sessionId?: string;
  timestamp?: string;
  agentId?: string;
  cwd?: string;
  message?: {
    role?: string;
    content?: string | Array<JsonlToolUse | JsonlToolResult | Record<string, unknown>>;
  };
  toolUseResult?: JsonlToolUseResult;
  isSidechain?: boolean;
  isMeta?: boolean;
}

// ---------------------------------------------------------------------------
// Parser context — tracks state while walking lines
// ---------------------------------------------------------------------------

interface PendingAgent {
  toolUseId: string;
  nodeId: string;        // the AgentNode.id we assigned
  parentNodeId: string;  // the AgentNode that spawned it
  description: string;
  prompt: string;
  subagentType: string;
  runInBackground: boolean;
  startTime: number;
}

interface ParserContext {
  sessionId: string;
  projectPath: string;
  projectName: string;

  // uuid -> AgentNode.id mapping
  // The uuid of the assistant message that contains the Agent tool_use
  // maps to the AgentNode that "owns" that conversation turn.
  uuidToNodeId: Map<string, string>;

  // tool_use_id -> PendingAgent (waiting for tool_result)
  pendingAgents: Map<string, PendingAgent>;

  // All nodes by id
  nodesById: Map<string, AgentNode>;

  // Root node
  rootNode: AgentNode | null;

  // Track which uuid belongs to which agentId (for subagent files)
  agentIdToNodeId: Map<string, string>;

  nodeCounter: number;
}

function makeNodeId(ctx: ParserContext): string {
  return `node-${++ctx.nodeCounter}`;
}

function tsToMs(ts?: string): number {
  if (!ts) return Date.now();
  return new Date(ts).getTime() || Date.now();
}

// ---------------------------------------------------------------------------
// Parse a single JSONL line
// ---------------------------------------------------------------------------

function processLine(ctx: ParserContext, line: JsonlLine): void {
  if (line.type === "queue-operation") return;
  if (line.isMeta) return;
  if (!line.uuid) return;

  // Capture sessionId / project info from first real line
  if (!ctx.sessionId && line.sessionId) {
    ctx.sessionId = line.sessionId;
  }
  if (!ctx.projectPath && line.cwd) {
    ctx.projectPath = line.cwd;
    ctx.projectName = line.cwd.split("/").pop() || line.cwd;
  }

  const ts = tsToMs(line.timestamp);

  // Determine which AgentNode "owns" this message.
  // If parentUuid maps to a known node, this message belongs to that node.
  // Otherwise it belongs to root.
  let ownerNodeId: string | null = null;

  if (line.parentUuid && ctx.uuidToNodeId.has(line.parentUuid)) {
    ownerNodeId = ctx.uuidToNodeId.get(line.parentUuid)!;
  } else if (line.agentId && ctx.agentIdToNodeId.has(line.agentId)) {
    ownerNodeId = ctx.agentIdToNodeId.get(line.agentId)!;
  }

  // If we still don't have an owner, create or use root
  if (!ownerNodeId) {
    if (!ctx.rootNode) {
      const rootId = makeNodeId(ctx);
      ctx.rootNode = {
        id: rootId,
        sessionId: ctx.sessionId,
        parentId: null,
        description: "Root agent",
        subagentType: "root",
        status: "active",
        prompt: "",
        result: "",
        runInBackground: false,
        startTime: ts,
        toolCalls: [],
        children: [],
      };
      ctx.nodesById.set(rootId, ctx.rootNode);
    }
    ownerNodeId = ctx.rootNode.id;
  }

  // Map this uuid to the same owner
  ctx.uuidToNodeId.set(line.uuid, ownerNodeId);

  if (line.type === "user") {
    processUserLine(ctx, line, ownerNodeId, ts);
  } else if (line.type === "assistant") {
    processAssistantLine(ctx, line, ownerNodeId, ts);
  }
}

// ---------------------------------------------------------------------------
// Process assistant messages — look for tool_use blocks
// ---------------------------------------------------------------------------

function processAssistantLine(
  ctx: ParserContext,
  line: JsonlLine,
  ownerNodeId: string,
  ts: number,
): void {
  const content = line.message?.content;
  if (!Array.isArray(content)) return;

  for (const block of content) {
    if (block.type !== "tool_use") continue;
    const tu = block as JsonlToolUse;

    const isAgent = /^(Agent|Task)$/i.test(tu.name);

    if (isAgent) {
      // Spawning a subagent
      const childId = makeNodeId(ctx);
      const input = tu.input || {};
      const description =
        (input.description as string) ||
        (input.prompt as string)?.slice(0, 200) ||
        tu.name;
      const prompt = (input.prompt as string) || "";
      const subagentType = (input.subagent_type as string) || tu.name;

      const childNode: AgentNode = {
        id: childId,
        sessionId: ctx.sessionId,
        parentId: ownerNodeId,
        description: description.slice(0, 200),
        subagentType,
        status: "spawning",
        prompt,
        result: "",
        runInBackground: Boolean(input.run_in_background),
        startTime: ts,
        toolCalls: [],
        children: [],
      };

      ctx.nodesById.set(childId, childNode);

      // Add as child of owner
      const parentNode = ctx.nodesById.get(ownerNodeId);
      if (parentNode) {
        parentNode.children.push(childNode);
      }

      // Track pending agent by tool_use_id
      ctx.pendingAgents.set(tu.id, {
        toolUseId: tu.id,
        nodeId: childId,
        parentNodeId: ownerNodeId,
        description,
        prompt,
        subagentType,
        runInBackground: Boolean(input.run_in_background),
        startTime: ts,
      });

      // Map this uuid to the child so subsequent messages in the
      // child's conversation chain map to the child node
      ctx.uuidToNodeId.set(line.uuid!, childId);
    } else {
      // Regular tool call — record it on the owner node
      const ownerNode = ctx.nodesById.get(ownerNodeId);
      if (ownerNode) {
        const toolCall: ToolCall = {
          name: tu.name,
          inputSummary: summarizeInput(tu.input || {}),
          status: "running",
          startTime: ts,
        };
        ownerNode.toolCalls.push(toolCall);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Process user messages — look for tool_result blocks
// ---------------------------------------------------------------------------

function processUserLine(
  ctx: ParserContext,
  line: JsonlLine,
  ownerNodeId: string,
  ts: number,
): void {
  const content = line.message?.content;

  // Check for tool_result in content array
  if (Array.isArray(content)) {
    for (const block of content) {
      if (block.type !== "tool_result") continue;
      const tr = block as JsonlToolResult;

      // Is this a result for a pending Agent?
      const pending = ctx.pendingAgents.get(tr.tool_use_id);
      if (pending) {
        const childNode = ctx.nodesById.get(pending.nodeId);
        if (childNode) {
          // Check toolUseResult for status
          const tur = line.toolUseResult;
          const status = tur?.status || "completed";
          childNode.status = status === "completed" ? "completed" : "failed";
          childNode.endTime = ts;

          // Extract result text
          let resultText = "";
          if (tur?.content && Array.isArray(tur.content)) {
            resultText = tur.content
              .map((c) => c.text || "")
              .join("\n")
              .slice(0, 500);
          } else if (typeof tr.content === "string") {
            resultText = tr.content.slice(0, 500);
          } else if (Array.isArray(tr.content)) {
            resultText = tr.content
              .map((c) => c.text || "")
              .join("\n")
              .slice(0, 500);
          }
          childNode.result = resultText;

          // Map agentId if present
          if (tur?.agentId) {
            ctx.agentIdToNodeId.set(tur.agentId, pending.nodeId);
          }
        }
        ctx.pendingAgents.delete(tr.tool_use_id);

        // Map this uuid back to the parent (conversation returns to parent)
        ctx.uuidToNodeId.set(line.uuid!, pending.parentNodeId);
      } else {
        // Regular tool result — mark the tool call as done
        const ownerNode = ctx.nodesById.get(ownerNodeId);
        if (ownerNode) {
          const tc = [...ownerNode.toolCalls]
            .reverse()
            .find((t) => t.status === "running");
          if (tc) {
            tc.status = "success";
            tc.endTime = ts;
          }
        }
      }
    }
  }

  // If this is the first user message (the prompt), capture it on root
  if (
    ctx.rootNode &&
    !ctx.rootNode.prompt &&
    typeof content === "string" &&
    content.length > 0 &&
    !line.isMeta
  ) {
    ctx.rootNode.prompt = content.slice(0, 500);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Parse a JSONL file and return a SessionState.
 * Reads the entire file synchronously (fine for initial load).
 */
export function parseJsonlFile(filePath: string): SessionState | null {
  try {
    const raw = readFileSync(filePath, "utf-8");
    return parseJsonlContent(raw, filePath);
  } catch (err) {
    console.error(`[parser] Failed to read ${filePath}:`, err);
    return null;
  }
}

/**
 * Parse JSONL content string and return a SessionState.
 */
export function parseJsonlContent(
  content: string,
  filePath: string = "",
): SessionState | null {
  const ctx = createContext(filePath);
  const lines = content.split("\n");

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    try {
      const parsed: JsonlLine = JSON.parse(trimmed);
      processLine(ctx, parsed);
    } catch {
      // Skip malformed lines
    }
  }

  return finalizeContext(ctx);
}

/**
 * Parse only new lines appended to a file (incremental parsing).
 * Returns the updated SessionState, or null if nothing useful was parsed.
 */
export function parseJsonlLines(
  lines: string[],
  existingCtx?: ParserContext,
  filePath?: string,
): { session: SessionState | null; ctx: ParserContext } {
  const ctx = existingCtx || createContext(filePath || "");

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    try {
      const parsed: JsonlLine = JSON.parse(trimmed);
      processLine(ctx, parsed);
    } catch {
      // Skip malformed lines
    }
  }

  return { session: finalizeContext(ctx), ctx };
}

/** Expose context creation for incremental parsing in the watcher. */
export function createContext(filePath: string): ParserContext {
  // Extract sessionId and project info from file path
  // Path pattern: ~/.claude/projects/<project-dir>/<session-id>.jsonl
  let sessionId = "";
  let projectPath = "";
  let projectName = "";

  const match = filePath.match(
    /\.claude\/projects\/([^/]+)\/([^/]+)\.jsonl$/,
  );
  if (match) {
    const projectDir = match[1]; // e.g. "-Users-mjm-Eureka"
    sessionId = match[2];        // e.g. "6d99234d-460a-40dd-a1da-7e6631efad86"
    // Convert project dir back to a readable name
    projectName = projectDir.replace(/^-/, "").split("-").pop() || projectDir;
    projectPath = "/" + projectDir.replace(/^-/, "").replace(/-/g, "/");
  }

  return {
    sessionId,
    projectPath,
    projectName,
    uuidToNodeId: new Map(),
    pendingAgents: new Map(),
    nodesById: new Map(),
    rootNode: null,
    agentIdToNodeId: new Map(),
    nodeCounter: 0,
  };
}

function finalizeContext(ctx: ParserContext): SessionState | null {
  if (!ctx.rootNode) return null;

  // Mark any still-pending agents as active (they haven't completed yet)
  for (const pending of ctx.pendingAgents.values()) {
    const node = ctx.nodesById.get(pending.nodeId);
    if (node && node.status === "spawning") {
      node.status = "active";
    }
  }

  return {
    sessionId: ctx.sessionId,
    projectPath: ctx.projectPath,
    projectName: ctx.projectName,
    rootAgent: ctx.rootNode,
    stats: computeStats(ctx.rootNode),
    startTime: ctx.rootNode.startTime,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function summarizeInput(input: Record<string, unknown>): string {
  const keys = Object.keys(input);
  if (keys.length === 0) return "(no input)";

  for (const key of ["command", "path", "file_path", "query", "url", "content"]) {
    if (typeof input[key] === "string") {
      const val = input[key] as string;
      return val.length > 120 ? val.slice(0, 117) + "..." : val;
    }
  }

  for (const key of keys) {
    if (typeof input[key] === "string") {
      const val = input[key] as string;
      return `${key}: ${val.length > 100 ? val.slice(0, 97) + "..." : val}`;
    }
  }

  return keys.join(", ");
}

export type { ParserContext };
