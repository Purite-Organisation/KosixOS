// Uploads to R2 and serving of stored images / PDFs.
import { HttpError, json, now, parseId } from "./http.js";
import { randomBytes, toHex } from "./crypto.js";

const MAX_IMAGE = 10 * 1024 * 1024; // 10 MB
const MAX_PDF = 60 * 1024 * 1024; // 60 MB
const KEY_RE = /^[a-z0-9]+-[a-f0-9]{16}\.(png|jpg|gif|webp|pdf)$/;

// The file type is decided from its magic bytes, never from the client's claim.
// SVG/HTML are refused on purpose (they can carry scripts).
function sniff(b) {
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return ["png", "image/png"];
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ["jpg", "image/jpeg"];
  if (ascii(0, 4) === "GIF8") return ["gif", "image/gif"];
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return ["webp", "image/webp"];
  if (ascii(0, 5) === "%PDF-") return ["pdf", "application/pdf"];
  return null;
}

function cleanFilename(name) {
  return String(name || "plik").replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(0, 120) || "plik";
}

export async function uploadMedia(request, env) {
  const len = Number(request.headers.get("Content-Length") || 0);
  if (len > MAX_PDF + 1024 * 64) throw new HttpError(413, "Plik jest za duży (max 60 MB dla PDF, 10 MB dla obrazów)");
  const form = await request.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") throw new HttpError(400, "Brak pliku");
  const buf = new Uint8Array(await file.arrayBuffer());
  const type = sniff(buf.slice(0, 16));
  if (!type) throw new HttpError(415, "Dozwolone są tylko PNG, JPG, GIF, WebP i PDF");
  const [ext, mime] = type;
  if (ext === "pdf" ? buf.length > MAX_PDF : buf.length > MAX_IMAGE) {
    throw new HttpError(413, ext === "pdf" ? "PDF max 60 MB" : "Obraz max 10 MB");
  }
  const key = `${Date.now().toString(36)}-${toHex(randomBytes(8))}.${ext}`;
  const filename = cleanFilename(file.name);
  await env.MEDIA.put(key, buf, {
    httpMetadata: { contentType: mime },
    customMetadata: { filename },
  });
  const r = await env.DB.prepare("INSERT INTO media (key, filename, mime, size, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(key, filename, mime, buf.length, now())
    .run();
  return json({ id: r.meta.last_row_id, key, filename, mime, size: buf.length, url: `/media/${key}` }, 201);
}

export async function deleteMedia(env, id) {
  const row = await env.DB.prepare("SELECT key FROM media WHERE id = ?").bind(id).first();
  if (!row) throw new HttpError(404, "Nie znaleziono pliku");
  await env.MEDIA.delete(row.key);
  await env.DB.prepare("DELETE FROM media WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

function objectHeaders(obj, extra = {}) {
  const h = new Headers();
  h.set("Content-Type", obj.httpMetadata?.contentType || "application/octet-stream");
  h.set("Cache-Control", "public, max-age=31536000, immutable");
  h.set("ETag", obj.httpEtag);
  // A stored file must never be able to run as a page on our origin.
  h.set("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  for (const [k, v] of Object.entries(extra)) h.set(k, v);
  return h;
}

export async function serveMedia(request, env, key) {
  if (!KEY_RE.test(key)) throw new HttpError(404, "Nie znaleziono");
  if (request.method !== "GET" && request.method !== "HEAD") throw new HttpError(405, "Metoda niedozwolona");
  const obj = await env.MEDIA.get(key, { onlyIf: request.headers });
  if (!obj) throw new HttpError(404, "Nie znaleziono");
  if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers: objectHeaders(obj) });
  return new Response(request.method === "HEAD" ? null : obj.body, { headers: objectHeaders(obj) });
}

// /dl/<doc id> — counts the download and sends the PDF as an attachment.
export async function downloadDoc(request, env, idStr) {
  const id = parseId(idStr);
  const doc = await env.DB.prepare(
    "SELECT d.id, d.title, d.version, d.file, m.filename FROM docs d LEFT JOIN media m ON m.key = d.file WHERE d.id = ? AND d.published = 1",
  ).bind(id).first();
  if (!doc) throw new HttpError(404, "Nie znaleziono dokumentu");
  const obj = await env.MEDIA.get(doc.file);
  if (!obj) throw new HttpError(404, "Plik nie istnieje");
  await env.DB.prepare("UPDATE docs SET downloads = downloads + 1 WHERE id = ?").bind(id).run();
  const base = `${doc.title}${doc.version ? " " + doc.version : ""}`.replace(/[^\p{L}\p{N}._ -]+/gu, "_").trim() || "dokument";
  const ascii = base.normalize("NFD").replace(/[^\x20-\x7e]/g, "").replace(/["\\]/g, "") || "document";
  return new Response(obj.body, {
    headers: objectHeaders(obj, {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename="${ascii}.pdf"; filename*=UTF-8''${encodeURIComponent(base)}.pdf`,
    }),
  });
}
