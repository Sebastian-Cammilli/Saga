// 0.9.10: website updates only when signed (attacked with a real git repository), and version numbers past 0.9.9. Run: node test_109.js
const { execFileSync, spawnSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path");
const ok = (c, m) => { if (!c) { console.error("FAIL: " + m); process.exit(1); } console.log("ok  " + m); };
const ROOT = path.join(__dirname, ".."), T = fs.mkdtempSync(path.join(os.tmpdir(), "s109-"));
const env = Object.assign({}, process.env, { GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", GIT_CONFIG_GLOBAL: "/dev/null", SAGA_NODE: process.execPath });
const run = (c, a, o = {}) => execFileSync(c, a, Object.assign({ env, stdio: ["ignore", "pipe", "pipe"] }, o)).toString().trim();
const PY = "python3";
try {
  // ---- a made-up Saga release with a key made for this test
  const key = path.join(T, "key.pem"), wrong = path.join(T, "wrong.pem");
  for (const k of [key, wrong]) run("openssl", ["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", k]);
  const pub = path.join(T, "pub"), bare = path.join(T, "hub.git"), pi = path.join(T, "pi"), g = (...a) => run("git", ["-C", pub, ...a]);
  fs.mkdirSync(path.join(pub, "site"), { recursive: true }); fs.mkdirSync(path.join(pub, "web")); run("git", ["init", "-q", "-b", "main", pub]);
  for (const f of ["pull.sh", "verify-update.js", "update.sh"]) fs.copyFileSync(path.join(ROOT, "site", f), path.join(pub, "site", f));
  fs.writeFileSync(path.join(pub, "site/update-key.pem"), run("openssl", ["ec", "-in", key, "-pubout"]) + "\n");
  const ver = v => fs.writeFileSync(path.join(pub, "web/app.js"), `const VERSION = "${v}";\n`);
  const sign = (k = key) => run(PY, [path.join(ROOT, "scripts/sign_site.py"), pub, k]);
  const commit = m => { g("add", "-A"); g("commit", "-q", "--allow-empty", "-m", m); return g("rev-parse", "HEAD"); }, push = () => g("push", "-q", "-f", "hub", "HEAD:main");
  ver("0.9.9"); sign(); commit("first"); run("git", ["init", "-q", "--bare", "-b", "main", bare]); g("remote", "add", "hub", bare); push(); run("git", ["clone", "-q", bare, pi]);
  const at = () => run("git", ["-C", pi, "rev-parse", "HEAD"]), has = f => fs.existsSync(path.join(pi, f)), shown = () => fs.readFileSync(path.join(pi, "web/app.js"), "utf8");
  const pull = () => { const r = spawnSync("bash", [path.join(pi, "site/pull.sh")], { env }); return { code: r.status, out: String(r.stdout), err: String(r.stderr) }; };
  ok(/Already up to date/.test(pull().out), "nothing new: says so");
  const refused = (why, what) => { const was = at(), r = pull(); ok(r.code === 1 && why.test(r.err) && /Nothing was changed/.test(r.err) && at() === was && run("git", ["-C", pi, "status", "--porcelain"]) === "", `refused, nothing changed: ${what} (${r.err.trim().slice(0, 90)})`); };
  // each attack starts again from the signed version, then the good release goes through
  let base = g("rev-parse", "HEAD"); const reset = () => { g("reset", "-q", "--hard", base); g("clean", "-qfd"); };
  const attack = (what, why, f) => { reset(); f(); commit(what); push(); refused(why, what); };
  attack("a changed file with the old signature", /isn't the signed one/, () => fs.appendFileSync(path.join(pub, "site/update.sh"), "\necho stolen\n"));
  attack("an added file", /was added/, () => fs.writeFileSync(path.join(pub, "package.json"), '{"type":"module"}'));
  attack("a removed file", /is missing/, () => fs.rmSync(path.join(pub, "site/update.sh")));
  attack("no signature at all", /isn't signed/, () => { ver("0.9.10"); fs.rmSync(path.join(pub, "update"), { recursive: true }); });
  attack("signed with someone else's key", /isn't from Saga's key/, () => { ver("0.9.10"); sign(wrong); });
  attack("someone else's key, brought along in the update", /isn't from Saga's key/, () => { ver("0.9.10"); fs.writeFileSync(path.join(pub, "site/update-key.pem"), run("openssl", ["ec", "-in", wrong, "-pubout"]) + "\n"); sign(wrong); });
  attack("a verifier that says yes to everything", /isn't the signed one/, () => fs.writeFileSync(path.join(pub, "site/verify-update.js"), "process.exit(0)"));
  attack("a link instead of a file", /isn't a normal file/, () => fs.symlinkSync("/etc/passwd", path.join(pub, "web/x.js")));
  attack("the list edited after signing", /isn't from Saga's key/, () => fs.appendFileSync(path.join(pub, "update/site-manifest.json"), " "));
  attack("an older version, properly signed", /older/, () => { ver("0.9.8"); sign(); });
  reset(); ver("0.9.10"); sign(); base = commit("0.9.10"); push();
  { const r = pull(); ok(r.code === 0 && /Signed by Saga: 0\.9\.10/.test(r.out) && at() === base && /0\.9\.10/.test(shown()), "0.9.10, signed, is applied over 0.9.9 (numbers, not text)"); }
  ok(/Signed by Saga: 0\.9\.10/.test(run(process.execPath, [path.join(pi, "site/verify-update.js")])), "the installed copy can be checked by hand");
  attack("0.9.9 brought back on top of 0.9.10", /older/, () => { ver("0.9.9"); sign(); });
  // a history that was rewritten isn't merged even when signed
  { reset(); g("checkout", "-q", "--orphan", "other"); ver("0.9.11"); sign(); commit("other history"); push(); const was = at(), r = pull(); ok(r.code !== 0 && at() === was, "a signed release that doesn't follow from the installed one isn't merged"); g("checkout", "-q", "-f", "main"); }
  ok(/pull\.sh/.test(fs.readFileSync(path.join(ROOT, "site/update.sh"), "utf8")) && /pull\.sh/.test(fs.readFileSync(path.join(ROOT, "site/auto-update.sh"), "utf8")) && /pull\.sh/.test(fs.readFileSync(path.join(ROOT, "site/server.js"), "utf8")) && !/git pull/.test(["update.sh", "auto-update.sh", "pull.sh", "server.js"].map(f => fs.readFileSync(path.join(ROOT, "site", f), "utf8").replace(/^\s*(#|\/\/).*$/gm, "")).join("\n")), "update.sh, the 6-hourly update and the button all go through the check");
  { const o = /PUB = "([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, "java/com/banta/canonsync/Ota.java"), "utf8"))[1], p = fs.readFileSync(path.join(ROOT, "site/update-key.pem"), "utf8").replace(/-----.*-----|\s/g, ""); ok(o === p, "the website trusts the same key as the phone app"); }

  // ---- Android's number: always higher for a newer version
  const code = v => { const r = spawnSync(PY, [path.join(ROOT, "scripts/version_code.py"), v]); return r.status === 0 ? +String(r.stdout) : null; };
  ok(code("0.9.10") === 9100 && code("0.9.11") === 9110 && code("0.9.99") === 9990 && code("0.10.0") === 10000 && code("1.0.0") === 100000, "0.9.10 → 9100, 1.0.0 → 100000");
  const order = ["0.9.10", "0.9.10.1", "0.9.10.9", "0.9.11", "0.9.99.9", "0.10.0", "0.99.99.9", "1.0.0", "1.0.1", "1.1.0", "2.0.0"], codes = order.map(code);
  ok(codes.every((c, i) => c > (i ? codes[i - 1] : 990)), "each version above the one before, all above 0.9.9's 990: " + codes.join(" < "));
  ok(["0.0.9", "0.9.100", "0.100.0", "0.9.10.10", "0.9.10-rc1", "x"].every(v => code(v) === null), "a version that would collide or go down is refused");
  const build = fs.readFileSync(path.join(ROOT, "build.sh"), "utf8"), app = /const VERSION = "([\d.]+)"/.exec(fs.readFileSync(path.join(__dirname, "app.js"), "utf8"))[1];
  ok(/VERSION_CODE=\$DERIVED/.test(build) && code(app) > 990, `the build works it out from web/app.js (${app} → ${code(app)})`);
  { const r = spawnSync("bash", ["build.sh"], { cwd: ROOT, env: Object.assign({}, env, { KS: "/nowhere", KSPW: "x", VERSION_CODE: "910", VERSION_NAME: app }) }); ok(r.status === 1 && /isn't \d+/.test(String(r.stdout)), "a number typed by hand that doesn't match stops the build before it starts"); }
  // the app's own comparison (app.js verNum)
  { const src = /const verNum = (.*);/.exec(fs.readFileSync(path.join(__dirname, "app.js"), "utf8"))[1], verNum = new Function("return " + src)(); const l = ["0.9.9", ...order];
    ok(l.every((v, i) => !i || verNum(v) > verNum(l[i - 1])), "the app compares versions as numbers: 0.9.10 > 0.9.9, 1.0.0 > 0.9.10"); }
  // the phone's own code (Ota.java), run for real with small stand-ins for Android
  if (spawnSync("javac", ["-version"]).status !== 0) console.log("--  no javac here: the Ota.java part is skipped");
  else {
    const j = path.join(T, "j"), out = path.join(T, "jc"); fs.mkdirSync(path.join(j, "com/banta/canonsync"), { recursive: true }); fs.mkdirSync(out);
    fs.writeFileSync(path.join(j, "com/banta/canonsync/OtaCheck.java"), `package com.banta.canonsync;
import android.content.*; import android.content.pm.*; import java.io.File; import java.util.*;
public class OtaCheck {
  static String apk = "0.9.10"; static File files; static final Map<String,Object> store = new HashMap<>();
  static class P implements SharedPreferences, SharedPreferences.Editor {
    public String getString(String k, String d) { Object v = store.get(k); return v == null ? d : (String) v; }
    public int getInt(String k, int d) { Object v = store.get(k); return v == null ? d : (Integer) v; }
    public SharedPreferences.Editor edit() { return this; }
    public SharedPreferences.Editor putString(String k, String v) { store.put(k, v); return this; }
    public SharedPreferences.Editor putInt(String k, int v) { store.put(k, v); return this; }
    public void apply() {} public boolean commit() { return true; } }
  static class C extends Context {
    public Object getSystemService(String n) { return null; } public File getFilesDir() { return files; } public String getPackageName() { return "x"; }
    public SharedPreferences getSharedPreferences(String n, int m) { return new P(); }
    public PackageManager getPackageManager() { return new PackageManager() { public PackageInfo getPackageInfo(String n, int f) { PackageInfo i = new PackageInfo(); i.versionName = apk; i.versionCode = 9100; return i; } }; } }
  static String with(String bundle, String app) throws Exception { apk = app; store.clear(); store.put("version", bundle); store.put("shell", 1); store.put("fails", 0);
    File d = new File(files, "ota/" + bundle); d.mkdirs(); new File(d, "app.js").createNewFile(); new File(files, "library.json").createNewFile();
    java.lang.reflect.Field l = Ota.class.getDeclaredField("looked"); l.setAccessible(true); l.set(null, false);
    File a = Ota.active(new C()); return (a == null ? "none" : a.getName()) + "," + d.exists() + "," + store.get("version") + "," + new File(files, "library.json").exists(); }
  public static void main(String[] x) throws Exception { files = new File(x[0]);
    String[] v = x[1].split(","); for (int i = 1; i < v.length; i++) if (Ota.compare(v[i], v[i - 1]) != 1 || Ota.compare(v[i - 1], v[i]) != -1) throw new Error(v[i] + " vs " + v[i - 1]);
    if (Ota.compare("0.9.10-rc1", "0.9.11") != -1 || Ota.compare("0.9.10", "0.9.10.0") != 0) throw new Error("suffix");
    System.out.println("order | " + with("0.9.9", "0.9.10") + " | " + with("0.9.10", "0.9.10") + " | " + with("0.9.11", "0.9.10") + " | " + with("0.9.10", "1.0.0") + " | " + Ota.apkCode(new C())); } }`);
    const list = d => fs.readdirSync(d, { recursive: true }).map(f => path.join(d, String(f))).filter(f => f.endsWith(".java"));
    run("javac", ["-nowarn", "-Xlint:none", "-cp", path.join(ROOT, "stubs"), "-sourcepath", [path.join(ROOT, "stubs"), path.join(ROOT, "java")].join(path.delimiter), "-d", out, ...list(j), path.join(ROOT, "java/com/banta/canonsync/Ota.java")]);
    const r = run("java", ["-cp", out, "com.banta.canonsync.OtaCheck", path.join(T, "files"), ["0.9.9", ...order].join(",")]);
    ok(r === "order | none,false,,true | none,false,,true | 0.9.11,true,0.9.11,true | none,false,,true | 9100", "the phone: 0.9.10 > 0.9.9; saved screens no newer than the app are ignored and deleted, newer ones used, your data untouched: " + r);
  }
  // ---- nothing secret in what gets packed
  { const z = path.join(ROOT, "scripts/source_zip.sh"); if (fs.existsSync(path.join(ROOT, "private/ota_key.pem"))) { const f = path.join(T, "src.zip"); run("bash", [z, f]); const l = run("unzip", ["-Z1", f], { maxBuffer: 1 << 28 }); ok(!/ota_key|\.jks$|\.keystore$|keychk|ANDROID_KEYSTORE/im.test(l) && /apkbuild\/web\/app\.js/.test(l) && /site\/update-key\.pem/.test(l), "the source zip has the public key and no signing key"); } }
  console.log("SIGNED UPDATE AND VERSION TESTS PASSED");
} finally { fs.rmSync(T, { recursive: true, force: true }); }
