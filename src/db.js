// Settings, rate limiting and validation helpers backed by D1.
import { HttpError, now, clientIp } from "./http.js";
import { appKeys, hmacHex } from "./crypto.js";

export const SETTING_DEFAULTS = {
  comments_enabled: "1",
  comments_moderation: "manual", // manual | auto
  spam_words: "casino\nviagra\ncrypto giveaway\nfree money\nloan offer",
  max_links: "2",
};

export async function getSettings(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
  const out = { ...SETTING_DEFAULTS };
  for (const r of results) out[r.key] = r.value;
  return out;
}

export async function getSetting(env, key) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  return row ? row.value : SETTING_DEFAULTS[key] ?? null;
}

export function setSettingStmt(env, key, value) {
  return env.DB.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).bind(key, String(value));
}

// --- Rate limiting -------------------------------------------------------

export async function countEvents(env, bucket, key, windowSec) {
  const row = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM rate_events WHERE bucket = ? AND key = ? AND ts > ?",
  ).bind(bucket, key, now() - windowSec).first();
  return row ? row.n : 0;
}

export function eventStmt(env, bucket, key) {
  return env.DB.prepare("INSERT INTO rate_events (bucket, key, ts) VALUES (?, ?, ?)").bind(bucket, key, now());
}

// Visitor IPs are never stored in plain text: only a keyed HMAC of them.
export async function ipHash(env, request, scope = "ip") {
  const { hmac } = await appKeys(env);
  return hmacHex(hmac, `${scope}:${clientIp(request)}`);
}

export async function isBanned(env, hash) {
  const row = await env.DB.prepare("SELECT 1 AS b FROM bans WHERE ip_hash = ?").bind(hash).first();
  return !!row;
}

// --- Validation ----------------------------------------------------------

const MEDIA_KEY = /^[a-z0-9]+-[a-f0-9]{16}\.(png|jpg|gif|webp|pdf)$/;

function bad(name, msg) {
  return new HttpError(400, `Pole „${name}”: ${msg}`);
}

export const V = {
  str(max, { required = false, multiline = true, min = 0 } = {}) {
    return (v, name) => {
      if (v === undefined || v === null) v = "";
      if (typeof v !== "string") throw bad(name, "musi być tekstem");
      v = v.replace(/\r\n/g, "\n").trim();
      if (!multiline) v = v.replace(/[\n\t]+/g, " ");
      if (required && !v) throw bad(name, "jest wymagane");
      if (v && v.length < min) throw bad(name, `minimum ${min} znaków`);
      if (v.length > max) throw bad(name, `maksymalnie ${max} znaków`);
      return v;
    };
  },
  int(min = -1e9, max = 1e9) {
    return (v, name) => {
      const n = Number(v ?? 0);
      if (!Number.isInteger(n) || n < min || n > max) throw bad(name, `liczba ${min}–${max}`);
      return n;
    };
  },
  bool() {
    return (v) => (v === true || v === 1 || v === "1" || v === "true" ? 1 : 0);
  },
  oneOf(list, def) {
    return (v, name) => {
      if (v === undefined || v === null || v === "") return def;
      if (!list.includes(v)) throw bad(name, `dozwolone: ${list.join(", ")}`);
      return v;
    };
  },
  url({ required = false } = {}) {
    return (v, name) => {
      if (!v) {
        if (required) throw bad(name, "jest wymagane");
        return "";
      }
      if (typeof v !== "string" || v.length > 500) throw bad(name, "niepoprawny adres");
      let u;
      try {
        u = new URL(v.trim());
      } catch {
        throw bad(name, "niepoprawny adres URL");
      }
      if (u.protocol !== "https:" && u.protocol !== "http:") throw bad(name, "tylko http(s)");
      return u.toString();
    };
  },
  media({ required = false, kind = "any" } = {}) {
    return (v, name) => {
      if (!v) {
        if (required) throw bad(name, "wybierz plik");
        return null;
      }
      if (typeof v !== "string" || !MEDIA_KEY.test(v)) throw bad(name, "niepoprawny plik");
      if (kind === "pdf" && !v.endsWith(".pdf")) throw bad(name, "wymagany plik PDF");
      if (kind === "image" && v.endsWith(".pdf")) throw bad(name, "wymagany obraz");
      return v;
    };
  },
  timestamp() {
    return (v, name) => {
      if (v === undefined || v === null || v === "") return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 4102444800) throw bad(name, "niepoprawna data");
      return n;
    };
  },
};

export function validate(schema, input) {
  const out = {};
  for (const [k, fn] of Object.entries(schema)) out[k] = fn(input[k], k);
  return out;
}

export function slugify(text) {
  const s = text
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return s || `wpis-${now()}`;
}
