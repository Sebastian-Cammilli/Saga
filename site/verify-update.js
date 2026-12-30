#!/usr/bin/env node
/* 0.9.10: is this commit a Saga release signed with Saga's update key (the one that signs the phone's screen updates)?
     node site/verify-update.js <commit>     exit 0: yes · 1: no (says why)
   update/site-manifest.json lists every file of the release with its SHA-256; update/site-manifest.sig signs that list.
   Every file in the commit has to be on the list with the same content, and nothing may be missing or added.
   An older release than the installed one is refused too, even though it was signed once.
   The key is the one the phone app has (PUB in Ota.java), from the copy installed now, never from the update being checked. */
"use strict";
const { execFileSync } = require("child_process"), crypto = require("crypto"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), LIST = "update/site-manifest.json", SIG = "update/site-manifest.sig", KEY_IN = "java/com/banta/canonsync/Ota.java";
class No extends Error {}
const git = (args, input) => execFileSync("git", ["-C", ROOT, ...args], { input, maxBuffer: 1 << 30, stdio: ["pipe", "pipe", "pipe"] });
const newer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; };
const versionIn = t => (/const VERSION = "([\d.]+)"/.exec(t) || [])[1] || "";

// path → { mode, type, id } for everything in the commit
function treeOf(commit) {
  const out = new Map();
  for (const e of git(["ls-tree", "-r", "-z", "--full-tree", commit]).toString("utf8").split("\0")) {
    const m = /^(\d+) (\w+) ([0-9a-f]+)\t([\s\S]+)$/.exec(e); if (m) out.set(m[4], { mode: m[1], type: m[2], id: m[3] });
  }
  return out;
}
// the contents, straight from git (not through any export or line-ending rules)
function blobs(ids) {
  const buf = git(["cat-file", "--batch"], ids.join("\n") + "\n"), out = new Map(); let p = 0;
  for (const id of ids) {
    const nl = buf.indexOf(10, p), head = buf.toString("latin1", p, nl).split(" ");
    if (head[0] !== id || head[1] !== "blob") throw new No("a file in the update can't be read");
    const size = +head[2]; out.set(id, buf.subarray(nl + 1, nl + 1 + size)); p = nl + 1 + size + 1;
  }
  return out;
}
function installedKey() {
  const m = /static final String PUB = "([A-Za-z0-9+/=]+)"/.exec(fs.readFileSync(path.join(ROOT, KEY_IN), "utf8"));
  if (!m) throw new No("Saga's key isn't in the installed copy");
  return Buffer.from(m[1], "base64");
}
function verify(commit) {
  const der = installedKey(), key = crypto.createPublicKey({ key: der, format: "der", type: "spki" });
  if (!/^[0-9a-f]{40,64}$/.test(commit)) commit = git(["rev-parse", "--verify", commit + "^{commit}"]).toString().trim();
  const tree = treeOf(commit), l = tree.get(LIST), s = tree.get(SIG);
  if (!l || !s) throw new No("it isn't signed");
  const data = blobs([...new Set([...tree.values()].filter(f => f.type === "blob").map(f => f.id))]);
  const text = data.get(l.id), sig = Buffer.from(data.get(s.id).toString("latin1").trim(), "base64");
  let good = false; try { good = crypto.verify("sha256", text, key, sig); } catch (e) { good = false; }
  if (!good) throw new No("the signature isn't from Saga's key");
  const list = JSON.parse(text.toString("utf8"));
  if (list.purpose !== "saga-website-update" || list.format !== 1 || !list.files || !/^\d+(\.\d+)+$/.test(list.version || "") || !(list.made > 0)) throw new No("the signed list isn't one this version understands");
  const names = Object.keys(list.files), seen = new Set(names);
  for (const [n, f] of tree) {
    if (f.type !== "blob" || !/^100(644|755)$/.test(f.mode)) throw new No(`${n} isn't a normal file`);
    if (n === LIST || n === SIG) continue;
    if (!seen.has(n)) throw new No(`${n} was added and isn't signed`);
    if (crypto.createHash("sha256").update(data.get(f.id)).digest("hex") !== list.files[n]) throw new No(`${n} isn't the signed one`);
  }
  for (const n of names) if (!tree.has(n)) throw new No(`${n} is missing`);
  if (versionIn(data.get(tree.get("web/app.js").id).toString("utf8")) !== list.version) throw new No("the version doesn't match");
  // never back to an older release (with a hole that has been fixed since)
  let cur = "", made = 0;
  try { cur = versionIn(fs.readFileSync(path.join(ROOT, "web/app.js"), "utf8")); } catch (e) { /* no app here */ }
  try { made = JSON.parse(fs.readFileSync(path.join(ROOT, LIST), "utf8")).made || 0; } catch (e) { /* installed before 0.9.10 */ }
  if (cur && newer(list.version, cur) < 0 || list.made < made) throw new No(`it's older (${list.version}) than what's installed (${cur})`);
  return { version: list.version, files: names.length, commit, key: crypto.createHash("sha256").update(der).digest("hex").slice(0, 16) };
}
module.exports = { verify, No };
if (require.main === module) {
  try { const r = verify(process.argv[2] || "HEAD"); console.log(`Signed by Saga: ${r.version}, ${r.files} files (${r.commit.slice(0, 7)}), key ${r.key}`); }
  catch (e) { console.error(`Saga wasn't updated: ${e instanceof No ? e.message : "the update couldn't be checked (" + String(e.stderr || e.message).trim().slice(0, 200) + ")"}. Nothing was changed.`); process.exit(1); }
}
