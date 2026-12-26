(function () {
  "use strict";
  var form = document.getElementById("ia-filters");
  if (!form) return;
  var query = form.elements.q;
  var topic = form.elements.topic;
  var period = form.elements.period;
  var status = form.elements.status;
  var sort = form.elements.sort;
  var list = document.getElementById("ia-list");
  var rows = [];
  var count = document.getElementById("ia-count");
  var empty = document.getElementById("ia-empty");
  var urlResult = document.getElementById("ia-url-result");
  var advanced = document.getElementById("ia-advanced");
  var active = document.getElementById("ia-active");
  var qBtns = Array.from(document.querySelectorAll(".ia-qbtn"));
  var exactDate = "";
  var exactKind = "";
  function syncQuickPeriod() {
    qBtns.forEach(function (btn) {
      btn.classList.toggle("is-active", btn.dataset.period === period.value);
    });
  }
  qBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      period.value = btn.dataset.period;
      apply(false);
      writeUrl();
      syncQuickPeriod();
    });
  });
  var narrow = window.matchMedia("(max-width: 480px)");
  function sizeAdvanced() { advanced.open = !narrow.matches; }
  sizeAdvanced();
  narrow.addEventListener("change", sizeAdvanced);
  history.scrollRestoration = "manual";
  var aliases = [
    ["openai", "오픈ai", "오픈에이아이", "오픈 에이아이"],
    ["anthropic", "앤트로픽", "안트로픽"], ["claude", "클로드"],
    ["google", "구글"], ["gemini", "제미나이"], ["grok", "그록"],
    ["xai", "엑스ai", "엑스에이아이"], ["nvidia", "엔비디아"],
    ["microsoft", "마이크로소프트", "ms"], ["meta", "메타"],
    ["apple", "애플"], ["amazon", "아마존"], ["chatgpt", "챗gpt", "챗지피티"],
    ["deepseek", "딥시크"], ["perplexity", "퍼플렉시티"], ["llama", "라마"],
    ["kimi", "키미"], ["mistral", "미스트랄"], ["linux", "리눅스"]
  ];
  var aliasPairs = aliases.flatMap(function (group) {
    return group.slice(1).map(function (word) { return [word, group[0]]; });
  }).sort(function (a, b) { return b[0].length - a[0].length; });
  function normalize(text) {
    var s = String(text || "").normalize("NFKC").toLowerCase();
    aliasPairs.forEach(function (pair) {
      var word = pair[0];
      if (/^[a-z]+$/.test(word)) {
        s = s.replace(new RegExp("(^|[^a-z0-9])" + word + "(?=$|[^a-z0-9])", "g"), "$1" + pair[1]);
      } else s = s.split(word).join(pair[1]);
    });
    return s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  }
  function refreshRows() {
    rows = Array.from(list.querySelectorAll(":scope > .ia-row"));
    rows.forEach(function (row, index) {
      row.searchText = normalize(row.dataset.terms);
      row.originalIndex = index;
    });
    apply(false);
  }
  window.refreshIssueArchive = refreshRows;
  document.addEventListener("issue-live-archive-updated", refreshRows);
  refreshRows();
  function readUrl() {
    var p = new URLSearchParams(location.search);
    exactDate = /^\d{4}-\d{2}-\d{2}$/.test(p.get("date") || "") ? p.get("date") : "";
    exactKind = ["new", "updated", "event"].includes(p.get("kind")) ? p.get("kind") : "";
    query.value = p.get("q") || "";
    [topic, period, status, sort].forEach(function (field) {
      var value = p.get(field.name) || (field === sort ? "recent" : "");
      field.value = Array.from(field.options).some(function (o) { return o.value === value; })
        ? value : (field === sort ? "recent" : "");
    });
  }
  function writeUrl() {
    var url = new URL(location.href);
    ["q", "topic", "period", "status", "sort", "date", "kind"].forEach(function (key) { url.searchParams.delete(key); });
    [query, topic, period, status, sort].forEach(function (field) {
      if (field.value && !(field === sort && field.value === "recent"))
        url.searchParams.set(field.name, field.value);
    });
    if (exactDate) url.searchParams.set("date", exactDate);
    if (exactKind) url.searchParams.set("kind", exactKind);
    history.replaceState(Object.assign({}, history.state, {archive: null}), "", url);
  }
  var request = 0;
  var lastUrl = "";
  var urlId = null;
  function findUrl(address) {
    if (address === lastUrl) return;
    lastUrl = address;
    urlId = null;
    var current = ++request;
    urlResult.hidden = true;
    urlResult.replaceChildren();
    if (!window.IssueUrlLookup.key(address)) return;
    window.IssueUrlLookup.find(address).then(function (id) {
      if (current !== request) return;
      var row = rows.find(function (r) { return r.dataset.id === id; });
      urlId = row ? id : null;
      urlResult.hidden = false;
      if (row) {
        var link = document.createElement("a");
        link.href = row.querySelector("h2 a").href;
        link.textContent = "이 주소를 다룬 이슈 보기 · " + row.querySelector("h2").textContent;
        link.dataset.archiveLink = id;
        urlResult.append(link);
      } else urlResult.textContent = "이 주소를 다룬 공개 이슈를 찾지 못했습니다.";
      apply(false);
    }).catch(function () {
      if (current === request) {
        urlResult.hidden = false;
        urlResult.textContent = "주소 색인을 불러오지 못했습니다.";
      }
    });
  }
  function apply(resolveUrl = true) {
    var value = query.value.trim();
    var isUrl = /^https?:\/\//i.test(value);
    if (resolveUrl) findUrl(isUrl ? value : "");
    var nActive = Number(!!period.value) + Number(!!status.value) + Number(sort.value !== "recent") + Number(!!exactDate);
    active.textContent = nActive ? "· " + nActive + "개 적용" : "";
    var words = normalize(value).split(" ").filter(Boolean);
    var cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    if (period.value) cutoff.setDate(cutoff.getDate() - Number(period.value) + 1);
    var cutoffDay = [cutoff.getFullYear(), String(cutoff.getMonth() + 1).padStart(2, "0"),
      String(cutoff.getDate()).padStart(2, "0")].join("-");
    var ordered = rows.slice().sort(function (a, b) {
      if (sort.value === "title")
        return a.querySelector("h2").textContent.localeCompare(b.querySelector("h2").textContent, "ko");
      if (sort.value === "first")
        return (a.dataset.firstSeen || "9999").localeCompare(b.dataset.firstSeen || "9999") ||
          a.originalIndex - b.originalIndex;
      return b.dataset.date.localeCompare(a.dataset.date) || a.originalIndex - b.originalIndex;
    });
    var n = 0;
    ordered.forEach(function (row) {
      var dateMatch = !exactDate || (exactKind === "new" ? row.dataset.firstSeen === exactDate :
        exactKind === "updated" ? row.dataset.updateDay === exactDate && row.dataset.firstSeen < exactDate :
        exactKind === "event" ? ("," + (row.dataset.eventDays || "") + ",").includes("," + exactDate + ",") : true);
      var visible = dateMatch && (isUrl ? row.dataset.id === urlId : words.every(function (word) { return row.searchText.includes(word); })) &&
        (!topic.value || row.dataset.topic === topic.value) &&
        (!status.value || row.dataset.status === status.value) &&
        (!period.value || (row.dataset.date && row.dataset.date.slice(0, 10) >= cutoffDay));
      row.hidden = !visible;
      if (visible) n++;
      list.append(row);
    });
    count.textContent = n + "건 표시 · 전체 " + rows.length + "건";
    empty.hidden = n !== 0;
    syncQuickPeriod();
  }
  var timer;
  query.addEventListener("input", function () {
    clearTimeout(timer);
    apply();
    timer = setTimeout(writeUrl, 180);
  });
  [topic, period, status, sort].forEach(function (field) {
    field.addEventListener("change", function () { clearTimeout(timer); apply(); writeUrl(); });
  });
  form.addEventListener("submit", function (event) {
    event.preventDefault(); clearTimeout(timer); apply(); writeUrl();
  });
  form.addEventListener("reset", function () {
    exactDate = ""; exactKind = "";
    clearTimeout(timer);
    setTimeout(function () { apply(); writeUrl(); }, 0);
  });
  function savePosition(event) {
    var link = event && event.target && event.target.closest ? event.target.closest("a") : null;
    if (event && event.type === "click" && (!link || !link.href.includes("/issues/"))) return;
    clearTimeout(timer);
    writeUrl();
    var id = link ? (link.dataset.archiveLink || (link.closest(".ia-row") || {}).dataset?.id) : "";
    history.replaceState(Object.assign({}, history.state, {
      archive: {y: window.scrollY, id: id || "", advancedOpen: advanced.open}
    }), "");
  }
  document.addEventListener("click", savePosition);
  function restore() {
    var state = history.state && history.state.archive;
    if (state && narrow.matches) advanced.open = state.advancedOpen;
    readUrl();
    apply();
    if (!state) return;
    requestAnimationFrame(function () {
      if (state.id) {
        var row = rows.find(function (r) { return r.dataset.id === state.id && !r.hidden; });
        if (row) row.querySelector("h2 a").focus({preventScroll: true});
      }
      window.scrollTo(0, state.y || 0);
    });
  }
  window.addEventListener("popstate", restore);
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) restore();
  });
  readUrl();
  apply();
  if (performance.getEntriesByType("navigation")[0]?.type === "back_forward") restore();
})();
