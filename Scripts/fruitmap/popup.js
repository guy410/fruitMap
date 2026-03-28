/**
 * @fileoverview Popup HTML builder – all user text escaped.
 */
(function (global) {
  "use strict";

  var FM = (global.FruitMap = global.FruitMap || {});
  var esc = FM.utils.escapeHtml;

  function stars(n, max) {
    n = FM.utils.clamp(parseInt(n, 10) || 0, 0, max);
    var filled = new Array(n + 1).join("★");
    var empty = new Array(max - n + 1).join("☆");
    return '<span class="fruitmap-stars" aria-hidden="true">' + filled + empty + "</span>";
  }

  FM.popup = {
    /**
     * @param {FruitMap.Fruit} fruit
     * @returns {string}
     */
    buildHtml: function (fruit) {
      var typeLabel = esc((fruit.fruitType || "other").replace(/_/g, " "));
      var title = esc(fruit.name || "Untitled");
      var desc = esc(fruit.description || "").trim();
      var taste = fruit.tasteRating;
      var access = fruit.accessibilityRating;
      var color = FM.icons.resolve(fruit).color;
      var tasteValue = FM.utils.clamp(parseInt(taste, 10) || 0, 0, 10);
      var accessValue = FM.utils.clamp(parseInt(access, 10) || 0, 0, 10);
      var imageUrl = fruit.imageUrl
        ? esc(fruit.imageUrl)
        : fruit.imageDataUrl
          ? esc(fruit.imageDataUrl)
          : "";

      var descBlock = desc
        ? '<p class="fruitmap-card__desc">' + desc + "</p>"
        : "";
      var imageBlock = imageUrl
        ? '<div class="fruitmap-card__image-wrap"><img class="fruitmap-card__image" src="' +
          imageUrl +
          '" alt="' +
          title +
          ' image"/></div>'
        : "";
      var authState = FM.authState || {};
      var isAdmin = !!authState.isAdmin;
      var deleteBlock = isAdmin
        ? '<div class="fruitmap-card__admin-actions">' +
          '<button class="fruitmap-card__edit-btn" type="button" data-fruit-id="' +
          esc(fruit.id) +
          '" title="Edit fruit">\u270E Edit</button>' +
          '<button class="fruitmap-card__delete-btn" type="button" data-fruit-id="' +
          esc(fruit.id) +
          '">🗑 Delete fruit</button></div>'
        : "";

      return (
        '<article class="fruitmap-card">' +
        '<div class="fruitmap-card__type"><span class="fruitmap-card__type-dot" style="--type-color:' +
        esc(color) +
        '"></span>' +
        typeLabel +
        "</div>" +
        '<h3 class="fruitmap-card__title">' +
        title +
        "</h3>" +
        imageBlock +
        descBlock +
        '<div class="fruitmap-ratings">' +
        '<div class="fruitmap-rating"><div class="fruitmap-rating__label">Taste</div>' +
        '<div class="fruitmap-rating__value">' +
        stars(tasteValue, 10) +
        '<span class="fruitmap-rating__num">' +
        tasteValue +
        "/10</span>" +
        "</div></div>" +
        '<div class="fruitmap-rating"><div class="fruitmap-rating__label">Accessibility</div>' +
        '<div class="fruitmap-rating__value">' +
        stars(accessValue, 10) +
        '<span class="fruitmap-rating__num">' +
        accessValue +
        "/10</span>" +
        "</div></div>" +
        "</div>" +
        deleteBlock +
        "</article>"
      );
    },

    /**
     * @param {L.Marker} marker
     * @param {FruitMap.Fruit} fruit
     */
    bind: function (marker, fruit) {
      marker.bindPopup(FM.popup.buildHtml(fruit), {
        className: "fruitmap-popup",
        maxWidth: 420,
        autoPanPadding: [16, 16],
      });

      marker.on("popupopen", function (e) {
        var popup = e.popup;
        var popupEl = popup && popup.getElement ? popup.getElement() : null;
        if (!popupEl) return;
        var imageEl = popupEl.querySelector(".fruitmap-card__image");
        if (imageEl) {
          var fresh = imageEl.cloneNode(true);
          imageEl.parentNode.replaceChild(fresh, imageEl);
          imageEl = fresh;

          imageEl.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            imageEl.classList.toggle("is-expanded");
            var shell = popupEl.closest(".leaflet-popup");
            if (shell) {
              shell.classList.toggle("fruitmap-popup--image-expanded", imageEl.classList.contains("is-expanded"));
            }
            if (popup && typeof popup.update === "function") popup.update();
          });
        }

        var editBtn = popupEl.querySelector(".fruitmap-card__edit-btn");
        if (editBtn) {
          var editClone = editBtn.cloneNode(true);
          editBtn.parentNode.replaceChild(editClone, editBtn);
          editBtn = editClone;
          editBtn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var fruitId = this.getAttribute("data-fruit-id");
            if (!fruitId) return;
            var editor = FM.admin && FM.admin.editFruit ? FM.admin.editFruit : null;
            if (!editor) {
              global.alert("Admin edit is not available.");
              return;
            }
            editor(fruitId, {
              onSaved: function () {
                marker.closePopup();
              },
            }).catch(function (err) {
              global.alert((err && err.message) || "Could not open editor.");
            });
          });
        }

        var delBtn = popupEl.querySelector(".fruitmap-card__delete-btn");
        if (delBtn) {
          var delClone = delBtn.cloneNode(true);
          delBtn.parentNode.replaceChild(delClone, delBtn);
          delBtn = delClone;
          delBtn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var fruitId = this.getAttribute("data-fruit-id");
            if (!fruitId) return;
            var ok = global.confirm('Are you sure you want to delete "' + (fruit.name || "Untitled") + '"?');
            if (!ok) return;
            var deleter = FM.admin && FM.admin.deleteFruitById ? FM.admin.deleteFruitById : null;
            if (!deleter) {
              global.alert("Admin delete helper is not available.");
              return;
            }
            deleter(fruitId)
              .then(function () {
                marker.closePopup();
              })
              .catch(function (err) {
                global.alert((err && err.message) || "Failed to delete fruit.");
              });
          });
        }
      });
    },
  };
})(typeof window !== "undefined" ? window : this);
