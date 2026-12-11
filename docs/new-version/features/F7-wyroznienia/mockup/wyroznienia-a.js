// F7, wariant A: jedna działająca strona. Ekrany i stany z paska ustawiają tylko punkt startowy (PRESETS).
(() => {
  const { oferty, propozycje, foto, ikona, oferta, kolor, KOSZT } = window.F7;
  const app = document.getElementById("app");
  const PER_PAGE = 20;
  const END = "21.12.2026";

  // ---------- Teksty ----------
  const plural = (n, one, few, many) => {
    const d = n % 10, h = n % 100;
    return n === 1 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
  };
  const offersText = (n) => `${n} ${plural(n, "oferta", "oferty", "ofert")}`;
  const dec = (n, digits = 1) => n.toFixed(digits).replace(".", ",");
  const pln = (n) => `${dec(n, 2)} zł`;
  const date = (iso) => iso.split("-").reverse().map((p, i) => (i === 0 ? String(Number(p)) : p)).join(".");
  const upper = (t) => t[0].toUpperCase() + t.slice(1);
  const name = (o) => {
    const k = kolor(o.kolorId);
    return `${k.model}, ${k.kolor}`;
  };

  // ---------- Stan ----------
  let s;
  let timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function reset() {
    timers.forEach(clearTimeout);
    timers = [];
    const slots = (group) => propozycje[group].map((id) => ({ group, id, proposed: id, on: true }));
    s = {
      view: "list", // list | loading | error | run
      date: window.F7.DANE_Z, stale: false, refreshing: false,
      slots: [...slots("nowe"), ...slots("sprawdzone")],
      added: [], // id ofert dodanych z pozostałych
      open: new Set(), // rozwinięte punktacje
      sort: { key: "date", dir: "desc" }, min: 0, page: 0,
      confirm: false,
      run: [], // { id, group, status: wait | on | expire | ok | fail | alarm, error }
      enabled: new Set(), alarms: new Set(),
    };
  }

  const locked = (o) => s.enabled.has(o.id) || o.niespelnione === "ta oferta jest już wyróżniona";
  const reason = (o) => {
    if (locked(o)) return "Ta oferta jest już wyróżniona";
    if (o.niespelnione) return upper(o.niespelnione);
    if (o.czekaNaSezon) return "Poza sezonem, kolor bez zamówień";
    return null;
  };
  const picked = () => [
    ...s.slots.filter((x) => x.on).map((x) => ({ id: x.id, group: x.group })),
    ...s.added.map((id) => ({ id, group: "dodane" })),
  ];

  // ---------- Statystyki i sortowanie ----------
  const STATS = [
    { key: "orders", label: "Zamówienia oferty", get: (o) => o.zamowienia },
    { key: "colorOrders", label: "Zamówienia koloru", get: (o) => kolor(o.kolorId).zamowienia },
    { key: "pairs", label: "Dostępne pary", get: (o) => o.pary },
    { key: "visits", label: "Wizyty", get: (o) => o.wizyty, small: true },
    { key: "likes", label: "Ulubione", get: (o) => o.ulubione, small: true },
    { key: "conv", label: "Konwersja koloru", get: (o) => kolor(o.kolorId).konwersja, format: (v) => (v ? `${dec(v)}%` : "0%") },
  ];
  for (const st of STATS) st.max = Math.max(...oferty.map(st.get));
  const SORT = {
    ...Object.fromEntries(STATS.map((st) => [st.key, st.get])),
    date: (o) => Date.parse(kolor(o.kolorId).dataDodania),
    score: (o) => o.ocena,
  };

  function rest() {
    const top = new Set(s.slots.map((x) => x.id));
    const get = SORT[s.sort.key];
    const sign = s.sort.dir === "desc" ? -1 : 1;
    return oferty
      .filter((o) => !top.has(o.id) && o.zamowienia >= s.min)
      .sort((a, b) => sign * (get(a) - get(b)) || SORT.date(b) - SORT.date(a) || oferty.indexOf(a) - oferty.indexOf(b));
  }

  // ---------- Wiersz oferty ----------
  const statCell = (st, o) => {
    const v = st.get(o);
    return `<td class="num"><span class="stat ${v ? "" : "zero"}">${st.format ? st.format(v) : v}</span>
      <span class="bar"><i style="width:${(v / st.max) * 100}%"></i></span></td>`;
  };

  function sizesCell(o, changeFrom) {
    const k = kolor(o.kolorId);
    const chosen = new Set(picked().map((x) => x.id));
    return `<div class="sizes">${k.rozmiary.map((r) => {
      const id = `${k.id}-${r.rozmiar}`;
      const on = r.rozmiar === o.rozmiar;
      const other = oferta(id);
      const inner = `<b>${r.rozmiar}</b><span class="${r.pary ? "" : "z"}">${r.pary}</span><span class="${r.zamowienia ? "" : "z"}">${r.zamowienia}</span>`;
      const text = `Rozmiar ${r.rozmiar}, ${r.pary} ${plural(r.pary, "para", "pary", "par")}, ${r.zamowienia} ${plural(r.zamowienia, "zamówienie", "zamówienia", "zamówień")}`;
      const cls = `size ${on ? "on" : ""} ${r.pary ? "" : "none"}`;
      if (!changeFrom) return `<div class="${cls}" title="${text}">${inner}</div>`;
      const block = !other ? "brak par" : !on && chosen.has(id) ? "już wybrany" : !on && locked(other) ? "już wyróżniony" : "";
      const full = block ? `${text}, ${block}` : text;
      return `<button type="button" class="${cls}" data-act="size" data-from="${changeFrom}" data-to="${id}" data-key="size-${k.id}-${r.rozmiar}"
        aria-pressed="${on}" aria-label="${full}" title="${full}" ${block ? "disabled" : ""}>${inner}</button>`;
    }).join("")}</div>`;
  }

  function promoCell(o) {
    const k = kolor(o.kolorId);
    const mine = [...s.enabled].map(oferta).filter((x) => x.kolorId === k.id);
    if (mine.length) return `Trwa do ${END}<span class="hint">rozmiar ${mine.map((x) => x.rozmiar).join(", ")}</span>`;
    const w = k.wyroznienie;
    if (!w) return `<span class="text-muted">Nowy, bez wyróżnień</span>`;
    const sold = w.sprzedaz ? `<b>${w.sprzedaz} ${plural(w.sprzedaz, "sprzedana", "sprzedane", "sprzedanych")}</b>` : `<span class="text-muted">0 sprzedanych</span>`;
    if (w.trwa) return `${sold}<span class="hint">trwa do ${11 + w.zostaloDni}.12.2026, rozmiar ${w.trwa}</span>`;
    return `${sold}<span class="hint">do ${date(w.koniec)}</span>`;
  }

  // mode: "slot" (propozycja), "added" (dodana, w górnej tabeli), "rest"
  function row(o, mode, slot) {
    const k = kolor(o.kolorId);
    const key = `${mode === "rest" ? "rest" : "top"}-${o.id}`;
    const on = mode === "slot" ? slot.on : mode === "added" || s.added.includes(o.id);
    const isLocked = locked(o);
    const why = reason(o);
    const open = s.open.has(key);
    const same = mode === "rest" && !on
      ? picked().map((x) => oferta(x.id)).filter((x) => x.kolorId === o.kolorId).map((x) => x.rozmiar)
      : [];
    const notes = [
      mode === "slot" && slot.id !== slot.proposed ? `<span class="hint">Proponowany był ${oferta(slot.proposed).rozmiar}</span>` : "",
      why ? `<span class="reason">${ikona("triangle-alert")}<span>${why}</span></span>` : "",
      mode === "rest" && o.zamowienia ? `<span class="badge badge-secondary">ma zamówienie</span>` : "",
      same.length ? `<span class="hint">Wybrano już rozmiar ${same.join(", ")}</span>` : "",
    ].join("");
    return `<tr data-offer="${o.id}" data-row="${key}" ${on && mode === "rest" ? "data-on" : ""} class="${mode === "slot" && !on ? "off" : ""}">
      <td><input type="checkbox" class="checkbox" id="c-${key}" data-act="toggle" data-mode="${mode}" data-id="${o.id}" data-key="c-${key}"
        aria-label="${name(o)}, rozmiar ${o.rozmiar}" ${on ? "checked" : ""} ${isLocked ? "disabled" : ""}></td>
      <td><label class="product ${isLocked ? "locked" : ""}" for="c-${key}"><span class="photo">${foto(k.id)}</span>
        <span><span class="product-size">Rozmiar ${o.rozmiar}</span><br><span class="product-name">${name(o)}</span>${notes && "<br>"}${notes}</span></label></td>
      ${STATS.map((st) => statCell(st, o)).join("")}
      <td>${sizesCell(o, mode === "rest" ? null : o.id)}</td>
      <td class="small c-promo-cell">${promoCell(o)}</td>
      <td class="small">${date(k.dataDodania)}</td>
      <td class="num"><button type="button" class="score" data-act="score" data-id="${key}" data-key="score-${key}" aria-expanded="${open}"
        aria-label="Ocena ${o.ocena}, pokaż punkty" title="Pokaż punkty">${o.ocena}${ikona("chevron-down", "icon-sm")}</button></td>
    </tr>${open ? breakdown(o) : ""}`;
  }

  function breakdown(o) {
    const k = kolor(o.kolorId);
    const sizesOk = k.dostepneRozmiary >= 3;
    const condition = (ok, text) => `<div class="line ${ok ? "" : "bad"}">${ikona(ok ? "check" : "x")}<span>${text}</span></div>`;
    return `<tr class="details"><td colspan="12"><div class="breakdown">
      <div><h3>Ocena ${o.ocena} na 100</h3><div class="criteria">${o.punkty.map((p) => `
        <div class="criterion"><span>${p.kryterium}</span><span class="bar"><i style="width:${(p.punkty / p.maks) * 100}%"></i></span>
        <span>${dec(p.punkty)} z ${String(p.maks).replace(".", ",")}</span></div>`).join("")}</div>
        ${o.nowa ? `<p class="hint" style="margin-top:0.75rem">Nowy kolor nie ma punktów za wcześniejsze wyróżnienie. Porównuj tę ocenę tylko z innymi nowymi.</p>` : ""}</div>
      <div class="conditions"><h3>Warunki propozycji</h3>
        ${condition(true, `Dostępne pary: ${o.pary}`)}
        ${condition(sizesOk, `Dostępne rozmiary koloru: ${k.dostepneRozmiary}${sizesOk ? "" : ", potrzebne 3"}`)}
        ${condition(o.sasiedzi > 0, o.sasiedzi ? `Dostępne sąsiednie rozmiary: ${o.sasiedzi}` : "Brak sąsiednich rozmiarów")}
        ${o.czekaNaSezon ? condition(false, "Poza sezonem, kolor bez zamówień") : ""}
        ${locked(o) ? condition(false, "Ta oferta jest już wyróżniona") : ""}</div>
    </div></td></tr>`;
  }

  // ---------- Tabele ----------
  function head(sortable) {
    const th = (key, label, cls) => {
      const on = s.sort.key === key;
      if (!sortable) return `<th class="${cls}">${label}</th>`;
      return `<th class="${cls}" aria-sort="${on ? (s.sort.dir === "desc" ? "descending" : "ascending") : "none"}">
        <button type="button" class="sort" data-act="sort" data-id="${key}" data-key="sort-${key}" ${on ? `data-on data-dir="${s.sort.dir}"` : ""}>${label}${ikona(on ? "chevron-down" : "chevrons-up-down")}</button></th>`;
    };
    const all = s.slots.length + s.added.length;
    return `<thead><tr>
      <th class="c-check">${sortable ? "" : `<input type="checkbox" class="checkbox" data-act="all" data-key="all" aria-label="Zaznacz wszystkie" title="Zaznacz wszystkie" ${all && picked().length === all ? "checked" : ""}>`}</th>
      <th>Oferta</th>
      ${STATS.map((st) => th(st.key, st.label, `num ${st.small ? "c-num-s" : "c-num"}`)).join("")}
      <th class="c-sizes"><div class="sizes-head">Rozmiary koloru<span>dostępne pary</span><span>zamówienia</span></div></th>
      <th class="c-promo">Wcześniejsze wyróżnienie</th>
      ${th("date", "Data dodania", "c-date")}${th("score", "Ocena", "num c-score")}
    </tr></thead>`;
  }

  function topSection() {
    const groups = [["nowe", "Nowe"], ["sprawdzone", "Sprawdzone"]];
    const body = groups.map(([id, label]) => {
      const slots = s.slots.filter((x) => x.group === id);
      return slots.length ? `<tr class="group"><td colspan="12">${label} <span class="text-muted">${slots.length}</span></td></tr>
        ${slots.map((x) => row(oferta(x.id), "slot", x)).join("")}` : "";
    }).join("") + (s.added.length ? `<tr class="group"><td colspan="12">Dodane z pozostałych ofert <span class="text-muted">${s.added.length}</span></td></tr>
      ${s.added.map((id) => row(oferta(id), "added")).join("")}` : "");
    const none = s.slots.length ? "" : `<div class="empty"><h3>Brak propozycji</h3>
      <p class="text-sm text-muted">${s.enabled.size ? "Wszystkie proponowane oferty są już wyróżnione." : "Żadna oferta nie spełnia teraz warunków i minimalnej oceny."} Możesz wybrać oferty z listy poniżej.</p></div>`;
    return `<section class="section" id="top"><div class="section-head"><h2>Do wyróżnienia</h2>
      <span class="text-sm text-muted">Zamówienia, wizyty i konwersja z 30 dni. Pary i ulubione na dziś.${body ? " Kliknij rozmiar, aby go zmienić." : ""}</span></div>
      ${none}${body ? `<table class="table offers top-table">${head(false)}<tbody>${body}</tbody></table>` : ""}</section>`;
  }

  function restSection() {
    const list = rest();
    const pages = Math.max(Math.ceil(list.length / PER_PAGE), 1);
    s.page = Math.min(s.page, pages - 1);
    const from = s.page * PER_PAGE;
    const shown = list.slice(from, from + PER_PAGE);
    return `<section class="section" id="rest"><div class="section-head">
      <h2>Pozostałe oferty <span class="text-muted">${list.length}</span></h2>
      <label class="label">Zamówienia oferty, co najmniej
        <input class="input" type="number" min="0" step="1" value="${s.min}" data-act="min" data-key="min"></label></div>
      <table class="table offers">${head(true)}<tbody>${shown.map((o) => row(o, "rest")).join("")}</tbody></table>
      ${list.length ? `<div class="pages text-sm"><span class="text-muted">${from + 1}–${from + shown.length} z ${list.length}</span>
        <button type="button" class="btn btn-outline btn-sm" data-act="page" data-id="-1" data-key="prev" aria-label="Poprzednia strona" ${s.page ? "" : "disabled"}>${ikona("chevron-left")}</button>
        <button type="button" class="btn btn-outline btn-sm" data-act="page" data-id="1" data-key="next" aria-label="Następna strona" ${s.page < pages - 1 ? "" : "disabled"}>${ikona("chevron-right")}</button></div>`
      : `<div class="empty"><h3>Brak ofert z co najmniej ${s.min} ${plural(s.min, "zamówieniem", "zamówieniami", "zamówieniami")}</h3>
        <button type="button" class="btn btn-outline" data-act="clear" data-key="clear">Wyczyść filtr</button></div>`}</section>`;
  }

  // ---------- Strona ----------
  function pageHead() {
    const run = s.view === "run";
    return `<header class="page-head"><h1>Wyróżnienia ofert</h1>${run ? "" : `<div class="row gap-4">
      ${s.view === "list" ? `<span class="text-sm ${s.stale ? "" : "text-muted"}">Dane z ${s.date}</span>` : ""}
      <button type="button" class="btn btn-outline" data-act="refresh" data-key="refresh" ${s.refreshing || s.view === "loading" ? "disabled" : ""}>
      ${ikona("refresh-cw", s.refreshing || s.view === "loading" ? "spin" : "")}${s.refreshing || s.view === "loading" ? "Pobieranie danych" : "Odśwież dane"}</button></div>`}</header>`;
  }

  function choiceBar() {
    const n = picked().length;
    return `<div class="choice"><span class="choice-sum" aria-live="polite">${n ? `${offersText(n)}, ${pln(n * KOSZT)}` : "Nic nie wybrano"}</span>
      <nav class="row grow" aria-label="Sekcje strony"><button type="button" class="btn btn-ghost" data-act="go" data-id="top" data-key="go-top">Do wyróżnienia</button>
      <button type="button" class="btn btn-ghost" data-act="go" data-id="rest" data-key="go-rest">Pozostałe oferty</button></nav>
      <button type="button" class="btn btn-important" data-act="confirm" data-key="confirm" ${n && !s.refreshing ? "" : "disabled"}>Włącz wyróżnienia</button></div>`;
  }

  const alarmNotice = (n, busy) => `<div class="notice danger" role="alert">${ikona("triangle-alert", "icon-lg")}
    <p class="grow"><b>${n === 1 ? "1 wyróżnienie może odnowić się płatnie" : `${n} ${plural(n, "", "wyróżnienia mogą", "wyróżnień może")} odnowić się płatnie`} ${END}.</b><br>
    Allegro nie potwierdziło wygaśnięcia po 10 dniach. Odnowienie kosztuje ${pln(KOSZT)} za ofertę.</p>
    <button type="button" class="btn btn-destructive" data-act="retry-expire" data-key="retry-expire" ${busy ? "disabled" : ""}>Ponów wyłączenie odnowienia</button></div>`;

  function listView() {
    return `${s.alarms.size ? alarmNotice(s.alarms.size, false) : ""}
      ${s.stale ? `<div class="notice">${ikona("clock", "icon-lg")}<p class="grow"><b>Dane są sprzed 3 dni.</b> Statystyki i trwające wyróżnienia mogły się zmienić. Odśwież je przed wyborem.</p>
        <button type="button" class="btn" data-act="refresh" data-key="refresh2" ${s.refreshing ? "disabled" : ""}>Odśwież dane</button></div>` : ""}
      ${choiceBar()}${topSection()}${restSection()}`;
  }

  const loadingView = () => `<div class="skeleton" style="height:3.5rem"></div>
    <section class="section" aria-busy="true"><div class="section-head"><h2>Do wyróżnienia</h2></div>
    <div class="stack gap-2">${'<div class="skeleton" style="height:4.25rem"></div>'.repeat(8)}</div></section>`;

  const errorView = () => `<div class="empty" role="alert">${ikona("circle-alert", "icon-xl text-destructive")}<h3>Nie udało się pobrać danych z Allegro</h3>
    <p class="text-sm text-muted">Pobrano tylko część ofert, więc lista byłaby niepełna. Ostatnie pełne dane są z 8.12.2026, 06:10.</p>
    <div class="row"><button type="button" class="btn btn-important" data-act="refresh" data-key="again">Spróbuj ponownie</button>
    <button type="button" class="btn btn-outline" data-act="old-data" data-key="old">Pokaż dane z 8.12.2026</button></div></div>`;

  const line = (o) => `<span class="line"><span class="photo">${foto(o.kolorId)}</span><span>${name(o)}</span></span>`;

  function confirmDialog() {
    const list = picked().map((x) => oferta(x.id));
    const bad = list.filter(reason);
    const ordered = [...bad, ...list.filter((o) => !reason(o))];
    return `<div class="dialog-overlay" id="confirm"><div class="dialog confirm" role="dialog" aria-modal="true" aria-labelledby="confirm-title" tabindex="-1">
      <div class="dialog-header"><h2 class="dialog-title" id="confirm-title">Włączyć ${list.length} ${plural(list.length, "wyróżnienie", "wyróżnienia", "wyróżnień")}?</h2></div>
      <button type="button" class="dialog-close" data-act="cancel" aria-label="Zamknij">${ikona("x")}</button>
      <dl class="facts"><dt>Koszt</dt><dd><b class="text-lg">${pln(list.length * KOSZT)}</b> <span class="text-muted">(${list.length} × ${pln(KOSZT)})</span></dd>
        <dt>Dodatkowa prowizja</dt><dd>0,75 prowizji podstawowej, tylko od sprzedaży wyróżnionej oferty</dd>
        <dt>Koniec</dt><dd>${END}, po 10 dniach, bez odnowienia</dd></dl>
      ${bad.length ? `<div class="notice danger">${ikona("triangle-alert")}<div class="grow"><b>${bad.length === 1 ? "1 oferta nie spełnia" : `${bad.length} ${plural(bad.length, "", "oferty nie spełniają", "ofert nie spełnia")}`} warunków</b>
        ${bad.map((o) => `<div>${name(o)}, rozmiar ${o.rozmiar}: ${reason(o).toLowerCase()}</div>`).join("")}</div></div>` : ""}
      <div class="confirm-list" tabindex="0" aria-label="Oferty do wyróżnienia"><table class="table"><thead><tr><th>Oferta</th><th>Rozmiar</th><th class="num">Zamówienia oferty</th><th class="num">Dostępne pary</th></tr></thead>
        <tbody>${ordered.map((o) => `<tr data-offer="${o.id}"><td>${line(o)}</td><td><b>${o.rozmiar}</b></td><td class="num">${o.zamowienia}</td><td class="num">${o.pary}</td></tr>`).join("")}</tbody></table></div>
      <div class="dialog-footer"><button type="button" class="btn btn-outline" data-act="cancel">Wróć do wyboru</button>
        <button type="button" class="btn btn-important" data-act="enable" data-key="enable">Włącz za ${pln(list.length * KOSZT)}</button></div>
    </div></div>`;
  }

  // ---------- Włączanie i wynik ----------
  const busy = (x) => ["wait", "on", "expire"].includes(x.status);
  const RANK = { alarm: 0, fail: 1 };

  function statusCell(x, working) {
    const off = working ? "disabled" : ""; // jedno włączanie naraz
    const st = (cls, icon, text, spin) => `<div class="status ${cls}">${ikona(icon, spin ? "spin" : "")}<span class="grow">${text}</span>`;
    switch (x.status) {
      case "wait": return `${st("wait", "clock", "Czeka")}</div>`;
      case "on": return `${st("", "loader-circle", "Włączanie wyróżnienia", true)}</div>`;
      case "expire": return `${st("", "loader-circle", "Wyłączanie odnowienia", true)}</div>`;
      case "ok": return `${st("ok", "check", `Włączone do ${END}, bez odnowienia`)}</div>`;
      case "fail": return `${st("bad", "x", `<b>Nie włączono.</b> ${x.error}`)}
        <button type="button" class="btn btn-sm btn-outline" data-act="retry" data-id="${x.id}" data-key="retry-${x.id}" aria-label="Ponów: ${name(oferta(x.id))}" ${off}>Ponów</button></div>`;
      default: return `${st("bad", "triangle-alert", `<b>Włączone, ale wygaśnięcie niepotwierdzone.</b> Może odnowić się płatnie ${END}.`)}
        <button type="button" class="btn btn-sm btn-destructive" data-act="retry-expire" data-id="${x.id}" data-key="expire-${x.id}" aria-label="Ponów wyłączenie odnowienia: ${name(oferta(x.id))}" ${off}>Ponów wyłączenie</button></div>`;
    }
  }

  function runView() {
    const n = s.run.length;
    const working = s.run.some(busy);
    const count = (st) => s.run.filter((x) => x.status === st).length;
    const fail = count("fail"), alarm = count("alarm"), on = count("ok") + alarm;
    // Kolejność ustala się po zakończeniu, w trakcie wiersze stoją w miejscu.
    const rows = working ? s.run : [...s.run].sort((a, b) => (RANK[a.status] ?? 2) - (RANK[b.status] ?? 2));
    const title = working ? `Włączanie: gotowe ${n - s.run.filter(busy).length} z ${n}`
      : fail ? `Włączono ${on} z ${offersOf(n)}` : `Włączono ${n === 1 ? "wyróżnienie" : `wszystkie wyróżnienia: ${n}`}`;
    return `${alarm ? alarmNotice(alarm, working) : ""}
      <div class="section-head"><div><h2 aria-live="polite">${title}</h2>
        <p class="text-sm text-muted">${working ? "Każda oferta jest najpierw wyróżniana, a potem ustawiana na wygaśnięcie." : `Koszt włączonych: ${pln(on * KOSZT)}.`}</p></div>
        ${working ? "" : `<div class="row">${fail ? `<button type="button" class="btn btn-important" data-act="retry" data-key="retry-all">Ponów nieudane (${fail})</button>` : ""}
          <button type="button" class="btn ${fail || alarm ? "btn-outline" : "btn-important"}" data-act="back" data-key="back">Wróć do ofert</button></div>`}</div>
      <table class="table results"><thead><tr><th style="width:20rem">Oferta</th><th style="width:6rem">Rozmiar</th><th>Wynik</th></tr></thead>
      <tbody>${rows.map((x) => {
        const o = oferta(x.id);
        return `<tr data-offer="${o.id}" class="${x.status === "alarm" ? "alarm" : ""}"><td>${line(o)}</td><td><b>${o.rozmiar}</b></td><td>${statusCell(x, working)}</td></tr>`;
      }).join("")}</tbody></table>`;
  }
  const offersOf = (n) => `${n} ${n === 1 ? "oferty" : "ofert"}`;

  const ERRORS = ["Allegro nie odpowiedziało na czas.", "Allegro odrzuciło żądanie: za dużo zapytań naraz."];

  // Dwa kroki dla każdej oferty (spec §5). result(i) -> "ok" | "fail" | "alarm"
  function process(items, result) {
    const step = (i) => {
      if (i === items.length) return;
      const x = items[i];
      x.status = "on";
      render();
      later(() => {
        const r = result(i);
        if (r === "fail") {
          Object.assign(x, { status: "fail", error: ERRORS[0] });
          render();
          return step(i + 1);
        }
        x.status = "expire";
        render();
        later(() => {
          x.status = r;
          render();
          step(i + 1);
        }, 140);
      }, 180);
    };
    items.forEach((x) => (x.status = "wait"));
    step(0);
  }

  function enable() {
    s.run = picked().map((x) => ({ ...x, status: "wait" }));
    s.confirm = false;
    s.view = "run";
    const many = s.run.length >= 6;
    window.scrollTo(0, 0);
    process(s.run, (i) => (many && i === 1 ? "fail" : many && i === 4 ? "alarm" : "ok"));
  }

  function retryExpire(id) {
    const target = (x) => x.status === "alarm" && (!id || x.id === id);
    if (s.view === "run") {
      const items = s.run.filter(target);
      items.forEach((x) => (x.status = "expire"));
      render();
      later(() => {
        items.forEach((x) => (x.status = "ok"));
        render();
      }, 900);
    } else {
      s.alarms.clear();
      render();
    }
  }

  function back() {
    const done = s.run.filter((x) => x.status === "ok" || x.status === "alarm");
    done.forEach((x) => s.enabled.add(x.id));
    s.run.filter((x) => x.status === "alarm").forEach((x) => s.alarms.add(x.id));
    s.slots = s.slots.filter((x) => !s.enabled.has(x.id));
    s.added = s.added.filter((id) => !s.enabled.has(id));
    Object.assign(s, { run: [], view: "list", page: 0 });
    render();
    window.scrollTo(0, 0);
  }

  // ---------- Rysowanie ----------
  function render() {
    const focus = document.activeElement?.dataset?.key;
    const list = document.querySelector(".confirm-list")?.scrollTop;
    const view = { list: listView, loading: loadingView, error: errorView, run: runView }[s.view]();
    app.innerHTML = `<main class="panel-main" ${s.confirm ? "inert" : ""}>${pageHead()}${view}</main>${s.confirm ? confirmDialog() : ""}`;
    const all = app.querySelector('[data-act="all"]');
    if (all) {
      const n = picked().length;
      all.indeterminate = n > 0 && !all.checked;
    }
    if (list) document.querySelector(".confirm-list").scrollTop = list;
    if (focus) app.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }

  // Po zmianie kliknięty element zostaje w tym samym miejscu ekranu, nawet gdy wyżej przybył wiersz.
  function renderKeeping(key) {
    const find = () => app.querySelector(`[data-key="${CSS.escape(key)}"]`);
    const before = find()?.getBoundingClientRect().top;
    render();
    const after = find()?.getBoundingClientRect().top;
    if (before !== undefined && after !== undefined) window.scrollBy(0, after - before);
  }

  const goTo = (id) => document.getElementById(id)?.scrollIntoView();

  function refresh() {
    const first = s.view !== "list";
    if (first) s.view = "loading";
    s.refreshing = true;
    render();
    later(() => {
      Object.assign(s, { refreshing: false, stale: false, view: "list", date: "11.12.2026, 10:42" });
      render();
    }, 1200);
  }

  function changeSize(from, to) {
    const slot = s.slots.find((x) => x.id === from);
    if (slot) Object.assign(slot, { id: to, on: true });
    else s.added = s.added.map((id) => (id === from ? to : id));
    if (s.open.delete(`top-${from}`)) s.open.add(`top-${to}`);
  }

  const ACTIONS = {
    toggle({ id, mode }, el) {
      if (mode === "slot") {
        const slot = s.slots.find((x) => x.id === id);
        slot.on = el.checked;
      } else if (el.checked) s.added.push(id);
      else s.added = s.added.filter((x) => x !== id);
    },
    all(_, el) {
      s.slots.forEach((x) => (x.on = el.checked));
      if (!el.checked) s.added = [];
    },
    size: ({ from, to }) => changeSize(from, to),
    score({ id }) {
      if (!s.open.delete(id)) s.open.add(id);
    },
    sort({ id }) {
      s.sort = { key: id, dir: s.sort.key === id && s.sort.dir === "desc" ? "asc" : "desc" };
      s.page = 0;
      render();
      goTo("rest");
      return true;
    },
    page({ id }) {
      s.page += Number(id);
      render();
      goTo("rest");
      return true;
    },
    clear() {
      s.min = 0;
      s.page = 0;
    },
    go({ id }) {
      goTo(id);
      return true;
    },
    refresh: () => (refresh(), true),
    "old-data"() {
      Object.assign(s, { view: "list", stale: true, date: "8.12.2026, 06:10" });
    },
    confirm() {
      s.confirm = true;
      render();
      app.querySelector(".dialog").focus();
      return true;
    },
    cancel: () => (closeConfirm(), true),
    enable: () => (enable(), true),
    retry({ id }) {
      process(s.run.filter((x) => x.status === "fail" && (!id || x.id === id)), () => "ok");
      return true;
    },
    "retry-expire": ({ id }) => (retryExpire(id), true),
    back: () => (back(), true),
  };

  function closeConfirm() {
    if (!s.confirm) return;
    s.confirm = false;
    render();
    app.querySelector('[data-act="confirm"]')?.focus({ preventScroll: true });
  }

  function act(el) {
    const done = ACTIONS[el.dataset.act](el.dataset, el);
    if (!done) renderKeeping(el.dataset.key);
  }

  app.addEventListener("click", (event) => {
    if (event.target.id === "confirm") return closeConfirm();
    const el = event.target.closest("[data-act]");
    if (el && el.tagName !== "INPUT") act(el);
  });
  app.addEventListener("change", (event) => {
    if (event.target.matches('input[type="checkbox"][data-act]')) act(event.target);
  });
  app.addEventListener("input", (event) => {
    if (event.target.dataset.act !== "min") return;
    const value = Math.max(0, Math.floor(Number(event.target.value) || 0));
    if (value === s.min) return;
    s.min = value;
    s.page = 0;
    renderKeeping("min");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeConfirm();
  });

  // ---------- Punkty startowe ekranów i stanów ----------
  const showRow = (key) => {
    const r = app.querySelector(`[data-row="${key}"]`);
    if (r) window.scrollTo(0, r.getBoundingClientRect().top + window.scrollY - 200);
  };
  const finished = (bad) => {
    s.view = "run";
    s.run = picked().map((x, i) => ({ ...x, status: "ok", ...bad[i] }));
  };
  const PRESETS = {
    "Wyróżnienia": {
      "Lista": () => {},
      "Ładowanie": () => { s.view = "loading"; },
      "Błąd pobrania z Allegro": () => { s.view = "error"; },
      "Dane nieaktualne": () => Object.assign(s, { stale: true, date: "8.12.2026, 06:10" }),
      "Brak propozycji": () => { s.slots = []; },
      "Nic niewybrane": () => s.slots.forEach((x) => (x.on = false)),
    },
    "Pozostałe oferty": {
      "Lista": () => () => goTo("rest"),
      "Po sortowaniu i filtrze": () => {
        Object.assign(s, { min: 1, sort: { key: "visits", dir: "desc" } });
        return () => goTo("rest");
      },
      "Filtr bez trafień": () => { s.min = 6; return () => goTo("rest"); },
      "Dodana oferta niespełniająca warunków": () => {
        Object.assign(s, { added: ["k8-42"], min: 1 });
        return () => showRow("rest-k8-42");
      },
    },
    "Punktacja oferty": {
      "Sprawdzona": () => { s.open.add("top-k12-38"); return () => showRow("top-k12-38"); },
      "Nowa": () => { s.open.add("top-k17-27"); return () => showRow("top-k17-27"); },
      "Niespełniony warunek": () => {
        s.min = 1;
        s.open.add("rest-k8-42");
        return () => showRow("rest-k8-42");
      },
    },
    "Potwierdzenie": {
      "Zwykłe": () => { s.confirm = true; },
      "Z ofertą niespełniającą warunków": () => Object.assign(s, { added: ["k8-42"], confirm: true }) && undefined,
    },
    "Włączanie": {
      "W toku": () => {
        s.view = "run";
        s.run = picked().map((x, i) => ({ ...x, status: i < 7 ? "ok" : i === 7 ? "expire" : "wait" }));
      },
    },
    "Wynik": {
      "Wszystkie włączone": () => finished({}),
      "Część nieudana": () => finished({ 1: { status: "fail", error: ERRORS[0] }, 13: { status: "fail", error: ERRORS[1] } }),
      "Brak potwierdzonego wygaśnięcia": () => finished({ 4: { status: "alarm" } }),
    },
  };

  // mockup.js nadaje klasę aktywnego ekranu i wciśnięty przycisk stanu; stąd czytamy, co pokazać.
  function applyPreset() {
    const screen = document.querySelector("[data-screen].mockup-active");
    const state = screen?.querySelector('.mockup-states button[aria-pressed="true"]')?.textContent;
    if (!state) return;
    reset();
    const after = PRESETS[screen.dataset.screen][state]();
    render();
    window.scrollTo(0, 0);
    if (typeof after === "function") after();
  }
  document.addEventListener("mockup:screen", () => requestAnimationFrame(applyPreset));
  window.addEventListener("hashchange", () => requestAnimationFrame(applyPreset));
  document.addEventListener("click", (event) => {
    if (event.target.closest(".mockup-states button")) requestAnimationFrame(applyPreset);
  });
})();
