// members.js — who has qualified for the rift's boss rewards. A member
// qualifies on a level when the points they scored ON it reach the level's
// minimum: their total now minus their total when the level began. Your
// alliance's board reads the member list; this page reads that every 5 s.
(function () {
  "use strict";
  var L = window.RiftLive, U = L.ui, esc = U.esc;
  var $ = function (id) { return document.getElementById(id); };
  var num = function (n) { return Number(n || 0).toLocaleString(); };
  var filter = "all", search = "", cur = null, hist = null;

  // the rule (the board's own): ✓ only when even the low end reaches the minimum
  function status(lo, hi, need) {
    if (!need) return lo > 0 ? "yes" : (hi > 0 ? "maybe" : "no");
    if (lo >= need) return "yes";
    if (hi < need) return "no";
    return "maybe";
  }
  var ORDER = { yes: 0, maybe: 1, no: 2 };

  function level(m, me) {
    var lv = m.level;
    if (!lv) return null;
    var need = lv.min;
    var rows = (lv.rows || []).map(function (x) {
      var name = m.n[x[0]], lo = x[3] || 0, hi = x[4] == null ? lo : x[4];
      var q = status(lo, hi, need);
      return { name: name, me: !!me && name.toLowerCase() === me, rank: x[1], total: x[2], points: lo,
               points_hi: hi, exact: lo === hi, q: q, short: need && q !== "yes" ? Math.max(0, need - lo) : 0 };
    });
    rows.sort(function (a, b) {
      return ORDER[a.q] - ORDER[b.q] || b.points - a.points || (b.total || 0) - (a.total || 0)
        || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
    var counts = { yes: 0, maybe: 0, no: 0 };
    rows.forEach(function (r) { counts[r.q]++; });
    return Object.assign({}, lv, { rows: rows, counts: counts,
      scored: rows.filter(function (r) { return r.points_hi > 0; }).length });
  }

  function past(h) {
    if (!h || !h.data) return [];
    return (h.data.past || []).map(function (x) {
      var by = {}, counts = { yes: 0, maybe: 0, no: 0 };
      (x.p || []).forEach(function (c, i) {
        if (c == null) return;
        var lo = Array.isArray(c) ? c[0] : c, hi = Array.isArray(c) ? c[1] : c;
        var q = status(lo, hi, x.min);
        counts[q]++;
        by[h.data.n[i]] = { q: q, points: lo, points_hi: hi };
      });
      return Object.assign({}, x, { by: by, counts: counts });
    });
  }

  var label = function (x) { return x ? esc(x.boss) + " L" + esc(x.level) : ""; };
  var points = function (r) { return r.exact ? num(r.points) : num(r.points) + "–" + num(r.points_hi); };
  function verdict(r, need) {
    if (r.q === "yes") return "✓ qualified";
    if (r.q === "maybe") return "maybe · " + num(r.short) + " short at worst";
    return need ? "needs " + num(r.short) : "not yet";
  }

  function render() {
    if (!cur) return;
    var d = cur.data, age = cur.age, me = L.me().toLowerCase();
    var lv = level(d, me), pst = past(hist), parts = [];
    var stale = d.active && age > 30;
    var when = (stale ? " · last update " : " · updated ") + U.ago(age);
    $("rl-title").innerHTML = U.dot(age, d.active) + "🏅 Who qualified<small>" + (lv ? label(lv) + " · needs " + num(lv.min)
      + " points on this level" : d.picking ? "no boss up — the leader is picking the next" : d.active ? "waiting for the boss"
      : "no Rift Raid running") + when + "</small>";

    if (lv) {
      var c = lv.counts;
      if (!lv.rows.length) {
        parts.push('<div class="rm-banner info">Reading the member list…<small>' + (d.waiting
          ? "a boss just fell — reading everyone's points for the line between the levels"
          : "the first reading on this level comes within a minute") + "</small></div>");
      } else {
        parts.push('<div class="rm-banner ' + (c.yes ? "ok" : "warn") + '">' + num(c.yes) + " of " + num(lv.rows.length) + " qualified"
          + "<small>" + (c.maybe ? num(c.maybe) + " maybe · " : "") + num(lv.scored) + " have scored on this level · read "
          + U.ago((lv.reading_s || 0) + age) + "</small></div>");
      }
      var notes = [];
      if (!lv.watched)
        notes.push("This level began before the board was reading the list, so each member's points are shown from what's certain (since the first reading) up to what's possible. ✓ is certain; “maybe” could already be over the line.");
      else if (!lv.exact_start && lv.rows.some(function (r) { return !r.exact; }))
        notes.push("The list was read just after this level began, so a few members' points are a range: ✓ is certain either way.");
      if (stale) notes.push("🕒 No update for " + U.clock(age) + " — the board sending this may have lost the game.");
      if (notes.length) parts.push('<p class="rl-note">' + notes.map(esc).join("<br>") + "</p>");

      if (lv.rows.length) {
        parts.push('<div class="rm-bar">' + ["all", "yes", "not"].map(function (f) {
          return '<button data-f="' + f + '" class="' + (filter === f ? "on" : "") + '">'
            + { all: "All", yes: "✓ Qualified", not: "Not yet" }[f] + "</button>";
        }).join("") + '<input id="rm-q" placeholder="find a member" value="' + esc(search) + '" autocomplete="off" /></div>');
        var need = lv.min || 0;
        var rows = lv.rows.filter(function (r) {
          return (filter === "all" || (filter === "yes") === (r.q === "yes"))
            && (!search || r.name.toLowerCase().indexOf(search.toLowerCase()) >= 0);
        });
        parts.push('<ol class="rm-list"><li class="head"><span>Member</span><span class="p">This level</span><span class="q">Needs ' + num(need) + "</span></li>"
          + rows.map(function (r) {
            return '<li class="' + r.q + (r.me ? " me" : "") + '"><span class="n">' + (r.me ? "★ " : "") + esc(r.name)
              + "<small>" + num(r.total) + " total</small></span>"
              + '<span class="p">' + points(r) + '<i><b style="width:' + (need ? Math.min(100, 100 * r.points / need) : 0) + '%"></b></i></span>'
              + '<span class="q">' + verdict(r, need) + "</span></li>";
          }).join("")
          + (rows.length ? "" : '<li><span class="n">nobody here</span></li>') + "</ol>");
      }
    } else if (!pst.length) {
      parts.push('<div class="rl-off">' + (d.active ? "Nothing read yet — the member list comes in once a boss is up."
        : "No Rift Raid running.") + "</div>");
    }

    if (pst.length) {
      // every earlier level of this run: who made each one
      var names = Object.keys(pst.reduce(function (a, x) { Object.assign(a, x.by); return a; }, {}));
      var made = function (n) { return pst.filter(function (x) { return (x.by[n] || {}).q === "yes"; }).length; };
      names.sort(function (a, b) { return made(b) - made(a) || a.localeCompare(b); });
      var shown = names.filter(function (n) { return !search || n.toLowerCase().indexOf(search.toLowerCase()) >= 0; });
      var cols = pst.slice().reverse();
      parts.push("<h2>Earlier levels this run" + (hist.data.past_cut ? " (the " + hist.data.past_cut + " oldest left out)" : "")
        + '</h2><div class="rm-grid"><table><thead><tr><th>Member</th>'
        + cols.map(function (x) {
          return "<th>L" + esc(x.level) + "<small>" + esc(x.boss) + "</small><small>" + num(x.counts.yes) + " ✓ · needs " + num(x.min) + "</small></th>";
        }).join("") + "</tr></thead><tbody>"
        + shown.map(function (n) {
          return '<tr class="' + (me && n.toLowerCase() === me ? "me" : "") + '"><td>' + (me && n.toLowerCase() === me ? "★ " : "") + esc(n) + "</td>"
            + cols.map(function (x) {
              var c = x.by[n];
              if (!c) return '<td class="no">–</td>';
              var pts = c.points === c.points_hi ? num(c.points) : num(c.points) + "–" + num(c.points_hi);
              return '<td class="' + c.q + '" title="' + pts + ' points">' + (c.q === "yes" ? "✓" : c.q === "maybe" ? "?" : "·") + " " + pts + "</td>";
            }).join("") + "</tr>";
        }).join("") + "</tbody></table></div>");
    }

    var qi = $("rm-q"), had = qi && document.activeElement === qi, at = had ? qi.selectionStart : 0;
    $("rl-body").innerHTML = parts.join("");
    document.querySelectorAll(".rm-bar button").forEach(function (b) {
      b.onclick = function () { filter = b.dataset.f; render(); };
    });
    var nq = $("rm-q");
    if (nq) {
      nq.oninput = function () { search = nq.value; render(); };
      if (had) { nq.focus(); nq.setSelectionRange(at, at); }
    }
  }

  if (!L.key()) { $("rl-title").innerHTML = "🏅 Who qualified<small>needs your alliance's link</small>"; U.noLink($("rl-body")); return; }
  $("rl-foot").innerHTML = U.meRow();
  U.wireMe(render);
  function gone(got) {
    $("rl-title").innerHTML = "🏅 Who qualified<small>the link stopped working</small>";
    U.noLink($("rl-body"), got.error);
  }
  L.poll("members", 5, function (got) {
    if (got.data) { cur = got; render(); return; }
    if (got.gone) gone(got);
    else if (got.error && !cur) $("rl-title").innerHTML = "🏅 Who qualified<small>" + esc(got.error) + "</small>";
  });
  // the earlier levels change only when a boss falls
  L.poll("history", 20, function (got) {
    if (got.data) { hist = got; render(); }
  });
})();
