/**
 * @fileoverview Cached Leaflet image icons from /markers.
 */
(function (global) {
  "use strict";

  var FM = (global.FruitMap = global.FruitMap || {});
  var cfg = FM.config || {};
  var types = cfg.fruitTypes || {};

  /** @type {Object.<string, L.Icon|L.DivIcon>} */
  var cache = {};

  var markerBasePath = "markers/";
  var markerByType = {
    orange: "orangeMark.png",
    lychee: "licheeMark.png",
    lichee: "licheeMark.png",
    lemon: "lemonMark.png",
    pomelo: "pomeloMark.png",
    raspberry: "raspberryMark.png",
    avocado: "avocadoMark.png",
    other: "blankFruitMark.png",
  };

  /**
   * Normalize server type string.
   * @param {string} type
   */
  function normType(type) {
    return String(type || "other")
      .trim()
      .toLowerCase();
  }

  /**
   * Resolve accent color and glyph for a fruit row.
   * @param {FruitMap.Fruit} fruit
   * @returns {{ color: string, glyph: string, key: string }}
   */
  function resolve(fruit) {
    var t = normType(fruit.fruitType);
    var meta = types[t] || types.other || { color: "#3dd68c", glyph: "?" };
    var isExplicitOther = t === "other";
    var isUnknownType = !types[t];
    var custom = fruit.customColor != null ? String(fruit.customColor).trim() : "";
    var color;
    if (isExplicitOther) {
      color = custom || (meta.color || "#888888");
    } else if (isUnknownType && custom) {
      color = custom;
    } else {
      color = meta.color || "#3dd68c";
    }
    var glyph = (meta.glyph || "?").slice(0, 2);
    var key =
      isExplicitOther || (isUnknownType && custom)
        ? "other:" + String(color).toLowerCase()
        : t;
    return { color: color, glyph: glyph, key: key };
  }

  FM.icons = {
    resolve: resolve,

    /**
     * @param {FruitMap.Fruit} fruit
     * @returns {L.DivIcon}
     */
    getIcon: function (fruit) {
      var scale =
        FM.settings && typeof FM.settings.getIconScale === "function" ? FM.settings.getIconScale() : 1;
      var scaled = function (n) {
        return Math.max(16, Math.round(Number(n) * scale));
      };

      var resolved = resolve(fruit || {});
      var t = normType(fruit && fruit.fruitType);
      var typeKey = markerByType[t] ? t : "other";
      var scaleTag = String(Math.round(scale * 100));
      var cacheKey = (typeKey === "other" ? resolved.key : typeKey) + "@" + scaleTag;
      if (typeKey !== "other" && cache[cacheKey]) return cache[cacheKey];

      if (typeKey === "other") {
        var blankIconUrl = markerBasePath + markerByType.other;
        var colorCss = FM.utils.escapeHtml(resolved.color);
        var maskUrlCss = "url('" + FM.utils.escapeHtml(blankIconUrl) + "')";
        var glyph = FM.utils.escapeHtml(resolved.glyph || "?");
        var html =
          '<div class="fruitmap-marker fruitmap-marker--other" style="--other-fruit-color:' +
          colorCss +
          '">' +
          '<span class="fruitmap-marker__other-mask" style="background-color:' +
          colorCss +
          ";-webkit-mask-image:" +
          maskUrlCss +
          ";mask-image:" +
          maskUrlCss +
          '"></span>' +
          '<span class="fruitmap-marker__glyph-text" aria-hidden="true">' +
          glyph +
          "</span>" +
          "</div>";

        var side = scaled(52);
        var half = Math.round(side / 2);
        return L.divIcon({
          className: "fruitmap-marker-root",
          html: html,
          iconSize: [side, side],
          iconAnchor: [half, side],
          popupAnchor: [0, -scaled(44)],
        });
      }

      var w = scaled(42);
      var halfW = Math.round(w / 2);
      var icon = L.icon({
        iconUrl: markerBasePath + markerByType[typeKey],
        iconSize: [w, w],
        iconAnchor: [halfW, w],
        popupAnchor: [0, -scaled(36)],
      });

      cache[cacheKey] = icon;
      return icon;
    },

    /** Clear cache (e.g. after hot reload in dev). */
    clearCache: function () {
      cache = {};
    },
  };
})(typeof window !== "undefined" ? window : this);
