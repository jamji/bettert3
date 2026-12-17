// BetterT3 — server-process hook (the Node server that runs threads, tools and agents).
// Added to the server fork's execArgv by host/main.cjs. No-ops unless this is that process.
"use strict";
(() => {
  if (process.type === "browser" || process.versions.electron == null) return; // never in the main process
  if (!require("node:worker_threads").isMainThread) return;              // execArgv is inherited by workers
  const fs = require("node:fs");
  const path = require("node:path");
  const ROOT = path.resolve(__dirname, "..");
  const line = `${new Date().toISOString()} server hooked pid=${process.pid} argv1=${process.argv[1] || ""}\n`;
  try { fs.appendFileSync(path.join(ROOT, "logs", "host.log"), line); } catch {}
  const g = globalThis;
  g.__bettert3 = g.__bettert3 || { root: ROOT, server: {}, register(name, api) { this.server[name] = api; } };
  // Server-side mods: mods/<id>/server.cjs exporting { methods } are merged in.
  try {
    const dir = path.join(ROOT, "mods");
    let state = {}; try { state = JSON.parse(fs.readFileSync(path.join(ROOT, "state.json"), "utf8")); } catch {}
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!d.isDirectory() || (state.disabled || []).includes(d.name)) continue;
      const f = path.join(dir, d.name, "server.cjs");
      if (!fs.existsSync(f)) continue;
      try { const m = require(f); Object.assign(g.__bettert3.server, m.methods || m); if (typeof m.install === "function") m.install({ root: ROOT, log: (...a) => console.error("[BetterT3:server:" + d.name + "]", ...a) }); } catch (e) { console.error("[BetterT3] server mod failed", d.name, e); }
    }
  } catch {}
})();
