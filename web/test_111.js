// 0.9.11 on screen: the setup of a new install (and that existing installs never see it), one search box that filters and
// finds, Home that survives a part failing and can be rearranged, the Gemini key checked when pasted, and a new phone
// joining a website that already has data (a real copy of site/server.js). Made-up data only. Run: node test_111.js
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), os = require("os"), path = require("path"), { spawn, execFileSync } = require("child_process");
const OUT = process.argv[2] || "/tmp/shots"; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok  " + m); };
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css" };
const srv = http.createServer((q, r) => { const f = path.join(__dirname, decodeURIComponent(q.url.split("?")[0])); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0);
const bridge = seed => {
  const LS = localStorage, file = n => LS.getItem("f:" + n) || "", res = {};
  if (!LS.getItem("__seeded")) { LS.setItem("__seeded", "1"); for (const [k, v] of Object.entries(seed)) LS.setItem("f:" + k, v); }
  window.__asked = 0; window.__bg = [];
  window.Android = { load: file, save: (n, t) => { LS.setItem("f:" + n, t); return true; }, stamp: n => file(n).length + ":" + file(n).slice(-16), take: id => { const r = res[id]; delete res[id]; return r || ""; },
    http: (id, m, url, h, b) => { window.__net(m, url, h || "", b || "").then(r => { res[id] = r; window.__httpDone(id); }); },
    browse: id => setTimeout(() => { res[id] = JSON.stringify({ status: 0, value: "NETERR" }); window.__httpDone(id); }, 5), pick: () => {}, saveAs: () => {}, openApp: () => {}, openUrl: () => {}, copy: () => {}, notify: () => {}, status: () => {}, clearStatus: () => {},
    setBackground: on => { window.__bg.push(!!on); return true; }, requestNotifications: () => { window.__asked++; }, isBackground: () => false, sha256url: s => s, randomUrl: n => "v".repeat(n), version: () => "5.0" };
  window.Banta = { app: () => "canon", read: file, write: (n, t) => { LS.setItem("f:" + n, t); return true; }, remove: n => { LS.removeItem("f:" + n); return true; }, stamp: n => file(n).length + ":" + file(n).slice(-24), post: () => {}, take: () => "", busy: () => {}, paste: () => "", shareTo: () => true, notify: () => {}, widget: () => {} };
};
let b, reply = () => ({ status: 0, headers: {}, body: "", error: "offline" });
async function phone(seed = {}, opt = {}) {
  const c = await b.newContext(Object.assign({ viewport: { width: 360, height: 840 }, locale: "en-US", timezoneId: "Europe/London" }, opt));
  await c.exposeFunction("__net", async (m, u, h, body) => JSON.stringify(await reply(m, u, h, body)));
  await c.addInitScript(bridge, seed);
  const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.on("console", x => { if (x.type() === "error" && !/Failed to load resource|ERR_/.test(x.text())) p.errs.push(x.text()); });
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForTimeout(600); return p;
}
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
const film = (id, title, o) => Object.assign({ id, type: "movie", title, year: 2020, status: "watched", rating: 8, runtime: 100, watches: [day(3)], added: 1, updated: 1 }, o);
const LIB = items => JSON.stringify({ v: 1, items: Object.fromEntries(items.map(x => [x.id, x])) });
const S1 = o => JSON.stringify({ v: 1, settings: Object.assign({ auto_sync: "0", preset_v1: "1", bg_enabled: "0", notif_asked: "1", region: "IT" }, o) });
const text = p => p.evaluate(() => document.querySelector("#view").innerText);
let site = null;
(async () => {
  b = await chromium.launch({ args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] });
  // ---- 1. a new install
  let p = await phone();
  ok(/Set up Saga/.test(await text(p)) && await p.evaluate(() => window.__asked) === 0, "a new install shows the setup, and the system asks nothing");
  let st = await p.evaluate(() => ({ region: __app.db.get("region"), music: !!document.querySelector('#tabs [data-sec="music"]'), bg: window.__bg, feat: document.querySelector('[data-setupfeat="music"]').checked }));
  ok(st.region === "GB" && !st.music && !st.feat && !st.bg.includes(true), "country from the phone, Music off, no background checks: " + JSON.stringify(st));
  await p.selectOption("[data-setupregion]", "FR"); await p.click('[data-setupfeat="books"]');
  st = await p.evaluate(() => ({ region: __app.db.get("region"), books: !!document.querySelector('#tabs [data-sec="books"]'), g: __app.games ? __app.games.settings.region : JSON.parse(localStorage.getItem("f:games.json") || "{}").settings }));
  ok(st.region === "FR" && !st.books, "the choices apply at once: " + JSON.stringify(st));
  await p.click("[data-setupnotif]"); ok(await p.evaluate(() => window.__asked === 1 && window.__bg.slice(-1)[0] === true), "turning notifications on is what makes the system ask");
  await p.screenshot({ path: OUT + "/v11-setup.png", fullPage: true });
  await p.click('[data-action="setupdone"]'); ok(/Everything you watch/.test(await text(p)), "Start using Saga: the empty Home");
  await p.waitForTimeout(700); await p.reload(); await p.waitForTimeout(600);
  st = await p.evaluate(() => ({ t: document.querySelector("#view").innerText, r: __app.db.get("region"), asked: window.__asked }));
  ok(!/Set up Saga/.test(st.t) && st.r === "FR" && st.asked === 0 && !p.errs.length, "the setup comes once and the choices stay " + p.errs.join());
  await p.context().close();

  p = await phone({}, { locale: "it-IT", timezoneId: "Europe/Rome" });
  const it = await text(p); ok(/Imposta Saga/.test(it) && /Che cosa vuoi seguire/.test(it) && !/Start using|Welcome|Country|Notifications/i.test(it), "an Italian phone gets it all in Italian");
  // data arrives without finishing the setup (an import, the website): one card about notifications, once
  await p.evaluate(() => { __app.lib.add({ type: "movie", title: "Paper Moons", year: 2001 }, "watchlist"); __app.go("home"); });
  ok(!/Imposta Saga/.test(await text(p)) && await p.isVisible('[data-action="setupnotif"][data-v="0"]'), "with data the setup is over, and Home asks about notifications");
  await p.click('[data-action="setupnotif"][data-v="0"]'); ok(!await p.$('[data-action="setupnotif"]') && await p.evaluate(() => window.__asked) === 0, "No thanks is remembered, nothing asked"); await p.context().close();

  // ---- 2. existing installs keep everything
  p = await phone({ "canonsync.json": S1({ bg_enabled: "1", notif_asked: undefined }), "library.json": LIB([]) });
  st = await p.evaluate(() => ({ t: document.querySelector("#view").innerText, r: __app.db.get("region"), m: !!document.querySelector('#tabs [data-sec="music"]'), a: window.__asked, bg: __app.db.get("bg_enabled") }));
  ok(!/Set up Saga/.test(st.t) && st.r === "IT" && st.m && st.a === 1 && st.bg === "1", "an existing install, even an empty one, is left as it was"); await p.context().close();

  // ---- 3. one search box, and Home
  const many = [film("l1", "Glass Orchard", { status: "watchlist", rating: 0, watches: [] }), film("l2", "Paper Moons"), film("l3", "The Paper Kite", { rating: 6 }), film("l4", "Odd Date", { watches: [{ d: day(1) }] })];
  p = await phone({ "canonsync.json": S1(), "library.json": LIB(many) });
  let home = await text(p); ok(/Recently watched/i.test(home) && !/Something went wrong/.test(home), "one odd date saved doesn't take Home down");
  await p.evaluate(() => { __app.go("library"); __app.ui.libF = "watchlist"; __app.render(); });
  ok((await p.$$('#view input[type="search"]')).length === 1, "the library has one search box");
  const top = await p.evaluate(() => document.querySelector("#view .grid").getBoundingClientRect().top); ok(top < 300, "covers start within 300 px on a folded screen: " + Math.round(top));
  await p.fill('[data-input="libQ"]', "paper"); await p.waitForTimeout(950);
  st = await p.evaluate(() => ({ caps: [...document.querySelectorAll("#view .grid .cap")].map(x => x.textContent), more: (document.querySelector(".findmore") || {}).innerText, busy: !!__app.ui.libRes, focus: document.activeElement.dataset.input }));
  ok(st.caps.join("|") === "Paper Moons|The Paper Kite" && /paper/.test(st.more) && !st.busy && st.focus === "libQ", "typing finds it on any list, without leaving the library: " + JSON.stringify(st));
  await p.press('[data-input="libQ"]', "Enter"); await p.waitForTimeout(400); ok(/result/.test(await text(p)), "Enter looks everywhere");
  await p.click('[data-action="libclear"]'); ok((await p.$$("#view .grid .tile")).length === 1, "and back");
  await p.click('[data-action="libpanel"]'); await p.selectOption("[data-libtype]", "show"); ok(await p.evaluate(() => __app.ui.libType) === "show" && await p.$(".panelbtn.on"), "type and sort open from the button, which shows when they're set");
  // Home: rearranged, hidden, and one part broken
  await p.evaluate(() => { __app.ui.libType = "all"; __app.go("home"); }); await p.click('.homefoot [data-action="homeedit"]');
  const heads = () => p.$$eval("#view .sechead h2, #view .kicker", x => x.map(y => y.textContent));
  await p.click('#overlay input[data-k="recent"]'); ok(!(await heads()).some(x => /Recently watched/.test(x)), "a part switched off is gone");
  await p.click('#overlay [data-action="homeedit"][data-k="reset"]'); ok((await heads()).some(x => /Recently watched/.test(x)), "back to the usual Home");
  st = await p.evaluate(() => { const o = () => [...document.querySelectorAll("#overlay input[data-k]")].map(x => x.dataset.k); const a = o(); document.querySelector('#overlay [data-action="homemove"][data-k="recent"][data-d="-1"]').click(); const c = o(); return { a: a.indexOf("recent"), c: c.indexOf("recent"), n: a.length === c.length, saved: __app.db.get("home_order").split(",")[c.indexOf("recent")] }; });
  ok(st.c === st.a - 1 && st.n, "Move up moves it one up: " + JSON.stringify(st));
  await p.evaluate(() => { document.querySelector("#overlay").innerHTML = ""; window.SagaExtras.homeCard = () => { throw new Error("made-up failure"); }; __app.render(); });
  home = await text(p); ok(/Recently watched/i.test(home) && !/Something went wrong/.test(home), "one broken part of Home leaves the rest");
  // Settings: the country list, and a Gemini key checked as it's pasted
  const calls = []; reply = (m, u, h) => { if (/generativelanguage/.test(u)) { calls.push(JSON.stringify(h)); return { status: 401, headers: {}, body: JSON.stringify({ error: { message: "Invalid", status: "UNAUTHENTICATED", details: [{ reason: "ACCESS_TOKEN_TYPE_UNSUPPORTED" }] } }) }; } return { status: 0, headers: {}, body: "", error: "offline" }; };
  await p.evaluate(() => { __app.ui.setGroup = "*"; __app.go("settings"); });
  ok(await p.$eval('select[data-setting="region"]', x => x.value) === "IT", "Settings: the country is a list, on the saved one");
  const key = "AQ." + "Zy9_x".repeat(10); await p.fill('[data-setting="gemini_key"]', ` "${key}" `); await p.dispatchEvent('[data-setting="gemini_key"]', "change"); await p.waitForTimeout(900);
  st = await p.evaluate(() => ({ k: __app.db.get("gemini_key"), t: document.querySelector("#view").innerText })); ok(st.k === key && calls.length && calls[0].includes(key) && /Google turned this key down/.test(st.t), "a pasted key is cleaned, tested at once, and the answer is under it");
  reply = () => ({ status: 0, headers: {}, body: "", error: "offline" });
  ok(!p.errs.filter(x => !/made-up failure/.test(x)).length, "no errors on the page " + p.errs.join()); await p.context().close();

  // ---- 4. a new phone joins a website that already has data and settings
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "s111-")), port = 30000 + Math.floor(Math.random() * 8000), SRV = path.join(__dirname, "../site/server.js");
  const env = Object.assign({}, process.env, { SAGA_DATA: data, SAGA_WEB: __dirname, SAGA_PORT: String(port), SAGA_PUBLIC_PORT: String(port + 1), SAGA_HOST: "127.0.0.1", SAGA_NO_IMDB_CHECK: "1" });
  const token = (/^\s{2}(\S{20,})\s*$/m.exec(execFileSync(process.execPath, [SRV, "--set-password", "olivia", "owner-password-1"], { env }).toString()) || [])[1];
  fs.writeFileSync(path.join(data, "canonsync.json"), S1({ region: "DE", my_services: "Kino Eins", bg_hours: "24", prefs_features: JSON.stringify({ books: 0 }) })); fs.writeFileSync(path.join(data, "library.json"), LIB([many[1]]));
  site = spawn(process.execPath, [SRV], { env, stdio: "ignore" });
  for (let i = 0; i < 60; i++) { try { await fetch(`http://127.0.0.1:${port}/api/health`); break; } catch (e) { await new Promise(r => setTimeout(r, 100)); } }
  reply = async (m, u, h, body) => { if (!u.startsWith(`https://127.0.0.1:${port}/`)) return { status: 0, headers: {}, body: "", error: "offline" }; let r; try { r = await fetch(u.replace("https:", "http:"), { method: m, headers: Object.fromEntries(h.split("\n").filter(Boolean).map(x => [x.slice(0, x.indexOf(":")), x.slice(x.indexOf(":") + 1).trim()])), body: m === "GET" ? undefined : body }); } catch (e) { return { status: 0, headers: {}, body: "", error: e.message + " " + e.cause }; } return { status: r.status, headers: {}, body: await r.text() }; };
  p = await phone({}, { timezoneId: "Europe/Paris" });
  const sync = () => p.evaluate(async ([u, k]) => { __app.db.set("web_sync_url", u); __app.db.set("web_sync_key", k); return __app.syncWithWebServer(false); }, [`https://127.0.0.1:${port}`, token]);
  let msg = await sync();
  const onSite = () => JSON.parse(fs.readFileSync(path.join(data, "canonsync.json"), "utf8")).settings;
  st = await p.evaluate(() => ({ r: __app.db.get("region"), s: __app.db.get("my_services"), h: __app.db.get("bg_hours"), books: __app.secOn("books"), music: __app.secOn("music"), thr: __app.db.get("threshold"), n: __app.lib.all().length }));
  ok(st.r === "DE" && st.s === "Kino Eins" && st.h === "24" && !st.books && st.music && st.thr === "90" && st.n === 1, "the phone takes the website's settings and data: " + msg + " " + JSON.stringify(st));
  ok(onSite().region === "DE" && onSite().my_services === "Kino Eins" && onSite().prefs_features === '{"books":0}', "and the website keeps its own");
  msg = await sync(); msg = await sync(); ok(onSite().threshold === "90" && onSite().region === "DE", "the defaults it didn't have arrive at the next sync: " + msg);
  msg = await sync(); ok(/nothing to do/.test(msg), "then both agree: " + msg);
  await p.evaluate(() => { __app.db.set("region", "ES"); __app.db.flush(true); }); await sync(); ok(onSite().region === "ES", "a change made on the phone still goes to the website");
  st = await p.evaluate(() => { try { return (JSON.parse(localStorage.getItem("saga_errors") || localStorage.getItem("errlog") || "[]")).map(x => x.m).filter(x => /disagreed/.test(x)); } catch (e) { return []; } }); ok(!st.length && !p.errs.length, "no disagreement on the way " + p.errs.join());
  // sheets have a way out, sections their own colour, and the canon worked out in the background is kept
  st = await p.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms)), a = window.__app, css = (e, k) => getComputedStyle(e).getPropertyValue(k).trim(), out = {};
    for (const s of ["library", "games"]) { a.go(s); await w(60); out[s] = css(document.body, "--action") === css(document.body, "--accent") ? css(document.body, "--action") : "differs"; }
    a.go("library"); a.openLib(a.lib.all()[0].id); await w(150);
    const x = document.querySelector("#overlay .sheet > .sheetx"), r = x.getBoundingClientRect(); out.x = r.width >= 40 && r.top >= 0 && r.right <= innerWidth;
    out.r = [r.width, r.top, r.right, innerWidth].map(Math.round); x.click(); await w(400); out.closed = !document.querySelector("#overlay .sheet"); return out; });
  ok(st.x && st.closed, "a title's sheet has a visible close button that closes it " + JSON.stringify(st));
  ok(st.library !== "differs" && st.games !== "differs" && st.library !== st.games, "buttons take the colour of their section: " + JSON.stringify(st));
  await p.context().close();
  console.log("ALL OK"); site.kill(); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); if (site) site.kill(); process.exit(1); });
