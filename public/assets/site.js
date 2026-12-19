// Shared site script: header/footer, language switching, API helpers.
(function () {
  "use strict";

  const REPO = "https://github.com/CTRL-F-0rg3/KosixOS";

  const dicts = {
    en: {
      nav_about: "About",
      nav_roadmap: "Roadmap",
      nav_blog: "Blog",
      nav_polls: "Polls",
      nav_docs: "Docs",
      nav_media: "Media",
      nav_team: "Team",
      nav_repo: "GitHub",
      nav_menu: "Menu",
      footer_right: "Open microkernel • Official in-system language: Rust",
      community: "Community",
      loading: "Loading…",
      load_error: "Could not load data. Try again later.",
      empty: "Nothing here yet.",
      read_more: "Read more →",
      back_blog: "← Back to blog",
      comments_n: "comments",
    },
    pl: {
      nav_about: "O systemie",
      nav_roadmap: "Roadmapa",
      nav_blog: "Blog",
      nav_polls: "Głosowania",
      nav_docs: "Dokumentacja",
      nav_media: "Galeria",
      nav_team: "Zespół",
      nav_repo: "GitHub",
      nav_menu: "Menu",
      footer_right: "Otwarte mikrojądro • Oficjalny język wewnątrz systemu: Rust",
      community: "Społeczność",
      loading: "Ładowanie…",
      load_error: "Nie udało się wczytać danych. Spróbuj później.",
      empty: "Na razie nic tu nie ma.",
      read_more: "Czytaj dalej →",
      back_blog: "← Wróć do bloga",
      comments_n: "komentarzy",
    },
  };

  const LANGS = [
    ["en", "English (EN)"], ["pl", "Polski (PL)"], ["de", "Deutsch (DE)"], ["zh", "中文 (ZH)"],
    ["ja", "日本語 (JA)"], ["ru", "Русский (RU)"], ["uk", "Українська (UK)"],
  ];

  const NAV = [
    ["/#about", "nav_about", "about"],
    ["/#roadmap", "nav_roadmap", "roadmap"],
    ["/blog", "nav_blog", "blog"],
    ["/polls", "nav_polls", "polls"],
    ["/docs", "nav_docs", "docs"],
    ["/#media", "nav_media", "media"],
    ["/#team", "nav_team", "team"],
    [REPO, "nav_repo", "repo"],
  ];

  const LINK_BADGES = {
    discord: "DC", reddit: "RD", github: "GH", youtube: "YT", mastodon: "MA",
    x: "X", matrix: "MX", telegram: "TG", website: "WWW",
  };

  function detectLang() {
    try {
      const saved = localStorage.getItem("kosixos_lang");
      if (saved && LANGS.some((l) => l[0] === saved)) return saved;
    } catch (_) { /* storage blocked */ }
    for (const item of navigator.languages || [navigator.language || "en"]) {
      const code = String(item).toLowerCase().split("-")[0];
      if (dicts[code]) return code;
    }
    return "en";
  }

  let lang = detectLang();

  function t(key) {
    return (dicts[lang] && dicts[lang][key]) || dicts.en[key] || "";
  }

  // Safe DOM builder: text children are always inserted as text, never HTML.
  function el(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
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

  function apply() {
    document.documentElement.lang = lang;
    // Dictionary values are trusted, static strings (they may contain markup).
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const v = t(node.getAttribute("data-i18n"));
      if (v) node.innerHTML = v;
    });
    document.querySelectorAll("[data-i18n-alt]").forEach((node) => {
      const v = t(node.getAttribute("data-i18n-alt"));
      if (v) node.setAttribute("alt", v);
    });
    document.querySelectorAll("[data-i18n-ph]").forEach((node) => {
      const v = t(node.getAttribute("data-i18n-ph"));
      if (v) node.setAttribute("placeholder", v);
    });
    const sel = document.getElementById("langSwitcher");
    if (sel) sel.value = lang;
    document.dispatchEvent(new CustomEvent("kx:lang", { detail: lang }));
  }

  function addDict(more) {
    for (const [l, d] of Object.entries(more)) dicts[l] = Object.assign(dicts[l] || {}, d);
    apply();
  }

  function setLang(value) {
    lang = value;
    try { localStorage.setItem("kosixos_lang", value); } catch (_) { /* ignore */ }
    apply();
  }

  function renderHeader() {
    const header = document.getElementById("siteHeader");
    if (!header) return;
    const page = document.body.dataset.page || "";
    const links = NAV.map(([href, key, id]) => {
      const external = href.startsWith("http");
      return el("a", {
        href,
        "data-i18n": key,
        class: id === page ? "active" : null,
        target: external ? "_blank" : null,
        rel: external ? "noopener" : null,
      }, dicts.en[key]);
    });
    const select = el("select", { id: "langSwitcher", class: "lang-select", "aria-label": "Language" },
      LANGS.map(([v, label]) => el("option", { value: v }, label)));
    select.addEventListener("change", (e) => setLang(e.target.value));

    const toggle = el("button", {
      class: "nav-toggle", type: "button", "aria-expanded": "false", "aria-controls": "navControls", "aria-label": "Menu",
    }, el("span", { class: "nav-toggle-bars" }));

    header.className = "navbar";
    header.replaceChildren(el("div", { class: "nav-wrap" },
      el("a", { class: "brand", href: "/" },
        el("img", { src: "/kosix-logo-glass.svg", alt: "", class: "brand-icon", width: "26", height: "26" }),
        el("span", {}, "KosixOS ", el("span", { class: "brand-sub" }, "// project"))),
      toggle,
      el("div", { class: "nav-controls", id: "navControls" }, el("nav", { class: "nav-links" }, links), select)));

    const close = () => {
      header.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    };
    toggle.addEventListener("click", () => {
      const open = header.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    header.querySelectorAll(".nav-links a").forEach((a) => a.addEventListener("click", close));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    document.addEventListener("click", (e) => { if (!header.contains(e.target)) close(); });
    window.matchMedia("(min-width: 961px)").addEventListener("change", close);
  }

  function linkChip(link, compact) {
    const kind = LINK_BADGES[link.kind] ? link.kind : "website";
    return el("a", { class: compact ? null : "link-chip", href: link.url, target: "_blank", rel: "noopener nofollow" },
      compact ? null : el("span", { class: `link-badge k-${kind}` }, LINK_BADGES[kind]),
      link.label);
  }

  async function api(path, opts = {}) {
    const init = { credentials: "same-origin", ...opts, headers: { Accept: "application/json", ...(opts.headers || {}) } };
    if (opts.json !== undefined) {
      init.method = init.method || "POST";
      init.body = JSON.stringify(opts.json);
      init.headers["Content-Type"] = "application/json";
      delete init.json;
    }
    const res = await fetch(path, init);
    let data = null;
    try { data = await res.json(); } catch (_) { /* no body */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const linksPromise = api("/api/links").catch(() => []);

  function renderFooter() {
    const footer = document.getElementById("siteFooter");
    if (!footer) return;
    const linksBox = el("span", { class: "footer-links" });
    footer.className = "site-footer";
    footer.replaceChildren(el("div", { class: "footer-wrap" },
      el("span", {}, "© 2026 KosixOS — GPLv3 • ", el("a", { href: REPO, target: "_blank", rel: "noopener" }, "GitHub")),
      linksBox,
      el("span", { "data-i18n": "footer_right" }, dicts.en.footer_right)));
    linksPromise.then((links) => linksBox.replaceChildren(...links.map((l) => linkChip(l, true))));
  }

  function fmtDate(ts) {
    if (!ts) return "";
    return new Date(ts * 1000).toLocaleDateString(lang === "pl" ? "pl-PL" : lang, { year: "numeric", month: "long", day: "numeric" });
  }

  function mediaUrl(key) {
    return key ? `/media/${encodeURIComponent(key)}` : "";
  }

  window.KX = {
    t, el, api, addDict, fmtDate, mediaUrl, linkChip, linksPromise,
    get lang() { return lang; },
    onLang(fn) { document.addEventListener("kx:lang", fn); },
  };

  renderHeader();
  renderFooter();
  apply();
})();
