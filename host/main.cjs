// BetterT3 — Electron main-process hook. Loaded from T3's own main.cjs (one prepended `require`
// line in the patched app copy built by host/patch.mjs). No-ops anywhere else.
"use strict";
(() => {
  if (process.type !== "browser") return; // Electron's name for the main process
  if (globalThis.__bettert3MainHook) return; globalThis.__bettert3MainHook = true; // idempotent (in-place patch may nest)
  let electron; try { electron = require("electron"); } catch { return; }
  if (!electron || !electron.app) return;
  const fs = require("node:fs"), path = require("node:path"), cp = require("node:child_process");
  const { createCore } = require("./core.cjs");
  const ROOT = path.resolve(__dirname, ".."), HOST = __dirname, MODS_DIR = path.join(ROOT, "mods");
  const LOG_FILE = path.join(ROOT, "logs", "host.log");
  const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(HOST, "config.json"), "utf8")); } catch { return {}; } })();
  const log = (...a) => { const l = `${new Date().toISOString()} [main] ${a.map((x) => typeof x === "string" ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })()).join(" ")}`; try { fs.mkdirSync(path.dirname(LOG_FILE), { recursive: true }); fs.appendFileSync(LOG_FILE, l + "\n"); } catch {} console.log(l); };
  let backendHooked = false;
  const core = createCore({
    root: ROOT,
    openPath: (p) => electron.shell.openPath(p),
    openExternal: (u) => { if (/^https?:\/\//.test(u)) return electron.shell.openExternal(u); },
    info: () => ({ versions: { bettert3: core.version(), t3: electron.app.getVersion(), electron: process.versions.electron, node: process.versions.node, platform: `${process.platform} ${process.arch}` }, layers: { main: true, server: backendHooked, renderer: appContents().length } }),
  });
  const readState = core.readState, isEnabled = core.isEnabled;

  // ---- server-side hook: add --require to the backend process only (never leaks to agents/terminals) ----
  // T3 spawns the backend with an explicit args array via ChildProcess.prototype.spawn({ file, args, … }).
  if (cfg.injectServer !== false) {
    const hook = path.join(HOST, "server.cjs"), origSpawn = cp.ChildProcess.prototype.spawn;
    cp.ChildProcess.prototype.spawn = function (options) {
      try {
        const args = options && options.args;
        if (Array.isArray(options?.args) && options.args.some((a) => typeof a === "string" && /[\\/]apps[\\/]server[\\/]dist[\\/]bin\.mjs$/.test(a)) && !args.includes(hook)) {
          const i = args.findIndex((a) => typeof a === "string" && /[\\/]apps[\\/]server[\\/]dist[\\/]bin\.mjs$/.test(a));
          options = { ...options, args: [...args.slice(0, i), "--require", hook, ...args.slice(i)] };
          backendHooked = true; log("backend spawn hooked");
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
  const injecting = new WeakMap(); const APP_URL = /^t3code(?:-dev)?:\/\/app\b/;
  const appContents = () => electron.webContents.getAllWebContents().filter((wc) => !wc.isDestroyed() && APP_URL.test(wc.getURL()));
  const exec = (wc, src) => wc.executeJavaScript(src, true).catch((e) => log("renderer exec error", String((e && e.message) || e).slice(0, 400)));
  const VERSION = core.version();
  const loaderSrc = () => fs.readFileSync(path.join(HOST, "loader.js"), "utf8").replace("__VERSION__", VERSION);
  const guiSrc = () => fs.readFileSync(path.join(HOST, "gui.js"), "utf8"); // self-contained IIFE, like loader.js
  const rendererModIds = () => { try { return fs.readdirSync(MODS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(MODS_DIR, d.name, "renderer.js"))).map((d) => d.name); } catch { return []; } };
  const startMod = (wc, id) => exec(wc, `(function (BetterT3) {\n${fs.readFileSync(path.join(MODS_DIR, id, "renderer.js"), "utf8")}\n})(window.BetterT3);`);
  const stopMod = (wc, id) => exec(wc, `window.BetterT3 && window.BetterT3.unload(${JSON.stringify(id)}, "host")`);
  const startMods = async (wc) => { for (const id of rendererModIds()) if (isEnabled(id)) await startMod(wc, id); };
  // Themes + custom CSS are pushed into the page as <style data-bettert3-theme>; disabled ones are removed.
  const applyCosmetics = async (wc, only) => {
    const { themes, customCss } = core.enabledCosmetics();
    for (const t of themes) if (!only || only === `theme:${t.id}`) await exec(wc, `window.BetterT3 && window.BetterT3.applyTheme(${JSON.stringify(t.id)}, ${JSON.stringify(t.css)})`);
    for (const id of core.themes().filter((t) => !t.enabled).map((t) => t.id)) if (!only || only === `theme:${id}`) await exec(wc, `window.BetterT3 && window.BetterT3.applyTheme(${JSON.stringify(id)}, "")`);
    if (!only || only === "custom") await exec(wc, `window.BetterT3 && window.BetterT3.setCustomCSS(${JSON.stringify(customCss)})`);
  };
  const applyCosmeticsAll = (only) => Promise.all(appContents().map((wc) => applyCosmetics(wc, only)));
  // Serialized per webContents: concurrent callers await the same injection instead of injecting twice.
  const inject = (wc) => {
    if (injecting.has(wc)) return injecting.get(wc);
    const p = (async () => { await exec(wc, loaderSrc()); await exec(wc, guiSrc()); await applyCosmetics(wc); await startMods(wc); log("renderer injected", `wc=${wc.id}`); })().finally(() => injecting.delete(wc));
    injecting.set(wc, p); return p;
  };

  const handle = async (wc, m) => {
    try {
      if (m.type === "log") return log("[renderer]", ...(m.args || []));
      if (m.type === "toggle") {
        core.setEnabled(m.id, !!m.enabled);
        if (fs.existsSync(path.join(MODS_DIR, m.id, "renderer.js"))) for (const w of appContents()) await (m.enabled ? startMod(w, m.id) : stopMod(w, m.id));
        return loadHostMods();
      }
      if (m.type === "reload") { for (const id of rendererModIds()) for (const w of appContents()) { await stopMod(w, id); if (isEnabled(id)) await startMod(w, id); } await applyCosmeticsAll(); return loadHostMods(); }
      if (m.type === "openModsDir") return electron.shell.openPath(MODS_DIR);
      if (m.type === "main-call") {
        const fn = m.id === "$core" ? core[m.name] : hostMethods[`${m.id}:${m.name}`]; let ok = true, v;
        if (m.id === "$core" && m.name === "restart") { log("restarting T3 (requested from settings)"); electron.app.relaunch(); setTimeout(() => electron.app.exit(0), 150); return; }
        try { if (m.id === "$core" && !/^(inventory|themes|readTheme|writeTheme|toggleTheme|newTheme|readCustomCSS|writeCustomCSS|tailLog|open|openExternal|restartState|restart)$/.test(m.name)) throw new Error(`no core method ${m.name}`); if (!fn) throw new Error(`no host method ${m.id}:${m.name}`); v = await fn(...(m.args || [])); if (m.id === "$core" && m.name === "toggleTheme") await applyCosmeticsAll(`theme:${core.themes().find((t) => t.id === String(m.args[0]).toLowerCase())?.id || m.args[0]}`); else if (m.id === "$core" && m.name === "writeCustomCSS") await applyCosmeticsAll("custom"); else if (m.id === "$core" && m.name === "writeTheme") await applyCosmeticsAll(); } catch (e) { ok = false; v = String((e && e.stack) || e); }
        return exec(wc, `window.BetterT3._resolve(${JSON.stringify(m.rid)}, ${ok}, ${JSON.stringify(v ?? null)})`);
      }
    } catch (e) { log("message error", String(e)); }
  };

  // File watcher for hot reload: mods/<id>/renderer.js, themes/*.css, custom.css, host/gui.js.
  const mtimes = new Map();
  const track = (f) => { let t = 0; try { t = fs.statSync(f).mtimeMs; } catch {} const prev = mtimes.get(f); mtimes.set(f, t); return prev !== undefined && prev !== t; };
  const watchFiles = () => { const out = { mods: [], cosmetic: [], gui: false };
    for (const id of rendererModIds()) if (track(path.join(MODS_DIR, id, "renderer.js"))) out.mods.push(id);
    for (const f of core.themes().map((t) => `theme:${t.id}`)) if (track(path.join(core.THEMES_DIR, `${f.slice(6)}.css`))) out.cosmetic.push(f);
    if (track(core.CUSTOM_CSS)) out.cosmetic.push("custom");
    if (track(path.join(HOST, "gui.js"))) out.gui = true;
    if (track(path.join(HOST, "loader.js"))) log("loader.js changed — restart T3 to load it");
    return out; };
  watchFiles(); // baseline

  const boot = () => {
    log(`main hook loaded  pid=${process.pid}  bettert3=${VERSION}  electron=${process.versions.electron}  exec=${process.execPath}`);
    loadHostMods();
    if (cfg.injectRenderer === false) return;
    // Inject once per *main document*. A token stamped into the page tells us whether the document
    // changed (reload, navigation) — frame-level events can't be used for that: sub-frames load constantly.
    const ensureInjected = async (wc) => {
      if (!APP_URL.test(wc.getURL()) || injecting.has(wc)) return;
      const cur = await wc.executeJavaScript("window.__bettert3Doc || null", true).catch(() => null);
      if (cur) return;                                   // this document already has us
      const tok = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      // Stamp first so concurrent/next checks see the document as claimed before the injection finishes.
      await wc.executeJavaScript(`window.__bettert3Doc = ${JSON.stringify(tok)}; 0`, true).catch(() => {});
      await inject(wc);
    };
    electron.app.on("web-contents-created", (_e, wc) => wc.on("dom-ready", () => ensureInjected(wc).catch((e) => log("inject error", String(e)))));
    setInterval(async () => {
      for (const wc of appContents()) {
        await ensureInjected(wc);
        const msgs = await wc.executeJavaScript("window.BetterT3 ? window.BetterT3._drain() : []", true).catch(() => []);
        for (const m of msgs || []) await handle(wc, m);
      }
      const ch = watchFiles();
      for (const id of ch.mods) if (isEnabled(id)) { for (const wc of appContents()) { await stopMod(wc, id); await startMod(wc, id); } log("hot reloaded", id); }
      for (const key of ch.cosmetic) { await applyCosmeticsAll(key); log("reloaded", key); }
      if (ch.gui) { for (const wc of appContents()) await exec(wc, guiSrc()); log("hot reloaded gui"); }
    }, 1000);
  };
  if (electron.app.isReady()) boot(); else electron.app.whenReady().then(boot).catch((e) => log("boot error", String(e)));
})();
