// feed.js — reads the live rift board your alliance's board keeps in a Discord
// channel. The link you were sent ends in #k=… : this browser keeps it (and
// takes it out of the address bar), then reads the channel's messages straight
// from Discord every couple of seconds. Nothing goes anywhere else.
(function () {
  "use strict";
  var KEY = "riftLiveKey", ME = "riftLiveMe";
  var KINDS = ["board", "members", "history"];
  var SHAPE = /^(\d+)\.([\w-]+)\.(\d+)\.(\d+)\.(\d+)$/;
  var API = "https://discord.com/api/v10";
  // a copy of the site on this computer can read a pretend Discord (tests)
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) && localStorage.getItem("riftLiveApi"))
    API = localStorage.getItem("riftLiveApi");

  function fromHash() {
    var m = /[#&]k=([^&]+)/.exec(location.hash || "");
    if (!m) return;
    var k = decodeURIComponent(m[1]).trim();
    if (SHAPE.test(k)) localStorage.setItem(KEY, k);
    // the link holds the channel's webhook: keep it out of the address bar
    history.replaceState(null, "", location.pathname + location.search);
  }

  function key() {
    var k = localStorage.getItem(KEY) || "";
    var m = SHAPE.exec(k);
    if (!m) return null;
    return { hook: API + "/webhooks/" + m[1] + "/" + m[2],
             ids: { board: m[3], members: m[4], history: m[5] } };
  }

  function setLink(text) {
    var m = /k=([\d]+\.[\w-]+\.\d+\.\d+\.\d+)/.exec(String(text || ""));
    if (!m) return false;
    localStorage.setItem(KEY, m[1]);
    return true;
  }

  function b64(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function inflate(bytes) {
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return JSON.parse(await new Response(stream).text());
  }

  // Discord's clock (its Date header, to the second) against this one
  var skew = 0, skewSeen = false;
  function noteDate(h) {
    var t = Date.parse(h || "");
    if (!isNaN(t)) {
      var s = t + 500 - Date.now();
      skew = skewSeen ? skew * 0.7 + s * 0.3 : s;
      skewSeen = true;
    }
  }

  // one read: {data, age} — or {error, gone, retry}
  async function read(kind) {
    var k = key();
    if (!k) return { error: "nolink" };
    var r;
    try {
      r = await fetch(k.hook + "/messages/" + k.ids[kind], { cache: "no-store" });
    } catch (e) {
      return { error: "Can't reach Discord — check the connection.", retry: 5 };
    }
    noteDate(r.headers.get("Date"));
    if (r.status === 429) {
      var j = {};
      try { j = await r.json(); } catch (e) { /* fine */ }
      return { error: null, retry: Number(r.headers.get("Retry-After") || j.retry_after || 2) + 0.2 };
    }
    if (r.status === 404 || r.status === 401) {
      return { error: "This link doesn't work any more — ask for the new one.", gone: true };
    }
    if (!r.ok) return { error: "Discord said " + r.status + ".", retry: 5 };
    var msg = await r.json();
    var text = (msg.embeds || []).map(function (e) { return e.description || ""; }).join("");
    try {
      var data = await inflate(b64(text));
      // when Discord stored it, by Discord's own clock: the sending computer's
      // clock can be minutes out, which made a fresh board look stale
      var sent = Date.parse(msg.edited_timestamp || msg.timestamp || "") / 1000;
      var at = isNaN(sent) ? Number(data.at || 0) : sent;
      return { data: data, age: Math.max(0, (Date.now() + skew) / 1000 - at) };
    } catch (e) {
      return { error: "The board's data couldn't be read.", retry: 10 };
    }
  }

  // read one kind every `every` seconds (slower while the tab is hidden)
  function poll(kind, every, cb) {
    var stop = false, timer = null, busy = false, slept = false;
    async function go() {
      if (stop || busy) return;
      busy = true;
      clearTimeout(timer);
      var got = await read(kind);
      busy = false;
      cb(got);
      if (got.gone || got.error === "nolink") return;
      var wait = got.retry != null ? got.retry : every * (0.85 + Math.random() * 0.3);
      slept = document.hidden && wait < 15;
      if (slept) wait = 15;
      timer = setTimeout(go, wait * 1000);
    }
    go();
    // back on the tab after a slow spell: read now
    document.addEventListener("visibilitychange", function () { if (!document.hidden && slept) go(); });
    return function () { stop = true; clearTimeout(timer); };
  }

  // the time on this computer when a reading `age` seconds old was taken
  function base(age) { return Date.now() - age * 1000; }

  function me() { return (localStorage.getItem(ME) || "").trim(); }
  function setMe(v) { localStorage.setItem(ME, String(v || "").trim()); }
  function forget() { localStorage.removeItem(KEY); }

  // -- bits both pages show ---------------------------------------------------- //
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function clock(s) {
    if (s == null) return "–";
    s = Math.max(0, Math.round(s));
    if (s >= 3600) return Math.floor(s / 3600) + "h " + String(Math.floor(s % 3600 / 60)).padStart(2, "0") + "m";
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function ago(s) {
    if (s == null) return "";
    s = Math.round(s);
    return s < 90 ? s + " s ago" : s < 5400 ? Math.round(s / 60) + " min ago" : (s / 3600).toFixed(1) + " h ago";
  }
  // green while it's fresh; amber when it hasn't moved for a while; red when its game is gone
  function dot(age, live) {
    var cls = age > 600 ? "dead" : age > (live ? 20 : 900) ? "stale" : "";
    return '<i class="rl-live ' + cls + '"></i>';
  }
  function noLink(el, msg) {
    el.innerHTML = '<div class="rl-off">' + (msg ? esc(msg) + "<br><br>" : "")
      + "This board shows your alliance's rift live, from the link one of your leaders shares "
      + "(it ends in <b>#k=…</b>). Open that link once and this browser remembers it — or paste it here:"
      + '<div class="rl-paste"><input id="rl-link" placeholder="paste the link" autocomplete="off" />'
      + '<button id="rl-use">Use it</button></div></div>';
    document.getElementById("rl-use").onclick = function () {
      if (setLink(document.getElementById("rl-link").value)) location.reload();
      else document.getElementById("rl-link").value = "that isn't the board's link";
    };
  }
  // ★ your own hits / your own row: the name you play as
  function meRow() {
    return '<p class="rl-me">★ Your name in the game: <input id="rl-me" value="' + esc(me())
      + '" placeholder="to star your hits" autocomplete="off" /> <button id="rl-forget">Forget this board\'s link</button></p>';
  }
  function wireMe(onChange) {
    var i = document.getElementById("rl-me");
    if (i) i.onchange = function () { setMe(i.value); onChange(); };
    var f = document.getElementById("rl-forget");
    if (f) f.onclick = function () {
      if (confirm("Forget the link? You'll need it again to see the board.")) { forget(); location.reload(); }
    };
  }

  fromHash();
  // a new link opened in a tab that already has the page: use it
  window.addEventListener("hashchange", function () {
    if (/[#&]k=/.test(location.hash)) { fromHash(); location.reload(); }
  });
  window.RiftLive ={ key: key, setLink: setLink, read: read, poll: poll, base: base,
                      me: me, setMe: setMe, forget: forget, KINDS: KINDS,
                      ui: { esc: esc, clock: clock, ago: ago, dot: dot, noLink: noLink,
                            meRow: meRow, wireMe: wireMe } };
})();
