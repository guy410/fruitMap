/**
 * @fileoverview Marker layer with optional clustering and chunked adds for smooth UI.
 */
(function (global) {
  "use strict";

  var FM = (global.FruitMap = global.FruitMap || {});

  /**
   * @param {L.Map} map
   * @param {FruitMap.Config} config
   * @returns {L.LayerGroup|*}
   */
  function createClusterLayer(map, config) {
    var c = (config && config.cluster) || {};
    if (typeof L.markerClusterGroup === "function") {
      return L.markerClusterGroup({
        maxClusterRadius: c.maxClusterRadius,
        spiderfyOnMaxZoom: c.spiderfyOnMaxZoom,
        showCoverageOnHover: c.showCoverageOnHover,
        zoomToBoundsOnClick: c.zoomToBoundsOnClick,
        disableClusteringAtZoom: c.disableClusteringAtZoom,
        animate: true,
        chunkDelay: 0,
      });
    }
    return L.layerGroup();
  }

  /**
   * @param {FruitMap.Fruit} fruit
   * @returns {boolean}
   */
  function validFruit(fruit) {
    if (!fruit || fruit.lat == null || fruit.lng == null) return false;
    var lat = Number(fruit.lat);
    var lng = Number(fruit.lng);
    return !isNaN(lat) && !isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  }

  FM.fruitLayer = {
    /**
     * @param {L.Map} map
     * @param {FruitMap.Fruit[]} fruits
     * @param {{ chunkSize?: number }} [options]
     * @returns {{ layer: L.Layer, markers: L.Marker[], byId: Object.<string|number, L.Marker> }}
     */
    build: function (map, fruits, options) {
      options = options || {};
      var chunkSize = options.chunkSize != null ? options.chunkSize : 400;
      var config = FM.config;
      var layer = createClusterLayer(map, config);
      /** @type {L.Marker[]} */
      var markers = [];
      var byId = {};

      var list = (fruits || []).filter(validFruit);

      function addChunk(start) {
        var end = Math.min(start + chunkSize, list.length);
        for (var i = start; i < end; i++) {
          var f = list[i];
          var m = L.marker([Number(f.lat), Number(f.lng)], {
            icon: FM.icons.getIcon(f),
            riseOnHover: true,
          });
          FM.popup.bind(m, f);
          m.fruitMapId = f.id;
          m.fruitMapData = f;
          m.on("popupopen", function () {
            var el = this.getElement();
            if (el) el.classList.add("fruitmap-marker--highlight");
          });
          m.on("popupclose", function () {
            var el = this.getElement();
            if (el) el.classList.remove("fruitmap-marker--highlight");
          });
          layer.addLayer(m);
          markers.push(m);
          if (f.id != null) byId[f.id] = m;
        }
        if (end < list.length) {
          requestAnimationFrame(function () {
            addChunk(end);
          });
        }
      }

      if (list.length) addChunk(0);
      map.addLayer(layer);

      return { layer: layer, markers: markers, byId: byId };
    },

    /**
     * Filter markers by predicate; O(n) but simple for moderate counts.
     * For huge datasets, prefer server-side bbox + type filters.
     * @param {{ layer: L.Layer, markers: L.Marker[] }} bundle
     * @param {function(FruitMap.Fruit): boolean} pred
     */
    setFilter: function (bundle, pred) {
      for (var j = 0; j < bundle.markers.length; j++) {
        var mk = bundle.markers[j];
        var fr = mk.fruitMapData;
        var show = fr && pred(fr);
        if (show) {
          if (!bundle.layer.hasLayer(mk)) bundle.layer.addLayer(mk);
        } else {
          if (bundle.layer.hasLayer(mk)) bundle.layer.removeLayer(mk);
        }
      }
    },
  };
})(typeof window !== "undefined" ? window : this);
