import test from "node:test";
import assert from "node:assert/strict";
import { recordEvent } from "../src/metrics.mjs";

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
