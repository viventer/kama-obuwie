// Wariant A: import jako taśma zdjęć z granicami, karta z lewą kolumną modeli i etapów.
// Cały stan jest w S (pamięć strony). Zdarzenie zmienia S, a render() rysuje bieżący ekran od nowa.
(() => {
  const { photo, icon, STAGES, TITLE_MAX, isEmpty } = F1;
  const SCREENS = ["Wystawianie", "Import", ...STAGES, "Wynik", "Po wystawieniu"];
  const PUBLISH = 5; // indeks etapu „Wystawienie”
  const byId = new Map(F1.photos.map((p) => [p.id, p]));
  const COLORS = Object.keys(F1.HEX);
  const EXTRAS = ["biały", "czarny", "srebrny", "złoty", "szary"];
  const SHADES = ["kremowy", "koniakowy", "miętowy", "butelkowa zieleń", "pudrowy róż"];
  const BRANDS = ["Lavora", "Mikado", "Torven"];
  const SIZE_TABLES = Object.fromEntries(F1.models.map((m) => [m.sizeTable, m.sizes]));
  const CATEGORIES = [...new Set(F1.models.map((m) => m.category))];

  // ---------- Pomocnicze ----------

  const clone = (value) => structuredClone(value);
  const esc = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const plural = (n, one, few, many) => {
    const rest = n % 100;
    if (n === 1) return `${n} ${one}`;
    return `${n} ${n % 10 >= 2 && n % 10 <= 4 && (rest < 12 || rest > 14) ? few : many}`;
  };
  const offersText = (n) => plural(n, "ofertę", "oferty", "ofert");
  const photosText = (n) => plural(n, "zdjęcie", "zdjęcia", "zdjęć");
  const modelsText = (n) => plural(n, "model", "modele", "modeli");
  const slug = (t) => t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");
  const name = (d) => `${d.brand} ${d.code}`;
  const sameCode = (a, b) => a.brand === b.brand && F1.normalizeCode(a.code) === F1.normalizeCode(b.code);
  const sameColor = (a, b) => a.color === b.color && (a.extra || "") === (b.extra || "") && (a.shade || "") === (b.shade || "");
  const colorLabel = (c) => [c.color, c.extra, c.shade].filter(Boolean).join(", ") || "bez koloru";
  // Formy koloru: biały, biała, białe, białym.
  const inflect = (color, ending) => color.slice(0, -1) + ending;

  // Przycisk. data trafia do data-*, obsługa jest w ACTIONS[act].
  const btn = (act, label, { data = {}, ic = "", cls = "", off = false, title = "" } = {}) =>
    `<button type="button" class="btn ${cls}" data-act="${act}" ${attrs(data)} ${off ? "disabled" : ""} ${title ? `title="${title}" aria-label="${title}"` : ""}>${ic ? icon(ic) : ""}${label}</button>`;
  const attrs = (data) => Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ");
  const link = (act, label, data = {}) => `<button type="button" class="a-link" data-act="${act}" ${attrs(data)}>${label}</button>`;
  const select = (key, value, options, empty, label) =>
    `<select class="select a-select" data-f="${key}" aria-label="${label}">${empty === null ? "" : `<option value="">${empty}</option>`}${options.map((o) => `<option ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  const notice = (kind, text, actions = "", ic = "info") => `<div class="a-notice is-${kind}">${icon(ic)}<span class="grow">${text}</span>${actions}</div>`;

  // ---------- Stan ----------

  let S;
  let generation = 0; // zmiana sceny unieważnia stare timery
  let uid = 0;
  const later = (fn, ms) => {
    const mine = generation;
    setTimeout(() => { if (mine === generation) { fn(); render(); } }, ms);
  };
  const draft = (id = S.active) => S.drafts[id] ?? S.finished[id];
  const currentImport = () => S.imports.find((i) => i.id === S.importId);

  // ---------- Wersje robocze ----------

  const templateFor = (id) => F1.models.find((m) => m.id === id);
  // Wzór danych do propozycji AI i przycisku „Wypełnij etap”.
  const colorTemplate = (tpl, color) => tpl.colors.find((c) => c.color === color) ?? { ...tpl.colors[0], title: recolor(tpl.colors[0].title, tpl.colors[0].color, color).text };
  const PARAM_VALUES = {
    m1: { Wysokość: "4" },
    m2: { "Materiał zewnętrzny": "tkanina", Zapięcie: "rzep", Fason: "płaskie", Wysokość: "2" },
    m3: { "Materiał wkładki": "skóra naturalna", Fason: "płaskie", Wysokość: "2,5" },
    m4: { Zapięcie: "suwak", Fason: "płaskie", Sezon: "jesień/zima", Wysokość: "5" },
  };

  function makeColor(source, photoIds, tpl, prefix) {
    const sample = colorTemplate(tpl, source.color);
    return {
      color: source.color, extra: source.extra ?? "", shade: source.shade ?? "",
      photos: photoIds.map((pid, i) => ({ key: `${prefix}-${pid}`, color: byId.get(pid)?.color ?? source.color, view: byId.get(pid)?.view ?? ["bok", "bok-lewy", "para", "góra", "tył", "podeszwa"][i % 6], state: "ok" })),
      stock: {}, title: "", mark: "", ai: "none", open: false, proposals: [], sample,
    };
  }

  function makeDraft({ id, brand, code, tpl, colors, newColorOnly = false, publishedColors = [], waitsFor = null }) {
    const t = templateFor(tpl);
    const values = PARAM_VALUES[tpl];
    const params = F1.parameters.filter((p) => !p.known).map((p) => {
      const key = p.name.startsWith("Wysokość") ? "Wysokość" : p.name;
      return { ...p, suggestion: p.ai === null ? null : values[key] ?? p.ai, sample: values[key] ?? p.ai, value: "", status: "empty" };
    });
    params.unshift({ name: "Płeć", required: true, multi: true, options: ["damskie", "męskie", "dziewczynki", "chłopcy"], suggestion: t.gender, sample: t.gender, value: [], status: "empty" });
    const d = {
      id, brand, code, tpl, newColorOnly, publishedColors, waitsFor, isNew: true, lockedBy: null, save: "idle", pub: null,
      colors: colors.map((c, i) => makeColor(c, c.photoIds, t, `${id}-${i}`)),
      purchasePrice: "", suggestedPrice: "", sizeTable: "", sizes: [], split: false, shared: {}, stockCheck: "",
      category: "", params, paramsAi: "none", optional: false,
      sections: F1.descriptionSections.map((s, i) => ({ name: s.name, sample: i === 0 ? introText(brand, tpl) : s.text, text: "", status: "empty", ai: "none" })),
      prices: { AL1: "", DTC: "", POS: "" }, posTouched: false,
      terms: { shipping: F1.terms.shipping[0], returns: F1.terms.returns[0], implied: F1.terms.implied[0], warranty: F1.terms.warranty[0] },
      done: [false, false, false, false, false], review: [false, false],
    };
    if (newColorOnly) {
      fill(d, 2); fill(d, 4);
      Object.assign(d, { sizeTable: t.sizeTable, sizes: t.sizes, purchasePrice: String(t.purchasePrice), suggestedPrice: String(t.suggestedPrice), prices: pricesOf(t) });
    }
    return d;
  }
  const pricesOf = (t) => Object.fromEntries(Object.entries(t.prices).map(([k, v]) => [k, String(v)]));
  function introText(brand, tpl) {
    const start = { m1: "Sneakersy", m2: "Buty sportowe", m3: "Półbuty", m4: "Botki" }[tpl];
    const rest = { m1: "łączą skórzaną cholewkę z lekką platformą. Pasują do jeansów i do sukienki.", m2: "zapinane na rzep. Dziecko założy je samodzielnie.", m3: "łączą skórzaną cholewkę z klasycznym krojem. Pasują do garnituru i do chinosów.", m4: "mają ciepłą wyściółkę i wygodny suwak. Sprawdzą się jesienią i zimą." }[tpl];
    return `${start} ${brand} w kolorze {kolor} ${rest}`;
  }

  const inherited = (d, i) => d.newColorOnly && (i === 2 || i === 4);
  const stockOf = (d, c) => (d.split ? c.stock : d.shared);
  const amount = (d, c, size) => stockOf(d, c)[size];
  const hasOffer = (d, c, size) => !isEmpty(amount(d, c, size)) && Number(amount(d, c, size)) > 0;
  const offerCount = (d, c = null) => (c ? [c] : d.colors).reduce((sum, x) => sum + d.sizes.filter((s) => hasOffer(d, x, s)).length, 0);
  const isZeroColor = (d, c) => d.sizes.length > 0 && d.sizes.every((s) => !isEmpty(amount(d, c, s)) && Number(amount(d, c, s)) === 0);
  const modelPublished = (d) => S.published.some((p) => p.kind === "published" && sameCode(p, d));

  // Braki etapu: [{ text, key }], key to data-f pola, do którego prowadzi kliknięcie.
  function missing(d, i) {
    const out = [];
    const add = (text, key = "") => out.push({ text, key });
    if (i === 0) {
      for (const [ci, c] of d.colors.entries()) {
        const busy = c.photos.filter((p) => p.state === "work").length;
        const failed = c.photos.filter((p) => p.state === "error").length;
        if (!c.photos.length) add(`${c.color}: brak zdjęć`, `colorphotos:${ci}`);
        if (busy) add(`${c.color}: ${photosText(busy)} w obróbce`, `colorphotos:${ci}`);
        if (failed) add(`${c.color}: ${plural(failed, "błąd", "błędy", "błędów")} obróbki`, `colorphotos:${ci}`);
      }
    }
    if (i === 1) {
      if (!d.purchasePrice) add("cena zakupu", "d:purchasePrice");
      if (!d.suggestedPrice) add("cena sugerowana", "d:suggestedPrice");
      if (!d.sizeTable) add("tabela rozmiarów", "d:sizeTable");
      const rows = d.split ? d.colors.map((c, ci) => [c.stock, ci, `${c.color}: `]) : [[d.shared, "all", ""]];
      for (const [stock, ci, prefix] of rows) {
        const empty = d.sizes.filter((s) => isEmpty(stock[s]));
        if (empty.length) add(`${prefix}liczba par, ${empty.length > 1 ? "rozmiary" : "rozmiar"} ${empty.join(", ")}`, `stock:${ci}:${empty[0]}`);
      }
    }
    if (i === 2) {
      if (!d.category) add("kategoria", "d:category");
      d.params.forEach((p, pi) => {
        if (p.required && p.status === "proposal") add(`${p.name}: zaakceptuj`, `param:${pi}`);
        else if (p.required && p.status !== "ok") add(p.name, `param:${pi}`);
      });
    }
    if (i === 3) d.colors.forEach((c, ci) => {
      if (!c.title.trim()) add(`${c.color}: brak tytułu`, `title:${ci}`);
      else if (c.title.length > TITLE_MAX) add(`${c.color}: tytuł za długi o ${c.title.length - TITLE_MAX}`, `title:${ci}`);
    });
    if (i === 4) d.sections.forEach((s, si) => {
      if (s.status === "proposal") add(`${s.name}: zaakceptuj`, `sec:${si}`);
      else if (s.status !== "ok") add(s.name, `sec:${si}`);
    });
    if (i === PUBLISH) for (const [key, label] of Object.entries(F1.channels)) if (!d.prices[key]) add(`cena: ${label}`, `price:${key}`);
    return out;
  }
  const started = (d, i) => [
    missing(d, 0).length > 0,
    Boolean(d.purchasePrice || d.suggestedPrice || d.sizeTable) && !(d.newColorOnly && !Object.keys(d.shared).length),
    d.params.some((p) => p.status !== "empty"),
    d.colors.some((c) => c.title), d.sections.some((s) => s.text), false,
  ][i];
  const readyToPublish = (d) => d.done.every(Boolean) && missing(d, PUBLISH).length === 0 && offerCount(d) > 0 && !waiting(d);
  const waiting = (d) => d.newColorOnly && !modelPublished(d);
  const firstOpenStage = (d) => { const i = d.done.indexOf(false); return i === -1 ? PUBLISH : i; };
  const readOnly = (d) => Boolean(d.lockedBy || d.pub);
  const aiBusy = (d, i) => (i === 2 && d.paramsAi === "busy") || (i === 3 && d.colors.some((c) => c.ai === "busy")) || (i === 4 && d.sections.some((s) => s.ai === "busy"));

  function stageStatus(d, i) {
    if (i === PUBLISH) {
      if (d.pub?.state === "partial") return ["error", "circle-alert", "nieudane oferty"];
      if (d.pub) return ["busy", "loader-circle", "trwa publikacja"];
      return readyToPublish(d) ? ["ready", "send", "można wystawiać"] : ["todo", "", waiting(d) ? "czeka na wystawienie modelu" : "jeszcze nie można wystawić"];
    }
    if (aiBusy(d, i)) return ["busy", "loader-circle", "AI pracuje"];
    if (inherited(d, i)) return ["lock", "lock", "przejęte z modelu"];
    if ((i === 0 && d.review[0]) || (i === 3 && d.review[1]) || (i === 1 && d.stockCheck)) return ["review", "triangle-alert", "sprawdź nowy kolor"];
    if (d.done[i]) return ["done", "check", "gotowe"];
    return started(d, i) ? ["progress", "", "w trakcie"] : ["todo", "", "nie zaczęte"];
  }
  const mark = (d, i) => { const [cls, ic] = stageStatus(d, i); return `<span class="a-mark is-${cls}">${ic ? icon(ic, cls === "busy" ? "spin" : "") : ""}</span>`; };

  // Po każdej zmianie: zapis i cofnięcie „Gotowe”, gdy znikło wymagane pole.
  function touch(d) {
    d.isNew = false;
    d.save = "saving";
    const stamp = (d.saveStamp = ++uid);
    later(() => { if (d.saveStamp === stamp) d.save = "saved"; }, 700);
    for (let i = 0; i < PUBLISH; i++) {
      if (d.done[i] && missing(d, i).length) {
        d.done[i] = false;
        toast(`„${STAGES[i]}” nie jest już gotowe: brakuje wymaganego pola.`);
      }
    }
  }

  // Wypełnia etap gotowymi danymi (sceny i przycisk makiety „Wypełnij etap”).
  function fill(d, i, finish = true) {
    const t = templateFor(d.tpl);
    if (i === 0) d.colors.forEach((c) => c.photos.forEach((p) => { p.state = "ok"; p.bad = false; }));
    if (i === 1) {
      d.purchasePrice = String(t.purchasePrice); d.suggestedPrice = String(t.suggestedPrice);
      d.sizeTable = t.sizeTable; d.sizes = t.sizes; d.split = !t.sharedStock && d.colors.length > 1;
      if (!d.posTouched) d.prices.POS = d.suggestedPrice;
      d.shared = toText(d.colors[0].sample.stock);
      if (d.split) d.colors.forEach((c) => (c.stock = toText(c.sample.stock)));
      d.stockCheck = "";
    }
    if (i === 2) {
      d.category = t.category; d.paramsAi = "ready";
      d.params.forEach((p) => { p.value = clone(p.sample); p.status = "ok"; });
    }
    if (i === 3) d.colors.forEach((c) => { c.title = c.sample.title.replace(t.brand, d.brand); c.mark = ""; c.open = false; });
    if (i === 4) d.sections.forEach((s) => { s.text = s.sample; s.status = "ok"; s.ai = "none"; });
    if (i === PUBLISH) d.prices = pricesOf(t);
    if (finish && i < PUBLISH) { d.done[i] = true; if (i === 0) d.review[0] = false; if (i === 3) d.review[1] = false; }
  }
  const toText = (stock) => Object.fromEntries(Object.entries(stock).map(([k, v]) => [k, String(v)]));

  function addDraft(d) { S.drafts[d.id] = d; S.order.unshift(d.id); return d; }

  function addColors(d, groups) {
    for (const g of groups) {
      const existing = d.colors.find((c) => sameColor(c, g));
      const color = makeColor(g, g.photoIds, templateFor(d.tpl), `${d.id}-${++uid}`);
      if (existing) existing.photos.push(...color.photos.map((p) => ({ ...p, isNew: true })));
      else {
        color.isNew = true;
        d.colors.push(color);
        d.done[3] = false; d.review[1] = true;
        if (d.split) d.done[1] = false; // osobne stany nowego koloru są puste
        else if (d.sizeTable) d.stockCheck = g.color;
      }
    }
    d.done[0] = false; d.review[0] = true;
  }

  // ---------- Sceny: gotowe momenty pracy przy wejściu z paska makiety ----------

  function seed() {
    generation++;
    S = { drafts: {}, order: [], finished: {}, published: [], imports: [], importId: null, open: [], active: null, over: false, empty: false, dialog: null, pop: null, toast: null, demo: "", lastDone: 0 };
    S.published = F1.existing.filter((e) => e.kind !== "draft").map((e, i) => ({ ...e, id: `e${i}`, colors: e.colors.map((color) => ({ color, extra: "", shade: "" })) }));
    const tpl = { d1: "m3", d2: "m1", d3: "m2", d4: "m3" };
    for (const o of [...F1.otherDrafts].reverse()) {
      const d = addDraft(makeDraft({ ...o, tpl: tpl[o.id], colors: o.colors.map((color) => ({ color, photoIds: ["a", "b", "c", "d", "e"] })) }));
      d.isNew = false;
      d.lockedBy = o.editing?.user ?? null;
      d.lockedStage = o.editing?.stage;
      o.stages.forEach((s, i) => { if (s !== "todo") fill(d, i, s === "done"); });
    }
    const wkladka = S.drafts.d1.params.find((p) => p.name === "Materiał wkładki");
    Object.assign(wkladka, { value: "", status: "empty" });
    S.drafts.d3.colors[0].photos[2].state = "error";
    Object.assign(S.drafts.d4, { split: false, shared: { ...S.drafts.d4.shared, 44: "" } });
    S.imports.push(oldImport());
  }

  // Cztery modele z dzisiejszego importu, otwarte w kolumnie.
  function seedModels() {
    seed();
    for (const m of [...F1.models].reverse()) addDraft(draftFromModel(m)).isNew = false;
    S.open = F1.models.map((m) => m.id);
    S.active = "m1";
    S.drafts.m1.colors[0].photos[2].bad = true;
    fill(S.drafts.m2, 0); fill(S.drafts.m2, 1);
    for (let i = 0; i <= PUBLISH; i++) fill(S.drafts.m3, i);
    return S.drafts.m1;
  }
  const draftFromModel = (m) => makeDraft({ id: m.id, brand: m.brand, code: m.code, tpl: m.id, newColorOnly: m.newColorOnly, publishedColors: m.publishedColors, colors: m.colors.map((c) => ({ ...c, photoIds: F1.photos.filter((p) => p.colorId === c.id).map((p) => p.id) })) });

  const DEMOS = {
    Wystawianie: ["Lista", "Pusty", "Przeciąganie"],
    Import: ["W trakcie", "Wgrywanie", "Po podziale", "Błąd pliku", "Kod w wersji roboczej", "Ten sam kolor w wersji roboczej", "Ten sam kolor wystawiony", "Stary produkt", "Kilka wyników", "Komplet danych"],
    "Zdjęcia": ["Wycięte", "W obróbce", "Błąd obróbki", "Dołączony kolor", "Gotowy etap"],
    "Dane podstawowe": ["Brak liczby", "Rozdzielona", "Same zera", "Dołączony kolor", "Nowy kolor modelu"],
    Parametry: ["Propozycja", "Brak", "Generowanie", "Zaakceptowane", "Błąd", "Limit", "Nowy kolor modelu"],
    "Tytuł": ["Propozycja", "Brak", "Generowanie", "Zaakceptowane", "Błąd", "Limit"],
    Opis: ["Propozycja", "Brak", "Generowanie", "Zaakceptowane", "Błąd", "Limit", "Nowy kolor modelu"],
    Wystawienie: ["Gotowe", "Braki", "Kolor z samymi zerami", "Model z samymi zerami", "Kolor czeka na model", "Nowy kolor modelu"],
    Wynik: ["W toku", "Częściowa porażka", "Ponawianie", "Sukces"],
  };

  function scene(screen, demo = DEMOS[screen]?.[0]) {
    if (screen === "Wystawianie") { seed(); S.empty = demo === "Pusty"; S.over = demo === "Przeciąganie"; if (S.empty) Object.assign(S, { drafts: {}, order: [], imports: [] }); }
    else if (screen === "Import") importScene(demo);
    else if (screen !== "Po wystawieniu") stageScene(screen, demo);
    else seed();
    S.demo = demo;
  }

  function stageScene(screen, demo) {
    let d = seedModels();
    const index = screen === "Wynik" ? PUBLISH : STAGES.indexOf(screen);
    for (let i = 0; i < index; i++) fill(d, i);
    if (demo === "Nowy kolor modelu") { d = S.drafts.m4; S.active = "m4"; if (index > 0) fill(d, 0); if (index === PUBLISH) { fill(d, 1); fill(d, 3); } }
    const ai = { Brak: "none", Generowanie: "busy", Propozycja: "ready", Błąd: "error", Limit: "limit" }[demo];
    if (index === 0) {
      const photos = d.colors[1].photos;
      if (demo === "W obróbce") photos.slice(3).forEach((p) => (p.state = "work"));
      if (demo === "Błąd obróbki") photos[4].state = "error";
      if (demo === "Gotowy etap") fill(d, 0);
      if (demo === "Dołączony kolor") joinDemoColor(d);
    }
    if (index === 1 && !d.newColorOnly) {
      fill(d, 1, false);
      if (demo === "Brak liczby") d.shared[41] = "";
      if (demo === "Same zera") d.sizes.forEach((s) => (d.shared[s] = "0"));
      if (demo === "Rozdzielona") { splitStock(d); d.colors[2].stock[40] = "0"; d.colors[2].stock[41] = ""; }
      if (demo === "Dołączony kolor") joinDemoColor(d);
    }
    if (index === 2 && !d.newColorOnly) {
      if (demo === "Zaakceptowane") fill(d, 2, false);
      else { d.paramsAi = ai; if (ai === "ready") proposeParams(d); }
    }
    if (index === 3) {
      if (demo === "Zaakceptowane") fill(d, 3, false);
      else { d.colors[0].ai = ai; d.colors[0].open = ai !== "none"; if (ai === "ready") d.colors[0].proposals = titleProposals(d, d.colors[0]); }
    }
    if (index === 4 && !d.newColorOnly) {
      fill(d, 4, false);
      if (demo !== "Zaakceptowane") d.sections.forEach((s, i) => {
        if (ai === "ready" && i < 1) return;
        Object.assign(s, ai === "ready" ? { status: "proposal", ai } : { text: "", status: "empty", ai });
      });
    }
    if (screen === "Wystawienie") {
      if (demo !== "Braki" && !d.newColorOnly) fill(d, PUBLISH);
      if (demo === "Braki") { d.done[2] = false; Object.assign(d.params.find((p) => p.name.startsWith("Wysokość")), { value: "", status: "empty" }); d.done[4] = false; d.sections[3].text = ""; d.sections[3].status = "empty"; }
      if (demo === "Model z samymi zerami") d.sizes.forEach((s) => (d.shared[s] = "0"));
      if (demo === "Kolor z samymi zerami") S.active = "m3";
      if (demo === "Kolor czeka na model") postpone(d, 2, true);
    }
    if (screen === "Wynik") {
      fill(d, PUBLISH);
      startPublish(d, demo === "W toku" ? 5 : 99);
      if (demo === "Sukces") { d.pub.offers.forEach((o) => { if (o.state === "error") o.state = "ok"; }); finishPublish(d); }
      if (demo === "Ponawianie") { d.pub.offers.forEach((o) => { if (o.state === "error") o.length = "25,5"; }); retry(d); }
    }
  }
  function joinDemoColor(d) {
    for (let i = 0; i < 5; i++) fill(d, i);
    addColors(d, [{ color: "zielony", extra: "", shade: "", photoIds: F1.photos.slice(43).map((p) => p.id) }]);
  }

  // ---------- Import: dane ----------

  const group = (photoIds, c = {}) => ({ id: `g${++uid}`, photoIds: [...photoIds], color: c.color ?? "", extra: c.extra ?? "", shade: c.shade ?? "" });
  const card = (groups, brand = "", code = "") => ({ id: `k${++uid}`, brand, code, decision: null, groups });
  const makeImport = (label, cards, uploaded = null) => {
    const total = cards.flatMap((k) => k.groups).reduce((sum, g) => sum + g.photoIds.length, 0);
    return { id: `i${++uid}`, label, owner: F1.users.photos, cards, uploaded: uploaded ?? total, total, errors: [], skipped: [], undo: [], undoKey: "", selected: [], anchor: null, approved: 0 };
  };
  const rawCards = () => F1.initialGroups.map((g) => card([group(g.photoIds)]));
  const fullCards = () => F1.models.map((m) => card(m.colors.map((c) => group(F1.photos.filter((p) => p.colorId === c.id).map((p) => p.id), c)), m.brand, m.code));
  const ids = (from, to) => F1.photos.slice(from - 1, to).map((p) => p.id);
  // Niedokończony import z wczoraj: 22 zdjęcia, 1 model gotowy, 2 bez kompletu danych.
  function oldImport() {
    const imp = makeImport("Import z 9.12", [card([group(ids(27, 31), { color: "granatowy" })], "Mikado", "K-209"), card([group(ids(32, 37), { color: "brązowy" }), group(ids(38, 43))], "Torven"), card([group(ids(44, 48))])]);
    imp.id = "old";
    return imp;
  }

  function importScene(demo) {
    seed();
    const full = fullCards();
    const last = full[3];
    let cards = full;
    if (demo === "W trakcie") cards = [full[0], ...rawCards().slice(2, 7), last];
    if (demo === "Wgrywanie" || demo === "Po podziale") cards = rawCards();
    if (demo === "Kod w wersji roboczej") Object.assign(last, { brand: "Torven", code: "tr 90" });
    if (demo === "Ten sam kolor w wersji roboczej") { Object.assign(last, { brand: "Torven", code: "TR-90" }); last.groups[0].color = "czarny"; }
    if (demo === "Ten sam kolor wystawiony") last.groups[0].color = "brązowy";
    if (demo === "Stary produkt") Object.assign(last, { brand: "Mikado", code: "K-115" });
    if (demo === "Kilka wyników") S.published.push({ id: "dup", brand: "Lavora", code: "15 310", kind: "published", label: "wystawiony model", colors: [{ color: "beżowy", extra: "", shade: "" }] });
    const imp = makeImport("Import z 10.12", cards, demo === "Wgrywanie" ? 6 : null);
    if (demo === "Błąd pliku") { imp.errors = ["p21"]; imp.skipped = ["MVI_4120.MOV"]; }
    if (demo === "Komplet danych") last.decision = "e0";
    S.imports.push(imp);
    S.importId = imp.id;
    if (demo === "Wgrywanie") upload(imp);
  }

  function upload(imp) {
    if (imp.uploaded >= imp.total) return;
    later(() => { imp.uploaded = Math.min(imp.total, imp.uploaded + 2); upload(imp); }, 260);
  }

  function startImport() {
    S.over = false; S.empty = false;
    const imp = makeImport("Import z 10.12", rawCards(), 0);
    S.imports.push(imp);
    S.importId = imp.id;
    upload(imp);
    go("Import");
  }

  const sequence = (imp) => imp.cards.flatMap((k) => k.groups.flatMap((g) => g.photoIds));
  const allGroups = (imp) => imp.cards.flatMap((k) => k.groups.map((g) => ({ k, g })));
  const groupById = (imp, id) => allGroups(imp).find((x) => x.g.id === id);

  // Zmiana w imporcie z możliwością cofnięcia. Ten sam klucz (pisanie w jednym polu) to jedno cofnięcie.
  function changeImport(imp, fn, key = "") {
    if (!key || key !== imp.undoKey) imp.undo.push(clone({ cards: imp.cards, errors: imp.errors }));
    imp.undoKey = key;
    fn();
    imp.cards.forEach((k) => (k.groups = k.groups.filter((g) => g.photoIds.length)));
    imp.cards = imp.cards.filter((k) => k.groups.length);
    const left = new Set(sequence(imp));
    imp.selected = imp.selected.filter((id) => left.has(id));
  }
  // Dane górnej grupy albo karty mają pierwszeństwo, puste uzupełnia dolna.
  const inheritFields = (target, source, keys) => keys.forEach((k) => { target[k] ||= source[k]; });
  function mergeGroups(target, source) { target.photoIds.push(...source.photoIds); source.photoIds = []; inheritFields(target, source, ["color", "extra", "shade"]); }
  function mergeCards(target, source) { target.groups.push(...source.groups); source.groups = []; inheritFields(target, source, ["brand", "code"]); target.decision = null; }
  function movePhotos(imp, photoIds, target) {
    const order = sequence(imp);
    const moving = new Set(photoIds);
    imp.cards.forEach((k) => k.groups.forEach((g) => (g.photoIds = g.photoIds.filter((id) => !moving.has(id)))));
    target.photoIds = order.filter((id) => moving.has(id) || target.photoIds.includes(id));
    imp.selected = [];
  }

  // Istniejące modele pasujące do marki i kodu.
  function matches(imp, k) {
    if (!k.brand || !k.code.trim()) return [];
    const inImport = imp.cards.filter((o) => o !== k && o.code.trim() && sameCode(o, k) && imp.cards.indexOf(o) < imp.cards.indexOf(k)).map((o) => ({ id: o.id, kind: "import", label: "model w tym imporcie", colors: o.groups }));
    const drafts = S.order.map((id) => S.drafts[id]).filter((d) => !d.pub && sameCode(d, k)).map((d) => ({ id: d.id, kind: "draft", label: "wersja robocza", colors: d.colors }));
    const others = S.published.filter((e) => sameCode(e, k));
    const found = [...inImport, ...drafts];
    return found.length ? found : others;
  }
  const publishedTwin = (k, g) => S.published.some((e) => e.kind === "published" && k.code.trim() && sameCode(e, k) && e.colors.some((c) => sameColor(c, g)));
  const needsDecision = (imp, k) => {
    const found = matches(imp, k).filter((m) => m.kind !== "legacy");
    return found.length > 0 && k.decision !== "separate" && !found.some((m) => m.id === k.decision);
  };

  function importMissing(imp, k) {
    const out = [];
    const pending = new Set(sequence(imp).slice(imp.uploaded));
    if (!k.brand) out.push("marka");
    if (!k.code.trim()) out.push("kod producenta");
    k.groups.forEach((g) => { if (!g.color) out.push(k.groups.length > 1 ? `kolor nr ${k.groups.indexOf(g) + 1}` : "kolor"); });
    if (k.groups.some((g) => g.color && publishedTwin(k, g))) out.push("kolor jest już wystawiony");
    else if (needsDecision(imp, k)) out.push("decyzja, czy dołączyć do istniejącego modelu");
    if (k.groups.some((g, i) => g.color && k.groups.findIndex((o) => sameColor(o, g)) !== i)) out.push("ten sam kolor dwa razy");
    if (k.groups.some((g) => g.photoIds.some((id) => imp.errors.includes(id)))) out.push("niewgrane zdjęcie");
    else if (k.groups.some((g) => g.photoIds.some((id) => pending.has(id)))) out.push("trwa wgrywanie");
    return out;
  }
  const completeCards = (imp) => imp.cards.filter((k) => importMissing(imp, k).length === 0);

  function approve(imp, cards) {
    const created = [];
    for (const k of cards) {
      const first = byId.get(k.groups[0].photoIds[0]);
      const tpl = F1.models.find((m) => m.colors.some((c) => c.id === first.colorId)).id;
      const target = matches(imp, k).find((m) => m.id === k.decision);
      if (target?.kind === "draft") { const d = S.drafts[target.id]; addColors(d, k.groups); d.isNew = true; created.push(d.id); continue; }
      const id = S.drafts[tpl] || S.finished[tpl] ? `n${++uid}` : tpl;
      const d = addDraft(makeDraft({ id, brand: k.brand, code: k.code.trim(), tpl, colors: k.groups, newColorOnly: target?.kind === "published", publishedColors: target?.colors.map((c) => c.color) ?? [] }));
      created.push(id);
      // Część zdjęć jest jeszcze w obróbce, jedno wycięcie wyszło źle.
      if (tpl === "m1") d.colors[0].photos[2 % d.colors[0].photos.length].bad = true;
      const late = d.colors.at(-1).photos.slice(-2);
      late.forEach((p) => (p.state = "work"));
      later(() => late.forEach((p) => (p.state = "ok")), 9000);
    }
    // Nowe modele na górze listy, w kolejności zdjęć.
    S.order = [...new Set([...created, ...S.order])];
    imp.cards = imp.cards.filter((k) => !cards.includes(k));
    Object.assign(imp, { total: sequence(imp).length, uploaded: sequence(imp).length, undo: [], undoKey: "", selected: [], approved: imp.approved + cards.length });
    S.dialog = null;
    if (!imp.cards.length) {
      S.imports = S.imports.filter((i) => i !== imp);
      S.selected = [];
      toast(`Zatwierdzono ${modelsText(cards.length)}. Import jest zakończony.`);
      go("Wystawianie");
    }
  }

  // ---------- AI (symulacja) ----------

  function proposeParams(d) {
    if (!d.category) d.category = templateFor(d.tpl).category;
    d.params.forEach((p) => { if (p.status !== "ok" && p.suggestion) Object.assign(p, { value: clone(p.suggestion), status: "proposal" }); });
  }
  function titleProposals(d, c, shorter = false) {
    const t = templateFor(d.tpl);
    const base = c.sample.title.replace(t.brand, d.brand);
    const list = d.tpl === "m1" && c.color === "biały" ? F1.titleProposals.map((x) => x.replace("Lavora", d.brand)) : [base, `${d.brand} ${base.replace(`${d.brand} `, "")}`, base.split(" ").slice(0, -1).join(" ").replace(/ (na|z|do)$/, "")];
    return shorter ? list.map((x) => x.split(" ").slice(0, 5).join(" ")).filter((x, i, all) => all.indexOf(x) === i) : list;
  }
  // Podmienia nazwę koloru w każdej formie (biały, biała, białe…). found = słowo, które zostało zmienione.
  function recolor(title, from, to) {
    let found = "";
    const text = title.replace(new RegExp(`(?<!\\p{L})${from.slice(0, -1)}(ych|ego|ym|y|a|e|ą)(?!\\p{L})`, "giu"), (word, ending) => {
      const next = inflect(to, ending);
      const result = word[0] === word[0].toUpperCase() ? next[0].toUpperCase() + next.slice(1) : next;
      found = `„${word}” → „${result}”`;
      return result;
    });
    return { text, found };
  }
  const aiCall = (fn) => later(fn, 1300);

  // ---------- Publikacja ----------

  function startPublish(d, skipTo = 0) {
    d.pub = {
      state: "running",
      offers: d.colors.flatMap((c) => d.sizes.map((size) => ({ color: c.color, ref: colorLabel(c), size, state: hasOffer(d, c, size) ? "wait" : "skip", message: "", length: "25,7", tries: 0 }))),
      store: "wait", merchant: "wait",
    };
    for (let i = 0; i < skipTo && d.pub.state === "running"; i++) publishStep(d);
    if (d.pub?.state === "running") publishLoop(d);
  }
  function publishLoop(d) { later(() => { publishStep(d); if (d.pub?.state === "running") publishLoop(d); }, 320); }
  function publishStep(d) {
    const { pub } = d;
    if (pub.store === "wait") pub.store = "ok";
    else if (pub.merchant === "wait") pub.merchant = "ok";
    const busy = pub.offers.find((o) => o.state === "busy");
    if (busy) {
      const error = d.code === "14452" && F1.publishErrors.find((e) => e.color === busy.color && e.size === busy.size);
      const needsFix = error && error.message.includes("Długość wkładki");
      const fails = error && (needsFix ? !lengthOk(busy.length) : busy.tries === 0);
      busy.tries++;
      Object.assign(busy, fails ? { state: "error", message: error.message, fixable: needsFix } : { state: "ok", message: "" });
    }
    const next = pub.offers.find((o) => o.state === "wait");
    if (next) next.state = "busy";
    else if (pub.offers.some((o) => o.state === "error")) {
      pub.state = "partial";
      resultToast(d, `${name(d)}: ${plural(failed(d).length, "oferta nieudana", "oferty nieudane", "ofert nieudanych")}.`);
    } else finishPublish(d);
  }
  const lengthOk = (text) => { const n = Number(text.replace(",", ".")); return n > 0 && (n * 2) % 1 === 0; };
  const failed = (d) => d.pub.offers.filter((o) => o.state === "error");
  const published = (d) => d.pub.offers.filter((o) => o.state === "ok").length;
  const planned = (d) => d.pub.offers.filter((o) => o.state !== "skip").length;
  function retry(d) { failed(d).forEach((o) => (o.state = "wait")); d.pub.state = "running"; publishLoop(d); }
  function finishPublish(d) {
    d.pub.state = "done";
    d.pub.offers.forEach((o) => { if (o.state === "busy") o.state = "ok"; });
    Object.assign(d.pub, { store: "ok", merchant: "ok" });
    S.finished[d.id] = d;
    delete S.drafts[d.id];
    S.order = S.order.filter((id) => id !== d.id);
    S.open = S.open.filter((id) => id !== d.id);
    const model = S.published.find((p) => p.kind === "published" && sameCode(p, d));
    const colors = d.colors.map(({ color, extra, shade }) => ({ color, extra, shade }));
    if (model) model.colors.push(...colors);
    else S.published.push({ id: `e-${d.id}`, brand: d.brand, code: d.code, kind: "published", label: "wystawiony model", colors });
    resultToast(d, `${name(d)} wystawiony: ${plural(published(d), "oferta", "oferty", "ofert")}.`);
  }

  function splitStock(d) { d.split = true; d.colors.forEach((c) => (c.stock = { ...d.shared })); }
  // Kolor odłożony do osobnej wersji roboczej. Dane modelu są kopią, więc nic nie ginie.
  function postpone(d, ci, activate = false) {
    const [c] = d.colors.splice(ci, 1);
    const copy = clone({ ...d, pub: null });
    Object.assign(copy, { id: `n${++uid}`, colors: [c], newColorOnly: true, publishedColors: d.colors.map((x) => x.color), waitsFor: d.id, stockCheck: "" });
    if (d.split) { copy.split = false; copy.shared = { ...c.stock }; }
    addDraft(copy);
    S.open.splice(S.open.indexOf(d.id) + 1, 0, copy.id);
    if (activate) S.active = copy.id;
    return copy;
  }

  // ---------- Nawigacja ----------

  let screen = SCREENS[0];
  const go = (target) => {
    S.pop = null; S.demo = "";
    if (slug(target) === location.hash.slice(1) || target === screen) { window.scrollTo(0, 0); return; }
    location.hash = slug(target);
  };
  function openModel(id, stage = null) {
    if (S.drafts[id] && !S.open.includes(id)) S.open.push(id);
    S.active = id;
    const d = draft(id);
    d.isNew = false;
    const index = stage ?? firstOpenStage(d);
    go(index === PUBLISH && d.pub ? "Wynik" : STAGES[index]);
  }
  // Nie powtarzamy komunikatu o publikacji komuś, kto właśnie patrzy na jej wynik.
  const resultToast = (d, text) => { if (screen !== "Wynik" || S.active !== d.id) toast(text, "openResult", "Zobacz", { id: d.id }); };
  function toast(text, act = "", label = "", data = {}) {
    const id = ++uid;
    S.toast = { id, text, act, label, data };
    later(() => { if (S.toast?.id === id) S.toast = null; }, 6000);
  }

  // ---------- Widok: lista ----------

  const thumbs = (colors, cut = true) => `<span class="a-thumbs">${colors.slice(0, 3).map((c) => `<span class="f1-thumb">${photo({ color: c.color, cut })}</span>`).join("")}</span>`;
  const demoBar = () => `<div class="a-demo"><div class="mockup-states" style="margin:0"><span class="mockup-states-label">Stan</span>${DEMOS[screen].map((n) => `<button type="button" data-act="demo" data-v="${n}" aria-pressed="${n === S.demo}">${n}</button>`).join("")}</div>${cardDemo()}</div>`;
  const cardDemo = () => {
    const d = draft();
    if (!STAGES.includes(screen) || !d) return "";
    return `<div class="mockup-states" style="margin:0"><span class="mockup-states-label">Karta</span>
      <button type="button" data-act="demoFill">Wypełnij etap</button>
      <button type="button" data-act="demoSave" aria-pressed="${d.save === "error"}">Błąd zapisu</button>
      <button type="button" data-act="demoLock" aria-pressed="${Boolean(d.lockedBy)}">Edytuje ktoś inny</button></div>`;
  };

  function nextStep(d) {
    if (d.pub?.state === "running") return `<span class="stack gap-1"><span>Publikacja ${published(d)}/${planned(d)}</span>${progress(published(d), planned(d))}</span>`;
    if (d.pub) return `<span class="text-destructive">${plural(failed(d).length, "oferta nieudana", "oferty nieudane", "ofert nieudanych")}</span>`;
    const i = firstOpenStage(d);
    if (i < PUBLISH) { const list = missing(d, i); const first = list[0]; return `<span class="text-xs text-muted">${STAGES[i]}</span><br>${first ? esc(first.text) + (list.length > 1 ? ` i ${list.length - 1} więcej` : "") : "do sprawdzenia"}`; }
    if (waiting(d)) return "Czeka na wystawienie modelu";
    if (!offerCount(d)) return "Wszystkie stany to 0, nie można wystawić";
    return missing(d, PUBLISH).length ? "Wystawienie: wpisz ceny" : "Można wystawiać";
  }
  const progress = (value, total, cls = "") => `<span class="a-progress"><span class="${cls}" style="width:${total ? (value / total) * 100 : 0}%"></span></span>`;

  function viewList() {
    const empty = !S.order.length && !S.imports.length;
    const picked = (S.selected ??= []);
    const openable = S.order.filter((id) => !S.drafts[id].lockedBy);
    return `${demoBar()}<div class="stack">
      <div class="row between"><h1 class="text-2xl font-medium">Wystawianie</h1></div>
      <div class="f1-drop a-drop ${empty ? "is-big" : ""} ${S.over ? "is-over" : ""}">
        ${S.over ? `<span class="row">${icon("upload", "icon-lg")} Upuść zdjęcia, żeby zacząć nowy import</span>` : `<span class="row">${icon("images", "icon-lg")}<span>${empty ? "Przeciągnij tu zdjęcia z całej sesji. Podzielimy je na kolory po czasie wykonania." : "Przeciągnij zdjęcia z sesji w dowolne miejsce strony"}</span></span>`}
        ${btn("startImport", "Wybierz pliki", { ic: "upload", cls: "btn-important" })}
      </div>
      ${S.imports.map((imp) => { const ready = completeCards(imp).length; return notice("info", `<b>${imp.label}</b> · ${photosText(sequence(imp).length)} · ${imp.uploaded < imp.total ? `wgrano ${imp.uploaded}` : `${plural(ready, "model gotowy", "modele gotowe", "modeli gotowych")}, ${plural(imp.cards.length - ready, "niekompletny", "niekompletne", "niekompletnych")}`} · ${imp.owner}`, btn("openImport", "Wróć do importu", { data: { id: imp.id }, cls: "btn-sm" }), "clock"); }).join("")}
      ${S.order.length ? `<div class="card"><div class="card-content stack gap-2">
        <div class="row between" style="min-height:2.25rem"><h2 class="font-medium">Wersje robocze (${S.order.length})</h2>${btn("openPicked", `Otwórz zaznaczone${picked.length ? ` (${picked.length})` : ""}`, { off: !picked.length })}</div>
        <div class="table-container"><table class="table a-list"><thead><tr>
          <th><input type="checkbox" class="checkbox" data-act="pickAll" aria-label="Zaznacz wszystkie" ${picked.length && picked.length === openable.length ? "checked" : ""}></th>
          <th>Model</th>${STAGES.map((s) => `<th class="is-stage">${s}</th>`).join("")}<th>Co dalej</th><th>Edytuje</th></tr></thead>
          <tbody>${S.order.map((id) => listRow(S.drafts[id], picked)).join("")}</tbody></table></div></div></div>` : ""}
    </div>`;
  }
  const listRow = (d, picked) => `<tr data-act="openModel" data-id="${d.id}">
    <td><input type="checkbox" class="checkbox" data-act="pick" data-id="${d.id}" aria-label="Zaznacz ${esc(name(d))}" ${picked.includes(d.id) ? "checked" : ""} ${d.lockedBy ? "disabled" : ""}></td>
    <td><span class="row">${thumbs(d.colors)}<span><span class="row">${link("openModel", `<b>${esc(name(d))}</b>`, { id: d.id })}${d.isNew ? '<span class="badge">Nowy</span>' : ""}</span><span class="text-xs text-muted">${d.newColorOnly ? "nowy kolor: " : ""}${d.colors.map((c) => c.color).join(", ")}</span></span></span></td>
    ${STAGES.map((s, i) => `<td class="is-stage"><button type="button" class="a-mark-btn" data-act="openModel" data-id="${d.id}" data-stage="${i}" title="${s}: ${stageStatus(d, i)[2]}" aria-label="${esc(name(d))}, ${s}: ${stageStatus(d, i)[2]}">${mark(d, i)}</button></td>`).join("")}
    <td class="is-wrap">${nextStep(d)}</td><td>${d.lockedBy ? `<span class="row text-muted">${icon("user")}${d.lockedBy}</span>` : ""}</td></tr>`;

  // ---------- Widok: import ----------

  function viewImport() {
    const imp = currentImport();
    if (!imp) return `${demoBar()}<div class="stack">${notice("info", "Nie ma otwartego importu.", btn("go", "Wróć do listy", { data: { to: "Wystawianie" } }))}</div>`;
    const order = sequence(imp);
    const pending = new Set(order.slice(imp.uploaded));
    const done = completeCards(imp);
    return `${demoBar()}
      <div class="a-sticky-top stack gap-2"><div class="row between">
        <div class="row gap-4">${btn("go", "Wystawianie", { ic: "chevron-left", cls: "btn-ghost", data: { to: "Wystawianie" } })}<h1 class="text-xl font-medium">${imp.label}</h1>
          <span class="text-sm text-muted">${photosText(order.length)} · ${modelsText(imp.cards.length)} · zapisuje się samo</span></div>
        <div class="row">${btn("undoImport", "Cofnij", { ic: "undo-2", off: !imp.undo.length })}${btn("addPhotos", "Dodaj zdjęcia", { ic: "plus" })}</div></div>
        ${pending.size ? `<div class="row gap-4 text-sm"><span>Wgrano ${imp.uploaded} z ${imp.total}. Możesz już poprawiać grupy.</span><span class="grow">${progress(imp.uploaded, imp.total)}</span></div>` : ""}</div>
      <div class="stack gap-2">
        ${imp.approved ? notice("ok", `Zatwierdzono ${modelsText(imp.approved)}. Tu zostały modele bez kompletu danych.`, btn("go", "Zobacz listę", { cls: "btn-sm", data: { to: "Wystawianie" } }), "check") : ""}
        ${imp.skipped.length ? notice("warn", `Pominięto plik, który nie jest zdjęciem: ${imp.skipped.join(", ")}`, btn("hideSkipped", "Ukryj", { cls: "btn-sm" })) : ""}
        <p class="text-sm text-muted">Zdjęcia stoją w kolejności wykonania. Kliknij między dwoma zdjęciami, żeby podzielić grupę. Kliknij zdjęcie, żeby je zaznaczyć.</p>
        ${imp.cards.map((k, i) => `${i ? cardBorder(imp.cards[i - 1], k) : ""}${importCard(imp, k, pending)}`).join("")}
      </div>
      <div class="a-footer">${imp.selected.length ? selectionBar(imp) : approveBar(imp, done)}</div>`;
  }
  const cardBorder = (above, below) => `<div class="a-border is-model">${btn("joinCards", "Połącz w jeden model", { cls: "btn-sm", ic: "plus", data: { a: above.id, b: below.id } })}${btn("joinColors", "To ten sam kolor", { cls: "btn-sm btn-ghost", data: { a: above.groups.at(-1).id, b: below.groups[0].id } })}</div>`;

  function importCard(imp, k, pending) {
    const lacks = importMissing(imp, k);
    return `<article class="a-model"><div class="a-model-head">
        ${select(`card:${k.id}:brand`, k.brand, BRANDS, "Marka", "Marka").replace('class="select', 'style="width:9rem" class="select')}
        <input class="input" data-f="card:${k.id}:code" value="${esc(k.code)}" placeholder="Kod producenta" aria-label="Kod producenta">
        <span class="grow text-sm ${lacks.length ? "text-muted" : "text-success"}">${lacks.length ? `Brakuje: ${esc(lacks.join(", "))}` : `<span class="row">${icon("check")} Komplet</span>`}</span></div>
      ${matchNotice(imp, k)}
      ${k.groups.map((g, i) => `${i ? `<div class="a-border">${btn("joinColors", "To ten sam kolor", { cls: "btn-sm btn-ghost", data: { a: k.groups[i - 1].id, b: g.id } })}${btn("splitCard", "Oddziel jako nowy model", { cls: "btn-sm btn-ghost", data: { k: k.id, at: i } })}</div>` : ""}${importGroup(imp, k, g, pending)}`).join("")}</article>`;
  }

  function matchNotice(imp, k) {
    const found = matches(imp, k);
    if (!found.length) return "";
    if (found[0].kind === "legacy") return notice("warn", `Stary produkt z importu ma ten sam kod. Powstanie nowy, pełny model. Stare oferty zostaną bez zmian.`, "", "triangle-alert");
    const twin = k.groups.find((g) => g.color && publishedTwin(k, g));
    if (twin) return notice("error", `Kolor ${colorLabel(twin)} jest już wystawiony w modelu ${esc(name(k))}. Nie da się go utworzyć drugi raz. Popraw kolor albo kod.`, "", "circle-alert");
    const chosen = found.find((m) => m.id === k.decision);
    const result = (m) => {
      if (m.kind === "import") return "Ten sam kod ma inny model w tym imporcie.";
      if (m.kind === "published") return "Powstanie wersja robocza tylko z nowym kolorem.";
      const same = k.groups.filter((g) => g.color && m.colors.some((c) => sameColor(c, g)));
      return same.length ? `Zdjęcia dołączą do istniejącego koloru: ${same.map(colorLabel).join("; ")}.` : "Kolor dołączy do tej wersji roboczej.";
    };
    if (chosen) return notice("ok", `${chosen.kind === "published" ? "Nowy kolor wystawionego modelu" : "Dołączy do wersji roboczej"} ${esc(name(k))}. ${result(chosen)}`, link("decide", "Zmień", { k: k.id, v: "" }), "check");
    if (k.decision === "separate") return notice("warn", `Powstanie osobny model, choć ${found[0].label} ma ten sam kod.`, link("decide", "Zmień", { k: k.id, v: "" }));
    return found.map((m) => `<div class="a-notice">${thumbs(m.colors.filter((c) => c.color))}<span class="grow"><b>${esc(name(k))}: ${m.label}</b> (${m.colors.map((c) => c.color || "bez koloru").join(", ")}). ${result(m)}</span>${btn("decide", m.kind === "published" ? "Dodaj jako nowy kolor" : m.kind === "import" ? "Połącz modele" : "Dołącz", { cls: "btn-sm btn-important", data: { k: k.id, v: m.id } })}</div>`).join("")
      + `<div class="row end" style="padding:0.375rem 1rem 0">${link("decide", '<span class="text-sm text-muted">Nie, utwórz osobny model</span>', { k: k.id, v: "separate" })}</div>`;
  }

  function importGroup(imp, k, g, pending) {
    const groups = allGroups(imp);
    const at = groups.findIndex((x) => x.g === g);
    const strip = g.photoIds.map((id, i) => {
      const p = byId.get(id);
      const error = imp.errors.includes(id);
      const first = i === 0 && at > 0;
      const last = i === g.photoIds.length - 1 && at < groups.length - 1;
      return `<div class="a-unit"><div class="f1-tile" role="button" tabindex="-1" draggable="true" data-act="selectPhoto" data-id="${id}" data-drag="${id}" aria-selected="${imp.selected.includes(id)}" title="${p.file}, ${p.time}">${photo({ color: p.color, view: p.view })}
          ${error ? `<span class="a-tile-state">Nie wgrano<span class="row gap-1">${link("uploadAgain", "Ponów", { id })}${link("dropPhoto", "Usuń", { id })}</span></span>` : pending.has(id) ? `<span class="a-tile-state">${icon("loader-circle", "spin")}</span>` : `<button type="button" tabindex="-1" class="a-tile-btn is-zoom" data-act="zoom" data-id="${id}" aria-label="Powiększ">${icon("search")}</button>`}
          ${first ? `<button type="button" tabindex="-1" class="a-tile-btn is-prev" data-act="edge" data-id="${id}" data-to="${groups[at - 1].g.id}" title="Do poprzedniej grupy" aria-label="Przenieś do poprzedniej grupy">${icon("chevron-left")}</button>` : ""}
          ${last ? `<button type="button" tabindex="-1" class="a-tile-btn is-next" data-act="edge" data-id="${id}" data-to="${groups[at + 1].g.id}" title="Do następnej grupy" aria-label="Przenieś do następnej grupy">${icon("chevron-right")}</button>` : ""}</div>${i < g.photoIds.length - 1 ? `<button type="button" class="a-cut" tabindex="-1" data-act="cut" data-g="${g.id}" data-at="${i + 1}" aria-label="Podziel po ${p.file}"><span>Podziel tutaj</span></button>` : ""}</div>`;
    }).join("");
    const others = imp.cards.filter((o) => o !== k);
    return `<div class="a-group" data-drop="${g.id}"><div class="a-strip">${strip}</div><div class="a-fields">
      ${select(`group:${g.id}:color`, g.color, COLORS, "Kolor", "Kolor")}
      ${select(`group:${g.id}:extra`, g.extra, EXTRAS, "Kolor dodatkowy (opcjonalnie)", "Kolor dodatkowy")}
      ${select(`group:${g.id}:shade`, g.shade, SHADES, "Odcień (opcjonalnie)", "Odcień")}
      <div class="row between text-xs text-muted" style="position:relative"><span>${photosText(g.photoIds.length)}, ${byId.get(g.photoIds[0]).time}–${byId.get(g.photoIds.at(-1)).time}</span>
        ${others.length ? link("popMove", "Przenieś kolor", { g: g.id }) : ""}
        ${S.pop === g.id ? `<div class="popover a-pop" style="right:0;top:1.25rem">${others.map((o) => `<button type="button" class="a-pop-item" data-act="moveGroup" data-g="${g.id}" data-k="${o.id}">${thumbs(o.groups.map((x) => byId.get(x.photoIds[0])), false)}${esc(o.code ? name(o) : `Model nr ${imp.cards.indexOf(o) + 1}`)}</button>`).join("")}</div>` : ""}</div>
    </div></div>`;
  }

  const selectionBar = (imp) => `<span class="font-medium">Zaznaczono: ${photosText(imp.selected.length)}</span><div class="row" style="position:relative">
    ${btn("popMove", "Przenieś do…", { data: { g: "photos" }, ic: "chevrons-up-down" })}${btn("extract", "Wydziel jako nowy kolor", { ic: "plus" })}${btn("removePhotos", "Usuń", { ic: "trash-2" })}${btn("clearSelection", "Odznacz", { cls: "btn-ghost", ic: "x" })}
    ${S.pop === "photos" ? `<div class="popover a-pop is-up">${allGroups(imp).map(({ k, g }, i) => `<button type="button" class="a-pop-item" data-act="movePhotos" data-g="${g.id}"><span class="f1-thumb">${photo(byId.get(g.photoIds[0]))}</span><span>${esc(k.code ? name(k) : `Grupa ${i + 1}`)}<br><span class="text-xs text-muted">${g.color || "bez koloru"}, ${photosText(g.photoIds.length)}</span></span></button>`).join("")}</div>` : ""}</div>`;
  function approveBar(imp, done) {
    const rest = imp.cards.length - done.length;
    return `<span class="text-sm"><b>Komplet danych: ${done.length} z ${imp.cards.length}.</b> ${rest ? `<span class="text-muted">Reszta zostanie w imporcie.</span>` : ""}</span>${btn("askApprove", done.length ? `Zatwierdź ${modelsText(done.length)}` : "Zatwierdź", { cls: "btn-important", ic: "check", off: !done.length })}`;
  }

  // ---------- Widok: karta modelu ----------

  function viewCard() {
    const d = draft();
    if (!d) return `${demoBar()}${notice("info", "Nie ma otwartego modelu.", btn("go", "Wróć do listy", { data: { to: "Wystawianie" } }))}`;
    const index = screen === "Wynik" ? PUBLISH : STAGES.indexOf(screen);
    const bodies = [stagePhotos, stageBasics, stageParams, stageTitles, stageDescription, stagePublish];
    const body = screen === "Wynik" ? viewResult(d) : bodies[index](d);
    const locked = readOnly(d) || inherited(d, index);
    return `${demoBar()}<div class="a-layout">${navColumn(index)}<div class="a-main"><div class="stack">
      <div class="row between" style="min-height:2rem"><h1 class="text-xl font-medium">${screen} <span class="text-muted text-base">${esc(name(d))}</span></h1><div class="row gap-4">${screen === "Wynik" ? "" : saveState(d)}${index === 4 ? btn("preview", "Podgląd opisu", { ic: "search", cls: "btn-sm", off: d.sections.every((s) => !s.text) }) : ""}</div></div>
      ${banners(d, index)}
      ${screen === "Wynik" ? body : `<fieldset class="stack" style="padding:0;margin:0;min-width:0" ${locked ? "disabled" : ""}>${body}</fieldset>`}</div>
      ${screen === "Wynik" || index === PUBLISH ? "" : stageFooter(d, index)}</div></div>`;
  }

  function saveState(d) {
    if (d.save === "error") return `<span class="row text-sm text-destructive">${icon("circle-alert")} Nie zapisano ostatniej zmiany ${btn("saveAgain", "Spróbuj ponownie", { cls: "btn-sm" })}</span>`;
    if (readOnly(d)) return `<span class="row text-sm text-muted">${icon("lock")} Tylko podgląd</span>`;
    return `<span class="row text-sm text-muted">${d.save === "saving" ? `${icon("loader-circle", "spin")} Zapisuję…` : `${icon("check")} Zapisano`}</span>`;
  }

  function banners(d, index) {
    const out = [];
    if (d.lockedBy) out.push(notice("warn", `${d.lockedBy} edytuje ten model. Będzie można go zmieniać, gdy zamknie kartę albo po 10 minutach bez zmian.`, "", "lock"));
    if (d.pub && screen !== "Wynik") out.push(notice("warn", d.pub.state === "partial" ? "Część ofert już działa, więc danych modelu nie można zmienić. Pole z błędem poprawisz w wyniku publikacji." : "Model jest publikowany, danych nie można teraz zmienić.", btn("openResult", "Zobacz wynik", { cls: "btn-sm", data: { id: d.id } }), "lock"));
    if (inherited(d, index)) out.push(notice("info", "Przejęte z modelu i zablokowane. Nowy kolor musi mieć te same dane co pozostałe.", "", "lock"));
    const newest = d.colors.at(-1)?.color;
    if (index === 0 && d.review[0]) out.push(notice("warn", "Dołączono nowe zdjęcia. Sprawdź je i kliknij „Gotowe” jeszcze raz.", "", "triangle-alert"));
    if (index === 3 && d.review[1]) out.push(notice("warn", `Dołączono kolor ${newest}. Uzupełnij jego tytuł i kliknij „Gotowe” jeszcze raz.`, "", "triangle-alert"));
    if (index === 1 && d.stockCheck) out.push(notice("warn", `Kolor ${d.stockCheck} przejął wspólne liczby par. Sprawdź, czy się zgadzają, albo rozdziel dostępność na kolory.`, btn("stockChecked", "Zgadzają się", { cls: "btn-sm" }), "triangle-alert"));
    return out.join("");
  }

  function navColumn(index) {
    const closed = S.order.filter((id) => !S.open.includes(id));
    return `<nav class="a-nav" aria-label="Otwarte modele">${btn("go", "Wszystkie wersje robocze", { cls: "btn-sm btn-ghost", ic: "chevron-left", data: { to: "Wystawianie" } })}
      ${S.open.map((id) => (id === S.active ? navActive(S.drafts[id], index) : navClosed(S.drafts[id]))).join("")}
      ${closed.length ? `<div>${btn("popOpen", "Otwórz kolejny model", { cls: "btn-sm btn-outline", ic: "plus" })}${S.pop === "open" ? `<div class="stack gap-1" style="margin-top:0.375rem">${closed.map((id) => `<button type="button" class="a-pop-item" data-act="openModel" data-id="${id}">${thumbs(S.drafts[id].colors.slice(0, 1))}${esc(name(S.drafts[id]))}</button>`).join("")}</div>` : ""}</div>` : ""}</nav>`;
  }
  const navHead = (d, act) => `<div class="a-nav-head"><button type="button" data-act="${act}" data-id="${d.id}"><span class="row"><span class="f1-thumb">${photo({ color: d.colors[0].color, cut: true })}</span><span><b>${esc(name(d))}</b><br><span class="text-xs text-muted">${d.pub?.state === "running" ? `publikacja ${published(d)}/${planned(d)}` : d.pub ? `nieudane oferty: ${failed(d).length}` : d.newColorOnly ? `nowy kolor: ${d.colors[0].color}` : plural(d.colors.length, "kolor", "kolory", "kolorów")}</span></span></span></button>
    <button type="button" class="a-mark-btn a-muted-btn" data-act="closeModel" data-id="${d.id}" title="Zamknij kartę" aria-label="Zamknij kartę ${esc(name(d))}">${icon("x")}</button></div>${d.pub ? `<div style="padding:0 0.625rem 0.5rem">${progress(published(d), planned(d))}</div>` : ""}`;
  const navClosed = (d) => `<div class="a-nav-model">${navHead(d, "switchModel")}<div class="a-nav-dots">${STAGES.map((s, i) => `<button type="button" class="a-mark-btn" data-act="openModel" data-id="${d.id}" data-stage="${i}" title="${s}: ${stageStatus(d, i)[2]}" aria-label="${s}: ${stageStatus(d, i)[2]}">${mark(d, i)}</button>`).join("")}</div></div>`;
  function navActive(d, index) {
    const note = (i) => {
      const [cls, , text] = stageStatus(d, i);
      if (i === PUBLISH) { const left = d.done.filter((x) => !x).length; return !d.pub && left ? `najpierw ${plural(left, "etap", "etapy", "etapów")}` : text; }
      if (cls === "progress" || (i === index && cls === "todo")) { const n = missing(d, i).length; return n ? `brakuje: ${n}` : "do zatwierdzenia"; }
      return cls === "todo" || cls === "done" ? "" : text;
    };
    return `<div class="a-nav-model is-active">${navHead(d, "switchModel")}<div class="a-nav-stages">${STAGES.map((s, i) => `<button type="button" class="a-stage" data-act="openModel" data-id="${d.id}" data-stage="${i}" aria-current="${i === index}">${mark(d, i)}<span>${s}${note(i) ? `<small>${note(i)}</small>` : ""}</span></button>`).join("")}</div></div>`;
  }

  const nextStage = (d, index) => { for (let n = 1; n < PUBLISH; n++) { const i = (index + n) % PUBLISH; if (!d.done[i]) return i; } return PUBLISH; };
  function stageFooter(d, index) {
    const lacks = missing(d, index);
    const next = nextStage(d, index);
    const goNext = btn("openModel", `Dalej: ${STAGES[next]}`, { data: { id: d.id, stage: next } });
    if (inherited(d, index) || readOnly(d)) return `<div class="a-footer"><span></span>${goNext}</div>`;
    if (d.done[index]) return `<div class="a-footer"><span class="row text-sm">${mark(d, index)} Etap gotowy ${link("undoDone", '<span class="text-muted">Cofnij</span>', { id: d.id, stage: index })}</span>${goNext}</div>`;
    return `<div class="a-footer"><div class="a-missing">${lacks.length ? `<span class="text-muted">Brakuje:</span>${lacks.slice(0, 4).map((m) => link("focus", esc(m.text), { key: m.key })).join("")}${lacks.length > 4 ? `<span class="text-muted">i ${lacks.length - 4} więcej</span>` : ""}` : extraHint(d, index)}</div>
      <div class="row gap-4"><span class="text-sm text-muted" style="white-space:nowrap">Dalej: ${STAGES[next]}</span>${btn("done", "Gotowe", { cls: "btn-important", ic: "check", off: lacks.length > 0, data: { stage: index } })}</div></div>`;
  }
  function extraHint(d, index) {
    const loose = index === 2 ? d.params.filter((p) => !p.required && p.status === "proposal").length : 0;
    if (loose) return `<span class="text-muted">Niezaakceptowane propozycje (${loose}) nie zostaną zapisane.</span>`;
    if (index === 1 && !offerCount(d)) return `<span class="text-muted">Same zera: etap można zakończyć, ale modelu nie da się wystawić.</span>`;
    return '<span class="text-muted">Wszystko uzupełnione.</span>';
  }

  // ---------- Etapy 1–2 ----------

  function stagePhotos(d) {
    return d.colors.map((c, ci) => `<div class="card" data-f="colorphotos:${ci}" tabindex="-1"><div class="card-content stack gap-2">
      <div class="row"><h2 class="font-medium">${esc(colorLabel(c))}</h2>${c.isNew && d.review[0] ? '<span class="badge">Nowy</span>' : ""}<span class="text-sm text-muted">${photosText(c.photos.length)}.${ci ? "" : " Pierwsze to miniatura. Kliknij zdjęcie, żeby sprawdzić wycięcie."}</span><span class="grow"></span>${btn("addAi", "Dodaj zdjęcie AI", { cls: "btn-sm btn-ghost", ic: "sparkles", data: { c: ci } })}</div>
      <div class="a-photos">${c.photos.map((p, i) => `<div class="f1-tile" role="button" tabindex="0" draggable="true" data-act="openPhoto" data-c="${ci}" data-i="${i}" data-sort="${ci}:${i}">${photo({ color: p.color, view: p.view, cut: true, bad: p.bad })}
        ${p.state === "work" ? `<span class="a-tile-state">${icon("loader-circle", "spin")}Usuwam tło</span>` : p.state === "error" ? `<span class="a-tile-state">${icon("circle-alert")}Nie udało się wyciąć${link("recut", "Ponów", { c: ci, i })}</span>` : ""}
        ${i === 0 ? '<span class="badge">Miniatura</span>' : p.isNew && d.review[0] ? '<span class="badge">Nowe</span>' : p.state === "manual" ? '<span class="badge badge-secondary">Podmienione</span>' : p.state === "ai" ? `<span class="badge badge-secondary">${icon("sparkles")} AI</span>` : ""}
        ${i > 0 ? `<button type="button" class="a-tile-btn is-prev" data-act="shift" data-c="${ci}" data-i="${i}" data-by="-1" aria-label="Przesuń wcześniej">${icon("chevron-left")}</button>` : ""}
        ${i < c.photos.length - 1 ? `<button type="button" class="a-tile-btn is-next" data-act="shift" data-c="${ci}" data-i="${i}" data-by="1" aria-label="Przesuń dalej">${icon("chevron-right")}</button>` : ""}</div>`).join("")}</div></div></div>`).join("");
  }

  function stageBasics(d) {
    const rows = d.split ? d.colors.map((c, ci) => ({ label: c.color, stock: c.stock, ci, color: c })) : [{ label: d.colors.length > 1 ? "Każdy kolor" : d.colors[0].color, stock: d.shared, ci: "all", color: d.colors[0] }];
    const perColor = d.sizes.reduce((sum, s) => sum + Number(d.shared[s] || 0), 0);
    const total = d.split ? d.colors.reduce((sum, c) => sum + d.sizes.reduce((x, s) => x + Number(c.stock[s] || 0), 0), 0) : perColor * d.colors.length;
    const none = d.colors.flatMap((c) => d.sizes.filter((s) => Number(amount(d, c, s)) === 0 && !isEmpty(amount(d, c, s))).map((s) => [c.color, s]));
    const noneText = d.split ? d.colors.map((c) => [c.color, none.filter((n) => n[0] === c.color).map((n) => n[1])]).filter((x) => x[1].length).map(([c, s]) => `${c} ${s.join(", ")}`).join("; ") : [...new Set(none.map((n) => n[1]))].join(", ");
    const price = (key, label, hint = "") => `<div class="field"><label class="label" for="${key}">${label}</label><div class="a-price"><input id="${key}" class="input" inputmode="decimal" data-f="d:${key}" value="${esc(d[key])}"> zł</div>${hint ? `<p class="field-description">${hint}</p>` : ""}</div>`;
    return `<div class="card"><div class="card-content grid-3">
        ${price("purchasePrice", "Cena zakupu", d.newColorOnly ? "Podpowiedziana z modelu" : "")}${price("suggestedPrice", "Cena sugerowana", d.newColorOnly ? "Podpowiedziana z modelu" : "Wpisze się do ceny POS")}
        <div class="field"><span class="label">Tabela rozmiarów ${d.newColorOnly ? icon("lock", "icon-sm") : ""}</span>${select("d:sizeTable", d.sizeTable, Object.keys(SIZE_TABLES), "Wybierz", "Tabela rozmiarów").replace("<select", d.newColorOnly ? "<select disabled" : "<select")}${d.newColorOnly ? '<p class="field-description">Przejęta z modelu</p>' : ""}</div></div></div>
      <div class="card"><div class="card-content stack gap-2"><div class="row between"><div><h2 class="font-medium">Dostępność</h2><p class="text-sm text-muted">${d.split ? "Każdy kolor ma swoje liczby par." : d.colors.length > 1 ? `Te same liczby par dla każdego z ${d.colors.length} kolorów, a nie suma wszystkich.` : "Liczba par każdego rozmiaru."} Gdy rozmiaru nie ma, wpisz 0.</p></div>
        ${d.colors.length > 1 && d.sizes.length ? (d.split ? btn("askJoinStock", "Jedna dla wszystkich kolorów") : btn("splitStock", "Rozdziel na kolory")) : ""}</div>
        ${d.sizes.length ? `<div class="table-container"><table class="table a-stock"><thead><tr><th>Rozmiar</th>${d.sizes.map((s) => `<th>${s}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><td>${r.label}${isZeroColor(d, r.color) && d.split ? '<br><span class="is-none">bez ofert</span>' : ""}</td>${d.sizes.map((s) => { const zero = !isEmpty(r.stock[s]) && Number(r.stock[s]) === 0; return `<td><input class="input f1-stock" inputmode="numeric" data-f="stock:${r.ci}:${s}" value="${esc(r.stock[s])}" aria-label="${r.label}, rozmiar ${s}"><span class="is-none">${zero ? "bez oferty" : "&nbsp;"}</span></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
        <p class="text-sm">Razem ${plural(total, "para", "pary", "par")}${!d.split && d.colors.length > 1 ? ` (${d.colors.length} × ${perColor})` : ""}. Na Allegro powstanie: <b>${plural(offerCount(d), "oferta", "oferty", "ofert")}</b>.${noneText ? ` Bez oferty: ${noneText}.` : ""}</p>` : '<p class="text-sm text-muted">Najpierw wybierz tabelę rozmiarów.</p>'}</div></div>`;
  }

  // ---------- Etapy 3–5 (AI) ----------

  // Wspólny pasek akcji AI. key wskazuje, czego dotyczy: params, title:0, sec:1.
  function aiBar(key, state, label) {
    if (state === "busy") return `<div class="a-ai text-sm text-muted">${icon("loader-circle", "spin")} Przygotowuję propozycję. Możesz w tym czasie pracować w innym etapie.</div>`;
    if (state === "error") return notice("error", F1.aiMessages.error, btn("ai", "Spróbuj ponownie", { cls: "btn-sm", ic: "refresh-cw", data: { key } }), "circle-alert");
    if (state === "limit") return notice("warn", F1.aiMessages.limit, "", "clock");
    if (state === "ready") return `<div class="a-ai"><input class="input" data-f="prompt:${key}" value="${esc(S.prompts?.[key])}" placeholder="Co poprawić?" aria-label="Co poprawić w propozycji">${btn("aiFix", "Popraw", { cls: "btn-sm", ic: "wand-sparkles", data: { key } })}${btn("ai", "Generuj ponownie", { cls: "btn-sm btn-ghost", ic: "refresh-cw", data: { key } })}</div>`;
    return btn("ai", label, { ic: "sparkles", data: { key }, cls: "btn-sm" });
  }

  function stageParams(d) {
    const proposals = d.params.filter((p) => p.status === "proposal").length;
    const row = (p) => {
      const pi = d.params.indexOf(p);
      const control = p.multi ? `<span class="row wrap" data-f="param:${pi}" tabindex="-1">${p.options.map((o) => `<button type="button" class="toggle toggle-outline toggle-sm" data-act="toggleParam" data-p="${pi}" data-v="${o}" data-state="${p.value.includes(o) ? "on" : "off"}" aria-pressed="${p.value.includes(o)}">${o}</button>`).join("")}</span>`
        : p.options ? select(`param:${pi}`, p.value, p.options, "Wybierz", p.name) : `<span class="a-price"><input class="input" inputmode="decimal" data-f="param:${pi}" value="${esc(p.value)}" aria-label="${p.name}"> ${p.unit}</span>`;
      return `<tr class="${p.status === "proposal" ? "is-proposal" : ""}"><td>${p.name}${p.required ? " *" : ""}</td><td>${control}${p.question && p.status !== "ok" && d.paramsAi === "ready" ? `<p class="field-description" style="margin-top:0.25rem">${p.question}</p>` : ""}</td>
        <td>${p.status === "proposal" ? `<span class="row between"><span class="badge badge-outline">${icon("sparkles")} Propozycja</span>${btn("acceptParam", "Akceptuj", { cls: "btn-sm", data: { p: pi } })}</span>` : p.status === "ok" ? `<span class="row text-success">${icon("check")}</span>` : ""}</td></tr>`;
    };
    const optional = d.params.filter((p) => !p.required);
    return `<div class="card"><div class="card-content stack">
      <div class="row wrap gap-4"><label class="label" for="cat">Kategoria Allegro *</label>${select("d:category", d.category, CATEGORIES, "Wybierz", "Kategoria Allegro").replace("<select", '<select id="cat" style="width:16rem"')}</div>
      <p class="row text-sm text-muted">${icon("lock", "icon-sm")} Znane: marka ${esc(d.brand)}, kod ${esc(d.code)}, ${d.colors.length > 1 ? "kolory" : "kolor"} ${d.colors.map((c) => c.color).join(", ")}. Pozostałe parametry są wspólne dla wszystkich kolorów.</p>
      ${inherited(d, 2) ? "" : `<div class="row between gap-4"><div class="grow">${aiBar("params", d.paramsAi, "Zaproponuj parametry")}</div>${proposals ? btn("acceptParams", `Zaakceptuj wszystkie (${proposals})`, { cls: "btn-sm btn-important", ic: "check-check" }) : ""}</div>`}
      <div class="table-container"><table class="table a-params"><tbody>${d.params.filter((p) => p.required).map(row).join("")}
        <tr><td colspan="3">${btn("toggleOptional", `Opcjonalne (${optional.length})`, { cls: "btn-sm btn-ghost", ic: d.optional || inherited(d, 2) || readOnly(d) ? "chevron-down" : "chevron-right" })}</td></tr>${d.optional || inherited(d, 2) || readOnly(d) ? optional.map(row).join("") : ""}</tbody></table></div></div></div>`;
  }

  function stageTitles(d) {
    return d.colors.map((c, ci) => {
      const left = TITLE_MAX - c.title.length;
      const twin = c.title && d.colors.some((o) => o !== c && o.title === c.title);
      return `<div class="card"><div class="card-content a-title-row"><span class="f1-thumb">${photo({ color: c.color, cut: true })}</span><div class="stack gap-2">
        <div class="row between"><label class="label" for="t${ci}">${esc(colorLabel(c))}${c.isNew && d.review[1] ? ' <span class="badge">Nowy</span>' : ""}</label><span class="text-xs ${left < 0 ? "text-destructive" : "text-muted"}">${c.title.length}/${TITLE_MAX}</span></div>
        <input id="t${ci}" class="input" data-f="title:${ci}" value="${esc(c.title)}" aria-invalid="${left < 0}" placeholder="Wpisz tytuł albo wybierz propozycję">
        ${c.mark ? `<p class="text-xs ${c.mark.startsWith("„") ? "text-muted" : "text-destructive"}">${c.mark.startsWith("„") ? `Zmieniono ${c.mark}` : c.mark}</p>` : ""}${twin ? '<p class="text-xs text-muted">Taki sam tytuł ma inny kolor.</p>' : ""}
        ${c.open && c.ai === "ready" ? `<div class="stack gap-1">${c.proposals.map((p, pi) => `<button type="button" class="a-proposal" data-act="useTitle" data-c="${ci}" data-p="${pi}"><span>${esc(p)}</span><span class="text-xs text-muted">${p.length}/${TITLE_MAX} · Użyj</span></button>`).join("")}</div>` : ""}
        <div class="row wrap">${c.open || c.ai === "busy" ? `<div class="grow">${aiBar(`title:${ci}`, c.ai, "Zaproponuj tytuł")}</div>` : c.ai === "ready" ? btn("showTitles", "Pokaż propozycje", { cls: "btn-sm btn-ghost", ic: "sparkles", data: { c: ci } }) : aiBar(`title:${ci}`, c.ai, "Zaproponuj tytuł")}
          ${d.colors.length > 1 ? btn("copyTitle", "Kopiuj do pozostałych kolorów", { cls: "btn-sm", off: !c.title.trim(), data: { c: ci } }) : ""}</div></div></div></div>`;
    }).join("");
  }

  function stageDescription(d) {
    const proposals = d.sections.filter((s) => s.status === "proposal").length;
    const state = d.sections[0].ai;
    const common = d.sections.every((s) => !s.text && s.ai === state) && !inherited(d, 4); // ten sam stan wszystkich pustych sekcji
    const whole = !common ? "" : state === "none" ? btn("aiAll", "Wygeneruj opis", { ic: "sparkles", cls: "btn-important" }) : aiBar("all", state);
    return `<div class="${whole || proposals ? "stack" : ""}" style="align-items:flex-start">${whole}${proposals ? btn("acceptSections", `Zaakceptuj wszystkie (${proposals})`, { cls: "btn-important", ic: "check-check" }) : ""}</div>
      ${d.sections.map((s, si) => `<div class="card a-section is-${s.status}"><div class="card-content stack gap-2"><div class="row between"><h2 class="font-medium">${s.name}</h2>${s.status === "ok" ? `<span class="row text-sm text-success">${icon("check")} Zaakceptowane</span>` : s.status === "proposal" ? `<span class="row"><span class="badge badge-outline">${icon("sparkles")} Propozycja</span>${btn("acceptSection", "Akceptuj", { cls: "btn-sm", data: { s: si } })}</span>` : ""}</div>
        <textarea class="textarea" data-f="sec:${si}" aria-label="${s.name}" placeholder="Wpisz tekst albo wygeneruj">${esc(s.text)}</textarea>${inherited(d, 4) || (common && state !== "none") ? "" : `<div>${aiBar(`sec:${si}`, s.ai, s.text ? "Zaproponuj inny tekst" : "Generuj tę sekcję")}</div>`}</div></div>`).join("")}`;
  }

  // ---------- Wystawienie i wynik ----------

  const matrix = (d, cell, action = () => "") => `<div class="table-container"><table class="table a-stock"><thead><tr><th>Kolor</th>${d.sizes.map((s) => `<th>${s}</th>`).join("")}<th></th></tr></thead><tbody>${d.colors.map((c, ci) => `<tr><td>${esc(colorLabel(c))}</td>${d.sizes.map((s) => `<td>${cell(c, s)}</td>`).join("")}<td>${action(c, ci)}</td></tr>`).join("")}</tbody></table></div>`;
  const offerCell = (state, title) => `<span class="a-offer is-${state}" title="${title}" aria-label="${title}">${{ ok: icon("check"), skip: "–", wait: icon("clock"), busy: icon("loader-circle", "spin"), error: icon("x") }[state]}</span>`;

  function stagePublish(d) {
    const undone = [0, 1, 2, 3, 4].filter((i) => !d.done[i]);
    const prices = missing(d, PUBLISH);
    const count = offerCount(d);
    const zero = d.colors.filter((c) => isZeroColor(d, c));
    const skipped = d.colors.map((c) => [c.color, d.sizes.filter((s) => !isEmpty(amount(d, c, s)) && Number(amount(d, c, s)) === 0)]).filter((x) => x[1].length);
    const sameSkip = skipped.length === d.colors.length && skipped.length > 1 && skipped.every(([, s]) => s.join() === skipped[0][1].join());
    const skippedText = sameSkip ? `rozmiar ${skipped[0][1].join(", ")} we wszystkich kolorach` : skipped.map(([c, s]) => `${c} ${s.length === d.sizes.length ? "wszystkie rozmiary" : s.join(", ")}`).join("; ");
    const price = ([key, label]) => `<div class="field"><label class="label" for="p${key}">${label}</label><div class="a-price"><input id="p${key}" class="input" inputmode="decimal" data-f="price:${key}" value="${esc(d.prices[key])}"> zł</div></div>`;
    const termNames = { shipping: "Dostawa", returns: "Zwroty", implied: "Reklamacje", warranty: "Gwarancja" };
    const lacks = [...undone.map((i) => link("openModel", `${STAGES[i]}: ${missing(d, i)[0] ? esc(missing(d, i).map((m) => m.text).slice(0, 2).join(", ")) : "kliknij „Gotowe”"}`, { id: d.id, stage: i })), ...prices.map((m) => link("focus", m.text, { key: m.key }))];
    return `<div class="a-publish"><div class="stack"><div class="card"><div class="card-content stack"><h2 class="font-medium">Ceny</h2><p class="text-sm text-muted">${d.waitsFor ? "Podpowiedziane z modelu, z którego odłożono kolor." : d.newColorOnly ? "Podpowiedziane z pierwszego wystawienia modelu." : "Jedna cena na wszystkie kolory i rozmiary."}</p>${Object.entries(F1.channels).map(price).join("")}</div></div>
      <div class="card"><div class="card-content stack"><h2 class="font-medium">Warunki</h2>${Object.entries(termNames).map(([key, label]) => `<div class="field"><span class="label">${label}</span>${select(`term:${key}`, d.terms[key], F1.terms[key], null, label)}</div>`).join("")}</div></div></div>
      <div class="card"><div class="card-content stack"><div class="row between"><h2 class="font-medium">Co powstanie</h2>${btn("offerPreview", "Podgląd oferty", { ic: "search", cls: "btn-sm" })}</div>
        ${waiting(d) ? notice("warn", `Ten kolor można wystawić dopiero po wystawieniu modelu ${esc(name(d))}.`, d.waitsFor && S.drafts[d.waitsFor] ? btn("openModel", "Otwórz model", { cls: "btn-sm", data: { id: d.waitsFor } }) : "", "clock") : ""}
        ${lacks.length ? `<div class="a-notice is-warn" style="align-items:flex-start">${icon("triangle-alert")}<span class="grow stack gap-1"><b>Do uzupełnienia</b>${lacks.join("")}</span></div>` : ""}
        ${d.sizes.length ? matrix(d, (c, s) => (isEmpty(amount(d, c, s)) ? offerCell("wait", "brak liczby par") : offerCell(hasOffer(d, c, s) ? "ok" : "skip", hasOffer(d, c, s) ? "powstanie oferta" : "bez oferty, stan 0")), (c, ci) => (d.newColorOnly ? "" : btn("postpone", "Odłóż", { cls: "btn-sm btn-ghost", off: d.colors.length < 2, data: { c: ci }, title: d.colors.length < 2 ? "Nie można odłożyć ostatniego koloru" : `Odłóż ${c.color} do osobnej wersji roboczej` }))) : '<p class="text-sm text-muted">Tabela pojawi się po wybraniu rozmiarów.</p>'}
        ${d.sizes.length && !count ? notice("error", "Wszystkie rozmiary mają stan 0. Żeby wystawić model, wpisz co najmniej jedną parę.", link("openModel", "Dane podstawowe", { id: d.id, stage: 1 }), "circle-alert") : `${skipped.length ? `<p class="text-sm">Bez oferty na Allegro (stan 0): ${skippedText}.</p>` : ""}${zero.length ? notice("warn", `Kolor ${zero.map((c) => c.color).join(", ")} ma same zera. Zapisze się z modelem, ale nie będzie go na Allegro ani na liście w sklepie.`, "", "triangle-alert") : ""}`}
        <p class="text-sm text-muted">Allegro: ${plural(count, "oferta", "oferty", "ofert")}. Sklep i Merchant Center: ${plural(d.colors.length, "kolor", "kolory", "kolorów")}, wszystkie rozmiary.</p>
        ${btn("publish", count ? `Wystaw ${offersText(count)}` : "Wystaw", { cls: "btn-important btn-lg", ic: "send", off: !readyToPublish(d) })}</div></div></div>`;
  }

  function viewResult(d) {
    if (!d.pub) return notice("info", "Ten model nie był jeszcze wystawiany.", btn("openModel", "Przejdź do wystawienia", { cls: "btn-sm", data: { id: d.id, stage: PUBLISH } }));
    const { pub } = d;
    const errors = failed(d);
    const nextId = S.open.find((id) => id !== d.id && !readOnly(S.drafts[id]) && !(waiting(S.drafts[id]) && firstOpenStage(S.drafts[id]) === PUBLISH));
    const next = nextId ? btn("openModel", `Następny: ${esc(name(S.drafts[nextId]))}`, { data: { id: nextId }, cls: pub.state === "partial" ? "" : "btn-important" }) : btn("go", "Wróć do listy", { data: { to: "Wystawianie" } });
    const head = { running: `Wystawiam: ${published(d)} z ${planned(d)} ofert`, partial: `Wystawiono ${published(d)} z ${planned(d)} ofert. Nieudane: ${errors.length}`, done: `Wystawiono wszystko: ${plural(published(d), "oferta", "oferty", "ofert")}` }[pub.state];
    const sub = { running: "Publikacja trwa w tle. Możesz zamknąć kartę i pracować dalej.", partial: "Udane oferty już działają. Ponowienie dotyczy tylko nieudanych.", done: "Model zniknął z wersji roboczych." }[pub.state];
    const channel = (label, state) => `<span class="row text-sm">${state === "ok" ? icon("check", "text-success") : icon("loader-circle", "spin")} ${label}</span>`;
    const skipped = pub.offers.filter((o) => o.state === "skip").length;
    return `<div class="card"><div class="card-content stack"><div class="row between"><div><h2 class="text-lg font-medium">${head}</h2><p class="text-sm text-muted">${sub}</p></div>${next}</div>
      ${progress(published(d), planned(d), pub.state === "done" ? "is-ok" : "")}
      ${matrix(d, (c, s) => { const o = pub.offers.find((x) => x.ref === colorLabel(c) && x.size === s); return offerCell(o.state, { ok: "wystawiona", skip: "pominięta, stan 0", wait: "czeka", busy: "wystawiam", error: "nieudana" }[o.state]); })}
      <div class="row gap-6">${channel("Sklep", pub.store)}${channel("Merchant Center", pub.merchant)}${skipped ? `<span class="text-sm text-muted">– pominięte, stan 0: ${skipped}</span>` : ""}</div></div></div>
      ${errors.length ? `<div class="card"><div class="card-content stack"><div class="row between"><h2 class="font-medium">Nieudane oferty</h2>${btn("retry", `Ponów nieudane (${errors.length})`, { cls: "btn-important", ic: "refresh-cw", off: pub.state === "running" })}</div>
        ${errors.map((o) => `<div class="a-notice is-error">${icon("circle-alert")}<span class="grow"><b>${o.color}, rozmiar ${o.size}</b><br>${esc(o.message)}</span>${o.fixable ? `<label class="a-price text-sm">Długość wkładki <input class="input" style="width:5rem" inputmode="decimal" data-f="length:${pub.offers.indexOf(o)}" value="${esc(o.length)}" aria-invalid="${!lengthOk(o.length)}"> cm</label>${lengthOk(o.length) ? "" : '<span class="text-sm text-muted" style="width:100%;text-align:right">Allegro przyjmuje wartości co 0,5 cm, np. 25,5</span>'}` : ""}</div>`).join("")}</div></div>` : ""}`;
  }

  // ---------- Okna ----------

  const dialogFrame = (title, body, footer, wide = false) => `<div class="dialog-overlay" data-act="closeDialog"><div class="dialog ${wide ? "a-wide" : ""}" role="dialog" aria-modal="true" aria-label="${title}"><button type="button" class="dialog-close" data-act="closeDialog" data-force="1" aria-label="Zamknij">${icon("x")}</button><h2 class="dialog-title">${title}</h2>${body}<div class="dialog-footer">${footer}</div></div></div>`;
  function viewDialog() {
    const { dialog } = S;
    if (!dialog) return "";
    const cancel = btn("closeDialog", "Anuluj", { data: { force: 1 }, cls: "btn-outline" });
    if (dialog.type === "approve") {
      const imp = currentImport();
      const cards = completeCards(imp);
      const picked = cards.filter((k) => !dialog.off.includes(k.id));
      return dialogFrame("Sprawdź przed zatwierdzeniem", `<p class="dialog-description">Każdy wiersz powinien pokazywać jeden kolor jednego buta. Po zatwierdzeniu grup nie zmienisz.</p><div class="stack">${cards.map((k) => `<div class="stack gap-2"><label class="label"><input type="checkbox" class="checkbox" data-act="approvePick" data-k="${k.id}" ${dialog.off.includes(k.id) ? "" : "checked"}> ${esc(name(k))}</label>${k.groups.map((g) => `<div class="row"><span class="text-sm" style="width:8rem">${esc(colorLabel(g))}</span><span class="a-mini">${g.photoIds.map((id) => `<span class="f1-thumb">${photo(byId.get(id))}</span>`).join("")}</span></div>`).join("")}</div>`).join('<div class="separator"></div>')}</div>`,
        cancel + btn("approve", `Zatwierdź ${modelsText(picked.length)}`, { cls: "btn-important", off: !picked.length }), true);
    }
    if (dialog.type === "zoom") { const p = byId.get(dialog.id); return dialogFrame(`${p.file}, ${p.time}`, `<div class="f1-tile">${photo(p)}</div>`, btn("zoomBy", "Poprzednie", { ic: "chevron-left", data: { by: -1 } }) + btn("zoomBy", "Następne", { ic: "chevron-right", data: { by: 1 } })); }
    const d = draft();
    if (dialog.type === "photo") {
      const c = d.colors[dialog.c];
      const p = c.photos[dialog.i];
      const at = { c: dialog.c, i: dialog.i };
      const off = readOnly(d);
      return dialogFrame(`${esc(colorLabel(c))}, zdjęcie ${dialog.i + 1} z ${c.photos.length}`, `<div class="a-compare">${p.state === "ai" ? '<div class="f1-tile row" style="justify-content:center"><span class="text-sm text-muted">Zdjęcie AI nie ma surowej wersji</span></div>' : `<div class="stack gap-1"><span class="text-sm text-muted">Surowe</span><div class="f1-tile">${photo(p)}</div></div>`}<div class="stack gap-1"><span class="text-sm text-muted">Po obróbce</span><div class="f1-tile">${photo({ ...p, cut: true })}${p.state === "work" ? `<span class="a-tile-state">${icon("loader-circle", "spin")}Usuwam tło</span>` : p.state === "error" ? '<span class="a-tile-state">Nie udało się wyciąć</span>' : ""}</div></div></div>
        <div class="row wrap">${btn("replacePhoto", "Podmień plikiem", { ic: "upload", data: at, off })}${btn("recut", "Wytnij ponownie", { ic: "refresh-cw", data: at, off: off || p.state === "ai" })}${btn("makeFirst", "Ustaw jako miniaturę", { ic: "image", data: at, off: off || dialog.i === 0 })}</div>`,
        btn("photoBy", "Poprzednie", { ic: "chevron-left", data: { by: -1 } }) + btn("photoBy", "Następne", { ic: "chevron-right", data: { by: 1 } }), true);
    }
    if (dialog.type === "joinStock") return dialogFrame("Z którego koloru wziąć liczby?", `<p class="dialog-description">Kolory mają różne stany. Wybrane liczby zastąpią pozostałe.</p><div class="stack gap-2">${d.colors.map((c, ci) => btn("joinStock", `${esc(colorLabel(c))}: ${d.sizes.map((s) => c.stock[s] || "–").join(", ")}`, { cls: "btn-outline", data: { c: ci } })).join("")}</div>`, cancel);
    const c = d.colors[dialog.c] ?? d.colors[0];
    const size = dialog.size ?? d.sizes[0] ?? "38";
    const length = String(23 + Math.max(0, d.sizes.indexOf(size)) * 0.5).replace(".", ",");
    const text = d.sections.filter((s) => s.text).map((s) => `<p>${esc(s.text).replace("{kolor}", inflect(c.color, "ym")).replace("{rozmiar}", size).replace("{długość wkładki}", `${length} cm`)}</p>`).join("");
    return dialogFrame(dialog.type === "offer" ? "Podgląd oferty" : "Podgląd opisu", `<div class="row">${select("preview:c", colorLabel(c), d.colors.map(colorLabel), null, "Kolor")}${d.sizes.length ? select("preview:size", size, d.sizes, null, "Rozmiar") : ""}</div>${dialog.type === "offer" ? `<div class="row gap-4" style="align-items:flex-start"><span style="width:12rem" class="f1-tile">${photo({ color: c.color, cut: true })}</span><div class="stack gap-2"><b class="text-lg">${esc(c.title || "Brak tytułu")}</b><span class="text-xl">${d.prices.AL1 ? `${esc(d.prices.AL1)} zł` : "Brak ceny"}</span><span class="text-sm text-muted">${d.terms.shipping}, ${d.terms.returns}</span></div></div>` : ""}<div class="stack gap-2 text-sm">${text || "Opis jest pusty."}</div>`, btn("closeDialog", "Zamknij", { data: { force: 1 } }), true);
  }

  // ---------- Rysowanie ----------

  const sections = Object.fromEntries([...document.querySelectorAll("[data-screen]")].map((s) => [s.dataset.screen, s]));
  F1.renderAfterPublish(sections["Po wystawieniu"]);
  const dialogRoot = document.getElementById("a-dialog");
  const toastRoot = document.getElementById("a-toast");
  let pointerDown = false;
  let dragging = null;
  let waitingRender = false;
  const focusKey = (el) => (el?.dataset?.f ? `f:${el.dataset.f}` : el?.dataset?.act ? `a:${JSON.stringify({ ...el.dataset, state: undefined })}` : "");

  function render() {
    // Nie podmieniamy elementów w trakcie kliknięcia ani przeciągania.
    if (pointerDown || dragging) { waitingRender = true; return; }
    waitingRender = false;
    const active = document.activeElement;
    const key = focusKey(active);
    const range = active?.selectionStart != null ? [active.selectionStart, active.selectionEnd] : null;
    const hadDialog = Boolean(dialogRoot.innerHTML);
    const root = sections[screen];
    const scroll = root.querySelector(".a-nav")?.scrollTop ?? 0;
    if (screen !== "Po wystawieniu") root.innerHTML = { Wystawianie: viewList, Import: viewImport }[screen]?.() ?? viewCard();
    if (root.querySelector(".a-nav")) root.querySelector(".a-nav").scrollTop = scroll;
    const dialogScroll = dialogRoot.querySelector(".dialog")?.scrollTop ?? 0;
    dialogRoot.innerHTML = viewDialog();
    if (hadDialog && S.dialog) dialogRoot.querySelector(".dialog").scrollTop = dialogScroll;
    toastRoot.innerHTML = S.toast ? `<div class="a-toast"><span>${esc(S.toast.text)}</span>${S.toast.act ? btn(S.toast.act, S.toast.label, { cls: "btn-sm", data: S.toast.data }) : ""}</div>` : "";
    if (S.dialog && !hadDialog) { dialogRoot.querySelector(".dialog-footer .btn:last-child, .dialog-close")?.focus({ preventScroll: true }); return; }
    if (!key) return;
    const target = [...document.querySelectorAll("[data-f],[data-act]")].find((el) => focusKey(el) === key);
    target?.focus({ preventScroll: true });
    if (range && target?.setSelectionRange) target.setSelectionRange(...range);
  }

  // ---------- Akcje ----------

  const A = {
    // makieta
    demo: ({ v }) => scene(screen, v),
    demoFill: () => { const d = draft(); fill(d, STAGES.indexOf(screen), false); touch(d); },
    demoSave: () => { const d = draft(); d.save = d.save === "error" ? "saved" : "error"; d.saveStamp = 0; },
    demoLock: () => { const d = draft(); d.lockedBy = d.lockedBy ? null : "Ewa"; },
    // ogólne
    go: ({ to }) => go(to),
    closeDialog: ({ force }, el, event) => { if (force || event.target === el) S.dialog = null; },
    focus: ({ key }) => setTimeout(() => {
      const el = document.querySelector(`[data-f="${CSS.escape(key)}"]`);
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    }),
    // lista
    startImport,
    openImport: ({ id }) => { S.importId = id; go("Import"); },
    pick: ({ id }) => { S.selected = S.selected.includes(id) ? S.selected.filter((x) => x !== id) : [...S.selected, id]; },
    pickAll: () => { const all = S.order.filter((id) => !S.drafts[id].lockedBy); S.selected = S.selected.length === all.length ? [] : all; },
    openPicked: () => { const list = S.order.filter((id) => S.selected.includes(id)); list.forEach((id) => { if (!S.open.includes(id)) S.open.push(id); }); S.selected = []; openModel(list[0]); },
    openModel: ({ id, stage }) => { S.pop = null; openModel(id, stage === undefined ? null : Number(stage)); },
    openResult: ({ id }) => { S.toast = null; S.active = id; if (S.drafts[id] && !S.open.includes(id)) S.open.push(id); go("Wynik"); },
    switchModel: ({ id }) => { if (id === S.active) return; const i = STAGES.indexOf(screen); openModel(id, i === -1 ? null : i); },
    closeModel: ({ id }) => {
      const at = S.open.indexOf(id);
      S.open.splice(at, 1);
      if (id !== S.active) return;
      const next = S.open[at] ?? S.open[at - 1];
      if (next) A.switchModel({ id: next }); else go("Wystawianie");
    },
    popOpen: () => { S.pop = S.pop === "open" ? null : "open"; },
    // import
    undoImport: () => { const imp = currentImport(); Object.assign(imp, imp.undo.pop(), { undoKey: "", selected: [] }); },
    addPhotos: () => {
      const imp = currentImport();
      changeImport(imp, () => imp.cards.push(card([group(ids(40, 42).map((id) => { const copy = { ...byId.get(id), id: `x${++uid}`, file: `DSC_${4200 + uid}.JPG`, time: `15:0${uid % 10}` }; byId.set(copy.id, copy); return copy.id; }))])));
      imp.total += 3;
      upload(imp);
    },
    hideSkipped: () => { currentImport().skipped = []; },
    uploadAgain: ({ id }) => { const imp = currentImport(); later(() => { imp.errors = imp.errors.filter((x) => x !== id); }, 600); },
    dropPhoto: ({ id }) => { const imp = currentImport(); imp.selected = [id]; A.removePhotos(); },
    cut: ({ g, at }) => { const imp = currentImport(); changeImport(imp, () => { const { k, g: source } = groupById(imp, g); k.groups.splice(k.groups.indexOf(source) + 1, 0, group(source.photoIds.splice(Number(at)))); }); },
    edge: ({ id, to }) => { const imp = currentImport(); changeImport(imp, () => movePhotos(imp, [id], groupById(imp, to).g)); },
    joinColors: ({ a, b }) => { const imp = currentImport(); changeImport(imp, () => {
      const above = groupById(imp, a); const below = groupById(imp, b);
      mergeGroups(above.g, below.g);
      if (above.k !== below.k) { below.k.groups.shift(); mergeCards(above.k, below.k); }
    }); },
    joinCards: ({ a, b }) => { const imp = currentImport(); changeImport(imp, () => mergeCards(imp.cards.find((k) => k.id === a), imp.cards.find((k) => k.id === b))); },
    splitCard: ({ k, at }) => { const imp = currentImport(); changeImport(imp, () => { const i = imp.cards.findIndex((x) => x.id === k); imp.cards.splice(i + 1, 0, card(imp.cards[i].groups.splice(Number(at)))); }); },
    popMove: ({ g }) => { S.pop = S.pop === g ? null : g; },
    moveGroup: ({ g, k }) => { const imp = currentImport(); S.pop = null; changeImport(imp, () => { const from = groupById(imp, g); from.k.groups = from.k.groups.filter((x) => x !== from.g); imp.cards.find((x) => x.id === k).groups.push(from.g); }); },
    movePhotos: ({ g }) => { const imp = currentImport(); S.pop = null; changeImport(imp, () => movePhotos(imp, imp.selected, groupById(imp, g).g)); },
    extract: () => { const imp = currentImport(); changeImport(imp, () => {
      const owner = allGroups(imp).find(({ g }) => g.photoIds.includes(imp.selected[0]));
      const fresh = group([]);
      owner.k.groups.splice(owner.k.groups.indexOf(owner.g) + 1, 0, fresh);
      movePhotos(imp, imp.selected, fresh);
    }); },
    removePhotos: () => { const imp = currentImport(); const n = imp.selected.length; changeImport(imp, () => { const gone = new Set(imp.selected); imp.cards.forEach((k) => k.groups.forEach((g) => (g.photoIds = g.photoIds.filter((id) => !gone.has(id))))); }); imp.selected = []; toast(`Usunięto ${photosText(n)}.`, "undoImport", "Cofnij"); },
    clearSelection: () => { currentImport().selected = []; S.pop = null; },
    selectPhoto: ({ id }, el, event) => {
      const imp = currentImport();
      if (event.shiftKey && imp.anchor) {
        const order = sequence(imp);
        const [from, to] = [order.indexOf(imp.anchor), order.indexOf(id)].sort((x, y) => x - y);
        imp.selected = [...new Set([...imp.selected, ...order.slice(from, to + 1)])];
      } else imp.selected = imp.selected.includes(id) ? imp.selected.filter((x) => x !== id) : [...imp.selected, id];
      imp.anchor = id;
    },
    zoom: ({ id }) => { S.dialog = { type: "zoom", id }; },
    zoomBy: ({ by }) => { const order = sequence(currentImport()); S.dialog.id = order[(order.indexOf(S.dialog.id) + Number(by) + order.length) % order.length]; },
    decide: ({ k, v }) => {
      const imp = currentImport();
      const target = imp.cards.find((x) => x.id === v);
      changeImport(imp, () => { const own = imp.cards.find((x) => x.id === k); if (target) mergeCards(target, own); else own.decision = v || null; });
    },
    askApprove: () => { S.dialog = { type: "approve", off: [] }; },
    approvePick: ({ k }) => { const { off } = S.dialog; S.dialog.off = off.includes(k) ? off.filter((x) => x !== k) : [...off, k]; },
    approve: () => { const imp = currentImport(); approve(imp, completeCards(imp).filter((k) => !S.dialog.off.includes(k.id))); },
    // etapy
    done: ({ stage }) => {
      if (Date.now() - S.lastDone < 500) return; // dwuklik nie kończy dwóch etapów
      S.lastDone = Date.now();
      const d = draft();
      const i = Number(stage);
      d.done[i] = true;
      if (i === 0) d.review[0] = false;
      if (i === 3) d.review[1] = false;
      if (i === 1) d.stockCheck = "";
      toast(`„${STAGES[i]}” gotowe.`, "undoDone", "Cofnij", { id: d.id, stage: i });
      openModel(d.id, nextStage(d, i));
    },
    undoDone: ({ id, stage }) => { const d = draft(id); S.toast = null; if (!d || d.pub) return; d.done[stage] = false; openModel(d.id, Number(stage)); },
    saveAgain: () => touch(draft()),
    stockChecked: () => { draft().stockCheck = ""; },
    openPhoto: ({ c, i }) => { S.dialog = { type: "photo", c: Number(c), i: Number(i) }; },
    photoBy: ({ by }) => {
      const flat = draft().colors.flatMap((c, ci) => c.photos.map((_, i) => ({ c: ci, i })));
      const at = flat.findIndex((x) => x.c === S.dialog.c && x.i === S.dialog.i);
      Object.assign(S.dialog, flat[(at + Number(by) + flat.length) % flat.length]);
    },
    replacePhoto: ({ c, i }) => { const d = draft(); Object.assign(d.colors[c].photos[i], { state: "manual", bad: false }); touch(d); },
    recut: ({ c, i }) => { const d = draft(); const p = d.colors[c].photos[i]; p.state = "work"; later(() => { p.state = "ok"; p.bad = false; }, 1300); },
    shift: ({ c, i, by }) => movePhoto(Number(c), Number(i), Number(i) + Number(by)),
    makeFirst: ({ c, i }) => { movePhoto(Number(c), Number(i), 0); S.dialog.i = 0; },
    addAi: ({ c }) => { const d = draft(); const color = d.colors[c]; const p = { key: `ai${++uid}`, color: color.color, view: "para", state: "work" }; color.photos.push(p); touch(d); aiCall(() => { p.state = "ai"; }); },
    splitStock: () => { const d = draft(); splitStock(d); touch(d); },
    askJoinStock: () => { const d = draft(); const same = d.colors.every((c) => d.sizes.every((s) => c.stock[s] === d.colors[0].stock[s])); if (same) A.joinStock({ c: 0 }); else S.dialog = { type: "joinStock" }; },
    joinStock: ({ c }) => { const d = draft(); d.shared = { ...d.colors[c].stock }; d.split = false; S.dialog = null; touch(d); },
    // AI
    ai: ({ key }) => runAi(draft(), key),
    aiFix: ({ key }) => runAi(draft(), key, true),
    aiAll: () => runAi(draft(), "all"),
    toggleParam: ({ p, v }) => { const d = draft(); const param = d.params[p]; param.value = param.value.includes(v) ? param.value.filter((x) => x !== v) : [...param.value, v]; param.status = param.value.length ? "ok" : "empty"; touch(d); },
    acceptParam: ({ p }) => { const d = draft(); d.params[p].status = "ok"; touch(d); },
    acceptParams: () => { const d = draft(); d.params.forEach((p) => { if (p.status === "proposal") p.status = "ok"; }); touch(d); },
    toggleOptional: () => { const d = draft(); d.optional = !d.optional; },
    showTitles: ({ c }) => { draft().colors[c].open = true; },
    useTitle: ({ c, p }) => { const d = draft(); const color = d.colors[c]; Object.assign(color, { title: color.proposals[p], open: false, mark: "" }); touch(d); },
    copyTitle: ({ c }) => {
      const d = draft();
      const source = d.colors[c];
      S.titlesBefore = { id: d.id, titles: d.colors.map(({ title, mark: m }) => ({ title, mark: m })) };
      d.colors.forEach((o) => {
        if (o === source) return;
        const { text, found } = recolor(source.title, source.color, o.color);
        Object.assign(o, { title: text, open: false, mark: found || (o.color === source.color ? "" : "W tytule nie ma nazwy koloru. Sprawdź go i popraw ręcznie.") });
      });
      touch(d);
      toast("Tytuł skopiowany do pozostałych kolorów.", "undoTitles", "Cofnij");
    },
    undoTitles: () => { const d = S.drafts[S.titlesBefore.id]; d?.colors.forEach((c, i) => Object.assign(c, S.titlesBefore.titles[i])); S.toast = null; },
    acceptSection: ({ s }) => { const d = draft(); Object.assign(d.sections[s], { status: "ok", ai: "none" }); touch(d); },
    acceptSections: () => { const d = draft(); d.sections.forEach((s) => { if (s.status === "proposal") Object.assign(s, { status: "ok", ai: "none" }); }); touch(d); },
    preview: () => { S.dialog = { type: "description", c: 0 }; },
    // publikacja
    offerPreview: () => { S.dialog = { type: "offer", c: 0 }; },
    postpone: ({ c }) => { const d = draft(); const copy = postpone(d, Number(c)); touch(d); toast(`Kolor ${copy.colors[0].color} jest w osobnej wersji roboczej. Wystawisz go po wystawieniu modelu.`); },
    publish: () => { const d = draft(); startPublish(d); go("Wynik"); },
    retry: () => retry(draft()),
  };

  function movePhoto(c, from, to) { const d = draft(); const { photos } = d.colors[c]; photos.splice(to, 0, ...photos.splice(from, 1)); touch(d); }

  function runAi(d, key, fix = false) {
    const [kind, index] = key.split(":");
    if (kind === "all") { d.sections.forEach((_, i) => runAi(d, `sec:${i}`)); return; }
    if (kind === "params") {
      d.paramsAi = "busy";
      aiCall(() => { d.paramsAi = "ready"; proposeParams(d); });
      return;
    }
    const target = kind === "title" ? d.colors[index] : d.sections[index];
    const short = fix && Boolean(S.prompts?.[key]);
    target.ai = "busy";
    target.open = true;
    aiCall(() => {
      target.ai = "ready";
      if (kind === "title") target.proposals = titleProposals(d, target, short);
      else Object.assign(target, { text: short ? `${target.sample.split(". ")[0].replace(/\.$/, "")}.` : target.sample, status: "proposal" });
      // Nowa propozycja zastępuje zaakceptowany tekst, więc etap wymaga ponownej akceptacji.
      if (kind === "sec" && d.done[4]) d.done[4] = false;
    });
  }

  // ---------- Pola ----------

  const digits = (v) => v.replace(/\D/g, "").slice(0, 3);
  const decimal = (v) => v.replace(".", ",").replace(/[^\d,]/g, "").slice(0, 7);
  function setField(key, value) {
    const [kind, a, b] = key.split(":");
    if (kind === "card") { const imp = currentImport(); changeImport(imp, () => { const k = imp.cards.find((x) => x.id === a); k[b] = value; k.decision = null; }, key); return; }
    if (kind === "group") { const imp = currentImport(); changeImport(imp, () => { groupById(imp, a).g[b] = value; }, key); return; }
    if (kind === "prompt") { (S.prompts ??= {})[key.slice(7)] = value; return; }
    if (kind === "preview") { S.dialog[a] = a === "c" ? draft().colors.findIndex((c) => colorLabel(c) === value) : value; return; }
    const d = draft();
    if (kind === "length") { d.pub.offers[a].length = decimal(value); return; }
    if (kind === "d") {
      d[a] = a.endsWith("Price") ? decimal(value) : value;
      if (a === "suggestedPrice" && !d.posTouched) d.prices.POS = d.suggestedPrice;
      if (a === "sizeTable") d.sizes = SIZE_TABLES[value] ?? [];
    }
    if (kind === "stock") (a === "all" ? d.shared : d.colors[a].stock)[b] = digits(value);
    if (kind === "param") { const p = d.params[a]; p.value = p.options ? value : decimal(value); p.status = p.value ? "ok" : "empty"; }
    if (kind === "title") Object.assign(d.colors[a], { title: value, mark: "" });
    if (kind === "sec") Object.assign(d.sections[a], { text: value, status: value.trim() ? "ok" : "empty", ai: "none" });
    if (kind === "price") { d.prices[a] = decimal(value); if (a === "POS") d.posTouched = true; }
    if (kind === "term") d.terms[a] = value;
    touch(d);
  }

  // ---------- Zdarzenia ----------

  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-act]");
    if (!el || el.disabled) {
      if (S.pop && !event.target.closest(".popover")) { S.pop = null; render(); }
      return;
    }
    A[el.dataset.act](el.dataset, el, event);
    render();
  });
  document.addEventListener("input", (event) => { const key = event.target.dataset?.f; if (key) { setField(key, event.target.value); render(); } });
  document.addEventListener("pointerdown", () => { pointerDown = true; });
  for (const type of ["pointerup", "pointercancel"]) document.addEventListener(type, () => { pointerDown = false; setTimeout(() => { if (waitingRender) render(); }); });

  document.addEventListener("keydown", (event) => {
    const el = event.target;
    if (event.key === "Escape" && (S.dialog || S.pop)) { S.dialog = null; S.pop = null; render(); return; }
    if (S.dialog && ["ArrowLeft", "ArrowRight"].includes(event.key) && !["INPUT", "SELECT"].includes(el.tagName)) {
      const act = { photo: "photoBy", zoom: "zoomBy" }[S.dialog.type];
      if (act) { A[act]({ by: event.key === "ArrowLeft" ? -1 : 1 }); render(); }
      return;
    }
    if (S.dialog && event.key === "Tab") { // fokus zostaje w oknie
      const items = [...dialogRoot.querySelectorAll("button:not(:disabled), input, select")];
      const edge = event.shiftKey ? items[0] : items.at(-1);
      if (el === edge) { event.preventDefault(); (event.shiftKey ? items.at(-1) : items[0]).focus(); }
      return;
    }
    if (screen === "Import" && (event.ctrlKey || event.metaKey) && event.key === "z" && !["INPUT", "SELECT"].includes(el.tagName) && currentImport()?.undo.length) { event.preventDefault(); A.undoImport(); render(); return; }
    if (el.getAttribute?.("role") === "button" && ["Enter", " "].includes(event.key)) { event.preventDefault(); el.click(); return; }
    // Strzałki i Enter w tabeli dostępności.
    if (el.dataset?.f?.startsWith("stock:")) {
      const inputs = [...document.querySelectorAll('[data-f^="stock:"]')];
      const step = { ArrowRight: 1, Enter: 1, ArrowLeft: -1, ArrowDown: draft().sizes.length, ArrowUp: -draft().sizes.length }[event.key];
      const next = step && inputs[inputs.indexOf(el) + step];
      if (next) { event.preventDefault(); next.focus(); next.select(); }
    }
  });

  // Przeciąganie: pliki z dysku, zdjęcia między grupami, kolejność zdjęć koloru.
  const clearOver = () => document.querySelectorAll(".a-group.is-over, .f1-tile.is-over").forEach((n) => n.classList.remove("is-over"));
  document.addEventListener("dragstart", (event) => {
    const tile = event.target.closest?.("[data-drag], [data-sort]");
    if (!tile) return;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", "zdjęcie");
    if (tile.dataset.sort) { if (readOnly(draft())) { event.preventDefault(); return; } const [c, i] = tile.dataset.sort.split(":").map(Number); dragging = { c, i }; }
    else { const { selected } = currentImport(); const id = tile.dataset.drag; dragging = { ids: selected.includes(id) ? selected : [id] }; }
  });
  const dropTarget = (event) => (dragging?.ids ? event.target.closest?.("[data-drop]") : dragging ? event.target.closest?.(`[data-sort^="${dragging.c}:"]`) : null);
  document.addEventListener("dragover", (event) => {
    if (!dragging) {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      if (screen === "Wystawianie" && !S.over) { S.over = true; render(); }
      return;
    }
    const target = dropTarget(event);
    clearOver();
    if (target) { event.preventDefault(); target.classList.add("is-over"); }
  });
  document.addEventListener("dragleave", (event) => { if (S.over && !event.relatedTarget) { S.over = false; render(); } });
  document.addEventListener("drop", (event) => {
    const target = dropTarget(event);
    const what = dragging;
    event.preventDefault();
    endDrag();
    if (!what) { if (screen === "Wystawianie") startImport(); else if (screen === "Import") A.addPhotos(); }
    else if (target && what.ids) { const imp = currentImport(); changeImport(imp, () => movePhotos(imp, what.ids, groupById(imp, target.dataset.drop).g)); }
    else if (target) movePhoto(what.c, what.i, Number(target.dataset.sort.split(":")[1]));
    render();
  });
  function endDrag() { dragging = null; pointerDown = false; clearOver(); }
  document.addEventListener("dragend", () => { endDrag(); render(); });

  // Wejście z paska makiety (bez hashchange) ładuje gotową scenę, przejście w prototypie zachowuje stan.
  let inside = false;
  window.addEventListener("hashchange", () => { inside = true; });
  document.addEventListener("mockup:screen", () => {
    const active = document.querySelector("[data-screen].mockup-active");
    screen = active.dataset.screen;
    if (!inside) scene(screen);
    inside = false;
    S.dialog = null;
    S.pop = null;
    render();
  });
})();
