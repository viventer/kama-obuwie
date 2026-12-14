// Wariant B: jedna sprawa naraz, praca na wyjątkach.
// Stan jest w obiekcie S. Każda zmiana: akcja (data-act) albo pole (data-field) zmienia stan i woła render().
// Wejście na ekran z paska makiety ustawia gotowy przykład (scenarios), przejścia w prototypie zachowują stan.
(() => {
  const { icon, photo, STAGES, isEmpty } = F1;
  const STAGE_HASH = ["zdjecia", "dane-podstawowe", "parametry", "tytul", "opis", "wystawienie"];
  const $ = (selector) => document.querySelector(selector);
  const esc = (text) => String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? few : many}`;
  const things = (n) => plural(n, "sprawa", "sprawy", "spraw");
  const left = (n) => `${n === 1 ? "Została" : /^[234]$/.test(String(n)) ? "Zostały" : "Zostało"} ${things(n)}`;
  const photosText = (n) => plural(n, "zdjęcie", "zdjęcia", "zdjęć");
  const offersText = (n) => plural(n, "oferta", "oferty", "ofert");
  const offersAcc = (n) => plural(n, "ofertę", "oferty", "ofert");
  let counter = 0;
  const uid = (prefix) => `${prefix}${++counter}`;
  const thumb = (color, cut = true) => `<div class="f1-thumb">${photo({ color, cut })}</div>`;
  const btn = (act, label, { cls = "", data = "", off = false, id = "", title = "" } = {}) =>
    `<button type="button" class="btn ${cls}" data-act="${act}" ${data} ${id && `id="${id}"`} ${title && `title="${title}" aria-label="${title}"`} ${off ? "disabled" : ""}>${label}</button>`;
  const link = (act, label, data = "") => `<button type="button" class="b-link" data-act="${act}" ${data}>${label}</button>`;
  const alertBox = (kind, iconName, html) => `<div class="b-alert ${kind}">${icon(iconName)}<div class="grow">${html}</div></div>`;
  const select = (id, value, options, { placeholder = "Wybierz", field = id, off = false } = {}) =>
    `<select class="select" id="${id}" data-field="${field}" ${off ? "disabled" : ""}><option value="">${placeholder}</option>${options.map((o) => `<option ${o === value ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;

  // ---------- Dane modeli ----------

  const COLORS = [...Object.keys(F1.HEX), "czerwony", "wielokolorowy"];
  const EXTRA = ["biały", "czarny", "srebrny", "złoty"];
  const SHADES = ["kremowy", "koniakowy", "miętowy", "pudrowy"];
  const TABLES = Object.fromEntries(F1.models.map((m) => [m.sizeTable, m.sizes]));
  const template = (id) => F1.models.find((m) => m.id === id);
  const templateForBrand = (brand) => ({ lavora: "m1", mikado: "m2", torven: "m3" })[brand.toLowerCase()] ?? "m1";
  const INTRO = {
    m1: F1.descriptionSections[0].text,
    m2: "Buty sportowe Mikado w kolorze {kolor} są lekkie i zapinane na rzep, więc dziecko założy je samo.",
    m3: "Półbuty Torven w kolorze {kolor} mają klasyczny fason. Pasują do garnituru i do ciemnych jeansów.",
    m4: "Botki Lavora w kolorze {kolor} są ocieplone i zapinane na suwak.",
  };
  const AI_VALUES = { m2: { Zapięcie: "rzep", Fason: "płaskie", "Materiał zewnętrzny": "skóra ekologiczna" }, m3: { Fason: "płaskie", "Materiał wkładki": "skóra naturalna" }, m4: { Zapięcie: "suwak", Fason: "płaskie", Sezon: "jesień/zima" } };
  const GENDERS = ["damskie", "męskie", "dziewczynki", "chłopcy"];

  function makeColor(color, extra = "", shade = "", count = 6) {
    const views = ["bok", "bok-lewy", "para", "góra", "tył", "podeszwa", "detal"];
    return { id: uid("c"), color, extra, shade, title: "", titleFrom: "", proposals: [], seen: false,
      photos: Array.from({ length: count }, (_, i) => ({ id: uid("f"), view: views[i % 7], status: "cut" })) };
  }

  function makeModel(id, tplId, { brand, code, colors, ...rest } = {}) {
    const tpl = template(tplId);
    const known = { Marka: brand ?? tpl.brand, "Kod producenta": code ?? tpl.code, Kolor: "z wariantu kolorystycznego" };
    const params = [
      { name: "Kategoria", required: true, options: [...new Set(F1.models.map((m) => m.category))], ai: tpl.category },
      { name: "Płeć", required: true, options: GENDERS, multi: true, ai: tpl.gender },
      ...F1.parameters.map((p) => ({ ...p, ai: AI_VALUES[tplId]?.[p.name] ?? p.ai })),
    ].map((p) => ({ ...p, value: p.known ? known[p.name] : p.multi ? [] : "", state: p.known ? "known" : "empty" }));
    return {
      id, tplId, brand: known.Marka, code: known["Kod producenta"],
      colors: colors ?? tpl.colors.map((c) => ({ ...makeColor(c.color, c.extra, c.shade, F1.photos.filter((p) => p.colorId === c.id).length || 6), id: c.id })),
      purchasePrice: "", suggestedPrice: "", sizeTable: "", common: {}, except: {},
      prices: { AL1: "", DTC: "", POS: "" }, posOwn: false,
      terms: { shipping: "Standard 24h", returns: "Zwroty 14 dni", implied: "Reklamacje standard", warranty: "Bez gwarancji" },
      params, desc: F1.descriptionSections.map((s, i) => ({ name: s.name, ai: i ? s.text : INTRO[tplId], text: "", state: "empty" })),
      ai: { params: "none", title: "none", desc: "none" }, done: {}, revoked: {}, stockWarn: [],
      newColorOnly: false, parent: "", waitingFor: "", editing: null, pub: null, ...rest,
    };
  }

  const tplColor = (m, c) => template(m.tplId).colors.find((t) => t.color === c.color);
  const tplTitle = (m, c) => tplColor(m, c)?.title ?? recolor(template(m.tplId).colors[0].title, template(m.tplId).colors[0].color, c.color);

  // Wypełnia etap danymi przykładowymi. Używane przez scenariusze i przycisk „Podstaw dane” w ramce makiety.
  function fill(m, stage) {
    const tpl = template(m.tplId);
    if (stage === 0) m.colors.forEach((c) => { c.seen = true; c.photos.forEach((p) => { if (p.status !== "manual") p.status = "cut"; }); });
    if (stage === 1) {
      Object.assign(m, { purchasePrice: String(tpl.purchasePrice), suggestedPrice: String(tpl.suggestedPrice), sizeTable: tpl.sizeTable });
      m.common = toText(tpl.colors[0].stock);
      m.except = {};
      m.colors.forEach((c) => { const t = tplColor(m, c); if (t && !tpl.sharedStock && t !== tpl.colors[0]) m.except[c.id] = toText(t.stock); });
      if (!m.posOwn) m.prices.POS = m.suggestedPrice;
    }
    if (stage === 2) { m.ai.params = "ready"; m.params.forEach((p) => { if (!p.known) Object.assign(p, { value: p.ai ?? "3", state: "accepted" }); }); }
    if (stage === 3) { m.ai.title = "ready"; m.colors.forEach((c) => Object.assign(c, { title: tplTitle(m, c), titleFrom: "ai" })); }
    if (stage === 4) { m.ai.desc = "ready"; m.desc.forEach((d) => Object.assign(d, { text: d.ai, state: "accepted" })); }
    if (stage === 5) { m.prices.AL1 = String(tpl.prices.AL1); m.prices.DTC = String(tpl.prices.DTC); if (isEmpty(m.prices.POS)) m.prices.POS = String(tpl.prices.POS); }
    return m;
  }
  const toText = (stock) => Object.fromEntries(Object.entries(stock).map(([size, v]) => [size, String(v)]));
  function finish(m, ...stages) { stages.forEach((s) => { fill(m, s); m.done[s] = true; }); return m; }

  // Wersja robocza z samym nowym kolorem: wspólne dane są przejęte i zablokowane.
  function inherit(m, parent) {
    const keep = m.colors;
    [1, 2, 4, 5].forEach((s) => fill(m, s));
    Object.assign(m, { colors: keep, newColorOnly: true, parent, common: {}, except: {}, done: { 2: true, 4: true } });
    return m;
  }

  // Kolor w tytule trzeba odmienić: „białe” na „czarne”. Zwraca null, gdy w tytule nie ma koloru.
  const colorForms = (color) => ["ych", "ymi", "ego", "ym", "y", "a", "e", "ą"].map((end) => color.replace(/y$/, "") + end);
  function recolor(title, from, to) {
    const target = colorForms(to);
    const forms = colorForms(from);
    let found = false;
    const result = title.split(" ").map((word) => {
      const i = forms.indexOf(word.toLowerCase());
      if (i < 0) return word;
      found = true;
      return word[0] === word[0].toUpperCase() ? target[i][0].toUpperCase() + target[i].slice(1) : target[i];
    }).join(" ");
    return found ? result : null;
  }

  // ---------- Stan ----------

  const S = { screen: "", drafts: [], imports: [], imp: null, cur: "", open: [], finished: null, notices: [], fresh: [],
    listState: "Lista", filter: "", jump: null, zoom: null, dialog: null, sel: "", color: 0, dark: false, descOpen: -1, promptFor: "", prompt: "",
    editParam: "", termsOpen: false, save: "saved", lock: "", mock: "", toast: null };
  const M = (id = S.cur) => S.drafts.find((m) => m.id === id) ?? (S.finished?.id === id ? S.finished : undefined);
  const nameOf = (m) => `${m.brand} ${m.code}`;
  const titleOf = (m) => nameOf(m) + (m.newColorOnly ? `, ${m.colors[0].color}` : ""); // sam nowy kolor ma ten sam kod co model
  const stageNow = () => STAGE_HASH.indexOf(S.screen);

  // ---------- Reguły: czego brakuje ----------

  const sizesOf = (m) => TABLES[m.sizeTable] ?? [];
  const stockOf = (m, c, size) => { const own = m.except[c.id]?.[size]; return isEmpty(own) ? m.common[size] ?? "" : own; };
  const sizesWith = (m, c, test) => sizesOf(m).filter((s) => { const v = stockOf(m, c, s); return !isEmpty(v) && test(Number(v)); });
  const offerCount = (m) => m.colors.reduce((sum, c) => sum + sizesWith(m, c, (v) => v > 0).length, 0);
  const badPrice = (value) => !(Number(String(value).replace(",", ".")) > 0);

  function missing(m, stage) {
    const list = [];
    const add = (text, field = "", extra = {}) => list.push({ text, field, ...extra });
    if (m.newColorOnly && (stage === 2 || stage === 4)) return list;
    if (stage === 0) m.colors.forEach((c, i) => {
      const n = (status) => c.photos.filter((p) => p.status === status).length;
      if (!c.photos.length) add(`${c.color}: brak zdjęć`, "", { color: i });
      if (n("error")) add(`${c.color}: błąd obróbki (${n("error")})`, "", { color: i });
      if (n("processing")) add(`${c.color}: trwa wycinanie (${n("processing")})`, "", { color: i });
    });
    if (stage === 1) {
      if (badPrice(m.purchasePrice)) add("cena zakupu", "purchasePrice");
      if (badPrice(m.suggestedPrice)) add("cena sugerowana", "suggestedPrice");
      if (!m.sizeTable) add("tabela rozmiarów", "sizeTable");
      sizesOf(m).forEach((s) => { if (m.colors.some((c) => isEmpty(stockOf(m, c, s)))) add(`stan rozmiaru ${s}`, `stock-all-${s}`); });
    }
    const proposals = (n, field) => { if (n) add(`${plural(n, "propozycja", "propozycje", "propozycji")} AI do sprawdzenia`, field); };
    if (stage === 2) {
      m.params.forEach((p, i) => { if (p.required && !p.known && p.state !== "proposed" && !p.value.length) add(p.name[0].toLowerCase() + p.name.slice(1), `param-${i}`); });
      if (m.params.some((p) => p.required && p.state === "proposed")) proposals(m.params.filter((p) => p.state === "proposed").length, "accept-params");
    }
    if (stage === 3) m.colors.forEach((c, i) => {
      if (!c.title.trim()) add(`tytuł: ${c.color}`, "title", { color: i });
      else if (c.title.length > F1.TITLE_MAX) add(`za długi tytuł: ${c.color}`, "title", { color: i });
    });
    if (stage === 4) {
      m.desc.forEach((d, i) => { if (d.state !== "proposed" && !d.text.trim()) add(`sekcja ${d.name}`, `desc-${i}`); });
      proposals(m.desc.filter((d) => d.state === "proposed").length, "accept-desc");
    }
    if (stage === 5) {
      if (m.waitingFor) add(`najpierw wystaw model ${m.parent}`, "", { go: "parent" });
      for (let i = 0; i < 5; i++) if (!m.done[i]) add(`etap ${STAGES[i]} nie jest gotowy`, "", { stage: i });
      Object.entries(F1.channels).forEach(([key, label]) => { if (badPrice(m.prices[key])) add(`cena: ${label}`, `price-${key}`); });
      if (m.sizeTable && !missing(m, 1).some((x) => x.field.startsWith("stock")) && offerCount(m) === 0) add("wszystkie rozmiary mają stan 0", "", { stage: 1 });
    }
    return list;
  }

  const started = (m, i) => [
    () => m.colors.some((c) => c.seen), () => [m.purchasePrice, m.suggestedPrice, m.sizeTable].some((v) => !isEmpty(v)),
    () => m.params.some((p) => !p.known && p.state !== "empty"), () => m.colors.some((c) => c.title || c.proposals.length),
    () => m.desc.some((d) => d.state !== "empty"), () => !badPrice(m.prices.AL1) || !badPrice(m.prices.DTC),
  ][i]();
  function status(m, i) {
    if (m.pub) return i === 5 ? "publishing" : "done";
    if (m.newColorOnly && (i === 2 || i === 4)) return "inherited";
    if (m.done[i]) return "done";
    if (m.revoked[i]) return "revoked";
    return started(m, i) ? "progress" : "todo";
  }
  const STATUS = { done: ["check", "gotowe"], inherited: ["lock", "przejęte"], revoked: ["undo-2", "cofnięte"], progress: ["pencil", "zaczęte"], todo: ["clock", "do zrobienia"], publishing: ["send", "wystawianie"] };
  const doneCount = (m) => [0, 1, 2, 3, 4].filter((i) => m.done[i] || m.pub).length;
  const short = (list) => list.slice(0, 2).map((x) => x.text).join(", ") + (list.length > 2 ? ` i ${list.length - 2} więcej` : "");
  function stageText(m, i) {
    const state = status(m, i);
    if (state === "publishing") return pubText(m);
    if (state === "revoked") return m.revoked[i];
    if (state === "done" || state === "inherited") return STATUS[state][1];
    const list = missing(m, i);
    const open = [0, 1, 2, 3, 4].filter((n) => !m.done[n]).length;
    if (i === 5 && !m.waitingFor && open) return `najpierw ${open === 1 ? "ostatni etap" : `${open} ${open === 5 ? "etapów" : "etapy"}`}`;
    if (i === 5) return list.length ? `zostało: ${short(list)}` : "można wystawić";
    if (state === "todo") return "do zrobienia";
    return list.length ? `brakuje: ${short(list)}` : "wypełnione, zostało „Gotowe”";
  }

  // Najbliższa sprawa modelu: pierwszy niegotowy etap, którego nikt inny nie edytuje.
  function nextMatter(m) {
    if (m.pub) return { stage: 5, label: "Zobacz wynik", text: pubText(m) };
    const stage = [0, 1, 2, 3, 4, 5].find((i) => !m.done[i] && m.editing?.stage !== i) ?? 5;
    const first = missing(m, stage)[0];
    const label = !started(m, stage) || !first ? (stage === 5 ? "Wystaw" : `Otwórz: ${STAGES[stage]}`)
      : first.field.startsWith("stock") ? `Wpisz ${first.text}` : first.text.includes("błąd obróbki") ? "Popraw zdjęcie" : `Uzupełnij: ${first.text}`;
    return { stage, label, field: started(m, stage) ? first?.field : "", text: stageText(m, stage) };
  }

  // Wyczyszczenie wymaganego pola cofa „Gotowe”. Sama zmiana wartości nie cofa.
  function checkDone(m) {
    for (let i = 0; i < 5; i++) {
      const list = m.done[i] ? missing(m, i) : [];
      if (list.length) { m.done[i] = false; m.revoked[i] = `cofnięte „Gotowe”, brakuje: ${short(list)}`; }
    }
  }

  // ---------- Import ----------

  const photoById = Object.fromEntries(F1.photos.map((p) => [p.id, p]));
  function makeImport(groups, label = "Import z dzisiaj") {
    return { id: uid("imp"), label, groups: groups.map((g) => ({ id: g.id, photoIds: [...g.photoIds], answer: "", model: "", color: "", extra: "", shade: "", checked: false, skipped: false })),
      models: {}, at: 0, view: "group", sel: [], last: -1, uploaded: 48, cut: 48, total: 48, fileError: false, picked: {} };
  }
  const groupNow = () => S.imp.groups[S.imp.at];
  const modelOfGroup = (g) => S.imp.models[g.model];
  const sameColor = (a, b) => a.color === b.color && (a.extra || "") === (b.extra || "") && (a.shade || "") === (b.shade || "");
  // Istniejące modele: lista wspólna oraz wersje robocze z tej sesji makiety.
  function existingFor(model) {
    if (!model?.brand || !model.code) return null;
    const code = F1.normalizeCode(model.code);
    const draft = S.drafts.find((d) => !d.newColorOnly && d.brand.toLowerCase() === model.brand.toLowerCase() && F1.normalizeCode(d.code) === code);
    if (draft) return { kind: "draft", draftId: draft.id, colors: draft.colors };
    const found = F1.findExisting(model.brand, model.code);
    return found && { ...found, colors: found.colors.map((color) => ({ color })) };
  }
  const twinModel = (g) => Object.entries(S.imp.models).find(([id, m]) => id !== g.model && m.code && modelOfGroup(g)?.code
    && m.brand.toLowerCase() === modelOfGroup(g).brand.toLowerCase() && F1.normalizeCode(m.code) === F1.normalizeCode(modelOfGroup(g).code))?.[0];
  const twinColor = (g) => g.color && S.imp.groups.find((o) => o !== g && g.model && o.model === g.model && sameColor(o, g));

  function groupMissing(g) {
    const list = [];
    const m = modelOfGroup(g);
    if (!g.answer || !m) return ["odpowiedź, co to jest"];
    if (!m.brand.trim()) list.push("marka");
    if (!m.code.trim()) list.push("kod producenta");
    if (!g.color) list.push("kolor");
    if (twinModel(g)) list.push("ten sam kod co inny model");
    if (twinColor(g)) list.push("ten sam kolor co inna grupa");
    const found = existingFor(m);
    if (found && found.kind === "published" && g.color && found.colors.some((c) => sameColor(c, g))) list.push("ten kolor jest już wystawiony");
    else if (found && found.kind !== "legacy" && !m.decision) list.push("decyzja o istniejącym modelu");
    return list;
  }
  function cleanImport() {
    const imp = S.imp;
    imp.groups = imp.groups.filter((g) => g.photoIds.length);
    for (const id of Object.keys(imp.models)) if (!imp.groups.some((g) => g.model === id)) delete imp.models[id];
    imp.at = Math.max(0, Math.min(imp.at, imp.groups.length - 1));
    imp.sel = [];
    imp.last = -1;
  }
  function usualCount(g) {
    const counts = S.imp.groups.filter((o) => o !== g).map((o) => o.photoIds.length).sort((a, b) => a - b);
    return counts.length ? counts[Math.floor(counts.length / 2)] : g.photoIds.length;
  }
  function openGroup(i) { Object.assign(S.imp, { at: i, view: "group", sel: [], last: -1, asking: false }); }
  function nextGroup() {
    const { groups, at } = S.imp;
    const order = [...groups.keys()].slice(at + 1).concat([...groups.keys()].slice(0, at + 1));
    const next = order.find((i) => !groups[i].checked && !groups[i].skipped);
    if (next === undefined) Object.assign(S.imp, { view: "overview", sel: [], picked: {} });
    else openGroup(next);
    // Przewija do przyklejonego nagłówka importu, żeby grupa i pytanie mieściły się na ekranie.
    setTimeout(() => window.scrollTo(0, ($(".b-import-top")?.previousElementSibling.getBoundingClientRect().bottom ?? 0) + window.scrollY), 0);
  }
  // Grupy w kolejności importu zebrane w modele (do przeglądu i zatwierdzenia).
  function importModels() {
    const map = new Map();
    S.imp.groups.forEach((g) => { const key = g.model || g.id; map.set(key, [...(map.get(key) ?? []), g]); });
    return [...map].map(([id, groups]) => {
      const lacks = groups.flatMap((g) => (g.checked ? [] : groupMissing(g).length ? groupMissing(g) : ["potwierdzenie grupy"]));
      if (S.imp.fileError && groups.some((g) => g.photoIds.includes("p33"))) lacks.push("plik DSC_4133.JPG nie został wgrany");
      if (groups.some((g) => g.photoIds.some((p) => Number(p.slice(1)) > S.imp.uploaded))) lacks.push("trwa wgrywanie zdjęć");
      return { id, groups, model: S.imp.models[id], lacks: [...new Set(lacks)] };
    });
  }
  const matters = (imp) => imp.groups.filter((g) => !g.checked).length;

  function startImport() {
    if (S.imp && !S.imports.includes(S.imp)) S.imports.push(S.imp);
    S.drafts = S.drafts.filter((m) => !/^m\d$/.test(m.id) && !m.pub); // modele z przykładów powstają z tego samego importu
    S.open = S.open.filter((id) => M(id));
    S.imp = makeImport(F1.initialGroups);
    S.imports.push(S.imp);
    S.imp.groups[0].answer = "new";
    S.imp.groups[0].model = addModel();
    Object.assign(S.imp, { uploaded: 0, cut: 0 });
    tickImport(S.imp);
    go("import");
  }
  const addModel = () => { const id = uid("w"); S.imp.models[id] = { brand: "", code: "", decision: "" }; return id; };
  // Wgrywanie i wycinanie w tle. Zmienia tylko postęp i kafelki, żeby nie przerywać pracy.
  function tickImport(imp) {
    if (imp.uploaded >= imp.total && imp.cut >= imp.total) return;
    imp.uploaded = Math.min(imp.total, imp.uploaded + 2);
    imp.cut = Math.min(imp.uploaded, imp.total, imp.cut + 1);
    if (S.screen === "import" && S.imp === imp) {
      if ($("#imp-progress")) $("#imp-progress").innerHTML = importProgress();
      document.querySelectorAll("[data-photo]").forEach((tile) => tile.classList.toggle("is-busy", Number(tile.dataset.photo.slice(1)) > imp.uploaded));
      if (imp.view === "overview" && imp.uploaded === imp.total) render();
    }
    setTimeout(() => tickImport(imp), 160);
  }

  function approveImport() {
    const ready = importModels().filter((x) => !x.lacks.length && S.imp.picked[x.id] !== false);
    S.fresh = [];
    for (const { groups, model } of ready) {
      const found = existingFor(model);
      const colors = groups.map((g) => {
        const c = makeColor(g.color, g.extra, g.shade, 0);
        c.photos = g.photoIds.map((id) => ({ id: uid("f"), view: photoById[id].view, shot: photoById[id].color, status: Number(id.slice(1)) > S.imp.cut ? "processing" : "cut", bad: id === "p11" }));
        return c;
      });
      const tplId = F1.models.find((t) => t.colors.some((c) => c.id === photoById[groups[0].photoIds[0]].colorId))?.id ?? templateForBrand(model.brand);
      if (model.decision === "attach" && found?.kind === "draft") attachToDraft(found.draftId ?? S.drafts.find((d) => d.code === found.code)?.id, colors);
      else {
        const m = makeModel(uid("n"), tplId, { brand: model.brand.trim(), code: model.code.trim(), colors });
        if (model.decision === "attach" && found?.kind === "published") inherit(m, nameOf(m));
        S.drafts.unshift(m);
        S.fresh.push(m.id);
      }
      S.imp.groups = S.imp.groups.filter((g) => !groups.includes(g));
    }
    setTimeout(() => { S.drafts.forEach((m) => m.colors.forEach((c) => c.photos.forEach((p) => { if (p.status === "processing" && !p.stuck) p.status = "cut"; }))); render(); }, 5000);
    cleanImport();
    const left = S.imp.groups.length;
    if (!left) { S.imports = S.imports.filter((i) => i !== S.imp); S.imp = null; }
    S.listState = "Lista";
    toast(`${plural(ready.length, "model jest gotowy", "modele są gotowe", "modeli jest gotowych")} do uzupełniania.${left ? ` W imporcie: ${plural(left, "grupa", "grupy", "grup")}.` : ""}`);
    go("wystawianie");
  }
  function attachToDraft(id, colors) {
    const m = M(id);
    if (!m) return;
    colors.forEach((c) => {
      const old = m.colors.find((o) => sameColor(o, c));
      if (old) { old.photos.push(...c.photos); old.seen = false; } else { m.colors.push(c); if (m.sizeTable) m.stockWarn.push(c.id); }
      m.done[0] = false;
      m.revoked[0] = `cofnięte „Gotowe”: nowe zdjęcia, ${c.color}`;
      if (!old) { m.done[3] = false; m.revoked[3] = `cofnięte „Gotowe”: nowy kolor ${c.color}`; }
    });
    S.fresh.push(m.id);
  }

  // ---------- Publikacja w tle ----------

  function publish(m) {
    const offers = m.colors.flatMap((c) => sizesOf(m).map((size) => {
      const zero = Number(stockOf(m, c, size)) === 0;
      return { color: c.color, size, state: zero ? "skip" : "wait" };
    }));
    m.pub = { offers, shop: "wait", merchant: "wait", failOnce: m.tplId === "m1" && !m.newColorOnly };
    tickPublish(m.id);
  }
  function tickPublish(id) {
    const m = S.drafts.find((d) => d.id === id);
    if (!m?.pub || m.pub.paused) return;
    const { pub } = m;
    const now = pub.offers.find((o) => o.state === "run");
    if (now) {
      const error = pub.failOnce && F1.publishErrors.find((e) => e.color === now.color && e.size === now.size);
      now.state = error ? "err" : "ok";
      if (error) now.message = error.message;
    }
    const next = pub.offers.find((o) => o.state === "wait");
    if (next) next.state = "run";
    else { pub.shop = "ok"; pub.merchant = "ok"; pub.failOnce = false; }
    if (!next && !pub.offers.some((o) => o.state === "err")) closePublished(m);
    if (next) setTimeout(() => tickPublish(id), 260);
    if (["wynik", "wystawianie"].includes(S.screen) && !S.jump) render(); else renderStatus();
  }
  // Pełny sukces: karta znika z otwartych i z wersji roboczych, zostaje potwierdzenie.
  function closePublished(m) {
    S.drafts = S.drafts.filter((d) => d !== m);
    S.open = S.open.filter((id) => id !== m.id);
    S.drafts.forEach((d) => { if (d.waitingFor === m.id) d.waitingFor = ""; });
    S.finished = m;
    S.notices = [{ name: titleOf(m), count: m.pub.offers.filter((o) => o.state === "ok").length }];
  }
  const pubErrors = (m) => m.pub?.offers.filter((o) => o.state === "err") ?? [];
  const pubBusy = (m) => !!m.pub?.offers.some((o) => o.state === "wait" || o.state === "run");
  const pubTotal = (m) => m.pub.offers.filter((o) => o.state !== "skip").length;
  const pubDone = (m) => m.pub.offers.filter((o) => o.state === "ok").length;
  const pubText = (m) => (pubBusy(m) ? `wystawianie ${pubDone(m)} z ${pubTotal(m)}` : `${offersText(pubErrors(m).length)} do poprawy`);

  // ---------- Propozycje AI (w makiecie z opóźnieniem) ----------

  function generate(kind, instruction = "", index = -1) {
    const id = S.cur;
    const colorId = M().colors[S.color]?.id;
    M().ai[kind] = "busy";
    S.promptFor = "";
    S.prompt = "";
    render();
    setTimeout(() => {
      const m = M(id);
      if (!m || m.ai[kind] !== "busy") return;
      m.ai[kind] = "ready";
      if (kind === "params") m.params.forEach((p) => {
        if (p.known || p.state === "accepted" || p.ai === null) return;
        Object.assign(p, { value: p.ai, state: "proposed" });
        if (instruction.toLowerCase().includes("zamsz") && p.name === "Materiał zewnętrzny") p.value = "zamsz";
      });
      if (kind === "title") {
        const c = m.colors.find((x) => x.id === colorId);
        const own = tplTitle(m, c);
        const base = template(m.tplId).id === "m1" && !m.newColorOnly ? F1.titleProposals.map((t) => recolor(t, "biały", c.color)) : [own, `${own.split(" ").slice(0, 4).join(" ")} wygodne na co dzień`, `${m.brand} ${own.replace(`${m.brand} `, "").toLowerCase()}`];
        c.proposals = instruction ? [base[1], base[2], base[0]] : base;
      }
      if (kind === "desc") m.desc.forEach((d, i) => {
        if (index >= 0 ? i !== index : d.state === "accepted") return;
        Object.assign(d, { text: d.ai + (instruction ? " Sprawdzą się przez cały dzień." : ""), state: "proposed" });
      });
      touch();
      render();
    }, 1100);
  }

  // ---------- Zapis, cofanie, przejścia ----------

  let saveTimer;
  function touch() {
    dropUndo();
    if (S.save === "error") return;
    S.save = "saving";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { S.save = "saved"; if ($("#save-state")) $("#save-state").innerHTML = saveState(); }, 700);
  }
  let toastTimer;
  function toast(text, undo) {
    S.toast = { text, undo };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { S.toast = null; renderToast(); }, undo ? 9000 : 5000);
    renderToast();
  }
  // Każda następna zmiana zamyka „Cofnij”, bo cofnięcie zabrałoby też ją.
  function dropUndo() { if (S.toast?.undo) { S.toast = null; renderToast(); } }
  // Zapamiętuje stan sprzed operacji i pokazuje „Cofnij”.
  function undoable(text, change) {
    const before = structuredClone({ drafts: S.drafts, imp: S.imp });
    change();
    toast(text, () => {
      const now = new Map(S.drafts.map((m) => [m.id, m])); // publikacja trwa w tle, jej stanu się nie cofa
      S.drafts = before.drafts.filter((m) => !m.pub || now.has(m.id)).map((m) => (now.get(m.id)?.pub ? now.get(m.id) : m));
      if (before.imp) { const i = S.imports.findIndex((x) => x.id === before.imp.id); if (i >= 0) S.imports[i] = before.imp; S.imp = before.imp; }
      S.toast = null;
      render();
    });
  }

  let own = false; // przejście z prototypu albo „wstecz”: bez ustawiania przykładu
  function go(hash, focus = "") {
    dropUndo();
    Object.assign(S, { jump: null, zoom: null, dialog: null, sel: "", promptFor: "", prompt: "", editParam: "", descOpen: -1, termsOpen: false, lock: "", mock: "" });
    if (location.hash === `#${hash}`) { S.screen = hash; render(); window.scrollTo(0, 0); } else { own = true; location.hash = hash; }
    setTimeout(() => { if (focus) focusField(focus); }, 60);
  }
  function focusField(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.focus();
    el.scrollIntoView({ block: "center" });
  }
  function openStage(id, stage, field = "", color) {
    const m = M(id);
    if (!m) return;
    if (id !== S.cur) S.color = 0;
    S.cur = id;
    if (!S.open.includes(id)) S.open.push(id);
    if (color !== undefined) S.color = color;
    else if (stage === 0) S.color = Math.max(0, m.colors.findIndex((c) => !c.seen));
    if (stage === 3 && color === undefined) S.color = Math.max(0, m.colors.findIndex((c) => !c.title));
    if (stage === 0) m.colors[S.color].seen = true;
    go(m.pub && stage === 5 ? "wynik" : STAGE_HASH[stage], field);
  }

  // ---------- Okno „Przejdź do” / „Co dalej?” ----------

  function jumpRows() {
    const { q, expanded } = S.jump;
    const stageRow = (m, i, withName) => ({ key: `${m.id}-${i}`, m, stage: i, label: withName ? `${titleOf(m)} · ${STAGES[i]}` : STAGES[i], what: stageText(m, i), icon: STATUS[status(m, i)][0] });
    if (q.trim()) {
      const words = q.toLowerCase().trim().split(/\s+/);
      const hit = S.drafts.flatMap((m) => STAGES.map((_, i) => stageRow(m, i, true)).filter((r) => {
        const text = `${r.label} ${m.code.replace(/-/g, "")} ${m.colors.map((c) => c.color).join(" ")}`.toLowerCase();
        return words.every((w) => text.includes(w));
      }));
      return [{ title: hit.length ? "Znalezione" : "Nic nie pasuje do wyszukiwania", rows: hit.slice(0, 14) }];
    }
    const m = S.drafts.find((d) => d.id === S.cur);
    const others = S.open.map((id) => S.drafts.find((d) => d.id === id)).filter((d) => d && d !== m);
    const rest = S.drafts.filter((d) => d !== m && !S.open.includes(d.id));
    const modelRows = (list) => list.flatMap((d) => {
      const matter = nextMatter(d);
      const row = { key: d.id, m: d, stage: matter.stage, field: matter.field, model: true, label: titleOf(d), what: `${STAGES[matter.stage]}: ${matter.text}` };
      return expanded.includes(d.id) ? [row, ...STAGES.map((_, i) => ({ ...stageRow(d, i), sub: true }))] : [row];
    });
    const blocks = [];
    if (m) blocks.push({ title: `${titleOf(m)}, ${doneCount(m)} z 5 gotowe`, rows: STAGES.map((_, i) => stageRow(m, i)) });
    if (others.length) blocks.push({ title: "Inne otwarte modele", rows: modelRows(others) });
    if (rest.length) blocks.push({ title: "Pozostałe wersje robocze", rows: modelRows(rest) });
    return blocks;
  }
  function openJump(mode) {
    S.jump = { mode, q: "", expanded: [], key: "" };
    const rows = jumpRows().flatMap((b) => b.rows);
    const m = S.drafts.find((d) => d.id === S.cur);
    const target = mode === "next"
      ? rows.find((r) => r.m === m && !r.model && !m.pub && status(m, r.stage) !== "done" && status(m, r.stage) !== "inherited") ?? rows.find((r) => r.model && !r.m.pub)
      : rows.find((r) => r.m === m && r.stage === stageNow());
    S.jump.key = (target ?? rows[0])?.key ?? "";
    render();
    ($(mode === "next" ? "#jump-dialog" : "#jump-q"))?.focus();
  }
  function moveJump(step) {
    const rows = jumpRows().flatMap((b) => b.rows);
    const i = rows.findIndex((r) => r.key === S.jump.key);
    S.jump.key = rows[(i + step + rows.length) % rows.length]?.key ?? "";
    renderOverlay();
    $(".b-go-row[data-highlighted]")?.scrollIntoView({ block: "nearest" });
  }
  function takeJump(key) {
    const row = jumpRows().flatMap((b) => b.rows).find((r) => r.key === key);
    if (row) openStage(row.m.id, row.stage, row.field);
  }
  function closeJump() {
    S.jump = null;
    render();
    $("#stage-main")?.focus({ preventScroll: true }); // zostaje w tym samym miejscu etapu
  }
  function markDone() {
    const m = M();
    const stage = stageNow();
    if (stage < 0 || stage > 4 || missing(m, stage).length || isLocked(m, stage)) return;
    m.done[stage] = true;
    delete m.revoked[stage];
    touch();
    openJump("next");
  }

  const isLocked = (m, stage) => !!(S.lock || m.pub || m.editing?.stage === stage || status(m, stage) === "inherited");

  // ---------- Ramka makiety: rzadkie stany ----------

  const mockBox = (label, names, act = "mock") => `<div class="mockup-states"><span class="mockup-states-label">${label}</span>${names.map((n) => `<button type="button" data-act="${act}" data-name="${n}" aria-pressed="${S.mock === n}">${n}</button>`).join("")}</div>`;
  const mocks = (...boxes) => `<div class="b-mock">${boxes.join("")}</div>`;
  const SAVE_MOCKS = ["Zapisywanie", "Zapisano", "Błąd zapisu", "Edytuje ktoś inny"];
  const AI_MOCKS = ["Brak", "Generowanie", "Propozycja", "Poprawka", "Zaakceptowane", "Błąd", "Limit"];

  function setAi(m, kind, name) {
    const stage = { params: 2, title: 3, desc: 4 }[kind];
    m.done[stage] = false;
    S.promptFor = name === "Poprawka" ? kind : "";
    m.ai[kind] = { Brak: "none", Generowanie: "busy", Błąd: "error", Limit: "limit" }[name] ?? "ready";
    const full = ["Propozycja", "Poprawka", "Zaakceptowane"].includes(name);
    const state = name === "Zaakceptowane" ? "accepted" : full ? "proposed" : "empty";
    if (kind === "params") m.params.forEach((p) => {
      if (p.known) return;
      const has = full && p.ai !== null;
      Object.assign(p, { value: has ? p.ai : p.multi ? [] : "", state: has ? state : "empty" });
      if (p.ai === null && state === "accepted") Object.assign(p, { value: "4", state });
    });
    if (kind === "title") m.colors.forEach((c, i) => {
      c.title = state === "accepted" ? tplTitle(m, c) : "";
      c.proposals = full && i === 0 ? [...F1.titleProposals] : [];
      S.color = 0;
    });
    if (kind === "desc") m.desc.forEach((d) => Object.assign(d, { text: full ? d.ai : "", state }));
  }

  const mockActions = {
    wystawianie(name) { S.listState = name; const d = M("d3"); if (d) d.editing = name === "Ktoś edytuje" ? { user: "Anna", stage: 0 } : null; },
    import(name) {
      const find = { "Kod: wystawiony": ["Lavora", "15310", "zielony"], "Kod: ten sam kolor": ["Lavora", "15310", "czarny"], "Kod: wersja robocza": ["Torven", "TR-90", "brązowy"],
        "Kod: ten sam kolor w roboczej": ["Torven", "TR-90", "czarny"], "Kod: stary produkt": ["Mikado", "K-115", "różowy"] }[name];
      if (name === "Wgrywanie") { Object.assign(S.imp, { uploaded: 0, cut: 0 }); tickImport(S.imp); }
      if (name === "Błąd pliku") { S.imp.fileError = true; openGroup(S.imp.groups.findIndex((g) => g.photoIds.includes("p33"))); }
      if (name === "Koniec kolejki") { while (S.imp.groups.some((g) => !g.checked)) { S.imp.at = S.imp.groups.findIndex((g) => !g.checked); exampleGroup(); } Object.assign(S.imp, { view: "overview", picked: {} }); }
      if (name === "Podstaw dane grupy") exampleGroup();
      if (find) {
        if (S.imp.view === "overview") openGroup(S.imp.at);
        const g = groupNow();
        Object.assign(g, { answer: "new", model: addModel(), color: find[2], extra: "", shade: "", checked: false });
        Object.assign(S.imp.models[g.model], { brand: find[0], code: find[1] });
      }
    },
    zdjecia(name) {
      const m = M();
      const c = m.colors[S.color];
      const all = (status) => c.photos.forEach((p) => Object.assign(p, { status, bad: false, stuck: status === "processing" }));
      if (name === "W obróbce") all("processing");
      if (name === "Wycięte") all("cut");
      if (name === "Błąd obróbki") { all("cut"); c.photos[2].status = "error"; }
      if (name === "Podmienione") { all("cut"); c.photos[2].status = "manual"; }
      if (name === "Etap gotowy") finish(m, 0); else m.done[0] = false;
      if (name === "Cofnięte po dołączeniu koloru") { finish(m, 0, 1, 2, 3); attachToDraft(m.id, [makeColor("szary")]); S.color = m.colors.length - 1; current().seen = true; }
    },
    "dane-podstawowe"(name) {
      const m = M();
      fill(m, 1);
      m.except = {};
      m.stockWarn = [];
      if (name === "Puste pola") { m.common["38"] = ""; m.common["41"] = ""; }
      if (name === "Wspólne") m.common["38"] = "2";
      if (name === "Inne stany koloru" && m.colors[1]) m.except[m.colors[1].id] = { 38: "2", 41: "0" };
      if (name === "Kolor z zerami" && m.colors[1]) m.except[m.colors[1].id] = Object.fromEntries(sizesOf(m).map((s) => [s, "0"]));
      if (name === "Same zera") sizesOf(m).forEach((s) => (m.common[s] = "0"));
      if (name === "Dołączony kolor") { m.done[0] = m.done[3] = true; if (!m.colors.some((c) => c.color === "szary")) attachToDraft(m.id, [makeColor("szary")]); }
    },
    parametry: (name) => setAi(M(), "params", name),
    tytul: (name) => setAi(M(), "title", name),
    opis: (name) => setAi(M(), "desc", name),
    wystawienie(name) {
      const m = M();
      finish(m, 0, 1, 2, 3, 4);
      fill(m, 5);
      if (name === "Braki") { m.common["41"] = ""; checkDone(m); m.done[4] = false; m.prices.DTC = ""; }
      if (name === "Kolor z samymi zerami" && m.colors[1]) m.except[m.colors[1].id] = Object.fromEntries(sizesOf(m).map((s) => [s, "0"]));
      if (name === "Model z samymi zerami") sizesOf(m).forEach((s) => (m.common[s] = "0"));
      if (name === "Odłożony kolor") { deferColor(m, m.colors.at(-1).id); S.cur = S.drafts.find((d) => d.waitingFor === m.id).id; fill(M(), 5); }
    },
    wynik(name) {
      seedResult();
      const m = M();
      if (name === "W toku") Object.assign(m.pub, { paused: true });
      if (name === "Ponawianie") { m.pub.paused = true; pubErrors(m)[0].state = "run"; }
      if (name === "Częściowa porażka") return;
      if (name === "Sukces") { m.pub.offers.forEach((o) => { if (o.state !== "skip") o.state = "ok"; }); m.pub.shop = m.pub.merchant = "ok"; closePublished(m); }
      if (name === "W toku") { m.pub.offers.filter((o) => o.state !== "skip").forEach((o, i) => (o.state = i < 8 ? "ok" : i === 8 ? "run" : "wait")); m.pub.shop = m.pub.merchant = "wait"; }
    },
  };

  // Podstawia poprawną odpowiedź dla bieżącej grupy (tylko makieta).
  function exampleGroup() {
    const imp = S.imp;
    if (imp.view === "overview") return;
    const colorOf = (id) => F1.models.flatMap((m) => m.colors.map((c) => ({ ...c, m }))).find((c) => c.id === photoById[id].colorId);
    let g = groupNow();
    const first = photoById[g.photoIds[0]].colorId;
    const odd = g.photoIds.findIndex((id) => photoById[id].colorId !== first);
    if (odd > 0) { // obce zdjęcia: do następnej grupy, gdy to ten sam but, inaczej nowa grupa
      const rest = g.photoIds.splice(odd);
      const next = imp.groups[imp.at + 1];
      if (next && photoById[next.photoIds[0]].colorId === photoById[rest[0]].colorId) next.photoIds.unshift(...rest);
      else imp.groups.splice(imp.at + 1, 0, newGroup(rest));
    }
    const c = colorOf(g.photoIds[0]);
    const prev = imp.groups[imp.at - 1];
    if (prev && photoById[prev.photoIds[0]].colorId === c.id) return mergeWithPrev();
    const sibling = imp.groups.find((o) => o !== g && o.model && colorOf(o.photoIds[0]).m === c.m);
    if (sibling) Object.assign(g, { answer: sibling === prev ? "other" : "earlier", model: sibling.model });
    else { g.answer = "new"; g.model = addModel(); Object.assign(imp.models[g.model], { brand: c.m.brand, code: c.m.code, decision: c.m.newColorOnly ? "attach" : "" }); }
    Object.assign(g, { color: c.color, extra: c.extra, shade: c.shade, checked: true, skipped: false });
    nextGroup();
  }
  const newGroup = (photoIds) => ({ id: uid("g"), photoIds, answer: "", model: "", color: "", extra: "", shade: "", checked: false, skipped: false });
  function mergeWithPrev() {
    const imp = S.imp;
    const prev = imp.groups[imp.at - 1];
    prev.photoIds.push(...groupNow().photoIds);
    imp.groups.splice(imp.at, 1);
    imp.at -= 1;
    cleanImport();
    nextGroup();
  }

  // ---------- Ekran: Wystawianie ----------

  function viewList() {
    const state = S.listState;
    const empty = state === "Pusty";
    const drafts = empty || state === "Niedokończony import" ? [] : S.drafts;
    const imports = empty ? [] : S.imports;
    const filtered = S.filter === "" ? drafts : drafts.filter((m) => !m.pub && !["done", "inherited"].includes(status(m, Number(S.filter))));
    const kind = (m) => (pubErrors(m).length && !pubBusy(m) ? 0 : m.pub || m.waitingFor ? 3 : Object.values(m.revoked).length || m.colors.some((c) => c.photos.some((p) => p.status === "error")) ? 0 : doneCount(m) === 5 ? 2 : 1);
    const sections = ["Wymaga poprawki", "Do uzupełnienia", "Gotowe do wystawienia", "Trwa lub czeka"];
    const row = (m) => {
      const matter = nextMatter(m);
      const open = [0, 1, 2, 3, 4].filter((i) => !["done", "inherited"].includes(status(m, i)));
      return `<div class="b-row ${S.fresh.includes(m.id) ? "is-new" : ""}">
        <div class="b-thumbs">${m.colors.slice(0, 3).map((c) => thumb(c.color)).join("")}</div>
        <div><button type="button" class="b-link font-medium" data-act="open" data-id="${m.id}">${esc(nameOf(m))}</button>
          <div class="text-sm text-muted">${m.colors.map((c) => c.color).join(", ")}${m.newColorOnly ? " · nowy kolor" : ""}${S.fresh.includes(m.id) ? ' · <span class="text-success">nowe z importu</span>' : ""}</div>
          ${m.editing ? `<span class="badge badge-outline">${icon("user")} ${m.editing.user}: ${STAGES[m.editing.stage]}</span>` : ""}</div>
        <div class="stack gap-1">
          <span class="text-sm text-muted">${m.pub ? pubText(m) : m.waitingFor ? `czeka na wystawienie modelu ${esc(m.parent)}` : `${doneCount(m)} z 5 gotowe${open.length ? ", zostało:" : ""}`}</span>
          <div class="row wrap gap-1">${open.map((i) => `<button type="button" class="b-stage" data-act="stage" data-id="${m.id}" data-stage="${i}" title="${esc(stageText(m, i))}">${icon(STATUS[status(m, i)][0], "icon-sm")}${STAGES[i]}${status(m, i) === "progress" ? " (zaczęte)" : status(m, i) === "revoked" ? " (cofnięte)" : ""}</button>`).join("")}</div>
        </div>
        ${btn("matter", matter.label, { cls: kind(m) === 2 || kind(m) === 0 ? "btn-important" : "", data: `data-id="${m.id}"` })}
      </div>`;
    };
    return `${mocks(mockBox("Stan", ["Lista", "Pusty", "Przeciąganie", "Niedokończony import", "Ktoś edytuje"]))}
      <div class="stack gap-6">
        <h1 class="text-2xl font-medium">Wystawianie</h1>
        ${drafts.length || imports.length ? `<div class="f1-drop" style="flex-direction:row;padding:1rem">${icon("upload")}<span>Przeciągnij tu zdjęcia z całej sesji</span>${btn("start-import", "Wybierz pliki", { cls: "btn-important" })}</div>`
          : `<div class="f1-drop" style="padding:5rem 2rem">${icon("images", "icon-xl")}<p class="text-lg">Przeciągnij tu zdjęcia z całej sesji</p><p class="text-sm">Podzielimy je na kolory po godzinie wykonania. Nie ma jeszcze wersji roboczych.</p>${btn("start-import", `${icon("upload")} Wybierz pliki`, { cls: "btn-important" })}</div>`}
        ${imports.length ? `<div><h2 class="text-lg font-medium">Niedokończone importy</h2><div class="card b-list">${imports.map((imp) => `<div class="b-row" style="grid-template-columns:9.5rem 1fr auto">
          <div class="b-thumbs">${imp.groups.slice(0, 3).map((g) => thumb(photoById[g.photoIds[0]].color, false)).join("")}</div>
          <div><span class="font-medium">${imp.label}</span><div class="text-sm text-muted">${photosText(imp.groups.reduce((n, g) => n + g.photoIds.length, 0))}, ${matters(imp) ? `${plural(matters(imp), "grupa", "grupy", "grup")} do sprawdzenia` : "wszystkie grupy sprawdzone"} · Anna</div></div>
          ${btn("resume", "Dokończ", { data: `data-id="${imp.id}"` })}</div>`).join("")}</div></div>` : ""}
        ${drafts.length ? `<div class="row between"><h2 class="text-lg font-medium">Wersje robocze</h2><label class="row text-sm">Czeka na etap
            <select class="select" style="width:12rem" data-field="filter" id="filter"><option value="">wszystkie</option>${STAGES.slice(0, 5).map((s, i) => `<option value="${i}" ${S.filter === String(i) ? "selected" : ""}>${s}</option>`).join("")}</select></label></div>
          ${filtered.length ? sections.map((title, i) => { const list = filtered.filter((m) => kind(m) === i); return list.length ? `<div class="stack gap-2"><h3 class="font-medium">${title} <span class="text-muted">${list.length}</span></h3><div class="card b-list">${list.map(row).join("")}</div></div>` : ""; }).join("") : '<p class="text-muted">Żaden model nie czeka na ten etap.</p>'}` : ""}
      </div>
      ${state === "Przeciąganie" ? `<div class="f1-drop is-over b-page-over">${icon("upload", "icon-xl")}<p>Upuść zdjęcia, żeby zacząć nowy import</p></div>` : ""}`;
  }

  // ---------- Ekran: Import ----------

  function importProgress() {
    const { uploaded, cut, total, fileError, groups } = S.imp;
    const checked = groups.filter((g) => g.checked).length;
    return `<span class="font-medium">Sprawdzono ${checked} z ${groups.length} grup</span>
      <span class="text-sm text-muted">${uploaded < total ? `${icon("loader-circle", "icon-sm spin")} Wgrano ${uploaded} z ${total}` : `Wgrano ${total - (fileError ? 1 : 0)} z ${total}`} · ${cut < total ? `wycięto tło: ${cut}` : "tło wycięte"}</span>
      ${fileError ? link("show-error", "1 plik nie został wgrany") : ""}`;
  }

  function importTile(id, small = false) {
    const p = photoById[id];
    const failed = S.imp.fileError && id === "p33";
    const selected = S.imp.sel.includes(id);
    return `<div class="b-tile ${Number(id.slice(1)) > S.imp.uploaded ? "is-busy" : ""}" role="button" tabindex="0" draggable="true" data-photo="${id}" data-act="${small ? "noop" : "pick"}" data-id="${id}" aria-pressed="${selected}" aria-label="Zdjęcie ${p.file}, ${p.time}${selected ? ", zaznaczone" : ""}">
      <div class="f1-tile" aria-selected="${selected}">${photo({ color: p.color, view: p.view })}${failed ? '<span class="badge badge-destructive">Nie wgrano</span>' : selected ? `<span class="badge">${icon("check")} zaznaczone</span>` : ""}</div>
      ${small ? "" : `<button type="button" class="b-zoom" data-act="zoom-import" data-id="${id}" aria-label="Powiększ">${icon("search")}</button>`}
      <small>${p.time}${failed ? `<br>${link("retry-file", "Ponów")} · ${link("skip-file", "Pomiń plik")}` : ""}</small></div>`;
  }

  function existingMessage(g) {
    const m = modelOfGroup(g);
    const twin = twinModel(g);
    if (twin) return alertBox("warn", "info", `Model ${esc(m.brand)} ${esc(m.code)} już jest w tym imporcie.<div class="row">${btn("join-twin", "To kolor tamtego modelu", { cls: "btn-sm btn-important", data: `data-model="${twin}"` })}</div>`);
    const found = existingFor(m);
    if (!found) return "";
    const same = g.color && found.colors.some((c) => sameColor(c, g));
    const colors = found.colors.map((c) => c.color).join(", ");
    const separate = btn("decide", "Utwórz osobny model", { cls: "btn-sm btn-ghost", data: 'data-value="separate"' });
    if (found.kind === "published" && same) return alertBox("error", "circle-alert", `Kolor ${g.color} tego modelu jest już wystawiony. Nie można utworzyć go drugi raz. Popraw kolor albo kod, a jeśli to te same buty, usuń grupę.<div class="row">${btn("drop-group", `${icon("trash-2")} Usuń grupę`, { cls: "btn-sm" })}</div>`);
    if (found.kind === "legacy") return alertBox("warn", "triangle-alert", "Ten kod ma stary produkt z importu. Powstanie nowy, pełny model. Stare oferty zostaną bez zmian.");
    const text = found.kind === "published" ? `Ten model jest już wystawiony (${colors}).` : `Ten model jest w wersjach roboczych (${colors}).`;
    const offer = found.kind === "published" ? "Wystaw tylko nowy kolor" : same ? "Dołącz zdjęcia do tego koloru" : "Dołącz kolor do wersji roboczej";
    if (m.decision) return alertBox("", "check", `${text} ${m.decision === "attach" ? `${offer}.` : "Powstanie osobny model."} ${link("decide", "Zmień", 'data-value=""')}`);
    return alertBox("warn", "info", `${text}<div class="row wrap">${btn("decide", offer, { cls: "btn-sm btn-important", data: 'data-value="attach"' })}${separate}</div>`);
  }

  function viewImport() {
    const imp = S.imp;
    const top = `<div class="b-import-top stack gap-2">
      <div class="row between"><div class="row gap-4" id="imp-progress">${importProgress()}</div>
        <div class="row">${btn("add-photos", `${icon("plus")} Dodaj zdjęcia`, { cls: "btn-sm btn-ghost" })}${btn("overview", imp.view === "overview" ? "Wróć do grupy" : `${icon("images")} Przegląd sesji`, { cls: "btn-sm" })}${btn("leave-import", "Dokończ później", { cls: "btn-sm btn-ghost" })}</div></div>
      <div class="b-covers">${imp.groups.map((g, i) => {
        const m = modelOfGroup(g);
        return `<button type="button" class="b-cover" data-act="group" data-i="${i}" data-drop="${g.id}" aria-current="${imp.view === "group" && i === imp.at}" aria-label="Grupa ${i + 1}, ${g.checked ? "sprawdzona" : g.skipped ? "pominięta" : "do sprawdzenia"}">
          ${g.checked ? icon("check") : g.skipped ? icon("clock", "skip") : ""}<div class="f1-thumb">${photo({ color: photoById[g.photoIds[0]].color })}</div>
          <span>${g.checked ? esc(m?.code) : `${i + 1}. ${photosText(g.photoIds.length)}`}</span><span class="text-muted">${g.checked ? g.color : g.skipped ? "pominięta" : "czeka"}</span></button>`;
      }).join("")}</div></div>`;
    const frame = mocks(mockBox("Import", ["Podstaw dane grupy", "Wgrywanie", "Błąd pliku", "Koniec kolejki"]), mockBox("Kod", ["Kod: wystawiony", "Kod: ten sam kolor", "Kod: wersja robocza", "Kod: ten sam kolor w roboczej", "Kod: stary produkt"]));
    return `${frame}<h1 class="text-2xl font-medium">${imp.label}</h1>${top}<div style="margin-top:1.25rem">${imp.view === "overview" ? viewOverview() : viewGroup()}</div>`;
  }

  function viewGroup() {
    const imp = S.imp;
    const g = groupNow();
    const prev = imp.groups[imp.at - 1];
    const next = imp.groups[imp.at + 1];
    const m = modelOfGroup(g);
    const usual = usualCount(g);
    const odd = g.photoIds.length >= usual * 1.7 || g.photoIds.length <= usual * 0.5;
    const sel = imp.sel;
    const otherModels = Object.entries(imp.models).filter(([id, x]) => x.code && id !== (g.answer === "new" ? g.model : ""));
    const answers = [
      ["same", "Ten sam kolor co poprzednio", !prev], ["other", "Inny kolor poprzedniego modelu", !prev?.model],
      ["new", "Nowy model", false], ["earlier", "Kolor wcześniejszego modelu", !otherModels.length],
    ];
    const lacks = groupMissing(g);
    const recent = ["Lavora", "Mikado", "Torven"];
    const groupName = (x) => `Grupa ${imp.groups.indexOf(x) + 1}${x.color ? `, ${x.color}` : ""}`;
    return `<div class="b-import"><div class="stack">
      ${prev ? `<div class="b-prev" data-drop="${prev.id}"><div class="grow"><div class="font-medium">Koniec poprzedniej grupy</div><div class="text-muted">${prev.color ? `${esc(`${modelOfGroup(prev)?.brand} ${modelOfGroup(prev)?.code}`.trim())}, ${prev.color}` : "jeszcze niesprawdzona"}</div></div>
        ${prev.photoIds.slice(-3).map((id) => importTile(id, true)).join("")}
        ${btn("take-prev", "Zabierz ostatnie<br>do tej grupy", { cls: "btn-sm btn-ghost", data: 'style="height:auto;text-align:left"' })}</div>` : ""}
      <div class="row between"><h2 class="text-xl font-medium">Grupa ${imp.at + 1}: ${photosText(g.photoIds.length)}</h2><span class="text-sm text-muted">Na wszystkich zdjęciach powinien być jeden but w jednym kolorze</span></div>
      ${odd ? alertBox("warn", "triangle-alert", `${photosText(g.photoIds.length)}, a w innych grupach zwykle około ${usual}. Sprawdź, czy ${g.photoIds.length > usual ? "nie ma tu dwóch kolorów" : "to nie dalszy ciąg poprzedniej grupy"}.`) : ""}
      <div class="b-select-bar">${sel.length ? `<span class="text-sm font-medium">Zaznaczono ${sel.length}</span>
        ${btn("split", "Od tego zdjęcia inny kolor", { cls: "btn-sm btn-important", off: g.photoIds.indexOf(sel[0]) < 1 })}
        ${btn("move-prev", "Do poprzedniej", { cls: "btn-sm", off: !prev })}${btn("move-next", "Do następnej", { cls: "btn-sm", off: !next })}
        <select class="select" style="width:10.5rem;height:2rem;font-size:.875rem" data-field="move-to" id="move-to"><option value="">Przenieś do…</option><option value="new">Nowa grupa</option>${imp.groups.filter((x) => x !== g).map((x) => `<option value="${x.id}">${groupName(x)}</option>`).join("")}</select>
        ${btn("remove-photos", icon("trash-2"), { cls: "btn-sm btn-ghost", title: "Usuń zaznaczone zdjęcia" })}${btn("clear-sel", icon("x"), { cls: "btn-sm btn-ghost", title: "Odznacz" })}` : '<span class="text-sm text-muted">Coś nie pasuje? Kliknij zdjęcie, żeby je przenieść albo podzielić grupę. Z klawiszem Shift zaznaczysz kilka.</span>'}</div>
      <div class="b-tiles">${g.photoIds.map((id) => importTile(id)).join("")}</div>
    </div>
    <div class="card b-ask"><div class="card-header"><h2 class="card-title text-lg">Co to jest?</h2></div><div class="card-content stack">
      <div class="stack gap-2">${answers.filter(([key]) => (prev ? imp.asking || !g.answer || key === g.answer : key === "new")).map(([key, label, off], i) => `<button type="button" class="b-answer" data-act="answer" data-value="${key}" aria-pressed="${g.answer === key}" ${off ? "disabled" : ""}>${!prev ? "" : g.answer && !imp.asking ? icon("check") : `<span class="b-kbd">${i + 1}</span>`}${label}</button>`).join("")}
        ${prev && g.answer && !imp.asking ? link("ask-again", "Zmień odpowiedź") : ""}</div>
      ${g.answer === "earlier" ? `<div class="field"><label class="label" for="earlier">Model</label><select class="select" id="earlier" data-field="earlier"><option value="">Wybierz model</option>${otherModels.map(([id, x]) => `<option value="${id}" ${id === g.model ? "selected" : ""}>${esc(x.brand)} ${esc(x.code)}</option>`).join("")}</select></div>` : ""}
      ${g.answer === "other" && m ? `<p class="text-sm">Model: <span class="font-medium">${esc(m.brand)} ${esc(m.code)}</span></p>` : ""}
      ${g.answer === "new" ? `<div class="grid-2"><div class="field"><label class="label" for="brand">Marka</label><input class="input" id="brand" data-field="brand" value="${esc(m.brand)}" list="brands" autocomplete="off"><datalist id="brands">${recent.map((b) => `<option>${b}</option>`).join("")}</datalist></div>
        <div class="field"><label class="label" for="code">Kod producenta</label><input class="input" id="code" data-field="code" value="${esc(m.code)}" autocomplete="off"></div></div>` : ""}
      ${g.answer && m ? `<div class="field"><label class="label" for="color">Kolor</label>${select("color", g.color, COLORS, { placeholder: "Wybierz kolor", field: "g-color" })}</div>
        <div class="grid-2"><div class="field"><label class="label" for="extra">Kolor dodatkowy</label>${select("extra", g.extra, EXTRA, { placeholder: "brak", field: "g-extra" })}</div><div class="field"><label class="label" for="shade">Odcień</label>${select("shade", g.shade, SHADES, { placeholder: "brak", field: "g-shade" })}</div></div>
        ${twinColor(g) ? alertBox("warn", "info", `Ten model ma już taki kolor w grupie ${imp.groups.indexOf(twinColor(g)) + 1}.<div class="row">${btn("merge-twin", "Połącz te grupy", { cls: "btn-sm btn-important" })}</div>`) : existingMessage(g)}` : ""}
      <div class="row between b-ask-foot">${btn("skip-group", "Pomiń na razie", { cls: "btn-ghost" })}${btn("group-ok", `Dalej <span class="b-kbd">Enter</span>`, { cls: "btn-important", off: !!lacks.length })}</div>
      ${g.answer && lacks.length ? `<p class="text-sm text-muted">Brakuje: ${lacks.join(", ")}</p>` : ""}
    </div></div></div>`;
  }

  function viewOverview() {
    const models = importModels();
    const ready = models.filter((x) => !x.lacks.length);
    const picked = ready.filter((x) => S.imp.picked[x.id] !== false);
    return `<div class="stack">
      <div class="row between"><div><h2 class="text-xl font-medium">Przegląd sesji</h2><p class="text-sm text-muted">Sprawdź, czy w żadnym kolorze nie ma obcego zdjęcia. Po zatwierdzeniu grup nie da się już zmienić.</p></div></div>
      ${models.map(({ id, groups, model, lacks }) => `<div class="card" style="padding-block:1rem;gap:.75rem"><div class="card-content stack gap-2">
        <div class="row"><input type="checkbox" class="checkbox" data-field="pick-model" data-id="${id}" id="pick-${id}" ${lacks.length ? "disabled" : S.imp.picked[id] !== false ? "checked" : ""}><label for="pick-${id}" class="font-medium">${model?.code ? esc(`${model.brand} ${model.code}`) : "Model bez danych"}</label>
          ${model?.decision === "attach" ? `<span class="badge badge-outline">${existingFor(model)?.kind === "published" ? "nowy kolor wystawionego modelu" : "dołączenie do wersji roboczej"}</span>` : ""}
          ${lacks.length ? `<span class="text-sm text-muted">Zostanie w imporcie: ${lacks.join(", ")}</span>` : ""}</div>
        <div class="grid-2">${groups.map((g) => `<button type="button" class="b-review-color" data-act="group" data-i="${S.imp.groups.indexOf(g)}"><div class="row between text-sm" style="margin-bottom:.35rem"><span>${g.color ? [g.color, g.extra, g.shade].filter(Boolean).join(", ") : "bez koloru"} · ${photosText(g.photoIds.length)}</span><span class="text-muted">Popraw</span></div>
          <div class="b-mini">${g.photoIds.map((p) => `<div class="f1-tile">${photo({ color: photoById[p].color, view: photoById[p].view })}</div>`).join("")}</div></button>`).join("")}</div></div></div>`).join("")}
      <div class="b-bar"><span class="grow">${picked.length < models.length ? `Pozostałe (${models.length - picked.length}) zostaną w imporcie i można do nich wrócić.` : "Wszystkie modele mają komplet danych."}</span>${btn("approve", picked.length === models.length ? `Zatwierdź ${plural(models.length, "model", "modele", "modeli")}` : `Zatwierdź ${picked.length} z ${models.length} modeli`, { cls: "btn-important", off: !picked.length })}</div></div>`;
  }

  // ---------- Karta modelu: wspólna rama ----------

  const saveState = () => ({
    saved: `${icon("check", "icon-sm")} Zapisano`, saving: `${icon("loader-circle", "icon-sm spin")} Zapisywanie…`,
    error: `<span class="text-destructive">Nie zapisano ostatniej zmiany.</span> ${link("retry-save", "Ponów")}`,
  })[S.save];

  function card(stage, body, names) {
    const m = M();
    const locked = isLocked(m, stage);
    const who = S.lock || (m.editing?.stage === stage ? m.editing.user : "");
    const list = missing(m, stage);
    const done = m.done[stage];
    const inherited = status(m, stage) === "inherited";
    const unseen = stage === 0 && !done ? m.colors.findIndex((c) => !c.seen) : -1;
    const note = m.pub ? alertBox("", "lock", `Model jest w trakcie wystawiania, więc dane są tylko do odczytu. ${link("stage", "Zobacz wynik", `data-id="${m.id}" data-stage="5"`)}`)
      : who ? alertBox("warn", "lock", `${who} edytuje ten etap. Widzisz podgląd, możesz w tym czasie pracować nad innym etapem.`)
      : inherited ? alertBox("", "lock", `Przejęte z modelu ${esc(m.parent)}. Nowy kolor ma te same dane, więc nie trzeba nic robić.`)
      : m.revoked[stage] ? alertBox("warn", "undo-2", `${m.revoked[stage][0].toUpperCase()}${m.revoked[stage].slice(1)}. Sprawdź i kliknij „Gotowe” jeszcze raz.`) : "";
    const bar = stage === 5 || locked ? (locked && stage !== 5 ? `<div class="b-bar"><span class="grow"></span>${btn("jump", "Przejdź do innego etapu")}</div>` : "")
      : `<div class="b-bar"><div class="grow">${done ? `<span class="row">${icon("check")} Etap gotowy. Zmiany nadal zapisują się same.</span>`
        : list.length ? `<span>${left(list.length)}: </span>${list.slice(0, 3).map((x, i) => link("missing", esc(x.text), `data-i="${i}"`)).join(", ")}${list.length > 3 ? ` i ${list.length - 3} więcej` : ""}`
          : `<span>Wszystko wypełnione${stage === 0 && m.colors.some((c) => !c.seen) ? `, ale nieobejrzane: ${m.colors.filter((c) => !c.seen).map((c) => c.color).join(", ")}` : ""}.</span>`}</div>
        ${list.length ? btn("missing", "Pokaż", { data: 'data-i="0"' }) : ""}
        ${unseen >= 0 ? btn("color", `Następny kolor: ${m.colors[unseen].color} ${icon("chevron-right")}`, { cls: "btn-important", data: `data-i="${unseen}"` }) : ""}
        ${done ? btn("next", "Co dalej?", { cls: "btn-important", id: "done" }) : btn("done", `${icon("check")} Gotowe <span class="b-kbd">Ctrl Enter</span>`, { cls: unseen >= 0 ? "" : "btn-important", off: !!list.length, id: "done" })}</div>`;
    return `${mocks(...(names ? [mockBox("Stan", names)] : []), mockBox("Zapis", SAVE_MOCKS, "mock-save"), ...(stage === 5 ? [] : [`<div class="mockup-states"><button type="button" data-act="mock-fill">Podstaw dane etapu</button></div>`]))}
      <div class="b-card-top">${btn("jump", `${thumb(m.colors[0]?.color)}<span>${esc(titleOf(m))} · ${STAGES[stage]}</span>${icon("chevrons-up-down")}`, { cls: "b-jump", title: "Przejdź do innego etapu lub modelu (Ctrl K)" })}
        <span class="text-sm text-muted">${doneCount(m)} z 5 gotowe</span><span class="grow"></span><span class="row text-sm text-muted" id="save-state">${saveState()}</span>${btn("to-list", `${icon("chevron-left")} Lista`, { cls: "btn-ghost" })}</div>
      <div id="stage-main" tabindex="-1" style="outline:none" class="stack">${note}<fieldset ${locked ? "data-locked" : ""}><div class="stack gap-6">${body}</div></fieldset></div>${bar}`;
  }

  const colorTabs = (m, act, extra) => `<div class="b-color-tabs">${m.colors.map((c, i) => `<button type="button" class="btn btn-outline" data-act="${act}" data-i="${i}" aria-pressed="${i === S.color}">${thumb(c.color)}${c.color}${extra(c)}</button>`).join("")}</div>`;

  function aiBar(kind, texts) {
    const state = M().ai[kind];
    if (S.promptFor === kind) return `<form class="row" data-form="prompt"><input class="input grow" id="prompt" data-field="prompt" value="${esc(S.prompt)}" placeholder="${texts.example}" aria-label="Co poprawić"><button class="btn btn-important" ${S.prompt.trim() ? "" : "disabled"}>${icon("wand-sparkles")} Popraw</button>${btn("prompt-close", "Anuluj", { cls: "btn-ghost" })}</form>`;
    if (state === "busy") return `<div class="row text-sm">${icon("loader-circle", "spin")} ${texts.busy} Możesz w tym czasie przejść do innego modelu.</div>`;
    if (state === "error") return alertBox("error", "circle-alert", `${F1.aiMessages.error}<div class="row">${btn("ai", `${icon("refresh-cw")} Spróbuj ponownie`, { cls: "btn-sm", data: `data-kind="${kind}"` })}</div>`);
    if (state === "limit") return alertBox("warn", "info", F1.aiMessages.limit);
    if (state === "none") return `<div class="row">${btn("ai", `${icon("sparkles")} ${texts.start}`, { cls: "btn-important", data: `data-kind="${kind}"` })}<span class="text-sm text-muted">${texts.hint}</span></div>`;
    return `<div class="row">${btn("prompt-open", `${icon("wand-sparkles")} Popraw z AI`, { cls: "btn-sm", data: `data-kind="${kind}"` })}${btn("ai", `${icon("refresh-cw")} Wygeneruj ponownie`, { cls: "btn-sm btn-ghost", data: `data-kind="${kind}"` })}</div>`;
  }

  // ---------- Etapy ----------

  function viewPhotos() {
    const m = M();
    const c = m.colors[S.color];
    const errors = c.photos.filter((p) => p.status === "error");
    const at = c.photos.findIndex((p) => p.id === S.sel);
    const LABEL = { processing: `<span class="badge badge-secondary">${icon("loader-circle", "spin")} Wycinam tło</span>`, error: '<span class="badge badge-destructive">Błąd obróbki</span>', manual: '<span class="badge">Podmienione</span>', ai: '<span class="badge">Zdjęcie AI</span>' };
    return card(0, `${colorTabs(m, "color", (x) => (x.photos.some((p) => p.status === "error") ? `<span class="text-destructive">${icon("circle-alert")}</span>` : x.seen ? '<span class="text-xs text-muted">obejrzany</span>' : ""))}
      ${errors.length ? alertBox("error", "circle-alert", `Nie udało się wyciąć tła na ${errors.length === 1 ? "1 zdjęciu" : `${errors.length} zdjęciach`}. Ponów albo podmień plik na wycięty ręcznie.`) : ""}
      <div class="b-select-bar">${at >= 0 ? `${c.photos[at].status === "error" ? btn("photo-retry", `${icon("refresh-cw")} Ponów`, { cls: "btn-sm btn-important" }) : ""}
        ${btn("photo-swap", `${icon("upload")} Podmień plik`, { cls: "btn-sm" })}${btn("photo-first", `${icon("image")} Ustaw jako miniaturę`, { cls: "btn-sm", off: at === 0 })}
        ${btn("photo-left", `${icon("chevron-left")} W lewo`, { cls: "btn-sm", off: at === 0 })}${btn("photo-right", `W prawo ${icon("chevron-right")}`, { cls: "btn-sm", off: at === c.photos.length - 1 })}
        ${btn("photo-delete", `${icon("trash-2")} Usuń`, { cls: "btn-sm btn-ghost" })}` : '<span class="text-sm text-muted">Kliknij zdjęcie, żeby je podmienić albo przestawić. Kolejność zmienisz też przeciąganiem, pierwsze zdjęcie jest miniaturą.</span>'}
        <span class="grow"></span>${btn("dark", `${icon(S.dark ? "sun" : "moon")} ${S.dark ? "Białe tło" : "Ciemne tło"}`, { cls: "btn-sm btn-ghost", title: "Ciemne tło pokazuje resztki na krawędziach" })}</div>
      <div class="b-tiles large ${S.dark ? "b-dark" : ""}">${c.photos.map((p, i) => `<div class="b-tile ${p.status === "processing" ? "is-busy" : ""}" role="button" tabindex="0" draggable="true" data-act="photo" data-id="${p.id}" aria-label="${p.view}, ${i + 1} z ${c.photos.length}">
        <div class="f1-tile" aria-selected="${p.id === S.sel}">${photo({ color: p.shot ?? c.color, view: p.view, cut: !["processing", "error"].includes(p.status), bad: p.bad })}${LABEL[p.status] ?? (i === 0 ? '<span class="badge badge-secondary">Miniatura</span>' : "")}</div>
        <button type="button" class="b-zoom" data-act="zoom" data-id="${p.id}" aria-label="Powiększ i porównaj z surowym">${icon("search")}</button></div>`).join("")}</div>
      <div class="row">${btn("ai-photo", `${icon("sparkles")} Dodaj zdjęcie AI`, { cls: "btn-ghost" })}${m.colors.length > 1 ? btn("defer", `${icon("clock")} Odłóż ten kolor`, { cls: "btn-ghost", data: `data-color="${c.id}"` }) : ""}</div>`,
    ["W obróbce", "Wycięte", "Błąd obróbki", "Podmienione", "Etap gotowy", "Cofnięte po dołączeniu koloru"]);
  }

  function viewBasics() {
    const m = M();
    const sizes = sizesOf(m);
    const own = m.colors.filter((c) => m.except[c.id]);
    const common = m.colors.filter((c) => !m.except[c.id]);
    const price = (key, label, hint = "") => `<div class="field"><label class="label" for="${key}">${label} (zł)</label><input class="input" style="width:9rem" inputmode="decimal" id="${key}" data-field="${key}" value="${esc(m[key])}" autocomplete="off">${hint ? `<span class="field-description">${hint}</span>` : ""}</div>`;
    const cell = (size, c) => {
      const id = `stock-${c ? c.id : "all"}-${size}`;
      const value = c ? m.except[c.id][size] ?? "" : m.common[size] ?? "";
      const used = c ? stockOf(m, c, size) : value;
      const empty = isEmpty(used) && (c || common.length || own.some((x) => isEmpty(m.except[x.id][size])));
      return `<td><span class="row"><input class="input f1-stock ${empty ? "is-empty" : c && !isEmpty(value) ? "is-own" : ""}" inputmode="numeric" id="${id}" data-field="stock" data-size="${size}" data-color="${c?.id ?? ""}" value="${esc(value)}" placeholder="${c ? esc(m.common[size] ?? "") : ""}" aria-label="Stan rozmiaru ${size}, ${c ? c.color : "wszystkie kolory"}" autocomplete="off"><span class="text-xs text-muted" style="width:3.6rem">${!isEmpty(used) && Number(used) === 0 ? "bez oferty" : ""}</span></span></td>`;
    };
    const skipped = m.colors.map((c) => ({ c, list: sizesWith(m, c, (v) => v === 0) })).filter((x) => x.list.length);
    const sameSkip = m.colors.length > 1 && skipped.length === m.colors.length && new Set(skipped.map((x) => x.list.join())).size === 1;
    const anyEmpty = sizes.some((s) => m.colors.some((c) => isEmpty(stockOf(m, c, s))));
    return card(1, `<div class="row gap-6 wrap" style="align-items:flex-start">${price("purchasePrice", "Cena zakupu", m.newColorOnly ? "z pierwszego wystawienia" : "")}${price("suggestedPrice", "Cena sugerowana", m.newColorOnly ? "z pierwszego wystawienia" : "trafi też do ceny w sklepie stacjonarnym")}
        <div class="field" style="width:15rem"><label class="label" for="sizeTable">Tabela rozmiarów ${m.newColorOnly ? icon("lock", "icon-sm") : ""}</label>${select("sizeTable", m.sizeTable, Object.keys(TABLES), { off: m.newColorOnly, placeholder: "Wybierz tabelę" })}</div></div>
      <div class="stack"><div><h2 class="text-lg font-medium">Stany</h2><p class="text-sm text-muted">Wpisz liczbę par w jednym kolorze. Brak rozmiaru w dostawie to 0, puste pole oznacza brak danych.</p></div>
        ${m.stockWarn.length ? alertBox("warn", "triangle-alert", `Nowy kolor (${m.stockWarn.map((id) => m.colors.find((c) => c.id === id)?.color).join(", ")}) ma stany przejęte ze wspólnych. Sprawdź, czy się zgadzają.<div class="row">${btn("stock-ok", "Zgadzają się", { cls: "btn-sm" })}</div>`) : ""}
        ${sizes.length ? `${m.colors.length > 1 ? `<div class="row wrap"><span class="text-sm">Inne stany ma:</span>${common.map((c) => btn("except", `${icon("plus")} ${c.color}`, { cls: "btn-sm", data: `data-color="${c.id}"` })).join("") || '<span class="text-sm text-muted">każdy kolor ma własne stany</span>'}</div>` : ""}
          <div class="table-container"><table class="table b-stock"><thead><tr><th>Rozmiar</th><th>${m.colors.length === 1 ? m.colors[0].color : own.length ? `Wspólne: ${common.map((c) => c.color).join(", ") || "nieużywane"}` : "Wszystkie kolory"}</th>
            ${own.map((c) => `<th><span class="row">${c.color}${btn("no-except", icon("x"), { cls: "btn-sm btn-ghost", data: `data-color="${c.id}"`, title: `Przywróć stany wspólne: ${c.color}` })}</span></th>`).join("")}</tr></thead>
            <tbody>${sizes.map((s) => `<tr><td class="font-medium">${s}</td>${cell(s)}${own.map((c) => cell(s, c)).join("")}</tr>`).join("")}
            ${own.length ? `<tr><td></td><td class="text-xs text-muted">szare liczby są przejęte stąd</td>${own.map((c) => `<td>${btn("zeros", "Brak w dostawie", { cls: "btn-sm btn-ghost", data: `data-color="${c.id}"`, title: `Wpisz 0 we wszystkich rozmiarach: ${c.color}` })}</td>`).join("")}</tr>` : ""}</tbody></table></div>
          ${anyEmpty ? "" : offerCount(m) === 0 ? alertBox("warn", "triangle-alert", "Wszystkie rozmiary mają stan 0. Etap można oznaczyć jako gotowy, ale modelu nie da się wystawić.")
            : `<p class="text-sm">Na Allegro: <span class="font-medium">${offersText(offerCount(m))}</span>. ${sameSkip ? `Bez oferty: rozmiar ${skipped[0].list.join(", ")} we wszystkich kolorach.` : skipped.length ? `Bez oferty: ${skipped.map((x) => `${x.c.color} ${x.list.length === sizes.length ? "(wszystkie rozmiary)" : x.list.join(", ")}`).join("; ")}.` : "Każdy rozmiar będzie miał ofertę."}</p>`}`
          : '<p class="text-muted">Wybierz tabelę rozmiarów, żeby wpisać stany.</p>'}</div>`,
    ["Puste pola", "Wspólne", "Inne stany koloru", "Kolor z zerami", "Same zera", "Dołączony kolor"]);
  }

  function viewParams() {
    const m = M();
    const indexed = m.params.map((p, i) => ({ p, i }));
    // Pole raz pokazane w „Potrzebna odpowiedź” zostaje tam podczas pisania.
    m.params.forEach((p) => { if (p.state === "empty" && p.required) p.asked = true; if (p.state === "proposed") p.asked = false; });
    const ask = indexed.filter(({ p }) => p.asked);
    const proposed = indexed.filter(({ p }) => p.state === "proposed");
    const accepted = indexed.filter(({ p }) => !p.known && !p.asked && p.state !== "proposed");
    const control = ({ p, i }) => p.multi ? `<span class="row wrap">${p.options.map((o) => `<label class="row text-sm gap-1"><input type="checkbox" class="checkbox" data-field="param-multi" data-i="${i}" value="${o}" ${p.value.includes(o) ? "checked" : ""} ${o === p.options[0] ? `id="param-${i}"` : ""}>${o}</label>`).join("")}</span>`
      : p.options ? `<span class="grow">${select(`param-${i}`, p.value, p.options, { field: "param", placeholder: p.required ? "Wybierz" : "brak" })}</span>`.replace('data-field="param"', `data-field="param" data-i="${i}"`)
        : `<span class="row"><input class="input" style="width:6rem;height:2rem" inputmode="decimal" id="param-${i}" data-field="param" data-i="${i}" value="${esc(p.value)}" autocomplete="off">${p.unit ?? ""}</span>`;
    const name = (p) => `<span>${p.name}${p.required ? "" : '<br><span class="text-xs">opcjonalny</span>'}</span>`;
    const show = (p) => (p.multi ? p.value.join(", ") : `${p.value}${p.unit ? ` ${p.unit}` : ""}`);
    return card(2, m.newColorOnly ? `<div class="card"><div class="card-content b-props">${m.params.map((p) => `<div class="b-prop">${name(p)}<span>${esc(p.name === "Kolor" ? m.colors[0].color : show(p))}</span></div>`).join("")}</div></div>`
      : `${aiBar("params", { start: "Uzupełnij z AI", hint: "Na podstawie zdjęć, marki i koloru. Wypełnione pola zostaną bez zmian.", busy: "Uzupełniam parametry…", example: "np. to jest zamsz, nie skóra" })}
      ${ask.length && m.ai.params !== "busy" ? `<div class="card"><div class="card-header"><h2 class="card-title">${m.ai.params === "ready" ? "Potrzebna odpowiedź" : "Do wypełnienia"}</h2></div><div class="card-content">${ask.map((x) => `<div class="b-prop">${name(x.p)}${control(x)}${x.p.question && m.ai.params === "ready" ? `<span class="text-sm text-muted">${x.p.question}</span>` : ""}</div>`).join("")}</div></div>` : ""}
      ${proposed.length ? `<div class="card"><div class="card-header"><h2 class="card-title">Propozycje do sprawdzenia</h2><p class="card-description">Porównaj ze zdjęciami. Zmieniona wartość jest od razu przyjęta.</p></div><div class="card-content b-check b-bulk">
        <div class="b-check-photos">${["bok", "góra", "tył", "podeszwa"].map((view) => `<div class="f1-tile">${photo({ color: m.colors[0].color, view, cut: true })}</div>`).join("")}</div>
        <div class="b-props grow">${proposed.map((x) => `<div class="b-prop">${name(x.p)}${S.editParam === String(x.i) ? control(x) : `<span class="grow">${esc(show(x.p))}</span>${btn("param-edit", icon("pencil"), { cls: "btn-sm btn-ghost", data: `data-i="${x.i}"`, title: `Zmień: ${x.p.name}` })}${btn("param-ok", icon("check"), { cls: "btn-sm", data: `data-i="${x.i}"`, title: `Przyjmij: ${x.p.name}` })}`}</div>`).join("")}</div>
        <div class="b-check-ok">${btn("accept-params", `${icon("check-check")} Zaakceptuj ${plural(proposed.length, "propozycję", "propozycje", "propozycji")}`, { cls: "btn-important", id: "accept-params", data: "data-bulk" })}</div></div></div>` : ""}
      ${accepted.length && m.ai.params !== "busy" ? `<div class="card"><div class="card-header"><h2 class="card-title">${proposed.length || ask.length ? "Pozostałe" : "Parametry"}</h2></div><div class="card-content b-props">${accepted.map((x) => `<div class="b-prop">${name(x.p)}${control(x)}</div>`).join("")}</div></div>` : ""}
      <p class="text-sm text-muted">${icon("lock", "icon-sm")} Znane z importu: ${esc(nameOf(m))}, ${m.colors.length > 1 ? "kolory" : "kolor"} ${m.colors.map((c) => c.color).join(", ")}. Parametry są wspólne dla wszystkich kolorów.${m.tplId === "m2" ? " Gdy jeden kolor jest dla dziewczynki, a drugi dla chłopca, zaznacz obie wartości płci." : ""}</p>`,
    m.newColorOnly ? null : AI_MOCKS);
  }

  function viewTitle() {
    const m = M();
    const c = m.colors[S.color] ?? m.colors[0];
    const others = m.colors.filter((x) => x !== c);
    const length = c.title.length;
    const line = (x) => {
      const preview = c.title.trim() ? recolor(c.title, c.color, x.color) : "";
      const note = { copied: "skopiowany", own: "zmieniony osobno", ai: "z propozycji" }[x.titleFrom];
      return `<div class="b-prop">${thumb(x.color)}<div class="grow"><div class="text-sm text-muted">${x.color}${x.title && note ? ` · ${note}` : ""}</div>
        ${x.title ? `<span>${esc(x.title)}</span> <span class="text-sm ${x.title.length > F1.TITLE_MAX ? "text-destructive" : "text-muted"}">${x.title.length}/${F1.TITLE_MAX}</span>` : preview === null ? '<span class="text-sm">W tytule nie ma nazwy koloru. Po skopiowaniu będzie identyczny, popraw go osobno.</span>' : preview ? `<span class="text-muted">Po skopiowaniu: ${esc(preview)}</span>` : '<span class="text-muted">brak tytułu</span>'}</div>${btn("title-color", `${icon("pencil")} ${x.title ? "Zmień" : "Wpisz osobno"}`, { cls: "btn-sm btn-ghost", data: `data-i="${m.colors.indexOf(x)}"` })}</div>`;
    };
    return card(3, `<div class="card"><div class="card-content stack">
        <div class="row">${thumb(c.color)}<label class="label text-base" for="title">Tytuł: ${c.color}</label></div>
        <div><input class="input b-title-input" id="title" data-field="title" value="${esc(c.title)}" aria-invalid="${length > F1.TITLE_MAX}" autocomplete="off" placeholder="Wpisz tytuł albo wybierz propozycję">
          <div class="text-sm ${length > F1.TITLE_MAX ? "text-destructive" : "text-muted"}" style="margin-top:.35rem">${length}/${F1.TITLE_MAX} znaków${length > F1.TITLE_MAX ? ", Allegro nie przyjmie dłuższego" : ""}</div></div>
        ${c.proposals.length && m.ai.title !== "busy" ? `<div class="stack gap-2">${c.proposals.map((t, i) => `<button type="button" class="b-option" data-act="title-pick" data-i="${i}"><span>${esc(t)}</span><span class="text-sm text-muted">${t === c.title ? "wybrany" : `${t.length}/${F1.TITLE_MAX}`}</span></button>`).join("")}</div>` : ""}
        ${m.ai.title === "ready" && !c.proposals.length ? `<div>${btn("ai", `${icon("sparkles")} Zaproponuj tytuły`, { data: 'data-kind="title"' })}</div>` : aiBar("title", { start: "Zaproponuj tytuły", hint: "Trzy propozycje na podstawie parametrów i koloru.", busy: "Układam tytuły…", example: "np. dodaj, że są na rzep" })}
      </div></div>
      ${others.length ? `<div class="card"><div class="card-header"><h2 class="card-title">Pozostałe kolory</h2><div class="card-action">${btn("title-copy", `Kopiuj do pozostałych kolorów (${others.length})`, { off: !c.title.trim(), cls: others.some((x) => !x.title) ? "btn-important" : "" })}</div></div><div class="card-content">${others.map(line).join("")}</div></div>` : ""}`, AI_MOCKS);
  }

  function viewDesc() {
    const m = M();
    const proposed = m.desc.filter((d) => d.state === "proposed").length;
    const any = m.desc.some((d) => d.text);
    const rich = (text) => esc(text).replace(/\{(.+?)\}/g, '<span class="b-token">$1</span>');
    const body = m.newColorOnly ? "" : aiBar("desc", { start: "Wygeneruj opis", hint: "Cztery sekcje. Możesz też kliknąć sekcję i napisać ją ręcznie.", busy: "Piszę opis…", example: "np. krócej, bez wzmianki o sukience" });
    return card(4, `<div class="b-narrow stack">${body}<div class="b-bulk stack">
      <div class="card" style="gap:.25rem"><div class="card-content">${m.desc.map((d, i) => S.descOpen === i ? `<div class="b-section is-open"><label class="label" for="desc-${i}" style="margin-bottom:.5rem">${d.name}</label><textarea class="textarea" id="desc-${i}" data-field="desc" data-i="${i}" rows="4">${esc(d.text)}</textarea>
          <div class="row" style="margin-top:.5rem">${btn("desc-ok", `${icon("check")} ${d.state === "proposed" ? "Zaakceptuj sekcję" : "Zamknij"}`, { cls: "btn-sm btn-important", data: `data-i="${i}"` })}${btn("desc-again", `${icon("refresh-cw")} Wygeneruj ponownie`, { cls: "btn-sm btn-ghost", data: `data-i="${i}"` })}${btn("desc-prompt", `${icon("wand-sparkles")} Popraw z AI`, { cls: "btn-sm btn-ghost", data: `data-i="${i}"` })}</div></div>`
        : `<div class="b-section ${d.state === "proposed" ? "is-proposed" : ""}" role="button" tabindex="0" data-act="desc-open" data-i="${i}"><div class="row between"><span class="font-medium">${d.name}</span><span class="text-xs text-muted">${{ proposed: "propozycja", accepted: "przyjęta", empty: "pusta" }[d.state]}</span></div><p class="${d.text ? "" : "text-muted"}">${d.text ? rich(d.text) : "Kliknij, żeby napisać"}</p></div>`).join("")}</div></div>
      ${any ? '<p class="text-sm text-muted">Podświetlone słowa wstawią się same dla każdego koloru i rozmiaru.</p>' : ""}
      ${proposed ? `<div>${btn("accept-desc", `${icon("check-check")} Zaakceptuj ${plural(proposed, "sekcję", "sekcje", "sekcji")}`, { cls: "btn-important", id: "accept-desc", data: "data-bulk" })}</div>` : ""}</div></div>`, m.newColorOnly ? null : AI_MOCKS);
  }

  function viewPublish() {
    const m = M();
    const list = missing(m, 5);
    const full = !!m.sizeTable && !missing(m, 1).length;
    const count = full ? offerCount(m) : 0;
    const sizes = sizesOf(m);
    const gone = (s) => full && m.colors.every((c) => Number(stockOf(m, c, s)) === 0);
    const common = sizes.filter(gone);
    const TERMS = { shipping: "Dostawa", returns: "Zwroty", implied: "Reklamacje", warranty: "Gwarancja" };
    return card(5, `<div class="b-narrow stack gap-6">
      ${list.length ? alertBox("warn", "triangle-alert", `<span class="font-medium">Żeby wystawić model, załatw jeszcze ${list.length === 1 ? "1 sprawę" : things(list.length)}:</span><ul style="padding-left:1.1rem">${list.map((x, i) => `<li>${link("missing", esc(x.text), `data-i="${i}"`)}</li>`).join("")}</ul>`) : ""}
      ${full && count ? m.colors.filter((c) => !sizesWith(m, c, (v) => v > 0).length).map((c) => alertBox("warn", "triangle-alert", `Kolor ${c.color} ma we wszystkich rozmiarach stan 0. Opublikuje się razem z modelem, ale bez ofert, jak kolor wyprzedany.`)).join("") : ""}
      <div class="card"><div class="card-header"><h2 class="card-title">Cena dla całego modelu</h2><p class="card-description">${m.newColorOnly ? "Podpowiedziane z pierwszego wystawienia modelu, można je zmienić." : `Cena zakupu ${esc(m.purchasePrice) || "?"} zł, sugerowana ${esc(m.suggestedPrice) || "?"} zł.`}</p></div><div class="card-content row gap-6 wrap">
        ${Object.entries(F1.channels).map(([key, label]) => `<div class="field"><label class="label" for="price-${key}">${label} (zł)</label><input class="input" style="width:9rem" inputmode="decimal" id="price-${key}" data-field="price" data-key="${key}" value="${esc(m.prices[key])}" autocomplete="off"></div>`).join("")}</div></div>
      <div class="card"><div class="card-header"><h2 class="card-title">Warunki</h2><div class="card-action">${btn("terms", S.termsOpen ? "Zwiń" : "Zmień", { cls: "btn-sm" })}</div></div><div class="card-content">
        ${S.termsOpen ? `<div class="grid-2">${Object.entries(TERMS).map(([key, label]) => `<div class="field"><label class="label" for="term-${key}">${label}</label><select class="select" id="term-${key}" data-field="term" data-key="${key}">${F1.terms[key].map((o) => `<option ${o === m.terms[key] ? "selected" : ""}>${o}</option>`).join("")}</select></div>`).join("")}</div>`
          : `<p>${Object.entries(TERMS).map(([key, label]) => `${label}: ${m.terms[key]}`).join(" · ")}</p><p class="text-sm text-muted">Takie same jak przy ostatnim wystawieniu.</p>`}</div></div>
      <div class="card"><div class="card-header"><h2 class="card-title">Co się stanie</h2></div><div class="card-content b-facts">
        ${full ? `${count ? `<p>${icon("send", "icon-sm")} Na Allegro ${count === 1 ? "powstanie" : count % 10 > 1 && count % 10 < 5 && (count < 10 || count > 20) ? "powstaną" : "powstanie"} <span class="font-medium">${offersText(count)}</span>${m.newColorOnly ? " i dołączą do wystawionego modelu" : ""}. Model pojawi się też w sklepie i w Merchant Center.</p>` : '<p class="text-muted">Nie powstanie żadna oferta, bo wszystkie rozmiary mają stan 0.</p>'}
          ${common.length && count ? `<p>Bez oferty na Allegro: rozmiar ${common.join(", ")}${m.colors.length > 1 ? " we wszystkich kolorach" : ""}. W sklepie będzie widoczny, ale niedostępny.</p>` : ""}
          ${m.colors.map((c) => { const on = sizesWith(m, c, (v) => v > 0); const off = sizesWith(m, c, (v) => v === 0).filter((s) => !common.includes(s)); return `<div class="row">${thumb(c.color)}<div class="grow"><span class="font-medium">${c.color}</span>: ${on.length ? `rozmiary ${on.join(", ")}${off.length ? `, bez oferty ${off.join(", ")}` : ""}` : "bez ofert, wszystkie rozmiary mają stan 0. W sklepie ten kolor będzie ukryty, dopóki nie zwiększysz stanu."}<div class="text-sm text-muted">${esc(c.title) || "brak tytułu"}</div></div>${m.colors.length > 1 ? btn("defer", "Odłóż kolor", { cls: "btn-sm btn-ghost", data: `data-color="${c.id}"` }) : ""}</div>`; }).join("")}`
          : '<p class="text-muted">Listę ofert pokażemy, gdy wszystkie rozmiary będą miały wpisany stan.</p>'}</div></div></div>
      <div class="b-bar b-narrow"><span class="grow">${list.length ? left(list.length) : "Wystawianie trwa w tle. Potem dane zmienisz w edycji oferty."}</span>${btn("publish", `${icon("send")} ${count ? `Wystaw ${offersAcc(count)}` : "Wystaw"}`, { cls: "btn-important", off: !!list.length || isLocked(m, 5) })}</div>`,
    ["Braki", "Gotowe do wystawienia", "Kolor z samymi zerami", "Model z samymi zerami", "Odłożony kolor"]);
  }

  // ---------- Ekran: Wynik ----------

  function viewResult() {
    const m = M();
    const { pub } = m;
    const errors = pubErrors(m);
    const busy = pubBusy(m);
    const success = !busy && !errors.length;
    const ICON = { ok: "check", err: "circle-alert", run: "loader-circle", wait: "clock", skip: "x" };
    const WORD = { ok: "wystawiona", err: "błąd", run: "wystawiam", wait: "czeka", skip: "pominięty, stan 0" };
    const channel = (label, state) => `<div class="row">${icon(state === "ok" ? "check" : "loader-circle", state === "ok" ? "text-success" : "spin")} ${label}: ${state === "ok" ? "gotowe" : "w toku"}</div>`;
    const fixable = (o) => o.message.includes("Długość wkładki");
    const head = success ? `<div class="row">${icon("check-check", "icon-xl text-success")}<h1 class="text-2xl font-medium">${esc(titleOf(m))}: wystawione</h1></div><p>${offersText(pubDone(m))} na Allegro, sklep i Merchant Center. Model zniknął z wersji roboczych.</p>
        <div class="row">${btn("next", "Co dalej?", { cls: "btn-important" })}${btn("offers", "Zobacz oferty")}</div>`
      : `<div class="row between"><h1 class="text-2xl font-medium">${busy ? `Wystawiam: ${esc(titleOf(m))}` : `${esc(titleOf(m))}: ${offersText(errors.length)} do poprawy`}</h1>${btn("next", "Co dalej?", { cls: busy ? "btn-important" : "" })}</div>
        <div class="stack gap-2"><div class="b-progress"><div style="width:${(pubDone(m) / pubTotal(m)) * 100}%"></div></div><span class="text-sm text-muted">Wystawiono ${pubDone(m)} z ${pubTotal(m)}.${busy ? " Trwa w tle, możesz zamknąć kartę i pracować dalej." : " Wystawione oferty działają i nie powstaną drugi raz."}</span></div>`;
    return `${mocks(mockBox("Stan", ["W toku", "Sukces", "Częściowa porażka", "Ponawianie"]))}<div class="b-narrow stack gap-6">${head}
      ${errors.length ? `<div class="card"><div class="card-header"><h2 class="card-title">Do poprawy</h2><div class="card-action">${btn("retry-all", `${icon("refresh-cw")} Ponów wszystkie nieudane (${errors.length})`, { cls: "btn-important btn-sm", off: busy || errors.some((o) => fixable(o) && !o.fix) })}</div></div><div class="card-content b-facts">
        ${errors.map((o) => { const i = pub.offers.indexOf(o); return `<div class="row">${thumb(o.color)}<div class="grow"><span class="font-medium">${o.color}, rozmiar ${o.size}</span><p class="text-sm">${o.message}</p>
          ${fixable(o) ? `<div class="row" style="margin-top:.35rem"><label class="label" for="fix-${i}">Długość wkładki (cm)</label><input class="input" style="width:6rem;height:2rem" inputmode="decimal" id="fix-${i}" data-field="fix" data-i="${i}" value="${esc(o.fix ?? "")}" placeholder="np. 25,8" autocomplete="off"></div>` : ""}</div>${btn("retry", fixable(o) ? "Popraw i ponów" : "Ponów", { data: `data-i="${i}"`, off: busy || (fixable(o) && !o.fix) })}</div>`; }).join("")}</div></div>` : ""}
      <div class="card"><div class="card-content b-facts">${[...new Set(pub.offers.map((o) => o.color))].map((color) => `<div class="row"><div class="row" style="width:9rem">${thumb(color)}${color}</div><div class="row wrap">${pub.offers.filter((o) => o.color === color).map((o) => `<span class="b-size ${o.state}" title="${o.size}: ${WORD[o.state]}" aria-label="${o.size}: ${WORD[o.state]}">${o.size} ${icon(ICON[o.state], o.state === "run" ? "spin" : "")}</span>`).join("")}</div></div>`).join("")}
        ${channel("Sklep", pub.shop)}${channel("Merchant Center", pub.merchant)}
        ${pub.offers.some((o) => o.state === "skip") ? '<p class="text-sm text-muted">Przerywana ramka: rozmiar pominięty, bo ma stan 0.</p>' : ""}</div></div></div>`;
  }

  // ---------- Warstwy nad ekranem ----------

  function renderStatus() {
    const running = S.drafts.filter((m) => m.pub);
    $("#publish-status").innerHTML = S.screen === "wynik" ? "" : running.map((m) => btn("stage", `${icon(pubBusy(m) ? "loader-circle" : "circle-alert", pubBusy(m) ? "spin" : "text-destructive")} ${esc(titleOf(m))}: ${pubText(m)}`, { cls: pubBusy(m) ? "btn-sm btn-secondary" : "btn-sm btn-destructive", data: `data-id="${m.id}" data-stage="5"` })).join("")
      + S.notices.map((n) => `<span class="btn btn-sm btn-secondary">${icon("check")} ${esc(n.name)}: wystawiono ${offersAcc(n.count)} ${link("offers", "Zobacz")}<button type="button" data-act="notice-close" aria-label="Zamknij">${icon("x")}</button></span>`).join("");
  }
  function renderToast() {
    $("#toast").innerHTML = S.toast ? `<div><span>${esc(S.toast.text)}</span>${S.toast.undo ? btn("undo", `${icon("undo-2")} Cofnij`, { cls: "btn-sm" }) : ""}</div>` : "";
  }
  function viewJump() {
    const { mode, q, key, expanded } = S.jump;
    const m = M();
    return `<div class="dialog-overlay" data-layer="jump"><div class="dialog b-go" role="dialog" aria-modal="true" aria-labelledby="jump-title" id="jump-dialog" tabindex="-1" style="outline:none">
      <div class="row between"><h2 class="dialog-title" id="jump-title">${mode === "next" ? (stageNow() >= 0 && stageNow() < 5 && m?.done[stageNow()] ? `${STAGES[stageNow()]}: gotowe. Co dalej?` : "Co dalej?") : "Przejdź do"}</h2>${btn("jump-close", mode === "next" && stageNow() >= 0 ? `Zostań tutaj <span class="b-kbd">Esc</span>` : `Zamknij <span class="b-kbd">Esc</span>`, { cls: "btn-sm btn-ghost" })}</div>
      <input class="input" id="jump-q" data-field="jump-q" value="${esc(q)}" placeholder="Szukaj: kod, marka, kolor albo etap" aria-label="Szukaj" autocomplete="off">
      <div class="b-go-list">${jumpRows().map((b) => `<div class="b-go-label">${esc(b.title)}</div>${b.rows.map((r) => `<div class="b-go-row ${r.sub ? "sub" : ""}" ${r.key === key ? "data-highlighted" : ""}><button type="button" class="main" data-act="jump-take" data-key="${r.key}">${r.model ? thumb(r.m.colors[0]?.color) : icon(r.icon)}<span>${esc(r.label)}</span><span class="what">${esc(r.what)}</span></button>
        ${r.key === key ? '<span class="b-kbd" style="margin-right:.5rem">Enter</span>' : ""}${r.model ? btn("jump-expand", icon(expanded.includes(r.m.id) ? "chevron-down" : "chevron-right"), { cls: "btn-sm btn-ghost", data: `data-id="${r.m.id}"`, title: "Pokaż etapy" }) : ""}${r.model && S.open.includes(r.m.id) ? btn("card-close", icon("x"), { cls: "btn-sm btn-ghost", data: `data-id="${r.m.id}"`, title: "Zamknij kartę" }) : ""}</div>`).join("")}`).join("")}</div>
      <div class="row between text-sm text-muted"><span>Strzałki wybierają, Enter otwiera</span>${link("to-list", "Lista wersji roboczych")}</div></div></div>`;
  }
  function zoomItems() {
    if (S.zoom.kind === "import") return groupNow().photoIds.map((id) => ({ id, color: photoById[id].color, view: photoById[id].view, label: `${photoById[id].file}, ${photoById[id].time}` }));
    return M().colors.flatMap((c, ci) => c.photos.map((p) => ({ ...p, ci, color: p.shot ?? c.color, label: `${c.color}, ${p.view}` })));
  }
  function viewZoom() {
    const items = zoomItems();
    const i = Math.max(0, items.findIndex((p) => p.id === S.zoom.id));
    const p = items[i];
    const cut = !["processing", "error"].includes(p.status);
    const big = (opts, label) => `<div class="grow"><div class="f1-tile">${photo({ color: p.color, view: p.view, ...opts })}</div><p class="text-sm text-muted">${label}</p></div>`;
    return `<div class="dialog-overlay" data-layer="zoom"><div class="dialog b-zoom-dialog" role="dialog" aria-modal="true" aria-label="Podgląd zdjęcia" id="zoom-dialog" tabindex="-1" style="outline:none"><div class="row between"><h2 class="dialog-title">${p.label}</h2>${btn("zoom-close", icon("x"), { cls: "btn-sm btn-ghost", title: "Zamknij" })}</div>
      <div class="row ${S.dark ? "b-dark" : ""}" style="align-items:flex-start">${S.zoom.kind === "import" ? `<div style="width:70%;margin:auto">${big({}, "Surowe zdjęcie")}</div>` : `${big({ cut, bad: p.bad }, cut ? (p.status === "manual" ? "Podmienione ręcznie" : "Po obróbce") : "Jeszcze nieobrobione")}${big({}, "Surowe")}`}</div>
      <div class="row between"><div class="row">${btn("zoom-step", icon("chevron-left"), { data: 'data-step="-1"', title: "Poprzednie", off: i === 0 })}<span class="text-sm">${i + 1} z ${items.length}</span>${btn("zoom-step", icon("chevron-right"), { data: 'data-step="1"', title: "Następne", off: i === items.length - 1 })}</div>${S.zoom.kind === "card" && !isLocked(M(), 0) ? btn("zoom-swap", `${icon("upload")} Podmień plik`) : ""}</div></div></div>`;
  }
  function viewDialog() {
    const m = M();
    const c = m.colors.find((x) => x.id === S.dialog.color);
    return `<div class="dialog-overlay" data-layer="dialog"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="defer-title" id="defer-dialog" tabindex="-1" style="outline:none"><div class="dialog-header"><h2 class="dialog-title" id="defer-title">Odłożyć kolor ${c.color}?</h2>
      <p class="dialog-description">Powstanie osobna wersja robocza z tym kolorem. Wystawisz go dopiero po wystawieniu modelu ${esc(nameOf(m))}. Zdjęcia, tytuł i stany tego koloru przejdą razem z nim.</p></div>
      <div class="dialog-footer">${btn("dialog-close", "Anuluj", { cls: "btn-ghost" })}${btn("defer-ok", "Odłóż kolor", { cls: "btn-important", id: "defer-ok" })}</div></div></div>`;
  }
  function renderOverlay() {
    keepFocus(() => { $("#overlay").innerHTML = S.dialog ? viewDialog() : S.zoom ? viewZoom() : S.jump ? viewJump() : ""; });
  }
  function deferColor(m, colorId) {
    const c = m.colors.find((x) => x.id === colorId);
    const stock = Object.fromEntries(sizesOf(m).map((s) => [s, stockOf(m, c, s)]));
    const d = structuredClone(m);
    Object.assign(d, { id: uid("o"), colors: [structuredClone(c)], common: stock, except: {}, newColorOnly: true, parent: nameOf(m), waitingFor: m.id, revoked: {}, stockWarn: [], editing: null });
    d.done = { 0: !!m.done[0], 1: !!m.done[1], 2: true, 3: !!m.done[3], 4: true };
    m.colors = m.colors.filter((x) => x !== c);
    delete m.except[colorId];
    S.color = 0;
    S.drafts.splice(S.drafts.indexOf(m) + 1, 0, d);
    checkDone(m);
  }

  // ---------- Rysowanie ----------

  const views = { wystawianie: viewList, import: viewImport, zdjecia: viewPhotos, "dane-podstawowe": viewBasics, parametry: viewParams, tytul: viewTitle, opis: viewDesc, wystawienie: viewPublish, wynik: viewResult };
  const roots = {};
  document.querySelectorAll("[data-screen]").forEach((section, i) => { roots[[...Object.keys(views), "po-wystawieniu"][i]] = section; });
  F1.renderAfterPublish(roots["po-wystawieniu"]);

  // Przerysowanie nie może zabierać kursora: zapamiętuje pole i pozycję.
  function keepFocus(draw) {
    const el = document.activeElement;
    const id = el?.id;
    const range = el?.selectionStart !== undefined && el.tagName !== "SELECT" ? [el.selectionStart, el.selectionEnd] : null;
    draw();
    const next = id && document.getElementById(id);
    if (next && next !== document.activeElement) {
      next.focus({ preventScroll: true });
      if (range && range[0] !== null && next.setSelectionRange) try { next.setSelectionRange(...range); } catch { /* pole bez zaznaczania */ }
    }
  }
  function render() {
    const stage = stageNow();
    if (stage >= 0 && !M()) return applyScenario();
    if (S.screen === "import" && !S.imp) return applyScenario();
    if (S.screen === "wynik" && !M()?.pub) return applyScenario();
    const m = M();
    if (m && S.color >= m.colors.length) S.color = 0;
    Object.keys(views).forEach((key) => { if (key !== S.screen) roots[key].innerHTML = ""; }); // bez powtórzonych id w ukrytych ekranach
    if (views[S.screen]) keepFocus(() => { roots[S.screen].innerHTML = views[S.screen](); });
    document.querySelectorAll("[data-locked] :is(button, input, select, textarea)").forEach((x) => { if (!LOOK_ONLY.includes(x.dataset.act)) x.disabled = true; });
    // Zbiorcza akceptacja tylko wtedy, gdy wszystkie zatwierdzane wartości mieszczą się na ekranie.
    document.querySelectorAll("[data-bulk]").forEach((x) => {
      if (x.closest(".b-bulk").offsetHeight <= window.innerHeight - 170) return;
      x.disabled = true;
      x.insertAdjacentHTML("afterend", ' <span class="text-sm text-muted">Nie wszystko mieści się na ekranie. Przyjmij propozycje pojedynczo.</span>');
    });
    renderStatus();
    renderOverlay();
  }

  // ---------- Przykłady dla wejścia z paska makiety ----------

  function baseDrafts() {
    const other = (id) => F1.otherDrafts.find((d) => d.id === id);
    const fromOther = (id, stages, partial) => {
      const d = other(id);
      const m = makeModel(id, templateForBrand(d.brand), { brand: d.brand, code: d.code, colors: d.colors.map((c) => makeColor(c)), editing: d.editing && { user: d.editing.user, stage: STAGES.indexOf(d.editing.stage) } });
      finish(m, ...stages);
      partial?.(m);
      return m;
    };
    S.drafts = [
      fromOther("d4", [0, 2, 3], (m) => { fill(m, 1); m.except = {}; m.common["44"] = ""; }),
      fromOther("d1", [0, 1], (m) => { fill(m, 2); Object.assign(m.params.find((p) => p.name === "Materiał wkładki"), { value: "", state: "empty" }); }),
      fromOther("d2", [0, 1, 2, 3, 4]),
      fromOther("d3", [], (m) => { m.colors[0].photos[3].status = "error"; m.colors[0].seen = true; }),
    ];
    const old = makeImport([{ id: "x1", photoIds: F1.photos.slice(7, 13).map((p) => p.id) }, { id: "x2", photoIds: F1.photos.slice(13, 19).map((p) => p.id) }, { id: "x3", photoIds: F1.photos.slice(25, 31).map((p) => p.id) }, { id: "x4", photoIds: F1.photos.slice(43, 47).map((p) => p.id) }], F1.unfinishedImport.label);
    Object.assign(old, { uploaded: 48, total: 22, cut: 22, models: { a: { brand: "Lavora", code: "14460", decision: "" }, b: { brand: "Mikado", code: "", decision: "" } } });
    Object.assign(old.groups[0], { answer: "new", model: "a", color: "czarny", checked: true });
    Object.assign(old.groups[1], { answer: "other", model: "a", color: "beżowy", checked: true });
    Object.assign(old.groups[2], { answer: "new", model: "b", color: "granatowy", skipped: true });
    old.at = 3;
    Object.assign(S, { imports: [old], imp: null, notices: [], fresh: [], finished: null, color: 0, sel: "", save: "saved", lock: "", jump: null, zoom: null, dialog: null, filter: "", listState: "Lista", descOpen: -1, promptFor: "", termsOpen: false, editParam: "", mock: "" });
  }
  // Cztery modele z importu, pierwszy otwarty i doprowadzony do wybranego etapu.
  function seedModels(stage) {
    baseDrafts();
    const [m1, m2, m3] = ["m1", "m2", "m3"].map((id) => makeModel(id, id));
    const m4 = inherit(makeModel("m4", "m4"), "Lavora 15310");
    m1.colors[1].photos[3].bad = true;
    for (let i = 0; i < stage; i++) finish(m1, i);
    finish(m2, 0);
    S.drafts.unshift(m1, m2, m3, m4);
    Object.assign(S, { cur: "m1", open: ["m1", "m2", "m3"] });
    return m1;
  }
  function seedResult() {
    const m = seedModels(5);
    fill(m, 5);
    publish(m);
    m.pub.paused = true;
    m.pub.offers.forEach((o) => { if (o.state === "skip") return; const e = F1.publishErrors.find((x) => x.color === o.color && x.size === o.size); o.state = e ? "err" : "ok"; if (e) o.message = e.message; });
    Object.assign(m.pub, { shop: "ok", merchant: "ok", failOnce: false });
    setTimeout(() => { m.pub.paused = S.mock === "W toku" || S.mock === "Ponawianie"; }, 400);
  }
  const scenarios = {
    wystawianie() { baseDrafts(); },
    import() { baseDrafts(); S.imp = makeImport(F1.initialGroups); S.imports.push(S.imp); exampleGroup(); },
    zdjecia() { seedModels(0).colors[0].seen = true; },
    "dane-podstawowe"() { const m = seedModels(1); fill(m, 1); m.common["40"] = ""; m.common["41"] = ""; },
    parametry() { setAi(seedModels(2), "params", "Propozycja"); },
    tytul() { const m = seedModels(3); setAi(m, "title", "Propozycja"); m.colors[0].title = m.colors[0].proposals[0]; },
    opis() { setAi(seedModels(4), "desc", "Propozycja"); },
    wystawienie() { const m = seedModels(5); fill(m, 5); },
    wynik: seedResult,
    "po-wystawieniu": baseDrafts,
  };
  function applyScenario() { Object.assign(S, { toast: null, dark: false }); renderToast(); scenarios[S.screen]?.(); render(); }

  // ---------- Akcje ----------

  const current = () => M().colors[S.color];
  const photoAt = () => current().photos.findIndex((p) => p.id === S.sel);
  function movePhoto(from, to) { const { photos } = current(); photos.splice(to, 0, ...photos.splice(from, 1)); touch(); }
  function moveTo(target, ids) {
    const imp = S.imp;
    const g = groupNow();
    undoable(`Przeniesiono: ${photosText(ids.length)}`, () => {
      imp.groups.forEach((x) => { if (x !== target) x.photoIds = x.photoIds.filter((id) => !ids.includes(id)); });
      if (target === "new") imp.groups.splice(imp.at + 1, 0, newGroup(ids));
      else target.photoIds = [...new Set([...target.photoIds, ...ids])].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
      const stay = imp.groups.filter((x) => x.photoIds.length).indexOf(g);
      cleanImport();
      if (stay >= 0) imp.at = stay;
    });
  }
  function selectedOr(id) { return S.imp.sel.includes(id) ? [...S.imp.sel] : [id]; }
  function swapPhoto(p) { Object.assign(p, { status: "manual", bad: false }); touch(); toast("Podmieniono na plik wycięty ręcznie (makieta pomija wybór pliku)."); }

  const actions = {
    noop() { return false; },
    mock(d) { S.mock = d.name; mockActions[S.screen]?.(d.name); },
    "mock-save"(d) { S.mock = d.name; S.lock = d.name === "Edytuje ktoś inny" ? "Anna" : ""; S.save = { Zapisywanie: "saving", "Błąd zapisu": "error" }[d.name] ?? "saved"; },
    "mock-fill"() { fill(M(), stageNow()); touch(); },
    undo() { S.toast?.undo?.(); renderToast(); },
    "notice-close"() { S.notices = []; },
    offers() { go("po-wystawieniu"); return false; },
    "retry-save"() { S.save = "saved"; S.mock = ""; },

    "start-import"() { startImport(); return false; },
    resume(d) { S.imp = S.imports.find((i) => i.id === d.id); if (S.imp.view === "group" && groupNow()?.checked) nextGroup(); go("import"); return false; },
    open(d) { const m = M(d.id); openStage(d.id, m.pub ? 5 : nextMatter(m).stage); return false; },
    stage(d) { openStage(d.id, Number(d.stage)); return false; },
    matter(d) { const x = nextMatter(M(d.id)); openStage(d.id, x.stage, x.field, x.stage === 0 ? Math.max(0, M(d.id).colors.findIndex((c) => c.photos.some((p) => p.status === "error"))) : undefined); return false; },
    "to-list"() { go("wystawianie"); return false; },

    // Import
    group(d) { openGroup(Number(d.i)); },
    overview() { if (S.imp.view === "overview") openGroup(S.imp.at); else Object.assign(S.imp, { view: "overview", sel: [], picked: {} }); },
    "leave-import"() { toast("Import jest zapisany. Wrócisz do niego z tej listy."); go("wystawianie"); return false; },
    "add-photos"() { toast("Dodane zdjęcia utworzą nowe grupy na końcu. Sprawdzone grupy się nie zmienią."); },
    "show-error"() { openGroup(S.imp.groups.findIndex((g) => g.photoIds.includes("p33"))); },
    "retry-file"() { S.imp.fileError = false; },
    "skip-file"() { S.imp.fileError = false; undoable("Pominięto plik DSC_4133.JPG", () => { S.imp.groups.forEach((g) => (g.photoIds = g.photoIds.filter((id) => id !== "p33"))); cleanImport(); }); },
    pick(d, event) {
      const imp = S.imp;
      const ids = groupNow().photoIds;
      const i = ids.indexOf(d.id);
      if (event.shiftKey && imp.last >= 0) imp.sel = ids.slice(Math.min(i, imp.last), Math.max(i, imp.last) + 1);
      else { imp.sel = imp.sel.includes(d.id) ? imp.sel.filter((x) => x !== d.id) : ids.filter((x) => x === d.id || imp.sel.includes(x)); imp.last = i; }
    },
    "clear-sel"() { S.imp.sel = []; },
    "zoom-import"(d) { S.zoom = { kind: "import", id: d.id }; },
    split() {
      const g = groupNow();
      const from = g.photoIds.indexOf(S.imp.sel[0]);
      undoable("Grupa podzielona. Druga część jest następna w kolejce.", () => { S.imp.groups.splice(S.imp.at + 1, 0, newGroup(g.photoIds.splice(from))); S.imp.sel = []; g.checked = false; });
    },
    "move-prev"() { moveTo(S.imp.groups[S.imp.at - 1], [...S.imp.sel]); },
    "move-next"() { moveTo(S.imp.groups[S.imp.at + 1], [...S.imp.sel]); },
    "take-prev"() { const prev = S.imp.groups[S.imp.at - 1]; moveTo(groupNow(), [prev.photoIds.at(-1)]); },
    "remove-photos"() { const ids = [...S.imp.sel]; undoable(`Usunięto: ${photosText(ids.length)}`, () => { groupNow().photoIds = groupNow().photoIds.filter((id) => !ids.includes(id)); cleanImport(); }); },
    "drop-group"() { undoable("Grupa usunięta z importu", () => { S.imp.groups.splice(S.imp.at, 1); cleanImport(); nextGroup(); }); },
    "ask-again"() { S.imp.asking = true; },
    answer(d) {
      const g = groupNow();
      S.imp.asking = false;
      dropUndo();
      if (d.value === "same") { undoable("Dołączono do poprzedniego koloru", mergeWithPrev); return; }
      if (g.answer === d.value) return;
      const prev = S.imp.groups[S.imp.at - 1];
      Object.assign(g, { answer: d.value, checked: false, skipped: false, model: d.value === "new" ? addModel() : d.value === "other" ? prev.model : "" });
      for (const id of Object.keys(S.imp.models)) if (!S.imp.groups.some((x) => x.model === id)) delete S.imp.models[id];
      setTimeout(() => focusField({ new: "brand", other: "color", earlier: "earlier" }[d.value]), 0);
    },
    decide(d) { dropUndo(); modelOfGroup(groupNow()).decision = d.value; },
    "join-twin"(d) { Object.assign(groupNow(), { answer: "earlier", model: d.model }); },
    "merge-twin"() { const g = groupNow(); const twin = twinColor(g); undoable("Grupy połączone", () => { twin.photoIds = [...twin.photoIds, ...g.photoIds].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))); g.photoIds = []; cleanImport(); nextGroup(); }); },
    "skip-group"() { dropUndo(); const g = groupNow(); g.skipped = true; g.checked = false; nextGroup(); },
    "group-ok"() { const g = groupNow(); if (groupMissing(g).length) return; dropUndo(); Object.assign(g, { checked: true, skipped: false }); nextGroup(); document.activeElement?.blur(); },
    approve() { approveImport(); return false; },

    // Przechodzenie
    jump() { openJump("go"); return false; },
    next() { openJump("next"); return false; },
    "jump-close"() { closeJump(); return false; },
    "jump-take"(d) { takeJump(d.key); return false; },
    "jump-expand"(d) { const list = S.jump.expanded; S.jump.expanded = list.includes(d.id) ? list.filter((x) => x !== d.id) : [...list, d.id]; },
    "card-close"(d) { S.open = S.open.filter((id) => id !== d.id); },
    done() { markDone(); return false; },
    missing(d) {
      const m = M();
      const x = missing(m, stageNow())[Number(d.i)];
      if (!x) return false;
      if (x.go === "parent") { openStage(m.waitingFor, nextMatter(M(m.waitingFor)).stage); return false; }
      if (x.stage !== undefined) { const first = missing(m, x.stage)[0]; openStage(m.id, x.stage, first?.field); return false; }
      if (x.color !== undefined) { S.color = x.color; const bad = current().photos.find((p) => p.status === "error"); if (bad) S.sel = bad.id; }
      if (x.field.startsWith("desc-")) S.descOpen = Number(x.field.slice(5));
      setTimeout(() => focusField(x.field), 0);
    },

    // Zdjęcia
    color(d) { S.color = Number(d.i); S.sel = ""; current().seen = true; window.scrollTo(0, 0); touch(); },
    photo(d) { S.sel = S.sel === d.id ? "" : d.id; },
    dark() { S.dark = !S.dark; },
    "photo-retry"() { const p = current().photos[photoAt()]; p.status = "processing"; setTimeout(() => { p.status = "cut"; render(); }, 1200); },
    "photo-swap"() { swapPhoto(current().photos[photoAt()]); },
    "photo-first"() { movePhoto(photoAt(), 0); },
    "photo-left"() { movePhoto(photoAt(), photoAt() - 1); },
    "photo-right"() { movePhoto(photoAt(), photoAt() + 1); },
    "photo-delete"() { undoable("Usunięto zdjęcie", () => { current().photos.splice(photoAt(), 1); S.sel = ""; checkDone(M()); }); },
    "ai-photo"() { toast("Zdjęcia AI projektuje osobna funkcja (F5). Propozycja pojawi się tutaj i trafi do koloru dopiero po akceptacji."); },
    zoom(d) { S.zoom = { kind: "card", id: d.id }; setTimeout(() => $("#zoom-dialog")?.focus(), 0); },
    "zoom-step"(d) { stepZoom(Number(d.step)); },
    "zoom-swap"() { swapPhoto(M().colors.flatMap((c) => c.photos).find((p) => p.id === S.zoom.id)); },
    "zoom-close"() { S.zoom = null; },
    defer(d) { S.dialog = { color: d.color }; setTimeout(() => $("#defer-ok")?.focus(), 0); },
    "dialog-close"() { S.dialog = null; },
    "defer-ok"() { const m = M(); const id = S.dialog.color; S.dialog = null; undoable(`Kolor ${m.colors.find((c) => c.id === id).color} czeka w osobnej wersji roboczej`, () => deferColor(m, id)); },

    // Dane podstawowe
    except(d) { M().except[d.color] = {}; setTimeout(() => focusField(`stock-${d.color}-${sizesOf(M())[0]}`), 0); },
    "no-except"(d) { undoable("Przywrócono stany wspólne", () => { delete M().except[d.color]; checkDone(M()); }); },
    zeros(d) { M().except[d.color] = Object.fromEntries(sizesOf(M()).map((s) => [s, "0"])); touch(); },
    "stock-ok"() { M().stockWarn = []; touch(); },

    // Propozycje AI
    ai(d) { generate(d.kind); return false; },
    "prompt-open"(d) { S.promptIndex = undefined; S.promptFor = d.kind; S.prompt = ""; S.descOpen = -1; setTimeout(() => focusField("prompt"), 0); },
    "prompt-close"() { S.promptFor = ""; S.promptIndex = undefined; },
    "param-edit"(d) { S.editParam = d.i; setTimeout(() => focusField(`param-${d.i}`), 0); },
    "param-ok"(d) { M().params[d.i].state = "accepted"; touch(); },
    "accept-params"() { M().params.forEach((p) => { if (p.state === "proposed") p.state = "accepted"; }); S.editParam = ""; touch(); },
    "title-pick"(d) { const c = current(); Object.assign(c, { title: c.proposals[d.i], titleFrom: "ai" }); touch(); },
    "title-color"(d) { S.color = Number(d.i); S.promptFor = ""; setTimeout(() => focusField("title"), 0); },
    "title-copy"() {
      const c = current();
      const others = M().colors.filter((x) => x !== c);
      undoable(`Skopiowano tytuł do ${others.length} ${others.length === 1 ? "koloru" : "kolorów"}`, () => others.forEach((x) => Object.assign(x, { title: recolor(c.title, c.color, x.color) ?? c.title, titleFrom: "copied" })));
    },
    "desc-open"(d) { S.descOpen = Number(d.i); setTimeout(() => focusField(`desc-${d.i}`), 0); },
    "desc-ok"(d) { const s = M().desc[d.i]; if (s.text.trim()) s.state = "accepted"; S.descOpen = -1; touch(); },
    "desc-again"(d) { S.descOpen = -1; generate("desc", "", Number(d.i)); return false; },
    "desc-prompt"(d) { S.promptFor = "desc"; S.promptIndex = Number(d.i); S.descOpen = -1; setTimeout(() => focusField("prompt"), 0); },
    "accept-desc"() { M().desc.forEach((s) => { if (s.state === "proposed") s.state = "accepted"; }); S.descOpen = -1; touch(); },

    // Wystawienie i wynik
    terms() { S.termsOpen = !S.termsOpen; },
    publish() { const m = M(); if (missing(m, 5).length) return false; S.notices = []; publish(m); go("wynik"); return false; },
    retry(d) { retryOffers([M().pub.offers[d.i]]); },
    "retry-all"() { retryOffers(pubErrors(M())); },
  };
  function retryOffers(list) { const m = M(); list.forEach((o) => (o.state = "wait")); m.pub.paused = false; m.pub.failOnce = false; setTimeout(() => tickPublish(m.id), 400); }
  function stepZoom(step) {
    const items = zoomItems();
    const next = items[items.findIndex((p) => p.id === S.zoom.id) + step];
    if (!next) return;
    S.zoom.id = next.id;
    if (next.ci !== undefined) { S.color = next.ci; current().seen = true; }
  }

  // Pola: zmieniają stan, potem wspólne sprawdzenie „Gotowe”, zapis i przerysowanie.
  const fields = {
    filter(v) { S.filter = v; },
    "jump-q"(v) { S.jump.q = v; S.jump.key = jumpRows()[0]?.rows[0]?.key ?? ""; },
    prompt(v) { S.prompt = v; },
    brand(v) { Object.assign(modelOfGroup(groupNow()), { brand: v, decision: "" }); },
    code(v) { Object.assign(modelOfGroup(groupNow()), { code: v, decision: "" }); },
    earlier(v) { groupNow().model = v; },
    "g-color"(v) { groupNow().color = v; },
    "g-extra"(v) { groupNow().extra = v; },
    "g-shade"(v) { groupNow().shade = v; },
    "move-to"(v) { if (v) moveTo(v === "new" ? "new" : S.imp.groups.find((g) => g.id === v), [...S.imp.sel]); },
    "pick-model"(v, el) { S.imp.picked[el.dataset.id] = el.checked; },
    purchasePrice(v) { M().purchasePrice = v; },
    suggestedPrice(v) { const m = M(); m.suggestedPrice = v; if (!m.posOwn && !m.newColorOnly) m.prices.POS = v; },
    sizeTable(v) { const m = M(); m.sizeTable = v; },
    stock(v, el) {
      const m = M();
      const value = v.replace(/\D/g, "");
      if (el.dataset.color) m.except[el.dataset.color][el.dataset.size] = value; else m.common[el.dataset.size] = value;
    },
    param(v, el) { const p = M().params[el.dataset.i]; p.value = v; p.state = v ? "accepted" : "empty"; },
    "param-multi"(v, el) { const p = M().params[el.dataset.i]; p.value = el.checked ? [...p.value, v] : p.value.filter((x) => x !== v); p.state = p.value.length ? "accepted" : "empty"; },
    title(v) { const c = current(); c.titleFrom = v ? "own" : ""; c.title = v; },
    desc(v, el) { const s = M().desc[el.dataset.i]; s.text = v; s.state = v.trim() ? "accepted" : "empty"; },
    price(v, el) { const m = M(); m.prices[el.dataset.key] = v; if (el.dataset.key === "POS") m.posOwn = true; },
    term(v, el) { M().terms[el.dataset.key] = v; },
    fix(v, el) { M().pub.offers[el.dataset.i].fix = v; },
  };

  // ---------- Zdarzenia ----------

  let fromToolbar = false;
  document.addEventListener("click", (event) => { if (event.target.closest(".mockup-toolbar button")) fromToolbar = true; }, true);
  document.addEventListener("mockup:screen", () => {
    const section = document.querySelector("[data-screen].mockup-active");
    const first = !S.screen;
    const before = S.screen;
    S.screen = Object.keys(roots).find((key) => roots[key] === section);
    if (!first && before === S.screen && !fromToolbar && !own) return;
    const sample = first || fromToolbar;
    fromToolbar = false;
    own = false;
    if (sample) applyScenario(); else render();
  });

  const LOOK_ONLY = ["zoom", "color", "dark", "title-color"]; // dostępne także w podglądzie cudzego etapu
  function run(el, event) {
    if (el.closest("[data-locked]") && !LOOK_ONLY.includes(el.dataset.act)) return;
    if (actions[el.dataset.act]?.(el.dataset, event) !== false) render();
  }
  document.addEventListener("click", (event) => {
    const layer = event.target.dataset?.layer;
    if (layer === "jump") return closeJump();
    if (layer) { S.zoom = null; S.dialog = null; return render(); }
    const el = event.target.closest("[data-act]");
    if (el) run(el, event);
  });
  document.addEventListener("input", (event) => {
    const el = event.target;
    const field = el.dataset.field;
    if (!fields[field]) return;
    if (!["jump-q", "move-to", "filter", "pick-model"].includes(field)) dropUndo();
    fields[field](el.value, el);
    if (field === "jump-q") return renderOverlay();
    if (stageNow() >= 0) { checkDone(M()); if (field !== "prompt") touch(); }
    render();
  });
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    if (event.target.dataset.form !== "prompt" || !S.prompt.trim()) return;
    const index = S.promptIndex ?? -1;
    S.promptIndex = undefined;
    generate(S.promptFor, S.prompt, index);
  });
  document.addEventListener("keydown", (event) => {
    const { key } = event;
    const el = event.target;
    const typing = ["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName) && el.type !== "checkbox";
    if (S.jump) {
      if (key === "Escape") { event.preventDefault(); closeJump(); }
      if (key === "ArrowDown" || key === "ArrowUp") { event.preventDefault(); moveJump(key === "ArrowDown" ? 1 : -1); }
      if (key === "Enter" && (el.tagName !== "BUTTON")) { event.preventDefault(); takeJump(S.jump.key); }
      return;
    }
    if (S.zoom) {
      if (key === "Escape") S.zoom = null; else if (key === "ArrowLeft") stepZoom(-1); else if (key === "ArrowRight") stepZoom(1); else return;
      return render();
    }
    if (S.dialog) { if (key === "Escape") { S.dialog = null; render(); } return; }
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === "k" && stageNow() >= 0) { event.preventDefault(); return openJump("go"); }
    if ((event.ctrlKey || event.metaKey) && key === "Enter" && stageNow() >= 0) { event.preventDefault(); return markDone(); }
    if ((key === "Enter" || key === " ") && el.matches("[role=button][data-act]")) { event.preventDefault(); return run(el, event); }
    if (S.screen === "dane-podstawowe" && key === "Enter" && el.dataset.field === "stock") { // Enter schodzi do następnego rozmiaru
      const all = [...document.querySelectorAll(`[data-field=stock][data-color="${el.dataset.color}"]`)];
      const next = all[all.indexOf(el) + 1];
      event.preventDefault();
      next?.focus();
      next?.select();
      return;
    }
    if (S.screen === "import" && S.imp?.view === "group") {
      if (key === "Enter" && el.tagName === "INPUT" && !groupMissing(groupNow()).length) { event.preventDefault(); actions["group-ok"](); return render(); }
      if (typing || event.ctrlKey || event.altKey) return;
      if (key === "Enter" && el.tagName !== "BUTTON" && !groupMissing(groupNow()).length) { actions["group-ok"](); return render(); }
      if (/^[1-4]$/.test(key)) document.querySelectorAll(".b-answer")[Number(key) - 1]?.click();
    }
  });

  // Przeciąganie: pliki na ekran „Wystawianie”, zdjęcia na okładki grup i zmiana kolejności w etapie Zdjęcia.
  let dragged = "";
  document.addEventListener("dragstart", (event) => {
    const tile = event.target.closest?.(".b-tile");
    if (!tile) return;
    dragged = tile.dataset.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", dragged);
  });
  document.addEventListener("dragend", () => { dragged = ""; document.querySelectorAll(".is-over").forEach((x) => { if (!x.classList.contains("b-page-over")) x.classList.remove("is-over"); }); });
  document.addEventListener("dragover", (event) => {
    const target = event.target.closest?.("[data-drop]");
    document.querySelectorAll("[data-drop].is-over").forEach((x) => x.classList.toggle("is-over", x === target));
    if (dragged) { if (target) target.classList.add("is-over"); if (target || S.screen === "zdjecia") event.preventDefault(); return; }
    if (S.screen === "wystawianie") { event.preventDefault(); if (S.listState !== "Przeciąganie") { S.listState = "Przeciąganie"; render(); } }
  });
  document.addEventListener("dragleave", (event) => { if (!dragged && !event.relatedTarget && S.screen === "wystawianie") { S.listState = "Lista"; render(); } });
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    if (!dragged) { if (S.screen === "wystawianie") { S.listState = "Lista"; startImport(); } return; }
    const target = event.target.closest("[data-drop]");
    if (S.screen === "import" && target) { const g = S.imp.groups.find((x) => x.id === target.dataset.drop); if (g) moveTo(g, selectedOr(dragged)); }
    if (S.screen === "zdjecia" && !isLocked(M(), 0)) {
      const over = event.target.closest(".b-tile")?.dataset.id;
      const { photos } = current();
      if (over && over !== dragged) movePhoto(photos.findIndex((p) => p.id === dragged), photos.findIndex((p) => p.id === over));
    }
    dragged = "";
    render();
  });
})();
