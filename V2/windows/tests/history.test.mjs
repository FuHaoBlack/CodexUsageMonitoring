import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { collect, historyIndex } from "../src/history.mjs";
import { zstdCompressSync } from "node:zlib";

test("loads compressed history on demand, including archived tasks without duplicating plain logs", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "codex-packed-"));
  const active = "00000000-0000-0000-0000-000000000010";
  const packed = "00000000-0000-0000-0000-000000000011";
  const archived = "00000000-0000-0000-0000-000000000012";
  const log = total => [
    {type:"session_meta",payload:{thread_source:"user"}},
    {type:"response_item",payload:{type:"message",role:"user",content:[{text:"hello"}]}},
    {type:"token_usage_record",payload:{response_id:"usage",usage:{total_tokens:total}}}
  ].map(row => JSON.stringify(row)).join("\n") + "\n";
  let index;
  try {
    const sessions = path.join(home, "sessions");
    const archive = path.join(home, "archived_sessions");
    await mkdir(sessions);
    await mkdir(archive);
    await writeFile(path.join(sessions, "rollout-" + active + ".jsonl"), log(11));
    await writeFile(path.join(sessions, "rollout-" + active + ".jsonl.zst"), zstdCompressSync(log(99)));
    await writeFile(path.join(sessions, "rollout-" + packed + ".jsonl.zst"), zstdCompressSync(log(22)));
    await writeFile(path.join(archive, "rollout-" + archived + ".jsonl.zst"), zstdCompressSync(log(33)));
    index = historyIndex(home);
    await index.ready;
    const initial = index.snapshot();
    assert.equal(initial.sessions.length, 1);
    await index.includeCompressed();
    assert.deepEqual(index.snapshot(initial.version).sessions.map(entry => entry.id), [packed]);
    assert.equal((await index.context(packed)).weights["用户消息"], 5);
    await index.includeArchive();
    const full = index.snapshot();
    assert.equal(full.scanning, false);
    assert.equal(full.failures, 0);
    assert.equal(full.sessions.find(entry => entry.id === archived).archived, true);
    assert.deepEqual(full.sessions.map(entry => entry.calls[0].total).sort(), [11,22,33]);
  } finally {
    index?.close();
    await rm(home, { recursive:true, force:true });
  }
});

test("groups a named task, keeps last completed TTFT and deduplicates embedded review calls", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "codex-history-"));
  const root = "00000000-0000-0000-0000-000000000001";
  const child = "00000000-0000-0000-0000-000000000002";
  const usage = { input_tokens: 90, output_tokens: 10, total_tokens: 100 };
  const event = payload => ({ type: "event_msg", payload });
  const record = response_id => ({ type: "token_usage_record", payload: { usage, response_id } });
  const review = response_id => event({ type:"raw_response_completed", response_id, guardian:{model:"review"}, token_usage:usage });
  async function save(id, rows) {
    await writeFile(path.join(home, "sessions", "rollout-" + id + ".jsonl"),
      rows.map(row => JSON.stringify({timestamp:"2026-12-21T00:00:00Z", ...row})).join("\n")+"\n");
  }
  let index;
  try {
    await mkdir(path.join(home,"sessions"));
    await writeFile(path.join(home,"session_index.jsonl"), JSON.stringify({id:root,thread_name:"统计检查"}));
    await save(root, [
      {type:"session_meta",payload:{thread_source:"user"}},
      {type:"response_item",payload:{type:"message",role:"user",content:[{text:"test"}]}},
      {type:"response_item",payload:{type:"custom_tool_call_output",output:"abc"}},
      record("a"), review("b"), review("c"),
      event({type:"task_complete",time_to_first_token_ms:2109}),
      event({type:"task_started",turn_id:"next"})
    ]);
    await save(child,[{type:"session_meta",payload:{thread_source:"guardian_review"}},record("b")]);
    index = historyIndex(home);
    await index.ready;
    const report = index.snapshot();
    const main = report.sessions.find(entry => entry.id === root);
    assert.equal(main.title,"统计检查");
    assert.equal(main.latency,2109);
    assert.equal(report.sessions.filter(entry => entry.parent === root).length,2);
    assert.equal(report.sessions.flatMap(entry => entry.calls).length,3);
    assert.equal(index.snapshot(report.version).sessions.length,0);
    const context = await index.context(root);
    assert.equal(context.weights["用户消息"],4);
    assert.equal(context.weights["工具结果"],3);
    assert.equal(context.total,100);
  } finally {
    index?.close();
    await rm(home,{recursive:true,force:true});
  }
});

test("fork excludes inherited totals but keeps all of its own responses", () => {
  const state = { id: "fork", calls: [], ids: new Set(), legacy: [], turns: new Set() };
  collect(state, { type: "session_meta", payload: { forked_from_id: "original", thread_source: "user" } });
  for (const total of [1060,1100]) {
    collect(state, {type:"token_usage_record", payload:{
      response_id: String(total), thread_id:"fork", usage:{total_tokens:40},
      thread_token_usage:{total_tokens:total}
    }});
  }
  assert.equal(state.carried,1020);
  assert.equal(state.reported-state.carried,80);
  assert.equal(state.calls.length,2);
});

test("side task survives reverse interaction and follows live official turn changes", async () => {
  const home = await mkdtemp(path.join(tmpdir(), "codex-turns-"));
  const main = "00000000-0000-0000-0000-000000000001";
  const child = "00000000-0000-0000-0000-000000000002";
  const state = new DatabaseSync(path.join(home,"state_5.sqlite"));
  const history = new DatabaseSync(path.join(home,"thread_history_1.sqlite"));
  let index;
  try {
    state.exec("CREATE TABLE threads(id,name,title,agent_nickname,thread_source,archived DEFAULT 0); CREATE TABLE thread_spawn_edges(parent_thread_id,child_thread_id)");
    const insert = state.prepare("INSERT INTO threads(id,name,thread_source) VALUES(?,?,?)");
    insert.run(main,"侧边栏任务","agent_created_thread");
    insert.run(child,"内部任务","subagent");
    state.prepare("INSERT INTO thread_spawn_edges VALUES(?,?)").run(main,child);
    history.exec("CREATE TABLE thread_turns(thread_id,rollout_ordinal,status,started_at,completed_at)");
    const turn = history.prepare("INSERT INTO thread_turns VALUES(?,?,?,?,?)");
    turn.run(main,1,"completed",50,60);
    turn.run(main,2,"inProgress",100,null);
    await mkdir(path.join(home,"sessions"));
    for (const id of [main,child]) {
      const events = [{type:"session_meta",payload:{thread_source:"agent_created_thread"}}];
      if (id===child) events.push({type:"event_msg",payload:{type:"item_completed",
        item:{type:"SubAgentActivity",kind:"interacted",agent_thread_id:main}}});
      await writeFile(path.join(home,"sessions","rollout-"+id+".jsonl"),
        events.map(event=>JSON.stringify({timestamp:"2026-01-01T00:00:00Z",...event})).join("\n")+"\n");
    }
    index=historyIndex(home);
    await index.ready;
    const report=index.snapshot();
    const task=report.sessions.find(entry=>entry.id===main);
    assert.equal(task.parent,undefined);
    assert.equal(task.running,true);
    assert.equal(report.sessions.find(entry=>entry.id===child).parent,main);
    history.exec("UPDATE thread_turns SET status='completed',completed_at=150 WHERE rollout_ordinal=2");
    const updated=index.snapshot(report.version);
    assert.equal(updated.sessions.length,1);
    assert.equal(updated.sessions[0].running,false);
    const setArchive = state.prepare("UPDATE threads SET archived=? WHERE id=?");
    setArchive.run(1, main);
    const archived = index.snapshot(updated.version);
    assert.deepEqual(archived.sessions.map(row => [row.id, row.archived]), [[main, true]]);
    setArchive.run(0, main);
    assert.equal(index.snapshot(archived.version).sessions[0].archived, false);
  } finally {
    index?.close();
    history.close();
    state.close();
    await rm(home,{recursive:true,force:true});
  }
});
