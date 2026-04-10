// ============================================
// Express router for Claude Code hook endpoints
// ============================================

import { Router, type Request, type Response } from "express";
import type { HookPayload } from "../shared/types.js";
// Using the new watcher-based approach, so we can ignore these hooks if we want,
// or use them in parallel. Since handlePreTool/handlePostTool were removed from state,
// we just log them for now.

export const hookRouter = Router();

hookRouter.use((req, _res, next) => {
  if (!req.is("json") && !req.headers["content-type"]) {
    req.headers["content-type"] = "application/json";
  }
  next();
});

hookRouter.post("/pre-tool", (req: Request, res: Response) => {
  res.json({ ok: true });
});

hookRouter.post("/post-tool", (req: Request, res: Response) => {
  res.json({ ok: true });
});
