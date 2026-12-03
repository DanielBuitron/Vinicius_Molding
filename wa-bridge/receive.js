import { personalJid } from "./workspace.js";

const RECOVERY_WINDOW = 15 * 60;

export function incomingMessages({ messages = [], type }, now = Date.now()) {
  if (type !== "notify" && type !== "append") return [];
  return messages.filter(message => {
    const key = message?.key;
    if (!key?.id || key.fromMe || !message.message || !personalJid(key.remoteJid)) return false;
    if (type === "notify") return true;
    const age = now / 1000 - Number(message.messageTimestamp);
    return age >= -60 && age <= RECOVERY_WINDOW;
  });
}

export function watchIncomingSync(socket, isCurrent, health, delay = 5000) {
  let waiting = false;
  let timer;
  let attempts = 0;

  function finish() {
    waiting = false;
    clearTimeout(timer);
  }

  function schedule() {
    clearTimeout(timer);
    if (!waiting || attempts >= 8) return;
    timer = setTimeout(async () => {
      if (!waiting || !isCurrent() || !socket.ws.isOpen) return;
      attempts++;
      health.extraBatches = attempts;
      try {
        await socket.sendNode({ tag: "ib", attrs: {}, content: [{ tag: "offline_batch", attrs: { count: "100" } }] });
        schedule();
      } catch (_) {
        finish();
      }
    }, delay);
    timer.unref?.();
  }

  socket.ws.on("CB:ib,,offline_preview", () => {
    waiting = true;
    schedule();
  });
  socket.ws.on("CB:ib,,offline", () => {
    health.completedSync = true;
    finish();
  });
  socket.ws.on("CB:message", node => {
    if (personalJid(node.attrs.from)) health.lastPacketAt = Date.now();
    if (waiting && node.attrs.offline) schedule();
  });
  socket.ev.on("connection.update", ({ connection, receivedPendingNotifications }) => {
    if (receivedPendingNotifications) {
      health.completedSync = true;
      finish();
    }
    if (connection === "close") finish();
  });
}
