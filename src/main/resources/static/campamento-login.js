(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const TOKEN_KEY = "campamento.jwt";
  const USER_KEY = "campamento.user";

  function baseUrl() {
    return window.location.href.replace(/\/campamento-[^/?#]*\.html.*$/, "");
  }
  function setStatus(id, message, ok) {
    const el = $(id);
    if (!el) return;
    el.textContent = message || "";
    el.className = "status-bar " + (ok ? "ok" : "err");
  }
  async function send(path, body) {
    const res = await fetch(baseUrl() + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "No se pudo completar la solicitud");
    return data;
  }
  function saveSession(data) {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user || {}));
  }

  $("loginBtn").addEventListener("click", async () => {
    $("loginBtn").disabled = true;
    try {
      setStatus("loginStatus", "Verificando credenciales…", true);
      const data = await send("/v1/campamento/auth/login", {
        usernameOrEmail: $("loginUser").value,
        password: $("loginPassword").value
      });
      saveSession(data);
      setStatus("loginStatus", "Sesión iniciada correctamente. Redirigiendo…", true);
      setTimeout(() => { window.location.href = "campamento-admin.html"; }, 700);
    } catch (err) {
      setStatus("loginStatus", err.message, false);
      $("loginBtn").disabled = false;
    }
  });

  // Enter key en los campos de login
  [$("loginUser"), $("loginPassword")].forEach(el => {
    if (el) el.addEventListener("keydown", e => { if (e.key === "Enter") $("loginBtn").click(); });
  });


  $("openAdminBtn").addEventListener("click", () => { window.location.href = "campamento-admin.html"; });
})();
