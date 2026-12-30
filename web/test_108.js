// 0.9.10: the website's security, attacked the way it could be from outside. Each block first says what 0.9.9 let through.
// SAGA_SITE=<folder> runs the same attacks against another copy of site/ (all marked [n] fail on 0.9.9). Run: node test_108.js
const { spawn, execFileSync } = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http");
const SITE = process.env.SAGA_SITE || path.join(__dirname, "../site"), SRV = path.join(SITE, "server.js"), ALL = !!process.env.SAGA_SITE;
let bad = 0;
const ok = (c, m) => { if (c) return console.log("ok  " + m); console.error("FAIL: " + m); bad++; if (!ALL) process.exit(1); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const running = [];
async function website(extra = {}, accounts = true) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "s108-")), port = 21000 + Math.floor(Math.random() * 8000), pub = port + 1;
  const env = Object.assign({}, process.env, { SAGA_DATA: data, SAGA_WEB: __dirname, SAGA_PORT: String(port), SAGA_PUBLIC_PORT: String(pub), SAGA_HOST: "127.0.0.1", SAGA_NO_IMDB_CHECK: "1" }, extra);
  delete env.SAGA_TRUST_TAILSCALE; if (extra.SAGA_TRUST_TAILSCALE) env.SAGA_TRUST_TAILSCALE = extra.SAGA_TRUST_TAILSCALE;
  const cli = (...a) => execFileSync(process.execPath, [SRV, ...a], { env }).toString();
  const tok = o => (/^\s{2}(\S{20,})\s*$/m.exec(o) || [])[1];
  const w = { data, port, pub, cli, tok };
  if (accounts) {
    w.owner = tok(cli("--set-password", "olivia", "owner-password-1")); w.friend = tok(cli("--add-user", "fred", "friend-password-1"));
    fs.writeFileSync(path.join(data, "keys.json"), '{"tmdb_key":"OWNER-SECRET"}'); fs.writeFileSync(path.join(data, "library.json"), '{"items":{}}');
  }
  const p = spawn(process.execPath, [SRV], { env, stdio: "ignore" }); running.push(p);
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/api/health`); break; } catch (e) { await wait(100); } }
  w.at = (which, p2, o = {}) => fetch(`http://127.0.0.1:${which === "pub" ? pub : port}${p2}`, Object.assign({ redirect: "manual" }, o));
  w.as = key => ({ Authorization: "Bearer " + key });
  w.pass = async (which, key, spec) => (await w.at(which, "/api/http", { method: "POST", headers: w.as(key), body: JSON.stringify(spec) })).json();
  w.login = (user, pw, h = {}, which = "pub") => w.at(which, "/api/auth/login", { method: "POST", headers: Object.assign({ "Content-Type": "application/x-www-form-urlencoded" }, h), body: `user=${user}&password=${encodeURIComponent(pw)}` });
  return w;
}
const said = r => r.headers.get("x-saga-login");
(async () => {
  const w = await website();
  // ---- [1] acting as the owner through the website's own pass-through (0.9.9: a friend read the owner's keys)
  const TS = { "Tailscale-User-Login": "anyone@example.com" };
  const evil = http.createServer((q, r) => { // a site that sends the server back to itself
    r.writeHead(302, { Location: `http://127.0.0.1:${w.port}/api/all` }); r.end(); }).listen(0, "127.0.0.1");
  await wait(50);
  for (const which of ["tailnet", "pub"]) {
    for (const host of ["127.0.0.1", "localhost", "2130706433", "127.1"]) for (const target of [w.port, w.pub]) for (const p of ["/api/all", "/api/file/keys.json", "/api/admin", "/api/backup"]) {
      const r = await w.pass(which, w.friend, { method: "GET", url: `http://${host}:${target}${p}`, headers: TS });
      if (r.status !== 0 || /OWNER-SECRET/.test(JSON.stringify(r))) { ok(false, `[1] ${which}: a friend reached ${p} through ${host}:${target} (${r.status})`); break; }
    }
    ok(!bad || ALL, `[1] ${which}: a friend can't use the pass-through to reach this server`);
    const red = await w.pass(which, w.friend, { method: "GET", url: `http://127.0.0.1:${evil.address().port}/`, headers: TS });
    ok(!/OWNER-SECRET/.test(JSON.stringify(red)), `[1] ${which}: …nor through a redirect`);
  }
  { const r = await w.pass("pub", w.owner, { method: "GET", url: `http://127.0.0.1:${evil.address().port}/`, headers: TS });
    ok(!/OWNER-SECRET/.test(JSON.stringify(r)), "[1] even the owner's pass-through never calls this server (a redirect can't make it)"); }
  // the owner's own local AI server still works; a friend can't look around the owner's machine and network
  const seen = []; const ai = http.createServer((q, r) => { seen.push(q.headers); r.end('{"models":[]}'); }).listen(0, "127.0.0.1"); await wait(50);
  const aiUrl = `http://localhost:${ai.address().port}/api/tags`;
  const own = await w.pass("pub", w.owner, { method: "GET", url: aiUrl, headers: Object.assign({ "X-Forwarded-For": "1.1.1.1", "CF-Connecting-IP": "1.1.1.1", "X-Api-Key": "kept" }, TS) });
  ok(own.status === 200 && /models/.test(own.body), "the owner's local AI server still answers");
  ok(seen[0] && !seen[0]["tailscale-user-login"] && !seen[0]["x-forwarded-for"] && !seen[0]["cf-connecting-ip"] && seen[0]["x-api-key"] === "kept", "[1] headers that say who is asking are never passed on (keys are)");
  for (const u of [aiUrl, "https://192.168.1.1/", "https://10.0.0.1/", "https://169.254.169.254/latest", "https://[::1]/", "https://[::ffff:127.0.0.1]/", "https://100.100.100.100/", "http://pi.tail-net.ts.net:8443/api/all"])
    ok(/only the owner/i.test((await w.pass("pub", w.friend, { method: "GET", url: u })).error), `[1] a friend can't reach ${u.replace(/\d{4,5}\/api\/tags/, "…")}`);
  // owner routes asked for directly by a friend, on both ports, with every header that could claim otherwise
  for (const which of ["tailnet", "pub"]) {
    const H = Object.assign({}, w.as(w.friend), TS, { "X-Forwarded-For": "127.0.0.1", "X-Forwarded-User": "olivia" });
    const adm = await w.at(which, "/api/admin", { headers: H }), upd = await w.at(which, "/api/admin/update", { method: "POST", headers: H });
    const all = await (await w.at(which, "/api/all", { headers: H })).text(), me = await (await w.at(which, "/api/me", { headers: H })).json();
    const auth = await w.at(which, "/api/file/auth.json", { headers: H }), up = await w.at(which, "/api/file/..%2F..%2Fkeys.json", { headers: H });
    ok(adm.status === 403 && upd.status === 403 && me.user === "fred" && !/OWNER-SECRET/.test(all) && auth.status === 400 && up.status !== 200, `${which}: a friend is refused on every owner route and stays "fred"`);
    ok((await w.at(which, "/api/admin", { headers: w.as(w.owner) })).status === 200, `${which}: the owner's page still opens for the owner`);
  }
  // ---- [2] Tailscale: nobody is let in on its word unless you turn that on, and an unlinked login is never the owner
  ok((await w.at("tailnet", "/api/all", { headers: TS })).status === 401, "[2] by default a Tailscale login opens nothing");
  { const t = await website({ SAGA_TRUST_TAILSCALE: "1" }); t.cli("--tailscale", "fred", "fred@example.com"); await wait(60);
    ok((await t.at("tailnet", "/api/all", { headers: TS })).status === 401, "[2] turned on: a login that isn't linked is asked to sign in, not taken for the owner");
    const f = await (await t.at("tailnet", "/api/me", { headers: { "Tailscale-User-Login": "Fred@Example.com" } })).json();
    ok(f.user === "fred" && (await t.at("pub", "/api/me", { headers: { "Tailscale-User-Login": "fred@example.com" } })).status === 401, "turned on: a linked login opens that person's Saga, on the tailnet port only"); }
  { const n = await website({}, false);
    ok((await n.at("tailnet", "/api/all")).status === 200 && (await n.at("tailnet", "/api/all", { headers: Object.assign({ "X-Forwarded-For": "100.1.1.1" }, TS) })).status === 401, "[2] no password set yet: only this machine itself gets in, nobody through Tailscale"); }
  // ---- [3] guessing passwords
  { let waits = 0; for (let i = 0; i < 12; i++) if (said(await w.login("olivia", "guess" + i, { "CF-Connecting-IP": `10.1.0.${i}` })) === "wait") waits++;
    ok(waits === 7, `[3] an invented CF-Connecting-IP doesn't start a new count (${waits} of 12 refused)`); }
  { const a = await website(); let waits = 0;
    for (let i = 0; i < 12; i++) if (said(await a.login("olivia", "guess" + i, { "X-Forwarded-For": `10.2.0.${i}, 203.0.113.9` })) === "wait") waits++;
    ok(waits === 7, `[3] only the address the proxy itself added counts, not what the caller wrote before it (${waits} of 12 refused)`);
    ok(said(await a.login("fred", "friend-password-1", { "X-Forwarded-For": "203.0.113.10" })) === "ok", "someone else signing in from elsewhere isn't held up"); }
  { const a = await website(); let waits = 0;
    for (let i = 0; i < 14; i++) if (said(await a.login("olivia", "guess" + i, { "X-Forwarded-For": `203.0.113.${20 + i}` })) === "wait") waits++;
    ok(waits === 4, `[3] many addresses against one account: refused after 10 (${waits} of 14)`);
    ok((await a.at("pub", "/api/me", { headers: a.as(a.owner) })).status === 200, "…while the owner's phone keeps syncing");
    ok(said(await a.login("fred", "friend-password-1", { "X-Forwarded-For": "203.0.113.90" })) === "ok", "…and other accounts sign in"); }
  { const a = await website(); // 40 at once: counted one by one, not all let through before the first is counted
    const r = await Promise.all(Array.from({ length: 40 }, (_, i) => a.login("olivia", "guess" + i))); const tried = r.filter(x => said(x) === "wrong").length;
    ok(tried === 5, `[3] 40 guesses sent at once: 5 are tried (${tried})`); }
  { const a = await website(); // signing in to your own account in between doesn't clear the count against another
    let tried = 0; for (let i = 0; i < 16; i++) { if (i % 3 === 2) await a.login("fred", "friend-password-1", { "X-Forwarded-For": "203.0.113.5" }); if (said(await a.login("olivia", "g" + i, { "X-Forwarded-For": "203.0.113.5" })) === "wrong") tried++; }
    ok(tried <= 10, `[3] signing in to one's own account in between doesn't reset the guesses at another (${tried} tried)`); }
  // ---- [4] a new password ends every session and replaces the sync key
  { const a = await website(), cookie = r => (r.headers.get("set-cookie") || "").split(";")[0];
    const s1 = cookie(await a.login("olivia", "owner-password-1")), f1 = cookie(await a.login("fred", "friend-password-1"));
    const ev = await a.at("pub", "/api/events", { headers: { Cookie: s1 } }); let ended = false;
    (async () => { const rd = ev.body.getReader(); try { for (;;) if ((await rd.read()).done) break; } catch (e) { /* cut */ } ended = true; })();
    ok((await a.at("pub", "/api/me", { headers: { Cookie: s1 } })).status === 200, "signed in");
    const out = a.cli("--set-password", "olivia", "owner-password-2"), key2 = a.tok(out); await wait(100);
    ok((await a.at("pub", "/api/all", { headers: { Cookie: s1 } })).status === 401, "[4] a session from before the new password is refused");
    ok((await a.at("pub", "/api/all", { headers: a.as(a.owner) })).status === 401, "[4] the old sync key is refused");
    ok(key2 && key2 !== a.owner && (await a.at("pub", "/api/all", { headers: a.as(key2) })).status === 200, "the new sync key printed by the command works");
    await wait(300); ok(ended, "[4] a page left open stops receiving changes");
    ok((await a.at("pub", "/api/all", { headers: { Cookie: f1 } })).status === 200, "other people stay signed in");
    ok(said(await a.login("olivia", "owner-password-1")) === "wrong" && said(await a.login("olivia", "owner-password-2")) === "ok", "only the new password signs in");
    const same = a.cli("--set-password", "olivia", "owner-password-2"); await wait(50);
    ok(a.tok(same) !== key2, "setting the same password again still ends sessions and changes the key");
    const nk = a.cli("--new-key", "fred"); await wait(50);
    ok((await a.at("pub", "/api/all", { headers: a.as(a.friend) })).status === 401 && (await a.at("pub", "/api/all", { headers: a.as(a.tok(nk)) })).status === 200 && (await a.at("pub", "/api/all", { headers: { Cookie: f1 } })).status === 200, "--new-key changes only the sync key"); }
  evil.close(); ai.close();
  if (bad) { console.error(bad + " attacks got through"); process.exitCode = 1; } else console.log("WEBSITE SECURITY TESTS PASSED");
})().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => { running.forEach(p => p.kill()); setTimeout(() => process.exit(), 200); });
