// ============================================
// Main Server Entry Point
// ============================================

import express from "express";
import cors from "cors";
import { createServer } from "http";
import { WebSocketServer } from "ws";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { hookRouter } from "./hooks.js";
import { addClient, removeClient, getSessions, getSession } from "./state.js";
import { startWatcher } from "./watcher.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PORT = 7890;

const app = express();
app.use(cors());
app.use(express.json({ limit: "50mb" }));

// Mount hook endpoints
app.use("/hook", hookRouter);

// API Endpoints
app.get("/api/sessions", (_req, res) => {
  res.json(getSessions());
});

app.get("/api/sessions/:id", (req, res) => {
  const session = getSession(req.params.id);
  if (session) {
    res.json(session);
  } else {
    res.status(404).json({ error: "Session not found" });
  }
});

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

// Serve frontend static files
const webDistPath = join(__dirname, "../../dist/web");
app.use(express.static(webDistPath));
app.get("*", (_req, res, next) => {
  if (_req.path.startsWith("/api") || _req.path.startsWith("/hook") || _req.path.startsWith("/ws")) {
    return next();
  }
  res.sendFile(join(webDistPath, "index.html"));
});

// Create HTTP Server
const server = createServer(app);

// Setup WebSocket Server
const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws) => {
  console.log("[ws] Client connected");
  addClient(ws);

  // Send current sessions upon connection
  const sessions = getSessions();
  for (const session of sessions) {
    ws.send(JSON.stringify({ type: "session:snapshot", session }));
  }

  ws.on("close", () => {
    console.log("[ws] Client disconnected");
    removeClient(ws);
  });

  ws.on("error", (err) => {
    console.error("[ws] error:", err);
  });
});

// Start Server
server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
  console.log(`WebSocket listening on ws://localhost:${PORT}/ws`);
  console.log(`Hooks API ready at http://localhost:${PORT}/hook/pre-tool`);

  // Start watching JSONL files for live updates
  startWatcher();
});
