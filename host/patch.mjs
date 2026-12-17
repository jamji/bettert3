#!/usr/bin/env node
// Builds a patched *copy* of the T3 Code app under <root>/app/<fingerprint>/:
//   - t3code binary + AppRun: real copies (so process.execPath / APPDIR resolve to the copy)
//   - everything else: symlinks into the original install
//   - resources/app.asar: repacked with one `require(<root>/host/main.cjs)` line prepended to
//     apps/desktop/dist-electron/main.cjs (integrity hashes updated). Nothing else changes.
// The original install is never written to. Usage: node host/patch.mjs [--print-dir]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGIN = process.env.BETTERT3_APPDIR || "/opt/t3code-bin";
const MAIN_REL = "apps/desktop/dist-electron/main.cjs";
const BLOCK = 4 * 1024 * 1024;

const readAsar = (file) => {
  const fd = fs.openSync(file, "r");
  const b = Buffer.alloc(16); fs.readSync(fd, b, 0, 16, 0);
  const headerBufLen = b.readUInt32LE(4), jsonLen = b.readUInt32LE(12);
  const h = Buffer.alloc(jsonLen); fs.readSync(fd, h, 0, jsonLen, 16);
  return { fd, header: JSON.parse(h.toString("utf8")), base: 8 + headerBufLen };
};
const walk = (node, out) => { for (const [name, v] of Object.entries(node.files || {})) { if (v.files) walk(v, out); else out.push(v); } return out; };
const integrity = (buf) => { const blocks = []; for (let i = 0; i < buf.length || (i === 0 && buf.length === 0); i += BLOCK) blocks.push(crypto.createHash("sha256").update(buf.subarray(i, i + BLOCK)).digest("hex")); return { algorithm: "SHA256", hash: crypto.createHash("sha256").update(buf).digest("hex"), blockSize: BLOCK, blocks }; };

export const buildPatchedApp = ({ quiet } = {}) => {
  const srcAsar = path.join(ORIGIN, "resources", "app.asar");
  const hook = path.join(ROOT, "host", "main.cjs");
  const st = fs.statSync(srcAsar);
  const version = (() => { try { return JSON.parse(execFileSync("node", ["-e", `const fs=require("fs");const fd=fs.openSync(${JSON.stringify(srcAsar)},"r");const b=Buffer.alloc(16);fs.readSync(fd,b,0,16,0);const h=Buffer.alloc(b.readUInt32LE(12));fs.readSync(fd,h,0,h.length,16);const j=JSON.parse(h);const e=j.files["package.json"];const c=Buffer.alloc(Number(e.size));fs.readSync(fd,c,0,c.length,8+b.readUInt32LE(4)+Number(e.offset));console.log(c.toString())`], { encoding: "utf8" })).version; } catch { return "unknown"; } })();
  const fingerprint = `${version}-${st.size}-${Math.floor(st.mtimeMs)}-${crypto.createHash("sha1").update(fs.readFileSync(hook)).digest("hex").slice(0, 8)}`;
  const outDir = path.join(ROOT, "app", fingerprint);
  const log = (...a) => { if (!quiet) console.log(...a); };
  if (fs.existsSync(path.join(outDir, ".ok"))) return { dir: outDir, version, rebuilt: false };

  const tmp = outDir + ".tmp"; fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmp, "resources"), { recursive: true });
  // 1) symlink farm, except the binary / AppRun (real copies) and app.asar (patched)
  for (const name of fs.readdirSync(ORIGIN)) {
    const src = path.join(ORIGIN, name);
    if (name === "t3code" || name === "AppRun") { execFileSync("cp", ["--reflink=auto", "--preserve=mode", src, path.join(tmp, name)]); continue; }
    if (name !== "resources") fs.symlinkSync(src, path.join(tmp, name));
  }
  for (const name of fs.readdirSync(path.join(ORIGIN, "resources"))) {
    if (name === "app.asar") continue;
    fs.symlinkSync(path.join(ORIGIN, "resources", name), path.join(tmp, "resources", name));
  }
  // 2) repack asar with the hook prepended. Two passes: assign offsets, then stream the data.
  const { fd, header, base } = readAsar(srcAsar);
  const entry = header.files.apps?.files?.desktop?.files?.["dist-electron"]?.files?.["main.cjs"];
  if (!entry) { fs.closeSync(fd); throw new Error(`main.cjs not found in ${srcAsar} — T3 layout changed; update MAIN_REL in host/patch.mjs`); }
  const mainSrc = Buffer.alloc(Number(entry.size)); fs.readSync(fd, mainSrc, 0, mainSrc.length, base + Number(entry.offset));
  const mainNew = Buffer.concat([Buffer.from(`require(${JSON.stringify(hook)});\n`), mainSrc]);
  entry.size = mainNew.length; if (entry.integrity) entry.integrity = integrity(mainNew);
  const files = walk(header, []);
  const origOffset = new Map(files.map((f) => [f, Number(f.offset)])); // original offsets, before reassigning
  let offset = 0; for (const f of files) { if (f.unpacked || f.link) continue; f.offset = String(offset); offset += Number(f.size); }
  const json = Buffer.from(JSON.stringify(header), "utf8"); const pad = (4 - (json.length % 4)) % 4;
  const headerBufLen = 8 + json.length + pad;
  const outPath = path.join(tmp, "resources", "app.asar");
  const out = fs.openSync(outPath, "w");
  const hb = Buffer.alloc(16 + json.length + pad);
  hb.writeUInt32LE(4, 0); hb.writeUInt32LE(headerBufLen, 4); hb.writeUInt32LE(4 + json.length + pad, 8); hb.writeUInt32LE(json.length, 12);
  json.copy(hb, 16); fs.writeSync(out, hb);
  const chunk = Buffer.alloc(8 * 1024 * 1024);
  for (const f of files) {
    if (f.unpacked || f.link) continue;
    if (f === entry) { fs.writeSync(out, mainNew); continue; }
    const size = Number(f.size), old = base + origOffset.get(f); let pos = 0;
    while (pos < size) { const n = fs.readSync(fd, chunk, 0, Math.min(chunk.length, size - pos), old + pos); if (!n) throw new Error("short read"); fs.writeSync(out, chunk, 0, n); pos += n; }
  }
  fs.closeSync(fd); fs.closeSync(out);
  fs.writeFileSync(path.join(tmp, ".ok"), `${new Date().toISOString()} ${fingerprint}\n`);
  fs.renameSync(tmp, outDir);
  return { dir: outDir, version, rebuilt: true };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = buildPatchedApp();
  if (process.argv.includes("--print-dir")) console.log(r.dir); else console.log(`${r.rebuilt ? "built" : "using"} patched app ${r.version} → ${r.dir}`);
}
