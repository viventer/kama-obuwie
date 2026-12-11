// Wariant D: pasek z B, lista i potwierdzenie z C, włączanie w tle.
// Jedna strona rysowana w aktywnym panelu stanu (ekran + stan z paska makiety).
// Wybór trzymamy dla koloru: które rozmiary i czy są zaznaczone.
(() => {
  const F = window.F7;
  const { ikona } = F;

  // Akcje z innych części panelu, tylko do pokazania wspólnego widoku.
  const INNE_AKCJE = [
    { id: "i1", akcja: "Zmiana cen na Allegro", element: "Big Star VT-11, biały, rozmiar 40", co: "Allegro odrzuciło cenę: poniżej minimalnej w kategorii", proby: 1, kiedy: "dzisiaj, 08:14", kto: "Marta", popraw: "Popraw cenę" },
    { id: "i2", akcja: "Publikacja ofert", element: "Kornecki WK-02, czarny, rozmiar 43", co: "Allegro nie odpowiedziało", proby: 3, kiedy: "wczoraj, 15:52", kto: "Marek" },
  ];
  const PROPONOWANE = [...F.propozycje.nowe, ...F.propozycje.sprawdzone];
  const DOMYSLNY_SORT = { pole: "data", rosnaco: false };
  const KONIEC = "21.12.2026";

  let s; // stan strony
  let root; // aktywny panel
  let zywe = false; // true: ekran zmienia sam przepływ, więc stan strony zostaje
  let zegar = [];

  // ---------- Pomocnicze ----------

  const zl = (n) => `${n.toFixed(2).replace(".", ",")} zł`;
  const dzien = (iso) => iso.split("-").reverse().join(".");
  const ofert = (n) => {
    if (n === 1) return "1 oferta";
    const d = n % 10, s2 = n % 100;
    return `${n} ${d >= 2 && d <= 4 && !(s2 >= 12 && s2 <= 14) ? "oferty" : "ofert"}`;
  };
  const dni = (n) => (n === 1 ? "1 dzień" : `${n} dni`);
  const liczba = (n) => String(n).replace(".", ",");
  const oferta = (k, rozmiar) => F.oferty.find((o) => o.kolorId === k.id && o.rozmiar === rozmiar);
  const ofertyKoloru = (k) => F.oferty.filter((o) => o.kolorId === k.id);
  const q = (sel) => root.querySelector(sel);

  function nowyStan() {
    const wybor = new Map();
    for (const id of PROPONOWANE) {
      const o = F.oferta(id);
      wybor.set(o.kolorId, { rozmiary: [o.rozmiar], zaznaczony: true, kilka: false });
    }
    return {
      widok: "wyroznienia", wybor, wlaczone: new Set(), rozwiniety: null,
      najpierw: "proponowane", naGorze: [], sort: { ...DOMYSLNY_SORT }, filtr: "", propozycje: true,
      tryb: "lista", daneZ: F.DANE_Z, stare: false,
      okno: null, // { typ: "potwierdzenie", lista, pominiete } albo { typ: "akcja", akcja }
      akcje: [], // włączanie w tle: { lista, wyniki: oferta -> stan, ukryta }
      inne: INNE_AKCJE.map((x) => ({ ...x })),
    };
  }

  // Ostatni stan oferty w akcjach: czeka, wtoku, ponawianie, sprawdzanie, ok, blad, ryzyko.
  const stanAkcji = (id) => s.akcje.findLast((a) => a.wyniki.has(id))?.wyniki.get(id);
  const W_TOKU = ["czeka", "wtoku", "ponawianie", "sprawdzanie"];
  const wTle = (o) => W_TOKU.includes(stanAkcji(o.id)) && !s.wlaczone.has(o.id);
  const juzWyrozniona = (k, o) => k.wyroznienie?.trwa === o.rozmiar || s.wlaczone.has(o.id);
  const zajeta = (k, o) => juzWyrozniona(k, o) || wTle(o);
  const wybierane = (k) => ofertyKoloru(k).filter((o) => !zajeta(k, o));
  const proponowany = (id) => s.propozycje && PROPONOWANE.some((p) => F.oferta(p).kolorId === id);
  const powod = (o) =>
    o.niespelnione ? `Nie spełnia warunków: ${o.niespelnione}` : o.czekaNaSezon ? "Czeka na sezon: nowy kolor bez zamówień" : null;

  function wybrane() {
    const wynik = [];
    const kolejnosc = [
      ...PROPONOWANE.map((id) => F.oferta(id).kolorId),
      ...F.kolory.map((k) => k.id),
    ];
    for (const id of new Set(kolejnosc)) {
      const w = s.wybor.get(id);
      if (w?.zaznaczony) wynik.push(...w.rozmiary.map((r) => oferta(F.kolor(id), r)));
    }
    return wynik;
  }

  // ---------- Filtr całej listy i sortowanie pozostałych ofert ----------

  const POLA = {
    data: { kolor: (k) => Date.parse(k.dataDodania) },
    zamowienia: { oferta: (o) => o.zamowienia },
    pary: { oferta: (o) => o.pary },
    wizyty: { oferta: (o) => o.wizyty },
    ulubione: { oferta: (o) => o.ulubione },
    ocena: { oferta: (o) => o.ocena },
    zamowieniaKoloru: { kolor: (k) => k.zamowienia },
    konwersja: { kolor: (k) => k.konwersja },
    wyroznienie: { kolor: (k) => k.wyroznienie?.sprzedaz ?? -1 },
  };
  const minimum = () => Math.max(0, Number.parseInt(s.filtr, 10) || 0);

  // Rozmiar, który reprezentuje niewybrany kolor: najlepszy według sortowania, potem według oceny.
  function najlepsza(k) {
    const wolne = wybierane(k);
    const pula = wolne.length ? wolne : ofertyKoloru(k);
    const spelnia = pula.filter((o) => o.zamowienia >= minimum());
    const wartosc = POLA[s.sort.pole].oferta ?? ((o) => o.ocena);
    return [...(spelnia.length ? spelnia : pula)].sort((a, b) => wartosc(b) - wartosc(a) || b.ocena - a.ocena)[0];
  }

  const spelniaFiltr = (k) => ofertyKoloru(k).some((o) => o.zamowienia >= minimum());
  const kolorProponowany = (id) => F.oferta(id).kolorId;
  const naGorze = () =>
    s.najpierw === "wybrane" ? s.naGorze : s.propozycje ? PROPONOWANE.map(kolorProponowany) : [];

  function pozostale() {
    const pole = POLA[s.sort.pole];
    const wartosc = (k) => (pole.kolor ? pole.kolor(k) : pole.oferta(najlepsza(k)));
    const gora = new Set(naGorze());
    const widoczne = F.kolory.filter((k) => !gora.has(k.id) && spelniaFiltr(k));
    const znak = s.sort.rosnaco ? 1 : -1;
    return widoczne.sort((a, b) => znak * (wartosc(a) - wartosc(b)) || najlepsza(b).ocena - najlepsza(a).ocena);
  }

  // Rozmiary w bloku „Wybrana oferta”.
  function pokazywane(k) {
    const w = s.wybor.get(k.id);
    if (w) return w.rozmiary.map((r) => oferta(k, r));
    const zAkcji = ofertyKoloru(k).filter((o) => s.wlaczone.has(o.id) || stanAkcji(o.id));
    if (zAkcji.length) return zAkcji;
    if (proponowany(k.id)) return [F.oferta(PROPONOWANE.find((id) => F.oferta(id).kolorId === k.id))];
    return [najlepsza(k)];
  }

  // ---------- Wiersz koloru ----------

  const stat = (n, klasa = "liczba") => `<span class="${klasa} ${n ? "" : "zero"}">${liczba(n)}</span>`;

  function wyroznienie(k) {
    const teraz = ofertyKoloru(k).filter((o) => s.wlaczone.has(o.id));
    if (teraz.length) {
      return `<div><b>trwa</b></div><div class="text-xs">rozmiar ${teraz.map((o) => o.rozmiar).join(", ")}</div><div class="text-xs text-muted">do ${KONIEC}</div>`;
    }
    const w = k.wyroznienie;
    if (!w) return `<span class="text-muted">nie było</span>`;
    if (w.trwa) {
      return `<div>sprzedaż: <b>${w.sprzedaz}</b></div><div class="text-xs"><b>trwa</b>, rozmiar ${w.trwa}</div><div class="text-xs text-muted">jeszcze ${dni(w.zostaloDni)}</div>`;
    }
    return `<div>sprzedaż: <b>${w.sprzedaz}</b></div><div class="text-xs text-muted">do ${dzien(w.koniec)}</div><div class="text-xs text-muted">${dni(w.dniTemu)} temu</div>`;
  }

  function siatka(k, pokazane, zaznaczony) {
    const w = s.wybor.get(k.id);
    const kolumny = k.rozmiary.map((r) => {
      const o = oferta(k, r.rozmiar);
      const wyrozniony = o && juzWyrozniona(k, o);
      const wlaczany = o && wTle(o);
      const jest = pokazane.some((p) => p.rozmiar === r.rozmiar);
      const wybrany = Boolean(w && zaznaczony && jest);
      const p = o && powod(o);
      const opis = !o ? "brak par" : wyrozniony ? "już wyróżniona" : wlaczany ? "włączanie w tle" : p ? p : "";
      const etykieta = `Rozmiar ${r.rozmiar}, zamówienia ${r.zamowienia}, pary ${r.pary}, wizyty ${r.wizyty}, ulubione ${r.ulubione}${o ? `, ocena ${o.ocena}` : ""}${opis ? `, ${opis}` : ""}`;
      const klasy = ["siatka-rozmiar", wyrozniony && "wyrozniony", wlaczany && "wlaczany", jest && !wybrany && !wyrozniony && !wlaczany && "pokazany"].filter(Boolean).join(" ");
      return `<button type="button" class="${klasy}" data-rozmiar="${r.rozmiar}" data-f="r-${k.id}-${r.rozmiar}"
        aria-pressed="${wybrany}" aria-label="${etykieta}" ${opis ? `title="${opis}"` : ""} ${!o || wyrozniony || wlaczany ? "disabled" : ""}>
        ${p && !wyrozniony && !wlaczany ? ikona("triangle-alert") : ""}<b>${r.rozmiar}</b><span class="${r.zamowienia ? "ma-zam" : "slabe"}">${r.zamowienia}</span><span>${r.pary}</span>
        <span>${r.wizyty}</span><span>${r.ulubione}</span><span class="slabe">${o ? o.ocena : "–"}</span></button>`;
    });
    return `<div class="siatka" role="group" aria-label="Rozmiary: ${k.model}, ${k.kolor}">
      <div class="siatka-opis" aria-hidden="true"><span>Rozmiar</span><span>Zamówienia</span><span>Pary</span><span>Wizyty</span><span>Ulubione</span><span>Ocena</span></div>
      ${kolumny.join("")}</div>`;
  }

  function wiersz(k) {
    const w = s.wybor.get(k.id);
    const pokazane = pokazywane(k);
    const zaznaczony = Boolean(w?.zaznaczony);
    const zablokowany = pokazane.every((o) => zajeta(k, o));
    const nieudana = !zaznaczony && pokazane.some((o) => stanAkcji(o.id) === "blad");
    const rozwiniety = s.rozwiniety === k.id;
    const powody = [...new Set(pokazane.map(powod).filter(Boolean))];
    const nazwa = `${k.model}, ${k.kolor}, rozmiar ${pokazane.map((o) => o.rozmiar).join(" i ")}`;
    const nowy = k.nowy && !ofertyKoloru(k).some((o) => zajeta(k, o));
    const linie = pokazane.map((o, i) => `<div class="oferta-linia">
      <span class="rozmiar-duzy">${o.rozmiar}</span><span>${stat(o.zamowienia, "liczba-glowna")}</span><span>${stat(o.pary)}</span>
      <span>${stat(o.wizyty)}</span><span>${stat(o.ulubione)}</span>
      <span><button type="button" class="ocena-przycisk" data-ocena data-f="o-${k.id}-${i}" aria-expanded="${rozwiniety}" aria-label="Ocena ${o.ocena}, pokaż punkty">${o.ocena}${ikona("chevron-down", "icon-sm")}</button></span></div>`);
    return `<tr class="kolor-wiersz ${zaznaczony ? "wybrany" : ""} ${rozwiniety ? "rozwiniety" : ""}" data-kolor="${k.id}">
      <td class="td-wybor ${zablokowany ? "" : "klik"}"><label class="pole-wybor"><input type="checkbox" class="checkbox" data-zaznacz data-f="z-${k.id}" ${zaznaczony ? "checked" : ""} ${zablokowany ? "disabled" : ""} aria-label="${nazwa}"></label></td>
      <td class="td-tozsamosc ${zablokowany ? "" : "klik"}"><div class="tozsamosc"><div class="foto">${F.foto(k.id)}</div><div>
        <div class="font-medium">${k.model}</div><div>${k.kolor}</div>
        <div class="text-xs text-muted">${k.nazwa}</div><div class="text-xs text-muted">dodano ${dzien(k.dataDodania)}</div></div></div></td>
      <td class="blok">${linie.join("")}<div class="oferta-stopka">
        ${zablokowany ? (pokazane.some(wTle) ? `<span class="stan-linia text-sm">${ikona("loader-circle", "spin icon-sm")}włączanie w tle</span>` : `<span class="stan-linia text-sm text-success">${ikona("check", "icon-sm")}wyróżniona</span>`) : ""}
        ${nieudana ? `<span class="stan-linia text-sm">${ikona("circle-alert", "icon-sm text-destructive")}nie włączono</span>` : ""}
        ${s.najpierw === "wybrane" && proponowany(k.id) ? `<span class="badge badge-outline">proponowany kolor</span>` : ""}
        ${pokazane.some((o) => o.zamowienia) ? `<span class="badge badge-secondary">ma zamówienie</span>` : ""}
        ${nowy ? `<span class="badge badge-outline">nowy, bez wyróżnień</span>` : ""}
        ${powody.map((p) => `<span class="warunek">${ikona("triangle-alert", "icon-sm")}<span>${p}</span></span>`).join("")}
      </div></td>
      <td class="blok"><div class="kolor-linia"><span>${stat(k.zamowienia)}</span><span class="liczba ${k.konwersja ? "" : "zero"}">${liczba(k.konwersja)}%</span><div>${wyroznienie(k)}</div></div></td>
      <td class="blok">${siatka(k, pokazane, zaznaczony)}
        ${zaznaczony && wybierane(k).length > 1 ? `<label class="kilka"><input type="checkbox" role="switch" class="switch" data-kilka data-f="k-${k.id}" ${w.kilka ? "checked" : ""}>Kilka rozmiarów</label>` : ""}</td>
    </tr>${rozwiniety ? rozbicie(k, pokazane) : ""}`;
  }

  function rozbicie(k, pokazane) {
    const oferty = ofertyKoloru(k);
    const klasa = (o) => (pokazane.includes(o) ? "wybrana" : "");
    const wiersze = oferty[0].punkty.map((p, i) => `<tr><td>${p.kryterium}</td>
      ${oferty.map((o) => `<td class="${klasa(o)}">${liczba(o.punkty[i].punkty)}</td>`).join("")}<td class="text-muted">${liczba(p.maks)}</td></tr>`);
    const zle = oferty.filter(powod);
    return `<tr class="rozbicie" data-rozbicie="${k.id}"><td colspan="5"><div class="rozbicie-karta">
      <div class="row between"><h3 class="font-medium">Punkty za kryteria: ${k.model}, ${k.kolor}</h3>
        <button type="button" class="btn btn-ghost btn-sm" data-zwin data-f="zwin">Zwiń</button></div>
      ${zle.length
        ? zle.map((o) => `<p class="warunek">${ikona("triangle-alert", "icon-sm")}<span>Rozmiar ${o.rozmiar}. ${powod(o)}</span></p>`).join("")
        : `<p class="text-sm text-muted">Wszystkie rozmiary spełniają warunki.</p>`}
      <table class="table punkty"><thead><tr><th>Kryterium</th>${oferty.map((o) => `<th class="${klasa(o)}">${o.rozmiar}</th>`).join("")}<th class="text-muted">Najwięcej</th></tr></thead>
      <tbody>${wiersze.join("")}<tr class="suma"><td>Ocena</td>${oferty.map((o) => `<td class="${klasa(o)}">${o.ocena}</td>`).join("")}<td class="text-muted">100</td></tr></tbody></table>
      ${k.nowy ? `<p class="text-xs text-muted" style="margin-top:.75rem">Nowy kolor nie ma punktów za wcześniejsze wyróżnienie. Pozostałe są przeliczone do 100.</p>` : ""}
    </div></td></tr>`;
  }

  // ---------- Tabela ----------

  function naglowekTabeli(sortowalna) {
    const pole = (id, tekst) => {
      if (!sortowalna) return `<span>${tekst}</span>`;
      const aktywny = s.sort.pole === id;
      const kierunek = aktywny ? (s.sort.rosnaco ? ", rosnąco" : ", malejąco") : "";
      return `<span><button type="button" class="sort ${aktywny ? "aktywny" : ""} ${aktywny && s.sort.rosnaco ? "rosnaco" : ""}" data-sort="${id}" data-f="s-${id}" aria-label="Sortuj: ${tekst}${kierunek}">${tekst}${aktywny ? ikona("chevron-down") : ""}</button></span>`;
    };
    return `<colgroup><col class="k-wybor"><col><col class="k-oferta"><col class="k-kolor"><col class="k-siatka"></colgroup>
      <thead><tr><th><span hidden>Wybór</span></th><th>${sortowalna ? pole("data", "Data dodania") : "Kolor"}</th>
      <th class="blok"><div class="blok-nazwa">Wybrana oferta, 30 dni</div><div class="oferta-linia"><span>Rozmiar</span>${pole("zamowienia", "Zamówienia")}${pole("pary", "Pary")}${pole("wizyty", "Wizyty")}${pole("ulubione", "Ulubione")}${pole("ocena", "Ocena")}</div></th>
      <th class="blok"><div class="blok-nazwa">Cały kolor, 30 dni</div><div class="kolor-linia">${pole("zamowieniaKoloru", "Zamówienia")}${pole("konwersja", "Konwersja")}${pole("wyroznienie", "Wyróżnienie")}</div></th>
      <th class="blok"><div class="blok-nazwa">Rozmiary koloru</div><div class="text-muted">Kliknij rozmiar, żeby go wybrać</div></th></tr></thead>`;
  }

  const grupa = (id, nazwa, kolory) => {
    const widoczne = kolory.map((x) => F.kolor(x)).filter(spelniaFiltr);
    if (!widoczne.length) return "";
    return `<tbody data-kotwica="${id}"><tr class="grupa"><th colspan="5" scope="rowgroup">${nazwa}</th></tr>${widoczne.map(wiersz).join("")}</tbody>`;
  };
  const pusto = (tytul, opis) => `<div class="pusto"><p class="font-medium">${tytul}</p><p class="text-sm text-muted">${opis}</p></div>`;

  function goraHtml() {
    const wybraneTryb = s.najpierw === "wybrane";
    if (wybraneTryb && !s.naGorze.length) return pusto("Nic nie jest wybrane", "Zaznacz oferty na liście niżej.");
    if (!wybraneTryb && !s.propozycje) return pusto("Brak propozycji", "Oferty możesz wybrać z listy niżej.");
    const grupy = wybraneTryb
      ? grupa("wybrane", "Wybrane", s.naGorze)
      : grupa("nowe", "Nowe", F.propozycje.nowe.map(kolorProponowany)) + grupa("sprawdzone", "Sprawdzone", F.propozycje.sprawdzone.map(kolorProponowany));
    return grupy
      ? `<table class="tabela" aria-label="${wybraneTryb ? "Wybrane" : "Propozycje"}">${naglowekTabeli(false)}${grupy}</table>`
      : pusto(wybraneTryb ? "Żadna wybrana oferta nie ma tylu zamówień" : "Żadna propozycja nie ma tylu zamówień", "Zmniejsz minimum albo wyczyść filtr.");
  }

  function rysujListe() {
    const widoczne = pozostale();
    zFokusem(() => {
      q("[data-lista]").innerHTML = `<div data-kotwica="gora">${goraHtml()}</div>
        <div class="pozostale-naglowek" data-kotwica="pozostale"><h2 class="text-lg font-medium">Pozostałe oferty</h2>
          ${s.najpierw === "proponowane" && s.propozycje ? `<p class="text-sm text-muted">Kolory bez propozycji. Inne rozmiary proponowanych kolorów są wyżej, w ich wierszach.</p>` : ""}</div>
        ${widoczne.length
          ? `<table class="tabela" aria-label="Pozostałe oferty">${naglowekTabeli(true)}<tbody>${widoczne.map(wiersz).join("")}</tbody></table>`
          : pusto("Brak ofert z taką liczbą zamówień", "Zmniejsz minimum albo wyczyść filtr.")}`;
    });
    rysujPasek();
  }

  // Po podmianie HTML fokus wraca na ten sam element.
  function zFokusem(zmiana) {
    const klucz = document.activeElement?.dataset?.f;
    zmiana();
    if (klucz && document.activeElement?.dataset?.f !== klucz) root.querySelector(`[data-f="${klucz}"]`)?.focus({ preventScroll: true });
  }

  function odswiezWiersz(id) {
    zFokusem(() => {
      q(`[data-rozbicie="${id}"]`)?.remove();
      const stary = q(`[data-kolor="${id}"]`);
      if (stary) stary.outerHTML = wiersz(F.kolor(id));
    });
    rysujPasek();
  }

  // ---------- Pasek, filtr i strona ----------

  const wybraneKolory = () => [...new Set(wybrane().map((o) => o.kolorId))];

  function rysujPasek() {
    const w = wybrane();
    const lista = s.tryb === "lista";
    const laduje = s.tryb === "ladowanie";
    zFokusem(() => {
      q("[data-pasek]").innerHTML = `<h1 class="text-xl font-medium">Wyróżnienia</h1>
        ${lista ? `<nav class="row gap-1" aria-label="Części strony">
          <button type="button" class="btn btn-ghost btn-sm" data-skok="gora" data-f="skok-gora">${s.najpierw === "wybrane" ? "Wybrane" : "Propozycje"}</button>
          <button type="button" class="btn btn-ghost btn-sm" data-skok="pozostale" data-f="skok-dol">Pozostałe oferty</button></nav>` : ""}
        <span class="grow"></span>
        <span class="text-sm ${s.stare ? "dane-stare" : "text-muted"}" role="status">${laduje ? "Pobieranie danych z Allegro…" : lista ? `Dane z ${s.daneZ}` : "Brak danych"}</span>
        <button type="button" class="btn btn-sm" data-odswiez data-f="odswiez" ${laduje ? "disabled" : ""}>${ikona("refresh-cw", laduje ? "spin" : "")}Odśwież</button>
        ${lista ? `<span class="suma" role="status"><b>${ofert(w.length)}</b>, <b>${zl(w.length * F.KOSZT)}</b></span>
          <button type="button" class="btn btn-important" data-wlacz data-f="wlacz" ${w.length ? "" : "disabled"}>Włącz wyróżnienia</button>` : ""}`;
    });
    if (!lista) return;
    const ukryte = w.filter((o) => !spelniaFiltr(F.kolor(o.kolorId))).length;
    q("[data-ukryte]").textContent = ukryte ? `Filtr ukrywa wybrane oferty: ${ukryte}` : "";
    q("[data-wyczysc]").hidden = !s.filtr;
    for (const b of root.querySelectorAll("[data-najpierw]")) {
      b.dataset.state = b.dataset.najpierw === s.najpierw ? "on" : "off";
      b.setAttribute("aria-pressed", String(b.dataset.najpierw === s.najpierw));
    }
    // Zaznaczanie nie przesuwa wierszy. Po zmianie wyboru kolejność odświeża się na żądanie.
    const teraz = wybraneKolory();
    const inna = teraz.length !== s.naGorze.length || teraz.some((id) => !s.naGorze.includes(id));
    q("[data-uloz]").hidden = !(s.najpierw === "wybrane" && inna);
  }

  function rysujStrone() {
    const tresc = {
      lista: () => `<div data-status></div>
        ${s.stare ? `<div class="komunikat" role="status">${ikona("clock", "icon-lg")}<div class="grow"><b>Dane są sprzed 3 dni.</b> Statystyki i trwające wyróżnienia mogły się zmienić.</div></div>` : ""}
        <div class="narzedzia">
          <div class="row"><label class="label" for="filtr-d">Minimum zamówień oferty</label><input id="filtr-d" class="input" type="number" min="0" inputmode="numeric" placeholder="0" value="${s.filtr}">
            <button type="button" class="btn btn-ghost btn-sm" data-wyczysc hidden>${ikona("x")}Wyczyść</button></div>
          <div class="row" role="group" aria-label="Pokaż najpierw"><span class="label">Pokaż najpierw</span>
            <button type="button" class="toggle" data-najpierw="proponowane" data-f="n-p">proponowane</button>
            <button type="button" class="toggle" data-najpierw="wybrane" data-f="n-w">wybrane</button>
            <button type="button" class="btn btn-ghost btn-sm" data-uloz hidden>${ikona("refresh-cw")}Ułóż ponownie</button></div>
          <span class="text-sm font-medium" data-ukryte role="status"></span></div>
        <div data-lista></div>`,
      ladowanie: () => `<div aria-hidden="true">${`<div class="skeleton szkielet"></div>`.repeat(6)}</div>`,
      blad: () => `<div class="pusto" role="alert"><div class="stack gap-2" style="align-items:center">${ikona("circle-alert", "icon-xl text-destructive")}<p class="font-medium">Nie udało się pobrać danych z Allegro</p>
        <p class="text-sm text-muted">Nie pokazujemy listy, bo byłaby niepełna.</p><button type="button" class="btn" data-odswiez>${ikona("refresh-cw")}Spróbuj ponownie</button></div></div>`,
    }[s.tryb];
    root.innerHTML = `<div data-tlo><header class="pasek" data-pasek></header>${tresc()}</div><div data-okno></div>`;
    if (s.tryb === "lista") {
      rysujStatus();
      rysujListe();
    } else rysujPasek();
    rysujOkno();
  }

  const rysuj = () => (s.widok === "akcje" ? rysujAkcje() : rysujStrone());

  // ---------- Włączanie w tle: stan akcji nad listą ----------

  const licz = (a, ...stany) => [...a.wyniki.values()].filter((w) => stany.includes(w)).length;
  const trwa = (a) => licz(a, ...W_TOKU) > 0;
  const gotowe = (a) => a.lista.length - licz(a, ...W_TOKU);
  const postep = (a) => `<div class="postep" role="progressbar" aria-valuemin="0" aria-valuemax="${a.lista.length}" aria-valuenow="${gotowe(a)}" aria-label="Postęp"><div style="width:${(100 * gotowe(a)) / a.lista.length}%"></div></div>`;
  const nazwa = (o) => `${F.kolor(o.kolorId).model}, ${F.kolor(o.kolorId).kolor}, rozmiar ${o.rozmiar}`;

  function stanAkcjiHtml(a, nr) {
    const szczegoly = `<button type="button" class="btn btn-outline btn-sm" data-szczegoly="${nr}" data-f="sz-${nr}">Szczegóły</button>`;
    const ukryj = `<button type="button" class="btn btn-ghost btn-sm" data-ukryj="${nr}" aria-label="Ukryj komunikat">${ikona("x")}</button>`;
    const n = a.lista.length;
    if (trwa(a)) {
      return `<div class="komunikat akcja">${ikona("loader-circle", "icon-lg spin")}<div class="grow"><b>Włączanie wyróżnień: ${gotowe(a)} z ${n}.</b> Działa w tle, możesz wyjść z tej strony.${postep(a)}</div>
        <button type="button" class="btn btn-ghost btn-sm" data-akcje data-f="akcje-${nr}">Akcje w tle</button>${szczegoly}</div>`;
    }
    const bledy = licz(a, "blad"), ryzyko = licz(a, "ryzyko"), ok = licz(a, "ok", "ryzyko");
    const wynik = `Włączone wyróżnienia: ${ok} z ${n}, ${zl(ok * F.KOSZT)}.`;
    if (ryzyko) {
      return `<div class="komunikat komunikat-grozny" role="alert">${ikona("triangle-alert", "icon-lg")}<div class="grow"><b>Wygaśnięcie niepotwierdzone: ${a.lista.filter((o) => a.wyniki.get(o.id) === "ryzyko").map(nazwa).join("; ")}</b><br>${wynik} Bez potwierdzenia Allegro odnowi to wyróżnienie ${KONIEC} za ${zl(F.KOSZT)}.</div>
        ${szczegoly}<button type="button" class="btn btn-destructive btn-sm" data-ponow-akcje="${nr}" data-f="pa-${nr}">Ponów wyłączenie odnowienia</button></div>`;
    }
    if (bledy) {
      return `<div class="komunikat komunikat-grozny" role="alert">${ikona("circle-alert", "icon-lg")}<div class="grow"><b>Nie włączono po 3 próbach: ${ofert(bledy)}.</b> ${wynik} Za nieudane nie ma opłaty.</div>
        ${szczegoly}<button type="button" class="btn btn-sm" data-ponow-akcje="${nr}" data-f="pa-${nr}">${ikona("refresh-cw")}Ponów nieudane</button></div>`;
    }
    return `<div class="komunikat" role="status">${ikona("check", "icon-lg text-success")}<div class="grow"><b>${wynik}</b> Koniec: ${KONIEC}, bez odnowienia.</div>${szczegoly}${ukryj}</div>`;
  }

  function rysujStatus() {
    zFokusem(() => {
      q("[data-status]").innerHTML = s.akcje.map((a, nr) => (a.ukryta ? "" : stanAkcjiHtml(a, nr))).join("");
    });
  }

  // Zmiana w tle odświeża tylko to, co od niej zależy: otwarta lista nie przeskakuje.
  function poZmianie(ids) {
    for (const a of s.akcje) {
      for (const [id, w] of a.wyniki) if (w === "ok" || w === "ryzyko") s.wlaczone.add(id);
    }
    if (s.widok === "akcje") return rysujAkcje();
    if (s.tryb !== "lista") return;
    rysujStatus();
    for (const kolor of new Set(ids.map((id) => F.oferta(id).kolorId))) odswiezWiersz(kolor);
    if (s.okno?.typ === "akcja") rysujOkno();
  }

  // ---------- Wspólny widok „Akcje w tle” ----------

  function rysujAkcje() {
    const wiersze = [];
    s.akcje.forEach((a, nr) => {
      for (const o of a.lista) {
        const w = a.wyniki.get(o.id);
        if (w !== "blad" && w !== "ryzyko") continue;
        wiersze.push({ akcja: "Wyróżnienia na Allegro", element: nazwa(o), proby: 3, kiedy: "dzisiaj, 09:42", kto: "Ty",
          co: w === "blad" ? "Allegro nie odpowiedziało" : `<b>Włączone, ale odnowi się płatnie ${KONIEC}</b>`,
          przycisk: `<button type="button" class="btn btn-sm" data-ponow="${o.id}" data-nr="${nr}">${w === "blad" ? "Ponów" : "Ponów wyłączenie odnowienia"}</button>` });
      }
    });
    for (const x of s.inne) {
      wiersze.push({ ...x, przycisk: x.trwa ? `${ikona("loader-circle", "spin")}` : x.popraw
        ? `<button type="button" class="btn btn-outline btn-sm">${x.popraw}</button>`
        : `<button type="button" class="btn btn-sm" data-inna="${x.id}">Ponów</button>` });
    }
    const wToku = s.akcje.filter(trwa);
    root.innerHTML = `<div data-tlo><div class="row between"><h1 class="text-xl font-medium">Akcje w tle</h1>
        <button type="button" class="btn btn-ghost btn-sm" data-wroc>${ikona("chevron-left")}Wyróżnienia</button></div>
      <section class="akcje-czesc"><h2 class="text-lg font-medium">Nieudane${wiersze.length ? `: ${wiersze.length}` : ""}</h2>
        ${wiersze.length ? `<table class="table"><thead><tr><th>Akcja</th><th>Czego dotyczy</th><th>Co się stało</th><th>Próby</th><th>Kiedy i kto</th><th></th></tr></thead><tbody>
          ${wiersze.map((x) => `<tr><td class="font-medium">${x.akcja}</td><td>${x.element}</td><td>${x.co}</td><td>${x.proby}</td><td>${x.kiedy}, ${x.kto}</td><td>${x.przycisk}</td></tr>`).join("")}</tbody></table>`
          : `<p class="text-sm text-muted">Wszystkie akcje się udały.</p>`}</section>
      ${wToku.length ? `<section class="akcje-czesc"><h2 class="text-lg font-medium">W toku</h2><table class="table"><thead><tr><th>Akcja</th><th>Postęp</th><th>Kiedy i kto</th></tr></thead><tbody>
        ${wToku.map((a) => `<tr><td class="font-medium">Wyróżnienia na Allegro</td><td>${gotowe(a)} z ${a.lista.length}${postep(a)}</td><td>dzisiaj, 09:42, Ty</td></tr>`).join("")}</tbody></table></section>` : ""}
      </div>`;
  }

  // ---------- Okno: potwierdzenie i szczegóły akcji ----------

  function stanOferty(o, a) {
    const linia = (ik, tekst, klasa = "") => `<div class="stan-linia ${klasa}">${ik}<span>${tekst}</span></div>`;
    const nr = s.akcje.indexOf(a);
    const ponowB = (tekst) => `<button type="button" class="btn btn-sm" data-ponow="${o.id}" data-nr="${nr}" data-f="p-${o.id}">${tekst}</button>`;
    return {
      czeka: () => linia(ikona("clock"), "czeka", "text-muted"),
      wtoku: () => linia(ikona("loader-circle", "spin"), "włączanie"),
      ponawianie: () => linia(ikona("loader-circle", "spin"), "druga próba, Allegro nie odpowiedziało"),
      sprawdzanie: () => linia(ikona("loader-circle", "spin"), "wyłączanie odnowienia"),
      ok: () => linia(ikona("check", "text-success"), `włączone do ${KONIEC}`),
      blad: () => linia(ikona("circle-alert", "text-destructive"), "Nie włączono po 3 próbach. Allegro nie odpowiedziało.", "text-destructive") + ponowB("Ponów"),
      ryzyko: () => linia(ikona("triangle-alert", "text-destructive"), "<b>Włączone, ale wygaśnięcie niepotwierdzone</b>", "text-destructive") + ponowB("Ponów wyłączenie odnowienia"),
    }[a.wyniki.get(o.id)]();
  }

  function tabelaOkna(lista, a) {
    const naglowki = a ? `<th class="stan">Wynik</th>` : `<th class="num">Zamówienia</th><th class="num">Pary</th><th class="num">Wizyty</th><th class="num">Ulubione</th><th class="num">Ocena</th><th class="pomin"></th>`;
    return `<div class="okno-lista" tabindex="0" role="region" aria-label="Oferty" data-f="okno-lista"><table class="table tabular"><thead><tr><th style="width:3rem"></th><th>Oferta</th><th class="num">Rozmiar</th>${naglowki}</tr></thead><tbody>
      ${lista.map((o) => {
        const k = F.kolor(o.kolorId);
        const p = !a && powod(o);
        const pominieta = !a && s.okno.pominiete.has(o.id);
        return `<tr class="${pominieta ? "pominieta" : ""}"><td><div class="foto">${F.foto(k.id)}</div></td><td>${k.model}, ${k.kolor}${p ? `<div class="warunek">${ikona("triangle-alert", "icon-sm")}<span>${p}</span></div>` : ""}</td>
          <td class="num font-bold">${o.rozmiar}</td>${a ? `<td class="stan">${stanOferty(o, a)}</td>`
            : `<td class="num font-bold">${o.zamowienia}</td><td class="num">${o.pary}</td><td class="num">${o.wizyty}</td><td class="num">${o.ulubione}</td><td class="num text-muted">${o.ocena}</td>
              <td class="pomin"><button type="button" class="btn btn-ghost btn-sm" data-pomin="${o.id}" data-f="pomin-${o.id}" aria-label="${pominieta ? "Przywróć" : "Usuń z wyboru"}: ${nazwa(o)}">${pominieta ? "Przywróć" : `${ikona("x")}Usuń`}</button></td>`}</tr>`;
      }).join("")}</tbody></table></div>`;
  }

  const doWlaczenia = () => s.okno.lista.filter((o) => !s.okno.pominiete.has(o.id));
  const zamknijX = `<button type="button" class="dialog-close" data-zamknij aria-label="Zamknij">${ikona("x")}</button>`;

  function trescOkna() {
    if (s.okno.typ === "potwierdzenie") {
      const lista = doWlaczenia();
      const n = lista.length;
      const zle = lista.filter(powod).length;
      return `<div class="dialog-header"><h2 class="dialog-title" id="okno-tytul">Włączyć wyróżnienia? ${ofert(n)}, ${zl(n * F.KOSZT)}</h2></div>${zamknijX}
        <dl class="fakty text-sm"><div><dt>Koszt</dt><dd><b>${zl(n * F.KOSZT)}</b>, po ${zl(F.KOSZT)} za ofertę</dd></div>
          <div><dt>Dodatkowa prowizja</dt><dd><b>0,75 prowizji podstawowej</b> od sprzedaży wyróżnionej oferty</dd></div>
          <div><dt>Koniec po 10 dniach</dt><dd><b>${KONIEC}</b>, bez odnowienia</dd></div></dl>
        ${zle ? `<div class="komunikat">${ikona("triangle-alert", "icon-lg")}<div><b>Oferty z ostrzeżeniem: ${zle}.</b> Są na początku listy.</div></div>` : ""}
        ${tabelaOkna(s.okno.lista)}
        <div class="dialog-footer"><button type="button" class="btn btn-outline" data-zamknij data-f="wroc">Wróć do listy</button><button type="button" class="btn btn-important" data-potwierdz data-f="potwierdz" ${n ? "" : "disabled"}>Włącz za ${zl(n * F.KOSZT)}</button></div>`;
    }
    const a = s.okno.akcja;
    const bledy = licz(a, "blad"), wlaczone = licz(a, "ok", "ryzyko", "sprawdzanie"), n = a.lista.length;
    const naglowek = trwa(a)
      ? `<h2 class="dialog-title" id="okno-tytul">Włączanie wyróżnień: ${gotowe(a)} z ${n}</h2><p class="dialog-description">Działa w tle. Możesz zamknąć to okno i wyjść ze strony.</p>`
      : `<h2 class="dialog-title" id="okno-tytul">Włączone wyróżnienia: ${wlaczone} z ${n}</h2><p class="dialog-description">Koszt: ${zl(wlaczone * F.KOSZT)}.${bledy ? " Za nieudane nie ma opłaty." : ""}</p>`;
    const waga = { ryzyko: 0, blad: 1 };
    // Problemy na początku. Kolejność ustalona przy otwarciu, więc po ponowieniu wiersz nie zmienia miejsca.
    s.okno.lista ??= trwa(a) ? a.lista : [...a.lista].sort((x, y) => (waga[a.wyniki.get(x.id)] ?? 2) - (waga[a.wyniki.get(y.id)] ?? 2));
    return `<div class="dialog-header">${naglowek}</div>${zamknijX}${trwa(a) ? postep(a) : ""}${tabelaOkna(s.okno.lista, a)}
      <div class="dialog-footer"><button type="button" class="btn btn-outline" data-zamknij data-f="zamknij">Zamknij</button></div>`;
  }

  function rysujOkno() {
    const miejsce = q("[data-okno]");
    q("[data-tlo]").inert = Boolean(s.okno);
    document.body.style.overflow = s.okno ? "hidden" : "";
    if (!s.okno) {
      miejsce.innerHTML = "";
      return;
    }
    const przewiniecie = miejsce.querySelector(".okno-lista")?.scrollTop ?? 0;
    const byloOkno = Boolean(miejsce.firstElementChild);
    zFokusem(() => {
      miejsce.innerHTML = `<div class="dialog-overlay"><div class="dialog okno" role="dialog" aria-modal="true" aria-labelledby="okno-tytul" tabindex="-1">${trescOkna()}</div></div>`;
    });
    miejsce.querySelector(".okno-lista").scrollTop = przewiniecie;
    if (!byloOkno || !miejsce.contains(document.activeElement)) miejsce.querySelector(".dialog").focus({ preventScroll: true });
  }

  function zamknijOkno() {
    if (!s.okno) return;
    const zPotwierdzenia = s.okno.typ === "potwierdzenie";
    if (zPotwierdzenia) s.okno.pominiete.forEach((id) => odznacz(F.oferta(id)));
    s.okno = null;
    rysujOkno();
    if (zPotwierdzenia) rysujListe();
    q("[data-wlacz]:not(:disabled)")?.focus({ preventScroll: true });
  }

  // ---------- Przepływ ----------

  const czekaj = (f, ms) => zegar.push(setTimeout(f, ms));

  function odznacz(o) {
    const w = s.wybor.get(o.kolorId);
    if (!w) return;
    if (w.rozmiary.length > 1) w.rozmiary = w.rozmiary.filter((r) => r !== o.rozmiar);
    else w.zaznaczony = false;
  }

  function otworzPotwierdzenie() {
    const lista = wybrane().sort((a, b) => Number(Boolean(powod(b))) - Number(Boolean(powod(a))));
    if (!lista.length) return;
    s.okno = { typ: "potwierdzenie", lista, pominiete: new Set() };
    rysujOkno();
  }

  // Wybór czyści się od razu: wysłane oferty prowadzi już akcja w tle.
  function utworzAkcje(lista, stan = "czeka") {
    const a = { lista, wyniki: new Map(lista.map((o) => [o.id, stan])), ukryta: false };
    s.akcje.push(a);
    for (const o of lista) s.wybor.delete(o.kolorId);
    return a;
  }

  function potwierdz() {
    s.okno.pominiete.forEach((id) => odznacz(F.oferta(id)));
    const lista = doWlaczenia();
    const pominiete = new Map([...s.okno.pominiete].map((id) => [F.oferta(id).kolorId, s.wybor.get(F.oferta(id).kolorId)]));
    const a = utworzAkcje(lista);
    for (const [id, w] of pominiete) if (w && !lista.some((o) => o.kolorId === id)) s.wybor.set(id, w);
    s.okno = null;
    if (s.najpierw === "wybrane") ustawNajpierw("proponowane");
    rysuj();
    window.scrollTo(0, 0);
    wlaczaj(a);
  }

  function wlaczaj(a, doIlu = Number.POSITIVE_INFINITY) {
    const nastepna = () => {
      const i = a.lista.findIndex((o) => a.wyniki.get(o.id) === "czeka");
      if (i === -1) return;
      const { id } = a.lista[i];
      const ustaw = (w) => { a.wyniki.set(id, w); poZmianie([id]); };
      ustaw("wtoku");
      if (i >= doIlu) return; // ekran „Włączanie” w makiecie zatrzymuje się w połowie
      const udane = () => { ustaw("ok"); nastepna(); };
      // Trzecia oferta nie udaje się za pierwszym razem, żeby było widać automatyczne powtórzenie.
      czekaj(() => (i === 2 ? (ustaw("ponawianie"), czekaj(udane, 1500)) : udane()), 450);
    };
    nastepna();
  }

  function ponow(a, ids) {
    for (const id of ids) {
      const w = a.wyniki.get(id);
      if (w !== "blad" && w !== "ryzyko") continue;
      a.wyniki.set(id, w === "blad" ? "wtoku" : "sprawdzanie");
      czekaj(() => { a.wyniki.set(id, "ok"); poZmianie([id]); }, 1200);
    }
    poZmianie(ids);
  }

  function ustawNajpierw(co) {
    s.najpierw = co;
    s.naGorze = co === "wybrane" ? wybraneKolory() : [];
  }

  // Przejście do wspólnego widoku i z powrotem: akcja trwa dalej, wybór zostaje.
  function przejdz(ekran, widok) {
    root.innerHTML = "";
    zywe = true;
    [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === ekran).click();
    document.querySelector("[data-screen].mockup-active .mockup-states button").click();
    zywe = false;
    root = document.querySelector("[data-screen].mockup-active [data-when].mockup-active");
    s.widok = widok;
    rysuj();
    window.scrollTo(0, 0);
  }

  function odswiezDane() {
    s.tryb = "ladowanie";
    rysuj();
    czekaj(() => {
      s.tryb = "lista";
      s.stare = false;
      s.daneZ = "11.12.2026, 09:42";
      if (s.widok === "wyroznienia") rysuj();
    }, 1200);
  }

  const dodaj = (id) => {
    const o = F.oferta(id);
    s.wybor.set(o.kolorId, { rozmiary: [o.rozmiar], zaznaczony: true, kilka: false });
  };
  const potwierdzenie = (pominiete = []) => {
    s.okno = { typ: "potwierdzenie", pominiete: new Set(pominiete), lista: wybrane().sort((a, b) => Number(Boolean(powod(b))) - Number(Boolean(powod(a)))) };
  };
  const wynik = (zmiany = {}) => {
    const a = utworzAkcje(wybrane(), "ok");
    for (const [id, w] of Object.entries(zmiany)) a.wyniki.set(id, w);
    for (const [id, w] of a.wyniki) if (w !== "blad") s.wlaczone.add(id);
  };

  const STANY = {
    "Wyróżnienia": {
      "część już wyróżniona": () => {
        for (const id of ["k29-43", "k14-43", "k25-39"]) s.wlaczone.add(id);
        Object.assign(s.wybor.get("k37"), { kilka: true, rozmiary: ["36-37", "38-39"].filter((x) => oferta(F.kolor("k37"), x)) });
      },
      "ładowanie": () => (s.tryb = "ladowanie"),
      "błąd pobrania z Allegro": () => (s.tryb = "blad"),
      "dane nieaktualne": () => Object.assign(s, { stare: true, daneZ: "08.12.2026, 06:10" }),
      "brak propozycji": () => { s.propozycje = false; s.wybor.clear(); },
      "nic niewybrane": () => s.wybor.forEach((w) => (w.zaznaczony = false)),
    },
    "Filtr i kolejność": {
      "najpierw wybrane": () => {
        F.propozycje.nowe.slice(3).forEach((id) => odznacz(F.oferta(id)));
        dodaj("k2-37");
        dodaj("k8-42");
        ustawNajpierw("wybrane");
      },
      "filtr zamówień": () => (s.filtr = "2"),
      "filtr bez trafień": () => (s.filtr = "20"),
      "pozostałe po zamówieniach": () => (s.sort = { pole: "zamowienia", rosnaco: false }),
    },
    "Punktacja oferty": {
      "sprawdzona": () => (s.rozwiniety = "k12"),
      "nowa": () => (s.rozwiniety = "k17"),
      "niespełniony warunek": () => (s.rozwiniety = "k8"),
    },
    "Potwierdzenie": {
      "zwykłe": () => potwierdzenie(),
      "z usuniętą ofertą": () => potwierdzenie(["k20-31"]),
      "z ofertą niespełniającą warunków": () => { dodaj("k8-42"); potwierdzenie(); },
    },
    "Włączanie": {
      "w toku": () => utworzAkcje(wybrane()),
      "szczegóły w toku": () => (s.okno = { typ: "akcja", akcja: utworzAkcje(wybrane()) }),
    },
    "Wynik": {
      "wszystkie włączone": () => wynik(),
      "część nieudana": () => wynik({ "k7-42": "blad", "k35-38": "blad" }),
      "brak potwierdzonego wygaśnięcia": () => wynik({ "k6-43": "ryzyko" }),
    },
    "Akcje w tle": {
      "nieudane i w toku": () => {
        s.widok = "akcje";
        wynik({ "k7-42": "blad" });
        dodaj("k2-37"); dodaj("k4-38"); dodaj("k5-42"); dodaj("k11-38");
        utworzAkcje(wybrane());
      },
      "pusto": () => Object.assign(s, { widok: "akcje", inne: [] }),
    },
  };

  function zPaska() {
    if (zywe) return;
    const ekran = document.querySelector("[data-screen].mockup-active");
    const panel = ekran?.querySelector("[data-when].mockup-active");
    if (!panel) return;
    zegar.forEach(clearTimeout);
    zegar = [];
    document.querySelectorAll("[data-when]").forEach((p) => (p.innerHTML = ""));
    root = panel;
    s = nowyStan();
    const nazwaEkranu = ekran.dataset.screen;
    STANY[nazwaEkranu][panel.dataset.when]?.();
    document.body.style.overflow = "";
    rysuj();
    window.scrollTo(0, 0);
    const wBiegu = s.akcje.find(trwa);
    if (wBiegu) wlaczaj(wBiegu, s.widok === "akcje" ? 1 : 8);
    const cel = nazwaEkranu === "Punktacja oferty" ? `[data-kolor="${s.rozwiniety}"]`
      : panel.dataset.when === "pozostałe po zamówieniach" ? '[data-kotwica="pozostale"]' : null;
    if (cel) q(cel).scrollIntoView();
  }

  // ---------- Zdarzenia ----------

  function klikRozmiar(k, rozmiar) {
    const w = s.wybor.get(k.id);
    if (!w?.zaznaczony) {
      s.wybor.set(k.id, { rozmiary: [rozmiar], zaznaczony: true, kilka: false });
    } else if (w.kilka) {
      const jest = w.rozmiary.includes(rozmiar);
      if (jest && w.rozmiary.length === 1) w.zaznaczony = false;
      else {
        w.rozmiary = jest ? w.rozmiary.filter((r) => r !== rozmiar) : [...w.rozmiary, rozmiar];
        w.rozmiary.sort((a, b) => Number.parseInt(a, 10) - Number.parseInt(b, 10));
      }
    } else if (w.rozmiary[0] === rozmiar) {
      w.zaznaczony = false;
    } else {
      w.rozmiary = [rozmiar];
    }
    odswiezWiersz(k.id);
  }

  function przelacz(id) {
    const w = s.wybor.get(id);
    if (w) w.zaznaczony = !w.zaznaczony;
    else {
      const wolna = pokazywane(F.kolor(id)).find((o) => !zajeta(F.kolor(id), o));
      if (!wolna) return;
      s.wybor.set(id, { rozmiary: [wolna.rozmiar], zaznaczony: true, kilka: false });
    }
    odswiezWiersz(id);
  }

  document.addEventListener("click", (e) => {
    if (e.target.closest(".mockup-states button")) return zPaska();
    if (!root?.contains(e.target)) return;
    // Cała pierwsza kolumna zaznacza, ale nie wtedy, gdy ktoś zaznacza myszą tekst do skopiowania.
    const komorka = e.target.closest(".td-tozsamosc.klik");
    if (komorka && getSelection().isCollapsed) return przelacz(komorka.closest("[data-kolor]").dataset.kolor);
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    const id = b.closest("[data-kolor]")?.dataset.kolor;
    if ("rozmiar" in d) klikRozmiar(F.kolor(id), d.rozmiar);
    else if ("ocena" in d || "zwin" in d) {
      const poprzedni = s.rozwiniety;
      s.rozwiniety = "zwin" in d || poprzedni === id ? null : id;
      const gora = b.closest("tr").getBoundingClientRect().top;
      if (poprzedni) odswiezWiersz(poprzedni);
      if (s.rozwiniety) odswiezWiersz(s.rozwiniety);
      if (id) window.scrollBy(0, q(`[data-kolor="${id}"]`).getBoundingClientRect().top - gora);
      if ("zwin" in d) q(`[data-f="o-${poprzedni}-0"]`)?.focus();
    } else if ("sort" in d) {
      s.sort = { pole: d.sort, rosnaco: s.sort.pole === d.sort && !s.sort.rosnaco };
      rysujListe();
    } else if ("wyczysc" in d) {
      s.filtr = "";
      q("#filtr-d").value = "";
      rysujListe();
      q("#filtr-d").focus();
    } else if ("najpierw" in d) {
      ustawNajpierw(d.najpierw);
      rysujListe();
    } else if ("uloz" in d) {
      ustawNajpierw("wybrane");
      rysujListe();
      q('[data-f="n-w"]').focus({ preventScroll: true });
    } else if ("skok" in d) {
      if (d.skok === "gora") window.scrollTo(0, 0);
      else q(`[data-kotwica="${d.skok}"]`).scrollIntoView();
    } else if ("wlacz" in d) otworzPotwierdzenie();
    else if ("pomin" in d) {
      if (!s.okno.pominiete.delete(d.pomin)) s.okno.pominiete.add(d.pomin);
      rysujOkno();
    } else if ("potwierdz" in d) {
      if (s.okno?.typ === "potwierdzenie") potwierdz();
    } else if ("ponow" in d) ponow(s.akcje[d.nr], [d.ponow]);
    else if ("ponowAkcje" in d) ponow(s.akcje[d.ponowAkcje], s.akcje[d.ponowAkcje].lista.map((o) => o.id));
    else if ("szczegoly" in d) {
      s.okno = { typ: "akcja", akcja: s.akcje[d.szczegoly] };
      rysujOkno();
    } else if ("ukryj" in d) {
      s.akcje[d.ukryj].ukryta = true;
      rysujStatus();
    } else if ("akcje" in d) przejdz("Akcje w tle", "akcje");
    else if ("wroc" in d) przejdz("Wyróżnienia", "wyroznienia");
    else if ("inna" in d) {
      s.inne.find((x) => x.id === d.inna).trwa = true;
      rysujAkcje();
      czekaj(() => { s.inne = s.inne.filter((x) => x.id !== d.inna); if (s.widok === "akcje") rysujAkcje(); }, 1200);
    } else if ("zamknij" in d) zamknijOkno();
    else if ("odswiez" in d) odswiezDane();
  });

  document.addEventListener("change", (e) => {
    const id = e.target.closest("[data-kolor]")?.dataset.kolor;
    if (!id) return;
    if ("zaznacz" in e.target.dataset) return przelacz(id);
    if (!("kilka" in e.target.dataset)) return;
    const w = s.wybor.get(id);
    w.kilka = e.target.checked;
    if (!w.kilka && w.rozmiary.length > 1) {
      w.rozmiary = [w.rozmiary.map((r) => oferta(F.kolor(id), r)).sort((a, b) => b.ocena - a.ocena)[0].rozmiar];
    }
    odswiezWiersz(id);
  });

  document.addEventListener("input", (e) => {
    if (e.target.id !== "filtr-d") return;
    s.filtr = e.target.value;
    rysujListe();
  });

  // Przed mockup.js (faza capture): okno zamyka się przez stan strony.
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !s?.okno) return;
    e.stopImmediatePropagation();
    zamknijOkno();
  }, true);
  window.addEventListener("click", (e) => {
    if (!e.target.classList?.contains("dialog-overlay")) return;
    e.stopImmediatePropagation();
    zamknijOkno();
  }, true);

  document.addEventListener("mockup:screen", zPaska);
  document.addEventListener("DOMContentLoaded", zPaska);
})();
