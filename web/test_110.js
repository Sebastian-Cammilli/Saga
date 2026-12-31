// 0.9.11, the logic: the country a new install starts with, a pasted Gemini key, how long a turned-down key is left
// alone, the diary's order, Trakt progress worked out in slices. Made-up data only. Run: node test_110.js
const ls = {}; globalThis.localStorage = { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: k => { delete ls[k]; } };
const C = require("./core.js"); require("./setup.js");
const Activity = require("./activity.js");
const ok = (c, m) => { if (!c) { console.error("FAIL: " + m); process.exit(1); } console.log("ok  " + m); };
const S = globalThis.SagaSetup;
(async () => {
  // ---- country
  ok(S.guessRegion("Europe/Rome", ["en-US"]) === "IT" && S.guessRegion("Europe/London", ["en-US"]) === "GB", "the time zone comes before the phone's language");
  ok(S.guessRegion("Etc/UTC", ["fr-CA"]) === "CA" && S.guessRegion("", ["zh-Hant-TW"]) === "TW", "with no known time zone, the language's country");
  ok(S.guessRegion("Etc/UTC", ["en"]) === "US" && S.guessRegion(undefined, undefined) === "US" && S.guessRegion("Australia/Perth", []) === "AU", "nothing known: a country anyway, not Italy");
  const l = S.countryList("it", "is"); ok(l.length === S.COUNTRIES.length && l.find(x => x[0] === "IT")[1] === "Italia", "the list has names in the app's language");
  ok(S.countryList("en", "qa").some(x => x[0] === "QA"), "a country saved before that isn't on the list stays selectable");

  // ---- a pasted key
  const K1 = "AIza" + "Ab3-_".repeat(7), K2 = "AQ." + "Zy9_x".repeat(10);
  for (const [raw, want] of [[` ${K1}\n`, K1], [`"${K1}"`, K1], [`GEMINI_API_KEY=${K1}`, K1], [`x-goog-api-key: ${K2}`, K2], [K2.slice(0, 20) + "\n  " + K2.slice(20), K2], ["\u200b" + K2 + "\ufeff", K2],
    [`https://example.com/v1beta/models?key=${K1}`, K1], [`“${K2}”`, K2], ["", ""], ["something-else", "something-else"]]) ok(C.cleanGeminiKey(raw) === want, "cleaned: " + JSON.stringify(raw).slice(0, 40));
  ok(!C.geminiKeyLooks(K1) && !C.geminiKeyLooks(K2) && !C.geminiKeyLooks(""), "right-looking keys pass");
  ok(/39 characters/.test(C.geminiKeyLooks(K1.slice(0, 30))) && /missing/.test(C.geminiKeyLooks("AQ.abcdef...xyz")), "a cut-short key is pointed out");
  ok(/Claude/.test(C.geminiKeyLooks("sk-ant-made-up")) && /another service/.test(C.geminiKeyLooks("gsk_madeup")) && /sign-in/.test(C.geminiKeyLooks("1-a.apps.googleusercontent.com")), "a key of another service is pointed out");
  let sent = []; const http = async (m, u, o) => { sent.push(o.headers["x-goog-api-key"]); return { status: 401, headers: {}, body: JSON.stringify({ error: { message: "Invalid credentials", status: "UNAUTHENTICATED", details: [{ reason: "ACCESS_TOKEN_TYPE_UNSUPPORTED" }] } }) }; };
  let err = ""; try { await C.testGemini(http, ` "${K2}" `, "auto"); } catch (e) { err = e.message; }
  ok(sent[0] === K2 && /copy it again/.test(err) && /few minutes ago/.test(err), "the clean key is sent and the 401 says what to do");
  sent = []; try { await C.testGemini(http, "sk-ant-made-up", "auto"); } catch (e) { err = e.message; } ok(!sent.length && /Claude/.test(err), "another service's key isn't sent to Google");

  // ---- turned down, but not for ever
  const H = 3600e3, now = Date.now();
  C.markGeminiKey(K1, false); C.markGeminiKey(K1, true);
  ok(C.geminiKeyRejected(K1) && C.geminiKeyRejected(K1, now + 0.9 * H) && !C.geminiKeyRejected(K1, now + 1.1 * H), "first time: left alone for an hour");
  C.markGeminiKey(K1, true); ok(C.geminiKeyRejected(K1, now + 5 * H) && !C.geminiKeyRejected(K1, now + 7 * H), "second time: 6 hours");
  for (let i = 0; i < 5; i++) C.markGeminiKey(K1, true); ok(C.geminiKeyRejected(K1, now + 23 * H) && !C.geminiKeyRejected(K1, now + 25 * H), "then once a day");
  ok(!C.geminiKeyRejected(K2), "another key isn't affected"); C.markGeminiKey(K2, true); ok(!C.geminiKeyRejected(K2, now + 1.1 * H), "a new key starts again from an hour");
  ls.saga_gem_bad = ls.saga_gem_bad.split("@")[0]; ok(!C.geminiKeyRejected(K2), "a mark from 0.9.8 to 0.9.10 (no time) is tried again now");
  ok(!Object.values(ls).join().includes(K2.slice(3, 20)), "the key itself is never saved there");

  // ---- the diary: newest first, whatever the kind; and the same answer as before for Trakt's progress
  const items = [["b", "2024-02-10"], ["a", "2024-03-01"], ["c", "2023-12-31"]].map(([id, d]) => ({ id, type: "movie", title: id, watches: [d], rating: 7, eps: {} }));
  ok(Activity.build({ library: { all: () => items } }).map(e => e.id).join("") === "abc", "the diary is newest first");
  const mix = Array.from({ length: 60 }, (_, i) => ({ id: "s" + i, type: "show", title: "S" + i, rating: i % 3 ? 0 : 9, eps: Object.fromEntries(Array.from({ length: 30 }, (_, e) => [`1:${e + 1}`, `20${10 + (i * e) % 9}-0${1 + e % 9}-1${i % 9}`])) })).concat(items);
  const src = { library: { all: () => mix } }, whole = Activity.build(src); let pauses = 0; const sliced = await Activity.buildAsync(src, async () => { pauses++; }, -1);
  ok(JSON.stringify(whole) === JSON.stringify(sliced) && pauses > 5, "worked out in slices it's the same list");
  ok(JSON.stringify(whole) === JSON.stringify([...whole].sort((a, b) => b.d.localeCompare(a.d) || (b.e || 0) - (a.e || 0))), "in the order it always had");
  const shows = Array.from({ length: 23 }, (_, i) => ({ show: { title: "Show " + i, year: 2000 + i, ids: { tmdb: 100 + i } }, plays: 3, seasons: [{ number: 1, episodes: [{ number: 1, plays: 1, last_watched_at: "2024-01-02T10:00:00Z" }, { number: 2, plays: 0 }] }] }));
  ok(JSON.stringify(await C.watchProgressAsync(shows)) === JSON.stringify(C.watchProgress(shows)), "progress in slices is the same as in one go");
  console.log("ALL OK");
})();
