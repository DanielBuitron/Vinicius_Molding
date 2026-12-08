import http from "node:http";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import qrcode from "qrcode";
import pino from "pino";
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  Browsers,
  makeCacheableSignalKeyStore,
  downloadMediaMessage,
  generateMessageIDV2,
  normalizeMessageContent,
} from "@whiskeysockets/baileys";
import { createWorkspace, messageContent, personalJid, phoneFor } from "./workspace.js";
import { createProfilePhotos } from "./profile-photos.js";
import { incomingMessages, watchIncomingSync } from "./receive.js";

const PORT = Number(process.env.WA_BRIDGE_PORT || 3100);
const API = (process.env.VM_API || "http://127.0.0.1:8080").replace(/\/$/, "");
const AUTH = fileURLToPath(new URL("./auth", import.meta.url));
const log = pino({ level: "silent" });

fs.mkdirSync(AUTH, { recursive: true });
const workspace = createWorkspace(AUTH);
const profilePhoto = createProfilePhotos();

const session = {
  status: "starting",
  qr: null,
  qrPng: null,
  qrAt: 0,
  me: null,
  lastError: null,
  incoming: {},
};

let sock = null;
let sockGen = 0;
let restartTimer = null;

function jidPhone(jid) {
  return String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

async function contactFromMessage(msg, active) {
  const key = msg.key || {};
  const from = personalJid(key.remoteJid);
  const alternate = personalJid(key.remoteJidAlt || key.senderPn);
  let phone = phoneFor(from) || phoneFor(alternate);
  if (!phone && from.endsWith("@lid")) {
    const mapped = await active.signalRepository.lidMapping.getPNForLID(from).catch(() => "");
    phone = phoneFor(personalJid(mapped));
  }
  const jid = phone ? phone + "@s.whatsapp.net" : from;
  return {
    jid,
    phone: phone || jidPhone(from),
    name: msg.pushName || phone,
  };
}

function msgText(msg) {
  const m = normalizeMessageContent(msg.message) || {};
  const params = m.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson;
  if (params) {
    try {
      const { id } = JSON.parse(params);
      if (typeof id === "string" && /^vm_(advisor|cart_(confirm|cancel|correct)_[a-f0-9]{16})$/.test(id)) return id;
    } catch (_) {}
  }
  return (
    m.buttonsResponseMessage?.selectedButtonId ||
    m.templateButtonReplyMessage?.selectedId ||
    m.conversation ||
    (m.extendedTextMessage && m.extendedTextMessage.text) ||
    (m.imageMessage && m.imageMessage.caption) ||
    (m.videoMessage && m.videoMessage.caption) ||
    ""
  ).trim();
}

function deliveryReport(body) {
  return postJson(API + "/api/whatsapp/bridge/delivery", body, 3500).catch(() => {});
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function postJson(url, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const raw = JSON.stringify(body || {});
    const u = new URL(url);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port || 80,
        path: u.pathname + u.search,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(raw),
          "X-VM-Bridge-Secret": process.env.VM_BRIDGE_SECRET || "",
        },
        timeout: timeoutMs || 60000,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            if (res.statusCode < 200 || res.statusCode >= 300) {
              reject(new Error(`El panel respondió ${res.statusCode} al conector de WhatsApp.`));
              return;
            }
            resolve(JSON.parse(data || "{}"));
          } catch (err) {
            resolve({ raw: data });
          }
        });
      }
    );
    req.on("error", reject);
    req.on("timeout", () => {
      req.destroy();
      reject(new Error("timeout"));
    });
    req.write(raw);
    req.end();
  });
}

async function sendMediaItem(dest, item, active = sock) {
  const filePath = item && item.path;
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error("Archivo no encontrado: " + filePath);
  }
  const stat = fs.statSync(filePath);
  if (!stat.size) throw new Error("Archivo vacío: " + filePath);
  // Buffer local: en Windows las rutas con espacios fallan con { url: path }.
  const buffer = fs.readFileSync(filePath);
  await sleep(350);
  if (sock !== active || session.status !== "connected") throw new Error("La sesión de WhatsApp cambió.");
  let sent;
  if (item.type === "image") {
    sent = await active.sendMessage(dest, {
      image: buffer,
      caption: String(item.caption || "").slice(0, 900),
      mimetype: item.mimetype || "image/jpeg",
    });
  } else if (item.type === "video") {
    sent = await active.sendMessage(dest, {
      video: buffer, caption: String(item.caption || "").slice(0, 900), mimetype: "video/mp4",
    });
  } else if (item.type === "document") {
    sent = await active.sendMessage(dest, {
      document: buffer,
      mimetype: item.mimetype || "application/pdf",
      fileName: item.filename || "Vinicius-Molding.pdf",
    });
  } else {
    throw new Error("Tipo de media no soportado");
  }
  if (sock === active) workspace.ingest([sent]);
}

async function setQr(text, gen) {
  clearQr();
  session.qr = text;
  const at = Date.now();
  const png = await qrcode.toBuffer(text, {
    type: "png",
    width: 512,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#111b21", light: "#ffffff" },
  });
  if (gen !== sockGen || session.qr !== text) return;
  session.qrPng = png;
  session.qrAt = at;
  session.status = "qr";
  session.lastError = null;
}

function clearQr() {
  session.qr = null;
  session.qrPng = null;
  session.qrAt = 0;
}

function scheduleRestart(ms) {
  if (restartTimer) clearTimeout(restartTimer);
  restartTimer = setTimeout(() => {
    restartTimer = null;
    startSock().catch((err) => {
      session.lastError = String(err && err.message ? err.message : err);
      scheduleRestart(5000);
    });
  }, ms);
}

async function startSock() {
  const gen = ++sockGen;
  const previous = sock;
  sock = null;
  if (previous) {
    try { previous.end(undefined); } catch (_) {}
  }
  clearQr();
  session.status = "starting";
  const { state, saveCreds } = await useMultiFileAuthState(AUTH);
  if (gen !== sockGen) return;
  const next = makeWASocket({
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, log),
    },
    logger: log,
    syncFullHistory: false,
    markOnlineOnConnect: false,
    browser: Browsers.windows("Chrome"),
    connectTimeoutMs: 20000,
  });
  sock = next;
  const incoming = { completedSync: false, extraBatches: 0 };
  session.incoming = incoming;
  watchIncomingSync(next, () => sock === next, incoming);
  workspace.use(state.creds.me?.id);
  const withWorkspace = (handler) => (event) => {
    if (gen !== sockGen) return;
    workspace.use(next.user?.id || state.creds.me?.id);
    handler(event);
  };
  next.ev.on("contacts.upsert", withWorkspace(workspace.upsertContacts));
  next.ev.on("contacts.update", withWorkspace(workspace.upsertContacts));
  const addMappings = (rows) => workspace.upsertContacts(rows.map(({ lid, pn }) => ({ id: lid, lid, phoneNumber: pn })));
  next.ev.on("lid-mapping.update", withWorkspace(mapping => addMappings([mapping])));
  next.ev.on("chats.upsert", withWorkspace(workspace.upsertChats));
  next.ev.on("chats.update", withWorkspace(workspace.upsertChats));
  next.ev.on("settings.update", withWorkspace(({ setting, value }) => {
    if (setting === "statusPrivacy" && value) workspace.setPrivacy(value);
  }));
  next.ev.on("messaging-history.set", withWorkspace(({ contacts, chats, messages, lidPnMappings = [] }) => {
    addMappings(lidPnMappings);
    workspace.upsertContacts(contacts);
    workspace.upsertChats(chats);
    workspace.ingest(messages);
  }));

  let credsSaved = Promise.resolve();
  next.ev.on("creds.update", () => {
    credsSaved = credsSaved.then(saveCreds).catch(() => {
      session.lastError = "No pudimos guardar la sesión de WhatsApp.";
    });
  });

  next.ev.on("connection.update", async (update) => {
    if (gen !== sockGen) return;
    const { connection, lastDisconnect, qr, isNewLogin } = update;
    if (qr) {
      try {
        await setQr(qr, gen);
      } catch (err) {
        session.lastError = String(err && err.message ? err.message : err);
      }
    }
    if (gen !== sockGen) return;
    if (isNewLogin) {
      clearQr();
      session.status = "linking";
    }
    if (connection === "open") {
      clearQr();
      session.status = "connected";
      session.lastError = null;
      const id = next.user && next.user.id;
      workspace.use(id);
      session.me = {
        id,
        phone: jidPhone(id),
        name: (next.user && next.user.name) || "",
      };
      if (!workspace.snapshot().contacts.length) {
        next.resyncAppState(["critical_unblock_low", "regular_high", "regular"], false).catch(() => {});
      }
    }
    if (connection === "close") {
      const code =
        lastDisconnect &&
        lastDisconnect.error &&
        lastDisconnect.error.output &&
        lastDisconnect.error.output.statusCode;
      const loggedOut = code === DisconnectReason.loggedOut;
      clearQr();
      session.me = null;
      session.status = loggedOut ? "logged_out" : "reconnecting";
      await credsSaved;
      if (gen !== sockGen) return;
      if (loggedOut) {
        session.lastError = null;
        try {
          workspace.use("");
          fs.rmSync(AUTH, { recursive: true, force: true });
          fs.mkdirSync(AUTH, { recursive: true });
        } catch (_) {}
        scheduleRestart(1200);
      } else {
        const expected = !code
          || code === DisconnectReason.restartRequired
          || code === DisconnectReason.timedOut
          || code === DisconnectReason.connectionLost
          || code === DisconnectReason.connectionClosed;
        session.lastError = code === 405
          ? "WhatsApp rechazó el cliente. Pidiendo un código nuevo..."
          : (expected ? null : "Conexión cerrada (" + code + "). Pidiendo un código nuevo...");
        scheduleRestart(code === 405 ? 1200 : 2500);
      }
    }
  });

  next.ev.on("messages.upsert", async (event) => {
    if (gen !== sockGen) return;
    workspace.use(next.user?.id || state.creds.me?.id);
    workspace.ingest(event.messages);
    for (const msg of incomingMessages(event)) {
      try {
        const text = msgText(msg);
        if (!text) continue;
        incoming.lastReceivedAt = Date.now();
        incoming.lastType = event.type;
        const contact = await contactFromMessage(msg, next);
        if (!contact.jid || !contact.phone || gen !== sockGen) continue;
        const res = await postJson(API + "/api/whatsapp/bridge/inbound", {
          phone: contact.phone,
          name: contact.name,
          jid: contact.jid,
          account: personalJid(next.user?.id),
          text,
          messageId: msg.key.id,
        });
        if (!res.ok) throw new Error("El panel no confirmó la recepción del mensaje de WhatsApp.");
        incoming.lastProcessedAt = Date.now();
        const { reply: answer = "", media, fallback = "", replyId = "" } = res;
        // Primero archivos (foto/PDF), luego texto: si falla la foto el usuario no cree que ya llegó.
        const mediaItems = Array.isArray(media) ? media : [];
        let mediaOk = 0;
        for (const item of mediaItems) {
          try {
            await sendMediaItem(contact.jid, item, next);
            mediaOk += 1;
            await sleep(400);
          } catch (mediaErr) {
            session.lastError = String(mediaErr && mediaErr.message ? mediaErr.message : mediaErr);
          }
        }
        if (mediaItems.length && !mediaOk) {
          try {
            await next.sendMessage(contact.jid, {
              text: "No pude adjuntar la foto ahora. ¿Me la pides otra vez en un momento?",
            });
          } catch (_) {}
        }
        if (answer) {
          if (sock !== next || session.status !== "connected") continue;
          const messageId = generateMessageIDV2(next.user.id);
          const record = { messageId, replyId, phone: contact.phone, account: personalJid(next.user.id) };
          await deliveryReport({ ...record, state: "pending" });
          try {
            const response = await next.sendMessage(contact.jid,
              { text: (answer + (fallback ? "\n" + fallback : "")).slice(0, 3500) }, { messageId });
            if (sock === next) workspace.ingest([response]);
          } catch (error) {
            await deliveryReport({ ...record, state: "failed" });
            throw error;
          }
        }
      } catch (err) {
        session.lastError = String(err && err.message ? err.message : err);
      }
    }
  });
  next.ev.on("messages.update", updates => {
    if (gen !== sockGen) return;
    for (const { key, update } of updates) {
      const state = ({ 0: "failed", 2: "sent", 3: "delivered", 4: "read", 5: "read" })[update.status];
      if (key.fromMe && key.id && state) {
        workspace.acknowledge(key.id, state);
        void deliveryReport({ messageId: key.id, account: personalJid(next.user?.id), state });
      }
    }
  });
}

function resolveDest(to, jid) {
  const target = String(jid || to || "").trim();
  if (!target) throw new Error("Falta destino.");
  if (target.includes("@")) return target;
  const digits = target.replace(/\D/g, "");
  if (!digits) throw new Error("Falta destino.");
  // LIDs de WhatsApp suelen ser largos; celulares reales <= 13 dígitos (con país).
  if (digits.length >= 14) return digits + "@lid";
  return digits + "@s.whatsapp.net";
}

async function sendText(to, text, jid) {
  if (!sock || session.status !== "connected") {
    throw new Error("WhatsApp no está vinculado.");
  }
  if (!text) throw new Error("Falta texto.");
  const dest = resolveDest(to, jid);
  const active = sock;
  const sent = await active.sendMessage(dest, { text: String(text) });
  if (sock === active) workspace.ingest([sent]);
  return { ok: true };
}

async function deliverOutbound(body) {
  if (!sock || session.status !== "connected") {
    throw new Error("WhatsApp no está vinculado.");
  }
  const dest = resolveDest(body.to, body.jid);
  const active = sock;
  if (body.text) {
    const sent = await active.sendMessage(dest, { text: String(body.text).slice(0, 3500) });
    if (sock === active) workspace.ingest([sent]);
  }
  for (const item of body.media || []) {
    await sendMediaItem(dest, item, active);
  }
  return { ok: true };
}

function requireLinkedAccount(account) {
  const current = personalJid(session.me?.id);
  if (session.status !== "connected" || !current || (account && account !== current)) {
    throw new Error("La sesión de WhatsApp cambió o se desconectó.");
  }
  return current;
}

async function statusAudience(account, active) {
  requireLinkedAccount(account);
  let contacts = workspace.statusAudience();
  if (contacts === null) {
    const settings = await active.fetchPrivacySettings(true);
    requireLinkedAccount(account);
    if (sock !== active) throw new Error("La sesión de WhatsApp cambió.");
    contacts = workspace.statusAudience(["all", "contacts"].includes(settings.status));
  }
  return contacts;
}

async function publishStatus(body, res) {
  const active = sock;
  const contacts = await statusAudience(body.account, active);
  const allowed = new Set((contacts || []).map(item => item.jid));
  const recipients = [...new Set(body.recipients || [])];
  if (!recipients.length || recipients.some(jid => !allowed.has(jid))) {
    return sendJson(res, 409, { error: "La audiencia de WhatsApp cambió. Vuelve a abrir el editor y revísala." });
  }
  const content = { text: body.text || "" };
  if (body.media) {
    const buffer = fs.readFileSync(body.media.path);
    delete content.text;
    content[body.media.type] = buffer;
    content.caption = body.text;
    content.mimetype = body.media.mimetype;
  }
  requireLinkedAccount(body.account);
  if (sock !== active) throw new Error("La sesión de WhatsApp cambió.");
  const options = { statusJidList: recipients };
  if (!body.media && /^#[0-9a-f]{6}$/i.test(body.backgroundColor)) options.backgroundColor = body.backgroundColor;
  const result = await active.sendMessage("status@broadcast", content, options);
  if (!result?.key?.id) throw new Error("WhatsApp no confirmó la publicación.");
  return sendJson(res, 200, { ok: true });
}

async function logout() {
  try {
    if (sock) await sock.logout();
  } catch (_) {}
  try {
    workspace.use("");
    fs.rmSync(AUTH, { recursive: true, force: true });
    fs.mkdirSync(AUTH, { recursive: true });
  } catch (_) {}
  session.status = "logged_out";
  session.me = null;
  clearQr();
  scheduleRestart(800);
  return { ok: true };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1e6) {
        reject(new Error("payload too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj), "utf8");
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://127.0.0.1");
    if (req.method === "GET" && u.pathname === "/health") {
      return sendJson(res, 200, { ok: true, status: session.status });
    }
    if (req.method === "GET" && u.pathname === "/status") {
      return sendJson(res, 200, {
        ok: true,
        status: session.status,
        connected: session.status === "connected",
        hasQr: Boolean(session.qrPng),
        qrAt: session.qrAt,
        me: session.me,
        lastError: session.lastError,
        incoming: session.incoming,
      });
    }
    if (req.method === "GET" && u.pathname === "/qr.png") {
      if (!session.qrPng) {
        res.writeHead(404, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        return res.end(JSON.stringify({ error: "Sin QR todavía." }));
      }
      res.writeHead(200, {
        "Content-Type": "image/png",
        "Content-Length": session.qrPng.length,
        "Cache-Control": "no-store",
      });
      return res.end(session.qrPng);
    }
    if (req.method === "GET" && u.pathname === "/workspace") {
      requireLinkedAccount();
      return sendJson(res, 200, workspace.snapshot({
        since: u.searchParams.get("since"), directoryOnly: u.searchParams.get("directory") === "1",
      }));
    }
    if (req.method === "GET" && u.pathname === "/conversation") {
      requireLinkedAccount(u.searchParams.get("account"));
      return sendJson(res, 200, { messages: workspace.messages(u.searchParams.get("jid") || "") });
    }
    if (req.method === "GET" && u.pathname === "/profile-photo") {
      const account = u.searchParams.get("account");
      const active = sock;
      const jid = workspace.profileTarget(u.searchParams.get("jid") || "");
      if (!account || !jid || !active) return sendJson(res, 404, { error: "Foto de perfil no disponible." });
      requireLinkedAccount(account);
      const photo = await profilePhoto(active, account, jid);
      if (sock !== active || !photo) return sendJson(res, 404, { error: "Foto de perfil no disponible." });
      requireLinkedAccount(account);
      res.writeHead(200, { "Content-Type": photo.type, "Content-Length": photo.bytes.length, "Cache-Control": "no-store" });
      return res.end(photo.bytes);
    }
    if (req.method === "GET" && u.pathname === "/message-media") {
      requireLinkedAccount(u.searchParams.get("account"));
      const msg = workspace.media(u.searchParams.get("jid"), u.searchParams.get("id"));
      const { kind, file } = messageContent(msg?.message);
      if (!["image", "video", "audio"].includes(kind) || Number(file?.fileLength) > 24_000_000) {
        return sendJson(res, 404, { error: "Archivo no disponible." });
      }
      const data = await downloadMediaMessage(msg, "buffer", {}, { logger: log, reuploadRequest: sock.updateMediaMessage });
      requireLinkedAccount(u.searchParams.get("account"));
      if (data.length > 24_000_000) return sendJson(res, 413, { error: "El archivo es demasiado grande." });
      const type = ({ image: "image/jpeg", video: "video/mp4", audio: "audio/ogg" })[kind];
      res.writeHead(200, { "Content-Type": type, "Content-Length": data.length, "Cache-Control": "no-store" });
      return res.end(data);
    }
    if (req.method === "GET" && u.pathname === "/status-audience") {
      const contacts = await statusAudience(u.searchParams.get("account"), sock);
      if (contacts === null) {
        return sendJson(res, 409, { error: "Guarda la privacidad de tus estados en WhatsApp y vuelve a abrir el editor para sincronizarla." });
      }
      return sendJson(res, 200, { contacts });
    }
    if (req.method === "POST" && u.pathname === "/publish-status") {
      return await publishStatus(await readBody(req), res);
    }
    if (req.method === "POST" && u.pathname === "/send") {
      const body = await readBody(req);
      requireLinkedAccount(body.account);
      if (body.media && body.media.length) {
        await deliverOutbound(body);
      } else {
        await sendText(body.to, body.text, body.jid);
      }
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "POST" && u.pathname === "/logout") {
      await logout();
      return sendJson(res, 200, { ok: true });
    }
    sendJson(res, 404, { error: "not found" });
  } catch (err) {
    sendJson(res, 500, { error: String(err && err.message ? err.message : err) });
  }
});

process.once("SIGTERM", () => {
  try { workspace.flush(); } finally { process.exit(0); }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("Vinicius WA bridge en http://127.0.0.1:" + PORT);
  startSock().catch((err) => {
    session.lastError = String(err && err.message ? err.message : err);
    scheduleRestart(4000);
  });
});
