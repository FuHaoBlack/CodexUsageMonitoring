import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { historyIndex } from "./history.mjs";
import { monitorPanel } from "./panel.mjs";

const directory = path.join(process.env.LOCALAPPDATA || homedir(), "CodexUsageToolbarV2");
const settingsFile = path.join(directory, "panel-settings.json");
const metrics = historyIndex();
const key = "/" + randomUUID();
const configFile = path.join(process.env.CODEX_HOME || path.join(homedir(), ".codex"), "config.toml");

async function readCodexTheme() {
  try {
    const config = await readFile(configFile, "utf8");
    let desktop = false;
    for (const line of config.split(/\r?\n/)) {
      if (/^\s*\[/.test(line)) desktop = /^\s*\[desktop\]\s*(?:#.*)?$/.test(line);
      if (!desktop) continue;
      const setting = line.match(/^\s*appearanceTheme\s*=\s*(["'])(light|dark|system)\1\s*(?:#.*)?$/);
      if (setting) return setting[2] === "system" ? null : setting[2];
    }
  } catch {
    // The browser uses its system preference when Codex settings are unavailable.
  }
  return null;
}

const server = createServer(async (request, response) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'");
  if (request.headers.host !== "127.0.0.1:" + server.address().port) {
    return response.writeHead(403).end();
  }
  const url = new URL("http://127.0.0.1" + request.url);
  if (url.pathname === key + "/settings") {
    try {
      if (request.method === "GET") {
        const saved = await readFile(settingsFile, "utf8");
        response.writeHead(200, {"Content-Type":"application/json"}).end(saved);
      } else if (request.method === "POST" && request.headers.origin === "http://" + request.headers.host
                 && request.headers["content-type"] === "application/json") {
        let body = "";
        request.setEncoding("utf8");
        for await (const chunk of request) {
          body += chunk;
          if (body.length > 8192) return response.writeHead(413).end();
        }
        const settings = JSON.parse(body);
        if (!Array.isArray(settings?.fields)) return response.writeHead(400).end();
        await mkdir(directory, {recursive:true});
        await writeFile(settingsFile, JSON.stringify(settings), "utf8");
        response.writeHead(204).end();
      } else response.writeHead(403).end();
    } catch (error) {
      if (error.code === "ENOENT" && request.method === "GET") response.writeHead(200, {"Content-Type":"application/json"}).end("{}");
      else response.writeHead(500).end();
    }
    return;
  }
  if (request.method !== "GET") return response.writeHead(405).end();
  if (url.pathname === key + "/context") {
    try {
      const result = await metrics.context(url.searchParams.get("id"));
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
    } catch { response.writeHead(500).end(); }
    return;
  }
  if (url.pathname === key + "/metrics") {
    try {
      if (url.searchParams.has("archive")) metrics.includeArchive();
      if (url.searchParams.has("compressed")) metrics.includeCompressed();
      const result = { ...metrics.snapshot(Number(url.searchParams.get("since"))), codexTheme: await readCodexTheme() };
      response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(result));
    } catch {
      response.writeHead(500).end();
    }
    return;
  }
  if (request.url !== key) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Codex 用量监控 V2</title>
    <style>:root{color-scheme:light dark}body{background:light-dark(white,#050507);color:CanvasText;display:grid;justify-content:center;margin:0 auto}</style>
    <div id="error"></div><div id="panel"></div><script type="module">
    const sessions = new Map();
    let version = 0;
    let timer;
    let loading = false;
    let archive = false;
    let compressed = false;
    let delay = 2500;
    const endpoint = location.pathname + "/settings";
    const initial = await fetch(endpoint).then(response=>response.json()).catch(()=>{
      document.querySelector("#error").textContent="配置读取失败，已载入默认设置。";
      return {};
    });
    const preferences = {
      initial,
      setDelay(value) { delay = value; },
      async save(value) {
        const response = await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)});
        if (!response.ok) throw new Error("保存失败");
      }
    };
    const update = (${monitorPanel})(document.querySelector("#panel"), true, (includeArchive, includeCompressed) => {
      archive ||= includeArchive;
      compressed ||= includeCompressed;
      refresh();
    }, async id => (await fetch(location.pathname + "/context?id=" + encodeURIComponent(id))).json(), preferences);
    async function refresh() {
      if (loading) return;
      loading = true;
      clearTimeout(timer);
      try {
        const response = await fetch(location.pathname + "/metrics?since=" + version
          + (archive ? "&archive" : "") + (compressed ? "&compressed" : ""));
        const data = await response.json();
        for (const id of data.removed) sessions.delete(id);
        for (const entry of data.sessions) sessions.set(entry.id,entry);
        const sorted = [...sessions.values()].sort((left,right) => right.modified-left.modified);
        update({ ...data, sessions: sorted });
        version = data.version;
        document.querySelector("#error").textContent = "";
      } catch {
        document.querySelector("#error").textContent = "未能更新本地记录，请检查监控进程和会话目录。";
      }
      loading = false;
      timer = setTimeout(refresh, delay);
    }
    refresh();
    </script>`);
});
server.listen(0, "127.0.0.1", () => {
  const ownerIndex = process.argv.indexOf("--owner-pid");
  if (ownerIndex !== -1) {
    const ownerPid = Number(process.argv[ownerIndex + 1]);
    const checkOwner = () => {
      try {
        process.kill(ownerPid, 0);
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
        clearInterval(timer);
        metrics.close();
        server.close();
        return false;
      }
      return true;
    };
    const timer = setInterval(checkOwner, 1500);
    if (!checkOwner()) return;
  }
  const url = "http://127.0.0.1:" + server.address().port + key;
  console.log(url);
  if (process.argv.includes("--open")) {
    import("node:child_process").then(({ spawn }) => spawn("explorer.exe", [url], { windowsHide: true }));
  }
});
