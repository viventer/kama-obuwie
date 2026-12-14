// Wariant C: praca hurtem. Cały stan jest w obiekcie S, a ekrany są rysowane od nowa po każdej zmianie.
// Kliknięcia: data-act="nazwa" (obiekt ACT). Pola: data-in="nazwa" (obiekt INPUT). Przeciąganie: data-drag i data-drop.
(() => {
  const { photo, icon } = F1;
  const SLUGS = ["zdjecia", "dane-podstawowe", "parametry", "tytul", "opis", "wystawienie"];
  const LAST = 5; // numer etapu „Wystawienie”
  const COLORS = ["beżowy", "biały", "brązowy", "czarny", "czerwony", "granatowy", "khaki", "niebieski", "różowy", "srebrny", "szary", "wielokolorowy", "zielony", "złoty", "żółty"];
  const SHADES = ["ciemny", "jasny", "koniakowy", "kremowy", "miętowy", "pudrowy"];
  const BRANDS = ["Lavora", "Mikado", "Torven"];
  const TABLES = {
    "Damskie 36–41": ["36", "37", "38", "39", "40", "41"],
    "Dziecięce 25–30": ["25", "26", "27", "28", "29", "30"],
    "Męskie 41–46": ["41", "42", "43", "44", "45", "46"],
  };

  // ---------- Małe pomocnicze ----------

  const esc = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const plural = (n, one, few, many) => {
    const tens = n % 100, units = n % 10;
    return `${n} ${n === 1 ? one : units >= 2 && units <= 4 && (tens < 12 || tens > 14) ? few : many}`;
  };
  const offersText = (n) => plural(n, "oferta", "oferty", "ofert");
  const photosText = (n) => plural(n, "zdjęcie", "zdjęcia", "zdjęć");
  const modelsText = (n) => plural(n, "model", "modele", "modeli");
  const same = (a, b) => F1.normalizeCode(a.trim()) === F1.normalizeCode(b.trim());
  const triple = (c) => [c.color, c.extra ?? "", c.shade ?? ""].join("|");
  const colorName = (c) => [c.color || "bez koloru", c.extra, c.shade].filter(Boolean).join(", ");
  const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  let counter = 0;
  const newId = (prefix) => `${prefix}-${++counter}`;

  // Odmiana koloru w tytule (białe) i w opisie (białym).
  const isRegular = (color) => /[yi]$/.test(color) && color !== "khaki";
  const inTitle = (color) => (isRegular(color) ? color.replace(/y$/, "e").replace(/i$/, "ie") : color);
  const inText = (color) => (isRegular(color) ? `${color}m` : color);
  const TOKEN = "[kolor]";
  const fillTitle = (template, color) => cap(template.replaceAll(TOKEN, inTitle(color)));
  function toTemplate(title, color) {
    const at = title.toLowerCase().indexOf(inTitle(color));
    return at < 0 ? title : title.slice(0, at) + TOKEN + title.slice(at + inTitle(color).length);
  }

  // ---------- Stan ----------

  const S = {
    screen: "wystawianie", stage: 0,
    drafts: [], open: [], active: null, showAll: false, picked: [],
    imports: [], importId: null,
    notice: null, dialog: null, success: null, recent: [],
    listScene: "Lista", scene: {}, save: "saved", saveError: null,
    shots: [], raw: false, cells: [], cellUndo: null, titles: [], prompt: {}, marked: [], previewColor: 0, previewSize: 0, held: [],
  };
  const photoById = {};
  F1.photos.forEach((p) => (photoById[p.id] = p));

  const active = () => S.drafts.find((d) => d.id === S.active);
  const draft = (id) => S.drafts.find((d) => d.id === id);
  const label = (d) => `${d.brand} ${d.code}`;
  const currentImport = () => S.imports.find((i) => i.id === S.importId);

  // ---------- Wersje robocze: budowa i reguły ----------

  // Dane wzorcowe dla podanej marki i kodu: gotowe wartości, które „podpowiada AI” albo wstawiają przełączniki makiety.
  const reference = (brand, code) => F1.models.find((m) => m.brand === brand && same(m.code, code)) ?? null;
  const EXTRA = {
    m1: { titles: F1.titleProposals.map((t) => toTemplate(t, "biały")) },
    m2: { ai: { "Materiał zewnętrzny": "skóra ekologiczna", Zapięcie: "rzep", Fason: "płaskie" }, titles: ["Buty sportowe dla dziewczynki Mikado [kolor] na rzep", "Adidasy chłopięce Mikado [kolor] lekkie na rzep", "Sneakersy dziecięce Mikado [kolor] na rzep"] },
    m3: { ai: { Fason: "płaskie" }, titles: ["Półbuty męskie Torven skórzane [kolor] eleganckie", "Buty męskie Torven [kolor] wizytowe ze skóry", "[kolor] półbuty męskie Torven sznurowane"] },
    m4: { ai: { Zapięcie: "suwak", Fason: "płaskie", Sezon: "jesień/zima" }, titles: ["Botki damskie Lavora ocieplane [kolor] na suwak", "Buty zimowe damskie Lavora [kolor] z suwakiem", "[kolor] botki damskie Lavora na płaskiej podeszwie"] },
  };
  function refOf(d) {
    const model = reference(d.brand, d.code);
    const table = model?.sizeTable ?? (d.brand === "Mikado" ? "Dziecięce 25–30" : d.brand === "Torven" ? "Męskie 41–46" : "Damskie 36–41");
    const base = model ?? { sizeTable: table, purchasePrice: 70, suggestedPrice: 169, prices: { AL1: 179, DTC: 169, POS: 169 }, category: table.startsWith("Męskie") ? "Półbuty męskie" : table.startsWith("Dziec") ? "Sneakersy dziecięce" : "Sneakersy damskie" };
    const kind = base.category.toLowerCase().replace("półbuty", "Półbuty").replace("sneakersy", "Sneakersy");
    return { ...base, ...(EXTRA[model?.id] ?? { titles: [`${kind} ${d.brand} [kolor] skórzane`, `Buty ${d.brand} [kolor] wygodne`, `[kolor] ${base.category.toLowerCase()} ${d.brand}`] }) };
  }

  const params = () => [
    { name: "Kategoria", required: true, options: ["Sneakersy damskie", "Botki damskie", "Sneakersy dziecięce", "Półbuty męskie"], value: "", prop: null },
    ...F1.parameters.filter((p) => !p.known).map((p) => ({ ...p, value: "", prop: null })),
  ];

  function makeDraft({ id, brand, code, colors, newColorOnly = false }) {
    const d = {
      id, brand, code, newColorOnly, gender: reference(brand, code)?.gender ?? [],
      colors: colors.map((c) => ({ id: newId("kolor"), color: c.color, extra: c.extra ?? "", shade: c.shade ?? "", title: "", stock: {}, shots: c.shots ?? [] })),
      done: [false, false, false, false, false], fromModel: newColorOnly ? [2, 4] : [],
      purchase: "", suggested: "", sizeTable: "", sizes: [], split: {},
      params: params(), desc: F1.descriptionSections.map((s) => ({ name: s.name, text: "", prop: null })),
      ai: {}, titleProps: [], prices: { AL1: "", DTC: "", POS: "" }, posEdited: false,
      terms: { shipping: F1.terms.shipping[0], returns: F1.terms.returns[0], implied: F1.terms.implied[0], warranty: F1.terms.warranty[0] },
      inherited: [], lock: null, waitsFor: null, pub: null,
    };
    if (newColorOnly) {
      // Opis, parametry i tabela są przejęte, ceny tylko podpowiedziane.
      const ref = refOf(d);
      fillParams(d, "Zaakceptowane");
      fillDesc(d, "Zaakceptowane");
      Object.assign(d, { purchase: ref.purchasePrice, suggested: ref.suggestedPrice, prices: { ...ref.prices }, posEdited: true });
      setTable(d, ref.sizeTable);
    }
    return d;
  }

  const makeShots = (color, count = 6) => F1.photos.filter((p) => p.color === color).slice(0, count)
    .concat(F1.photos.some((p) => p.color === color) ? [] : F1.photos.slice(0, count))
    .map((p) => ({ id: newId("foto"), file: p.file, view: p.view, color, status: "cut" }));

  function setTable(d, table) {
    d.sizeTable = table;
    d.sizes = TABLES[table] ?? [];
    d.colors.forEach((c) => (c.stock = Object.fromEntries(d.sizes.map((s) => [s, c.stock[s] ?? ""]))));
  }

  // Wypełnianie etapów gotowymi danymi (przełączniki makiety i wyniki „AI”).
  function fillBasics(d, level) {
    const ref = refOf(d);
    Object.assign(d, { purchase: "", suggested: "", split: {} });
    d.colors.forEach((c) => (c.stock = {}));
    if (level === "Puste") return setTable(d, ref.sizeTable);
    Object.assign(d, { purchase: ref.purchasePrice, suggested: ref.suggestedPrice });
    setTable(d, ref.sizeTable);
    const base = ref.colors?.[0].stock ?? Object.fromEntries(d.sizes.map((s, i) => [s, [1, 2, 0, 3, 2, 1][i]]));
    d.colors.forEach((c, i) => {
      const own = ref.colors?.find((x) => x.color === c.color)?.stock;
      d.sizes.forEach((s) => (c.stock[s] = String(level === "Same zera" ? 0 : level === "Rozdzielona" ? (own?.[s] ?? base[s]) + (own || i === 0 ? 0 : 1) : base[s])));
    });
    if (level === "Rozdzielona") d.sizes.forEach((s) => (d.split[s] = true));
    if (!d.posEdited) d.prices.POS = d.suggested;
  }
  function fillParams(d, level) {
    const ref = refOf(d);
    d.params.forEach((p) => {
      const ai = p.name === "Kategoria" ? ref.category : (ref.ai?.[p.name] ?? p.ai);
      if (level === "Brak") Object.assign(p, { value: "", prop: null });
      else if (level === "Zaakceptowane") Object.assign(p, { value: ai ?? "3", prop: null });
      else if (ai) Object.assign(p, { value: "", prop: ai });
    });
  }
  function fillTitles(d, level) {
    const ref = refOf(d);
    d.titleProps = level === "Propozycja" ? ref.titles : [];
    d.colors.forEach((c, i) => {
      const own = ref.colors?.find((x) => x.color === c.color)?.title;
      c.title = level === "Zaakceptowane" ? (own ?? fillTitle(ref.titles[0], c.color)) : "";
    });
  }
  function fillDesc(d, level) {
    d.desc.forEach((s, i) => {
      const text = F1.descriptionSections[i].text.replace("Sneakersy", refOf(d).category.split(" ")[0]);
      if (level === "Brak") Object.assign(s, { text: "", prop: null });
      else if (level === "Zaakceptowane") Object.assign(s, { text, prop: null });
      else Object.assign(s, { text: "", prop: text });
    });
  }
  function fillAll(d) {
    d.colors.forEach((c) => c.shots.forEach((s) => Object.assign(s, { status: s.status === "replaced" ? "replaced" : "cut", bad: false })));
    const ref = refOf(d);
    const level = ref.sharedStock === false ? "Rozdzielona" : "Wspólna";
    fillBasics(d, level);
    if (!d.newColorOnly) { fillParams(d, "Zaakceptowane"); fillDesc(d, "Zaakceptowane"); }
    fillTitles(d, "Zaakceptowane");
    d.prices = { ...ref.prices };
    Object.assign(d, { ai: {}, pub: null, inherited: [], done: d.done.map(() => true) });
  }

  // Braki etapu. key wskazuje pole, na które przenosi kliknięcie w brak.
  function missing(d, stage) {
    const out = [];
    const add = (text, key) => out.push({ text, key });
    if (stage === 0) {
      for (const c of d.colors) {
        const count = (status) => c.shots.filter((s) => s.status === status).length;
        if (!c.shots.length) add(`${colorName(c)}: brak zdjęć`);
        if (count("error")) add(`błąd obróbki: ${count("error")} (${c.color})`, `shot:${c.shots.find((s) => s.status === "error").id}`);
        if (count("work")) add(`w obróbce: ${count("work")} (${c.color})`);
        if (count("ai") + count("aiwork")) add(`zdjęcie AI do decyzji (${c.color})`);
      }
    }
    if (stage === 1) {
      if (!d.purchase) add("cena zakupu", "purchase");
      if (!d.suggested) add("cena sugerowana", "suggested");
      if (!d.sizeTable) add("tabela rozmiarów", "table");
      for (const s of d.sizes) {
        const empty = d.colors.filter((c) => F1.isEmpty(c.stock[s]));
        if (empty.length) add(`stan ${s}${d.split[s] ? ` (${empty.map((c) => c.color).join(", ")})` : ""}`, `stock:${empty[0].id}:${s}`);
      }
    }
    if (stage === 2) d.params.filter((p) => p.required && !p.value).forEach((p) => add(p.name.toLowerCase(), p.prop ? `accept:${p.name}` : `param:${p.name}`));
    if (stage === 3) d.colors.forEach((c) => {
      if (!c.title.trim()) add(`tytuł koloru ${colorName(c)}`, `title-row:${c.id}`);
      else if (c.title.length > F1.TITLE_MAX) add(`za długi tytuł: ${colorName(c)}`, `title-row:${c.id}`);
    });
    if (stage === 4) d.desc.filter((s) => !s.text.trim()).forEach((s) => add(`sekcja ${s.name}`, "accept-desc"));
    if (stage === LAST) {
      d.done.forEach((done, i) => { if (!isDone(d, i)) out.push({ text: i === 3 && missing(d, 3).length ? missing(d, 3)[0].text : `${F1.STAGES[i]}: ${missing(d, i)[0]?.text ?? "kliknij „Gotowe”"}`, stage: i, key: missing(d, i)[0]?.key }); });
      for (const [key, name] of Object.entries(F1.channels)) if (!Number(d.prices[key])) add(`cena: ${name}`, `price:${key}`);
      if (d.sizes.length && F1.countOffers(d) === 0 && !F1.hasEmptyStock(d)) out.push({ text: "wszystkie rozmiary mają stan 0, wpisz co najmniej jedną parę", stage: 1 });
      if (d.waitsFor) add("ten kolor można wystawić po wystawieniu modelu");
    }
    return out;
  }
  const isDone = (d, i) => d.fromModel.includes(i) || d.done[i];
  const isReady = (d) => !d.pub && missing(d, LAST).length === 0;
  const available = (d) => !d.lock && !d.pub;

  // Wywoływane po każdej zmianie: opróżnione wymagane pole cofa „Gotowe”.
  function changed(d) {
    d.done.forEach((done, i) => {
      if (done && missing(d, i).length) {
        d.done[i] = false;
        S.notice = { text: `${label(d)}: „Gotowe” w etapie ${F1.STAGES[i]} cofnięte, brakuje wymaganych danych.`, warn: true };
      }
    });
    markSaving();
  }
  let saveTimer;
  function markSaving() {
    if (S.saveError) return;
    S.save = "saving";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { S.save = "saved"; document.querySelectorAll("[data-save]").forEach((e) => (e.innerHTML = saveText())); }, 700);
  }
  const saveText = () => S.saveError && (S.saveError === S.active || S.screen === "import")
    ? `<span class="text-destructive">${icon("circle-alert", "icon-sm")} Nie zapisano.</span> <button class="c-link" data-act="retrySave">Ponów</button>`
    : S.save === "saving" ? `${icon("loader-circle", "icon-sm spin")} Zapisywanie…` : `${icon("check", "icon-sm")} Zapisano`;

  // ---------- Dane startowe ----------

  function startDrafts() {
    S.drafts = F1.otherDrafts.map((o) => {
      const d = makeDraft({ id: o.id, brand: o.brand, code: o.code, colors: o.colors.map((color) => ({ color, shots: makeShots(color, 5) })) });
      fillAll(d);
      d.prices = { AL1: "", DTC: "", POS: d.suggested };
      d.done = o.stages.map((s) => s === "done");
      if (o.stages[1] === "todo") fillBasics(d, "Puste");
      if (o.stages[2] === "todo") fillParams(d, "Brak");
      if (o.stages[3] === "todo") fillTitles(d, "Brak");
      if (o.stages[4] === "todo") fillDesc(d, "Brak");
      d.lock = o.editing?.user ?? null;
      return d;
    });
    draft("d1").params.find((p) => p.name === "Materiał wkładki").value = "";
    draft("d3").colors[0].shots[2].status = "error";
    draft("d4").colors[0].stock["44"] = "";
    draft("d4").colors[1].stock["44"] = "";
  }

  // Cztery modele z importu wstawione od razu, gdy ktoś otwiera etap z paska makiety bez przejścia importu.
  function seedDemo() {
    S.drafts = S.drafts.filter((d) => !d.demo);
    const made = F1.models.map((m) => Object.assign(makeDraft({
      id: newId("wersja"), brand: m.brand, code: m.code, newColorOnly: !!m.newColorOnly,
      colors: m.colors.map((c) => ({ ...c, shots: F1.photos.filter((p) => p.colorId === c.id).map((p) => ({ id: newId("foto"), file: p.file, view: p.view, color: p.color, status: "cut" })) })),
    }), { demo: true }));
    const [m1, m2, m3] = made;
    m1.done[0] = m2.done[0] = true;
    fillBasics(m1, "Wspólna");
    fillBasics(m2, "Rozdzielona");
    m1.done[1] = true;
    m3.colors[0].shots[3].status = "error";
    S.drafts.push(...made);
    S.open = made.map((d) => d.id);
    S.active = m1.id;
  }

  // ---------- Import ----------

  const group = (photos, extra = {}) => ({ id: newId("grupa"), photos, color: "", extra: "", shade: "", modelId: null, ...extra });
  const tray = (extra = {}) => ({ id: newId("model"), brand: "", code: "", decision: null, ...extra });
  const newImport = (name, groups, models = []) => ({
    id: newId("import"), name, groups, models, rejected: [], history: [], lastKey: null,
    sel: { kind: "photo", ids: [] }, moving: false, expanded: null, size: 3, uploaded: null, cut: null, failed: [], badFile: false,
  });
  const initialGroups = () => F1.initialGroups.map((g) => group([...g.photoIds]));
  const photosOf = (color) => F1.photos.filter((p) => p.color === color).map((p) => p.id);

  function filledImport(target, complete) {
    target.models = [];
    target.groups = [];
    for (const m of F1.models) {
      const model = tray({ brand: m.brand, code: m.code, decision: m.newColorOnly ? "newColor" : null });
      const loose = !complete && m.id === "m4";
      if (!complete && m.id === "m3") model.code = "";
      if (!loose) target.models.push(model);
      m.colors.forEach((c, i) => target.groups.push(group(F1.photos.filter((p) => p.colorId === c.id).map((p) => p.id), {
        modelId: loose ? null : model.id, color: loose || (!complete && m.id === "m2" && i === 1) ? "" : c.color, extra: loose ? "" : c.extra, shade: loose ? "" : c.shade,
      })));
    }
  }

  // Niedokończony import z wczoraj: 22 zdjęcia, 1 model gotowy i 2 z brakami.
  function oldImport() {
    const copy = (color, count) => photosOf(color).slice(0, count).map((id) => {
      const p = { ...photoById[id], id: newId("stare") };
      photoById[p.id] = p;
      return p.id;
    });
    const models = [tray({ brand: "Torven", code: "TR-88" }), tray({ brand: "Lavora" }), tray({ brand: "Lavora", code: "14460" })];
    return newImport("Import z 9.12", [
      group(copy("czarny", 6), { modelId: models[0].id, color: "czarny" }),
      group(copy("beżowy", 6), { modelId: models[1].id, color: "beżowy" }),
      group(copy("zielony", 5), { modelId: models[2].id, color: "zielony" }),
      group(copy("brązowy", 5), { modelId: models[2].id }),
    ], models);
  }

  function startImport() {
    // Modele podstawione dla paska makiety znikają, bo powstaną teraz naprawdę.
    S.drafts = S.drafts.filter((d) => !d.demo);
    S.open = S.open.filter(draft);
    S.imports = S.imports.filter((i) => i.name !== "Import z 10.12");
    const imp = newImport("Import z 10.12", initialGroups());
    Object.assign(imp, { uploaded: 0, cut: 0 });
    S.imports.unshift(imp);
    S.importId = imp.id;
    S.scene.import = null;
    S.listScene = "Lista";
    go("import");
  }

  const isUploaded = (imp, id) => imp.uploaded === null || importPhotos(imp).indexOf(id) < imp.uploaded;
  const importPhotos = (imp) => [...imp.groups.flatMap((g) => g.photos), ...imp.rejected].sort(byTime);
  const order = new Map();
  const byTime = (a, b) => position(a) - position(b);
  function position(id) {
    if (!order.has(id)) order.set(id, Object.keys(photoById).indexOf(id));
    return order.get(id);
  }
  const groupsOf = (imp, modelId) => imp.groups.filter((g) => g.modelId === modelId);

  function remember(imp, key = null) {
    if (key && key === imp.lastKey) return; // kolejne litery w tym samym polu to jeden krok
    imp.lastKey = key;
    imp.history.push(JSON.stringify({ groups: imp.groups, models: imp.models, rejected: imp.rejected }));
  }
  function tidy(imp) {
    imp.groups = imp.groups.filter((g) => g.photos.length);
    imp.groups.forEach((g) => g.photos.sort(byTime));
    imp.models = imp.models.filter((m) => groupsOf(imp, m.id).length);
    imp.sel = { kind: "photo", ids: [] };
    imp.moving = false;
    markSaving();
  }
  function mergeGroups(imp, ids) {
    remember(imp);
    const all = imp.groups.filter((g) => ids.includes(g.id));
    // Wygrywają dane grupy z wypełnionym kolorem, przy remisie większej.
    const winner = [...all].sort((a, b) => !!b.color - !!a.color || b.photos.length - a.photos.length)[0];
    all.filter((g) => g !== winner).forEach((g) => { winner.photos.push(...g.photos); g.photos = []; });
    tidy(imp);
  }
  function joinModel(imp, ids, modelId = null) {
    remember(imp);
    const all = imp.groups.filter((g) => ids.includes(g.id));
    const known = all.map((g) => imp.models.find((m) => m.id === g.modelId)).filter(Boolean);
    let target = imp.models.find((m) => m.id === modelId) ?? known.find((m) => m.brand && m.code) ?? known[0];
    if (!target) { target = tray(); imp.models.push(target); focusNext(`brand:${target.id}`); }
    all.forEach((g) => (g.modelId = target.id));
    tidy(imp);
  }
  function movePhotos(imp, ids, groupId) {
    remember(imp);
    imp.groups.forEach((g) => (g.photos = g.photos.filter((id) => !ids.includes(id))));
    let target = imp.groups.find((g) => g.id === groupId);
    if (!target) { target = group([]); imp.groups.push(target); }
    target.photos.push(...ids);
    tidy(imp);
    imp.groups.sort((a, b) => position(a.photos[0]) - position(b.photos[0]));
  }

  // Co już istnieje dla tej marki i kodu. Nigdy nie łączy samo, tylko proponuje.
  function match(imp, m) {
    if (!m.brand.trim() || !m.code.trim()) return null;
    const groups = groupsOf(imp, m.id);
    const hit = (x) => same(x.brand, m.brand) && same(x.code, m.code);
    const twin = imp.models.find((x) => x !== m && x.brand && x.code && hit(x));
    if (twin) return { kind: "twin", block: true, twin };
    const published = [...F1.existing.filter((e) => e.kind === "published"), ...S.recent].find(hit);
    const taken = published && groups.find((g) => g.color && published.colors.some((c) => (typeof c === "string" ? `${c}||` : triple(c)) === triple(g)));
    if (taken) return { kind: "taken", block: true, taken, published };
    const work = S.drafts.find((d) => !d.demo && hit(d));
    if (work) return { kind: "draft", block: !m.decision || (m.decision === "attach" && !!work.pub), work };
    if (published) return { kind: "published", block: !m.decision, published };
    if (F1.existing.some((e) => e.kind === "legacy" && hit(e))) return { kind: "legacy", block: false };
    return null;
  }
  function modelGaps(imp, m) {
    const out = [];
    const groups = groupsOf(imp, m.id);
    if (!m.brand.trim()) out.push("marka");
    if (!m.code.trim()) out.push("kod producenta");
    const noColor = groups.filter((g) => !g.color).length;
    if (noColor) out.push(noColor === 1 ? "kolor" : `kolor w ${noColor} grupach`);
    if (doubles(imp, m)) out.push("ten sam kolor dwa razy");
    if (match(imp, m)?.block) out.push("decyzja o istniejącym modelu");
    if (groups.some((g) => g.photos.some((id) => !isUploaded(imp, id) || imp.failed.includes(id)))) out.push("zdjęcia jeszcze się wgrywają");
    return out;
  }
  const doubles = (imp, m) => {
    const groups = groupsOf(imp, m.id).filter((g) => g.color);
    const first = groups.find((g) => groups.some((x) => x !== g && triple(x) === triple(g)));
    return first && groups.filter((g) => triple(g) === triple(first));
  };

  function approve(imp, ids) {
    const made = [];
    for (const m of imp.models.filter((x) => ids.includes(x.id))) {
      const hit = match(imp, m);
      const colors = groupsOf(imp, m.id).map((g) => ({
        color: g.color, extra: g.extra, shade: g.shade,
        shots: g.photos.map((id) => ({ id: newId("foto"), file: photoById[id].file, view: photoById[id].view, color: photoById[id].color, status: "cut" })),
      }));
      if (hit?.kind === "draft" && m.decision === "attach") {
        colors.forEach((c) => attachColor(hit.work, c));
        made.push(hit.work);
      } else {
        // Nowy kolor dostaje zapis kodu z wystawionego modelu („153 10” to dalej 15310).
        const named = m.decision === "newColor" ? hit.published : { brand: m.brand.trim(), code: m.code.trim() };
        const d = makeDraft({ id: newId("wersja"), brand: named.brand, code: named.code, colors, newColorOnly: m.decision === "newColor" });
        S.drafts.push(d);
        made.push(d);
      }
      imp.groups = imp.groups.filter((g) => g.modelId !== m.id);
    }
    // Realny moment: część zdjęć jest jeszcze w obróbce, jedno się nie udało.
    made.forEach((d) => { d.isNew = true; d.colors.at(-1).shots.slice(-2).forEach((s) => Object.assign(s, { status: "work", live: true })); });
    const failing = made.find((d) => d.code === "TR-77");
    if (failing) failing.colors[0].shots[3].status = "error";
    tidy(imp);
    if (!imp.groups.length) S.imports = S.imports.filter((i) => i !== imp);
    S.dialog = null;
    S.notice = { text: `Przekazano do wystawienia: ${modelsText(made.length)}. ${imp.groups.length ? `W imporcie zostało: ${plural(imp.groups.length, "kolor", "kolory", "kolorów")}.` : ""}`, act: "openNew", actLabel: "Otwórz nowe od etapu Zdjęcia" };
    go("wystawianie");
    made.forEach((d) => liveCutting(d));
  }
  function liveCutting(d) {
    const timer = setInterval(() => {
      const shot = d.colors.flatMap((c) => c.shots).find((s) => s.live && s.status === "work");
      if (!shot) return clearInterval(timer);
      Object.assign(shot, { status: "cut", live: false });
      render();
    }, 2500);
  }

  function attachColor(d, c) {
    const existing = d.colors.find((x) => triple(x) === triple(c));
    if (existing) existing.shots.push(...c.shots);
    else {
      // Wspólna liczba obejmuje też nowy kolor. Rozdzielone rozmiary zostają puste.
      const stock = Object.fromEntries(d.sizes.map((s) => [s, d.split[s] ? "" : d.colors[0].stock[s]]));
      d.colors.push({ id: newId("kolor"), color: c.color, extra: c.extra ?? "", shade: c.shade ?? "", title: "", stock, shots: c.shots });
      if (d.sizes.length) d.inherited.push(colorName(c));
    }
    d.done[0] = d.done[3] = false;
    changed(d);
  }

  // ---------- Przejścia ----------

  let internal = false, focusKey = null;
  const focusNext = (key) => (focusKey = key);
  function go(screen) {
    internal = true;
    S.dialog = null;
    if (location.hash === `#${screen}`) { onScreen(screen); window.scrollTo(0, 0); }
    else location.hash = screen;
  }
  function goStage(d, stage, key = null) {
    if (!S.open.includes(d.id)) S.open.push(d.id);
    S.active = d.id;
    S.success = null;
    d.isNew = false;
    Object.assign(S, { shots: [], cells: [], cellUndo: null, marked: [], held: [], prompt: {}, previewColor: 0, previewSize: 0 });
    pickTitles(d);
    if (key) focusNext(key);
    go(stage === LAST && d.pub ? "wynik" : SLUGS[stage]);
  }
  // Na początku pisze się dla wszystkich kolorów, chyba że mają już różne tytuły.
  function pickTitles(d) {
    const templates = new Set(d.colors.map((c) => toTemplate(c.title, c.color)));
    S.titles = templates.size === 1 ? d.colors.map((c) => c.id) : [(d.colors.find((c) => !c.title) ?? d.colors[0]).id];
  }

  // Dokąd prowadzi „Gotowe”: ten sam etap następnego modelu, a po całej kolumnie pierwszy niegotowy etap dalej.
  function nextInColumn(d, stage) {
    const open = S.open.map(draft).filter((x) => x && available(x));
    const at = open.indexOf(d);
    const rest = [...open.slice(at + 1), ...open.slice(0, Math.max(at, 0))];
    const direct = rest.find((x) => !isDone(x, stage));
    if (direct) return { d: direct, stage };
    for (const s of [0, 1, 2, 3, 4].map((n) => (stage + 1 + n) % 5)) {
      const found = open.find((x) => !isDone(x, s) && !(x === d && s === stage));
      if (found) return { d: found, stage: s };
    }
    return { d: open.find((x) => !x.waitsFor) ?? d, stage: LAST };
  }
  function nextInModel(d, stage) {
    const s = [1, 2, 3, 4].map((n) => (stage + n) % 5).find((n) => !isDone(d, n));
    return { d, stage: s ?? LAST };
  }
  function finish(target) {
    const d = active(), stage = S.stage;
    if (stage >= LAST || missing(d, stage).length || S.saveError === d.id) return;
    const first = !isDone(d, stage);
    d.done[stage] = true;
    goStage(target.d, target.stage, target.stage === 1 ? missing(target.d, 1)[0]?.key : null);
    S.notice = { text: first ? `${label(d)}: ${F1.STAGES[stage]} gotowe.` : `${label(d)}: ${F1.STAGES[stage]}.`, back: { id: d.id, stage } };
    markSaving();
    render();
  }

  // Wejście z paska makiety albo z adresu: ekran ma od razu pokazać wypełniony moment pracy.
  const FIRST_SCENE = { zdjecia: "W trakcie", "dane-podstawowe": "Wspólna", parametry: "Propozycja", tytul: "Propozycja", opis: "Propozycja", wystawienie: "Gotowe", wynik: "W toku" };
  const shown = new Set();
  function enterDirect(screen) {
    if (screen === "import" && !currentImport()) {
      S.imports.unshift(newImport("Import z 10.12", initialGroups()));
      S.importId = S.imports[0].id;
      S.imports[0].cut = 31;
    }
    if (!(screen in FIRST_SCENE)) return;
    if (screen === "wynik" && S.success) return;
    if (!active() || (active().pub && screen !== "wynik")) {
      const other = S.open.map(draft).find((d) => d && available(d));
      if (other) S.active = other.id;
      else seedDemo();
    }
    S.success = null;
    const d = active();
    if (screen === "wynik" ? !d.pub : d.demo && !shown.has(screen)) SCENES[screen].run(d, FIRST_SCENE[screen]);
    shown.add(screen);
    pickTitles(d);
  }
  function onScreen(screen) {
    if (screen !== "wystawianie" && !internal) enterDirect(screen);
    internal = false;
    S.screen = screen;
    S.stage = screen === "wynik" ? LAST : Math.max(SLUGS.indexOf(screen), 0);
    render();
  }
  const sectionIds = ["wystawianie", "import", ...SLUGS, "wynik", "po-wystawieniu"];
  document.addEventListener("mockup:screen", () => {
    onScreen(sectionIds[[...document.querySelectorAll("[data-screen]")].findIndex((s) => s.classList.contains("mockup-active"))]);
  });

  // ---------- Publikacja ----------

  function publish(d) {
    d.pub = { offers: d.colors.flatMap((c) => d.sizes.map((size) => ({ color: c, size, status: Number(c.stock[size]) > 0 ? "wait" : "skip" }))), first: true };
    runOffers(d);
    S.notice = null;
    go("wynik");
  }
  function runOffers(d) {
    if (d.pub.running) return; // ponowienie w trakcie: trwająca publikacja sama weźmie te oferty
    d.pub.running = true;
    const timer = setInterval(() => {
      const offer = d.pub?.offers.find((o) => o.status === "wait");
      if (!offer || d.pub.frozen) {
        clearInterval(timer);
        if (d.pub) d.pub.running = false;
        if (d.pub && !d.pub.frozen) endPublish(d);
        return render();
      }
      const error = d.pub.first && same(d.code, "14452") && F1.publishErrors.find((e) => e.color === offer.color.color && e.size === offer.size);
      Object.assign(offer, { status: error ? "err" : "ok", message: error?.message });
      render();
    }, 260);
  }
  function endPublish(d) {
    d.pub.first = false;
    if (d.pub.offers.some((o) => o.status === "err")) return;
    const count = d.pub.offers.filter((o) => o.status === "ok").length;
    const next = S.open.map(draft).find((x) => x && x !== d && available(x) && !x.waitsFor);
    S.drafts = S.drafts.filter((x) => x !== d);
    S.open = S.open.filter((id) => id !== d.id);
    S.drafts.filter((x) => x.waitsFor === d.id).forEach((x) => (x.waitsFor = null));
    const done = { brand: d.brand, code: d.code, colors: d.colors, count };
    S.recent.unshift(done);
    if (S.active === d.id) { S.active = null; if (S.screen === "wynik") { S.success = { ...done, next: next?.id }; return; } }
    S.notice = { text: `${label(d)} wystawiony, ${offersText(count)}.`, act: "offers", actLabel: "Zobacz oferty" };
  }
  const errorsOf = (d) => d.pub?.offers.filter((o) => o.status === "err") ?? [];

  // ---------- AI (udawane) ----------

  function generate(d, stage) {
    d.ai[stage] = "work";
    render();
    setTimeout(() => {
      if (d.ai[stage] !== "work") return;
      d.ai[stage] = "proposal";
      if (stage === 2) d.params.forEach((p) => { const ai = p.name === "Kategoria" ? refOf(d).category : (refOf(d).ai?.[p.name] ?? p.ai); if (ai && ai !== p.value) p.prop = ai; });
      if (stage === 3) d.titleProps = refOf(d).titles;
      if (stage === 4) d.desc.forEach((s, i) => { const text = F1.descriptionSections[i].text.replace("Sneakersy", refOf(d).category.split(" ")[0]); if (text !== s.text) s.prop = text; });
      markSaving();
      render();
    }, 1300);
  }
  const pendingCount = (d, stage) => (stage === 2 ? d.params : stage === 4 ? d.desc : []).filter((x) => x.prop !== null).length;

  // ---------- Wspólne fragmenty widoku ----------

  const thumb = (p, opts = {}) => `<span class="f1-thumb">${photo({ color: p?.color, view: p?.view, cut: true, ...opts })}</span>`;
  const covers = (d) => `<span class="c-covers">${d.colors.slice(0, 3).map((c) => thumb(c.shots[0] ?? { color: c.color, view: "bok" })).join("")}${d.colors.length > 3 ? `<span class="text-xs">+${d.colors.length - 3}</span>` : ""}</span>`;
  const sceneBox = (title, key, names, current) => `<div class="mockup-states"><span class="mockup-states-label">${title}</span>${names.map((n) => `<button data-act="scene" data-group="${key}" data-name="${n}" aria-pressed="${current === n}">${n}</button>`).join("")}</div>`;
  const select = (attrs, options, value, empty = "Wybierz…") =>
    `<select class="select c-select" ${attrs}><option value="">${empty}</option>${options.map((o) => `<option ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
  const box = (act, checked, text, data = "") => `<input type="checkbox" class="checkbox" data-act="${act}" ${data} ${checked ? "checked" : ""} aria-label="${esc(text)}">`;

  function noticeView() {
    const n = S.notice;
    if (!n) return "";
    return `<div class="c-notice ${n.warn ? "is-warn" : ""}" role="status">${icon(n.warn ? "triangle-alert" : "check")}<span>${esc(n.text)}</span>
      ${n.back ? `<button class="c-link" data-act="back">Wróć do ${esc(label(draft(n.back.id) ?? { brand: "modelu", code: "" }))}</button>` : ""}
      ${n.act ? `<button class="c-link" data-act="${n.act}">${esc(n.actLabel)}</button>` : ""}
      <span class="grow"></span><button data-act="closeNotice" aria-label="Zamknij komunikat">${icon("x")}</button></div>`;
  }

  // Stan komórki: ikona i krótki tekst.
  function cellState(d, i) {
    if (i === LAST) {
      if (d.waitsFor) return ["clock", "czeka na model"];
      if (d.pub) {
        const total = d.pub.offers.filter((o) => o.status !== "skip").length, ok = d.pub.offers.filter((o) => o.status === "ok").length, bad = errorsOf(d).length;
        if (d.pub.offers.some((o) => o.status === "wait")) return ["loader-circle spin", `${ok} z ${total}`];
        return ["circle-alert bad", plural(bad, "błąd", "błędy", "błędów")];
      }
      return isReady(d) ? ["send ok", "można wystawić"] : d.done.every((_, n) => isDone(d, n)) ? ["pencil", missing(d, LAST)[0]?.text ?? ""] : ["", "po etapach 1–5"];
    }
    if (d.fromModel.includes(i)) return ["lock", "z modelu"];
    if (i === 1 && d.done[1] && d.inherited.length) return ["triangle-alert", "gotowe, sprawdź stany"];
    if (d.done[i]) return ["check ok", "gotowe"];
    if (d.ai[i] === "work") return ["loader-circle spin", "AI pracuje"];
    const gaps = missing(d, i);
    if (pendingCount(d, i) || (i === 3 && d.ai[3] === "proposal" && gaps.length)) return ["sparkles", "do sprawdzenia"];
    if (!gaps.length) return ["pencil", "czeka na „Gotowe”"];
    const started = [true, d.purchase && !d.newColorOnly, d.params.some((p) => p.value), d.colors.some((c) => c.title), d.desc.some((s) => s.text)][i] || (i === 1 && d.sizes.some((s) => d.colors[0].stock[s]));
    return started ? [gaps[0].text.startsWith("błąd") ? "circle-alert bad" : "pencil", i === 0 ? gaps[0].text : `brak: ${gaps[0].text}`] : ["", "do zrobienia"];
  }
  function cellView(d, i, named) {
    const [iconName, text] = cellState(d, i);
    const [name, ...cls] = iconName.split(" ");
    const inCard = S.screen !== "wystawianie";
    const current = inCard && d.id === S.active && i === S.stage;
    return `<button class="c-cell ${current ? "is-current" : inCard && i === S.stage ? "in-column" : ""}" data-act="cell" data-id="${d.id}" data-stage="${i}" ${current ? 'aria-current="step"' : ""} title="${esc(`${label(d)}, ${F1.STAGES[i]}: ${text}`)}">
      ${name ? icon(name, cls.join(" ")) : ""}<span>${named ? `<b>${F1.STAGES[i]}</b>` : ""}${esc(text)}</span></button>`;
  }

  // Siatka otwartych modeli nad kartą.
  function strip() {
    let open = S.open.map(draft).filter(Boolean);
    const hidden = S.showAll ? 0 : Math.max(open.length - 5, 0);
    if (hidden) { const d = active(), first = open.filter((x) => x !== d).slice(0, d ? 4 : 5); open = open.filter((x) => x === d || first.includes(x)); }
    const total = S.open.length;
    const rows = open.map((d) => {
      const on = d.id === S.active;
      return `<div class="c-row ${on ? "is-active" : ""}"><div class="c-model">${covers(d)}<span class="grow">${on ? `<span class="c-name" style="display:block">${esc(d.brand)}</span><span class="c-code">${esc(d.code)}</span>
        <span class="text-xs text-muted">${S.open.indexOf(d.id) + 1} z ${total}${d.newColorOnly ? ", nowy kolor" : ""}</span>` : `<span class="c-name" style="display:block">${esc(d.brand)} <span class="c-code">${esc(d.code)}</span></span>`}</span>
        ${S.saveError === d.id ? icon("circle-alert", "text-destructive") : ""}${d.lock ? icon("lock") : ""}</div>
        ${F1.STAGES.map((_, i) => cellView(d, i, on)).join("")}
        <button data-act="closeCard" data-id="${d.id}" aria-label="Zamknij kartę ${esc(label(d))}">${icon("x")}</button></div>`;
    });
    const others = S.drafts.filter((d) => !S.open.includes(d.id));
    return `<div class="c-bar"><button class="btn btn-ghost btn-sm" data-act="toList">${icon("chevron-left")} Wszystkie wersje robocze</button>
      ${others.length ? `<select class="select c-select" style="width:14rem;height:2rem" data-in="addCard" aria-label="Otwórz kolejny model"><option value="">Otwórz kolejny model…</option>${others.map((d) => `<option value="${d.id}">${esc(label(d))}</option>`).join("")}</select>` : ""}
      ${hidden ? `<button class="c-link text-sm" data-act="showAll">Pokaż pozostałe (${hidden})</button>` : ""}</div>
      <div class="c-grid">${rows.join("")}</div>`;
  }

  // Wspólna obudowa etapu: stany makiety, siatka, treść i dół z „Gotowe”.
  function card(content, foot = null) {
    const d = active();
    const scenes = SCENES[S.screen];
    const published = d.pub && S.screen !== "wynik";
    const readOnly = d.lock || published || d.fromModel.includes(S.stage);
    const banner = d.lock ? `<div class="c-notice is-warn">${icon("lock")} ${esc(d.lock)} edytuje teraz ten model. Możesz go tylko przeglądać.</div>`
      : published ? `<div class="c-notice">${icon("lock")} Model jest wystawiany, więc dane są tylko do podglądu. Błędy poprawia się na ekranie wyniku. <button class="c-link" data-act="cell" data-id="${d.id}" data-stage="5">Przejdź do wyniku</button></div>`
      : d.fromModel.includes(S.stage) ? `<div class="c-notice">${icon("lock")} Dane przejęte z modelu ${esc(label(d))}, który jest już wystawiony. Nie można ich tu zmienić.</div>` : "";
    return `<div class="c-scenes">${scenes ? sceneBox("Stan", S.screen, scenes.names, S.scene[S.screen]) : ""}
      ${S.screen === "wynik" ? "" : sceneBox("Zapis", "save", ["Zapisano", "Zapisywanie", "Błąd zapisu"], S.saveError ? "Błąd zapisu" : S.save === "saving" ? "Zapisywanie" : "Zapisano") + sceneBox("Edytuje", "lock", ["Ja", "Ktoś inny"], d.lock ? "Ktoś inny" : "Ja")}</div>
      ${strip()}${noticeView()}${banner}<div class="stack" ${readOnly ? "inert" : ""}>${content}</div>${foot ?? footer(d)}`;
  }
  function missingView(list) {
    return list.map((m) => (m.key || m.stage !== undefined
      ? `<button class="c-link" data-act="toMissing" data-target="${esc(m.key ?? "")}" ${m.stage !== undefined ? `data-stage="${m.stage}"` : ""}>${esc(m.text)}</button>` : `<span>${esc(m.text)}</span>`)).join("");
  }
  function footer(d) {
    const stage = S.stage, gaps = missing(d, stage), done = isDone(d, stage);
    if (d.lock || d.pub) return `<div class="c-foot"><span class="text-sm text-muted">Tylko podgląd</span></div>`;
    const column = nextInColumn(d, stage), inModel = nextInModel(d, stage);
    const sameTarget = column.d === inModel.d && column.stage === inModel.stage;
    const blocked = !d.fromModel.includes(stage) && (gaps.length || S.saveError === d.id);
    const pending = pendingCount(d, stage);
    const verb = done ? "Dalej" : `Gotowe: ${label(d)}`;
    return `<div class="c-foot"><span class="text-sm" data-save>${saveText()}</span>
      <div class="grow">${gaps.length ? `<div class="c-missing"><span class="text-muted">Brakuje:</span>${missingView(gaps)}</div>`
        : pending ? `<span class="text-sm text-muted">Niezatwierdzone propozycje (${pending}) nie trafią do oferty.</span>` : ""}</div>
      ${blocked && column.d !== d ? `<button class="btn btn-outline" data-act="skip">Pomiń na razie</button>` : ""}
      ${sameTarget || blocked ? "" : `<button class="btn btn-outline" data-act="finishModel">${done ? "Następny etap tego modelu" : "Gotowe, zostań przy modelu"}</button>`}
      <div class="c-primary"><button class="btn btn-important" data-act="finish" ${blocked ? "disabled" : ""}>${icon("check")} ${esc(verb)}</button>
        <span class="text-xs text-muted">Potem: ${esc(label(column.d))}, ${F1.STAGES[column.stage]}</span></div></div>`;
  }

  // Pasek AI wspólny dla Parametrów, Tytułu i Opisu.
  function aiBar(d, stage, name) {
    if (d.fromModel.includes(stage) || d.lock || d.pub) return "";
    const state = d.ai[stage];
    if (state === "work") return `<span class="text-sm">${icon("loader-circle", "spin")} AI pracuje. Możesz w tym czasie przejść do innego modelu.</span>`;
    if (state === "error") return `<span class="text-sm text-destructive">${F1.aiMessages.error}</span><button class="btn btn-sm" data-act="generate">${icon("refresh-cw")} Ponów</button>`;
    if (state === "limit") return `<button class="btn btn-sm" disabled>${icon("sparkles")} ${name}</button><span class="text-sm text-muted">${F1.aiMessages.limit}</span>`;
    return `<button class="btn btn-sm ${state ? "" : "btn-important"}" data-act="generate">${icon(state ? "refresh-cw" : "sparkles")} ${state ? "Generuj ponownie" : name}</button>`;
  }
  const promptView = (stage, count, hint) => `<div class="c-bar"><input class="input" style="max-width:24rem;height:2rem;font-size:.875rem" data-in="prompt" data-stage="${stage}" data-key="prompt:${stage}" value="${esc(S.prompt[stage])}" placeholder="${hint}" aria-label="Polecenie dla AI">
    <button class="btn btn-sm" data-act="correct" ${count && S.prompt[stage]?.trim() ? "" : "disabled"}>${icon("wand-sparkles")} Popraw zaznaczone (${count})</button></div>`;

  // ---------- Ekrany ----------

  const VIEW = {};

  VIEW.wystawianie = () => {
    const scene = S.listScene, empty = scene === "Pusty";
    const weight = (d) => (errorsOf(d).length ? 0 : d.pub ? 1 : d.isNew ? 2 : 3);
    const list = [...S.drafts].sort((a, b) => weight(a) - weight(b));
    const todo = (i) => S.drafts.filter((d) => available(d) && !d.waitsFor && (i === LAST ? d.done.every((_, n) => isDone(d, n)) : !isDone(d, i)));
    const locked = S.drafts.filter((d) => d.lock).length;
    return `<div class="c-scenes">${sceneBox("Stan", "list", ["Lista", "Pusty", "Przeciąganie"], scene)}</div>
      <div class="row between"><h1 class="text-2xl font-medium">Wystawianie</h1></div>${noticeView()}
      <div class="f1-drop ${scene === "Przeciąganie" ? "is-over" : ""}" data-files style="${empty ? "padding-block:6rem" : "flex-direction:row;padding:1rem"}">
        ${icon("images", "icon-xl")}<span>${scene === "Przeciąganie" ? "Upuść zdjęcia, żeby zacząć import" : "Przeciągnij tu zdjęcia z całej sesji, wszystkie modele naraz"}</span>
        <button class="btn" data-act="startImport">${icon("upload")} Wybierz pliki</button></div>
      ${empty ? '<p class="text-muted text-sm">Nie ma wersji roboczych. Każdy model zaczyna się od zdjęć.</p>' : `
      ${S.imports.map((imp) => {
        const ready = imp.models.filter((m) => !modelGaps(imp, m).length).length;
        return `<div class="c-panel c-bar"><span>${icon("images")}</span><strong>${imp.name}</strong><span class="text-sm text-muted">${photosText(importPhotos(imp).length)}, gotowe modele: ${ready}, do dokończenia: ${imp.models.length - ready + (imp.groups.some((g) => !g.modelId) ? 1 : 0)}, Anna</span><span class="grow"></span>
          <button class="btn btn-sm" data-act="openImport" data-id="${imp.id}">Dokończ import</button></div>`;
      }).join("")}
      <div class="c-list"><div class="c-bar" style="min-height:2rem"><h2 class="text-lg font-medium">Wersje robocze</h2><span class="grow"></span>
        ${locked ? `<span class="text-sm text-muted">Kolejki pomijają modele edytowane przez inną osobę: ${locked}</span>` : ""}
        ${S.picked.length ? `<button class="btn btn-sm btn-important" data-act="openPicked">Otwórz zaznaczone (${S.picked.length})</button>` : ""}</div>
        <div class="c-row is-head"><span></span><span class="c-head-cell">Model</span>${F1.STAGES.map((name, i) => `<span class="c-head-cell">${name}
          <button class="btn btn-sm" data-act="queue" data-stage="${i}" ${todo(i).length ? "" : "disabled"} title="Otwórz po kolei modele, które czekają na ten etap">${i === LAST ? "Wystaw" : "Zrób"} ${todo(i).length}</button></span>`).join("")}<span class="c-head-cell">Edytuje</span></div>
        ${list.map((d) => `<div class="c-row ${d.isNew ? "is-new" : ""}">${box("pickDraft", S.picked.includes(d.id), `Zaznacz ${label(d)}`, `data-id="${d.id}"`)}
          <button class="c-model" data-act="openDraft" data-id="${d.id}">${covers(d)}<span class="grow"><span class="c-name" style="display:block">${esc(d.brand)} <span class="c-code">${esc(d.code)}</span></span>
            <span class="text-xs text-muted">${esc(d.colors.map((c) => c.color).join(", "))}${d.newColorOnly ? " (nowy kolor)" : ""}</span></span></button>
          ${F1.STAGES.map((_, i) => cellView(d, i, false)).join("")}<span class="text-sm row">${d.lock ? `${icon("user")} ${esc(d.lock)}` : ""}</span></div>`).join("")}</div>
      ${S.recent.length ? `<details><summary class="text-sm">Ostatnio wystawione (${S.recent.length})</summary><div class="stack gap-1" style="padding-top:.5rem">${S.recent.map((r) => `<div class="row text-sm">${icon("check", "text-success")} ${esc(label(r))}: ${offersText(r.count)} <button class="c-link" data-act="offers">Zobacz oferty</button></div>`).join("")}</div></details>` : ""}`}`;
  };

  // ---------- Import: stół ----------

  function tiles(imp, g) {
    const selected = imp.sel.kind === "photo" ? imp.sel.ids : [];
    return `<div class="c-tiles">${g.photos.map((id, i) => {
      const p = photoById[id], failed = imp.failed.includes(id);
      return `<button class="f1-tile c-tile ${isUploaded(imp, id) ? "" : "is-waiting"} ${failed ? "is-failed" : ""}" data-act="pickPhoto" data-drag="photo" data-zoom="${id}" data-id="${id}" data-group="${g.id}" data-key="tile:${id}" tabindex="${i ? -1 : 0}" aria-selected="${selected.includes(id)}" aria-label="Zdjęcie ${p.file}, ${p.time}">
        ${photo({ color: p.color, view: p.view })}<span class="badge badge-secondary c-flag wait">${icon("loader-circle", "spin")}</span><span class="badge badge-destructive c-flag fail">Nie wgrano</span></button>`;
    }).join("")}</div>`;
  }
  const timeRange = (g) => `${photoById[g.photos[0]].time}–${photoById[g.photos.at(-1)].time}`;

  function matchView(imp, m) {
    const hit = match(imp, m), twice = doubles(imp, m);
    const button = (act, text, on) => `<button class="btn btn-sm ${on ? "btn-important" : ""}" data-act="decide" data-id="${m.id}" data-decision="${act}" aria-pressed="${!!on}">${on ? icon("check") : ""} ${text}</button>`;
    let out = twice ? `<div class="c-notice is-error text-sm">Kolor ${esc(colorName(twice[0]))} jest w tym modelu dwa razy. <button class="btn btn-sm" data-act="mergeDoubles" data-id="${m.id}">Scal te grupy</button></div>` : "";
    if (!hit) return out;
    if (hit.kind === "twin") out += `<div class="c-notice is-warn text-sm">Inny model w tym imporcie ma tę samą markę i kod. <button class="btn btn-sm" data-act="joinTwin" data-id="${m.id}" data-twin="${hit.twin.id}">Połącz oba w jeden model</button></div>`;
    if (hit.kind === "taken") out += `<div class="c-notice is-error text-sm">Kolor ${esc(colorName(hit.taken))} modelu ${esc(label(m))} jest już wystawiony. Zmień kolor albo zdejmij grupę z modelu. <button class="btn btn-sm" data-act="detach" data-id="${hit.taken.id}">Odłóż grupę na stół</button></div>`;
    if (hit.kind === "draft") {
      const groups = groupsOf(imp, m.id).filter((g) => g.color).map((g) => (hit.work.colors.some((c) => triple(c) === triple(g)) ? `${colorName(g)}: dołączymy zdjęcia do tego koloru` : `${colorName(g)}: dojdzie jako nowy kolor`));
      out += `<div class="c-notice is-warn text-sm">${covers(hit.work)}<span>Wersja robocza ${esc(label(hit.work))} już istnieje (${esc(hit.work.colors.map((c) => c.color).join(", "))}).${groups.length ? ` ${esc(groups.join("; "))}.` : ""}${hit.work.pub ? " Trwa jej publikacja, poczekaj na wynik." : ""}</span>
        ${button("attach", "Dołącz do wersji roboczej", m.decision === "attach")}${button("separate", "Utwórz osobny model", m.decision === "separate")}</div>`;
    }
    if (hit.kind === "published") out += `<div class="c-notice is-warn text-sm"><span>Model ${esc(label(m))} jest już wystawiony (${esc(hit.published.colors.map((c) => c.color ?? c).join(", "))}). Możesz dodać do niego nowy kolor. Opis, parametry i tabela rozmiarów przejdą z modelu.</span>
      ${button("newColor", "Dodaj jako nowy kolor", m.decision === "newColor")}${button("separate", "Utwórz osobny model", m.decision === "separate")}</div>`;
    if (hit.kind === "legacy") out += `<div class="c-notice is-warn text-sm">${icon("triangle-alert")} Ten kod ma stary produkt z importu. Powstanie nowy, pełny model, a stare oferty zostaną bez zmian.</div>`;
    return out;
  }

  VIEW.import = () => {
    const imp = currentImport();
    if (!imp) return `<p>Nie ma otwartego importu. <button class="c-link" data-act="toList">Wróć do listy</button></p>`;
    const loose = imp.groups.filter((g) => !g.modelId), total = importPhotos(imp).length;
    const ready = imp.models.filter((m) => !modelGaps(imp, m).length).length;
    const isGroup = (id) => imp.sel.kind === "group" && imp.sel.ids.includes(id);
    const uploading = imp.uploaded !== null;
    return `<div class="c-scenes">${sceneBox("Stan", "import", ["Grupy do poprawy", "Wgrywanie", "Błąd pliku", "Ułożone z brakami", "Komplet"], S.scene.import)}${sceneBox("Kod istnieje", "match", ["Wersja robocza", "Ten sam kolor w roboczej", "Wystawiony", "Ten sam kolor wystawiony", "Stary produkt"], S.scene.match)}</div>
      <div class="c-top c-bar"><button class="btn btn-ghost btn-sm" data-act="toList">${icon("chevron-left")} Wystawianie</button><h1 class="text-xl font-medium">${imp.name}</h1>
        <span class="text-sm text-muted">${photosText(total)}, ${plural(imp.groups.length, "kolor", "kolory", "kolorów")}, ${modelsText(imp.models.length)}. <span data-upload>${uploadText(imp)}</span></span>
        <span class="text-sm" data-save>${saveText()}</span><span class="grow"></span>
        <button class="btn btn-sm" data-act="undo" ${imp.history.length ? "" : "disabled"}>${icon("undo-2")} Cofnij</button>
        <button class="btn btn-sm" data-act="addPhotos">${icon("plus")} Dodaj zdjęcia</button>
        <button class="btn btn-sm btn-important" data-act="approveOpen" ${ready ? "" : "disabled"}>Zatwierdź gotowe (${ready} z ${imp.models.length})</button></div>
      ${noticeView()}
      ${imp.failed.length ? `<div class="c-notice is-error">${icon("circle-alert")} ${imp.failed.map((id) => photoById[id].file).join(", ")}: wgrywanie przerwane. <button class="btn btn-sm" data-act="retryUpload">${icon("refresh-cw")} Ponów</button><button class="btn btn-sm" data-act="dropFailed">Pomiń to zdjęcie</button></div>` : ""}
      ${imp.badFile ? `<div class="c-notice is-error">${icon("circle-alert")} notatki.pdf: to nie jest zdjęcie, plik pominięty. <button class="c-link" data-act="closeBadFile">Zamknij</button></div>` : ""}
      <div class="row between"><h2 class="font-medium">Do ułożenia: ${plural(loose.length, "grupa", "grupy", "grup")}</h2><span class="row"><span class="text-sm text-muted">Jedna grupa to jeden kolor. Powiększenie: najedź albo spacja. Shift zaznacza zakres.</span>
        <span class="toggle-group" aria-label="Wielkość zdjęć">${[["Małe", 4], ["Średnie", 3], ["Duże", 2]].map(([name, n]) => `<button class="toggle toggle-sm" data-act="tileSize" data-n="${n}" data-state="${imp.size === n ? "on" : "off"}">${name}</button>`).join("")}</span></span></div>
      <div class="${imp.moving ? "c-moving" : ""} stack">
        <div class="c-pool" style="--cards:${imp.size}" data-drop="pool">${loose.length ? loose.map((g) => `<div class="c-group ${isGroup(g.id) ? "is-selected" : ""}" data-drop="group" data-id="${g.id}">
          <div class="c-group-head"><button class="c-grip" data-act="pickGroup" data-drag="group" data-id="${g.id}" data-key="group:${g.id}" aria-pressed="${isGroup(g.id)}"><span class="checkbox" data-state="${isGroup(g.id) ? "checked" : "off"}"></span><strong>${photosText(g.photos.length)}</strong><span class="text-muted">${timeRange(g)}</span></button>
            <button class="btn btn-ghost btn-sm" data-act="singleModel" data-id="${g.id}">Utwórz model</button></div>${tiles(imp, g)}</div>`).join("") + '<div class="c-pool-empty c-new-group">Upuść tu zdjęcia, żeby powstała nowa grupa</div>' : '<div class="c-pool-empty">Wszystkie zdjęcia są w modelach. Grupę można tu odłożyć z powrotem.</div>'}</div>
        <div class="row between"><h2 class="font-medium">Modele: ${imp.models.length}</h2></div>
        ${imp.models.length ? "" : '<p class="text-sm text-muted">Upuść kartę na kartę albo zaznacz karty jednego modelu i kliknij „Połącz w model”. Kolory nie muszą leżeć obok siebie.</p>'}
        <div class="c-trays">${imp.models.map((m, n) => trayView(imp, m, n, isGroup)).join("")}</div></div>
      ${imp.rejected.length ? `<div class="text-sm text-muted">Odrzucone: ${photosText(imp.rejected.length)}. <button class="c-link" data-act="restore">Przywróć na stół</button></div>` : ""}
      <datalist id="c-brands">${BRANDS.map((b) => `<option>${b}</option>`).join("")}</datalist>${selectionBar(imp)}`;
  };

  function trayView(imp, m, n, isGroup) {
    const gaps = modelGaps(imp, m);
    return `<div class="c-tray ${gaps.length ? "" : "is-complete"}" data-drop="model" data-id="${m.id}">
      <div class="c-tray-head"><input class="input" list="c-brands" data-in="brand" data-id="${m.id}" data-key="brand:${m.id}" value="${esc(m.brand)}" placeholder="Marka" aria-label="Marka, model ${n + 1}">
        <input class="input mono" data-in="code" data-id="${m.id}" data-key="code:${m.id}" value="${esc(m.code)}" placeholder="Kod producenta" aria-label="Kod producenta, model ${n + 1}">
        ${gaps.length ? `<span class="badge badge-outline" title="Brakuje: ${esc(gaps.join(", "))}">Braki: ${gaps.length}</span>` : `<span class="badge">${icon("check")} Komplet</span>`}</div>
      ${matchView(imp, m)}
      ${groupsOf(imp, m.id).map((g) => `<div class="c-color ${isGroup(g.id) ? "is-selected" : ""}" data-drop="group" data-id="${g.id}"><div class="c-color-line">
        <button class="f1-tile" data-act="expand" data-id="${g.id}" data-zoom="${g.photos[0]}" data-drag="group" aria-expanded="${imp.expanded === g.id}" aria-label="Pokaż zdjęcia grupy">${photo(photoById[g.photos[0]])}<span class="badge badge-secondary">${g.photos.length}</span></button>
        ${select(`data-in="groupColor" data-id="${g.id}" data-key="color:${g.id}" aria-label="Kolor"`, COLORS, g.color, "Kolor")}
        ${select(`data-in="groupExtra" data-id="${g.id}" data-key="extra:${g.id}" aria-label="Kolor dodatkowy"`, COLORS, g.extra, "Dodatkowy")}
        ${select(`data-in="groupShade" data-id="${g.id}" data-key="shade:${g.id}" aria-label="Odcień"`, SHADES, g.shade, "Odcień")}
        <button class="btn btn-ghost btn-icon" style="width:2rem" data-act="detach" data-id="${g.id}" title="Odłóż grupę na stół" aria-label="Odłóż grupę na stół">${icon("x")}</button></div>
        ${imp.expanded === g.id ? tiles(imp, g) : ""}</div>`).join("")}
      ${gaps.length ? `<span class="text-xs text-muted">Brakuje: ${esc(gaps.join(", "))}</span>` : ""}</div>`;
  }

  function selectionBar(imp) {
    const { kind, ids } = imp.sel;
    if (!ids.length) return "";
    if (imp.moving) return `<div class="c-sel-bar">${icon("info")} Kliknij grupę, do której mają trafić: ${photosText(ids.length)}.<span class="grow"></span><button class="btn btn-sm" data-act="cancelMove">Anuluj</button></div>`;
    const btn = (act, text, main, data = "") => `<button class="btn btn-sm ${main ? "btn-important" : ""}" data-act="${act}" ${data}>${text}</button>`;
    const body = kind === "photo"
      ? `<strong>Zaznaczono: ${photosText(ids.length)}</strong>${btn("extract", "Wydziel grupę", true)}${btn("moveMode", "Przenieś do…")}${btn("loupe", `${icon("search")} Powiększ`)}${btn("reject", `${icon("trash-2")} Odrzuć`)}`
      : `<strong>Zaznaczono: ${plural(ids.length, "grupa", "grupy", "grup")}</strong>${btn("join", ids.length > 1 ? "Połącz w model" : "Utwórz model", true)}
        ${ids.length > 1 ? btn("merge", "Scal w jeden kolor") + btn("eachModel", "Każda jako osobny model") : ""}
        ${imp.models.map((m, n) => btn("joinTo", `Dodaj do: ${esc(`${m.brand} ${m.code}`.trim() || `model ${n + 1}`)}`, false, `data-id="${m.id}"`)).join("")}`;
    return `<div class="c-sel-bar">${body}<span class="grow"></span><button class="btn btn-ghost btn-sm" data-act="clearSel">Odznacz</button></div>`;
  }

  const uploadText = (imp) => {
    const total = importPhotos(imp).length;
    return `${imp.uploaded === null ? "Wgrane" : `Wgrane ${imp.uploaded} z ${total}`}${imp.cut === null ? "" : `, tło usunięte w ${imp.cut}`}`;
  };
  // Postęp zmienia tylko licznik i kafelki. Pełne rysowanie co chwilę przeszkadzałoby w pracy.
  setInterval(() => {
    for (const imp of S.imports) {
      if (imp.frozen) continue;
      const total = importPhotos(imp).length;
      if (imp.uploaded !== null) {
        imp.uploaded += 1;
        if (imp.uploaded >= total) { imp.uploaded = null; if (S.screen === "import") render(); }
      }
      if (imp.cut !== null && (imp.uploaded === null || imp.cut < imp.uploaded - 6)) { imp.cut += 1; if (imp.cut >= total) imp.cut = null; }
      if (imp !== currentImport() || S.screen !== "import") continue;
      document.querySelectorAll("[data-upload]").forEach((e) => (e.textContent = uploadText(imp)));
      if (imp.uploaded !== null) {
        const ids = importPhotos(imp);
        document.querySelectorAll(".c-tile.is-waiting").forEach((e) => { if (ids.indexOf(e.dataset.id) < imp.uploaded) e.classList.remove("is-waiting"); });
      }
    }
  }, 150);

  // ---------- Etap 1: Zdjęcia ----------

  const STATUS = { work: ["badge-secondary", `${icon("loader-circle", "spin")} W obróbce`], error: ["badge-destructive", "Błąd obróbki"], replaced: ["", "Podmienione"], aiwork: ["badge-secondary", `${icon("loader-circle", "spin")} AI tworzy`], ai: ["", `${icon("sparkles")} Propozycja AI`] };
  const shotView = (s) => photo({ color: s.color, view: s.view, cut: !S.raw && s.status !== "work" && s.status !== "error", bad: s.bad && !S.raw });
  VIEW.zdjecia = () => {
    const d = active(), n = S.shots.length;
    const cols = Math.max(7, ...d.colors.map((c) => c.shots.length + 1));
    const off = n ? "" : "disabled";
    return card(`<div class="c-bar"><h1 class="text-xl font-medium">Zdjęcia</h1><div class="toggle-group"><button class="toggle toggle-sm" data-act="raw" data-raw="" data-state="${S.raw ? "off" : "on"}">Wycięte</button><button class="toggle toggle-sm" data-act="raw" data-raw="1" data-state="${S.raw ? "on" : "off"}">Surowe</button></div>
        <span class="grow"></span><span class="text-sm text-muted">${n ? `Zaznaczono: ${photosText(n)}` : "Zaznacz zdjęcia, także z kilku kolorów"}</span>
        <button class="btn btn-sm" data-act="shotThumb" ${off}>Ustaw jako miniaturę</button>
        <button class="btn btn-sm btn-icon" data-act="shotMove" data-by="-1" ${off} aria-label="Przesuń w lewo">${icon("chevron-left")}</button><button class="btn btn-sm btn-icon" data-act="shotMove" data-by="1" ${off} aria-label="Przesuń w prawo">${icon("chevron-right")}</button>
        <button class="btn btn-sm" data-act="shotRetry" ${off}>${icon("refresh-cw")} Ponów obróbkę</button><button class="btn btn-sm" data-act="shotDelete" ${off}>${icon("trash-2")} Usuń</button>
        <button class="btn btn-sm" data-act="replaceOpen">${icon("upload")} Wgraj poprawione</button></div>
      ${d.colors.map((c) => `<div class="c-panel c-sheet" style="--cols:${cols}"><div class="stack gap-2"><strong>${esc(colorName(c))}</strong><span class="text-sm text-muted">${photosText(c.shots.length)}</span>
        ${d.colors.length > 1 ? `<button class="c-link text-xs" style="text-align:left" data-act="sameOrder" data-id="${c.id}">Ułóż pozostałe kolory tak samo</button>` : ""}</div>
        ${c.shots.map((s, i) => `<div class="c-shot"><button class="f1-tile" data-act="pickShot" data-drag="shot" data-drop="shot" data-id="${s.id}" data-zoomshot="${s.id}" data-key="shot:${s.id}" aria-selected="${S.shots.includes(s.id)}" aria-label="${esc(s.file)}">${shotView(s)}${STATUS[s.status] ? `<span class="badge ${STATUS[s.status][0]}">${STATUS[s.status][1]}</span>` : ""}</button>
          ${s.status === "ai" ? `<div class="c-mini"><button class="btn btn-sm" data-act="aiShot" data-id="${s.id}" data-ok="1" aria-label="Akceptuj zdjęcie AI">${icon("check")}</button><button class="btn btn-sm" data-act="aiShot" data-id="${s.id}" aria-label="Odrzuć zdjęcie AI">${icon("x")}</button></div>` : `<span class="text-xs text-muted">${i === 0 ? "Miniatura" : i + 1}</span>`}</div>`).join("")}
        <button class="c-ai" data-act="addAiShot" data-id="${c.id}">${icon("sparkles")}<br>Dodaj zdjęcie AI</button></div>`).join("")}`);
  };

  // ---------- Etap 2: Dane podstawowe ----------

  VIEW["dane-podstawowe"] = () => {
    const d = active(), many = d.colors.length > 1;
    const allSplit = d.sizes.length && d.sizes.every((s) => d.split[s]);
    const money = (key, name) => `<div class="field"><label class="label" for="c-${key}">${name}</label><div class="row"><input class="input c-price" id="c-${key}" inputmode="decimal" data-in="money" data-field="${key}" data-key="${key}" value="${esc(d[key])}"><span>zł</span></div>${d.newColorOnly ? '<span class="field-description">Z pierwszego wystawienia, można zmienić</span>' : ""}</div>`;
    const cell = (c, size, shared) => {
      const v = c.stock[size], key = `${c.id}:${size}`;
      const text = F1.isEmpty(v) ? "wpisz liczbę" : Number(v) ? "oferta" : "bez oferty";
      return `<td ${shared ? `rowspan="${d.colors.length}"` : ""} class="${S.cells.includes(key) ? "is-selected" : ""}"><input class="input f1-stock" inputmode="numeric" data-in="stock" data-color="${c.id}" data-size="${size}" data-key="stock:${key}" value="${esc(v)}" aria-label="Stan, rozmiar ${size}, ${shared ? "wszystkie kolory" : c.color}">
        <span class="${F1.isEmpty(v) ? "text-destructive" : "text-muted"}">${text}</span>${shared && many ? `<br><button class="c-link text-muted" tabindex="-1" data-act="splitSize" data-size="${size}" title="Osobne liczby dla kolorów w rozmiarze ${size}">rozdziel</button>` : ""}</td>`;
    };
    const total = (c) => { const pairs = d.sizes.reduce((n, s) => n + (Number(c.stock[s]) || 0), 0); return `${plural(pairs, "para", "pary", "par")}, ${offersText(F1.offersOfColor(c))}`; };
    const zero = d.sizes.length && !F1.hasEmptyStock(d) && F1.countOffers(d) === 0;
    return card(`<h1 class="text-xl font-medium">Dane podstawowe</h1>
      <div class="c-panel row gap-6" style="align-items:flex-start">${money("purchase", "Cena zakupu")}${money("suggested", "Cena sugerowana")}
        <div class="field"><label class="label" for="c-table">Tabela rozmiarów</label>${select(`id="c-table" data-in="table" data-key="table" ${d.newColorOnly ? "disabled" : ""} style="width:14rem"`, Object.keys(TABLES), d.sizeTable)}${d.newColorOnly ? `<span class="field-description">${icon("lock", "icon-sm")} Z modelu</span>` : ""}</div></div>
      ${d.inherited.length ? `<div class="c-notice is-warn">${icon("triangle-alert")} Stany koloru ${esc(d.inherited.join("; "))} są przejęte ze wspólnej tabeli. Sprawdź je. <button class="btn btn-sm" data-act="inheritedOk">Sprawdzone</button><button class="btn btn-sm" data-act="splitAll">Rozdziel na kolory</button></div>` : ""}
      ${d.sizes.length ? `<div class="c-panel stack"><div class="c-bar"><h2 class="font-medium">Dostępność</h2><span class="text-sm text-muted">${many ? "Wspólna liczba dotyczy każdego koloru osobno." : ""} Kliknij nazwę koloru albo rozmiar, żeby wpisać liczbę w wiele pól.</span><span class="grow"></span>
        ${many ? (allSplit ? `<button class="btn btn-sm" data-act="unite" data-size="">Połącz kolory</button>` : `<button class="btn btn-sm" data-act="splitAll">Rozdziel na kolory</button>`) : ""}</div>
        ${S.unite ? uniteView(d) : ""}
        <div class="table-container"><table class="c-stock"><thead><tr><th></th>${d.sizes.map((s) => `<th><button style="text-align:center" tabindex="-1" data-act="pickCells" data-size="${s}">${s}</button>${d.split[s] && !allSplit ? `<button class="c-link text-xs" style="text-align:center;padding:0" tabindex="-1" data-act="unite" data-size="${s}">połącz</button>` : ""}</th>`).join("")}<th></th></tr></thead>
          <tbody>${d.colors.map((c, i) => `<tr><th><button tabindex="-1" data-act="pickCells" data-color="${c.id}"><span class="c-color-name">${thumb(c.shots[0] ?? { color: c.color })}<span style="text-align:left">${esc(colorName(c))}</span></span></button></th>
            ${d.sizes.map((s) => (d.split[s] ? cell(c, s, false) : i === 0 ? cell(c, s, true) : "")).join("")}<td class="is-total text-muted">${total(c)}</td></tr>`).join("")}</tbody></table></div>
        ${S.cells.length ? `<span class="text-sm">Zaznaczono ${plural(S.cells.length, "pole", "pola", "pól")}. Wpisana liczba trafi do wszystkich. <button class="c-link" data-act="clearCells">Odznacz</button></span>` : S.cellUndo ? `<span class="text-sm">Zmieniono ${plural(S.cellUndo.count, "pole", "pola", "pól")}. <button class="c-link" data-act="undoCells">Cofnij</button></span>` : ""}
        ${zero ? `<div class="c-notice is-warn text-sm">${icon("triangle-alert")} Wszystkie rozmiary mają stan 0. Etap można zakończyć, ale modelu nie da się wystawić.</div>`
          : d.colors.filter((c) => !F1.hasEmptyStock({ ...d, colors: [c] }) && !F1.offersOfColor(c)).map((c) => `<div class="c-notice is-warn text-sm">${icon("triangle-alert")} Kolor ${esc(colorName(c))} ma same zera. Wystawi się bez ofert i będzie ukryty w sklepie.</div>`).join("")}</div>`
        : '<p class="text-sm text-muted">Wybierz tabelę rozmiarów, żeby wpisać dostępność.</p>'}`);
  };
  // Pytanie, którą liczbę zostawić, gdy kolory mają różne stany.
  function uniteView(d) {
    const size = S.unite.size;
    const choices = size ? [...new Set(d.colors.map((c) => c.stock[size]))].map((v) => ({ id: d.colors.find((c) => c.stock[size] === v).id, text: `${v === "" ? "puste" : v} (${d.colors.filter((c) => c.stock[size] === v).map((c) => c.color).join(", ")})` })) : d.colors.map((c) => ({ id: c.id, text: colorName(c) }));
    return `<div class="c-notice is-warn text-sm">${size ? `Rozmiar ${size} ma różne liczby. Zostaw dla wszystkich:` : "Kolory mają różne stany. Zostaw dla wszystkich stany koloru:"} ${choices.map((x) => `<button class="btn btn-sm" data-act="uniteWith" data-color="${x.id}">${esc(x.text)}</button>`).join("")}<button class="c-link" data-act="uniteCancel">Anuluj</button></div>`;
  }

  // ---------- Etap 3: Parametry ----------

  VIEW.parametry = () => {
    const d = active();
    const row = (p) => {
      const prop = p.prop !== null, key = `param:${p.name}`, value = prop ? p.prop : p.value;
      const control = p.options ? select(`data-in="param" data-name="${p.name}" data-key="${key}" aria-label="${p.name}"`, p.options, value)
        : `<div class="row"><input class="input c-price" inputmode="decimal" data-in="param" data-name="${p.name}" data-key="${key}" value="${esc(value)}" aria-label="${p.name}"><span>${p.unit}</span>${p.question && !p.value ? `<span class="text-sm text-muted">${p.question}</span>` : ""}</div>`;
      return `<div class="c-param ${prop ? "is-prop" : ""}">${prop ? box("mark", S.marked.includes(p.name), `Zaznacz: ${p.name}`, `data-name="${p.name}"`) : "<span></span>"}<span>${p.name}</span>${control}
        <span class="row">${prop ? (p.required ? `<button class="btn btn-sm" data-act="acceptParam" data-name="${p.name}" data-key="accept:${p.name}">${icon("check")} Akceptuj</button>` : `<span class="badge badge-outline">${icon("sparkles")} ${p.fixed ? "Poprawione" : "Propozycja"}</span>`) : p.value ? icon("check", "text-success") : ""}</span></div>`;
    };
    const required = d.params.filter((p) => p.required).sort((a, b) => (a.ai === null ? 0 : 1) - (b.ai === null ? 0 : 1));
    const optional = d.params.filter((p) => !p.required), markedOptional = optional.filter((p) => p.prop !== null && S.marked.includes(p.name));
    const canMark = optional.filter((p) => p.prop !== null);
    return card(`<div class="c-bar"><h1 class="text-xl font-medium">Parametry</h1>${aiBar(d, 2, "Uzupełnij z AI")}<span class="grow"></span><span class="text-sm text-muted">${icon("lock", "icon-sm")} ${esc(d.brand)}, kod ${esc(d.code)}, kolory: ${esc(d.colors.map((c) => c.color).join(", "))}</span></div>
      <div class="c-split"><div class="stack">
        <div class="c-panel"><div class="row between"><h2 class="font-medium">Wymagane</h2><span class="text-sm text-muted">Każdą propozycję sprawdź osobno. Enter akceptuje i przechodzi do następnej.</span></div>${required.map(row).join("")}</div>
        <div class="c-panel"><div class="row between"><h2 class="font-medium">Opcjonalne</h2>${canMark.length ? `<div class="c-bar">${markedOptional.length < canMark.length ? `<button class="c-link text-sm" data-act="markOptional">Zaznacz wszystkie</button>` : ""}<button class="btn btn-sm" data-act="acceptMarked" ${markedOptional.length ? "" : "disabled"}>${icon("check")} Akceptuj zaznaczone (${markedOptional.length})</button></div>` : ""}</div>${optional.map(row).join("")}</div>
        ${d.params.some((p) => p.prop !== null) ? promptView(2, S.marked.length, "np. to jest skóra ekologiczna") : ""}</div>
        <div class="c-panel c-side stack gap-2"><div class="f1-tile">${photo({ ...(d.colors[S.previewColor] ?? d.colors[0]).shots[0], cut: true })}</div><div class="grid-3" style="gap:.5rem">${(d.colors[S.previewColor] ?? d.colors[0]).shots.slice(1, 7).map((s) => `<div class="f1-tile">${photo({ ...s, cut: true })}</div>`).join("")}</div>
          ${d.colors.length > 1 ? `<div class="toggle-group wrap">${d.colors.map((c, i) => `<button class="toggle toggle-sm" data-act="previewColor" data-i="${i}" data-state="${S.previewColor === i ? "on" : "off"}">${c.color}</button>`).join("")}</div>` : ""}</div></div>`);
  };

  // ---------- Etap 4: Tytuł ----------

  // Wspólny wzór zaznaczonych kolorów albo null, gdy tytuły się różnią.
  function editorText(d) {
    const chosen = d.colors.filter((c) => S.titles.includes(c.id));
    if (chosen.length === 1) return chosen[0].title;
    const templates = [...new Set(chosen.map((c) => toTemplate(c.title, c.color)))];
    return templates.length === 1 ? (S.titleText ?? templates[0]) : null;
  }
  const markColor = (title, color) => { const word = inTitle(color), at = title.toLowerCase().indexOf(word); return at < 0 ? esc(title) : `${esc(title.slice(0, at))}<mark>${esc(title.slice(at, at + word.length))}</mark>${esc(title.slice(at + word.length))}`; };
  VIEW.tytul = () => {
    const d = active(), chosen = d.colors.filter((c) => S.titles.includes(c.id)), one = chosen.length === 1, text = editorText(d);
    const longest = Math.max(...chosen.map((c) => c.title.length), 0);
    const filled = chosen.filter((c) => c.title), noColor = text && !one && !text.includes(TOKEN);
    const who = one ? colorName(chosen[0]) : chosen.length === d.colors.length ? "wszystkie kolory" : chosen.map((c) => c.color).join(", ");
    return card(`<h1 class="text-xl font-medium">Tytuł</h1>
      <div class="c-panel stack"><div class="c-bar"><h2 class="font-medium">Piszesz dla: ${esc(who)}</h2><span class="grow"></span>${aiBar(d, 3, "Zaproponuj tytuły")}</div>
        ${text === null ? `<div class="stack gap-2"><span class="text-sm">Zaznaczone kolory mają różne tytuły. Wybierz, który ma być wspólnym wzorem, albo zaznacz jeden kolor.</span>${filled.filter((c, i) => filled.findIndex((x) => toTemplate(x.title, x.color) === toTemplate(c.title, c.color)) === i).map((c) => `<div class="c-proposal"><span class="grow">${esc(toTemplate(c.title, c.color))}</span><button class="btn btn-sm" data-act="useTemplate" data-id="${c.id}">Użyj dla zaznaczonych</button></div>`).join("")}</div>`
        : `<div class="stack gap-2"><input class="input c-title-input" data-in="title" data-key="title" value="${esc(text)}" placeholder="${one ? "Wpisz tytuł" : `Wpisz tytuł, w miejscu koloru wstaw ${TOKEN}`}" aria-label="Tytuł: ${esc(who)}" aria-invalid="${longest > F1.TITLE_MAX}">
          <div class="c-bar text-sm"><span class="${longest > F1.TITLE_MAX ? "text-destructive" : "text-muted"}">${one ? "" : "Najdłuższy: "}${longest} / ${F1.TITLE_MAX}</span>
            ${noColor ? `<span class="text-destructive">Tytuły kolorów będą takie same.</span><button class="btn btn-sm" data-act="insertToken">Wstaw ${TOKEN}</button>` : one ? "" : `<span class="text-muted">${TOKEN} zamieni się na nazwę koloru w każdym tytule</span>`}
            <span class="grow"></span>${one && d.colors.length > 1 ? `<button class="btn btn-sm" data-act="copyTitle" ${chosen[0].title ? "" : "disabled"}>Kopiuj do pozostałych kolorów (${d.colors.length - 1})</button>` : ""}</div></div>`}
        ${d.titleProps.length && text !== null ? `<div class="stack gap-1">${d.titleProps.map((t, i) => `<div class="c-proposal">${icon("sparkles")}<span class="grow">${esc(one ? fillTitle(t, chosen[0].color) : t)}</span><span class="text-xs text-muted">${fillTitle(t, (chosen[0] ?? d.colors[0]).color).length}</span><button class="btn btn-sm" data-act="useTitle" data-i="${i}">Wybierz</button></div>`).join("")}
          <div class="c-bar" style="padding-top:.25rem"><input class="input" style="max-width:24rem;height:2rem;font-size:.875rem" data-in="prompt" data-stage="3" data-key="prompt:3" value="${esc(S.prompt[3])}" placeholder="np. dodaj, że są lekkie" aria-label="Polecenie dla AI"><button class="btn btn-sm" data-act="correct" ${S.prompt[3]?.trim() ? "" : "disabled"}>${icon("wand-sparkles")} Popraw propozycje</button></div></div>` : ""}</div>
      <div class="c-panel stack gap-1"><div class="row between"><h2 class="font-medium">Tytuły kolorów</h2>${d.colors.length > 1 && chosen.length < d.colors.length ? `<button class="c-link text-sm" data-act="allTitles">Zaznacz wszystkie</button>` : ""}</div>
        ${d.colors.map((c) => `<div class="c-title-row" role="option" tabindex="0" data-act="pickTitle" data-id="${c.id}" data-key="title-row:${c.id}" aria-selected="${S.titles.includes(c.id)}">${box("toggleTitle", S.titles.includes(c.id), `Zaznacz ${c.color}`, `data-id="${c.id}"`)}${thumb(c.shots[0])}<span class="text-sm">${esc(colorName(c))}</span>
          <span>${c.title ? markColor(c.title, c.color) : '<span class="text-muted">Brak tytułu</span>'} ${c.title && !isRegular(c.color) ? '<span class="badge badge-outline">Sprawdź odmianę koloru</span>' : ""}</span><span class="text-sm ${c.title.length > F1.TITLE_MAX ? "text-destructive" : "text-muted"}">${c.title.length} / ${F1.TITLE_MAX}</span></div>`).join("")}</div>`);
  };

  // ---------- Etap 5: Opis ----------

  const insole = (size) => ((Number(size) * 2 - 2) / 3).toFixed(1).replace(".", ",");
  VIEW.opis = () => {
    const d = active(), color = d.colors[S.previewColor] ?? d.colors[0], size = d.sizes[S.previewSize] ?? "38";
    const show = (text) => esc(text).replace("{kolor}", `<b>${inText(color.color)}</b>`).replace("{rozmiar}", `<b>${size}</b>`).replace("{długość wkładki}", `<b>${insole(size)} cm</b>`);
    const pending = pendingCount(d, 4), marked = S.marked.length;
    return card(`<div class="c-bar"><h1 class="text-xl font-medium">Opis</h1>${aiBar(d, 4, "Generuj opis")}<span class="grow"></span><span class="text-sm text-muted">Podgląd dla:</span>
        ${select('data-in="previewColor" style="width:9rem;height:2rem" aria-label="Kolor w podglądzie"', d.colors.map((c) => c.color), color.color)}${d.sizes.length ? select('data-in="previewSize" style="width:6rem;height:2rem" aria-label="Rozmiar w podglądzie"', d.sizes, size) : ""}</div>
      <div class="c-split"><div class="c-panel c-doc">${d.desc.map((s, i) => {
        const text = s.prop ?? s.text;
        return `<div class="c-section ${s.prop !== null ? "is-prop" : ""}">${text ? box("mark", S.marked.includes(s.name), `Zaznacz sekcję ${s.name}`, `data-name="${s.name}"`) : "<span></span>"}<div class="stack gap-1"><strong>${s.name}</strong>
          ${S.editing === s.name ? `<textarea class="textarea" data-in="section" data-i="${i}" data-key="section:${i}">${esc(text)}</textarea><span class="text-xs text-muted">Nazwy w klamrach, np. {kolor}, zamienią się na dane oferty.</span>` : text ? `<p>${show(text)}</p>` : `<p class="text-muted">Pusta sekcja</p>`}
          ${s.prop !== null && s.text ? '<span class="text-xs text-muted">Do oferty trafi poprzednia wersja, dopóki nie zaakceptujesz tej.</span>' : ""}</div>
          <div class="row" style="align-items:flex-start">${s.prop !== null ? `<span class="badge badge-outline">${icon("sparkles")} ${s.fixed ? "Poprawione" : "Propozycja"}</span>` : s.text ? icon("check", "text-success") : ""}<button class="btn btn-ghost btn-sm" data-act="editSection" data-name="${s.name}">${S.editing === s.name ? "Koniec" : icon("pencil")}</button></div></div>`;
      }).join("")}
        ${pending ? `<div class="row end" style="padding-top:.75rem"><button class="btn" data-act="acceptDesc" data-key="accept-desc">${icon("check")} Akceptuj ${plural(pending, "sekcję", "sekcje", "sekcji")}</button></div>` : ""}</div>
        <div class="stack c-side"><div class="c-panel stack gap-2"><div class="f1-tile">${photo({ ...color.shots[0], cut: true })}</div><span class="text-sm">${esc(color.title || label(d))}</span></div>
          ${d.desc.some((s) => s.prop ?? s.text) ? `<div class="c-panel stack gap-2"><span class="text-sm">${marked ? `Zaznaczone sekcje: ${marked}` : "Zaznacz sekcje, żeby poprawić je jednym poleceniem"}</span>${promptView(4, marked, "np. krócej")}</div>` : ""}</div></div>`);
  };

  // ---------- Etap 6: Wystawienie ----------

  VIEW.wystawienie = () => {
    const d = active(), gaps = missing(d, LAST), offers = F1.countOffers(d), skipped = F1.skippedSizes(d);
    const zeros = d.colors.filter((c) => d.sizes.length && !F1.hasEmptyStock({ ...d, colors: [c] }) && !F1.offersOfColor(c));
    const bySize = {};
    skipped.forEach((x) => (bySize[x.color] ??= []).push(x.size));
    const price = (key) => `<div class="row"><input class="input c-price" inputmode="decimal" data-in="price" data-channel="${key}" data-key="price:${key}" value="${esc(d.prices[key])}" aria-label="Cena: ${F1.channels[key]}"><span>zł</span></div>
      ${d.newColorOnly ? '<span class="text-xs text-muted">z pierwszego wystawienia</span>' : key === "POS" && !d.posEdited ? '<span class="text-xs text-muted">z ceny sugerowanej</span>' : ""}${Number(d.prices[key]) && Number(d.prices[key]) < Number(d.purchase) ? '<span class="text-xs text-destructive">niższa od ceny zakupu</span>' : ""}`;
    const term = (key, name, options) => `<div class="field"><span class="label">${name}</span>${select(`data-in="term" data-name="${key}" aria-label="${name}"`, options, d.terms[key])}</div>`;
    const shopColors = d.colors.length - zeros.length;
    const foot = `<div class="c-foot"><span class="text-sm" data-save>${saveText()}</span><div class="grow"></div>${d.lock ? "Tylko podgląd" : `<div class="c-primary"><button class="btn btn-important" data-act="publish" ${gaps.length || S.saveError === d.id ? "disabled" : ""}>${icon("send")} Wystaw ${esc(label(d))}: ${offersText(offers)}</button><span class="text-xs text-muted">Allegro, sklep, Merchant Center i sklep stacjonarny naraz</span></div>`}</div>`;
    return card(`<h1 class="text-xl font-medium">Wystawienie</h1>
      ${gaps.length ? `<div class="c-notice is-warn">${icon("triangle-alert")} Brakuje: <span class="c-missing">${missingView(gaps)}</span></div>` : ""}
      <div class="c-panel stack gap-2"><h2 class="font-medium">Co powstanie</h2><div class="table-container"><table class="table"><thead><tr><th>Kanał</th><th>Cena</th><th>Powstanie</th><th>Bez oferty</th></tr></thead><tbody>
        <tr><td>Allegro</td><td>${price("AL1")}</td><td>${offersText(offers)}</td><td style="white-space:normal">${Object.entries(bySize).map(([c, sizes]) => `${c}: ${sizes.join(", ")}`).join("<br>") || "brak pominiętych"}</td></tr>
        <tr><td>Sklep</td><td>${price("DTC")}</td><td>${plural(shopColors, "kolor", "kolory", "kolorów")} na liście</td><td style="white-space:normal">${zeros.length ? `ukryty: ${zeros.map((c) => c.color).join(", ")}` : ""}${zeros.length && skipped.length ? "<br>" : ""}${skipped.length ? "rozmiary ze stanem 0 widoczne, nieaktywne" : ""}</td></tr>
        <tr><td>Merchant Center</td><td class="text-muted">cena sklepu</td><td>${plural(d.colors.length * d.sizes.length, "wpis", "wpisy", "wpisów")}</td><td>${skipped.length ? `${skipped.length} jako niedostępne` : ""}</td></tr>
        <tr><td>Sklep stacjonarny</td><td>${price("POS")}</td><td>${plural(d.colors.length, "kolor", "kolory", "kolorów")}</td><td></td></tr></tbody></table></div></div>
      <div class="c-panel stack gap-2"><div class="row between"><h2 class="font-medium">Warunki</h2><span class="text-sm text-muted">Takie jak w ostatnio wystawionym modelu</span></div>
        <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1rem">${term("shipping", "Dostawa", F1.terms.shipping)}${term("returns", "Zwroty", F1.terms.returns)}${term("implied", "Reklamacje", F1.terms.implied)}${term("warranty", "Gwarancja", F1.terms.warranty)}</div></div>
      <div class="c-panel stack"><div class="c-bar"><h2 class="font-medium">Kolory</h2><span class="text-sm text-muted">${d.colors.length > 1 ? "Kolor, który wstrzymuje resztę, można odłożyć do osobnej wersji roboczej." : ""}</span><span class="grow"></span>
        ${d.colors.length > 1 ? `<button class="btn btn-sm" data-act="defer" ${S.held.length && S.held.length < d.colors.length ? "" : "disabled"}>Odłóż zaznaczone (${S.held.length})</button>` : ""}</div>
        ${S.held.length && S.held.length === d.colors.length ? '<span class="field-error">Co najmniej jeden kolor musi zostać.</span>' : ""}
        <div class="c-cards">${d.colors.map((c) => `<label class="c-offer"><div class="row">${d.colors.length > 1 ? box("hold", S.held.includes(c.id), `Odłóż ${c.color}`, `data-id="${c.id}"`) : ""}${thumb(c.shots[0])}<div><strong>${esc(colorName(c))}</strong><br><span class="text-xs text-muted">${offersText(F1.offersOfColor(c))}, ${photosText(c.shots.length)}</span></div></div>
          <span class="text-sm">${esc(c.title || "Brak tytułu")}</span><span class="c-sizes">${d.sizes.map((s) => `<span class="c-size ${Number(c.stock[s]) ? "" : "is-skip"}">${s}${c.stock[s] === "" ? " ?" : Number(c.stock[s]) ? ` <span class="text-muted">×${c.stock[s]}</span>` : " bez oferty"}</span>`).join("")}</span>
          ${zeros.includes(c) ? `<span class="text-sm text-brand">${icon("triangle-alert", "icon-sm")} Same zera: bez ofert, ukryty w sklepie</span>` : ""}</label>`).join("")}</div></div>`, foot);
  };

  // ---------- Wynik ----------

  VIEW.wynik = () => {
    if (S.success) {
      const next = draft(S.success.next);
      return `<div class="c-scenes">${sceneBox("Stan", "wynik", SCENES.wynik.names, "Sukces")}</div>${strip()}
        <div class="c-panel stack" style="align-items:flex-start"><div class="row">${icon("check-check", "icon-xl text-success")}<h1 class="text-xl font-medium">${esc(label(S.success))} wystawiony</h1></div>
        <p>${offersText(S.success.count)} na Allegro, kolory: ${esc(S.success.colors.map((c) => c.color).join(", "))}. Sklep i Merchant Center są zaktualizowane. Karta modelu jest zamknięta.</p>
        <div class="row">${next ? `<button class="btn btn-important" data-act="openDraft" data-id="${next.id}">Następny model: ${esc(label(next))}</button>` : `<button class="btn btn-important" data-act="toList">Wróć do listy</button>`}<button class="btn" data-act="offers">Zobacz oferty</button></div></div>`;
    }
    const d = active();
    if (!d?.pub) return card("<p>Ten model nie był jeszcze wystawiany.</p>", "");
    const offers = d.pub.offers, real = offers.filter((o) => o.status !== "skip"), ok = real.filter((o) => o.status === "ok").length, errors = errorsOf(d), busy = real.some((o) => o.status === "wait");
    const next = S.open.map(draft).find((x) => x && x !== d && available(x) && !x.waitsFor);
    const causes = [...new Set(errors.map((o) => o.message))].map((message) => ({ message, list: errors.filter((o) => o.message === message), field: message.includes("Długość wkładki") }));
    const mark = { ok: icon("check", "icon-sm text-success"), wait: icon(busy ? "clock" : "loader-circle", "icon-sm"), err: icon("x", "icon-sm text-destructive"), skip: "" };
    return card(`<div class="c-panel stack"><div class="c-bar"><h1 class="text-xl font-medium">${busy ? `Wystawianie: ${ok} z ${real.length}` : `Wystawiono ${ok} z ${offersText(real.length)}`}</h1>
        <span class="text-sm text-muted">${busy ? "Działa w tle, możesz przejść do innego modelu." : "Udane oferty są aktywne. Ponowienie ich nie powiela."}</span><span class="grow"></span>
        <button class="btn" data-act="toList">Wróć do listy</button>${next ? `<button class="btn btn-important" data-act="openDraft" data-id="${next.id}">Następny model: ${esc(label(next))}</button>` : ""}</div>
        <div class="c-progress"><i style="width:${(ok / real.length) * 100}%"></i></div>
        ${d.colors.map((c) => `<div class="row wrap">${thumb(c.shots[0])}<span style="width:9rem">${esc(colorName(c))}</span>${offers.filter((o) => o.color === c).map((o) => `<span class="c-size ${{ ok: "is-ok", err: "is-err", skip: "is-skip", wait: "" }[o.status]}">${mark[o.status]}${o.size}${{ ok: "", wait: " czeka", err: " błąd", skip: " pominięty, stan 0" }[o.status]}</span>`).join("")}</div>`).join("")}
        <span class="text-sm text-muted">Sklep: ${ok ? "gotowe" : "czeka"}. Merchant Center: ${busy ? "czeka" : "gotowe"}. Sklep stacjonarny: ${ok ? "gotowe" : "czeka"}.</span></div>
      ${causes.length ? `<div class="c-panel stack"><div class="row between"><h2 class="font-medium">Do poprawy: ${offersText(errors.length)}</h2>${causes.length > 1 ? `<button class="btn btn-sm" data-act="retryAll" ${causes.some((x) => x.field) && !d.pub.fix ? "disabled" : ""}>${icon("refresh-cw")} Ponów wszystkie (${errors.length})</button>` : ""}</div>
        ${causes.map((x, i) => `<div class="c-notice is-error"><span class="grow">${esc(x.message)}<br><span class="text-muted">${offersText(x.list.length)}: ${x.list.map((o) => `${o.color.color} ${o.size}`).join(", ")}</span></span>
          ${x.field ? `<label class="row text-sm">Długość wkładki, rozmiar ${x.list[0].size}<input class="input c-price" style="width:5rem" inputmode="decimal" data-in="fix" data-key="fix" value="${esc(d.pub.fix)}" placeholder="26,0"> cm</label>` : ""}
          <button class="btn btn-sm" data-act="retryCause" data-i="${i}" ${x.field && !d.pub.fix ? "disabled" : ""}>${icon("refresh-cw")} ${x.field ? "Popraw i ponów" : "Ponów"}</button></div>`).join("")}
        <span class="text-sm text-muted">Pozostałych danych nie można teraz zmienić, żeby oferty jednego modelu się nie różniły.</span></div>` : ""}`, "");
  };

  // ---------- Okna ----------

  function dialogView() {
    const x = S.dialog, imp = currentImport();
    if (!x) return "";
    const wrap = (cls, inner) => `<div class="dialog-overlay"><div class="dialog ${cls}" role="dialog" aria-modal="true">${inner}<button class="dialog-close" data-act="closeDialog" aria-label="Zamknij">${icon("x")}</button></div></div>`;
    if (x.type === "approve") {
      const rows = imp.models.map((m, n) => ({ m, gaps: modelGaps(imp, m), name: `${m.brand} ${m.code}`.trim() || `Model ${n + 1}`, hit: match(imp, m) }));
      const loose = imp.groups.filter((g) => !g.modelId);
      const result = (r) => (r.m.decision === "attach" && r.hit?.kind === "draft" ? "dołączy do wersji roboczej" : r.m.decision === "newColor" ? "nowy kolor wystawionego modelu" : "nowa wersja robocza");
      return wrap("c-wide", `<div class="dialog-header"><h2 class="dialog-title">Zatwierdź modele</h2><p class="dialog-description">Sprawdź zdjęcia i kody. Zatwierdzone modele trafią do wystawienia, a tu znikną.</p></div>
        ${rows.map((r) => `<label class="c-title-row" style="grid-template-columns:1.25rem 12rem minmax(0,1fr)">${r.gaps.length ? "<span></span>" : box("pickApprove", x.ids.includes(r.m.id), r.name, `data-id="${r.m.id}"`)}<span class="c-covers">${groupsOf(imp, r.m.id).map((g) => `<span class="f1-thumb">${photo(photoById[g.photos[0]])}</span>`).join("")}</span>
          <span><strong>${esc(r.m.brand)} <span class="c-code">${esc(r.m.code)}</span></strong> ${esc(groupsOf(imp, r.m.id).map(colorName).join("; "))}<br><span class="text-sm text-muted">${r.gaps.length ? `Zostaje w imporcie, brakuje: ${esc(r.gaps.join(", "))}` : result(r)}</span></span></label>`).join("")}
        ${loose.length ? `<p class="text-sm text-muted">Poza modelami: ${plural(loose.length, "grupa zostaje", "grupy zostają", "grup zostaje")} w imporcie.</p>` : ""}
        <div class="dialog-footer"><button class="btn" data-act="closeDialog">Anuluj</button><button class="btn btn-important" data-act="approve" ${x.ids.length ? "" : "disabled"}>Zatwierdź ${modelsText(x.ids.length)}</button></div>`);
    }
    if (x.type === "loupe") {
      const p = photoById[x.ids[x.i]];
      return wrap("c-loupe", `<div class="dialog-header"><h2 class="dialog-title">${p.file}, ${p.time}</h2></div>${photo(p)}<div class="row between"><button class="btn" data-act="loupeMove" data-by="-1" data-key="loupe-prev">${icon("chevron-left")} Poprzednie</button><span class="text-sm text-muted">${x.i + 1} z ${x.ids.length}, strzałki też działają</span><button class="btn" data-act="loupeMove" data-by="1" data-key="loupe-next">Następne ${icon("chevron-right")}</button></div>`);
    }
    const d = active(), shots = d.colors.flatMap((c) => c.shots.map((s) => ({ ...s, colorName: c.color })));
    return wrap("c-wide", `<div class="dialog-header"><h2 class="dialog-title">Poprawione zdjęcia: ${plural(x.files.length + 1, "plik", "pliki", "plików")}</h2><p class="dialog-description">Pliki dopasowujemy po nazwie. Sprawdź dopasowanie.</p></div>
      ${x.files.map((id) => { const s = shots.find((y) => y.id === id); return `<div class="row">${thumb(s)}<span class="text-sm">${s.file}, ${s.colorName}</span><span class="badge">${icon("check")} Dopasowane</span></div>`; }).join("")}
      <div class="row">${icon("image", "icon-xl")}<span class="text-sm">popraw.png</span><select class="select c-select" data-in="replaceOther" aria-label="Które zdjęcie zastąpić"><option value="">Pomiń ten plik</option>${shots.map((s) => `<option value="${s.id}" ${x.other === s.id ? "selected" : ""}>zastąp ${s.file}, ${s.colorName}</option>`).join("")}</select></div>
      <div class="dialog-footer"><button class="btn" data-act="closeDialog">Anuluj</button><button class="btn btn-important" data-act="replaceDo" ${x.files.length || x.other ? "" : "disabled"}>Podmień ${photosText(x.files.length + (x.other ? 1 : 0))}</button></div>`);
  }

  // ---------- Rysowanie ----------

  let pointerDown = false, waiting = false;
  function render() {
    // Podmiana drzewa między wciśnięciem a puszczeniem przycisku zgubiłaby kliknięcie.
    if (pointerDown) { waiting = true; return; }
    if (internal) return; // trwa zmiana ekranu, narysuje go onScreen
    const index = sectionIds.indexOf(S.screen), section = document.querySelectorAll("[data-screen]")[index];
    const el = document.activeElement, key = focusKey ?? el?.dataset?.key, caret = focusKey ? null : el?.selectionStart;
    const jumped = !!focusKey;
    focusKey = null;
    hideZoom();
    if (VIEW[S.screen]) section.innerHTML = VIEW[S.screen]();
    document.getElementById("c-dialog").innerHTML = dialogView();
    if (S.screen === "tytul") document.querySelectorAll(".c-title-row .checkbox").forEach((c) => (c.tabIndex = -1));
    if (key) {
      const target = document.querySelector(`[data-key="${CSS.escape(key)}"]`);
      target?.focus({ preventScroll: document.activeElement === target });
      // Po przejściu do pola liczby nadpisuje się od razu, a tekst dopisuje na końcu.
      if (jumped && target?.matches("input[inputmode]")) target.select();
      else if (jumped && target?.matches("input")) target.setSelectionRange(target.value.length, target.value.length);
      if (caret != null && target?.setSelectionRange) target.setSelectionRange(caret, caret);
    }
  }

  // ---------- Działania ----------

  const imports = (fn) => (data, event, el) => { const imp = currentImport(); fn(imp, data, event, el); markSaving(); };
  const card2 = (fn) => (data, event, el) => { const d = active(); if (d.lock || d.pub) return; fn(d, data, event, el); changed(d); };
  const allShots = (d) => d.colors.flatMap((c) => c.shots);
  let lastPhoto = null;

  const ACT = {
    closeNotice: () => (S.notice = null),
    closeDialog: () => (S.dialog = null),
    back: () => { const b = S.notice.back; S.notice = null; if (draft(b.id)) goStage(draft(b.id), b.stage); },
    retrySave: () => { S.saveError = null; markSaving(); },
    offers: () => go("po-wystawieniu"),
    toList: () => { S.notice = null; go("wystawianie"); },
    showAll: () => (S.showAll = true),

    // Lista i siatka
    startImport,
    openImport: ({ id }) => { S.importId = id; S.scene.import = S.scene.match = null; go("import"); },
    pickDraft: ({ id }) => (S.picked = S.picked.includes(id) ? S.picked.filter((x) => x !== id) : [...S.picked, id]),
    openPicked: () => { openMany(S.picked.map(draft)); S.picked = []; },
    openNew: () => { const list = S.drafts.filter((d) => d.isNew); if (list.length) { S.open = list.map((d) => d.id); S.notice = null; goStage(list[0], 0); } },
    queue: ({ stage }) => { const s = Number(stage); const list = S.drafts.filter((d) => available(d) && !d.waitsFor && (s === LAST ? d.done.every((_, n) => isDone(d, n)) : !isDone(d, s))).sort((a, b) => !!b.isNew - !!a.isNew); S.open = list.map((d) => d.id); goStage(list[0], s, s === 1 ? missing(list[0], 1)[0]?.key : null); },
    openDraft: ({ id }) => { const d = draft(id); goStage(d, d.pub ? LAST : Math.min(...[0, 1, 2, 3, 4].filter((i) => !isDone(d, i)), LAST)); },
    cell: ({ id, stage }) => { S.notice = null; goStage(draft(id), Number(stage)); },
    closeCard: ({ id }) => {
      const at = S.open.indexOf(id);
      S.open = S.open.filter((x) => x !== id);
      if (S.active !== id) return;
      const next = draft(S.open[Math.min(at, S.open.length - 1)]);
      if (next) goStage(next, S.stage); else { S.active = null; go("wystawianie"); }
    },
    finish: (_, event) => { if (event.detail > 1) return; finish(isDone(active(), S.stage) && S.open.length < 2 ? nextInModel(active(), S.stage) : nextInColumn(active(), S.stage)); },
    finishModel: (_, event) => { if (event.detail < 2) finish(nextInModel(active(), S.stage)); },
    skip: (_, event) => { if (event.detail < 2) { const d = active(), next = nextInColumn(d, S.stage); S.notice = null; goStage(next.d, next.stage); } },
    toMissing: ({ target: key, stage }) => { if (stage !== undefined) return goStage(active(), Number(stage), key || null); if (key?.startsWith("title-row:")) S.titles = [key.split(":")[1]]; focusNext(key.startsWith("title-row:") ? "title" : key); },

    // Import
    pickPhoto: (data, event) => {
      const imp = currentImport();
      if (imp.moving) return ACT.dropHere(imp, data.group);
      const ids = imp.sel.kind === "photo" ? imp.sel.ids : [];
      const g = imp.groups.find((x) => x.id === data.group);
      if (event.shiftKey && g.photos.includes(lastPhoto)) {
        const [a, b] = [g.photos.indexOf(lastPhoto), g.photos.indexOf(data.id)].sort((x, y) => x - y);
        imp.sel = { kind: "photo", ids: [...new Set([...ids, ...g.photos.slice(a, b + 1)])] };
      } else imp.sel = { kind: "photo", ids: ids.includes(data.id) ? ids.filter((x) => x !== data.id) : [...ids, data.id] };
      lastPhoto = data.id;
    },
    pickGroup: ({ id }) => {
      const imp = currentImport();
      if (imp.moving) return ACT.dropHere(imp, id);
      const ids = imp.sel.kind === "group" ? imp.sel.ids : [];
      imp.sel = { kind: "group", ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] };
    },
    dropHere: (imp, groupId) => movePhotos(imp, imp.sel.ids, groupId),
    clearSel: () => (currentImport().sel = { kind: "photo", ids: [] }),
    moveMode: () => (currentImport().moving = true),
    cancelMove: () => (currentImport().moving = false),
    extract: imports((imp) => movePhotos(imp, imp.sel.ids, null)),
    reject: imports((imp) => { remember(imp); imp.rejected.push(...imp.sel.ids); imp.groups.forEach((g) => (g.photos = g.photos.filter((id) => !imp.sel.ids.includes(id)))); tidy(imp); }),
    restore: imports((imp) => { const ids = imp.rejected; movePhotos(imp, ids, null); imp.rejected = []; }),
    loupe: () => { const ids = currentImport().sel.ids; openLoupe(ids[0], ids.length > 1 ? ids : null); },
    loupeMove: ({ by }) => { const x = S.dialog; x.i = (x.i + Number(by) + x.ids.length) % x.ids.length; },
    merge: imports((imp) => mergeGroups(imp, imp.sel.ids)),
    join: imports((imp) => joinModel(imp, imp.sel.ids)),
    joinTo: imports((imp, { id }) => joinModel(imp, imp.sel.ids, id)),
    singleModel: imports((imp, { id }) => joinModel(imp, [id])),
    eachModel: imports((imp) => { const ids = imp.sel.ids; remember(imp); const first = ids.map((id) => { const m = tray(); imp.models.push(m); imp.groups.find((g) => g.id === id).modelId = m.id; return m.id; })[0]; tidy(imp); focusNext(`brand:${first}`); }),
    detach: imports((imp, { id }) => { remember(imp); Object.assign(imp.groups.find((g) => g.id === id), { modelId: null }); tidy(imp); }),
    expand: ({ id }) => { const imp = currentImport(); if (imp.moving) return ACT.dropHere(imp, id); imp.expanded = imp.expanded === id ? null : id; },
    undo: imports((imp) => { Object.assign(imp, JSON.parse(imp.history.pop()), { lastKey: null, sel: { kind: "photo", ids: [] } }); }),
    tileSize: ({ n }) => (currentImport().size = Number(n)),
    addPhotos: () => (S.notice = { text: "W prawdziwej aplikacji otworzy się wybór plików. Nowe zdjęcia dojdą do tego samego importu." }),
    decide: imports((imp, { id, decision }) => { remember(imp); imp.models.find((m) => m.id === id).decision = decision; }),
    mergeDoubles: imports((imp, { id }) => mergeGroups(imp, doubles(imp, imp.models.find((m) => m.id === id)).map((g) => g.id))),
    joinTwin: imports((imp, { id, twin }) => joinModel(imp, groupsOf(imp, id).map((g) => g.id), twin)),
    retryUpload: () => (currentImport().failed = []),
    dropFailed: imports((imp) => { remember(imp); imp.groups.forEach((g) => (g.photos = g.photos.filter((id) => !imp.failed.includes(id)))); imp.failed = []; tidy(imp); }),
    closeBadFile: () => (currentImport().badFile = false),
    approveOpen: () => { const imp = currentImport(); S.dialog = { type: "approve", ids: imp.models.filter((m) => !modelGaps(imp, m).length).map((m) => m.id) }; },
    pickApprove: ({ id }) => { const x = S.dialog; x.ids = x.ids.includes(id) ? x.ids.filter((y) => y !== id) : [...x.ids, id]; },
    approve: () => approve(currentImport(), S.dialog.ids),

    // Zdjęcia
    raw: ({ raw }) => (S.raw = !!raw),
    pickShot: ({ id }) => (S.shots = S.shots.includes(id) ? S.shots.filter((x) => x !== id) : [...S.shots, id]),
    shotThumb: card2((d) => d.colors.forEach((c) => { const s = c.shots.find((x) => S.shots.includes(x.id)); if (s) c.shots = [s, ...c.shots.filter((x) => x !== s)]; })),
    shotMove: card2((d, { by }) => d.colors.forEach((c) => {
      const step = Number(by), list = c.shots, run = step < 0 ? list.map((_, i) => i) : list.map((_, i) => list.length - 1 - i);
      for (const i of run) if (S.shots.includes(list[i].id) && list[i + step] && !S.shots.includes(list[i + step].id)) [list[i], list[i + step]] = [list[i + step], list[i]];
    })),
    shotDelete: card2((d) => { d.colors.forEach((c) => (c.shots = c.shots.filter((s) => !S.shots.includes(s.id)))); S.shots = []; }),
    shotRetry: card2((d) => {
      const list = allShots(d).filter((s) => S.shots.includes(s.id));
      list.forEach((s) => Object.assign(s, { status: "work", bad: false }));
      S.shots = [];
      setTimeout(() => { list.forEach((s) => (s.status = "cut")); render(); }, 1500);
    }),
    sameOrder: card2((d, { id }) => {
      const views = d.colors.find((c) => c.id === id).shots.map((s) => s.view);
      const rank = (s) => { const i = views.indexOf(s.view); return i < 0 ? 99 : i; };
      d.colors.filter((c) => c.id !== id).forEach((c) => c.shots.sort((a, b) => rank(a) - rank(b)));
      S.notice = { text: "Pozostałe kolory mają teraz tę samą kolejność ujęć." };
    }),
    addAiShot: card2((d, { id }) => {
      const c = d.colors.find((x) => x.id === id), shot = { id: newId("foto"), file: "zdjęcie AI", view: "para", color: c.shots[0]?.color ?? c.color, status: "aiwork" };
      c.shots.push(shot);
      setTimeout(() => { shot.status = "ai"; render(); }, 1500);
    }),
    aiShot: card2((d, { id, ok }) => d.colors.forEach((c) => { if (ok) c.shots.filter((s) => s.id === id).forEach((s) => (s.status = "cut")); else c.shots = c.shots.filter((s) => s.id !== id); })),
    replaceOpen: () => { const d = active(), bad = allShots(d).filter((s) => S.shots.includes(s.id) || s.bad || s.status === "error"); S.dialog = { type: "replace", files: bad.map((s) => s.id), other: "" }; },
    replaceDo: card2((d) => { const ids = [...S.dialog.files, S.dialog.other]; allShots(d).filter((s) => ids.includes(s.id)).forEach((s) => Object.assign(s, { status: "replaced", bad: false })); S.dialog = null; S.shots = []; }),

    // Dane podstawowe
    splitAll: card2((d) => { d.sizes.forEach((s) => (d.split[s] = true)); d.inherited = []; }),
    splitSize: card2((d, { size }) => { d.split[size] = true; focusNext(`stock:${d.colors[0].id}:${size}`); }),
    unite: card2((d, { size }) => {
      const sizes = size ? [size] : d.sizes;
      if (sizes.every((s) => d.colors.every((c) => c.stock[s] === d.colors[0].stock[s]))) sizes.forEach((s) => delete d.split[s]);
      else S.unite = { size };
    }),
    uniteWith: card2((d, { color }) => { const from = d.colors.find((c) => c.id === color); (S.unite.size ? [S.unite.size] : d.sizes).forEach((s) => { const v = from.stock[s]; d.colors.forEach((c) => (c.stock[s] = v)); delete d.split[s]; }); S.unite = null; }),
    uniteCancel: () => (S.unite = null),
    inheritedOk: card2((d) => (d.inherited = [])),
    pickCells: ({ color, size }, event) => {
      const d = active();
      const keys = size ? (d.split[size] ? d.colors.map((c) => `${c.id}:${size}`) : [`${d.colors[0].id}:${size}`])
        : d.sizes.map((s) => `${d.split[s] ? color : d.colors[0].id}:${s}`);
      S.cells = event.shiftKey || event.ctrlKey ? [...new Set([...S.cells, ...keys])] : keys;
      S.cellUndo = null;
      S.cellBefore = JSON.stringify(d.colors.map((c) => c.stock));
      focusNext(`stock:${keys[0]}`);
      selectText = true;
    },
    clearCells: () => (S.cells = []),
    undoCells: card2((d) => { JSON.parse(S.cellUndo.before).forEach((stock, i) => (d.colors[i].stock = stock)); S.cellUndo = null; }),

    // AI
    generate: () => generate(active(), S.stage),
    mark: ({ name }) => (S.marked = S.marked.includes(name) ? S.marked.filter((x) => x !== name) : [...S.marked, name]),
    markOptional: () => (S.marked = [...new Set([...S.marked, ...active().params.filter((p) => !p.required && p.prop !== null).map((p) => p.name)])]),
    acceptParam: card2((d, { name }) => {
      const p = d.params.find((x) => x.name === name);
      Object.assign(p, { value: p.prop, prop: null });
      S.marked = S.marked.filter((x) => x !== name);
      const next = d.params.find((x) => x.required && x.prop !== null) ?? d.params.find((x) => x.required && !x.value);
      if (next) focusNext(next.prop !== null ? `accept:${next.name}` : `param:${next.name}`);
      if (!pendingCount(d, 2)) d.ai[2] = "accepted";
    }),
    acceptMarked: card2((d) => { d.params.filter((p) => !p.required && p.prop !== null && S.marked.includes(p.name)).forEach((p) => Object.assign(p, { value: p.prop, prop: null })); S.marked = []; if (!pendingCount(d, 2)) d.ai[2] = "accepted"; }),
    correct: () => {
      const d = active(), stage = S.stage, names = [...S.marked], prompt = S.prompt[stage];
      d.ai[stage] = "work";
      S.prompt = {};
      setTimeout(() => {
        d.ai[stage] = "proposal";
        if (stage === 2) d.params.filter((p) => names.includes(p.name) && p.options).forEach((p) => Object.assign(p, { prop: p.options.find((o) => prompt.toLowerCase().includes(o)) ?? p.options[(p.options.indexOf(p.prop) + 1) % p.options.length], fixed: true }));
        if (stage === 3) d.titleProps = d.titleProps.map((t) => (t.includes("lekkie") ? t : `${t} lekkie`));
        if (stage === 4) d.desc.filter((s) => names.includes(s.name)).forEach((s) => Object.assign(s, { prop: `${(s.prop ?? s.text).split(". ")[0].replace(/\.$/, "")}.`, fixed: true }));
        render();
      }, 1100);
    },

    // Tytuł
    pickTitle: ({ id }) => { S.titles = [id]; S.titleText = null; focusNext("title"); },
    toggleTitle: ({ id }) => { const next = S.titles.includes(id) ? S.titles.filter((x) => x !== id) : [...S.titles, id]; if (next.length) S.titles = next; S.titleText = null; },
    allTitles: () => { S.titles = active().colors.map((c) => c.id); S.titleText = null; },
    useTitle: card2((d, { i }) => { writeTitle(d, d.titleProps[Number(i)]); d.titleProps = []; d.ai[3] = "accepted"; }),
    useTemplate: card2((d, { id }) => { const c = d.colors.find((x) => x.id === id); writeTitle(d, toTemplate(c.title, c.color)); }),
    insertToken: card2((d) => writeTitle(d, `${editorText(d)} ${TOKEN}`)),
    copyTitle: card2((d) => {
      const from = d.colors.find((c) => c.id === S.titles[0]), template = toTemplate(from.title, from.color), before = d.colors.map((c) => c.title);
      d.colors.forEach((c) => { if (c !== from) c.title = template.includes(TOKEN) ? fillTitle(template, c.color) : template; });
      S.titleUndo = { id: d.id, before };
      S.notice = { text: template.includes(TOKEN) ? "Tytuł skopiowany, nazwy kolorów podmienione." : "Tytuł skopiowany bez zmian, bo nie ma w nim nazwy koloru. Sprawdź tytuły.", warn: !template.includes(TOKEN), act: "undoTitles", actLabel: "Cofnij kopiowanie" };
    }),
    undoTitles: () => { const d = draft(S.titleUndo.id); d.colors.forEach((c, i) => (c.title = S.titleUndo.before[i] ?? c.title)); S.notice = null; changed(d); },

    // Opis
    editSection: ({ name }) => { S.editing = S.editing === name ? null : name; if (S.editing) focusNext(`section:${active().desc.findIndex((s) => s.name === name)}`); },
    acceptDesc: card2((d) => { d.desc.filter((s) => s.prop !== null).forEach((s) => Object.assign(s, { text: s.prop, prop: null, fixed: false })); d.ai[4] = "accepted"; S.marked = []; S.editing = null; }),
    previewColor: ({ i }) => (S.previewColor = Number(i)),

    // Wystawienie i wynik
    hold: ({ id }) => (S.held = S.held.includes(id) ? S.held.filter((x) => x !== id) : [...S.held, id]),
    defer: card2((d) => {
      const moved = d.colors.filter((c) => S.held.includes(c.id));
      const made = moved.map((c) => Object.assign({ ...d, id: newId("wersja") }, { colors: [c], split: {}, ai: {}, newColorOnly: true, fromModel: [2, 4], waitsFor: d.id, isNew: false, inherited: [], posEdited: true, done: [...d.done], prices: { ...d.prices }, terms: { ...d.terms } }));
      S.drafts.push(...made);
      d.colors = d.colors.filter((c) => !moved.includes(c));
      S.held = [];
      S.deferred = { from: d.id, ids: made.map((m) => m.id) };
      S.notice = { text: `Odłożono: ${moved.map((c) => c.color).join(", ")}. Osobna wersja robocza czeka na wystawienie modelu.`, act: "undoDefer", actLabel: "Cofnij odłożenie" };
    }),
    undoDefer: () => { const d = draft(S.deferred.from); if (d && !d.pub) { S.deferred.ids.map(draft).forEach((x) => d.colors.push(...x.colors)); S.drafts = S.drafts.filter((x) => !S.deferred.ids.includes(x.id)); S.open = S.open.filter(draft); } S.notice = null; },
    publish: (_, event) => { const d = active(); if (event.detail < 2 && isReady(d)) publish(d); },
    retryCause: ({ i }) => { const d = active(); const messages = [...new Set(errorsOf(d).map((o) => o.message))]; retry(d, errorsOf(d).filter((o) => o.message === messages[Number(i)])); },
    retryAll: () => retry(active(), errorsOf(active())),

    // Przełączniki makiety
    scene: ({ group: kind, name }) => {
      S.notice = null;
      if (kind === "list") S.listScene = name;
      else if (kind === "save") { S.saveError = name === "Błąd zapisu" ? S.active : null; clearTimeout(saveTimer); S.save = name === "Zapisywanie" ? "saving" : "saved"; }
      else if (kind === "lock") active().lock = name === "Ktoś inny" ? "Anna" : null;
      else if (kind === "import" || kind === "match") importScene(kind, name);
      else { if (!active()) { seedDemo(); shown.add(S.screen); } S.success = null; SCENES[kind].run(active(), name); }
    },
  };
  let selectText = false;

  function openMany(list) {
    S.open = list.map((d) => d.id);
    const stage = Math.min(...list.filter(available).map((d) => [0, 1, 2, 3, 4].find((i) => !isDone(d, i)) ?? LAST), LAST);
    goStage(list.find((d) => available(d) && (stage === LAST || !isDone(d, stage))) ?? list[0], stage);
  }
  function retry(d, offers) {
    offers.forEach((o) => Object.assign(o, { status: "wait", message: null }));
    runOffers(d);
  }
  function writeTitle(d, text) {
    const chosen = d.colors.filter((c) => S.titles.includes(c.id));
    S.titleText = chosen.length > 1 ? text : null;
    chosen.forEach((c) => (c.title = text.includes(TOKEN) ? fillTitle(text, c.color) : text));
  }
  function openLoupe(id, ids = null) {
    const list = ids ?? currentImport().groups.find((g) => g.photos.includes(id))?.photos ?? [id];
    S.dialog = { type: "loupe", ids: list, i: Math.max(list.indexOf(id), 0) };
  }

  // ---------- Pola ----------

  const decimal = (text) => text.replace(",", ".").replace(/[^\d.]/g, "");
  const groupField = (field) => (data, value) => { const imp = currentImport(), g = imp.groups.find((x) => x.id === data.id); remember(imp, `${field}:${g.id}`); g[field] = value; markSaving(); };
  const modelField = (field) => (data, value) => {
    const imp = currentImport(), m = imp.models.find((x) => x.id === data.id);
    remember(imp, `${field}:${m.id}`);
    if (!same(m[field], value)) m.decision = null;
    m[field] = value;
    markSaving();
  };
  const INPUT = {
    brand: modelField("brand"), code: modelField("code"),
    groupColor: groupField("color"), groupExtra: groupField("extra"), groupShade: groupField("shade"),
    addCard: (_, id) => { const d = draft(id); if (d) ACT.cell({ id, stage: S.stage }); },
    money: ({ field }, value) => { const d = active(); d[field] = decimal(value); if (field === "suggested" && !d.posEdited) d.prices.POS = d.suggested; changed(d); },
    table: (_, value) => { const d = active(); setTable(d, value); d.split = {}; changed(d); },
    stock: ({ color, size }, value) => {
      const d = active(), v = value.replace(/\D/g, ""), key = `${color}:${size}`;
      const keys = S.cells.includes(key) ? S.cells : [key];
      if (!S.cells.includes(key)) S.cells = [];
      keys.forEach((k) => { const [id, s] = k.split(":"); d.colors.forEach((c) => { if (!d.split[s] || c.id === id) c.stock[s] = v; }); });
      S.cellUndo = keys.length > 1 ? { count: keys.length, before: S.cellBefore } : null;
      changed(d);
    },
    param: ({ name }, value) => { const d = active(), p = d.params.find((x) => x.name === name); Object.assign(p, { value: p.options ? value : value.replace(/[^\d.,]/g, ""), prop: null }); changed(d); },
    prompt: ({ stage }, value) => (S.prompt[stage] = value),
    title: (_, value) => { const d = active(); writeTitle(d, value); if (S.titles.length === 1) d.colors.find((c) => c.id === S.titles[0]).title = value; changed(d); },
    section: ({ i }, value) => { const d = active(), s = d.desc[Number(i)]; if (s.prop !== null) s.prop = value; else s.text = value; changed(d); },
    previewColor: (_, value) => (S.previewColor = Math.max(active().colors.findIndex((c) => c.color === value), 0)),
    previewSize: (_, value) => (S.previewSize = Math.max(active().sizes.indexOf(value), 0)),
    price: ({ channel }, value) => { const d = active(); d.prices[channel] = decimal(value); if (channel === "POS") d.posEdited = true; changed(d); },
    term: ({ name }, value) => { const d = active(); d.terms[name] = value || d.terms[name]; changed(d); },
    fix: (_, value) => (active().pub.fix = value.replace(/[^\d.,]/g, "")),
    replaceOther: (_, value) => (S.dialog.other = value),
  };

  document.addEventListener("click", (event) => {
    if (suppressClick) { suppressClick = false; event.preventDefault(); return; }
    if (event.target.classList?.contains("dialog-overlay")) { S.dialog = null; return render(); }
    const el = event.target.closest("[data-act]");
    if (!el || el.disabled || !ACT[el.dataset.act]) return;
    ACT[el.dataset.act](el.dataset, event, el);
    render();
    if (selectText) { document.activeElement?.select?.(); selectText = false; }
  });
  document.addEventListener("input", (event) => {
    const el = event.target.closest("[data-in]");
    if (!el) return;
    INPUT[el.dataset.in](el.dataset, el.value);
    render();
  });

  document.addEventListener("keydown", (event) => {
    const el = document.activeElement, typing = el?.matches("input:not([type=checkbox]), select, textarea");
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.repeat && S.screen in FIRST_SCENE && S.stage < LAST && active() && available(active())) { event.preventDefault(); ACT.finish({}, { detail: 1 }); return; }
    if (S.dialog) {
      if (event.key === "Escape") { S.dialog = null; render(); }
      if (S.dialog?.type === "loupe" && /^Arrow(Left|Right)$/.test(event.key)) { ACT.loupeMove({ by: event.key === "ArrowLeft" ? -1 : 1 }); render(); }
      if (S.dialog?.type === "loupe" && event.key === " ") { event.preventDefault(); S.dialog = null; render(); }
      return;
    }
    if (event.key === "Escape" && S.screen === "import" && currentImport()) { ACT[currentImport().moving ? "cancelMove" : "clearSel"](); render(); }
    if (typing && el.dataset.in === "stock" && event.key === "Enter") {
      event.preventDefault();
      const all = [...document.querySelectorAll('[data-in="stock"]')], at = S.cells.length > 1 ? -1 : all.indexOf(el);
      S.cells = [];
      if (at < 0) return render();
      all[at + 1]?.focus();
      all[at + 1]?.select();
      return;
    }
    if (typing) return;
    const tile = hovered?.isConnected ? hovered : el?.closest?.(".c-tile");
    if (event.key === " " && S.screen === "import" && tile?.dataset.zoom) { event.preventDefault(); openLoupe(tile.dataset.zoom); render(); }
    if (el?.matches(".c-tile") && /^Arrow/.test(event.key)) {
      event.preventDefault();
      const all = [...el.parentElement.children], step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[event.key];
      all[all.indexOf(el) + step]?.focus();
    }
    if (el?.matches(".c-title-row") && event.key === "Enter") { ACT.pickTitle(el.dataset); render(); }
  });

  // ---------- Powiększenie po najechaniu ----------

  const zoom = document.getElementById("c-zoom");
  let hovered = null, zoomTimer;
  function hideZoom() { clearTimeout(zoomTimer); zoom.hidden = true; }
  document.addEventListener("pointerover", (event) => {
    const tile = event.target.closest("[data-zoom], [data-zoomshot]");
    if (tile === hovered && !zoom.hidden) return;
    hovered = tile;
    hideZoom();
    if (!tile || drag || S.dialog) return;
    zoomTimer = setTimeout(() => {
      if (!tile.isConnected || drag) return;
      const p = tile.dataset.zoom ? photoById[tile.dataset.zoom] : allShots(active() ?? { colors: [] }).find((s) => s.id === tile.dataset.zoomshot);
      if (!p) return;
      const box = tile.getBoundingClientRect(), width = 384, height = 364;
      zoom.innerHTML = `${tile.dataset.zoom ? photo(p) : shotView(p)}<p>${esc(p.file)}${p.time ? `, ${p.time}` : ""}</p>`;
      // Obok karty, żeby nie zasłaniać pozostałych zdjęć tej samej grupy.
      const around = (tile.closest(".c-group, .c-tray") ?? tile).getBoundingClientRect();
      const right = around.right + 8 + width < innerWidth ? around.right + 8 : around.left - width - 8;
      zoom.style.left = `${Math.max(right, 8)}px`;
      zoom.style.top = `${Math.min(Math.max(box.top - 60, 8), innerHeight - height - 60)}px`;
      zoom.hidden = false;
    }, 350);
  });

  // ---------- Przeciąganie (zdarzenia wskaźnika) ----------

  let drag = null, suppressClick = false;
  document.addEventListener("pointerdown", (event) => {
    pointerDown = true;
    suppressClick = false;
    hideZoom();
    const el = event.target.closest("[data-drag]");
    if (event.button || !el || el.closest("[inert]") || currentImport()?.moving) return;
    drag = { type: el.dataset.drag, id: el.dataset.id, x: event.clientX, y: event.clientY, on: false };
  });
  document.addEventListener("pointermove", (event) => {
    if (!drag) return;
    if (!drag.on) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      startDrag();
    }
    drag.ghost.style.left = `${event.clientX}px`;
    drag.ghost.style.top = `${event.clientY}px`;
    drag.px = event.clientX;
    drag.py = event.clientY;
    markTarget();
  });
  // Przewijanie strony, gdy wskaźnik jest przy krawędzi.
  setInterval(() => {
    if (!drag?.on) return;
    const by = drag.py < 90 ? -18 : drag.py > innerHeight - 110 ? 18 : 0;
    if (by) { window.scrollBy(0, by); markTarget(); }
  }, 16);

  function startDrag() {
    const imp = currentImport();
    const chosen = drag.type === "shot" ? S.shots : imp?.sel.kind === drag.type ? imp.sel.ids : [];
    drag.ids = chosen.includes(drag.id) ? [...chosen] : [drag.id];
    const shot = drag.type === "shot" && allShots(active()).find((s) => s.id === drag.id);
    const p = shot || photoById[drag.type === "photo" ? drag.id : imp.groups.find((g) => g.id === drag.id).photos[0]];
    const count = drag.type === "group" ? imp.groups.filter((g) => drag.ids.includes(g.id)).reduce((n, g) => n + g.photos.length, 0) : drag.ids.length;
    drag.ghost = document.createElement("div");
    drag.ghost.className = "c-ghost";
    drag.ghost.innerHTML = `${shot ? shotView(p) : photo(p)}<span class="badge">${photosText(count)}</span>`;
    document.body.append(drag.ghost);
    document.body.classList.add("c-dragging");
    drag.on = true;
  }
  function markTarget() {
    const under = document.elementFromPoint(drag.px, drag.py);
    let target = under?.closest("[data-drop]");
    if (target && (drag.type === "shot") !== (target.dataset.drop === "shot")) target = null;
    if (target && drag.type === "group" && target.dataset.drop === "group" && drag.ids.includes(target.dataset.id)) target = target.parentElement.closest("[data-drop]");
    if (target?.dataset.drop === "model" && drag.type === "photo") target = null;
    if (target !== drag.target) {
      drag.target?.classList.remove("is-over");
      drag.halves?.remove();
      drag.halves = null;
      target?.classList.add("is-over");
      drag.target = target;
      if (drag.type === "group" && target?.dataset.drop === "group") {
        drag.halves = document.createElement("div");
        drag.halves.className = "c-halves";
        drag.halves.innerHTML = "<span>Ten sam kolor</span><span>Ten sam model</span>";
        target.append(drag.halves);
      }
    }
    if (drag.halves) {
      const r = target.getBoundingClientRect();
      drag.half = drag.px < r.left + r.width / 2 ? 0 : 1;
      [...drag.halves.children].forEach((e, i) => e.classList.toggle("is-hit", i === drag.half));
    }
  }
  function endDrag(cancel) {
    const d = drag;
    drag = null;
    if (!d?.on) return;
    d.ghost.remove();
    d.halves?.remove();
    d.target?.classList.remove("is-over");
    document.body.classList.remove("c-dragging");
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 50);
    if (cancel || !d.target) return;
    const imp = currentImport(), { drop, id } = d.target.dataset;
    if (d.type === "shot") moveShots(active(), d.ids, id);
    if (d.type === "photo") {
      const from = imp.groups.find((g) => g.photos.includes(d.id));
      if (drop === "pool" || from.id !== id) movePhotos(imp, d.ids, drop === "group" ? id : null);
    }
    if (d.type === "group") {
      if (drop === "group") (d.half === 0 ? mergeGroups : joinModel)(imp, [id, ...d.ids]);
      if (drop === "model") joinModel(imp, d.ids, id);
      if (drop === "pool" && imp.groups.some((g) => d.ids.includes(g.id) && g.modelId)) { remember(imp); imp.groups.filter((g) => d.ids.includes(g.id)).forEach((g) => (g.modelId = null)); tidy(imp); }
    }
    render();
  }
  // Zdjęcia można przestawiać tylko w obrębie swojego koloru.
  function moveShots(d, ids, beforeId) {
    const c = d.colors.find((x) => x.shots.some((s) => s.id === beforeId));
    const moved = c.shots.filter((s) => ids.includes(s.id));
    if (!moved.length || ids.includes(beforeId)) return;
    const down = c.shots.indexOf(moved[0]) < c.shots.findIndex((s) => s.id === beforeId);
    const rest = c.shots.filter((s) => !moved.includes(s));
    rest.splice(rest.findIndex((s) => s.id === beforeId) + (down ? 1 : 0), 0, ...moved);
    c.shots = rest;
    changed(d);
  }
  function release(cancel) {
    pointerDown = false;
    endDrag(cancel);
    setTimeout(() => { if (waiting && !pointerDown) { waiting = false; render(); } }, 0);
  }
  document.addEventListener("pointerup", () => release(false));
  document.addEventListener("pointercancel", () => release(true));
  document.addEventListener("dragstart", (event) => event.preventDefault());

  // Upuszczenie prawdziwych plików w dowolnym miejscu ekranu „Wystawianie” zaczyna import przykładowej sesji.
  // Na innych ekranach tylko pilnujemy, żeby przeglądarka nie otworzyła upuszczonego pliku.
  const hasFiles = (event) => event.dataTransfer?.types.includes("Files");
  for (const type of ["dragenter", "dragover"]) document.addEventListener(type, (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    // Bez pełnego rysowania, bo podmiana elementu pod wskaźnikiem przerwałaby upuszczanie.
    const area = document.querySelector(".mockup-active [data-files]");
    if (!area || area.classList.contains("is-over")) return;
    area.classList.add("is-over");
    area.querySelector("span").textContent = "Upuść zdjęcia, żeby zacząć import";
  });
  document.addEventListener("dragleave", (event) => { if (hasFiles(event) && !event.relatedTarget) render(); });
  document.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (S.screen === "wystawianie") startImport();
    if (S.screen === "import") { ACT.addPhotos(); render(); }
  });

  // ---------- Stany z przełączników makiety ----------

  function importScene(kind, name) {
    const imp = currentImport();
    S.scene.import = S.scene.match = null;
    S.scene[kind] = name;
    Object.assign(imp, { uploaded: null, cut: 31, failed: [], badFile: false, frozen: true, history: [], rejected: [], expanded: null, sel: { kind: "photo", ids: [] }, moving: false, models: [], groups: initialGroups() });
    if (name === "Wgrywanie") Object.assign(imp, { uploaded: 17, cut: 9 });
    if (name === "Błąd pliku") Object.assign(imp, { failed: ["p20"], badFile: true });
    if (name === "Ułożone z brakami") filledImport(imp, false);
    if (name === "Komplet") Object.assign(imp, { cut: null }), filledImport(imp, true);
    if (kind === "match") {
      const [brand, code, color] = { "Wersja robocza": ["Torven", "tr 90", "brązowy"], "Ten sam kolor w roboczej": ["Torven", "TR-90", "czarny"], Wystawiony: ["Lavora", "15310", "zielony"], "Ten sam kolor wystawiony": ["Lavora", "15310", "czarny"], "Stary produkt": ["Mikado", "K-115", "różowy"] }[name];
      const m = tray({ brand, code });
      imp.models = [m];
      imp.groups = [group(photosOf(color === "czarny" && brand === "Lavora" ? "czarny" : color).slice(0, 6), { modelId: m.id, color })];
    }
  }

  const aiScene = (stage, fill) => ({
    names: ["Brak", "Generowanie", "Propozycja", "Poprawka", "Zaakceptowane", "Błąd", "Limit"],
    run(d, name) {
      S.scene[SLUGS[stage]] = name;
      S.marked = [];
      S.titleText = null;
      d.done[stage] = false;
      fill(d, "Brak");
      d.ai[stage] = { Brak: null, Generowanie: "work", Propozycja: "proposal", Poprawka: "proposal", Zaakceptowane: "accepted", Błąd: "error", Limit: "limit" }[name];
      if (name === "Propozycja" || name === "Poprawka") fill(d, "Propozycja");
      if (name === "Zaakceptowane") fill(d, "Zaakceptowane");
      if (name === "Poprawka") {
        if (stage === 2) { const p = d.params.find((x) => x.name === "Materiał zewnętrzny"); Object.assign(p, { prop: p.options.find((o) => o !== p.prop), fixed: true }); S.marked = [p.name]; S.prompt[2] = "to nie jest skóra naturalna"; }
        if (stage === 3) { d.titleProps = d.titleProps.map((t) => `${t} lekkie`); S.prompt[3] = "dodaj, że są lekkie"; }
        if (stage === 4) { Object.assign(d.desc[0], { prop: `${d.desc[0].prop.split(". ")[0]}.`, fixed: true }); S.marked = [d.desc[0].name]; S.prompt[4] = "krócej"; }
      } else S.prompt = {};
      pickTitles(d);
    },
  });
  const SCENES = {
    zdjecia: { names: ["W trakcie", "Gotowe", "Cofnięte po dołączeniu koloru"], run(d, name) {
      S.scene.zdjecia = name;
      S.shots = [];
      const shots = allShots(d);
      shots.forEach((s) => Object.assign(s, { status: "cut", bad: false, live: false }));
      d.done[0] = name === "Gotowe";
      if (name === "W trakcie") { shots.at(-1).status = shots.at(-2).status = "work"; shots[2].bad = true; shots[4].status = "replaced"; (d.colors[1] ?? d.colors[0]).shots[1].status = "error"; }
      if (name === "Cofnięte po dołączeniu koloru") joinedColor(d);
    } },
    "dane-podstawowe": { names: ["Puste", "Wspólna", "Rozdzielona", "Same zera", "Kolor dołączony"], run(d, name) {
      S.scene["dane-podstawowe"] = name;
      S.cells = []; S.unite = null; S.cellUndo = null;
      d.done[1] = false;
      d.inherited = [];
      fillBasics(d, name === "Kolor dołączony" ? "Wspólna" : name);
      if (name === "Kolor dołączony") { d.done[1] = true; joinedColor(d); }
    } },
    parametry: aiScene(2, fillParams), tytul: aiScene(3, fillTitles), opis: aiScene(4, fillDesc),
    wystawienie: { names: ["Braki", "Gotowe", "Kolor z samymi zerami", "Model z samymi zerami"], run(d, name) {
      S.scene.wystawienie = name;
      S.held = [];
      fillAll(d);
      if (name === "Braki") { d.done[4] = false; d.desc[3].text = ""; d.colors.forEach((c) => (c.stock[d.sizes[4]] = "")); d.done[1] = false; d.prices = { AL1: "", DTC: "", POS: d.suggested }; }
      const zero = name === "Kolor z samymi zerami" ? d.colors.slice(-1) : name === "Model z samymi zerami" ? d.colors : [];
      zero.forEach((c) => d.sizes.forEach((s) => { c.stock[s] = "0"; if (d.colors.length > 1) d.split[s] = true; }));
    } },
    wynik: { names: ["W toku", "Częściowa porażka", "Ponawianie", "Sukces"], run(d, name) {
      S.scene.wynik = name;
      fillAll(d);
      d.pub = { offers: d.colors.flatMap((c) => d.sizes.map((size) => ({ color: c, size, status: Number(c.stock[size]) > 0 ? "ok" : "skip" }))), frozen: true, first: false };
      const real = d.pub.offers.filter((o) => o.status === "ok");
      if (name === "W toku") real.slice(8).forEach((o) => (o.status = "wait"));
      if (name === "Sukces") { d.pub.frozen = false; S.screen = "wynik"; return endPublish(d); }
      if (name === "Częściowa porażka" || name === "Ponawianie") {
        F1.publishErrors.forEach((e, i) => {
          const o = real.find((x) => x.color.color === e.color && x.size === e.size) ?? real[i + 1];
          Object.assign(o, name === "Ponawianie" ? { status: "wait" } : { status: "err", message: e.message });
        });
        if (name === "Częściowa porażka") d.pub.frozen = false;
      }
    } },
  };
  // Dołącza do modelu kolor, którego jeszcze nie ma, żeby pokazać cofnięte „Gotowe”.
  function joinedColor(d) {
    const extra = { color: "granatowy", extra: "", shade: "" };
    const old = d.colors.find((c) => triple(c) === triple(extra) && c.added);
    if (old) d.colors = d.colors.filter((c) => c !== old);
    d.done[0] = d.done[3] = true;
    attachColor(d, { ...extra, shots: makeShots("granatowy", 6) });
    d.colors.at(-1).added = true;
    S.notice = { text: `Do modelu ${label(d)} dołączono kolor granatowy. Zdjęcia i Tytuł trzeba sprawdzić jeszcze raz.`, warn: true };
  }

  // ---------- Start ----------

  startDrafts();
  S.imports = [oldImport()];
  F1.renderAfterPublish(document.querySelector('[data-screen="Po wystawieniu"]'));
})();
