/* Makieta F11. Rysuje stronę w aktywnym stanie. Kod nie jest wzorem dla implementacji. */
(() => {
  const ICONS = "../../../shared/icons.svg#i-";
  const icon = (name, cls = "") => `<svg class="icon ${cls}" aria-hidden="true"><use href="${ICONS}${name}"/></svg>`;
  const plural = (n, one, few, many) => {
    const d = n % 10, h = n % 100;
    return `${n} ${n === 1 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
  };
  const offers = (n) => plural(n, "ofertę", "oferty", "ofert");
  const REASON_ZONE = "Allegro: „Oferta bierze udział w Strefie Okazji”";

  // discount: rabat zarządzany (procent). covered: ile aktywnych ofert obejmuje. manual: rabaty założone ręcznie.
  const usual = () => [
    { id: "a", name: "Damskie › Sandały", active: 214, covered: 202, discount: 15 },
    { id: "b", name: "Damskie › Botki", active: 96, covered: 0, manual: { list: [{ pct: 20, count: 88 }] } },
    { id: "c", name: "Dziecięce › Śniegowce", active: 18, covered: 0 },
    { id: "d", name: "Damskie › Baleriny", active: 41, covered: 41, discount: 15, excluded: true },
    { id: "e", name: "Męskie › Kapcie", active: 22, covered: 0, manual: { list: [{ pct: 15, count: 54 }], also: "Damskie › Kapcie" } },
    { id: "f", name: "Damskie › Kozaki", active: 57, covered: 55, discount: 15, skipped: [["14873920115", "Kozaki skórzane na słupku czarne 38"], ["14873920118", "Kozaki skórzane na słupku czarne 39"]] },
    { id: "g", name: "Damskie › Półbuty", active: 163, covered: 163, discount: 15 },
    { id: "h", name: "Damskie › Szpilki i czółenka", active: 88, covered: 88, discount: 15 },
    { id: "i", name: "Dziecięce › Sandały", active: 37, covered: 37, discount: 15 },
    { id: "j", name: "Męskie › Półbuty", active: 121, covered: 121, discount: 15 },
    { id: "k", name: "Męskie › Sandały i klapki", active: 1, covered: 1, discount: 15 },
    { id: "l", name: "Męskie › Sportowe", active: 74, covered: 74, discount: 15 },
    { id: "m", name: "Akcesoria › Wkładki", active: 9, covered: 0, excluded: true },
  ];
  const done = (rows) => rows.map((r) => settle({ ...r }, 15));

  const SCENES = {
    "zwykły dzień": () => ({ rows: usual(), last: "Dziś o 3:00: przebudowane 2, bez zmian 11." }),
    "pierwsze uruchomienie": () => ({
      enabled: false, last: "Jeszcze nie uruchomiono.",
      rows: usual().map((r) => ({ ...r, excluded: false, skipped: undefined, discount: undefined, covered: 0,
        manual: r.manual ?? (["c", "d", "m"].includes(r.id) ? undefined : { list: r.id === "g" ? [{ pct: 15, count: 120 }, { pct: 30, count: 1 }] : [{ pct: 15, count: Math.max(1, r.active - 6) }] }) })),
    }),
    "trwa przebieg": () => ({ rows: usual(), running: true, last: "Dziś o 3:00: przebudowane 2, bez zmian 11." }),
    "po nieudanej nocy": () => ({
      rows: done(usual()).map((r) => r.id === "a" ? { ...r, discount: undefined, covered: 0 } : r.id === "j" ? { ...r, active: 127, covered: 121 } : r),
      last: "Dziś o 3:34: utworzone 1, przebudowane 1, nieudane 2, bez zmian 9.", failed: true,
    }),
    "nic do zmiany": () => ({ rows: done(usual()), last: "Dziś o 3:00: bez zmian." }),
    "ładowanie": () => ({ rows: usual(), loading: true, last: "Dziś o 3:00: przebudowane 2, bez zmian 11." }),
    "błąd Allegro": () => ({ rows: usual(), error: true, last: "Dziś o 3:00: przebudowane 2, bez zmian 11." }),
    "brak ofert": () => ({ rows: [], last: "Dziś o 3:00: bez zmian." }),
  };

  /** Ta sama reguła co w spec §4: pierwszy pasujący wiersz wygrywa. */
  function plan(r, pct) {
    const free = r.active - r.covered - (r.skipped?.length ?? 0);
    if (r.excluded) return r.discount ? { kind: "remove", text: "Usunie rabat" } : { kind: "none", text: "Nic, kategoria wyłączona" };
    if (r.manual && !r.taken) return r.manual.also
      ? { kind: "manual", text: `Nic. Ten rabat obejmuje też ${r.manual.also}, usuń go w Allegro` }
      : { kind: "manual", text: r.manual.list.length > 1 ? "Nic, bo rabaty założono ręcznie" : "Nic, bo rabat założono ręcznie", take: true };
    if (r.active < 2) return { kind: "none", text: "Nic, potrzebne są 2 aktywne oferty" };
    if (r.taken) return { kind: "rebuild", text: `Zastąpi ręczny rabat: −${pct}% na ${offers(r.active)}` };
    if (!r.discount) return { kind: "create", text: `Utworzy rabat na ${offers(r.active)}` };
    const parts = [];
    if (r.discount !== pct) parts.push(`zmieni −${r.discount}% na −${pct}%`);
    if (free > 0) parts.push(`doda ${offers(free)}`);
    if (!parts.length) return { kind: "none", text: "Bez zmian" };
    const text = parts.join(" i ");
    return { kind: "rebuild", text: text[0].toUpperCase() + text.slice(1) };
  }
  function settle(r, pct) {
    const p = plan(r, pct);
    if (p.kind === "remove") return { ...r, discount: undefined, covered: 0 };
    if (p.kind === "create" || p.kind === "rebuild")
      return { ...r, discount: pct, covered: r.active - (r.skipped?.length ?? 0), manual: undefined, taken: false };
    return r;
  }
  const isChange = (p) => ["create", "rebuild", "remove"].includes(p.kind);

  let view;
  let root;
  let timer;
  function open(panel, scene) {
    clearTimeout(timer);
    document.querySelectorAll("[data-when]").forEach((p) => (p.innerHTML = ""));
    root = panel;
    view = { enabled: true, pct: 15, draft: "15", ...SCENES[scene]() };
    // Kolejność ustala się przy wczytaniu i nie zmienia się po kliknięciu przełącznika.
    const rank = (r) => { const p = plan(r, view.pct); return isChange(p) || p.kind === "manual" ? 0 : 1; };
    view.rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "pl"));
    draw();
  }

  function now(r) {
    if (r.manual) return `${r.manual.list.map((m) => `−${m.pct}% na ${offers(m.count)}`).join("<br>")}<span class="sub">${r.taken ? (r.manual.list.length > 1 ? "przejęte, do zastąpienia" : "przejęty, do zastąpienia") : r.manual.list.length > 1 ? "założone ręcznie" : "założony ręcznie"}</span>`;
    if (!r.discount) return "brak";
    if (r.active < 2) return `−${r.discount}%<span class="sub">wstrzymany przez Allegro</span>`;
    return `−${r.discount}%`;
  }
  function count(r) {
    const skipped = r.skipped?.length ?? 0;
    const free = r.active - r.covered - skipped;
    let sub = "";
    if (r.discount && !r.excluded && free > 0) sub += `<span class="sub">${free} bez rabatu</span>`;
    if (skipped) sub += `<button class="sub link" data-act="skipped" data-id="${r.id}">${plural(skipped, "pominięta", "pominięte", "pominiętych")}</button>`;
    return `${r.active}${sub}`;
  }
  const NEXT_ICON = { create: "plus", rebuild: "refresh-cw", remove: "trash-2", manual: "info" };
  function rowHtml(r) {
    const p = plan(r, view.pct);
    return `<tr class="${r.excluded ? "excluded" : ""}">
      <td class="cat">${r.name}</td>
      <td class="num">${count(r)}</td>
      <td class="col-now">${now(r)}</td>
      <td><div class="next ${isChange(p) ? "" : "next-none"}">${NEXT_ICON[p.kind] ? icon(NEXT_ICON[p.kind]) : ""}<span>${p.text}</span>
        ${p.take ? `<button class="btn btn-sm btn-outline" data-act="take" data-id="${r.id}" aria-label="Przejmij rabat kategorii ${r.name}">Przejmij</button>` : ""}</div></td>
      <td class="col-switch"><button class="switch" role="switch" aria-checked="${!r.excluded}" data-act="category" data-id="${r.id}" aria-label="Automat w kategorii ${r.name}"></button></td>
    </tr>`;
  }
  function tally() {
    const t = { create: 0, rebuild: 0, remove: 0, none: 0 };
    for (const r of view.rows) { const k = plan(r, view.pct).kind; t[k in t ? k : "none"]++; }
    return t;
  }
  function body() {
    if (view.running) return `<div class="placeholder" role="status">${icon("loader-circle", "icon-xl spin")}<p>Trwa uruchomienie</p><p class="hint" style="margin:0.25rem auto 0">Zwykle trwa do kilku minut. Możesz wyjść z tej strony.</p></div>`;
    if (view.loading) return `<div role="status"><p class="hint">Pobieram oferty i rabaty z Allegro…</p>${'<div class="skeleton skeleton-row"></div>'.repeat(8)}</div>`;
    if (view.error) return `<div class="placeholder" role="alert">${icon("cloud-off", "icon-xl")}<p>Nie udało się pobrać ofert z Allegro</p><p class="hint" style="margin:0.25rem auto 0">Allegro nie odpowiedziało. Rabaty nie zostały zmienione.</p><button class="btn" data-act="reload">${icon("refresh-cw")}Spróbuj ponownie</button></div>`;
    if (!view.rows.length) return `<div class="placeholder"><p>Brak aktywnych ofert na Allegro</p><p class="hint" style="margin:0.25rem auto 0">Kategorie pojawią się po wystawieniu ofert.</p></div>`;
    const takeable = view.rows.filter((r) => plan(r, view.pct).take);
    const all = takeable.length > 1 ? `<div class="notice">${icon("info")}<p>${plural(takeable.length, "kategoria ma", "kategorie mają", "kategorii ma")} rabat założony ręcznie. Automat ich nie zmieni, dopóki go nie przejmiesz.</p><button class="btn btn-sm btn-outline" data-act="take-all">Przejmij wszystkie (${takeable.length})</button></div>` : "";
    return `${all}<table class="categories">
      <thead><tr><th scope="col">Kategoria Allegro</th><th scope="col" class="num">Aktywne oferty</th><th scope="col">Rabat teraz</th><th scope="col">Następny przebieg</th><th scope="col">Automat</th></tr></thead>
      <tbody>${view.rows.map(rowHtml).join("")}</tbody></table>`;
  }
  function draw() {
    const focus = document.activeElement?.dataset ?? {};
    const t = tally();
    const changes = t.create + t.rebuild + t.remove;
    const blocked = view.running || view.loading || view.error || !changes;
    const dirty = view.draft !== String(view.pct);
    const why = view.running || view.loading || view.error ? "" : !view.rows.length ? "" : !changes ? "Nie ma nic do zmiany." : "";
    const off = view.running ? "disabled" : "";
    root.innerHTML = `<div class="page">
      <div><h1>Rabaty ilościowe</h1><p class="hint" style="max-width:none">−${view.pct}% na tańszą z dwóch par z tej samej kategorii Allegro.</p></div>
      ${view.failed && !view.running ? `<div class="notice notice-error" role="alert">${icon("circle-alert")}<div><p>Ostatni przebieg nie udał się w 2 kategoriach. Powody i „Ponów” są w „Akcjach w tle”.</p></div><a class="btn btn-sm btn-outline" href="../../F9-akcje-w-tle/mockup/akcje-d.html">Akcje w tle</a></div>` : ""}
      <div class="settings">
        <div class="setting"><span class="label" id="auto-label">Automat</span>
          <div class="control"><button class="switch" role="switch" aria-checked="${view.enabled}" data-act="auto" aria-labelledby="auto-label auto-text" ${off}></button><span id="auto-text">Co noc o 3:00</span></div>
          ${view.enabled ? "" : `<p class="hint">Wyłączony. Obecne rabaty zostają bez zmian.</p>`}</div>
        <div class="setting"><label class="label" for="pct">Rabat na 2. przedmiot</label>
          <div class="control"><input class="input percent" id="pct" data-act="pct" inputmode="numeric" maxlength="3" value="${view.draft}" ${view.invalid ? 'aria-invalid="true" aria-describedby="pct-error"' : ""} ${off}><span>%</span>
          <button class="btn" data-act="save" ${dirty && !view.running ? "" : "disabled"}>Zapisz</button></div>
          ${view.invalid ? `<p class="field-error" id="pct-error" role="alert">Wpisz liczbę całkowitą od 15 do 30.</p>` : ""}</div>
        <div class="setting setting-run"><div class="control"><button class="btn btn-important" data-act="run" ${blocked ? "disabled" : ""}>${icon("play")}Uruchom teraz</button></div>
          <p class="hint">${view.last}${why ? `<br>${why}` : ""}</p></div>
      </div>
      ${body()}
      <p class="sr-only" role="status">${view.said ?? ""}</p>
    </div>`;
    if (focus.act) root.querySelector(`[data-act="${focus.act}"]${focus.id ? `[data-id="${focus.id}"]` : ""}:not(:disabled)`)?.focus();
  }

  function dialog(title, content, action, onConfirm) {
    const node = document.createElement("dialog");
    node.className = "dialog";
    node.setAttribute("aria-labelledby", "dialog-title");
    node.innerHTML = `<div class="dialog-header"><h2 class="dialog-title" id="dialog-title">${title}</h2><div class="dialog-description">${content}</div></div>
      <div class="dialog-footer"><button class="btn" data-end>${action ? "Anuluj" : "Zamknij"}</button>${action ? `<button class="btn btn-important" data-end="ok">${action}</button>` : ""}</div>`;
    const back = document.activeElement?.dataset?.act ? { ...document.activeElement.dataset } : null;
    node.addEventListener("click", (e) => {
      const b = e.target.closest("[data-end]");
      if (!b) return;
      node.close();
      if (b.dataset.end === "ok") onConfirm();
    });
    node.addEventListener("close", () => {
      node.remove();
      if (back) root.querySelector(`[data-act="${back.act}"]${back.id ? `[data-id="${back.id}"]` : ""}`)?.focus();
    });
    root.append(node);
    node.showModal();
  }
  function askRun() {
    const t = tally();
    const lines = [
      t.create && `utworzy ${plural(t.create, "rabat", "rabaty", "rabatów")}`,
      t.rebuild && `przebuduje ${plural(t.rebuild, "rabat", "rabaty", "rabatów")}`,
      t.remove && `usunie ${plural(t.remove, "rabat", "rabaty", "rabatów")}`,
    ].filter(Boolean);
    dialog("Uruchomić teraz?", `<ul>${lines.map((l) => `<li>${l}</li>`).join("")}</ul>
      <p style="margin-top:0.75rem">Pozostałe kategorie (${t.none}) zostaną bez zmian.${t.rebuild ? " Przebudowywany rabat znika na chwilę, zwykle poniżej sekundy." : ""}</p>`, "Uruchom", () => {
      view.running = true; view.failed = false; draw();
      timer = setTimeout(() => {
        view.rows = view.rows.map((r) => settle(r, view.pct));
        const parts = [t.create && `utworzone ${t.create}`, t.rebuild && `przebudowane ${t.rebuild}`, t.remove && `usunięte ${t.remove}`, `bez zmian ${t.none}`].filter(Boolean);
        view.running = false; view.last = `Przed chwilą: ${parts.join(", ")}.`; view.said = `Zakończono. ${view.last}`; draw();
      }, 2500);
    });
  }
  function askTake(r) {
    const many = r.manual.list.length > 1;
    dialog(many ? "Przejąć rabaty tej kategorii?" : "Przejąć ten rabat?", `<p><b>${r.name}</b>, teraz ${r.manual.list.map((m) => `−${m.pct}% na ${offers(m.count)}`).join(" oraz ")}.</p>
      <p style="margin-top:0.75rem">Następny przebieg usunie ${many ? "te rabaty" : "ten rabat"} i założy −${view.pct}% na ${offers(r.active)}, czyli wszystkie aktywne w kategorii. Do tego czasu nic się nie zmieni.</p>`, "Przejmij", () => {
      r.taken = true; view.said = `Przejęto rabat kategorii ${r.name}.`; draw();
    });
  }

  function askTakeAll() {
    const rows = view.rows.filter((r) => plan(r, view.pct).take);
    dialog(`Przejąć rabaty ${rows.length} kategorii?`, `<p>Następny przebieg zastąpi je rabatem −${view.pct}% na wszystkie aktywne oferty kategorii. Do tego czasu nic się nie zmieni.</p>
      <ul class="take-list">${rows.map((r) => `<li>${r.name}, teraz ${r.manual.list.map((m) => `−${m.pct}%`).join(" i ")}</li>`).join("")}</ul>`, "Przejmij", () => {
      for (const r of rows) r.taken = true;
      view.said = `Przejęto rabaty ${rows.length} kategorii.`; draw();
    });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b || !root?.contains(b)) return;
    const r = view.rows.find((x) => x.id === b.dataset.id);
    const act = b.dataset.act;
    if (act === "auto") { view.enabled = !view.enabled; view.said = "Zapisano."; draw(); }
    if (act === "category") { r.excluded = !r.excluded; view.said = "Zapisano."; draw(); }
    if (act === "save") {
      const n = /^\d+$/.test(view.draft) ? Number(view.draft) : 0;
      view.invalid = n < 15 || n > 30;
      if (!view.invalid) { view.pct = n; view.draft = String(n); view.said = "Zapisano."; }
      draw();
      if (view.invalid) root.querySelector("#pct").focus();
    }
    if (act === "run") askRun();
    if (act === "take") askTake(r);
    if (act === "take-all") askTakeAll();
    if (act === "skipped") dialog("Oferty pominięte", `<p>Allegro nie przyjęło ich do rabatu. Spróbujemy ponownie przy następnej przebudowie kategorii.</p><ul style="margin-top:0.75rem">${r.skipped.map(([id, n]) => `<li>${n} (${id})</li>`).join("")}</ul><p style="margin-top:0.75rem">${REASON_ZONE}</p>`);
    if (act === "reload") { view.error = false; view.loading = true; draw(); timer = setTimeout(() => { view.loading = false; draw(); }, 1200); }
  });
  document.addEventListener("input", (e) => {
    if (e.target.id !== "pct") return;
    view.draft = e.target.value.trim();
    root.querySelector('[data-act="save"]').disabled = view.draft === String(view.pct);
  });
  document.addEventListener("keydown", (e) => {
    if (e.target.id === "pct" && e.key === "Enter") root.querySelector('[data-act="save"]:not(:disabled)')?.click();
  });

  function sync() {
    const panel = document.querySelector("[data-screen].mockup-active [data-when].mockup-active");
    if (!panel || panel === root) return;
    const screen = panel.closest("[data-screen]").dataset.screen;
    if (screen === "Rabaty") return open(panel, panel.dataset.when);
    open(panel, ["kilka rabatów", "wszystkie naraz"].includes(panel.dataset.when) ? "pierwsze uruchomienie" : "zwykły dzień");
    if (screen === "Okno uruchomienia") askRun();
    else if (panel.dataset.when === "wszystkie naraz") askTakeAll();
    else askTake(view.rows.find((r) => r.id === (panel.dataset.when === "kilka rabatów" ? "g" : "b")));
  }
  document.addEventListener("DOMContentLoaded", () => {
    new MutationObserver(sync).observe(document.querySelector("main"), { subtree: true, attributes: true, attributeFilter: ["class"] });
    setTimeout(sync);
  });
})();
