import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { createZstdDecompress } from "node:zlib";

export function rolloutStream(file, start, end) {
  const input = createReadStream(file, { start, end: end - 1, highWaterMark: 512 * 1024 });
  return file.endsWith(".zst") ? input.compose(createZstdDecompress({ chunkSize: 512 * 1024 })) : input;
}

// Keep only lengths. The client never receives prompts or tool output.
export function classify(weights, item) {
  function add(label, value) {
    if (value == null) return;
    const text = typeof value === "string" ? value : JSON.stringify(value);
    weights[label] = (weights[label] || 0) + Buffer.byteLength(text);
  }
  const type = item.type;
  if (typeof type !== "string") return;
  if (type === "additional_tools") {
    for (const tool of item.tools || []) {
      add(/^mcp/i.test(tool.namespace || tool.name) ? "MCP 工具" : "系统工具", tool);
    }
  } else if (type.endsWith("_call_output")) {
    add("工具结果", item.output);
  } else if (type.endsWith("_call")) {
    add("模型回复", item.arguments ?? item.input);
  } else if (type === "agent_message") {
    add("子代理通知", item.content);
  } else if (type === "compaction") {
    add("压缩摘要", item.summary);
  } else if (type === "message") {
    for (const part of item.content || []) {
      const text = part.text;
      if (!text) continue;
      if (item.role === "assistant") add("模型回复", text);
      else if (/^<subagent_notification>|^<agent_message>/.test(text)) add("子代理通知", text);
      else if (/^# AGENTS\.md|^<user_instructions>|^<INSTRUCTIONS>/i.test(text)) add("用户规则", text);
      else if (/^<skill|^# Skill:/i.test(text)) add("Skill", text);
      else if (/^Another language model|^<summary>/.test(text)) add("压缩摘要", text);
      else if (item.role === "user" && !text.startsWith("<environment_context>")) add("用户消息", text);
      else add("系统提示词", text);
    }
  }
}

export async function readContext(file, end) {
  if (!end) return null;
  const reader = createInterface({ input: rolloutStream(file, 0, end), crlfDelay: Infinity });
  let base = 0;
  let weights = {};
  let latest = null;
  let modern = false;
  for await (const line of reader) {
    if (!line.trim()) continue;
    const { type, payload, timestamp } = JSON.parse(line);
    if (type === "session_meta") {
      base = Buffer.byteLength(payload.base_instructions?.text || "");
      weights = { "系统提示词": base };
    } else if (type === "compacted") {
      weights = { "系统提示词": base };
      for (const item of payload.replacement_history || []) classify(weights, item);
      if (!payload.replacement_history?.length && payload.message) weights["压缩摘要"] = Buffer.byteLength(payload.message);
      latest = null;
    } else if (type === "response_item") {
      classify(weights, payload);
    } else if (type === "token_usage_record" && payload.usage) {
      modern = true;
      latest = { weights: { ...weights }, total: payload.usage.total_tokens, time: Date.parse(timestamp) };
    } else if (payload.type === "token_count" && payload.info?.last_token_usage && !modern) {
      latest = { weights: { ...weights }, total: payload.info.last_token_usage.total_tokens, time: Date.parse(timestamp) };
    }
  }
  return latest;
}
