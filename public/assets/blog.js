// Blog list page.
(function () {
  "use strict";
  const { el, api, t, fmtDate, mediaUrl } = window.KX;

  window.KX.addDict({
    en: { blog_title: "Development Blog", blog_sub: "Step-by-step notes on building the KosixOS operating system.", more_posts: "Older posts" },
    pl: { blog_title: "Blog rozwoju", blog_sub: "Kolejne etapy budowy systemu operacyjnego KosixOS — krok po kroku.", more_posts: "Starsze wpisy" },
  });

  const list = document.getElementById("postList");
  const more = document.getElementById("moreBtn");
  let posts = [];

  function card(p) {
    const href = `/blog/${p.slug}`;
    return el("article", { class: p.cover ? "post-card" : "post-card no-cover" },
      p.cover && el("a", { href }, el("img", { src: mediaUrl(p.cover), alt: "", loading: "lazy" })),
      el("div", { class: "post-card-body" },
        el("div", { class: "post-meta" }, `${fmtDate(p.published_at)} • ${p.comments} ${t("comments_n")}`),
        el("h2", {}, el("a", { href }, p.title)),
        p.summary && el("p", {}, p.summary),
        el("p", { class: "small", style: "margin-top:.5rem" }, el("a", { href }, t("read_more")))));
  }

  function render() {
    if (!posts.length) list.replaceChildren(el("p", { class: "notice" }, t("empty")));
    else list.replaceChildren(...posts.map(card));
  }

  async function load() {
    more.disabled = true;
    try {
      const data = await api(`/api/posts?limit=10&offset=${posts.length}`);
      posts = posts.concat(data.posts);
      more.hidden = !data.more;
      render();
    } catch (_) {
      list.replaceChildren(el("p", { class: "notice error-text" }, t("load_error")));
    } finally {
      more.disabled = false;
    }
  }

  more.addEventListener("click", load);
  window.KX.onLang(() => posts.length && render());
  load();
})();
