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
    var feedList = document.querySelector("#news-feed > ol");
    if (!feedList || !manifest || !Array.isArray(manifest.latest)) return;
    var existing = new Set();
    feedList.querySelectorAll('a[href^="issues/"]').forEach(function (a) {
      var m = (a.getAttribute("href") || "").match(/^issues\/([^/.#?]+)\.html/);
      if (m) existing.add(m[1]);
    });
    var freshItems = manifest.latest.filter(function (it) {
      return it.id && !existing.has(it.id);
    });
    if (!freshItems.length) return;
    freshItems.slice(0, 10).reverse().forEach(function (it) {
      var li = document.createElement("li");
      li.className = "news-entry";
      li.setAttribute("data-live", "1");
      var meta = [shortDate(it.updated_at), "방금 반영"].filter(Boolean).join(" · ");
      var summary = it.summary ? esc(it.summary) : "방금 수집·등록된 최신 이슈입니다.";
      li.innerHTML =
        '<h3><a href="issues/' + encodeURIComponent(it.id) + '.html">' + esc(it.title || it.id) + '</a></h3>' +
        '<ol class="news-changes"><li class="news-change">' +
        '<p>' + summary + '</p>' +
        '<p class="news-meta" style="font-size:0.85em;opacity:0.75;">' + esc(meta) + '</p>' +
        '</li></ol>';
      feedList.insertBefore(li, feedList.firstChild);
    });
    var empty = document.getElementById("news-empty");
    if (empty) empty.hidden = true;

    // 모바일 지도 오늘(data-col="0") 칸에도 방금 들어온 이슈를 기존 카드 스타일로 반영
    var todayRow = document.querySelector('#mob-map .mm-row[data-col="0"] .mm-cells');
    if (todayRow) {
      var mapExisting = new Set();
      document.querySelectorAll("#mob-map .mm-it").forEach(function (b) {
        var id = b.getAttribute("data-id");
        if (id) mapExisting.add(id);
      });
      var mapFresh = manifest.latest.filter(function (it) {
        return it.id && !mapExisting.has(it.id);
      });
      if (mapFresh.length) {
        var emptyMsg = todayRow.querySelector(".mm-empty");
        if (emptyMsg) emptyMsg.remove();
        var liveGroup = todayRow.querySelector('.mm-cell[data-live="1"]');
        if (!liveGroup) {
          liveGroup = document.createElement("div");
          liveGroup.className = "mm-cell st-N";
          liveGroup.setAttribute("data-live", "1");
          liveGroup.innerHTML = '<p class="mm-stage">방금 반영</p><div class="mm-cards"></div>';
          todayRow.insertBefore(liveGroup, todayRow.firstChild);
        }
        var cardsBox = liveGroup.querySelector(".mm-cards");
        mapFresh.slice(0, 8).forEach(function (it) {
          var a = document.createElement("a");
          a.className = "mm-it st-N";
          a.href = "issues/" + encodeURIComponent(it.id) + ".html";
          a.setAttribute("data-id", it.id);
          a.style.textDecoration = "none";
          a.innerHTML = '<i class="impact-mid"></i><span>' + esc(it.title || it.id) + '</span>';
          cardsBox.appendChild(a);
        });
      }
    }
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
      var day = (it.updated_at || "").slice(0, 10);
      var dayLabel = day ? (parseInt(day.slice(5, 7), 10) + "월 " + parseInt(day.slice(8, 10), 10) + "일") : "오늘";
      var st = it.status || "monitoring";
      var stLabel = statusKo[st] || st;
      var title = it.title || it.id;
      var summary = it.summary || "";
      li.className = "ia-row";
      li.setAttribute("data-id", it.id);
      li.setAttribute("data-date", day);
      li.setAttribute("data-first-seen", day);
      li.setAttribute("data-topic", it.category || "etc");
      li.setAttribute("data-status", st);
      li.setAttribute("data-terms", [title, summary, it.id, stLabel].join(" "));
      li.setAttribute("data-live", "1");
      li.innerHTML =
        '<div class="ia-meta"><span>등록·갱신 <time datetime="' + esc(day) + '">' + esc(dayLabel) + '</time></span>' +
        '<span>' + esc(stLabel) + '</span><span class="ia-stage">방금 반영</span></div>' +
        '<h2><a href="issues/' + encodeURIComponent(it.id) + '.html">' + esc(title) + '</a></h2>' +
        (summary ? '<p>' + esc(summary) + '</p>' : '');
      list.insertBefore(li, list.firstChild);
    });
    var cnt = document.getElementById("ia-count");
    if (cnt) cnt.textContent = "전체 " + list.querySelectorAll(".ia-row").length + "건";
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
