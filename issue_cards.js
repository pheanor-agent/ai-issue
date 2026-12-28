"use strict";

window.IssueCards = (() => {
  const cache = new Map();

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function link(label, url) {
    const anchor = node("a", label);
    anchor.href = url;
    return anchor;
  }

  function dateLabel(date) {
    const time = node("time", date ? date.slice(5, 10).replace("-", "/") : "날짜 미상");
    if (date) time.dateTime = date;
    return time;
  }

  function events(rows, issueUrl, full) {
    const list = node("ol", null, "card-events");
    for (const event of rows) {
      const item = node("li");
      const body = node("div");
      const sourceRows = Array.isArray(event.sources) ? event.sources : [];
      item.append(dateLabel(event.reported_on || event.occurred_on), body);
      const dates = [["occurred", "발생"], ["reported", "보도·발표"], ["recorded", "기록"]]
        .filter(([key]) => event[key + "_on"])
        .map(([key, label]) => label + " " + (event[key + "_at"] || event[key + "_on"]).slice(0, 16).replace("T", " "));
      if (dates.length) body.append(node("small", dates.join(" · ")));
      body.append(node("p", event.text));
      if (!full && event.d) {
        body.append(link("그날 소식 보기", issueUrl + "#ev=" + event.d));
        if (sourceRows.length) {
          body.append(link(sourceRows[0].label, sourceRows[0].url));
        }
      }
      if (full && sourceRows.length) {
        const sources = node("details", null, "event-sources");
        const sourceList = node("ul");
        const label = event.n_src > sourceRows.length ? "대표 출처 " : "출처 ";
        sources.append(node("summary", label + sourceRows.length + "건"), sourceList);
        for (const source of sourceRows) {
          const row = node("li");
          row.append(link(source.label, source.url));
          if (source.date) row.append(dateLabel(source.date));
          sourceList.append(row);
        }
        body.append(sources);
      }
      list.append(item);
    }
    return list;
  }

  function section(title, content) {
    const area = node("section");
    area.append(node("h3", title), content);
    return area;
  }

  function fill(panel, data, item) {
    const layout = node("div", null, "issue-extra-layout");
    const summary = node("div", null, "issue-extra-notes");
    const claims = node("ul", null, "card-claims");
    for (const claim of data.claims) {
      if (claim.text) claims.append(node("li", claim.text));
    }
    if (claims.childElementCount) {
      const claimNotes = node("details", null, "issue-context");
      claimNotes.append(node("summary", "확인 내용과 출처"), claims);
      summary.append(claimNotes);
    }
    const outlook = node("ul", null, "card-claims");
    for (const scenario of data.outlook.scenarios) {
      if (!scenario.name) continue;
      const row = node("li");
      row.append(node("strong", scenario.name));
      const p = scenario.probability;
      if (typeof p === "number" && p >= 0 && p <= 100) {
        const value = Math.round(p <= 1 ? 100 * p : p);
        const meter = node("meter");
        meter.max = 100;
        meter.value = value;
        meter.setAttribute("aria-label", scenario.name + " 가능성");
        row.append(meter, node("small", "가능성 " + value + "%"));
      }
      if (scenario.condition) row.append(node("small", scenario.condition));
      outlook.append(row);
    }
    for (const check of data.outlook.next_check) {
      if (!check.what) continue;
      const row = node("li");
      if (check.date) row.append(node("strong", "확인할 날 " + check.date.slice(0, 10)));
      row.append(node("small", check.what));
      outlook.append(row);
    }
    if (outlook.childElementCount) summary.append(section("앞으로 볼 일", outlook));
    if (data.cautions.length) {
      const notes = node("details", null, "issue-context");
      const list = node("ul", null, "card-claims");
      for (const caution of data.cautions) list.append(node("li", caution));
      notes.append(node("summary", "쟁점의 배경"), list);
      summary.append(notes);
    }
    if (summary.childElementCount) layout.append(summary);
    if (data.events.length) {
      const chronology = events(data.events.slice(0, 6), item.url, true);
      const timeline = section("날짜별 기록", chronology);
      if (data.events.length > 6) {
        const earlier = node("details", null, "card-earlier");
        earlier.append(node("summary", "이전 소식 " + (data.events.length - 6) + "건"),
                       events(data.events.slice(6), item.url, true));
        timeline.append(earlier);
      }
      layout.append(timeline);
    }
    panel.replaceChildren(layout, link("이 이슈 전체 보기", item.url));
  }

  function load(url) {
    if (!cache.has(url)) {
      const request = fetch(url).then(response => {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      }).catch(error => {
        cache.delete(url);
        throw error;
      });
      cache.set(url, request);
    }
    return cache.get(url);
  }

  function controls(area, item) {
    area.replaceChildren();
    if (!item) return;
    const details = node("details", null, "issue-expand");
    const summary = node("summary", "자세히 보기");
    const panel = node("div", null, "issue-extra");
    details.append(summary, panel);
    area.append(details);
    details.addEventListener("toggle", async () => {
      summary.textContent = details.open ? "접기" : "자세히 보기";
      if (!details.open || panel.dataset.loaded) return;
      panel.replaceChildren(node("p", "자세한 내용을 불러오는 중입니다."));
      try {
        const data = await load(item.dataUrl);
        fill(panel, data, item);
        panel.dataset.loaded = "true";
      } catch {
        panel.replaceChildren(node("p", "지금은 내용을 불러올 수 없습니다."),
                              link("이 이슈 전체 보기", item.url));
      }
    });
    area.parentElement.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !details.open || !details.isConnected) return;
      event.stopPropagation();
      details.open = false;
      summary.focus();
    }, {signal: replaceEscapeListener(area)});
  }

  const escapeListeners = new WeakMap();
  function replaceEscapeListener(area) {
    escapeListeners.get(area)?.abort();
    const controller = new AbortController();
    escapeListeners.set(area, controller);
    return controller.signal;
  }

  function threadHover(area) {
    const preview = node("aside", null, "thread-hover-preview");
    const meta = node("strong");
    const text = node("p");
    const sources = node("small");
    preview.hidden = true;
    preview.setAttribute("aria-hidden", "true");
    preview.append(meta, text, sources);
    area.append(preview);
    let current;
    function hide() {
      current = null;
      preview.hidden = true;
    }
    function show(event) {
      if (event.pointerType === "touch") return;
      const point = event.target.closest(".vg-node[data-ev]");
      if (!point || point === current) return;
      current = point;
      meta.textContent = point.getAttribute("aria-label") || point.dataset.meta;
      text.textContent = point.dataset.ev;
      sources.textContent = point.dataset.sources || "";
      sources.hidden = !sources.textContent;
      preview.hidden = false;
      const pointBox = point.getBoundingClientRect();
      const box = preview.getBoundingClientRect();
      const below = pointBox.bottom + 12;
      preview.style.left = Math.max(12, Math.min(pointBox.left, innerWidth - box.width - 12)) + "px";
      preview.style.top = (below + box.height <= innerHeight
        ? below : Math.max(12, pointBox.top - box.height - 12)) + "px";
    }
    function leave(event) {
      if (!current || current.contains(event.relatedTarget)) return;
      if (event.target.closest(".vg-node[data-ev]") === current) hide();
    }
    area.addEventListener("pointerover", show);
    area.addEventListener("pointerout", leave);
    area.addEventListener("focusin", show);
    area.addEventListener("focusout", leave);
    area.addEventListener("click", hide);
    window.addEventListener("keydown", event => { if (current && event.key === "Escape") hide(); });
    window.addEventListener("scroll", hide, {capture: true, passive: true});
    window.addEventListener("resize", hide);
  }

  function reportPreview(area, url, text, meta, sources) {
    area.replaceChildren(node("strong", meta), node("p", text));
    if (sources) area.append(node("small", sources));
    if (url) area.append(link("같은 보도 기록 보기", url));
  }

  function threadCard(area, item, eventURL, eventText, eventMeta, eventSources) {
    const body = node("div", null, "thread-issue-card");
    body.append(node("h3", item.title));
    if (eventText) {
      const selected = node("div", null, "thread-selected-event");
      reportPreview(selected, eventURL, eventText, eventMeta, eventSources);
      body.append(selected);
    }
    body.append(node("p", item.obs, "thread-issue-meta"));
    if (item.line) body.append(node("p", item.line));
    const metrics = node("dl", null, "card-metrics");
    for (const [label, value] of Object.entries(item.metrics)) {
      const group = node("div");
      group.append(node("dt", label), node("dd", value));
      metrics.append(group);
    }
    body.append(metrics);
    if (item.recent.length) body.append(section("최근 소식", events(item.recent, item.url, false)));
    const more = node("div");
    body.append(more);
    area.replaceChildren(body);
    controls(more, item);
  }

  function hashValue(name) {
    return new URLSearchParams(location.hash.slice(1)).get(name) || "";
  }

  function isDate(value) {
    const match = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const time = match ? Date.parse(value) : NaN;
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
  }

  function detailHash() {
    const area = document.querySelector("[data-event-history]");
    if (!area) return;
    const original = Array.from(area.childNodes);
    function scrollToEntry(entry) {
      const fragment = location.hash;
      const align = () => {
        if (!entry.isConnected || location.hash !== fragment) return;
        const masthead = document.querySelector("header.top.u-bar");
        const top = Math.max(0, masthead?.getBoundingClientRect().bottom || 0);
        window.scrollBy({top: entry.getBoundingClientRect().top - top - 16, behavior: "instant"});
      };
      const settle = () => {
        (document.fonts?.ready || Promise.resolve()).then(() => requestAnimationFrame(align));
      };
      if (document.readyState === "complete") settle();
      else window.addEventListener("load", settle, {once: true});
    }
    async function apply() {
      const fragment = location.hash;
      area.replaceChildren(...original);
      const entries = Array.from(area.querySelectorAll("[data-event-day]"));
      entries.forEach(entry => entry.classList.remove("event-selected"));
      const day = hashValue("ev");
      const eventId = hashValue("event");
      const after = hashValue("after");
      let exact = eventId && entries.filter(entry => entry.dataset.eventId === eventId);
      // Older links used a timeline ID or issue#timeline ID. Resolve those
      // to the public anchor without publishing private IDs in the page.
      if (eventId && !exact.length && globalThis.crypto?.subtle) {
        const iid = location.pathname.match(/\/issues\/([a-z0-9-]+)\.html$/)?.[1];
        const full = eventId.includes("#") ? eventId : iid && iid + "#" + eventId;
        if (full && iid && full.startsWith(iid + "#")) {
          const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(full));
          if (location.hash !== fragment) return;
          const key = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("").slice(0, 24);
          exact = entries.filter(entry => entry.dataset.eventId === key);
        }
      }
      if (exact?.length || isDate(day)) {
        const matches = exact?.length ? exact : entries.filter(
          entry => entry.dataset.eventDay === day || entry.dataset.reportDay === day
        );
        for (const entry of matches) {
          entry.classList.add("event-selected");
          entry.querySelector(".event-sources")?.setAttribute("open", "");
          for (let parent = entry.parentElement; parent && parent !== area; parent = parent.parentElement) {
            if (parent.tagName === "DETAILS") parent.open = true;
          }
        }
        if (matches.length) scrollToEntry(matches[0]);
      } else if (isDate(after) && entries.length) {
        const recent = node("ol", null, "tl");
        const earlier = node("ol", null, "tl");
        for (const entry of entries) {
          const list = entry.dataset.eventDay > after ? recent : earlier;
          list.append(entry.cloneNode(true));
        }
        const prior = node("details", null, "more");
        prior.append(node("summary", after + "까지의 소식 " + earlier.childElementCount + "건"), earlier);
        area.replaceChildren(node("p", after + " 이후 새 소식 " + recent.childElementCount + "건"));
        if (recent.childElementCount) area.append(recent);
        if (earlier.childElementCount) area.append(prior);
        scrollToEntry(area);
      }
    }
    apply();
    window.addEventListener("hashchange", apply);
  }

  return {controls, events, threadCard, threadHover, reportPreview, hashValue, detailHash};
})();
