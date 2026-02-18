# Hook Setup

AgentHUD uses one shared hook script for all supported tools:

- `hooks/task-hook.sh`

This script reads JSON from stdin, normalizes fields, and writes task status into Redis.

## 1) Make Hook Executable

```bash
chmod +x hooks/task-hook.sh
```

## 2) Ensure Dependencies

- `redis-cli`
- `jq`

## 3) Tool Config Examples

Use absolute paths where possible.

### Claude Code (`~/.claude/settings.json`)

```json
{
  "hooks": {
    "Stop": [
      {
        "command": "MC_TOOL=claude-code /Users/you/Repos/agenthud/hooks/task-hook.sh"
      }
    ],
    "SessionStart": [
      {
        "command": "MC_TOOL=claude-code /Users/you/Repos/agenthud/hooks/task-hook.sh"
      }
    ],
    "SessionEnd": [
      {
        "command": "MC_TOOL=claude-code /Users/you/Repos/agenthud/hooks/task-hook.sh"
      }
    ]
  }
}
```

### Gemini CLI (`~/.gemini/settings.json`)

```json
{
  "hooks": {
    "onStop": "MC_TOOL=gemini-cli /Users/you/Repos/agenthud/hooks/task-hook.sh",
    "onStart": "MC_TOOL=gemini-cli /Users/you/Repos/agenthud/hooks/task-hook.sh",
    "onSessionEnd": "MC_TOOL=gemini-cli /Users/you/Repos/agenthud/hooks/task-hook.sh"
  }
}
```

### Cursor (`~/.cursor/hooks.json`)

```json
{
  "hooks": [
    {
      "event": "TaskCompleted",
      "command": "MC_TOOL=cursor /Users/you/Repos/agenthud/hooks/task-hook.sh"
    },
    {
      "event": "SessionStart",
      "command": "MC_TOOL=cursor /Users/you/Repos/agenthud/hooks/task-hook.sh"
    },
    {
      "event": "SessionEnd",
      "command": "MC_TOOL=cursor /Users/you/Repos/agenthud/hooks/task-hook.sh"
    }
  ]
}
```

### Codex CLI (`~/.codex/config.toml`) notify stopgap

```toml
# Stopgap approach until native event hooks are standardized:
# route notify/stop events to shared script with MC_TOOL=codex
[notify]
command = "MC_TOOL=codex /Users/you/Repos/agenthud/hooks/task-hook.sh"
```

If your local tool schema differs, keep the same command target and environment variable:

- `MC_TOOL=claude-code`
- `MC_TOOL=gemini-cli`
- `MC_TOOL=cursor`
- `MC_TOOL=codex`

The hook script is compatible as long as the tool sends JSON on stdin.
