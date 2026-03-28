/**
 * @fileoverview Global UI preferences (theme, text size, map icon scale). Persisted in localStorage.
 * Load after config.js. Map pages: load before icons.js / app.js.
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "fruitmap_settings_v1";
  var FM = (global.FruitMap = global.FruitMap || {});

  var TEXT_SCALES = { small: 0.92, medium: 1, large: 1.14 };
  var ICON_SCALES = { small: 0.85, medium: 1, large: 1.22 };

  var TILES_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
  var TILES_LIGHT = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";

  function defaultSettings() {
    return {
      theme: "dark",
      textSize: "medium",
      iconSize: "medium",
    };
  }

  function load() {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultSettings();
      var o = JSON.parse(raw);
      var d = defaultSettings();
      return {
        theme: o.theme === "light" ? "light" : "dark",
        textSize: TEXT_SCALES[o.textSize] != null ? o.textSize : d.textSize,
        iconSize: ICON_SCALES[o.iconSize] != null ? o.iconSize : d.iconSize,
      };
    } catch (err) {
      return defaultSettings();
    }
  }

  function apply(doc) {
    doc = doc || global.document;
    if (!doc || !doc.documentElement) return;
    var s = load();
    var root = doc.documentElement;
    root.setAttribute("data-fm-theme", s.theme === "light" ? "light" : "dark");
    var tScale = TEXT_SCALES[s.textSize] != null ? TEXT_SCALES[s.textSize] : 1;
    root.style.setProperty("--fm-body-scale", String(tScale));
    var iScale = ICON_SCALES[s.iconSize] != null ? ICON_SCALES[s.iconSize] : 1;
    root.style.setProperty("--fm-marker-scale", String(iScale));

    if (FM.config && FM.config.tiles) {
      FM.config.tiles.url = s.theme === "light" ? TILES_LIGHT : TILES_DARK;
    }
  }

  function getIconScale() {
    var s = load();
    return ICON_SCALES[s.iconSize] != null ? ICON_SCALES[s.iconSize] : 1;
  }

  function rebuildMapVisuals() {
    if (FM.icons && typeof FM.icons.clearCache === "function") {
      FM.icons.clearCache();
    }
    var inst = global.FruitMapInstance;
    if (!inst || !inst.map || typeof L === "undefined") return;

    var map = inst.map;
    var tiles = FM.config && FM.config.tiles;
    if (tiles && tiles.url && typeof L !== "undefined" && typeof L.TileLayer !== "undefined") {
      map.eachLayer(function (layer) {
        if (layer instanceof L.TileLayer && typeof layer.setUrl === "function") {
          layer.setUrl(tiles.url);
        }
      });
    }

    var fruits = inst.fruits || [];
    if (inst.bundle && inst.bundle.layer) {
      if (map.hasLayer(inst.bundle.layer)) {
        map.removeLayer(inst.bundle.layer);
      }
    }
    if (FM.fruitLayer && typeof FM.fruitLayer.build === "function") {
      inst.bundle = FM.fruitLayer.build(map, fruits, { chunkSize: 400 });
    }
  }

  function save(partial) {
    var cur = load();
    var next = Object.assign({}, cur, partial || {});
    if (next.theme !== "light") next.theme = "dark";
    if (TEXT_SCALES[next.textSize] == null) next.textSize = "medium";
    if (ICON_SCALES[next.iconSize] == null) next.iconSize = "medium";
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (err) {}
    apply();
    try {
      global.dispatchEvent(new CustomEvent("fruitmap:settings-changed", { detail: next }));
    } catch (err) {}
    rebuildMapVisuals();
  }

  FM.settings = {
    STORAGE_KEY: STORAGE_KEY,
    TEXT_SCALES: TEXT_SCALES,
    ICON_SCALES: ICON_SCALES,
    load: load,
    save: save,
    apply: apply,
    getIconScale: getIconScale,
  };

  apply();

  global.addEventListener("storage", function (e) {
    if (e.key !== STORAGE_KEY) return;
    apply();
    rebuildMapVisuals();
  });
})(typeof window !== "undefined" ? window : this);
