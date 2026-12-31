// Saga: the first screen on a new install (0.9.11), and what a new install chose by itself.
// A part of app.js, in its own file: it gets what it uses from the rest of the app through A (listed in app.js).
// Installs that already hold data never see any of this and keep every setting they have.
(function (root) {
  "use strict";
  // the country from the phone's time zone (a phone in English is often not in the US), then from its language
  const ZONES = { "Europe/Rome": "IT", "Europe/San_Marino": "IT", "Europe/Vatican": "IT", "Europe/London": "GB", "Europe/Belfast": "GB", "Europe/Dublin": "IE", "Europe/Paris": "FR", "Europe/Berlin": "DE", "Europe/Busingen": "DE",
    "Europe/Madrid": "ES", "Atlantic/Canary": "ES", "Africa/Ceuta": "ES", "Europe/Lisbon": "PT", "Atlantic/Madeira": "PT", "Atlantic/Azores": "PT", "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Luxembourg": "LU",
    "Europe/Zurich": "CH", "Europe/Vienna": "AT", "Europe/Copenhagen": "DK", "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Helsinki": "FI", "Europe/Warsaw": "PL", "Europe/Prague": "CZ", "Europe/Bratislava": "SK",
    "Europe/Budapest": "HU", "Europe/Bucharest": "RO", "Europe/Sofia": "BG", "Europe/Athens": "GR", "Europe/Zagreb": "HR", "Europe/Ljubljana": "SI", "Europe/Belgrade": "RS", "Europe/Tallinn": "EE", "Europe/Riga": "LV",
    "Europe/Vilnius": "LT", "Europe/Malta": "MT", "Asia/Nicosia": "CY", "Europe/Istanbul": "TR", "Europe/Kiev": "UA", "Europe/Kyiv": "UA", "Atlantic/Reykjavik": "IS", "Asia/Tokyo": "JP", "Asia/Seoul": "KR", "Asia/Kolkata": "IN",
    "Asia/Calcutta": "IN", "Asia/Singapore": "SG", "Asia/Hong_Kong": "HK", "Asia/Taipei": "TW", "Asia/Bangkok": "TH", "Asia/Manila": "PH", "Asia/Jakarta": "ID", "Asia/Kuala_Lumpur": "MY", "Asia/Dubai": "AE", "Asia/Jerusalem": "IL",
    "Africa/Johannesburg": "ZA", "Africa/Cairo": "EG", "Pacific/Auckland": "NZ", "America/Sao_Paulo": "BR", "America/Mexico_City": "MX", "America/Bogota": "CO", "America/Santiago": "CL", "America/Lima": "PE",
    "America/Toronto": "CA", "America/Vancouver": "CA", "America/Montreal": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA", "America/Halifax": "CA", "America/Regina": "CA", "America/St_Johns": "CA",
    "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US", "America/Phoenix": "US", "America/Anchorage": "US", "America/Detroit": "US", "America/Boise": "US", "Pacific/Honolulu": "US" };
  const COUNTRIES = "AE AR AT AU BE BG BR CA CH CL CO CY CZ DE DK EE EG ES FI FR GB GR HK HR HU ID IE IL IN IS IT JP KR LT LU LV MT MX MY NL NO NZ PE PH PL PT RO RS SE SG SI SK TH TR TW UA US ZA".split(" ");
  // the game and ebook prices are kept in euros (alerts, targets, history), so only these countries change the shop
  const EURO = new Set("AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" "));
  function guessRegion(zone, languages) {
    const z = String(zone || "");
    if (ZONES[z]) return ZONES[z];
    if (/^Australia\//.test(z)) return "AU";
    if (/^America\/Argentina\//.test(z) || z === "America/Buenos_Aires") return "AR";
    if (/^America\/(Indiana|Kentucky|North_Dakota)\//.test(z)) return "US";
    for (const l of languages || []) { const m = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?-([A-Z]{2})\b/.exec(String(l)); if (m && COUNTRIES.includes(m[1])) return m[1]; }
    return "US";
  }
  function countryList(lang, now) {
    let names = null; try { names = new Intl.DisplayNames([lang === "it" ? "it" : "en"], { type: "region" }); } catch (e) { /* older WebView: the codes */ }
    const nm = c => { try { return (names && names.of(c)) || c; } catch (e) { return c; } };
    const all = COUNTRIES.slice(); const cur = String(now || "").trim().toUpperCase();
    if (cur && !all.includes(cur)) all.push(cur);
    return all.map(c => [c, nm(c)]).sort((a, b) => a[1].localeCompare(b[1]));
  }
  root.SagaSetup = { guessRegion, countryList, COUNTRIES, EURO };

  (root.SagaParts = root.SagaParts || {}).setup = function (A) {
  // kept on this device only (never synced, never in a backup): { at, done, auto: {setting: value Saga chose}, notif }
  const KEY = "saga_setup";
  const rec = () => { try { return JSON.parse(A.lsGet(KEY) || "null"); } catch (e) { return null; } };
  const put = o => { const r = Object.assign(rec() || {}, o); try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) { /* asked again next time */ } return r; };
  const web = () => !!window.__sagaWeb;
  const isNew = () => !!rec();
  const hasData = () => A.lib.all().length > 0 || A.games.games.length > 0 || A.books.books.length > 0 || A.db.items().length > 0;
  // the setup is showing: a new install, not finished, and nothing in it yet
  function pending() { const r = rec(); if (!r || r.done) return false; if (hasData()) { put({ done: Date.now() }); return false; } return true; }

  // a new install: the country of the phone, Italian on an Italian phone, no background checks and no notifications until
  // you say so, Music off until you want it. own: what this build presets, which is left alone.
  function begin(own) {
    const auto = {};
    if (!own.region) { let z = ""; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* the language decides */ }
      A.db.settings.region = auto.region = guessRegion(z, navigator.languages || [navigator.language]); }
    if (!own.bg_enabled) A.db.settings.bg_enabled = auto.bg_enabled = "0";
    if (!Object.keys(A.SH.readJson("features.json") || {}).length) {
      A.setFeature("music", false);
      if (/^it\b/i.test(navigator.language || "")) A.setLang("it");
      A.prefsOut(); auto.prefs_features = A.db.get("prefs_features", "");
    }
    A.db.touch();
    put({ at: Date.now(), auto });
  }
  // The first sync between this phone and a website that already holds your data: nothing was agreed before, and in a
  // conflict the phone wins. So what the phone merely has as a default isn't sent: the website's choice stays.
  const FIXED = new Set(["profile", "client_id", "redirect"]); // these three go together
  function withoutDefaults(text) {
    try {
      const d = JSON.parse(text), auto = (rec() || {}).auto || {}, s = d.settings || {};
      for (const k of Object.keys(s)) if (!FIXED.has(k) && ((k in A.defaults && s[k] === A.defaults[k]) || (k in auto && s[k] === auto[k]))) delete s[k];
      return JSON.stringify(d);
    } catch (e) { return text; }
  }
  // the ones the website didn't have either come back; true when something was put back
  function fillDefaults() {
    let n = 0; const auto = (rec() || {}).auto || {};
    for (const [k, v] of Object.entries(Object.assign({}, A.defaults, auto))) if (!A.db.has(k)) { A.db.settings[k] = v; n++; }
    if (n) A.db.touch();
    return n > 0;
  }
  // a country picked in the setup or in Settings: also for the game and book shops, where prices are in euros
  function regionTo(cc) {
    cc = String(cc || "").trim().toUpperCase(); if (!/^[A-Z]{2}$/.test(cc)) return;
    A.db.set("region", cc);
    if (EURO.has(cc)) {
      if (A.games.settings.region !== cc) { A.games.settings.region = cc; A.games.save(); }
      if (A.books.settings.region !== cc) { A.books.settings.region = cc; A.books.save(); }
    }
  }
  const countrySelect = attrs => { const cur = String(A.db.get("region", "IT") || "IT").trim().toUpperCase();
    return `<select ${attrs} translate="no">${countryList(A.lang(), cur).map(([c, n]) => `<option value="${A.esc(c)}" ${c === cur ? "selected" : ""}>${A.esc(n)}</option>`).join("")}</select>`; };

  const sw = (attrs, on, title, sub) => `<label class="switch setline"><span class="grow"><b>${title}</b>${sub ? `<small class="muted">${sub}</small>` : ""}</span><input type="checkbox" ${attrs} ${on ? "checked" : ""}></label>`;
  function html() {
    const row = (sec, scroll, ic, t, d) => `<button class="setrow" data-action="go" data-sec="settings" data-scroll="${scroll}"><span class="seticon">${A.icon(ic)}</span><span class="grow"><b>${t}</b><small>${d}</small></span>${A.icon("chev")}</button>`;
    return `<div class="setup">
      <header><div class="kicker">Welcome</div><h1>Set up Saga</h1><p class="muted">One minute. Everything here can be changed later in Settings.</p></header>
      <section class="card"><h2>Language and country</h2><div class="setpair">
        <label class="field"><span>App language</span><select data-lang="1"><option value="en" ${A.lang() === "it" ? "" : "selected"}>English</option><option value="it" ${A.lang() === "it" ? "selected" : ""}>Italiano</option></select></label>
        <label class="field"><span>Country</span>${countrySelect('data-setupregion="1"')}</label></div>
        <p class="small muted">The country is for release dates and where to watch.</p></section>
      <section class="card"><h2>What do you want to keep track of?</h2>
        <div class="setline fixed"><span class="grow"><b>Films and series</b><small class="muted">Always on, anime too</small></span>${A.icon("check")}</div>
        ${sw('data-setupfeat="games"', A.secOn("games"), "Games", "Backlog, playthroughs, prices")}
        ${sw('data-setupfeat="books"', A.secOn("books"), "Books", "Books and manga, with the page you're at")}
        ${sw('data-setupfeat="music"', A.secOn("music"), "Music", "Your listening, from Last.fm or Spotify")}
        ${sw('data-setupfeat="dw"', A.secOn("timeline"), "Doctor Who timeline", "Every story, in every medium")}</section>
      ${web() ? "" : `<section class="card"><h2>Notifications</h2>${sw('data-setupnotif="1"', A.db.get("bg_enabled", "1") === "1", "Tell me when something new is out", "New films and seasons of what you follow, checked twice a day. Off unless you turn it on.")}</section>`}
      <section class="card"><h2>Do you already have a list somewhere?</h2><p class="small muted">Optional: you can also start empty and add titles as you go.</p>
        <div class="setlist">${row("settings", "importhub", "upload", "Import a file", "Letterboxd, Goodreads, Steam, MyAnimeList and more, or a Saga backup")}
        ${row("settings", "accounts", "sync", window.SAGA_STORE ? "Connect Trakt" : "Connect Trakt or IMDb", "Your ratings, watchlist and history")}
        ${web() ? "" : row("settings", "website", "box", "Connect my Saga website", "What's already on your website comes to this phone")}</div></section>
      <button class="btn primary block setgo" data-action="setupdone">Start using Saga</button></div>`;
  }
  // shown once on Home when data arrived before the setup asked about notifications
  function notifOffer() {
    const r = rec(); if (!r || r.notif || web() || !hasData()) return "";
    return `<div class="nextbox" style="margin-bottom:12px"><div class="grow small"><b>Tell you when something new is out?</b><div class="muted">New films and seasons of what you follow, as a notification.</div></div><button class="btn small" data-action="setupnotif" data-v="1">Turn on</button><button class="btn quiet small" data-action="setupnotif" data-v="0">No thanks</button></div>`;
  }
  function notif(on) {
    A.db.set("bg_enabled", on ? "1" : "0"); A.db.set("notif_asked", "1"); if (rec()) put({ notif: 1 });
    if (on) A.Native.requestNotifications();
    A.applyBackground(); A.db.flush();
  }
  function act(a, el) {
    if (a === "setupdone") {
      put({ done: Date.now(), notif: 1 }); /* the switch was the question; it's saved as soon as it's touched */
      A.db.set("features_seen", "1"); A.db.flush(); A.render(); window.scrollTo(0, 0); return true;
    }
    if (a === "setupnotif") { notif(el.dataset.v === "1"); A.render(); return true; }
    return false;
  }
  function change(el) {
    const d = el.dataset || {};
    if (d.setupregion) { regionTo(el.value); A.db.flush(); return true; }
    if (d.setupfeat) { A.setFeature(d.setupfeat, el.checked); A.prefsOut(); if (d.setupfeat === "dw" && el.checked) A.dwReady(); A.render(); return true; }
    if (d.setupnotif) { notif(el.checked); return true; }
    return false;
  }
    return { begin, isNew, pending, html, act, change, notifOffer, withoutDefaults, fillDefaults, regionTo, countrySelect, put };
  };
})(typeof window !== "undefined" ? window : globalThis);
