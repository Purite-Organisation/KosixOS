// Public, unauthenticated API: blog, comments, polls, docs, gallery, links.
import { HttpError, json, now, readJson, assertSameOrigin, parseId, clientIp } from "./http.js";
import { appKeys, encryptText, hmacHex } from "./crypto.js";
import { getSettings, countEvents, eventStmt, ipHash, isBanned, V, validate } from "./db.js";

const SHORT_CACHE = { "Cache-Control": "public, max-age=30" };

export async function handlePublic(request, env, url, seg) {
  const method = request.method;
  const [a, b, c, d] = seg;

  if (a === "config" && !b && method === "GET") {
    const s = await getSettings(env);
    return json({ turnstileSiteKey: env.TURNSTILE_SITE_KEY || "", commentsEnabled: s.comments_enabled === "1" });
  }

  if (a === "posts") {
    if (!b && method === "GET") return listPosts(env, url);
    if (b && !c && method === "GET") return getPost(env, b);
    if (b && c === "comments" && !d) {
      if (method === "GET") return listComments(env, b);
      if (method === "POST") return addComment(request, env, b);
    }
  }

  if (a === "polls") {
    if (!b && method === "GET") return listPolls(request, env);
    if (b && c === "vote" && !d && method === "POST") return vote(request, env, parseId(b));
  }

  if (a === "docs" && !b && method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT d.id, d.title, d.description, d.version, d.downloads, d.created_at, m.size
       FROM docs d LEFT JOIN media m ON m.key = d.file
       WHERE d.published = 1 ORDER BY d.position ASC, d.id DESC`,
    ).all();
    return json(results, 200, SHORT_CACHE);
  }

  if (a === "gallery" && !b && method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, image, title, caption FROM gallery ORDER BY position ASC, id DESC",
    ).all();
    return json(results, 200, SHORT_CACHE);
  }

  if (a === "links" && !b && method === "GET") {
    const { results } = await env.DB.prepare(
      "SELECT id, label, url, kind FROM links WHERE visible = 1 ORDER BY position ASC, id ASC",
    ).all();
    return json(results, 200, SHORT_CACHE);
  }

  throw new HttpError(404, "Nie znaleziono");
}

// --- Blog ----------------------------------------------------------------

async function listPosts(env, url) {
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") || "10", 10) || 10, 1), 50);
  const offset = Math.max(parseInt(url.searchParams.get("offset") || "0", 10) || 0, 0);
  const { results } = await env.DB.prepare(
    `SELECT p.slug, p.title, p.summary, p.cover, p.published_at,
            (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'approved') AS comments
     FROM posts p WHERE p.published = 1 ORDER BY p.published_at DESC LIMIT ? OFFSET ?`,
  ).bind(limit + 1, offset).all();
  return json({ posts: results.slice(0, limit), more: results.length > limit }, 200, SHORT_CACHE);
}

async function getPost(env, slug) {
  const post = await env.DB.prepare(
    `SELECT id, slug, title, summary, body, cover, published_at, updated_at, allow_comments
     FROM posts WHERE slug = ? AND published = 1`,
  ).bind(slug).first();
  if (!post) throw new HttpError(404, "Nie znaleziono wpisu");
  delete post.id;
  return json(post, 200, SHORT_CACHE);
}

async function listComments(env, slug) {
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.author, c.body, c.created_at FROM comments c
     JOIN posts p ON p.id = c.post_id
     WHERE p.slug = ? AND p.published = 1 AND c.status = 'approved'
     ORDER BY c.created_at ASC LIMIT 500`,
  ).bind(slug).all();
  return json(results);
}

async function verifyTurnstile(env, token, request) {
  if (!env.TURNSTILE_SECRET) return true;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  form.append("remoteip", clientIp(request));
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  return data.success === true;
}

async function addComment(request, env, slug) {
  assertSameOrigin(request);
  const post = await env.DB.prepare("SELECT id, allow_comments FROM posts WHERE slug = ? AND published = 1").bind(slug).first();
  if (!post) throw new HttpError(404, "Nie znaleziono wpisu");
  const settings = await getSettings(env);
  if (settings.comments_enabled !== "1" || !post.allow_comments) throw new HttpError(403, "Komentarze są wyłączone");

  const ip = await ipHash(env, request);
  if (await isBanned(env, ip)) throw new HttpError(403, "Nie możesz dodawać komentarzy.");
  if ((await countEvents(env, "comment", ip, 600)) >= 3) {
    throw new HttpError(429, "Za dużo komentarzy w krótkim czasie. Odczekaj kilka minut.");
  }

  const input = await readJson(request, 20_000);
  const data = validate(
    {
      author: V.str(60, { required: true, multiline: false, min: 2 }),
      email: V.str(200, { multiline: false }),
      body: V.str(4000, { required: true, min: 2 }),
    },
    input,
  );
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw new HttpError(400, "Niepoprawny e-mail");
  if (!(await verifyTurnstile(env, input.turnstile, request))) throw new HttpError(400, "Weryfikacja antyspamowa nie powiodła się");

  let status = settings.comments_moderation === "auto" ? "approved" : "pending";
  let reason = null;
  const text = `${data.author} ${data.body}`.toLowerCase();
  const elapsed = Number(input.elapsed) || 0;
  const spamWords = settings.spam_words.split("\n").map((w) => w.trim().toLowerCase()).filter(Boolean);
  const hitWord = spamWords.find((w) => text.includes(w));
  const links = (data.body.match(/https?:\/\/|www\./gi) || []).length;

  if (input.website) [status, reason] = ["spam", "honeypot"];
  else if (elapsed < 3000) [status, reason] = ["spam", "wysłany zbyt szybko (bot?)"];
  else if (hitWord) [status, reason] = ["spam", `słowo: ${hitWord}`];
  else if (links > parseInt(settings.max_links, 10)) [status, reason] = ["pending", `za dużo linków (${links})`];

  const { aes } = await appKeys(env);
  const emailEnc = data.email ? await encryptText(aes, data.email) : null;
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO comments (post_id, author, email_enc, body, status, spam_reason, ip_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(post.id, data.author, emailEnc, data.body, status, reason, ip, now()),
    eventStmt(env, "comment", ip),
  ]);
  // Spam is reported as "pending" so bots learn nothing.
  return json({ status: status === "approved" ? "approved" : "pending" }, 201);
}

// --- Polls ---------------------------------------------------------------

function effectiveStatus(p) {
  if (p.status === "open" && p.closes_at && p.closes_at <= now()) return "closed";
  return p.status;
}

async function listPolls(request, env) {
  const { results: polls } = await env.DB.prepare(
    "SELECT id, title, description, image, status, show_results, closes_at, created_at FROM polls WHERE status != 'draft' ORDER BY created_at DESC",
  ).all();
  if (!polls.length) return json([]);
  const { results: options } = await env.DB.prepare(
    `SELECT o.id, o.poll_id, o.label, o.image,
            (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id) AS votes
     FROM poll_options o JOIN polls p ON p.id = o.poll_id
     WHERE p.status != 'draft' ORDER BY o.position ASC, o.id ASC`,
  ).all();

  const { hmac } = await appKeys(env);
  const ip = clientIp(request);
  const hashes = await Promise.all(polls.map((p) => hmacHex(hmac, `poll:${p.id}:${ip}`)));
  const { results: mine } = await env.DB.prepare(
    `SELECT poll_id, option_id FROM poll_votes WHERE voter_hash IN (${hashes.map(() => "?").join(",")})`,
  ).bind(...hashes).all();
  const voted = new Map(mine.map((r) => [r.poll_id, r.option_id]));

  const out = polls.map((p) => {
    const status = effectiveStatus(p);
    const myVote = voted.get(p.id) ?? null;
    const reveal = status === "closed" || (p.show_results && myVote !== null);
    const opts = options.filter((o) => o.poll_id === p.id);
    return {
      id: p.id,
      title: p.title,
      description: p.description,
      image: p.image,
      status,
      closes_at: p.closes_at,
      created_at: p.created_at,
      voted: myVote,
      total: reveal ? opts.reduce((s, o) => s + o.votes, 0) : null,
      options: opts.map((o) => ({ id: o.id, label: o.label, image: o.image, votes: reveal ? o.votes : null })),
    };
  });
  return json(out);
}

async function vote(request, env, pollId) {
  assertSameOrigin(request);
  const poll = await env.DB.prepare("SELECT id, status, closes_at FROM polls WHERE id = ?").bind(pollId).first();
  if (!poll || poll.status === "draft") throw new HttpError(404, "Nie znaleziono ankiety");
  if (effectiveStatus(poll) !== "open") throw new HttpError(409, "Głosowanie jest zamknięte");

  const ip = await ipHash(env, request);
  if (await isBanned(env, ip)) throw new HttpError(403, "Nie możesz głosować.");
  if ((await countEvents(env, "vote", ip, 3600)) >= 30) throw new HttpError(429, "Za dużo głosów. Spróbuj później.");

  const input = await readJson(request, 1000);
  const optionId = parseId(input.option_id);
  const opt = await env.DB.prepare("SELECT id FROM poll_options WHERE id = ? AND poll_id = ?").bind(optionId, pollId).first();
  if (!opt) throw new HttpError(400, "Niepoprawna opcja");

  const { hmac } = await appKeys(env);
  const voter = await hmacHex(hmac, `poll:${pollId}:${clientIp(request)}`);
  const r = await env.DB.prepare(
    "INSERT OR IGNORE INTO poll_votes (poll_id, voter_hash, option_id, created_at) VALUES (?, ?, ?, ?)",
  ).bind(pollId, voter, optionId, now()).run();
  if (!r.meta.changes) throw new HttpError(409, "Już oddano głos w tej ankiecie");
  await eventStmt(env, "vote", ip).run();
  return json({ ok: true }, 201);
}
