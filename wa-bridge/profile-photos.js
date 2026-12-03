const MAX_BYTES = 384 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function fetchPhoto(url, fetchImage) {
  const source = new URL(url);
  if (source.protocol !== "https:" || !source.hostname.endsWith(".whatsapp.net") ||
      source.username || source.password || source.port) return null;
  const response = await fetchImage(source, { redirect: "error", signal: AbortSignal.timeout(3500) });
  const type = response.headers.get("content-type")?.split(";")[0];
  if (!response.ok || !IMAGE_TYPES.has(type) || !response.body || Number(response.headers.get("content-length")) > MAX_BYTES) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const parts = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) return null;
      parts.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return size ? { type, bytes: Buffer.concat(parts, size) } : null;
}

export function createProfilePhotos(fetchImage = fetch) {
  const cached = new Map();
  const pending = new Map();
  const queues = Array.from({ length: 4 }, () => Promise.resolve());
  let nextQueue = 0;

  return function getPhoto(socket, account, jid) {
    const key = `${account}/${jid}`;
    const saved = cached.get(key);
    if (saved?.until > Date.now()) return Promise.resolve(saved.photo);
    if (pending.has(key)) return pending.get(key);
    if (pending.size >= 32) return Promise.resolve(null);

    const lane = nextQueue++ % queues.length;
    const query = queues[lane].then(async () => {
      let photo = null;
      try {
        const url = await socket.profilePictureUrl(jid, "preview", 3500);
        if (url) photo = await fetchPhoto(url, fetchImage);
      } catch (_) { /* A missing or restricted image uses the initials in the panel. */ }
      cached.delete(key);
      cached.set(key, { photo, until: Date.now() + (photo ? 15 : 2) * 60_000 });
      if (cached.size > 128) cached.delete(cached.keys().next().value);
      pending.delete(key);
      return photo;
    });
    queues[lane] = query;
    pending.set(key, query);
    return query;
  };
}
