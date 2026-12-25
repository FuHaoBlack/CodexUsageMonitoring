import test from "node:test";
import assert from "node:assert/strict";
import { createMetrics, recordEvent } from "../src/metrics.mjs";
import { DatabaseSync } from "node:sqlite";
import { appendFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("collapsed toolbar samples only the indexed active rollout and reads new messages incrementally", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "toolbar-sample-"));
  const directory = path.join(home, "sessions");
  const id = "00000000-0000-0000-0000-000000000001";
  const file = path.join(directory, "rollout-" + id + ".jsonl");
  const message = tokens => JSON.stringify({
    type: "event_msg", timestamp: "2026-12-25T00:00:00Z",
    payload: { type: "item_completed", item: { type: "AgentMessage" },
      started_at_ms: 0, completed_at_ms: 1000, content_token_count: tokens }
  }) + "\n";
  const metrics = createMetrics(directory);
  try {
    await mkdir(directory);
    await writeFile(file, message(42));
    await writeFile(path.join(directory, "rollout-unrelated.jsonl"), "invalid JSON\n");
    const database = new DatabaseSync(path.join(home, "state_5.sqlite"));
    try {
      database.exec("CREATE TABLE threads(id, archived, rollout_path)");
      database.prepare("INSERT INTO threads VALUES(?,0,?)").run(id, path.toNamespacedPath(file));
    } finally { database.close(); }
    const sample = () => metrics.refresh({ activeId: id, sampleOnly: true });
    const first = await sample();
    assert.equal(first.failures, 0);
    assert.equal(first.sessions[0].sample.speed, 42);
    assert.equal(first.sessions[0].calls, undefined);
    await appendFile(file, message(57));
    assert.equal((await sample()).sessions[0].sample.speed, 57);
    const expanded = await metrics.refresh();
    assert.equal(expanded.sessions.find(entry => entry.id === id).tokens, 99);
  } finally {
    metrics.close();
    await rm(home, { recursive: true, force: true });
  }
});

test("uses completed message tokens and duration, excluding tool time and invalid samples", () => {
  const state = { tokens: 0, duration: 0 };
  function item(type, tokens, start, end) {
    recordEvent(state, { type: "event_msg", timestamp: "2026-12-25T00:00:00Z",
      payload: { type: "item_completed", item: { type }, content_token_count: tokens,
        started_at_ms: start, completed_at_ms: end } });
  }
  item("AgentMessage", 1406, 0, 35207);
  assert.equal(state.sample.speed.toFixed(1), "39.9");
  item("CommandExecution", 100, 35207, 95000);
  item("AgentMessage", 68, 95000, 96000);
  item("AgentMessage", 80, 96000, 96000);
  assert.equal(state.sample.speed, 68);
  assert.equal(state.duration, 36207);
  assert.equal(state.tokens, 1474);
});

test("deduplicates a response and never double-counts token_count", () => {
  const state = { calls: [], ids: new Set() };
  const record = { type: "token_usage_record", payload: { response_id: "one", usage: {
    total_tokens: 150, input_tokens: 100, cached_input_tokens: 90, output_tokens: 50 } } };
  recordEvent(state, record);
  recordEvent(state, record);
  recordEvent(state, { type: "event_msg", payload: { type: "token_count", info: { last_token_usage: record.payload.usage } } });
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].total, 150);
});
