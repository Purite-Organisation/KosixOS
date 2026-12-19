// Admin authentication: PBKDF2 password + optional TOTP, server-side sessions,
// brute-force lockout and CSRF checks.
import { HttpError, json, now, readJson, getCookie, assertSameOrigin } from "./http.js";
import { verifyPassword, totpStep, sha256Hex, b64url, randomBytes } from "./crypto.js";
import { countEvents, eventStmt, ipHash, getSetting, setSettingStmt } from "./db.js";

const COOKIE = "__Host-kx_session";
const SESSION_TTL = 12 * 3600; // 12 h
const FAIL_WINDOW = 15 * 60;
const FAIL_LIMIT_IP = 5;
const FAIL_LIMIT_GLOBAL = 30;

function sessionCookie(token, maxAge) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export async function login(request, env) {
  assertSameOrigin(request);
  if (!env.ADMIN_PASSWORD_HASH) {
    throw new HttpError(503, "Panel nie jest skonfigurowany (brak sekretu ADMIN_PASSWORD_HASH).");
  }

  const ip = await ipHash(env, request);
  const [failsIp, failsAll] = await Promise.all([
    countEvents(env, "login_fail", ip, FAIL_WINDOW),
    countEvents(env, "login_fail", "*", FAIL_WINDOW),
  ]);
  if (failsIp >= FAIL_LIMIT_IP || failsAll >= FAIL_LIMIT_GLOBAL) {
    throw new HttpError(429, "Zbyt wiele nieudanych prób logowania. Spróbuj ponownie za 15 minut.");
  }

  const body = await readJson(request, 4096);
  const password = typeof body.password === "string" ? body.password : "";
  const code = typeof body.code === "string" ? body.code.replace(/\s/g, "") : "";

  let ok = password.length > 0 && password.length <= 256 && (await verifyPassword(password, env.ADMIN_PASSWORD_HASH));

  let step = null;
  if (env.ADMIN_TOTP_SECRET) {
    step = await totpStep(env.ADMIN_TOTP_SECRET, code, now());
    // Each code may be used only once (replay protection).
    const last = parseInt((await getSetting(env, "totp_last_step")) || "0", 10);
    if (step === null || step <= last) ok = false;
  }

  if (!ok) {
    await env.DB.batch([eventStmt(env, "login_fail", ip), eventStmt(env, "login_fail", "*")]);
    throw new HttpError(401, "Nieprawidłowe dane logowania.");
  }

  const token = b64url(randomBytes(32));
  const stmts = [
    env.DB.prepare("INSERT INTO sessions (token_hash, created_at, expires_at, ip_hash) VALUES (?, ?, ?, ?)")
      .bind(await sha256Hex(token), now(), now() + SESSION_TTL, ip),
    env.DB.prepare("DELETE FROM rate_events WHERE bucket = 'login_fail' AND key = ?").bind(ip),
  ];
  if (step !== null) stmts.push(setSettingStmt(env, "totp_last_step", step));
  await env.DB.batch(stmts);

  return json({ ok: true, expires_in: SESSION_TTL }, 200, { "Set-Cookie": sessionCookie(token, SESSION_TTL) });
}

// Returns the session hash; throws 401/403 otherwise. Mutating requests must
// also come from our origin and carry the X-KX-CSRF header (forces a CORS preflight).
export async function requireAdmin(request, env) {
  const token = getCookie(request, COOKIE);
  if (!token || token.length > 100) throw new HttpError(401, "Brak autoryzacji");
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare("SELECT token_hash FROM sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(hash, now())
    .first();
  if (!row) throw new HttpError(401, "Sesja wygasła — zaloguj się ponownie");
  if (request.method !== "GET" && request.method !== "HEAD") {
    assertSameOrigin(request);
    if (request.headers.get("X-KX-CSRF") !== "1") throw new HttpError(403, "Brak nagłówka CSRF");
  }
  return hash;
}

export async function logout(request, env, sessionHash, everywhere = false) {
  if (everywhere) await env.DB.prepare("DELETE FROM sessions").run();
  else await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(sessionHash).run();
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
}
