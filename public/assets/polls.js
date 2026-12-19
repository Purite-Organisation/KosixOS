// Public development polls.
(function () {
  "use strict";
  const { el, api, t, fmtDate, mediaUrl } = window.KX;

  window.KX.addDict({
    en: {
      polls_title: "Development Polls", polls_sub: "Help decide what comes next in KosixOS. One vote per person in each poll.",
      p_open: "open", p_closed: "closed", p_votes: "votes", p_closes: "Closes", p_voted: "Thanks for voting!",
      p_hidden: "Results will be shown when the poll closes.", p_click: "Click an option to vote.", p_none: "No polls at the moment.",
    },
    pl: {
      polls_title: "Głosowania rozwoju", polls_sub: "Zdecyduj, co pojawi się w KosixOS jako następne. Jeden głos na osobę w każdej ankiecie.",
      p_open: "otwarte", p_closed: "zakończone", p_votes: "głosów", p_closes: "Koniec", p_voted: "Dzięki za głos!",
      p_hidden: "Wyniki pojawią się po zakończeniu głosowania.", p_click: "Kliknij opcję, aby zagłosować.", p_none: "Obecnie nie ma żadnych ankiet.",
    },
  });

  const root = document.getElementById("pollList");
  let polls = [];
  const errors = new Map();

  function option(poll, o) {
    const reveal = poll.total !== null;
    const pct = reveal && poll.total ? Math.round((o.votes / poll.total) * 100) : 0;
    const canVote = poll.status === "open" && poll.voted === null;
    const kids = [
      reveal && el("span", { class: "poll-bar", style: `width:${pct}%` }),
      o.image && el("img", { src: mediaUrl(o.image), alt: "", loading: "lazy" }),
      el("span", { class: "poll-label" }, o.label),
      reveal && el("span", { class: "poll-pct" }, `${pct}% (${o.votes})`),
    ];
    const cls = `poll-option${poll.voted === o.id ? " mine" : ""}`;
    if (!canVote) return el("div", { class: cls }, kids);
    return el("button", { class: cls, type: "button", onclick: () => vote(poll, o) }, kids);
  }

  function pollCard(p) {
    let foot;
    if (errors.has(p.id)) foot = el("span", { class: "error-text" }, errors.get(p.id));
    else if (p.voted !== null && p.total === null) foot = `${t("p_voted")} ${t("p_hidden")}`;
    else if (p.voted !== null) foot = `${t("p_voted")} • ${p.total} ${t("p_votes")}`;
    else if (p.status === "open") foot = t("p_click") + (p.closes_at ? ` • ${t("p_closes")}: ${fmtDate(p.closes_at)}` : "");
    else foot = `${p.total} ${t("p_votes")}`;
    return el("section", { class: "poll", id: `poll-${p.id}` },
      el("div", { class: "poll-head" },
        el("h2", {}, p.title),
        el("span", { class: `status-pill ${p.status}` }, p.status === "open" ? t("p_open") : t("p_closed"))),
      p.image && el("img", { class: "poll-image", src: mediaUrl(p.image), alt: "" }),
      p.description && el("p", { class: "poll-desc" }, p.description),
      el("div", { class: "poll-options" }, p.options.map((o) => option(p, o))),
      el("p", { class: "poll-foot" }, foot));
  }

  function render() {
    if (!polls.length) root.replaceChildren(el("p", { class: "notice" }, t("p_none")));
    else root.replaceChildren(...polls.map(pollCard));
  }

  async function load() {
    try {
      polls = await api("/api/polls");
      render();
    } catch (_) {
      root.replaceChildren(el("p", { class: "notice error-text" }, t("load_error")));
    }
  }

  async function vote(poll, o) {
    root.querySelectorAll(`#poll-${poll.id} button`).forEach((b) => { b.disabled = true; });
    errors.delete(poll.id);
    try {
      await api(`/api/polls/${poll.id}/vote`, { json: { option_id: o.id } });
    } catch (err) {
      errors.set(poll.id, err.message);
    }
    await load();
  }

  window.KX.onLang(() => polls.length && render());
  load();
})();
