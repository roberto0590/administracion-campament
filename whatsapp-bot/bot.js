/**
 * ============================================================
 *  BOT DE WHATSAPP — Campamento 2026
 *  Envío automático de recordatorios de tareas por WhatsApp
 * ============================================================
 *
 *  INSTALACIÓN (una sola vez):
 *    cd whatsapp-bot
 *    npm install
 *
 *  INICIO:
 *    node bot.js
 *
 *  Al iniciar por primera vez, escanea el código QR con tu
 *  WhatsApp (Dispositivos vinculados → Vincular dispositivo).
 *
 *  Este bot expone 2 servicios:
 *
 *  1. API REST en http://localhost:3001
 *     POST /send        → enviar mensaje a un número
 *     POST /send-task   → enviar recordatorio de tarea
 *     GET  /status      → ver si el bot está conectado
 *
 *  2. Scheduler automático (cron)
 *     Revisa las tareas vencidas/próximas cada mañana a las 8:00
 *     y envía recordatorios automáticos a los números configurados.
 * ============================================================
 */

"use strict";

const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode  = require("qrcode-terminal");
const express = require("express");
const cron    = require("node-cron");
const axios   = require("axios");

// ─── CONFIGURACIÓN ───────────────────────────────────────────
const CONFIG = {
  // Puerto del bot (no cambiar si usas el sistema admin en el mismo PC)
  botPort: 3001,

  // URL de la API del sistema Campamento
  apiBase: "http://localhost:8091/api",


  // ──────────────────────────────────────────────────────────
  //  NÚMEROS POR COMISIÓN
  //  Puedes poner UN solo número (string) o VARIOS (array).
  //
  //  Ejemplos:
  //    Un número  : "50370000000"
  //    Tres números: ["50370000000", "50371111111", "50372222222"]
  //
  //  Formato: código de país + número, sin + ni espacios
  //  El Salvador: 503XXXXXXXX
  // ──────────────────────────────────────────────────────────
  commissionPhones: {
    "b1cb6463-5f4f-4fd7-b6e3-21cfe2995e1e": "50375316876",          // Comisión de Cocina (2 contactos)
    "216bfb5d-09d8-442e-adb1-cb10a8f4e6d8": ["50376075221", "50376792299"], // Comisión de Alabanza (3 contactos)
    "2ff251ba-4806-48bf-ba04-77dcf4c62dc6": ["50376075221", "50360423426", "50374704718", "50376260778"], // Comisión de Logística (1 contacto)
    "027085f1-e6cc-4d06-824b-179300a6aea1": ["50374704718", "50376260778"], // Comisión de Talleres
    "a98e5c7d-16d5-42bc-8c07-d7659f35f964": ["50360423426", "50378730483", "50377898865"], // Comisión de Juegos
    "b4ac2b06-8eb4-4b00-a5f3-08444eb5b206": ["50376075221", "50378730483"], // Comisión de Inscripciones y Finanzas
    "eab84c4e-e73a-4f56-af81-4e1c8c1ee99e": ["50376792299", "50376361834"], // Comisión de Orden y Limpieza
    "88463bd0-0bea-4db0-ad9e-bf60ca7d14c8": ["50376361834", "50378993283", "50375316876"], // Comisión de Patrocinio
    "68b963d2-73b6-414e-b2d7-49bf7848a4ea": ["50376792299", "50374704718", "50377898865"],                             // Comisión de Publicidad
    "c0715057-7884-4db9-a147-6221ef31ee0b": "50376361834",                             // Comisión de Sonido y Multimedia
  },

  // Número por defecto para alertas generales (el coordinador principal)
  // También puede ser un array: ["50370000000", "50371111111"]
  defaultAdminPhone: "50376075221",

  // Credenciales del usuario administrador (para que el scheduler pueda autenticarse)
  adminUsername: "roberto0590",   // ← cambia por tu usuario admin
  adminPassword: "Enero2025$", // ← cambia por tu contraseña admin

  // Hora del recordatorio automático diario (formato cron: "minuto hora * * *")
  // Ejemplos: "0 8 * * *" = 8:00 AM | "38 10 * * *" = 10:38 AM | "0 20 * * *" = 8:00 PM
  cronSchedule: "57 20 * * *",

  // Cuántos días antes de la fecha límite enviar recordatorio automático
  reminderDaysBefore: 30,
};
// ─────────────────────────────────────────────────────────────

// ─── CLIENTE DE WHATSAPP ──────────────────────────────────────
const client = new Client({
  authStrategy: new LocalAuth({ dataPath: "./.wwebjs_auth" }),
  puppeteer: {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  },
});

let isReady = false;

client.on("qr", (qr) => {
  console.log("\n══════════════════════════════════════════");
  console.log("  Escanea el código QR con tu WhatsApp:");
  console.log("  (Configuración → Dispositivos vinculados)");
  console.log("══════════════════════════════════════════\n");
  qrcode.generate(qr, { small: true });
});

client.on("ready", () => {
  isReady = true;
  console.log("\n✅ Bot de WhatsApp conectado y listo!\n");
  console.log(`📡 API disponible en: http://localhost:${CONFIG.botPort}`);
  console.log(`⏰ Recordatorios automáticos: ${CONFIG.cronSchedule}\n`);
});

client.on("auth_failure", () => {
  console.error("❌ Fallo de autenticación. Borra la carpeta .wwebjs_auth y vuelve a escanear el QR.");
});

client.on("disconnected", () => {
  isReady = false;
  console.warn("⚠️  WhatsApp desconectado. Reinicia el bot.");
});

client.initialize();
// ─────────────────────────────────────────────────────────────

// ─── UTILIDADES ───────────────────────────────────────────────
function formatPhone(raw) {
  // Asegura formato: número@c.us
  const digits = String(raw).replace(/\D/g, "");
  return `${digits}@c.us`;
}

async function sendMessage(phone, message) {
  if (!isReady) throw new Error("Bot de WhatsApp no está conectado. Escanea el QR primero.");
  const chatId = formatPhone(phone);
  await client.sendMessage(chatId, message);
  console.log(`📤 Mensaje enviado a ${phone}`);
}

/**
 * Devuelve siempre un ARRAY de números para una comisión.
 * Acepta: string, array de strings, string vacío, o undefined.
 * Los números vacíos son filtrados automáticamente.
 */
function getPhonesForCommission(commissionId) {
  const raw = CONFIG.commissionPhones[commissionId];
  let phones = [];
  if (Array.isArray(raw)) {
    phones = raw;
  } else if (typeof raw === "string") {
    phones = [raw];
  }
  // Filtrar vacíos y duplicados
  return [...new Set(phones.map(p => String(p).trim()).filter(Boolean))];
}

/**
 * Devuelve los números del admin por defecto como array.
 */
function getDefaultPhones() {
  const raw = CONFIG.defaultAdminPhone;
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return raw ? [raw] : [];
}

/**
 * Envía un mensaje a TODOS los números de una comisión.
 * Si la comisión no tiene números configurados, usa el admin por defecto.
 * Devuelve { sent: N, errors: [...] }
 */
async function sendToCommission(commissionId, message) {
  let phones = getPhonesForCommission(commissionId);
  if (!phones.length) phones = getDefaultPhones();

  let sent = 0;
  const errors = [];
  for (const phone of phones) {
    try {
      await sendMessage(phone, message);
      sent++;
      // Pequeña pausa entre envíos al mismo destinatario
      if (phones.indexOf(phone) < phones.length - 1) {
        await new Promise(r => setTimeout(r, 1000));
      }
    } catch (e) {
      errors.push({ phone, error: e.message });
      console.error(`  ❌ Error enviando a ${phone}: ${e.message}`);
    }
  }
  return { sent, total: phones.length, errors, phones };
}

function buildTaskReminder(task, commissionName) {
  const prioEmoji = task.priority === "ALTA" ? "🔴" : task.priority === "MEDIA" ? "🟡" : "🟢";
  const statusLabels = {
    PENDIENTE: "Pendiente", EN_PROGRESO: "En progreso",
    COMPLETADA: "Completada", CANCELADA: "Cancelada",
  };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due   = task.dueDate ? new Date(task.dueDate + "T00:00:00") : null;
  const diff  = due ? Math.round((due - today) / 86400000) : null;

  let urgency = "";
  if (diff !== null) {
    if (diff < 0)    urgency = `\n⚠️ *TAREA VENCIDA* hace ${Math.abs(diff)} día(s)`;
    else if (diff === 0) urgency = "\n⏰ *¡FECHA LÍMITE HOY!*";
    else if (diff === 1) urgency = "\n⏰ *¡FECHA LÍMITE MAÑANA!*";
    else if (diff <= CONFIG.reminderDaysBefore) urgency = `\n⏰ Faltan ${diff} días para la fecha límite`;
  }

  return (
    `🏕️ *Campamento 2027 — Inquebrantables \n🚨Recordatorio*\n\n` +
    `Hola${task.assignedTo ? `, *${task.assignedTo}*` : ""}! 👋\n` +
    `${urgency}\n\n` +
    `📌 *Tarea:* ${task.title}\n` +
    `📅 *Fecha límite:* ${task.dueDate || "—"}\n` +
    `${prioEmoji} *Prioridad:* ${task.priority || "—"}\n` +
    `📊 *Estado:* ${statusLabels[task.status] || task.status}\n` +
    `\nPor favor no se te olvide realizarla
o si necesitas ayuda puedes apoyarte del equipo de logistica. ¡Gracias por tu Servicio! 🙏
\nDios te Bendiga`
  );
}

// ─────────────────────────────────────────────────────────────

// ─── API REST ─────────────────────────────────────────────────
const app = express();
app.use(express.json());

// Middleware CORS (para que el panel admin pueda llamar al bot)
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(200);
  next();
});

/** GET /status — Estado del bot */
app.get("/status", (req, res) => {
  res.json({
    connected: isReady,
    message: isReady ? "Bot conectado y listo" : "Bot no conectado — escanea el QR",
    timestamp: new Date().toISOString(),
  });
});

/**
 * POST /send
 * Body: { phone: "50370000000", message: "Hola!" }
 * También acepta: { phones: ["503...", "503..."], message: "..." }
 */
app.post("/send", async (req, res) => {
  try {
    const { phone, phones, message } = req.body;
    if (!message) return res.status(400).json({ error: "message es obligatorio" });

    // Aceptar un número o un array
    const targets = phones
      ? (Array.isArray(phones) ? phones : [phones])
      : (phone ? [phone] : []);

    if (!targets.length) return res.status(400).json({ error: "phone o phones es obligatorio" });

    const results = [];
    for (const p of targets) {
      try {
        await sendMessage(p, message);
        results.push({ phone: p, ok: true });
        if (targets.indexOf(p) < targets.length - 1) await new Promise(r => setTimeout(r, 1000));
      } catch (e) {
        results.push({ phone: p, ok: false, error: e.message });
      }
    }
    res.json({ ok: true, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /send-task
 * Body: { taskId, apiToken?, phone? }
 *
 * Si se provee `phone` → envía solo a ese número.
 * Si NO se provee `phone` → envía a TODOS los números configurados
 *   para la comisión de la tarea (o al admin por defecto si no hay).
 */
app.post("/send-task", async (req, res) => {
  try {
    const { taskId, phone } = req.body;
    if (!taskId) return res.status(400).json({ error: "taskId es obligatorio" });

    // Obtener tarea
    const taskRes = await axios.get(`${CONFIG.apiBase}/v1/campamento/tasks/${taskId}`);
    const task = taskRes.data;

    // Obtener comisión (si tiene)
    let commName = "";
    if (task.commissionId) {
      try {
        const commRes = await axios.get(`${CONFIG.apiBase}/v1/campamento/commissions/${task.commissionId}`);
        commName = commRes.data.name || "";
      } catch (_) {}
    }

    const message = buildTaskReminder(task, commName);

    let result;
    if (phone) {
      // Envío manual a un número específico
      await sendMessage(phone, message);
      result = { sent: 1, total: 1, phones: [phone], errors: [] };
    } else {
      // Envío automático a todos los números de la comisión
      result = await sendToCommission(task.commissionId, message);
    }

    res.json({ ok: true, taskTitle: task.title, commissionName: commName, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(CONFIG.botPort, () => {
  console.log(`\n🤖 API del bot escuchando en: http://localhost:${CONFIG.botPort}`);
});
// ─────────────────────────────────────────────────────────────

// ─── SCHEDULER AUTOMÁTICO ────────────────────────────────────

/**
 * Hace login en la API y devuelve el Bearer token JWT.
 * Lanza un error si las credenciales son incorrectas.
 */
async function getAuthToken() {
  const res = await axios.post(`${CONFIG.apiBase}/v1/campamento/auth/login`, {
    usernameOrEmail: CONFIG.adminUsername,
    password: CONFIG.adminPassword,
  });
  const token = res.data?.token || res.data?.accessToken || res.data?.jwt;
  if (!token) throw new Error("La API de login no devolvió ningún token.");
  return token;
}

cron.schedule(CONFIG.cronSchedule, async () => {
  if (!isReady) { console.log("⏰ Scheduler: bot no conectado, omitiendo..."); return; }

  console.log("\n⏰ Ejecutando recordatorios automáticos...");
  const today = new Date(); today.setHours(0, 0, 0, 0);

  try {
    // Autenticarse primero para obtener el token
    const token = await getAuthToken();
    const headers = { Authorization: `Bearer ${token}` };

    // Obtener tareas pendientes
    const tasksRes = await axios.get(`${CONFIG.apiBase}/v1/campamento/tasks/pending`, { headers });
    const tasks = tasksRes.data || [];

    // Obtener comisiones
    const commsRes = await axios.get(`${CONFIG.apiBase}/v1/campamento/commissions`, { headers });
    const commsMap = {};
    (commsRes.data || []).forEach(c => { commsMap[c.commissionId] = c; });

    let totalSent = 0;
    let totalErrors = 0;

    for (const task of tasks) {
      if (!task.dueDate) continue;
      const due  = new Date(task.dueDate + "T00:00:00");
      const diff = Math.round((due - today) / 86400000);

      // Solo recordar si está vencida o a punto de vencer
      if (diff > CONFIG.reminderDaysBefore) continue;

      const comm = task.commissionId ? commsMap[task.commissionId] : null;
      const msg  = buildTaskReminder(task, comm?.name || "");

      // Enviar a TODOS los números de la comisión
      const result = await sendToCommission(task.commissionId, msg);
      totalSent   += result.sent;
      totalErrors += result.errors.length;

      if (result.sent > 0) {
        console.log(`  ✅ "${task.title}" → enviado a ${result.sent}/${result.total} número(s): ${result.phones.join(", ")}`);
      }

      // Pausa entre tareas
      await new Promise(r => setTimeout(r, 1500));
    }

    console.log(`⏰ Recordatorios automáticos — enviados: ${totalSent} mensajes, errores: ${totalErrors}`);
  } catch (err) {
    console.error("❌ Error en scheduler:", err.message);
  }
});
// ─────────────────────────────────────────────────────────────

console.log("\n🤖 Iniciando bot de WhatsApp...");
console.log("📱 Espera el código QR para vincularlo con tu cuenta.\n");
