// KosixOS admin panel. All user-supplied data is inserted as text, never as HTML.
(function () {
  "use strict";

  const app = document.getElementById("app");

  // ---------- helpers ----------------------------------------------------

  function h(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") node.className = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else if (k in node && typeof v !== "string") node[k] = v;
      else node.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) {
      if (kid === null || kid === undefined || kid === false) continue;
      node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  async function api(path, { method = "GET", body, form } = {}) {
    const init = { method, credentials: "same-origin", headers: { Accept: "application/json" } };
    if (method !== "GET") init.headers["X-KX-CSRF"] = "1";
    if (form) init.body = form;
    else if (body !== undefined) {
      init.body = JSON.stringify(body);
      init.headers["Content-Type"] = "application/json";
    }
    const res = await fetch(`/api/admin/${path}`, init);
    let data = null;
    try { data = await res.json(); } catch (_) { /* empty */ }
    if (res.status === 401 && path !== "login") {
      showLogin("Sesja wygasła — zaloguj się ponownie.");
      throw new Error("Sesja wygasła");
    }
    if (!res.ok) throw new Error((data && data.error) || `Błąd HTTP ${res.status}`);
    return data;
  }

  function toast(msg, kind = "ok") {
    const t = h("div", { class: `toast ${kind}` }, msg);
    document.getElementById("toasts").append(t);
    setTimeout(() => t.remove(), kind === "err" ? 6000 : 3000);
  }

  // Wraps an async action: disables the button, reports errors as toasts.
  function action(fn) {
    return async (e) => {
      const btn = e && e.currentTarget;
      if (btn) btn.disabled = true;
      try {
        await fn(e);
      } catch (err) {
        toast(err.message, "err");
      } finally {
        if (btn && btn.isConnected) btn.disabled = false;
      }
    };
  }

  const fmtDate = (ts) => (ts ? new Date(ts * 1000).toLocaleString("pl-PL", { dateStyle: "medium", timeStyle: "short" }) : "—");
  const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const mediaUrl = (key) => `/media/${key}`;
  const isPdf = (m) => m.mime === "application/pdf";

  function tsToLocal(ts) {
    if (!ts) return "";
    const d = new Date(ts * 1000);
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  const localToTs = (s) => (s ? Math.floor(new Date(s).getTime() / 1000) : null);

  let mediaCache = null;
  async function getMedia(force = false) {
    if (!mediaCache || force) mediaCache = await api("media");
    return mediaCache;
  }

  // ---------- form builder -------------------------------------------------

  function mediaSelect(value, kind, media) {
    const items = media.filter((m) => (kind === "pdf" ? isPdf(m) : kind === "image" ? !isPdf(m) : true));
    const select = h("select", { class: "input" },
      h("option", { value: "" }, kind === "pdf" ? "— wybierz PDF —" : "— brak —"),
      items.map((m) => h("option", { value: m.key, selected: m.key === value }, `${m.filename} (${fmtSize(m.size)})`)));
    if (value && !items.some((m) => m.key === value)) select.append(h("option", { value, selected: true }, `${value} (brak w bibliotece)`));
    const preview = h("img", { alt: "", hidden: true });
    const update = () => {
      preview.hidden = !select.value || kind === "pdf";
      if (!preview.hidden) preview.src = mediaUrl(select.value);
    };
    select.addEventListener("change", update);
    update();
    return { node: h("div", { class: "media-pick" }, select, preview), get: () => select.value || null };
  }

  function markdownEditor(value, media) {
    const ta = h("textarea", { class: "input", spellcheck: "true" });
    ta.value = value || "";
    const preview = h("div", { class: "md-preview prose", hidden: true });
    const insert = (text) => {
      const s = ta.selectionStart;
      ta.setRangeText(text, s, ta.selectionEnd, "end");
      ta.focus();
    };
    const imgSel = h("select", { class: "input" }, h("option", { value: "" }, "Wstaw obraz z biblioteki…"),
      media.filter((m) => !isPdf(m)).map((m) => h("option", { value: m.key }, m.filename)));
    imgSel.addEventListener("change", () => {
      if (!imgSel.value) return;
      const m = media.find((x) => x.key === imgSel.value);
      insert(`\n![${m.filename.replace(/[[\]]/g, "")}](${mediaUrl(m.key)})\n`);
      imgSel.value = "";
    });
    const pdfSel = h("select", { class: "input" }, h("option", { value: "" }, "Wstaw link do PDF…"),
      media.filter(isPdf).map((m) => h("option", { value: m.key }, m.filename)));
    pdfSel.addEventListener("change", () => {
      if (!pdfSel.value) return;
      const m = media.find((x) => x.key === pdfSel.value);
      insert(`[${m.filename.replace(/[[\]]/g, "")}](${mediaUrl(m.key)})`);
      pdfSel.value = "";
    });
    const toggle = h("button", { type: "button", class: "btn btn-sm" }, "Podgląd");
    toggle.addEventListener("click", () => {
      const show = preview.hidden;
      preview.hidden = !show;
      ta.hidden = show;
      toggle.textContent = show ? "Edytuj" : "Podgląd";
      if (show) preview.innerHTML = window.KXMarkdown.render(ta.value); // renderer escapes input
    });
    const help = h("span", { class: "hint" }, "Markdown: # nagłówek, **pogrubienie**, *kursywa*, `kod`, ```blok kodu```, - lista, [link](https://…)");
    return {
      node: h("div", { class: "md-editor" }, h("div", { class: "md-tools" }, toggle, imgSel, pdfSel), ta, preview, help),
      get: () => ta.value,
    };
  }

  // defs: [{ name, label, type, hint, options, kind, rows }]
  function buildForm(defs, values, media) {
    const getters = {};
    const rows = defs.map((d) => {
      const v = values[d.name];
      let node;
      let get;
      switch (d.type) {
        case "textarea": {
          node = h("textarea", { class: "input", rows: String(d.rows || 4), maxlength: d.max ? String(d.max) : null });
          node.value = v || "";
          get = () => node.value;
          break;
        }
        case "number": {
          node = h("input", { class: "input", type: "number", step: "1" });
          node.value = v ?? 0;
          get = () => Number(node.value || 0);
          break;
        }
        case "checkbox": {
          const cb = h("input", { type: "checkbox", checked: !!v });
          getters[d.name] = () => cb.checked;
          return h("label", { class: "checkbox" }, cb, d.label);
        }
        case "select": {
          node = h("select", { class: "input" }, d.options.map(([val, label]) => h("option", { value: val, selected: val === v }, label)));
          get = () => node.value;
          break;
        }
        case "datetime": {
          node = h("input", { class: "input", type: "datetime-local" });
          node.value = tsToLocal(v);
          get = () => localToTs(node.value);
          break;
        }
        case "media": {
          const m = mediaSelect(v, d.kind, media);
          node = m.node;
          get = m.get;
          break;
        }
        case "markdown": {
          const m = markdownEditor(v, media);
          node = m.node;
          get = m.get;
          break;
        }
        default: {
          node = h("input", { class: "input", type: d.type || "text", maxlength: d.max ? String(d.max) : null });
          node.value = v || "";
          get = () => node.value;
        }
      }
      getters[d.name] = get;
      return h("label", { class: "field" }, h("span", {}, d.label), node, d.hint && h("span", { class: "hint" }, d.hint));
    });
    return {
      node: h("div", { class: "form-grid" }, rows),
      values: () => Object.fromEntries(Object.entries(getters).map(([k, g]) => [k, g()])),
    };
  }

  // ---------- login ----------------------------------------------------------

  function showLogin(message) {
    const pw = h("input", { class: "input", type: "password", autocomplete: "current-password", required: true, maxlength: "256" });
    const code = h("input", { class: "input", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", pattern: "[0-9]*", placeholder: "123456" });
    const err = h("p", { class: "form-status err" }, message || "");
    const btn = h("button", { class: "btn btn-primary", type: "submit" }, "Zaloguj");
    const form = h("form", { class: "login-card" },
      h("h1", {}, h("img", { src: "/kosix-logo-glass.svg", alt: "" }), "KosixOS — admin"),
      h("label", { class: "field" }, h("span", {}, "Hasło"), pw),
      h("label", { class: "field" }, h("span", {}, "Kod 2FA (jeśli włączony)"), code),
      btn, err);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      btn.disabled = true;
      err.textContent = "";
      try {
        await api("login", { method: "POST", body: { password: pw.value, code: code.value } });
        pw.value = "";
        startApp();
      } catch (ex) {
        err.textContent = ex.message;
        code.value = "";
      } finally {
        btn.disabled = false;
      }
    });
    app.replaceChildren(h("div", { class: "login-wrap" }, form));
    pw.focus();
  }

  // ---------- shell ------------------------------------------------------------

  const SECTIONS = [
    ["dashboard", "Pulpit"],
    ["posts", "Blog"],
    ["polls", "Głosowania"],
    ["gallery", "Galeria"],
    ["docs", "Dokumentacja PDF"],
    ["media", "Pliki / media"],
    ["comments", "Komentarze"],
    ["bans", "Bany"],
    ["links", "Linki"],
    ["settings", "Ustawienia"],
  ];

  let main;
  let navButtons = {};
  let me = { totp: false };

  async function startApp() {
    try {
      me = await api("me");
    } catch (_) {
      return showLogin();
    }
    main = h("main", { class: "admin-main" });
    navButtons = {};
    const nav = h("nav", { class: "admin-nav" },
      h("a", { class: "brand", href: "/", target: "_blank", rel: "noopener" },
        h("img", { class: "brand-icon", src: "/kosix-logo-glass.svg", alt: "" }), "KosixOS"),
      SECTIONS.map(([id, label]) => {
        navButtons[id] = h("button", { type: "button", onclick: () => { location.hash = id; } }, h("span", {}, label));
        return navButtons[id];
      }),
      h("div", { class: "spacer" }),
      h("button", { type: "button", onclick: action(async () => { await api("logout", { method: "POST" }); showLogin("Wylogowano."); }) }, "Wyloguj"));
    app.replaceChildren(h("div", { class: "admin-shell" }, nav, main));
    route();
    refreshBadge();
  }

  async function refreshBadge() {
    try {
      const s = await api("stats");
      const btn = navButtons.comments;
      btn.querySelector(".badge-count")?.remove();
      if (s.pending) btn.append(h("span", { class: "badge-count" }, String(s.pending)));
    } catch (_) { /* ignore */ }
  }

  async function route() {
    if (!main) return;
    const [name, arg] = (location.hash.slice(1) || "dashboard").split("/");
    const view = VIEWS[name] ? name : "dashboard";
    for (const [id, b] of Object.entries(navButtons)) b.classList.toggle("active", id === view);
    main.replaceChildren(h("p", { class: "muted" }, "Ładowanie…"));
    try {
      await VIEWS[view](arg);
    } catch (err) {
      main.replaceChildren(h("p", { class: "error-text" }, err.message));
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);

  function header(title, intro, ...tools) {
    return [h("h1", {}, title), intro && h("p", { class: "intro" }, intro), tools.length ? h("div", { class: "toolbar" }, tools) : null]
      .filter(Boolean);
  }

  function table(columns, rows, empty = "Brak pozycji.") {
    if (!rows.length) return h("p", { class: "notice" }, empty);
    return h("div", { class: "table-wrap" }, h("table", { class: "data" },
      h("thead", {}, h("tr", {}, columns.map((c) => h("th", {}, c)))),
      h("tbody", {}, rows.map((cells) => h("tr", {}, cells.map((c) => (c instanceof Node && c.tagName === "TD" ? c : h("td", {}, c))))))));
  }

  const actionsCell = (...btns) => h("td", { class: "actions" }, btns);

  // ---------- views ------------------------------------------------------------

  const VIEWS = {};

  VIEWS.dashboard = async () => {
    const s = await api("stats");
    const tile = (label, n, go, alert) => h(go ? "button" : "div", {
      class: `tile${alert && n ? " alert" : ""}`, type: go ? "button" : null, onclick: go ? () => { location.hash = go; } : null,
    }, h("b", {}, String(n)), h("span", {}, label));
    main.replaceChildren(
      ...header("Pulpit", "Przegląd strony KosixOS.",
        h("button", { class: "btn btn-primary", onclick: () => { location.hash = "posts/new"; } }, "+ Nowy wpis"),
        h("button", { class: "btn", onclick: () => { location.hash = "polls/new"; } }, "+ Nowa ankieta"),
        h("button", { class: "btn", onclick: () => { location.hash = "media"; } }, "Wgraj pliki")),
      h("div", { class: "tiles" },
        tile("Komentarze do moderacji", s.pending, "comments", true),
        tile("Wpisy na blogu", s.posts, "posts"),
        tile("Otwarte ankiety", s.openPolls, "polls"),
        tile("Oddane głosy", s.votes),
        tile("Dokumenty PDF", s.docs, "docs"),
        tile("Pobrania dokumentacji", s.downloads),
        tile("Pliki w bibliotece", s.media, "media"),
        tile("Spam w kolejce", s.spam, "comments/spam"),
        tile("Bany", s.bans, "bans")),
      h("div", { class: "panel" }, h("h2", {}, "Bezpieczeństwo"),
        h("p", {}, me.totp ? "✔ Logowanie dwuetapowe (2FA) jest włączone." : "⚠ 2FA jest wyłączone — zalecane włączenie przez scripts/setup-secrets.mjs."),
        h("p", { class: "hint" }, "Sesja wygasa po 12 godzinach. Po 5 błędnych próbach logowania adres jest blokowany na 15 minut.")));
  };

  // --- Blog ---
  VIEWS.posts = async (arg) => {
    if (arg) return editPost(arg === "new" ? null : Number(arg));
    const posts = await api("posts");
    main.replaceChildren(
      ...header("Blog", "Wpisy o rozwoju systemu.", h("button", { class: "btn btn-primary", onclick: () => { location.hash = "posts/new"; } }, "+ Nowy wpis")),
      table(["Tytuł", "Status", "Publikacja", "Komentarze", ""], posts.map((p) => [
        h("a", { href: `#posts/${p.id}` }, p.title),
        p.published ? h("span", { class: "status-pill open" }, "opublikowany") : h("span", { class: "status-pill draft" }, "szkic"),
        fmtDate(p.published_at),
        `${p.approved}${p.pending ? ` (+${p.pending} czeka)` : ""}`,
        actionsCell(
          p.published && h("a", { class: "btn btn-sm", href: `/blog/${p.slug}`, target: "_blank", rel: "noopener" }, "Zobacz"),
          h("button", { class: "btn btn-sm", onclick: () => { location.hash = `posts/${p.id}`; } }, "Edytuj"),
          h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
            if (!confirm(`Usunąć wpis „${p.title}” razem z komentarzami?`)) return;
            await api(`posts/${p.id}`, { method: "DELETE" });
            toast("Usunięto wpis");
            route();
          }) }, "Usuń")),
      ]), "Nie ma jeszcze żadnych wpisów."));
  };

  async function editPost(id) {
    const [post, media] = await Promise.all([
      id ? api(`posts/${id}`) : Promise.resolve({ title: "", slug: "", summary: "", body: "", cover: null, published: 0, allow_comments: 1 }),
      getMedia(),
    ]);
    const form = buildForm([
      { name: "title", label: "Tytuł", max: 200 },
      { name: "slug", label: "Adres (slug)", hint: "Zostaw pusty, aby utworzyć z tytułu. Adres wpisu: /blog/<slug>", max: 80 },
      { name: "summary", label: "Zajawka", type: "textarea", rows: 2, max: 600 },
      { name: "cover", label: "Obraz okładki", type: "media", kind: "image" },
      { name: "body", label: "Treść (Markdown)", type: "markdown" },
      { name: "published", label: "Opublikowany (widoczny publicznie)", type: "checkbox" },
      { name: "allow_comments", label: "Zezwalaj na komentarze", type: "checkbox" },
    ], post, media);
    const save = action(async () => {
      const body = form.values();
      if (id) {
        await api(`posts/${id}`, { method: "PUT", body });
        toast("Zapisano wpis");
        route();
      } else {
        const r = await api("posts", { method: "POST", body });
        toast("Utworzono wpis");
        location.hash = `posts/${r.id}`;
      }
    });
    main.replaceChildren(
      ...header(id ? "Edycja wpisu" : "Nowy wpis", null,
        h("button", { class: "btn", onclick: () => { location.hash = "posts"; } }, "← Lista wpisów"),
        id && post.published && h("a", { class: "btn", href: `/blog/${post.slug}`, target: "_blank", rel: "noopener" }, "Zobacz na stronie")),
      h("div", { class: "panel" }, form.node,
        h("div", { class: "btn-row", style: "margin-top:1rem" }, h("button", { class: "btn btn-primary", onclick: save }, "Zapisz"))));
  }

  // --- Polls ---
  const POLL_STATUS = [["draft", "Szkic (niewidoczna)"], ["open", "Otwarta — można głosować"], ["closed", "Zamknięta — tylko wyniki"]];

  VIEWS.polls = async (arg) => {
    if (arg) return editPoll(arg === "new" ? null : Number(arg));
    const polls = await api("polls");
    main.replaceChildren(
      ...header("Głosowania rozwoju", "Ankiety widoczne na stronie /polls. Każda osoba (adres IP) może zagłosować raz w ankiecie.",
        h("button", { class: "btn btn-primary", onclick: () => { location.hash = "polls/new"; } }, "+ Nowa ankieta")),
      polls.length ? h("div", {}, polls.map((p) => {
        const total = p.options.reduce((s, o) => s + o.votes, 0);
        return h("div", { class: "panel" },
          h("div", { class: "poll-head" }, h("h2", {}, p.title), h("span", { class: `status-pill ${p.status}` }, p.status)),
          p.closes_at && h("p", { class: "hint" }, `Zamknięcie: ${fmtDate(p.closes_at)}`),
          p.options.map((o) => {
            const pct = total ? Math.round((o.votes / total) * 100) : 0;
            return h("div", { class: "result-row" }, h("span", {}, o.label),
              h("div", { class: "result-bar" }, h("i", { style: `width:${pct}%` })), h("span", { class: "hint" }, `${o.votes} (${pct}%)`));
          }),
          h("p", { class: "hint", style: "margin:.5rem 0 .75rem" }, `Razem głosów: ${total}`),
          h("div", { class: "mod-acts" },
            h("button", { class: "btn btn-sm", onclick: () => { location.hash = `polls/${p.id}`; } }, "Edytuj"),
            p.status !== "open" && h("button", { class: "btn btn-sm", onclick: action(() => quickStatus(p, "open")) }, "Otwórz"),
            p.status === "open" && h("button", { class: "btn btn-sm", onclick: action(() => quickStatus(p, "closed")) }, "Zamknij"),
            h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
              if (!confirm("Wyzerować wszystkie głosy w tej ankiecie?")) return;
              await api(`polls/${p.id}/reset`, { method: "POST" });
              toast("Wyzerowano głosy");
              route();
            }) }, "Zeruj głosy"),
            h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
              if (!confirm(`Usunąć ankietę „${p.title}”?`)) return;
              await api(`polls/${p.id}`, { method: "DELETE" });
              toast("Usunięto ankietę");
              route();
            }) }, "Usuń")));
      })) : h("p", { class: "notice" }, "Nie ma jeszcze ankiet."));
  };

  async function quickStatus(p, status) {
    const expired = p.closes_at && p.closes_at * 1000 <= Date.now();
    await api(`polls/${p.id}`, {
      method: "PUT",
      body: {
        ...p,
        status,
        closes_at: status === "open" && expired ? null : p.closes_at,
        options: p.options.map((o) => ({ id: o.id, label: o.label, image: o.image })),
      },
    });
    toast(status === "open" ? "Ankieta otwarta" : "Ankieta zamknięta");
    route();
  }

  async function editPoll(id) {
    const media = await getMedia();
    let poll = { title: "", description: "", image: null, status: "draft", show_results: 1, closes_at: null, options: [{ label: "" }, { label: "" }] };
    if (id) {
      poll = (await api("polls")).find((p) => p.id === id);
      if (!poll) throw new Error("Nie znaleziono ankiety");
    }
    const form = buildForm([
      { name: "title", label: "Pytanie / tytuł", max: 200 },
      { name: "description", label: "Opis", type: "textarea", rows: 3, max: 3000 },
      { name: "image", label: "Zdjęcie ankiety", type: "media", kind: "image" },
      { name: "status", label: "Status", type: "select", options: POLL_STATUS },
      { name: "closes_at", label: "Automatyczne zamknięcie (opcjonalnie)", type: "datetime" },
      { name: "show_results", label: "Pokaż wyniki osobie, która już zagłosowała", type: "checkbox" },
    ], poll, media);

    const optBox = h("div", {});
    const optRows = [];
    const addOption = (o = {}) => {
      const label = h("input", { class: "input", placeholder: "Treść odpowiedzi", maxlength: "200" });
      label.value = o.label || "";
      const img = mediaSelect(o.image, "image", media);
      const row = h("div", { class: "opt-row" }, label, img.node.querySelector("select"),
        h("button", { class: "btn btn-sm btn-danger", type: "button", onclick: () => {
          if (o.votes && !confirm(`Ta opcja ma ${o.votes} głosów — usunąć ją razem z głosami?`)) return;
          optRows.splice(optRows.indexOf(entry), 1);
          row.remove();
        } }, "✕"));
      const entry = { row, get: () => ({ id: o.id || null, label: label.value, image: img.get() }) };
      optRows.push(entry);
      optBox.append(row);
    };
    poll.options.forEach(addOption);

    const save = action(async () => {
      const body = { ...form.values(), options: optRows.map((r) => r.get()) };
      if (id) await api(`polls/${id}`, { method: "PUT", body });
      else await api("polls", { method: "POST", body });
      toast("Zapisano ankietę");
      location.hash = "polls";
    });

    main.replaceChildren(
      ...header(id ? "Edycja ankiety" : "Nowa ankieta", null, h("button", { class: "btn", onclick: () => { location.hash = "polls"; } }, "← Lista ankiet")),
      h("div", { class: "panel" }, form.node),
      h("div", { class: "panel" }, h("h2", {}, "Odpowiedzi"),
        h("p", { class: "hint", style: "margin-bottom:.75rem" }, "Do każdej odpowiedzi możesz dołączyć zdjęcie z biblioteki plików."),
        optBox,
        h("button", { class: "btn btn-sm", type: "button", onclick: () => addOption() }, "+ Dodaj odpowiedź")),
      h("div", { class: "btn-row" }, h("button", { class: "btn btn-primary", onclick: save }, "Zapisz ankietę")));
  }

  // --- Generic CRUD views (gallery, docs, links) ---
  function crudView({ res, title, intro, fields, columns, defaults, needsMedia }) {
    return async () => {
      const [items, media] = await Promise.all([api(res), needsMedia ? getMedia() : Promise.resolve([])]);
      const editor = h("div", {});
      const openEditor = (item) => {
        const form = buildForm(fields, item || defaults, media);
        editor.replaceChildren(h("div", { class: "panel" },
          h("h2", {}, item ? "Edycja" : "Nowa pozycja"), form.node,
          h("div", { class: "btn-row", style: "margin-top:1rem" },
            h("button", { class: "btn btn-primary", onclick: action(async () => {
              if (item) await api(`${res}/${item.id}`, { method: "PUT", body: form.values() });
              else await api(res, { method: "POST", body: form.values() });
              toast("Zapisano");
              route();
            }) }, "Zapisz"),
            h("button", { class: "btn", onclick: () => editor.replaceChildren() }, "Anuluj"))));
        editor.scrollIntoView({ behavior: "smooth" });
      };
      main.replaceChildren(
        ...header(title, intro, h("button", { class: "btn btn-primary", onclick: () => openEditor(null) }, "+ Dodaj")),
        editor,
        table([...columns.map((c) => c[0]), ""], items.map((it) => [
          ...columns.map((c) => c[1](it, media)),
          actionsCell(
            h("button", { class: "btn btn-sm", onclick: () => openEditor(it) }, "Edytuj"),
            h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
              if (!confirm("Usunąć tę pozycję?")) return;
              await api(`${res}/${it.id}`, { method: "DELETE" });
              toast("Usunięto");
              route();
            }) }, "Usuń")),
        ])));
      if (needsMedia && !media.length) {
        main.insertBefore(h("p", { class: "notice", style: "margin-bottom:1rem" }, "Biblioteka plików jest pusta — najpierw wgraj pliki w zakładce „Pliki / media”."), editor);
      }
    };
  }

  VIEWS.gallery = crudView({
    res: "gallery",
    title: "Galeria",
    intro: "Zdjęcia dołączane do sekcji „Media” na stronie głównej (pod czterema stałymi zrzutami).",
    needsMedia: true,
    defaults: { position: 0 },
    fields: [
      { name: "image", label: "Zdjęcie", type: "media", kind: "image" },
      { name: "title", label: "Tytuł", max: 200 },
      { name: "caption", label: "Podpis", type: "textarea", rows: 2, max: 1000 },
      { name: "position", label: "Kolejność (mniejsza = wyżej)", type: "number" },
    ],
    columns: [
      ["Zdjęcie", (it) => h("img", { class: "thumb", src: mediaUrl(it.image), alt: "" })],
      ["Tytuł", (it) => it.title || "—"],
      ["Kolejność", (it) => String(it.position)],
    ],
  });

  VIEWS.docs = crudView({
    res: "docs",
    title: "Dokumentacja PDF",
    intro: "Dokumenty do pobrania na stronie /docs. Najpierw wgraj PDF w „Pliki / media”, potem dodaj go tutaj.",
    needsMedia: true,
    defaults: { published: 1, position: 0 },
    fields: [
      { name: "title", label: "Tytuł", max: 200 },
      { name: "version", label: "Wersja (np. v0.1)", max: 40 },
      { name: "description", label: "Opis", type: "textarea", rows: 3, max: 2000 },
      { name: "file", label: "Plik PDF", type: "media", kind: "pdf" },
      { name: "position", label: "Kolejność (mniejsza = wyżej)", type: "number" },
      { name: "published", label: "Widoczny publicznie", type: "checkbox" },
    ],
    columns: [
      ["Tytuł", (it) => it.title + (it.version ? ` (${it.version})` : "")],
      ["Status", (it) => (it.published ? h("span", { class: "status-pill open" }, "publiczny") : h("span", { class: "status-pill draft" }, "ukryty"))],
      ["Pobrania", (it) => String(it.downloads)],
      ["Plik", (it) => h("a", { href: mediaUrl(it.file), target: "_blank", rel: "noopener" }, "otwórz")],
    ],
  });

  const LINK_KINDS = [["discord", "Discord"], ["reddit", "Reddit"], ["github", "GitHub"], ["youtube", "YouTube"], ["mastodon", "Mastodon"],
    ["x", "X / Twitter"], ["matrix", "Matrix"], ["telegram", "Telegram"], ["website", "Inna strona"]];

  VIEWS.links = crudView({
    res: "links",
    title: "Linki społeczności",
    intro: "Linki pokazywane w stopce każdej strony i w ramce „Społeczność” na stronie głównej (np. Discord, Reddit).",
    defaults: { kind: "discord", visible: 1, position: 0 },
    fields: [
      { name: "kind", label: "Rodzaj", type: "select", options: LINK_KINDS },
      { name: "label", label: "Nazwa wyświetlana", max: 80 },
      { name: "url", label: "Adres URL", type: "url", hint: "https://discord.gg/…, https://reddit.com/r/…" },
      { name: "position", label: "Kolejność", type: "number" },
      { name: "visible", label: "Widoczny", type: "checkbox" },
    ],
    columns: [
      ["Rodzaj", (it) => (LINK_KINDS.find((k) => k[0] === it.kind) || ["", it.kind])[1]],
      ["Nazwa", (it) => it.label],
      ["URL", (it) => h("a", { href: it.url, target: "_blank", rel: "noopener noreferrer" }, it.url)],
      ["Widoczny", (it) => (it.visible ? "tak" : "nie")],
    ],
  });

  // --- Media library ---
  VIEWS.media = async () => {
    const media = await getMedia(true);
    const input = h("input", { type: "file", multiple: true, accept: "image/png,image/jpeg,image/gif,image/webp,application/pdf", hidden: true });
    const status = h("p", { class: "hint" });
    const upload = async (files) => {
      let ok = 0;
      for (const [i, f] of [...files].entries()) {
        status.textContent = `Wysyłanie ${i + 1}/${files.length}: ${f.name}…`;
        const fd = new FormData();
        fd.append("file", f);
        try {
          await api("media", { method: "POST", form: fd });
          ok++;
        } catch (err) {
          toast(`${f.name}: ${err.message}`, "err");
        }
      }
      status.textContent = "";
      if (ok) toast(`Wgrano plików: ${ok}`);
      route();
    };
    input.addEventListener("change", () => input.files.length && upload(input.files));
    const zone = h("div", { class: "dropzone" },
      h("p", {}, "Przeciągnij tutaj zdjęcia lub PDF-y albo "),
      h("button", { class: "btn btn-primary", type: "button", onclick: () => input.click() }, "Wybierz pliki"),
      h("p", { class: "hint", style: "margin-top:.5rem" }, "PNG, JPG, GIF, WebP (max 10 MB) • PDF (max 60 MB). SVG i inne formaty są blokowane ze względów bezpieczeństwa."),
      status, input);
    zone.addEventListener("dragover", (e) => { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("over"));
    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      zone.classList.remove("over");
      if (e.dataTransfer.files.length) upload(e.dataTransfer.files);
    });
    const copy = (text) => navigator.clipboard.writeText(text).then(() => toast("Skopiowano"), () => toast("Nie udało się skopiować", "err"));

    main.replaceChildren(
      ...header("Pliki / media", "Biblioteka zdjęć i PDF-ów przechowywana w Cloudflare R2. Pliki wybierasz potem w blogu, ankietach, galerii i dokumentacji."),
      zone,
      media.length ? h("div", { class: "media-grid" }, media.map((m) => h("div", { class: "media-card" },
        h("div", { class: "thumbbox" }, isPdf(m) ? h("div", { class: "doc-icon" }, "PDF") : h("img", { src: mediaUrl(m.key), alt: "", loading: "lazy" })),
        h("div", { class: "meta" }, h("strong", {}, m.filename), `${fmtSize(m.size)} • ${fmtDate(m.created_at)}`),
        h("div", { class: "acts" },
          h("button", { class: "btn btn-sm", onclick: () => copy(new URL(mediaUrl(m.key), location.origin).href) }, "URL"),
          h("button", { class: "btn btn-sm", onclick: () => copy(isPdf(m) ? `[${m.filename}](${mediaUrl(m.key)})` : `![${m.filename}](${mediaUrl(m.key)})`) }, "Markdown"),
          h("a", { class: "btn btn-sm", href: mediaUrl(m.key), target: "_blank", rel: "noopener" }, "Otwórz"),
          h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
            if (!confirm(`Usunąć „${m.filename}”? Miejsca, które go używają, przestaną go wyświetlać.`)) return;
            await api(`media/${m.id}`, { method: "DELETE" });
            toast("Usunięto plik");
            route();
          }) }, "Usuń"))))) : h("p", { class: "notice" }, "Brak plików."));
  };

  // --- Comments moderation ---
  const COMMENT_TABS = [["pending", "Do moderacji"], ["approved", "Zatwierdzone"], ["spam", "Spam"], ["all", "Wszystkie"]];

  VIEWS.comments = async (arg) => {
    const status = COMMENT_TABS.some((t) => t[0] === arg) ? arg : "pending";
    const list = await api(`comments?status=${status}`);
    const setStatus = (c, s) => action(async () => {
      await api(`comments/${c.id}`, { method: "PATCH", body: { status: s } });
      toast(s === "approved" ? "Zatwierdzono" : s === "spam" ? "Oznaczono jako spam" : "Przeniesiono do moderacji");
      route();
      refreshBadge();
    });
    main.replaceChildren(
      ...header("Komentarze", "Moderacja komentarzy pod wpisami na blogu.",
        h("div", { class: "tabs" }, COMMENT_TABS.map(([id, label]) =>
          h("button", { class: `btn btn-sm${id === status ? " on" : ""}`, onclick: () => { location.hash = `comments/${id}`; } }, label))),
        h("span", { class: "grow" }),
        h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
          if (!confirm("Trwale usunąć wszystkie komentarze oznaczone jako spam?")) return;
          const r = await api("comments/purge-spam", { method: "POST" });
          toast(`Usunięto spam: ${r.deleted}`);
          route();
        }) }, "Usuń cały spam")),
      list.length ? h("div", {}, list.map((c) => h("div", { class: `mod-card ${c.status}` },
        h("div", { class: "mod-head" },
          h("strong", {}, c.author),
          c.email && h("span", {}, c.email),
          h("span", {}, fmtDate(c.created_at)),
          h("a", { href: `/blog/${c.post_slug}`, target: "_blank", rel: "noopener" }, c.post_title),
          h("span", { class: "tag" }, c.status),
          c.spam_reason && h("span", { class: "tag red" }, c.spam_reason),
          c.banned ? h("span", { class: "tag red" }, "zbanowany") : null,
          c.from_same > 1 && h("span", { class: "tag" }, `${c.from_same} komentarzy z tego adresu`)),
        h("div", { class: "mod-body" }, c.body),
        h("div", { class: "mod-acts" },
          c.status !== "approved" && h("button", { class: "btn btn-sm btn-primary", onclick: setStatus(c, "approved") }, "Zatwierdź"),
          c.status === "approved" && h("button", { class: "btn btn-sm", onclick: setStatus(c, "pending") }, "Ukryj"),
          c.status !== "spam" && h("button", { class: "btn btn-sm", onclick: setStatus(c, "spam") }, "Spam"),
          h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
            if (!confirm("Usunąć ten komentarz?")) return;
            await api(`comments/${c.id}`, { method: "DELETE" });
            toast("Usunięto komentarz");
            route();
            refreshBadge();
          }) }, "Usuń"),
          !c.banned && h("button", { class: "btn btn-sm btn-danger", onclick: action(async () => {
            const reason = prompt("Powód bana (widoczny tylko w panelu):", "spam");
            if (reason === null) return;
            const deleteAll = confirm("Usunąć też WSZYSTKIE komentarze tego autora?\nOK = usuń wszystkie, Anuluj = tylko oznacz niezatwierdzone jako spam.");
            await api(`comments/${c.id}/ban`, { method: "POST", body: { reason, delete_all: deleteAll } });
            toast("Autor zbanowany");
            route();
            refreshBadge();
          }) }, "Zbanuj autora"))))) : h("p", { class: "notice" }, "Brak komentarzy w tej kategorii."));
  };

  // --- Bans ---
  VIEWS.bans = async () => {
    const bans = await api("bans");
    main.replaceChildren(
      ...header("Bany", "Zbanowani autorzy nie mogą komentować ani głosować. Adresy IP nie są zapisywane — tylko ich zaszyfrowany skrót (HMAC)."),
      table(["Identyfikator", "Powód", "Data", "Komentarze", ""], bans.map((b) => [
        h("code", {}, `${b.ip_hash.slice(0, 12)}…`),
        b.reason || "—",
        fmtDate(b.created_at),
        String(b.comments),
        actionsCell(h("button", { class: "btn btn-sm", onclick: action(async () => {
          await api(`bans/${b.ip_hash}`, { method: "DELETE" });
          toast("Odbanowano");
          route();
        }) }, "Odbanuj")),
      ]), "Brak banów."));
  };

  // --- Settings ---
  VIEWS.settings = async () => {
    const s = await api("settings");
    const form = buildForm([
      { name: "comments_enabled", label: "Komentarze włączone na całej stronie", type: "checkbox" },
      { name: "comments_moderation", label: "Tryb moderacji", type: "select", options: [["manual", "Ręczny — każdy komentarz czeka na zatwierdzenie"], ["auto", "Automatyczny — publikuj od razu (filtr spamu nadal działa)"]] },
      { name: "max_links", label: "Maks. liczba linków w komentarzu (więcej = do moderacji)", type: "number" },
      { name: "spam_words", label: "Słowa spamowe (jedno w linii) — komentarz z nimi trafia do spamu", type: "textarea", rows: 8 },
    ], { ...s, comments_enabled: s.comments_enabled === "1", max_links: Number(s.max_links) }, []);
    main.replaceChildren(
      ...header("Ustawienia"),
      h("div", { class: "panel" }, h("h2", {}, "Komentarze i antyspam"), form.node,
        h("div", { class: "btn-row", style: "margin-top:1rem" }, h("button", { class: "btn btn-primary", onclick: action(async () => {
          await api("settings", { method: "PUT", body: form.values() });
          toast("Zapisano ustawienia");
        }) }, "Zapisz"))),
      h("div", { class: "panel" }, h("h2", {}, "Sesje"),
        h("p", { class: "hint", style: "margin-bottom:.75rem" }, "Jeśli podejrzewasz, że ktoś mógł uzyskać dostęp do panelu: wyloguj wszystkie sesje i zmień hasło (scripts/setup-secrets.mjs)."),
        h("button", { class: "btn btn-danger", onclick: action(async () => {
          if (!confirm("Wylogować wszystkie urządzenia (także to)?")) return;
          await api("logout-all", { method: "POST" });
          showLogin("Wylogowano wszystkie sesje.");
        }) }, "Wyloguj ze wszystkich urządzeń")));
  };

  startApp();
})();
