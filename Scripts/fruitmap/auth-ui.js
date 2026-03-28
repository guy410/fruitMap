(function (global) {
  "use strict";

  var FM = global.FruitMap = global.FruitMap || {};
  var ADMIN_EMAIL = "guy.x.baron410@gmail.com";

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "className") node.className = attrs[k];
        else if (k === "textContent") node.textContent = attrs[k];
        else node.setAttribute(k, String(attrs[k]));
      });
    }
    if (children && children.length) {
      children.forEach(function (c) {
        if (c == null) return;
        if (typeof c === "string") node.appendChild(document.createTextNode(c));
        else node.appendChild(c);
      });
    }
    return node;
  }

  function escapeHtml(s) {
    if (s == null) return "";
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function formatAuthError(err) {
    if (!err) return "Auth failed.";
    if (typeof err === "string") return err;

    // Supabase errors commonly include message / error_description / error.
    var msg = err.message || err.error_description || err.error || "Auth failed.";
    if (err.status) msg += " (status " + err.status + ")";
    return msg;
  }

  function isExistingEmailError(err) {
    if (!err) return false;
    var msg = (err.message || err.error_description || err.error || "").toLowerCase();
    // Supabase commonly returns one of these for duplicate emails.
    if (msg.indexOf("user already registered") !== -1) return true;
    if (msg.indexOf("already registered") !== -1) return true;
    if (msg.indexOf("email address already") !== -1) return true;
    if (msg.indexOf("email") !== -1 && msg.indexOf("already") !== -1) return true;
    if (msg.indexOf("duplicate") !== -1 && msg.indexOf("user") !== -1) return true;
    // Some setups return 422/409-like semantics.
    if (err.status === 422 || err.status === 409) return true;
    return false;
  }

  function createBackdrop() {
    return el("div", { className: "fruitmap-auth-backdrop" });
  }

  function createModal() {
    var modal = el("div", { className: "fruitmap-auth-modal", role: "dialog", "aria-modal": "true" });

    var title = el("div", { className: "fruitmap-auth-modal__title" }, []);
    var body = el("div", { className: "fruitmap-auth-modal__body" }, []);

    modal.appendChild(title);
    modal.appendChild(body);
    return { modal: modal, titleEl: title, bodyEl: body };
  }

  function isAdminSession(session) {
    var email = session && session.user && session.user.email ? String(session.user.email) : "";
    return email.trim().toLowerCase() === ADMIN_EMAIL;
  }

  function removeFruitFromMapState(fruitId) {
    var inst = global.FruitMapInstance;
    if (!inst || !inst.bundle) return;
    var bundle = inst.bundle;
    var key = String(fruitId);

    var marker = null;
    if (bundle.byId && bundle.byId[fruitId]) marker = bundle.byId[fruitId];
    if (!marker && bundle.byId && bundle.byId[key]) marker = bundle.byId[key];
    if (marker && bundle.layer && bundle.layer.hasLayer(marker)) {
      bundle.layer.removeLayer(marker);
    }

    if (bundle.byId) {
      delete bundle.byId[fruitId];
      delete bundle.byId[key];
    }

    if (Array.isArray(bundle.markers)) {
      bundle.markers = bundle.markers.filter(function (m) {
        return String(m && m.fruitMapId) !== key;
      });
    }

    if (Array.isArray(inst.fruits)) {
      inst.fruits = inst.fruits.filter(function (f) {
        return String(f && f.id) !== key;
      });
    }
  }

  function deleteFruitById(supabase, fruitId) {
    return supabase
      .from("fruits")
      .delete()
      .eq("id", fruitId)
      .then(function (res) {
        if (res.error) throw res.error;
        removeFruitFromMapState(fruitId);
        try {
          global.dispatchEvent(new CustomEvent("fruitmap:fruit-deleted", { detail: { id: fruitId } }));
        } catch (_) {}
      });
  }

  function updateFruitOnMap(fruitRow) {
    var mapper = FM.mapRowToFruit;
    if (!mapper || !fruitRow) return;
    var f = mapper(fruitRow);
    var inst = global.FruitMapInstance;
    if (!inst || !inst.bundle) return;
    var key = String(f.id);
    var byId = inst.bundle.byId;
    var marker = byId[f.id] != null ? byId[f.id] : byId[key];

    if (Array.isArray(inst.fruits)) {
      var found = false;
      for (var i = 0; i < inst.fruits.length; i++) {
        if (String(inst.fruits[i].id) === key) {
          inst.fruits[i] = f;
          found = true;
          break;
        }
      }
      if (!found) inst.fruits.push(f);
    }

    if (!marker || !global.L) return;

    marker.fruitMapData = f;
    marker.setLatLng(global.L.latLng(f.lat, f.lng));
    marker.setIcon(FM.icons.getIcon(f));
    marker.unbindPopup();
    FM.popup.bind(marker, f);

    var layer = inst.bundle.layer;
    if (layer && typeof layer.refreshClusters === "function") {
      layer.refreshClusters();
    }
  }

  function saveFruitEdits(supabase, fruitId, payload) {
    return supabase
      .from("fruits")
      .update(payload)
      .eq("id", fruitId)
      .select("id,name,description,lat,lng,taste_rating,accessibility_rating,type,color,image_url")
      .then(function (res) {
        if (res.error) throw res.error;
        var row = res.data && res.data[0];
        if (!row) throw new Error("Update did not return a row.");
        updateFruitOnMap(row);
        try {
          global.dispatchEvent(new CustomEvent("fruitmap:fruit-updated", { detail: { id: fruitId, row: row } }));
        } catch (_) {}
        return row;
      });
  }

  function openFruitEditModal(supabase, row, options) {
    options = options || {};
    var onSaved = options.onSaved;

    var backdrop = createBackdrop();
    backdrop.classList.add("fruitmap-edit-backdrop");
    var modalParts = createModal();
    modalParts.modal.classList.add("fruitmap-admin-modal", "fruitmap-fruit-edit-modal");
    modalParts.titleEl.textContent = "Edit fruit";
    backdrop.appendChild(modalParts.modal);
    document.body.appendChild(backdrop);

    function removeBackdrop() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    }

    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) removeBackdrop();
    });

    var errEl = el("div", { className: "fruitmap-auth-error", textContent: "" });

    var nameLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Name" });
    var nameIn = el("input", { className: "fruitmap-auth-field__input", type: "text", required: "required" });
    nameIn.value = row.name || "";

    var descLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Description" });
    var descIn = el("textarea", { className: "fruitmap-auth-field__input fruitmap-fruit-edit__textarea", rows: "3" });
    descIn.value = row.description || "";

    var typeLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Type" });
    var typeSel = el("select", { className: "fruitmap-auth-field__input" });
    var typeOpts = [
      ["orange", "Orange"],
      ["lychee", "Lychee"],
      ["lemon", "Lemon"],
      ["pomelo", "Pomelo"],
      ["raspberry", "Raspberry"],
      ["avocado", "Avocado"],
      ["other", "Other"],
    ];
    var currentType = String(row.type || "other").toLowerCase();
    typeOpts.forEach(function (opt) {
      typeSel.appendChild(el("option", { value: opt[0], textContent: opt[1] }));
    });
    typeSel.value = typeOpts.some(function (o) {
      return o[0] === currentType;
    })
      ? currentType
      : "other";

    var colorWrap = el("div", { className: "fruitmap-auth-field" });
    var colorLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Color (custom type)" });
    var colorIn = el("input", { className: "fruitmap-auth-field__input", type: "color" });
    colorIn.value = (row.color && String(row.color).trim()) || "#888888";
    colorWrap.appendChild(colorLbl);
    colorWrap.appendChild(colorIn);

    function syncColorField() {
      var show = typeSel.value === "other";
      colorWrap.style.display = show ? "" : "none";
    }
    typeSel.addEventListener("change", syncColorField);
    syncColorField();

    var tasteLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Taste (0–10)" });
    var tasteIn = el("input", { className: "fruitmap-auth-field__input", type: "number", min: "0", max: "10", required: "required" });
    tasteIn.value = String(row.taste_rating != null ? row.taste_rating : 5);

    var accLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Accessibility (0–10)" });
    var accIn = el("input", { className: "fruitmap-auth-field__input", type: "number", min: "0", max: "10", required: "required" });
    accIn.value = String(row.accessibility_rating != null ? row.accessibility_rating : 5);

    var latLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Latitude" });
    var latIn = el("input", { className: "fruitmap-auth-field__input", type: "text", required: "required" });
    latIn.value = String(row.lat != null ? row.lat : "");

    var lngLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Longitude" });
    var lngIn = el("input", { className: "fruitmap-auth-field__input", type: "text", required: "required" });
    lngIn.value = String(row.lng != null ? row.lng : "");

    var imgLbl = el("label", { className: "fruitmap-auth-field__label", textContent: "Image URL (optional)" });
    var imgIn = el("input", { className: "fruitmap-auth-field__input", type: "text" });
    imgIn.value = row.image_url != null ? String(row.image_url) : "";
    imgIn.placeholder = "https://… or leave empty";

    var actions = el("div", { className: "fruitmap-fruit-edit__actions" });
    var cancelBtn = el("button", { className: "fruitmap-btn fruitmap-btn--secondary", type: "button", textContent: "Cancel" });
    var saveBtn = el("button", { className: "fruitmap-btn fruitmap-btn--primary", type: "submit", textContent: "Save" });
    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);

    cancelBtn.addEventListener("click", function () {
      removeBackdrop();
    });

    var form = el("form", { className: "fruitmap-auth-form fruitmap-fruit-edit-form" });
    form.appendChild(errEl);
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [nameLbl, nameIn]));
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [descLbl, descIn]));
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [typeLbl, typeSel]));
    form.appendChild(colorWrap);
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [tasteLbl, tasteIn]));
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [accLbl, accIn]));
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [latLbl, latIn]));
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [lngLbl, lngIn]));
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [imgLbl, imgIn]));
    form.appendChild(actions);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      errEl.textContent = "";

      var lat = Number(latIn.value);
      var lng = Number(lngIn.value);
      if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        errEl.textContent = "Enter valid latitude (−90…90) and longitude (−180…180).";
        return;
      }

      var tVal = parseInt(tasteIn.value, 10);
      var aVal = parseInt(accIn.value, 10);
      if (isNaN(tVal) || tVal < 0 || tVal > 10 || isNaN(aVal) || aVal < 0 || aVal > 10) {
        errEl.textContent = "Taste and accessibility must be between 0 and 10.";
        return;
      }

      var selType = typeSel.value;
      var imgTrim = (imgIn.value || "").trim();
      var payload = {
        name: (nameIn.value || "").trim() || "Untitled",
        description: (descIn.value || "").trim(),
        type: selType,
        color:
          selType === "other" ? String(colorIn.value || "#888888").trim().toLowerCase() : null,
        taste_rating: tVal,
        accessibility_rating: aVal,
        lat: lat,
        lng: lng,
        image_url: imgTrim || null,
      };

      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
      saveFruitEdits(supabase, row.id, payload)
        .then(function () {
          removeBackdrop();
          if (typeof onSaved === "function") onSaved();
        })
        .catch(function (err) {
          errEl.textContent = (err && err.message) || "Could not save changes.";
          saveBtn.disabled = false;
          saveBtn.textContent = "Save";
        });
    });

    modalParts.bodyEl.appendChild(form);
  }

  FM.admin = FM.admin || {};
  FM.admin.deleteFruitById = function (fruitId) {
    var supabase = global.FruitMapSupabase && global.FruitMapSupabase.client;
    if (!supabase) return Promise.reject(new Error("Supabase client not initialized"));
    return deleteFruitById(supabase, fruitId);
  };

  FM.admin.editFruit = function (fruitId, options) {
    var supabase = global.FruitMapSupabase && global.FruitMapSupabase.client;
    if (!supabase) {
      global.alert("Supabase client not initialized");
      return Promise.reject(new Error("Supabase client not initialized"));
    }
    return supabase
      .from("fruits")
      .select("id,name,description,type,user_id,taste_rating,accessibility_rating,lat,lng,color,image_url")
      .eq("id", fruitId)
      .maybeSingle()
      .then(function (res) {
        if (res.error) throw res.error;
        if (!res.data) throw new Error("Fruit not found.");
        openFruitEditModal(supabase, res.data, options || {});
      });
  };

  function buildTable(columns, rows) {
    var wrap = el("div", { className: "fruitmap-admin-table-wrap" });
    var table = el("table", { className: "fruitmap-admin-table" });
    var thead = el("thead");
    var trh = el("tr");

    for (var i = 0; i < columns.length; i++) {
      trh.appendChild(el("th", { textContent: columns[i].label }));
    }
    thead.appendChild(trh);
    table.appendChild(thead);

    var tbody = el("tbody");
    if (!rows || !rows.length) {
      var emptyRow = el("tr");
      var emptyCell = el("td", { textContent: "No records." });
      emptyCell.colSpan = columns.length;
      emptyRow.appendChild(emptyCell);
      tbody.appendChild(emptyRow);
    } else {
      for (var r = 0; r < rows.length; r++) {
        var tr = el("tr");
        for (var c = 0; c < columns.length; c++) {
          var key = columns[c].key;
          var value = rows[r][key];
          if (value == null || value === "") value = "-";
          tr.appendChild(el("td", { textContent: String(value) }));
        }
        tbody.appendChild(tr);
      }
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function openAdminPanel(supabase) {
    var backdrop = createBackdrop();
    var modalParts = createModal();
    modalParts.modal.classList.add("fruitmap-admin-modal");
    modalParts.titleEl.textContent = "Admin";
    backdrop.appendChild(modalParts.modal);
    document.body.appendChild(backdrop);

    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    });

    var closeBtn = el("button", {
      className: "fruitmap-btn fruitmap-btn--secondary fruitmap-admin-close",
      type: "button",
      textContent: "Close",
    });
    closeBtn.addEventListener("click", function () {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    });
    modalParts.titleEl.appendChild(closeBtn);

    var usersSection = el("section", { className: "fruitmap-admin-section" });
    usersSection.appendChild(el("h3", { className: "fruitmap-admin-section__title", textContent: "Users" }));
    var usersStatus = el("div", { className: "fruitmap-admin-status", textContent: "Loading users..." });
    usersSection.appendChild(usersStatus);

    var fruitsSection = el("section", { className: "fruitmap-admin-section" });
    fruitsSection.appendChild(el("h3", { className: "fruitmap-admin-section__title", textContent: "Fruits" }));
    var fruitsStatus = el("div", { className: "fruitmap-admin-status", textContent: "Loading fruits..." });
    fruitsSection.appendChild(fruitsStatus);

    modalParts.bodyEl.appendChild(usersSection);
    modalParts.bodyEl.appendChild(fruitsSection);

    function loadUsers() {
      // Option A (recommended): create RPC admin_list_users().
      // Option B: expose a profiles table with email/name fields.
      return supabase
        .rpc("admin_list_users")
        .then(function (res) {
          if (!res.error && Array.isArray(res.data)) return { rows: res.data, source: "rpc" };
          return supabase
            .from("profiles")
            .select("id,name,email,created_at")
            .order("created_at", { ascending: false })
            .then(function (profileRes) {
              if (profileRes.error) throw profileRes.error;
              return { rows: profileRes.data || [], source: "profiles" };
            });
        });
    }

    function loadFruits() {
      return supabase
        .from("fruits")
        .select("id,name,description,type,user_id,taste_rating,accessibility_rating,lat,lng,color,image_url")
        .order("id", { ascending: false });
    }

    loadUsers()
      .then(function (usersRes) {
        usersStatus.textContent = "";
        usersSection.appendChild(
          buildTable(
            [
              { key: "id", label: "ID" },
              { key: "name", label: "Name" },
              { key: "email", label: "Email" },
              { key: "created_at", label: "Created" },
            ],
            usersRes.rows || []
          )
        );
      })
      .catch(function (err) {
        var msg = (err && err.message) || "Could not load users.";
        usersStatus.textContent =
          msg +
          " To enable this, create either RPC `admin_list_users()` or a readable `profiles` table for admin.";
      });

    function renderFruits(rows) {
      fruitsStatus.textContent = "";
      var oldTable = fruitsSection.querySelector(".fruitmap-admin-table-wrap");
      if (oldTable && oldTable.parentNode) oldTable.parentNode.removeChild(oldTable);

      var tableWrap = el("div", { className: "fruitmap-admin-table-wrap" });
      var table = el("table", { className: "fruitmap-admin-table" });
      var thead = el("thead");
      var headRow = el("tr");
      ["ID", "Name", "Type", "User ID", "Taste", "Access", "Actions"].forEach(function (h) {
        headRow.appendChild(el("th", { textContent: h }));
      });
      thead.appendChild(headRow);
      table.appendChild(thead);

      var tbody = el("tbody");
      if (!rows || !rows.length) {
        var emptyRow = el("tr");
        var emptyCell = el("td", { textContent: "No records." });
        emptyCell.colSpan = 7;
        emptyRow.appendChild(emptyCell);
        tbody.appendChild(emptyRow);
      } else {
        rows.forEach(function (row) {
          var tr = el("tr");
          tr.appendChild(el("td", { textContent: String(row.id) }));
          tr.appendChild(el("td", { textContent: row.name ? String(row.name) : "-" }));
          tr.appendChild(el("td", { textContent: row.type ? String(row.type) : "-" }));
          tr.appendChild(el("td", { textContent: row.user_id ? String(row.user_id) : "-" }));
          tr.appendChild(el("td", { textContent: row.taste_rating != null ? String(row.taste_rating) : "-" }));
          tr.appendChild(el("td", { textContent: row.accessibility_rating != null ? String(row.accessibility_rating) : "-" }));

          var actionTd = el("td");
          actionTd.className = "fruitmap-admin-actions-cell";

          var editBtn = el("button", {
            className: "fruitmap-admin-edit-btn",
            type: "button",
            title: "Edit fruit",
            textContent: "\u270E",
          });
          editBtn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            openFruitEditModal(supabase, row, {
              onSaved: function () {
                loadFruits()
                  .then(function (refreshRes) {
                    if (refreshRes.error) throw refreshRes.error;
                    renderFruits(refreshRes.data || []);
                  })
                  .catch(function (err) {
                    global.alert((err && err.message) || "Failed to refresh fruits.");
                  });
              },
            });
          });

          var deleteBtn = el("button", {
            className: "fruitmap-admin-delete-btn",
            type: "button",
            title: "Delete fruit",
            textContent: "🗑",
          });
          deleteBtn.addEventListener("click", function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            var confirmDelete = global.confirm('Are you sure you want to delete "' + (row.name || "Untitled") + '"?');
            if (!confirmDelete) return;
            deleteFruitById(supabase, row.id)
              .then(function () {
                return loadFruits();
              })
              .then(function (refreshRes) {
                if (refreshRes.error) throw refreshRes.error;
                renderFruits(refreshRes.data || []);
              })
              .catch(function (err) {
                global.alert((err && err.message) || "Failed to delete fruit.");
              });
          });
          actionTd.appendChild(editBtn);
          actionTd.appendChild(deleteBtn);
          tr.appendChild(actionTd);
          tbody.appendChild(tr);
        });
      }

      table.appendChild(tbody);
      tableWrap.appendChild(table);
      fruitsSection.appendChild(tableWrap);
    }

    loadFruits()
      .then(function (fruitsRes) {
        if (fruitsRes.error) throw fruitsRes.error;
        renderFruits(fruitsRes.data || []);
      })
      .catch(function (err) {
        fruitsStatus.textContent = (err && err.message) || "Could not load fruits.";
      });
  }

  function buildAuthForm(mode) {
    // mode: "login" | "register"
    var form = el("form", { className: "fruitmap-auth-form" });

    var title = mode === "login" ? "Log in" : "Create account";
    var nameInput = null;

    if (mode === "register") {
      var nameLabel = el("label", { className: "fruitmap-auth-field__label", textContent: "Name" });
      nameInput = el("input", {
        className: "fruitmap-auth-field__input",
        type: "text",
        required: "required",
        autocomplete: "name",
        placeholder: "Your name",
      });
      nameInput.name = "name";
      form.appendChild(el("div", { className: "fruitmap-auth-field" }, [nameLabel, nameInput]));
    }

    var emailLabel = el("label", { className: "fruitmap-auth-field__label", textContent: "Email" });
    var emailInput = el("input", { className: "fruitmap-auth-field__input", type: "email", required: "required", autocomplete: "email" });
    emailInput.name = "email";

    var pwLabel = el("label", { className: "fruitmap-auth-field__label", textContent: "Password" });
    var pwInput = el("input", { className: "fruitmap-auth-field__input", type: "password", required: "required", autocomplete: mode === "login" ? "current-password" : "new-password" });
    pwInput.name = "password";

    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [emailLabel, emailInput]));
    form.appendChild(el("div", { className: "fruitmap-auth-field" }, [pwLabel, pwInput]));

    var confirmInput = null;
    if (mode === "register") {
      var confirmLabel = el("label", { className: "fruitmap-auth-field__label", textContent: "Confirm password" });
      confirmInput = el("input", {
        className: "fruitmap-auth-field__input",
        type: "password",
        required: "required",
        autocomplete: "new-password",
      });
      confirmInput.name = "confirmPassword";
      form.appendChild(el("div", { className: "fruitmap-auth-field" }, [confirmLabel, confirmInput]));
    }

    var err = el("div", { className: "fruitmap-auth-error", textContent: "" });

    var btnText = mode === "login" ? "Log in" : "Register";
    var submitBtn = el("button", { className: "fruitmap-btn fruitmap-btn--primary", type: "submit", textContent: btnText });

    form.appendChild(err);
    form.appendChild(submitBtn);

    var footer = el("div", { className: "fruitmap-auth-form__footer" });
    footer.appendChild(el("span", { className: "fruitmap-auth-form__footer-text", textContent: " " }));
    form.appendChild(footer);

    return {
      form: form,
      title: title,
      errorEl: err,
      emailInput: emailInput,
      pwInput: pwInput,
      nameInput: nameInput,
      confirmInput: confirmInput,
    };
  }

  function initAuthUI() {
    if (typeof window === "undefined") return;
    var supabase = window.FruitMapSupabase && window.FruitMapSupabase.client;
    if (!supabase) return;

    var root = document.getElementById("fruitmap-auth-root");
    if (!root) return;

    var modalBackdrop = null;
    var modal = null;
    var modalEls = null;

    function setModalVisible(visible) {
      if (!modalBackdrop) return;
      modalBackdrop.style.display = visible ? "flex" : "none";
    }

    function closeModal() {
      if (modalBackdrop && modalBackdrop.parentNode) modalBackdrop.parentNode.removeChild(modalBackdrop);
      modalBackdrop = null;
      modal = null;
      modalEls = null;
    }

    function ensureModal(mode) {
      if (modalBackdrop) return;

      modalBackdrop = createBackdrop();
      modal = createModal();
      modal.modal.classList.add("fruitmap-auth-modal--credentials");
      modalBackdrop.appendChild(modal.modal);
      document.body.appendChild(modalBackdrop);

      modalBackdrop.addEventListener("click", function (e) {
        if (e.target === modalBackdrop) closeModal();
      });

      var built = buildAuthForm(mode);
      modalEls = built;
      modal.titleEl.textContent = built.title;
      modal.bodyEl.appendChild(built.form);

      built.form.addEventListener("submit", async function (e) {
        e.preventDefault();
        built.errorEl.textContent = "";

        var email = built.emailInput.value.trim();
        var password = built.pwInput.value;

        if (mode === "register") {
          var cpw = built.confirmInput ? built.confirmInput.value : "";
          if (cpw !== password) {
            built.errorEl.textContent = "Passwords do not match.";
            return;
          }
        }

        built.form.querySelector('button[type="submit"]').disabled = true;
        built.form.querySelector('button[type="submit"]').textContent = "Please wait...";

        try {
          if (mode === "login") {
            var signInRes = await supabase.auth.signInWithPassword({ email: email, password: password });
            if (signInRes && signInRes.error) throw signInRes.error;
            closeModal();
          } else {
            var regName = built.nameInput ? (built.nameInput.value || "").trim() : "";
            var signUpRes = await supabase.auth.signUp({
              email: email,
              password: password,
              options: { data: { name: regName } },
            });
            if (signUpRes && signUpRes.error) throw signUpRes.error;

            // Supabase often returns no error for duplicate emails (obfuscated response); new
            // users always have at least one identity row.
            var newUser = signUpRes && signUpRes.data ? signUpRes.data.user : null;
            var idents = newUser && Array.isArray(newUser.identities) ? newUser.identities : [];
            if (idents.length === 0) {
              built.errorEl.textContent = "That email is already in use. Try logging in instead.";
              built.form.querySelector('button[type="submit"]').disabled = false;
              built.form.querySelector('button[type="submit"]').textContent = "Register";
              return;
            }

            // If email confirmation is required, Supabase will usually return `session: null`.
            var session = signUpRes && signUpRes.data ? signUpRes.data.session : null;
            if (!session) {
              built.errorEl.textContent = "Almost there! We sent a confirmation email to " + escapeHtml(email) + ". Please confirm your email before logging in.";
              built.form.querySelector('button[type="submit"]').disabled = false;
              built.form.querySelector('button[type="submit"]').textContent = "Register";
              return;
            }

            closeModal();
          }
        } catch (err) {
          if (mode === "register" && isExistingEmailError(err)) {
            built.errorEl.textContent = "That email is already in use. Try logging in instead.";
          } else {
            built.errorEl.textContent = formatAuthError(err);
          }
          built.form.querySelector('button[type="submit"]').disabled = false;
          built.form.querySelector('button[type="submit"]').textContent = mode === "login" ? "Log in" : "Register";
          try {
            console.warn("FruitMap auth error:", err);
          } catch (_) {}
        }
      });

      // Set initial visibility.
      setModalVisible(true);
    }

    function render(session) {
      root.innerHTML = "";
      FM.authState = {
        session: session || null,
        isAdmin: !!(session && isAdminSession(session)),
      };

      if (session && session.user) {
        var email = session.user.email || "";
        var meta = session.user.user_metadata || {};
        var name = meta && meta.name ? meta.name : "";
        var identityText = name ? name : email ? email : "Signed in";

        var nameSpan = el("span", { className: "fruitmap-auth-identity", textContent: identityText });
        var isAdmin = isAdminSession(session);
        var adminBtn = null;
        var signOutBtn = el("button", { className: "fruitmap-nav__item", type: "button", textContent: "Sign out" });

        signOutBtn.addEventListener("click", async function () {
          try {
            await supabase.auth.signOut();
          } catch (err) {
            console.warn("Sign out error:", err);
          }
        });

        root.appendChild(nameSpan);
        if (isAdmin) {
          adminBtn = el("button", {
            className: "fruitmap-nav__item",
            type: "button",
            textContent: "Admin",
          });
          adminBtn.addEventListener("click", function () {
            openAdminPanel(supabase);
          });
          root.appendChild(adminBtn);
        }
        root.appendChild(signOutBtn);

        // Home page greeting
        var greetingEl = document.getElementById("fruitmap-home-greeting");
        if (greetingEl) {
          if (name) {
            greetingEl.textContent = "Hello, " + name + "!";
            greetingEl.hidden = false;
          } else {
            greetingEl.hidden = true;
          }
        }
        return;
      }

      var loginBtn = el("button", { className: "fruitmap-nav__item", type: "button", textContent: "Login" });
      var registerBtn = el("button", { className: "fruitmap-nav__item", type: "button", textContent: "Register" });

      // Hide greeting when logged out.
      var greetingEl = document.getElementById("fruitmap-home-greeting");
      if (greetingEl) greetingEl.hidden = true;

      loginBtn.addEventListener("click", function () {
        if (modalBackdrop) closeModal();
        modalEls = null;
        ensureModal("login");
        // EnsureModal uses current mode only at creation time.
      });
      registerBtn.addEventListener("click", function () {
        if (modalBackdrop) closeModal();
        modalEls = null;
        ensureModal("register");
      });

      root.appendChild(loginBtn);
      root.appendChild(registerBtn);
    }

    // Initial session
    supabase.auth
      .getSession()
      .then(function (res) {
        render(res && res.data ? res.data.session : null);
      })
      .catch(function () {
        render(null);
      });

    // Live updates
    supabase.auth.onAuthStateChange(function (_event, session) {
      render(session);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    initAuthUI();
  });
})(typeof window !== "undefined" ? window : this);

