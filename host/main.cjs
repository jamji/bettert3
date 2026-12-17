// BetterT3 — Electron main-process hook. Loaded from T3's own main.cjs (one prepended `require`
// line in the patched app copy built by host/patch.mjs). No-ops anywhere else.
"use strict";
(() => {
  if (process.type !== "browser") return; // Electron's name for the main process
  if (globalThis.__bettert3MainHook) return; globalThis.__bettert3MainHook = true; // idempotent (in-place patch may nest)
  let electron; try { electron = require("electron"); } catch { return; }
  if (!electron || !electron.app) return;
  const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
  const ROOT = path.resolve(__dirname, ".."), HOST = __dirname, MODS_DIR = path.join(ROOT, "mods");
  const STATE_FILE = path.join(ROOT, "state.json"), LOG_FILE = path.join(ROOT, "logs", "host.log");
  const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(HOST, "config.json"), "utf8")); } catch { return {}; } })();
  const log = (...a) => { const l = `${new Date().toISOString()} [main] ${a.map((x) => typeof x === "string" ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })()).join(" ")}`; try { fs.appendFileSync(LOG_FILE, l + "\n"); } catch {} console.log(l); };
  const readState = () => { try { return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")); } catch { return {}; } };
  const writeState = (s) => { try { fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2)); } catch {} };
  const isEnabled = (id) => !(readState().disabled || []).includes(id);

  // ---- server-side hook: add --require to the backend process only (never leaks to agents/terminals) ----
  // T3 spawns the backend with an explicit args array via ChildProcess.prototype.spawn({ file, args, … }).
  if (cfg.injectServer !== false) {
    const hook = path.join(HOST, "server.cjs"), origSpawn = cp.ChildProcess.prototype.spawn;
    cp.ChildProcess.prototype.spawn = function (options) {
      try {
        const args = options && options.args;
        if (Array.isArray(args) && args.some((a) => typeof a === "string" && /[\\/]apps[\\/]server[\\/]dist[\\/]bin\.mjs$/.test(a)) && !args.includes(hook)) {
          const i = args.findIndex((a) => typeof a === "string" && /[\\/]apps[\\/]server[\\/]dist[\\/]bin\.mjs$/.test(a));
          options = { ...options, args: [...args.slice(0, i), "--require", hook, ...args.slice(i)] };
          log("backend spawn hooked");
        }
      } catch (e) { log("spawn wrap error", String(e)); }
      return origSpawn.call(this, options);
    };
  }

  // ---- host-side mods (mods/<id>/host.cjs) ----
  const hostMethods = {}; const require_ = (f) => { try { return require(f); } catch (e) { log("host mod failed", f, String(e)); return null; } };
  const loadHostMods = () => {
    for (const k of Object.keys(hostMethods)) delete hostMethods[k];
    let dirs = []; try { dirs = fs.readdirSync(MODS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(MODS_DIR, d.name)); } catch {}
    for (const dir of dirs) { const id = path.basename(dir), f = path.join(dir, "host.cjs"); if (!fs.existsSync(f) || !isEnabled(id)) continue; delete require.cache[require.resolve(f)]; const m = require_(f); for (const [n, fn] of Object.entries((m && m.methods) || {})) if (typeof fn === "function") hostMethods[`${id}:${n}`] = fn; }
  };

  // ---- renderer injection (webContents.executeJavaScript bypasses CSP) ----
  const injected = new WeakSet(); const APP_URL = /^t3code(?:-dev)?:\/\/app\b/;
  const appContents = () => electron.webContents.getAllWebContents().filter((wc) => !wc.isDestroyed() && APP_URL.test(wc.getURL()));
  const exec = (wc, src) => wc.executeJavaScript(src, true).catch((e) => log("renderer exec error", String((e && e.message) || e).slice(0, 400)));
  const loaderSrc = () => fs.readFileSync(path.join(HOST, "loader.js"), "utf8");
  const rendererModIds = () => { try { return fs.readdirSync(MODS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(MODS_DIR, d.name, "renderer.js"))).map((d) => d.name); } catch { return []; } };
  const startMod = (wc, id) => exec(wc, `(function (BetterT3) {\n${fs.readFileSync(path.join(MODS_DIR, id, "renderer.js"), "utf8")}\n})(window.BetterT3);`);
  const stopMod = (wc, id) => exec(wc, `window.BetterT3 && window.BetterT3.unload(${JSON.stringify(id)}, "host")`);
  const startMods = async (wc) => { for (const id of rendererModIds()) if (isEnabled(id)) await startMod(wc, id); };

  const handle = async (wc, m) => {
    try {
      if (m.type === "log") return log("[renderer]", ...(m.args || []));
      if (m.type === "toggle") { const s = readState(); s.disabled = (s.disabled || []).filter((x) => x !== m.id); if (!m.enabled) s.disabled.push(m.id); writeState(s); for (const w of appContents()) await (m.enabled ? startMod(w, m.id) : stopMod(w, m.id)); return loadHostMods(); }
      if (m.type === "reload") { for (const id of rendererModIds()) for (const w of appContents()) { await stopMod(w, id); if (isEnabled(id)) await startMod(w, id); } return loadHostMods(); }
      if (m.type === "openModsDir") return electron.shell.openPath(MODS_DIR);
      if (m.type === "main-call") { const fn = hostMethods[`${m.id}:${m.name}`]; let ok = true, v; try { if (!fn) throw new Error(`no host method ${m.id}:${m.name}`); v = await fn(...(m.args || [])); } catch (e) { ok = false; v = String((e && e.stack) || e); } return exec(wc, `window.BetterT3._resolve(${JSON.stringify(m.rid)}, ${ok}, ${JSON.stringify(v ?? null)})`); }
    } catch (e) { log("message error", String(e)); }
  };

  const boot = () => {
    log(`main hook loaded  pid=${process.pid}  electron=${process.versions.electron}  exec=${process.execPath}`);
    loadHostMods();
    if (cfg.injectRenderer === false) return;
    const mtimes = new Map();
    const scan = () => { const out = []; for (const id of rendererModIds()) { const f = path.join(MODS_DIR, id, "renderer.js"); const t = fs.statSync(f).mtimeMs; if (mtimes.has(f) && mtimes.get(f) !== t) out.push(id); mtimes.set(f, t); } return out; };
    scan();
    electron.app.on("web-contents-created", (_e, wc) => {
      wc.on("did-start-loading", () => injected.delete(wc)); // a new document needs a fresh injection
      wc.on("dom-ready", async () => {
      if (!APP_URL.test(wc.getURL()) || injected.has(wc)) return;
      injected.add(wc); wc.on("destroyed", () => injected.delete(wc));
      await exec(wc, loaderSrc()); await startMods(wc); log("renderer injected");
      });
    });
    setInterval(async () => {
      for (const wc of appContents()) { if (!injected.has(wc)) { injected.add(wc); await exec(wc, loaderSrc()); await startMods(wc); } const msgs = await wc.executeJavaScript("window.BetterT3 ? window.BetterT3._drain() : []", true).catch(() => []); for (const m of msgs || []) await handle(wc, m); }
      for (const id of scan()) if (isEnabled(id)) for (const wc of appContents()) { await stopMod(wc, id); await startMod(wc, id); log("hot reloaded", id); }
    }, 1000);
  };
  if (electron.app.isReady()) boot(); else electron.app.whenReady().then(boot).catch((e) => log("boot error", String(e)));
})();
