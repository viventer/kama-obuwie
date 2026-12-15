// Wariant D: połączenie A (karta, zdjęcia, dane podstawowe, opis, wystawienie), B (parametry, tytuł) i C (import).
// Cały stan jest w S (pamięć strony). Zdarzenie zmienia S, a render() rysuje bieżący ekran od nowa.
(() => {
  const { photo, icon, STAGES, TITLE_MAX, isEmpty } = F1;
  const SCREENS = ["Wystawianie", "Import", ...STAGES, "Wynik", "Po wystawieniu"];
  const PUBLISH = 5; // indeks etapu „Wystawienie”
  const byId = new Map(F1.photos.map((p) => [p.id, p]));
  const COLORS = [...new Set([...Object.keys(F1.HEX), "czerwony", "fioletowy", "niebieski", "pomarańczowy", "srebrny", "wielokolorowy", "złoty", "żółty"])].sort((a, b) => a.localeCompare(b, "pl"));
  const EXTRAS = COLORS.filter((c) => c !== "wielokolorowy");
  const SHADES = ["bordowy", "butelkowa zieleń", "camel", "ecru", "grafitowy", "khaki", "koniakowy", "kremowy", "miętowy", "pudrowy róż", "turkusowy"];
  // Tabele rozmiarów: nazwa -> { accuracy, rows: [[rozmiar, długość wkładki]] }. W bazie jest ich kilkadziesiąt.
  const range = (from, to, length, step = 0.5) => Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), length + i * step]);
  const TABLES = {
    "Damskie 36–41": range(36, 41, 23), "Dziecięce 25–30": range(25, 30, 16), "Męskie 41–46": range(41, 46, 26.5),
    "Badoxx męskie 40–46": range(40, 46, 26), "Befado dziecięce 20–25": range(20, 25, 13), "Damskie 35–42 tęgie": range(35, 42, 22.5),
    "Haver męskie 40–45": range(40, 45, 26.5), "Kapcie damskie 36–41": range(36, 41, 23.5), "Klapki EVA męskie 41–46": range(41, 46, 27),
    "Lavora botki 36–41": range(36, 41, 23.5), "Lavora sneakersy 36–41": range(36, 41, 23.3), "Mariusz męskie 39–45": range(39, 45, 25.5),
    "Mikado dziecięce 25–30": range(25, 30, 16.2), "Mikado dziecięce 31–36": range(31, 36, 19.5), "Torven męskie 41–46": range(41, 46, 26.8),
    "Klapki podwójne 36-37–40-41": [["36-37", 24], ["38-39", 25], ["40-41", 26.5]],
  };
  // Producenci odpowiedzialni z konta Allegro i ostatnio użyty przy marce.
  const DEFAULT_PRODUCER = "Wolka24Hurt.eu";
  const PRODUCERS = ["Lavora Footwear", "Mikado Kids", "Torven", DEFAULT_PRODUCER];
  const BRAND_PRODUCER = { lavora: "Lavora Footwear", mikado: "Mikado Kids", torven: "Torven" };
  // Lista jak availableProductFeatures w kodzie.
  const FEATURES = ["lekkie", "wodoodporne", "oddychające", "antypoślizgowe", "elastyczne", "szerokie", "wąskie", "stabilne", "sztywny zapiętek", "zdrowotne", "z wkładką ortopedyczną", "polski producent", "miękkie wnętrze", "miękka wkładka", "ocieplane", "ciepłe", "na co dzień", "eleganckie"];
  const SAMPLE_FEATURES = { m1: ["lekkie", "antypoślizgowe", "miękka wkładka", "na co dzień"], m2: ["lekkie", "oddychające", "elastyczne", "na co dzień"], m3: ["eleganckie"], m4: ["ocieplane", "ciepłe", "stabilne"] };
  const TITLE_MIN = 12;
  const MERCHANT_MAX = 140;
  const FILE_HINT = "JPEG, PNG albo WebP, do 30 MB";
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
  // Markę wpisuje się ręcznie, więc wielkość liter i spacje na końcach nie mają znaczenia.
  const brandKey = (brand) => brand.trim().toLowerCase();
  const sameCode = (a, b) => brandKey(a.brand) === brandKey(b.brand) && F1.normalizeCode(a.code) === F1.normalizeCode(b.code);
  const sameColor = (a, b) => a.color === b.color && (a.extra || "") === (b.extra || "") && (a.shade || "") === (b.shade || "");
  const colorLabel = (c) => [c.color, c.shade, c.extra].filter(Boolean).join(", ") || "bez koloru";
  // Nazwa wariantu w ofertach, jak getColorVariantName w kodzie. Dwa kolory modelu nie mogą mieć tej samej.
  const variantName = (c) => [c.shade || c.color, c.extra].filter(Boolean).join("-");
  // Allegro dostaje „tytuł + spacja + rozmiar”, najwyżej 75 znaków.
  const titleMax = (d) => Math.min(TITLE_MAX, 75 - 1 - Math.max(0, ...d.sizes.map((s) => s.length)));
  const fmt = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
  // Formy koloru: biały, biała, białe, białym.
  const inflect = (color, ending) => color.slice(0, -1) + ending;

  // Przycisk. data trafia do data-*, obsługa jest w ACTIONS[act].
  const btn = (act, label, { data = {}, ic = "", cls = "", off = false, title = "" } = {}) =>
    `<button type="button" class="btn ${cls}" data-act="${act}" ${attrs(data)} ${off ? "disabled" : ""} ${title ? `title="${title}" aria-label="${String(label).replace(/<[^>]*>/g, "") || title}"` : ""}>${ic ? icon(ic) : ""}${label}</button>`;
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
  // Parametry wspólne modelu. ask: AI nie zna odpowiedzi i pyta użytkownika.
  const YES_NO_FUR = ["brak", "futerko", "filc", "polar"];
  const PARAMS = [
    { name: "Kategoria", required: true, options: CATEGORIES },
    { name: "Płeć", required: true, multi: true, options: ["damskie", "męskie", "dziewczynki", "chłopcy"] },
    { name: "Materiał zewnętrzny", required: true, options: ["skóra naturalna", "skóra ekologiczna", "tkanina", "zamsz"], ask: "Na zdjęciach skóra naturalna i ekologiczna wyglądają tak samo. Która to?" },
    { name: "Materiał wkładki", required: true, options: ["skóra naturalna", "tkanina", "pianka"], ask: "Z czego jest wkładka? Nie widać metki." },
    { name: "Zapięcie", required: true, options: ["sznurowane", "rzep", "suwak", "wsuwane"] },
    { name: "Wysokość obcasa/platformy", required: true, unit: "cm", ask: "Jaką wysokość ma platforma? Zmierz ją z tyłu buta." },
    { name: "Ocieplenie", required: false, options: YES_NO_FUR, ask: "Czy but jest ocieplany? Nie widać wnętrza." },
    { name: "Nosek", required: false, options: ["zaokrąglony", "wydłużony", "szpic", "odkryty"] },
    { name: "Fason", required: false, options: ["platforma", "płaskie", "koturn"] },
    { name: "Sezon", required: false, options: ["wiosna/lato", "jesień/zima", "całoroczne"] },
    { name: "Wzór dominujący", required: false, options: ["bez wzoru", "logo", "kwiaty"] },
  ];
  const PARAM_BASE = { "Materiał zewnętrzny": "skóra naturalna", "Materiał wkładki": "tkanina", "Zapięcie": "sznurowane", "Wysokość obcasa/platformy": "4", "Ocieplenie": "brak", "Nosek": "zaokrąglony", "Fason": "platforma", "Sezon": "całoroczne", "Wzór dominujący": "bez wzoru" };
  const PARAM_VALUES = {
    m1: {},
    m2: { "Materiał zewnętrzny": "tkanina", "Zapięcie": "rzep", "Fason": "płaskie", "Wysokość obcasa/platformy": "2" },
    m3: { "Materiał wkładki": "skóra naturalna", "Fason": "płaskie", "Wysokość obcasa/platformy": "2,5" },
    m4: { "Zapięcie": "suwak", "Fason": "płaskie", "Sezon": "jesień/zima", "Wysokość obcasa/platformy": "5", "Ocieplenie": "futerko" },
  };

  // ---------- Opis: sekcje ----------

  // Opis to lista sekcji. Każda ma układ z jednego lub dwóch elementów, jak w dzisiejszym edytorze i na Allegro.
  // texts[n] to n-ty tekst, images[n] to numer zdjęcia. Zmiana układu nie kasuje wpisanych treści.
  const KINDS = {
    title: { label: "Tytuł oferty", layout: ["text"], fixed: true, once: true },
    text: { label: "Sekcja", layout: ["image", "text"], ai: true },
    size: { label: "Rozmiarówka", layout: ["image", "text"], fixed: true, once: true, always: true },
  };
  const LAYOUTS = [["image", "text"], ["text", "image"], ["image", "image"], ["image"], ["text"]];
  const LAYOUT_NAMES = { image: "zdjęcie", text: "tekst" };
  // Gotowe polecenia dla AI. W aplikacji są w kodzie, bez ekranu do edycji. Pusta wartość to własne polecenie użytkownika.
  const PROMPTS = { sales: "Opis sprzedażowy", spec: "Specyfikacja", pros: "Zalety produktu" };
  const OWN_PROMPT = "Własne polecenie";
  const START_IMAGES = { sales: ["1"], spec: ["4"], pros: ["5"] };
  const startSections = (tpl) => [makeSection("title", tpl), ...Object.keys(PROMPTS).map((prompt) => makeSection("text", tpl, { prompt, prefilled: prompt === "spec" })), makeSection("size", tpl)];
  // Te wiersze specyfikacji są wpisane od razu, resztę dopisuje AI na podstawie Parametrów.
  const SPEC_START = { head: "Dane produktu", body: "Rozmiar: {rozmiar}\nDługość wkładki: {długość wkładki}\nKolor: {kolor}" };
  const SPEC_HIDDEN = ["Kategoria", "Płeć", "Sezon", "Wzór dominujący", "Fason"];
  const COPY = {
    m1: { sales: ["Styl i wygoda na co dzień", "Sneakersy Lavora łączą skórzaną cholewkę z lekką platformą. Pasują do jeansów i do sukienki, a miękka wkładka nie męczy stóp nawet po całym dniu."],
      pros: ["Najważniejsze zalety", "✅ Cholewka ze skóry naturalnej – dopasowuje się do stopy i oddycha.\n✅ Lekka platforma 4 cm – dodaje wzrostu i nie obciąża nóg.\n✅ Antypoślizgowa podeszwa – pewny krok także na mokrym chodniku.\n✅ Miękka wkładka – wygoda od pierwszego założenia."] },
    m2: { sales: ["Buty, które dziecko założy samo", "Buty sportowe Mikado zapina się jednym ruchem na rzep. Są lekkie i elastyczne, więc sprawdzą się w szkole i na placu zabaw."],
      pros: ["Najważniejsze zalety", "✅ Zapięcie na rzep – bez wiązania sznurówek.\n✅ Przewiewny materiał – stopy nie pocą się podczas zabawy.\n✅ Elastyczna podeszwa – nie krępuje ruchów."] },
    m3: { sales: ["Klasyka na każdą okazję", "Półbuty Torven łączą skórzaną cholewkę z klasycznym krojem. Pasują do garnituru i do chinosów."],
      pros: ["Najważniejsze zalety", "✅ Skóra naturalna na zewnątrz i w środku.\n✅ Klasyczny, elegancki wygląd.\n✅ Precyzyjne wykończenie – buty na lata."] },
    m4: { sales: ["Ciepło i elegancko przez całą zimę", "Botki Lavora mają ciepłą wyściółkę i wygodny suwak. Sprawdzą się jesienią i zimą."],
      pros: ["Najważniejsze zalety", "✅ Ciepłe futerko w środku.\n✅ Suwak – szybkie zakładanie.\n✅ Stabilny, niski obcas."] },
  };
  const textOf = ([head, body]) => ({ head, body });
  const emptyText = () => ({ head: "", body: "" });
  function makeSection(kind, tpl, more = {}) {
    return { id: `s${++uid}`, kind, layout: [...KINDS[kind].layout], texts: [more.prefilled ? { ...SPEC_START } : emptyText(), emptyText()], images: ["", ""], prompt: "", prefilled: false,
      status: KINDS[kind].ai ? "empty" : "ok", ai: "none", tpl, ...more };
  }
  const textSlots = (s) => s.layout.filter((x) => x === "text").length;
  const imageSlots = (s) => s.layout.filter((x) => x === "image").length;
  // Zwykłe sekcje nazywamy numerem, bo różnią się tylko treścią.
  const sectionName = (s, d = draft()) => (s.kind === "text" ? `Sekcja ${d.sections.filter((x) => x.kind === "text").indexOf(s) + 1}` : KINDS[s.kind].label);
  const sectionById = (d, id) => d.sections.find((s) => s.id === id);
  const needsText = (s) => KINDS[s.kind].ai && textSlots(s) > 0;
  const hasText = (s) => s.texts.slice(0, textSlots(s)).some((t) => t.head.trim() || t.body.trim());
  // Sekcja bez własnej treści. Sekcja z samymi wpisanymi wierszami też czeka na uzupełnienie.
  const isBlank = (s) => !hasText(s) || (s.prefilled && s.status === "empty");
  function specText(d) {
    const value = (p, v) => (p.multi ? v.join(", ") : v ? `${v}${p.unit ? ` ${p.unit}` : ""}` : "");
    const rows = d.params.filter((p) => !SPEC_HIDDEN.includes(p.name)).map((p) => [p.name, value(p, p.status === "ok" ? p.value : p.sample)]).filter(([, v]) => v && v !== "brak");
    return [SPEC_START.head, [SPEC_START.body, ...rows.map(([label, v]) => `${label}: ${v}`)].join("\n")];
  }
  // Modele, z których można zaimportować opis.
  const DESCRIPTION_SOURCES = [
    { brand: "Lavora", code: "13008", color: "biały", label: "Sneakersy damskie", state: "wystawiony", tpl: "m1" },
    { brand: "Lavora", code: "15310", color: "czarny", label: "Botki damskie", state: "wystawiony", tpl: "m4" },
    { brand: "Torven", code: "TR-61", color: "brązowy", label: "Półbuty męskie", state: "wystawiony", tpl: "m3" },
    { brand: "Torven", code: "TR-90", color: "czarny", label: "Półbuty męskie", state: "wersja robocza", tpl: "m3" },
    { brand: "Mikado", code: "K-209", color: "granatowy", label: "Sneakersy dziecięce", state: "wystawiony", tpl: "m2" },
  ];
  function importedSections(source) {
    // Teksty z innego modelu były już zaakceptowane, więc nie wymagają ponownej akceptacji. Wymagają jej tylko nowe teksty AI.
    const make = (kind, images, text = null, more = {}) => makeSection(kind, source.tpl, { images, ...(text ? { texts: [textOf(text), emptyText()], status: "ok" } : {}), ...more });
    const copy = COPY[source.tpl];
    return [
      make("title", ["", ""]), make("text", ["1", ""], copy.sales, { prompt: "sales" }), make("text", ["4", ""], null, { prompt: "spec", prefilled: true }),
      make("text", ["7", ""], ["Skóra naturalna", "Cholewka jest ze skóry naturalnej. Jest trwała, oddycha i łatwo ją czyścić wilgotną ściereczką."], { layout: ["text", "image"] }),
      make("text", ["5", ""], copy.pros, { prompt: "pros" }), make("size", ["", ""]),
    ];
  }

  function makeColor(source, photoIds, tpl, prefix) {
    const sample = colorTemplate(tpl, source.color);
    return {
      color: source.color, extra: source.extra ?? "", shade: source.shade ?? "",
      photos: photoIds.map((pid, i) => ({ key: `${prefix}-${pid}`, color: byId.get(pid)?.color ?? source.color, view: byId.get(pid)?.view ?? ["bok", "bok-lewy", "para", "góra", "tył", "podeszwa"][i % 6], state: "ok" })),
      stock: {}, title: "", merchant: "", mark: "", ai: "none", open: false, proposals: [], sample,
    };
  }

  function makeDraft({ id, brand, code, tpl, colors, newColorOnly = false, publishedColors = [], waitsFor = null }) {
    const t = templateFor(tpl);
    const values = { ...PARAM_BASE, "Kategoria": t.category, "Płeć": t.gender, ...PARAM_VALUES[tpl] };
    const params = PARAMS.map((p) => ({ ...p, sample: values[p.name], suggestion: p.ask ? null : values[p.name], value: p.multi ? [] : "", status: "empty", asked: false }));
    const d = {
      id, brand, code, tpl, newColorOnly, publishedColors, waitsFor, isNew: true, lockedBy: null, save: "idle", pub: null,
      colors: colors.map((c, i) => makeColor(c, c.photoIds, t, `${id}-${i}`)),
      purchasePrice: "", suggestedPrice: "", sizeTable: "", sizes: [], split: false, shared: {}, stockCheck: "",
      params, paramsAi: "none",
      producer: BRAND_PRODUCER[brandKey(brand)] ?? "", producersDown: false, producerGone: false, features: [], featuresState: "empty", otherInfo: "",
      merchantOn: true, tableLost: false, fix: null, trouble: code === "14452" ? "title" : "",
      sections: startSections(tpl), imported: "", paramsUsed: null,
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
  const inherited = (d, i) => d.newColorOnly && (i === 2 || i === 4);
  const stockOf = (d, c) => (d.split ? c.stock : d.shared);
  const amount = (d, c, size) => stockOf(d, c)[size];
  const hasOffer = (d, c, size) => !isEmpty(amount(d, c, size)) && Number(amount(d, c, size)) > 0;
  const offerCount = (d, c = null) => (c ? [c] : d.colors).reduce((sum, x) => sum + d.sizes.filter((s) => hasOffer(d, x, s)).length, 0);
  const isZeroColor = (d, c) => d.sizes.length > 0 && d.sizes.every((s) => !isEmpty(amount(d, c, s)) && Number(amount(d, c, s)) === 0);
  const modelPublished = (d) => S.published.some((p) => p.kind === "published" && sameCode(p, d));

  // Zdjęcia z opisu, których nie ma któryś kolor: [{ s: sekcja, no, colors }]. Takiego modelu nie można wystawić.
  const lackingPhotos = (d) => d.sections.flatMap((s) => (s.kind === "size" ? [] : s.images.slice(0, imageSlots(s)).filter(Boolean).map((no) => ({ s, no, colors: without(d, no) })).filter((x) => x.colors.length)));

  // Opis pamięta parametry, na podstawie których powstał. Zmiana parametru cofa „Gotowe” opisu, a tekst zostaje bez zmian.
  const paramNow = (p) => (p.status === "ok" ? paramText(p) : "");
  const rememberParams = (d) => { d.paramsUsed = Object.fromEntries(d.params.map((p) => [p.name, paramNow(p) || paramText({ ...p, value: p.sample })])); };
  const changedParams = (d) => (d.paramsUsed && !d.newColorOnly ? d.params.filter((p) => paramNow(p) && paramNow(p) !== d.paramsUsed[p.name]).map((p) => ({ name: p.name, from: d.paramsUsed[p.name] || "brak", to: paramNow(p) })) : []);

  // Braki etapu: [{ text, key }], key to data-f pola, do którego prowadzi kliknięcie.
  function missing(d, i) {
    const out = [];
    const add = (text, key = "") => out.push({ text, key });
    if (i === 0) {
      for (const [ci, c] of d.colors.entries()) {
        const busy = c.photos.filter((p) => p.state === "work" || p.state === "making").length;
        const failed = c.photos.filter((p) => p.state === "error").length;
        if (!c.photos.length) add(`${c.color}: brak zdjęć`, `colorphotos:${ci}`);
        if (busy) add(`${c.color}: ${photosText(busy)} w obróbce`, `colorphotos:${ci}`);
        if (failed) add(`${c.color}: ${plural(failed, "błąd", "błędy", "błędów")} obróbki`, `colorphotos:${ci}`);
        // Opis przejęty z modelu jest zablokowany, więc brak naprawia się tutaj.
        if (d.newColorOnly) for (const { no } of lackingPhotos(d).filter((x) => x.colors.includes(c))) add(`${c.color}: opis modelu wymaga zdjęcia nr ${no}`, `colorphotos:${ci}`);
        if (c.photos.some((p) => p.state === "proposal")) add(`${c.color}: zdjęcie AI do akceptacji`, `colorphotos:${ci}`);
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
      d.params.forEach((p, pi) => {
        if (p.required && p.status === "proposal") add(`${p.name}: zaakceptuj`, `param:${pi}`);
        else if (p.required && p.status !== "ok") add(p.name, `param:${pi}`);
      });
      if (!d.producer) add("producent odpowiedzialny", "d:producer");
    }
    if (i === 3) d.colors.forEach((c, ci) => {
      if (!c.title.trim()) add(`${c.color}: brak tytułu`, `title:${ci}`);
      else if (c.title.length > titleMax(d)) add(`${c.color}: tytuł za długi o ${c.title.length - titleMax(d)}`, `title:${ci}`);
      else if (c.title.trim().length < TITLE_MIN || c.title.trim().split(/\s+/).length < 3) add(`${c.color}: tytuł za krótki`, `title:${ci}`);
      else if (d.merchantOn && c.merchant.trim().length < 3) add(`${c.color}: brak tytułu Merchant Center`, `merchant:${ci}`);
    });
    if (i === 4) d.sections.forEach((s) => {
      const what = sectionName(s, d);
      if (needsText(s) && s.status === "proposal") add(`${what}: zaakceptuj`, `row:${s.id}`);
      else if (needsText(s) && isBlank(s)) add(`${what}: ${s.prefilled ? "uzupełnij" : "tekst"}`, `row:${s.id}`);
      const empty = s.kind === "size" ? 0 : s.images.slice(0, imageSlots(s)).filter((x) => !x).length;
      if (empty) add(`${what}: ${empty > 1 ? "2 zdjęcia" : "zdjęcie"}`, `row:${s.id}`);
      if (!d.newColorOnly) for (const x of lackingPhotos(d).filter((l) => l.s === s)) add(`${what}: brak zdjęcia nr ${x.no} (${x.colors.map((c) => c.color).join(", ")})`, `row:${s.id}`);
    });
    if (i === PUBLISH) {
      for (const [key, label] of Object.entries(F1.channels)) if (!d.prices[key]) add(`cena: ${label}`, `price:${key}`);
      if (d.tableLost) add("tabela rozmiarów nie istnieje na Allegro", "table");
    }
    return out;
  }
  const started = (d, i) => [
    missing(d, 0).length > 0,
    Boolean(d.purchasePrice || d.suggestedPrice || d.sizeTable) && !(d.newColorOnly && !Object.keys(d.shared).length),
    d.params.some((p) => p.status !== "empty"),
    d.colors.some((c) => c.title), d.sections.some((s) => hasText(s) || s.images.some(Boolean)), false,
  ][i];
  const readyToPublish = (d) => d.done.every((ok, i) => ok && !missing(d, i).length) && missing(d, PUBLISH).length === 0 && offerCount(d) > 0 && !waiting(d);
  const waiting = (d) => d.newColorOnly && !modelPublished(d);
  const firstOpenStage = (d) => { const i = d.done.indexOf(false); return i === -1 ? PUBLISH : i; };
  // Po pierwszej udanej ofercie karta jest zablokowana. Gdy nic się nie udało, to nadal zwykła wersja robocza.
  const live = (d) => Boolean(d.pub && (d.pub.state === "running" || published(d) > 0 || d.pub.items.some((o) => o.state === "check")));
  const readOnly = (d) => Boolean(d.lockedBy || live(d));
  const setTitle = (c, title, from) => Object.assign(c, { title, from, merchant: title });
  const aiBusy = (d, i) => (i === 2 && d.paramsAi === "busy") || (i === 3 && d.colors.some((c) => c.ai === "busy")) || (i === 4 && d.sections.some((s) => s.ai === "busy"));

  function stageStatus(d, i) {
    if (i === PUBLISH) {
      if (d.pub?.state === "partial") return ["error", "circle-alert", "nieudane oferty"];
      if (d.pub?.state === "stopped") return ["progress", "", "publikacja zatrzymana"];
      if (d.pub) return ["busy", "loader-circle", "trwa publikacja"];
      return readyToPublish(d) ? ["ready", "send", "można wystawiać"] : ["todo", "", waiting(d) ? "czeka na wystawienie modelu" : "jeszcze nie można wystawić"];
    }
    if (aiBusy(d, i)) return ["busy", "loader-circle", "AI pracuje"];
    if (inherited(d, i)) return ["lock", "lock", "przejęte z modelu"];
    if ((i === 0 && d.review[0]) || (i === 3 && d.review[1]) || (i === 1 && d.stockCheck)) return ["review", "triangle-alert", "sprawdź nowy kolor"];
    if (i === 4 && changedParams(d).length) return ["review", "triangle-alert", "sprawdź po zmianie parametrów"];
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
    if (!d.paramsUsed && d.sections.some((s) => needsText(s) && !isBlank(s))) rememberParams(d);
    if (d.done[4] && changedParams(d).length) {
      d.done[4] = false;
      toast("Zmieniono parametr. Sprawdź opis i kliknij „Gotowe” jeszcze raz.", "openModel", "Otwórz opis", { id: d.id, stage: 4 });
    }
    for (let i = 0; i < PUBLISH; i++) {
      if (d.done[i] && missing(d, i).length) {
        d.done[i] = false;
        toast(`„${STAGES[i]}” wymaga poprawki. ${missing(d, i)[0].text}.`);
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
      d.paramsAi = "ready";
      d.params.forEach((p) => { p.value = clone(p.sample); p.status = "ok"; p.asked = false; });
      d.producer ||= DEFAULT_PRODUCER; d.features = [...SAMPLE_FEATURES[d.tpl]]; d.featuresState = "ok";
    }
    if (i === 3) d.colors.forEach((c) => setTitle(c, c.sample.title.replace(t.brand, d.brand), "ai"));
    if (i === 4) d.sections.forEach((s) => {
      s.images = [0, 1].map((n) => (s.images[n] && !without(d, s.images[n]).length ? s.images[n] : "") || START_IMAGES[s.prompt]?.[n] || "1");
      if (needsText(s)) writeSample(d, s);
      Object.assign(s, { status: "ok", ai: "none" });
    });
    if (i === 4) rememberParams(d);
    if (i === PUBLISH) d.prices = pricesOf(t);
    if (finish && i < PUBLISH) { d.done[i] = true; if (i === 0) d.review[0] = false; if (i === 3) d.review[1] = false; }
  }
  function writeSample(d, s, short = false) {
    const prompt = S?.prompts?.[`own:${s.id}`]?.trim();
    const copy = s.prompt === "spec" ? specText(d) : COPY[d.tpl][s.prompt] ?? [prompt ? prompt[0].toUpperCase() + prompt.slice(1) : "Dlaczego warto?", prompt ? `Tu pojawi się tekst wygenerowany na podstawie polecenia „${prompt}”.` : "Tu pojawi się tekst wygenerowany na podstawie zdjęć i parametrów."];
    const brand = (text) => text.replaceAll(templateFor(d.tpl).brand, d.brand);
    const cutShort = (text) => (s.prompt === "spec" ? text.split("\n").slice(0, 7).join("\n") : text.includes("\n") ? text.split("\n").slice(0, 2).join("\n") : `${text.split(". ")[0].replace(/\.$/, "")}.`);
    s.texts[0] = { head: brand(copy[0]), body: short ? cutShort(brand(copy[1])) : brand(copy[1]) };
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
        else if (d.sizeTable) { d.stockCheck = [d.stockCheck, g.color].filter(Boolean).join(", "); d.done[1] = false; } // nowy kolor przejął wspólne liczby par
      }
    }
    d.done[0] = false; d.review[0] = true;
    if (missing(d, 4).length) d.done[4] = false; // nowy kolor może nie mieć zdjęcia użytego w opisie
  }

  // ---------- Sceny: gotowe momenty pracy przy wejściu z paska makiety ----------

  function seed() {
    generation++;
    S = { drafts: {}, order: [], finished: {}, published: [], imports: [], importId: null, open: [], active: null, over: false, empty: false, dialog: null, pop: null, toast: null, demo: "", lastDone: 0, tables: clone(TABLES), titleAt: 0, editParam: -1, prompts: {}, tile: S?.tile ?? "m" };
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
    Import: ["Po podziale", "W trakcie", "Wgrywanie", "Błąd pliku", "Kod w wersji roboczej", "Ten sam kolor w wersji roboczej", "Ten sam kolor wystawiony", "Stary produkt", "Kilka wyników", "Ta sama nazwa koloru", "Komplet danych"],
    "Zdjęcia": ["Wycięte", "Propozycja AI", "W obróbce", "Błąd obróbki", "Dołączony kolor", "Gotowy etap"],
    "Dane podstawowe": ["Brak liczby", "Brak tabeli", "Nowa tabela", "Rozdzielona", "Same zera", "Dołączony kolor", "Nowy kolor modelu", "Poprawka po publikacji"],
    Parametry: ["Propozycja", "Brak", "Generowanie", "Zaakceptowane", "Brak producenta", "Lista producentów niedostępna", "Błąd", "Limit", "Nowy kolor modelu"],
    "Tytuł": ["Propozycja", "Brak", "Generowanie", "Zaakceptowane", "Skopiowany", "Długie nazwy rozmiarów", "Bez Merchant Center", "Błąd", "Limit", "Poprawka po publikacji"],
    Opis: ["Propozycja", "Z innego modelu", "Brak", "Generowanie", "Zaakceptowane", "Zmieniony parametr", "Błąd", "Limit", "Nowy kolor modelu"],
    Wystawienie: ["Gotowe", "Braki", "Kolor z samymi zerami", "Model z samymi zerami", "Kolor czeka na model", "Tabela bez odpowiednika", "Zmiana producenta", "Nowy kolor modelu"],
    Wynik: ["W toku", "Częściowa porażka", "Po poprawce", "Wymaga sprawdzenia", "Nic się nie udało", "Ponawianie", "Zatrzymana", "Oznaczona jako załatwiona", "Sukces"],
  };

  function scene(screen, demo = DEMOS[screen]?.[0]) {
    if (screen === "Wystawianie") { seed(); S.empty = demo === "Pusty"; S.over = demo === "Przeciąganie"; if (S.empty) Object.assign(S, { drafts: {}, order: [], imports: [] }); }
    else if (screen === "Import") importScene(demo);
    else if (screen !== "Po wystawieniu") stageScene(screen, demo);
    else seed();
    S.toast = null;
    S.demo = demo;
  }

  function stageScene(screen, demo) {
    let d = seedModels();
    const index = screen === "Wynik" ? PUBLISH : STAGES.indexOf(screen);
    for (let i = 0; i < index; i++) fill(d, i);
    if (demo === "Nowy kolor modelu") { d = S.drafts.m4; S.active = "m4"; if (index > 0) fill(d, 0); if (index === PUBLISH) { fill(d, 1); fill(d, 3); } }
    const ai = { Brak: "none", Generowanie: "busy", Propozycja: "ready", Błąd: "error", Limit: "limit" }[demo];
    if (demo === "Poprawka po publikacji") {
      for (let i = index; i <= PUBLISH; i++) fill(d, i);
      d.trouble = index === 1 ? "table" : "title";
      startPublish(d, 99);
      startFix(d, d.trouble, 1);
      return;
    }
    if (index === 0) {
      const photos = d.colors[1].photos;
      if (demo === "W obróbce") photos.slice(3).forEach((p) => (p.state = "work"));
      if (demo === "Błąd obróbki") photos[4].state = "error";
      if (demo === "Propozycja AI") {
        d.colors[0].photos.push(aiPhoto(d.colors[0], "thumb", "proposal"));
        d.colors[1].photos.push(aiPhoto(d.colors[1], "use", "making"));
      }
      if (demo === "Gotowy etap") fill(d, 0);
      if (demo === "Dołączony kolor") joinDemoColor(d);
    }
    if (index === 1 && !d.newColorOnly) {
      fill(d, 1, false);
      if (demo === "Brak liczby") d.shared[41] = "";
      if (demo === "Brak tabeli" || demo === "Nowa tabela") Object.assign(d, { sizeTable: "", sizes: [], shared: {}, split: false });
      if (demo === "Nowa tabela") S.dialog = { type: "table", table: { name: "Lavora trampki 36–41", accuracy: "normalna", rows: [["36", "23,5"], ["37", "24"], ["38", ""]] } };
      if (demo === "Same zera") d.sizes.forEach((s) => (d.shared[s] = "0"));
      if (demo === "Rozdzielona") { splitStock(d); d.colors[2].stock[40] = "0"; d.colors[2].stock[41] = ""; }
      if (demo === "Dołączony kolor") joinDemoColor(d);
    }
    if (index === 2 && !d.newColorOnly) {
      if (["Zaakceptowane", "Brak producenta", "Lista producentów niedostępna"].includes(demo)) fill(d, 2, false);
      if (demo === "Brak producenta") Object.assign(d, { producer: "", brand: "Norda", code: "N-120" });
      if (demo === "Lista producentów niedostępna") d.producersDown = true;
      if (demo === "Zaakceptowane" || demo.includes("roducent")) return;
      { d.paramsAi = ai; if (ai === "ready") proposeParams(d); }
    }
    if (index === 3) {
      if (["Zaakceptowane", "Długie nazwy rozmiarów", "Bez Merchant Center"].includes(demo)) fill(d, 3, false);
      if (demo === "Długie nazwy rozmiarów") { Object.assign(d, { sizeTable: "Klapki podwójne 36-37–40-41", sizes: ["36-37", "38-39", "40-41"], shared: { "36-37": "2", "38-39": "3", "40-41": "1" } }); setTitle(d.colors[0], "Sneakersy damskie Lavora skórzane białe na wysokiej platformie lekkie", "own"); }
      if (demo === "Bez Merchant Center") d.merchantOn = false;
      if (demo === "Skopiowany") { fill(d, 3, false); d.colors.slice(1).forEach((c) => setTitle(c, d.colors[0].title, "copied")); }
      else if (!d.colors[0].title) { d.colors[0].ai = ai; if (ai === "ready") d.colors[0].proposals = titleProposals(d, d.colors[0]); }
    }
    if (index === 4 && !d.newColorOnly) {
      if (demo === "Zaakceptowane") fill(d, 4, false);
      else if (demo === "Zmieniony parametr") { fill(d, 4, false); d.params.find((p) => p.name === "Materiał zewnętrzny").value = "skóra ekologiczna"; }
      else if (demo === "Z innego modelu") importDescription(d, 0);
      else {
        d.sections.forEach((s) => { if (needsText(s)) { s.ai = ai; if (ai === "ready") { writeSample(d, s); s.status = "proposal"; } } });
        if (ai === "ready") { d.sections[1].images[0] = "1"; d.sections[1].status = "ok"; d.sections[2].images[0] = "4"; d.sections[3].images[0] = "7"; }
      }
    }
    if (screen === "Wystawienie") {
      if (demo !== "Braki" && !d.newColorOnly) fill(d, PUBLISH);
      if (demo === "Braki") { d.done[2] = false; Object.assign(d.params.find((p) => p.name.startsWith("Wysokość")), { value: "", status: "empty" }); d.done[4] = false; Object.assign(d.sections[3], { texts: [emptyText(), emptyText()], status: "empty" }); }
      if (demo === "Model z samymi zerami") d.sizes.forEach((s) => (d.shared[s] = "0"));
      if (demo === "Kolor z samymi zerami") S.active = "m3";
      if (demo === "Kolor czeka na model") postpone(d, 2, true);
      if (demo === "Tabela bez odpowiednika") d.tableLost = "refused";
      if (demo === "Zmiana producenta") d.producerGone = true;
    }
    if (screen === "Wynik") {
      fill(d, PUBLISH);
      d.trouble = { "Wymaga sprawdzenia": "check", "Nic się nie udało": "params", Sukces: "", "W toku": "", Zatrzymana: "" }[demo] ?? "title";
      startPublish(d, demo === "W toku" ? 7 : demo === "Zatrzymana" ? 6 : 99);
      if (demo === "Zatrzymana") { d.pub.stopping = true; while (d.pub.state === "running") publishStep(d); }
      if (demo === "Po poprawce") d.pub.fixed.push("title");
      if (demo === "Ponawianie") { d.pub.fixed.push("title"); run(d, items(d, "data", "retry")); }
      if (demo === "Oznaczona jako załatwiona") d.pub.gone = true;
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
    return { id: `i${++uid}`, label, owner: F1.users.photos, cards, uploaded: uploaded ?? total, total, errors: [], skipped: [], undo: [], undoKey: "", selected: [], picked: [], anchor: null, approved: 0 };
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
    if (demo === "Ta sama nazwa koloru") { cards = [full[0], ...full.slice(1)]; Object.assign(full[0].groups[0], { color: "biały", extra: "", shade: "kremowy" }); last.decision = "e0"; }
    if (cards === full && demo !== "Komplet danych") cards = [last, ...full.slice(0, 3)]; // omawiany model na górze
    const imp = makeImport("Import z 10.12", cards, demo === "Wgrywanie" ? 6 : null);
    if (demo === "Błąd pliku") { imp.errors = ["p21"]; imp.skipped = ["MVI_4120.MOV", "IMG_0031.HEIC"]; }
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
    imp.picked = imp.picked.filter((id) => groupById(imp, id));
  }
  // Dane górnej grupy albo karty mają pierwszeństwo, puste uzupełnia dolna.
  const inheritFields = (target, source, keys) => keys.forEach((k) => { target[k] ||= source[k]; });
  function mergeCards(target, source) { target.groups.push(...source.groups); source.groups = []; inheritFields(target, source, ["brand", "code"]); target.decision = null; }
  function movePhotos(imp, photoIds, target) {
    const order = sequence(imp);
    const moving = new Set(photoIds);
    imp.cards.forEach((k) => k.groups.forEach((g) => (g.photoIds = g.photoIds.filter((id) => !moving.has(id)))));
    target.photoIds = order.filter((id) => moving.has(id) || target.photoIds.includes(id));
    imp.selected = [];
  }

  // Przenosi cały kolor do modelu. Gdy w starym modelu nic nie zostaje, jego marka i kod uzupełniają puste pola.
  function moveColor(imp, gid, target) {
    const { k, g } = groupById(imp, gid);
    if (k === target) return;
    k.groups = k.groups.filter((x) => x !== g);
    target.groups.push(g);
    target.decision = null;
    if (!k.groups.length) inheritFields(target, k, ["brand", "code"]);
  }
  function splitOff(imp, gid) {
    const { k, g } = groupById(imp, gid);
    if (k.groups.length < 2) return;
    k.groups = k.groups.filter((x) => x !== g);
    imp.cards.splice(imp.cards.indexOf(k) + 1, 0, card([g]));
  }

  // Istniejące modele pasujące do marki i kodu.
  function matches(imp, k) {
    if (!k.brand.trim() || !k.code.trim()) return [];
    const inImport = imp.cards.filter((o) => o !== k && o.code.trim() && sameCode(o, k) && imp.cards.indexOf(o) < imp.cards.indexOf(k)).map((o) => ({ id: o.id, kind: "import", label: "model w tym imporcie", colors: o.groups }));
    const drafts = S.order.map((id) => S.drafts[id]).filter((d) => !live(d) && sameCode(d, k)).map((d) => ({ id: d.id, kind: "draft", label: "wersja robocza", colors: d.colors }));
    const others = S.published.filter((e) => sameCode(e, k));
    const found = [...inImport, ...drafts];
    return found.length ? found : others;
  }
  const publishedTwin = (k, g) => S.published.some((e) => e.kind === "published" && k.code.trim() && sameCode(e, k) && e.colors.some((c) => sameColor(c, g)));
  const needsDecision = (imp, k) => {
    const found = matches(imp, k).filter((m) => m.kind !== "legacy");
    return found.length > 0 && k.decision !== "separate" && !found.some((m) => m.id === k.decision);
  };

  // Dwa różne kolory, które w ofertach miałyby tę samą nazwę, np. „beżowy, kremowy” i „biały, kremowy”.
  function sameNames(imp, k) {
    const chosen = matches(imp, k).find((m) => m.id === k.decision);
    const all = [...k.groups, ...(chosen?.colors ?? [])].filter((g) => g.color);
    return k.groups.filter((g) => g.color && all.some((o) => o !== g && !sameColor(o, g) && variantName(o) === variantName(g)));
  }
  function importMissing(imp, k) {
    const out = [];
    const pending = new Set(sequence(imp).slice(imp.uploaded));
    if (sameNames(imp, k).length) out.push("różne nazwy kolorów");
    if (!k.brand.trim()) out.push("marka");
    if (!k.code.trim()) out.push("kod producenta");
    k.groups.forEach((g) => { if (!g.color) out.push(k.groups.length > 1 ? `kolor w prostokącie ${k.groups.indexOf(g) + 1}` : "kolor"); });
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
      const d = addDraft(makeDraft({ id, brand: target?.brand ?? k.brand.trim(), code: k.code.trim(), tpl, colors: k.groups, newColorOnly: target?.kind === "published", publishedColors: target?.colors.map((c) => c.color) ?? [] }));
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
    d.params.forEach((p) => {
      if (p.status === "ok") return;
      if (p.suggestion) Object.assign(p, { value: clone(p.suggestion), status: "proposal" });
      else p.asked = true;
    });
    if (d.featuresState !== "ok") Object.assign(d, { features: [...SAMPLE_FEATURES[d.tpl]], featuresState: "proposal" });
  }
  function titleProposals(d, c, shorter = false) {
    const t = templateFor(d.tpl);
    const base = c.sample.title.replace(t.brand, d.brand);
    const list = d.tpl === "m1" ? F1.titleProposals.map((x) => recolor(x.replace("Lavora", d.brand), "biały", c.color).text) : [base, `${d.brand} ${base.replace(`${d.brand} `, "")}`, base.split(" ").slice(0, -1).join(" ").replace(/ (na|z|do)$/, "")];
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

  // Element akcji to oferta rozmiaru albo wpis koloru w Merchant Center. Stany jak w F9:
  // wait, busy, ok, data (do poprawy), retry (do ponowienia), check (wymaga sprawdzenia), stop (pominięty).
  const PROBLEMS = ["data", "retry", "check"];
  // Co i gdzie da się poprawić po pierwszej udanej ofercie. shared: zmiana trafia też do ofert, które już działają.
  const FIXES = {
    title: { stage: 3, label: "Popraw tytuł", reason: "Allegro: tytuł oferty zawiera niedozwolone wyrażenie." },
    table: { stage: 1, label: "Popraw tabelę", reason: "Allegro: parametr „Długość wkładki” ma niedozwoloną wartość.", shared: true },
    params: { stage: 2, label: "Popraw parametr", reason: "Allegro: parametr „Wysokość obcasa/platformy” ma niedozwoloną wartość.", shared: true },
  };
  function startPublish(d, steps = 0) {
    const item = (c, size, kind) => ({ id: `${d.colors.indexOf(c)}-${size || "gmc"}`, kind, ci: d.colors.indexOf(c), color: c.color, ref: colorLabel(c), size, state: "wait", reason: "", tries: 0, again: false });
    d.pub = {
      state: "running", stopping: false, gone: false, fixed: [], open: false,
      items: d.colors.flatMap((c) => [...d.sizes.filter((size) => hasOffer(d, c, size)).map((size) => item(c, size, "offer")), ...(d.merchantOn ? [item(c, "", "gmc")] : [])]),
      zero: d.colors.map((c) => [c.color, d.sizes.filter((size) => !hasOffer(d, c, size))]).filter(([, list]) => list.length),
    };
    d.fix = null;
    for (let i = 0; i < steps && d.pub.state === "running"; i++) publishStep(d);
    if (d.pub.state === "running") publishLoop(d);
  }
  function publishLoop(d) { later(() => { if (d.pub?.state !== "running") return; publishStep(d); if (d.pub.state === "running") publishLoop(d); }, 320); }
  // Wynik jednego elementu w symulacji. Zaplanowane kłopoty ma tylko model Lavora 14452.
  function outcome(d, o) {
    const { trouble, pub } = d;
    const broken = !pub.fixed.includes(trouble);
    if (o.kind === "gmc") {
      if (trouble === "params" && broken) return { state: "retry", reason: "Modelu nie ma jeszcze w sklepie. Najpierw musi powstać co najmniej jedna oferta." };
      return trouble && o.ci === 0 && o.tries === 1 ? { state: "retry", reason: "Google nie odpowiada." } : { state: "ok" };
    }
    if (broken && ((trouble === "title" && o.ci === 1) || (trouble === "table" && o.size === "41") || trouble === "params")) return { state: "data", fix: trouble, reason: FIXES[trouble].reason };
    if (trouble === "check" && o.ci === 2 && o.size === "39" && !o.confirmed) return { state: "check", reason: "Allegro nie odpowiedziało na czas i nie wiadomo, czy oferta powstała." };
    if (trouble && trouble !== "params" && o.ci === 2 && o.size === "36" && o.tries === 1) return { state: "retry", reason: "Allegro przyjmuje za dużo żądań naraz." };
    return { state: "ok" };
  }
  function publishStep(d) {
    const { pub } = d;
    const busy = pub.items.find((o) => o.state === "busy");
    if (busy) { const before = busy.reason; busy.tries++; Object.assign(busy, { reason: "", fix: "" }, outcome(d, busy)); busy.again = PROBLEMS.includes(busy.state) && before === busy.reason; }
    const running = pub.items.filter((o) => o.state === "busy").length;
    if (!pub.stopping) pub.items.filter((o) => o.state === "wait").slice(0, Math.max(0, 4 - running)).forEach((o) => { o.state = "busy"; });
    else pub.items.forEach((o) => { if (o.state === "wait") o.state = "stop"; });
    if (!pub.items.some((o) => o.state === "busy")) finishPublish(d);
  }
  const items = (d, ...states) => d.pub.items.filter((o) => states.includes(o.state));
  const failed = (d) => items(d, ...PROBLEMS);
  const published = (d) => items(d, "ok").filter((o) => o.kind === "offer").length;
  const finished = (d) => items(d, "ok").length;
  const planned = (d) => d.pub.items.length;
  function run(d, list) {
    list.forEach((o) => (o.state = "wait"));
    Object.assign(d.pub, { state: "running", stopping: false, gone: false });
    publishStep(d);
    if (d.pub.state === "running") publishLoop(d);
  }
  function finishPublish(d) {
    const { pub } = d;
    pub.stopping = false;
    if (published(d)) addPublished(d);
    if (failed(d).length) { pub.state = "partial"; resultToast(d, `${name(d)}: nieudane ${failed(d).length} z ${planned(d)}.`); return; }
    if (items(d, "stop").length) { pub.state = "stopped"; return; }
    pub.state = "done";
    S.finished[d.id] = d;
    delete S.drafts[d.id];
    S.order = S.order.filter((id) => id !== d.id);
    S.open = S.open.filter((id) => id !== d.id);
    resultToast(d, `${name(d)} wystawiony: ${plural(published(d), "oferta", "oferty", "ofert")}.`);
  }
  // Model jest w sklepie po pierwszej udanej ofercie, ze wszystkimi kolorami.
  function addPublished(d) {
    let model = S.published.find((p) => p.kind === "published" && sameCode(p, d));
    if (!model) S.published.push((model = { id: `e-${d.id}`, brand: d.brand, code: d.code, kind: "published", label: "wystawiony model", colors: [] }));
    for (const c of d.colors) if (!model.colors.some((x) => sameColor(x, c))) model.colors.push({ color: c.color, extra: c.extra, shade: c.shade });
  }
  // Poprawka pola po częściowej porażce. Kopia pozwala ją porzucić.
  function startFix(d, kind, ci = 0) {
    S.active = d.id;
    if (kind === "title") S.titleAt = ci;
    if (live(d)) d.fix = { kind, ci, before: clone({ colors: d.colors, params: d.params, done: d.done, table: S.tables[d.sizeTable] }) };
    go(STAGES[FIXES[kind].stage]);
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
    go(index === PUBLISH && live(d) ? "Wynik" : STAGES[index]);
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
    if (d.pub?.state === "running") return `<span class="stack gap-1"><span>Publikacja ${finished(d)}/${planned(d)}</span>${progress(finished(d), planned(d))}</span>`;
    if (d.pub?.state === "stopped") return "Publikacja zatrzymana, można ją wznowić";
    if (d.pub?.state === "partial") return `<span class="text-destructive">Nieudane: ${failed(d).length} z ${planned(d)}</span>`;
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
        ${S.over ? `<span class="row">${icon("upload", "icon-lg")} Upuść zdjęcia, żeby zacząć nowy import</span>` : `<span class="row">${icon("images", "icon-lg")}<span style="text-align:left">${empty ? "Przeciągnij tu zdjęcia z całej sesji. Podzielimy je na kolory po czasie wykonania." : "Przeciągnij zdjęcia z sesji w dowolne miejsce strony"}<br><span class="text-xs text-muted">${FILE_HINT}</span></span></span>`}
        ${btn("startImport", "Wybierz pliki", { ic: "upload", cls: "btn-important" })}
      </div>
      ${S.imports.map((imp) => { const ready = completeCards(imp).length; return notice("info", `<b>${imp.label}</b> · ${photosText(sequence(imp).length)} · ${imp.uploaded < imp.total ? `wgrano ${imp.uploaded}` : `${plural(ready, "model gotowy", "modele gotowe", "modeli gotowych")}, ${plural(imp.cards.length - ready, "niekompletny", "niekompletne", "niekompletnych")}`} · ${imp.owner}`, btn("openImport", "Wróć do importu", { data: { id: imp.id }, cls: "btn-sm" }) + btn("askDelete", "", { ic: "trash-2", cls: "btn-sm btn-ghost", data: { kind: "import", id: imp.id }, title: `Usuń: ${imp.label}` }), "clock"); }).join("")}
      ${S.order.length ? `<div class="card"><div class="card-content stack gap-2">
        <div class="row between" style="min-height:2.25rem"><h2 class="font-medium">Wersje robocze (${S.order.length})</h2>${btn("openPicked", `Otwórz zaznaczone${picked.length ? ` (${picked.length})` : ""}`, { off: !picked.length })}</div>
        <div class="table-container"><table class="table a-list"><thead><tr>
          <th><input type="checkbox" class="checkbox" data-act="pickAll" aria-label="Zaznacz wszystkie" ${picked.length && picked.length === openable.length ? "checked" : ""}></th>
          <th>Model</th>${STAGES.map((s) => `<th class="is-stage">${s}</th>`).join("")}<th>Co dalej</th><th>Edytuje</th><th></th></tr></thead>
          <tbody>${S.order.map((id) => listRow(S.drafts[id], picked)).join("")}</tbody></table></div></div></div>` : ""}
    </div>`;
  }
  const listRow = (d, picked) => `<tr data-act="openModel" data-id="${d.id}">
    <td><input type="checkbox" class="checkbox" data-act="pick" data-id="${d.id}" aria-label="Zaznacz ${esc(name(d))}" ${picked.includes(d.id) ? "checked" : ""} ${d.lockedBy ? "disabled" : ""}></td>
    <td><span class="row">${thumbs(d.colors)}<span><span class="row">${link("openModel", `<b>${esc(name(d))}</b>`, { id: d.id })}${d.isNew ? '<span class="badge">Nowy</span>' : ""}</span><span class="text-xs text-muted">${d.newColorOnly ? "nowy kolor: " : ""}${d.colors.map((c) => c.color).join(", ")}</span></span></span></td>
    ${STAGES.map((s, i) => `<td class="is-stage"><button type="button" class="a-mark-btn" data-act="openModel" data-id="${d.id}" data-stage="${i}" title="${s}: ${stageStatus(d, i)[2]}" aria-label="${esc(name(d))}, ${s}: ${stageStatus(d, i)[2]}">${mark(d, i)}</button></td>`).join("")}
    <td class="is-wrap">${nextStep(d)}</td><td>${d.lockedBy ? `<span class="row text-muted">${icon("user")}${d.lockedBy}</span>` : ""}</td>
    <td>${btn("askDelete", "", { ic: "trash-2", cls: "btn-sm btn-ghost", data: { kind: "draft", id: d.id }, off: Boolean(cantDelete(d)), title: cantDelete(d) || `Usuń ${esc(name(d))}` })}</td></tr>`;
  function cantDelete(d) {
    if (d.lockedBy) return `${d.lockedBy} edytuje ten model`;
    if (d.pub?.state === "running") return "Model się publikuje";
    if (live(d)) return "Część ofert już działa, modelu nie można usunąć";
    const child = S.order.map((id) => S.drafts[id]).find((x) => x.waitsFor === d.id);
    return child ? `Najpierw usuń odłożony kolor ${child.colors[0].color}, który czeka na ten model` : "";
  }

  // ---------- Widok: import ----------

  function viewImport() {
    const imp = currentImport();
    if (!imp) return `${demoBar()}<div class="stack">${notice("info", "Nie ma otwartego importu.", btn("go", "Wróć do listy", { data: { to: "Wystawianie" } }))}</div>`;
    const order = sequence(imp);
    const pending = new Set(order.slice(imp.uploaded));
    const done = completeCards(imp);
    const sizes = { s: "Małe", m: "Średnie", l: "Duże" };
    return `${demoBar()}
      <div class="a-sticky-top stack gap-2"><div class="row between">
        <div class="row gap-4">${btn("go", "Wystawianie", { ic: "chevron-left", cls: "btn-ghost", data: { to: "Wystawianie" } })}<h1 class="text-xl font-medium" style="white-space:nowrap">${imp.label}</h1>
          <span class="text-sm text-muted">${photosText(order.length)} · ${plural(allGroups(imp).length, "kolor", "kolory", "kolorów")} · ${modelsText(imp.cards.length)} · zapisuje się samo</span></div>
        <div class="row"><span class="row gap-1" role="group" aria-label="Wielkość zdjęć">${Object.entries(sizes).map(([v, label]) => `<button type="button" class="toggle toggle-outline toggle-sm" data-act="tile" data-v="${v}" data-state="${S.tile === v ? "on" : "off"}" aria-pressed="${S.tile === v}">${label}</button>`).join("")}</span>
          ${btn("askDelete", "", { ic: "trash-2", cls: "btn-ghost", data: { kind: "import", id: imp.id }, title: "Usuń import" })}${btn("undoImport", "Cofnij", { ic: "undo-2", off: !imp.undo.length })}${btn("addPhotos", "Dodaj zdjęcia", { ic: "plus" })}</div></div>
        ${pending.size ? `<div class="row gap-4 text-sm"><span>Wgrano ${imp.uploaded} z ${imp.total}. Możesz już układać modele.</span><span class="grow">${progress(imp.uploaded, imp.total)}</span></div>` : ""}</div>
      <div class="stack gap-2">
        ${imp.approved ? notice("ok", `Zatwierdzono ${modelsText(imp.approved)}. Tu zostały modele bez kompletu danych.`, btn("go", "Zobacz listę", { cls: "btn-sm", data: { to: "Wystawianie" } }), "check") : ""}
        ${imp.skipped.length ? notice("warn", `${imp.skipped.length > 1 ? "Pominięto pliki" : "Pominięto plik"}: ${imp.skipped.join(", ")}. Przyjmujemy ${FILE_HINT}.${imp.skipped.some((f) => f.endsWith(".HEIC")) ? " Zdjęcia HEIC z iPhone’a zapisz najpierw jako JPEG." : ""}`, btn("hideSkipped", "Ukryj", { cls: "btn-sm" })) : ""}
        <p class="text-sm text-muted">Duży prostokąt to model, mały to jeden kolor. Przeciągnij kolor na inny kolor, żeby połączyć je w jeden model. Kliknij zdjęcia, żeby je zaznaczyć i przenieść.</p>
        <div class="d-table is-${S.tile}">${imp.cards.map((k) => importCard(imp, k, pending)).join("")}</div>
      </div>
      <div class="a-footer d-import-footer"><div class="d-new" data-new><span class="if-color">${icon("plus")} Upuść tutaj, żeby zrobić z tego koloru osobny model</span><span class="if-photos">${icon("plus")} Upuść tutaj, żeby zrobić z tych zdjęć nowy kolor w osobnym modelu</span></div>${imp.picked.length ? pickedBar(imp) : imp.selected.length ? selectionBar(imp) : approveBar(imp, done)}</div>`;
  }

  function importCard(imp, k, pending) {
    const lacks = importMissing(imp, k);
    return `<article class="d-model ${k.groups.length > 1 ? "is-wide" : ""}" data-model="${k.id}"><div class="a-model-head">
        <input class="input" data-f="card:${k.id}:brand" value="${esc(k.brand)}" placeholder="Marka" aria-label="Marka" autocomplete="off">
        <input class="input" data-f="card:${k.id}:code" value="${esc(k.code)}" placeholder="Kod producenta" aria-label="Kod producenta">
        <span class="grow text-sm ${lacks.length ? "text-muted" : "text-success"}">${lacks.length ? `Brakuje: ${esc(lacks.join(", "))}` : `<span class="row">${icon("check")} Komplet</span>`}</span></div>
      ${matchNotice(imp, k)}${sameNames(imp, k).length ? notice("error", `Dwa kolory tego modelu miałyby w ofertach tę samą nazwę „${esc(variantName(sameNames(imp, k)[0]).replace("-", ", "))}”. Zmień odcień albo kolor dodatkowy jednego z nich.`, "", "circle-alert") : ""}
      <div class="d-colors">${k.groups.map((g) => importGroup(imp, k, g, pending)).join("")}</div></article>`;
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

  // Lista z wyszukiwaniem, w aplikacji SingleSearchSelect. S.pop trzyma klucz otwartej listy, COLOR_LISTS wartości pól.
  const COLOR_LISTS = { color: COLORS, shade: SHADES, extra: EXTRAS };
  const comboMatches = () => {
    const [, id, field] = S.pop.slice(6).split(":");
    const words = S.comboQuery.toLowerCase().split(/\s+/).filter(Boolean);
    const list = COLOR_LISTS[field].filter((o) => words.every((w) => o.includes(w)));
    const current = groupById(currentImport(), id)?.g[field];
    return current && field !== "color" && !words.length ? ["", ...list] : list; // pusta wartość czyści pole opcjonalne
  };
  function combo(key, value, empty, label) {
    const open = S.pop === `combo:${key}`;
    const list = open ? comboMatches() : [];
    const at = Math.min(S.comboAt, list.length - 1);
    return `<div class="d-combo"><button type="button" class="select a-select d-combo-btn" data-act="openCombo" data-k="${key}" data-f="${key}" aria-expanded="${open}" aria-label="${label}: ${esc(value) || "nie wybrano"}"><span class="${value ? "" : "text-muted"}">${esc(value) || empty}</span>${icon("chevrons-up-down", "icon-sm")}</button>
      ${open ? `<div class="popover a-pop d-combo-pop is-small"><input class="input" data-f="comboQuery" value="${esc(S.comboQuery)}" placeholder="Szukaj" aria-label="Szukaj: ${label.toLowerCase()}" autocomplete="off">
        <div class="d-combo-list">${list.map((o, i) => `<button type="button" class="a-pop-item ${i === at ? "is-at" : ""}" data-act="pickCombo" data-k="${key}" data-v="${esc(o)}"><span class="grow ${o ? "" : "text-muted"}">${o || "Usuń wybór"}</span>${o && o === value ? icon("check") : ""}</button>`).join("") || '<p class="text-sm text-muted" style="padding:.5rem">Brak wyników.</p>'}</div></div>` : ""}</div>`;
  }

  function importGroup(imp, k, g, pending) {
    const tiles = g.photoIds.map((id) => {
      const p = byId.get(id);
      const error = imp.errors.includes(id);
      return `<div class="f1-tile" role="button" tabindex="0" draggable="true" data-act="selectPhoto" data-id="${id}" data-drag="${id}" aria-selected="${imp.selected.includes(id)}" aria-label="${p.file}" title="${p.file}, ${p.time}">${photo({ color: p.color, view: p.view })}
        ${error ? `<span class="a-tile-state">Nie wgrano<span class="row gap-1">${link("uploadAgain", "Ponów", { id })}${link("dropPhoto", "Usuń", { id })}</span></span>` : pending.has(id) ? `<span class="a-tile-state">${icon("loader-circle", "spin")}</span>` : `<button type="button" tabindex="-1" class="a-tile-btn is-zoom" data-act="zoom" data-id="${id}" title="Powiększ (spacja)" aria-label="Powiększ">${icon("search")}</button>`}</div>`;
    }).join("");
    const picked = imp.picked.includes(g.id);
    return `<div class="d-color ${picked ? "is-picked" : ""}" data-drop="${g.id}" draggable="${!S.pop?.startsWith(`combo:group:${g.id}:`)}" data-color="${g.id}">
      <div class="d-color-head"><label class="row"><input type="checkbox" class="checkbox" data-act="pickColor" data-g="${g.id}" ${picked ? "checked" : ""} aria-label="Zaznacz kolor"><b>${esc(g.color ? colorLabel(g) : "Kolor do wybrania")}</b></label><span class="text-xs text-muted">${photosText(g.photoIds.length)}, ${byId.get(g.photoIds[0]).time}–${byId.get(g.photoIds.at(-1)).time}</span></div>
      <div class="d-color-body"><div class="d-strip">${tiles}</div><div class="a-fields">
        ${combo(`group:${g.id}:color`, g.color, "Kolor", "Kolor")}
        ${combo(`group:${g.id}:shade`, g.shade, "Odcień", "Odcień, opcjonalnie")}
        ${combo(`group:${g.id}:extra`, g.extra, "Kolor dodatkowy", "Kolor dodatkowy, opcjonalnie")}
      </div></div></div>`;
  }

  function pickedBar(imp) {
    const n = imp.picked.length;
    const cards = new Set(imp.picked.map((id) => groupById(imp, id).k));
    const alone = [...cards].every((k) => k.groups.length < 2);
    return `<span class="font-medium">Zaznaczono: ${plural(n, "kolor", "kolory", "kolorów")}</span><div class="row">
      ${btn("sameColor", "To ten sam kolor", { ic: "images", off: n < 2, cls: "btn-important", title: "Scal zaznaczone grupy w jeden kolor" })}${btn("joinPicked", "Połącz w jeden model", { off: cards.size < 2 })}${btn("splitPicked", "Wydziel jako osobny model", { off: alone })}${btn("clearSelection", "Odznacz", { cls: "btn-ghost", ic: "x" })}</div>`;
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
    const fixing = d.fix && !d.lockedBy && FIXES[d.fix.kind].stage === index;
    const locked = !fixing && (readOnly(d) || inherited(d, index));
    return `${demoBar()}<div class="a-layout">${navColumn(index)}<div class="a-main"><div class="stack">
      <div class="row between" style="min-height:2rem"><h1 class="text-xl font-medium">${screen} <span class="text-muted text-base">${esc(name(d))}</span></h1><div class="row gap-4">${screen === "Wynik" ? "" : saveState(d)}${index === 0 ? btn("downloadRaw", "Pobierz surowe zdjęcia (ZIP)", { ic: "download", cls: "btn-sm" }) : ""}${index === 4 ? btn("preview", "Podgląd opisu", { ic: "search", cls: "btn-sm", off: false }) : ""}</div></div>
      ${banners(d, index)}
      ${screen === "Wynik" ? body : `<fieldset class="stack ${fixing ? "is-fixing" : ""}" style="padding:0;margin:0;min-width:0" ${locked ? "disabled" : ""}>${body}</fieldset>`}</div>
      ${screen === "Wynik" || index === PUBLISH ? "" : fixing ? fixFooter(d, index) : stageFooter(d, index)}</div></div>`;
  }

  // W trybie poprawki działa tylko pole z błędem, reszta karty zostaje do wglądu.
  const FIX_FIELDS = { title: ({ ci }) => [`[data-f="title:${ci}"]`, `[data-f="merchant:${ci}"]`], table: () => ['[data-act="editTable"]'], params: (_, d) => [`[data-f="param:${d.params.findIndex((p) => p.name.startsWith("Wysokość"))}"] input`] };
  function unlockFix(root) {
    const form = root.querySelector(".is-fixing");
    if (!form) return;
    const d = draft();
    const allowed = new Set(FIX_FIELDS[d.fix.kind](d.fix, d).flatMap((q) => [...form.querySelectorAll(q)]));
    form.querySelectorAll("button, input, select, textarea").forEach((el) => { if (!allowed.has(el)) el.disabled = true; });
  }
  const fixFooter = (d, index) => { const lacks = missing(d, index); return `<div class="a-footer"><div class="a-missing">${lacks.length ? `<span class="text-muted">Brakuje:</span>${esc(lacks[0].text)}` : '<span class="text-muted">Po zapisaniu wrócisz do wyniku i klikniesz „Ponów”.</span>'}</div><div class="row">${btn("cancelFix", "Odrzuć zmianę", { cls: "btn-outline" })}${btn("saveFix", "Zapisz poprawkę", { cls: "btn-important", ic: "check", off: lacks.length > 0 })}</div></div>`; };

  function saveState(d) {
    if (d.save === "error") return `<span class="row text-sm text-destructive">${icon("circle-alert")} Nie zapisano ostatniej zmiany ${btn("saveAgain", "Spróbuj ponownie", { cls: "btn-sm" })}</span>`;
    if (d.fix) return "";
    if (readOnly(d)) return `<span class="row text-sm text-muted">${icon("lock")} Tylko podgląd</span>`;
    return `<span class="row text-sm text-muted">${d.save === "saving" ? `${icon("loader-circle", "spin")} Zapisuję…` : `${icon("check")} Zapisano`}</span>`;
  }

  function banners(d, index) {
    const out = [];
    if (d.lockedBy) out.push(notice("warn", `${d.lockedBy} edytuje ten model. Będzie można go zmieniać, gdy zamknie kartę albo po 10 minutach bez zmian.`, "", "lock"));
    const result = btn("openResult", "Zobacz wynik", { cls: "btn-sm", data: { id: d.id } });
    if (d.fix && screen !== "Wynik" && FIXES[d.fix.kind].stage === index) {
      const what = { title: `tytuł koloru ${d.colors[d.fix.ci].color}`, table: "tabelę rozmiarów", params: "wysokość obcasa/platformy" }[d.fix.kind];
      out.push(notice("warn", `<b>${FIXES[d.fix.kind].reason}</b><br>Popraw ${what}. Reszta jest zablokowana, bo część ofert już działa.${FIXES[d.fix.kind].shared ? ` Zmiana trafi też do ofert, które już działają (${published(d)}).` : ""}`, "", "pencil"));
    } else if (screen !== "Wynik" && live(d)) out.push(notice("warn", d.pub.state === "running" ? "Model jest publikowany, danych nie można teraz zmienić." : "Część ofert już działa, więc danych modelu nie można tu zmienić. Błędne pole otworzysz przyciskiem „Popraw” w wyniku publikacji.", result, "lock"));
    else if (screen !== "Wynik" && d.pub) out.push(notice("error", "Ostatnia publikacja się nie udała i nic nie powstało. Możesz zmienić wszystko.", result, "circle-alert"));
    if (inherited(d, index)) out.push(notice("info", "Przejęte z modelu i zablokowane. Nowy kolor musi mieć te same dane co pozostałe.", "", "lock"));
    const newest = d.colors.at(-1)?.color;
    if (index === 0 && d.review[0]) out.push(notice("warn", "Dołączono nowe zdjęcia. Sprawdź je i kliknij „Gotowe” jeszcze raz.", "", "triangle-alert"));
    if (index === 3 && d.review[1]) out.push(notice("warn", `Dołączono kolor ${newest}. Uzupełnij jego tytuł i kliknij „Gotowe” jeszcze raz.`, "", "triangle-alert"));
    const changed = index === 4 ? changedParams(d) : [];
    if (changed.length) out.push(notice("warn", `Po napisaniu opisu zmieniono: ${changed.map((x) => `${x.name.toLowerCase()} (${esc(x.from)} → <b>${esc(x.to)}</b>)`).join(", ")}. Teksty się nie zmieniły. Sprawdź specyfikację i pozostałe teksty, potem kliknij „Gotowe”.`, d.sections.some((s) => s.prompt === "spec") && !readOnly(d) ? btn("ai", "Uzupełnij specyfikację ponownie", { cls: "btn-sm", ic: "sparkles", off: aiBusy(d, 4), data: { key: `sec:${d.sections.find((s) => s.prompt === "spec").id}` } }) : "", "triangle-alert"));
    if (index === 1 && d.stockCheck) out.push(notice("warn", `Kolor ${d.stockCheck} przejął wspólne liczby par. Sprawdź, czy się zgadzają, albo rozdziel dostępność na kolory. Potem kliknij „Gotowe”.`, "", "triangle-alert"));
    return out.join("");
  }

  function navColumn(index) {
    const closed = S.order.filter((id) => !S.open.includes(id));
    return `<nav class="a-nav" aria-label="Otwarte modele">${btn("go", "Wszystkie wersje robocze", { cls: "btn-sm btn-ghost", ic: "chevron-left", data: { to: "Wystawianie" } })}
      ${S.open.map((id) => (id === S.active ? navActive(S.drafts[id], index) : navClosed(S.drafts[id]))).join("")}
      ${closed.length ? `<div>${btn("popOpen", "Otwórz kolejny model", { cls: "btn-sm btn-outline", ic: "plus" })}${S.pop === "open" ? `<div class="stack gap-1" style="margin-top:0.375rem">${closed.map((id) => `<button type="button" class="a-pop-item" data-act="openModel" data-id="${id}">${thumbs(S.drafts[id].colors.slice(0, 1))}${esc(name(S.drafts[id]))}</button>`).join("")}</div>` : ""}</div>` : ""}</nav>`;
  }
  const navHead = (d, act) => `<div class="a-nav-head"><button type="button" data-act="${act}" data-id="${d.id}"><span class="row"><span class="f1-thumb">${photo({ color: d.colors[0].color, cut: true })}</span><span><b>${esc(name(d))}</b><br><span class="text-xs text-muted">${d.pub?.state === "running" ? `publikacja ${finished(d)}/${planned(d)}` : d.pub?.state === "stopped" ? "publikacja zatrzymana" : d.pub ? `nieudane: ${failed(d).length}` : d.newColorOnly ? `nowy kolor: ${d.colors[0].color}` : plural(d.colors.length, "kolor", "kolory", "kolorów")}</span></span></span></button>
    <button type="button" class="a-mark-btn a-muted-btn" data-act="closeModel" data-id="${d.id}" title="Zamknij kartę" aria-label="Zamknij kartę ${esc(name(d))}">${icon("x")}</button></div>${d.pub ? `<div style="padding:0 0.625rem 0.5rem">${progress(finished(d), planned(d))}</div>` : ""}`;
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
    const loose = index === 2 ? d.params.filter((p) => !p.required && p.status === "proposal").length + (d.featuresState === "proposal" ? 1 : 0) : 0;
    if (loose) return `<span class="text-muted">Niezaakceptowane propozycje (${loose}) nie zostaną zapisane.</span>`;
    if (index === 1 && !offerCount(d)) return `<span class="text-muted">Same zera: etap można zakończyć, ale modelu nie da się wystawić.</span>`;
    return '<span class="text-muted">Wszystko uzupełnione.</span>';
  }

  // ---------- Etapy 1–2 ----------

  const aiPhoto = (c, kind, state) => ({ key: `ai${++uid}`, color: c.color, view: kind === "thumb" ? "bok" : "para", state, kind });
  const realPhotos = (c) => c.photos.filter((p) => !["making", "proposal"].includes(p.state));
  const AI_PHOTO = { thumb: "Miniaturka", use: "Zdjęcie w użyciu" };
  // Puste miejsce na kolejne zdjęcie. Z AI powstają tylko dwa rodzaje zdjęć.
  const aiSlot = (ci) => `<div class="d-ai-slot"><span class="row gap-1 text-xs text-muted">${icon("sparkles", "icon-sm")} Dodaj z AI</span>${Object.entries(AI_PHOTO).map(([kind, label]) => `<button type="button" class="btn btn-sm btn-outline" data-act="addAi" data-c="${ci}" data-kind="${kind}">${label}</button>`).join("")}</div>`;
  const photoPicture = (p) => photo({ color: p.color, view: p.view, cut: p.kind !== "use", bad: p.bad });

  function stagePhotos(d) {
    const withThumb = d.colors.filter((c) => c.photos.some((p) => p.kind === "thumb" && p.state === "ai"));
    const uneven = withThumb.length && withThumb.length < d.colors.length;
    return (uneven ? notice("warn", `Miniaturkę AI ma tylko: ${withThumb.map((c) => c.color).join(", ")}. Numery zdjęć w opisie oznaczą przez to inne ujęcia w różnych kolorach.`, "", "triangle-alert") : "") + `<p class="text-sm text-muted">Pierwsze zdjęcie to miniatura. Kliknij zdjęcie, żeby sprawdzić wycięcie. Przeciągnij, żeby zmienić kolejność${d.colors.length > 1 ? " albo kolor" : ""}.</p>` + d.colors.map((c, ci) => `<div class="card d-photos" data-f="colorphotos:${ci}" data-photos="${ci}" tabindex="-1"><div class="card-content stack gap-2">
      <div class="row"><h2 class="font-medium">${esc(colorLabel(c))}</h2>${c.isNew && d.review[0] ? '<span class="badge">Nowy</span>' : ""}<span class="text-sm text-muted">${photosText(realPhotos(c).length)}</span><span class="grow"></span>${btn("addColorPhotos", "Dodaj zdjęcia", { ic: "upload", cls: "btn-sm", data: { c: ci }, title: `Dodaj zdjęcia: ${esc(colorLabel(c))}` })}</div>
      <div class="a-photos">${c.photos.map((p, i) => `<div class="f1-tile" role="button" tabindex="0" draggable="true" data-act="openPhoto" data-c="${ci}" data-i="${i}" data-sort="${ci}:${i}">${photoPicture(p)}
        ${p.state === "making" ? `<span class="a-tile-state">${icon("loader-circle", "spin")}Tworzę: ${AI_PHOTO[p.kind].toLowerCase()}</span>` : p.state === "work" ? `<span class="a-tile-state">${icon("loader-circle", "spin")}Usuwam tło</span>` : p.state === "error" ? `<span class="a-tile-state">${icon("circle-alert")}Nie udało się wyciąć${link("recut", "Ponów", { c: ci, i })}</span>` : ""}
        ${i === 0 ? '<span class="badge">Miniatura</span>' : p.isNew && d.review[0] ? '<span class="badge">Nowe</span>' : p.state === "manual" ? '<span class="badge badge-secondary">Podmienione</span>' : p.state === "ai" ? `<span class="badge badge-secondary">${icon("sparkles")} AI</span>` : p.state === "proposal" ? `<span class="badge">${icon("sparkles")} Do akceptacji</span>` : ""}
        ${i > 0 && !["making", "proposal"].includes(p.state) ? `<span class="d-number">${i + 1}</span>` : ""}
        ${["making", "proposal"].includes(p.state) ? "" : `<button type="button" class="a-tile-btn is-keep is-delete" data-act="removePhoto" data-c="${ci}" data-i="${i}" title="Usuń zdjęcie" aria-label="Usuń zdjęcie ${i + 1}">${icon("trash-2")}</button>`}
        ${i > 0 && !["making", "proposal"].includes(p.state) ? `<button type="button" class="a-tile-btn is-prev" data-act="shift" data-c="${ci}" data-i="${i}" data-by="-1" aria-label="Przesuń wcześniej">${icon("chevron-left")}</button>` : ""}
        ${i < realPhotos(c).length - 1 ? `<button type="button" class="a-tile-btn is-next" data-act="shift" data-c="${ci}" data-i="${i}" data-by="1" aria-label="Przesuń dalej">${icon("chevron-right")}</button>` : ""}</div>`).join("")}${aiSlot(ci)}</div></div></div>`).join("");
  }

  // Wybór tabeli rozmiarów z wyszukiwaniem (w aplikacji SingleSearchSelect) i dodawaniem nowej.
  const tableMatches = () => { const words = (S.tableQuery ?? "").toLowerCase().split(/\s+/).filter(Boolean); return Object.keys(S.tables).filter((n) => words.every((w) => n.toLowerCase().includes(w))).sort((a, b) => a.localeCompare(b, "pl")); };
  function tablePicker(d) {
    const open = S.pop === "table";
    const list = open ? tableMatches() : [];
    const at = Math.min(S.tableAt ?? 0, Math.max(0, list.length - 1));
    const about = (n) => `${S.tables[n][0][0]}–${S.tables[n].at(-1)[0]}, wkładka ${fmt(S.tables[n][0][1])}–${fmt(S.tables[n].at(-1)[1])} cm`;
    return `<div class="d-combo"><button type="button" class="select a-select d-combo-btn" data-act="openTables" data-f="d:sizeTable" aria-expanded="${open}" ${d.newColorOnly ? "disabled" : ""}><span class="${d.sizeTable ? "" : "text-muted"}">${esc(d.sizeTable) || "Wybierz tabelę"}</span>${icon("chevrons-up-down", "icon-sm")}</button>
      ${d.sizeTable && (d.tableLost || d.fix?.kind === "table") ? `<div style="margin-top:0.5rem">${btn("editTable", "Popraw tabelę", { ic: "pencil", cls: "btn-sm btn-important" })}</div>` : ""}
      ${open ? `<div class="popover a-pop d-combo-pop"><input class="input" data-f="tableQuery" value="${esc(S.tableQuery)}" placeholder="Szukaj tabeli" aria-label="Szukaj tabeli rozmiarów" autocomplete="off">
        <div class="d-combo-list">${list.map((n, i) => `<button type="button" class="a-pop-item ${i === at ? "is-at" : ""}" data-act="pickTable" data-v="${esc(n)}"><span class="grow">${esc(n)}<br><span class="text-xs text-muted">${about(n)}</span></span>${n === d.sizeTable ? icon("check") : ""}</button>`).join("") || '<p class="text-sm text-muted" style="padding:.5rem">Nie ma takiej tabeli.</p>'}</div>
        ${btn("newTable", "Dodaj nową tabelę", { ic: "plus", cls: "btn-sm btn-outline" })}</div>` : ""}</div>`;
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
        <div class="field"><span class="label">Tabela rozmiarów ${d.newColorOnly ? icon("lock", "icon-sm") : ""}</span>${tablePicker(d)}${d.newColorOnly ? '<p class="field-description">Przejęta z modelu</p>' : ""}</div></div></div>
      <div class="card"><div class="card-content stack gap-2"><div class="row between"><div><h2 class="font-medium">Dostępność</h2><p class="text-sm text-muted">${d.split ? "Każdy kolor ma swoje liczby par." : d.colors.length > 1 ? `Te same liczby par dla każdego z ${d.colors.length} kolorów, a nie suma wszystkich.` : "Liczba par każdego rozmiaru."} Gdy rozmiaru nie ma, wpisz 0.</p></div></div>
        ${d.sizes.length ? `<div class="table-container"><table class="table a-stock"><thead><tr><th>Rozmiar</th>${d.sizes.map((s) => `<th>${s}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr><td>${r.label}${isZeroColor(d, r.color) && d.split ? '<br><span class="is-none">bez ofert</span>' : ""}</td>${d.sizes.map((s) => { const zero = !isEmpty(r.stock[s]) && Number(r.stock[s]) === 0; return `<td><input class="input f1-stock" inputmode="numeric" data-f="stock:${r.ci}:${s}" value="${esc(r.stock[s])}" aria-label="${r.label}, rozmiar ${s}"><span class="is-none">${zero ? "bez oferty" : "&nbsp;"}</span></td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
        ${d.colors.length > 1 ? `<div>${d.split ? btn("askJoinStock", "Jedna tabela dla wszystkich kolorów", { cls: "btn-sm btn-outline" }) : btn("splitStock", "Rozdziel na kolory", { cls: "btn-sm btn-outline", ic: "plus" })}</div>` : ""}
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

  const paramText = (p) => (p.multi ? p.value.join(", ") : `${p.value}${p.unit ? ` ${p.unit}` : ""}`);
  const paramName = (p) => `<span class="d-prop-name">${p.name}${p.required ? "" : '<br><span class="text-xs">opcjonalny</span>'}</span>`;
  const chips = (p, pi, act) => `<span class="row wrap gap-1">${p.options.map((o) => { const on = p.multi ? p.value.includes(o) : p.value === o; return `<button type="button" class="toggle toggle-outline toggle-sm" data-act="${act}" data-p="${pi}" data-v="${o}" data-state="${on ? "on" : "off"}" aria-pressed="${on}">${o}</button>`; }).join("")}</span>`;
  const numberInput = (p, pi) => `<span class="a-price"><input class="input" inputmode="decimal" data-f="param:${pi}" value="${esc(p.value)}" aria-label="${p.name}" autocomplete="off"> ${p.unit}</span>`;
  const paramControl = (p, pi) => (p.multi ? chips(p, pi, "toggleParam") : p.options ? select(`param:${pi}`, p.value, p.options, p.required ? "Wybierz" : "brak", p.name) : numberInput(p, pi));

  // Pola modelu spoza parametrów Allegro.
  function modelFields(d) {
    const locked = inherited(d, 2);
    if (locked) return `<div class="card"><div class="card-header"><h2 class="card-title">Pozostałe dane</h2></div><div class="card-content"><div class="d-props">${[["Producent odpowiedzialny", d.producer], ["Cechy produktu", d.features.join(", ")], ["Inne informacje", d.otherInfo]].map(([label, value]) => `<div class="d-prop"><span class="d-prop-name">${label}</span><span>${esc(value) || "brak"}</span></div>`).join("")}</div></div></div>`;
    const proposal = d.featuresState === "proposal";
    const hint = d.producersDown ? "" : d.producer && d.producer === BRAND_PRODUCER[brandKey(d.brand)] ? `Podpowiedziany z ostatnio wystawionego modelu ${esc(d.brand)}.` : d.producer ? "" : `Pierwszy model marki ${esc(d.brand)}, więc nie ma podpowiedzi. Następnym razem wpisze się sam.`;
    return `<div class="card"><div class="card-header"><h2 class="card-title">Pozostałe dane</h2></div><div class="card-content stack">
      <div class="field"><label class="label" for="producer">Producent odpowiedzialny</label><select class="select a-select" id="producer" data-f="d:producer" ${d.producersDown ? "disabled" : ""}><option value="">Wybierz</option>${PRODUCERS.map((o) => `<option ${o === d.producer ? "selected" : ""}>${o}</option>`).join("")}</select>
        ${d.producersDown ? notice("warn", d.producer ? `Allegro nie podało listy producentów. Zostaje ${esc(d.producer)}, możesz pracować dalej.` : "Allegro nie podało listy producentów.", btn("producersAgain", "Spróbuj ponownie", { cls: "btn-sm", ic: "refresh-cw" }), "cloud-off") : hint ? `<p class="field-description">${hint}</p>` : ""}</div>
      <div class="field ${proposal ? "d-feature-proposal" : ""}"><div class="row wrap"><span class="label">Cechy produktu</span><span class="text-sm text-muted">opcjonalne, pomagają w wyszukiwarce sklepu</span>${proposal ? `<span class="badge badge-outline">${icon("sparkles")} Propozycja</span><span class="grow"></span>${btn("rejectFeatures", "Wyczyść", { cls: "btn-sm btn-ghost" })}${btn("acceptFeatures", `Zaakceptuj (${d.features.length})`, { cls: "btn-sm", ic: "check" })}` : ""}</div>
        <span class="row wrap gap-1">${FEATURES.map((o) => { const on = d.features.includes(o); return `<button type="button" class="toggle toggle-outline toggle-sm" data-act="toggleFeature" data-v="${o}" data-state="${on ? "on" : "off"}" aria-pressed="${on}">${o}</button>`; }).join("")}</span></div>
      <div class="field"><label class="label" for="other">Inne informacje</label><input class="input" id="other" maxlength="128" data-f="d:otherInfo" value="${esc(d.otherInfo)}" autocomplete="off"><p class="field-description">Opcjonalna notatka, widoczna tylko w panelu. ${d.otherInfo.length}/128</p></div></div></div>`;
  }

  function stageParams(d) {
    const all = d.params.map((p, pi) => ({ p, pi }));
    const known = `<p class="text-sm text-muted">${icon("lock", "icon-sm")} Znane z importu: ${esc(name(d))}, ${d.colors.length > 1 ? "kolory" : "kolor"} ${d.colors.map((c) => c.color).join(", ")}. Parametry są wspólne dla wszystkich kolorów.${d.tpl === "m2" ? " Gdy jeden kolor jest dla dziewczynki, a drugi dla chłopca, zaznacz obie wartości płci." : ""}</p>`;
    const props = (list) => `<div class="d-props">${list.map(({ p, pi }) => `<div class="d-prop" data-f="param:${pi}" tabindex="-1">${paramName(p)}<span class="grow">${paramControl(p, pi)}</span></div>`).join("")}</div>`;
    if (inherited(d, 2)) return `<div class="card"><div class="card-content"><div class="d-props">${d.params.map((p) => `<div class="d-prop">${paramName(p)}<span>${esc(paramText(p)) || "brak"}</span></div>`).join("")}</div></div></div>${modelFields(d)}${known}`;
    const bar = `<div>${aiBar("params", d.paramsAi, "Uzupełnij z AI")}</div>`;
    if (d.paramsAi === "busy") return bar + modelFields(d) + known;
    const asked = all.filter(({ p }) => p.asked);
    const proposed = all.filter(({ p }) => p.status === "proposal");
    const rest = all.filter(({ p }) => !p.asked && p.status !== "proposal");
    const left = asked.filter(({ p }) => p.status !== "ok").length;
    const question = ({ p, pi }) => `<div class="d-question ${p.status === "ok" ? "is-done" : ""}" data-f="param:${pi}" tabindex="-1">${p.status === "ok" ? icon("check", "text-success") : icon("info")}
      <div class="stack gap-2 grow"><div><span class="font-medium">${p.ask ?? p.name}</span> <span class="text-sm text-muted">${p.name}${p.required ? "" : ", opcjonalne"}</span></div>${p.options ? chips(p, pi, "answer") : numberInput(p, pi)}</div></div>`;
    return `${bar}
      ${asked.length ? `<div class="card"><div class="card-header"><h2 class="card-title">Potrzebne odpowiedzi</h2><p class="card-description">${left ? `AI nie ma pewności. ${left === asked.length ? plural(left, "pytanie", "pytania", "pytań") : `Zostało ${left} z ${asked.length}`}.` : "Wszystkie odpowiedzi są."}</p></div><div class="card-content d-questions">${asked.map(question).join("")}</div></div>` : ""}
      ${proposed.length ? `<div class="card"><div class="card-header"><h2 class="card-title">Propozycje do sprawdzenia</h2><p class="card-description">Porównaj ze zdjęciami. Zmieniona wartość jest od razu przyjęta.</p></div><div class="card-content d-check">
        <div class="d-check-photos">${["bok", "góra", "tył", "podeszwa"].map((view) => `<div class="f1-tile">${photo({ color: d.colors[0].color, view, cut: true })}</div>`).join("")}</div>
        <div class="stack grow"><div class="d-props">${proposed.map(({ p, pi }) => `<div class="d-prop" data-f="param:${pi}" tabindex="-1">${paramName(p)}${S.editParam === pi ? `<span class="grow">${paramControl(p, pi)}</span>` : `<span class="grow">${esc(paramText(p))}</span>${btn("editParam", "", { ic: "pencil", cls: "btn-sm btn-ghost", data: { p: pi }, title: `Zmień: ${p.name}` })}`}${btn("acceptParam", "", { ic: "check", cls: "btn-sm", data: { p: pi }, title: `Przyjmij: ${p.name}` })}</div>`).join("")}</div>
          <div>${btn("acceptParams", `Zaakceptuj ${plural(proposed.length, "propozycję", "propozycje", "propozycji")}`, { cls: "btn-important", ic: "check-check" })}</div></div></div></div>` : ""}
      ${rest.length ? `<div class="card"><div class="card-header"><h2 class="card-title">${asked.length || proposed.length ? "Uzupełnione" : "Parametry"}</h2></div><div class="card-content">${props(rest)}</div></div>` : ""}${modelFields(d)}${known}`;
  }

  // Nazwa innego koloru tego modelu w tytule, także odmieniona („białe”). Tylko podpowiada, niczego nie zmienia.
  function foreignColor(d, c) {
    for (const x of d.colors) {
      if (x === c || x.color === c.color) continue;
      const word = c.title.match(new RegExp(`(?<!\\p{L})${x.color.slice(0, -1)}(?:ych|ego|ej|ym|y|a|e|ą)(?!\\p{L})`, "iu"))?.[0];
      if (word) return word;
    }
    return "";
  }
  function stageTitles(d) {
    const at = Math.min(S.titleAt, d.colors.length - 1);
    const c = d.colors[at];
    const max = titleMax(d);
    const others = d.colors.map((x, ci) => ({ x, ci })).filter(({ ci }) => ci !== at);
    const long = c.title.length > max;
    const note = { copied: "skopiowany", own: "zmieniony osobno", ai: "z propozycji" };
    const fixColor = (x) => { const word = foreignColor(d, x); return word ? `<div class="d-fix-color text-sm">${icon("triangle-alert", "icon-sm")} Popraw kolor: w tytule jest „${esc(word)}”, a to kolor ${esc(x.color)}.</div>` : ""; };
    const line = ({ x, ci }) => `<div class="d-prop d-title-line"><span class="f1-thumb">${photo({ color: x.color, cut: true })}</span><div class="grow"><div class="text-sm text-muted">${esc(colorLabel(x))}${x.title && note[x.from] ? ` · ${note[x.from]}` : ""}${x.isNew && d.review[1] ? ' <span class="badge">Nowy</span>' : ""}</div>
        ${x.title ? `<span>${esc(x.title)}</span> <span class="text-sm ${x.title.length > max ? "text-destructive" : "text-muted"}">${x.title.length}/${max}</span>${fixColor(x)}${d.merchantOn && x.merchant !== x.title ? `<div class="text-sm text-muted">Merchant Center: ${esc(x.merchant) || "brak tytułu"}</div>` : ""}` : '<span class="text-muted">brak tytułu</span>'}</div>
        ${btn("titleColor", x.title ? "Zmień" : "Wpisz osobno", { ic: "pencil", cls: "btn-sm btn-ghost", data: { c: ci } })}</div>`;
    return `<div class="card"><div class="card-content stack">
        <div class="row"><span class="f1-thumb">${photo({ color: c.color, cut: true })}</span><label class="label text-base" for="title">Tytuł: ${esc(colorLabel(c))}</label></div>
        <div><input class="input d-title-input" id="title" data-f="title:${at}" value="${esc(c.title)}" aria-invalid="${long}" autocomplete="off" placeholder="Wpisz tytuł albo wybierz propozycję">
          <div class="text-sm ${long ? "text-destructive" : "text-muted"}" style="margin-top:.35rem">${c.title.length}/${max} znaków${long ? ", Allegro nie przyjmie dłuższego" : ""}. Rozmiar dopisze się sam.</div>${fixColor(c)}</div>
        ${c.ai === "ready" ? `<div class="stack gap-2">${c.proposals.map((t, pi) => `<button type="button" class="a-proposal" data-act="useTitle" data-c="${at}" data-p="${pi}"><span>${esc(t)}</span><span class="text-sm text-muted">${t === c.title ? "wybrany" : `${t.length}/${max}`}</span></button>`).join("")}</div>` : ""}
        <div>${aiBar(`title:${at}`, c.ai, "Zaproponuj tytuły")}</div>
        <div class="separator"></div>
        <div class="field"><label class="label" for="merchant">Tytuł Merchant Center</label>${d.merchantOn ? `<input class="input d-title-input" id="merchant" maxlength="${MERCHANT_MAX}" data-f="merchant:${at}" value="${esc(c.merchant)}" autocomplete="off">
          <p class="field-description">${c.merchant.length}/${MERCHANT_MAX} znaków. Wpisuje się sam z tytułu oferty i zmienia razem z nim. Zmiana tutaj nie zmienia tytułu oferty.</p>` : `<p class="text-sm text-muted">Merchant Center jest wyłączony w etapie ${link("openModel", "Wystawienie", { id: d.id, stage: PUBLISH })}.</p>`}</div></div></div>
      ${others.length ? `<div class="card"><div class="card-header"><h2 class="card-title">Pozostałe kolory</h2><p class="card-description">Kopiowanie wpisuje ten sam tytuł. Nazwę koloru popraw potem przy każdym z osobna.</p><div class="card-action">${btn("copyTitle", `Kopiuj do pozostałych kolorów (${others.length})`, { off: !c.title.trim(), data: { c: at }, cls: others.some(({ x }) => !x.title) ? "btn-important" : "" })}</div></div><div class="card-content">${others.map(line).join("")}</div></div>` : ""}`;
  }

  function stageDescription(d) {
    const texts = d.sections.filter(needsText);
    const proposals = texts.filter((s) => s.status === "proposal").length;
    const state = texts[0]?.ai;
    const common = texts.length > 0 && texts.every((s) => isBlank(s) && s.ai === state) && !inherited(d, 4);
    const whole = !common || !texts.some((s) => s.prompt) ? "" : state === "none" ? btn("aiAll", "Wygeneruj teksty", { ic: "sparkles", cls: "btn-important" }) : aiBar("all", state);
    return `<div class="stack gap-2">${d.imported ? notice("info", `Opis z modelu ${esc(d.imported)}. Tytuł, specyfikacja i rozmiarówka nie są importowane, bo dotyczą tego buta. Sprawdź teksty i zdjęcia.`, btn("undoDescription", "Przywróć poprzedni", { cls: "btn-sm", off: !S.before })) : ""}
        <div class="row wrap">${whole}${proposals ? btn("acceptSections", `Zaakceptuj wszystkie teksty (${proposals})`, { cls: "btn-important", ic: "check-check" }) : ""}${btn("askImport", "Importuj opis z innego modelu", { ic: "download" })}</div></div>
      <div class="d-sections">${d.sections.map((s, i) => insertBar(d, i) + sectionCard(d, s, i, common && state !== "none")).join("")}</div>
<div class="d-add">${btn("addSection", "Dodaj sekcję", { ic: "plus", data: { at: d.sections.length } })}${d.sections.some((s) => s.kind === "title") ? "" : btn("addSection", "Przywróć tytuł oferty", { ic: "plus", cls: "btn-outline", data: { kind: "title", at: 0 } })}</div>`;
  }

  const insertBar = (d, i) => `<div class="d-insert">${btn("addSection", "Wstaw sekcję", { ic: "plus", cls: "btn-sm btn-ghost", data: { at: i }, title: `Wstaw sekcję ${i ? `pod: ${sectionName(d.sections[i - 1], d)}` : "na początku"}` })}</div>`;
  const layoutPicker = (s) => `<span class="row gap-1" role="group" aria-label="Układ sekcji">${LAYOUTS.map((l) => { const on = l.join() === s.layout.join(); const label = l.map((x) => LAYOUT_NAMES[x]).join(" i "); return `<button type="button" class="toggle toggle-outline toggle-sm d-layout" data-act="layout" data-s="${s.id}" data-v="${l.join()}" data-state="${on ? "on" : "off"}" aria-pressed="${on}" title="${label}" aria-label="Układ: ${label}">${l.map((x) => `<span class="is-${x}">${x === "image" ? icon("image", "icon-sm") : ""}</span>`).join("")}</button>`; }).join("")}</span>`;

  function sectionCard(d, s, i, quiet) {
    const kind = KINDS[s.kind];
    const title = sectionName(s, d);
    const state = !needsText(s) ? "" : s.status === "proposal" ? `<span class="badge badge-outline">${icon("sparkles")} Propozycja</span>${btn("acceptSection", "Akceptuj", { cls: "btn-sm", data: { s: s.id } })}` : s.status === "ok" && hasText(s) ? `<span class="row text-sm text-success">${icon("check")} Tekst gotowy</span>` : s.prefilled ? '<span class="text-sm text-muted">Wpisane: rozmiar, długość wkładki i kolor</span>' : "";
    let text = 0; let image = 0;
    const slots = s.layout.map((type) => (type === "image" ? imageSlot(d, s, image++) : textSlot(d, s, text++)));
    return `<div class="card a-section ${s.status === "proposal" && needsText(s) ? "is-proposal" : ""}" data-f="row:${s.id}" tabindex="-1"><div class="card-content stack gap-2">
      <div class="row between wrap"><div class="row"><h2 class="font-medium">${title}</h2>${state}</div>
        <div class="row gap-1">${kind.fixed ? "" : layoutPicker(s)}${btn("moveSection", "", { ic: "chevron-up", cls: "btn-sm btn-ghost", data: { s: s.id, by: -1 }, off: i === 0, title: `Przesuń wyżej: ${title}` })}${btn("moveSection", "", { ic: "chevron-down", cls: "btn-sm btn-ghost", data: { s: s.id, by: 1 }, off: i === d.sections.length - 1, title: `Przesuń niżej: ${title}` })}${kind.always ? `<span class="d-lock" title="Rozmiarówki nie można usunąć">${icon("lock", "icon-sm")}</span>` : btn("removeSection", "", { ic: "trash-2", cls: "btn-sm btn-ghost", data: { s: s.id }, title: `Usuń sekcję: ${title}` })}</div></div>
      <div class="d-slots is-${s.layout.join("-")}">${slots.join("")}</div>
      ${needsText(s) && !inherited(d, 4) && !quiet ? `<div>${sectionAi(s)}</div>` : ""}</div></div>`;
  }
  // Polecenie: gotowe (z listy) albo własne. Tekst już wpisany można też poprawić krótką uwagą.
  function sectionAi(s) {
    const key = `sec:${s.id}`;
    if (["busy", "error", "limit"].includes(s.ai)) return aiBar(key, s.ai);
    const blank = isBlank(s);
    const own = `own:${s.id}`;
    const picker = `${select(`secprompt:${s.id}`, PROMPTS[s.prompt] ?? OWN_PROMPT, [...Object.values(PROMPTS), OWN_PROMPT], null, "Polecenie dla AI")}${s.prompt ? "" : `<input class="input" data-f="prompt:${own}" value="${esc(S.prompts[own])}" placeholder="Napisz, o czym ma być tekst, np. pianka EVA i dlaczego szybko schnie" aria-label="Własne polecenie dla AI">`}${btn("ai", blank ? "Generuj tekst" : "Generuj ponownie", { cls: "btn-sm", ic: blank ? "sparkles" : "refresh-cw", data: { key }, off: !s.prompt && !S.prompts[own]?.trim() })}`;
    const fix = blank ? "" : `<div class="a-ai"><input class="input" data-f="prompt:${key}" value="${esc(S.prompts[key])}" placeholder="Co poprawić?" aria-label="Co poprawić w tekście">${btn("aiFix", "Popraw", { cls: "btn-sm", ic: "wand-sparkles", data: { key }, off: !S.prompts[key]?.trim() })}</div>`;
    return `<div class="d-prompt ${s.prompt && !blank ? "is-row" : ""}">${fix}<div class="a-ai">${picker}</div></div>`;
  }

  function textSlot(d, s, n) {
    if (s.kind === "title") return `<div class="d-fixed"><b class="text-lg">${esc(d.colors[0].title) || "Tytuł oferty"}</b><p class="text-sm text-muted">Wstawia się sam, dla każdego koloru jego własny.</p></div>`;
    if (s.kind === "size") return `<div class="d-fixed d-box text-sm">${sizeText(d)}</div>`;
    const t = s.texts[n];
    return `<div class="d-box d-text"><input data-f="sec:${s.id}:${n}:head" value="${esc(t.head)}" placeholder="Nagłówek (opcjonalnie)" aria-label="Nagłówek, ${sectionName(s)}">
      <textarea data-f="sec:${s.id}:${n}:body" aria-label="Tekst, ${sectionName(s)}" placeholder="Wpisz tekst albo wygeneruj${s.prompt === "spec" ? ". Możesz użyć {kolor}, {rozmiar}, {długość wkładki}" : ""}">${esc(t.body)}</textarea></div>`;
  }
  // Ta sama treść co getFormattedSizingTable w kodzie: instrukcja i cała tabela, nie jeden rozmiar.
  function sizeText(d) {
    const rows = S.tables[d.sizeTable];
    return `<b class="text-base">Jak dobrać rozmiar?</b><p><b>1.</b> Stojąc na kartce papieru odrysuj kontur stopy.</p><p><b>2.</b> Zmierz w centymetrach odległość pomiędzy najdalszymi punktami (A).</p><p><b>3.</b> Dodaj do wyniku 0,5 cm i porównaj z długościami podanymi poniżej:</p>${rows ? `<ul>${rows.map(([size, length]) => `<li><b>r. ${size}</b> - ${fmt(length)} cm</li>`).join("")}</ul>` : '<p class="text-muted">Długości pojawią się po wybraniu tabeli rozmiarów w Danych podstawowych.</p>'}`;
  }

  const GUIDE = `<svg class="f1-photo" viewBox="0 0 128 112" role="img" aria-label="jak dobrać rozmiar"><rect width="128" height="112" fill="#fff"/><rect x="38" y="8" width="52" height="96" fill="#f4f2ee" stroke="#999"/><path d="M64 16c12 0 16 16 13 32-1 12 1 20-1 32-2 14-22 14-24 0-2-12 0-20-1-32-3-16 1-32 13-32z" fill="#e8c7ad" stroke="#0005"/><path d="M100 16v76m-4-70l4-6 4 6m-8 64l4 6 4-6" stroke="#333" stroke-width="2" fill="none"/><text x="110" y="58" font-size="12" fill="#333">A</text></svg>`;
  const photoNo = (c, no) => realPhotos(c)[Number(no) - 1];
  const without = (d, no) => d.colors.filter((c) => !photoNo(c, no));
  function imageSlot(d, s, n) {
    if (s.kind === "size") return `<div class="d-image"><div class="f1-tile">${GUIDE}</div><p class="text-sm text-muted">Stałe zdjęcie</p></div>`;
    const no = s.images[n];
    const pick = (inner, label) => `<button type="button" class="d-image-btn" data-act="pickImage" data-s="${s.id}" data-n="${n}" aria-label="${label}">${inner}</button>`;
    if (!no) return `<div class="d-image">${pick(`<span class="d-empty">${icon("image", "icon-lg")}Wybierz zdjęcie</span>`, `Wybierz zdjęcie ${n + 1}, ${sectionName(s)}`)}</div>`;
    const lacking = without(d, no);
    const first = d.colors.find((c) => photoNo(c, no));
    return `<div class="d-image">${pick(`<span class="f1-tile">${first ? photoPicture(photoNo(first, no)) : ""}<span class="badge">Nr ${no}</span></span>`, `Zmień zdjęcie nr ${no}, ${sectionName(s)}`)}
      ${d.colors.length > 1 ? `<div class="a-mini">${d.colors.map((c) => `<span class="f1-thumb ${photoNo(c, no) ? "" : "d-lack"}" title="${c.color}${photoNo(c, no) ? "" : ": brak zdjęcia"}">${photoNo(c, no) ? photoPicture(photoNo(c, no)) : icon("x")}</span>`).join("")}</div>` : ""}
      ${lacking.length ? `<div class="d-error">${icon("circle-alert", "icon-sm")}<span>Brak zdjęcia nr ${no}: ${lacking.map((c) => c.color).join(", ")}. Wybierz inny numer albo ${link("openModel", "dodaj zdjęcie", { id: d.id, stage: 0 })}.</span></div>` : ""}</div>`;
  }

  // Opis tak, jak zobaczy go klient: dla jednego koloru i rozmiaru.
  function renderDescription(d, c, size) {
    const length = S.tables[d.sizeTable]?.find(([x]) => x === size)?.[1];
    const vars = { kolor: c.color, rozmiar: size, marka: d.brand, "kod producenta": d.code, "długość wkładki": length ? `${fmt(length)} cm` : "", "tytuł oferty": c.title };
    const put = (text) => esc(text).replace(/\{([^}]+)\}/g, (all, key) => esc(vars[key] ?? all)).replace(/\n/g, "<br>");
    const text = (s, n) => {
      if (s.kind === "title") return `<b class="text-xl">${esc(c.title) || "Brak tytułu"}</b>`;
      if (s.kind === "size") return sizeText(d);
      const t = s.texts[n];
      return `${t.head ? `<b class="text-lg">${put(t.head)}</b>` : ""}<p>${put(t.body) || '<span class="text-muted">brak tekstu</span>'}</p>`;
    };
    const image = (s, n) => { const p = s.kind === "size" ? null : photoNo(c, s.images[n]); return s.kind === "size" ? `<div class="f1-tile">${GUIDE}</div>` : p ? `<div class="f1-tile">${photoPicture(p)}</div>` : `<div class="d-empty">${icon("image")} ${s.images[n] ? "Brak zdjęcia w tym kolorze" : "Nie wybrano zdjęcia"}</div>`; };
    return `<div class="d-preview">${d.sections.map((s) => { let t = 0; let m = 0; return `<div class="d-preview-row ${s.layout.length > 1 ? "is-two" : ""}">${s.layout.map((type) => `<div>${type === "image" ? image(s, m++) : text(s, t++)}</div>`).join("")}</div>`; }).join("")}</div>`;
  }

  // ---------- Wystawienie i wynik ----------

  const matrix = (d, cell, action = () => "") => `<div class="table-container"><table class="table a-stock"><thead><tr><th>Kolor</th>${d.sizes.map((s) => `<th>${s}</th>`).join("")}<th></th></tr></thead><tbody>${d.colors.map((c, ci) => `<tr><td>${esc(colorLabel(c))}</td>${d.sizes.map((s) => `<td>${cell(c, s)}</td>`).join("")}<td>${action(c, ci)}</td></tr>`).join("")}</tbody></table></div>`;
  const offerCell = (state, title) => `<span class="a-offer is-${state}" title="${title}" aria-label="${title}">${{ ok: icon("check"), skip: "–", wait: icon("clock") }[state]}</span>`;

  function stagePublish(d) {
    const undone = [0, 1, 2, 3, 4].filter((i) => !d.done[i] || missing(d, i).length);
    const prices = missing(d, PUBLISH);
    const count = offerCount(d);
    const zero = d.colors.filter((c) => isZeroColor(d, c));
    const skipped = d.colors.map((c) => [c.color, d.sizes.filter((s) => !isEmpty(amount(d, c, s)) && Number(amount(d, c, s)) === 0)]).filter((x) => x[1].length);
    const sameSkip = skipped.length === d.colors.length && skipped.length > 1 && skipped.every(([, s]) => s.join() === skipped[0][1].join());
    const skippedText = sameSkip ? `rozmiar ${skipped[0][1].join(", ")} we wszystkich kolorach` : skipped.map(([c, s]) => `${c} ${s.length === d.sizes.length ? "wszystkie rozmiary" : s.join(", ")}`).join("; ");
    const price = ([key, label]) => `<div class="field"><label class="label" for="p${key}">${label}</label><div class="a-price"><input id="p${key}" class="input" inputmode="decimal" data-f="price:${key}" value="${esc(d.prices[key])}"> zł</div></div>`;
    const termNames = { shipping: "Dostawa", returns: "Zwroty", implied: "Reklamacje", warranty: "Gwarancja" };
    const lacks = [...undone.map((i) => link("openModel", `${STAGES[i]}: ${missing(d, i)[0] ? esc(missing(d, i).map((m) => m.text).slice(0, 2).join(", ")) : "kliknij „Gotowe”"}`, { id: d.id, stage: i })), ...prices.map((m) => (m.key === "table" ? `<span>Tabela „${esc(d.sizeTable)}” nie istnieje na Allegro. ${link("editTable", "Popraw tabelę")}</span>` : link("focus", m.text, { key: m.key })))];
    return `<div class="a-publish"><div class="stack"><div class="card"><div class="card-content stack"><h2 class="font-medium">Ceny</h2><p class="text-sm text-muted">${d.waitsFor ? "Podpowiedziane z modelu, z którego odłożono kolor." : d.newColorOnly ? "Podpowiedziane z pierwszego wystawienia modelu." : "Jedna cena na wszystkie kolory i rozmiary."}</p>${Object.entries(F1.channels).map(price).join("")}</div></div>
      <div class="card"><div class="card-content stack"><h2 class="font-medium">Warunki</h2>${Object.entries(termNames).map(([key, label]) => `<div class="field"><span class="label">${label}</span>${select(`term:${key}`, d.terms[key], F1.terms[key], null, label)}</div>`).join("")}</div></div>
      <div class="card"><div class="card-content stack gap-2"><label class="label d-check-row"><input type="checkbox" class="checkbox" data-f="merchantOn" ${d.merchantOn ? "checked" : ""}> Dodaj do Merchant Center</label><p class="text-sm text-muted">${d.merchantOn ? "Reklamy i bezpłatne wyniki w Google." : "Model nie pojawi się w Google. Na Allegro i w sklepie będzie jak zwykle."}</p></div></div></div>
      <div class="card"><div class="card-content stack"><div class="row between"><h2 class="font-medium">Co powstanie</h2>${btn("offerPreview", "Podgląd oferty", { ic: "search", cls: "btn-sm" })}</div>
        ${waiting(d) ? notice("warn", `Ten kolor można wystawić dopiero po wystawieniu modelu ${esc(name(d))}.`, d.waitsFor && S.drafts[d.waitsFor] ? btn("openModel", "Otwórz model", { cls: "btn-sm", data: { id: d.waitsFor } }) : "", "clock") : ""}
        ${lacks.length ? `<div class="a-notice is-warn" style="align-items:flex-start">${icon("triangle-alert")}<span class="grow stack gap-1"><b>Do uzupełnienia</b>${lacks.join("")}</span></div>` : ""}
        ${d.sizes.length ? matrix(d, (c, s) => (isEmpty(amount(d, c, s)) ? offerCell("wait", "brak liczby par") : offerCell(hasOffer(d, c, s) ? "ok" : "skip", hasOffer(d, c, s) ? "powstanie oferta" : "bez oferty, stan 0")), (c, ci) => (d.newColorOnly ? "" : btn("postpone", "Odłóż", { cls: "btn-sm btn-ghost", off: d.colors.length < 2, data: { c: ci }, title: d.colors.length < 2 ? "Nie można odłożyć ostatniego koloru" : `Odłóż ${c.color} do osobnej wersji roboczej` }))) : '<p class="text-sm text-muted">Tabela pojawi się po wybraniu rozmiarów.</p>'}
        ${d.sizes.length && !count ? notice("error", "Wszystkie rozmiary mają stan 0. Żeby wystawić model, wpisz co najmniej jedną parę.", link("openModel", "Dane podstawowe", { id: d.id, stage: 1 }), "circle-alert") : `${skipped.length ? `<p class="text-sm">Bez oferty na Allegro (stan 0): ${skippedText}.</p>` : ""}${zero.length ? notice("warn", `Kolor ${zero.map((c) => c.color).join(", ")} ma same zera. Zapisze się z modelem, ale nie będzie go na Allegro ani na liście w sklepie.`, "", "triangle-alert") : ""}`}
        ${d.producerGone ? notice("warn", `Producenta „${esc(d.producer)}” nie ma już na koncie Allegro. Oferty dostaną „${DEFAULT_PRODUCER}”.`, link("openModel", "Zmień w Parametrach", { id: d.id, stage: 2 }), "triangle-alert") : ""}
        <p class="text-sm text-muted">Allegro: ${plural(count, "oferta", "oferty", "ofert")}. Sklep${d.merchantOn ? " i Merchant Center" : ""}: ${plural(d.colors.length, "kolor", "kolory", "kolorów")}, wszystkie rozmiary.</p>
        ${btn("publish", count ? `Wystaw ${offersText(count)}` : "Wystaw", { cls: "btn-important btn-lg", ic: "send", off: !readyToPublish(d) })}</div></div></div>`;
  }

  // Blok akcji z F9 (makieta akcje-d): ten sam pas, wiersze i przyciski co w zakładce „Akcje w tle”.
  const CASES = {
    data: ["Do poprawy", "pencil"], check: ["Wymaga sprawdzenia", "search"], retry: ["Do ponowienia", "refresh-cw"],
    busy: ["Ponawianie", "loader-circle"], wait: ["Czeka na ponowienie", "clock"], ok: ["Udane", "circle-check"],
  };
  const itemName = (o) => (o.kind === "gmc" ? "Merchant Center" : `Rozmiar ${o.size}`);
  const itemIds = (list) => list.map((o) => o.id).join(",");
  // Element, który raz się nie udał, zostaje na liście także po ponowieniu.
  const isRow = (o) => PROBLEMS.includes(o.state) || o.tries > 1 || (o.tries > 0 && ["wait", "busy"].includes(o.state));
  function actionRow(d, list) {
    const [o] = list;
    const fixed = o.state === "data" && d.pub.fixed.includes(o.fix);
    const [label, ic] = CASES[o.state];
    const many = list.length > 1;
    const sizes = many ? plural(list.length, "rozmiar", "rozmiary", "rozmiarów") : itemName(o);
    const where = many ? [...new Set(list.map((x) => x.color))].map((color) => `${color}: ${list.filter((x) => x.color === color).map((x) => x.size).join(", ")}`).join("; ") : o.ref;
    const retryBtn = (text, cls = "") => btn("retryItems", text, { cls: `btn-sm ${cls}`, ic: "refresh-cw", data: { ids: itemIds(list) } });
    const steps = {
      data: () => btn("fixItem", FIXES[o.fix].label, { cls: `btn-sm ${fixed ? "btn-outline" : "btn-important"}`, ic: "pencil", data: { fix: o.fix, c: o.ci } }) + retryBtn(many ? `Ponów poprawione (${list.length})` : "Ponów", fixed ? "btn-important" : "btn-outline"),
      retry: () => retryBtn("Ponów", "btn-outline"),
      check: () => btn("outside", "Otwórz w Allegro", { cls: "btn-sm btn-important", ic: "external-link" }) + btn("askNumber", "Wykonało się", { cls: "btn-sm btn-outline", data: { ids: o.id } }) + btn("retryItems", "Nie wykonało się, ponów", { cls: "btn-sm btn-outline", data: { ids: o.id, sure: 1 } }),
      ok: () => `<span class="row text-sm">${icon("check", "text-success")} udane</span>`,
      busy: () => `<span class="row text-sm">${icon("loader-circle", "spin")} w toku</span>`,
      wait: () => `<span class="row text-sm text-muted">${icon("clock")} czeka</span>`,
    }[o.state]();
    const tone = PROBLEMS.includes(o.state) ? "text-destructive" : o.state === "ok" ? "text-success" : "text-muted";
    return `<li class="d-act-row">${icon(ic, `${tone} ${o.state === "busy" ? "spin" : ""}`)}
      <div class="row"><span class="f1-thumb">${photo({ color: o.color, cut: true })}</span><div><p class="font-medium">${sizes}</p><p class="text-xs text-muted">${esc(where)}</p></div></div>
      <div><p class="font-medium">${fixed ? "Poprawione, kliknij „Ponów”" : label}${o.again && PROBLEMS.includes(o.state) && !fixed ? '<span class="text-muted">, ponowione, wynik ten sam</span>' : ""}</p>
        ${o.reason && !fixed && PROBLEMS.includes(o.state) ? `<p>${esc(o.reason)}${o.state === "retry" ? " 3 próby." : ""}</p>` : ""}${o.state === "check" ? "<p>Ponowienie może utworzyć drugą taką samą ofertę.</p>" : ""}${many && o.state === "data" && !fixed ? '<p class="text-muted">Jedna poprawka dotyczy wszystkich.</p>' : ""}</div>
      <div class="d-act-steps">${steps}</div></li>`;
  }
  // Elementy bez kłopotów, po kolorach.
  function actionDetails(d) {
    const lines = [["ok", "Udane", "check"], ["busy", "W toku", "loader-circle"], ["wait", "Czeka", "clock"], ["stop", "Pominięte", "skip-forward"]];
    return `<div class="d-act-details">${d.colors.map((c, ci) => {
      const own = d.pub.items.filter((o) => o.ci === ci);
      const calm = own.filter((o) => !isRow(o));
      return `<div class="d-act-group"><div class="row"><span class="f1-thumb">${photo({ color: c.color, cut: true })}</span><div><p class="font-medium">${esc(colorLabel(c))}</p><p class="text-xs text-muted">udane ${own.filter((o) => o.state === "ok").length} z ${own.length}</p></div></div>
        <div>${lines.map(([state, label, ic]) => { const list = calm.filter((o) => o.state === state); return list.length ? `<div class="d-act-line"><span class="row gap-1">${icon(ic, `${state === "ok" ? "text-success" : "text-muted"} ${state === "busy" ? "spin" : ""}`)}${label} (${list.length})</span><span>${list.map((o) => (state === "ok" ? link("outside", itemName(o)) : itemName(o))).join('<span class="text-muted"> · </span>')}</span></div>` : ""; }).join("")}</div></div>`;
    }).join("")}</div>`;
  }
  function actionBlock(d) {
    const { pub } = d;
    const bad = failed(d);
    const retryable = items(d, "retry");
    const stopped = items(d, "stop").length;
    const waitingCount = items(d, "wait").length;
    const rows = [];
    for (const o of pub.items.filter(isRow).sort((a, b) => ["data", "check", "retry"].indexOf(a.state) - ["data", "check", "retry"].indexOf(b.state))) {
      const same = o.state === "data" && rows.find((x) => x[0].state === "data" && x[0].fix === o.fix);
      if (same) same.push(o); else rows.push([o]);
    }
    const ok = `udane ${finished(d)} z ${planned(d)}`;
    const [main, sub, ic, tone] = {
      running: [`${pub.stopping ? "Zatrzymywanie" : "Trwa"}, ${finished(d) + bad.length} z ${planned(d)}`, [bad.length && `nieudane: ${bad.length}`, `w toku: ${items(d, "busy").length}`, waitingCount && `czeka: ${waitingCount}`].filter(Boolean).join(", "), "loader-circle", "spin"],
      partial: [`Nieudane: ${bad.length}`, stopped ? `${ok}, pominięte: ${stopped}` : ok, "circle-alert", "text-destructive"],
      stopped: ["Zatrzymana", `${ok}, pominięte: ${stopped}`, "circle-stop", "text-muted"],
      done: ["Udana", ok, "circle-check", "text-success"],
    }[pub.state];
    const others = bad.length - retryable.length;
    const buttons = [
      pub.state === "running" && waitingCount && !pub.stopping ? btn("stopPublish", "Zatrzymaj", { cls: "btn-sm btn-outline", ic: "circle-stop" }) : "",
      stopped && pub.state !== "running" ? btn("runSkipped", `Uruchom pominięte (${stopped})`, { cls: "btn-sm btn-outline", ic: "play" }) : "",
      retryable.length && pub.state !== "running" ? btn("retryItems", `Ponów nieudane (${retryable.length})`, { cls: "btn-sm btn-important", ic: "refresh-cw", data: { ids: itemIds(retryable) } }) : "",
      pub.state === "partial" ? btn("settle", "Oznacz jako załatwione", { cls: "btn-sm btn-ghost", ic: "check-check" }) : "",
    ].join("");
    return `<div class="d-act"><div class="d-act-head">${icon(ic, `icon-lg ${tone}`)}
        <div><h2 class="font-medium">Allegro i Merchant Center</h2><p class="text-xs text-muted">Marek, 10:20</p></div>
        <div><p class="font-medium">${main}</p>${pub.state === "running" ? progress(finished(d) + bad.length, planned(d)) : ""}<button type="button" class="a-link text-xs text-muted" data-act="toggleAction" aria-expanded="${pub.open}">${sub}${icon(pub.open ? "chevron-up" : "chevron-down", "icon-sm")}</button></div>
        <div class="d-act-steps">${buttons}${others && retryable.length && pub.state !== "running" ? `<p class="text-xs text-muted">„Ponów nieudane” pominie: ${[[items(d, "data").length, "do poprawy"], [items(d, "check").length, "do sprawdzenia"]].filter(([n]) => n).map((x) => x.join(" ")).join(", ")}</p>` : ""}</div></div>
      ${rows.length ? `<ul class="d-act-rows">${rows.map((list) => actionRow(d, list)).join("")}</ul>` : ""}${pub.open ? actionDetails(d) : ""}</div>`;
  }

  function viewResult(d) {
    if (!d.pub) return notice("info", "Ten model nie był jeszcze wystawiany.", btn("openModel", "Przejdź do wystawienia", { cls: "btn-sm", data: { id: d.id, stage: PUBLISH } }));
    const { pub } = d;
    const nextId = S.open.find((id) => id !== d.id && !readOnly(S.drafts[id]) && !(waiting(S.drafts[id]) && firstOpenStage(S.drafts[id]) === PUBLISH));
    const next = nextId ? btn("openModel", `Następny: ${esc(name(S.drafts[nextId]))}`, { data: { id: nextId }, cls: pub.state === "partial" ? "" : "btn-important" }) : btn("go", "Wróć do listy", { data: { to: "Wystawianie" } });
    const offers = published(d);
    const left = pub.items.filter((o) => o.state !== "ok");
    const [head, sub] = pub.gone && left.length ? ["Publikacja jest niepełna", `Brakuje: ${left.length} z ${planned(d)}. Wznowienie utworzy tylko brakujące, gotowych nie powtórzy.`]
      : pub.state === "done" ? ["Model wystawiony", `${plural(offers, "oferta", "oferty", "ofert")} na Allegro, ${plural(d.colors.length, "kolor", "kolory", "kolorów")} w sklepie${d.merchantOn ? " i w Merchant Center" : ""}. Model zniknął z wersji roboczych.`]
        : pub.state === "running" ? ["Publikacja", "Trwa w tle. Możesz zamknąć kartę i pracować dalej."]
          : offers ? ["Publikacja", `Model jest w sklepie ze wszystkimi kolorami, a udane oferty już działają. ${pub.state === "stopped" ? "Reszta czeka na uruchomienie." : "Zostały poniższe sprawy."}`]
            : ["Publikacja", pub.state === "stopped" ? "Publikacja zatrzymana, zanim powstała pierwsza oferta." : "Nic nie powstało. Możesz zmienić w karcie wszystko, nie tylko błędne pole."];
    return `<div class="row between"><div class="row">${pub.state === "done" ? icon("circle-check", "icon-lg text-success") : ""}<div><h2 class="text-lg font-medium">${head}</h2><p class="text-sm text-muted">${sub}</p></div></div><div class="row">${pub.state === "done" ? btn("go", "Zobacz oferty", { cls: "btn-outline", data: { to: "Po wystawieniu" } }) : ""}${pub.gone && left.length ? btn("resume", `Wznów publikację (${left.length})`, { cls: "btn-important", ic: "play" }) : ""}${next}</div></div>
      ${pub.gone && left.length ? `<ul class="d-left">${d.colors.map((c, ci) => [c, left.filter((o) => o.ci === ci)]).filter(([, list]) => list.length).map(([c, list]) => `<li>${esc(colorLabel(c))}: ${list.map((o) => (o.size ? `rozmiar ${o.size}` : "Merchant Center")).join(", ")}</li>`).join("")}</ul>` : pub.gone ? "" : actionBlock(d)}
      ${pub.zero.length ? `<p class="text-sm text-muted">Bez oferty, stan 0: ${zeroText(pub.zero, d.colors.length)}.</p>` : ""}`;
  }
  const zeroText = (zero, colors) => (zero.length === colors && colors > 1 && zero.every(([, list]) => list.join() === zero[0][1].join()) ? `rozmiar ${zero[0][1].join(", ")} we wszystkich kolorach` : zero.map(([color, list]) => `${color} ${list.join(", ")}`).join("; "));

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
    if (dialog.type === "number") {
      const o = draft().pub.items.find((x) => x.id === dialog.id);
      const good = /^\d{10,11}$/.test(dialog.number);
      return dialogFrame("Podaj numer oferty", `<p class="dialog-description">${esc(o.ref)}, rozmiar ${o.size}. Numer jest w adresie oferty na Allegro. Panel sprawdzi, czy to oferta tego rozmiaru, i podłączy ją do modelu.</p><input class="input" inputmode="numeric" data-f="offerNumber" value="${esc(dialog.number)}" placeholder="np. 17384920561" aria-label="Numer oferty" autocomplete="off">`, `<span class="grow text-sm text-muted">${dialog.number && !good ? "Numer ma 10 albo 11 cyfr." : ""}</span>${cancel}${btn("saveNumber", "Podłącz ofertę", { cls: "btn-important", ic: "check", off: !good })}`);
    }
    if (dialog.type === "delete") {
      const imp = dialog.kind === "import" ? S.imports.find((i) => i.id === dialog.id) : null;
      const d = S.drafts[dialog.id];
      const count = imp ? sequence(imp).length : d.colors.reduce((sum, c) => sum + c.photos.length, 0);
      return dialogFrame(imp ? `Usunąć ${imp.label.replace("Import", "import")}?` : `Usunąć ${esc(name(d))}?`, `<p class="dialog-description">${imp ? `Znikną wszystkie grupy i ${photosText(count)}, także surowe pliki. Modele już zatwierdzone z tego importu zostają.` : `Zniknie wersja robocza i ${photosText(count)}, także surowe pliki.`} Tego nie da się cofnąć.</p>`, cancel + btn("confirmDelete", "Usuń", { cls: "btn-destructive", ic: "trash-2" }));
    }
    if (dialog.type === "zoom") { const p = byId.get(dialog.id); return dialogFrame(`${p.file}, ${p.time}`, `<div class="f1-tile">${photo(p)}</div>`, btn("zoomBy", "Poprzednie", { ic: "chevron-left", data: { by: -1 } }) + btn("zoomBy", "Następne", { ic: "chevron-right", data: { by: 1 } })); }
    const d = draft();
    if (dialog.type === "photo") {
      const c = d.colors[dialog.c];
      const p = c.photos[dialog.i];
      const at = { c: dialog.c, i: dialog.i };
      const off = readOnly(d);
      if (p.state === "proposal" || p.state === "making") {
        const key = `photo:${p.key}`;
        return dialogFrame(`${AI_PHOTO[p.kind]} AI: ${esc(colorLabel(c))}`, `<div class="a-compare"><div class="stack gap-1"><span class="text-sm text-muted">Oryginał</span><div class="f1-tile">${photo({ color: c.color, view: "bok", cut: true })}</div></div><div class="stack gap-1"><span class="text-sm text-muted">Propozycja</span><div class="f1-tile">${photoPicture(p)}${p.state === "making" ? `<span class="a-tile-state">${icon("loader-circle", "spin")}Tworzę zdjęcie</span>` : ""}</div></div></div>
          <p class="text-sm text-muted">Sprawdź, czy kolor, podeszwa i szczegóły buta są takie same jak na oryginale.</p>
          <div class="a-ai"><input class="input" data-f="prompt:${key}" value="${esc(S.prompts[key])}" placeholder="Co poprawić?" aria-label="Co poprawić na zdjęciu">${btn("redoAi", S.prompts[key]?.trim() ? "Popraw" : "Generuj ponownie", { cls: "btn-sm", ic: "refresh-cw", data: at, off: off || p.state === "making" })}</div>`,
          btn("rejectAi", "Odrzuć", { cls: "btn-outline", data: at, off }) + btn("acceptAi", p.kind === "thumb" ? "Akceptuj i ustaw jako pierwsze" : "Akceptuj", { cls: "btn-important", ic: "check", data: at, off: off || p.state === "making" }), true);
      }
      return dialogFrame(`${esc(colorLabel(c))}, zdjęcie ${dialog.i + 1} z ${c.photos.length}`, `<div class="a-compare">${p.state === "ai" ? '<div class="f1-tile row" style="justify-content:center"><span class="text-sm text-muted">Zdjęcie AI nie ma surowej wersji</span></div>' : `<div class="stack gap-1"><span class="text-sm text-muted">Surowe</span><div class="f1-tile">${photo(p)}</div></div>`}<div class="stack gap-1"><span class="text-sm text-muted">Po obróbce</span><div class="f1-tile">${photoPicture(p)}${p.state === "work" ? `<span class="a-tile-state">${icon("loader-circle", "spin")}Usuwam tło</span>` : p.state === "error" ? '<span class="a-tile-state">Nie udało się wyciąć</span>' : ""}</div></div></div>
        <div class="row wrap">${btn("replacePhoto", "Podmień plikiem", { ic: "upload", data: at, off })}${btn("recut", "Wytnij ponownie", { ic: "refresh-cw", data: at, off: off || p.state === "ai" })}${btn("makeFirst", "Ustaw jako miniaturę", { ic: "image", data: at, off: off || dialog.i === 0 })}${btn("removePhoto", "Usuń zdjęcie", { ic: "trash-2", cls: "btn-ghost", data: at, off })}</div>
        ${d.colors.length > 1 ? `<div class="row wrap"><span class="text-sm text-muted">Przenieś do koloru:</span>${d.colors.map((x, ci) => (ci === dialog.c ? "" : btn("movePhotoTo", esc(colorLabel(x)), { cls: "btn-sm btn-outline", data: { ...at, to: ci }, off }))).join("")}</div>` : ""}`,
        btn("photoBy", "Poprzednie", { ic: "chevron-left", data: { by: -1 } }) + btn("photoBy", "Następne", { ic: "chevron-right", data: { by: 1 } }), true);
    }
    if (dialog.type === "joinStock") return dialogFrame("Z którego koloru wziąć liczby?", `<p class="dialog-description">Kolory mają różne stany. Wybrane liczby zastąpią pozostałe.</p><div class="stack gap-2">${d.colors.map((c, ci) => btn("joinStock", `${esc(colorLabel(c))}: ${d.sizes.map((s) => c.stock[s] || "–").join(", ")}`, { cls: "btn-outline", data: { c: ci } })).join("")}</div>`, cancel);
    if (dialog.type === "table") {
      const { table } = dialog;
      const { edit } = dialog;
      const errors = tableErrors(table, edit);
      const lost = edit && d.tableLost;
      return dialogFrame(edit ? `Tabela „${esc(table.name)}”` : "Nowa tabela rozmiarów", `<div class="stack">
          ${dialog.refused ? notice("error", "Allegro nie przyjęło tabeli: nazwa jest już zajęta na koncie. Tabela jest zapisana w panelu. Zmień nazwę i spróbuj ponownie.", "", "circle-alert") : lost ? notice("warn", "Allegro nie ma tej tabeli. Sprawdź dane i zapisz, wtedy powstanie.", "", "triangle-alert") : ""}
          ${edit ? '<p class="text-sm text-muted">Z tabeli mogą korzystać także inne modele. Zmiana obejmie je wszystkie.</p>' : ""}
          <div class="grid-2"><div class="field"><label class="label" for="tn">Nazwa tabeli</label><input id="tn" class="input" maxlength="32" data-f="table:name" value="${esc(table.name)}" placeholder="np. Lavora sneakersy 36–41" autocomplete="off"></div>
          <div class="field"><span class="label">Charakterystyka rozmiarówki</span>${select("table:accuracy", table.accuracy, ["normalna", "zaniżona", "zawyżona"], null, "Charakterystyka rozmiarówki")}</div></div>
          <table class="table d-size-rows"><thead><tr><th>Rozmiar</th><th>Długość wkładki (cm)</th><th></th></tr></thead><tbody>${table.rows.map((r, n) => `<tr><td><input class="input" data-f="table:size:${n}" value="${esc(r[0])}" ${edit ? "disabled" : ""} aria-label="Rozmiar, wiersz ${n + 1}" placeholder="np. 36"></td><td><input class="input" inputmode="decimal" data-f="table:length:${n}" value="${esc(r[1])}" aria-label="Długość wkładki, wiersz ${n + 1}" placeholder="np. 23,5"></td><td>${edit ? "" : btn("tableDrop", "", { ic: "x", cls: "btn-sm btn-ghost", off: table.rows.length < 2, data: { n }, title: `Usuń wiersz ${n + 1}` })}</td></tr>`).join("")}</tbody></table>
          ${edit ? "" : `<div>${btn("tableRow", "Dodaj rozmiar", { ic: "plus", cls: "btn-sm btn-outline" })}</div>`}</div>`,
        `<span class="grow text-sm text-muted">${errors[0] ?? ""}</span>${btn("closeDialog", "Odrzuć", { cls: "btn-outline", data: { force: 1 } })}${btn("saveTable", edit ? "Zapisz tabelę" : "Dodaj tabelę", { cls: "btn-important", ic: edit ? "check" : "plus", off: errors.length > 0 })}`);
    }
    if (dialog.type === "image") {
      const s = sectionById(d, dialog.s);
      const max = Math.max(...d.colors.map((c) => realPhotos(c).length));
      const usedBy = (no) => d.sections.filter((x) => x.images.slice(0, imageSlots(x)).includes(no)).map((x) => sectionName(x, d));
      return dialogFrame("Wybierz zdjęcie do opisu", `<p class="dialog-description">Wybierasz numer. Każdy kolor wstawi swoje zdjęcie o tym numerze, dlatego numer musi mieć każdy kolor. Brakujące zdjęcia dodasz w etapie Zdjęcia.</p>
        <div class="d-pick" style="grid-template-columns: repeat(${Math.min(max, 8)}, minmax(0, 1fr))">${Array.from({ length: max }, (_, i) => String(i + 1)).map((no) => { const lacking = without(d, no); return `<button type="button" class="d-pick-col" data-act="chooseImage" data-v="${no}" ${lacking.length ? "disabled" : ""} aria-pressed="${s.images[dialog.n] === no}"><b>Nr ${no}</b>${d.colors.map((c) => `<span class="f1-thumb ${photoNo(c, no) ? "" : "d-lack"}">${photoNo(c, no) ? photoPicture(photoNo(c, no)) : icon("x")}</span>`).join("")}<span class="text-xs text-muted">${lacking.length ? `brak: ${lacking.map((c) => c.color).join(", ")}` : usedBy(no).length ? `użyte: ${esc(usedBy(no)[0].toLowerCase())}` : ""}</span></button>`; }).join("")}</div>`, cancel, true);
    }
    if (dialog.type === "import") {
      const words = dialog.query.toLowerCase().split(/\s+/).filter(Boolean);
      const list = DESCRIPTION_SOURCES.map((x, n) => ({ x, n })).filter(({ x }) => words.every((w) => `${x.brand} ${x.code} ${x.label} ${x.color}`.toLowerCase().includes(w)));
      const chosen = DESCRIPTION_SOURCES[dialog.n];
      return dialogFrame("Importuj opis z innego modelu", `<input class="input" style="max-width:none" data-f="importQuery" value="${esc(dialog.query)}" placeholder="Szukaj: marka, kod, rodzaj buta" aria-label="Szukaj modelu" autocomplete="off">
        <div class="stack gap-1">${list.map(({ x, n }) => `<button type="button" class="a-pop-item d-source" data-act="importPick" data-n="${n}" aria-pressed="${n === dialog.n}"><span class="f1-thumb">${photo({ color: x.color, cut: true })}</span><span class="grow"><b>${x.brand} ${x.code}</b><br><span class="text-sm text-muted">${x.label}, ${x.state}</span></span>${n === dialog.n ? icon("check") : ""}</button>`).join("") || '<p class="text-sm text-muted">Nie ma takiego modelu.</p>'}</div>
        <p class="text-sm text-muted">Przejdą teksty, układ sekcji i numery zdjęć. Specyfikacja zostanie z tego modelu. ${d.sections.some((s) => hasText(s) || s.images.some(Boolean)) ? "Zastąpią obecny opis, ale da się to cofnąć." : ""}</p>`, cancel + btn("importDescription", chosen ? `Importuj z ${chosen.brand} ${chosen.code}` : "Importuj", { cls: "btn-important", ic: "download", off: !chosen }), true);
    }
    const c = d.colors[dialog.c] ?? d.colors[0];
    const size = dialog.size ?? d.sizes[0] ?? "";
    return dialogFrame(dialog.type === "offer" ? "Podgląd oferty" : "Podgląd opisu", `<div class="row">${select("preview:c", colorLabel(c), d.colors.map(colorLabel), null, "Kolor")}${d.sizes.length ? select("preview:size", size, d.sizes, null, "Rozmiar") : ""}</div>${dialog.type === "offer" ? `<div class="row gap-4" style="align-items:flex-start"><span style="width:12rem" class="f1-tile">${photo({ color: c.color, cut: true })}</span><div class="stack gap-2"><b class="text-lg">${esc(c.title || "Brak tytułu")}</b><span class="text-xl">${d.prices.AL1 ? `${esc(d.prices.AL1)} zł` : "Brak ceny"}</span><span class="text-sm text-muted">${d.terms.shipping}, ${d.terms.returns}</span></div></div>` : ""}${renderDescription(d, c, size)}`, btn("closeDialog", "Zamknij", { data: { force: 1 } }), true);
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
    unlockFix(root);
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
    closeDialog: ({ force }, el, event) => { if (force || (event.target === el && S.dialog.type !== "table")) S.dialog = null; },
    focus: ({ key }) => { if (/^(title|merchant):/.test(key)) S.titleAt = Number(key.split(":")[1]); setTimeout(() => {
      const el = document.querySelector(`[data-f="${CSS.escape(key)}"]`);
      el?.scrollIntoView({ block: "center" });
      ((el?.dataset.f.startsWith("param:") && el.querySelector("button, input, select")) || el)?.focus({ preventScroll: true });
    }); },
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
    undoImport: () => { const imp = currentImport(); Object.assign(imp, imp.undo.pop(), { undoKey: "", selected: [], picked: [] }); },
    addPhotos: () => {
      const imp = currentImport();
      changeImport(imp, () => imp.cards.push(card([group(ids(40, 42).map((id) => { const copy = { ...byId.get(id), id: `x${++uid}`, file: `DSC_${4200 + uid}.JPG`, time: `15:0${uid % 10}` }; byId.set(copy.id, copy); return copy.id; }))])));
      imp.total += 3;
      upload(imp);
    },
    hideSkipped: () => { currentImport().skipped = []; },
    uploadAgain: ({ id }) => { const imp = currentImport(); later(() => { imp.errors = imp.errors.filter((x) => x !== id); }, 600); },
    dropPhoto: ({ id }) => { const imp = currentImport(); imp.selected = [id]; A.removePhotos(); },
    tile: ({ v }) => { S.tile = v; },
    pickColor: ({ g }) => { const imp = currentImport(); imp.selected = []; imp.picked = imp.picked.includes(g) ? imp.picked.filter((x) => x !== g) : [...imp.picked, g]; },
    sameColor: () => { const imp = currentImport(); changeImport(imp, () => {
      const list = allGroups(imp).filter(({ g }) => imp.picked.includes(g.id));
      const [first, ...rest] = list;
      rest.forEach(({ k, g }) => { const ids = [...g.photoIds]; inheritFields(first.g, g, ["color", "extra", "shade"]); movePhotos(imp, ids, first.g); if (k !== first.k && k.groups.every((x) => !x.photoIds.length)) inheritFields(first.k, k, ["brand", "code"]); });
      first.k.decision = null;
    }); imp.picked = []; },
    joinPicked: () => { const imp = currentImport(); changeImport(imp, () => { const { k } = allGroups(imp).find(({ g }) => imp.picked.includes(g.id)); imp.picked.forEach((id) => moveColor(imp, id, k)); }); imp.picked = []; },
    splitPicked: () => { const imp = currentImport(); changeImport(imp, () => imp.picked.forEach((id) => splitOff(imp, id))); imp.picked = []; },
    popMove: ({ g }) => { S.pop = S.pop === g ? null : g; },
    movePhotos: ({ g }) => { const imp = currentImport(); S.pop = null; changeImport(imp, () => movePhotos(imp, imp.selected, groupById(imp, g).g)); },
    extract: () => { const imp = currentImport(); changeImport(imp, () => {
      const owner = allGroups(imp).find(({ g }) => g.photoIds.includes(imp.selected[0]));
      const fresh = group([]);
      owner.k.groups.splice(owner.k.groups.indexOf(owner.g) + 1, 0, fresh);
      movePhotos(imp, imp.selected, fresh);
    }); },
    removePhotos: () => { const imp = currentImport(); const n = imp.selected.length; changeImport(imp, () => { const gone = new Set(imp.selected); imp.cards.forEach((k) => k.groups.forEach((g) => (g.photoIds = g.photoIds.filter((id) => !gone.has(id))))); }); imp.selected = []; toast(`Usunięto ${photosText(n)}.`, "undoImport", "Cofnij"); },
    clearSelection: () => { Object.assign(currentImport(), { selected: [], picked: [] }); S.pop = null; },
    selectPhoto: ({ id }, el, event) => {
      const imp = currentImport();
      imp.picked = [];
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
    askDelete: ({ kind, id }) => { S.dialog = { type: "delete", kind, id }; },
    confirmDelete: () => {
      const { kind, id } = S.dialog;
      S.dialog = null;
      if (kind === "import") { S.imports = S.imports.filter((i) => i.id !== id); toast("Usunięto import razem ze zdjęciami."); if (screen === "Import") go("Wystawianie"); return; }
      const label = name(S.drafts[id]);
      delete S.drafts[id];
      S.order = S.order.filter((x) => x !== id);
      S.open = S.open.filter((x) => x !== id);
      S.selected = (S.selected ?? []).filter((x) => x !== id);
      toast(`Usunięto ${label} razem ze zdjęciami.`);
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
      if (i === 4) rememberParams(d);
      toast(`„${STAGES[i]}” gotowe.`, "undoDone", "Cofnij", { id: d.id, stage: i });
      openModel(d.id, nextStage(d, i));
    },
    undoDone: ({ id, stage }) => { const d = draft(id); S.toast = null; if (!d || live(d)) return; d.done[stage] = false; openModel(d.id, Number(stage)); },
    saveAgain: () => touch(draft()),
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
    addAi: ({ c, kind }) => { const d = draft(); const p = aiPhoto(d.colors[c], kind, "making"); d.colors[c].photos.push(p); touch(d); aiCall(() => { p.state = "proposal"; }); },
    redoAi: ({ c, i }) => { const p = draft().colors[c].photos[i]; p.state = "making"; aiCall(() => { p.state = "proposal"; }); },
    rejectAi: ({ c, i }) => { const d = draft(); d.colors[c].photos.splice(Number(i), 1); S.dialog = null; touch(d); },
    // Miniaturka trafia na pierwsze miejsce, zdjęcie w użyciu na koniec.
    acceptAi: ({ c, i }) => { const d = draft(); const { photos } = d.colors[c]; const [p] = photos.splice(Number(i), 1); p.state = "ai"; if (p.kind === "thumb") photos.unshift(p); else photos.splice(photos.length - photos.filter((x) => ["making", "proposal"].includes(x.state)).length, 0, p); S.dialog = null; touch(d); warnNumbers(d, p.kind === "thumb"); },
    removePhoto: ({ c, i }) => takePhoto(Number(c), Number(i)),
    movePhotoTo: ({ c, i, to }) => takePhoto(Number(c), Number(i), Number(to)),
    undoPhoto: () => { const { d, c, i, p, done } = S.undoPhoto; d.colors.forEach((x) => { x.photos = x.photos.filter((o) => o !== p); }); d.colors[c].photos.splice(i, 0, p); d.done = done; S.toast = null; touch(d); },
    // Makieta nie otwiera okna wyboru plików, tylko dodaje dwa przykładowe zdjęcia. Tło usuwa się od razu, jak przy imporcie.
    addColorPhotos: ({ c }) => {
      const d = draft();
      const { color, photos } = d.colors[c];
      const fresh = ["detal", "góra"].map((view) => ({ key: `new${++uid}`, color, view, state: "work" }));
      photos.splice(photos.length - photos.filter((x) => ["making", "proposal"].includes(x.state)).length, 0, ...fresh);
      touch(d);
      later(() => { fresh.forEach((p) => { if (p.state === "work") p.state = "ok"; }); }, 1800);
    },
    // tabele rozmiarów
    openCombo: ({ k }) => { const pop = `combo:${k}`; S.pop = S.pop === pop ? null : pop; S.comboQuery = ""; S.comboAt = 0; if (S.pop) setTimeout(() => document.querySelector('[data-f="comboQuery"]')?.focus()); },
    pickCombo: ({ k, v }) => { S.pop = null; setField(k, v); setTimeout(() => document.querySelector(`[data-f="${CSS.escape(k)}"]`)?.focus({ preventScroll: true })); },
    openTables: () => { S.pop = S.pop === "table" ? null : "table"; S.tableQuery = ""; S.tableAt = 0; if (S.pop) setTimeout(() => document.querySelector('[data-f="tableQuery"]')?.focus()); },
    pickTable: ({ v }) => { const d = draft(); d.sizeTable = v; d.sizes = S.tables[v].map(([size]) => size); S.pop = null; touch(d); },
    newTable: () => { S.dialog = { type: "table", table: { name: tableMatches().length ? "" : S.tableQuery, accuracy: "normalna", rows: [["", ""]] } }; S.pop = null; },
    tableRow: () => { const { rows } = S.dialog.table; const [size, length] = rows.at(-1); const next = size.includes("-") ? size.split("-").map((x) => Number(x) + 2).join("-") : size ? String(Number(size) + 1) : ""; rows.push([next, length ? fmt(toNumber(length) + 0.5) : ""]); setTimeout(() => dialogRoot.querySelector(`[data-f="table:length:${rows.length - 1}"]`)?.select()); },
    tableDrop: ({ n }) => { S.dialog.table.rows.splice(Number(n), 1); },
    editTable: () => { const d = draft(); S.dialog = { type: "table", edit: d.sizeTable, refused: d.tableLost === "refused", table: { name: d.sizeTable, accuracy: "normalna", rows: S.tables[d.sizeTable].map(([size, length]) => [size, fmt(length)]) } }; },
    saveTable: () => { const { table, edit } = S.dialog; if (edit) { const d = draft(); const title = table.name.trim(); if (title !== edit) delete S.tables[edit]; S.tables[title] = table.rows.map(([size, length]) => [size, toNumber(length)]); Object.values(S.drafts).forEach((x) => { if (x.sizeTable === edit) Object.assign(x, { sizeTable: title, tableLost: false }); }); S.dialog = null; if (!d.fix) touch(d); toast(`Zapisano tabelę „${title}” w panelu i na Allegro.`); return; } const key = table.name.trim(); S.tables[key] = table.rows.map(([size, length]) => [size, toNumber(length)]); S.dialog = null; A.pickTable({ v: key }); toast(`Dodano tabelę „${key}” i wybrano ją dla tego modelu.`); },
    splitStock: () => { const d = draft(); splitStock(d); touch(d); },
    askJoinStock: () => { const d = draft(); const same = d.colors.every((c) => d.sizes.every((s) => c.stock[s] === d.colors[0].stock[s])); if (same) A.joinStock({ c: 0 }); else S.dialog = { type: "joinStock" }; },
    joinStock: ({ c }) => { const d = draft(); d.shared = { ...d.colors[c].stock }; d.split = false; S.dialog = null; touch(d); },
    // AI
    ai: ({ key }) => runAi(draft(), key),
    aiFix: ({ key }) => runAi(draft(), key, true),
    aiAll: () => runAi(draft(), "all"),
    answer: ({ p, v }) => { const d = draft(); const param = d.params[p]; param.value = param.value === v ? "" : v; param.status = param.value ? "ok" : "empty"; touch(d); },
    editParam: ({ p }) => { S.editParam = Number(p); },
    toggleParam: ({ p, v }) => { const d = draft(); const param = d.params[p]; param.value = param.value.includes(v) ? param.value.filter((x) => x !== v) : [...param.value, v]; param.status = param.value.length ? "ok" : "empty"; touch(d); },
    acceptParam: ({ p }) => { const d = draft(); d.params[p].status = "ok"; touch(d); },
    acceptParams: () => { const d = draft(); d.params.forEach((p) => { if (p.status === "proposal") p.status = "ok"; }); touch(d); },
    toggleFeature: ({ v }) => { const d = draft(); d.features = d.features.includes(v) ? d.features.filter((x) => x !== v) : [...d.features, v]; d.featuresState = d.features.length ? "ok" : "empty"; touch(d); },
    acceptFeatures: () => { const d = draft(); d.featuresState = "ok"; touch(d); },
    rejectFeatures: () => { const d = draft(); Object.assign(d, { features: [], featuresState: "empty" }); touch(d); },
    producersAgain: () => { const d = draft(); later(() => { d.producersDown = false; }, 600); },
    titleColor: ({ c }) => { S.titleAt = Number(c); setTimeout(() => document.getElementById("title")?.focus()); },
    useTitle: ({ c, p }) => { const d = draft(); const color = d.colors[c]; setTitle(color, color.proposals[p], "ai"); touch(d); },
    copyTitle: ({ c }) => {
      const d = draft();
      const source = d.colors[c];
      S.titlesBefore = { id: d.id, titles: d.colors.map(({ title, from, merchant }) => ({ title, from, merchant })) };
      d.colors.forEach((o) => { if (o !== source) setTitle(o, source.title, "copied"); });
      touch(d);
      toast("Tytuł skopiowany do pozostałych kolorów.", "undoTitles", "Cofnij");
    },
    undoTitles: () => { const d = S.drafts[S.titlesBefore.id]; d?.colors.forEach((c, i) => Object.assign(c, S.titlesBefore.titles[i])); S.toast = null; },
    // opis
    acceptSection: ({ s }) => { const d = draft(); Object.assign(sectionById(d, s), { status: "ok", ai: "none" }); touch(d); },
    acceptSections: () => { const d = draft(); d.sections.forEach((s) => { if (s.status === "proposal") Object.assign(s, { status: "ok", ai: "none" }); }); touch(d); },
    layout: ({ s, v }) => { const d = draft(); sectionById(d, s).layout = v.split(","); touch(d); },
    moveSection: ({ s, by }) => { const d = draft(); const i = d.sections.findIndex((x) => x.id === s); d.sections.splice(i + Number(by), 0, ...d.sections.splice(i, 1)); touch(d); },
    removeSection: ({ s }) => { const d = draft(); S.before = { id: d.id, sections: clone(d.sections), imported: d.imported }; d.sections = d.sections.filter((x) => x.id !== s); touch(d); toast("Usunięto sekcję.", "undoDescription", "Cofnij"); },
    addSection: ({ kind = "text", at }) => { const d = draft(); const s = makeSection(kind, d.tpl); d.sections.splice(Number(at), 0, s); touch(d); A.focus({ key: `row:${s.id}` }); },
    pickImage: ({ s, n }) => { S.dialog = { type: "image", s, n: Number(n) }; },
    chooseImage: ({ v }) => { const d = draft(); sectionById(d, S.dialog.s).images[S.dialog.n] = v; S.dialog = null; touch(d); },
    askImport: () => { S.dialog = { type: "import", query: "", n: -1 }; setTimeout(() => dialogRoot.querySelector("input")?.focus()); },
    importPick: ({ n }) => { S.dialog.n = Number(n); },
    importDescription: () => { const d = draft(); const { n } = S.dialog; S.dialog = null; importDescription(d, n); touch(d); toast(`Zaimportowano opis z modelu ${d.imported}.`, "undoDescription", "Cofnij"); },
    undoDescription: () => { const d = draft(S.before?.id); if (d) Object.assign(d, { sections: S.before.sections, imported: S.before.imported }); S.before = null; S.toast = null; if (d) touch(d); },
    downloadRaw: () => { const d = draft(); toast(`Pobieranie ${photosText(d.colors.reduce((sum, c) => sum + c.photos.filter((p) => !p.kind).length, 0))} w pliku ZIP.`); },
    preview: () => { S.dialog = { type: "description", c: 0 }; },
    // publikacja
    offerPreview: () => { S.dialog = { type: "offer", c: 0 }; },
    postpone: ({ c }) => { const d = draft(); const copy = postpone(d, Number(c)); touch(d); toast(`Kolor ${copy.colors[0].color} jest w osobnej wersji roboczej. Wystawisz go po wystawieniu modelu.`); },
    publish: () => { const d = draft(); startPublish(d); go("Wynik"); },
    toggleAction: () => { const { pub } = draft(); pub.open = !pub.open; },
    stopPublish: () => { draft().pub.stopping = true; },
    retryItems: ({ ids, sure }) => { const d = draft(); const list = d.pub.items.filter((o) => ids.split(",").includes(o.id)); if (sure) list.forEach((o) => (o.confirmed = true)); run(d, list); },
    runSkipped: () => { const d = draft(); run(d, items(d, "stop")); },
    resume: () => { const d = draft(); run(d, d.pub.items.filter((o) => o.state !== "ok")); },
    settle: () => { draft().pub.gone = true; },
    outside: () => toast("W aplikacji otwiera się oferta albo wpis w nowej karcie."),
    askNumber: ({ ids }) => { S.dialog = { type: "number", id: ids, number: "" }; },
    saveNumber: () => { const d = draft(); const o = d.pub.items.find((x) => x.id === S.dialog.id); Object.assign(o, { state: "ok", reason: "" }); S.dialog = null; if (!failed(d).length) finishPublish(d); },
    fixItem: ({ fix, c }) => startFix(draft(), fix, Number(c)),
    cancelFix: () => { const d = draft(); const { before } = d.fix; Object.assign(d, { colors: before.colors, params: before.params, done: before.done, fix: null }); if (before.table) S.tables[d.sizeTable] = before.table; go("Wynik"); },
    saveFix: () => { const d = draft(); d.pub.fixed.push(d.fix.kind); d.fix = null; go("Wynik"); },
  };

  function movePhoto(c, from, to) { const d = draft(); const { photos } = d.colors[c]; photos.splice(to, 0, ...photos.splice(from, 1)); touch(d); warnNumbers(d, true); }
  // Usuwa zdjęcie z koloru albo przenosi je do innego (to), na wskazane miejsce lub na koniec.
  function takePhoto(c, i, to = null, at = null) {
    const d = draft();
    const done = [...d.done];
    const [p] = d.colors[c].photos.splice(i, 1);
    if (to !== null) { const { photos } = d.colors[to]; photos.splice(at ?? realPhotos(d.colors[to]).length, 0, p); }
    S.undoPhoto = { d, c, i, p, done };
    S.dialog = null;
    touch(d);
    const shifted = d.sections.some((s) => s.kind !== "size" && s.images.slice(0, imageSlots(s)).some((no) => Number(no) > i || (at !== null && Number(no) > at)));
    const note = done[4] && !d.done[4] ? " Opis wymaga poprawki, bo brakuje w nim zdjęcia." : shifted ? " Sprawdź opis, bo numery zdjęć się przesunęły." : "";
    toast((to === null ? "Usunięto zdjęcie." : `Przeniesiono zdjęcie do koloru ${colorLabel(d.colors[to])}.`) + note, "undoPhoto", "Cofnij");
  }
  // Opis wskazuje zdjęcia numerami, więc zmiana kolejności zmienia też zdjęcia w opisie.
  function warnNumbers(d, moved) { if (moved && d.sections.some((s) => s.images.slice(0, imageSlots(s)).some(Boolean))) toast("Opis używa numerów zdjęć. Sprawdź, czy w opisie są właściwe.", "openModel", "Otwórz opis", { id: d.id, stage: 4 }); }
  function importDescription(d, n) {
    const source = DESCRIPTION_SOURCES[n];
    S.before = { id: d.id, sections: clone(d.sections), imported: d.imported };
    const own = d.sections.find((x) => x.prompt === "spec" && !isBlank(x)); // specyfikacja opisuje ten but, więc nie bierzemy cudzej
    d.sections = importedSections(source);
    if (own) Object.assign(d.sections.find((x) => x.prompt === "spec"), { texts: clone(own.texts), status: own.status });
    d.imported = `${source.brand} ${source.code}`;
  }

  const toNumber = (text) => Number(String(text).replace(",", "."));
  function tableErrors({ name: title, rows }, edit = "") {
    const out = [];
    const key = title.trim();
    if (key.length < 3) out.push("Wpisz nazwę, co najmniej 3 znaki.");
    if (S.tables[key] && key !== edit) out.push("Tabela o tej nazwie już istnieje.");
    if (rows.some(([size]) => !/^(\d{2}|\d{2}-\d{2})$/.test(size))) out.push("Rozmiar wpisz jako 42 albo 31-32.");
    if (new Set(rows.map((r) => r[0])).size < rows.length) out.push("Ten sam rozmiar jest dwa razy.");
    if (rows.some(([, length]) => !(toNumber(length) > 0))) out.push("Wpisz długość wkładki przy każdym rozmiarze.");
    return out;
  }

  function runAi(d, key, fix = false) {
    const [kind, index] = key.split(":");
    if (kind === "all") { d.sections.filter((s) => needsText(s) && s.prompt).forEach((s) => runAi(d, `sec:${s.id}`)); return; }
    if (kind === "params") {
      d.paramsAi = "busy";
      aiCall(() => { d.paramsAi = "ready"; proposeParams(d); });
      return;
    }
    const target = kind === "title" ? d.colors[index] : sectionById(d, index);
    const short = fix && Boolean(S.prompts?.[key]);
    target.ai = "busy";
    aiCall(() => {
      target.ai = "ready";
      if (kind === "title") target.proposals = titleProposals(d, target, short);
      else { writeSample(d, target, short); Object.assign(target, { status: "proposal" }); }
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
    if (kind === "secprompt") { const d = draft(); sectionById(d, a).prompt = Object.keys(PROMPTS).find((k) => PROMPTS[k] === value) ?? ""; touch(d); return; }
    if (kind === "prompt") { S.prompts[key.slice(7)] = value; return; }
    if (kind === "offerNumber") { S.dialog.number = value.replace(/\D/g, "").slice(0, 11); return; }
    if (kind === "tableQuery") { S.tableQuery = value; S.tableAt = 0; return; }
    if (kind === "comboQuery") { S.comboQuery = value; S.comboAt = 0; return; }
    if (kind === "importQuery") { S.dialog.query = value; return; }
    if (kind === "table") { const { table } = S.dialog; if (b === undefined) table[a] = value; else table.rows[b][a === "size" ? 0 : 1] = a === "size" ? value.replace(/[^\d-]/g, "").slice(0, 5) : decimal(value); return; }
    if (kind === "preview") { S.dialog[a] = a === "c" ? draft().colors.findIndex((c) => colorLabel(c) === value) : value; return; }
    const d = draft();
    if (kind === "d") {
      d[a] = a.endsWith("Price") ? decimal(value) : value;
      if (a === "suggestedPrice" && !d.posTouched) d.prices.POS = d.suggestedPrice;
    }
    if (kind === "stock") (a === "all" ? d.shared : d.colors[a].stock)[b] = digits(value);
    if (kind === "param") { const p = d.params[a]; p.value = p.options ? value : decimal(value); p.status = p.value ? "ok" : "empty"; }
    if (kind === "title") setTitle(d.colors[a], value, "own");
    if (kind === "merchant") d.colors[a].merchant = value;
    if (kind === "merchantOn") d.merchantOn = !d.merchantOn;
    if (kind === "sec") { const s = sectionById(d, a); s.texts[b][key.split(":")[3]] = value; Object.assign(s, { status: hasText(s) ? "ok" : "empty", ai: "none" }); }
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
    if (el.dataset?.f === "tableQuery") {
      const list = tableMatches();
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) { event.preventDefault(); S.tableAt = Math.min(list.length - 1, Math.max(0, (S.tableAt ?? 0) + step)); render(); document.querySelector(".a-pop-item.is-at")?.scrollIntoView({ block: "nearest" }); return; }
      if (event.key === "Enter") { event.preventDefault(); if (list.length) A.pickTable({ v: list[S.tableAt ?? 0] }); else A.newTable(); render(); return; }
    }
    if (el.dataset?.f === "comboQuery") {
      const list = comboMatches();
      const key = S.pop.slice(6);
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (step) { event.preventDefault(); S.comboAt = Math.max(0, Math.min(list.length - 1, S.comboAt + step)); render(); document.querySelector(".a-pop-item.is-at")?.scrollIntoView({ block: "nearest" }); return; }
      if (event.key === "Enter") { event.preventDefault(); if (list.length) { A.pickCombo({ k: key, v: list[S.comboAt] }); render(); } return; }
      if (event.key === "Tab") { S.pop = null; setTimeout(render); }
      if (event.key === "Escape") setTimeout(() => document.querySelector(`[data-f="${CSS.escape(key)}"]`)?.focus({ preventScroll: true }));
    }
    if (event.key === "Escape" && S.dialog?.type === "table") return; // wpisanych rozmiarów nie gubi przypadkowy klawisz
    if (event.key === " " && el.dataset?.drag) { event.preventDefault(); A.zoom({ id: el.dataset.drag }); render(); return; }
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
  const clearOver = () => document.querySelectorAll(".is-over").forEach((n) => n.classList.remove("is-over"));
  document.addEventListener("dragstart", (event) => {
    const tile = event.target.closest?.("[data-drag], [data-sort], [data-color]");
    if (!tile) return;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", "zdjęcie");
    if (tile.dataset.color) dragging = { g: tile.dataset.color };
    else if (tile.dataset.sort) { if (readOnly(draft())) { event.preventDefault(); return; } const [c, i] = tile.dataset.sort.split(":").map(Number); dragging = { c, i }; }
    else { const { selected } = currentImport(); const id = tile.dataset.drag; dragging = { ids: selected.includes(id) ? selected : [id] }; }
    const kind = dragging.g ? "color" : dragging.ids ? "photos" : "";
    if (kind) setTimeout(() => { if (dragging) document.body.dataset.dragging = kind; });
  });
  function colorTarget(event) {
    const { k } = groupById(currentImport(), dragging.g);
    const fresh = event.target.closest?.("[data-new]");
    if (fresh) return k.groups.length > 1 ? fresh : null;
    const model = event.target.closest?.("[data-model]");
    return model && model.dataset.model !== k.id ? model : null;
  }
  // Zdjęcie koloru można upuścić na inne zdjęcie albo na cały inny kolor. Propozycja AI zostaje w swoim kolorze.
  function photoTarget(event) {
    const target = event.target.closest?.("[data-sort], [data-photos]");
    if (!target) return null;
    const to = Number((target.dataset.sort ?? target.dataset.photos).split(":")[0]);
    if (to === dragging.c) return target.dataset.sort ? target : null;
    const p = draft().colors[dragging.c].photos[dragging.i];
    return ["making", "proposal"].includes(p.state) ? null : target;
  }
  const dropTarget = (event) => (dragging?.g ? colorTarget(event) : dragging?.ids ? event.target.closest?.("[data-drop], [data-new]") : dragging ? photoTarget(event) : null);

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
    if (!what) { if (screen === "Wystawianie") startImport(); else if (screen === "Import") A.addPhotos(); else if (screen === "Zdjęcia" && !readOnly(draft())) { const color = event.target.closest?.("[data-photos]"); if (color) A.addColorPhotos({ c: color.dataset.photos }); else toast("Upuść zdjęcia na wybrany kolor."); } }
    else if (target && what.g) { const imp = currentImport(); changeImport(imp, () => ("new" in target.dataset ? splitOff(imp, what.g) : moveColor(imp, what.g, imp.cards.find((k) => k.id === target.dataset.model)))); }
    else if (target && what.ids && "new" in target.dataset) { const imp = currentImport(); changeImport(imp, () => { const owner = allGroups(imp).find(({ g }) => g.photoIds.includes(what.ids[0])); const fresh = card([group([])]); imp.cards.splice(imp.cards.indexOf(owner.k) + 1, 0, fresh); movePhotos(imp, what.ids, fresh.groups[0]); }); }
    else if (target && what.ids) { const imp = currentImport(); changeImport(imp, () => movePhotos(imp, what.ids, groupById(imp, target.dataset.drop).g)); }
    else if (target) {
      const [to, at] = (target.dataset.sort ?? target.dataset.photos).split(":").map(Number);
      if (to === what.c) movePhoto(what.c, what.i, at); else takePhoto(what.c, what.i, to, at === undefined ? null : Math.min(at, realPhotos(draft().colors[to]).length));
    }
    render();
  });
  function endDrag() { dragging = null; pointerDown = false; clearOver(); delete document.body.dataset.dragging; }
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
