// Admin API. Every route except /login requires a valid session (see auth.js).
import { HttpError, json, now, readJson, parseId } from "./http.js";
import { login, logout, requireAdmin } from "./auth.js";
import { appKeys, decryptText } from "./crypto.js";
import { getSettings, setSettingStmt, V, validate, slugify } from "./db.js";
import { uploadMedia, deleteMedia } from "./media.js";

const LINK_KINDS = ["discord", "reddit", "github", "youtube", "mastodon", "x", "matrix", "telegram", "website"];

// Simple resources share generic CRUD. Table names come from this constant only.
const RESOURCES = {
  docs: {
    table: "docs",
    order: "position ASC, id DESC",
    created: true,
    schema: {
      title: V.str(200, { required: true, multiline: false }),
      description: V.str(2000),
      version: V.str(40, { multiline: false }),
      file: V.media({ required: true, kind: "pdf" }),
      position: V.int(-9999, 9999),
      published: V.bool(),
    },
  },
  gallery: {
    table: "gallery",
    order: "position ASC, id DESC",
    created: true,
    schema: {
      image: V.media({ required: true, kind: "image" }),
      title: V.str(200, { multiline: false }),
      caption: V.str(1000),
      position: V.int(-9999, 9999),
    },
  },
  links: {
    table: "links",
    order: "position ASC, id ASC",
    created: false,
    schema: {
      label: V.str(80, { required: true, multiline: false }),
      url: V.url({ required: true }),
      kind: V.oneOf(LINK_KINDS, "website"),
      position: V.int(-9999, 9999),
      visible: V.bool(),
    },
  },
};

const POST_SCHEMA = {
  title: V.str(200, { required: true, multiline: false }),
  slug: V.str(80, { multiline: false }),
  summary: V.str(600),
  body: V.str(200_000),
  cover: V.media({ kind: "image" }),
  published: V.bool(),
  allow_comments: V.bool(),
};

const POLL_SCHEMA = {
  title: V.str(200, { required: true, multiline: false }),
  description: V.str(3000),
  image: V.media({ kind: "image" }),
  status: V.oneOf(["draft", "open", "closed"], "draft"),
  show_results: V.bool(),
  closes_at: V.timestamp(),
};

const OPTION_SCHEMA = {
  label: V.str(200, { required: true, multiline: false }),
  image: V.media({ kind: "image" }),
};

export async function handleAdmin(request, env, seg) {
  const method = request.method;
  const [a, b, c] = seg;

  if (a === "login" && !b && method === "POST") return login(request, env);

  const session = await requireAdmin(request, env);

  if (a === "me" && method === "GET") return json({ ok: true, totp: !!env.ADMIN_TOTP_SECRET });
  if (a === "logout" && method === "POST") return logout(request, env, session, false);
  if (a === "logout-all" && method === "POST") return logout(request, env, session, true);
  if (a === "stats" && method === "GET") return stats(env);

  if (a === "settings" && !b) {
    if (method === "GET") return json(await getSettings(env));
    if (method === "PUT") return saveSettings(request, env);
  }

  if (a === "media") {
    if (!b && method === "GET") {
      const { results } = await env.DB.prepare("SELECT * FROM media ORDER BY id DESC").all();
      return json(results);
    }
    if (!b && method === "POST") return uploadMedia(request, env);
    if (b && method === "DELETE") return deleteMedia(env, parseId(b));
  }

  if (a === "posts") return posts(request, env, method, b);
  if (a === "polls") return polls(request, env, method, b, c);
  if (a === "comments") return comments(request, env, method, b, c);

  if (a === "bans") {
    if (!b && method === "GET") {
      const { results } = await env.DB.prepare(
        `SELECT b.ip_hash, b.reason, b.created_at,
                (SELECT COUNT(*) FROM comments c WHERE c.ip_hash = b.ip_hash) AS comments
         FROM bans b ORDER BY b.created_at DESC`,
      ).all();
      return json(results);
    }
    if (b && method === "DELETE") {
      if (!/^[a-f0-9]{64}$/.test(b)) throw new HttpError(400, "Niepoprawny identyfikator");
      await env.DB.prepare("DELETE FROM bans WHERE ip_hash = ?").bind(b).run();
      return json({ ok: true });
    }
  }

  if (RESOURCES[a]) return crud(request, env, RESOURCES[a], method, b);

  throw new HttpError(404, "Nie znaleziono");
}

// --- Generic CRUD --------------------------------------------------------

async function crud(request, env, res, method, idStr) {
  if (!idStr && method === "GET") {
    const { results } = await env.DB.prepare(`SELECT * FROM ${res.table} ORDER BY ${res.order}`).all();
    return json(results);
  }
  if (!idStr && method === "POST") {
    const data = validate(res.schema, await readJson(request));
    if (res.created) data.created_at = now();
    const cols = Object.keys(data);
    const r = await env.DB.prepare(
      `INSERT INTO ${res.table} (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
    ).bind(...cols.map((k) => data[k])).run();
    return json({ id: r.meta.last_row_id }, 201);
  }
  if (idStr) {
    const id = parseId(idStr);
    if (method === "PUT") {
      const data = validate(res.schema, await readJson(request));
      const cols = Object.keys(data);
      const r = await env.DB.prepare(`UPDATE ${res.table} SET ${cols.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
        .bind(...cols.map((k) => data[k]), id)
        .run();
      if (!r.meta.changes) throw new HttpError(404, "Nie znaleziono");
      return json({ ok: true });
    }
    if (method === "DELETE") {
      await env.DB.prepare(`DELETE FROM ${res.table} WHERE id = ?`).bind(id).run();
      return json({ ok: true });
    }
  }
  throw new HttpError(405, "Metoda niedozwolona");
}

// --- Posts ---------------------------------------------------------------

async function posts(request, env, method, idStr) {
  if (!idStr && method === "GET") {
    const { results } = await env.DB.prepare(
      `SELECT p.id, p.slug, p.title, p.published, p.published_at, p.updated_at, p.created_at,
              (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'pending') AS pending,
              (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'approved') AS approved
       FROM posts p ORDER BY p.created_at DESC`,
    ).all();
    return json(results);
  }

  const save = async (id) => {
    const data = validate(POST_SCHEMA, await readJson(request));
    data.slug = slugify(data.slug || data.title);
    const t = now();
    try {
      if (!id) {
        const r = await env.DB.prepare(
          `INSERT INTO posts (slug, title, summary, body, cover, published, allow_comments, published_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(data.slug, data.title, data.summary, data.body, data.cover, data.published, data.allow_comments,
          data.published ? t : null, t, t).run();
        return json({ id: r.meta.last_row_id, slug: data.slug }, 201);
      }
      const r = await env.DB.prepare(
        `UPDATE posts SET slug = ?, title = ?, summary = ?, body = ?, cover = ?, published = ?, allow_comments = ?,
                published_at = CASE WHEN ? = 1 THEN COALESCE(published_at, ?) ELSE published_at END,
                updated_at = ?
         WHERE id = ?`,
      ).bind(data.slug, data.title, data.summary, data.body, data.cover, data.published, data.allow_comments,
        data.published, t, t, id).run();
      if (!r.meta.changes) throw new HttpError(404, "Nie znaleziono wpisu");
      return json({ ok: true, slug: data.slug });
    } catch (err) {
      if (String(err.message).includes("UNIQUE")) throw new HttpError(409, "Wpis o takim adresie (slug) już istnieje");
      throw err;
    }
  };

  if (!idStr && method === "POST") return save(null);
  if (idStr) {
    const id = parseId(idStr);
    if (method === "GET") {
      const post = await env.DB.prepare("SELECT * FROM posts WHERE id = ?").bind(id).first();
      if (!post) throw new HttpError(404, "Nie znaleziono wpisu");
      return json(post);
    }
    if (method === "PUT") return save(id);
    if (method === "DELETE") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM comments WHERE post_id = ?").bind(id),
        env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id),
      ]);
      return json({ ok: true });
    }
  }
  throw new HttpError(405, "Metoda niedozwolona");
}

// --- Polls ---------------------------------------------------------------

function readOptions(input) {
  if (!Array.isArray(input.options)) throw new HttpError(400, "Brak opcji ankiety");
  if (input.options.length < 2 || input.options.length > 30) throw new HttpError(400, "Ankieta musi mieć od 2 do 30 opcji");
  return input.options.map((o, i) => {
    if (!o || typeof o !== "object") throw new HttpError(400, "Niepoprawna opcja");
    const v = validate(OPTION_SCHEMA, o);
    v.id = o.id ? parseId(o.id) : null;
    v.position = i;
    return v;
  });
}

async function polls(request, env, method, idStr, action) {
  if (!idStr && method === "GET") {
    const { results: list } = await env.DB.prepare("SELECT * FROM polls ORDER BY created_at DESC").all();
    const { results: opts } = await env.DB.prepare(
      `SELECT o.*, (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id) AS votes
       FROM poll_options o ORDER BY o.position ASC, o.id ASC`,
    ).all();
    return json(list.map((p) => ({ ...p, options: opts.filter((o) => o.poll_id === p.id) })));
  }

  if (!idStr && method === "POST") {
    const input = await readJson(request);
    const data = validate(POLL_SCHEMA, input);
    const options = readOptions(input);
    const r = await env.DB.prepare(
      "INSERT INTO polls (title, description, image, status, show_results, closes_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    ).bind(data.title, data.description, data.image, data.status, data.show_results, data.closes_at, now()).run();
    const pollId = r.meta.last_row_id;
    await env.DB.batch(options.map((o) =>
      env.DB.prepare("INSERT INTO poll_options (poll_id, label, image, position) VALUES (?, ?, ?, ?)")
        .bind(pollId, o.label, o.image, o.position)));
    return json({ id: pollId }, 201);
  }

  if (!idStr) throw new HttpError(405, "Metoda niedozwolona");
  const id = parseId(idStr);

  if (action === "reset" && method === "POST") {
    await env.DB.prepare("DELETE FROM poll_votes WHERE poll_id = ?").bind(id).run();
    return json({ ok: true });
  }

  if (!action && method === "PUT") {
    const input = await readJson(request);
    const data = validate(POLL_SCHEMA, input);
    const options = readOptions(input);
    const { results: existing } = await env.DB.prepare("SELECT id FROM poll_options WHERE poll_id = ?").bind(id).all();
    const existingIds = new Set(existing.map((o) => o.id));
    const keep = new Set(options.filter((o) => o.id && existingIds.has(o.id)).map((o) => o.id));
    const stmts = [
      env.DB.prepare("UPDATE polls SET title = ?, description = ?, image = ?, status = ?, show_results = ?, closes_at = ? WHERE id = ?")
        .bind(data.title, data.description, data.image, data.status, data.show_results, data.closes_at, id),
    ];
    for (const oldId of existingIds) {
      if (!keep.has(oldId)) {
        stmts.push(env.DB.prepare("DELETE FROM poll_votes WHERE option_id = ?").bind(oldId));
        stmts.push(env.DB.prepare("DELETE FROM poll_options WHERE id = ?").bind(oldId));
      }
    }
    for (const o of options) {
      if (o.id && keep.has(o.id)) {
        stmts.push(env.DB.prepare("UPDATE poll_options SET label = ?, image = ?, position = ? WHERE id = ? AND poll_id = ?")
          .bind(o.label, o.image, o.position, o.id, id));
      } else {
        stmts.push(env.DB.prepare("INSERT INTO poll_options (poll_id, label, image, position) VALUES (?, ?, ?, ?)")
          .bind(id, o.label, o.image, o.position));
      }
    }
    await env.DB.batch(stmts);
    return json({ ok: true });
  }

  if (!action && method === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM poll_votes WHERE poll_id = ?").bind(id),
      env.DB.prepare("DELETE FROM poll_options WHERE poll_id = ?").bind(id),
      env.DB.prepare("DELETE FROM polls WHERE id = ?").bind(id),
    ]);
    return json({ ok: true });
  }
  throw new HttpError(405, "Metoda niedozwolona");
}

// --- Comments & moderation ----------------------------------------------

async function comments(request, env, method, idStr, action) {
  if (!idStr && method === "GET") {
    const url = new URL(request.url);
    const status = url.searchParams.get("status") || "pending";
    const where = ["pending", "approved", "spam"].includes(status) ? "WHERE c.status = ?" : "";
    const stmt = env.DB.prepare(
      `SELECT c.id, c.author, c.email_enc, c.body, c.status, c.spam_reason, c.ip_hash, c.created_at,
              p.title AS post_title, p.slug AS post_slug,
              EXISTS (SELECT 1 FROM bans b WHERE b.ip_hash = c.ip_hash) AS banned,
              (SELECT COUNT(*) FROM comments x WHERE x.ip_hash = c.ip_hash) AS from_same
       FROM comments c JOIN posts p ON p.id = c.post_id ${where}
       ORDER BY c.created_at DESC LIMIT 300`,
    );
    const { results } = await (where ? stmt.bind(status) : stmt).all();
    const { aes } = await appKeys(env);
    for (const r of results) {
      r.email = r.email_enc ? await decryptText(aes, r.email_enc) : null;
      delete r.email_enc;
    }
    return json(results);
  }

  if (idStr === "purge-spam" && method === "POST") {
    const r = await env.DB.prepare("DELETE FROM comments WHERE status = 'spam'").run();
    return json({ deleted: r.meta.changes });
  }

  if (!idStr) throw new HttpError(405, "Metoda niedozwolona");
  const id = parseId(idStr);

  if (!action && method === "PATCH") {
    const input = await readJson(request, 1000);
    const status = V.oneOf(["pending", "approved", "spam"])(input.status, "status");
    if (!status) throw new HttpError(400, "Brak statusu");
    await env.DB.prepare("UPDATE comments SET status = ? WHERE id = ?").bind(status, id).run();
    return json({ ok: true });
  }

  if (!action && method === "DELETE") {
    await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }

  // Ban the author (by IP hash); optionally delete everything they posted.
  if (action === "ban" && method === "POST") {
    const input = await readJson(request, 2000);
    const reason = V.str(300, { multiline: false })(input.reason, "powód");
    const row = await env.DB.prepare("SELECT ip_hash FROM comments WHERE id = ?").bind(id).first();
    if (!row) throw new HttpError(404, "Nie znaleziono komentarza");
    const stmts = [
      env.DB.prepare("INSERT OR REPLACE INTO bans (ip_hash, reason, created_at) VALUES (?, ?, ?)").bind(row.ip_hash, reason, now()),
    ];
    if (input.delete_all) stmts.push(env.DB.prepare("DELETE FROM comments WHERE ip_hash = ?").bind(row.ip_hash));
    else stmts.push(env.DB.prepare("UPDATE comments SET status = 'spam', spam_reason = 'zbanowany autor' WHERE ip_hash = ? AND status != 'approved'").bind(row.ip_hash));
    await env.DB.batch(stmts);
    return json({ ok: true });
  }
  throw new HttpError(405, "Metoda niedozwolona");
}

// --- Settings & stats ----------------------------------------------------

async function saveSettings(request, env) {
  const data = validate(
    {
      comments_enabled: V.bool(),
      comments_moderation: V.oneOf(["manual", "auto"], "manual"),
      spam_words: V.str(10_000),
      max_links: V.int(0, 50),
    },
    await readJson(request),
  );
  await env.DB.batch(Object.entries(data).map(([k, v]) => setSettingStmt(env, k, v)));
  return json({ ok: true });
}

async function stats(env) {
  const q = (sql) => env.DB.prepare(sql);
  const [posts, pending, spam, polls, votes, docs, downloads, media, bans] = await env.DB.batch([
    q("SELECT COUNT(*) AS n FROM posts"),
    q("SELECT COUNT(*) AS n FROM comments WHERE status = 'pending'"),
    q("SELECT COUNT(*) AS n FROM comments WHERE status = 'spam'"),
    q("SELECT COUNT(*) AS n FROM polls WHERE status = 'open'"),
    q("SELECT COUNT(*) AS n FROM poll_votes"),
    q("SELECT COUNT(*) AS n FROM docs"),
    q("SELECT COALESCE(SUM(downloads), 0) AS n FROM docs"),
    q("SELECT COUNT(*) AS n FROM media"),
    q("SELECT COUNT(*) AS n FROM bans"),
  ]);
  const n = (r) => r.results[0].n;
  return json({
    posts: n(posts), pending: n(pending), spam: n(spam), openPolls: n(polls), votes: n(votes),
    docs: n(docs), downloads: n(downloads), media: n(media), bans: n(bans),
  });
}
