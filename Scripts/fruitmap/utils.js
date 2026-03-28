/**
 * @fileoverview Small helpers (no dependencies). Safe HTML escaping for popups.
 */
(function (global) {
  "use strict";

  var FM = (global.FruitMap = global.FruitMap || {});

  FM.utils = {
    /**
     * Escape text for insertion into HTML.
     * @param {*} value
     * @returns {string}
     */
    escapeHtml: function (value) {
      if (value == null) return "";
      var s = String(value);
      return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    },

    /**
     * Clamp n to [min, max].
     */
    clamp: function (n, min, max) {
      return Math.max(min, Math.min(max, n));
    },

    /**
     * Debounce function calls (e.g. search input).
     */
    debounce: function (fn, ms) {
      var t;
      return function () {
        var ctx = this;
        var args = arguments;
        clearTimeout(t);
        t = setTimeout(function () {
          fn.apply(ctx, args);
        }, ms);
      };
    },
  };
})(typeof window !== "undefined" ? window : this);
