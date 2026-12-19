// Shared HTTP helpers for the KosixOS worker.

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const now = () => Math.floor(Date.now() / 1000);

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

export async function readJson(request, maxBytes = 300_000) {
  const ct = request.headers.get("Content-Type") || "";
  if (!ct.includes("application/json")) throw new HttpError(415, "Oczekiwano JSON");
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "Za duże żądanie");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new HttpError(400, "Niepoprawny JSON");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new HttpError(400, "Niepoprawny JSON");
  }
  return value;
}

export function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "0.0.0.0";
}

// Rejects cross-site requests: every state-changing call must come from our own origin.
export function assertSameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin || origin !== new URL(request.url).origin) {
    throw new HttpError(403, "Niedozwolone źródło żądania");
  }
}

export function parseId(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, "Niepoprawne ID");
  return n;
}
