(function () {
  "use strict";

  /* ─── CONSTANTES ─── */
  const TOKEN_KEY    = "campamento.jwt";
  const USER_KEY     = "campamento.user";
  const WA_PHONES_KEY = "campamento.wa.phones"; // caché de teléfonos para WhatsApp



  /* ─── ESTADO GLOBAL ─── */
  let catalogs = {};
  const store  = {};           // store[type][id] = objeto completo
  let modalSaveHandler = null;
  let modalNoAutoClose = false;
  let lastOverviewKey  = null; // qué clave está mostrando el resumen

  /* ─── UTILIDADES ─── */
  const $ = id => document.getElementById(id);

  /** Auto-detecta la base URL a partir de la URL actual */
  function baseUrl() {
    return window.location.href.replace(/\/campamento-[^/?#]*\.html.*$/, "");
  }

  function token()       { return localStorage.getItem(TOKEN_KEY) || ""; }
  function currentUser() { try { return JSON.parse(localStorage.getItem(USER_KEY) || "{}"); } catch (_) { return {}; } }
  function isAdmin()     { return currentUser().role === "ADMIN"; }
  function isViewer()    { return currentUser().role === "VIEWER"; }
  /**
   * Tipos donde VIEWER NO puede editar ni eliminar (botones de acción ocultos).
   * - users: solo lectura total
   * - commissions: solo lectura total
   * - finance: puede CREAR movimientos, pero NO editar ni eliminar
   */
  const VIEWER_NO_EDIT_TYPES   = ["users", "commissions", "finance"];
  /**
   * Paneles donde se oculta el formulario de CREACIÓN para VIEWER.
   * finance ya no está aquí: VIEWER puede registrar movimientos.
   */
  const VIEWER_HIDDEN_PANELS = [
    { panelId: "panel-users",       hint: "Solo lectura — No puede crear ni editar usuarios"     },
    { panelId: "panel-commissions", hint: "Solo lectura — No puede crear ni editar comisiones"   }
  ];

  function setStatus(id, msg, ok) {
    const el = $(id); if (!el) return;
    el.textContent = msg || ""; el.className = "status-bar " + (ok ? "ok" : "err");
  }

  /* ─── TOAST SYSTEM ─── */
  const TOAST_ICONS = {
    success:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11.5 14.5 15 10"/></svg>`,
    error:  `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r=".5" fill="currentColor" stroke-width="1"/></svg>`,
    info:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8" r=".5" fill="currentColor" stroke-width="1"/></svg>`,
    warn:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r=".5" fill="currentColor" stroke-width="1"/></svg>`
  };
  const TOAST_TITLES = { success:"Operación exitosa", error:"Error", info:"Información", warn:"Advertencia" };

  function showToast(message, type, customTitle, duration) {
    type = type || "info";
    const ms = duration !== undefined ? duration : (type === "error" ? 5500 : 3800);
    const container = $("toastContainer");
    if (!container) return;
    const id = "t" + Date.now();
    const title = customTitle || TOAST_TITLES[type] || "Notificación";
    const el = document.createElement("div");
    el.id = id;
    el.className = "toast toast-" + type;
    el.innerHTML =
      `<div class="toast-icon">${TOAST_ICONS[type]||TOAST_ICONS.info}</div>` +
      `<div class="toast-content">` +
        `<div class="toast-title">${esc(title)}</div>` +
        `<div class="toast-msg">${esc(message)}</div>` +
      `</div>` +
      `<button class="toast-close" onclick="window._removeToast('${id}')" title="Cerrar">` +
        `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>` +
      `</button>` +
      `<div class="toast-bar"><div class="toast-bar-fill" id="${id}-bar" style="width:100%"></div></div>`;
    container.appendChild(el);
    requestAnimationFrame(() => {
      const bar = el.querySelector(`#${id}-bar`);
      if (bar) { bar.style.transition = `width ${ms}ms linear`; bar.style.width = "0%"; }
    });
    el._tid = setTimeout(() => window._removeToast(id), ms);
  }

  window._removeToast = function(id) {
    const el = $(id); if (!el) return;
    clearTimeout(el._tid);
    el.style.animation = "toastOut .2s ease forwards";
    setTimeout(() => el && el.remove(), 200);
  };

  /* ─── CONFIRM DIALOG ─── */
  let _confirmResolve = null;

  function showConfirm(message, title, type) {
    return new Promise(resolve => {
      _confirmResolve = resolve;
      const overlay = $("confirmOverlay");
      if (!overlay) { resolve(window.confirm(message)); return; }
      type = type || "warn";
      const icons = {
        warn:   `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><circle cx="12" cy="17" r=".5" fill="currentColor" stroke-width="1"/></svg>`,
        danger: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
        info:   `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8" r=".5" fill="currentColor" stroke-width="1"/></svg>`
      };
      $("confirmTitle").textContent   = title || "¿Confirmar acción?";
      $("confirmMessage").textContent = message;
      const iconEl = $("confirmIcon");
      iconEl.className = "confirm-icon confirm-icon-" + (type === "danger" ? "danger" : type === "info" ? "info" : "warn");
      iconEl.innerHTML = icons[type] || icons.warn;
      const okBtn = $("confirmOkBtn");
      if (type === "danger") {
        okBtn.className = "btn btn-danger";
        okBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg> Eliminar`;
      } else {
        okBtn.className = "btn btn-primary";
        okBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg> Confirmar`;
      }
      overlay.style.display = "flex";
    });
  }

  window.confirmOk = function() {
    const overlay = $("confirmOverlay");
    if (overlay) overlay.style.display = "none";
    if (_confirmResolve) { _confirmResolve(true); _confirmResolve = null; }
  };
  window.confirmCancel = function() {
    const overlay = $("confirmOverlay");
    if (overlay) overlay.style.display = "none";
    if (_confirmResolve) { _confirmResolve(false); _confirmResolve = null; }
  };

  function esc(s) {
    return s ? String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;") : "";
  }

  function usd(n)   { return n != null ? "$" + Number(n).toFixed(2) : "—"; }
  function fecha(s) { return s ? String(s).split("T")[0] : "—"; }
  function splitMembers(v) { return v.split(",").map(x => x.trim()).filter(Boolean); }

  /* ─── ETIQUETAS ─── */
  const LABELS = {
    ANTORCHA_ENCENDIDA:"Antorcha Encendida", EBEN_EZER:"Eben Ezer", ENTRE_AMIGOS:"Entre Amigos",
    FUENTE_DE_LUZ:"Fuente de Luz", GETSEMANI_SANTA_ROSA:"Getsemaní Santa Rosa",
    IGLESIA_DE_DIOS:"Iglesia de Dios", IGLESIA_ELIM:"Iglesia Elim", ESMIRNA:"Esmirna",
    GENEZARETH:"Genezareth", OTRO:"Otra", REDES_SOCIALES:"Redes sociales",
    IGLESIA:"Por la iglesia", INVITACION_AMIGO:"Invitación de amigo",
    MASCULINO:"Masculino", FEMENINO:"Femenino",
    INGRESO:"Ingreso", EGRESO:"Egreso",
    INGRESO_INSCRIPCION:"Ingreso por Inscripción",
    INGRESO_DONACION:"Ingreso por Donación",
    INGRESO_OTRO:"Otros Ingresos",
    EGRESO_COMISION:"Egreso por Comisión",
    EGRESO_LUGAR:"Egreso por Lugar",
    EGRESO_OTRO:"Otros Egresos",
    PENDIENTE:"Pendiente", CONFIRMADO:"Confirmado", CANCELADO:"Cancelado",
    ADMIN:"Administrador", TREASURER:"Tesorero", REGISTRAR:"Registrador", VIEWER:"Solo lectura",
    XS:"XS", S:"S", M:"M", L:"L", XL:"XL", XXL:"XXL"
  };
  function lbl(v) { return LABELS[v] || v || ""; }

  /* ─── BADGES ─── */
  const BADGE_MAP = {
    PENDIENTE:"badge-pendiente", CONFIRMADO:"badge-confirmado", CANCELADO:"badge-cancelado",
    INGRESO_INSCRIPCION:"badge-ingreso-insc", INGRESO_DONACION:"badge-ingreso-don", INGRESO_OTRO:"badge-ingreso-otro",
    EGRESO_COMISION:"badge-egreso-com", EGRESO_LUGAR:"badge-egreso-lugar", EGRESO_OTRO:"badge-egreso-otro",
    INGRESO:"badge-ingreso-don", EGRESO:"badge-egreso-com",
    ADMIN:"badge-admin", TREASURER:"badge-treasurer", REGISTRAR:"badge-registrar", VIEWER:"badge-viewer"
  };
  function badge(v) { return `<span class="badge ${BADGE_MAP[v]||"badge-activo"}">${lbl(v)}</span>`; }

  /** Renderiza la celda de auditoría con creado/modificado */
  function auditCell(item) {
    const createdBy = esc(item.createdBy || item.createdByUserId || "—");
    const updatedBy = esc(item.updatedBy || "—");
    const createdAt = item.createdAt ? fecha(item.createdAt) : "—";
    const updatedAt = item.updatedAt ? fecha(item.updatedAt) : "—";
    const sameUser  = createdBy === updatedBy;
    return `<div style="font-size:11px;line-height:1.6;color:var(--muted)">` +
      `<div title="Creado por"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:middle;margin-right:3px"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg><strong style="color:#475569">${createdBy}</strong> <span style="color:#94a3b8">${createdAt}</span></div>` +
      (sameUser && createdAt === updatedAt ? "" :
        `<div title="Modificado por"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="vertical-align:middle;margin-right:3px"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg><strong style="color:#475569">${updatedBy}</strong> <span style="color:#94a3b8">${updatedAt}</span></div>`) +
      `</div>`;
  }

  /* ─── SVG ICONS ─── */
  const IC = {
    edit:  `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`,
    trash: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`
  };

  /* ─── API ─── */
  async function api(path, options) {
    const res = await fetch(baseUrl() + path, {
      ...options,
      headers: { "Content-Type":"application/json", "Authorization":"Bearer " + token(), ...(options?.headers||{}) }
    });
    if (res.status === 204) return null;
    // Si el token expiró o no hay sesión → redirigir al login
    if (res.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      showToast("La sesión ha expirado. Por favor inicia sesión nuevamente.", "warn", "Sesión expirada", 4000);
      setTimeout(() => { window.location.href = "campamento-login.html"; }, 2000);
      throw new Error("Sesión expirada");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Error de API");
    return data;
  }

  /* ─── DATA STORE ─── */
  function idOf(item) { return item.userId||item.taskId||item.movementId||item.registrationId||item.commissionId||""; }
  function storeData(type, list) { store[type]={}; (list||[]).forEach(i => { store[type][idOf(i)]=i; }); }
  function getData(type, id) { return store[type]&&store[type][id]; }

  /* ─── CATÁLOGOS ─── */
  async function loadCatalogs() {
    catalogs = await fetch(baseUrl() + "/v1/campamento/catalogs").then(r => r.json());
    fillSel("regGender",   catalogs.genders || []);
    fillSel("regChurch",   catalogs.churches || []);
    fillSel("regDiscovery",catalogs.discoverySources || []);
    fillSel("regSize",     catalogs.tshirtSizes || []);
    // Rellenar selectores de iglesia en reportes
    const churchOpts = (catalogs.churches || []).map(v => `<option value="${v}">${lbl(v)}</option>`).join("");
    ["rptChurch","rptPayChurch"].forEach(id => {
      const el = $(id); if (!el) return;
      el.innerHTML = `<option value="">— Todas —</option>` + churchOpts;
    });
    // Rellenar selectores de comisión en tareas (carga las comisiones)
    try {
      const comms = await api("/v1/campamento/commissions");
      storeData("commissions", comms);
      const commOpts = (comms||[]).map(c => `<option value="${c.commissionId}">${esc(c.name)}</option>`).join("");
      const noOpt = `<option value="">— Seleccionar comisión —</option>`;
      ["taskCommissionId","taskFilterCommission"].forEach(id => {
        const el = $(id); if (!el) return;
        el.innerHTML = noOpt + commOpts;
      });
    } catch (_) { /* las comisiones se cargarán cuando el usuario abra ese panel */ }
  }

  function fillSel(id, vals) {
    const el = $(id); if (!el) return;
    el.innerHTML = vals.map(v => `<option value="${v}">${lbl(v)}</option>`).join("");
  }

  function selOpts(vals, selected) {
    return vals.map(v => `<option value="${v}"${v===selected?" selected":""}>${lbl(v)}</option>`).join("");
  }

  /* ─── COMMISSIONS COMO OPTS ─── */
  function commissionOpts(selectedId) {
    const list = Object.values(store.commissions || {});
    if (!list.length) return `<option value="">— Sin comisiones cargadas —</option>`;
    return `<option value="">— Seleccionar comisión —</option>` +
      list.map(c => `<option value="${c.commissionId}"${c.commissionId===selectedId?" selected":""}>${esc(c.name)}</option>`).join("");
  }

  async function ensureCommissions() {
    if (!store.commissions || !Object.keys(store.commissions).length) {
      const list = await api("/v1/campamento/commissions");
      storeData("commissions", list);
    }
  }

  async function ensureRegistrations() {
    if (!store.registrations || !Object.keys(store.registrations).length) {
      const list = await api("/v1/campamento/registrations");
      storeData("registrations", list);
    }
  }

  function registrationOpts(selectedId) {
    const list = Object.values(store.registrations || {});
    if (!list.length) return `<option value="">— Sin inscripciones cargadas —</option>`;
    return `<option value="">— Seleccionar participante —</option>` +
      list.map(r => `<option value="${r.registrationId}"${r.registrationId===selectedId?" selected":""}>${esc(r.fullName)}${r.phone?" · "+esc(r.phone):""}</option>`).join("");
  }

  /* ─── FORMULARIO DINÁMICO DE FINANZAS ─── */
  const SUBTYPES_INGRESO = ["INGRESO_INSCRIPCION","INGRESO_DONACION","INGRESO_OTRO"];
  const SUBTYPES_EGRESO  = ["EGRESO_COMISION","EGRESO_LUGAR","EGRESO_OTRO"];

  function updateSubtypeOptions(mainType) {
    const opts = mainType === "INGRESO" ? SUBTYPES_INGRESO : SUBTYPES_EGRESO;
    const el = $("movementSubtype");
    if (!el) return;
    el.innerHTML = opts.map(v => `<option value="${v}">${lbl(v)}</option>`).join("");
    const sg = $("subtypeGroup");
    if (sg) sg.style.display = mainType ? "block" : "none";
    updateDynamicFields(opts[0]);
  }

  async function updateDynamicFields(subtype) {
    const container = $("dynamicFields");
    if (!container) return;
    container.innerHTML = "";
    if (!subtype) return;

    if (subtype === "INGRESO_INSCRIPCION") {
      await ensureRegistrations();
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label">Participante (inscripción relacionada)</label>
          <select class="form-control" id="df_registrationId">${registrationOpts("")}</select>
          <div class="hint" style="margin-top:4px">Seleccione el participante al que corresponde este pago de inscripción.</div>
        </div>`;
    } else if (subtype === "INGRESO_DONACION") {
      await ensureCommissions();
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label">Comisión que gestionó la donación</label>
          <select class="form-control" id="df_commissionId">${commissionOpts("")}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Nombre del donante</label>
          <input class="form-control" id="df_donorName" placeholder="Nombre completo del donante" />
        </div>
        <div class="check-group">
          <input type="checkbox" id="df_anonymous" />
          <label for="df_anonymous">Donación anónima (no registrar nombre)</label>
        </div>`;
    } else if (subtype === "INGRESO_OTRO") {
      await ensureCommissions();
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label">Comisión relacionada</label>
          <select class="form-control" id="df_commissionId">${commissionOpts("")}</select>
        </div>`;
    } else if (subtype === "EGRESO_COMISION") {
      await ensureCommissions();
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label">Comisión a la que pertenece el gasto</label>
          <select class="form-control" id="df_commissionId" onchange="window.showBudgetInfo(this.value)">${commissionOpts("")}</select>
        </div>
        <div class="budget-info" id="budgetInfoBox">
          <div class="bi-row"><span>Presupuesto asignado:</span><span id="bi_budget">—</span></div>
          <div class="bi-row"><span>Total egresos registrados:</span><span id="bi_expenses">—</span></div>
          <div class="bi-row"><span style="color:var(--ok)">Saldo disponible:</span><b id="bi_remaining" style="color:var(--ok)">—</b></div>
        </div>`;
    } else if (subtype === "EGRESO_LUGAR") {
      await ensureCommissions();
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label">Comisión que asumirá el costo del lugar</label>
          <select class="form-control" id="df_commissionId">${commissionOpts("")}</select>
          <div class="hint" style="margin-top:4px">Relacione este gasto a la comisión responsable del lugar (ej. Logística).</div>
        </div>`;
    } else if (subtype === "EGRESO_OTRO") {
      await ensureCommissions();
      container.innerHTML = `
        <div class="form-group">
          <label class="form-label">Comisión relacionada al gasto</label>
          <select class="form-control" id="df_commissionId">${commissionOpts("")}</select>
        </div>`;
    }
  }

  /* Muestra info de presupuesto al seleccionar comisión en EGRESO_COMISION */
  window.showBudgetInfo = function(commissionId) {
    const box = $("budgetInfoBox");
    if (!box) return;
    if (!commissionId) { box.style.display="none"; return; }
    const c = getData("commissions", commissionId);
    if (!c) { box.style.display="none"; return; }
    const remaining = (Number(c.budget)||0) - (Number(c.totalExpenses)||0);
    $("bi_budget").textContent   = usd(c.budget);
    $("bi_expenses").textContent = usd(c.totalExpenses);
    $("bi_remaining").textContent = usd(remaining);
    $("bi_remaining").style.color = remaining < 0 ? "var(--err)" : "var(--ok)";
    box.style.display = "block";
  };

  /* ─── PANELS ─── */
  function showPanel(name) {
    document.querySelectorAll(".sidebar-item").forEach(b => b.classList.toggle("active", b.dataset.panel === name));
    document.querySelectorAll(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + name));
  }
  window.showPanel = showPanel;

  /* ─── BOTONES DE ACCIÓN ─── */
  function actionBtns(type, id, label) {
    // VIEWER no puede editar/eliminar en Usuarios, Comisiones ni Finanzas
    if (isViewer() && VIEWER_NO_EDIT_TYPES.includes(type)) return "";
    const editBtn = `<button class="btn btn-secondary btn-sm" onclick="window.handleEdit('${type}','${esc(id)}')" title="Editar">${IC.edit} Editar</button>`;
    const delBtn  = isAdmin()
      ? `<button class="btn btn-danger btn-sm" onclick="window.handleDelete('${type}','${esc(id)}','${esc(label)}')" title="Eliminar">${IC.trash} Eliminar</button>`
      : "";
    return `<div class="action-cell">${editBtn}${delBtn}</div>`;
  }

  /* ─── RENDERS ─── */
  function renderUsers(list) {
    storeData("users", list);
    if (!list?.length) return `<p style="text-align:center;color:var(--muted);padding:20px;font-style:italic">No hay usuarios registrados.</p>`;
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>Usuario</th><th>Nombre</th><th>Correo</th><th>Rol</th><th>Estado</th><th>Último acceso</th><th>Auditoría</th><th>Acciones</th></tr></thead>
      <tbody>${list.map(u => `<tr>
        <td><strong>${esc(u.username)}</strong></td>
        <td>${esc(u.fullName)}</td>
        <td style="color:var(--muted)">${esc(u.email)}</td>
        <td>${badge(u.role)}</td>
        <td>${u.active ? '<span class="badge badge-activo">Activo</span>' : '<span class="badge badge-inactivo">Inactivo</span>'}</td>
        <td style="color:var(--muted);font-size:12px">${u.lastLoginAt ? fecha(u.lastLoginAt) : 'Nunca'}</td>
        <td>${auditCell(u)}</td>
        <td>${actionBtns("users", u.userId, u.username)}</td>
      </tr>`).join("")}</tbody></table></div>`;
  }

  function renderCommissions(list) {
    storeData("commissions", list);
    if (!list?.length) return `<p style="text-align:center;color:var(--muted);padding:20px;font-style:italic">No hay comisiones registradas.</p>`;
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>Comisión</th><th>Responsable</th><th>Presupuesto</th><th>Ingresos</th><th>Egresos</th><th>Saldo</th><th>Estado</th><th>Auditoría</th><th>Acciones</th></tr></thead>
      <tbody>${list.map(c => {
        const rem = (Number(c.budget)||0) - (Number(c.totalExpenses)||0);
        return `<tr>
          <td><strong>${esc(c.name)}</strong>${c.description?`<br><small style="color:var(--muted)">${esc(c.description)}</small>`:""}</td>
          <td>${esc(c.responsibleName)}</td>
          <td>${usd(c.budget)}</td>
          <td class="amount-ingreso">${usd(c.totalIncome)}</td>
          <td class="amount-egreso">${usd(c.totalExpenses)}</td>
          <td style="${rem<0?"color:var(--err)":""}"><strong>${usd(rem)}</strong></td>
          <td>${c.active ? '<span class="badge badge-activo">Activa</span>' : '<span class="badge badge-inactivo">Inactiva</span>'}</td>
          <td>${auditCell(c)}</td>
          <td>
            <div class="action-cell">
              <button class="btn btn-whatsapp btn-sm" onclick="window.sendCommissionReminder('${c.commissionId}')" title="Recordatorio WhatsApp a esta comisión">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.553 4.116 1.522 5.847L0 24l6.335-1.481A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.891 0-3.669-.5-5.207-1.377l-.374-.221-3.76.879.918-3.652-.243-.386A9.938 9.938 0 0 1 2 12c0-5.514 4.486-10 10-10s10 4.486 10 10-4.486 10-10 10z"/></svg>
                WhatsApp
              </button>
              ${actionBtns("commissions", c.commissionId, c.name)}
            </div>
          </td>
        </tr>`;
      }).join("")}</tbody></table></div>`;
  }

  function renderFinance(list) {
    storeData("finance", list);
    if (!list?.length) return `<p style="text-align:center;color:var(--muted);padding:20px;font-style:italic">No hay movimientos registrados.</p>`;
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>Fecha</th><th>Categoría</th><th>Monto</th><th>Descripción</th><th>Detalle</th><th>Referencia</th><th>Auditoría</th><th>Acciones</th></tr></thead>
      <tbody>${list.map(m => {
        const subtypeKey = m.subtype || m.type;
        const isIngreso = m.type === "INGRESO" || (m.type && m.type.startsWith("I"));
        const commission = m.commissionId ? getData("commissions", m.commissionId) : null;
        const registration = m.registrationId ? getData("registrations", m.registrationId) : null;
        let detalle = "—";
        if (registration) detalle = `<small>Participante: <strong>${esc(registration.fullName)}</strong></small>`;
        else if (m.anonymousDonation) detalle = `<small><em>Donación anónima</em></small>`;
        else if (m.donorName) detalle = `<small>Donante: ${esc(m.donorName)}</small>`;
        else if (commission) detalle = `<small>Comisión: ${esc(commission.name)}</small>`;
        return `<tr>
          <td style="white-space:nowrap">${fecha(m.movementDate)}</td>
          <td>${badge(subtypeKey)}</td>
          <td class="${isIngreso?"amount-ingreso":"amount-egreso"}">${usd(m.amount)}</td>
          <td>${esc(m.description)}</td>
          <td>${detalle}</td>
          <td style="color:var(--muted);font-size:12px">${esc(m.reference)||"—"}</td>
          <td>${auditCell(m)}</td>
          <td>${actionBtns("finance", m.movementId, m.description)}</td>
        </tr>`;
      }).join("")}</tbody></table></div>`;
  }

  function tentCell(r) {
    return r.bringsTent
      ? `<span style="color:var(--ok,#16a34a);font-weight:700">✔ Sí</span>`
      : `<span style="color:var(--muted)">No</span>`;
  }

  function renderRegistrations(list) {
    storeData("registrations", list);
    if (!list?.length) return `<p style="text-align:center;color:var(--muted);padding:20px;font-style:italic">No hay inscripciones registradas.</p>`;
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>Participante</th><th>Edad</th><th>Género</th><th>Iglesia</th><th>Teléfono</th><th>Talla</th><th>Tienda</th><th>Estado</th><th>Fecha</th><th>Auditoría</th><th>Acciones</th></tr></thead>
      <tbody>${list.map(r => `<tr>
        <td><strong>${esc(r.fullName)}</strong>${r.email?`<br><small style="color:var(--muted)">${esc(r.email)}</small>`:""}</td>
        <td>${r.age}</td>
        <td>${lbl(r.gender)}</td>
        <td>${lbl(r.church)}${r.otherChurchName?` (${esc(r.otherChurchName)})`:""}</td>
        <td>${esc(r.phone)}</td>
        <td>${r.tShirtSize||"—"}</td>
        <td>${tentCell(r)}</td>
        <td>${badge(r.status)}</td>
        <td style="font-size:12px">${fecha(r.registrationDate)}</td>
        <td>${auditCell(r)}</td>
        <td>${actionBtns("registrations", r.registrationId, r.fullName)}</td>
      </tr>`).join("")}</tbody></table></div>`;
  }

  /* ─── RECARGA ─── */
  const RENDERS   = { users:renderUsers, commissions:renderCommissions, finance:renderFinance, registrations:renderRegistrations };
  const OUT_IDS   = { users:"usersOutput", commissions:"commissionsOutput", finance:"financeOutput", registrations:"registrationsOutput" };
  const API_PATHS = { users:"/v1/campamento/users", commissions:"/v1/campamento/commissions", finance:"/v1/campamento/finance", registrations:"/v1/campamento/registrations" };
  const LABELS_T  = { users:"Usuarios", commissions:"Comisiones", finance:"Finanzas", registrations:"Inscripciones" };

  async function reloadAndRender(type) {
    const list = await api(API_PATHS[type]);
    const html = RENDERS[type](list);
    if ($(OUT_IDS[type])) $(OUT_IDS[type]).innerHTML = html;
    if (lastOverviewKey === type && $("overviewOutput")) {
      $("overviewOutput").innerHTML = `<h4 style="font-size:14px;font-weight:700;color:var(--navy);margin:12px 0 8px">${LABELS_T[type]}</h4>` + html;
    }
  }

  /* ─── MODAL ─── */
  window.closeModal = function () { $("modalOverlay").style.display = "none"; };

  function openModal(title, bodyHtml, onSave, saveBtnLabel, opts) {
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML    = bodyHtml;
    $("modalStatus").textContent = "";
    $("modalSaveBtn").disabled  = false;
    $("modalSaveBtn").textContent = "";
    const saveLabel = saveBtnLabel || "Guardar cambios";
    $("modalSaveBtn").innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg> ${saveLabel}`;
    $("modalOverlay").style.display = "flex";
    modalSaveHandler = onSave;
    modalNoAutoClose = !!(opts && opts.noAutoClose);
  }

  /* ─── FORMULARIOS DE EDICIÓN (modal) ─── */
  function fld(id, label, type, value, extra) {
    return `<div class="form-group"><label class="form-label">${label}</label><input class="form-control" id="${id}" type="${type||'text'}" value="${esc(String(value||''))}" ${extra||''}/></div>`;
  }
  function fldFull(id, label, type, value) {
    return `<div class="form-group" style="grid-column:span 2"><label class="form-label">${label}</label><input class="form-control" id="${id}" type="${type||"text"}" value="${esc(String(value||""))}"/></div>`;
  }
  function fldSel(id, label, opts) {
    return `<div class="form-group"><label class="form-label">${label}</label><select class="form-control" id="${id}">${opts}</select></div>`;
  }

  function genUserForm(u) {
    return `<div class="form-grid">
      ${fld("ef_fullName","Nombre completo","text",u.fullName)}
      ${fld("ef_email","Correo electrónico","email",u.email)}
      <div class="form-group"><label class="form-label">Nueva contraseña</label><input class="form-control" id="ef_password" type="password" placeholder="Dejar vacío para no cambiar"/></div>
      ${fldSel("ef_role","Rol",selOpts(["ADMIN","TREASURER","REGISTRAR","VIEWER"],u.role))}
      ${fldSel("ef_active","Estado",`<option value="true"${u.active?" selected":""}>Activo</option><option value="false"${!u.active?" selected":""}>Inactivo</option>`)}
    </div>`;
  }

  function genCommissionForm(c) {
    return `<div class="form-grid">
      ${fld("ef_name","Nombre","text",c.name)}
      ${fld("ef_budget","Presupuesto (USD)","number",c.budget)}
      ${fld("ef_responsible","Responsable","text",c.responsibleName)}
      ${fld("ef_members","Integrantes (coma separada)","text",(c.members||[]).join(", "))}
      <div class="form-group" style="grid-column:span 2"><label class="form-label">Descripción</label><textarea class="form-control" id="ef_desc">${esc(c.description||"")}</textarea></div>
      ${fldSel("ef_active","Estado",`<option value="true"${c.active?" selected":""}>Activa</option><option value="false"${!c.active?" selected":""}>Inactiva</option>`)}
    </div>`;
  }

  async function genFinanceForm(m) {
    await ensureCommissions();
    await ensureRegistrations();
    const subtypeKey = m.subtype || (m.type === "INGRESO" ? "INGRESO_OTRO" : "EGRESO_OTRO");
    const subtypeOpts = subtypeKey.startsWith("INGRESO")
      ? selOpts(SUBTYPES_INGRESO, subtypeKey)
      : selOpts(SUBTYPES_EGRESO, subtypeKey);
    return `<div class="form-grid">
      ${fldSel("ef_subtype","Categoría",subtypeOpts)}
      ${fld("ef_amount","Monto (USD)","number",m.amount)}
      ${fld("ef_date","Fecha","date",m.movementDate?fecha(m.movementDate):"")}
      ${fldFull("ef_desc","Descripción","text",m.description)}
      ${fldSel("ef_commissionId","Comisión relacionada",`<option value="">— Sin comisión —</option>${commissionOpts(m.commissionId)}`)}
      ${fldSel("ef_registrationId","Participante (si aplica)",`<option value="">— Sin participante —</option>${registrationOpts(m.registrationId)}`)}
      ${fld("ef_donor","Nombre del donante","text",m.donorName||"")}
      ${fld("ef_ref","Referencia / Comprobante","text",m.reference||"")}
    </div>
    <div class="check-group">
      <input type="checkbox" id="ef_anon"${m.anonymousDonation?" checked":""}/>
      <label for="ef_anon">Donación anónima</label>
    </div>`;
  }

  function genRegistrationForm(r) {
    const churches  = catalogs.churches  || ["ANTORCHA_ENCENDIDA","EBEN_EZER","ENTRE_AMIGOS","FUENTE_DE_LUZ","GETSEMANI_SANTA_ROSA","IGLESIA_DE_DIOS","IGLESIA_ELIM","ESMIRNA","GENEZARETH","OTRO"];
    const sources   = catalogs.discoverySources || ["REDES_SOCIALES","IGLESIA","INVITACION_AMIGO","OTRO"];
    const sizes     = catalogs.tshirtSizes || ["XS","S","M","L","XL","XXL"];
    return `<div class="form-grid">
      ${fldFull("ef_fullName","Nombre completo","text",r.fullName)}
      ${fld("ef_age","Edad","number",r.age)}
      ${fld("ef_email","Correo","email",r.email||"")}
      ${fldSel("ef_gender","Género",selOpts(["MASCULINO","FEMENINO"],r.gender))}
      ${fld("ef_phone","Teléfono","text",r.phone)}
      ${fld("ef_address","Dirección","text",r.address)}
      ${fldSel("ef_church","Iglesia",selOpts(churches,r.church))}
      ${fld("ef_otherChurch","Otra iglesia","text",r.otherChurchName||"")}
      ${fldSel("ef_discovery","¿Cómo supo?",selOpts(sources,r.discoverySource))}
      ${fld("ef_otherDiscovery","Otro origen","text",r.otherDiscoverySource||"")}
      ${fldSel("ef_size","Talla camisa",selOpts(sizes,r.tShirtSize))}
      ${fldSel("ef_status","Estado",selOpts(["PENDIENTE","CONFIRMADO","CANCELADO"],r.status))}
      ${fld("ef_allergies","Alergias","text",r.allergies||"")}
      ${fld("ef_medications","Medicamentos","text",r.medications||"")}
      ${fld("ef_emergencyName","Contacto emergencia","text",r.emergencyContactName||"")}
      ${fld("ef_emergencyPhone","Teléfono emergencia","text",r.emergencyContactPhone||"")}
      ${fld("ef_commissionId","ID Comisión (opcional)","text",r.commissionId||"")}
      ${fld("ef_regDate","Fecha inscripción","date",r.registrationDate?fecha(r.registrationDate):"")}
    </div>
    <div class="check-group">
      <input type="checkbox" id="ef_bringsTent"${r.bringsTent?" checked":""}/>
      <label for="ef_bringsTent">Llevará tienda de acampar</label>
    </div>`;
  }

  /* ─── EDITAR ─── */
  window.handleEdit = async function (type, id) {
    const data = getData(type, id);
    if (!data) { showToast("Registro no encontrado. Actualice la lista primero.", "warn", "Registro no disponible"); return; }

    const cfgs = {
      users: {
        title: "Editar usuario — " + data.username,
        form:  genUserForm(data),
        save:  async () => {
          const pw = $("ef_password").value;
          const body = { fullName:$("ef_fullName").value, email:$("ef_email").value, role:$("ef_role").value, active:$("ef_active").value==="true" };
          if (pw) body.password = pw;
          await api("/v1/campamento/users/" + id, { method:"PUT", body:JSON.stringify(body) });
          await reloadAndRender("users");
          return "Usuario actualizado correctamente";
        }
      },
      commissions: {
        title: "Editar comisión — " + data.name,
        form:  genCommissionForm(data),
        save:  async () => {
          const body = { name:$("ef_name").value, budget:Number($("ef_budget").value), responsibleName:$("ef_responsible").value, members:splitMembers($("ef_members").value), description:$("ef_desc").value, active:$("ef_active").value==="true" };
          await api("/v1/campamento/commissions/" + id, { method:"PUT", body:JSON.stringify(body) });
          await reloadAndRender("commissions");
          return "Comisión actualizada correctamente";
        }
      },
      finance: {
        title: "Editar movimiento financiero",
        form:  null, // async, se asigna abajo
        save:  async () => {
          const st = $("ef_subtype").value;
          const mainType = st.startsWith("INGRESO") ? "INGRESO" : "EGRESO";
          const body = {
            type:mainType, subtype:st,
            amount:Number($("ef_amount").value), movementDate:$("ef_date").value, description:$("ef_desc").value,
            commissionId:$("ef_commissionId").value||null, registrationId:$("ef_registrationId").value||null,
            donorName:$("ef_anon").checked ? null : ($("ef_donor").value||null),
            reference:$("ef_ref").value||null, anonymousDonation:$("ef_anon").checked
          };
          await api("/v1/campamento/finance/" + id, { method:"PUT", body:JSON.stringify(body) });
          await reloadAndRender("finance");
          return "Movimiento actualizado correctamente";
        }
      },
      registrations: {
        title: "Editar inscripción — " + data.fullName,
        form:  genRegistrationForm(data),
        save:  async () => {
          const body = { fullName:$("ef_fullName").value, age:Number($("ef_age").value), email:$("ef_email").value||null, gender:$("ef_gender").value, phone:$("ef_phone").value, address:$("ef_address").value, church:$("ef_church").value, otherChurchName:$("ef_otherChurch").value||null, discoverySource:$("ef_discovery").value, otherDiscoverySource:$("ef_otherDiscovery").value||null, tShirtSize:$("ef_size").value, bringsTent:$("ef_bringsTent").checked, status:$("ef_status").value, allergies:$("ef_allergies").value||null, medications:$("ef_medications").value||null, emergencyContactName:$("ef_emergencyName").value, emergencyContactPhone:$("ef_emergencyPhone").value, commissionId:$("ef_commissionId").value||null, registrationDate:$("ef_regDate").value||null };
          await api("/v1/campamento/registrations/" + id, { method:"PUT", body:JSON.stringify(body) });
          await reloadAndRender("registrations");
          return "Inscripción actualizada correctamente";
        }
      },
      tasks: {
        title: "Editar tarea — " + data.title,
        form:  null, // async
        save:  async () => {
          const body = {
            title:        $("ef_taskTitle").value,
            description:  $("ef_taskDesc").value || null,
            commissionId: $("ef_taskCommission").value || null,
            assignedTo:   $("ef_taskAssigned").value || null,
            dueDate:      $("ef_taskDue").value || null,
            priority:     $("ef_taskPrio").value,
            status:       $("ef_taskStat").value,
            notes:        $("ef_taskNotes").value || null
          };
          await api("/v1/campamento/tasks/" + id, { method:"PUT", body:JSON.stringify(body) });
          await loadAllTasks();
          return "Tarea actualizada correctamente";
        }
      }
    };

    const cfg = cfgs[type];
    if (!cfg) return;

    if (type === "finance") {
      cfg.form = await genFinanceForm(data);
    }
    if (type === "tasks") {
      cfg.form = await genTaskForm(data);
    }

    openModal(cfg.title, cfg.form, cfg.save);
  };

  /* ─── ELIMINAR ─── */
  window.handleDelete = async function (type, id, label) {
    if (!isAdmin()) { showToast("Acción no permitida. Solo el Administrador puede eliminar registros.", "error", "Acceso denegado"); return; }
    const confirmed = await showConfirm(`¿Confirma la eliminación de "${label}"?\n\nEsta acción es permanente e irreversible.`, "Eliminar registro", "danger");
    if (!confirmed) return;
    const paths = { users:"/v1/campamento/users/", commissions:"/v1/campamento/commissions/", finance:"/v1/campamento/finance/", registrations:"/v1/campamento/registrations/", tasks:"/v1/campamento/tasks/" };
    try {
      await api(paths[type] + id, { method:"DELETE" });
      if (type === "tasks") { await loadAllTasks(); } else { await reloadAndRender(type); }
      showToast(`"${label}" eliminado correctamente.`, "success");
    } catch (err) { showToast("Error al eliminar: " + err.message, "error"); }
  };

  /* ─── RESUMEN ─── */
  async function loadOverview(key) {
    lastOverviewKey = key;
    const data = await api(API_PATHS[key]);
    const html = RENDERS[key](data);
    $("overviewOutput").innerHTML = `<h4 style="font-size:14px;font-weight:700;color:var(--navy);margin:12px 0 8px">${LABELS_T[key]}</h4>` + html;
    setStatus("overviewStatus", `${(data||[]).length} registro(s) — ${LABELS_T[key]}`, true);
  }

  /* ═══════════════════════════════════════════
     MÓDULO DE REPORTES
  ═══════════════════════════════════════════ */
  let reportData = { registrations: [], finance: [], commissions: [] };

  /* ── Cambiar tab de reporte ── */
  function switchReportTab(tab) {
    document.querySelectorAll(".report-tab").forEach(b => b.classList.toggle("active", b.dataset.rtab === tab));
    document.querySelectorAll(".report-panel").forEach(p => p.classList.toggle("active", p.id === "rtab-" + tab));
  }

  /* ── Cargar todos los datos para reportes ── */
  async function loadReportData() {
    setStatus("reportStatus", "Cargando datos…", true);
    try {
      const [regs, fin, comms] = await Promise.all([
        api("/v1/campamento/registrations"),
        api("/v1/campamento/finance"),
        api("/v1/campamento/commissions")
      ]);
      reportData.registrations = regs || [];
      reportData.finance       = fin  || [];
      reportData.commissions   = comms || [];
      storeData("commissions", comms);
      storeData("registrations", regs);
      setStatus("reportStatus",
        `Datos cargados — ${(regs||[]).length} inscritos · ${(fin||[]).length} movimientos · ${(comms||[]).length} comisiones`,
        true);
      renderRegistrationsReport();
      renderFinanceReport();
      renderPaymentsReport();
    } catch (err) {
      setStatus("reportStatus", err.message, false);
    }
  }

  /* ── Filtros compartidos (pantalla y Excel) ── */
  function selText(id) {
    const el = $(id);
    return el && el.value ? (el.options ? el.options[el.selectedIndex].text : el.value) : "";
  }
  function describeFilters(parts) {
    const used = parts.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
    return used.length ? used.join(" · ") : "Sin filtros (todos los registros)";
  }

  function regReportFilter() {
    const fChurch = $("rptChurch")?.value  || "";
    const fGender = $("rptGender")?.value  || "";
    const fStatus = $("rptStatus")?.value  || "";
    const fTent   = $("rptTent")?.value    || "";
    const fAgeMin = parseInt($("rptAgeMin")?.value) || 0;
    const fAgeMax = parseInt($("rptAgeMax")?.value) || 999;
    return {
      pred: r => {
        if (fChurch && r.church !== fChurch) return false;
        if (fGender && r.gender !== fGender) return false;
        if (fStatus && r.status !== fStatus) return false;
        if (fTent === "SI" && !r.bringsTent) return false;
        if (fTent === "NO" && r.bringsTent) return false;
        if ((r.age || 0) < fAgeMin || (r.age || 0) > fAgeMax) return false;
        return true;
      },
      desc: describeFilters([
        ["Iglesia", selText("rptChurch")], ["Género", selText("rptGender")],
        ["Estado", selText("rptStatus")], ["Tienda", selText("rptTent")],
        ["Edad mín.", $("rptAgeMin")?.value], ["Edad máx.", $("rptAgeMax")?.value]
      ])
    };
  }

  function finReportFilter() {
    const fType     = $("rptFinType")?.value   || "";
    const fDateFrom = $("rptDateFrom")?.value  || "";
    const fDateTo   = $("rptDateTo")?.value    || "";
    return {
      pred: m => {
        const sub = m.subtype || m.type || "";
        if (fType && sub !== fType) return false;
        const d = fecha(m.movementDate);
        if (fDateFrom && d < fDateFrom) return false;
        if (fDateTo   && d > fDateTo)   return false;
        return true;
      },
      desc: describeFilters([["Categoría", selText("rptFinType")], ["Desde", fDateFrom], ["Hasta", fDateTo]])
    };
  }

  function payReportFilter(paidMap) {
    const fStatus = $("rptPayStatus")?.value  || "";
    const fPaid   = $("rptPaidFilter")?.value || "";
    const fChurch = $("rptPayChurch")?.value  || "";
    return {
      pred: r => {
        if (fStatus && r.status !== fStatus) return false;
        if (fChurch && r.church !== fChurch) return false;
        if (fPaid === "PAGADO"   && !paidMap[r.registrationId]) return false;
        if (fPaid === "SIN_PAGO" &&  paidMap[r.registrationId]) return false;
        return true;
      },
      desc: describeFilters([["Estado", selText("rptPayStatus")], ["Pago", selText("rptPaidFilter")], ["Iglesia", selText("rptPayChurch")]])
    };
  }

  /** Mapa registrationId -> { total, count, lastDate } con los pagos de inscripción */
  function buildPaidMap(movements) {
    const paidMap = {};
    (movements || []).forEach(m => {
      if (m.subtype === "INGRESO_INSCRIPCION" && m.registrationId) {
        const p = paidMap[m.registrationId] || (paidMap[m.registrationId] = { total:0, lastDate:null, count:0 });
        p.total += Number(m.amount||0);
        p.count++;
        if (!p.lastDate || fecha(m.movementDate) > p.lastDate) p.lastDate = fecha(m.movementDate);
      }
    });
    return paidMap;
  }

  /* ── Helper: barra de progreso ── */
  function progBar(pct, color) {
    const c = color || (pct > 100 ? "var(--err)" : pct > 80 ? "var(--gold)" : "var(--ok)");
    return `<div class="prog-bar">
      <div class="prog-track"><div class="prog-fill" style="width:${Math.min(pct,100)}%;background:${c}"></div></div>
      <span style="font-size:11px;color:var(--muted);min-width:36px;text-align:right">${pct}%</span>
    </div>`;
  }

  /* ── Reporte 1: Acampantes ── */
  function renderRegistrationsReport() {
    const regs = reportData.registrations;
    if (!regs.length) {
      $("rptRegOutput").innerHTML = `<p style="color:var(--muted);font-style:italic;padding:20px;text-align:center">No hay datos cargados. Presione "Cargar / Actualizar datos".</p>`;
      return;
    }

    const filtered = regs.filter(regReportFilter().pred);

    const total       = filtered.length;
    const confirmados = filtered.filter(r => r.status === "CONFIRMADO").length;
    const pendientes  = filtered.filter(r => r.status === "PENDIENTE").length;
    const cancelados  = filtered.filter(r => r.status === "CANCELADO").length;
    const masculino   = filtered.filter(r => r.gender === "MASCULINO").length;
    const femenino    = filtered.filter(r => r.gender === "FEMENINO").length;
    const conTienda   = filtered.filter(r => r.bringsTent).length;

    // Agrupación por iglesia
    const byChurch = {};
    filtered.forEach(r => {
      const k = r.church === "OTRO" ? (r.otherChurchName || "Otra") : lbl(r.church);
      byChurch[k] = (byChurch[k] || 0) + 1;
    });

    // Agrupación por talla
    const bySize = {};
    filtered.forEach(r => { if (r.tShirtSize) bySize[r.tShirtSize] = (bySize[r.tShirtSize] || 0) + 1; });

    // Agrupación por edad (rangos)
    const ageGroups = { "< 12": 0, "12-17": 0, "18-25": 0, "26-35": 0, "> 35": 0 };
    filtered.forEach(r => {
      const a = r.age || 0;
      if (a < 12) ageGroups["< 12"]++;
      else if (a <= 17) ageGroups["12-17"]++;
      else if (a <= 25) ageGroups["18-25"]++;
      else if (a <= 35) ageGroups["26-35"]++;
      else ageGroups["> 35"]++;
    });

    const statsHtml = `<div class="stat-cards">
      <div class="stat-card sc-blue"><div class="stat-value">${total}</div><div class="stat-sub">Total filtrado</div></div>
      <div class="stat-card sc-ok"><div class="stat-value">${confirmados}</div><div class="stat-sub">Confirmados</div></div>
      <div class="stat-card sc-gold"><div class="stat-value">${pendientes}</div><div class="stat-sub">Pendientes</div></div>
      <div class="stat-card sc-err"><div class="stat-value">${cancelados}</div><div class="stat-sub">Cancelados</div></div>
      <div class="stat-card"><div class="stat-value">${masculino}</div><div class="stat-sub">Masculino</div></div>
      <div class="stat-card"><div class="stat-value">${femenino}</div><div class="stat-sub">Femenino</div></div>
      <div class="stat-card sc-blue"><div class="stat-value">${conTienda}</div><div class="stat-sub">Llevarán tienda</div></div>
    </div>`;

    const churchRows = Object.entries(byChurch).sort((a,b) => b[1]-a[1]).map(([k,v]) => {
      const pct = total ? Math.round(v/total*100) : 0;
      return `<tr><td><strong>${esc(k)}</strong></td><td style="text-align:center">${v}</td><td>${progBar(pct,"var(--blue)")}</td></tr>`;
    }).join("");

    const sizeOrder = ["XS","S","M","L","XL","XXL"];
    const sizeRows = sizeOrder.filter(s => bySize[s]).map(s =>
      `<tr><td><strong>${s}</strong></td><td style="text-align:center">${bySize[s]}</td></tr>`
    ).join("") + Object.entries(bySize).filter(([k]) => !sizeOrder.includes(k)).map(([k,v]) =>
      `<tr><td><strong>${k}</strong></td><td style="text-align:center">${v}</td></tr>`
    ).join("");

    const ageRows = Object.entries(ageGroups).filter(([,v]) => v > 0).map(([k,v]) => {
      const pct = total ? Math.round(v/total*100) : 0;
      return `<tr><td><strong>${k} años</strong></td><td style="text-align:center">${v}</td><td>${progBar(pct,"var(--navy)")}</td></tr>`;
    }).join("");

    const breakdownHtml = `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px;margin-bottom:16px">
        <div class="card">
          <div class="card-header"><span class="card-title">Por iglesia</span></div>
          <div class="card-body" style="padding:8px">
            ${churchRows ? `<div class="table-wrap"><table class="data-table">
              <thead><tr><th>Iglesia</th><th style="text-align:center">Cant.</th><th>Distribución</th></tr></thead>
              <tbody>${churchRows}</tbody></table></div>` : '<p style="color:var(--muted);font-style:italic;padding:12px;font-size:13px">Sin datos</p>'}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">Por rango de edad</span></div>
          <div class="card-body" style="padding:8px">
            ${ageRows ? `<div class="table-wrap"><table class="data-table">
              <thead><tr><th>Rango</th><th style="text-align:center">Cant.</th><th>Distribución</th></tr></thead>
              <tbody>${ageRows}</tbody></table></div>` : '<p style="color:var(--muted);font-style:italic;padding:12px;font-size:13px">Sin datos</p>'}
          </div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title">Por talla de camisa</span></div>
          <div class="card-body" style="padding:8px">
            ${sizeRows ? `<div class="table-wrap"><table class="data-table">
              <thead><tr><th>Talla</th><th style="text-align:center">Cantidad</th></tr></thead>
              <tbody>${sizeRows}</tbody></table></div>` : '<p style="color:var(--muted);font-style:italic;padding:12px;font-size:13px">Sin datos</p>'}
          </div>
        </div>
      </div>`;

    const tableHtml = filtered.length
      ? `<div class="card"><div class="card-header">
           <span class="card-title">Listado detallado (${filtered.length} resultado${filtered.length!==1?"s":""})</span>
         </div><div class="card-body" style="padding:0">
           <div class="table-wrap"><table class="data-table">
             <thead><tr><th>Nombre</th><th>Edad</th><th>Género</th><th>Iglesia</th><th>Teléfono</th><th>Talla</th><th>Tienda</th><th>Estado</th><th>Fecha</th></tr></thead>
             <tbody>${filtered.map(r => `<tr>
               <td><strong>${esc(r.fullName)}</strong>${r.email?`<br><small style="color:var(--muted)">${esc(r.email)}</small>`:""}</td>
               <td>${r.age}</td>
               <td>${lbl(r.gender)}</td>
               <td>${lbl(r.church)}${r.otherChurchName?` <small style="color:var(--muted)">(${esc(r.otherChurchName)})</small>`:""}</td>
               <td>${esc(r.phone)}</td>
               <td>${r.tShirtSize||"—"}</td>
               <td>${tentCell(r)}</td>
               <td>${badge(r.status)}</td>
               <td style="font-size:12px;color:var(--muted)">${fecha(r.registrationDate)}</td>
             </tr>`).join("")}</tbody>
           </table></div>
         </div></div>`
      : `<div class="card"><div class="card-body"><p style="text-align:center;color:var(--muted);padding:20px;font-style:italic">No hay registros que coincidan con los filtros seleccionados.</p></div></div>`;

    $("rptRegOutput").innerHTML = statsHtml + breakdownHtml + tableHtml;
  }

  /* ── Reporte 2: Financiero ── */
  function renderFinanceReport() {
    const movements = reportData.finance;
    if (!movements.length && !reportData.commissions.length) {
      $("rptFinOutput").innerHTML = `<p style="color:var(--muted);font-style:italic;padding:20px;text-align:center">No hay datos cargados. Presione "Cargar / Actualizar datos".</p>`;
      return;
    }

    const filtered = movements.filter(finReportFilter().pred);

    const isIng = m => (m.subtype || m.type || "").startsWith("INGRESO");

    const totalIngresos = filtered.filter(isIng ).reduce((s,m) => s + Number(m.amount||0), 0);
    const totalEgresos  = filtered.filter(m => !isIng(m)).reduce((s,m) => s + Number(m.amount||0), 0);
    const balance       = totalIngresos - totalEgresos;

    // Desglose por subcategoría
    const bySubtype = {};
    filtered.forEach(m => {
      const k = m.subtype || m.type;
      if (!bySubtype[k]) bySubtype[k] = { count:0, total:0 };
      bySubtype[k].count++;
      bySubtype[k].total += Number(m.amount||0);
    });

    // Egresos por comisión (del conjunto filtrado)
    const commExpMap = {};
    filtered.filter(m => m.commissionId && !isIng(m)).forEach(m => {
      commExpMap[m.commissionId] = (commExpMap[m.commissionId] || 0) + Number(m.amount||0);
    });

    // Ingresos por comisión (del conjunto filtrado)
    const commIncMap = {};
    filtered.filter(m => m.commissionId && isIng(m)).forEach(m => {
      commIncMap[m.commissionId] = (commIncMap[m.commissionId] || 0) + Number(m.amount||0);
    });

    const statsHtml = `<div class="stat-cards">
      <div class="stat-card sc-ok"><div class="stat-value">${usd(totalIngresos)}</div><div class="stat-sub">Total Ingresos</div></div>
      <div class="stat-card sc-err"><div class="stat-value">${usd(totalEgresos)}</div><div class="stat-sub">Total Egresos</div></div>
      <div class="stat-card ${balance>=0?"sc-ok":"sc-err"}"><div class="stat-value">${usd(balance)}</div><div class="stat-sub">Balance Neto</div></div>
      <div class="stat-card sc-blue"><div class="stat-value">${filtered.length}</div><div class="stat-sub">Movimientos</div></div>
    </div>`;

    const subtypeRows = Object.entries(bySubtype)
      .sort((a,b) => b[1].total - a[1].total)
      .map(([k,v]) => {
        const ingreso = k.startsWith("INGRESO");
        return `<tr>
          <td>${badge(k)}</td>
          <td style="text-align:center">${v.count}</td>
          <td class="${ingreso?"amount-ingreso":"amount-egreso"}">${usd(v.total)}</td>
        </tr>`;
      }).join("");

    // Tabla de comisiones con presupuesto + ingresos + egresos
    const commRows = reportData.commissions.map(c => {
      const spent   = commExpMap[c.commissionId] || 0;
      const income  = commIncMap[c.commissionId] || 0;
      const budget  = Number(c.budget) || 0;
      const saldo   = budget - spent;
      const pct     = budget > 0 ? Math.round(spent / budget * 100) : (spent > 0 ? 100 : 0);
      return `<tr>
        <td>
          <strong>${esc(c.name)}</strong>
          ${c.responsibleName ? `<br><small style="color:var(--muted)">${esc(c.responsibleName)}</small>` : ""}
        </td>
        <td class="amount-ingreso">${usd(income)}</td>
        <td>${usd(budget)}</td>
        <td class="amount-egreso">${usd(spent)}</td>
        <td style="${saldo<0?"color:var(--err);font-weight:700":""}"><strong>${usd(saldo)}</strong></td>
        <td style="min-width:120px">${progBar(pct)}</td>
        <td>${c.active ? '<span class="badge badge-activo">Activa</span>' : '<span class="badge badge-inactivo">Inactiva</span>'}</td>
      </tr>`;
    }).join("");

    const movTableHtml = filtered.length
      ? `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Fecha</th><th>Categoría</th><th>Monto</th><th>Descripción</th><th>Referencia</th></tr></thead>
          <tbody>${[...filtered].sort((a,b) => (fecha(b.movementDate) > fecha(a.movementDate) ? 1 : -1)).map(m => {
            const ingreso = isIng(m);
            return `<tr>
              <td style="white-space:nowrap;color:var(--muted);font-size:12px">${fecha(m.movementDate)}</td>
              <td>${badge(m.subtype || m.type)}</td>
              <td class="${ingreso?"amount-ingreso":"amount-egreso"}">${usd(m.amount)}</td>
              <td>${esc(m.description)}</td>
              <td style="color:var(--muted);font-size:12px">${esc(m.reference)||"—"}</td>
            </tr>`;
          }).join("")}</tbody>
        </table></div>`
      : `<p style="text-align:center;color:var(--muted);padding:20px;font-style:italic">No hay movimientos que coincidan con los filtros.</p>`;

    $("rptFinOutput").innerHTML = statsHtml + `
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-bottom:16px">
        <div class="card">
          <div class="card-header"><span class="card-title">Desglose por categoría</span></div>
          <div class="card-body" style="padding:8px">
            ${subtypeRows
              ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Categoría</th><th style="text-align:center">Cantidad</th><th>Total</th></tr></thead><tbody>${subtypeRows}</tbody></table></div>`
              : '<p style="color:var(--muted);font-style:italic;padding:12px;font-size:13px">Sin datos</p>'}
          </div>
        </div>
      </div>
      <div class="card" style="margin-bottom:16px">
        <div class="card-header"><span class="card-title">Detalle de Egresos por Comisión</span></div>
        <div class="card-body" style="padding:8px">
          ${commRows
            ? `<div class="table-wrap"><table class="data-table">
                <thead><tr><th>Comisión</th><th>Ingresos</th><th>Presupuesto</th><th>Gastado</th><th>Saldo</th><th>Ejecución</th><th>Estado</th></tr></thead>
                <tbody>${commRows}</tbody></table></div>`
            : '<p style="color:var(--muted);font-style:italic;padding:12px;font-size:13px">No hay comisiones registradas.</p>'}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title">Historial de movimientos filtrado (${filtered.length})</span></div>
        <div class="card-body" style="padding:8px">${movTableHtml}</div>
      </div>`;
  }

  /* ── Reporte 3: Estado de Pagos ── */
  function renderPaymentsReport() {
    const regs      = reportData.registrations;
    const movements = reportData.finance;

    if (!regs.length) {
      $("rptPayOutput").innerHTML = `<p style="color:var(--muted);font-style:italic;padding:20px;text-align:center">No hay datos cargados. Presione "Cargar / Actualizar datos".</p>`;
      return;
    }

    const paidMap  = buildPaidMap(movements);
    const filtered = regs.filter(payReportFilter(paidMap).pred);

    const withPay    = filtered.filter(r => paidMap[r.registrationId]);
    const withoutPay = filtered.filter(r => !paidMap[r.registrationId]);
    const totalRecaudado = withPay.reduce((s,r) => s + (paidMap[r.registrationId]?.total||0), 0);
    const pctPagado = filtered.length ? Math.round(withPay.length/filtered.length*100) : 0;

    const statsHtml = `<div class="stat-cards">
      <div class="stat-card sc-blue"><div class="stat-value">${filtered.length}</div><div class="stat-sub">Inscritos (filtro)</div></div>
      <div class="stat-card sc-ok"><div class="stat-value">${withPay.length}</div><div class="stat-sub">Han pagado</div></div>
      <div class="stat-card sc-err"><div class="stat-value">${withoutPay.length}</div><div class="stat-sub">Sin pago reg.</div></div>
      <div class="stat-card sc-gold"><div class="stat-value">${usd(totalRecaudado)}</div><div class="stat-sub">Total recaudado</div></div>
    </div>
    <div class="card" style="margin-bottom:16px">
      <div class="card-body" style="padding:14px 20px">
        <div style="display:flex;align-items:center;gap:12px">
          <span style="font-size:13px;font-weight:600;color:var(--navy);white-space:nowrap">Porcentaje de pago:</span>
          ${progBar(pctPagado,"var(--ok)")}
        </div>
      </div>
    </div>`;

    // Agrupación por iglesia con estado de pagos
    const churchPay = {};
    filtered.forEach(r => {
      const k = r.church === "OTRO" ? (r.otherChurchName || "Otra") : lbl(r.church);
      if (!churchPay[k]) churchPay[k] = { total:0, paid:0 };
      churchPay[k].total++;
      if (paidMap[r.registrationId]) churchPay[k].paid++;
    });

    const churchPayRows = Object.entries(churchPay).sort((a,b) => b[1].total-a[1].total).map(([k,v]) => {
      const pct = v.total ? Math.round(v.paid/v.total*100) : 0;
      return `<tr>
        <td><strong>${esc(k)}</strong></td>
        <td style="text-align:center">${v.total}</td>
        <td class="amount-ingreso" style="text-align:center">${v.paid}</td>
        <td style="text-align:center;color:var(--err)">${v.total-v.paid}</td>
        <td style="min-width:120px">${progBar(pct,"var(--ok)")}</td>
      </tr>`;
    }).join("");

    const tableHtml = `<div class="table-wrap"><table class="data-table">
      <thead><tr>
        <th>Nombre</th><th>Iglesia</th><th>Teléfono</th><th>Estado inscripción</th>
        <th>¿Pagó?</th><th>Monto pagado</th><th>Pagos</th><th>Última fecha</th>
      </tr></thead>
      <tbody>${filtered.map(r => {
        const p = paidMap[r.registrationId];
        return `<tr>
          <td><strong>${esc(r.fullName)}</strong>${r.email?`<br><small style="color:var(--muted)">${esc(r.email)}</small>`:""}</td>
          <td style="font-size:12px">${lbl(r.church)}${r.otherChurchName?` <small>(${esc(r.otherChurchName)})</small>`:""}</td>
          <td>${esc(r.phone)}</td>
          <td>${badge(r.status)}</td>
          <td>${p ? '<span class="badge badge-confirmado">✓ Sí</span>' : '<span class="badge badge-cancelado">✗ No</span>'}</td>
          <td class="${p?"amount-ingreso":""}">${p ? usd(p.total) : "—"}</td>
          <td style="text-align:center;color:var(--muted)">${p ? p.count : "—"}</td>
          <td style="font-size:12px;color:var(--muted)">${p ? p.lastDate : "—"}</td>
        </tr>`;
      }).join("")}</tbody>
    </table></div>`;

    $("rptPayOutput").innerHTML = statsHtml + `
      <div class="card" style="margin-bottom:16px">
        <div class="card-header"><span class="card-title">Estado de pagos por iglesia</span></div>
        <div class="card-body" style="padding:8px">
          ${churchPayRows
            ? `<div class="table-wrap"><table class="data-table">
                <thead><tr><th>Iglesia</th><th style="text-align:center">Total</th><th style="text-align:center;color:var(--ok)">Pagaron</th><th style="text-align:center;color:var(--err)">Pendiente</th><th>% Pago</th></tr></thead>
                <tbody>${churchPayRows}</tbody></table></div>`
            : '<p style="color:var(--muted);font-style:italic;padding:12px;font-size:13px">Sin datos</p>'}
        </div>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title">Detalle por participante (${filtered.length})</span></div>
        <div class="card-body" style="padding:8px">${tableHtml}</div>
      </div>`;
  }

  /* ── Imprimir reporte activo ── */
  window.printReport = function () { window.print(); };

  /* ═══════════════════════════════════════════
     EXPORTACIÓN A EXCEL (SheetJS, cargado bajo demanda)
  ═══════════════════════════════════════════ */
  const MONEY_FMT = '"$"#,##0.00';
  let xlsxPromise = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxPromise) {
      xlsxPromise = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "vendor/xlsx.full.min.js";
        s.onload  = () => resolve(window.XLSX);
        s.onerror = () => { xlsxPromise = null; reject(new Error("No se pudo cargar el generador de Excel")); };
        document.head.appendChild(s);
      });
    }
    return xlsxPromise;
  }

  const money = n => ({ t:"n", v:Math.round((Number(n)||0)*100)/100, z:MONEY_FMT });
  const pct   = n => ({ t:"n", v:Number(n)||0, z:"0.0%" });
  function xDate(s) {
    const m = s ? String(s).match(/^(\d{4})-(\d{2})-(\d{2})/) : null;
    return m ? { t:"d", v:new Date(Date.UTC(+m[1], +m[2]-1, +m[3])), z:"yyyy-mm-dd" } : "";
  }
  function cellLen(v) {
    if (v == null) return 0;
    if (typeof v === "object") return v.t === "d" ? 10 : v.z ? String(v.v).length + 4 : String(v.v ?? "").length;
    return String(v).length;
  }
  function churchName(r) { return r.church === "OTRO" ? (r.otherChurchName || "Otra") : lbl(r.church); }
  function sourceName(r) { return r.discoverySource === "OTRO" ? (r.otherDiscoverySource || "Otro") : lbl(r.discoverySource); }
  function isIncome(m) { return (m.subtype || m.type || "").startsWith("INGRESO"); }
  function commissionName(id) {
    if (!id) return "";
    const c = reportData.commissions.find(x => x.commissionId === id);
    return c ? c.name : "(comisión eliminada)";
  }
  function registrationName(id) {
    if (!id) return "";
    const r = reportData.registrations.find(x => x.registrationId === id);
    return r ? r.fullName : "(inscripción eliminada)";
  }
  function countBy(list, keyFn) {
    const map = {};
    list.forEach(i => { const k = keyFn(i) || "Sin dato"; map[k] = (map[k] || 0) + 1; });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }
  const byName = (a, b) => String(a.fullName||"").localeCompare(String(b.fullName||""), "es");
  const byDate = (a, b) => fecha(a.movementDate).localeCompare(fecha(b.movementDate));

  /** Hoja con encabezado en `headerRow`, anchos automáticos y autofiltro */
  function makeSheet(XLSX, rows, headerRow) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const widths = [];
    rows.forEach((row, ri) => row.forEach((v, i) => {
      if (headerRow == null && ri < 3 && row.length === 1) return; // títulos largos no ensanchan la columna
      widths[i] = Math.min(Math.max(widths[i] || 8, cellLen(v) + 2), 60);
    }));
    ws["!cols"] = widths.map(w => ({ wch: w || 10 }));
    if (headerRow != null && rows.length > headerRow + 1) {
      ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s:{ r:headerRow, c:0 }, e:{ r:rows.length - 1, c:rows[headerRow].length - 1 } }) };
    }
    return ws;
  }
  function titleRows(title, filterDesc) {
    const u = currentUser();
    return [
      [title],
      ["Generado: " + new Date().toLocaleString("es-SV") + (u.username ? " por " + u.username : "")],
      [filterDesc || "Sin filtros (todos los registros)"],
      []
    ];
  }

  /* ── Constructores de hojas ── */
  function sheetsRegistrations(XLSX, regs, paidMap, filterDesc) {
    const list = regs.slice().sort(byName);
    const head = ["Nombre completo","Edad","Género","Teléfono","Correo","Dirección","Iglesia","¿Cómo supo?","Talla camisa",
                  "Lleva tienda","Alergias","Medicamentos","Contacto emergencia","Tel. emergencia","Estado","Fecha inscripción",
                  "¿Pagó?","Monto pagado","Registrado por"];
    const detail = [head].concat(list.map(r => {
      const p = paidMap[r.registrationId];
      return [r.fullName, r.age ?? "", lbl(r.gender), r.phone||"", r.email||"", r.address||"", churchName(r), sourceName(r),
              r.tShirtSize||"", r.bringsTent ? "Sí" : "No", r.allergies||"", r.medications||"",
              r.emergencyContactName||"", r.emergencyContactPhone||"", lbl(r.status), xDate(r.registrationDate),
              p ? "Sí" : "No", money(p ? p.total : 0), r.createdBy||""];
    }));

    const count = f => list.filter(f).length;
    const recaudado = list.reduce((s, r) => s + (paidMap[r.registrationId]?.total || 0), 0);
    const ageGroup = r => { const a = r.age || 0; return a < 12 ? "< 12" : a <= 17 ? "12-17" : a <= 25 ? "18-25" : a <= 35 ? "26-35" : "> 35"; };
    const churchStats = {};
    list.forEach(r => {
      const k = churchName(r);
      const s = churchStats[k] || (churchStats[k] = { total:0, m:0, f:0, conf:0, tent:0, paid:0 });
      s.total++; if (r.gender === "MASCULINO") s.m++; if (r.gender === "FEMENINO") s.f++;
      if (r.status === "CONFIRMADO") s.conf++; if (r.bringsTent) s.tent++; if (paidMap[r.registrationId]) s.paid++;
    });
    const sizeOrder = ["XS","S","M","L","XL","XXL"];
    const sizes = countBy(list, r => r.tShirtSize).sort((a, b) => {
      const ia = sizeOrder.indexOf(a[0]), ib = sizeOrder.indexOf(b[0]);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    const ageOrder = ["< 12","12-17","18-25","26-35","> 35"];
    const ages = countBy(list, ageGroup).sort((a, b) => ageOrder.indexOf(a[0]) - ageOrder.indexOf(b[0]));

    const summary = titleRows("Reporte de acampantes — Campamento 2026", filterDesc).concat(
      [["Indicador","Cantidad"],
       ["Total de inscritos", list.length],
       ["Confirmados", count(r => r.status === "CONFIRMADO")],
       ["Pendientes", count(r => r.status === "PENDIENTE")],
       ["Cancelados", count(r => r.status === "CANCELADO")],
       ["Masculino", count(r => r.gender === "MASCULINO")],
       ["Femenino", count(r => r.gender === "FEMENINO")],
       ["Llevarán tienda de acampar", count(r => r.bringsTent)],
       ["Con pago registrado", count(r => paidMap[r.registrationId])],
       ["Sin pago registrado", count(r => !paidMap[r.registrationId])],
       ["Total recaudado (inscripciones)", money(recaudado)],
       [],
       ["Por iglesia","Total","Masculino","Femenino","Confirmados","Llevan tienda","Han pagado"]],
      Object.entries(churchStats).sort((a, b) => b[1].total - a[1].total)
        .map(([k, s]) => [k, s.total, s.m, s.f, s.conf, s.tent, s.paid]),
      [[], ["Por talla de camisa","Cantidad"]], sizes,
      [[], ["Por rango de edad","Cantidad"]], ages,
      [[], ["¿Cómo supo del campamento?","Cantidad"]], countBy(list, sourceName)
    );

    const tents = [["Nombre completo","Género","Edad","Teléfono","Iglesia","Estado"]].concat(
      list.filter(r => r.bringsTent).map(r => [r.fullName, lbl(r.gender), r.age ?? "", r.phone||"", churchName(r), lbl(r.status)]));

    const health = [["Nombre completo","Edad","Alergias","Medicamentos","Contacto emergencia","Tel. emergencia"]].concat(
      list.filter(r => r.allergies || r.medications)
        .map(r => [r.fullName, r.age ?? "", r.allergies||"", r.medications||"", r.emergencyContactName||"", r.emergencyContactPhone||""]));

    return [
      ["Resumen acampantes", makeSheet(XLSX, summary)],
      ["Acampantes", makeSheet(XLSX, detail, 0)],
      ["Tiendas de acampar", makeSheet(XLSX, tents, 0)],
      ["Salud", makeSheet(XLSX, health, 0)]
    ];
  }

  function sheetsFinance(XLSX, movements, filterDesc) {
    const list = movements.slice().sort(byDate);
    const totalIng = list.filter(isIncome).reduce((s, m) => s + Number(m.amount||0), 0);
    const totalEgr = list.filter(m => !isIncome(m)).reduce((s, m) => s + Number(m.amount||0), 0);

    const bySub = {};
    list.forEach(m => {
      const k = m.subtype || m.type;
      const s = bySub[k] || (bySub[k] = { count:0, total:0 });
      s.count++; s.total += Number(m.amount||0);
    });
    const byMonth = {};
    list.forEach(m => {
      const k = fecha(m.movementDate).slice(0, 7) || "Sin fecha";
      const s = byMonth[k] || (byMonth[k] = { ing:0, egr:0 });
      if (isIncome(m)) s.ing += Number(m.amount||0); else s.egr += Number(m.amount||0);
    });

    let running = 0;
    const months = Object.keys(byMonth).sort().map(k => {
      const s = byMonth[k]; running += s.ing - s.egr;
      return [k, money(s.ing), money(s.egr), money(s.ing - s.egr), money(running)];
    });

    const summary = titleRows("Reporte financiero — Ingresos y egresos", filterDesc).concat(
      [["Indicador","Valor"],
       ["Total ingresos", money(totalIng)],
       ["Total egresos", money(totalEgr)],
       ["Balance neto", money(totalIng - totalEgr)],
       ["Número de movimientos", list.length],
       [],
       ["Categoría","Tipo","Movimientos","Total"]],
      Object.entries(bySub).sort((a, b) => b[1].total - a[1].total)
        .map(([k, s]) => [lbl(k), k.startsWith("INGRESO") ? "Ingreso" : "Egreso", s.count, money(s.total)]),
      [[], ["Mes","Ingresos","Egresos","Balance del mes","Saldo acumulado"]], months
    );

    const movRow = m => {
      const amt = Number(m.amount||0), ing = isIncome(m);
      return [xDate(m.movementDate), ing ? "Ingreso" : "Egreso", lbl(m.subtype || m.type), m.description||"",
              ing ? money(amt) : "", ing ? "" : money(amt), commissionName(m.commissionId), registrationName(m.registrationId),
              m.anonymousDonation ? "Anónimo" : (m.donorName||""), m.reference||"", m.createdBy||""];
    };
    const head = ["Fecha","Tipo","Categoría","Descripción","Ingreso","Egreso","Comisión","Participante","Donante","Referencia","Registrado por"];
    const all = [head].concat(list.map(movRow));
    const totalsRow = rows => ["TOTAL","","","", money(rows.filter(isIncome).reduce((s, m) => s + Number(m.amount||0), 0)),
                               money(rows.filter(m => !isIncome(m)).reduce((s, m) => s + Number(m.amount||0), 0))];
    all.push([], totalsRow(list));

    const ingresos = list.filter(isIncome), egresos = list.filter(m => !isIncome(m));
    const simpleHead = ["Fecha","Categoría","Descripción","Monto","Comisión","Participante / Donante","Referencia","Registrado por"];
    const simpleRow = m => [xDate(m.movementDate), lbl(m.subtype || m.type), m.description||"", money(m.amount),
                            commissionName(m.commissionId),
                            registrationName(m.registrationId) || (m.anonymousDonation ? "Anónimo" : (m.donorName||"")),
                            m.reference||"", m.createdBy||""];
    const sumRow = rows => ["TOTAL","","", money(rows.reduce((s, m) => s + Number(m.amount||0), 0))];

    return [
      ["Resumen financiero", makeSheet(XLSX, summary)],
      ["Movimientos", makeSheet(XLSX, all, 0)],
      ["Ingresos", makeSheet(XLSX, [simpleHead].concat(ingresos.map(simpleRow), [[], sumRow(ingresos)]), 0)],
      ["Egresos", makeSheet(XLSX, [simpleHead].concat(egresos.map(simpleRow), [[], sumRow(egresos)]), 0)]
    ];
  }

  function sheetsBudgets(XLSX, commissions, movements) {
    const inc = {}, exp = {};
    movements.forEach(m => {
      if (!m.commissionId) return;
      const t = isIncome(m) ? inc : exp;
      t[m.commissionId] = (t[m.commissionId] || 0) + Number(m.amount||0);
    });
    const list = commissions.slice().sort((a, b) => String(a.name).localeCompare(String(b.name), "es"));
    let tb = 0, ti = 0, te = 0;
    const rows = list.map(c => {
      const budget = Number(c.budget) || 0;
      const income = c.totalIncome   != null ? Number(c.totalIncome)   : (inc[c.commissionId] || 0);
      const spent  = c.totalExpenses != null ? Number(c.totalExpenses) : (exp[c.commissionId] || 0);
      tb += budget; ti += income; te += spent;
      return [c.name, c.responsibleName||"", (c.members||[]).join(", "), money(budget), money(income), money(spent),
              money(budget - spent), pct(budget ? spent / budget : 0), budget && spent > budget ? "Sobregirado" : "En presupuesto",
              c.active ? "Activa" : "Inactiva", c.description||""];
    });
    const budgets = [["Comisión","Responsable","Miembros","Presupuesto","Ingresos","Egresos","Saldo disponible","% ejecutado","Situación","Estado","Descripción"]]
      .concat(rows, [[], ["TOTAL","","", money(tb), money(ti), money(te), money(tb - te), pct(tb ? te / tb : 0)]]);

    const det = movements.filter(m => m.commissionId).slice()
      .sort((a, b) => commissionName(a.commissionId).localeCompare(commissionName(b.commissionId), "es") || byDate(a, b))
      .map(m => [commissionName(m.commissionId), xDate(m.movementDate), isIncome(m) ? "Ingreso" : "Egreso",
                 lbl(m.subtype || m.type), m.description||"", money(m.amount), m.reference||"", m.createdBy||""]);
    const detail = [["Comisión","Fecha","Tipo","Categoría","Descripción","Monto","Referencia","Registrado por"]].concat(det);

    return [
      ["Presupuestos", makeSheet(XLSX, budgets, 0)],
      ["Movimientos por comisión", makeSheet(XLSX, detail, 0)]
    ];
  }

  function sheetsPayments(XLSX, regs, paidMap, filterDesc) {
    const list = regs.slice().sort(byName);
    const row = r => {
      const p = paidMap[r.registrationId];
      return [r.fullName, churchName(r), r.phone||"", lbl(r.status), p ? "Sí" : "No", money(p ? p.total : 0), p ? p.count : 0, p ? xDate(p.lastDate) : ""];
    };
    const head = ["Nombre completo","Iglesia","Teléfono","Estado inscripción","¿Pagó?","Monto pagado","Nº pagos","Último pago"];
    const churches = {};
    list.forEach(r => {
      const k = churchName(r);
      const s = churches[k] || (churches[k] = { total:0, paid:0, amount:0 });
      s.total++;
      if (paidMap[r.registrationId]) { s.paid++; s.amount += paidMap[r.registrationId].total; }
    });
    const paidCount = list.filter(r => paidMap[r.registrationId]).length;
    const summary = titleRows("Estado de pagos de inscripción", filterDesc).concat(
      [["Indicador","Valor"],
       ["Inscritos", list.length],
       ["Con pago registrado", paidCount],
       ["Sin pago registrado", list.length - paidCount],
       ["% con pago", pct(list.length ? paidCount / list.length : 0)],
       ["Total recaudado", money(list.reduce((s, r) => s + (paidMap[r.registrationId]?.total || 0), 0))],
       [],
       ["Iglesia","Inscritos","Pagaron","Pendientes","% pago","Recaudado"]],
      Object.entries(churches).sort((a, b) => b[1].total - a[1].total)
        .map(([k, s]) => [k, s.total, s.paid, s.total - s.paid, pct(s.total ? s.paid / s.total : 0), money(s.amount)])
    );
    return [
      ["Resumen pagos", makeSheet(XLSX, summary)],
      ["Estado de pagos", makeSheet(XLSX, [head].concat(list.map(row)), 0)],
      ["Pendientes de pago", makeSheet(XLSX, [head].concat(list.filter(r => !paidMap[r.registrationId]).map(row)), 0)]
    ];
  }

  async function fetchExportData() {
    const [regs, fin, comms] = await Promise.all([
      api("/v1/campamento/registrations"),
      api("/v1/campamento/finance"),
      api("/v1/campamento/commissions")
    ]);
    reportData.registrations = regs  || [];
    reportData.finance       = fin   || [];
    reportData.commissions   = comms || [];
  }

  const EXPORT_NAMES = { registrations:"Acampantes", finance:"Finanzas", budgets:"Presupuestos_Comisiones", payments:"Estado_Pagos", all:"Reporte_Completo" };

  /**
   * Descarga un Excel. kind: registrations | finance | budgets | payments | all.
   * useFilters: aplica los filtros activos de la sección Reportes.
   */
  window.exportExcel = async function (kind, useFilters, btn) {
    if (btn) btn.disabled = true;
    if (useFilters === "ui") useFilters = !!$("excelUseFilters")?.checked;
    try {
      const [XLSX] = await Promise.all([loadXlsx(), fetchExportData()]);
      const paidMap = buildPaidMap(reportData.finance);
      const rf = useFilters ? regReportFilter() : null;
      const ff = useFilters ? finReportFilter() : null;
      const pf = useFilters ? payReportFilter(paidMap) : null;
      const regs  = rf ? reportData.registrations.filter(rf.pred) : reportData.registrations;
      const movs  = ff ? reportData.finance.filter(ff.pred)       : reportData.finance;
      const pregs = pf ? reportData.registrations.filter(pf.pred) : reportData.registrations;

      let sheets = [];
      if (kind === "registrations" || kind === "all") sheets = sheets.concat(sheetsRegistrations(XLSX, regs, paidMap, rf?.desc));
      if (kind === "finance"       || kind === "all") sheets = sheets.concat(sheetsFinance(XLSX, movs, ff?.desc));
      if (kind === "budgets"       || kind === "all") sheets = sheets.concat(sheetsBudgets(XLSX, reportData.commissions, reportData.finance));
      if (kind === "payments"      || kind === "all") sheets = sheets.concat(sheetsPayments(XLSX, pregs, paidMap, pf?.desc));
      if (!sheets.length) throw new Error("Tipo de reporte no válido");

      const wb = XLSX.utils.book_new();
      sheets.forEach(([name, ws]) => XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31)));
      const today = new Date().toISOString().split("T")[0];
      XLSX.writeFile(wb, `Campamento2026_${EXPORT_NAMES[kind]}_${today}.xlsx`, { compression: true });
      showToast("Reporte descargado correctamente", "success", "Excel generado", 3000);
    } catch (err) {
      showToast(err.message || "No se pudo generar el Excel", "error", "Error al exportar");
    } finally {
      if (btn) btn.disabled = false;
    }
  };

  /* ═══════════════════════════════════════════
     MÓDULO DE TAREAS
  ═══════════════════════════════════════════ */

  const TASK_STATUS_LABELS = {
    PENDIENTE:   "Pendiente",
    EN_PROGRESO: "En progreso",
    COMPLETADA:  "Completada",
    CANCELADA:   "Cancelada"
  };
  const TASK_PRIO_LABELS = { ALTA:"Alta", MEDIA:"Media", BAJA:"Baja" };
  const TASK_STATUS_BADGE = {
    PENDIENTE:   "badge-task-pendiente",
    EN_PROGRESO: "badge-task-en-progreso",
    COMPLETADA:  "badge-task-completada",
    CANCELADA:   "badge-task-cancelada"
  };
  const TASK_PRIO_BADGE = {
    ALTA:"badge-prio-alta", MEDIA:"badge-prio-media", BAJA:"badge-prio-baja"
  };

  function taskBadge(status) {
    return `<span class="badge ${TASK_STATUS_BADGE[status]||"badge-activo"}">${TASK_STATUS_LABELS[status]||status}</span>`;
  }
  function prioBadge(prio) {
    return `<span class="badge ${TASK_PRIO_BADGE[prio]||""}">${TASK_PRIO_LABELS[prio]||prio}</span>`;
  }

  function dueDateClass(dueDateStr) {
    if (!dueDateStr) return "";
    const today = new Date(); today.setHours(0,0,0,0);
    const due   = new Date(dueDateStr + "T00:00:00");
    const diff  = Math.round((due - today) / 86400000);
    if (diff < 0)  return "due-overdue";
    if (diff === 0) return "due-today";
    if (diff <= 3)  return "due-soon";
    return "";
  }
  function dueDateLabel(dueDateStr) {
    if (!dueDateStr) return "—";
    const today = new Date(); today.setHours(0,0,0,0);
    const due   = new Date(dueDateStr + "T00:00:00");
    const diff  = Math.round((due - today) / 86400000);
    let suffix = "";
    if (diff < 0)  suffix = ` <small>(${Math.abs(diff)}d vencida)</small>`;
    if (diff === 0) suffix = ` <small>(hoy)</small>`;
    if (diff === 1) suffix = ` <small>(mañana)</small>`;
    return dueDateStr + suffix;
  }

  function renderTasksTable(list, showCommission) {
    if (!list || !list.length) {
      return `<p style="text-align:center;color:var(--muted);padding:20px;font-style:italic">No hay tareas en esta vista.</p>`;
    }
    const sorted = [...list].sort((a, b) => {
      // Primero activas (PENDIENTE/EN_PROGRESO), luego por fecha
      const order = { PENDIENTE:0, EN_PROGRESO:1, COMPLETADA:2, CANCELADA:3 };
      const so = (order[a.status]||0) - (order[b.status]||0);
      if (so !== 0) return so;
      return (a.dueDate||"") < (b.dueDate||"") ? -1 : 1;
    });
    const commCol = showCommission ? "<th>Comisión</th>" : "";
    const rows = sorted.map(t => {
      const comm = t.commissionId ? getData("commissions", t.commissionId) : null;
      const commName = comm ? esc(comm.name) : (t.commissionId ? `<small style="color:var(--muted)">${t.commissionId.substring(0,8)}…</small>` : "—");
      const dClass = dueDateClass(t.dueDate);
      const commCell = showCommission ? `<td style="font-size:12px">${commName}</td>` : "";
      return `<tr>
        <td>
          <strong>${esc(t.title)}</strong>
          ${t.description ? `<br><small style="color:var(--muted)">${esc(t.description)}</small>` : ""}
        </td>
        ${commCell}
        <td style="font-size:12px">${esc(t.assignedTo||"—")}</td>
        <td class="${dClass}" style="font-size:12px;white-space:nowrap">${dueDateLabel(t.dueDate)}</td>
        <td>${prioBadge(t.priority)}</td>
        <td>${taskBadge(t.status)}</td>
        <td>${auditCell(t)}</td>
        <td>
          <div class="action-cell">
            <button class="btn btn-whatsapp btn-sm" onclick="window.sendWhatsAppReminder('${esc(t.taskId)}')" title="Enviar recordatorio por WhatsApp">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.123.553 4.116 1.522 5.847L0 24l6.335-1.481A11.945 11.945 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.891 0-3.669-.5-5.207-1.377l-.374-.221-3.76.879.918-3.652-.243-.386A9.938 9.938 0 0 1 2 12c0-5.514 4.486-10 10-10s10 4.486 10 10-4.486 10-10 10z"/></svg>
              WhatsApp
            </button>
            <button class="btn btn-secondary btn-sm" onclick="window.handleTaskStatus('${esc(t.taskId)}','${esc(t.title)}','${t.status}')">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
              Estado
            </button>
            <button class="btn btn-secondary btn-sm" onclick="window.handleEdit('tasks','${esc(t.taskId)}')" title="Editar">
              ${IC.edit} Editar
            </button>
            ${isAdmin() ? `<button class="btn btn-danger btn-sm" onclick="window.handleDelete('tasks','${esc(t.taskId)}','${esc(t.title)}')" title="Eliminar">${IC.trash}</button>` : ""}
          </div>
        </td>
      </tr>`;
    }).join("");
    return `<div class="table-wrap"><table class="data-table">
      <thead><tr>
        <th>Tarea</th>${showCommission ? "<th>Comisión</th>" : ""}
        <th>Responsable</th><th>Fecha límite</th><th>Prioridad</th><th>Estado</th><th>Auditoría</th><th>Acciones</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
  }

  /* ── Resumen visual de tareas pendientes ── */
  function renderPendingSummary(list) {
    const active = (list||[]).filter(t => t.status === "PENDIENTE" || t.status === "EN_PROGRESO");
    if (!active.length) return "";
    const byComm = {};
    active.forEach(t => {
      const comm = t.commissionId ? getData("commissions", t.commissionId) : null;
      const key  = comm ? comm.name : "Sin comisión";
      if (!byComm[key]) byComm[key] = { total:0, overdue:0 };
      byComm[key].total++;
      if (t.dueDate && new Date(t.dueDate + "T00:00:00") < new Date()) byComm[key].overdue++;
    });
    const today = new Date(); today.setHours(0,0,0,0);
    const overdue = active.filter(t => t.dueDate && new Date(t.dueDate + "T00:00:00") < today).length;
    const statsHtml = `<div class="stat-cards" style="margin-bottom:12px">
      <div class="stat-card sc-blue"><div class="stat-value">${active.length}</div><div class="stat-sub">Tareas activas</div></div>
      <div class="stat-card sc-err"><div class="stat-value">${overdue}</div><div class="stat-sub">Vencidas</div></div>
      <div class="stat-card sc-gold"><div class="stat-value">${active.filter(t=>t.status==="PENDIENTE").length}</div><div class="stat-sub">Pendientes</div></div>
      <div class="stat-card sc-blue"><div class="stat-value">${active.filter(t=>t.status==="EN_PROGRESO").length}</div><div class="stat-sub">En progreso</div></div>
    </div>`;
    const commRows = Object.entries(byComm).sort((a,b) => b[1].total-a[1].total).map(([k,v]) =>
      `<tr>
        <td><strong>${esc(k)}</strong></td>
        <td style="text-align:center">${v.total}</td>
        <td style="text-align:center;color:${v.overdue>0?"var(--err)":"var(--muted)"}">${v.overdue||"—"}</td>
      </tr>`
    ).join("");
    const summaryHtml = `<div class="card" style="margin-bottom:12px">
      <div class="card-header"><span class="card-title">Tareas activas por comisión</span></div>
      <div class="card-body" style="padding:8px">
        <div class="table-wrap"><table class="data-table">
          <thead><tr><th>Comisión</th><th style="text-align:center">Activas</th><th style="text-align:center">Vencidas</th></tr></thead>
          <tbody>${commRows}</tbody>
        </table></div>
      </div>
    </div>`;
    return statsHtml + summaryHtml;
  }

  /* ── Helpers para caché de teléfonos WhatsApp (localStorage) ── */
  function getWaPhones() {
    try { return JSON.parse(localStorage.getItem(WA_PHONES_KEY) || "{}"); } catch { return {}; }
  }
  function saveWaPhone(key, phone) {
    const phones = getWaPhones();
    phones[key] = phone;
    localStorage.setItem(WA_PHONES_KEY, JSON.stringify(phones));
  }
  function cleanPhone(raw) {
    // Elimina todo excepto dígitos, deja el código de país
    return raw.replace(/[^\d]/g, "");
  }
  function buildWaUrl(phone, text) {
    const p = cleanPhone(phone);
    return `https://api.whatsapp.com/send?phone=${p}&text=${encodeURIComponent(text)}`;
  }

  /* ── Construir mensaje de recordatorio ── */
  function buildReminderMessage(task) {
    const comm = task.commissionId ? getData("commissions", task.commissionId) : null;
    const commName = comm ? comm.name : "—";
    const statusLabel = TASK_STATUS_LABELS[task.status] || task.status;
    const prioLabel   = TASK_PRIO_LABELS[task.priority] || task.priority;
    const prioEmoji   = task.priority === "ALTA" ? "🔴" : task.priority === "MEDIA" ? "🟡" : "🟢";
    const today = new Date(); today.setHours(0,0,0,0);
    const due   = task.dueDate ? new Date(task.dueDate + "T00:00:00") : null;
    const diff  = due ? Math.round((due - today) / 86400000) : null;
    let dateNote = "";
    if (diff !== null) {
      if (diff < 0)   dateNote = ` ⚠️ (VENCIDA hace ${Math.abs(diff)} día${Math.abs(diff)!==1?"s":""})`;
      else if (diff === 0) dateNote = " ⏰ (¡HOY!)";
      else if (diff === 1) dateNote = " ⏰ (¡MAÑANA!)";
      else if (diff <= 3)  dateNote = ` ⏰ (en ${diff} días)`;
    }

    return `🏕️ *Campamento 2026 — Recordatorio de tarea*\n\n` +
      `Hola${task.assignedTo ? `, *${task.assignedTo}*` : ""}! 👋\n\n` +
      `Te recordamos que tienes una tarea pendiente:\n\n` +
      `📌 *Tarea:* ${task.title}\n` +
      `🏢 *Comisión:* ${commName}\n` +
      (task.description ? `📝 *Detalle:* ${task.description}\n` : "") +
      `📅 *Fecha límite:* ${task.dueDate || "—"}${dateNote}\n` +
      `${prioEmoji} *Prioridad:* ${prioLabel}\n` +
      `📊 *Estado actual:* ${statusLabel}\n` +
      (task.notes ? `\n💬 *Notas:* ${task.notes}\n` : "") +
      `\nPor favor no se te olvide realizarla
o si necesitas ayuda puedes informarnos. ¡Gracias! 🙏\n\n` +
      `_Campamento 2026 — Equipo de Logistica_`;
  }

  /* ── Enviar recordatorio por WhatsApp ── */
  window.sendWhatsAppReminder = function(taskId) {
    const task = getData("tasks", taskId);
    if (!task) { showToast("Tarea no encontrada. Actualiza la lista primero.", "warn", "Tarea no disponible"); return; }

    const comm = task.commissionId ? getData("commissions", task.commissionId) : null;
    const cacheKey = task.commissionId || task.assignedTo || taskId;
    const savedPhone = getWaPhones()[cacheKey] || "";
    const message = buildReminderMessage(task);

    const commInfo = comm
      ? `<div class="hint" style="margin-bottom:14px">
           <strong>${esc(comm.name)}</strong>
           ${comm.responsibleName ? ` · Responsable: ${esc(comm.responsibleName)}` : ""}
           ${comm.members && comm.members.length ? `<br><small>Miembros: ${comm.members.map(esc).join(", ")}</small>` : ""}
         </div>`
      : "";

    openModal(
      `📱 Recordatorio WhatsApp — ${task.title}`,
      `${commInfo}
      <div class="form-group">
        <label class="form-label">Número de WhatsApp del destinatario <span style="color:var(--err)">*</span></label>
        <input class="form-control" id="wa_phone" placeholder="ej. 50370000000 (con código de país, sin +)" value="${esc(savedPhone)}" />
        <div style="font-size:11px;color:var(--muted);margin-top:4px">
          Incluye el código de país sin el + (El Salvador = 503, Guatemala = 502, Honduras = 504…)
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Mensaje (editable)</label>
        <textarea class="form-control" id="wa_message" style="min-height:200px;font-size:12px;font-family:monospace">${esc(message)}</textarea>
      </div>
      <div style="background:var(--blue-light);border:1px solid var(--blue-mid);border-radius:var(--radius);padding:10px 14px;font-size:12px;color:#1e40af;margin-top:8px">
        <strong>💡 ¿Cómo funciona?</strong> Al hacer clic en "Abrir WhatsApp", se abrirá WhatsApp Web (o la app en móvil) con el número y mensaje pre-cargados. Solo presionas Enviar.
      </div>`,
      async () => {
        const phone = $("wa_phone").value.trim();
        if (!phone) throw new Error("Ingresa un número de WhatsApp");
        const msg   = $("wa_message").value.trim();
        // Guardar teléfono en caché
        saveWaPhone(cacheKey, phone);
        // Abrir WhatsApp
        const url = buildWaUrl(phone, msg);
        window.open(url, "_blank");
        return "✓ WhatsApp abierto · Puedes modificar y enviar de nuevo";
      },
      "📱 Abrir WhatsApp",
      { noAutoClose: true }
    );
  };

  /* ── Enviar recordatorio a TODA una comisión ── */
  window.sendCommissionReminder = async function(commissionId) {
    const comm = getData("commissions", commissionId);
    if (!comm) { showToast("Comisión no encontrada.", "warn"); return; }

    // Si las tareas aún no se han cargado (el usuario no fue al panel de Tareas),
    // las cargamos ahora para poder mostrar el resumen correcto.
    if (!store.tasks || !Object.keys(store.tasks).length) {
      try {
        const all = await api("/v1/campamento/tasks");
        storeData("tasks", all);
      } catch (err) {
        showToast("No se pudieron cargar las tareas: " + err.message, "error");
        return;
      }
    }

    const tasks = Object.values(store.tasks || {})
      .filter(t => t.commissionId === commissionId && (t.status === "PENDIENTE" || t.status === "EN_PROGRESO"));

    if (!tasks.length) { showToast("No hay tareas activas en esta comisión.", "info", "Sin tareas activas"); return; }

    const cacheKey = commissionId;
    const savedPhone = getWaPhones()[cacheKey] || "";
    const today = new Date(); today.setHours(0,0,0,0);

    const taskLines = tasks.map(t => {
      const due  = t.dueDate ? new Date(t.dueDate + "T00:00:00") : null;
      const diff = due ? Math.round((due - today) / 86400000) : null;
      const alert_ = diff !== null && diff <= 0 ? " ⚠️ VENCIDA" : diff === 1 ? " ⏰ MAÑANA" : "";
      return `• ${t.title} — ${t.dueDate || "sin fecha"}${alert_} [${TASK_STATUS_LABELS[t.status]}]`;
    }).join("\n");

    const message =
      `🏕️ *Campamento 2026 — Resumen de tareas*\n\n` +
      `Hola equipo de *${comm.name}*! 👋\n\n` +
      `Aquí está el resumen de sus tareas activas:\n\n` +
      `${taskLines}\n\n` +
      `or favor no se te olvide realizarla
o si necesitas ayuda puedes informarnos. 🙏\n\n` +
      `_Campamento 2026 — Equipo de Logistica_`;

    openModal(
      `📱 Recordatorio a comisión — ${comm.name}`,
      `<div class="hint" style="margin-bottom:14px">
        Enviará un resumen de <strong>${tasks.length} tarea(s) activa(s)</strong> de la comisión <strong>${esc(comm.name)}</strong>.
        ${comm.responsibleName ? `<br>Responsable: <strong>${esc(comm.responsibleName)}</strong>` : ""}
       </div>
       <div class="form-group">
         <label class="form-label">Número de WhatsApp <span style="color:var(--err)">*</span></label>
         <input class="form-control" id="wa_phone" placeholder="ej. 50370000000" value="${esc(savedPhone)}" />
         <div style="font-size:11px;color:var(--muted);margin-top:4px">Con código de país, sin +</div>
       </div>
       <div class="form-group">
         <label class="form-label">Mensaje (editable)</label>
         <textarea class="form-control" id="wa_message" style="min-height:180px;font-size:12px;font-family:monospace">${esc(message)}</textarea>
       </div>`,
      async () => {
        const phone = $("wa_phone").value.trim();
        if (!phone) throw new Error("Ingresa un número de WhatsApp");
        saveWaPhone(cacheKey, phone);
        window.open(buildWaUrl(phone, $("wa_message").value.trim()), "_blank");
        return "✓ WhatsApp abierto · Puedes modificar y enviar de nuevo";
      },
      "📱 Abrir WhatsApp",
      { noAutoClose: true }
    );
  };

  /* ── Cargar tareas ── */
  async function loadAllTasks() {
    await ensureCommissions();
    const all = await api("/v1/campamento/tasks");
    storeData("tasks", all);

    $("tasksAllOutput").innerHTML     = renderTasksTable(all, true);
    $("tasksPendingOutput").innerHTML = renderPendingSummary(all) + renderTasksTable(
      (all||[]).filter(t => t.status === "PENDIENTE" || t.status === "EN_PROGRESO"), true
    );

    const sel = $("taskFilterCommission");
    if (sel && sel.value) {
      $("tasksByCommissionOutput").innerHTML = renderTasksTable(
        (all||[]).filter(t => t.commissionId === sel.value), false
      );
    }
    setStatus("taskStatus", `${(all||[]).length} tarea(s) cargadas`, true);
  }

  /* ── Cambiar estado de tarea (modal rápido) ── */
  window.handleTaskStatus = function(taskId, title, currentStatus) {
    const statusOpts = ["PENDIENTE","EN_PROGRESO","COMPLETADA","CANCELADA"]
      .map(s => `<option value="${s}"${s===currentStatus?" selected":""}>${TASK_STATUS_LABELS[s]}</option>`)
      .join("");
    openModal(`Actualizar estado — ${title}`,
      `<div class="form-grid">
         <div class="form-group">
           <label class="form-label">Nuevo estado</label>
           <select class="form-control" id="ef_taskStatus">${statusOpts}</select>
         </div>
       </div>
       <div class="form-group" style="margin-top:8px">
         <label class="form-label">Notas / Resultado (opcional)</label>
         <textarea class="form-control" id="ef_taskNotes" placeholder="Añade observaciones sobre el avance…" style="min-height:80px"></textarea>
       </div>`,
      async () => {
        await api(`/v1/campamento/tasks/${taskId}/status`, {
          method: "PATCH",
          body: JSON.stringify({
            status: $("ef_taskStatus").value,
            notes: $("ef_taskNotes").value || null
          })
        });
        await loadAllTasks();
        return "Estado actualizado correctamente";
      }
    );
  };

  /* ── Formulario de edición de tarea ── */
  async function genTaskForm(t) {
    await ensureCommissions();
    const commOpts = commissionOpts(t.commissionId);
    const statusOpts = ["PENDIENTE","EN_PROGRESO","COMPLETADA","CANCELADA"]
      .map(s => `<option value="${s}"${s===t.status?" selected":""}>${TASK_STATUS_LABELS[s]}</option>`).join("");
    const prioOpts = ["ALTA","MEDIA","BAJA"]
      .map(s => `<option value="${s}"${s===t.priority?" selected":""}>${TASK_PRIO_LABELS[s]}</option>`).join("");
    return `<div class="form-grid">
      <div class="form-group" style="grid-column:span 2">
        <label class="form-label">Título</label>
        <input class="form-control" id="ef_taskTitle" value="${esc(t.title||"")}" />
      </div>
      <div class="form-group" style="grid-column:span 2">
        <label class="form-label">Descripción</label>
        <textarea class="form-control" id="ef_taskDesc" style="min-height:60px">${esc(t.description||"")}</textarea>
      </div>
      <div class="form-group">
        <label class="form-label">Comisión</label>
        <select class="form-control" id="ef_taskCommission">${commOpts}</select>
      </div>
      <div class="form-group">
        <label class="form-label">Persona asignada</label>
        <input class="form-control" id="ef_taskAssigned" value="${esc(t.assignedTo||"")}" />
      </div>
      <div class="form-group">
        <label class="form-label">Fecha límite</label>
        <input class="form-control" type="date" id="ef_taskDue" value="${t.dueDate||""}" />
      </div>
      <div class="form-group">
        <label class="form-label">Prioridad</label>
        <select class="form-control" id="ef_taskPrio">${prioOpts}</select>
      </div>
      <div class="form-group">
        <label class="form-label">Estado</label>
        <select class="form-control" id="ef_taskStat">${statusOpts}</select>
      </div>
      <div class="form-group" style="grid-column:span 2">
        <label class="form-label">Notas / Resultado</label>
        <textarea class="form-control" id="ef_taskNotes" style="min-height:60px">${esc(t.notes||"")}</textarea>
      </div>
    </div>`;
  }

  /* ═══════════════════════════════════════════════
     CALENDARIO DE TAREAS Y ACTIVIDADES
     ═══════════════════════════════════════════════ */

  const CAL_MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio",
    "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  const CAL_DAYS   = ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"];

  const calState = {
    year:  new Date().getFullYear(),
    month: new Date().getMonth(),   // 0-11
    commissionFilter: ""            // "" = todas
  };

  /* Construye el HTML del grid del mes */
  function buildCalendarHTML(year, month, tasks) {
    const today  = new Date(); today.setHours(0,0,0,0);
    const firstDay = new Date(year, month, 1);
    const lastDay  = new Date(year, month + 1, 0);
    const startDow = firstDay.getDay();   // 0=Dom
    const totalDays = lastDay.getDate();

    // Agrupa tareas por dueDate "YYYY-MM-DD"
    const byDay = {};
    (tasks||[]).forEach(t => {
      if (!t.dueDate) return;
      const d = t.dueDate.substring(0,10);
      if (!byDay[d]) byDay[d] = [];
      byDay[d].push(t);
    });

    // Cabeceras de días
    let html = CAL_DAYS.map(d =>
      `<div class="cal-hdr-cell">${d}</div>`
    ).join("");

    // Días vacíos antes del mes
    for (let i = 0; i < startDow; i++) {
      // Día del mes anterior
      const prevDate = new Date(year, month, -startDow + i + 1);
      html += `<div class="cal-day other-month">
        <span class="cal-day-num">${prevDate.getDate()}</span>
      </div>`;
    }

    // Días del mes
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${year}-${String(month+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
      const cellDate = new Date(year, month, d);
      const isToday = cellDate.getTime() === today.getTime();
      const dayTasks = (byDay[dateStr] || []).sort((a, b) => {
        const pOrder = {ALTA:0, MEDIA:1, BAJA:2};
        const sOrder = {PENDIENTE:0, EN_PROGRESO:1, COMPLETADA:2, CANCELADA:3};
        const sp = (pOrder[a.priority]||0) - (pOrder[b.priority]||0);
        if (sp !== 0) return sp;
        return (sOrder[a.status]||0) - (sOrder[b.status]||0);
      });
      const MAX_CHIPS = 3;
      const visible = dayTasks.slice(0, MAX_CHIPS);
      const overflow = dayTasks.length - MAX_CHIPS;

      const chips = visible.map(t => {
        const done = t.status === "COMPLETADA" || t.status === "CANCELADA";
        const cls = done ? "cal-chip-done" : `cal-chip-${(t.priority||"MEDIA").toLowerCase()}`;
        const comm = t.commissionId ? getData("commissions", t.commissionId) : null;
        const tooltip = [
          t.title,
          comm ? `Comisión: ${comm.name}` : "",
          t.assignedTo ? `Responsable: ${t.assignedTo}` : "",
          `Estado: ${TASK_STATUS_LABELS[t.status]||t.status}`,
          `Prioridad: ${TASK_PRIO_LABELS[t.priority]||t.priority}`
        ].filter(Boolean).join("\n");
        return `<button class="cal-chip ${cls}" title="${esc(tooltip)}"
          onclick="window.handleTaskStatus('${esc(t.taskId)}','${esc(t.title)}','${t.status}')"
        >${esc(t.title)}</button>`;
      }).join("");

      const moreBtn = overflow > 0
        ? `<span class="cal-more" onclick="window.showDayTasks('${dateStr}')" title="Ver todas las tareas del día">+${overflow} más</span>`
        : "";

      html += `<div class="cal-day${isToday ? " today" : ""}">
        <button class="cal-add-btn" onclick="window.addTaskFromCalendar('${dateStr}')" title="Agregar tarea para este día">+</button>
        <span class="cal-day-num">${d}</span>
        ${chips}${moreBtn}
      </div>`;
    }

    // Rellenar hasta completar la última semana
    const filled = startDow + totalDays;
    const remaining = filled % 7 === 0 ? 0 : 7 - (filled % 7);
    for (let d = 1; d <= remaining; d++) {
      html += `<div class="cal-day other-month">
        <span class="cal-day-num">${d}</span>
      </div>`;
    }

    return `<div class="cal-grid">${html}</div>`;
  }

  /* Muestra todas las tareas de un día en modal */
  window.showDayTasks = function(dateStr) {
    // Obtener todas las tareas de ese día
    const tasks = Object.values(store.tasks || {})
      .filter(t => t.dueDate && t.dueDate.substring(0,10) === dateStr);
    if (!tasks.length) return;
    const [yy, mm, dd] = dateStr.split("-");
    const label = `${dd} de ${CAL_MONTHS[parseInt(mm,10)-1]} ${yy}`;
    const rows = tasks.map(t => {
      const comm = t.commissionId ? getData("commissions", t.commissionId) : null;
      return `<tr>
        <td><strong>${esc(t.title)}</strong>${t.description?`<br><small style="color:var(--muted)">${esc(t.description)}</small>`:""}${comm?`<br><small style="color:var(--blue)">${esc(comm.name)}</small>`:""}</td>
        <td style="font-size:12px">${esc(t.assignedTo||"—")}</td>
        <td>${prioBadge(t.priority)}</td>
        <td>${taskBadge(t.status)}</td>
        <td><div class="action-cell">
          <button class="btn btn-secondary btn-sm" onclick="window.handleTaskStatus('${esc(t.taskId)}','${esc(t.title)}','${t.status}')">Estado</button>
        </div></td>
      </tr>`;
    }).join("");
    openModal(`📅 Tareas del ${label}`,
      `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Tarea</th><th>Responsable</th><th>Prioridad</th><th>Estado</th><th>Acción</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>`,
      async () => { window.closeModal(); return ""; },
      "✕ Cerrar"
    );
  };

  /* Abre modal para agregar tarea con la fecha pre-seleccionada */
  window.addTaskFromCalendar = async function(dateStr) {
    await ensureCommissions();
    const [yy, mm, dd] = dateStr.split("-");
    const label = `${dd} de ${CAL_MONTHS[parseInt(mm,10)-1]} ${yy}`;
    const commOpts = commissionOpts(calState.commissionFilter || "");

    openModal(
      `➕ Nueva tarea — ${label}`,
      `<div class="form-grid">
        <div class="form-group" style="grid-column:span 2">
          <label class="form-label">Título de la tarea <span style="color:var(--err)">*</span></label>
          <input class="form-control" id="cal_taskTitle" placeholder="ej. Entregar lista de materiales" autofocus />
        </div>
        <div class="form-group" style="grid-column:span 2">
          <label class="form-label">Descripción / Detalles</label>
          <textarea class="form-control" id="cal_taskDesc" placeholder="Detalles opcionales…" style="min-height:60px;resize:vertical"></textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Comisión responsable</label>
          <select class="form-control" id="cal_taskCommission">${commOpts}</select>
        </div>
        <div class="form-group">
          <label class="form-label">Persona asignada</label>
          <input class="form-control" id="cal_taskAssigned" placeholder="Nombre del responsable" />
        </div>
        <div class="form-group">
          <label class="form-label">Fecha límite</label>
          <input class="form-control" type="date" id="cal_taskDue" value="${dateStr}" />
        </div>
        <div class="form-group">
          <label class="form-label">Prioridad</label>
          <select class="form-control" id="cal_taskPriority">
            <option value="ALTA">🔴 Alta</option>
            <option value="MEDIA" selected>🟡 Media</option>
            <option value="BAJA">🟢 Baja</option>
          </select>
        </div>
      </div>`,
      async () => {
        const title = $("cal_taskTitle").value.trim();
        if (!title) throw new Error("El título de la tarea es obligatorio");
        const due = $("cal_taskDue").value;
        if (!due) throw new Error("La fecha límite es obligatoria");

        await api("/v1/campamento/tasks", {
          method: "POST",
          body: JSON.stringify({
            title,
            description:  $("cal_taskDesc").value || null,
            commissionId: $("cal_taskCommission").value || null,
            assignedTo:   $("cal_taskAssigned").value || null,
            dueDate:      due,
            priority:     $("cal_taskPriority").value,
            status:       "PENDIENTE"
          })
        });

        // Recargar tareas y actualizar calendario
        const all = await api("/v1/campamento/tasks");
        storeData("tasks", all || []);
        renderCalendar();
        showToast(`Tarea "${title}" creada para ${label}`, "success", "Tarea agregada");
        return "Tarea guardada correctamente";
      },
      "Guardar tarea"
    );
  };

  /* Renderiza el calendario completo: stats + grid */
  function renderCalendar() {
    const monthTitleEl = $("calMonthTitle");
    const statsEl      = $("calStats");
    const gridEl       = $("calendarGrid");
    if (!gridEl) return; // panel no visible todavía

    const { year, month, commissionFilter } = calState;
    const allTasks = Object.values(store.tasks || {});
    const tasks = commissionFilter
      ? allTasks.filter(t => t.commissionId === commissionFilter)
      : allTasks;

    // Título del mes
    if (monthTitleEl) monthTitleEl.textContent = `${CAL_MONTHS[month]} ${year}`;

    // Estadísticas del mes visible
    const monthStr = `${year}-${String(month+1).padStart(2,"0")}`;
    const monthTasks = tasks.filter(t => t.dueDate && t.dueDate.startsWith(monthStr));
    const today = new Date(); today.setHours(0,0,0,0);
    const overdue = tasks.filter(t => t.dueDate && new Date(t.dueDate+"T00:00:00") < today
      && (t.status==="PENDIENTE"||t.status==="EN_PROGRESO")).length;
    const pending = tasks.filter(t => t.status==="PENDIENTE"||t.status==="EN_PROGRESO").length;

    if (statsEl) {
      statsEl.innerHTML =
        `<span class="cal-stat-chip badge-task-pendiente">📅 ${monthTasks.length} en este mes</span>` +
        `<span class="cal-stat-chip badge-task-en-progreso">⏳ ${pending} activas</span>` +
        (overdue ? `<span class="cal-stat-chip badge-prio-alta">⚠️ ${overdue} vencidas</span>` : "");
    }

    // Grid
    gridEl.innerHTML = buildCalendarHTML(year, month, tasks);
  }

  /* Carga los datos y renderiza */
  async function loadCalendar() {
    // Mostrar estado de carga en el grid
    const grid = $("calendarGrid");
    if (grid) grid.innerHTML = `<p style="text-align:center;color:var(--muted);padding:30px;font-style:italic">Cargando datos…</p>`;
    const stats = $("calStats");
    if (stats) stats.innerHTML = "";

    // 1. Cargar comisiones (tolerante a errores)
    try {
      await ensureCommissions();
    } catch (errComm) {
      console.warn("Calendar: no se pudieron cargar comisiones:", errComm.message);
    }

    // 2. Cargar tareas (tolerante a errores)
    try {
      if (!store.tasks || !Object.keys(store.tasks).length) {
        const all = await api("/v1/campamento/tasks");
        storeData("tasks", all || []);
      }
    } catch (errTasks) {
      console.warn("Calendar: no se pudieron cargar tareas:", errTasks.message);
      showToast("No se pudieron cargar las tareas: " + errTasks.message, "warn", "Advertencia");
      storeData("tasks", []);
    }

    // 3. Poblar selector de comisiones del calendario
    const sel = $("calCommissionFilter");
    if (sel) {
      const comms = Object.values(store.commissions || {})
        .sort((a,b) => (a.name||"").localeCompare(b.name||""));
      const currentVal = sel.value;
      sel.innerHTML = `<option value="">— Todas las comisiones —</option>` +
        comms.map(c => `<option value="${esc(c.commissionId)}"${c.commissionId===currentVal?" selected":""}>${esc(c.name)}</option>`).join("");
      calState.commissionFilter = sel.value;
    }

    // 4. Renderizar siempre (aunque no haya datos)
    renderCalendar();
  }

  /* ─── INIT ─── */
  async function init() {
    if (!token()) { window.location.href = "campamento-login.html"; return; }

    // Verificar si el JWT parece expirado (decodificando el payload sin librerías)
    try {
      const payload = JSON.parse(atob(token().split(".")[1]));
      if (payload.exp && Date.now() / 1000 > payload.exp) {
        localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY);
        window.location.href = "campamento-login.html"; return;
      }
    } catch (_) { /* JWT malformado o no estándar, continuar */ }

    const user = currentUser();
    $("whoami").textContent = user.username ? `${user.username} · ${lbl(user.role)||user.role||""}` : "Sesión activa";

    /* ── Restricciones del rol VIEWER: ocultar formularios de creación ── */
    if (isViewer()) {
      // Ocultar el primer card (formulario de creación) en Usuarios y Comisiones
      VIEWER_HIDDEN_PANELS.forEach(({ panelId }) => {
        const panel = $(panelId);
        if (!panel) return;
        const firstCard = panel.querySelector(".card");
        if (firstCard) firstCard.style.display = "none";
      });
    }

    /* ── Funciones de carga por sección (reutilizadas por sidebar y botón Actualizar) ── */
    async function loadUsers() {
      try {
        const data = await api("/v1/campamento/users");
        $("usersOutput").innerHTML = renderUsers(data);
        setStatus("usersStatus", `${data.length} usuario(s) cargados`, true);
      } catch (err) { setStatus("usersStatus", err.message, false); }
    }
    async function loadCommissions() {
      try { $("commissionsOutput").innerHTML = renderCommissions(await api("/v1/campamento/commissions")); }
      catch (err) { setStatus("commissionStatus", err.message, false); }
    }
    async function loadFinance() {
      try { $("financeOutput").innerHTML = renderFinance(await api("/v1/campamento/finance")); }
      catch (err) { setStatus("financeStatus", err.message, false); }
    }
    async function loadRegistrations() {
      try { $("registrationsOutput").innerHTML = renderRegistrations(await api("/v1/campamento/registrations")); }
      catch (err) { setStatus("registrationStatus", err.message, false); }
    }

    /* ── Mapa de auto-carga al abrir cada panel ── */
    const panelLoaders = {
      users:         loadUsers,
      commissions:   loadCommissions,
      finance:       loadFinance,
      registrations: loadRegistrations,
      tasks:         () => loadAllTasks().catch(err => setStatus("taskStatus", err.message, false)),
      calendar:      () => loadCalendar().catch(err => showToast(err.message, "error", "Error al cargar calendario")),
      notes:         () => loadNotes().catch(err => showToast(err.message, "error", "Error al cargar notas")),
      attendance:    () => Promise.all([loadMeetings(), loadDefaultAttendeesPanel()]).catch(err => showToast(err.message, "error", "Error al cargar reuniones"))
    };

    // Navegación — muestra panel y auto-carga sus datos
    document.querySelectorAll(".sidebar-item").forEach(btn =>
      btn.addEventListener("click", () => {
        const panel = btn.dataset.panel;
        showPanel(panel);
        if (panelLoaders[panel]) panelLoaders[panel]();
      }));

    // Resumen
    document.querySelectorAll("[data-load]").forEach(btn =>
      btn.addEventListener("click", () =>
        loadOverview(btn.dataset.load).catch(err => setStatus("overviewStatus", err.message, false))));

    // Salir
    $("logoutBtn").addEventListener("click", () => {
      localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY);
      window.location.href = "campamento-login.html";
    });

    // Modal guardar
    $("modalSaveBtn").addEventListener("click", async () => {
      if (!modalSaveHandler) return;
      try {
        setStatus("modalStatus", "Procesando…", true);
        $("modalSaveBtn").disabled = true;
        const msg = await modalSaveHandler();
        if (modalNoAutoClose) {
          // Modo WhatsApp/reenvío: mostrar toast, mantener modal abierto
          setStatus("modalStatus", msg || "Listo", true);
          if (msg) showToast(msg, "success");
        } else {
          setStatus("modalStatus", msg || "Guardado", true);
          setTimeout(window.closeModal, 1400);
        }
      } catch (err) {
        setStatus("modalStatus", err.message, false);
      } finally {
        $("modalSaveBtn").disabled = false;
      }
    });

    // Cerrar modal con overlay click
    $("modalOverlay").addEventListener("click", e => { if (e.target === $("modalOverlay")) window.closeModal(); });

    // ── FINANZAS: selector tipo/subtipo ──
    document.querySelectorAll("input[name='movMainType']").forEach(radio => {
      radio.addEventListener("change", () => {
        updateSubtypeOptions(radio.value);
      });
    });

    const movSubtypeSel = $("movementSubtype");
    if (movSubtypeSel) {
      movSubtypeSel.addEventListener("change", () => updateDynamicFields(movSubtypeSel.value));
    }

    // ── USUARIOS ──
    $("loadUsersBtn").addEventListener("click", loadUsers);

    $("saveUserBtn").addEventListener("click", async () => {
      try {
        const resp = await api("/v1/campamento/auth/register", { method:"POST", body:JSON.stringify({ username:$("newUsername").value, fullName:$("newFullName").value, email:$("newEmail").value, password:$("newPassword").value, role:$("newRole").value }) });
        setStatus("usersStatus", `Usuario "${resp.user?.username||""}" creado correctamente`, true);
        ["newUsername","newFullName","newEmail","newPassword"].forEach(id => $(id).value = "");
        $("newRole").value = "REGISTRAR";
        await reloadAndRender("users");
      } catch (err) { setStatus("usersStatus", err.message, false); }
    });

    // ── COMISIONES ──

    $("saveCommissionBtn").addEventListener("click", async () => {
      try {
        await api("/v1/campamento/commissions", { method:"POST", body:JSON.stringify({ name:$("commissionName").value, budget:Number($("commissionBudget").value||0), responsibleName:$("commissionResponsible").value, members:splitMembers($("commissionMembers").value), description:$("commissionDescription").value, active:true }) });
        setStatus("commissionStatus", "Comisión guardada correctamente", true);
        ["commissionName","commissionResponsible","commissionMembers","commissionDescription"].forEach(id => { const e=$(id); if(e) e.value=""; });
        $("commissionBudget").value = "0";
        await reloadAndRender("commissions");
      } catch (err) { setStatus("commissionStatus", err.message, false); }
    });

    $("loadCommissionsBtn").addEventListener("click", loadCommissions);

    // ── FINANZAS ──
    $("saveMovementBtn").addEventListener("click", async () => {
      const subtype  = $("movementSubtype")?.value;
      const mainType = subtype?.startsWith("INGRESO") ? "INGRESO" : "EGRESO";
      if (!subtype) { setStatus("financeStatus", "Seleccione el tipo de movimiento", false); return; }
      try {
        const df = $("dynamicFields");
        const commissionId  = df.querySelector("#df_commissionId")?.value  || null;
        const registrationId= df.querySelector("#df_registrationId")?.value || null;
        const donorName     = df.querySelector("#df_donorName")?.value     || null;
        const isAnon        = df.querySelector("#df_anonymous")?.checked   || false;
        const body = {
          type: mainType, subtype,
          amount: Number($("movementAmount").value),
          movementDate: $("movementDate").value,
          description: $("movementDescription").value,
          reference: $("movementReference").value || null,
          commissionId, registrationId,
          donorName: isAnon ? null : donorName,
          anonymousDonation: isAnon
        };
        await api("/v1/campamento/finance", { method:"POST", body:JSON.stringify(body) });
        setStatus("financeStatus", "Movimiento registrado correctamente", true);
        // Limpiar formulario de finanzas
        document.querySelectorAll("input[name='movMainType']").forEach(r => r.checked = false);
        ["movementAmount","movementDate","movementDescription","movementReference"].forEach(id => { const e=$(id); if(e) e.value=""; });
        const sg = $("subtypeGroup"); if (sg) sg.style.display="none";
        if (df) df.innerHTML="";
        await reloadAndRender("finance");
      } catch (err) { setStatus("financeStatus", err.message, false); }
    });

    $("loadFinanceBtn").addEventListener("click", loadFinance);

    // ── INSCRIPCIONES ──
    $("saveRegistrationBtn").addEventListener("click", async () => {
      try {
        await api("/v1/campamento/registrations", { method:"POST", body:JSON.stringify({ fullName:$("regFullName").value, age:Number($("regAge").value), email:$("regEmail").value||null, gender:$("regGender").value, phone:$("regPhone").value, address:$("regAddress").value, church:$("regChurch").value, otherChurchName:$("regOtherChurch").value||null, discoverySource:$("regDiscovery").value, otherDiscoverySource:$("regOtherDiscovery").value||null,         tShirtSize:$("regSize").value, bringsTent:$("regBringsTent").checked, allergies:$("regAllergies").value||null, medications:$("regMedications").value||null, emergencyContactName:$("regEmergencyName").value, emergencyContactPhone:$("regEmergencyPhone").value, commissionId:$("regCommissionId").value||null }) });
        setStatus("registrationStatus", "Inscripción guardada correctamente", true);
        // Limpiar formulario de inscripciones
        ["regFullName","regAge","regEmail","regPhone","regAddress","regOtherChurch",
         "regOtherDiscovery","regCommissionId","regAllergies","regMedications",
         "regEmergencyName","regEmergencyPhone"].forEach(id => { const e=$(id); if(e) e.value=""; });
        ["regGender","regChurch","regDiscovery","regSize"].forEach(id => { const e=$(id); if(e) e.selectedIndex=0; });
        if ($("regBringsTent")) $("regBringsTent").checked = false;
        await reloadAndRender("registrations");
      } catch (err) { setStatus("registrationStatus", err.message, false); }
    });

    $("loadRegistrationsBtn").addEventListener("click", loadRegistrations);

    // ── REPORTES ──
    $("loadReportsBtn").addEventListener("click", () =>
      loadReportData().catch(err => setStatus("reportStatus", err.message, false)));

    document.querySelectorAll(".report-tab").forEach(btn =>
      btn.addEventListener("click", () => switchReportTab(btn.dataset.rtab)));

    $("applyRegReportBtn").addEventListener("click", () => renderRegistrationsReport());
    $("clearRegFiltersBtn").addEventListener("click", () => {
      ["rptChurch","rptGender","rptStatus","rptTent"].forEach(id => { const e=$(id); if(e) e.value=""; });
      ["rptAgeMin","rptAgeMax"].forEach(id => { const e=$(id); if(e) e.value=""; });
      renderRegistrationsReport();
    });

    $("applyFinReportBtn").addEventListener("click", () => renderFinanceReport());
    $("clearFinFiltersBtn").addEventListener("click", () => {
      ["rptFinType","rptDateFrom","rptDateTo"].forEach(id => { const e=$(id); if(e) e.value=""; });
      renderFinanceReport();
    });

    $("applyPayReportBtn").addEventListener("click", () => renderPaymentsReport());
    $("clearPayFiltersBtn").addEventListener("click", () => {
      ["rptPayStatus","rptPaidFilter","rptPayChurch"].forEach(id => { const e=$(id); if(e) e.value=""; });
      renderPaymentsReport();
    });

    // ── TAREAS ──
    $("saveTaskBtn").addEventListener("click", async () => {
      if (!$("taskTitle").value.trim()) { setStatus("taskStatus", "El título es obligatorio", false); return; }
      if (!$("taskDueDate").value)      { setStatus("taskStatus", "La fecha límite es obligatoria", false); return; }
      try {
        setStatus("taskStatus", "Guardando tarea…", true);
        await api("/v1/campamento/tasks", {
          method: "POST",
          body: JSON.stringify({
            title:        $("taskTitle").value.trim(),
            description:  $("taskDescription").value || null,
            commissionId: $("taskCommissionId").value || null,
            assignedTo:   $("taskAssignedTo").value || null,
            dueDate:      $("taskDueDate").value,
            priority:     $("taskPriority").value,
            status:       "PENDIENTE"
          })
        });
        setStatus("taskStatus", "Tarea guardada correctamente", true);
        // Limpiar formulario
        ["taskTitle","taskDescription","taskAssignedTo","taskDueDate"].forEach(id => { const e=$(id); if(e) e.value=""; });
        $("taskPriority").value = "MEDIA";
        $("taskCommissionId").value = "";
        await loadAllTasks();
      } catch (err) { setStatus("taskStatus", err.message, false); }
    });

    $("loadTasksBtn").addEventListener("click", () =>
      loadAllTasks().catch(err => setStatus("taskStatus", err.message, false)));

    // Sub-tabs de tareas
    document.querySelectorAll(".task-tab").forEach(btn =>
      btn.addEventListener("click", () => {
        document.querySelectorAll(".task-tab").forEach(b => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".task-view").forEach(v => v.classList.toggle("active", v.id === "ttab-" + btn.dataset.ttab));
      }));

    // Filtro de tareas por comisión
    const taskFilterComm = $("taskFilterCommission");
    if (taskFilterComm) {
      taskFilterComm.addEventListener("change", async () => {
        if (!taskFilterComm.value) { $("tasksByCommissionOutput").innerHTML = ""; return; }
        try {
          const list = await api("/v1/campamento/tasks/by-commission/" + taskFilterComm.value);
          storeData("tasks", [...Object.values(store.tasks||{}), ...(list||[])]);
          $("tasksByCommissionOutput").innerHTML = renderTasksTable(list, false);
        } catch (err) { $("tasksByCommissionOutput").innerHTML = `<p style="color:var(--err)">${err.message}</p>`; }
      });
    }

    // ── CALENDARIO ──
    const calPrevBtn = $("calPrevBtn");
    if (calPrevBtn) calPrevBtn.addEventListener("click", () => {
      calState.month--;
      if (calState.month < 0) { calState.month = 11; calState.year--; }
      renderCalendar();
    });
    const calNextBtn = $("calNextBtn");
    if (calNextBtn) calNextBtn.addEventListener("click", () => {
      calState.month++;
      if (calState.month > 11) { calState.month = 0; calState.year++; }
      renderCalendar();
    });
    const calTodayBtn = $("calTodayBtn");
    if (calTodayBtn) calTodayBtn.addEventListener("click", () => {
      const n = new Date();
      calState.year = n.getFullYear();
      calState.month = n.getMonth();
      renderCalendar();
    });
    const refreshCalendarBtn = $("refreshCalendarBtn");
    if (refreshCalendarBtn) refreshCalendarBtn.addEventListener("click", () => {
      // Forzar recarga de tareas y re-renderizar
      delete store.tasks;
      loadCalendar().catch(err => showToast(err.message, "error", "Error al actualizar"));
    });
    const calFilter = $("calCommissionFilter");
    if (calFilter) calFilter.addEventListener("change", () => {
      calState.commissionFilter = calFilter.value;
      renderCalendar();
    });

    await loadCatalogs();

    // ── NOTAS ──
    const saveNoteBtn = $("saveNoteBtn");
    if (saveNoteBtn) {
      // Selector de color
      let selectedNoteColor = "#fef08a";
      document.querySelectorAll(".color-swatch").forEach(btn => {
        btn.addEventListener("click", () => {
          document.querySelectorAll(".color-swatch").forEach(b => b.classList.remove("selected"));
          btn.classList.add("selected");
          selectedNoteColor = btn.dataset.color;
        });
      });

      saveNoteBtn.addEventListener("click", async () => {
        const title = $("noteTitle")?.value?.trim();
        const content = $("noteContent")?.value || "";
        const meetingDate = $("noteMeetingDate")?.value;
        if (!title) { setStatus("noteStatus", "El título es obligatorio", false); return; }
        if (!meetingDate) { setStatus("noteStatus", "Selecciona una fecha de reunión", false); return; }
        try {
          setStatus("noteStatus", "Guardando…", true);
          await api("/v1/campamento/notes", {
            method:"POST",
            body:JSON.stringify({ title, content, meetingDate, color:selectedNoteColor })
          });
          setStatus("noteStatus", "Nota guardada correctamente", true);
          if ($("noteTitle")) $("noteTitle").value = "";
          if ($("noteContent")) $("noteContent").value = "";
          if ($("noteMeetingDate")) $("noteMeetingDate").value = "";
          await loadNotes();
        } catch (err) { setStatus("noteStatus", err.message, false); }
      });
    }

    const loadNotesBtn = $("loadNotesBtn");
    if (loadNotesBtn) loadNotesBtn.addEventListener("click", () => loadNotes());

    // ── REUNIONES / ASISTENCIA ──
    const saveMeetingBtn = $("saveMeetingBtn");
    if (saveMeetingBtn) {
      saveMeetingBtn.addEventListener("click", async () => {
        const title = $("meetingTitle")?.value?.trim();
        const date  = $("meetingDate")?.value;
        if (!title) { setStatus("meetingFormStatus", "El título es obligatorio", false); return; }
        if (!date)  { setStatus("meetingFormStatus", "La fecha es obligatoria", false); return; }
        try {
          setStatus("meetingFormStatus", "Guardando…", true);
          const created = await api("/v1/campamento/meetings", { method:"POST", body: JSON.stringify({
            title, meetingDate: date,
            location: $("meetingLocation")?.value?.trim() || null,
            agenda:   $("meetingAgenda")?.value?.trim()   || null,
            status:   $("meetingStatus")?.value || "PROGRAMADA"
          })});
          const count = created?.attendees?.length || 0;
          setStatus("meetingFormStatus", `Reunión creada con ${count} asistente${count!==1?"s":""} precargado${count!==1?"s":""}`, true);
          ["meetingTitle","meetingLocation","meetingAgenda"].forEach(id => { const e=$(id); if(e) e.value=""; });
          if ($("meetingStatus")) $("meetingStatus").value = "PROGRAMADA";
          await loadMeetings();
        } catch(err) { setStatus("meetingFormStatus", err.message, false); }
      });
    }
    const loadMeetingsBtn = $("loadMeetingsBtn");
    if (loadMeetingsBtn) loadMeetingsBtn.addEventListener("click", () => loadMeetings());

    // Filtro y orden de reuniones (reactivo, sin llamada al API de nuevo)
    const meetingFilterStatus = $("meetingFilterStatus");
    if (meetingFilterStatus) meetingFilterStatus.addEventListener("change", renderFilteredMeetings);
    const meetingSortOrder = $("meetingSortOrder");
    if (meetingSortOrder) meetingSortOrder.addEventListener("change", renderFilteredMeetings);

    // Lista predefinida
    const addDefBtn = $("addDefAttendeeBtn");
    if (addDefBtn) addDefBtn.addEventListener("click", () => addDefaultAttendee());

    const saveDefBtn = $("saveDefaultAttendeesBtn");
    if (saveDefBtn) saveDefBtn.addEventListener("click", () => saveDefaultAttendees());

    // ── BRIEFING: botón flotante de tareas ──
    const briefingBtn = $("briefingBtn");
    const briefingPanel = $("briefingPanel");
    if (briefingBtn && briefingPanel) {
      briefingBtn.addEventListener("click", () => {
        briefingPanel.classList.toggle("open");
        if (briefingPanel.classList.contains("open")) renderBriefing();
      });
    }

    // Auto-mostrar el briefing SIEMPRE al cargar (cada login abre la página de nuevo)
    setTimeout(async () => {
      await ensureTasksForBriefing();
      renderBriefing();
      if (briefingPanel) briefingPanel.classList.add("open");
    }, 1200);
  }

  /* ─── NOTAS: carga y render ─── */
  const NOTE_COLORS_NAMES = {
    "#fef08a":"Amarillo", "#86efac":"Verde", "#93c5fd":"Azul",
    "#f9a8d4":"Rosa", "#c4b5fd":"Lavanda", "#fed7aa":"Naranja"
  };

  async function loadNotes() {
    try {
      const notes = await api("/v1/campamento/notes");
      const out = $("notesOutput");
      if (!out) return;
      out.innerHTML = renderNotes(notes);
    } catch (err) {
      const out = $("notesOutput");
      if (out) out.innerHTML = `<p style="color:var(--err)">${esc(err.message)}</p>`;
    }
  }

  function renderNotes(notes) {
    if (!notes || !notes.length) {
      return `<div class="notes-empty">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color:#cbd5e1;margin-bottom:8px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        <div>No hay notas aún. ¡Agrega la primera!</div>
      </div>`;
    }

    // Agrupar por fecha de reunión
    const groups = {};
    notes.forEach(n => {
      const key = n.meetingDate || "Sin fecha";
      if (!groups[key]) groups[key] = [];
      groups[key].push(n);
    });

    return Object.entries(groups)
      .sort(([a],[b]) => a.localeCompare(b))
      .map(([dateKey, noteList]) => {
        const dateLabel = dateKey === "Sin fecha" ? "Sin fecha asignada" : formatMeetingDate(dateKey);
        const cards = noteList.map(n => renderStickyNote(n)).join("");
        return `<div class="notes-meeting-section">
          <div class="notes-meeting-header">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
            Reunión: ${esc(dateLabel)}
            <span style="font-weight:400;color:var(--muted);margin-left:4px">(${noteList.length} nota${noteList.length!==1?"s":""})</span>
          </div>
          <div class="notes-grid">${cards}</div>
        </div>`;
      }).join("");
  }

  function renderStickyNote(n) {
    const bg = esc(n.color || "#fef08a");
    const author = esc(n.createdBy || "—");
    const updated = n.updatedBy && n.updatedBy !== n.createdBy
      ? `<span title="Modificado por ${esc(n.updatedBy)}"> · ${esc(n.updatedBy)}</span>` : "";
    const editBtn = `<button class="sticky-note-btn" onclick="window.editNote('${esc(n.noteId)}')" title="Editar">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>Editar</button>`;
    const delBtn = `<button class="sticky-note-btn del" onclick="window.deleteNote('${esc(n.noteId)}','${esc(n.title)}')" title="Eliminar">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>Borrar</button>`;
    return `<div class="sticky-note" style="background:${bg}" data-note-id="${esc(n.noteId)}">
      <div class="sticky-note-title">${esc(n.title)}</div>
      ${n.content ? `<div class="sticky-note-content">${esc(n.content)}</div>` : ""}
      <div class="sticky-note-footer">
        <span class="sticky-note-author">${author}${updated}</span>
        <div class="sticky-note-actions">${editBtn}${delBtn}</div>
      </div>
    </div>`;
  }

  function formatMeetingDate(dateStr) {
    try {
      const d = new Date(dateStr + "T12:00:00");
      return d.toLocaleDateString("es-SV", { weekday:"long", year:"numeric", month:"long", day:"numeric" });
    } catch(_) { return dateStr; }
  }

  /* Editar nota en modal */
  window.editNote = async function(noteId) {
    const allNotes = await api("/v1/campamento/notes").catch(() => []);
    const n = (allNotes || []).find(x => x.noteId === noteId);
    if (!n) { showToast("Nota no encontrada", "error"); return; }
    const colorSwatches = ["#fef08a","#86efac","#93c5fd","#f9a8d4","#c4b5fd","#fed7aa"]
      .map(c => `<button type="button" class="color-swatch${c===n.color?" selected":""}" data-color="${c}" style="background:${c};width:24px;height:24px;border-radius:50%;border:2.5px solid ${c===n.color?"var(--navy)":"transparent"};cursor:pointer;flex-shrink:0"></button>`)
      .join("");
    const bodyHtml = `<div class="form-group"><label class="form-label">Título</label><input class="form-control" id="en_title" value="${esc(n.title)}" /></div>
      <div class="form-group"><label class="form-label">Contenido</label><textarea class="form-control" id="en_content" rows="4" style="min-height:80px">${esc(n.content||"")}</textarea></div>
      <div class="form-grid">
        <div class="form-group"><label class="form-label">Fecha de reunión</label><input class="form-control" type="date" id="en_date" value="${esc(n.meetingDate||"")}" /></div>
        <div class="form-group"><label class="form-label">Color</label><div style="display:flex;gap:6px;align-items:center;margin-top:6px">${colorSwatches}</div></div>
      </div>`;
    openModal("Editar nota", bodyHtml, async () => {
      // Obtener color seleccionado
      let selColor = n.color || "#fef08a";
      document.querySelectorAll(".modal-body .color-swatch").forEach(b => {
        b.addEventListener("click", () => {
          document.querySelectorAll(".modal-body .color-swatch").forEach(x => { x.style.borderColor="transparent"; x.classList.remove("selected"); });
          b.style.borderColor = "var(--navy)"; b.classList.add("selected");
          selColor = b.dataset.color;
        });
        if (b.classList.contains("selected")) selColor = b.dataset.color;
      });
      const title = $("en_title")?.value?.trim();
      const content = $("en_content")?.value || "";
      const meetingDate = $("en_date")?.value;
      if (!title) throw new Error("El título es obligatorio");
      if (!meetingDate) throw new Error("La fecha de reunión es obligatoria");
      await api(`/v1/campamento/notes/${noteId}`, {
        method:"PUT",
        body:JSON.stringify({ title, content, meetingDate, color:selColor })
      });
      await loadNotes();
      return "Nota actualizada";
    });
  };

  window.deleteNote = async function(noteId, title) {
    const ok = await showConfirm(`¿Eliminar la nota "${title}"?`, "Eliminar nota", "danger");
    if (!ok) return;
    try {
      await api(`/v1/campamento/notes/${noteId}`, { method:"DELETE" });
      showToast("Nota eliminada", "success");
      await loadNotes();
    } catch(err) { showToast(err.message, "error"); }
  };

  /* ─── TASK BRIEFING ─── */
  async function ensureTasksForBriefing() {
    // Siempre carga fresco desde la API para garantizar datos actuales
    try {
      const tasks = await api("/v1/campamento/tasks");
      storeData("tasks", tasks || []);
    } catch(_) { /* silencioso — el briefing mostrará vacío */ }
  }

  function renderBriefing() {
    const body = $("briefingBody");
    if (!body) return;

    const today = new Date(); today.setHours(0,0,0,0);
    const weekEnd   = new Date(today); weekEnd.setDate(today.getDate() + (6 - today.getDay()) + 1);
    const nextWeekEnd = new Date(weekEnd); nextWeekEnd.setDate(weekEnd.getDate() + 7);

    const activeTasks = Object.values(store.tasks || {}).filter(t =>
      t.status === "PENDIENTE" || t.status === "EN_PROGRESO"
    );

    const overdue   = activeTasks.filter(t => t.dueDate && new Date(t.dueDate) < today);
    const thisWeek  = activeTasks.filter(t => {
      if (!t.dueDate) return false;
      const d = new Date(t.dueDate);
      return d >= today && d < weekEnd;
    });
    const nextWeek  = activeTasks.filter(t => {
      if (!t.dueDate) return false;
      const d = new Date(t.dueDate);
      return d >= weekEnd && d < nextWeekEnd;
    });

    const urgentCount = overdue.length + thisWeek.length;
    const badge = $("briefingBadge");
    if (badge) {
      badge.textContent = urgentCount;
      badge.classList.toggle("visible", urgentCount > 0);
    }

    function taskItem(t, dotClass) {
      const comm = t.commissionId ? getData("commissions", t.commissionId) : null;
      const commName = comm ? comm.name : "";
      const dueTxt = t.dueDate ? `Vence: ${fecha(t.dueDate)}` : "";
      return `<div class="briefing-item" onclick="window.showPanel&&window.showPanel('tasks')" title="Ir a Tareas">
        <div class="briefing-item-dot ${dotClass}"></div>
        <div>
          <div class="briefing-item-title">${esc(t.title)}</div>
          <div class="briefing-item-meta">${[commName, dueTxt, lbl(t.status)].filter(Boolean).join(" · ")}</div>
        </div>
      </div>`;
    }

    function section(title, items, colorClass, icon) {
      if (!items.length) return `<div class="briefing-section"><div class="briefing-section-title ${colorClass}">${icon} ${title}</div><p class="briefing-empty">Sin tareas</p></div>`;
      const limited = items.slice(0, 5);
      const more = items.length > 5 ? `<p style="font-size:11px;color:var(--muted);padding:2px 8px 4px">+${items.length-5} más…</p>` : "";
      return `<div class="briefing-section">
        <div class="briefing-section-title ${colorClass}">${icon} ${title} <span style="background:rgba(0,0,0,.1);padding:1px 6px;border-radius:9px;font-size:10px">${items.length}</span></div>
        ${limited.map(t => taskItem(t, colorClass === "red" ? "red" : colorClass === "gold" ? "gold" : "blue")).join("")}${more}
      </div>`;
    }

    const allGood = !overdue.length && !thisWeek.length && !nextWeek.length;
    body.innerHTML = allGood
      ? `<div style="padding:20px 16px;text-align:center">
           <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2" style="margin-bottom:8px"><circle cx="12" cy="12" r="10"/><polyline points="9 12 11.5 14.5 15 10"/></svg>
           <div style="color:var(--ok);font-weight:700;font-size:13px">¡Todo al día!</div>
           <div style="color:var(--muted);font-size:12px;margin-top:4px">No hay tareas urgentes</div>
         </div>`
      : section("Vencidas", overdue, "red", "⚠️") +
        section("Esta semana", thisWeek, "gold", "📅") +
        section("Próxima semana", nextWeek, "blue", "🗓️");
  }

  /* ════════════════════════════════════════
     REUNIONES Y ASISTENCIA
     ════════════════════════════════════════ */

  // Cache de la lista predefinida
  let _defaultAttendees = [];

  /* ── Gestión de lista predefinida ── */
  async function loadDefaultAttendeesPanel() {
    try {
      _defaultAttendees = await api("/v1/campamento/meetings/templates/default-attendees") || [];
    } catch(_) { _defaultAttendees = []; }
    renderDefaultAttendeesTable();
  }

  function renderDefaultAttendeesTable() {
    const tbl = $("defaultAttendeesTable");
    const countEl = $("defaultAttCount");
    if (!tbl) return;
    const count = _defaultAttendees.length;
    if (countEl) { countEl.textContent = `${count} persona${count!==1?"s":""}`; countEl.style.display = count>0 ? "inline-flex":"none"; }
    if (!count) {
      tbl.innerHTML = `<p style="color:var(--muted);font-size:13px;font-style:italic">No hay asistentes predefinidos aún. Agrégalos arriba.</p>`;
      return;
    }
    tbl.innerHTML = `<div class="table-wrap"><table class="data-table">
      <thead><tr><th>#</th><th>Nombre</th><th>Comisión / Rol</th><th style="width:50px"></th></tr></thead>
      <tbody>${_defaultAttendees.map((a,i) => `<tr>
        <td style="color:var(--muted);font-size:12px">${i+1}</td>
        <td><strong>${esc(a.name||"")}</strong></td>
        <td style="color:var(--muted);font-size:12px">${esc(a.commissionOrRole||"—")}</td>
        <td><button class="btn btn-danger btn-sm" onclick="window._removeDefaultAttendee(${i})" title="Quitar de la lista">${IC.trash}</button></td>
      </tr>`).join("")}</tbody>
    </table></div>`;
  }

  function addDefaultAttendee() {
    const name = $("newDefName")?.value?.trim();
    if (!name) { setStatus("defaultAttendeesStatus", "El nombre es obligatorio", false); return; }
    const comm = $("newDefComm")?.value?.trim() || null;
    _defaultAttendees.push({ name, commissionOrRole: comm, present: null, notes: null });
    renderDefaultAttendeesTable();
    if ($("newDefName")) $("newDefName").value = "";
    if ($("newDefComm")) $("newDefComm").value = "";
    setStatus("defaultAttendeesStatus", `"${name}" agregado. Recuerda guardar la lista.`, true);
  }

  window._removeDefaultAttendee = function(i) {
    _defaultAttendees.splice(i, 1);
    renderDefaultAttendeesTable();
    setStatus("defaultAttendeesStatus", "Eliminado. Recuerda guardar la lista.", true);
  };

  async function saveDefaultAttendees() {
    try {
      setStatus("defaultAttendeesStatus", "Guardando…", true);
      _defaultAttendees = await api("/v1/campamento/meetings/templates/default-attendees", {
        method:"PUT", body: JSON.stringify(_defaultAttendees)
      }) || [];
      renderDefaultAttendeesTable();
      showToast(`Lista predefinida guardada con ${_defaultAttendees.length} persona(s)`, "success");
      setStatus("defaultAttendeesStatus", "Lista guardada correctamente", true);
    } catch(err) { setStatus("defaultAttendeesStatus", err.message, false); }
  }

  async function loadMeetings() {
    try {
      const meetings = await api("/v1/campamento/meetings");
      window._allMeetings = meetings || [];
      renderFilteredMeetings();
    } catch(err) {
      const out = $("meetingsOutput");
      if (out) out.innerHTML = `<p style="color:var(--err)">${esc(err.message)}</p>`;
    }
  }

  function renderFilteredMeetings() {
    const out = $("meetingsOutput");
    if (!out) return;
    let list = (window._allMeetings || []).slice();
    // Filtrar por estado
    const statusFilter = $("meetingFilterStatus")?.value;
    if (statusFilter) list = list.filter(m => m.status === statusFilter);
    // Ordenar por fecha
    const sortOrder = $("meetingSortOrder")?.value || "desc";
    list.sort((a, b) => {
      const da = a.meetingDate || "";
      const db = b.meetingDate || "";
      return sortOrder === "asc" ? da.localeCompare(db) : db.localeCompare(da);
    });
    out.innerHTML = renderMeetingCards(list);
  }

  function renderMeetingCards(meetings) {
    if (!meetings.length) {
      return `<div style="text-align:center;padding:40px 20px;color:var(--muted);font-style:italic">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="color:#cbd5e1;margin-bottom:8px"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        <div>No hay reuniones registradas. ¡Crea la primera!</div>
      </div>`;
    }
    return `<div class="meeting-cards">${meetings.map(m => renderMeetingCard(m)).join("")}</div>`;
  }

  function renderMeetingCard(m) {
    const attendees  = m.attendees || [];
    const total      = attendees.length;
    const present    = attendees.filter(a => a.present === true).length;
    const pct        = total > 0 ? Math.round((present / total) * 100) : 0;
    const statusBadgeClass = { PROGRAMADA:"badge-programada", REALIZADA:"badge-realizada", CANCELADA:"badge-cancelada" }[m.status] || "badge-activo";
    const statusLabel = { PROGRAMADA:"Programada", REALIZADA:"Realizada", CANCELADA:"Cancelada" }[m.status] || m.status;
    const dateLabel = m.meetingDate ? formatMeetingDate(m.meetingDate) : "Sin fecha";

    const progressBar = total > 0 ? `
      <div class="meeting-progress">
        <div class="meeting-progress-label">
          <span>${present} presentes de ${total}</span>
          <span style="font-weight:700;color:${pct>=80?"var(--ok)":pct>=50?"var(--gold)":"var(--err)"}">${pct}%</span>
        </div>
        <div class="meeting-progress-bar">
          <div class="meeting-progress-fill" style="width:${pct}%;background:${pct>=80?"var(--ok)":pct>=50?"var(--gold)":"var(--err)"}"></div>
        </div>
      </div>` : `<p style="font-size:12px;color:var(--muted);margin:6px 0">Sin asistentes registrados aún</p>`;

    return `<div class="meeting-card">
      <div class="meeting-card-top status-${m.status||"PROGRAMADA"}">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px">
          <div class="meeting-card-title">${esc(m.title)}</div>
          <span class="badge ${statusBadgeClass}" style="flex-shrink:0">${statusLabel}</span>
        </div>
        <div class="meeting-card-meta">
          <span style="display:flex;align-items:center;gap:4px">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="16" y1="2" x2="16" y2="6"/></svg>
            ${esc(dateLabel)}
          </span>
          ${m.location ? `<span style="display:flex;align-items:center;gap:4px"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>${esc(m.location)}</span>` : ""}
        </div>
        ${m.agenda ? `<div style="font-size:11px;color:#64748b;line-height:1.5;margin-bottom:6px">${esc(m.agenda)}</div>` : ""}
        ${progressBar}
      </div>
      <div class="meeting-card-footer">
        <button class="btn btn-primary btn-sm" onclick="window.openAttendanceModal('${esc(m.meetingId)}')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></svg>
          Tomar asistencia
        </button>
        <button class="btn btn-secondary btn-sm" onclick="window.editMeeting('${esc(m.meetingId)}')">
          ${IC.edit} Editar
        </button>
        <button class="btn btn-danger btn-sm" onclick="window.deleteMeeting('${esc(m.meetingId)}','${esc(m.title)}')">
          ${IC.trash}
        </button>
      </div>
    </div>`;
  }

  /* ── Modal de asistencia ── */
  window.openAttendanceModal = async function(meetingId) {
    let meeting;
    try {
      meeting = await api(`/v1/campamento/meetings/${meetingId}`);
    } catch(err) { showToast(err.message, "error"); return; }

    // Guardamos los datos del meeting en el modal para el guardado
    const renderAttendanceBody = (attendees) => {
      const rows = (attendees || []).map((a, i) => `
        <tr id="att-row-${i}">
          <td><input class="form-control" id="att-name-${i}" value="${esc(a.name||"")}" placeholder="Nombre completo" style="min-width:130px"/></td>
          <td><input class="form-control" id="att-comm-${i}" value="${esc(a.commissionOrRole||"")}" placeholder="Comisión / Rol" style="min-width:110px"/></td>
          <td>
            <div class="present-toggle">
              <button type="button" class="present-btn${a.present===true?" yes":""}" id="att-yes-${i}" onclick="window._setPresent(${i},true)">✓ Sí</button>
              <button type="button" class="present-btn${a.present===false?" no":""}" id="att-no-${i}"  onclick="window._setPresent(${i},false)">✗ No</button>
            </div>
          </td>
          <td><input class="form-control" id="att-notes-${i}" value="${esc(a.notes||"")}" placeholder="Observación" style="min-width:100px"/></td>
          <td><button type="button" class="btn btn-danger btn-sm" onclick="window._removeAttendeeRow(${i})" title="Quitar">${IC.trash}</button></td>
        </tr>`).join("");

      return `
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:12px">
          <div>
            <div style="font-size:13px;font-weight:600;color:var(--navy)">${esc(meeting.title)}</div>
            <div style="font-size:12px;color:var(--muted)">${meeting.meetingDate ? formatMeetingDate(meeting.meetingDate) : ""}${meeting.location ? " · " + esc(meeting.location) : ""}</div>
          </div>
          ${_defaultAttendees.length > 0 ? `<button type="button" class="btn btn-secondary btn-sm" onclick="window._reloadDefaultAttendees()" title="Reponer la lista predefinida (borra los presentes/ausentes actuales)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            Recargar lista predefinida
          </button>` : ""}
        </div>
        <div style="overflow-x:auto">
          <table class="attendance-table" id="attendanceTable">
            <thead><tr><th>Nombre</th><th>Comisión / Rol</th><th style="white-space:nowrap">Asistencia</th><th>Observaciones</th><th></th></tr></thead>
            <tbody id="attendanceTbody">${rows}</tbody>
          </table>
        </div>
        <div class="attendance-add-row">
          <div class="form-group" style="margin:0"><label class="form-label">Nombre</label><input class="form-control" id="newAttName" placeholder="Nombre del asistente"/></div>
          <div class="form-group" style="margin:0"><label class="form-label">Comisión / Rol</label><input class="form-control" id="newAttComm" placeholder="Opcional"/></div>
          <button type="button" class="btn btn-secondary" style="margin-bottom:0" onclick="window._addAttendeeRow()">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
            Agregar
          </button>
        </div>
        <div id="attendanceStatsBox" class="attendance-stats"></div>`;
    };

    const initialAttendees = meeting.attendees ? [...meeting.attendees] : [];
    let workingAttendees = initialAttendees.map(a => ({...a}));

    openModal(
      `Asistencia — ${meeting.title}`,
      renderAttendanceBody(workingAttendees),
      async () => {
        // Recolectar datos de la tabla
        const tbody = $("attendanceTbody");
        if (!tbody) return "Guardado";
        const savedList = [];
        tbody.querySelectorAll("tr[id^='att-row-']").forEach(row => {
          const i = row.id.replace("att-row-","");
          const nameEl  = document.getElementById(`att-name-${i}`);
          const commEl  = document.getElementById(`att-comm-${i}`);
          const notesEl = document.getElementById(`att-notes-${i}`);
          const yesBtn  = document.getElementById(`att-yes-${i}`);
          const noBtn   = document.getElementById(`att-no-${i}`);
          if (!nameEl || !nameEl.value.trim()) return; // omitir filas vacías
          let present = null;
          if (yesBtn && yesBtn.classList.contains("yes")) present = true;
          else if (noBtn && noBtn.classList.contains("no")) present = false;
          savedList.push({
            name: nameEl.value.trim(),
            commissionOrRole: commEl?.value?.trim() || null,
            present,
            notes: notesEl?.value?.trim() || null
          });
        });
        await api(`/v1/campamento/meetings/${meetingId}/attendance`, {
          method:"PUT",
          body: JSON.stringify({ attendees: savedList })
        });
        await loadMeetings();
        return `Asistencia guardada (${savedList.filter(a=>a.present).length}/${savedList.length} presentes)`;
      },
      "Guardar asistencia"
    );

    // Actualizar estadísticas en tiempo real
    window._updateAttStats = function() {
      const box = $("attendanceStatsBox"); if (!box) return;
      const tbody = $("attendanceTbody"); if (!tbody) return;
      let total=0, present=0, absent=0;
      tbody.querySelectorAll("tr[id^='att-row-']").forEach(row => {
        const i = row.id.replace("att-row-","");
        const nameEl = document.getElementById(`att-name-${i}`);
        if (!nameEl || !nameEl.value.trim()) return;
        total++;
        const yesBtn = document.getElementById(`att-yes-${i}`);
        const noBtn  = document.getElementById(`att-no-${i}`);
        if (yesBtn?.classList.contains("yes")) present++;
        else if (noBtn?.classList.contains("no")) absent++;
      });
      const pct = total > 0 ? Math.round((present/total)*100) : 0;
      box.innerHTML = `
        <div class="att-stat total"><div class="att-stat-value">${total}</div><div class="att-stat-label">Total</div></div>
        <div class="att-stat present"><div class="att-stat-value">${present}</div><div class="att-stat-label">Presentes</div></div>
        <div class="att-stat absent"><div class="att-stat-value">${absent}</div><div class="att-stat-label">Ausentes</div></div>
        <div style="flex:1">
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-bottom:4px"><span>Asistencia</span><strong style="color:${pct>=80?"var(--ok)":pct>=50?"var(--gold)":"var(--err)"}">${pct}%</strong></div>
          <div class="meeting-progress-bar" style="height:8px"><div class="meeting-progress-fill" style="width:${pct}%;background:${pct>=80?"var(--ok)":pct>=50?"var(--gold)":"var(--err)"}"></div></div>
        </div>`;
    };
    window._updateAttStats();
  };

  // Helpers para el modal de asistencia
  window._setPresent = function(i, val) {
    const yesBtn = document.getElementById(`att-yes-${i}`);
    const noBtn  = document.getElementById(`att-no-${i}`);
    if (!yesBtn || !noBtn) return;
    yesBtn.classList.toggle("yes", val === true);
    noBtn.classList.toggle("no", val === false);
    window._updateAttStats && window._updateAttStats();
  };

  /** Recarga la lista predefinida en el modal (borra presentes actuales) */
  window._reloadDefaultAttendees = function() {
    if (!_defaultAttendees.length) { showToast("No hay lista predefinida guardada", "warn"); return; }
    const tbody = $("attendanceTbody");
    if (!tbody) return;
    // Reconstruir filas con la lista predefinida, sin marcar asistencia
    tbody.innerHTML = _defaultAttendees.map((a, i) => `
      <tr id="att-row-${i}">
        <td><input class="form-control" id="att-name-${i}" value="${esc(a.name||"")}" style="min-width:130px"/></td>
        <td><input class="form-control" id="att-comm-${i}" value="${esc(a.commissionOrRole||"")}" placeholder="Comisión / Rol" style="min-width:110px"/></td>
        <td>
          <div class="present-toggle">
            <button type="button" class="present-btn" id="att-yes-${i}" onclick="window._setPresent(${i},true)">✓ Sí</button>
            <button type="button" class="present-btn" id="att-no-${i}"  onclick="window._setPresent(${i},false)">✗ No</button>
          </div>
        </td>
        <td><input class="form-control" id="att-notes-${i}" placeholder="Observación" style="min-width:100px"/></td>
        <td><button type="button" class="btn btn-danger btn-sm" onclick="window._removeAttendeeRow(${i})">${IC.trash}</button></td>
      </tr>`).join("");
    window._updateAttStats && window._updateAttStats();
    showToast(`Lista de ${_defaultAttendees.length} personas recargada. Ahora marca la asistencia.`, "info", "Lista recargada", 3000);
  };

  window._addAttendeeRow = function() {
    const name = $("newAttName")?.value?.trim();
    if (!name) { showToast("Escribe el nombre del asistente", "warn"); return; }
    const comm  = $("newAttComm")?.value?.trim() || "";
    const tbody = $("attendanceTbody");
    if (!tbody) return;
    const i = tbody.querySelectorAll("tr[id^='att-row-']").length;
    const row = document.createElement("tr");
    row.id = `att-row-${i}`;
    row.innerHTML = `
      <td><input class="form-control" id="att-name-${i}" value="${esc(name)}" style="min-width:120px"/></td>
      <td><input class="form-control" id="att-comm-${i}" value="${esc(comm)}" placeholder="Comisión / Rol" style="min-width:100px"/></td>
      <td>
        <div class="present-toggle">
          <button type="button" class="present-btn" id="att-yes-${i}" onclick="window._setPresent(${i},true)">✓ Sí</button>
          <button type="button" class="present-btn" id="att-no-${i}"  onclick="window._setPresent(${i},false)">✗ No</button>
        </div>
      </td>
      <td><input class="form-control" id="att-notes-${i}" placeholder="Observación" style="min-width:100px"/></td>
      <td><button type="button" class="btn btn-danger btn-sm" onclick="window._removeAttendeeRow(${i})">${IC.trash}</button></td>`;
    tbody.appendChild(row);
    if ($("newAttName")) $("newAttName").value = "";
    if ($("newAttComm")) $("newAttComm").value = "";
    window._updateAttStats && window._updateAttStats();
    showToast(`"${name}" agregado`, "success", "Asistente agregado", 2000);
  };

  window._removeAttendeeRow = function(i) {
    const row = document.getElementById(`att-row-${i}`);
    if (row) { row.remove(); window._updateAttStats && window._updateAttStats(); }
  };

  /* ── Editar reunión (modal) ── */
  window.editMeeting = async function(meetingId) {
    let m;
    try { m = await api(`/v1/campamento/meetings/${meetingId}`); }
    catch(err) { showToast(err.message,"error"); return; }
    const statusOpts = ["PROGRAMADA","REALIZADA","CANCELADA"].map(s =>
      `<option value="${s}"${m.status===s?" selected":""}>${{PROGRAMADA:"Programada",REALIZADA:"Realizada",CANCELADA:"Cancelada"}[s]}</option>`).join("");
    const bodyHtml = `<div class="form-grid">
      <div class="form-group span2"><label class="form-label">Título</label><input class="form-control" id="em_title" value="${esc(m.title)}"/></div>
      <div class="form-group"><label class="form-label">Fecha</label><input class="form-control" type="date" id="em_date" value="${esc(m.meetingDate||"")}"/></div>
      <div class="form-group"><label class="form-label">Estado</label><select class="form-control" id="em_status">${statusOpts}</select></div>
      <div class="form-group span2"><label class="form-label">Lugar</label><input class="form-control" id="em_location" value="${esc(m.location||"")}"/></div>
      <div class="form-group span2"><label class="form-label">Agenda</label><textarea class="form-control" id="em_agenda" rows="3">${esc(m.agenda||"")}</textarea></div>
    </div>`;
    openModal("Editar reunión", bodyHtml, async () => {
      const title = $("em_title")?.value?.trim();
      const date  = $("em_date")?.value;
      if (!title) throw new Error("El título es obligatorio");
      if (!date)  throw new Error("La fecha es obligatoria");
      await api(`/v1/campamento/meetings/${meetingId}`, { method:"PUT", body: JSON.stringify({
        title, meetingDate: date,
        location: $("em_location")?.value?.trim() || null,
        agenda:   $("em_agenda")?.value?.trim()   || null,
        status:   $("em_status")?.value || "PROGRAMADA",
        attendees: m.attendees || []
      })});
      await loadMeetings();
      return "Reunión actualizada";
    });
  };

  window.deleteMeeting = async function(meetingId, title) {
    const ok = await showConfirm(`¿Eliminar la reunión "${title}"?\nSe perderán todos los registros de asistencia.`, "Eliminar reunión", "danger");
    if (!ok) return;
    try {
      await api(`/v1/campamento/meetings/${meetingId}`, { method:"DELETE" });
      showToast("Reunión eliminada", "success");
      await loadMeetings();
    } catch(err) { showToast(err.message, "error"); }
  };

  init().catch(err => showToast(err.message, "error", "Error de inicialización"));
})();

