// Documentation downloads (PDF).
(function () {
  "use strict";
  const { el, api, t, fmtDate } = window.KX;

  window.KX.addDict({
    en: { docs_title: "Documentation", docs_sub: "Download the KosixOS documentation as PDF files.", d_download: "Download PDF", d_downloads: "downloads", d_none: "No documentation published yet." },
    pl: { docs_title: "Dokumentacja", docs_sub: "Pobierz dokumentację KosixOS w formacie PDF.", d_download: "Pobierz PDF", d_downloads: "pobrań", d_none: "Dokumentacja nie została jeszcze opublikowana." },
  });

  const root = document.getElementById("docList");
  let docs = [];

  function size(bytes) {
    if (!bytes) return "";
    return bytes > 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  function render() {
    if (!docs.length) {
      root.replaceChildren(el("p", { class: "notice" }, t("d_none")));
      return;
    }
    root.replaceChildren(...docs.map((d) => el("div", { class: "doc-item" },
      el("div", { class: "doc-icon" }, "PDF"),
      el("div", { class: "doc-info" },
        el("h2", {}, d.title + (d.version ? ` — ${d.version}` : "")),
        el("div", { class: "post-meta" }, [fmtDate(d.created_at), size(d.size), `${d.downloads} ${t("d_downloads")}`].filter(Boolean).join(" • ")),
        d.description && el("p", {}, d.description)),
      el("a", { class: "btn btn-primary", href: `/dl/${d.id}`, rel: "nofollow" }, t("d_download")))));
  }

  api("/api/docs").then((data) => {
    docs = data;
    render();
  }).catch(() => root.replaceChildren(el("p", { class: "notice error-text" }, t("load_error"))));
  window.KX.onLang(() => docs.length && render());
})();
