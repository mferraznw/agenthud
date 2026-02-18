# AgentHUD

Passive dashboard for monitoring AI coding agent tasks in real-time.

## Screenshot

_Screenshot placeholder_

## Quick Start

1. Install and start Redis locally.
2. Install dependencies:

```bash
npm install
```

3. Copy env template and adjust as needed:

```bash
cp .env.example .env
```

4. Configure hooks for each coding tool (see `hooks/README.md`).
5. Run AgentHUD:

```bash
npm start
```

6. Open `http://localhost:3033`.

## How It Works

1. Tool hooks emit JSON payloads when sessions/tasks change.
2. `hooks/task-hook.sh` normalizes payloads and writes task JSON to Redis keys like `mc:task:{tool}:{session}` with a 24h TTL.
3. `server.js` reads Redis and exposes:
- `GET /api/tasks` snapshot endpoint
- `GET /events` SSE endpoint with 5s polling updates
4. `public/index.html` listens to SSE and updates the dashboard cards without refresh.

## Supported Tools

| Tool | Status | Icon |
| --- | --- | --- |
| Claude Code | Supported | 🟣 |
| Codex CLI | Supported | 🟢 |
| Gemini CLI | Supported | 🔵 |
| Cursor | Supported | 🟡 |

## Configuration

Set through environment variables:

- `REDIS_URL` (default: `redis://localhost:6379/0`)
- `PORT` (default: `3033`)

Example `.env`:

```env
REDIS_URL=redis://localhost:6379/0
PORT=3033
```

## Hook Setup

Hook configuration examples for Claude Code, Gemini CLI, Cursor, and Codex CLI are in `hooks/README.md`.

## License

MIT
