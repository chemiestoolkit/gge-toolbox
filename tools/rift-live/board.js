// board.js — the live rift board: what to do now, in big type. Reads the
// board your alliance's rift board keeps in Discord every ~2.5 s; the wall and
// landing countdowns tick every second in between.
(function () {
  "use strict";
  var L = window.RiftLive, U = L.ui, esc = U.esc, clock = U.clock;
  var $ = function (id) { return document.getElementById(id); };
  var SIDE = { L: "Left", M: "Front", R: "Right" };
  var troops = function (n) { return n == null ? "" : n >= 1000 ? Math.round(n / 1000) + "k" : String(n); };
  var num = function (n) { return Number(n || 0).toLocaleString(); };
  var last = null;

  function banner(cls, big, small) {
    return '<div class="rb-banner ' + cls + '">' + big + (small ? "<small>" + small + "</small>" : "") + "</div>";
  }

  function render() {
    if (!last) return;
    var d = last.data, age = last.age, b = L.base(age);
    var until = function (s) { return b + (s || 0) * 1000; };
    var keepOpen = $("rb-more") && $("rb-more").open;
    var r = d.rift;
    var me = L.me().toLowerCase();
    var from = d.name ? esc(d.name) : "your alliance's board";
    if (!r) {
      $("rl-title").innerHTML = U.dot(age, false) + "🌀 Live rift board<small>no Rift Raid running · " + from
        + " · " + U.ago(age) + "</small>";
      $("rl-body").innerHTML = '<div class="rl-off">No Rift Raid running right now.<br>'
        + "This board comes alive when the rift is on.</div>";
      return;
    }
    var parts = [];
    var ends = r.ends_in_h != null ? "event ends in " + r.ends_in_h + " h" : "";
    var stale = age > 20;
    var status = " · " + (stale ? "last update " : "updated ") + U.ago(age);

    if (r.state === "pick") {
      $("rl-title").innerHTML = U.dot(age, true) + "🌀 Rift Raid<small>no boss up · " + esc(ends) + status + "</small>";
      var next = (r.choices || []).map(function (c) {
        return esc(c.boss) + " " + (c.next_level ? "L" + esc(c.next_level) : "done");
      }).join(" · ");
      parts.push(banner("info", r.beaten ? "🏆 " + esc(r.beaten.boss) + " L" + esc(r.beaten.level) + " beaten" : "🌀 No boss up",
        "waiting for your leader to pick: " + next));
    } else {
      $("rl-title").innerHTML = U.dot(age, true) + "🌀 " + esc(r.boss) + " · L" + esc(r.level)
        + "<small>stage " + esc(r.stage == null ? "?" : r.stage) + "/" + esc(r.stages) + (r.final ? " (last)" : "")
        + " · " + esc(ends) + status + "</small>";
      var up = Object.entries(r.walls || {}).filter(function (x) { return x[1].pl > 0; });
      var breach = r.breach || [];
      var e = r.enough;
      var goal = r.final ? "the boss falls" : "the stage ends";
      var nb = r.next_breaker;
      if (up.length && !breach.length)
        parts.push(banner("bad", "🧱 WALLS UP — break one first",
          up.map(function (x) { return SIDE[x[0]] + " " + x[1].pl + "%"; }).join(" · ")
          + (nb ? " · next wall-breaker: " + esc(nb.who) + " (" + esc(nb.tools) + ') in <span data-until="'
            + until(nb.in) + '">' + clock(nb.in - age) + "</span>" : " · no wall-breaker in the air")
          + (r.rising ? " · health climbs while hits land on them" : "")));
      else if (e && e.enough)
        parts.push(banner("ok", "✅ ENOUGH OUT · " + goal + " at hit #" + esc(e.hit),
          'in <span data-until="' + until(e.lands_at_in) + '">' + clock(e.lands_at_in - age) + "</span>"
          + (e.late_hit && e.early_hit !== e.late_hit ? " (between hit #" + esc(e.early_hit) + " and #" + esc(e.late_hit) + ")" : "")
          + (e.late_hit == null ? " · weak hits might not be enough" : "")
          + (e.spare > 0 ? " · " + e.spare + " more after it " + (r.final ? "hit nothing" : "meet new walls") : "")));
      else if (e)
        parts.push(banner("warn", "⏳ NEED ~" + esc(e.more) + " MORE HIT" + (e.more === 1 ? "" : "S"),
          esc(e.in_flight) + " in the air · then " + goal));
      else
        parts.push(banner("info", "🌀 Reading the boss…", "the board counts the hits needed once it has seen the boss's eggs"));
      if (r.breach_closes_first && r.breach_closes_in != null)
        parts.push(banner("warn", "⚠️ " + breach.map(function (s) { return SIDE[s]; }).join(" + ") + ' breach shuts in <span data-until="'
          + until(r.breach_closes_in) + '">' + clock(r.breach_closes_in - age) + "</span> — before " + goal,
          "then it lays " + num(r.eggs_per_wall) + " eggs and has to be broken again"
          + (r.extra_if_shut ? " · about +" + r.extra_if_shut + " hits if it does" : "")));
    }
    if (stale)
      parts.push('<p class="gs-warn">🕒 No update for ' + clock(age) + " — the board sending this may have lost the game. "
        + "Times below are from then.</p>");

    if (r.state !== "pick") {
      var top = r.stage_health == null ? 100 : r.stage_health, bottom = r.next_health == null ? 0 : r.next_health;
      var frac = Math.max(0, Math.min(1, (r.hp - bottom) / Math.max(0.01, top - bottom)));
      parts.push('<div class="rb-hp"><div class="row"><div class="v">' + esc(r.hp) + "%</div>"
        + '<div class="k">' + (r.final ? "boss falls at 0%" : "next stage at " + esc(bottom) + "%")
        + (r.walls_back_at_stage && !r.final ? "<br>walls come back then" : "") + "</div></div>"
        + '<div class="bar"><i style="width:' + (frac * 100).toFixed(1) + '%"></i></div>'
        + (r.rising ? '<div class="rising">▲ health is rising — ' + (r.rising_why === "walls" ? "hits are landing on walls" : "the eggs are hatching faster than clears") + "</div>" : "")
        + "</div>");

      var w = ["L", "M", "R"].filter(function (s) { return (r.walls || {})[s]; });
      if (w.length) {
        var total = r.wall_regen || 600;
        parts.push('<div class="rift-walls">' + w.map(function (s) {
          var v = r.walls[s];
          if (v.pl > 0)
            return '<div class="rift-wall up' + (breach.length ? " held" : "") + '"><div class="k">' + SIDE[s] + "</div>"
              + '<div class="t">' + (breach.length ? "" : "UP ") + esc(v.pl) + "%</div></div>";
          var left = (v.back_in || 0) - age;
          return '<div class="rift-wall down' + (left <= 120 ? " soon" : "") + '" data-total="' + total + '">'
            + '<div class="k">' + SIDE[s] + " · down</div>"
            + '<div class="t" data-until="' + until(v.back_in) + '" data-wall="1">' + clock(left) + "</div>"
            + '<div class="rift-bar"><i style="width:' + Math.max(0, Math.min(100, 100 * left / total)) + '%"></i></div></div>';
        }).join("") + "</div>");
      }

      var send = r.send ? r.send.send : null;
      var mine = me ? (r.flying || []).filter(function (f) { return String(f.who).toLowerCase() === me; }).length : 0;
      parts.push('<div class="rb-tiles">'
        + '<div class="rb-tile"><div class="v">' + (r.to_stage != null ? "~" + esc(r.to_stage) : "?") + "</div>"
        + '<div class="k">courtyard hits to ' + (r.final ? "kill" : "next stage") + "</div></div>"
        + '<div class="rb-tile ' + (send || "") + '"><div class="v">' + (send ? send.toUpperCase() : "?") + "</div>"
        + '<div class="k">send' + (r.send ? " · " + esc(r.send.edge_pct) + "% weaker" : "") + "</div></div>"
        + '<div class="rb-tile"><div class="v">' + (r.flying || []).length + (r.flying_cut ? "+" + r.flying_cut : "") + "</div>"
        + '<div class="k">in the air' + (mine ? " · " + mine + " yours" : "") + "</div></div></div>");
    }

    var fl = r.flying || [];
    if (fl.length) {
      var tag = { courtyard: "", walls_up: "⚠️ no breach", after_stage: "⚠️ new walls", no_boss: "⚠️ nothing",
                  breaker: "🧱 on the wall" };
      var kit = function (f) {
        return [f.tools ? '<b class="rb-tools' + (f.tools_wasted ? " wasted" : "") + '" title="'
          + (f.tools_wasted ? "its wall is already down when it lands" : "wall tools") + '">🧱 ' + esc(f.tool_sides) + "</b>" : ""]
          .concat((f.timers || []).map(function (x) { return '<b class="rb-timer">⏱ ' + esc(x) + "</b>"; }))
          .concat((f.kills || []).map(function (x) { return '<b class="rb-kill">🥚 ' + esc(x) + "</b>"; }))
          .filter(Boolean).join(" ");
      };
      parts.push('<div class="rb-air"><h2>In the air</h2><ol>' + fl.map(function (f) {
        var mineHit = me && String(f.who).toLowerCase() === me;
        var k = kit(f);
        return '<li class="' + (mineHit ? "mine" : "") + (f.ends_stage ? " ends" : "")
          + (["after_stage", "no_boss"].indexOf(f.verdict) >= 0 ? " late" : "") + (f.tools ? " breaker" : "")
          + '" title="' + esc(f.why || "") + '">'
          + '<span class="t" data-until="' + until(f.lands_in) + '" data-land="1">' + clock(f.lands_in - age) + "</span>"
          + '<span class="w">' + (mineHit ? "★ " : "") + esc(f.who) + " <small>" + esc(troops(f.size))
          + (f.commander ? " · " + esc(f.commander) : "") + "</small>"
          + (k ? '<span class="rb-kit">' + k + "</span>" : "") + "</span>"
          + '<span class="tag">' + (f.ends_stage ? (r.final ? "🏁 kill" : "🏁 stage") : "") + (tag[f.verdict] || "") + "</span></li>";
      }).join("") + "</ol>"
        + (r.flying_cut ? '<p class="rb-cut">+' + r.flying_cut + " later hits not shown (too many to send)</p>" : "")
        + "</div>");
    }

    var more = [];
    if (r.net_per_hit != null) {
      var eggs = Object.entries(r.dormant || {}).map(function (x) { return num(x[1]) + " " + esc(x[0]); }).join(" + ");
      more.push("<p>🧮 Hits take ~" + esc(r.clear_rate) + "% of the courtyard (" + num(r.clear) + " each"
        + (r.clear_rate_hits >= 10 ? ", last " + esc(r.clear_rate_hits) + " hits" : ", assumed full until 10 have landed") + ")"
        + (r.pace_per_min ? " · " + esc(r.pace_per_min) + " hits a minute" : "") + " · "
        + "hatching puts back " + esc(r.hatch_per_hit) + "% · net " + (r.net_per_hit > 0 ? "−" : "+") + esc(Math.abs(r.net_per_hit)) + "% a hit"
        + (eggs ? " · reserve: " + eggs : "") + "</p>");
    }
    if (r.to_beat != null && !r.final) more.push("<p>🎯 ~" + esc(r.to_beat) + " courtyard hits to beat the level (plus re-breaking the walls each stage)</p>");
    if (r.send) more.push("<p>⚔️ Courtyard melee defence " + num(r.send.melee_def) + " vs ranged " + num(r.send.ranged_def)
      + (r.courtyard_from === "seen" ? " (from the attack screen)" : " (estimated)") + "</p>");
    if ((r.recalled || []).length)
      more.push("<p>↩️ Called back: " + r.recalled.map(function (x) {
        return esc(x.who) + (x.commander ? " (" + esc(x.commander) + ")" : "");
      }).join(" · ") + "</p>");
    var p = r.points || {};
    if (p.alliance != null || p.reward_min) more.push("<p>🏅 Alliance points " + num(p.alliance)
      + (p.reward_min ? " · boss rewards need " + num(p.reward_min) + " points on this level" : "") + "</p>");
    var q = r.qualified;
    if (q) more.push("<p>🏅 Qualified on this level: " + q.yes + " of " + q.members + (q.maybe ? " (+" + q.maybe + " maybe)" : "")
      + " · needs " + num(q.min) + " points · " + q.scored + ' have scored · <a href="members.html">who</a></p>');
    more.push("<p>📡 From " + from + " · " + (stale ? "last update " : "updated ") + U.ago(age) + "</p>");
    parts.push('<details class="rl-more" id="rb-more"' + (keepOpen ? " open" : "") + "><summary>More</summary>" + more.join("") + "</details>");

    $("rl-body").innerHTML = parts.join("");
    tick();
  }

  function tick() {
    document.querySelectorAll("[data-until]").forEach(function (el) {
      var left = (Number(el.dataset.until) - Date.now()) / 1000;
      if (el.dataset.land) {
        el.textContent = left > 0 ? clock(left) : "landed";
        return;
      }
      el.textContent = left > 0 ? clock(left) : (el.dataset.wall ? "back now" : "now");
      var card = el.closest(".rift-wall");
      if (card) {
        card.classList.toggle("soon", left > 0 && left <= 120);
        var bar = card.querySelector(".rift-bar > i");
        if (bar) bar.style.width = Math.max(0, Math.min(100, 100 * left / Number(card.dataset.total || 600))) + "%";
      }
    });
  }

  if (!L.key()) { $("rl-title").innerHTML = "🌀 Live rift board<small>needs your alliance's link</small>"; U.noLink($("rl-body")); return; }
  $("rl-foot").innerHTML = U.meRow();
  U.wireMe(render);
  L.poll("board", 2.5, function (got) {
    if (got.data) { last = got; render(); return; }
    if (got.gone) {
      $("rl-title").innerHTML = "🌀 Live rift board<small>the link stopped working</small>";
      U.noLink($("rl-body"), got.error);
    } else if (got.error && !last) {
      $("rl-title").innerHTML = "🌀 Live rift board<small>" + esc(got.error) + "</small>";
    }
  });
  setInterval(tick, 1000);   // countdowns between readings (each reading brings its own age)
})();
