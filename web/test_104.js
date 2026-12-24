// 0.9.6: on the phone the episode lists live in episodes.json, apart from library.json. A library saved by an older
// version (lists inside) moves them out at the first write; a later start puts them back; a changed list is written
// again, an unchanged one isn't; a log line and a damaged episodes file never lose ticks. Run: node test_104.js
const Lib = require("./library.js").Library;
const ok = (c, m) => { if (!c) { console.error("FAIL " + m); process.exit(1); } console.log("ok  " + m); };
if (!Lib) { console.error("FAIL library.js exports"); process.exit(1); }
const files = {}, writes = [];
const persist = { load: () => files["library.json"], save: t => { files["library.json"] = t; writes.push("library.json"); },
  loadEpisodes: () => files["episodes.json"], saveEpisodes: t => { files["episodes.json"] = t; writes.push("episodes.json"); },
  loadLog: () => files["library.log"] };
const ep = n => Array.from({ length: n }, (_, i) => [1, i + 1, "2024-01-" + String(i + 1).padStart(2, "0"), "Episode " + (i + 1), 50]);
// 1. a library saved by an older version: lists inside
files["library.json"] = JSON.stringify({ v: 1, app: "library", items: {
  s1: { id: "s1", type: "show", title: "Severance", status: "watching", eps: { "1x1": "2024-01-02" }, epl: ep(9) },
  s2: { id: "s2", type: "show", title: "Andor", status: "watchlist", epl: ep(12) },
  m1: { id: "m1", type: "movie", title: "Heat", status: "watched" } }, adopted: {}, outbox: [] });
let lib = new Lib(persist);
ok(lib.get("s1").epl.length === 9 && lib.episodesDirty(), "an older library: lists read from it, and marked to move out");
lib.save();
const lj = JSON.parse(files["library.json"]), ej = JSON.parse(files["episodes.json"]);
ok(!lj.items.s1.epl && !lj.items.s2.epl && lj.items.s1.eps["1x1"] && ej.eps.s1.length === 9 && ej.eps.s2.length === 12, "first write: library.json without lists, episodes.json with them, ticks kept");
ok(!/Episode 1/.test(files["library.json"]) && files["library.json"].length + files["episodes.json"].length < JSON.stringify(lib.toJSON()).length + 100, "no list text left in library.json, and the two files are no bigger than the old one");
ok(writes[0] === "episodes.json", "the lists are written before the library");
// 2. a later start
lib = new Lib(persist);
ok(lib.get("s1").epl.length === 9 && lib.get("s2").epl.length === 12 && !lib.episodesDirty(), "a later start: lists back on their titles, nothing to rewrite");
writes.length = 0; lib.get("m1").rating = 8; lib.save();
ok(writes.join() === "library.json", "a rating: only library.json written");
// 3. a list refreshed
lib.get("s2").epl = ep(13); ok(lib.episodesDirty(), "a refreshed list is noticed");
writes.length = 0; lib.save(); ok(writes.join() === "episodes.json,library.json" && JSON.parse(files["episodes.json"]).eps.s2.length === 13, "and written");
// 4. a title removed
delete lib.items.s2; ok(lib.episodesDirty(), "a removed title's list is noticed"); lib.save();
ok(!JSON.parse(files["episodes.json"]).eps.s2, "and dropped from episodes.json");
// 5. a change-log line (no list in it) replaces a title: its list still comes from episodes.json
files["library.log"] = JSON.stringify(["s1", { id: "s1", type: "show", title: "Severance", status: "watching", eps: { "1x1": "2024-01-02", "1x2": "2024-01-03" } }]) + "\n";
lib = new Lib(persist);
ok(lib.get("s1").epl.length === 9 && lib.get("s1").eps["1x2"], "a log line: the new tick and the stored list together");
ok(!("epl" in JSON.parse(JSON.stringify(lib.itemStore(lib.get("s1"))))) && lib.get("s1").epl, "a log line is written without the list, the title keeps it");
// 6. the whole library (backups, the website) still has the lists
ok(lib.toJSON().items.s1.epl.length === 9, "toJSON (backups, website) keeps the lists");
// 7. a damaged episodes file: nothing else lost
files["episodes.json"] = '{"v":1,"eps":{"s1":[[1,1,'; files["library.log"] = "";
lib = new Lib(persist);
ok(lib.get("s1").eps["1x1"] && !lib.get("s1").epl && lib.get("m1").rating === 8, "a torn episodes file: ticks and ratings kept, lists fetched again later");
// 8. without the split (the website, tests): exactly as before
const plain = { load: () => files["library.json"], save: t => { files.plain = t; } }; const p = new Lib(plain); p.get("s1").epl = ep(2); p.save();
ok(JSON.parse(files.plain).items.s1.epl.length === 2, "without episodes.json (the website): lists stay inside library.json");
console.log("ALL OK");
