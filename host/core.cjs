// BetterT3 — core host methods. Shared by main.cjs (inside T3's main process) and daemon.mjs
// (CDP). The renderer GUI calls these through BetterT3.core(name, ...args); mods' own host
// methods are separate (mods/<id>/host.cjs). Everything here is plain Node, no Electron.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
  const os = require("node:os");

const readJSON = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };

/** Theme metadata: BD-style `/** @name X\n @author Y *​/` header or `//META { "name": ... }`. */
const parseThemeMeta = (css) => {
  const out = {};
  const json = css.match(/\/\/\s*META\s*(\{[\s\S]*?\})\s*(?:\n|$)/);
  if (json) { try { Object.assign(out, JSON.parse(json[1])); } catch {} }
  const head = css.slice(0, 1500);
  for (const [, k, v] of head.matchAll(/@([a-zA-Z-]+)[ \t]+([^\n*]+)/g)) out[k.toLowerCase()] = v.trim();
  return { name: out.name, author: out.author, version: out.version, description: out.description || out.desc };
};

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "theme";

/**
 * @param {object} o
 * @param {string} o.root             BetterT3 install root
 * @param {(p:string)=>any} [o.openPath]      open a file/folder with the OS default handler
 * @param {(u:string)=>any} [o.openExternal]  open a URL in the browser
 * @param {()=>object} [o.info]               extra runtime info for inventory() (versions, layers)
 */
const createCore = ({ root, openPath, openExternal, info }) => {
  const ROOT = path.resolve(root);
  const MODS_DIR = path.join(ROOT, "mods"), THEMES_DIR = path.join(ROOT, "themes");
  const CUSTOM_CSS = path.join(ROOT, "custom.css"), STATE_FILE = path.join(ROOT, "state.json"), LOG_FILE = path.join(ROOT, "logs", "host.log");
  const version = () => { try { return fs.readFileSync(path.join(ROOT, "VERSION"), "utf8").trim(); } catch { return "dev"; } };
  const exists = (f) => { try { return fs.existsSync(f); } catch { return false; } };
  const readState = () => { const s = readJSON(STATE_FILE, {}); return { ...s, disabled: Array.isArray(s.disabled) ? s.disabled : [], enabled: Array.isArray(s.enabled) ? s.enabled : [], themes: Array.isArray(s.themes) ? s.themes : [] }; };
  const writeState = (s) => { try { fs.mkdirSync(ROOT, { recursive: true }); const tmp = STATE_FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify({ ...s, disabled: [...new Set(s.disabled)], themes: [...new Set(s.themes)] }, null, 2)); fs.renameSync(tmp, STATE_FILE); } catch {} return s; };
  // Mods are on unless disabled. A mod.json with "enabledByDefault": false is opt-in: it must be in state.enabled.
  const isOptIn = (id) => modMeta(id).enabledByDefault === false;
  const isEnabled = (id) => { const s = readState(); if (s.disabled.includes(id)) return false; return isOptIn(id) ? s.enabled.includes(id) : true; };
  const setEnabled = (id, enabled) => { const s = readState(); s.disabled = s.disabled.filter((x) => x !== id); s.enabled = s.enabled.filter((x) => x !== id); if (!enabled) s.disabled.push(id); else if (isOptIn(id)) s.enabled.push(id); return writeState(s); };

  // ---- mods -----------------------------------------------------------------------------------------
  const modMeta = (id) => readJSON(path.join(MODS_DIR, id, "mod.json"), {}) || {};
  const modIds = () => { try { return fs.readdirSync(MODS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => d.name).sort(); } catch { return []; } };
  const inventory = () => ({
    mods: modIds().map((id) => { const m = modMeta(id); return { id, name: m.name || id, description: m.description || "", version: m.version || "", author: m.author || "", icon: m.icon || "", tags: Array.isArray(m.tags) ? m.tags : [], renderer: exists(path.join(MODS_DIR, id, "renderer.js")), host: exists(path.join(MODS_DIR, id, "host.cjs")), server: exists(path.join(MODS_DIR, id, "server.cjs")), enabled: isEnabled(id) }; }),
    themes: themes(),
    restart: restartState(),
    customCss: { enabled: readState().customCss !== false, size: exists(CUSTOM_CSS) ? fs.statSync(CUSTOM_CSS).size : 0 },
    version: version(),
    paths: { root: ROOT, mods: MODS_DIR, themes: THEMES_DIR, customCss: CUSTOM_CSS, log: LOG_FILE, state: STATE_FILE },
    ...(info ? info() : {}),
  });

  // ---- themes ---------------------------------------------------------------------------------------
  const themeIds = () => { try { return fs.readdirSync(THEMES_DIR).filter((f) => f.endsWith(".css")).sort(); } catch { return []; } };
  const readTheme = (id) => { const f = path.join(THEMES_DIR, `${slug(id)}.css`); return exists(f) ? fs.readFileSync(f, "utf8") : ""; };
  const themes = () => { const on = readState().themes; return themeIds().map((f) => { const id = f.replace(/\.css$/, ""); const css = readTheme(id); const meta = parseThemeMeta(css); return { id, name: meta.name || id, author: meta.author || "", version: meta.version || "", description: meta.description || "", enabled: on.includes(id), size: css.length }; }); };
  const writeTheme = (id, css) => { fs.mkdirSync(THEMES_DIR, { recursive: true }); const f = path.join(THEMES_DIR, `${slug(id)}.css`); fs.writeFileSync(f, css); return f; };
  const toggleTheme = (id, enabled) => { id = slug(id); const s = readState(); s.themes = s.themes.filter((x) => x !== id); if (enabled) s.themes.push(id); writeState(s); return enabled; };
  const newTheme = (name) => { const id = slug(name); return writeTheme(id, `/**\n * @name ${name}\n * @author you\n * @version 0.1.0\n * @description Describe the look here\n */\n\n/* T3 uses shadcn-style variables. A few useful ones: */\n:root, html.dark {\n  /* --accent: #ff2ec4; */\n  /* --radius: 14px; */\n}\n\n/* Scope to the sidebar */\n/* [data-sidebar] { background: ... } */\n`); };
  /** Enabled cosmetics as [{id, css}] + customCss string. */
  const enabledCosmetics = () => ({ themes: readState().themes.map((id) => ({ id, css: readTheme(id) })).filter((t) => t.css), customCss: readState().customCss !== false && exists(CUSTOM_CSS) ? fs.readFileSync(CUSTOM_CSS, "utf8") : "" });

  // ---- custom css -----------------------------------------------------------------------------------
  const readCustomCSS = () => exists(CUSTOM_CSS) ? fs.readFileSync(CUSTOM_CSS, "utf8") : "";
  const writeCustomCSS = (css) => { fs.writeFileSync(CUSTOM_CSS, String(css ?? "")); return fs.statSync(CUSTOM_CSS).size; };

  // ---- misc -----------------------------------------------------------------------------------------
  const tailLog = (n = 200) => { try { return fs.readFileSync(LOG_FILE, "utf8").split("\n").filter(Boolean).slice(-n).join("\n"); } catch { return ""; } };
  const target = (which) => ({ mods: MODS_DIR, themes: THEMES_DIR, root: ROOT, log: LOG_FILE, "custom-css": CUSTOM_CSS, state: STATE_FILE, "theme": which.startsWith("theme:") ? path.join(THEMES_DIR, `${slug(which.slice(6))}.css`) : null })[which.startsWith("theme:") ? "theme" : which];
  const open = (which) => { const t = target(which); if (!t) throw new Error(`unknown path ${which}`); if (which === "themes") fs.mkdirSync(THEMES_DIR, { recursive: true }); return openPath ? openPath(t) : t; };

  // Things that only take effect after T3 restarts: host files edited since this process started,
  // server-side mods (mods/*/server.cjs) added/edited since then, and the omp-agent toggle.
  const processStart = () => Date.now() - process.uptime() * 1000;
  const restartState = () => {
    const t0 = processStart(), reasons = [];
    const newer = (f) => { try { return fs.statSync(f).mtimeMs > t0; } catch { return false; } };
    for (const f of ["main.cjs", "server.cjs", "core.cjs"]) if (newer(path.join(ROOT, "host", f))) reasons.push(`host/${f} changed`);
    for (const id of modIds()) if (newer(path.join(MODS_DIR, id, "server.cjs"))) reasons.push(`server side of mod '${id}'`);
    const t3settings = process.env.T3_SETTINGS_JSON || path.join(process.env.T3CODE_HOME || path.join(os.homedir(), ".t3"), "userdata", "settings.json");
    if (newer(t3settings)) reasons.push("T3 provider settings changed (agents)");
    return { needed: reasons.length > 0, reasons };
  };
  return { ROOT, MODS_DIR, THEMES_DIR, CUSTOM_CSS, STATE_FILE, LOG_FILE, version, restartState, readState, writeState, isEnabled, setEnabled, modMeta, inventory, themes, readTheme, writeTheme, toggleTheme, newTheme, enabledCosmetics, readCustomCSS, writeCustomCSS, tailLog, open,
    openExternal: (u) => openExternal ? openExternal(u) : u };
};

module.exports = { createCore, parseThemeMeta };
