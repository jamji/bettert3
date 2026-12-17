<div align="center">

<img src="assets/icon.svg" width="112" alt="BetterT3">

# BetterT3

**Mods for [T3 Code](https://github.com/pingdotgg/t3code).** Inject into the renderer, the main process and the backend — then write small mods against one stable API. No fork to maintain. Your install stays untouched.

[![Release](https://img.shields.io/github/v/release/jamji/bettert3?style=flat-square&color=a78bfa)](https://github.com/jamji/bettert3/releases)
[![License](https://img.shields.io/badge/license-MIT-a78bfa?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/Linux-tested-a78bfa?style=flat-square&labelColor=1b1726)](https://github.com/jamji/bettert3/releases)
[![Platform](https://img.shields.io/badge/macOS%20·%20Windows-untested-5b5470?style=flat-square&labelColor=1b1726)](#platforms)

</div>

---

## Install

**Linux / macOS** — paste in a terminal:

```sh
curl -L https://github.com/jamji/bettert3/releases/latest/download/install.sh | sh
```

**Windows** — paste in PowerShell:

```powershell
irm https://github.com/jamji/bettert3/releases/latest/download/install.ps1 | iex
```

That puts **BetterT3** in your app launcher. It's the patcher — click it once, enter your password, done. From then on **just open T3 Code** and mods are there. (`curl … | sh` alone already makes the T3 Code icon start with mods; the BetterT3 patcher additionally patches T3's own install.)

Re-run the same command to update. To go back to vanilla: `better-t3 uninstall`.

> Needs [Node.js 22+](https://nodejs.org) and, of course, T3 Code. Downloads are SHA256-verified before anything is installed.

---

## What you get

```
BetterT3 launcher ──▶ patched copy of T3 (built in ~1 s, your install untouched)
                        │
             ┌──────────┴───────────┐
          renderer ◀────────── main process ──────────▶ backend server
          the whole UI        window, IPC, spawn       threads, tools, agents
                        │
                   your mods ── tiny files, hot-reloaded
```

| layer | you can | off switch |
|---|---|---|
| **Renderer** | restyle anything, patch components, hook network, add UI | `injectRenderer` |
| **Main process** | window/IPC, spawn behaviour, anything Node can do | `config main off` |
| **Server** | tool & thread behaviour, feature flags | `injectServer` |

All three are **on by default**. With main off, BetterT3 switches to *CDP mode*: stock T3, nothing patched, renderer only.

The sidebar title reads **`🧩 Better T3 Code`** — proof at a glance that T3 is modded. Click **Better** (or press `Alt+Shift+B`) to open the BetterT3 settings panel.

## Add an agent: omp

T3's Pi provider supports multiple instances, and omp ([oh-my-pi](https://omp.sh)) is a pi fork that speaks pi's RPC.
Settings → BetterT3 → **Agents → Add omp as an agent** adds a second Pi instance named **OMP** whose binary path is a
small BetterT3 shim that runs omp. It then shows up in T3's own Providers list and agent picker, next to Pi. Nothing in
T3 is patched; the "replace pi" toggle from earlier releases is gone.

## Write a mod

```sh
better-t3 new my-mod
```

```js
// ~/.better-t3/mods/my-mod/renderer.js — saves, reloads within a second
BetterT3.register({
  id: "my-mod",
  name: "My mod",
  description: "Does a thing",
  start(ctx) {
    ctx.injectCSS("button.primary { border-radius: 999px }");
    ctx.patch(window, "fetch", (orig) => async (...a) => { console.log(a[0]); return orig(...a); });
    const el = await ctx.waitFor("nav");           // DOM helpers that survive React
    ctx.toast("hello from my-mod");
    return { stop() {} };
  },
});
```

`ctx` gives you `injectCSS`, `patch`, `waitFor`/`observe`, React fiber access (`fiber`, `walkFibers`, `component`), `storage`, `toast`, `log`, and `main(id, method, …)` to call a `host.cjs` / `server.cjs` sibling that runs outside the page. Everything a mod registers is undone when it unloads.

Three example mods ship in `mods/`: `accent-override`, `graphql-inspector`, `host-tools`.

## Settings GUI

Click **Better** in the title (or press **Alt+Shift+B**): T3's own Settings open with a native **BetterT3** section in the sidebar — mods, CSS themes, custom CSS, console and about, inside the app's real settings UI.

| Page | What it does |
|---|---|
| **Mods** | Every mod with icon, version, author and hook layers. Toggle on/off live; expand a card for its settings and a Restart button |
| **Themes** | `.css` files in `~/.better-t3/themes` with BD-style `@name/@author/@version` headers. Toggle live, create from a template |
| **Custom CSS** | Editor that applies while you type, saved to `custom.css` |
| **Console** | Mod + app logs from the window, merged with `host.log` |
| **About** | Versions, hook-layer status, paths |

Mods declare settings and get controls for free:

```js
BetterT3.register({
  id: "my-mod", name: "My mod", version: "1.0.0", author: "you",
  settings: [{ key: "color", type: "color", label: "Accent", default: "#ff2ec4" }],
  start(ctx) {
    ctx.injectCSS(`html { --accent: ${ctx.settings.color} }`);
    return { onSettingsChange: (v) => ctx.log("now", v.color) }; // or omit: the mod restarts instead
  },
});
```

Design the UI without restarting T3: `node scripts/gui-preview.mjs --dark --page themes` builds a standalone preview with a mocked host.

## CLI

```
better-t3 run                 start T3 with mods
better-t3 status | log        what's loaded / follow the log
better-t3 config main off     CDP mode (no patched copy) — 'on' to go back
better-t3 new <id>            scaffold a mod
better-t3 rebuild             rebuild the patched copy after a T3 update (automatic anyway)
better-t3 uninstall
```

## How it works

T3 Code is an Electron app shipped as a signed-off asar. In packaged mode Electron refuses `NODE_OPTIONS=--require` and has `--inspect` disabled, so the main process can only be reached from inside the bundle. T3's asar-integrity fuses are off, so BetterT3 builds a **copy** of the app under `~/.better-t3/app/`: the executable is copied, everything else is symlinked, and `app.asar` is repacked with exactly **one prepended line** — `require("…/host/main.cjs")`. That hook injects the loader into the page (`webContents.executeJavaScript`, so CSP doesn't apply), adds `--require host/server.cjs` to the backend's spawn args only, and reloads mods when files change. The copy is fingerprinted and rebuilt automatically whenever T3 updates; if T3 ever changes its layout, the patcher fails loudly and the launcher falls back to CDP mode instead of starting something broken.

## Platforms

| | status |
|---|---|
| **Linux** | tested (Arch, `t3code-bin` 0.1.15, Electron 44). App launcher entry + desktop shortcut. |
| **macOS** | code paths in place (`~/Applications/BetterT3.app` launcher, `.app` bundle copy) — **not yet tested on a Mac**. Reports welcome. |
| **Windows** | code paths in place (PowerShell CLI, Start menu + desktop shortcuts, copy-on-no-symlink) — **not yet tested on Windows**. Reports welcome. |

If your T3 lives somewhere unusual: `BETTERT3_APPDIR=/path/to/folder-with-resources/app.asar`.

---

BetterT3 is an independent community project, not affiliated with T3 Code. Mods run with your privileges — only install ones you've read.
