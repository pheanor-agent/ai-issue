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

  function shortDate(iso) {
    if (!iso) return "";
    return String(iso).slice(0, 16).replace("T", " ");
  }

  function hydrateIndex(manifest) {
    var main = document.getElementById("main");
    if (!main || !manifest || !Array.isArray(manifest.latest)) return;
    var existing = new Set();
    document.querySelectorAll('a[href^="issues/"]').forEach(function (a) {
      var m = (a.getAttribute("href") || "").match(/^issues\/([^/.#?]+)\.html/);
      if (m) existing.add(m[1]);
    });
    var freshItems = manifest.latest.filter(function (it) {
      return it.id && !existing.has(it.id);
    });
    if (!freshItems.length) return;
    var box = document.getElementById("live-new-issues");
    if (!box) {
      box = document.createElement("section");
      box.id = "live-new-issues";
      box.className = "live-strip";
      box.style.cssText = "margin:0 0 1rem;padding:0.9rem 1.1rem;border:1px solid var(--line,#d0d7de);border-radius:10px;background:var(--surface,#f6f8fa);";
      main.insertBefore(box, main.firstChild);
    }
    var rows = freshItems.slice(0, 8).map(function (it) {
      return '<li style="margin:0.35rem 0;">' +
        '<a href="issue.html?id=' + encodeURIComponent(it.id) + '" style="font-weight:600;">' + esc(it.title || it.id) + '</a>' +
        (it.summary ? ' <span style="opacity:0.8;font-size:0.92em;">— ' + esc(it.summary.slice(0, 110)) + '</span>' : '') +
        ' <time style="opacity:0.65;font-size:0.85em;">(' + esc(shortDate(it.updated_at)) + ')</time>' +
        '</li>';
    }).join("");
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:0.5rem;margin-bottom:0.4rem;">' +
      '<strong style="font-size:0.95rem;">방금 반영된 이슈 (' + freshItems.length + '건)</strong>' +
      '<span style="font-size:0.8rem;opacity:0.7;">라이브 데이터 · ' + esc(shortDate(manifest.updated_at)) + '</span>' +
      '</div>' +
      '<ul style="margin:0;padding-left:1.2rem;">' + rows + '</ul>';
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
    freshItems.reverse().forEach(function (it) {
      var li = document.createElement("li");
      li.className = "ia-row";
      li.setAttribute("data-id", it.id);
      li.setAttribute("data-live", "1");
      li.innerHTML =
        '<a class="ia-link" href="issue.html?id=' + encodeURIComponent(it.id) + '">' +
        '<span class="ia-title">' + esc(it.title || it.id) + '</span>' +
        '<span class="ia-meta">방금 반영 · ' + esc(shortDate(it.updated_at)) + '</span>' +
        '</a>';
      list.insertBefore(li, list.firstChild);
    });
  }

  function init() {
    var page = document.body ? (document.body.getAttribute("data-live-page") || "") : "";
    if (!page || page === "detail") return;
    var built = builtAt();
    fetchManifest().then(function (manifest) {
      if (built && manifest.updated_at && manifest.updated_at <= built) return;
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
