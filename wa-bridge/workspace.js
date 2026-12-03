import fs from "node:fs";
import path from "node:path";
import { BufferJSON, jidNormalizedUser, normalizeMessageContent } from "@whiskeysockets/baileys";

const DAY = 86400000;
const DELIVERY_LEVEL = { pending: 1, failed: 1, sent: 2, delivered: 3, read: 4 };
export const personalJid = (value) => /^\d+(?::\d+)?@(s\.whatsapp\.net|lid)$/.test(value || "") ? jidNormalizedUser(value) : "";
const chatJid = (value) => personalJid(value) || (/^\d+(?:-\d+)?@g\.us$/.test(value || "") ? value : "");
export const phoneFor = (jid) => jid.endsWith("@s.whatsapp.net") ? jid.split("@")[0] : "";
const displayName = value => typeof value === "string" && /\p{L}/u.test(value) && !/^(contacto|desconocido)$/i.test(value.trim())
  ? value.trim().slice(0, 120) : "";

export function messageContent(message) {
  const original = message?.ephemeralMessage?.message || message;
  if (original?.viewOnceMessage || original?.viewOnceMessageV2 || original?.viewOnceMessageV2Extension) {
    return { text: "Mensaje de visualización única", kind: "" };
  }
  const content = normalizeMessageContent(message) || {};
  const file = content.imageMessage || content.videoMessage || content.audioMessage || content.documentMessage;
  const text = content.conversation || content.extendedTextMessage?.text || content.interactiveMessage?.body?.text ||
    content.buttonsResponseMessage?.selectedDisplayText || content.interactiveResponseMessage?.body?.text || file?.caption || "";
  const kind = content.imageMessage ? "image" : content.videoMessage ? "video" :
    content.audioMessage ? "audio" : content.documentMessage ? "document" : "";
  return { text: String(text).slice(0, 4000), kind, file };
}

export function createWorkspace(authDir) {
  let account = "";
  let contacts = new Map();
  let threads = new Map();
  let statuses = new Map();
  let aliases = new Map();
  let privacy;
  let receipts = new Map();
  let revision = 0;
  let timer;
  let filename;

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (!filename) return;
    for (const [id, entry] of statuses) {
      if (Date.parse(entry.at) <= Date.now() - DAY) statuses.delete(id);
    }
    const temp = filename + ".tmp";
    fs.writeFileSync(temp, JSON.stringify({
      contacts: [...contacts], threads: [...threads], statuses: [...statuses], privacy,
    }, BufferJSON.replacer), { mode: 0o600 });
    fs.renameSync(temp, filename);
  }

  function changed() {
    revision = Math.max(Date.now(), revision + 1);
    if (!timer) timer = setTimeout(() => {
      try { flush(); } catch (error) { console.error("No se pudo guardar la agenda de WhatsApp:", error.code || error.name); }
    }, 800);
  }

  function use(id) {
    const next = personalJid(id);
    if (next === account) return;
    if (timer) flush();
    account = next;
    filename = account ? path.join(authDir, "workspace-" + account.replace("@", "-") + ".json") : undefined;
    contacts = new Map();
    threads = new Map();
    statuses = new Map();
    aliases = new Map();
    privacy = undefined;
    receipts = new Map();
    if (filename && fs.existsSync(filename)) {
      const data = JSON.parse(fs.readFileSync(filename, "utf8"), BufferJSON.reviver);
      contacts = new Map(data.contacts);
      threads = new Map(data.threads);
      statuses = new Map(data.statuses);
      privacy = data.privacy;
      for (const item of contacts.values()) {
        if (item.phone) aliases.set(item.phone + "@s.whatsapp.net", item.jid);
        if (item.alias) aliases.set(item.alias, item.jid);
      }
    }
    revision = Date.now();
  }

  function upsertContacts(rows = []) {
    if (!account) return;
    for (const row of rows) {
      const jid = personalJid(row.id || row.lid || row.phoneNumber);
      if (!jid || jid === account) continue;
      const directPhone = phoneFor(personalJid(row.phoneNumber) || jid);
      const id = aliases.get(jid) || aliases.get(directPhone + "@s.whatsapp.net") || jid;
      const existing = contacts.get(id) || {};
      const phone = directPhone || existing.phone || "";
      const savedName = typeof row.name === "string" ? displayName(row.name) : existing.savedName;
      const name = savedName || displayName(row.notify) || displayName(row.verifiedName) || displayName(existing.name) || phone || "Contacto";
      const record = {
        jid: id, phone, name: String(name).slice(0, 120), savedName,
        alias: jid !== id ? jid : personalJid(row.lid) || existing.alias || "",
      };
      contacts.set(id, record);
      if (phone) aliases.set(phone + "@s.whatsapp.net", id);
      if (record.alias) aliases.set(record.alias, id);
    }
    if (rows.length) changed();
  }

  function contact(jid) {
    return contacts.get(jid) || contacts.get(aliases.get(jid));
  }

  function upsertChats(rows = []) {
    if (!account) return;
    for (const row of rows) {
      const normalized = chatJid(row.id);
      const jid = contact(normalized)?.jid || normalized;
      if (!jid) continue;
      const current = threads.get(jid) || { jid, name: "", messages: [] };
      current.name = row.name || current.name;
      threads.set(jid, current);
    }
    if (rows.length) changed();
  }

  function ingest(messages = []) {
    if (!account) return;
    for (const msg of messages) {
      if (!msg?.key?.id) continue;
      const { text, kind } = messageContent(msg.message);
      if (!text && !kind) continue;
      const time = Number(msg.messageTimestamp) * 1000 || Date.now();
      if (!Number.isFinite(time) || time < 0 || time > 8640000000000000) continue;
      const at = new Date(time).toISOString();
      const id = msg.key.id;
      if (msg.key.remoteJid === "status@broadcast") {
        const author = personalJid(msg.key.participant) || (msg.key.fromMe ? account : "");
        if (author && time > Date.now() - DAY && (text || ["image", "video"].includes(kind))) {
          statuses.set(author + ":" + id, { id: author + ":" + id, author, fromMe: Boolean(msg.key.fromMe), text, kind, at, msg });
        }
        continue;
      }
      const jid = chatJid(msg.key.remoteJidAlt) || chatJid(msg.key.remoteJid);
      if (!jid || jid === account) continue;
      const known = contact(jid);
      const key = known?.jid || jid;
      const thread = threads.get(key) || { jid: key, name: "", messages: [] };
      const name = !msg.key.fromMe && !jid.endsWith("@g.us") && displayName(msg.pushName);
      if (name && at >= (thread.nameAt || "")) {
        thread.name = name;
        thread.nameAt = at;
      }
      if (!thread.messages.some(row => row.id === id)) {
        const media = ["image", "video", "audio"].includes(kind) ? msg : undefined;
        thread.messages.push({ id, from: msg.key.fromMe ? "out" : "in",
          text: text || ({ image: "Foto", video: "Video", audio: "Audio", document: "Documento" })[kind],
          at, kind: media ? kind : "", media, delivery: receipts.get(id) });
        thread.messages.sort((a, b) => a.at.localeCompare(b.at));
        thread.messages = thread.messages.slice(-80);
      }
      threads.set(key, thread);
    }
    if (messages.length) changed();
  }

  function compiledThreads() {
    const result = new Map();
    for (const thread of threads.values()) {
      const person = contact(thread.jid);
      const jid = person?.jid || thread.jid;
      const phone = person?.phone || phoneFor(jid);
      const name = displayName(person?.savedName) || displayName(person?.name) || displayName(thread.name);
      const row = result.get(jid) || { id: phone || jid, jid, phone, name: name || phone || jid, messages: [] };
      if (name && !displayName(row.name)) row.name = name;
      if (!row.messages.length) row.messages = thread.messages;
      else {
        const byId = new Map([...row.messages, ...thread.messages].map(message => [message.id, message]));
        row.messages = [...byId.values()].sort((a, b) => a.at.localeCompare(b.at)).slice(-80);
      }
      result.set(jid, row);
    }
    return result;
  }

  function snapshot({ since, directoryOnly = false } = {}) {
    if ([...statuses.values()].some(item => Date.parse(item.at) <= Date.now() - DAY)) {
      flush();
      revision = Math.max(Date.now(), revision + 1);
    }
    if (since === String(revision)) return { account, revision, unchanged: true };
    const directory = [...contacts.values()].filter(item => item.savedName).map(({ jid, phone, name }) => ({ jid, phone, name }));
    if (directoryOnly) return { account, revision, contacts: directory };
    return {
      account, revision,
      contacts: directory,
      chats: [...compiledThreads().values()].map(row => ({
        ...row, updatedAt: row.messages.at(-1)?.at || "", messages: row.messages.slice(-12).map(publicMessage),
      })),
      statuses: [...statuses.values()].filter(item => Date.parse(item.at) > Date.now() - DAY)
        .map(({ id, author, fromMe, text, kind, at }) => ({
          id, fromMe, text, kind, at, name: fromMe ? "Mi estado" : contact(author)?.name || phoneFor(author) || "Contacto",
        })).sort((a, b) => b.at.localeCompare(a.at)),
    };
  }

  function publicMessage({ media, ...message }) {
    return message;
  }

  return {
    use, upsertContacts, upsertChats, ingest, snapshot, flush,
    profileTarget(jid) {
      const id = personalJid(jid);
      if (!id || id === account) return "";
      return contact(id)?.jid || (threads.has(id) ? id : "");
    },
    acknowledge(id, state) {
      if (!account) return;
      const previous = receipts.get(id);
      if (DELIVERY_LEVEL[previous] > DELIVERY_LEVEL[state] && !(state === "failed" && previous === "sent")) return;
      receipts.set(id, state);
      if (receipts.size > 1000) receipts.delete(receipts.keys().next().value);
      for (const thread of threads.values()) {
        const row = thread.messages.find(message => message.id === id);
        if (row && row.delivery !== state) {
          if (DELIVERY_LEVEL[row.delivery] > DELIVERY_LEVEL[state] &&
              !(state === "failed" && row.delivery === "sent")) return;
          row.delivery = state;
          changed();
          break;
        }
      }
    },
    setPrivacy(value) {
      if (!account) return;
      privacy = { mode: value.mode, users: (value.userJid || []).map(personalJid).filter(Boolean) };
      changed();
    },
    canViewStatus(jid) {
      if (!privacy || privacy.mode === 2) return true;
      const person = contact(jid);
      const listed = privacy.users.some(value => value === jid || (person && contact(value) === person));
      return privacy.mode === 1 ? !listed : listed;
    },
    status(id) {
      const item = statuses.get(id);
      return item && Date.parse(item.at) > Date.now() - DAY ? item.msg : null;
    },
    messages(jid) { return (compiledThreads().get(contact(jid)?.jid || jid)?.messages || []).map(publicMessage); },
    media(jid, id) { return compiledThreads().get(contact(jid)?.jid || jid)?.messages.find(row => row.id === id)?.media; },
  };
}
