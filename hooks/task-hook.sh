#!/bin/bash
# AgentHUD — shared task status hook
# Reads JSON from stdin (tool-specific schema), extracts summary, writes to Redis
# Used by: Claude Code, Gemini CLI, Cursor, Codex

set -euo pipefail

INPUT=$(cat)

TOOL="${MC_TOOL:-unknown}"
SESSION_ID=$(echo "$INPUT" | jq -r '.session_id // .sessionId // "unknown"')
TRANSCRIPT_PATH=$(echo "$INPUT" | jq -r '.transcript_path // .transcriptPath // ""')
EVENT=$(echo "$INPUT" | jq -r '.hook_event_name // .hookEventName // .event // "unknown"')
TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
CWD=$(echo "$INPUT" | jq -r '.cwd // "unknown"')

SUMMARY=""
if [ -n "$TRANSCRIPT_PATH" ] && [ -f "$TRANSCRIPT_PATH" ]; then
  if file "$TRANSCRIPT_PATH" | grep -q "JSON"; then
    SUMMARY=$(tail -20 "$TRANSCRIPT_PATH" | grep -o '"content"[[:space:]]*:[[:space:]]*"[^"]*"' | tail -1 | sed 's/"content"[[:space:]]*:[[:space:]]*"//;s/"$//' | head -c 500)
  fi
fi

if [ -z "$SUMMARY" ]; then
  SUMMARY=$(echo "$INPUT" | jq -r '.stop_response // .response // .tool_response // ""' | head -c 500)
fi

if [ -z "$SUMMARY" ]; then
  SUMMARY="Task completed (no summary captured)"
fi

case "$EVENT" in
  Stop|stop|TurnEnd|TaskCompleted)
    STATUS="done"
    ;;
  SessionEnd|sessionEnd)
    STATUS="ended"
    ;;
  SessionStart|sessionStart|Startup)
    STATUS="running"
    ;;
  *)
    STATUS="unknown"
    ;;
esac

PROJECT=$(basename "$CWD" 2>/dev/null || echo "unknown")

REDIS_VALUE=$(jq -nc \
  --arg tool "$TOOL" \
  --arg session "$SESSION_ID" \
  --arg status "$STATUS" \
  --arg summary "$SUMMARY" \
  --arg event "$EVENT" \
  --arg project "$PROJECT" \
  --arg cwd "$CWD" \
  --arg ts "$TIMESTAMP" \
  '{tool: $tool, session: $session, status: $status, summary: $summary, event: $event, project: $project, cwd: $cwd, updated: $ts}')

REDIS_KEY="mc:task:${TOOL}:${SESSION_ID}"
redis-cli -n 0 SET "$REDIS_KEY" "$REDIS_VALUE" EX 86400 > /dev/null 2>&1 || true
redis-cli -n 0 ZADD "mc:tasks:recent" "$(date +%s)" "$REDIS_KEY" > /dev/null 2>&1 || true
redis-cli -n 0 ZREMRANGEBYSCORE "mc:tasks:recent" 0 "$(($(date +%s) - 86400))" > /dev/null 2>&1 || true

exit 0
