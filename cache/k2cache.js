/* K2Cache — IndexedDB stale-while-revalidate cache for site content.
   GitHub Pages serves plain bytes; this lets repeat visits paint from
   local storage instantly and revalidate in the background. Consumers:
   tour.js (beat script), chat.js (knowledge base). Tiny by design. */
(function () {
  var DB = "k2labs-cache";
  var STORE = "files";
  var dbp;

  function open() {
    if (!dbp) {
      dbp = new Promise(function (res, rej) {
        var rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = function () {
          rq.result.createObjectStore(STORE);
        };
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { rej(rq.error); };
      });
    }
    return dbp;
  }

  function read(key) {
    return open().then(function (db) {
      return new Promise(function (res) {
        var rq = db.transaction(STORE).objectStore(STORE).get(key);
        rq.onsuccess = function () { res(rq.result || null); };
        rq.onerror = function () { res(null); };
      });
    }).catch(function () { return null; });
  }

  function write(key, rec) {
    open().then(function (db) {
      var tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(rec, key);
    }).catch(function () {});
  }

  /* fetchJson(url, ttlMs) — cache-first.
     Hit + fresh: return cached body. Hit + stale: return cached body and
     revalidate in background. Miss: fetch, store, return. */
  function fetchJson(url, ttl) {
    ttl = ttl || 3600000;
    return read(url).then(function (hit) {
      if (hit) {
        if (Date.now() - hit.t < ttl) return hit.body;
        fetch(url)
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (b) { if (b) write(url, { t: Date.now(), body: b }); })
          .catch(function () {});
        return hit.body;
      }
      return fetch(url)
        .then(function (r) { return r.json(); })
        .then(function (body) {
          write(url, { t: Date.now(), body: body });
          return body;
        });
    });
  }

  window.K2Cache = { fetchJson: fetchJson, read: read, write: write };
})();
