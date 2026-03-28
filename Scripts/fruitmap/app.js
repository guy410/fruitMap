/**
 * @fileoverview FruitMap bootstrap. WebForms: register ScriptReferences in order:
 *   Leaflet → markercluster (optional) → utils, config, icons, popup, fruit-layer, app
 * Then set window.FruitMapBootstrap = { fruits: [...] } before this file, or pass init().
 */
(function (global) {
  "use strict";

  var FM = (global.FruitMap = global.FruitMap || {});

  /**
   * @param {FruitMap.Fruit[]} fruits
   * @param {string} q
   * @returns {function(FruitMap.Fruit): boolean}
   */
  function matchQuery(fruits, q) {
    q = (q || "").trim().toLowerCase();
    if (!q) {
      return function () {
        return true;
      };
    }
    return function (f) {
      var hay = (
        (f.name || "") +
        " " +
        (f.description || "") +
        " " +
        (f.fruitType || "")
      ).toLowerCase();
      return hay.indexOf(q) !== -1;
    };
  }

  /**
   * @param {FruitMap.InitOptions} [options]
   * @returns {{ map: L.Map, bundle: { layer: L.Layer, markers: L.Marker[] } }}
   */
  FM.init = function (options) {
    options = options || {};
    var elId = options.mapElementId || "fruitmap-map";
    var el = document.getElementById(elId);
    if (!el) {
      console.warn("FruitMap: element #" + elId + " not found");
      return null;
    }

    var cfg = FM.config.map;
    var map = L.map(elId, {
      preferCanvas: cfg.preferCanvas,
      zoomControl: true,
      attributionControl: true,
    });

    map.setView(cfg.center, cfg.zoom);

    var tiles = FM.config.tiles;
    L.tileLayer(tiles.url, {
      attribution: tiles.attribution,
      subdomains: tiles.subdomains,
      maxZoom: tiles.maxZoom,
    }).addTo(map);

    var boot = global.FruitMapBootstrap;
    var fruits = options.fruits || (boot && boot.fruits) || [];
    var bundle = FM.fruitLayer.build(map, fruits, { chunkSize: options.chunkSize });

    if (fruits.length && options.fitBounds !== false) {
      var valid = fruits.filter(function (f) {
        return f.lat != null && f.lng != null;
      });
      if (valid.length === 1) {
        map.setView([+valid[0].lat, +valid[0].lng], Math.max(cfg.zoom, 15));
      } else if (valid.length > 1) {
        var b = L.latLngBounds(
          valid.map(function (f) {
            return [+f.lat, +f.lng];
          })
        );
        map.fitBounds(b.pad(0.12), { maxZoom: 16, animate: true });
      }
    }

    var searchInput = options.searchInputId
      ? document.getElementById(options.searchInputId)
      : document.querySelector(".fruitmap-search input");

    if (searchInput) {
      var runFilter = FM.utils.debounce(function () {
        var pred = matchQuery(fruits, searchInput.value);
        FM.fruitLayer.setFilter(bundle, pred);
      }, 200);
      searchInput.addEventListener("input", runFilter);
    }

    global.FruitMapInstance = { map: map, bundle: bundle, fruits: fruits };
    return global.FruitMapInstance;
  };

  document.addEventListener("DOMContentLoaded", function () {
    if (global.FruitMapAutoInit === false) return;
    if (document.getElementById("fruitmap-map")) FM.init({});
  });
})(typeof window !== "undefined" ? window : this);
