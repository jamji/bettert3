// Host-side mod: runs in the daemon (plain Node, full filesystem). Methods are callable from
// renderer mods via ctx.main("host-tools", name, ...args).
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");
const ROOT = path.resolve(__dirname, "..", "..");
module.exports = {
  methods: {
    listMods: () => fs.readdirSync(path.join(ROOT, "mods")),
    openModsDir: () => execFile("xdg-open", [path.join(ROOT, "mods")]).then(() => "ok"),
    versions: () => ({ node: process.version, platform: process.platform }),
    readLogFile: () => fs.readFileSync(path.join(ROOT, "logs", "host.log"), "utf8").split("\n").slice(-50).join("\n"),
  },
};
