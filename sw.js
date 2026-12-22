/* dryve sin internet: guarda la app completa y las teselas del mapa.
   En GitHub Pages este archivo va en la raíz del sitio (sw.js) para
   controlar toda la app al agregarla a pantalla de inicio. */
var VERSION = "dryve-v8";
var SHELL_CACHE = VERSION + "-shell";
var RUNTIME_CACHE = VERSION + "-runtime";
var TILE_CACHE = "dryve-tiles-v1";
var APP_SHELL = [
  "./",
  "index.html",
  "assets/maplibre-gl.css",
  "assets/maplibre-gl.js",
  "assets/three.min.js",
  "assets/lucide.min.js",
  "assets/dryve-sonido-oficial.mp3",
  "assets/logo-dryve-black.png",
  "assets/logo-dryve-white.png",
  "manifest.webmanifest",
  "assets/isotipo-dryve.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/icon-maskable-192.png",
  "assets/icon-maskable-512.png",
  "assets/favicon-192.png",
  "assets/favicon-512.png",
  "assets/logos/arrocha.png",
  "assets/logos/bancogeneral.png",
  "assets/logos/banistmo.png",
  "assets/logos/delta.png",
  "assets/logos/dominos.png",
  "assets/logos/hampton.png",
  "assets/logos/kfc.png",
  "assets/logos/machetazo.png",
  "assets/logos/mcdonalds.png",
  "assets/logos/pizzahut.png",
  "assets/logos/puma.png",
  "assets/logos/rey.png",
  "assets/logos/subway.png",
  "assets/logos/super99.png",
  "assets/logos/terpel.png",
  "assets/logos/texaco.png",
  "https://tiles.openfreemap.org/styles/dark",
  "https://tiles.openfreemap.org/styles/positron",
  "https://tiles.openfreemap.org/planet"
];

self.addEventListener("install", function(event){
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function(cache){
      /* una por una: si un archivo falla, el resto igual se guarda */
      return Promise.all(APP_SHELL.map(function(url){
        return cache.add(url).catch(function(){});
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(event){
  event.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(key){
        if (key !== SHELL_CACHE && key !== RUNTIME_CACHE && key !== TILE_CACHE)
          return caches.delete(key);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("message", function(event){
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

function trimCache(cacheName, maxEntries){
  return caches.open(cacheName).then(function(cache){
    return cache.keys().then(function(keys){
      if (keys.length <= maxEntries) return;
      return Promise.all(
        keys.slice(0, keys.length - maxEntries).map(function(req){
          return cache.delete(req);
        }));
    });
  }).catch(function(){});
}

function isTileRequest(url){
  return url.hostname === "tiles.openfreemap.org" ||
    (url.hostname === "api.mapbox.com" &&
      (url.pathname.indexOf("/v4/") !== -1 ||
       url.pathname.indexOf("/styles/v1/mapbox/satellite") !== -1));
}

function isStaticCdn(url){
  return url.hostname === "www.gstatic.com" ||
    url.hostname === "fonts.googleapis.com" ||
    url.hostname === "fonts.gstatic.com";
}

self.addEventListener("fetch", function(event){
  var req = event.request;
  if (req.method !== "GET") return;
  var url;
  try{ url = new URL(req.url); }catch(e){ return; }

  /* abrir la app sin internet: la copia guardada manda */
  if (req.mode === "navigate"){
    event.respondWith(
      caches.match("index.html", {ignoreSearch: true}).then(function(cached){
        var network = fetch(req).then(function(res){
          if (res && res.ok){
            var copy = res.clone();
            caches.open(SHELL_CACHE).then(function(cache){
              cache.put("index.html", copy);
            });
          }
          return res;
        }).catch(function(){ return cached; });
        return cached || network;
      })
    );
    return;
  }

  /* teselas del mapa y satélite: primero la copia (zona descargada
     y lo ya visto), si no está se baja y se guarda */
  if (isTileRequest(url)){
    event.respondWith(
      caches.open(TILE_CACHE).then(function(cache){
        return cache.match(req, {ignoreSearch: false}).then(function(cached){
          if (cached) return cached;
          return fetch(req).then(function(res){
            if (res && (res.ok || res.type === "opaque")){
              cache.put(req, res.clone());
              trimCache(TILE_CACHE, 4000);
            }
            return res;
          });
        });
      })
    );
    return;
  }

  /* SDK de Firebase y fuentes: copia local primero */
  if (isStaticCdn(url)){
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(function(cache){
        return cache.match(req).then(function(cached){
          if (cached) return cached;
          return fetch(req).then(function(res){
            if (res && (res.ok || res.type === "opaque"))
              cache.put(req, res.clone());
            return res;
          });
        });
      })
    );
    return;
  }

  /* archivos propios de la app */
  if (url.origin === self.location.origin){
    event.respondWith(
      caches.match(req, {ignoreSearch: true}).then(function(cached){
        var network = fetch(req).then(function(res){
          if (res && res.ok){
            var copy = res.clone();
            caches.open(SHELL_CACHE).then(function(cache){
              cache.put(req, copy);
            });
          }
          return res;
        }).catch(function(){ return cached; });
        return cached || network;
      })
    );
    return;
  }

  /* el resto (tráfico, reportes, clima, rutas): red en vivo.
     Sin internet eso no funciona y la app lo dice; no se finge. */
});
