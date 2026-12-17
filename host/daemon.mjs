#!/usr/bin/env node
// BetterT3 host daemon. Runs OUTSIDE T3 (plain Node), attaches to the app's renderer over the
// Chrome DevTools Protocol (--remote-debugging-port), and injects the loader + mods into the
// t3code://app page's main world. T3's own files are never modified.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOST = path.join(ROOT, "host");
const MODS_DIR = path.join(ROOT, "mods");
const LOG_FILE = path.join(ROOT, "logs", "host.log");
const STATE_FILE = path.join(ROOT, "state.json");
const RUN_DIR = path.join(ROOT, "run");
const require = createRequire(import.meta.url);
const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(HOST, "config.json"), "utf8")); } catch { return {}; } })();
const PORT = Number(process.env.T3MODS_CDP_PORT || cfg.cdpPort || 9333);
const BRAND = cfg.brand || "BetterT3";
const APP_URL = /^t3code(?:-dev)?:\/\/app\b/;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const log = (...a) => {
  const line = `${new Date().toISOString()} ${a.map((x) => (typeof x === "string" ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })())).join(" ")}`;
  try { fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true }); fs.appendFileSync(LOG_FILE, line + "\n"); } catch {}
  console.log(line);
};
const readState = () => { try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")); } catch { return {}; } };
const writeState = (s) => fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));
const isEnabled = (id) => !(readState().disabled || []).includes(id);

// ---- mods on disk ---------------------------------------------------------------------------
const rendererModIds = () => { try { return fs.readdirSync(MODS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(MODS_DIR, d.name, "renderer.js"))).map((d) => d.name); } catch { return []; } };
const rendererSrc = (id) => fs.readFileSync(path.join(MODS_DIR, id, "renderer.js"), "utf8");
const wrapped = (id) => { const file = path.join(MODS_DIR, id, "renderer.js"); return `// ${file}\n(function (BetterT3) {\n${rendererSrc(id)}\n})(window.BetterT3);`; };

const hostMethods = {};
const loadHostMods = () => {
  for (const k of Object.keys(hostMethods)) delete hostMethods[k];
  let dirs = []; try { dirs = fs.readdirSync(MODS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(MODS_DIR, d.name)); } catch {}
  for (const dir of dirs) {
    const id = path.basename(dir), file = path.join(dir, "host.cjs");
    if (!fs.existsSync(file) || !isEnabled(id)) continue;
    try { delete require.cache[require.resolve(file)]; const m = require(file); for (const [n, f] of Object.entries(m?.methods || {})) if (typeof f === "function") hostMethods[`${id}:${n}`] = f; }
    catch (e) { log("host mod failed", id, String(e)); }
  }
};

// ---- CDP session ----------------------------------------------------------------------------
class Cdp {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = new Map();
    ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id) { const p = this.pending.get(m.id); this.pending.delete(m.id); m.error ? p?.reject(new Error(m.error.message)) : p?.resolve(m.result); } else for (const h of this.handlers.get(m.method) || []) h(m.params); }); }
  on(ev, fn) { this.handlers.set(ev, [...(this.handlers.get(ev) || []), fn]); }
  send(method, params = {}) { const id = ++this.id; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP timeout ${method}`)); } }, 15000); }); }
  async evaluate(expression) { const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; }
}

let cdp = null;
const findTarget = async () => { try { const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`, { signal: AbortSignal.timeout(1500) })).json(); return list.find((t) => t.type === "page" && APP_URL.test(t.url)); } catch { return null; } };

const startMod = (id) => cdp.evaluate(wrapped(id)).catch((e) => log("mod error", id, String(e).slice(0, 400)));
const stopMod = (id) => cdp.evaluate(`window.BetterT3 && window.BetterT3.unload(${JSON.stringify(id)}, "host")`).catch(() => {});
const startMods = async () => { for (const id of rendererModIds()) if (isEnabled(id)) await startMod(id); };
const reloadMod = async (id) => { if (!cdp) return; await stopMod(id); if (isEnabled(id)) await startMod(id); };

const handle = async (m) => {
  try {
    if (m.type === "log") return log("[renderer]", ...(m.args || []));
    if (m.type === "toggle") { const s = readState(); s.disabled = (s.disabled || []).filter((x) => x !== m.id); if (!m.enabled) s.disabled.push(m.id); writeState(s); if (cdp) { if (m.enabled) await startMod(m.id); else await stopMod(m.id); } loadHostMods(); return; }
    if (m.type === "reload") { for (const id of rendererModIds()) await reloadMod(id); loadHostMods(); if (cdp) await cdp.evaluate(`window.BetterT3.toast("Reloaded mods")`); return; }
    if (m.type === "openModsDir") { spawn("xdg-open", [MODS_DIR], { detached: true, stdio: "ignore" }).unref(); return; }
    if (m.type === "main-call") {
      const fn = hostMethods[`${m.id}:${m.name}`]; let ok = true, value;
      try { if (!fn) throw new Error(`no host method ${m.id}:${m.name}`); value = await fn(...(m.args || [])); } catch (e) { ok = false; value = String(e?.stack || e); }
      await cdp?.evaluate(`window.BetterT3._resolve(${JSON.stringify(m.rid)}, ${ok}, ${JSON.stringify(value ?? null)})`);
      return;
    }
  } catch (e) { log("message error", String(e)); }
};

const attach = async () => {
  const t = await findTarget(); if (!t) return false;
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", () => rej(new Error("ws error")), { once: true }); });
  const session = new Cdp(ws);
  cdp = session;
  ws.addEventListener("close", () => { if (cdp === session) cdp = null; log("detached"); });
  session.on("Page.loadEventFired", () => { if (cdp === session) startMods().catch((e) => log("start after load failed", String(e))); });
  session.on("Runtime.exceptionThrown", (p) => log("[page exception]", String(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text).slice(0, 400)));
  await session.send("Runtime.enable"); await session.send("Page.enable");
  // Future documents (reloads, in-app navigation) get the loader automatically.
  await session.send("Page.addScriptToEvaluateOnNewDocument", { source: fs.readFileSync(path.join(HOST, "loader.js"), "utf8") });
  // Current document: inject the loader, then start mods. (Future docs get it via the line above.)
  await session.evaluate(fs.readFileSync(path.join(HOST, "loader.js"), "utf8"));
  await startMods();
  log("attached to", t.url, "| target", t.id.slice(0, 8));
  return true;
};

// The loader queues messages in-window; the daemon drains them (works for current + future docs).
const drain = async () => { if (!cdp) return; const msgs = await cdp.evaluate(`(window.BetterT3 && window.BetterT3._drain) ? window.BetterT3._drain() : []`).catch(() => []); for (const m of msgs || []) await handle(m); };

// ---- hot reload -------------------------------------------------------------------------------
const mtimes = new Map();
const scanChanged = () => {
  const out = [];
  for (const id of rendererModIds()) { const f = path.join(MODS_DIR, id, "renderer.js"); const t = fs.statSync(f).mtimeMs; if (mtimes.has(f) && mtimes.get(f) !== t) out.push(id); mtimes.set(f, t); }
  return out;
};

const main = async () => {
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.writeFileSync(path.join(RUN_DIR, "daemon.pid"), String(process.pid));
  process.on("SIGTERM", () => { try { fs.unlinkSync(path.join(RUN_DIR, "daemon.pid")); } catch {} process.exit(0); });
  process.on("exit", () => { try { fs.unlinkSync(path.join(RUN_DIR, "daemon.pid")); } catch {} });
  loadHostMods(); scanChanged();
  log(`daemon up  pid=${process.pid}  node=${process.version}  cdp=127.0.0.1:${PORT}  root=${ROOT}`);
  for (;;) {
    try {
      if (!cdp) { if (!(await attach())) await sleep(cfg.daemonPollMs || 1500); continue; }
      await drain();
      if (cfg.hotReload !== false) for (const id of scanChanged()) if (isEnabled(id)) { await reloadMod(id); log("hot reloaded", id); }
    } catch (e) { log("loop error", String(e).slice(0, 300)); cdp = null; }
    await sleep(1000);
  }
};
main().catch((e) => { log("fatal", String(e)); process.exit(1); });
