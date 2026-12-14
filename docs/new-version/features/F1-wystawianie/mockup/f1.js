// Elementy wspólne dla wariantów F1: dane przykładowe, zdjęcia, ikony, reguły i ekran „Po wystawieniu”.
// Ładuj w <head> po shared/mockup.js. Wszystko jest w window.F1. Warianty nie zmieniają tego pliku.
(() => {
  // ---------- Zdjęcia (rysowane, bez plików) ----------

  // Kolory cholewki na rysunku. Nazwy kolorów pochodzą z listy Allegro.
  const HEX = {
    biały: "#f1efe9", czarny: "#2b2b2e", beżowy: "#d3bd98", różowy: "#e79ab4",
    granatowy: "#2f4370", brązowy: "#7b4f31", zielony: "#5d8460", szary: "#8d9096",
  };
  const VIEWS = ["bok", "bok-lewy", "para", "góra", "tył", "podeszwa", "detal"];

  const sneaker = (hex) => `
    <path d="M22 78c-2-14 2-28 8-36 5 5 17 6 24 1l20 18c9 7 25 8 31 14 3 3 3 7 2 10H24c-1 0-2-3-2-7z" fill="${hex}" stroke="#0005"/>
    <path d="M54 43l20 18-8 7-19-14z" fill="#0002"/><path d="M57 50l-6 6m12-1l-6 6m12-1l-6 6" stroke="#fff9" stroke-width="2"/>
    <path d="M20 84h88c2 4 0 9-5 9H25c-4 0-6-5-5-9z" fill="#f4f2ee" stroke="#0004"/>`;
  const top = (hex) => `
    <path d="M60 20c14 0 17 16 15 34-1 14 1 22-1 32-2 11-26 11-28 0-2-10 0-18-1-32-2-18 1-34 15-34z" fill="${hex}" stroke="#0005"/>
    <path d="M52 68c0 18 16 18 16 0z" fill="#0004"/><path d="M52 40h16M51 48h18M51 56h18" stroke="#fff9" stroke-width="2"/>`;
  const sole = () => `
    <path d="M60 18c15 0 17 18 14 34-2 12 1 20-1 32-2 12-24 12-26 0-2-12 1-20-1-32-3-16-1-34 14-34z" fill="#d9d4c9" stroke="#0005"/>
    <path d="M50 34h20M49 42h22M50 50h20M52 74h16M52 82h16" stroke="#0003" stroke-width="3"/>`;

  function drawing(hex, view) {
    if (view === "góra") return top(hex);
    if (view === "podeszwa") return sole();
    if (view === "bok-lewy") return `<g transform="translate(128 0) scale(-1 1)">${sneaker(hex)}</g>`;
    if (view === "para") return `<g transform="translate(10 -10) scale(.8)">${sneaker(hex)}</g><g transform="translate(22 22) scale(.8)">${sneaker(hex)}</g>`;
    if (view === "tył") return `<path d="M44 34c8-6 24-6 32 0l4 50H40z" fill="${hex}" stroke="#0005"/><path d="M38 84h44v9H38z" fill="#f4f2ee" stroke="#0004"/><path d="M60 34v40" stroke="#0003" stroke-width="5"/>`;
    if (view === "detal") return `<g transform="translate(-70 -60) scale(2)">${sneaker(hex)}</g>`;
    return sneaker(hex);
  }

  // F1.photo({ color: "biały", view: "bok", cut: true }) -> SVG jako tekst.
  // cut: false = surowe (stół, cień), true = wycięte (białe tło), bad: true = źle wycięte.
  function photo({ color, view = "bok", cut = false, bad = false } = {}) {
    const hex = HEX[color] ?? HEX.szary;
    const background = cut
      ? `<rect width="128" height="112" fill="#fff"/>${bad ? '<path d="M60 112V70l30-10 38 20v32z" fill="#b59d7c"/>' : ""}`
      : `<rect width="128" height="112" fill="#9b9c9a"/><rect y="64" width="128" height="48" fill="#b59d7c"/><ellipse cx="64" cy="96" rx="48" ry="7" fill="#0004"/>`;
    return `<svg class="f1-photo" viewBox="0 0 128 112" role="img" aria-label="${color}, ${view}, ${cut ? "wycięte" : "surowe"}">${background}${drawing(hex, view)}</svg>`;
  }

  const icon = (name, cls = "") =>
    `<svg class="icon ${cls}" aria-hidden="true"><use href="../../../shared/icons.svg#i-${name}"/></svg>`;

  // ---------- Import: 48 zdjęć, 8 kolorów, 4 modele ----------

  const SIZES_W = ["36", "37", "38", "39", "40", "41"];
  const SIZES_K = ["25", "26", "27", "28", "29", "30"];
  const SIZES_M = ["41", "42", "43", "44", "45", "46"];
  const stock = (sizes, values) => Object.fromEntries(sizes.map((s, i) => [s, values[i]]));

  // Docelowy stan po uzupełnieniu. title, prices i stock są gotowymi wartościami do pokazania w etapach.
  const models = [
    {
      id: "m1", brand: "Lavora", code: "14452", category: "Sneakersy damskie", gender: ["damskie"],
      sizeTable: "Damskie 36–41", sizes: SIZES_W, purchasePrice: 62, suggestedPrice: 149,
      prices: { AL1: 159, DTC: 149, POS: 149 }, sharedStock: true,
      colors: [
        { id: "m1-bialy", color: "biały", extra: "srebrny", shade: "", title: "Sneakersy damskie Lavora skórzane białe na platformie", stock: stock(SIZES_W, [2, 3, 0, 4, 2, 1]) },
        { id: "m1-czarny", color: "czarny", extra: "", shade: "", title: "Sneakersy damskie Lavora skórzane czarne na platformie", stock: stock(SIZES_W, [2, 3, 0, 4, 2, 1]) },
        { id: "m1-bezowy", color: "beżowy", extra: "", shade: "kremowy", title: "Sneakersy damskie Lavora skórzane beżowe na platformie", stock: stock(SIZES_W, [2, 3, 0, 4, 2, 1]) },
      ],
    },
    {
      id: "m2", brand: "Mikado", code: "K-208", category: "Sneakersy dziecięce", gender: ["dziewczynki", "chłopcy"],
      sizeTable: "Dziecięce 25–30", sizes: SIZES_K, purchasePrice: 38, suggestedPrice: 99,
      prices: { AL1: 105, DTC: 99, POS: 99 }, sharedStock: false,
      colors: [
        { id: "m2-rozowy", color: "różowy", extra: "biały", shade: "", title: "Buty sportowe dla dziewczynki Mikado różowe na rzep", stock: stock(SIZES_K, [1, 2, 2, 3, 2, 1]) },
        { id: "m2-granatowy", color: "granatowy", extra: "", shade: "", title: "Adidasy chłopięce Mikado granatowe lekkie na rzep", stock: stock(SIZES_K, [2, 2, 3, 3, 1, 1]) },
      ],
    },
    {
      id: "m3", brand: "Torven", code: "TR-77", category: "Półbuty męskie", gender: ["męskie"],
      sizeTable: "Męskie 41–46", sizes: SIZES_M, purchasePrice: 89, suggestedPrice: 219,
      prices: { AL1: 229, DTC: 219, POS: 219 }, sharedStock: false,
      colors: [
        { id: "m3-brazowy", color: "brązowy", extra: "", shade: "koniakowy", title: "Półbuty męskie Torven skórzane brązowe eleganckie", stock: stock(SIZES_M, [1, 2, 3, 3, 2, 1]) },
        { id: "m3-czarny", color: "czarny", extra: "", shade: "", title: "Półbuty męskie Torven skórzane czarne eleganckie", stock: stock(SIZES_M, [0, 0, 0, 0, 0, 0]) },
      ],
    },
    {
      // Nowy kolor modelu, który jest już wystawiony: opis, parametry i tabela są przejęte i zablokowane.
      id: "m4", brand: "Lavora", code: "15310", category: "Botki damskie", gender: ["damskie"], newColorOnly: true,
      publishedColors: ["czarny", "brązowy"],
      sizeTable: "Damskie 36–41", sizes: SIZES_W, purchasePrice: 74, suggestedPrice: 179,
      prices: { AL1: 189, DTC: 179, POS: 179 }, sharedStock: true,
      colors: [
        { id: "m4-zielony", color: "zielony", extra: "", shade: "", title: "Botki damskie Lavora ocieplane zielone na suwak", stock: stock(SIZES_W, [1, 2, 2, 2, 1, 1]) },
      ],
    },
  ];

  const PHOTOS_PER_COLOR = [7, 6, 6, 6, 6, 6, 6, 5];
  const photos = [];
  {
    let minutes = 10 * 60 + 2;
    models.flatMap((m) => m.colors).forEach((c, ci) => {
      for (let i = 0; i < PHOTOS_PER_COLOR[ci]; i++) {
        const n = photos.length + 1;
        photos.push({
          id: `p${n}`, file: `DSC_${String(4100 + n)}.JPG`,
          time: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`,
          colorId: c.id, color: c.color, view: VIEWS[i % VIEWS.length],
        });
        minutes += 1;
      }
      minutes += 6;
    });
  }

  // Podział zaproponowany po czasie. Celowo niedoskonały:
  // g2 zawiera dwa kolory, g3 i g4 to jeden kolor, ostatnie zdjęcie g6 należy do g7.
  const range = (from, to) => photos.slice(from - 1, to).map((p) => p.id);
  const initialGroups = [
    { id: "g1", photoIds: range(1, 7) }, { id: "g2", photoIds: range(8, 19) },
    { id: "g3", photoIds: range(20, 23) }, { id: "g4", photoIds: range(24, 25) },
    { id: "g5", photoIds: range(26, 31) }, { id: "g6", photoIds: range(32, 38) },
    { id: "g7", photoIds: range(39, 43) }, { id: "g8", photoIds: range(44, 48) },
  ];

  // Modele, które już istnieją (wykrywanie po marce i kodzie).
  const existing = [
    { brand: "Lavora", code: "15310", kind: "published", label: "wystawiony model", colors: ["czarny", "brązowy"] },
    { brand: "Torven", code: "TR-90", kind: "draft", label: "wersja robocza", colors: ["czarny"] },
    { brand: "Mikado", code: "K-115", kind: "legacy", label: "stary produkt z importu", colors: ["różowy"] },
  ];
  const normalizeCode = (code) => code.toLowerCase().replace(/[\s-]/g, "");
  const findExisting = (brand, code) =>
    existing.find((e) => e.brand.toLowerCase() === brand.trim().toLowerCase() && normalizeCode(e.code) === normalizeCode(code));

  // ---------- Etapy i inne wersje robocze na liście ----------

  const STAGES = ["Zdjęcia", "Dane podstawowe", "Parametry", "Tytuł", "Opis", "Wystawienie"];
  // Stan etapów 1–5: "todo" (nic), "progress" (zaczęty), "done" (gotowe).
  const otherDrafts = [
    { id: "d1", brand: "Torven", code: "TR-90", colors: ["czarny"], stages: ["done", "done", "progress", "todo", "todo"], missing: ["Parametry: materiał wkładki"], editing: { user: "Marek", stage: "Parametry" } },
    { id: "d2", brand: "Lavora", code: "13008", colors: ["biały", "szary"], stages: ["done", "done", "done", "done", "done"], missing: [], editing: null },
    { id: "d3", brand: "Mikado", code: "K-190", colors: ["granatowy"], stages: ["progress", "todo", "todo", "todo", "todo"], missing: ["Zdjęcia: 1 błąd obróbki"], editing: null },
    { id: "d4", brand: "Torven", code: "TR-61", colors: ["brązowy", "czarny"], stages: ["done", "progress", "done", "done", "todo"], missing: ["Dane podstawowe: stan rozmiaru 44"], editing: null },
  ];
  const unfinishedImport = { label: "Import z 9.12", photos: 22, ready: 1, incomplete: 2, owner: "Anna" };
  const users = { photos: "Anna", listing: "Marek" };

  // ---------- Treści etapów ----------

  const parameters = [
    { name: "Marka", required: true, value: "Lavora", known: true },
    { name: "Kod producenta", required: true, value: "14452", known: true },
    { name: "Kolor", required: true, value: "z wariantu kolorystycznego", known: true },
    { name: "Materiał zewnętrzny", required: true, options: ["skóra naturalna", "skóra ekologiczna", "tkanina", "zamsz"], ai: "skóra naturalna" },
    { name: "Materiał wkładki", required: true, options: ["skóra naturalna", "tkanina", "pianka"], ai: "tkanina" },
    { name: "Zapięcie", required: true, options: ["sznurowane", "rzep", "suwak", "wsuwane"], ai: "sznurowane" },
    { name: "Wysokość obcasa/platformy", required: true, unit: "cm", ai: null, question: "Podaj wysokość platformy, nie widać jej na zdjęciach." },
    { name: "Fason", required: false, options: ["platforma", "płaskie", "koturn"], ai: "platforma" },
    { name: "Sezon", required: false, options: ["wiosna/lato", "jesień/zima", "całoroczne"], ai: "całoroczne" },
    { name: "Wzór dominujący", required: false, options: ["bez wzoru", "logo", "kwiaty"], ai: "bez wzoru" },
  ];
  const titleProposals = [
    "Sneakersy damskie Lavora skórzane białe na platformie",
    "Buty damskie Lavora sneakersy białe skóra naturalna wygodne",
    "Białe sneakersy damskie Lavora sznurowane na platformie",
  ];
  const TITLE_MAX = 72;
  const descriptionSections = [
    { name: "Wstęp", text: "Sneakersy Lavora w kolorze {kolor} łączą skórzaną cholewkę z lekką platformą. Pasują do jeansów i do sukienki." },
    { name: "Materiały i wykonanie", text: "Cholewka ze skóry naturalnej, wyściółka z miękkiej tkaniny. Podeszwa jest elastyczna i antypoślizgowa." },
    { name: "Rozmiarówka", text: "Rozmiar {rozmiar}, długość wkładki {długość wkładki}. Zmierz stopę i dodaj 0,5 cm." },
    { name: "Pielęgnacja", text: "Czyść wilgotną ściereczką. Nie susz na kaloryferze." },
  ];
  const terms = {
    shipping: ["Standard 24h", "Gabaryt B"], returns: ["Zwroty 14 dni", "Zwroty 30 dni"],
    implied: ["Reklamacje standard"], warranty: ["Bez gwarancji", "Gwarancja 12 miesięcy"],
  };
  const channels = { AL1: "Allegro", DTC: "Sklep", POS: "Sklep stacjonarny" };
  const publishErrors = [
    { color: "biały", size: "40", message: "Allegro: parametr „Długość wkładki” ma niedozwoloną wartość." },
    { color: "beżowy", size: "36", message: "Allegro nie odpowiada. Spróbuj ponownie." },
  ];
  // Teksty do stanów „błąd” i „limit” wzorca AI.
  const aiMessages = {
    error: "Nie udało się wygenerować propozycji. Spróbuj ponownie.",
    limit: "Dzienny limit AI jest wykorzystany. Odnowi się jutro, możesz wpisać treść ręcznie.",
  };

  // ---------- Reguły stanów magazynowych ----------

  // Puste pole ("" lub null) to brak danych, 0 to świadoma decyzja.
  const isEmpty = (value) => value === "" || value === null || value === undefined;
  const offersOfColor = (color) => Object.values(color.stock).filter((v) => !isEmpty(v) && Number(v) > 0).length;
  const countOffers = (model) => model.colors.reduce((sum, c) => sum + offersOfColor(c), 0);
  const skippedSizes = (model) =>
    model.colors.flatMap((c) => Object.entries(c.stock).filter(([, v]) => !isEmpty(v) && Number(v) === 0).map(([size]) => ({ color: c.color, size })));
  const hasEmptyStock = (model) => model.colors.some((c) => model.sizes.some((s) => isEmpty(c.stock[s])));

  // ---------- Wspólny ekran „Po wystawieniu” ----------

  // F1.renderAfterPublish(element) wypełnia <section data-screen="Po wystawieniu">.
  function renderAfterPublish(root) {
    // retry: "fail" = pierwsza próba się nie udaje (pokazuje „Ponów”).
    const rows = [
      { color: "biały", size: "37", stock: 3, offer: true },
      { color: "biały", size: "38", stock: 0, offer: false, retry: "fail" },
      { color: "biały", size: "39", stock: 4, offer: true },
      { color: "czarny", size: "38", stock: 0, offer: false, retry: "ok" },
    ];
    let busy = null;
    const status = (row, i) => {
      if (busy === i) return `<span class="badge badge-outline">${icon("loader-circle", "spin")} Tworzę ofertę…</span>`;
      if (row.offer) return `<span class="badge">${row.stock > 0 ? "Aktywna" : "Zakończona"}</span>`;
      if (row.stock === 0) return '<span class="badge badge-secondary">Bez oferty (stan 0)</span>';
      return `<span class="row wrap"><span class="badge badge-destructive">Brak oferty Allegro</span>
        <button class="btn btn-sm" data-retry="${i}">${icon("refresh-cw")} Ponów</button></span>`;
    };
    function draw() {
      root.innerHTML = `<div class="stack gap-6">
        <p class="mockup-note">Ekran wspólny dla wszystkich wariantów. Zmień stan rozmiaru 38: dla białego pierwsza próba się nie uda, dla czarnego oferta powstanie od razu.</p>
        <div class="row between"><h1 class="text-2xl font-medium">Oferty: Lavora 14452</h1><span class="text-sm text-muted">Sklep pokazuje rozmiar 38 jako niedostępny, dopóki stan wynosi 0</span></div>
        <div class="card"><div class="card-content"><div class="table-container"><table class="table">
          <thead><tr><th>Zdjęcie</th><th>Kolor</th><th>Rozmiar</th><th>Stan</th><th>Allegro</th></tr></thead>
          <tbody>${rows.map((row, i) => `<tr><td><div class="f1-thumb">${photo({ color: row.color, cut: true })}</div></td><td>${row.color}</td><td>${row.size}</td>
            <td><input class="input f1-stock" type="number" min="0" value="${row.stock}" data-stock="${i}" aria-label="Stan: ${row.color}, rozmiar ${row.size}"></td><td>${status(row, i)}</td></tr>`).join("")}</tbody>
        </table></div></div></div></div>`;
    }
    function createOffer(i, succeeds) {
      busy = i;
      draw();
      setTimeout(() => { busy = null; rows[i].offer = succeeds; draw(); }, 900);
    }
    root.addEventListener("change", (event) => {
      const i = event.target.dataset.stock;
      if (i === undefined) return;
      rows[i].stock = Math.max(0, Number(event.target.value) || 0);
      if (rows[i].stock > 0 && !rows[i].offer) createOffer(Number(i), rows[i].retry === "ok");
      else draw();
    });
    root.addEventListener("click", (event) => {
      const button = event.target.closest("[data-retry]");
      if (button) createOffer(Number(button.dataset.retry), true);
    });
    draw();
  }

  window.F1 = {
    photo, icon, HEX, models, photos, initialGroups, existing, normalizeCode, findExisting,
    STAGES, otherDrafts, unfinishedImport, users, parameters, titleProposals, TITLE_MAX, descriptionSections,
    terms, channels, publishErrors, aiMessages, isEmpty, offersOfColor, countOffers, skippedSizes, hasEmptyStock, renderAfterPublish,
  };
})();
