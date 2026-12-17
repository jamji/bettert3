#!/usr/bin/env node
// Builds a standalone preview of the BetterT3 GUI (loader + gui + real mods, mocked host) so the
// UI can be designed without restarting T3. Usage: node scripts/gui-preview.mjs [--dark] [--page mods|themes|css|console|about] [--out file]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
const dark = args.includes("--dark"), page = flag("--page") || "mods", out = flag("--out") || `/tmp/bettert3-preview${dark ? "-dark" : ""}.html`;
const VERSION = fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim();
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const mods = fs.readdirSync(path.join(ROOT, "mods")).filter((d) => { try { return fs.statSync(path.join(ROOT, "mods", d)).isDirectory() && fs.existsSync(path.join(ROOT, "mods", d, "renderer.js")); } catch { return false; } });
const modSrc = Object.fromEntries(mods.map((id) => [id, read(`mods/${id}/renderer.js`)]));
const modJson = Object.fromEntries(mods.map((id) => [id, read(`mods/${id}/mod.json`)]));
const themeFiles = (() => { try { return fs.readdirSync(path.join(ROOT, "themes")).filter((f) => f.endsWith(".css")).map((f) => [f.replace(/\.css$/, ""), read(`themes/${f}`)]); } catch { return []; } })();
const html = `<!doctype html><html class="${dark ? "dark" : ""}"><head><meta charset="utf-8"><title>BetterT3 GUI preview</title><style>
:root{--background:#fff;--foreground:#09090b;--card:#fff;--card-foreground:#09090b;--popover:#fff;--popover-foreground:#09090b;--primary:#18181b;--primary-foreground:#fafafa;--secondary:#f4f4f5;--muted:#f4f4f5;--muted-foreground:#71717a;--accent:#18181b;--accent-foreground:#fafafa;--destructive:#ef4444;--border:#e4e4e7;--input:#e4e4e7;--ring:#a1a1aa;--radius:12px;--font-sans:-apple-system,BlinkMacSystemFont,"Inter",Segoe UI,system-ui,sans-serif;--font-mono:ui-monospace,Menlo,Consolas,monospace}
.dark{--background:#09090b;--foreground:#fafafa;--card:#09090b;--card-foreground:#fafafa;--popover:#09090b;--popover-foreground:#fafafa;--primary:#fafafa;--primary-foreground:#18181b;--secondary:#27272a;--muted:#27272a;--muted-foreground:#a1a1aa;--accent:#27272a;--accent-foreground:#fafafa;--border:#27272a;--input:#27272a;--ring:#a1a1aa}
html,body{height:100%;margin:0}body{background:var(--background);color:var(--foreground);font:14px/1.5 var(--font-sans)}
.mock{padding:24px;max-width:640px}.mock h1{font-size:20px;margin:0 0 8px}.mock p{color:var(--muted-foreground)}
</style></head><body>
<div class="mock"><h1>T3 Code — mock page</h1><p>This stands in for the app so the overlay can be judged against real content. The BetterT3 badge is bottom-right; the GUI opens below.</p></div>
<script>
  // ---- mocked host (what main.cjs would do) ----
  const VERSION = ${JSON.stringify(VERSION)};
  const MOD_SRC = ${JSON.stringify(modSrc)}, MOD_JSON = ${JSON.stringify(modJson)};
  const state = { disabled: [], themes: ${JSON.stringify(Object.fromEntries(themeFiles.map(([id, css]) => [id, css])))}, enabledThemes: [], customCss: "" };
  const hostLog = ["2026-12-17T18:53:37.400Z [main] main hook loaded  pid=135434  bettert3=${VERSION}  electron=44.10.1", "2026-12-17T18:53:37.569Z [main] backend spawn hooked", "2026-12-17T18:53:37.955Z [main] renderer injected", "2026-12-17T18:53:38.419Z [main] [renderer] started accent-override", "2026-12-17T18:54:02.101Z [main] [renderer] mod error (sample) stack: Error: sample\\n    at x (y.js:1:1)"];
  const core = {
    inventory: () => ({ mods: Object.keys(MOD_SRC).map((id) => { const m = JSON.parse(MOD_JSON[id] || "{}"); return { id, name: m.name || id, description: m.description || "", version: m.version || "", author: m.author || "", icon: m.icon || "", renderer: true, host: id === "host-tools", server: false, enabled: !state.disabled.includes(id) }; }),
      themes: Object.keys(state.themes).map((id) => { const css = state.themes[id]; const g = (k) => (css.match(new RegExp("@" + k + "[ \\\\t]+([^\\\\n*)]+)")) || [])[1]?.trim(); return { id, name: g("name") || id, author: g("author") || "", version: g("version") || "", description: g("description") || "", enabled: state.enabledThemes.includes(id), size: css.length }; }),
      version: VERSION, paths: { root: "/home/you/.better-t3", mods: "/home/you/.better-t3/mods", themes: "/home/you/.better-t3/themes", customCss: "/home/you/.better-t3/custom.css", state: "/home/you/.better-t3/state.json", log: "/home/you/.better-t3/logs/host.log" },
      versions: { bettert3: VERSION, t3: "0.1.15", electron: "44.10.1", node: "22.11.0", platform: "linux x64" }, layers: { main: true, server: true, renderer: 1 } }),
    readCustomCSS: () => state.customCss, writeCustomCSS: (c) => { state.customCss = c; return c.length; },
    toggleTheme: (id, on) => { state.enabledThemes = state.enabledThemes.filter((x) => x !== id); if (on) state.enabledThemes.push(id); return on; },
    newTheme: (n) => { const id = n.toLowerCase().replace(/[^a-z0-9]+/g, "-"); state.themes[id] = "/**\\n * @name " + n + "\\n * @author you\\n * @version 0.1.0\\n * @description Fresh theme\\n */\\n"; return "/themes/" + id + ".css"; },
    tailLog: (n) => hostLog.slice(-n).join("\\n"), open: () => "ok", openExternal: () => "ok",
  };
  const runMod = (id) => (new Function("BetterT3", MOD_SRC[id]))(window.BetterT3);
  const applyCosmetics = () => { for (const id of Object.keys(state.themes)) window.BetterT3.applyTheme(id, state.enabledThemes.includes(id) ? state.themes[id] : ""); window.BetterT3.setCustomCSS(state.customCss); };
  window.addEventListener("load", () => {
    for (const id of Object.keys(MOD_SRC)) if (!state.disabled.includes(id)) runMod(id);
    (new Function("BetterT3", document.getElementById("gui").textContent))(window.BetterT3);
    applyCosmetics();
    setInterval(() => { for (const m of window.BetterT3._drain()) {
      if (m.type === "log") hostLog.push(new Date().toISOString() + " [main] [renderer] " + m.args.join(" "));
      else if (m.type === "toggle") { state.disabled = state.disabled.filter((x) => x !== m.id); if (!m.enabled) state.disabled.push(m.id); if (m.enabled) runMod(m.id); else window.BetterT3.unload(m.id, "host"); }
      else if (m.type === "reload") { for (const id of Object.keys(MOD_SRC)) { window.BetterT3.unload(id, "host"); if (!state.disabled.includes(id)) runMod(id); } applyCosmetics(); }
      else if (m.type === "main-call") { const v = core[m.name]?.(...m.args); window.BetterT3._resolve(m.rid, true, v ?? null); if (/toggleTheme|writeCustomCSS/.test(m.name)) applyCosmetics(); }
    } }, 150);
    window.BetterT3._ui.page(${JSON.stringify(page)});
  });
</script>
<script>${read("host/loader.js").replace("__VERSION__", VERSION)}</script>
<script type="text/plain" id="gui">${read("host/gui.js").replace(/<\/script>/g, "<\\/script>")}</script>
</body></html>`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(out);
