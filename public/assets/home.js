// Home page: translations, dynamic gallery, latest posts and community links.
(function () {
  "use strict";
  const { el, api, mediaUrl, fmtDate, linkChip } = window.KX;

  window.KX.addDict({
    en: {
      hero_meta: "RESEARCH STARTED: 2017 • CLEAN-SLATE KOSIXOS: 2026 • LICENSE: GPLv3",
      hero_lead: "KosixOS is an independent, multi-language microkernel operating system built from scratch—booting on physical hardware, expanding features and missing drivers, and welcoming everyone to contribute to an open microkernel system.",
      hero_sub: "Focused on ergonomics, interesting visual form rather than flat interfaces, compatibility layers supporting tools like <code>nvim</code> and <code>vim</code> directly, and <strong>Rust</strong> as the officially supported programming language inside the system.",
      btn_release: "Releases & Demo",
      btn_blog: "Dev Blog",
      btn_docs: "Documentation",
      btn_repo: "GitHub Repository",
      about_title: "What is KosixOS?",
      about_p1: "KosixOS is an open microkernel operating system engineered for comfort, ergonomics, and lightweight performance without bloatware. Everyone is invited to contribute to this open microkernel system.",
      about_p2: "In style and ergonomics, KosixOS takes the view that modernity does not lie in a flat interface, but in an interesting, purposeful form and strong ergonomics. <strong>Rust</strong> is the officially supported programming language inside the system, alongside compatibility layers that allow running editors such as <code>nvim</code> and <code>vim</code> directly on it.",
      arch_title: "Architecture, Rust & Compatibility",
      arch_p1: "KosixOS is an open <strong>microkernel</strong> system with <strong>Rust</strong> as the officially supported programming language inside the system, supported by C, C++, Zig, and Assembly where needed. Performance-critical primitives remain fast while compatibility layers enable tools like <code>nvim</code> and <code>vim</code> directly.",
      arch_li1: "<strong>Official In-System Language:</strong> <strong>Rust</strong> is the officially supported programming language inside the system.",
      arch_li2: "<strong>Compatibility & Ergonomics:</strong> Compatibility layers let you use tools such as <code>nvim</code> and <code>vim</code> directly on the system, with a strong focus on ergonomics and expressive, non-flat UI form.",
      arch_li3: "<strong>Architectures & Firmware:</strong> Targets <code>x86_64</code>, <code>ARM64</code>, and <code>RISC-V</code> with BIOS and UEFI support.",
      road_title: "Roadmap & Current Status",
      road_p1: "KosixOS already boots on physical hardware. The focus now shifts to completing and expanding capabilities, adding missing drivers, publishing demo builds, and welcoming contributors to the open microkernel project.",
      road_li1: "<strong>Physical Hardware & Expansion:</strong> Boots on physical hardware; current goals focus on completing and expanding the system and filling in missing drivers.",
      road_li2: "<strong>Demo & Releases:</strong> A demo is coming—check <a href=\"https://github.com/CTRL-F-0rg3/KosixOS/releases\" target=\"_blank\" rel=\"noopener\">GitHub Releases</a> and the <a href=\"https://github.com/CTRL-F-0rg3/KosixOS\" target=\"_blank\" rel=\"noopener\">original repository</a> to download builds as they arrive.",
      road_li3: "<strong>Anti-AI Again — Human-Written Code Only:</strong> KosixOS is once again an anti-AI project. No generative or AI-written code is accepted into the operating system; every line of the system is written and reviewed by people. This policy covers the KosixOS source code.",
      road_li4: "<strong>Open Contributions:</strong> Everyone is invited to contribute to this open microkernel operating system—with their own, hand-written code.",
      media_title: "Media & Demo",
      media_p1: "Screenshots and photos of KosixOS running on real hardware.",
      awaiting_file: "Awaiting image file:",
      shot1_title: "Physical Hardware Boot",
      shot1_desc: "Booting on real hardware",
      shot1_alt: "KosixOS booting on physical hardware",
      shot2_title: "nvim & vim Compatibility",
      shot2_desc: "Direct editor usage",
      shot2_alt: "Running nvim and vim directly in KosixOS",
      shot3_title: "Form & Ergonomics",
      shot3_desc: "Interesting form over flat UI",
      shot3_alt: "KosixOS ergonomic interface and form",
      shot4_title: "Demo Preview",
      shot4_desc: "Upcoming demo & releases",
      shot4_alt: "KosixOS demo build preview",
      ai_title: "Human-Written Code Only",
      ai_desc: "KosixOS is anti-AI again: no AI-generated code is accepted into the operating system.",
      latest_title: "Latest from the Blog",
      specs_title: "Specifications",
      sp_arch: "Architectures",
      sp_kernel: "Kernel",
      sp_kernel_val: "Open microkernel + compatibility layers (nvim, vim)",
      sp_official_lang: "Official Language",
      sp_official_lang_val: "Rust (supported inside the system)",
      sp_boot: "Firmware",
      sp_boot_val: "BIOS & UEFI (physical hardware boot)",
      sp_langs: "System Languages",
      sp_code: "Code Policy",
      sp_code_val: "Human-written only — no AI code",
      sp_demo: "Releases & Demo",
      sp_demo_link: "Releases / Demo",
      sp_lic: "License",
      team_title: "About Us",
      team_sub: "The people behind KosixOS—their background, roles, and approach.",
      m1_role: "Low-Level Systems Programmer • Hardware & OS Architecture",
      m1_p1: "First encountered writing his own operating systems in 2017 when starting OS research, and got drawn in deeply enough to keep developing it ever since. Creator of the <em>separable tripartition</em> concept—an idea currently inactive on which he built <em>TrangorgeOS</em>, with roots in the private <em>SinusOS</em>, presented more broadly in <em>CosinusOS</em>, and officially named in <em>TrangorgeOS</em>.",
      m1_p2: "A hardware-focused programmer who loves sitting down and experimenting with hardware—building electrical circuits as well as Verilog hardware projects to test before silicon tape-out. Values deep system and implementation architecture and testing ideas in temporary side projects. Works on Arch Linux and Linux From Scratch (LFS) and values open code.",
      m1_side_lbl: "Focus & Daily Stack",
      m1_side_val: "Low-level OS, circuits & Verilog, Arch Linux, LFS, GPLv3",
      m2_role: "Co-Creator • Ideas, Ergonomics & Maintenance",
      m2_p1: "Second co-creator responsible for ideas and ergonomics in the operating system and other projects, mainly fulfilling maintenance duties.",
      m2_p2: "Always attached to the project and its development, characterized by perfectionism.",
      m2_side_lbl: "Role & Trait",
      m2_side_val: "Ideas, ergonomics, maintenance & perfectionism",
      m3_role: "Originator of Ideas • Retro & Classic Technology",
      m3_p1: "Originator of ideas and someone attached to retro hardware and that older, more interesting world of technology.",
      m3_side_lbl: "Focus",
      m3_side_val: "Retro hardware & classic computing era",
    },
    pl: {
      hero_meta: "BADANIA OD 2017 • START OD CZYSTEJ KARTY: 2026 • LICENCJA: GPLv3",
      hero_lead: "KosixOS to otwarty system mikrojądrowy budowany od zera — bootuje już na fizycznym sprzęcie, rozwija się dalej, uzupełnia brakujące sterowniki i zaprasza każdego do wniesienia swojego wkładu.",
      hero_sub: "Nacisk na ergonomię i ciekawą formę zamiast płaskiego interfejsu, warstwy zgodności pozwalające uruchamiać np. <code>nvim</code> i <code>vim</code> bezpośrednio oraz <strong>Rust</strong> jako oficjalnie wspierany język programowania wewnątrz systemu.",
      btn_release: "Wydania i Demo",
      btn_blog: "Blog rozwoju",
      btn_docs: "Dokumentacja",
      btn_repo: "Repozytorium GitHub",
      about_title: "Czym jest KosixOS?",
      about_p1: "KosixOS to otwarty system mikrojądrowy nastawiony na komfort, ergonomię i lekkość bez bloatware. Zapraszamy każdego do włożenia swojego wkładu w rozwój tego otwartego systemu mikrojądrowego.",
      about_p2: "W podejściu stylistycznym i ergonomicznym projekt wychodzi z założenia, że nowoczesność nie tkwi w płaskim interfejsie, lecz w ciekawej formie i ergonomii. Oficjalnie wspieranym językiem programowania wewnątrz systemu jest <strong>Rust</strong>, a warstwy zgodności umożliwiają bezpośrednie korzystanie m.in. z <code>nvim</code> oraz <code>vim</code>.",
      arch_title: "Architektura, Rust i zgodność",
      arch_p1: "KosixOS to otwarty system z <strong>mikrojądrem</strong>, w którym oficjalnie wspieranym językiem programowania wewnątrz systemu jest <strong>Rust</strong> (wspierany przez C, C++, Zig oraz Assembly tam, gdzie to potrzebne), wraz z warstwami zgodności dla narzędzi takich jak <code>nvim</code> i <code>vim</code>.",
      arch_li1: "<strong>Oficjalny język wewnątrz systemu:</strong> oficjalnie wspieranym językiem programowania wewnątrz systemu jest język <strong>Rust</strong>.",
      arch_li2: "<strong>Warstwy zgodności i ergonomia:</strong> można używać bezpośrednio m.in. <code>nvim</code> i <code>vim</code>, przy dużym nacisku na ergonomię oraz ciekawą formę zamiast płaskiego interfejsu.",
      arch_li3: "<strong>Architektury i rozruch:</strong> <code>x86_64</code>, <code>ARM64</code> oraz <code>RISC-V</code> ze wsparciem dla BIOS i UEFI.",
      road_title: "Roadmapa i obecny stan",
      road_p1: "System bootuje już na fizycznym sprzęcie. Obecnie celem jest uzupełnienie i rozwinięcie projektu, dodanie brakujących sterowników, udostępnienie wersji demo oraz otwarta współpraca z każdym, kto chce wnieść swój wkład.",
      road_li1: "<strong>Sprzęt fizyczny i rozwój:</strong> bootuje na fizycznym sprzęcie; celem jest uzupełnienie i rozwinięcie systemu oraz uzupełnienie brakujących sterowników.",
      road_li2: "<strong>Demo i pobranie:</strong> pojawi się demo — zajrzyj do sekcji <a href=\"https://github.com/CTRL-F-0rg3/KosixOS/releases\" target=\"_blank\" rel=\"noopener\">Releases</a> oraz do <a href=\"https://github.com/CTRL-F-0rg3/KosixOS\" target=\"_blank\" rel=\"noopener\">oryginalnego repozytorium</a>, aby pobrać pliki, gdy będą dostępne.",
      road_li3: "<strong>Znowu anty-AI — tylko kod pisany przez ludzi:</strong> KosixOS ponownie jest projektem anty-AI. Do systemu operacyjnego nie jest przyjmowany kod generatywny ani pisany przez AI — każda linijka systemu jest pisana i sprawdzana przez ludzi. Zasada dotyczy kodu źródłowego KosixOS.",
      road_li4: "<strong>Otwarty wkład:</strong> zaprasza się każdego do włożenia swojego wkładu do otwartego systemu mikrojądrowego — z własnym, ręcznie napisanym kodem.",
      media_title: "Galeria i demo",
      media_p1: "Zrzuty ekranu i zdjęcia KosixOS działającego na prawdziwym sprzęcie.",
      awaiting_file: "Oczekiwanie na plik obrazu:",
      shot1_title: "Boot na fizycznym sprzęcie",
      shot1_desc: "Rozruch na realnym sprzęcie",
      shot1_alt: "KosixOS uruchamiany na fizycznym sprzęcie",
      shot2_title: "nvim i vim bezpośrednio w systemie",
      shot2_desc: "Warstwy zgodności w praktyce",
      shot2_alt: "Edytory nvim i vim uruchomione w KosixOS",
      shot3_title: "Ciekawa forma i ergonomia",
      shot3_desc: "Nie płaski interfejs, lecz forma i ergonomia",
      shot3_alt: "Ergonomiczny interfejs i forma KosixOS",
      shot4_title: "Podgląd Demo",
      shot4_desc: "Zapowiedź demo i wydań",
      shot4_alt: "Podgląd demo KosixOS",
      ai_title: "Tylko kod pisany przez ludzi",
      ai_desc: "KosixOS znowu jest anty-AI: kod generowany przez AI nie jest przyjmowany do systemu operacyjnego.",
      latest_title: "Najnowsze na blogu",
      specs_title: "Specyfikacja",
      sp_arch: "Architektury",
      sp_kernel: "Jądro i zgodność",
      sp_kernel_val: "Otwarte mikrojądro + warstwy zgodności (nvim, vim)",
      sp_official_lang: "Język oficjalny",
      sp_official_lang_val: "Rust (wspierany wewnątrz systemu)",
      sp_boot: "Rozruch",
      sp_boot_val: "BIOS i UEFI (fizyczny sprzęt)",
      sp_langs: "Języki w projekcie",
      sp_code: "Polityka kodu",
      sp_code_val: "Tylko kod ludzi — bez kodu AI",
      sp_demo: "Demo / Releases",
      sp_demo_link: "Pobierz / Releases",
      sp_lic: "Licencja",
      team_title: "O nas",
      team_sub: "Zespół stojący za KosixOS — doświadczenie, role i podejście do projektu.",
      m1_role: "Programista niskopoziomowy • Sprzęt i architektura",
      m1_p1: "Pierwsze zetknięcie z pisaniem własnych systemów operacyjnych miał w 2017 roku, gdy rozpoczął badania i na tyle się wciągnął, że dalej to rozwijał. Twórca koncepcji <em>trójpodziału rozdzielnego</em> — idei w tym momencie martwej, na której budował Trangorge, a swoje początki miała w prywatnym systemie Sinus OS, została bardziej przedstawiona na Cosinus OS, a dopiero Trangorge OS oficjalnie ją nazwał.",
      m1_p2: "Programista, który uwielbia sprzęt i zawsze lubi posiedzieć oraz spróbować ze sprzętem — dlatego konstruuje najróżniejsze układy elektryczne oraz projekty na Verilog. Ceni głęboką architekturę oraz testowanie pomysłów w projektach pobocznych. Pracuje na Arch Linux oraz Linux From Scratch i ceni otwartość kodu.",
      m1_side_lbl: "Podejście i środowisko",
      m1_side_val: "Systemy niskopoziomowe, układy i Verilog, Arch Linux, LFS, GPLv3",
      m2_role: "Współtwórca • Pomysły, ergonomia i utrzymanie",
      m2_p1: "Drugi z twórców odpowiada za pomysły i ergonomię w systemie operacyjnym oraz innych projektach, głównie pełniąc funkcje utrzymaniowe.",
      m2_p2: "Zawsze przywiązany do projektu i jego rozwijania, charakteryzuje się perfekcjonizmem.",
      m2_side_lbl: "Zakres i cecha",
      m2_side_val: "Pomysły, ergonomia, utrzymanie i perfekcjonizm",
      m3_role: "Pomysłodawca • Retro i dawna technologia",
      m3_p1: "Pomysłodawca oraz osoba przywiązana do retro sprzętu i tego starego, ciekawszego świata technologii.",
      m3_side_lbl: "Obszar",
      m3_side_val: "Retro sprzęt i dawny świat technologii",
    },
  });

  // Static screenshots: show the placeholder if a file is missing (replaces inline onerror).
  document.querySelectorAll(".shot-frame img").forEach((img) => {
    const fail = () => {
      img.hidden = true;
      if (img.nextElementSibling) img.nextElementSibling.hidden = false;
    };
    if (img.complete && img.naturalWidth === 0) fail();
    else img.addEventListener("error", fail);
  });

  // Gallery items added in the admin panel.
  api("/api/gallery").then((items) => {
    const grid = document.getElementById("showcase");
    for (const item of items) {
      const src = mediaUrl(item.image);
      grid.append(el("figure", { class: "shot-card" },
        el("div", { class: "shot-frame" },
          el("a", { href: src, target: "_blank", rel: "noopener" },
            el("img", { src, alt: item.title || "KosixOS", loading: "lazy" }))),
        (item.title || item.caption) && el("figcaption", { class: "shot-caption" },
          item.title && el("strong", {}, item.title),
          item.caption && el("span", {}, item.caption))));
    }
  }).catch(() => {});

  // Latest blog posts in the sidebar.
  let latest = [];
  const renderLatest = () => {
    const list = document.getElementById("latestList");
    list.replaceChildren(...latest.map((p) => el("li", {},
      el("a", { href: `/blog/${p.slug}` }, p.title),
      el("span", { class: "date" }, fmtDate(p.published_at)))));
  };
  api("/api/posts?limit=4").then((data) => {
    latest = data.posts;
    if (!latest.length) return;
    renderLatest();
    document.getElementById("latestBox").hidden = false;
  }).catch(() => {});
  window.KX.onLang(() => latest.length && renderLatest());

  // Community links (Discord, Reddit, ...) set in the admin panel.
  window.KX.linksPromise.then((links) => {
    if (!links.length) return;
    document.getElementById("communityList").replaceChildren(...links.map((l) => linkChip(l, false)));
    document.getElementById("communityBox").hidden = false;
  });
})();
