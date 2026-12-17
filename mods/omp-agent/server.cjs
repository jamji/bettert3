// Server-side: when enabled, T3's pi agent is launched through omp-as-pi.cjs (→ omp) instead of pi.
const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const FLAG = path.resolve(__dirname, "..", "..", "omp-agent.json");
module.exports = {
  install() {
    const orig = cp.ChildProcess.prototype.spawn;
    cp.ChildProcess.prototype.spawn = function (options) {
      try {
        const args = Array.isArray(options.args) ? options.args : [];
        const isPiRpc = typeof options.file === "string" && /(^|[\\/])pi(\.exe|\.cmd)?$/.test(options.file) && args.includes("--mode") && args[args.indexOf("--mode") + 1] === "rpc";
        if (isPiRpc) {
          let enabled = false; try { enabled = JSON.parse(fs.readFileSync(FLAG, "utf8")).enabled === true; } catch {}
          if (enabled) {
            const shim = path.join(__dirname, "omp-as-pi.cjs");
            const ompBin = process.env.OMP_BIN || "omp";
            // ChildProcess.prototype.spawn(options): options.args[0] is the argv0 placeholder for the executable.
            // execve(file, argv): argv[0] is the program name, so keep a placeholder first, then the script.
            const rest = args.slice(1);
            options = { ...options, file: process.execPath, args: [process.execPath, shim, ompBin, ...rest] };  // process.execPath = this Node (ELECTRON_RUN_AS_NODE)
            console.error("[BetterT3] pi agent → omp via", shim);
          }
        }
      } catch (e) { console.error("[BetterT3] omp-agent spawn hook error", e); }
      return orig.call(this, options);
    };
  },
};
