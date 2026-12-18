// BetterT3 — settings GUI. Injected into the app page right after host/loader.js, as
// (function (BetterT3) { ... })(window.BetterT3). Lives in its own shadow host so T3's CSS and
// this UI never clobber each other; colours come from T3's own design tokens (inherited custom
// properties), so it follows the app theme. Hot-reloadable: re-injecting disposes the old UI.
// Degrades gracefully with an older host (no `core`): Mods still work, the rest says "restart".
(function (BetterT3) {
  if (!BetterT3) return;
  if (BetterT3._ui && BetterT3._ui.dispose) { try { BetterT3._ui.dispose(); } catch {} }
  const BRAND = "BetterT3";
  const VERSION = BetterT3.version || "";
  const REPO = "https://github.com/jamji/bettert3";
  const svg = (s, size = 15) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${s}</svg>`;
  const ICON = {
    mods: svg('<path d="M9 3h6a2 2 0 0 1 2 2v2.2a3.5 3.5 0 1 1 0 6.6V18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-2.2a3.5 3.5 0 1 0 0-6.6V5a2 2 0 0 1 2-2z"/>'),
    themes: svg('<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/><circle cx="10.5" cy="7" r="1" fill="currentColor"/><circle cx="15" cy="7.5" r="1" fill="currentColor"/>'),
    css: svg('<path d="M8 7 4 12l4 5M16 7l4 5-4 5M14 4l-4 16"/>'),
    console: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9 3 3-3 3M12.5 15H17"/>'),
    about: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-3.5-3.5"/>', 13),
    mark: '<svg viewBox="0 0 24 24" fill="#fff"><path d="M9 3h6a2 2 0 0 1 2 2v2.2a3.5 3.5 0 1 1 0 6.6V18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-2.2a3.5 3.5 0 1 0 0-6.6V5a2 2 0 0 1 2-2z"/></svg>',
  };
  const css = `
    :host{all:initial;position:fixed;inset:0;z-index:2147483646;font:13px/1.5 var(--font-sans,-apple-system,BlinkMacSystemFont,"Inter",Segoe UI,system-ui,sans-serif);color-scheme:light dark}
    .backdrop{position:absolute;inset:0;background:rgba(0,0,0,.42);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;animation:bt3-fade .14s ease-out}
    .modal{--bg:var(--popover,var(--card,Canvas));--fg:var(--popover-foreground,var(--foreground,CanvasText));--line:var(--border,color-mix(in srgb,CanvasText 13%,transparent));--soft:var(--muted,color-mix(in srgb,CanvasText 7%,transparent));--soft-fg:var(--muted-foreground,color-mix(in srgb,CanvasText 58%,transparent));--acc:var(--accent,#8b5cf6);--acc-fg:var(--accent-foreground,#fff);--acc-soft:color-mix(in srgb,var(--accent) 14%,transparent);--r:var(--radius,12px);--mono:var(--font-mono,ui-monospace,Menlo,Consolas,monospace);
      position:relative;width:min(1000px,93vw);height:min(660px,90vh);display:grid;grid-template-columns:214px 1fr;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:calc(var(--r) + 6px);box-shadow:0 30px 90px rgba(0,0,0,.5);overflow:hidden}
    .backdrop>.modal:only-child{animation:none}
    @keyframes bt3-fade{from{opacity:0}}@keyframes bt3-pop{from{opacity:0;transform:scale(.975) translateY(6px)}}
    /* sidebar */
    .side{display:flex;flex-direction:column;padding:14px 10px 10px;background:color-mix(in srgb,var(--fg) 3%,transparent);border-right:1px solid var(--line)}
    .brand{display:flex;align-items:center;gap:9px;padding:2px 8px 14px}
    .brand .mark{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:linear-gradient(135deg,#a78bfa,#7c3aed);box-shadow:0 4px 12px rgba(124,58,237,.35)}
    .brand .mark svg{width:16px;height:16px}
    .brand b{font-size:14px;font-weight:700;letter-spacing:-.01em}
    .brand .ver{font:10.5px var(--mono);color:var(--soft-fg);margin-left:auto}
    .nav{display:grid;gap:2px}
    .nav button{display:flex;align-items:center;gap:9px;width:100%;padding:7px 10px;border-radius:8px;color:var(--soft-fg);font:inherit;font-weight:500;border:0;background:none;cursor:pointer;text-align:left;transition:background .12s,color .12s}
    .nav button:hover{background:var(--soft);color:var(--fg)}
    .nav button.on{background:var(--acc-soft);color:var(--fg)}
    .nav button .cnt{margin-left:auto;font-size:10.5px;font-weight:600;padding:0 7px;border-radius:999px;background:var(--soft);color:var(--soft-fg)}
    .nav button.on .cnt{background:var(--acc);color:var(--acc-fg)}
    .foot{margin-top:auto;padding:10px 8px 2px;font-size:11px;color:var(--soft-fg);display:grid;gap:6px}
    .layers{display:flex;gap:9px;flex-wrap:wrap}
    .layer{display:inline-flex;align-items:center;gap:4px;font:10.5px var(--mono)}
    .layer i{width:6px;height:6px;border-radius:50%;background:#22c55e;display:inline-block}
    .layer.off i{background:#6b7280}
    .foot a{color:inherit;text-decoration:none;cursor:pointer}.foot a:hover{color:var(--fg)}
    /* main */
    .main{display:flex;flex-direction:column;min-width:0}
    .head{display:flex;align-items:center;gap:10px;padding:14px 52px 14px 20px;border-bottom:1px solid var(--line);flex-wrap:wrap}
    .head h1{font-size:15.5px;font-weight:600;margin:0;letter-spacing:-.01em}
    .head .sub{color:var(--soft-fg);font-size:12px;flex:1;min-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .body{flex:1;overflow:auto;padding:14px 20px 18px;display:flex;flex-direction:column;min-height:0}
    .close{position:absolute;top:9px;right:9px;width:28px;height:28px;border-radius:8px;border:0;background:transparent;color:var(--soft-fg);cursor:pointer;display:grid;place-items:center;font-size:20px;line-height:1;z-index:1}
    .close:hover{background:var(--soft);color:var(--fg)}
    /* controls */
    .btn{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:8px;border:1px solid var(--line);background:transparent;color:var(--fg);font:inherit;font-size:12px;font-weight:500;cursor:pointer;white-space:nowrap;transition:background .12s,filter .12s}
    .btn:hover{background:var(--soft)}.btn.pri{background:var(--acc);color:var(--acc-fg);border-color:transparent}.btn.pri:hover{filter:brightness(1.08);background:var(--acc)}
    .btn.sm{padding:3px 9px;font-size:11.5px;border-radius:7px}
    .search{display:flex;align-items:center;gap:7px;padding:6px 10px;border:1px solid var(--line);border-radius:8px;background:var(--soft);min-width:200px;color:var(--soft-fg)}
    .search input{border:0;background:none;color:var(--fg);font:inherit;outline:none;flex:1;min-width:0}
    .sw{position:relative;width:36px;height:20px;border-radius:999px;background:color-mix(in srgb,var(--fg) 22%,transparent);border:0;cursor:pointer;flex:none;transition:background .18s}
    .sw::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform .18s cubic-bezier(.2,.8,.2,1)}
    .sw.on{background:var(--acc)}.sw.on::after{transform:translateX(16px)}
    input[type=text],input[type=number],select{font:inherit;padding:5px 8px;border:1px solid var(--line);border-radius:7px;background:var(--bg);color:inherit;outline:none;min-width:0}
    input:focus,select:focus{border-color:var(--acc)}
    input[type=color]{width:36px;height:28px;padding:2px;border:1px solid var(--line);border-radius:7px;background:none;cursor:pointer}
    input[type=range]{accent-color:var(--acc);width:160px}
    .seg{display:inline-flex;border:1px solid var(--line);border-radius:8px;padding:2px;gap:2px}
    .seg button{border:0;background:none;color:var(--soft-fg);font:inherit;font-size:11.5px;padding:3px 9px;border-radius:6px;cursor:pointer}
    .seg button.on{background:var(--soft);color:var(--fg)}
    .banner{display:flex;align-items:center;gap:10px;padding:9px 12px;margin-bottom:12px;border-radius:10px;font-size:12px;background:color-mix(in srgb,#f59e0b 14%,transparent);border:1px solid color-mix(in srgb,#f59e0b 40%,transparent)}
    .empty{border:1px dashed var(--line);border-radius:12px;padding:28px;text-align:center;color:var(--soft-fg);display:grid;gap:8px;justify-items:center}
    /* cards */
    .card{border:1px solid var(--line);border-radius:12px;margin-bottom:10px;overflow:hidden;transition:border-color .15s}
    .card:hover{border-color:color-mix(in srgb,var(--fg) 26%,transparent)}
    .card.off .top{opacity:.62}
    .top{display:flex;align-items:center;gap:12px;padding:11px 14px;cursor:pointer;user-select:none}
    .avatar{width:40px;height:40px;border-radius:11px;display:grid;place-items:center;font-size:19px;flex:none;background:linear-gradient(135deg,color-mix(in srgb,var(--acc) 75%,#fff),var(--acc));color:#fff;font-weight:700}
    .avatar.letter{font-size:15px}
    .avatar.emoji{background:color-mix(in srgb,var(--fg) 7%,transparent)}
    .avatar svg{width:18px;height:18px;opacity:.8}
    .meta{flex:1;min-width:0}
    .name{display:flex;align-items:center;gap:8px;font-weight:600}
    .name .v{font:10.5px var(--mono);font-weight:500;color:var(--soft-fg);padding:0 5px;border-radius:5px;background:var(--soft)}
    .name .by{color:var(--soft-fg);font-weight:400;font-size:12px}
    .desc{color:var(--soft-fg);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .chips{display:flex;gap:4px;margin-top:5px;flex-wrap:wrap}
    .chip{font:10px var(--mono);padding:1px 6px;border-radius:5px;border:1px solid var(--line);color:var(--soft-fg)}
    .chip.on{color:var(--acc);border-color:transparent;background:var(--acc-soft)}
    .chip.err{color:#ef4444;border-color:transparent;background:color-mix(in srgb,#ef4444 15%,transparent)}
    .details{padding:12px 14px 14px 66px;border-top:1px solid var(--line);background:color-mix(in srgb,var(--fg) 2%,transparent);display:grid;gap:10px;cursor:default}
    .set{display:grid;grid-template-columns:170px 1fr;align-items:center;gap:12px}
    .set>label{font-size:12.5px}.set .hint{display:block;color:var(--soft-fg);font-size:11px;margin-top:1px}
    .ctl{display:flex;align-items:center;gap:8px;color:var(--soft-fg);font-size:11px}
    .rowbtns{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
    .mono{font:11px var(--mono);color:var(--soft-fg)}
    .errbox{font:11px var(--mono);color:#ef4444;white-space:pre-wrap;max-height:120px;overflow:auto}
    /* console */
    .logs{font:11.5px/1.55 var(--mono);background:color-mix(in srgb,var(--fg) 3.5%,transparent);border:1px solid var(--line);border-radius:10px;padding:6px 0;flex:1;overflow:auto;min-height:0}
    .ln{display:grid;grid-template-columns:62px 56px 1fr;gap:10px;padding:1px 12px;white-space:pre-wrap;word-break:break-word}
    .ln:hover{background:var(--soft)}
    .ln .t,.ln .s{color:var(--soft-fg)}
    .ln.warn{color:#f59e0b}.ln.error{color:#ef4444}
    /* css editor */
    .editor{display:grid;grid-template-columns:46px 1fr;flex:1;min-height:0;border:1px solid var(--line);border-radius:10px;background:color-mix(in srgb,var(--fg) 3%,transparent);overflow:hidden}
    .gutter{font:12px/1.6 var(--mono);color:var(--soft-fg);text-align:right;padding:10px 8px 10px 0;user-select:none;border-right:1px solid var(--line);overflow:hidden;white-space:pre}
    textarea{font:12px/1.6 var(--mono);border:0;background:none;color:inherit;padding:10px 12px;resize:none;outline:none;white-space:pre;tab-size:2;overflow:auto}
    textarea::selection{background:var(--acc-soft)}
    .status{font:11px var(--mono);color:var(--soft-fg);display:flex;gap:14px;align-items:center;margin-top:8px}
    .status i{width:6px;height:6px;border-radius:50%;background:#22c55e;display:inline-block;margin-right:5px}.status.dirty i{background:#f59e0b}
    /* about */
    .about{display:grid;gap:14px;align-content:start}
    .hero{display:flex;align-items:center;gap:14px;padding:14px;border:1px solid var(--line);border-radius:12px;background:linear-gradient(135deg,color-mix(in srgb,var(--acc) 12%,transparent),transparent)}
    .hero .mark{width:46px;height:46px;border-radius:14px;display:grid;place-items:center;background:linear-gradient(135deg,#a78bfa,#7c3aed)}
    .hero .mark svg{width:24px;height:24px}
    .hero h2{margin:0;font-size:17px;display:flex;gap:10px;align-items:baseline}.hero p{margin:0;color:var(--soft-fg);font-size:12px}
    .kv{display:grid;grid-template-columns:140px 1fr;gap:6px 14px;font-size:12.5px;align-items:baseline;margin:0}
    .kv dt{color:var(--soft-fg)}.kv dd{margin:0;font:11.5px var(--mono);word-break:break-all}
    h3.sec{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--soft-fg);margin:4px 0 8px}
    .scroll::-webkit-scrollbar{width:10px;height:10px}.scroll::-webkit-scrollbar-thumb{background:color-mix(in srgb,var(--fg) 18%,transparent);border-radius:999px;border:3px solid transparent;background-clip:content-box}
  `;

  // ---- tiny DOM helper ----------------------------------------------------------------------------
  const h = (tag, props, ...kids) => {
    const el = tag === "svg" ? (() => { const d = document.createElement("div"); d.innerHTML = props.html; return d.firstElementChild; })() : document.createElement(tag);
    if (tag !== "svg" && props && typeof props === "object") {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
        else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
        else if (k === "dataset") Object.assign(el.dataset, v);
        else if (k === "html") el.innerHTML = v;
        else if (k === "value" || k === "checked" || k === "disabled" || k === "selected") el[k] = v;
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); }
    return el;
  };
  /** append() that skips null/false children (native append() would print "null"). */
  const append = (el, ...kids) => { for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c instanceof Node ? c : document.createTextNode(String(c))); } return el; };
  const has = (fn) => typeof BetterT3[fn] === "function";
  const legacy = () => !has("core") || !has("on");
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const fmtSize = (n) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);
  const fmtTime = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`; };
  const toastErr = (e) => BetterT3.toast(String((e && e.message) || e));

  // ---- state --------------------------------------------------------------------------------------
  let open = false, page = "mods", host = null, root = null, els = {};
  const off = []; // dispose hooks
  let inv = null, themes = [], search = "", expanded = new Set(), consoleFilter = "all", newTheme = false;
  let cssDirty = false;
  const refresh = async () => {
    if (legacy()) return;
    try { inv = await BetterT3.core("inventory"); themes = inv.themes || []; } catch (e) { toastErr(e); }
  };
  const mergedMods = () => {
    const run = new Map((has("list") ? BetterT3.list() : []).map((m) => [m.id, m]));
    if (inv) return inv.mods.map((m) => { const r = run.get(m.id) || {}; return { ...r, ...m, running: !!r.running, error: r.error || null, values: r.values, settings: r.settings || [] }; });
    return [...run.values()].map((m) => ({ ...m, enabled: m.running, renderer: true }));
  };

  // ---- shell --------------------------------------------------------------------------------------
  const build = () => {
    if (host && host.isConnected) return;
    host = h("div", { id: "bettert3-gui" }); host.style.display = "none";
    root = host.attachShadow({ mode: "open" });
    append(root, h("style", { html: css }));
    (document.body || document.documentElement).appendChild(host);
  };
  const NAV = [["mods", "Mods"], ["themes", "CSS themes"], ["css", "Custom CSS"], ["console", "Console"], ["about", "About"]];
  const extraPages = (window.__bettert3Pages ||= []);   // mods' pages; survives GUI hot reloads (mods aren't re-registered then)
  const pageFor = (id) => PAGES[id] || extraPages.find((p) => p.id === id);
  const renderModal = () => {
    if (!root) return;
    const existing = root.querySelector(".backdrop");
    if (!open) { existing?.remove(); host.style.display = "none"; return; }
    if (section.paneHolder) { renderInto("section", section.paneHolder); return; }   // live inside T3's Settings
    host.style.display = "";
    renderInto("modal", root);
  };
  const renderInto = (kind, into) => {
    const mods = mergedMods(), live = mods.filter((m) => m.running).length, layers = inv?.layers;
    const nav = h("nav", { class: "nav" }, [...NAV, ...extraPages.map((p) => [p.id, p.title])].map(([id, label]) => {
      const n = id === "mods" ? mods.length : id === "themes" ? themes.length : 0;
      const icon = ICON[id] || extraPages.find((p) => p.id === id)?.icon || ICON.mods;
      return h("button", { class: page === id ? "on" : "", onclick: () => { page = id; newTheme = false; renderModal(); } }, h("svg", { html: icon }), label, n ? h("span", { class: "cnt" }, n) : null);
    }));
    const foot = h("div", { class: "foot" },
      layers ? h("div", { class: "layers" }, [["main", layers.main], ["server", layers.server], ["renderer", layers.renderer]].map(([n, v]) => h("span", { class: `layer${v ? "" : " off"}`, title: `${n} process: ${v ? "hooked" : "not hooked yet"}` }, h("i"), n)))
        : h("div", {}, `${live} mod${live === 1 ? "" : "s"} running`),
      h("a", { onclick: () => openExternal(REPO) }, "github.com/jamji/bettert3"));
    const side = h("aside", { class: "side" }, h("div", { class: "brand" }, h("span", { class: "mark", html: ICON.mark }), h("b", {}, BRAND), h("span", { class: "ver" }, VERSION.replace(/^v/, ""))), nav, foot);
    const head = h("div", { class: "head" }), body = h("div", { class: "body scroll" });
    els = { head, body };
    const main = h("section", { class: "main" }, head, body);
    if (kind === "section") {
      // Native placement: T3's own Settings dialog, our item active in its nav, our pages in its content pane.
      // T3's sidebar is the top-level nav, so our pages become a horizontal tab strip at the top.
      const tabs = h("div", { class: "tabs" }, [...NAV, ...extraPages.map((p) => [p.id, p.title])].map(([id, label]) => {
        const n = id === "mods" ? mods.length : id === "themes" ? themes.length : 0;
        return h("button", { class: page === id ? "on" : "", onclick: () => { page = id; newTheme = false; renderModal(); } }, label, n ? h("span", { class: "cnt" }, n) : null);
      }));
      into.replaceChildren(h("div", { class: `pane${kind === "section" ? " in-settings" : ""}` }, tabs, main));
      side.querySelectorAll("button").forEach((b) => { if (b.classList.contains("on")) b.setAttribute("data-active", "true"); });
    } else {
      const closeBtn = h("button", { class: "close", title: "Close (Esc)", onclick: close }, "×");
      const existing = into.querySelector(".backdrop");
      if (existing) {
        // Update in place: keep the backdrop/modal, so the open animation never replays (no flashing).
        existing.replaceChildren(h("div", { class: "modal", role: "dialog", "aria-label": BRAND }, side, main, closeBtn));
      } else {
        const bd = h("div", { class: "backdrop", onclick: (e) => { if (e.target === bd) close(); } }, h("div", { class: "modal", role: "dialog", "aria-label": BRAND }, side, main, closeBtn));
        append(into, bd);
      }
    }
    const rb = restartBanner();
    if (rb) main.insertBefore(rb, main.firstElementChild);
    const pg = pageFor(page) || PAGES.about; pg.mount(body, head);
  };
  const openExternal = async (url) => { try { if (has("core")) await BetterT3.core("openExternal", url); else window.open(url, "_blank", "noopener"); } catch (e) { toastErr(e); } };
  const openPath = async (which) => { try { if (has("core")) await BetterT3.core("open", which); else if (which === "mods") BetterT3._send({ type: "openModsDir" }); } catch (e) { toastErr(e); } };
  const reloadAll = () => { BetterT3._send({ type: "reload" }); BetterT3.toast("Reloading mods"); setTimeout(() => refresh().then(renderModal), 600); };
  const restartBanner = () => {
    const r = inv?.restart; if (!r?.needed) return null;
    const mark = document.querySelector("[data-bettert3-mark]"); if (mark) mark.dataset.restart = "1";
    return h("div", { class: "banner", style: { background: "color-mix(in srgb,#f59e0b 12%,transparent)", borderColor: "color-mix(in srgb,#f59e0b 40%,transparent)" } },
      h("span", { style: { flex: "1" } }, `Restart T3 Code to apply: ${r.reasons.join(", ")}.`),
      h("button", { class: "btn sm pri", onclick: () => BetterT3.core("restart") }, "Restart now"));
  };
  const legacyBanner = (what) => legacy() ? h("div", { class: "banner" }, h("svg", { html: ICON.about }), h("span", {}, `The BetterT3 host inside this T3 is older than this UI — ${what} activates after one T3 restart.`), h("button", { class: "btn sm", onclick: reloadAll }, "Retry")) : null;

  // ---- controls -----------------------------------------------------------------------------------
  const switchEl = (on, onchange, title) => h("button", { class: `sw${on ? " on" : ""}`, role: "switch", "aria-checked": String(!!on), title: title || (on ? "Disable" : "Enable"), onclick: (e) => { e.stopPropagation(); onchange(!on); } });
  const settingControl = (s, value, set) => {
    const v = value === undefined ? s.default : value;
    switch (s.type) {
      case "color": return h("span", { class: "ctl" }, h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(v) ? v : "#888888", oninput: debounce((e) => set(e.target.value), 80) }), h("code", { class: "mono" }, v));
      case "toggle": return switchEl(!!v, set, s.label || s.key);
      case "select": return h("select", { onchange: (e) => set(e.target.value) }, (s.options || []).map((o) => { const val = typeof o === "object" ? o.value : o; return h("option", { value: val, selected: val === v }, typeof o === "object" ? o.label : o); }));
      case "number": return h("input", { type: "number", value: v, min: s.min, max: s.max, step: s.step || 1, style: { width: "96px" }, onchange: (e) => set(Number(e.target.value)) });
      case "range": { const out = h("code", { class: "mono" }, v); return h("span", { class: "ctl" }, h("input", { type: "range", value: v, min: s.min ?? 0, max: s.max ?? 100, step: s.step || 1, oninput: (e) => { out.textContent = e.target.value; }, onchange: (e) => set(Number(e.target.value)) }), out); }
      case "password": return h("input", { type: "password", value: v ?? "", onchange: (e) => set(e.target.value) });
      default: return h("input", { type: "text", value: v ?? "", placeholder: s.placeholder || "", onchange: (e) => set(e.target.value) });
    }
  };

  // ---- Mods page ----------------------------------------------------------------------------------
  const modCard = (m) => {
    const chips = [["renderer", m.renderer], ["host", m.host], ["server", m.server]].filter(([, v]) => v).map(([n]) => h("span", { class: "chip on" }, n));
    if (!m.enabled && !legacy()) chips.push(h("span", { class: "chip" }, "disabled"));
    if (m.error) chips.push(h("span", { class: "chip err" }, "error"));
    const emoji = m.icon && /^\p{Extended_Pictographic}/u.test(m.icon);
    const avatar = h("div", { class: `avatar${emoji ? " emoji" : m.icon ? "" : " letter"}` }, emoji ? m.icon : m.icon ? h("svg", { html: m.icon }) : (m.name || m.id).trim()[0]?.toUpperCase() || "?");
    const card = h("article", { class: `card${m.enabled || legacy() ? "" : " off"}`, dataset: { id: m.id } },
      h("div", { class: "top", onclick: () => { expanded.has(m.id) ? expanded.delete(m.id) : expanded.add(m.id); renderModal(); } },
        avatar,
        h("div", { class: "meta" },
          h("div", { class: "name" }, m.name || m.id, m.version ? h("span", { class: "v" }, m.version) : null, m.author ? h("span", { class: "by" }, `by ${m.author}`) : null),
          h("div", { class: "desc", title: m.description || "" }, m.description || (m.settings?.length ? `${m.settings.length} setting${m.settings.length === 1 ? "" : "s"}` : "")),
          h("div", { class: "chips" }, chips)),
        switchEl(m.enabled, (on) => { BetterT3._send({ type: "toggle", id: m.id, enabled: on }); setTimeout(() => refresh().then(renderModal), 500); })));
    if (expanded.has(m.id)) append(card, detailsFor(m));
    return card;
  };
  const detailsFor = (m) => {
    const out = [];
    if (m.error) out.push(h("div", { class: "errbox" }, m.error));
    if (m.running && m.settings?.length && has("setSetting")) for (const s of m.settings) out.push(h("div", { class: "set" }, h("label", {}, s.label || s.key, s.hint ? h("span", { class: "hint" }, s.hint) : null), settingControl(s, m.values?.[s.key], (v) => BetterT3.setSetting(m.id, s.key, v))));
    const btns = h("div", { class: "rowbtns" });
    if (m.running && has("restart")) append(btns, h("button", { class: "btn sm", onclick: () => { BetterT3.restart(m.id); BetterT3.toast(`Restarted ${m.name}`); } }, "Restart"));
    append(btns, h("span", { class: "mono" }, `~/.better-t3/mods/${m.id}`));
    out.push(btns);
    if (!m.error && !(m.running && m.settings?.length)) out.push(h("div", { class: "mono" }, m.running ? "No settings. Mods get controls here by declaring `settings: [...]` in register()." : "Not running — enable it to load."));
    return out;
  };
  const renderList = () => {
    const list = els.list; if (!list) return;
    const q = search.trim().toLowerCase();
    const mods = mergedMods().filter((m) => !q || `${m.name} ${m.id} ${m.description} ${m.author || ""}`.toLowerCase().includes(q));
    list.replaceChildren();
    if (!mods.length) { append(list, h("div", { class: "empty" }, h("svg", { html: ICON.mods }), h("div", {}, q ? "No mods match." : "No mods yet."), h("div", { style: { fontSize: "12px" } }, "Drop a folder with a renderer.js and mod.json into mods/ — it hot-loads."), h("button", { class: "btn pri", onclick: () => openPath("mods") }, "Open mods folder"))); return; }
    for (const m of mods) append(list, modCard(m));
  };

  // ---- CSS editor (persistent across re-renders so typing is never interrupted) --------------------
  const makeEditor = () => {
    const ta = h("textarea", { spellcheck: "false", placeholder: "/* Your CSS here — applies live.\n   e.g.  html { --accent: #ff2ec4; }  */" });
    const gutter = h("div", { class: "gutter" }), status = h("div", { class: "status" });
    const paint = () => { gutter.textContent = Array.from({ length: ta.value.split("\n").length }, (_, i) => i + 1).join("\n"); };
    const setStatus = (text, dirty) => { cssDirty = dirty; status.classList.toggle("dirty", dirty); status.replaceChildren(h("span", {}, h("i"), text), h("span", {}, `${ta.value.split("\n").length} lines · ${fmtSize(ta.value.length)}`), h("span", {}, "Ctrl+S saves")); };
    const save = async () => { if (legacy()) { setStatus("applied live (restart T3 once to enable saving)", false); return; } try { await BetterT3.core("writeCustomCSS", ta.value); setStatus("saved", false); } catch (e) { toastErr(e); } };
    const auto = debounce(save, 700);
    ta.addEventListener("input", () => { paint(); if (has("setCustomCSS")) BetterT3.setCustomCSS(ta.value); setStatus("editing…", true); auto(); });
    ta.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); BetterT3.toast("Custom CSS saved"); }
      if (e.key === "Tab") { e.preventDefault(); ta.setRangeText("  ", ta.selectionStart, ta.selectionEnd, "end"); ta.dispatchEvent(new Event("input")); }
    });
    ta.addEventListener("scroll", () => { gutter.scrollTop = ta.scrollTop; });
    paint(); setStatus("saved", false);
    return { el: h("div", { class: "editor" }, gutter, ta), status, save, load: async () => { if (legacy()) return; try { const v = await BetterT3.core("readCustomCSS"); if (typeof v === "string" && !ta.value && !cssDirty) { ta.value = v; paint(); setStatus("saved", false); } } catch {} } };
  };

  // ---- Console ------------------------------------------------------------------------------------
  const renderLogs = async (box) => {
    let rows = has("logs") ? BetterT3.logs().slice() : [];
    if (!legacy() && (consoleFilter === "all" || consoleFilter === "host")) {
      try { for (const r of String(await BetterT3.core("tailLog", 300)).split("\n")) { const m = r.match(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)\s+(.*)$/); if (m) rows.push({ t: Date.parse(m[1]), level: /\b(error|failed|exception)\b/i.test(r) ? "error" : "", source: "host", text: m[2] }); } } catch {}
    }
    rows.sort((a, b) => a.t - b.t);
    if (consoleFilter === "mods") rows = rows.filter((l) => l.source === BRAND);
    else if (consoleFilter === "app") rows = rows.filter((l) => l.source === "app");
    else if (consoleFilter === "host") rows = rows.filter((l) => l.source === "host");
    const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.replaceChildren(...rows.slice(-600).map((l) => h("div", { class: `ln ${l.level || ""}` }, h("span", { class: "t" }, fmtTime(l.t)), h("span", { class: "s" }, l.source), h("span", {}, l.text))));
    if (stick) box.scrollTop = box.scrollHeight;
  };

  // ---- pages --------------------------------------------------------------------------------------
  const createTheme = async (name) => { try { const f = await BetterT3.core("newTheme", name); await refresh(); newTheme = false; renderModal(); BetterT3.toast(`Created ${f.split(/[\\/]/).pop()}`); } catch (e) { toastErr(e); } };
  const PAGES = {
    mods: {
      mount(body, head) {
        const mods = mergedMods();
        append(head, h("h1", {}, "Mods"), h("span", { class: "sub" }, legacy() ? "runtime view" : `${mods.length} installed · ${mods.filter((m) => m.enabled).length} enabled`),
          h("label", { class: "search" }, h("svg", { html: ICON.search }), h("input", { placeholder: "Search mods", value: search, oninput: (e) => { search = e.target.value; renderList(); } })),
          h("button", { class: "btn", onclick: () => openPath("mods") }, "Open folder"), h("button", { class: "btn", onclick: reloadAll }, "Reload all"));
        const lb = legacyBanner("mod toggles from disk"); if (lb) append(body, lb);
        els.list = h("div", {}); append(body, els.list); renderList();
      },
    },
    themes: {
      mount(body, head) {
        const lb = legacyBanner("Themes");
        append(head, h("h1", {}, "CSS themes"), h("span", { class: "sub" }, "Arbitrary CSS for anything T3 can't restyle · ~/.better-t3/themes"),
          h("button", { class: "btn", onclick: () => { close(); location.hash = "#/settings/appearance"; } }, "T3 colour themes…"),
          newTheme ? h("input", { type: "text", placeholder: "Theme name", style: { width: "160px" }, onkeydown: (e) => { if (e.key === "Enter") createTheme(e.target.value.trim()); if (e.key === "Escape") { newTheme = false; renderModal(); } }, autofocus: true }) : null,
          newTheme ? h("button", { class: "btn pri", onclick: (e) => createTheme(e.target.previousSibling.value.trim()) }, "Create") : h("button", { class: "btn", disabled: legacy(), onclick: () => { newTheme = true; renderModal(); } }, "New theme"),
          h("button", { class: "btn", onclick: () => openPath("themes") }, "Open folder"));
        if (lb) append(body, lb);
        if (!themes.length) { append(body, h("div", { class: "empty" }, h("svg", { html: ICON.themes }), h("div", {}, "No CSS themes yet."), h("div", { style: { fontSize: "12px" } }, "A CSS theme is a .css file that restyles any part of the app. For colour palettes use T3's own themes (Settings → Appearance), which BetterT3 doesn't duplicate."), legacy() ? null : h("button", { class: "btn pri", onclick: () => { newTheme = true; renderModal(); } }, "Create a theme"))); return; }
        for (const t of themes) {
          const toggle = legacy() ? null : switchEl(t.enabled, async (on) => { try { await BetterT3.core("toggleTheme", t.id, on); await refresh(); renderModal(); } catch (e) { toastErr(e); } });
          append(body, h("article", { class: `card${t.enabled ? "" : " off"}` },
            h("div", { class: "top", style: { cursor: "default" } },
              h("div", { class: "avatar", style: { background: "linear-gradient(135deg,color-mix(in srgb,var(--fg) 12%,transparent),color-mix(in srgb,var(--fg) 4%,transparent))" } }, h("svg", { html: ICON.themes })),
              h("div", { class: "meta" }, h("div", { class: "name" }, t.name, t.version ? h("span", { class: "v" }, t.version) : null, t.author ? h("span", { class: "by" }, `by ${t.author}`) : null), h("div", { class: "desc" }, t.description || "No description"), h("div", { class: "chips" }, h("span", { class: "chip" }, `${t.id}.css`), h("span", { class: "chip" }, fmtSize(t.size)))),
              h("div", { class: "rowbtns" }, h("button", { class: "btn sm", disabled: legacy(), onclick: () => openPath(`theme:${t.id}`) }, "Edit"), toggle))));
        }
      },
    },
    css: {
      mount(body, head) {
        append(head, h("h1", {}, "Custom CSS"), h("span", { class: "sub" }, "Applies live while you type · ~/.better-t3/custom.css"), h("button", { class: "btn", disabled: legacy(), onclick: () => openPath("custom-css") }, "Open file"));
        const lb = legacyBanner("saving Custom CSS"); if (lb) append(body, lb);
        if (!els.cssEditor) { els.cssEditor = makeEditor(); els.cssEditor.load(); }
        append(body, els.cssEditor.el, els.cssEditor.status);
      },
    },
    console: {
      mount(body, head) {
        const filters = [["all", "All"], ["mods", "BetterT3"], ["app", "App"], ["host", "Host"]];
        const box = h("div", { class: "logs scroll" });
        append(head, h("h1", {}, "Console"), h("span", { class: "sub" }, "Mod and app logs from this window, plus the last 300 lines of host.log"),
          h("div", { class: "seg" }, filters.map(([id, label]) => h("button", { class: consoleFilter === id ? "on" : "", onclick: () => { consoleFilter = id; renderModal(); } }, label))),
          h("button", { class: "btn", onclick: () => openPath("log") }, "Open log"), h("button", { class: "btn", onclick: async () => { try { await navigator.clipboard.writeText(box.innerText); BetterT3.toast("Console copied"); } catch {} } }, "Copy"));
        append(body, box); els.logs = box; renderLogs(box);
      },
    },
    about: {
      mount(body, head) {
        append(head, h("h1", {}, "About"), h("span", { class: "sub" }));
        const v = inv?.versions || {}, L = inv?.layers || {}, P = inv?.paths || {};
        const kv = (pairs) => h("dl", { class: "kv" }, pairs.filter(([, x]) => x != null && x !== "").flatMap(([k, x]) => [h("dt", {}, k), h("dd", {}, x)]));
        append(body, h("div", { class: "about" },
          h("div", { class: "hero" }, h("div", { class: "mark", html: ICON.mark }), h("div", {}, h("h2", {}, BRAND, " ", h("span", { class: "mono" }, VERSION)), h("p", {}, "Mods, themes and custom CSS for T3 Code — without touching T3."))),
          legacy() ? legacyBanner("Themes, Custom CSS and the host console") : null,
          h("div", {}, h("h3", { class: "sec" }, "Versions"), kv([["BetterT3", VERSION], ["T3 Code", v.t3], ["Electron", v.electron], ["Node", v.node], ["Platform", v.platform]])),
          h("div", {}, h("h3", { class: "sec" }, "Hook layers"), kv([["Main process", L.main ? "hooked" : "not hooked"], ["Backend server", L.server ? "hooked" : "armed (hooks on next backend start)"], ["Renderer", L.renderer ? `${L.renderer} window${L.renderer === 1 ? "" : "s"} hooked` : "none"]])),
          h("div", {}, h("h3", { class: "sec" }, "Locations"), kv([["Install", P.root], ["Mods", P.mods], ["Themes", P.themes], ["Custom CSS", P.customCss], ["State", P.state], ["Log", P.log]])),
          h("div", { class: "rowbtns" }, h("button", { class: "btn", onclick: () => openExternal(REPO) }, "GitHub"), h("button", { class: "btn", onclick: () => openPath("root") }, "Open install folder"), h("button", { class: "btn", onclick: () => openPath("log") }, "Open log"))));
      },
    },
  };

  // ---- native section inside T3's Settings ---------------------------------------------------------
  const SETTINGS_NAV = 'nav[aria-label="Settings sections"]';
  const CONTENT = '[aria-label="Settings content"]';
  const navButtons = () => [...document.querySelectorAll(`${SETTINGS_NAV} button`)];
  const navButton = (label) => navButtons().find((b) => b.textContent.trim() === label);
  const section = { item: null, pane: null, paneHost: null, crumb: null, crumbText: "", active: false, hash: "" };
  const setActive = (btn, on) => { if (!btn) return; if (on === btn.hasAttribute("data-active")) return; if (on) { btn.setAttribute("data-active", "true"); btn.setAttribute("aria-current", "page"); } else { btn.removeAttribute("data-active"); btn.removeAttribute("aria-current"); } };
  const setCrumb = () => {
    if (!section.active) return;
    const last = document.querySelector(`${CONTENT} header ol li:last-child`); if (!last || last.textContent === "BetterT3") return;
    if (!section.crumb) section.crumbText = last.textContent;
    section.crumb = last; last.textContent = "BetterT3";
  };
  const deactivate = () => {
    if (!section.active) return;
    section.active = false;
    setActive(section.item?.querySelector("button"), false);          // T3's section owns the active state now
    section.item?.querySelector("button")?.blur();                   // and don't keep T3's focus styling on us
    section.paneHost?.remove(); section.paneHost = section.pane = section.paneHolder = null;
    { const c = document.querySelector(CONTENT); if (c?.dataset.bettert3Pos) { c.style.position = ""; delete c.dataset.bettert3Pos; } }
    if (section.crumb?.isConnected && section.crumb.textContent === "BetterT3") section.crumb.textContent = section.crumbText; section.crumb = null;
    if (open) { open = false; host.style.display = "none"; }
  };
  const activate = () => {
    const content = document.querySelector(CONTENT); if (!content) return false;
    section.active = true; section.hash = location.hash; open = true;
    if (getComputedStyle(content).position === "static") { content.dataset.bettert3Pos = "1"; content.style.position = "relative"; }
    navButtons().forEach((b) => setActive(b, b.closest("[data-bettert3-item]") != null));
    // Overlay on top of T3's content area. T3's own pane keeps rendering underneath, untouched: no layout
    // changes for T3's code to react to. Header is h-12 (3rem); the overlay starts below it.
    if (!section.paneHost?.isConnected) {
      const host_ = document.createElement("div"); host_.id = "bettert3-settings-section";
      host_.style.cssText = "position:absolute;left:0;right:0;top:3rem;bottom:0;z-index:5;display:flex;flex-direction:column;background:var(--background,Canvas);color:var(--foreground,CanvasText)";
      content.appendChild(host_);
      section.paneHost = host_;
      section.pane = host_.attachShadow({ mode: "open" });
      append(section.pane, h("style", { html: css + `\n:host{position:static;inset:auto;z-index:auto;font:13px/1.5 var(--font-sans,-apple-system,BlinkMacSystemFont,"Inter",Segoe UI,system-ui,sans-serif);color:var(--foreground,CanvasText);display:flex;flex-direction:column;flex:1;min-height:0}\n.pane.in-settings{--bg:var(--popover,var(--card,Canvas));--fg:var(--popover-foreground,var(--foreground,CanvasText));--line:var(--border,color-mix(in srgb,CanvasText 13%,transparent));--soft:var(--muted,color-mix(in srgb,CanvasText 7%,transparent));--soft-fg:var(--muted-foreground,color-mix(in srgb,CanvasText 58%,transparent));--acc:var(--accent,#8b5cf6);--acc-fg:var(--accent-foreground,#fff);--acc-soft:color-mix(in srgb,var(--accent) 14%,transparent);--r:var(--radius,12px);--mono:var(--font-mono,ui-monospace,Menlo,Consolas,monospace);flex:1;min-height:0;display:flex;flex-direction:column;overflow:auto;padding:22px 20px 28px}\n.pane.in-settings .main{max-width:760px;width:100%;margin:0 auto}\n.pane.in-settings .head{padding:0 0 12px;border-bottom:0;flex-wrap:wrap}\n.pane.in-settings .head h1{font-size:16px}\n.pane.in-settings .body{padding:0;overflow:visible}
.tabs{display:flex;gap:4px;flex-wrap:wrap;margin:0 0 14px;padding-bottom:10px;border-bottom:1px solid var(--line)}
.tabs button{display:inline-flex;align-items:center;gap:6px;border:0;background:none;color:var(--soft-fg);font:inherit;font-size:12.5px;font-weight:500;padding:5px 10px;border-radius:7px;cursor:pointer}
.tabs button:hover{background:var(--soft);color:var(--fg)}
.tabs button.on{background:var(--acc-soft);color:var(--fg);font-weight:600}
.tabs .cnt{font-size:10.5px;font-weight:600;padding:0 6px;border-radius:999px;background:var(--soft);color:var(--soft-fg)}
.tabs button.on .cnt{background:var(--acc);color:var(--acc-fg)}` }), (section.paneHolder = h("div", { style: { display: "flex", flexDirection: "column", flex: "1", minHeight: "0" } })));
    }
    setCrumb();
    renderModal();
    return true;
  };
  const ensureSection = () => {
    const about = navButton("About");
    if (!about) { deactivate(); section.item = null; return; }   // settings closed: leave T3's nav alone
    const stray = document.querySelector("[data-bettert3-item]");
    if (stray && stray !== section.item) {
      // Another GUI instance (re-injection) created it, or we lost track: adopt it, never duplicate or fight.
      section.item = stray; section.item.querySelector("button")?.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (!activate()) toggle(); });
    }
    if (section.item?.isConnected) { if (section.active) setActive(section.item.querySelector("button"), true); return; }
    const li = about.closest("li"); if (!li) return;
    const li2 = li.cloneNode(true); li2.setAttribute("data-bettert3-item", "");
    const btn = li2.querySelector("button"); setActive(btn, false); btn.removeAttribute("id");
    const svgEl = btn.querySelector("svg"); if (svgEl) { const d = document.createElement("div"); d.innerHTML = ICON.mods; svgEl.replaceWith(d.firstElementChild); }
    const labelEl = [...btn.querySelectorAll("span")].pop(); if (labelEl) labelEl.textContent = "BetterT3";
    btn.addEventListener("mousedown", (e) => e.preventDefault());     // never take focus from T3's own controls
    btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (!activate()) toggle(); });
    li.insertAdjacentElement("afterend", li2);
    section.item = li2;
  };
  const watchSettings = () => {
    let queued = false;
    const run = () => { queued = false; if (!document.body) return;
      // the user navigated to another section (hash changed) → hand Settings back to T3
      if (section.active && location.hash !== section.hash) deactivate();
      ensureSection();
      if (section.active) {
        // T3 re-rendered the Settings dialog: re-assert our item, breadcrumb and pane.
        setActive(section.item?.querySelector("button"), true);
        const c = document.querySelector(CONTENT);
        if (c && !section.paneHost?.isConnected) activate();
        setCrumb();
      }
    };
    const obs = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(run); });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-active"] });
    // A click on any other section (even the one we're overlaying) hands Settings back to T3.
    const onClick = (e) => { const b = e.target.closest?.(`${SETTINGS_NAV} button`); if (b && !b.closest("[data-bettert3-item]") && section.active) deactivate(); };
    window.addEventListener("click", onClick, true);
    window.addEventListener("hashchange", run, true);
    off.push(() => { obs.disconnect(); window.removeEventListener("hashchange", run, true); window.removeEventListener("click", onClick, true); });
  };

  // ---- lifecycle ----------------------------------------------------------------------------------
  const close = () => { if (section.active) { deactivate(); return; } open = false; renderModal(); };
  /** Open BetterT3 inside T3's Settings (falls back to the dialog if the Settings dialog can't be found). */
  const open_ = async () => {
    build(); await refresh();
    if (!/#\/settings\//.test(location.hash)) location.hash = "#/settings/about";
    for (let i = 0; i < 40 && !navButton("About"); i++) await new Promise((r) => setTimeout(r, 50));
    ensureSection();
    if (section.item && activate()) return;
    open = true; renderModal();
  };
  const toggle = () => (open ? close() : open_());
  watchSettings();
  const onKey = (e) => { if (!open) return; if (e.key === "Escape" && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.stopPropagation(); e.preventDefault(); close(); } };
  window.addEventListener("keydown", onKey, true);
  off.push(() => window.removeEventListener("keydown", onKey, true));
  if (has("on")) off.push(
    BetterT3.on("changed", debounce(() => { if (open && page !== "css") refresh().then(renderModal); }, 250)),
    BetterT3.on("changed", debounce(() => { const r = inv?.restart; const mark = document.querySelector("[data-bettert3-mark]"); if (mark) { if (r?.needed) mark.dataset.restart = "1"; else delete mark.dataset.restart; } }, 250)),
    BetterT3.on("log", debounce(() => { if (open && page === "console" && els.logs) renderLogs(els.logs); }, 400)));
  const timer = setInterval(() => { if (open && page === "console" && els.logs) renderLogs(els.logs); }, 2500);
  /** Mods can add a page to Settings → BetterT3. */
  BetterT3.registerPage = (p) => { if (!p || !p.id || typeof p.mount !== "function") return; const i = extraPages.findIndex((x) => x.id === p.id); if (i >= 0) extraPages[i] = p; else extraPages.push(p); if (open) renderModal(); };
  BetterT3.BT = { h, refresh: () => refresh().then(renderModal) };
  BetterT3._ui = { open: open_, close, toggle, page: (p) => { page = p; return open_(); }, dispose() { clearInterval(timer); deactivate(); for (const u of off) u(); host?.remove(); host = root = null; delete BetterT3._ui; } };
})(window.BetterT3);
