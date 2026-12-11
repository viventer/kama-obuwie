// F7, wariant B: lista do porównania u góry, niżej przegląd kolorów z wierszem na każdy rozmiar.
// Dane z f7.js. Cała strona jest rysowana z obiektu `s`, ekrany makiety tylko go ustawiają.
(() => {
  const { F7 } = window;
  const { ikona, kolor: kolorZ, oferta: ofertaZ } = F7;
  const PROPONOWANE = [...F7.propozycje.nowe, ...F7.propozycje.sprawdzone];
  const FILTRY = [0, 1, 2, 3, 5];
  const $ = (id) => document.getElementById(id);

  // ---------- Teksty i liczby ----------

  const odmiana = (n, jedna, kilka, wiele) => {
    if (n === 1) return jedna;
    const d = n % 10;
    const s = n % 100;
    return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
  };
  const ofert = (n) => `${n} ${odmiana(n, "oferta", "oferty", "ofert")}`;
  const zl = (n) => `${(n * F7.KOSZT).toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} zł`;
  const liczba = (n) => n.toLocaleString("pl-PL");
  const data = (iso) => iso.split("-").reverse().join(".");
  const dzien = (iso) => `${Number(iso.slice(8))}.${iso.slice(5, 7)}`;
  const nazwa = (o) => `${kolorZ(o.kolorId).model}, ${kolorZ(o.kolorId).kolor}, rozmiar ${o.rozmiar}`;
  // Krótsza wersja powodu z danych, mieści się w kolumnie przy 1280 px.
  const powod = (o) =>
    o.niespelnione?.replace("w kolorze dostępne tylko 2 rozmiary", "tylko 2 rozmiary w kolorze") ?? (o.czekaNaSezon ? "czeka na sezon, bez zamówień" : null);
  const duza = (t) => t[0].toUpperCase() + t.slice(1);

  // ---------- Kolumny ----------

  // Skala paska jest wspólna dla całej strony, żeby propozycję i ofertę z dołu porównywać wprost.
  const naj = (lista, pole) => Math.max(...lista.map((x) => x[pole]));
  const KOLUMNY = {
    zamowienia: { tytul: "Zamówienia", maks: naj(F7.oferty, "zamowienia"), z: (o) => o.zamowienia },
    pary: { tytul: "Pary", maks: naj(F7.oferty, "pary"), z: (o) => o.pary },
    wizyty: { tytul: "Wizyty", maks: naj(F7.oferty, "wizyty"), z: (o) => o.wizyty },
    ulubione: { tytul: "Ulubione", maks: naj(F7.oferty, "ulubione"), z: (o) => o.ulubione },
    zamowieniaKoloru: { tytul: "Zamówienia", maks: naj(F7.kolory, "zamowienia"), z: (o) => kolorZ(o.kolorId).zamowienia },
    konwersja: { tytul: "Konwersja", maks: naj(F7.kolory, "konwersja"), z: (o) => kolorZ(o.kolorId).konwersja },
    dodano: { tytul: "Dodano", z: (o) => kolorZ(o.kolorId).dataDodania },
    ocena: { tytul: "Ocena", z: (o) => o.ocena },
  };

  // ---------- Stan ----------

  let s;
  let zegary = [];
  const pozniej = (f, ms) => zegary.push(setTimeout(f, ms));

  function nowyStan(zmiany = {}) {
    zegary.forEach(clearTimeout);
    zegary = [];
    s = {
      widok: "lista", // lista | ladowanie | blad
      daneZ: F7.DANE_Z,
      nieaktualne: false,
      odswiezanie: false,
      // Wiersz listy u góry: proponowana oferta (albo jej zmieniony rozmiar) lub dodana ręcznie.
      nowe: F7.propozycje.nowe.map((id) => ({ id, wybrana: true })),
      sprawdzone: F7.propozycje.sprawdzone.map((id) => ({ id, wybrana: true })),
      dodane: [],
      sortGora: null,
      sortDol: { pole: "dodano", rosnaco: false },
      minZamowien: 0,
      wlaczone: new Map(), // id -> "ok" | "odnowienie"
      dymek: null,
      okno: null, // { faza: potwierdzenie | wlaczanie | wynik, pozycje: [{ id, status, blad }] }
      ...zmiany,
    };
  }

  const wiersze = () => [...s.nowe, ...s.sprawdzone, ...s.dodane];
  const wierszOferty = (id) => wiersze().find((w) => w.id === id);
  const wybrane = () => wiersze().filter((w) => w.wybrana && !zablokowana(w.id)).map((w) => w.id);
  const proponowana = (id) => [...s.nowe, ...s.sprawdzone].some((w) => w.id === id);

  // Jedyny powód, który nie pozwala zaznaczyć oferty: już jest wyróżniona.
  function zablokowana(id) {
    if (s.wlaczone.has(id)) return `wyróżniona do ${data(F7.KONIEC)}`;
    const o = ofertaZ(id);
    const w = kolorZ(o.kolorId).wyroznienie;
    if (w?.trwa === o.rozmiar) return `już wyróżniona, jeszcze ${w.zostaloDni} ${odmiana(w.zostaloDni, "dzień", "dni", "dni")}`;
    return null;
  }

  // ---------- Wspólne kawałki ----------

  function wartosc(pole, v) {
    const tekst = pole === "konwersja" ? `${liczba(v)}%` : liczba(v);
    const szer = Math.round((v / KOLUMNY[pole].maks) * 100);
    return `<span class="miara${v === 0 ? " miara-zero" : ""}" style="--w:${szer}%"><span>${tekst}</span><i></i></span>`;
  }
  const komorkiOferty = (r) =>
    ["zamowienia", "pary", "wizyty", "ulubione"].map((p) => `<td class="k-oferta">${wartosc(p, r[p])}</td>`).join("");

  function wyroznienie(k) {
    const w = k.wyroznienie;
    if (!w) return `<span class="wyr-nowy">Nowy, bez wyróżnień</span>`;
    const sprzedaz = `<span class="wyr-sprzedaz${w.sprzedaz ? "" : " text-muted"}">Sprzedaż: <b>${w.sprzedaz}</b></span>`;
    return w.trwa
      ? `${sprzedaz}<span class="wyr-kiedy wyr-trwa">trwa, rozmiar ${w.trwa}, jeszcze ${w.zostaloDni} ${odmiana(w.zostaloDni, "dzień", "dni", "dni")}</span>`
      : `${sprzedaz}<span class="wyr-kiedy">do ${dzien(w.koniec)}, ${w.dniTemu} ${odmiana(w.dniTemu, "dzień", "dni", "dni")} temu</span>`;
  }
  const komorkiKoloru = (k, span = "") => `
    <td class="k-kolor k-granica" ${span}>${wartosc("zamowieniaKoloru", k.zamowienia)}</td>
    <td class="k-kolor" ${span}>${wartosc("konwersja", k.konwersja)}</td>
    <td class="k-data" ${span}>${dzien(k.dataDodania)}${k.dataDodania.startsWith("2026") ? "" : `.${k.dataDodania.slice(0, 4)}`}</td>
    <td class="k-wyr" ${span}>${wyroznienie(k)}</td>`;

  const ocena = (o, miejsce) => `
    <td class="k-ocena k-granica"><button type="button" class="ocena" data-akcja="ocena" data-id="${o.id}" data-f="ocena-${miejsce}-${o.id}"
      aria-haspopup="dialog" aria-expanded="${s.dymek?.id === o.id && s.dymek.miejsce === miejsce}"
      aria-label="Ocena ${o.ocena} na 100. Pokaż punkty: ${nazwa(o)}">${o.ocena}</button></td>`;

  const opisKoloru = (k) => `
    <div class="model">
      <span class="foto">${F7.foto(k.id)}</span>
      <span class="model-opis"><b>${k.model}</b><span>${k.kolor}</span><span class="text-muted">${k.nazwa}</span></span>
    </div>`;

  const uwaga = (tekst) => `<span class="uwaga">${ikona("triangle-alert", "icon-sm")}${duza(tekst)}</span>`;

  function naglowek(czesc) {
    const sort = czesc === "gora" ? s.sortGora : s.sortDol;
    const th = (pole, klasa = "") => {
      const akt = sort?.pole === pole;
      return `<th scope="col" class="${klasa}" aria-sort="${akt ? (sort.rosnaco ? "ascending" : "descending") : "none"}">
        <button type="button" class="sort" data-akcja="sort" data-czesc="${czesc}" data-pole="${pole}" data-f="sort-${czesc}-${pole}">
          <span>${KOLUMNY[pole].tytul}</span>${ikona(akt ? "chevron-down" : "chevrons-up-down", `icon-sort${akt && sort.rosnaco ? " w-gore" : ""}`)}</button></th>`;
    };
    return `
      <colgroup><col class="c-model"><col class="c-rozmiar"><col span="4" class="c-liczba"><col span="2" class="c-liczba"><col class="c-data"><col class="c-wyr"><col class="c-ocena"></colgroup>
      <thead>
        <tr class="grupy"><th colspan="2"></th><th colspan="4" scope="colgroup">Ta oferta, 30 dni</th><th colspan="4" scope="colgroup" class="k-granica">Cały kolor, 30 dni</th><th class="k-granica"></th></tr>
        <tr><th scope="col">Model i kolor</th><th scope="col">Rozmiar</th>
          ${th("zamowienia")}${th("pary")}${th("wizyty")}${th("ulubione")}
          ${th("zamowieniaKoloru", "k-granica")}${th("konwersja")}${th("dodano")}
          <th scope="col">Wyróżnienie</th>${th("ocena", "k-granica")}</tr>
      </thead>`;
  }

  // ---------- Góra: lista do porównania ----------

  // Rozmiary koloru z zamówieniami i parami. Kliknięcie zmienia ofertę w tym wierszu.
  function rozmiary(o) {
    const k = kolorZ(o.kolorId);
    return `<div class="rozmiary" role="group" aria-label="Zmień rozmiar: ${k.model}, ${k.kolor}">
      <span class="rozmiary-opis" aria-hidden="true"><span></span><span>zamówienia</span><span>pary</span></span>
      ${k.rozmiary.map((r) => {
        const cel = F7.oferty.find((x) => x.kolorId === k.id && x.rozmiar === r.rozmiar);
        const ta = cel?.id === o.id;
        const zajeta = !ta && cel && (zablokowana(cel.id) ?? (wierszOferty(cel.id) ? "jest już na liście" : null));
        const czemu = !cel ? "brak par" : zajeta;
        return `<button type="button" class="rozmiar" aria-pressed="${ta}" ${czemu || zablokowana(o.id) ? "disabled" : ""}
          ${czemu ? `title="Rozmiar ${r.rozmiar}: ${czemu}"` : ""} data-akcja="rozmiar" data-id="${o.id}" data-na="${cel?.id ?? ""}" data-f="rozmiar-${cel?.id ?? `${k.id}-${r.rozmiar}`}"
          aria-label="Rozmiar ${r.rozmiar}, zamówienia: ${r.zamowienia}, pary: ${r.pary}"><b>${r.rozmiar}</b><span class="${r.zamowienia ? "" : "zero"}">${r.zamowienia}</span><span class="${r.pary ? "" : "zero"}">${r.pary}</span></button>`;
      }).join("")}
    </div>`;
  }

  function wierszGory(w) {
    const o = ofertaZ(w.id);
    const k = kolorZ(o.kolorId);
    const blokada = zablokowana(o.id);
    const uwagi = blokada ? `<span class="uwaga uwaga-ok">${ikona("check", "icon-sm")}${duza(blokada)}</span>` : powod(o) ? uwaga(powod(o)) : "";
    return `<tr data-wiersz="${o.id}" data-state="${blokada ? "zablokowana" : w.wybrana ? "selected" : "off"}">
      <td>${opisKoloru(k)}</td>
      <td><div class="wybor">
        <label class="pole"><input type="checkbox" class="checkbox" data-akcja="wybierz" data-skad="gora" data-id="${o.id}" data-f="gora-${o.id}"
          ${w.wybrana && !blokada ? "checked" : ""} ${blokada ? "disabled" : ""} aria-label="${nazwa(o)}"></label>
        ${rozmiary(o)}</div>${uwagi}</td>
      ${komorkiOferty(o)}${komorkiKoloru(k)}${ocena(o, "gora")}</tr>`;
  }

  function posortowane(lista) {
    if (!s.sortGora) return lista;
    const { pole, rosnaco } = s.sortGora;
    const z = (w) => KOLUMNY[pole].z(ofertaZ(w.id));
    return [...lista].sort((a, b) => (z(a) < z(b) ? -1 : z(a) > z(b) ? 1 : 0) * (rosnaco ? 1 : -1));
  }

  function gora() {
    const grupa = (tytul, lista) => lista.length === 0 ? "" : `
      <tbody><tr class="grupa"><th colspan="11" scope="rowgroup">${tytul} <span class="text-muted">${lista.filter((w) => w.wybrana && !zablokowana(w.id)).length} z ${lista.length}</span></th></tr>
      ${posortowane(lista).map(wierszGory).join("")}</tbody>`;
    const puste = s.nowe.length + s.sprawdzone.length === 0;
    return `<section class="czesc" id="propozycje" tabindex="-1" aria-labelledby="t-propozycje">
      <div class="czesc-tytul"><h2 id="t-propozycje" class="text-lg font-medium">Propozycje</h2></div>
      ${puste ? `<div class="pusto"><p class="font-medium">Dziś nie ma propozycji</p><p class="text-muted text-sm">Żadna oferta nie spełnia warunków. Możesz wybrać z pozostałych ofert.</p></div>` : ""}
      ${puste && s.dodane.length === 0 ? "" : `<table class="table oferty">${naglowek("gora")}
        ${grupa("Nowe", s.nowe)}${grupa("Sprawdzone", s.sprawdzone)}${grupa("Dodane z pozostałych", s.dodane)}</table>`}
    </section>`;
  }

  // ---------- Dół: przegląd kolorów ----------

  function bloki() {
    const { pole, rosnaco } = s.sortDol;
    const z = KOLUMNY[pole].z;
    return F7.kolory
      .map((k) => {
        const pasujace = F7.oferty.filter((o) => o.kolorId === k.id && !proponowana(o.id) && o.zamowienia >= s.minZamowien);
        const wartosci = pasujace.map(z).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
        return { k, pasujace, klucz: rosnaco ? wartosci[0] : wartosci.at(-1) };
      })
      .filter((b) => b.pasujace.length > 0)
      .sort((a, b) => (a.klucz < b.klucz ? -1 : a.klucz > b.klucz ? 1 : 0) * (rosnaco ? 1 : -1));
  }

  const MA_ZAMOWIENIE = `<span class="badge badge-outline">ma zamówienie</span>`;

  function blokKoloru({ k, pasujace }) {
    const span = `rowspan="${k.rozmiary.length}"`;
    return `<tbody class="blok">${k.rozmiary.map((r, i) => {
      const o = F7.oferty.find((x) => x.kolorId === k.id && x.rozmiar === r.rozmiar);
      const wiersz = o && wierszOferty(o.id);
      const blokada = o && zablokowana(o.id);
      const wybrana = Boolean(wiersz?.wybrana && !blokada);
      const poza = !o || (s.minZamowien > 0 && !pasujace.includes(o) && !wybrana);
      const opis = !o ? `<span class="text-muted">brak par</span>`
        : blokada ? `<span class="text-muted">${blokada}</span>`
        : powod(o) ? `${o.zamowienia > 0 ? MA_ZAMOWIENIE : ""}${uwaga(powod(o))}`
        : proponowana(o.id) ? `<span class="text-muted">w propozycjach</span>`
        : o.zamowienia > 0 ? MA_ZAMOWIENIE : "";
      const wybor = o
        ? `<label class="rozmiar-wiersz"><input type="checkbox" class="checkbox" data-akcja="wybierz" data-skad="dol" data-id="${o.id}" data-f="dol-${o.id}"
            ${wybrana ? "checked" : ""} ${blokada ? "disabled" : ""} aria-label="${nazwa(o)}"><b>${r.rozmiar}</b><span class="rozmiar-opis">${opis}</span></label>`
        : `<span class="rozmiar-wiersz rozmiar-brak"><b>${r.rozmiar}</b><span class="rozmiar-opis">${opis}</span></span>`;
      return `<tr ${o ? `data-dol="${o.id}"` : ""} class="${poza ? "poza" : ""}" data-state="${wybrana ? "selected" : ""}">
        ${i === 0 ? `<td ${span} class="k-blok">${opisKoloru(k)}</td>` : ""}
        <td class="k-oferta k-rozmiar">${wybor}</td>${komorkiOferty(r)}
        ${i === 0 ? komorkiKoloru(k, span) : ""}
        ${o ? ocena(o, "dol") : `<td class="k-ocena k-granica"></td>`}</tr>`;
    }).join("")}</tbody>`;
  }

  function dol() {
    const lista = bloki();
    const ile = lista.reduce((n, b) => n + b.pasujace.length, 0);
    return `<section class="czesc" id="pozostale" tabindex="-1" aria-labelledby="t-pozostale">
      <div class="czesc-tytul">
        <h2 id="t-pozostale" class="text-lg font-medium">Pozostałe oferty</h2>
        <span class="text-muted text-sm" aria-live="polite">${ofert(ile)} w ${lista.length} ${odmiana(lista.length, "kolorze", "kolorach", "kolorach")}</span>
        <span class="grow"></span>
        <span class="text-sm" id="t-filtr">Zamówienia oferty, co najmniej</span>
        <div class="filtr" role="group" aria-labelledby="t-filtr">${FILTRY.map((n) =>
          `<button type="button" class="toggle toggle-outline toggle-sm" data-akcja="filtr" data-n="${n}" data-f="filtr-${n}" data-state="${s.minZamowien === n ? "on" : "off"}" aria-pressed="${s.minZamowien === n}">${n}</button>`).join("")}</div>
      </div>
      ${lista.length ? `<table class="table oferty">${naglowek("dol")}${lista.map(blokKoloru).join("")}</table>`
        : `<div class="pusto"><p class="font-medium">Żadna z pozostałych ofert nie ma ${s.minZamowien} zamówień</p>
            <button type="button" class="btn btn-sm" data-akcja="filtr" data-n="0" data-f="filtr-czysc">Pokaż wszystkie</button></div>`}
    </section>`;
  }

  // ---------- Pasek i strona ----------

  function pasek() {
    const n = wybrane().length;
    const lista = s.widok === "lista";
    const laduje = s.odswiezanie || s.widok === "ladowanie";
    return `<header class="pasek">
      <h1 class="text-xl font-medium">Wyróżnienia</h1>
      ${lista ? `<nav class="row gap-1" aria-label="Części strony">
        <button type="button" class="btn btn-ghost btn-sm" data-akcja="przejdz" data-do="propozycje" data-f="do-gora">Propozycje</button>
        <button type="button" class="btn btn-ghost btn-sm" data-akcja="przejdz" data-do="pozostale" data-f="do-dol">Pozostałe oferty</button></nav>` : ""}
      <span class="grow"></span>
      <span class="dane text-sm ${s.nieaktualne ? "dane-stare" : "text-muted"}" aria-live="polite">${laduje ? "Pobieranie danych z Allegro…" : s.widok === "blad" ? "Brak danych" : `Dane z ${s.daneZ}`}</span>
      <button type="button" class="btn btn-sm" data-akcja="odswiez" data-f="odswiez" ${laduje ? "disabled" : ""}>${ikona(laduje ? "loader-circle" : "refresh-cw", laduje ? "spin" : "")}Odśwież</button>
      ${lista ? `<span class="suma" aria-live="polite"><b>${ofert(n)}</b>, <b>${zl(n)}</b></span>
      <button type="button" class="btn btn-important" data-akcja="potwierdz" data-f="potwierdz" ${n && !s.odswiezanie ? "" : "disabled"}>Włącz wyróżnienia</button>` : ""}
    </header>`;
  }

  function komunikaty() {
    const bez = [...s.wlaczone].filter(([, v]) => v === "odnowienie").map(([id]) => id);
    return `${bez.length ? `<div class="alert alert-blad" role="alert">${ikona("circle-alert")}
        <div class="grow"><b>${bez.length === 1 ? "Jedno wyróżnienie odnowi" : `${bez.length} wyróżnienia odnowią`} się płatnie ${data(F7.KONIEC)}</b>
        <p class="text-sm">Allegro nie potwierdziło wygaśnięcia: ${bez.map((id) => nazwa(ofertaZ(id))).join("; ")}</p></div>
        <button type="button" class="btn btn-destructive" data-akcja="ponow-strona" data-f="ponow-strona">Ponów wygaśnięcie</button></div>` : ""}
      ${s.nieaktualne ? `<div class="alert" role="status">${ikona("clock")}<div class="grow"><b>Dane sprzed 2 dni</b>
        <p class="text-sm text-muted">Może brakować nowych zamówień i wyróżnień włączonych na Allegro. Odśwież przed wyborem.</p></div></div>` : ""}`;
  }

  const ladowanie = () => `<div class="czesc" aria-hidden="true"><div class="czesc-tytul"><span class="skeleton" style="width:9rem;height:1.5rem"></span></div>
    <div class="szkielet">${Array.from({ length: 9 }, () => `<div class="szkielet-wiersz">${["2.75rem", "8rem", "15rem", "4rem", "4rem", "4rem", "4rem", "4rem", "4rem", "7rem"].map((w) => `<span class="skeleton" style="width:${w}"></span>`).join("")}</div>`).join("")}</div></div>`;

  const blad = () => `<div class="pusto pusto-blad" role="alert">${ikona("circle-alert", "icon-xl text-destructive")}
    <p class="font-medium">Nie udało się pobrać danych z Allegro</p>
    <p class="text-muted text-sm">Bez pełnych danych nie pokazujemy propozycji. Nic nie zostało włączone.</p>
    <button type="button" class="btn" data-akcja="odswiez" data-f="sprobuj">${ikona("refresh-cw")}Spróbuj ponownie</button></div>`;

  function rysuj() {
    const f = document.activeElement?.dataset?.f;
    $("app").innerHTML = pasek() + (s.widok === "ladowanie" ? ladowanie() : s.widok === "blad" ? blad() : komunikaty() + gora() + dol());
    $("app").toggleAttribute("inert", Boolean(s.okno));
    rysujOkno();
    rysujDymek();
    if (f) document.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
  }

  // Zmiana listy u góry nie może przesunąć wiersza, w który właśnie kliknięto.
  function rysujWMiejscu(klucz) {
    const gdzie = () => document.querySelector(`[data-f="${CSS.escape(klucz)}"]`)?.getBoundingClientRect().top;
    const przed = gdzie();
    rysuj();
    const po = gdzie();
    if (przed !== undefined && po !== undefined) window.scrollBy({ top: po - przed, behavior: "instant" });
  }

  // ---------- Punktacja ----------

  function rysujDymek() {
    const box = $("dymek");
    const przycisk = s.dymek && document.querySelector(`[data-f="ocena-${s.dymek.miejsce}-${s.dymek.id}"]`);
    if (!przycisk) {
      s.dymek = null;
      box.innerHTML = "";
      return;
    }
    const o = ofertaZ(s.dymek.id);
    const k = kolorZ(o.kolorId);
    box.innerHTML = `<div class="popover punktacja" role="dialog" aria-label="Punktacja: ${nazwa(o)}" tabindex="-1">
      <div class="punktacja-tytul"><span><b>${k.model}, ${k.kolor}</b><span class="text-muted text-sm">Rozmiar ${o.rozmiar}, ${o.nowa ? "nowy" : "sprawdzony"}</span></span>
        <span class="punktacja-suma"><b>${o.ocena}</b> / 100</span></div>
      ${o.niespelnione ? `<div class="alert alert-uwaga">${ikona("triangle-alert")}<div><b>Niespełniony warunek</b><p class="text-sm">${duza(powod(o))}</p></div></div>`
        : o.czekaNaSezon ? `<div class="alert alert-uwaga">${ikona("clock")}<div><b>Czeka na sezon</b><p class="text-sm">Bez zamówień i poza sezonem</p></div></div>` : ""}
      <dl class="punkty">${o.punkty.map((p) => `<div><dt>${p.kryterium}</dt>
        <dd class="tor" aria-hidden="true"><span style="width:${(p.punkty / p.maks) * 100}%"></span></dd>
        <dd class="punkty-liczba"><b class="${p.punkty ? "" : "text-muted"}">${liczba(p.punkty)}</b> <span class="text-muted">z ${liczba(p.maks)}</span></dd></div>`).join("")}</dl></div>`;
    const p = box.firstElementChild;
    const r = przycisk.getBoundingClientRect();
    // Pod oceną, a gdy brakuje miejsca, nad nią. Przewija się razem ze stroną.
    const nad = r.bottom + p.offsetHeight + 72 > window.innerHeight && r.top - p.offsetHeight > 130;
    p.style.top = `${window.scrollY + (nad ? r.top - p.offsetHeight - 6 : r.bottom + 6)}px`;
    p.style.left = `${Math.max(8, r.right - p.offsetWidth)}px`;
    // Gdy nie mieści się ani pod, ani nad oceną: przewiń tyle, żeby było widać całość.
    const brakuje = p.getBoundingClientRect().bottom + 72 - window.innerHeight;
    if (brakuje > 0) window.scrollBy({ top: brakuje, behavior: "instant" });
  }

  function zamknijDymek(fokus) {
    if (!s.dymek) return;
    const klucz = `ocena-${s.dymek.miejsce}-${s.dymek.id}`;
    s.dymek = null;
    rysujDymek();
    const b = document.querySelector(`[data-f="${CSS.escape(klucz)}"]`);
    b?.setAttribute("aria-expanded", "false");
    if (fokus) b?.focus({ preventScroll: true });
  }

  // ---------- Okno: potwierdzenie, włączanie, wynik ----------

  const STATUS = {
    czeka: () => `<span class="text-muted">Czeka</span>`,
    trwa: () => `<span class="st">${ikona("loader-circle", "spin")}Włączanie</span>`,
    ok: () => `<span class="st text-success">${ikona("check")}Włączona</span>`,
    blad: (id) => `<button type="button" class="btn btn-sm" data-akcja="ponow" data-id="${id}" data-f="ponow-${id}">Ponów</button>`,
    odnowienie: (id) => `<button type="button" class="btn btn-destructive btn-sm" data-akcja="ponow" data-id="${id}" data-f="ponow-${id}">Ponów wygaśnięcie</button>`,
  };
  const KOLEJNOSC = { odnowienie: 0, blad: 1, trwa: 2, ok: 3, czeka: 4 };

  function pozycjaOkna(p) {
    const o = ofertaZ(p.id);
    const k = kolorZ(o.kolorId);
    const uw = s.okno.faza === "potwierdzenie" && powod(o) ? uwaga(powod(o))
      : p.status === "blad" ? `<span class="uwaga uwaga-blad">${ikona("x", "icon-sm")}Niewłączona: ${p.blad}</span>`
      : p.status === "odnowienie" ? `<span class="uwaga uwaga-blad">${ikona("circle-alert", "icon-sm")}Włączona, ale odnowi się płatnie ${data(F7.KONIEC)}</span>` : "";
    return `<tr data-okno="${p.id}"><td><div class="model model-maly"><span class="foto">${F7.foto(k.id)}</span><span class="model-opis"><span><b>${k.model}</b>, ${k.kolor}</span>${uw}</span></div></td>
      <td><b>${o.rozmiar}</b></td><td class="prawo">${o.zamowienia}</td><td class="prawo">${o.pary}</td>
      <td class="prawo">${s.okno.faza === "potwierdzenie" ? zl(1) : STATUS[p.status](p.id)}</td></tr>`;
  }

  function rysujOkno() {
    const box = $("okno");
    const f = document.activeElement?.dataset?.f;
    const przewiniecie = box.querySelector(".okno-lista")?.scrollTop ?? 0;
    const bylo = Boolean(box.firstElementChild);
    if (!s.okno) {
      box.innerHTML = "";
      return;
    }
    const { faza, pozycje } = s.okno;
    const n = pozycje.length;
    const ile = (...st) => pozycje.filter((p) => st.includes(p.status)).length;
    const wlaczone = ile("ok", "odnowienie");
    const nieudane = ile("blad");
    const bez = ile("odnowienie");
    const trwa = ile("trwa") > 0;
    const poza = pozycje.filter((p) => powod(ofertaZ(p.id))).length;

    let lista = pozycje;
    if (faza === "potwierdzenie") lista = [...pozycje].sort((a, b) => Boolean(powod(ofertaZ(b.id))) - Boolean(powod(ofertaZ(a.id))));
    if (faza === "wynik" && s.okno.kolejnosc) lista = s.okno.kolejnosc.map((id) => pozycje.find((p) => p.id === id));

    const tytul = faza === "potwierdzenie" ? "Włączyć wyróżnienia?"
      : faza === "wlaczanie" ? "Włączanie wyróżnień"
      : bez ? "Włączone, ale wymaga poprawki" : nieudane ? `Włączono ${wlaczone} z ${n}` : "Wszystkie wyróżnienia włączone";

    const koszt = (etykieta, ilosc) => `<div class="koszt"><span class="text-sm text-muted">${etykieta}</span><b>${zl(ilosc)}</b><span class="text-sm">${ofert(ilosc)} × ${zl(1)}</span></div>`;
    const koniec = `<p><b>Koniec ${data(F7.KONIEC)}</b><br>Po 10 dniach wygasną, bez odnowienia.</p>`;
    const bok = faza === "potwierdzenie" ? `
        ${koszt("Koszt", n)}
        <p><b>Dodatkowa prowizja</b><br>0,75 prowizji podstawowej od każdej sprzedaży wyróżnionej oferty. Inne rozmiary koloru bez dopłaty.</p>
        ${koniec}
        ${poza ? `<div class="alert alert-uwaga">${ikona("triangle-alert")}<p class="text-sm">${ofert(poza)} ${odmiana(poza, "nie spełnia", "nie spełniają", "nie spełnia")} warunków. Możesz ${poza === 1 ? "ją" : "je"} włączyć mimo to.</p></div>` : ""}`
      : faza === "wlaczanie" ? `
        <div class="postep"><b>${wlaczone + nieudane} z ${n}</b><div class="tor" role="progressbar" aria-label="Postęp" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${wlaczone + nieudane}"><span style="width:${((wlaczone + nieudane) / n) * 100}%"></span></div></div>
        <p>Dla każdej oferty włączamy wyróżnienie i od razu ustawiamy jego koniec na ${data(F7.KONIEC)}.</p>
        <p class="text-muted">Nie zamykaj karty.</p>`
      : `
        ${bez ? `<div class="alert alert-blad" role="alert">${ikona("circle-alert")}<div><b>Grozi płatne odnowienie</b><p class="text-sm">Allegro nie potwierdziło wygaśnięcia ${bez === 1 ? "jednej oferty" : `${bez} ofert`}. Bez poprawki ${data(F7.KONIEC)} zapłacisz kolejne ${zl(bez)}.</p></div></div>` : ""}
        ${nieudane ? `<div class="alert alert-uwaga">${ikona("triangle-alert")}<p class="text-sm">${ofert(nieudane)} bez wyróżnienia. Te oferty zostają w wyborze.</p></div>` : ""}
        ${koszt("Koszt włączonych", wlaczone)}
        ${bez ? `<p><b>Koniec ${data(F7.KONIEC)}</b><br>Pozostałe wygasną bez odnowienia.</p>` : koniec}`;

    const stopka = faza === "potwierdzenie" ? `<button type="button" class="btn btn-ghost" data-akcja="zamknij" data-f="wroc">Wróć do wyboru</button>
        <button type="button" class="btn btn-important" data-akcja="wlacz" data-f="wlacz">Włącz ${ofert(n).replace("oferta", "ofertę")} za ${zl(n)}</button>`
      : faza === "wlaczanie" ? `<button type="button" class="btn" disabled>${ikona("loader-circle", "spin")}Włączanie…</button>`
      : `${nieudane > 1 ? `<button type="button" class="btn" data-akcja="ponow-nieudane" data-f="ponow-nieudane" ${trwa ? "disabled" : ""}>${ikona("refresh-cw")}Ponów nieudane (${nieudane})</button>` : ""}
        <button type="button" class="btn ${bez || nieudane ? "" : "btn-important"}" data-akcja="zamknij" data-f="zamknij" ${trwa ? "disabled" : ""}>Zamknij</button>`;

    box.innerHTML = `<div class="okno-tlo"><div class="dialog okno" role="dialog" aria-modal="true" aria-labelledby="t-okno" tabindex="-1">
      <div class="dialog-header"><h2 class="dialog-title" id="t-okno">${tytul}</h2></div>
      <div class="okno-tresc">
        <div class="okno-lista" tabindex="0" role="region" aria-label="Oferty"><table class="table"><thead><tr><th>Oferta</th><th>Rozmiar</th><th class="prawo">Zamówienia</th><th class="prawo">Pary</th><th class="prawo">${faza === "potwierdzenie" ? "Koszt" : "Stan"}</th></tr></thead>
          <tbody>${lista.map(pozycjaOkna).join("")}</tbody></table></div>
        <div class="okno-bok text-sm" aria-live="polite">${bok}</div>
      </div>
      <div class="dialog-footer">${stopka}</div></div></div>`;
    box.querySelector(".okno-lista").scrollTop = przewiniecie;
    const dialog = box.querySelector(".okno");
    if (!bylo) dialog.focus({ preventScroll: true });
    else (f && box.querySelector(`[data-f="${CSS.escape(f)}"]:not(:disabled)`) || dialog).focus({ preventScroll: true });
  }

  const ustaw = (id, status, blad) => Object.assign(s.okno.pozycje.find((p) => p.id === id), { status, blad });

  function wlaczaj(i = 0) {
    const p = s.okno.pozycje[i];
    if (!p) {
      pokazWynik();
      return;
    }
    p.status = "trwa";
    rysujOkno();
    document.querySelector(`[data-okno="${p.id}"]`)?.scrollIntoView({ block: "nearest" });
    pozniej(() => {
      p.status = "ok";
      wlaczaj(i + 1);
    }, 180);
  }

  function pokazWynik() {
    s.okno.faza = "wynik";
    // Problemy na górze. Kolejność zostaje po ponowieniu, żeby wiersze nie skakały.
    s.okno.kolejnosc = [...s.okno.pozycje].sort((a, b) => KOLEJNOSC[a.status] - KOLEJNOSC[b.status]).map((p) => p.id);
    rysujOkno();
    const lista = document.querySelector(".okno-lista");
    if (lista) lista.scrollTop = 0;
  }

  function ponow(ids) {
    ids.forEach((id) => ustaw(id, "trwa"));
    rysujOkno();
    pozniej(() => {
      ids.forEach((id) => ustaw(id, "ok"));
      rysujOkno();
    }, 900);
  }

  function zamknijOkno() {
    if (!s.okno || s.okno.faza === "wlaczanie" || s.okno.pozycje.some((p) => p.status === "trwa")) return;
    if (s.okno.faza === "wynik") {
      for (const p of s.okno.pozycje) if (p.status !== "blad") s.wlaczone.set(p.id, p.status);
    }
    s.okno = null;
    rysuj();
    (document.querySelector('[data-f="potwierdz"]:not(:disabled)') ?? $("propozycje"))?.focus({ preventScroll: true });
  }

  function otworzOkno(faza = "potwierdzenie") {
    s.dymek = null;
    s.okno = { faza, pozycje: wybrane().map((id) => ({ id, status: "czeka" })) };
    rysuj();
  }

  // ---------- Akcje ----------

  function wybierz(id, skad, wlaczona) {
    const w = wierszOferty(id);
    if (!w) s.dodane.push({ id, wybrana: true });
    else if (skad === "dol" && !wlaczona && s.dodane.includes(w)) s.dodane = s.dodane.filter((x) => x !== w);
    else w.wybrana = wlaczona;
  }

  function odswiez() {
    if (s.widok === "lista") s.odswiezanie = true;
    else s.widok = "ladowanie";
    rysuj();
    pozniej(() => {
      Object.assign(s, { widok: "lista", odswiezanie: false, nieaktualne: false, daneZ: "11.12.2026, 10:42" });
      rysuj();
    }, 1200);
  }

  const AKCJE = {
    sort({ czesc, pole }) {
      const klucz = czesc === "gora" ? "sortGora" : "sortDol";
      const teraz = s[klucz];
      if (teraz?.pole !== pole) s[klucz] = { pole, rosnaco: false };
      else if (!teraz.rosnaco) s[klucz] = { pole, rosnaco: true };
      else s[klucz] = czesc === "gora" ? null : { pole: "dodano", rosnaco: false };
      rysuj();
    },
    filtr({ n }) {
      s.minZamowien = Number(n);
      rysuj();
      if (document.activeElement === document.body) document.querySelector('[data-f="filtr-0"]')?.focus({ preventScroll: true });
    },
    rozmiar({ id, na, f }) {
      if (id === na) return;
      wierszOferty(id).id = na;
      rysujWMiejscu(f);
    },
    ocena({ id, f }) {
      const miejsce = f.split("-")[1];
      if (s.dymek?.id === id && s.dymek.miejsce === miejsce) return zamknijDymek(true);
      zamknijDymek();
      s.dymek = { id, miejsce };
      document.querySelector(`[data-f="${CSS.escape(f)}"]`).setAttribute("aria-expanded", "true");
      rysujDymek();
      $("dymek").firstElementChild?.focus({ preventScroll: true });
    },
    przejdz({ do: cel }) {
      $(cel).scrollIntoView({ behavior: "instant" });
      $(cel).focus({ preventScroll: true });
    },
    odswiez,
    potwierdz: () => otworzOkno(),
    zamknij: zamknijOkno,
    wlacz() {
      if (s.okno.faza !== "potwierdzenie") return; // podwójne kliknięcie
      s.okno.faza = "wlaczanie";
      wlaczaj();
    },
    ponow: ({ id }) => ponow([id]),
    "ponow-nieudane": () => ponow(s.okno.pozycje.filter((p) => p.status === "blad").map((p) => p.id)),
    "ponow-strona"() {
      for (const [id] of s.wlaczone) s.wlaczone.set(id, "ok");
      rysuj();
      $("propozycje").focus({ preventScroll: true });
    },
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-akcja]");
    if (b && b.dataset.akcja !== "wybierz") AKCJE[b.dataset.akcja](b.dataset);
    if (s.dymek && !e.target.closest("#dymek, .ocena, .mockup-toolbar, .mockup-states")) zamknijDymek();
    if (e.target.classList.contains("okno-tlo") && s.okno?.faza === "potwierdzenie") zamknijOkno();
  });
  document.addEventListener("change", (e) => {
    const { akcja, id, skad, f } = e.target.dataset;
    if (akcja !== "wybierz") return;
    wybierz(id, skad, e.target.checked);
    rysujWMiejscu(f);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (s.okno) zamknijOkno();
    else zamknijDymek(true);
  });
  window.addEventListener("resize", () => s.dymek && rysujDymek());

  // ---------- Ekrany i stany makiety ----------

  const dodajPoza = () => ({ dodane: [{ id: "k8-42", wybrana: true }] });
  const doOferty = (id) => document.querySelector(`[data-dol="${id}"]`).closest("tbody").scrollIntoView({ block: "center", behavior: "instant" });
  function wynik(zmien) {
    otworzOkno("wlaczanie");
    s.okno.pozycje.forEach((p) => (p.status = "ok"));
    zmien?.();
    pokazWynik();
  }
  const EKRANY = {
    "Wyróżnienia": {
      "Lista": () => rysuj(),
      "Ładowanie": () => { s.widok = "ladowanie"; rysuj(); },
      "Błąd pobrania z Allegro": () => { s.widok = "blad"; rysuj(); },
      "Dane nieaktualne": () => { Object.assign(s, { nieaktualne: true, daneZ: "09.12.2026, 06:10" }); rysuj(); },
      "Brak propozycji": () => { Object.assign(s, { nowe: [], sprawdzone: [] }); rysuj(); },
      "Nic niewybrane": () => { wiersze().forEach((w) => (w.wybrana = false)); rysuj(); },
    },
    "Pozostałe oferty": {
      "Lista": () => { rysuj(); AKCJE.przejdz({ do: "pozostale" }); },
      "Po sortowaniu i filtrze": () => { Object.assign(s, { minZamowien: 1, sortDol: { pole: "wizyty", rosnaco: false } }); rysuj(); AKCJE.przejdz({ do: "pozostale" }); },
      "Filtr bez trafień": () => { s.minZamowien = 5; rysuj(); AKCJE.przejdz({ do: "pozostale" }); },
      "Dodana oferta niespełniająca warunków": () => { Object.assign(s, dodajPoza()); rysuj(); doOferty("k8-42"); },
    },
    "Punktacja oferty": {
      "Sprawdzona": () => punktacja("k12-38", "gora"),
      "Nowa": () => punktacja("k17-27", "gora"),
      "Niespełniony warunek": () => punktacja("k8-42", "dol"),
    },
    "Potwierdzenie": {
      "Zwykłe": () => otworzOkno(),
      "Z ofertą niespełniającą warunków": () => { Object.assign(s, dodajPoza()); otworzOkno(); },
    },
    "Włączanie": {
      "W toku": () => {
        otworzOkno("wlaczanie");
        s.okno.pozycje.forEach((p, i) => (p.status = i < 7 ? "ok" : i === 7 ? "trwa" : "czeka"));
        rysujOkno();
      },
    },
    "Wynik": {
      "Wszystkie włączone": () => wynik(),
      "Część nieudana": () => wynik(() => { ustaw("k22-42", "blad", "błąd po stronie Allegro"); ustaw("k3-37", "blad", "Allegro nie odpowiedziało"); }),
      "Brak potwierdzonego wygaśnięcia": () => wynik(() => ustaw("k6-43", "odnowienie")),
    },
  };
  function punktacja(id, miejsce) {
    s.dymek = null;
    rysuj();
    document.querySelector(`[data-f="ocena-${miejsce}-${id}"]`).closest("tr").scrollIntoView({ block: "center", behavior: "instant" });
    AKCJE.ocena({ id, f: `ocena-${miejsce}-${id}` });
  }

  function pokazEkran() {
    const sekcja = document.querySelector("[data-screen].mockup-active");
    const stan = sekcja?.querySelector('.mockup-states button[aria-pressed="true"]')?.textContent;
    if (!stan) return;
    nowyStan();
    window.scrollTo({ top: 0, behavior: "instant" });
    EKRANY[sekcja.dataset.screen][stan]();
  }

  nowyStan();
  document.addEventListener("DOMContentLoaded", () => {
    pokazEkran();
    // mockup.js po tym zdarzeniu przewija stronę na początek, dlatego stan ustawiamy chwilę później.
    document.addEventListener("mockup:screen", () => setTimeout(pokazEkran));
    document.addEventListener("click", (e) => e.target.closest(".mockup-states button") && pokazEkran());
  });
})();
