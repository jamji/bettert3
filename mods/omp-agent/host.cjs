// Host side: manages provider instances in T3's own settings file (~/.t3/userdata/settings.json).
// An agent = a second "pi"-driver provider instance with its own display name and a binaryPath
// pointing at our shim, which runs omp speaking pi's RPC. Nothing in T3 is patched.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const cp = require("node:child_process");
const ROOT = path.resolve(__dirname, "..", "..");
const SHIM = path.join(__dirname, "bin", "pi");
const T3_SETTINGS = process.env.T3_SETTINGS_JSON || path.join(process.env.T3CODE_HOME || path.join(os.homedir(), ".t3"), "userdata", "settings.json");
const read = () => { try { return JSON.parse(fs.readFileSync(T3_SETTINGS, "utf8")); } catch { return {}; } };
const write = (d) => { fs.mkdirSync(path.dirname(T3_SETTINGS), { recursive: true }); const bak = T3_SETTINGS + ".pre-bettert3"; if (fs.existsSync(T3_SETTINGS) && !fs.existsSync(bak)) fs.copyFileSync(T3_SETTINGS, bak); const tmp = T3_SETTINGS + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(d, null, 2)); fs.renameSync(tmp, T3_SETTINGS); };
const ours = (inst) => inst && inst.driver === "pi" && inst.config && inst.config.binaryPath === SHIM;
module.exports = { methods: {
  list: () => { const d = read(); const all = d.providerInstances || {}; return Object.entries(all).filter(([, v]) => ours(v)).map(([id, v]) => ({ id, name: v.displayName, enabled: v.enabled !== false })); },
  ompPath: () => new Promise((r) => cp.execFile("sh", ["-c", "command -v omp"], { timeout: 5000 }, (e, out) => r(e ? null : out.trim()))),
  add: ({ id = "pi-omp", name = "OMP (oh-my-pi)" } = {}) => {
    const d = read(); d.providerInstances = d.providerInstances || {};
    if (d.providerInstances[id] && !ours(d.providerInstances[id])) throw new Error(`a provider instance "${id}" already exists and was not created by BetterT3`);
    d.providerInstances[id] = { ...(d.providerInstances[id] || {}), driver: "pi", displayName: name, enabled: true, config: { ...((d.providerInstances[id] || {}).config || {}), binaryPath: SHIM } };
    write(d); return { id, name };
  },
  remove: (id) => { const d = read(); if (!ours((d.providerInstances || {})[id])) throw new Error(`"${id}" was not created by BetterT3`); delete d.providerInstances[id]; write(d); return true; },
  toggle: (id, enabled) => { const d = read(); if (!ours((d.providerInstances || {})[id])) throw new Error(`"${id}" was not created by BetterT3`); d.providerInstances[id].enabled = !!enabled; write(d); return true; },
} };
