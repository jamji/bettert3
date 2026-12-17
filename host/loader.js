// BetterT3 — renderer loader. Executed in the app page's main world by host/main.cjs
// (webContents.executeJavaScript), so it is not subject to the page CSP. Idempotent.
(() => {
  if (window.BetterT3) return;
  const BRAND = "BetterT3";
  const VERSION = "0.1.0";
  const NS = "bettert3";
  const queue = []; // outbound messages -> main process (drained by host)
  const rpc = new Map(); let seq = 0;
  const mods = new Map(); // id -> { meta, instance, disposables, running }
  const log = (...a) => { try { console.debug(`%c[${BRAND}]`, "color:#a78bfa;font-weight:600", ...a); } catch {} queue.push({ type: "log", args: a.map((x) => (typeof x === "string" ? x : (() => { try { return JSON.stringify(x); } catch { return String(x); } })())).map((s) => s.slice(0, 300)) }); };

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

  // ---------- mod lifecycle --------------------------------------------------------------------
  const register = (meta) => {
    const id = meta && meta.id;
    if (!id || typeof meta.start !== "function") { log("register() needs {id, start}"); return null; }
    if (mods.has(id)) { log("mod already registered", id); return null; }
    const entry = { meta, instance: null, disposables: [], running: false };
    mods.set(id, entry);
    const ctx = makeCtx(entry);
    try {
      entry.instance = meta.start(ctx) || {};
      entry.running = true;
      log("started", id);
    } catch (e) { log("start failed", id, String(e && e.stack || e)); }
    renderBadge();
    return () => unload(id, "self");
  };
  const unload = (id, why) => {
    const e = mods.get(id); if (!e) return false;
    try { e.instance?.stop?.(); } catch (err) { log("stop failed", id, String(err)); }
    for (const d of e.disposables.reverse()) { try { d(); } catch {} }
    mods.delete(id); log("stopped", id, `(${why || "manual"})`); renderBadge();
    return true;
  };
  const makeCtx = (entry) => {
    const id = entry.meta.id;
    const track = (fn) => { entry.disposables.push(fn); return fn; };
    const ls = (k) => `${NS}:${id}:${k}`;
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
      storage: {
        get: (k, d) => { try { const v = localStorage.getItem(ls(k)); return v == null ? d : JSON.parse(v); } catch { return d; } },
        set: (k, v) => { try { localStorage.setItem(ls(k), JSON.stringify(v)); } catch {} },
        remove: (k) => { try { localStorage.removeItem(ls(k)); } catch {} },
      },
      /** Call a main-process method exported by a main.cjs mod. */
      main: (modId, name, ...args) => new Promise((resolve, reject) => {
        const rid = ++seq; rpc.set(rid, { resolve, reject });
        queue.push({ type: "main-call", rid, id: modId, name, args });
      }),
      /** Toast inside the app (shadow DOM, survives React re-renders). */
      toast: (text, ms = 3500) => toast(text, ms),
      onUnload: track,
    };
  };

  // ---------- panel (shadow DOM so T3's CSS can't clobber it, and vice versa) --------------------
  let host = null, badge = null, panel = null;
  const css = `
    :host{all:initial;position:fixed;left:10px;top:10px;z-index:2147483647;font:12px/1.45 -apple-system,BlinkMacSystemFont,Inter,Segoe UI,system-ui,sans-serif;color-scheme:light dark}
    .badge{position:absolute;left:0;top:0;display:flex;align-items:center;gap:6px;padding:3px 9px 3px 8px;border-radius:999px;cursor:pointer;user-select:none;
      background:color-mix(in srgb,Canvas 72%,transparent);color:CanvasText;border:1px solid color-mix(in srgb,CanvasText 14%,transparent);backdrop-filter:blur(10px);
      font-size:11px;font-weight:600;letter-spacing:.02em;opacity:.55;transition:opacity .15s, background .15s}
    .badge:hover{opacity:1;background:color-mix(in srgb,Canvas 92%,transparent)}
    .dot{width:6px;height:6px;border-radius:50%;background:#8b5cf6;box-shadow:0 0 6px #8b5cf6}
    .panel{position:absolute;left:0;top:30px;width:300px;max-height:60vh;overflow:auto;border-radius:12px;padding:10px;
      background:color-mix(in srgb,Canvas 94%,transparent);color:CanvasText;border:1px solid color-mix(in srgb,CanvasText 18%,transparent);backdrop-filter:blur(14px);
      box-shadow:0 12px 40px rgba(0,0,0,.35)}
    .panel h3{margin:2px 4px 8px;font-size:12px;letter-spacing:.04em;text-transform:uppercase;opacity:.6}
    .row{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px}
    .row:hover{background:color-mix(in srgb,CanvasText 7%,transparent)}
    .row .meta{flex:1;min-width:0}
    .row .name{font-weight:600}
    .row .desc{opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .row .st{font-size:10px;padding:1px 6px;border-radius:999px;border:1px solid currentColor;opacity:.7}
    .sw{width:30px;height:17px;border-radius:999px;background:color-mix(in srgb,CanvasText 22%,transparent);position:relative;cursor:pointer;flex:none;transition:background .15s}
    .sw::after{content:"";position:absolute;top:2px;left:2px;width:13px;height:13px;border-radius:50%;background:Canvas;transition:transform .15s}
    .sw.on{background:#8b5cf6}.sw.on::after{transform:translateX(13px)}
    .acts{display:flex;gap:6px;margin-top:8px;padding:0 4px}
    .acts button{flex:1;font:inherit;padding:5px 6px;border-radius:7px;cursor:pointer;border:1px solid color-mix(in srgb,CanvasText 20%,transparent);background:transparent;color:inherit}
    .acts button:hover{background:color-mix(in srgb,CanvasText 8%,transparent)}
    .empty{opacity:.55;padding:8px}
    .toast{position:absolute;left:0;top:30px;right:0;padding:8px 10px;border-radius:9px;background:color-mix(in srgb,Canvas 95%,transparent);color:CanvasText;border:1px solid color-mix(in srgb,CanvasText 20%,transparent);box-shadow:0 8px 24px rgba(0,0,0,.3);opacity:0;transform:translateY(6px);transition:all .18s;pointer-events:none}
    .toast.show{opacity:1;transform:none}
  `;
  const ensureHost = () => {
    if (host && host.isConnected) return;
    host = document.createElement("div"); host.id = "bettert3-root";
    const root = host.attachShadow({ mode: "open" });
    const style = document.createElement("style"); style.textContent = css; root.appendChild(style);
    badge = document.createElement("div"); badge.className = "badge"; badge.title = BRAND;
    panel = document.createElement("div"); panel.className = "panel"; panel.style.display = "none";
    const toastEl = document.createElement("div"); toastEl.className = "toast";
    badge.addEventListener("click", () => { panel.style.display = panel.style.display === "none" ? "block" : "none"; renderPanel(); });
    root.append(badge, panel, toastEl);
    host._toast = toastEl;
    const mount = () => (document.body || document.documentElement).appendChild(host);
    if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount, { once: true });
    // Never lose the host to a React re-render of <body>. (We may run at document-start, before <html> exists.)
    const guardRoot = () => {
      if (!document.documentElement) return setTimeout(guardRoot, 10);
      new MutationObserver(() => { if (!host.isConnected && document.body) document.body.appendChild(host); }).observe(document.documentElement, { childList: true, subtree: true });
    };
    guardRoot();
  };
  const renderBadge = () => {
    if (!badge) return;
    const n = mods.size;
    badge.innerHTML = `<span class="dot"></span>BetterT3${n ? ` <span style="opacity:.6;font-weight:500">${n}</span>` : ""}`;
  };
  const renderPanel = () => {
    if (!panel) return;
    const items = [...mods.values()];
    panel.innerHTML = `<h3>${BRAND} <span style="opacity:.5;font-weight:400">${VERSION}</span></h3>` +
      (items.length ? items.map((e) => `<div class="row"><div class="meta"><div class="name">${escape(e.meta.name || e.meta.id)}</div><div class="desc">${escape(e.meta.description || "")}</div></div><span class="st">${e.running ? "live" : "err"}</span></div>`).join("") : `<div class="empty">No renderer mods loaded. Drop a folder with renderer.js into mods/.</div>`) +
      `<div class="acts"><button data-a="reload">Reload</button><button data-a="dir">Open folder</button></div>`;
    panel.querySelector('[data-a="reload"]').onclick = () => { queue.push({ type: "reload" }); toast("Reloading mods"); };
    panel.querySelector('[data-a="dir"]').onclick = () => queue.push({ type: "openModsDir" });
  };
  const escape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let toastTimer = 0;
  const toast = (text, ms = 3500) => {
    ensureHost(); const t = host._toast; if (!t) return;
    t.textContent = text; t.classList.add("show"); clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), ms);
  };

  window.BetterT3 = {
    brand: BRAND, version: VERSION, register, unload,
    list: () => [...mods.values()].map((e) => ({ id: e.meta.id, name: e.meta.name, running: e.running, description: e.meta.description })),
    helpers: { waitFor, observe, fiber, walkFibers, component },
    toast,
    _send: (m) => queue.push(m),
    _drain: () => queue.splice(0, queue.length),
    _resolve: (rid, ok, value) => { const r = rpc.get(rid); if (!r) return; rpc.delete(rid); ok ? r.resolve(value) : r.reject(new Error(value)); },
  };
  ensureHost(); renderBadge();
  log("loader ready", location.origin + location.pathname);
})();
