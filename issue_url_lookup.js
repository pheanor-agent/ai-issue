/* URL index lookup shared by the archive and the legacy link finder. */
(function () {
  "use strict";
  var indexPromise;
  function key(address) {
    var url;
    try { url = new URL(address); } catch (_) { return null; }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    var host = url.host.replace(/^(?:www\.|mobile\.)/, "");
    if (host === "twitter.com") host = "x.com";
    if (host === "m.youtube.com") host = "youtube.com";
    Array.from(new Set(url.searchParams.keys())).forEach(function (name) {
      if (/^utm_|^(?:fbclid|gclid|igshid|msclkid)$/i.test(name) ||
          (host === "x.com" && /^(s|t)$/.test(name)) ||
          (host === "youtube.com" && /^(si|feature|t|start)$/.test(name))) url.searchParams.delete(name);
    });
    url.searchParams.sort();
    return host + url.pathname.replace(/\/+$/, "") + url.search;
  }
  function load() {
    if (!indexPromise) {
      var liveUrl = "https://raw.githubusercontent.com/pheanor-agent/ai-issue/data/url_index.json?t=" + Math.floor(Date.now() / 15000);
      indexPromise = fetch(liveUrl, { cache: "no-store" }).then(function (response) {
        if (!response.ok) throw new Error("Live URL index unavailable");
        return response.json();
      }).catch(function () {
        return fetch("data/url_index.json").then(function (response) {
          if (!response.ok) throw new Error("Missing URL index");
          return response.json();
        });
      }).then(function (entries) {
        var canonical = new Map();
        Object.entries(entries).forEach(function (entry) {
          var normalized = key(entry[0]), id = entry[1];
          if (!normalized) return;
          canonical.set(normalized, !canonical.has(normalized) || canonical.get(normalized) === id ? id : null);
        });
        return {entries: entries, canonical: canonical};
      }).catch(function (error) { indexPromise = null; throw error; });
    }
    return indexPromise;
  }
  function find(address) {
    return load().then(function (index) {
      return Object.prototype.hasOwnProperty.call(index.entries, address)
        ? index.entries[address] : index.canonical.get(key(address));
    });
  }
  window.IssueUrlLookup = {key: key, find: find};
})();
