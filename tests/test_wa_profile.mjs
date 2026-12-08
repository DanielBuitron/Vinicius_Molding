import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createProfilePhotos } from "../wa-bridge/profile-photos.js";
import { createWorkspace } from "../wa-bridge/workspace.js";

const account = "573000000001@s.whatsapp.net";
const contact = "573000000002@s.whatsapp.net";
const alternate = "10000234001234@lid";

test("profile photos are fetched once per account and only from the WhatsApp image host", async () => {
  const image = Uint8Array.from([255, 216, 255, 0]);
  let calls = 0;
  let fetches = 0;
  const photo = createProfilePhotos(async (url, options) => {
    assert.equal(url.hostname, "pps.whatsapp.net");
    assert.equal(options.redirect, "error");
    fetches++;
    return new Response(image, { headers: { "Content-Type": "image/jpeg" } });
  });
  const socket = { profilePictureUrl: async () => { calls++; return "https://pps.whatsapp.net/photo"; } };
  const [first, second] = await Promise.all([photo(socket, account, contact), photo(socket, account, contact)]);
  assert.deepEqual([...first.bytes], [...image]);
  assert.equal(first, second);
  assert.equal(await photo(socket, account, contact), first);
  assert.equal(calls, 1);
  await photo(socket, "573000000003@s.whatsapp.net", contact);
  assert.equal(fetches, 2);
  assert.equal(await photo({ profilePictureUrl: async () => "https://whatsapp.net.example/photo" }, account, alternate), null);
  assert.equal(fetches, 2);
});

test("workspace keeps a client's name and limits photos to known contacts and chats", () => {
  const dir = mkdtempSync(join(tmpdir(), "vinicius-wa-profile-"));
  const workspace = createWorkspace(dir);
  try {
    workspace.use(account);
    workspace.upsertContacts([{ id: alternate, phoneNumber: contact }]);
    workspace.ingest([{ key: { remoteJid: contact, id: "example" }, pushName: "Ana Demo", message: { conversation: "Hola" } }]);
    assert.equal(workspace.snapshot().chats[0].name, "Ana Demo");
    assert.equal(workspace.profileTarget(contact), alternate);
    assert.equal(workspace.profileTarget("573000000009@s.whatsapp.net"), "");
    workspace.upsertContacts([{ id: alternate, name: "Ana guardada" }]);
    assert.equal(workspace.snapshot().chats[0].name, "Ana guardada");
    assert.equal(workspace.snapshot().contacts[0].name, "Ana guardada");
  } finally {
    workspace.use("");
    rmSync(dir, { recursive: true, force: true });
  }
});

test("status audience follows WhatsApp privacy without storing incoming statuses", () => {
  const dir = mkdtempSync(join(tmpdir(), "vinicius-wa-status-"));
  const workspace = createWorkspace(dir);
  const second = "573000000003@s.whatsapp.net";
  try {
    workspace.use(account);
    workspace.upsertContacts([
      { id: alternate, phoneNumber: contact, name: "Ana" }, { id: second, name: "Luis" },
      { id: "573000000004@s.whatsapp.net", notify: "Contacto sin guardar" },
    ]);
    assert.equal(workspace.statusAudience(), null);
    assert.deepEqual(workspace.statusAudience(true).map(row => row.jid), [alternate, second]);
    workspace.setPrivacy({ mode: 0, userJid: [contact] });
    assert.deepEqual(workspace.statusAudience().map(row => row.jid), [alternate]);
    workspace.setPrivacy({ mode: 1, userJid: [contact] });
    assert.deepEqual(workspace.statusAudience().map(row => row.jid), [second]);
    const revision = workspace.snapshot().revision;
    workspace.ingest([{ key: { remoteJid: "status@broadcast", participant: contact, id: "status" },
      message: { conversation: "Estado privado" } }]);
    assert.deepEqual(workspace.snapshot({ since: String(revision) }), { account, revision, unchanged: true });
    assert.equal(Object.hasOwn(workspace.snapshot(), "statuses"), false);
  } finally {
    workspace.use("");
    rmSync(dir, { recursive: true, force: true });
  }
});
