// BetterT3 — renderer loader. Executed in the app page's main world by host/main.cjs
// (webContents.executeJavaScript) or the daemon, so it is not subject to the page CSP.
// Idempotent: if window.BetterT3 exists it does nothing. host/gui.js is injected right after.
(() => {
  if (window.BetterT3) return;
  const BRAND = "BetterT3";
  const VERSION = "__VERSION__"; // replaced by the host with the VERSION file contents
  const NS = "bettert3";
  const queue = []; // outbound messages -> main process (drained by host)
  const rpc = new Map(); let seq = 0;
  const mods = new Map(); // id -> { meta, instance, disposables, running, error, values, ctx }
  const logs = []; // ring buffer of console entries for the GUI
  const listeners = new Map();
  const emit = (ev, data) => { for (const fn of listeners.get(ev) || []) { try { fn(data); } catch (e) { pushLog("error", "[BetterT3]", "listener error", String(e)); } } };
  const on = (ev, fn) => { listeners.set(ev, [...(listeners.get(ev) || []), fn]); return () => listeners.set(ev, (listeners.get(ev) || []).filter((x) => x !== fn)); };
  const fmt = (x) => (typeof x === "string" ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })());
  const pushLog = (level, source, ...a) => { logs.push({ t: Date.now(), level, source, text: a.map((s) => String(s).slice(0, 2000)).join(" ") }); if (logs.length > 500) logs.splice(0, logs.length - 500); emit("log"); };
  const log = (...a) => { const text = a.map(fmt).join(" "); try { console.debug(`%c[${BRAND}]`, "color:#a78bfa;font-weight:600", ...a); } catch {} pushLog("debug", BRAND, text); queue.push({ type: "log", args: a.map(fmt).map((s) => s.slice(0, 300)) }); };

  // Capture the page's warnings/errors plus everything mods log, for the Console page.
  for (const lvl of ["log", "info", "warn", "error"]) {
    const orig = console[lvl]; if (typeof orig !== "function") continue;
    console[lvl] = function (...a) { if (lvl === "warn" || lvl === "error") pushLog(lvl, "app", a.map((x) => (x instanceof Error ? x.stack || x.message : fmt(x))).join(" ")); return orig.apply(this, a); };
  }
  window.addEventListener("error", (e) => pushLog("error", "app", e.message || String(e.error || e)));
  window.addEventListener("unhandledrejection", (e) => pushLog("error", "app", "unhandled rejection:", fmt(e.reason && (e.reason.stack || e.reason.message) || e.reason)));

  // ---------- utilities exposed to mods --------------------------------------------------------
  const waitFor = (selector, { root = document, timeout = 15000, interval = 100 } = {}) => new Promise((resolve, reject) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      const el = root.querySelector?.(selector);
      if (el) { clearInterval(iv); resolve(el); }
      else if (Date.now() - t0 > timeout) { clearInterval(iv); reject(new Error(`waitFor timeout: ${selector}`)); }
    }, interval);
  });
  const observe = (selector, cb, { root = document, subtree = true } = {}) => {
    const seen = new WeakSet();
    const run = (n) => { if (!(n instanceof Element)) return; if (n.matches(selector) && !seen.has(n)) { seen.add(n); try { cb(n); } catch (e) { log("observer callback error", String(e)); } } n.querySelectorAll?.(selector).forEach((x) => { if (!seen.has(x)) { seen.add(x); try { cb(x); } catch (e) { log("observer callback error", String(e)); } } }); };
    root.querySelectorAll?.(selector).forEach((x) => run(x));
    const mo = new MutationObserver((muts) => { for (const m of muts) m.addedNodes.forEach(run); });
    mo.observe(root === document ? document.body || document.documentElement : root, { childList: true, subtree });
    return () => mo.disconnect();
  };
  const fiberKey = (el) => Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
  const fiber = (el) => (el && el[fiberKey(el)]) || null;
  const walkFibers = (start, cb) => { let f = start, n = 0; while (f && n < 5000) { if (cb(f) === false) return; f = f.return; n++; } };
  /** Climb the React fiber tree from a DOM node to the nearest component whose displayName/type matches. */
  const component = (el, match) => { let found = null; walkFibers(fiber(el), (f) => { const t = f?.type; const name = typeof t === "function" ? (t.displayName || t.name) : null; if (name && (!match || match(name, f))) { found = f; return false; } }); return found; };

  // ---------- settings ---------------------------------------------------------------------------
  const schemaOf = (meta) => (Array.isArray(meta.settings) ? meta.settings : []).filter((s) => s && s.key);
  const defaultsOf = (schema) => Object.fromEntries(schema.map((s) => [s.key, s.default]));
  /** Current values for an entry: defaults <- storage. */
  const readValues = (entry) => { const out = {}; for (const s of entry.schema) { const v = entry.ctx.storage.get(s.key, undefined); out[s.key] = v === undefined ? s.default : v; } return out; };
  const applySetting = (entry, key, value) => {
    entry.ctx.storage.set(key, value); entry.values = readValues(entry);
    log("setting", entry.meta.id, key, "=", fmt(value));
    const inst = entry.instance;
    if (inst && typeof inst.onSettingsChange === "function") { try { inst.onSettingsChange(entry.values, key); } catch (e) { log("onSettingsChange failed", entry.meta.id, String(e && e.stack || e)); } }
    else restart(entry.meta.id, "setting");
    return entry.values;
  };

  // ---------- mod lifecycle --------------------------------------------------------------------
  const start = (entry) => {
    entry.disposables = []; entry.ctx = makeCtx(entry); entry.values = readValues(entry); entry.error = null;
    try { entry.instance = entry.meta.start(entry.ctx) || {}; entry.running = true; log("started", entry.meta.id); }
    catch (e) { entry.running = false; entry.error = String((e && e.stack) || e); log("start failed", entry.meta.id, entry.error); }
  };
  const register = (meta) => {
    const id = meta && meta.id;
    if (!id || typeof meta.start !== "function") { log("register() needs {id, start}"); return null; }
    if (mods.has(id)) { log("mod already registered", id); return null; }
    const entry = { meta, schema: schemaOf(meta), instance: null, disposables: [], running: false, error: null, values: {}, ctx: null };
    mods.set(id, entry); start(entry); renderBadge(); emit("changed");
    return () => unload(id, "self");
  };
  const unload = (id, why) => {
    const e = mods.get(id); if (!e) return false;
    try { e.instance?.stop?.(); } catch (err) { log("stop failed", id, String(err)); }
    for (const d of e.disposables.reverse()) { try { d(); } catch {} }
    mods.delete(id); log("stopped", id, `(${why || "manual"})`); renderBadge(); emit("changed");
    return true;
  };
  /** Re-run a mod's start() with its latest settings (same meta object; file is not re-read). */
  const restart = (id, why) => {
    const e = mods.get(id); if (!e) return false;
    const meta = e.meta; unload(id, why || "restart"); const entry = { meta, schema: e.schema, instance: null, disposables: [], running: false, error: null, values: {}, ctx: null };
    mods.set(id, entry); start(entry); renderBadge(); emit("changed"); return true;
  };
  const makeCtx = (entry) => {
    const id = entry.meta.id;
    const track = (fn) => { entry.disposables.push(fn); return fn; };
    const ls = (k) => `${NS}:${id}:${k}`;
    const storage = {
      get: (k, d) => { try { const v = localStorage.getItem(ls(k)); return v == null ? d : JSON.parse(v); } catch { return d; } },
      set: (k, v) => { try { localStorage.setItem(ls(k), JSON.stringify(v)); } catch {} },
      remove: (k) => { try { localStorage.removeItem(ls(k)); } catch {} },
    };
    entry.ctx_storage = storage;
    return {
      id, brand: BRAND, version: VERSION, log, waitFor, observe, fiber, walkFibers, component,
      /** Inject CSS; returns a removal function (auto-removed on unload). */
      injectCSS: (css, label = id) => {
        const s = document.createElement("style"); s.textContent = css; s.dataset.bettert3 = label;
        (document.head || document.documentElement).appendChild(s);
        return track(() => s.remove());
      },
      /** Replace target[key] with fn(original). Restored on unload. */
      patch: (target, key, fn, ctxThis = null) => {
        const own = Object.prototype.hasOwnProperty.call(target, key);
        const desc = Object.getOwnPropertyDescriptor(target, key);
        const original = target[key];
        const replacement = fn(original);
        target[key] = ctxThis ? replacement.bind(ctxThis) : replacement;
        return track(() => { if (own && desc) Object.defineProperty(target, key, desc); else target[key] = original; });
      },
      storage,
      /** Live settings values (defaults <- storage); updated when the GUI changes a setting. */
      get settings() { return entry.values; },
      /** Call a main-process method exported by a main.cjs mod. */
      main: (modId, name, ...args) => rpcCall(modId, name, args),
      /** Toast inside the app (shadow DOM, survives React re-renders). */
      toast: (text, ms = 3500) => toast(text, ms),
      onUnload: track,
    };
  };
  const rpcCall = (id, name, args) => new Promise((resolve, reject) => { const rid = ++seq; rpc.set(rid, { resolve, reject }); queue.push({ type: "main-call", rid, id, name, args }); });

  // ---------- cosmetics (themes + custom CSS), applied as <style data-bettert3-theme> ---------------
  const cosmetics = new Map(); // key -> { css, el }
  const setCosmetic = (key, css, label) => {
    let c = cosmetics.get(key);
    if (!css) { c?.el?.remove(); cosmetics.delete(key); return; }
    if (!c || !c.el.isConnected) { c = { el: document.createElement("style") }; c.el.dataset.bettert3 = label || key; (document.head || document.documentElement).appendChild(c.el); cosmetics.set(key, c); }
    if (c.css !== css) { c.css = css; c.el.textContent = css; }
  };

  // ---------- badge (shadow DOM so T3's CSS can't clobber it, and vice versa) --------------------
  let host = null;
  const css = `
    :host{all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;font:12px/1.45 var(--font-sans,-apple-system,BlinkMacSystemFont,Inter,Segoe UI,system-ui,sans-serif);color-scheme:light dark}
    .toast{pointer-events:auto;position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:360px;padding:8px 11px;border-radius:10px;background:color-mix(in srgb,Canvas 95%,transparent);color:CanvasText;border:1px solid color-mix(in srgb,CanvasText 20%,transparent);box-shadow:0 8px 24px rgba(0,0,0,.3);opacity:0;transform:translateY(6px);transition:all .18s;pointer-events:none}
    .toast.show{opacity:1;transform:translateX(-50%)}
  `;
  const MARK = `<svg viewBox="0 0 24 24" fill="none"><path d="M9 3h6a2 2 0 0 1 2 2v2.2a3.5 3.5 0 1 1 0 6.6V18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-2.2a3.5 3.5 0 1 0 0-6.6V5a2 2 0 0 1 2-2z" fill="url(#bt3g)"/><defs><linearGradient id="bt3g" x1="4" y1="3" x2="20" y2="21"><stop stop-color="#a78bfa"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs></svg>`;
  const ensureHost = () => {
    if (host && host.isConnected) return;
    host = document.createElement("div"); host.id = "bettert3-root";
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style"); style.textContent = css; root.appendChild(style);
    const toastEl = document.createElement("div"); toastEl.className = "toast";
    root.append(toastEl);
    host._toast = toastEl;
    const mount = () => (document.body || document.documentElement).appendChild(host);
    if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount, { once: true });
    // Never lose the host to a React re-render of <body>. (We may run at document-start, before <html> exists.)
    const guardRoot = () => {
      if (!document.documentElement) return setTimeout(guardRoot, 10);
      new MutationObserver(() => { if (!host.isConnected && document.body) document.body.appendChild(host); }).observe(document.documentElement, { childList: true, subtree: true });
    };
    guardRoot();
    ensureMark();
    const markObs = new MutationObserver(() => ensureMark());
    const obsRoot = () => document.body ? markObs.observe(document.body, { childList: true, subtree: true }) : setTimeout(obsRoot, 50);
    obsRoot();
  };
  // The mark sits in T3's own sidebar header, right after the "T3 Code" title link, so it reads as
  // part of the title and covers nothing. Re-attached if React re-renders the header.
  const TITLE_LINK = 'a[aria-label="T3 Code home"]';
  const ensureMark = () => {
    if (!document.body) return;
    const link = document.querySelector(TITLE_LINK);
    const existing = document.querySelector("[data-bettert3-mark]");
    if (!link) { if (existing) existing.remove(); return; }   // no header (onboarding, dialogs) → no mark
    if (existing && existing.parentElement === link.parentElement) return;
    if (existing) existing.remove();
    if (!document.getElementById("bettert3-mark-style")) {
      const st = document.createElement("style"); st.id = "bettert3-mark-style";
      st.textContent = `[data-bettert3-mark]{display:inline-flex;align-items:center;gap:5px;margin-left:4px;padding:1px 8px 1px 7px;border-radius:999px;font-size:10.5px;line-height:16px;font-weight:600;letter-spacing:.02em;white-space:nowrap;cursor:pointer;user-select:none;color:inherit;opacity:.6;border:1px solid color-mix(in srgb,currentColor 22%,transparent);background:color-mix(in srgb,currentColor 7%,transparent);transition:opacity .15s,background .15s}
[data-bettert3-mark]:hover{opacity:1;background:color-mix(in srgb,currentColor 12%,transparent)}
[data-bettert3-mark] svg{width:11px;height:11px;display:block;opacity:.9}
[data-bettert3-mark] .n{font-weight:500;opacity:.7;font-size:10px}`;
      (document.head || document.documentElement).appendChild(st);
    }
    const mark = document.createElement("span");
    mark.dataset.bettert3Mark = ""; mark.title = `${BRAND} — settings (Alt+Shift+B)`; mark.setAttribute("role", "button");
    mark.innerHTML = `${MARK}<span>BetterT3</span><span class="n"></span>`;
    mark.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); window.BetterT3._ui ? window.BetterT3._ui.open() : toast("BetterT3 UI not loaded"); });
    link.insertAdjacentElement("afterend", mark);
    renderBadge();
  };
  const renderBadge = () => {
    const n = mods.size, bad = [...mods.values()].filter((e) => e.error).length;
    const el = document.querySelector("[data-bettert3-mark] .n"); if (el) el.textContent = n ? `${bad ? "!" : ""}${n}` : "";
    const mark = document.querySelector("[data-bettert3-mark]"); if (mark) mark.title = `${BRAND} — settings (Alt+Shift+B)\u00b7 ${n} mod${n === 1 ? "" : "s"}${bad ? `, ${bad} with errors` : ""}`;
  };
  let toastTimer = 0;
  const toast = (text, ms = 3500) => {
    ensureHost(); const t = host._toast; if (!t) return;
    t.textContent = text; t.classList.add("show"); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  };
  window.addEventListener("keydown", (e) => { if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "b") { e.preventDefault(); window.BetterT3._ui && window.BetterT3._ui.toggle(); } });

  window.BetterT3 = {
    brand: BRAND, version: VERSION, register, unload, restart, on,
    /** Full runtime state of registered renderer mods. */
    list: () => [...mods.values()].map((e) => ({ id: e.meta.id, name: e.meta.name || e.meta.id, description: e.meta.description || "", running: e.running, error: e.error, settings: e.schema, values: e.values, version: e.meta.version, author: e.meta.author })),
    getSettings: (id) => { const e = mods.get(id); return e ? { schema: e.schema, values: readValues(e) } : null; },
    setSetting: (id, key, value) => { const e = mods.get(id); if (!e) return null; const s = e.schema.find((x) => x.key === key); if (!s) return null; return applySetting(e, key, value); },
    helpers: { waitFor, observe, fiber, walkFibers, component },
    applyTheme: (id, css) => setCosmetic(`theme:${id}`, css, `theme-${id}`),
    setCustomCSS: (css) => setCosmetic("custom", css, "custom-css"),
    logs: () => logs.slice(),
    /** Call a core host method (host/core.cjs): inventory, themes, readCustomCSS, ... */
    core: (name, ...args) => rpcCall("$core", name, args),
    toast,
    _send: (m) => queue.push(m),
    _drain: () => queue.splice(0, queue.length),
    _resolve: (rid, ok, value) => { const r = rpc.get(rid); if (!r) return; rpc.delete(rid); ok ? r.resolve(value) : r.reject(new Error(value)); },
  };
  ensureHost(); renderBadge();
  log("loader ready", VERSION, location.origin + location.pathname);
})();
