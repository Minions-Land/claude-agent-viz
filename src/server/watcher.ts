// ============================================
// File Watcher — watches ~/.claude/projects for JSONL changes
// ============================================

import { watch, type FSWatcher } from "chokidar";
import { readFileSync, statSync, readdirSync } from "fs";
import { homedir } from "os";
import { join, basename } from "path";
import { setSession, getSession, broadcast } from "./state.js";
import {
  parseJsonlFile,
  parseJsonlLines,
  createContext,
  type ParserContext,
} from "./parser.js";

// ---------------------------------------------------------------------------
// Track file read offsets for incremental parsing
// ---------------------------------------------------------------------------

interface WatchedFile {
  filePath: string;
  byteOffset: number;       // how far we've read
  ctx: ParserContext;        // parser context for incremental updates
  sessionId: string;
}

const watchedFiles = new Map<string, WatchedFile>();

// ---------------------------------------------------------------------------
// Initial scan — parse all existing JSONL files
// ---------------------------------------------------------------------------

function initialScan(claudeDir: string): void {
  let count = 0;
  try {
    const projects = readdirSync(claudeDir);
    for (const proj of projects) {
      if (proj.startsWith('.')) continue;
      const projDir = join(claudeDir, proj);
      try {
        const files = readdirSync(projDir);
        for (const f of files) {
          if (f.endsWith('.jsonl')) {
            handleFileAdd(join(projDir, f));
            count++;
          }
        }
      } catch (err) { }
    }
  } catch (err) { }
  console.log(`[watcher] Initial scan complete. Tracking ${count} files.`);
}

// ---------------------------------------------------------------------------
// Handle a new or changed JSONL file
// ---------------------------------------------------------------------------

function handleFileAdd(filePath: string): void {
  // Only process main session files (UUID.jsonl), skip subagent files for now
  // since their data is reflected in the parent session's tool_result
  if (filePath.includes("/subagents/")) return;

  // Must be a .jsonl file
  if (!filePath.endsWith(".jsonl")) return;

  console.log(`[watcher] New file: ${filePath}`);

  const session = parseJsonlFile(filePath);
  if (!session) return;

  const ctx = createContext(filePath);

  // Read the full file to get byte offset
  let byteOffset = 0;
  try {
    const stat = statSync(filePath);
    byteOffset = stat.size;
  } catch {
    // ignore
  }

  watchedFiles.set(filePath, {
    filePath,
    byteOffset,
    ctx,
    sessionId: session.sessionId,
  });

  setSession(session);
}

function handleFileChange(filePath: string): void {
  if (filePath.includes("/subagents/")) return;
  if (!filePath.endsWith(".jsonl")) return;

  const tracked = watchedFiles.get(filePath);

  if (!tracked) {
    // File wasn't tracked yet — do a full parse
    handleFileAdd(filePath);
    return;
  }

  // Read only the new bytes
  let fileSize: number;
  try {
    const stat = statSync(filePath);
    fileSize = stat.size;
  } catch {
    return;
  }

  if (fileSize <= tracked.byteOffset) return; // no new data

  try {
    const fd = readFileSync(filePath, "utf-8");
    // Get only the new content after our last read position
    // Since we track byte offset but readFileSync gives us a string,
    // we need to slice by the byte offset converted to string position.
    // For simplicity and correctness with multi-byte chars, re-read
    // and split by lines, skipping already-processed content.
    const allContent = fd;
    const allBytes = Buffer.byteLength(allContent, "utf-8");

    // Extract new bytes
    const buf = Buffer.from(allContent, "utf-8");
    const newContent = buf.subarray(tracked.byteOffset).toString("utf-8");
    tracked.byteOffset = fileSize;

    if (!newContent.trim()) return;

    const newLines = newContent.split("\n").filter((l) => l.trim());
    if (newLines.length === 0) return;

    // Re-parse the entire file for correctness (incremental parsing
    // requires maintaining full context which is tricky with parentUuid chains).
    // This is acceptable since JSONL files are typically < 10MB.
    const session = parseJsonlFile(filePath);
    if (!session) return;

    tracked.sessionId = session.sessionId;
    setSession(session);
  } catch (err) {
    console.error(`[watcher] Error reading ${filePath}:`, err);
  }
}

function handleFileRemove(filePath: string): void {
  const tracked = watchedFiles.get(filePath);
  if (tracked) {
    broadcast({ type: "session:ended", sessionId: tracked.sessionId });
    watchedFiles.delete(filePath);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

let watcher: FSWatcher | null = null;

/**
 * Start watching ~/.claude/projects for JSONL transcript files.
 * Returns the chokidar FSWatcher instance.
 */
export function startWatcher(): FSWatcher {
  if (watcher) return watcher;

  const claudeDir = join(homedir(), ".claude", "projects");
  const globPattern = join(claudeDir, "**", "*.jsonl");

  console.log(`[watcher] Watching ${claudeDir} for JSONL files...`);

  watcher = watch(globPattern, {
    persistent: true,
    ignoreInitial: false,    // process existing files on startup
    awaitWriteFinish: {
      stabilityThreshold: 300,
      pollInterval: 100,
    },
    // Ignore node_modules but NOT .claude (which is our target)
    ignored: /node_modules/,
  });

  watcher
    .on("add", handleFileAdd)
    .on("change", handleFileChange)
    .on("unlink", handleFileRemove)
    .on("ready", () => initialScan(claudeDir))
    .on("error", (err) => {
      console.error("[watcher] Error:", err);
    });

  return watcher;
}

/**
 * Stop the file watcher.
 */
export async function stopWatcher(): Promise<void> {
  if (watcher) {
    await watcher.close();
    watcher = null;
    watchedFiles.clear();
    console.log("[watcher] Stopped.");
  }
}
