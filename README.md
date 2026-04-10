# Claude Agent Viz

实时可视化 Claude Code 的 Agent / Subagent 层级结构。

当你在 Claude Code 中使用多 agent 协作时（如 `Agent`、`Task` 工具），本工具会自动解析 `~/.claude/projects/` 下的 JSONL 会话日志，以交互式树状图的形式展示所有 agent 的父子关系、运行状态、工具调用和时间线。

---

## 功能特性

- **Agent 树可视化** — 基于 React Flow + Dagre 自动布局，展示 root agent 与所有 subagent 的层级关系
- **实时更新** — 通过 chokidar 监听 JSONL 文件变化 + WebSocket 推送，页面自动刷新
- **Session 管理** — 自动发现所有历史会话，支持切换查看不同 session
- **详情面板** — 点击任意 agent 节点查看 prompt、result、工具调用列表等详细信息
- **时间线视图** — 底部可展开的 Gantt 风格时间线，直观展示各 agent 的并行/串行执行情况
- **Hook 集成** — 可选配置 Claude Code 的 PreToolUse / PostToolUse hook，获取更精确的实时事件
- **暗色主题** — 全局深色 UI，适合长时间使用

---

## 系统要求

- **Node.js** >= 18
- **npm** >= 9
- **Claude Code** — 需要有 `~/.claude/projects/` 目录下的 JSONL 会话文件

---

## 快速开始

### 1. 克隆仓库

```bash
git clone https://github.com/<your-username>/claude-agent-viz.git
cd claude-agent-viz
```

### 2. 安装依赖

```bash
npm install
```

### 3. 构建前端

```bash
npx vite build --emptyOutDir
```

### 4. 启动服务器

```bash
npx tsx src/server/index.ts
```

### 5. 打开浏览器

访问 **http://localhost:7890**

页面会自动加载并展示你本地 `~/.claude/projects/` 下所有 Claude Code 会话的 agent 树。

---

## 开发模式

如果你需要修改代码并实时预览：

```bash
# 终端 1：启动后端（带热重载）
npm run dev:server

# 终端 2：启动 Vite 前端开发服务器
npm run dev:web
```

开发模式下前端运行在 `http://localhost:5173`，API 请求会自动代理到后端 `localhost:7890`。

或者用一条命令同时启动：

```bash
npm run dev
```

---

## 配置 Hook（可选）

Claude Code 支持 [Hook 机制](https://docs.anthropic.com/en/docs/claude-code/hooks)，可以在 agent 调用工具前后触发自定义命令。配置 hook 后，可视化工具能获得更精确的实时事件通知。

运行以下命令自动注册 hook：

```bash
npm run setup-hooks
```

这会在 `~/.claude/settings.json` 中添加如下配置：

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Agent",
        "hooks": [{ "type": "command", "command": "curl -s -X POST http://localhost:7890/hook/pre-tool -H 'Content-Type: application/json' -d @-" }]
      },
      {
        "matcher": "Task",
        "hooks": [{ "type": "command", "command": "curl -s -X POST http://localhost:7890/hook/pre-tool -H 'Content-Type: application/json' -d @-" }]
      }
    ],
    "PostToolUse": [
      {
        "matcher": "Agent",
        "hooks": [{ "type": "command", "command": "curl -s -X POST http://localhost:7890/hook/post-tool -H 'Content-Type: application/json' -d @-" }]
      },
      {
        "matcher": "Task",
        "hooks": [{ "type": "command", "command": "curl -s -X POST http://localhost:7890/hook/post-tool -H 'Content-Type: application/json' -d @-" }]
      }
    ]
  }
}
```

> 注意：hook 需要可视化服务器正在运行（`localhost:7890`）。如果服务器未启动，hook 的 curl 请求会静默失败，不影响 Claude Code 正常使用。

---

## 项目结构

```
claude-agent-viz/
├── src/
│   ├── shared/
│   │   └── types.ts            # 前后端共享的类型定义
│   ├── server/
│   │   ├── index.ts            # Express + WebSocket 服务器入口
│   │   ├── parser.ts           # JSONL 会话文件解析器
│   │   ├── watcher.ts          # chokidar 文件监听器
│   │   ├── state.ts            # 内存中的 session 状态管理
│   │   ├── hooks.ts            # Hook API 路由处理
│   │   └── types.ts            # 服务端内部类型
│   └── web/
│       ├── index.html          # HTML 入口
│       ├── main.tsx            # React 入口
│       ├── App.tsx             # 主应用组件
│       ├── index.css           # 全局样式 (Tailwind)
│       ├── components/
│       │   ├── AgentTree.tsx    # React Flow 树状图
│       │   ├── AgentNode.tsx    # 自定义 agent 节点组件
│       │   ├── DetailPanel.tsx  # 右侧详情面板
│       │   ├── Timeline.tsx     # 底部时间线视图
│       │   ├── StatusBar.tsx    # 顶部状态栏
│       │   └── SessionList.tsx  # Session 选择器
│       ├── hooks/
│       │   ├── useWebSocket.ts  # WebSocket 连接管理
│       │   └── useAgentTree.ts  # Agent 树数据转换
│       └── utils/
│           ├── format.ts        # 格式化工具函数
│           └── layout.ts        # Dagre 自动布局
├── scripts/
│   └── setup-hooks.ts          # Hook 注册脚本
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.js
└── postcss.config.js
```

---

## 工作原理

```
┌─────────────┐     JSONL 文件变化      ┌──────────────┐     WebSocket      ┌──────────────┐
│ Claude Code  │ ──────────────────────> │   后端服务器   │ ────────────────> │   浏览器前端   │
│              │     Hook 事件 (可选)     │  :7890       │     REST API      │              │
│  ~/.claude/  │ ──────────────────────> │              │ <───────────────> │  React Flow  │
│  projects/   │                         │  Express     │                   │  + Dagre     │
└─────────────┘                         │  + WS        │                   └──────────────┘
                                        └──────────────┘
```

1. **数据源**：Claude Code 在 `~/.claude/projects/<project>/` 下为每个会话生成 JSONL 格式的日志文件
2. **解析**：后端的 `parser.ts` 解析 JSONL 中的 `tool_use`（Agent/Task）和 `tool_result` 事件，构建 agent 父子树
3. **监听**：`watcher.ts` 使用 chokidar 监听文件变化，增量更新 session 状态
4. **推送**：通过 WebSocket 将 session snapshot 推送给所有连接的浏览器客户端
5. **渲染**：前端使用 React Flow 渲染交互式节点图，Dagre 算法自动计算布局

---

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/health` | 健康检查 |
| GET | `/api/sessions` | 获取所有 session 列表 |
| GET | `/api/sessions/:id` | 获取指定 session 详情 |
| POST | `/hook/pre-tool` | PreToolUse hook 接收端 |
| POST | `/hook/post-tool` | PostToolUse hook 接收端 |
| WS | `/ws` | WebSocket 实时事件推送 |

---

## 常见问题

**Q: 页面打开后是空白的？**

确保你访问的是 `http://localhost:7890` 而不是 `localhost:5173`（除非你在开发模式下）。如果仍然空白，打开浏览器开发者工具查看 Console 是否有报错。

**Q: 没有看到任何 session？**

检查 `~/.claude/projects/` 目录下是否有 `.jsonl` 文件。这些文件由 Claude Code 在使用过程中自动生成。

**Q: Hook 配置后 Claude Code 报错？**

确保可视化服务器正在运行。如果不想使用 hook，可以从 `~/.claude/settings.json` 中删除相关配置。即使不配置 hook，工具也能通过监听 JSONL 文件变化正常工作。

**Q: 如何只查看特定项目的 session？**

点击顶部状态栏的 "Sessions" 按钮，会列出所有 session 及其对应的项目名，点击即可切换。

---

## 技术栈

- **后端**：Express + WebSocket (ws) + chokidar + TypeScript
- **前端**：React 18 + React Flow + Dagre + Tailwind CSS
- **构建**：Vite + tsx
- **运行时**：Node.js (ESM)

---

## License

MIT
