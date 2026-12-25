import { glob, open, readFile, stat } from "node:fs/promises";
import { watch } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { DatabaseSync } from "node:sqlite";

export function latestTurns(home, ids) {
  const turns = new Map();
  let database;
  try {
    database = new DatabaseSync(path.join(home, "thread_history_1.sqlite"), { readOnly: true });
    const latest = database.prepare(`
      SELECT status, started_at, completed_at FROM thread_turns
      WHERE thread_id = ? ORDER BY rollout_ordinal DESC LIMIT 1
    `);
    for (const id of ids) {
      const turn = latest.get(id);
      if (turn) turns.set(id, turn);
    }
  } catch {
    // Older clients and sandboxed runs may only expose the rollout files.
    return null;
  } finally {
    database?.close();
  }
  return turns;
}

export function activity(state, turn) {
  const modified = Math.max(state.activityAt || 0, (turn?.started_at || 0) * 1000,
    (turn?.completed_at || 0) * 1000) || state.modified;
  return {
    modified,
    running: turn ? turn.status === "inProgress" : Boolean(state.running),
    status: turn?.status
  };
}

export function recordEvent(state, event) {
  const data = event.payload;
  if (!data) return;
  const time = Date.parse(event.timestamp);
  if (event.type === "token_usage_record" || (event.type === "event_msg" &&
      ["task_started", "item_completed", "task_complete", "turn_aborted"].includes(data.type))) {
    if (Number.isFinite(time)) state.activityAt = Math.max(state.activityAt || 0, time);
  }
  if (event.type === "turn_context") state.model = data.model;
  if (event.type === "session_meta") {
    state.kind = data.source?.subagent?.other === "guardian" ? "guardian_review" : data.thread_source;
    state.source = data.originator || (typeof data.source === "string" ? data.source : "未知");
    state.project = data.cwd && path.basename(data.cwd);
    state.parent = data.source?.subagent?.thread_spawn?.parent_thread_id;
    state.account = data.creator_account_id;
  }
  if (event.type === "token_usage_record" && data.usage && data.response_id) {
    const usage = data.usage;
    if (state.ids.has(data.response_id) || !Number.isFinite(usage.total_tokens)) return;
    state.ids.add(data.response_id);
    state.turnModel = data.model;
    const message = state.pendingMessage;
    state.pendingMessage = null;
    state.calls.push({
      response: data.response_id, turn: data.turn_id, message,
      time, model: data.model || state.model, total: usage.total_tokens,
      input: usage.input_tokens, cached: usage.cached_input_tokens || 0,
      output: usage.output_tokens, reasoning: usage.reasoning_output_tokens || 0
    });
  }
  if (event.type !== "event_msg") return;
  if (data.type === "task_started") {
    state.pendingMessage = null;
    state.running = true;
    state.turn = data.turn_id;
    state.turnModel = null;
  }
  if (data.type === "task_complete" || data.type === "turn_aborted") {
    state.running = false;
    const last = state.calls.at(-1);
    if (last && last.turn === data.turn_id) {
      last.turnDuration = data.duration_ms;
      last.turnLatency = data.time_to_first_token_ms;
    }
    if (Number.isFinite(data.time_to_first_token_ms)) {
      state.latency = data.time_to_first_token_ms;
      state.timings.push({ time, latency: state.latency, model: state.turnModel || state.model });
    }
  }
  if (data.type === "token_count") {
    const limits = data.rate_limits;
    if (limits?.limit_id === "codex") {
      state.plan = limits.plan_type;
      state.limits = [limits.primary, limits.secondary].filter(window =>
        Number.isFinite(window?.used_percent) && Number.isFinite(window.resets_at)).map(window => ({
        minutes: window.window_minutes, remaining: Math.max(0, Math.min(100, Math.round(100 - window.used_percent))),
        reset: window.resets_at * 1000
      }));
      state.limitTime = time;
    }
    if (data.info?.model_context_window) {
      state.capacity = data.info.model_context_window;
      state.context = data.info.last_token_usage?.total_tokens;
      state.contextTime = time;
      state.contextInput = data.info.last_token_usage?.input_tokens;
    }
  }
  if (data.type !== "item_completed" || data.item?.type !== "AgentMessage") return;
  const tokens = data.content_token_count;
  const duration = data.completed_at_ms - data.started_at_ms;
  if (!Number.isSafeInteger(tokens) || tokens <= 0 || !Number.isFinite(data.started_at_ms)
      || !Number.isFinite(duration) || duration <= 0) return;
  state.sample = { tokens, duration, time, speed: tokens * 1000 / duration };
  state.pendingMessage = state.sample;
  state.tokens += tokens;
  state.duration += duration;
}

export function archivedTasks(home, ids) {
  let database;
  try {
    database = new DatabaseSync(path.join(home, "state_5.sqlite"), { readOnly: true });
    const query = database.prepare("SELECT archived FROM threads WHERE id = ?");
    const flags = new Map();
    for (const id of ids) {
      const row = query.get(id);
      if (row) flags.set(id, Boolean(row.archived));
    }
    return flags;
  } catch {
    // Without desktop metadata the rollout directory determines archive status.
    return null;
  } finally {
    database?.close();
  }
}

async function taskTitles(home, ids) {
  const titles = new Map();
  if (!ids.length) return titles;
  let database;
  try {
    database = new DatabaseSync(path.join(home, "state_5.sqlite"), { readOnly: true });
    const query = database.prepare("SELECT name, title, agent_nickname FROM threads WHERE id = ?");
    for (const id of ids) {
      const row = query.get(id);
      const label = row?.agent_nickname || row?.name || row?.title;
      if (label) titles.set(id, label.slice(0, 120));
    }
    return titles;
  } catch {
    // Use the session index when the desktop database is unavailable.
  } finally {
    database?.close();
  }
  const index = await readFile(path.join(home, "session_index.jsonl"), "utf8");
  const requested = new Set(ids);
  for (const line of index.split("\n")) {
    if (!line.trim()) continue;
    const row = JSON.parse(line);
    if (requested.has(row.id) && row.thread_name) titles.set(row.id, row.thread_name.slice(0, 120));
  }
  return titles;
}

export function createMetrics(directory = path.join(process.env.CODEX_HOME || path.join(homedir(), ".codex"), "sessions")) {
  const sessions = new Map();
  const dirty = new Set();
  let watcher;
  let activeFile;
  let failures = 0;
  async function read(file) {
    const handle = await open(file, "r");
    try {
      const { size, mtimeMs } = await handle.stat();
      let state = sessions.get(file);
      if (!state || size < state.offset) {
        const offset = Math.max(0, size - 8 * 1024 * 1024);
        state = { id: file.slice(-42, -6), calls: [], timings: [], ids: new Set(), tokens: 0, duration: 0,
          modified: mtimeMs, skipFirst: offset > 0, offset, partial: offset > 0 };
        if (offset > 0) {
          const lines = handle.readLines({ start: 0, autoClose: false });
          for await (const line of lines) {
            const first = JSON.parse(line);
            if (first.type === "session_meta") recordEvent(state, first);
            break;
          }
        }
        sessions.set(file, state);
      }
      if (size === state.offset) return;
      const buffer = Buffer.alloc(size - state.offset);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, state.offset);
      const end = buffer.lastIndexOf(10, bytesRead - 1);
      if (end < 0) return;
      const lines = buffer.toString("utf8", 0, end).split("\n");
      if (state.skipFirst) lines.shift();
      state.skipFirst = false;
      for (const line of lines) {
        if (!line.trim()) continue;
        try { recordEvent(state, JSON.parse(line)); } catch { failures++; }
      }
      state.offset += end + 1;
      state.modified = mtimeMs;
    } finally {
      await handle.close();
    }
  }
  function findActiveFile(id) {
    let database;
    try {
      database = new DatabaseSync(path.join(path.dirname(directory), "state_5.sqlite"), { readOnly: true });
      const row = database.prepare("SELECT rollout_path FROM threads WHERE id = ? AND archived = 0").get(id);
      if (!row?.rollout_path) return;
      const relative = path.relative(path.toNamespacedPath(directory), path.toNamespacedPath(row.rollout_path));
      if (!relative.startsWith("..") && !path.isAbsolute(relative) && relative.endsWith("-" + id + ".jsonl")) {
        return row.rollout_path;
      }
    } catch {
      // Clients without the thread index use the recent rollout scan below.
    } finally {
      database?.close();
    }
  }
  async function refresh({ includeTitles = false, sampleOnly = false, activeId } = {}) {
    if (sampleOnly && !activeId) return { failures, sessions: [] };
    if (sampleOnly && !watcher) {
      if (sessions.get(activeFile)?.id !== activeId) {
        sessions.clear();
        activeFile = findActiveFile(activeId);
      }
      if (activeFile) {
        try {
          await read(activeFile);
          return sampleReport(activeId);
        } catch {
          sessions.delete(activeFile);
          failures++;
        }
      }
    }
    if (!watcher) {
      watcher = watch(directory, { recursive: true, persistent: false }, (_, name) => {
        if (name?.endsWith(".jsonl")) dirty.add(path.join(directory, name));
      });
      watcher.on("error", () => { failures++; watcher.close(); watcher = null; });
      const files = [];
      for await (const file of glob("**/rollout-*.jsonl", { cwd: directory })) {
        const full = path.join(directory, file);
        try { files.push({ full, time: (await stat(full)).mtimeMs }); } catch { failures++; }
      }
      for (const { full } of files.sort((left, right) => right.time - left.time).slice(0, 32)) dirty.add(full);
    }
    const pending = [...dirty];
    dirty.clear();
    for (const file of pending) {
      try { await read(file); } catch { sessions.delete(file); failures++; }
    }
    if (sampleOnly && !pending.length) return sampleReport(activeId);
    const sorted = [...sessions.entries()].sort((left, right) => right[1].modified - left[1].modified);
    for (const [file] of sorted.slice(32)) sessions.delete(file);
    if (sampleOnly) return sampleReport(activeId);
    const recent = sorted.slice(0, 32);
    const threadIds = recent.map(([, state]) => state.id);
    const home = path.dirname(directory);
    const turns = latestTurns(home, threadIds);
    const archiveFlags = includeTitles ? archivedTasks(home, threadIds) : null;
    let titles;
    if (includeTitles) {
      try { titles = await taskTitles(home, threadIds); }
      catch { failures++; }
    }
    return {
      failures,
      sessions: recent.map(([, state]) => {
        const { ids, offset, turn, calls, timings, account, pendingMessage, ...summary } = state;
        return { ...summary, archived: archiveFlags?.get(state.id), title: titles?.get(state.id),
          ...activity(state, turns?.get(state.id)), timings: timings.slice(-500),
          calls: calls.slice(-500).map(({ response, turn, ...call }) => call), partial: state.partial || calls.length > 500 };
      })
    };
  }
  function sampleReport(activeId) {
    for (const state of sessions.values()) {
      if (state.id === activeId) return { failures, sessions: [{ id: activeId, sample: state.sample }] };
    }
    return { failures, sessions: [] };
  }
  return { refresh, close: () => { watcher?.close(); sessions.clear(); dirty.clear(); } };
}
