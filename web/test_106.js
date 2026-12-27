// 0.9.8: a Gemini key Google turns down is remembered (by a fingerprint, never the key) and not tried again on its
// own; another key, or the same key passing the test, clears it. Run: node test_106.js
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const C = require("./core.js");
const ok = (c, m) => { if (!c) { console.error("FAIL " + m); process.exit(1); } console.log("ok  " + m); };
const KEY = "AQ.Ab8_test_key_not_real_000000000000", OTHER = "AIzaSy_another_test_key_000000000000";
const rejecting = async () => ({ status: 401, headers: {}, body: JSON.stringify({ error: { code: 401, status: "UNAUTHENTICATED", message: "API key not valid. Please pass a valid API key.", details: [{ reason: "ACCESS_TOKEN_TYPE_UNSUPPORTED" }] } }) });
(async () => {
  ok(!C.geminiKeyRejected(KEY), "a new key isn't marked");
  let err = null; try { await C.testGemini(rejecting, KEY, "gemini-2.5-flash"); } catch (e) { err = e; }
  ok(err && /401/.test(err.message), "Google's 401 still reaches the caller: " + (err && err.message.slice(0, 40)));
  ok(C.geminiKeyRejected(KEY), "the turned-down key is remembered");
  ok(!Object.values(store).some(v => v.includes("AQ.Ab8")), "only a fingerprint is stored, never the key");
  ok(!C.geminiKeyRejected(OTHER), "another key isn't affected");
  const okHttp = async (m, u) => /models\?|\/models$/.test(u) && m === "GET" ? { status: 200, headers: {}, body: JSON.stringify({ models: [{ name: "models/gemini-2.5-flash", supportedGenerationMethods: ["generateContent"] }] }) }
    : { status: 200, headers: {}, body: JSON.stringify({ candidates: [{ content: { parts: [{ text: '["ok"]' }] } }] }) };
  const r = await C.testGemini(okHttp, KEY, "gemini-2.5-flash");
  ok(r && !C.geminiKeyRejected(KEY), "the key passing the test clears the mark");
  const quota = async () => ({ status: 429, headers: {}, body: JSON.stringify({ error: { code: 429, status: "RESOURCE_EXHAUSTED", message: "Quota exceeded per day" } }) });
  try { await C.testGemini(quota, KEY, "gemini-2.5-flash"); } catch (e) { /* expected */ }
  ok(!C.geminiKeyRejected(KEY), "a used-up quota doesn't mark the key");
  console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1); });
