// Single blog post with comments.
(function () {
  "use strict";
  const { el, api, t, fmtDate, mediaUrl } = window.KX;

  window.KX.addDict({
    en: {
      comments_title: "Comments", comments_closed: "Comments are closed for this post.", no_comments: "No comments yet — be the first.",
      f_name: "Name *", f_email: "E-mail (optional, never shown)", f_comment: "Comment *", f_send: "Post comment",
      c_sending: "Sending…", c_ok: "Thanks! Your comment is visible now.", c_pending: "Thanks! Your comment will appear after moderation.",
      c_fill: "Fill in your name and comment.", not_found: "Post not found.", updated: "updated",
    },
    pl: {
      comments_title: "Komentarze", comments_closed: "Komentarze pod tym wpisem są wyłączone.", no_comments: "Brak komentarzy — bądź pierwszy.",
      f_name: "Imię / nick *", f_email: "E-mail (opcjonalny, nigdy nie jest pokazywany)", f_comment: "Komentarz *", f_send: "Dodaj komentarz",
      c_sending: "Wysyłanie…", c_ok: "Dzięki! Komentarz jest już widoczny.", c_pending: "Dzięki! Komentarz pojawi się po zatwierdzeniu przez moderację.",
      c_fill: "Uzupełnij imię i treść komentarza.", not_found: "Nie znaleziono wpisu.", updated: "aktualizacja",
    },
  });

  const m = location.pathname.match(/^\/blog\/([a-z0-9-]+)\/?$/);
  const slug = m ? m[1] : new URLSearchParams(location.search).get("slug");
  const root = document.getElementById("post");
  const loadedAt = Date.now();
  let post = null;
  let comments = [];

  function renderPost() {
    const meta = fmtDate(post.published_at) +
      (post.updated_at && post.updated_at - post.published_at > 86400 ? ` • ${t("updated")} ${fmtDate(post.updated_at)}` : "");
    const body = el("div", { class: "prose" });
    body.innerHTML = window.KXMarkdown.render(post.body); // renderer escapes all input
    root.replaceChildren(
      el("div", { class: "page-head" },
        el("div", { class: "post-meta" }, meta),
        el("h1", {}, post.title),
        post.summary && el("p", {}, post.summary)),
      post.cover ? el("img", { class: "post-cover", src: mediaUrl(post.cover), alt: "" }) : "",
      body);
  }

  function renderComments() {
    const list = document.getElementById("commentList");
    if (!comments.length) {
      list.replaceChildren(el("p", { class: "muted small" }, t("no_comments")));
      return;
    }
    list.replaceChildren(...comments.map((c) => el("div", { class: "comment" },
      el("div", { class: "comment-head" }, el("strong", {}, c.author), el("span", {}, fmtDate(c.created_at))),
      el("div", { class: "comment-body" }, c.body))));
  }

  function setupTurnstile(siteKey) {
    if (!siteKey) return;
    document.getElementById("turnstileBox").append(el("div", { class: "cf-turnstile", "data-sitekey": siteKey, "data-theme": "dark" }));
    document.head.append(el("script", { src: "https://challenges.cloudflare.com/turnstile/v0/api.js", async: true, defer: true }));
  }

  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    const status = document.getElementById("commentStatus");
    const button = form.querySelector("button[type=submit]");
    const data = Object.fromEntries(new FormData(form));
    if (!data.author.trim() || !data.body.trim()) {
      status.className = "form-status err";
      status.textContent = t("c_fill");
      return;
    }
    button.disabled = true;
    status.className = "form-status";
    status.textContent = t("c_sending");
    try {
      const res = await api(`/api/posts/${encodeURIComponent(slug)}/comments`, {
        json: {
          author: data.author, email: data.email, body: data.body, website: data.website,
          elapsed: Date.now() - loadedAt, turnstile: data["cf-turnstile-response"] || "",
        },
      });
      form.reset();
      status.className = "form-status ok";
      status.textContent = res.status === "approved" ? t("c_ok") : t("c_pending");
      if (res.status === "approved") {
        comments = await api(`/api/posts/${encodeURIComponent(slug)}/comments`);
        renderComments();
      }
    } catch (err) {
      status.className = "form-status err";
      status.textContent = err.message;
    } finally {
      button.disabled = false;
      if (window.turnstile) window.turnstile.reset();
    }
  }

  async function load() {
    if (!slug) {
      root.replaceChildren(el("p", { class: "notice" }, t("not_found")));
      return;
    }
    try {
      const [p, cfg] = await Promise.all([api(`/api/posts/${encodeURIComponent(slug)}`), api("/api/config")]);
      post = p;
      document.title = `${post.title} — KosixOS`;
      renderPost();
      comments = await api(`/api/posts/${encodeURIComponent(slug)}/comments`);
      renderComments();
      document.getElementById("commentsSection").hidden = false;
      if (cfg.commentsEnabled && post.allow_comments) {
        setupTurnstile(cfg.turnstileSiteKey);
        document.getElementById("commentForm").addEventListener("submit", submit);
      } else {
        document.getElementById("commentForm").hidden = true;
        document.getElementById("commentsClosed").hidden = false;
      }
    } catch (err) {
      root.replaceChildren(el("p", { class: "notice" }, err.status === 404 ? t("not_found") : t("load_error")));
    }
  }

  window.KX.onLang(() => {
    if (post) renderPost();
    if (post) renderComments();
  });
  load();
})();
