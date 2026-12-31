// The Google Play edition (preset.js sets SAGA_STORE, see build.sh EDITION=play): no updates of its own, sites that forbid
// automated reading are never asked, what was saved for them stays saved. Made-up data. Run: node test_112.js
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok  " + m); };
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css" };
const srv = http.createServer((q, r) => { const f = path.join(__dirname, decodeURIComponent(q.url.split("?")[0]));
  if (f.endsWith("/preset.js")) { r.writeHead(200, { "Content-Type": TYPES[".js"] }); return r.end("window.CANONSYNC_PRESET = {};\nwindow.SAGA_STORE = " + STORE + ";\n"); }
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
let STORE = true;
const mock = files => {
  const LS = localStorage, res = {}, file = n => LS.getItem("f:" + n) || ""; window.__asked = [];
  if (!LS.getItem("__seeded")) { LS.setItem("__seeded", "1"); for (const [k, v] of Object.entries(files)) LS.setItem("f:" + k, v); }
  const J = o => ({ status: 200, body: JSON.stringify(o) });
  window.Android = { load: file, save: (n, t) => { LS.setItem("f:" + n, t); return true; }, stamp: n => file(n).length + "", take: id => { const r = res[id]; delete res[id]; return r || ""; },
    http: (id, m, url) => { window.__asked.push(url); setTimeout(() => { res[id] = JSON.stringify(Object.assign({ headers: {} }, /itunes/.test(url) ? J({ results: [{ trackId: 5, trackName: "Glass Harbour", releaseDate: "2011-05-05T00:00:00Z" }] }) : /tvmaze.*search/.test(url) ? J([]) : { status: 404, body: "" })); window.__httpDone(id); }, 3); },
    browse: (id, url) => { window.__asked.push(url); setTimeout(() => { res[id] = JSON.stringify({ status: 0, value: null, error: "x" }); window.__httpDone(id); }, 3); }, cancelBrowse() {},
    otaInfo: () => JSON.stringify({ shell: 1, apk: "0.9.11", active: null }), otaInstall: (id, a) => window.__asked.push("OTA " + a), otaOk() {},
    pick() {}, saveAs() {}, openApp() {}, openUrl() {}, copy() {}, notify() {}, status() {}, clearStatus() {}, setBackground: () => true, requestNotifications() {}, isBackground: () => false, sha256url: s => s, randomUrl: n => "v".repeat(n), version: () => "0.9.11", openInApp: u => window.__asked.push("PAGE " + u) };
  window.Banta = { app: () => "canon", read: file, write: (n, t) => { LS.setItem("f:" + n, t); return true; }, remove: () => true, stamp: n => file(n).length + "", post() {}, take: () => "", busy() {}, paste: () => "", shareTo: () => true, notify() {}, widget() {} };
};
const OFF = /imdb\.com|justwatch\.com|blu-ray\.com|howlongtobeat\.com|raw\.githubusercontent|^OTA/;
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch();
  const files = { "canonsync.json": JSON.stringify({ v: 1, settings: { auto_sync: "0", preset_v1: "1", imdb_user: "ur00000001", imdb_lists: "https://www.imdb.com/list/ls000000001/", upd_ver: "9.9.9", tmdb_key: "" }, items: [], canon: [] }),
    "library.json": JSON.stringify({ v: 1, app: "library", items: { a: { id: "a", type: "movie", title: "Paper Moons", year: 1998, imdb: "tt9000002", status: "watchlist", rating: 0, watches: [], added: 1 } }, adopted: {}, outbox: [] }) };
  const run = async store => {
    STORE = store; const c = await b.newContext({ viewport: { width: 360, height: 840 } }); await c.addInitScript(mock, files);
    const p = await c.newPage(), errs = []; p.on("pageerror", e => errs.push(String(e)));
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForFunction(() => window.__app, null, { timeout: 60000 }); await p.waitForTimeout(600);
    const out = await p.evaluate(async () => {
      const a = window.__app, w = ms => new Promise(r => setTimeout(r, ms)), o = {};
      const home = document.querySelector("#view").innerText; o.nag = /9\.9\.9/.test(home);
      a.libSearchFor("Glass Harbour"); for (let i = 0; i < 60 && !(a.ui.libRes); i++) await w(50); o.found = (a.ui.libRes || []).map(x => x.title);
      await a.libDetails(a.lib.all()[0]).catch(() => {});
      a.doSync(); for (let i = 0; i < 400 && (i < 4 || a.ui.job); i++) await w(50); await w(1800);
      a.ui.setGroup = "*"; a.go("settings"); await w(200); const t = document.querySelector("#view");
      o.signin = !!t.querySelector('[data-action="imdbsignin"]'); o.upd = !!t.querySelector('[data-action="updcheck"], [data-action="otaauto"]'); o.old = !!t.querySelector('[data-action="classic"]'); o.imp = !!t.querySelector('[data-action="import"][data-kind="imdb"]');
      a.db.flush(true); await w(300); o.saved = a.db.settings.imdb_user; o.asked = window.__asked; o.native = a.Native.http.browse ? 1 : 0; return o; });
    await c.close(); return Object.assign(out, { errs });
  };
  const s = await run(true), n = await run(false);
  const bad = s.asked.filter(u => OFF.test(u));
  ok(!bad.length, `no request to the sites left out, nor for updates (${s.asked.length} requests) ${bad.slice(0, 3)}`);
  ok(n.asked.some(u => OFF.test(u)), "the other editions still ask them");
  ok(s.found.includes("Glass Harbour"), "films are still found without a key");
  ok(!s.signin && !s.upd && !s.nag && !s.old && s.imp, "no IMDb sign-in, no update buttons; importing your own IMDb file stays");
  ok(n.signin && n.upd && n.old, "the other editions keep both");
  ok(s.saved === "ur00000001", "what another edition saved for IMDb isn't lost");
  ok(!s.errs.length && !n.errs.length, "no page errors " + s.errs.concat(n.errs));
  console.log("ALL OK"); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
