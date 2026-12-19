// KosixOS website worker: static site from ./public + API on D1 / R2.
import { HttpError, json, now } from "./http.js";
import { handlePublic } from "./public.js";
import { handleAdmin } from "./admin.js";
import { serveMedia, downloadDoc } from "./media.js";

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  "frame-src https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith("/api/admin/")) {
    return handleAdmin(request, env, path.slice("/api/admin/".length).split("/").filter(Boolean));
  }
  if (path.startsWith("/api/")) {
    return handlePublic(request, env, url, path.slice("/api/".length).split("/").filter(Boolean));
  }
  if (path.startsWith("/media/")) return serveMedia(request, env, path.slice("/media/".length));
  if (path.startsWith("/dl/")) return downloadDoc(request, env, path.slice("/dl/".length));

  // Pretty blog URLs: /blog/<slug> is rendered by post.html.
  if (/^\/blog\/[a-z0-9-]+\/?$/.test(path)) {
    return env.ASSETS.fetch(new Request(new URL("/post", url), request));
  }
  if (path === "/admin") return Response.redirect(new URL("/admin/", url), 301);

  return env.ASSETS.fetch(request);
}

function secure(response, url) {
  const res = new Response(response.body, response);
  const h = res.headers;
  if (!h.has("Content-Security-Policy")) h.set("Content-Security-Policy", CSP);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  if (url.protocol === "https:") h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api/admin")) {
    h.set("Cache-Control", "no-store");
    h.set("X-Robots-Tag", "noindex, nofollow");
  }
  return res;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let res;
    try {
      res = await route(request, env);
    } catch (err) {
      if (err instanceof HttpError) {
        res = json({ error: err.message }, err.status);
      } else {
        console.error(err);
        res = json({ error: "Błąd serwera" }, 500);
      }
    }
    return secure(res, url);
  },

  // Daily cleanup (see [triggers] in wrangler.toml).
  async scheduled(_event, env) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now()),
      env.DB.prepare("DELETE FROM rate_events WHERE ts < ?").bind(now() - 2 * 86400),
    ]);
  },
};
