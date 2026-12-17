(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function baseUrl() {
    return window.location.href.replace(/\/campamento-[^/?#]*\.html.*$/, "");
  }

  function setStatus(message, ok) {
    const el = $("submitStatus");
    if (!el) return;
    el.textContent = message;
    el.className = "status-bar " + (ok ? "ok" : "err");
  }

  const LABELS = {
    ANTORCHA_ENCENDIDA:"Antorcha Encendida", EBEN_EZER:"Eben Ezer", ENTRE_AMIGOS:"Entre Amigos",
    FUENTE_DE_LUZ:"Fuente de Luz", GETSEMANI_SANTA_ROSA:"Getsemaní Santa Rosa",
    IGLESIA_DE_DIOS:"Iglesia de Dios", IGLESIA_ELIM:"Iglesia Elim", ESMIRNA:"Esmirna",
    GENEZARETH:"Genezareth", OTRO:"Otra",
    REDES_SOCIALES:"Redes sociales", IGLESIA:"Por la iglesia", INVITACION_AMIGO:"Invitación de amigo",
    MASCULINO:"Masculino", FEMENINO:"Femenino",
    PENDIENTE:"Pendiente de confirmación", CONFIRMADO:"Confirmado", CANCELADO:"Cancelado"
  };
  function lbl(v) { return LABELS[v] || v || ""; }

  async function loadCatalogs() {
    const data = await fetch(baseUrl() + "/v1/campamento/catalogs").then(r => r.json());
    fill("gender",          data.genders          || [], false);
    fill("church",          data.churches         || [], false);
    fill("discoverySource", data.discoverySources || [], false);
    fill("tShirtSize",      data.tshirtSizes      || [], true);
  }

  function fill(id, items, raw) {
    const el = $(id);
    if (!el) return;
    const placeholder = el.querySelector('option[value=""]');
    el.innerHTML = (placeholder ? `<option value="">${placeholder.textContent}</option>` : "") +
      items.map(v => `<option value="${v}">${raw ? v : lbl(v)}</option>`).join("");
  }

  function showSuccess(data) {
    const statusMap = { PENDIENTE:"Pendiente de confirmación", CONFIRMADO:"Confirmado", CANCELADO:"Cancelado" };
    const detailEl = $("successDetail");
    if (detailEl) {
      detailEl.innerHTML = `
        <div class="sd-row"><span>Nombre registrado:</span><span><strong>${data.fullName || "—"}</strong></span></div>
        <div class="sd-row"><span>Llevará tienda de acampar:</span><span>${data.bringsTent ? "Sí" : "No"}</span></div>
        <div class="sd-row"><span>Estado de inscripción:</span><span>${statusMap[data.status] || data.status || "—"}</span></div>
        <div class="sd-row"><span>Fecha de registro:</span><span>${data.registrationDate || new Date().toISOString().split("T")[0]}</span></div>
        <div class="sd-row"><span>ID de referencia:</span><span style="font-size:11px;color:#64748b">${data.registrationId || "—"}</span></div>`;
    }
    const formCard = $("formCard");
    if (formCard) formCard.style.display = "none";
    const successCard = $("successCard");
    if (successCard) successCard.classList.add("visible");
  }

  $("submitBtn").addEventListener("click", async () => {
    const btn = $("submitBtn");
    btn.disabled = true;
    setStatus("Enviando inscripción…", true);
    try {
      const tShirtSizeVal = $("tShirtSize").value;
      if (!tShirtSizeVal) {
        setStatus("La talla de camisa es obligatoria.", false);
        btn.disabled = false;
        return;
      }
      const body = {
        fullName:               $("fullName").value,
        age:                    Number($("age").value),
        email:                  $("email").value || null,
        gender:                 $("gender").value,
        phone:                  $("phone").value,
        address:                $("address").value,
        church:                 $("church").value,
        otherChurchName:        $("otherChurchName").value || null,
        discoverySource:        $("discoverySource").value,
        otherDiscoverySource:   $("otherDiscoverySource").value || null,
        tShirtSize:             tShirtSizeVal,
        bringsTent:             $("bringsTent").checked,
        allergies:              $("allergies").value || null,
        medications:            $("medications").value || null,
        emergencyContactName:   $("emergencyContactName").value,
        emergencyContactPhone:  $("emergencyContactPhone").value
      };
      const res = await fetch(baseUrl() + "/v1/campamento/public/inscripciones", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setStatus(data.message || "No se pudo registrar la inscripción.", false); btn.disabled = false; return; }
      showSuccess(data);
    } catch (err) {
      setStatus(err.message, false);
      btn.disabled = false;
    }
  });

  loadCatalogs().catch(err => setStatus(err.message, false));
})();
