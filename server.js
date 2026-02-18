const path = require("path");
const express = require("express");
const Redis = require("ioredis");

const PORT = Number(process.env.PORT || 3033);
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379/0";
const TASK_SET_KEY = "mc:tasks:recent";
const TASK_TTL_SECONDS = 86400;
const POLL_INTERVAL_MS = 5000;

const app = express();
const redis = new Redis(REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1
});

redis.on("error", (err) => {
  console.error("[redis] connection error:", err.message);
});

async function ensureRedisConnection() {
  if (redis.status === "wait") {
    await redis.connect();
  }
}

function safeParseTask(value, key) {
  try {
    const parsed = JSON.parse(value);
    return {
      tool: parsed.tool || "unknown",
      session: parsed.session || "unknown",
      status: parsed.status || "unknown",
      summary: parsed.summary || "",
      event: parsed.event || "unknown",
      project: parsed.project || "unknown",
      cwd: parsed.cwd || "unknown",
      updated: parsed.updated || new Date().toISOString(),
      key
    };
  } catch (error) {
    return null;
  }
}

function updatedAtMs(task) {
  const ms = Date.parse(task.updated);
  return Number.isNaN(ms) ? 0 : ms;
}

function summarize(tasks) {
  let active = 0;
  let completed = 0;

  for (const task of tasks) {
    if (task.status === "running" || task.status === "unknown") {
      active += 1;
    } else if (task.status === "done" || task.status === "ended") {
      completed += 1;
    }
  }

  return {
    total: tasks.length,
    active,
    completed
  };
}

async function loadTasks() {
  await ensureRedisConnection();

  const now = Math.floor(Date.now() / 1000);
  const cutoff = now - TASK_TTL_SECONDS;
  const keys = await redis.zrangebyscore(TASK_SET_KEY, cutoff, "+inf");

  if (!keys.length) {
    return [];
  }

  const getPipeline = redis.pipeline();
  for (const key of keys) {
    getPipeline.get(key);
  }
  const responses = await getPipeline.exec();

  const tasks = [];
  const missingKeys = [];

  responses.forEach((result, index) => {
    const key = keys[index];

    if (!result) {
      missingKeys.push(key);
      return;
    }

    const [error, value] = result;
    if (error || !value) {
      missingKeys.push(key);
      return;
    }

    const task = safeParseTask(value, key);
    if (task) {
      tasks.push(task);
    } else {
      missingKeys.push(key);
    }
  });

  if (missingKeys.length) {
    const cleanupPipeline = redis.pipeline();
    for (const key of missingKeys) {
      cleanupPipeline.zrem(TASK_SET_KEY, key);
    }
    await cleanupPipeline.exec();
  }

  const cutoffMs = Date.now() - TASK_TTL_SECONDS * 1000;

  return tasks
    .filter((task) => updatedAtMs(task) >= cutoffMs)
    .sort((a, b) => updatedAtMs(b) - updatedAtMs(a));
}

app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.get("/api/tasks", async (req, res) => {
  try {
    const tasks = await loadTasks();
    res.json({
      tasks,
      counts: summarize(tasks),
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      error: "Unable to load tasks",
      details: error.message
    });
  }
});

app.get("/events", async (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  let lastPayload = "";

  const sendSnapshot = async () => {
    try {
      const tasks = await loadTasks();
      const payload = JSON.stringify({
        tasks,
        counts: summarize(tasks),
        generatedAt: new Date().toISOString()
      });

      if (payload !== lastPayload) {
        res.write("event: tasks\n");
        res.write(`data: ${payload}\n\n`);
        lastPayload = payload;
      }
    } catch (error) {
      res.write("event: error\n");
      res.write(`data: ${JSON.stringify({ message: "Unable to load tasks" })}\n\n`);
    }
  };

  await sendSnapshot();
  const pollTimer = setInterval(sendSnapshot, POLL_INTERVAL_MS);
  const keepAliveTimer = setInterval(() => {
    res.write(": keepalive\n\n");
  }, 15000);

  req.on("close", () => {
    clearInterval(pollTimer);
    clearInterval(keepAliveTimer);
    res.end();
  });
});

app.listen(PORT, () => {
  console.log(`AgentHUD server running at http://localhost:${PORT}`);
});
