import type { AgentStatus } from "@shared/types";

export function formatDuration(ms: number): string {
  if (ms < 0) return "0s";
  if (ms < 1000) return `${ms}ms`;
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) {
    return totalSeconds < 10
      ? `${totalSeconds.toFixed(1)}s`
      : `${Math.floor(totalSeconds)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  if (minutes < 60) {
    return `${minutes}m ${seconds}s`;
  }
  const hours = Math.floor(minutes / 60);
  const remainMinutes = minutes % 60;
  return `${hours}h ${remainMinutes}m`;
}

export function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + "...";
}

export function getStatusColor(status: AgentStatus): string {
  switch (status) {
    case "active":
      return "text-agent-active";
    case "completed":
      return "text-agent-completed";
    case "failed":
      return "text-agent-failed";
    case "spawning":
      return "text-agent-spawning";
    default:
      return "text-agent-waiting";
  }
}

export function getStatusBgColor(status: AgentStatus): string {
  switch (status) {
    case "active":
      return "bg-agent-active";
    case "completed":
      return "bg-agent-completed";
    case "failed":
      return "bg-agent-failed";
    case "spawning":
      return "bg-agent-spawning";
    default:
      return "bg-agent-waiting";
  }
}

export function getStatusHex(status: AgentStatus): string {
  switch (status) {
    case "active":
      return "#22c55e";
    case "completed":
      return "#3b82f6";
    case "failed":
      return "#ef4444";
    case "spawning":
      return "#eab308";
    default:
      return "#6b7280";
  }
}

export function getStatusIcon(status: AgentStatus): string {
  switch (status) {
    case "active":
      return "\u25B6";
    case "completed":
      return "\u2713";
    case "failed":
      return "\u2717";
    case "spawning":
      return "\u25CB";
    default:
      return "\u2022";
  }
}
