#!/usr/bin/env node
// Shim: T3 launches `pi --mode rpc …`; this launches omp with the same args and translates the wire
// protocol just enough for T3's pi driver:
//   • answers pi's `get_commands` from omp's `available_commands_update` event (omp has no such command)
//   • drops omp-only events T3 never saw from pi (`ready`, `extension_ui_request`)
// Everything else passes through untouched, line by line.
const { spawn } = require("node:child_process");
const readline = require("node:readline");
const [ompBin = "omp", ...args] = process.argv.slice(2);
const child = spawn(ompBin, args, { stdio: ["pipe", "pipe", "pipe"], env: process.env });
child.stderr.pipe(process.stderr);
child.on("exit", (c, s) => (s ? process.kill(process.pid, s) : process.exit(c ?? 0)));
let commands = null; const pendingCommands = [];
const answerCommands = (id) => pass(JSON.stringify({ id, type: "response", command: "get_commands", success: true, data: { commands: commands || [] } }));
const pass = (line) => process.stdout.write(line + "\n");
readline.createInterface({ input: child.stdout }).on("line", (line) => {
  let msg; try { msg = JSON.parse(line); } catch { return pass(line); }
  if (msg.type === "available_commands_update") { commands = msg.commands || []; while (pendingCommands.length) answerCommands(pendingCommands.shift()); return; }
  if (msg.type === "ready" || msg.type === "extension_ui_request") return;
  pass(line);
});
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  let msg; try { msg = JSON.parse(line); } catch { return child.stdin.write(line + "\n"); }
  if (msg.type === "get_commands") {
    // omp announces its commands asynchronously; answer once we have them (or after a short wait).
    if (commands) return answerCommands(msg.id);
    pendingCommands.push(msg.id); setTimeout(() => { const i = pendingCommands.indexOf(msg.id); if (i >= 0) { pendingCommands.splice(i, 1); answerCommands(msg.id); } }, 3000);
    return;
  }
  child.stdin.write(line + "\n");
});
process.stdin.on("end", () => child.stdin.end());
