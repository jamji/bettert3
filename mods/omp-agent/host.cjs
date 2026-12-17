const fs = require("node:fs"); const path = require("node:path"); const cp = require("node:child_process");
const FLAG = path.resolve(__dirname, "..", "..", "omp-agent.json");
module.exports = { methods: {
  get: () => { try { return JSON.parse(fs.readFileSync(FLAG, "utf8")); } catch { return { enabled: false }; } },
  set: (enabled) => { fs.writeFileSync(FLAG, JSON.stringify({ enabled: !!enabled }, null, 2)); return { enabled: !!enabled }; },
  ompVersion: () => new Promise((r) => cp.execFile(process.env.OMP_BIN || "omp", ["--version"], { timeout: 8000 }, (e, out) => r(e ? { ok: false, error: String(e.message).split("\n")[0] } : { ok: true, version: String(out).trim() }))),
} };
