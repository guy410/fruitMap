/**
 * @fileoverview Map defaults and fruit-type metadata. Tune for your region.
 *
 * @typedef {Object} FruitMap.Fruit
 * @property {string|number} [id]
 * @property {string} name
 * @property {string} [description]
 * @property {string} fruitType – e.g. orange, lemon, other (matched case-insensitively)
 * @property {string} [customColor] – hex (e.g. #ff6b9d) for type "other" or unknown types
 * @property {number} tasteRating
 * @property {number} accessibilityRating
 * @property {number} lat
 * @property {number} lng
 *
 * @typedef {Object} FruitMap.InitOptions
 * @property {string} [mapElementId]
 * @property {string} [searchInputId]
 * @property {FruitMap.Fruit[]} [fruits]
 * @property {number} [chunkSize]
 * @property {boolean} [fitBounds]
 */
(function (global) {
  "use strict";

  var FM = (global.FruitMap = global.FruitMap || {});

  /** @type {FruitMap.Config} */
  FM.config = {
    map: {
      /** Initial view [lat, lng] */
      center: [32.0853, 34.7818],
      zoom: 13,
      minZoom: 3,
      maxZoom: 19,
      /** Better performance with many markers when supported */
      preferCanvas: true,
    },

    /**
     * Tile layer – swap for your provider / API key.
     * Carto dark matter: readable with our UI; respect their ToS.
     */
    tiles: {
      url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> ' +
        '&copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains: "abcd",
      maxZoom: 20,
    },

    /**
     * Known fruit types → pin accent color + short glyph label in SVG.
     * Keys should match server `fruitType` (case-insensitive).
     */
    fruitTypes: {
      orange: { color: "#f5a623", glyph: "Or" },
      lemon: { color: "#f5e663", glyph: "Lm" },
      lime: { color: "#7ed957", glyph: "Li" },
      avocado: { color: "#6b8c42", glyph: "Av" },
      apple: { color: "#e85d4c", glyph: "Ap" },
      grape: { color: "#9b59b6", glyph: "Gr" },
      berry: { color: "#e056fd", glyph: "Be" },
      banana: { color: "#f9e79f", glyph: "Bn" },
      mango: { color: "#ffb347", glyph: "Mg" },
      fig: { color: "#a0522d", glyph: "Fg" },
      pomegranate: { color: "#c0392b", glyph: "Po" },
      other: { color: null, glyph: "?" },
    },

    cluster: {
      /** Max radius in pixels to group markers */
      maxClusterRadius: 56,
      /** Spiderfy on max zoom when clicking a cluster */
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      disableClusteringAtZoom: 18,
    },
  };
})(typeof window !== "undefined" ? window : this);
