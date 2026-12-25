import { glob, readFile, stat } from "node:fs/promises";
import { watch } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { readContext, rolloutStream } from "./context.mjs";
import { recordEvent, latestTurns, activity, archivedTasks } from "./metrics.mjs";

export function collect(state, event) {
  const payload = event.payload;
  if (!payload) return;
  if (event.type === "token_usage_record" && payload.thread_id && payload.thread_id !== state.id) return;
  if (event.type === "session_meta") {
    state.kind = payload.thread_source;
    state.forked = Boolean(payload.forked_from_id);
    state.agent = payload.source?.subagent?.thread_spawn?.agent_nickname;
  }
  if (payload.type === "task_started") {
    state.started = Date.parse(event.timestamp);
    state.firstVisible = null;
    state.rootTurn = payload.root_turn_id;
    if (payload.turn_id) state.turns.add(payload.turn_id);
  }
  if (payload.type === "item_completed" && payload.item?.type === "AgentMessage"
      && state.started && payload.started_at_ms > state.started && !state.firstVisible) {
    state.firstVisible = payload.started_at_ms - state.started;
  }
  if (payload.type === "task_complete") {
    state.lastVisible = state.firstVisible;
    state.lastLatency = payload.time_to_first_token_ms;
  }
  if (event.type === "token_usage_record" && payload.turn_id) state.turns.add(payload.turn_id);
  if (payload.type === "raw_response_completed" && payload.guardian && payload.response_id && payload.token_usage) {
    const usage = payload.token_usage;
    state.reviews.set(payload.response_id, {
      time: Date.parse(event.timestamp), model: payload.guardian.model, total: usage.total_tokens,
      input: usage.input_tokens, cached: usage.cached_input_tokens || 0,
      output: usage.output_tokens, reasoning: usage.reasoning_output_tokens || 0
    });
  }
  recordEvent(state, event);
  if (event.type === "token_usage_record") {
    const last = state.calls.at(-1);
    if (last && last.response === payload.response_id) {
      state.context = payload.usage.total_tokens;
      state.contextTime = Date.parse(event.timestamp);
      state.reported = payload.thread_token_usage?.total_tokens;
      // A fork inherits its parent's cumulative counter, not its billable calls.
      if (state.forked && state.calls.length === 1 && Number.isFinite(state.reported)) {
        state.carried = state.reported - payload.usage.total_tokens;
      }
    }
    return;
  }
  if (event.type !== "event_msg" || payload.type !== "token_count") return;
  const total = payload.info?.total_token_usage?.total_tokens;
  const usage = payload.info?.last_token_usage;
  if (!Number.isSafeInteger(total) || !usage?.total_tokens || total === state.previous) return;
  state.previous = total;
  // A resumed thread can open with the cumulative balance from an earlier window.
  if (!state.started && !state.calls.length && !state.legacy.length && state.kind === "guardian_review") {
    state.carried = total;
    return;
  }
  const last = state.calls.at(-1);
  if (last || (state.forked && !state.started)) return;
  state.legacy.push({
    time: Date.parse(event.timestamp), model: state.model, cumulative: total,
    input: usage.input_tokens, output: usage.output_tokens, total: usage.total_tokens,
    cached: usage.cached_input_tokens || 0, reasoning: usage.reasoning_output_tokens || 0,
    estimated: true
  });
}

export function historyIndex(home = process.env.CODEX_HOME || path.join(homedir(), ".codex")) {
  const states = new Map();
  const names = new Map();
  const parents = new Map();
  const kinds = new Map();
  const contextCache = new Map();
  const reviewVersions = new Map();
  let metadata = "session_index";
  const dirty = new Set();
  const watchers = [];
  const deleted = new Map();
  const accounts = new Map();
  let version = 0;
  let failures = 0;
  let scanned = 0;
  let total = 0;
  let closed = false;
  let archive = false;
  let compressed = false;
  let pendingScans = 0;
  let busy = false;

  async function titles() {
    let database;
    try {
      database = new DatabaseSync(path.join(home, "state_5.sqlite"), { readOnly: true });
      const threads = database.prepare("SELECT id, name, title, agent_nickname, thread_source FROM threads WHERE thread_source IS NOT 'guardian_review'").all();
      const edges = database.prepare("SELECT parent_thread_id, child_thread_id FROM thread_spawn_edges").all();
      parents.clear();
      kinds.clear();
      for (const row of threads) {
        const label = row.agent_nickname || row.name || row.title;
        if (label && names.get(row.id) !== label) {
          names.set(row.id, label.slice(0,120));
          if (states.has(row.id)) states.get(row.id).version = ++version;
        }
        kinds.set(row.id, row.thread_source);

      }
      for (const row of edges) {
        parents.set(row.child_thread_id, row.parent_thread_id);
      }
      metadata = "state_5";
      return;
    } catch {
      metadata = "session_index";
    } finally { database?.close(); }
    try {
      const content = await readFile(path.join(home, "session_index.jsonl"), "utf8");
      for (const line of content.split("\n")) {
        if (!line.trim()) continue;
        const row = JSON.parse(line);
        if (names.get(row.id) === row.thread_name) continue;
        names.set(row.id, row.thread_name);
        const entry = states.get(row.id);
        if (entry) entry.version = ++version;
      }
    } catch (error) {
      if (error.code !== "ENOENT") failures++;
    }
  }

  async function read(file) {
    const packed = file.endsWith(".zst");
    const id = path.basename(file, packed ? ".jsonl.zst" : ".jsonl").slice(-36);
    try {
      const { size, mtimeMs } = await stat(file);
      let state = states.get(id);
      if (packed && state && !state.file.endsWith(".zst")) return;
      if (packed && state?.file === file && size === state.offset) return;
      if (packed || !state || state.file !== file || size < state.offset) {
        state = { id, file, offset: 0, tokens: 0, duration: 0, calls: [], ids: new Set(),
          reviews: new Map(), turns: new Set(), legacy: [], timings: [], archived: path.basename(path.dirname(file)) === "archived_sessions" };
      }
      if (size <= state.offset) return;
      const stream = rolloutStream(file, state.offset, size);
      let tail = Buffer.alloc(0);
      for await (const chunk of stream) {
        if (closed) return;
        const buffer = tail.length ? Buffer.concat([tail, chunk]) : chunk;
        let start = 0;
        for (let end = buffer.indexOf(10); end >= 0; end = buffer.indexOf(10, start)) {
          const prefix = buffer.toString("utf8", start, Math.min(start + 220, end));
          if (/"type":"(session_meta|turn_context|token_usage_record|raw_response_completed|task_started|task_complete|turn_aborted|token_count|item_completed)"/.test(prefix)) {
            try { collect(state, JSON.parse(buffer.toString("utf8", start, end))); }
            catch { failures++; }
          }
          start = end + 1;
        }
        if (!packed) state.offset += start;
        tail = buffer.subarray(start);
      }
      if (packed) state.offset = size;
      state.modified = mtimeMs;
      state.version = ++version;
      states.set(id, state);
      deleted.delete(id);
    } catch (error) {
      if (error.code !== "ENOENT") failures++;
      if (states.get(id)?.file === file) {
        states.delete(id);
        deleted.set(id, ++version);
        deleted.set("review-" + id, version);
        reviewVersions.delete("review-" + id);
      }
    }
  }

  async function changes() {
    if (busy || closed || !dirty.size) return;
    busy = true;
    const files = [...dirty];
    dirty.clear();
    try {
      for (const file of files) await read(file);
    } finally { busy = false; }
  }

  async function scan(folder, packed) {
    if (closed) return;
    const directory = path.join(home, folder);
    if (!packed) {
      const watcher = watch(directory, { recursive: true, persistent: false }, (_, name) => {
        if (name && path.basename(name).startsWith("rollout-") &&
            (name.endsWith(".jsonl") || (compressed && name.endsWith(".jsonl.zst")))) {
          dirty.add(path.join(directory, name));
        }
      });
      watcher.on("error", () => { failures++; });
      watchers.push(watcher);
    }
    const files = [];
    const pattern = packed ? "**/rollout-*.jsonl.zst" : "**/rollout-*.jsonl";
    for await (const name of glob(pattern, {cwd:directory})) {
      if (closed) return;
      const file = path.join(directory, name);
      try { files.push({ file, modified: (await stat(file)).mtimeMs }); }
      catch { failures++; }
    }
    total += files.length;
    for (const {file} of files.sort((left,right) => right.modified - left.modified)) {
      if (closed) return;
      await read(file);
      scanned++;
      await changes();
    }
  }
  let queue = titles();
  function enqueue(folder, packed = false) {
    pendingScans++;
    queue = queue.then(() => scan(folder, packed)).catch(() => { failures++; })
      .finally(() => { pendingScans--; });
    return queue;
  }
  const ready = enqueue("sessions");
  const interval = setInterval(() => { if (!pendingScans) void changes(); }, 1000);
  interval.unref();
  const titleTimer = setInterval(titles, 30000);
  titleTimer.unref();

  function snapshot(since = 0) {
    const sessions = [];
    const roots = new Map();
    const owners = new Map();
    const reviewParents = new Map();
    const kindOf = state => kinds.get(state.id) || state.kind;
    const isBackground = state => ["guardian_review", "subagent"].includes(kindOf(state));
    const mainIds = [...states.values()].filter(state => !isBackground(state)).map(state => state.id);
    const currentTurns = latestTurns(home, mainIds);
    const archiveFlags = archivedTasks(home, mainIds);
    for (const state of states.values()) {
      if (state.kind === "guardian_review") {
        for (const id of state.ids) owners.set(id,state.id);
      }
    }
    for (const state of states.values()) {
      if (!isBackground(state)) {
        for (const turn of state.turns) roots.set(turn, state.id);
      }
      for (const response of state.reviews.keys()) {
        const owner = owners.get(response);
        if (owner && owner !== state.id) reviewParents.set(owner,state.id);
      }
    }
    for (const state of states.values()) {
      const kind = kindOf(state);
      const independent = kind === "user" || kind === "agent_created_thread";
      const parent = parents.get(state.id) || (independent ? undefined :
        state.parent || reviewParents.get(state.id) || roots.get(state.rootTurn));
      const current = activity(state, currentTurns?.get(state.id));
      const archived = archiveFlags?.get(state.id) ?? state.archived;
      const linked = parent !== state.id ? parent : undefined;
      if (state.linked !== linked || state.reportedKind !== kind || state.reportedStatus !== current.status
          || state.reportedTime !== current.modified || state.archived !== archived) {
        state.archived = archived;
        state.reportedKind = kind;
        state.reportedStatus = current.status;
        state.reportedTime = current.modified;
        state.linked = linked;
        state.version = ++version;
      }
      const reviewId = "review-" + state.id;
      if (state.reviews.size) {
        const missing = [...state.reviews].filter(([id]) => !owners.has(id));
        const signature = missing.map(([id]) => id).join(",");
        if (reviewVersions.get(reviewId)?.signature !== signature) {
          reviewVersions.set(reviewId, { signature, version: ++version });
          if (!missing.length) deleted.set(reviewId, version);
          else deleted.delete(reviewId);
        }
        const revision = reviewVersions.get(reviewId).version;
        if (missing.length && revision > since) {
          sessions.push({id:reviewId, parent:state.id, kind:"guardian_review", title:"自动审核 · 主任务记录",
            source:state.source, project:state.project, model:missing.at(-1)[1].model,
            modified:missing.at(-1)[1].time, calls:missing.map(([,call])=>call), timings:[]});
        }
      }
      if (state.version <= since) continue;
      const { file, ids, offset, account, turn, turns, reportedKind, reportedStatus, reportedTime, reviews, rootTurn, pendingMessage, legacy, calls, ...entry } = state;
      if (account && !accounts.has(account)) accounts.set(account, accounts.size + 1);
      entry.group = accounts.get(account);
      entry.kind = kind;
      Object.assign(entry, current);
      entry.parent = linked;
      entry.title = names.get(state.id) || state.agent || (state.kind === "guardian_review" ? "自动审核" : undefined);
      const combined = calls.length ? calls : legacy;
      entry.calls = combined.map(({ response, turn, cumulative, ...call }) => call);
      const cumulative = calls.length ? state.reported : state.previous;
      entry.expected = Number.isFinite(cumulative) ? cumulative - (state.carried || 0) : null;
      entry.counted = combined.reduce((total, call) => total + call.total, 0);
      sessions.push(entry);
    }
    return { version, turnSource: currentTurns ? "thread_history_1" : "按日志事件", metadata, failures, scanned, total,
      scanning: pendingScans > 0, archive, compressed, sessions,
      removed: [...deleted].filter(([,revision]) => revision > since).map(([id]) => id) };
  }
  return {
    ready, snapshot,
    sample(id) { return states.get(id)?.sample; },
    async context(id) {
      const state = states.get(id);
      if (!state) return null;
      const saved = contextCache.get(id);
      if (saved?.time === state.contextTime && saved) return saved.result;
      const result = readContext(state.file, state.offset);
      contextCache.set(id, {time: state.contextTime, result});
      return result;
    },
    includeArchive() {
      if (archive) return queue;
      archive = true;
      enqueue("archived_sessions");
      if (compressed) enqueue("archived_sessions", true);
      return queue;
    },
    includeCompressed() {
      if (compressed) return queue;
      compressed = true;
      enqueue("sessions", true);
      if (archive) enqueue("archived_sessions", true);
      return queue;
    },
    close() {
      closed = true;
      clearInterval(interval);
      clearInterval(titleTimer);
      watchers.forEach(watcher => watcher.close());
    }
  };
}
