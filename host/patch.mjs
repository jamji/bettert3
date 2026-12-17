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
// Locate the T3 Code install per platform. Override with BETTERT3_APPDIR=<resources dir's parent>.
const findOrigin = () => {
  if (process.env.BETTERT3_APPDIR) return process.env.BETTERT3_APPDIR;
  const cands = [];
  if (process.platform === "darwin") {
    for (const root of ["/Applications", path.join(process.env.HOME, "Applications")]) {
      let names = []; try { names = fs.readdirSync(root).filter((n) => /t3 ?code/i.test(n) && n.endsWith(".app")); } catch {}
      for (const n of names) cands.push(path.join(root, n));
    }
  } else if (process.platform === "win32") {
    const L = process.env.LOCALAPPDATA || "", PF = process.env["ProgramFiles"] || "", PF86 = process.env["ProgramFiles(x86)"] || "";
    for (const d of [path.join(L, "Programs"), PF, PF86]) { let names = []; try { names = fs.readdirSync(d).filter((n) => /t3 ?code/i.test(n)); } catch {} for (const n of names) cands.push(path.join(d, n)); }
  } else {
    cands.push("/opt/t3code-bin", "/usr/lib/t3code-bin", "/usr/share/t3code-bin");
    // AppImage extraction dirs and other distros: look for the resources marker
    try { for (const n of fs.readdirSync("/opt")) if (/t3/i.test(n)) cands.push(path.join("/opt", n)); } catch {}
  }
  const hit = cands.find((c) => fs.existsSync(path.join(c, "resources", "app.asar")));
  if (!hit) throw new Error(`T3 Code not found (looked in: ${cands.join(", ")}). Set BETTERT3_APPDIR to the folder that contains resources/app.asar.`);
  return hit;
};
const ORIGIN = findOrigin();
// macOS .app layout: executable in Contents/MacOS, resources in Contents/Resources.
const IS_MAC_APP = process.platform === "darwin" && fs.existsSync(path.join(ORIGIN, "Contents"));
const RES_DIR = IS_MAC_APP ? path.join(ORIGIN, "Contents", "Resources") : path.join(ORIGIN, "resources");
const EXE_NAMES = IS_MAC_APP ? fs.readdirSync(path.join(ORIGIN, "Contents", "MacOS")) : (process.platform === "win32" ? ["t3code.exe", "T3 Code.exe"] : ["t3code", "AppRun"]);
const copyReal = (src, dst) => { try { fs.copyFileSync(src, dst, fs.constants.COPYFILE_FICLONE); } catch { fs.copyFileSync(src, dst); } fs.chmodSync(dst, fs.statSync(src).mode); };
const linkOrCopy = (src, dst) => { try { fs.symlinkSync(src, dst); } catch { if (fs.statSync(src).isDirectory()) fs.cpSync(src, dst, { recursive: true, dereference: true }); else copyReal(src, dst); } };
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

/** Where T3 Code lives on this machine: { origin, exe }. */
export const locateT3 = () => {
  const exeDir = IS_MAC_APP ? path.join(ORIGIN, "Contents", "MacOS") : ORIGIN;
  return { origin: ORIGIN, exe: path.join(exeDir, EXE_NAMES.find((n) => fs.existsSync(path.join(exeDir, n))) || EXE_NAMES[0]), macApp: IS_MAC_APP };
};

export const buildPatchedApp = ({ quiet } = {}) => {
  const srcAsar = path.join(RES_DIR, "app.asar");
  const hook = path.join(ROOT, "host", "main.cjs");
  const st = fs.statSync(srcAsar);
  const version = (() => { try { return JSON.parse(execFileSync("node", ["-e", `const fs=require("fs");const fd=fs.openSync(${JSON.stringify(srcAsar)},"r");const b=Buffer.alloc(16);fs.readSync(fd,b,0,16,0);const h=Buffer.alloc(b.readUInt32LE(12));fs.readSync(fd,h,0,h.length,16);const j=JSON.parse(h);const e=j.files["package.json"];const c=Buffer.alloc(Number(e.size));fs.readSync(fd,c,0,c.length,8+b.readUInt32LE(4)+Number(e.offset));console.log(c.toString())`], { encoding: "utf8" })).version; } catch { return "unknown"; } })();
  const fingerprint = `${version}-${st.size}-${Math.floor(st.mtimeMs)}-${crypto.createHash("sha1").update(fs.readFileSync(hook)).digest("hex").slice(0, 8)}`;
  const outDir = path.join(ROOT, "app", fingerprint);
  const log = (...a) => { if (!quiet) console.log(...a); };
  if (fs.existsSync(path.join(outDir, ".ok"))) return { dir: outDir, version, rebuilt: false };

  const tmp = outDir + ".tmp"; fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(path.join(tmp, "resources"), { recursive: true });
  // 1) copy of the app dir: executables are real copies (so process.execPath / APPDIR resolve to
  //    the copy), everything else symlinks (or copies where symlinks need privileges, e.g. Windows).
  const outRes = IS_MAC_APP ? path.join(tmp, "Contents", "Resources") : path.join(tmp, "resources");
  fs.mkdirSync(outRes, { recursive: true });
  const topEntries = IS_MAC_APP ? ["Contents"] : fs.readdirSync(ORIGIN);
  for (const name of topEntries) {
    const src = path.join(ORIGIN, name), dst = path.join(tmp, name);
    if (IS_MAC_APP) { for (const n of fs.readdirSync(src)) { if (n === "Resources") continue; const s2 = path.join(src, n), d2 = path.join(dst, n); fs.mkdirSync(d2, { recursive: true }); for (const e of fs.readdirSync(s2)) (n === "MacOS" ? copyReal : linkOrCopy)(path.join(s2, e), path.join(d2, e)); } continue; }
    if (EXE_NAMES.includes(name)) { copyReal(src, dst); continue; }
    if (name !== "resources") linkOrCopy(src, dst);
  }
  for (const name of fs.readdirSync(RES_DIR)) { if (name === "app.asar") continue; linkOrCopy(path.join(RES_DIR, name), path.join(outRes, name)); }
  // 2) repack asar with the hook prepended. Two passes: assign offsets, then stream the data.
  const { fd, header, base } = readAsar(srcAsar);
  const entry = header.files.apps?.files?.desktop?.files?.["dist-electron"]?.files?.["main.cjs"];
  if (!entry) { fs.closeSync(fd); throw new Error(`main.cjs not found in ${srcAsar} — T3 layout changed; update MAIN_REL in host/patch.mjs`); }
  const mainSrc = Buffer.alloc(Number(entry.size)); fs.readSync(fd, mainSrc, 0, mainSrc.length, base + Number(entry.offset));
  const mainNew = Buffer.concat([Buffer.from(`try { globalThis.__bettert3Hook || require(${JSON.stringify(hook)}); } catch (e) { console.error("[BetterT3] hook failed", e); }\n`), mainSrc]);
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
  fs.writeFileSync(path.join(tmp, "bettert3.json"), JSON.stringify({ origin: ORIGIN, version, fingerprint, exe: EXE_NAMES.filter((n) => fs.existsSync(path.join(IS_MAC_APP ? path.join(tmp, "Contents", "MacOS") : tmp, n))) }, null, 2));
  fs.renameSync(tmp, outDir);
  return { dir: outDir, version, rebuilt: true };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = buildPatchedApp();
  if (process.argv.includes("--print-dir")) console.log(r.dir);
  else if (process.argv.includes("--print-exe")) { const m = JSON.parse(fs.readFileSync(path.join(r.dir, "bettert3.json"), "utf8")); console.log(path.join(r.dir, ...(IS_MAC_APP ? ["Contents", "MacOS"] : []), m.exe[0])); }
  else console.log(`${r.rebuilt ? "built" : "using"} patched app ${r.version} → ${r.dir}`);
}
