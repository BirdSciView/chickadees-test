// Chickadee Field App - service worker
// Keeps the app (and map areas you have already looked at) available without a connection.
// It never touches the data calls: those are POSTs to Apps Script and always go to the network.

var VERSION = 'v1';                         // change this number to force every device to re-download the app files
var SHELL  = 'chickadee-shell-' + VERSION;
var TILES  = 'chickadee-tiles-v1';
var FONTS  = 'chickadee-fonts-v1';
var CDN    = 'chickadee-cdn-v1';
var MAX_TILES = 800;                        // ~20 MB of map tiles you have viewed

var SHELL_FILES = ['./', 'index.html', 'config.js', 'manifest.webmanifest',
                   'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.png', 'icons/apple-touch-icon.png'];
var CDN_FILES = ['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
                 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];

self.addEventListener('install', function(e) {
  e.waitUntil(Promise.all([
    caches.open(SHELL).then(function(c) {
      return Promise.all(SHELL_FILES.map(function(f) { return c.add(new Request(f, { cache: 'reload' })).catch(function() {}); }));
    }),
    caches.open(CDN).then(function(c) {
      return Promise.all(CDN_FILES.map(function(u) {
        return fetch(u, { mode: 'cors' }).then(function(r) { if (r.ok) return c.put(u, r); }).catch(function() {});
      }));
    })
  ]).then(function() { return self.skipWaiting(); }));
});

self.addEventListener('activate', function(e) {
  var keep = [SHELL, TILES, FONTS, CDN];
  e.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(k) { return keep.indexOf(k) < 0; }).map(function(k) { return caches.delete(k); }));
  }).then(function() { return self.clients.claim(); }));
});

self.addEventListener('fetch', function(e) {
  var req = e.request;
  if (req.method !== 'GET') return;                            // data calls (POST) are never intercepted
  var url = new URL(req.url);
  if (/(^|\.)tile\.openstreetmap\.org$/.test(url.hostname) || url.hostname === 'server.arcgisonline.com') { e.respondWith(tileFetch(req)); return; }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') { e.respondWith(staleWhileRevalidate(FONTS, req)); return; }
  if (url.hostname === 'cdnjs.cloudflare.com') { e.respondWith(cacheFirst(CDN, req)); return; }
  if (url.origin === location.origin) { e.respondWith(shellFetch(req)); return; }
  // anything else (e.g. the Apps Script health check) goes straight to the network
});

// App files: always try the network first so updates arrive, but fall back to the saved copy
// after 4 seconds (weak signal) or immediately if there is no connection.
function shellFetch(req) {
  var isNav = req.mode === 'navigate';
  var fromCache = function() {
    return caches.open(SHELL).then(function(c) {
      return c.match(req, { ignoreSearch: true }).then(function(r) { return r || (isNav ? c.match('index.html') : null); });
    });
  };
  return new Promise(function(resolve) {
    var settled = false;
    var settle = function(r) { if (!settled && r) { settled = true; resolve(r); } };
    var timer = setTimeout(function() { fromCache().then(settle); }, 4000);
    fetch(req).then(function(res) {
      clearTimeout(timer);
      if (res && res.ok) { var copy = res.clone(); caches.open(SHELL).then(function(c) { c.put(req, copy); }); settle(res); }
      else fromCache().then(function(r) { settle(r || res); });
    }).catch(function() {
      clearTimeout(timer);
      fromCache().then(function(r) { if (r) settle(r); else if (!settled) { settled = true; resolve(Response.error()); } });
    });
  });
}

// Map tiles: online -> fetch (and keep a copy of tiles you have viewed); offline -> use the copy.
function tileFetch(req) {
  return fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' })).then(function(res) {
    if (res.ok) {
      var copy = res.clone();
      caches.open(TILES).then(function(c) { return c.put(req.url, copy).then(function() { return trimTiles(c); }); });
    }
    return res;
  }).catch(function() {
    return caches.open(TILES).then(function(c) { return c.match(req.url); }).then(function(r) {
      return r || fetch(req).catch(function() { return Response.error(); });
    });
  });
}
function trimTiles(cache) {
  return cache.keys().then(function(keys) {
    var extra = keys.length - MAX_TILES;
    return extra > 0 ? Promise.all(keys.slice(0, extra).map(function(k) { return cache.delete(k); })) : null;
  });
}
function cacheFirst(name, req) {
  return caches.open(name).then(function(c) {
    return c.match(req).then(function(hit) {
      return hit || fetch(req).then(function(res) { if (res && res.ok) c.put(req, res.clone()); return res; });
    });
  });
}
function staleWhileRevalidate(name, req) {
  return caches.open(name).then(function(c) {
    return c.match(req).then(function(hit) {
      var net = fetch(req).then(function(res) { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; }).catch(function() { return hit; });
      return hit || net;
    });
  });
}
