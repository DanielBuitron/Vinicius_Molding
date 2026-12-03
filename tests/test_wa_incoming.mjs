import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { incomingMessages, watchIncomingSync } from "../wa-bridge/receive.js";

const now = Date.parse("2026-12-03T19:00:00Z");
const greeting = {
  key: { id: "saludo-1", fromMe: false, remoteJid: "573000000001@s.whatsapp.net" },
  messageTimestamp: now / 1000 - 10,
  message: { conversation: "Buenas tardes" },
};

test("recent queued messages reach the bot without replying to old sync history or its own messages", () => {
  assert.deepEqual(incomingMessages({ type: "notify", messages: [greeting] }, now), [greeting]);
  assert.deepEqual(incomingMessages({ type: "append", messages: [greeting] }, now), [greeting]);
  assert.deepEqual(incomingMessages({ type: "append", messages: [
    { ...greeting, messageTimestamp: now / 1000 - 16 * 60 },
    { ...greeting, key: { ...greeting.key, fromMe: true } },
    { ...greeting, key: { ...greeting.key, remoteJid: "12345@g.us" } },
  ] }, now), []);
});

test("the linked device continues an unfinished offline sync and stops on completion", async () => {
  const ws = Object.assign(new EventEmitter(), { isOpen: true });
  const ev = new EventEmitter();
  const sent = [];
  const health = {};
  const socket = { ws, ev, sendNode: async node => sent.push(node) };
  watchIncomingSync(socket, () => true, health, 10);
  ws.emit("CB:ib,,offline_preview", {});
  await wait(20);
  assert.equal(sent[0]?.content[0].tag, "offline_batch");
  ws.emit("CB:ib,,offline", {});
  const count = sent.length;
  await wait(30);
  assert.equal(sent.length, count);
  assert.equal(health.completedSync, true);
});
