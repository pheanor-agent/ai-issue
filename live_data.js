/* Live data layer: fetches latest issue JSON from the separated `data` branch
   so newly submitted or collected issues appear within seconds without waiting
   for hourly static HTML rebuilds. */
(function () {
  "use strict";
  var DATA_BASE = "https://raw.githubusercontent.com/pheanor-agent/ai-issue/data";
  var manifestPromise = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function cacheBust() {
    return String(Math.floor(Date.now() / 15000));
  }

  function fetchManifest() {
    if (!manifestPromise) {
      manifestPromise = fetch(DATA_BASE + "/manifest.json?t=" + cacheBust(), { cache: "no-store" })
        .then(function (r) {
          if (!r.ok) throw new Error("manifest " + r.status);
          return r.json();
        })
        .catch(function (err) {
          manifestPromise = null;
          throw err;
        });
    }
    return manifestPromise;
  }

  function fetchJson(rel, rev) {
    var q = rev ? ("?v=" + encodeURIComponent(rev)) : ("?t=" + cacheBust());
    return fetch(DATA_BASE + "/" + rel + q, { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(rel + " " + r.status);
      return r.json();
    });
  }

  function fetchIssue(id) {
    return fetchManifest()
      .then(function (m) { return fetchJson("issues/" + encodeURIComponent(id) + ".json", m.rev); })
      .catch(function () { return fetchJson("issues/" + encodeURIComponent(id) + ".json"); });
  }

  function builtAt() {
    var meta = document.querySelector('meta[name="issue-built-at"]');
    return meta ? (meta.getAttribute("content") || "") : "";
  }

  function kstDay(value) {
    if (!value) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    var parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(date);
    var fields = {};
    parts.forEach(function (part) { fields[part.type] = part.value; });
    return fields.year + "-" + fields.month + "-" + fields.day;
  }

  function hydrateIndex(manifest) {
    if (!manifest || !Array.isArray(manifest.latest)) return;
    var notice = document.getElementById("live-notice");
    if (!notice) return;
    var existing = new Set();
    document.querySelectorAll('a[href^="issues/"]').forEach(function (a) {
      var match = (a.getAttribute("href") || "").match(/^issues\/([^/.#?]+)\.html/);
      if (match) existing.add(match[1]);
    });
    var fresh = manifest.latest.filter(function (item) {
      return item.id && !existing.has(item.id);
    });
    if (!fresh.length) return;
    // The manifest carries update times, not report dates. Keep these items off
    // the dated map until the next static build supplies verified report dates.
    notice.textContent = "";
    notice.appendChild(document.createTextNode("지도 생성 후 등록·갱신된 이슈 " + fresh.length + "건 · "));
    var link = document.createElement("a");
    link.href = "archive.html";
    link.textContent = "전체 이슈에서 보기";
    notice.appendChild(link);
    notice.hidden = false;
  }

  function hydrateArchive(manifest) {
    var list = document.querySelector(".ia-list");
    if (!list || !manifest || !Array.isArray(manifest.latest)) return;
    var existing = new Set();
    list.querySelectorAll(".ia-row").forEach(function (li) {
      var id = li.getAttribute("data-id");
      if (id) existing.add(id);
    });
    var freshItems = manifest.latest.filter(function (it) {
      return it.id && !existing.has(it.id);
    });
    if (!freshItems.length) return;
    var statusKo = { monitoring: "확인 중", paused: "잠시 멈춤", closed: "종료" };
    freshItems.reverse().forEach(function (it) {
      var li = document.createElement("li");
      var day = kstDay(it.updated_at);
      var dayLabel = day ? day : "갱신일 미상";
      var st = it.status || "monitoring";
      var stLabel = statusKo[st] || st;
      var title = it.title || it.id;
      var summary = it.summary || "";
      li.className = "ia-row";
      li.setAttribute("data-id", it.id);
      li.setAttribute("data-date", day);
      li.setAttribute("data-first-seen", kstDay(it.first_seen_at));
      var topicByCategory = { ai: "agents", incident: "security", security: "security", business: "business", policy: "policy", science: "science" };
      li.setAttribute("data-topic", topicByCategory[it.category] || "agents");
      li.setAttribute("data-status", st);
      li.setAttribute("data-terms", [title, summary, it.id, stLabel].join(" "));
      li.setAttribute("data-live", "1");
      li.innerHTML =
        '<div class="ia-meta"><span>등록·갱신 <time datetime="' + esc(day) + '">' + esc(dayLabel) + '</time></span>' +
        '<span>' + esc(stLabel) + '</span><span class="ia-stage">데이터 갱신</span></div>' +
        '<h2><a href="issues/' + encodeURIComponent(it.id) + '.html">' + esc(title) + '</a></h2>' +
        (summary ? '<p>' + esc(summary) + '</p>' : '');
      list.insertBefore(li, list.firstChild);
    });
    document.dispatchEvent(new CustomEvent("issue-live-archive-updated"));
  }

  function init() {
    var page = document.body ? (document.body.getAttribute("data-live-page") || "") : "";
    if (!page || page === "detail") return;
    fetchManifest().then(function (manifest) {
      if (page === "index") hydrateIndex(manifest);
      else if (page === "archive") hydrateArchive(manifest);
    }).catch(function () {});
  }

  window.IssueLiveData = {
    DATA_BASE: DATA_BASE,
    fetchManifest: fetchManifest,
    fetchJson: fetchJson,
    fetchIssue: fetchIssue,
    esc: esc
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
