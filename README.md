# BetterT3 — an injection layer for T3 Code

A BetterDiscord-style mod layer for [T3 Code](https://github.com/pingdotgg/t3code): inject into the renderer,
main process and backend server, then write small mods against a stable API — without maintaining a fork.
Your T3 install is never modified.

## How it works
```
better-t3 run ──▶ app/<version>/AppRun            patched *copy* of T3 Code (your install is untouched)
                     │ resources/app.asar: one prepended line → require("host/main.cjs")
                     ▼
              ┌── Electron main process ── host/main.cjs
              │      ├─ webContents.executeJavaScript ─▶ renderer (t3code://app) ◀── loader.js + mods/*/renderer.js
              │      └─ --require host/server.cjs ─────▶ backend server (threads, tools, agents)
              └── mods/<id>/host.cjs run inside the main process; renderer mods call them via ctx.main(...)
```
Three injection layers, all **on by default**:

| layer | how | opt-out |
|---|---|---|
| **Main process** | `host/patch.mjs` builds a copy of the app under `app/<fingerprint>/` (binary + AppRun copied, everything else symlinked, `app.asar` repacked with a single `require` line prepended to `main.cjs`). Your install is never written to; the copy rebuilds automatically after a T3 update. | `better-t3 config main off` → falls back to the **CDP mode** below |
| **Renderer** | From main: loader injected into the page's main world. In CDP mode: `--remote-debugging-port` + `host/daemon.mjs` attaches from outside (no patched copy, main layer unavailable). | `injectRenderer: false` in `host/config.json` |
| **Server** | The main hook adds `--require host/server.cjs` to the backend's spawn args only — never to agent runtimes or terminals. | `injectServer: false` in `host/config.json` |

Why the copy: in packaged-app mode Electron refuses `NODE_OPTIONS=--require` and has `--inspect` fuse-disabled,
so the main process is only reachable from inside the app bundle. T3's asar-integrity fuses are off, which
makes a one-line, fully reversible patch possible without root.

**CDP mode** (`config main off`): stock T3 is launched with `--remote-debugging-port`, `host/daemon.mjs`
attaches from outside and injects the same loader/mods. Nothing patched at all; no main/server layers.

## Layout
```
bin/bettert3          CLI: run | install | uninstall | status | stop | daemon | log | new
host/main.cjs       main-process hook (loaded from the patched copy)
host/patch.mjs      builds app/<fingerprint>/ — the patched copy of T3
host/server.cjs     backend-server hook
host/daemon.mjs     CDP-mode host: attach, inject, hot reload, RPC
host/loader.js      in-page API: window.T3Mods
host/server.cjs     server-process hook (for the service route)
mods/<id>/
  mod.json          { id, name, description }
  renderer.js       in-page: T3Mods.register({ id, name, description, start(ctx) { … return { stop() {} } } })
  host.cjs          optional: module.exports = { methods: { … } }   (daemon side)
logs/host.log       everything the host and mods log
state.json          disabled mod ids
```

## Mod API (`ctx` in `start(ctx)`)
| member | what |
|---|---|
| `injectCSS(css)` | add a `<style>`; removed on unload |
| `patch(target, key, orig => replacement)` | wrap or replace any property (e.g. `window.fetch`); restored on unload |
| `waitFor(selector)`, `observe(selector, cb)` | DOM helpers that survive React re-renders |
| `fiber(el)`, `walkFibers(f, cb)`, `component(el, nameMatch)` | React fiber access for component-level patching |
| `storage.get/set/remove(key)` | namespaced localStorage |
| `main(modId, method, ...args)` | RPC to a `host.cjs` method (Promise) |
| `toast(text)`, `log(...)`, `onUnload(fn)` | UI, logging, lifecycle |

Edits to a `renderer.js` hot-reload within about a second. `bettert3 new <id>` scaffolds a mod.

## Use
```
git clone https://github.com/jamji/bettert3 ~/.better-t3
~/.better-t3/bin/better-t3 run        # start T3 with BetterT3 (builds the patched copy on first run, ~1 s)
~/.better-t3/bin/better-t3 install    # make the GUI launcher do the above (edits only your *user* .desktop entry)
~/.better-t3/bin/better-t3 status | log
~/.better-t3 config main off          # CDP mode (no patched copy);  on  to go back
~/.better-t3/bin/better-t3 uninstall  # back to vanilla
```
Tested on Linux (Arch, t3code-bin 0.1.15, Electron 44). macOS/Windows: the injection approach is the
same; `patch.mjs` paths and the launcher need porting.

## Security note
In CDP mode the debugging port is a full control channel to the app for any local process (it binds
to 127.0.0.1 only). In either mode mods run with your privileges in the page, the main process, the
server and the daemon: only install ones you've read. BetterT3 is not affiliated with T3 Code; a T3
update can change the bundle layout, in which case `patch.mjs` fails loudly and `run` falls back to CDP
mode instead of launching something broken.
