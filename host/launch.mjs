#!/usr/bin/env node
// Cross-platform launcher. Main-injection mode (default): start the patched copy.
// CDP mode (config main off): start the daemon, then stock T3 with --remote-debugging-port.
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "host", "config.json"), "utf8"));
const args = process.argv.slice(2);
const { locateT3 } = await import(pathToFileURL(path.join(ROOT, "host", "patch.mjs")).href);
let exe = null;
if (cfg.mainInjection !== false) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "host", "patch.mjs"), "--print-exe"], { encoding: "utf8" });
  if (r.status === 0 && r.stdout.trim() && fs.existsSync(r.stdout.trim())) exe = r.stdout.trim();
  else console.error("[BetterT3] could not build the patched app, falling back to CDP mode\n" + r.stderr);
}
if (exe) { spawn(exe, args, { stdio: "ignore", detached: true }).unref(); process.exit(0); }
const port = cfg.cdpPort || 9333;
spawn(process.execPath, [path.join(ROOT, "host", "daemon.mjs")], { detached: true, stdio: "ignore" }).unref();
const { exe: stock } = locateT3();
spawn(stock, [`--remote-debugging-port=${port}`, ...args], { stdio: "ignore", detached: true }).unref();
