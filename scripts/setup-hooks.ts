#!/usr/bin/env tsx
// ============================================
// CLI script: register Claude Code hooks in
// ~/.claude/settings.json so PreToolUse and
// PostToolUse fire curl to our viz server.
// ============================================

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join } from "path";
import { homedir } from "os";

const SETTINGS_PATH = join(homedir(), ".claude", "settings.json");
const SERVER_URL = "http://localhost:7890";

const HOOK_COMMAND_PRE = `curl -s -X POST ${SERVER_URL}/hook/pre-tool -H 'Content-Type: application/json' -d @-`;
const HOOK_COMMAND_POST = `curl -s -X POST ${SERVER_URL}/hook/post-tool -H 'Content-Type: application/json' -d @-`;

interface HookEntry {
  matcher: string;
  hooks: { type: string; command: string }[];
}

interface Settings {
  hooks?: {
    PreToolUse?: HookEntry[];
    PostToolUse?: HookEntry[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

function loadSettings(): Settings {
  if (!existsSync(SETTINGS_PATH)) {
    return {};
  }
  const raw = readFileSync(SETTINGS_PATH, "utf-8");
  return JSON.parse(raw) as Settings;
}

function saveSettings(settings: Settings): void {
  const dir = join(homedir(), ".claude");
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2) + "\n", "utf-8");
}

function upsertHook(
  entries: HookEntry[],
  matcher: string,
  hookType: string,
  command: string,
): HookEntry[] {
  const existing = entries.find((e) => e.matcher === matcher);
  if (existing) {
    const hook = existing.hooks.find((h) => h.type === hookType);
    if (hook) {
      hook.command = command;
    } else {
      existing.hooks.push({ type: hookType, command });
    }
  } else {
    entries.push({ matcher, hooks: [{ type: hookType, command }] });
  }
  return entries;
}

function main() {
  console.log(`Reading settings from ${SETTINGS_PATH}`);
  const settings = loadSettings();

  if (!settings.hooks) {
    settings.hooks = {};
  }

  // PreToolUse hooks
  if (!Array.isArray(settings.hooks.PreToolUse)) {
    settings.hooks.PreToolUse = [];
  }
  upsertHook(settings.hooks.PreToolUse, "Agent", "command", HOOK_COMMAND_PRE);
  upsertHook(settings.hooks.PreToolUse, "Task", "command", HOOK_COMMAND_PRE);

  // PostToolUse hooks
  if (!Array.isArray(settings.hooks.PostToolUse)) {
    settings.hooks.PostToolUse = [];
  }
  upsertHook(settings.hooks.PostToolUse, "Agent", "command", HOOK_COMMAND_POST);
  upsertHook(settings.hooks.PostToolUse, "Task", "command", HOOK_COMMAND_POST);

  saveSettings(settings);
  console.log("Hooks registered successfully:");
  console.log(`  PreToolUse  -> Agent, Task -> ${HOOK_COMMAND_PRE}`);
  console.log(`  PostToolUse -> Agent, Task -> ${HOOK_COMMAND_POST}`);
  console.log(`\nSettings saved to ${SETTINGS_PATH}`);
}

main();
