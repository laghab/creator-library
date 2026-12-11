(() => {
  const root = document.body.dataset.root || ".";
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

  /* ---------- theme ---------- */
  const saved = localStorage.getItem("ckl-theme");
  document.documentElement.dataset.theme = saved || "dark";
  $$("[data-theme-toggle]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("ckl-theme", next);
    })
  );

  /* ---------- mobile rail ---------- */
  const railBtn = $("[data-rail]");
  if (railBtn) {
    railBtn.addEventListener("click", () => {
      const open = document.body.classList.toggle("rail-open");
      railBtn.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => {
      if (!document.body.classList.contains("rail-open")) return;
      if (e.target.closest(".rail") || e.target.closest("[data-rail]")) return;
      document.body.classList.remove("rail-open");
      railBtn.setAttribute("aria-expanded", "false");
    });
  }

  /* ---------- search ---------- */
  let docs = null;
  let loading = null;
  const assetVer = $('meta[name="asset-ver"]')?.content || "";

  function loadIndex() {
    if (docs) return Promise.resolve(docs);
    if (loading) return loading;
    loading = fetch(`${root}/search-index.json?v=${assetVer}`)
      .then((r) => r.json())
      .then((data) => {
        docs = data.map((d) => ({
          ...d,
          _t: norm(d.t),
          _d: norm(d.d || ""),
          _g: norm(d.g || ""),
          _x: norm(d.x || ""),
          _tag: norm((d.tag || []).join(" ")),
        }));
        return docs;
      })
      .catch(() => []);
    return loading;
  }

  function norm(s) {
    return (s || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function tokenize(q) {
    return norm(q)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 || /^\d+$/.test(t));
  }

  function count(hay, needle) {
    if (!hay || !needle) return 0;
    let n = 0;
    let i = 0;
    while ((i = hay.indexOf(needle, i)) !== -1) {
      n++;
      i += needle.length;
    }
    return n;
  }

  function search(q, kind) {
    const toks = tokenize(q);
    if (!toks.length) return [];
    const phrase = norm(q).trim();
    const out = [];
    for (const d of docs) {
      if (kind && kind !== "all" && d.k !== kind) continue;
      let score = 0;
      let hitAll = true;
      for (const t of toks) {
        let s = 0;
        s += Math.min(count(d._t, t), 3) * 40;
        s += Math.min(count(d._tag, t), 2) * 22;
        s += Math.min(count(d._d, t), 2) * 12;
        s += Math.min(count(d._g, t), 2) * 8;
        s += Math.min(count(d._x, t), 4) * 3;
        if (s === 0) hitAll = false;
        score += s;
      }
      if (!hitAll) continue;
      if (phrase.length > 3 && d._t.includes(phrase)) score += 90;
      if (phrase.length > 3 && d._g.includes(phrase)) score += 20;
      out.push({ d, score });
    }
    out.sort((a, b) => b.score - a.score || a.d.t.localeCompare(b.d.t));
    return out.slice(0, 30).map((x) => x.d);
  }

  function snippet(doc, toks) {
    const text = doc.x || doc.g || doc.d || "";
    const low = text.toLowerCase();
    let at = -1;
    for (const t of toks) {
      const i = low.indexOf(t);
      if (i !== -1 && (at === -1 || i < at)) at = i;
    }
    if (at === -1) return text.slice(0, 180);
    let start = Math.max(0, at - 80);
    if (start > 0) {
      const sp = text.indexOf(" ", start);
      if (sp !== -1 && sp < at) start = sp + 1;
    }
    let end = Math.min(text.length, start + 220);
    if (end < text.length) {
      const sp = text.lastIndexOf(" ", end);
      if (sp > at) end = sp;
    }
    let s = text.slice(start, end).trim();
    if (start > 0) s = "… " + s;
    if (end < text.length) s += " …";
    return s;
  }

  function esc(s) {
    return (s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  function highlight(s, toks) {
    let out = esc(s);
    for (const t of toks) {
      if (t.length < 2) continue;
      const re = new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
      out = out.replace(re, "<mark>$1</mark>");
    }
    return out;
  }

  const CREATORS = { "healthy-gamer": "Healthy Gamer", "julien-himself": "Julien Himself" };
  const glyph = (id, size = 15) =>
    `<svg class="glyph" width="${size}" height="${size}" aria-hidden="true"><use href="#${id}"></use></svg>`;

  function resultHTML(doc, toks) {
    const label = doc.k === "concept" ? "Concept" : "Source";
    const creator = CREATORS[doc.c] || (doc.c || "").replace(/-/g, " ");
    const kind = doc.k === "concept" ? "concept" : "source";
    return `<a class="sr" href="${root}/${doc.u}">
      ${glyph("g-" + kind)}
      <span class="sr-main">
        <span class="sr-top"><span class="sr-title">${esc(doc.t)}</span>
        <span class="sr-kicker">${esc(creator)}, ${label}</span></span>
        <p class="sr-snip">${highlight(snippet(doc, toks), toks)}</p>
      </span>
    </a>`;
  }

  const SUGGESTIONS = ["motivation", "father", "comfort zone"];
  function idleHTML() {
    return `<div class="search-empty">
      <p>Start with a topic:</p>
      <div class="search-tries">${SUGGESTIONS.map(
        (q) => `<button type="button" data-suggest="${q}">${q}</button>`
      ).join("")}</div>
    </div>`;
  }
  function wireSuggestions(scope, input, run) {
    if (!scope) return;
    scope.addEventListener("click", (e) => {
      const b = e.target.closest("[data-suggest]");
      if (!b) return;
      input.value = b.dataset.suggest;
      input.focus();
      run();
    });
  }

  const modal = $("[data-search-modal]");
  const modalInput = modal ? $("[data-search-input]", modal) : null;
  const modalResults = modal ? $("[data-search-results]", modal) : null;
  let sel = -1;

  function runModal() {
    const q = modalInput.value.trim();
    sel = -1;
    if (q.length < 2) {
      modalResults.innerHTML = idleHTML();
      return Promise.resolve();
    }
    return loadIndex().then(() => {
      const res = search(q, "all");
      modalResults.innerHTML = res.length
        ? res.slice(0, 12).map((d) => resultHTML(d, tokenize(q))).join("")
        : `<div class="sr"><p class="sr-snip">No note contains all of those words. Try fewer, or a different phrasing.</p></div>`;
    });
  }

  function openModal() {
    if (!modal) return;
    modal.hidden = false;
    modalResults.innerHTML = idleHTML();
    loadIndex().then(() => modalInput && modalInput.focus());
  }
  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    if (modalInput) modalInput.value = "";
    if (modalResults) modalResults.innerHTML = "";
    sel = -1;
  }

  $$("[data-search-open]").forEach((b) => b.addEventListener("click", openModal));

  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    modalInput.addEventListener("input", runModal);
    wireSuggestions(modalResults, modalInput, runModal);
    modalInput.addEventListener("keydown", (e) => {
      const items = $$(".sr", modalResults);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!items.length) return;
        sel = e.key === "ArrowDown" ? Math.min(sel + 1, items.length - 1) : Math.max(sel - 1, 0);
        items.forEach((it, i) => it.classList.toggle("is-sel", i === sel));
        items[sel].scrollIntoView({ block: "nearest" });
      } else if (e.key === "Enter") {
        const target = items[sel] || items[0];
        if (target) window.location.href = target.getAttribute("href");
      } else if (e.key === "Escape") {
        closeModal();
      }
    });
  }

  /* inline search page */
  const pageInput = $$("[data-search-input]").find((i) => !modal || !modal.contains(i));
  if (pageInput) {
    const results = $("[data-search-results]") || $("[data-search-results]", pageInput.closest(".search-page-box"));
    const chips = $$("[data-filter]");
    let kind = new URLSearchParams(location.search).get("k") || "all";
    chips.forEach((c) => c.classList.toggle("is-on", c.dataset.filter === kind));

    const run = async () => {
      const q = pageInput.value.trim();
      const url = new URL(location.href);
      q ? url.searchParams.set("q", q) : url.searchParams.delete("q");
      kind !== "all" ? url.searchParams.set("k", kind) : url.searchParams.delete("k");
      history.replaceState(null, "", url);
      if (q.length < 2) {
        results.innerHTML = idleHTML();
        return;
      }
      await loadIndex();
      const toks = tokenize(q);
      const res = search(q, kind);
      results.innerHTML = res.length
        ? res.map((d) => resultHTML(d, toks)).join("")
        : `<div class="sr"><p class="sr-snip">Nothing matched “${esc(q)}”. The library may not cover it yet — that is different from the creator not having said it.</p></div>`;
    };

    pageInput.addEventListener("input", run);
    chips.forEach((c) =>
      c.addEventListener("click", () => {
        kind = c.dataset.filter;
        chips.forEach((x) => x.classList.toggle("is-on", x === c));
        run();
      })
    );
    wireSuggestions(results, pageInput, run);
    const q0 = new URLSearchParams(location.search).get("q");
    if (q0) {
      pageInput.value = q0;
      run();
    } else {
      results.innerHTML = idleHTML();
    }
  }

  /* global keys */
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
    if (e.key === "/" && !typing) {
      e.preventDefault();
      if (modal) openModal();
      else if (pageInput) pageInput.focus();
    }
    if (e.key === "Escape" && modal && !modal.hidden) closeModal();
  });

  /* ---------- toc highlighting ---------- */
  const tocLinks = $$(".rail-links.toc a");
  if (tocLinks.length && "IntersectionObserver" in window) {
    const map = new Map();
    tocLinks.forEach((a) => {
      const el = document.getElementById(a.getAttribute("href").slice(1));
      if (el) map.set(el, a);
    });
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          tocLinks.forEach((a) => a.classList.remove("is-active"));
          const a = map.get(en.target);
          if (a) a.classList.add("is-active");
        });
      },
      { rootMargin: "-20% 0px -70% 0px" }
    );
    map.forEach((_, el) => obs.observe(el));
  }
})();
