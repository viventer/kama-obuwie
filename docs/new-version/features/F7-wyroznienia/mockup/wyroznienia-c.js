// Wariant C. Jedna strona rysowana w aktywnym panelu stanu (ekran + stan z paska makiety).
// Wybór trzymamy dla koloru: które rozmiary i czy są zaznaczone.
(() => {
  const F = window.F7;
  const { ikona } = F;
  const PROPONOWANE = [...F.propozycje.nowe, ...F.propozycje.sprawdzone];
  const DOMYSLNY_SORT = { pole: "data", rosnaco: false };
  const KONIEC = "21.12.2026";

  let s; // stan strony
  let root; // aktywny panel
  let zywe = false; // true: ekran zmienia sam przepływ, więc wybór zostaje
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
      wybor, wlaczone: new Set(), ryzyko: new Set(), rozwiniety: null,
      sort: { ...DOMYSLNY_SORT }, filtr: "", propozycje: true, tryb: "lista", daneZ: F.DANE_Z,
      stare: false, okno: null, lista: [], wyniki: new Map(),
    };
  }

  const juzWyrozniona = (k, o) => k.wyroznienie?.trwa === o.rozmiar || s.wlaczone.has(o.id);
  const wybierane = (k) => ofertyKoloru(k).filter((o) => !juzWyrozniona(k, o));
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

  // ---------- Sortowanie i filtr pozostałych ofert ----------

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

  function pozostale() {
    const pole = POLA[s.sort.pole];
    const wartosc = (k) => (pole.kolor ? pole.kolor(k) : pole.oferta(najlepsza(k)));
    const wszystkie = F.kolory.filter((k) => !proponowany(k.id));
    const widoczne = wszystkie.filter((k) => ofertyKoloru(k).some((o) => o.zamowienia >= minimum()));
    const znak = s.sort.rosnaco ? 1 : -1;
    widoczne.sort((a, b) => znak * (wartosc(a) - wartosc(b)) || najlepsza(b).ocena - najlepsza(a).ocena);
    return { wszystkie, widoczne };
  }

  // Rozmiary w bloku „Wybrana oferta”.
  function pokazywane(k) {
    const w = s.wybor.get(k.id);
    if (w) return w.rozmiary.map((r) => oferta(k, r));
    const wlaczone = ofertyKoloru(k).filter((o) => s.wlaczone.has(o.id));
    if (wlaczone.length) return wlaczone;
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
      const jest = pokazane.some((p) => p.rozmiar === r.rozmiar);
      const wybrany = Boolean(w && zaznaczony && jest);
      const p = o && powod(o);
      const opis = !o ? "brak par" : wyrozniony ? "już wyróżniona" : p ? p : "";
      const etykieta = `Rozmiar ${r.rozmiar}, zamówienia ${r.zamowienia}, pary ${r.pary}, wizyty ${r.wizyty}, ulubione ${r.ulubione}${o ? `, ocena ${o.ocena}` : ""}${opis ? `, ${opis}` : ""}`;
      const klasy = ["siatka-rozmiar", wyrozniony && "wyrozniony", jest && !wybrany && !wyrozniony && "pokazany"].filter(Boolean).join(" ");
      return `<button type="button" class="${klasy}" data-rozmiar="${r.rozmiar}" data-f="r-${k.id}-${r.rozmiar}"
        aria-pressed="${wybrany}" aria-label="${etykieta}" ${opis ? `title="${opis}"` : ""} ${!o || wyrozniony ? "disabled" : ""}>
        ${p && !wyrozniony ? ikona("triangle-alert") : ""}<b>${r.rozmiar}</b><span class="${r.zamowienia ? "ma-zam" : "slabe"}">${r.zamowienia}</span><span>${r.pary}</span>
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
    const zablokowany = pokazane.every((o) => juzWyrozniona(k, o));
    const rozwiniety = s.rozwiniety === k.id;
    const powody = [...new Set(pokazane.map(powod).filter(Boolean))];
    const nazwa = `${k.model}, ${k.kolor}, rozmiar ${pokazane.map((o) => o.rozmiar).join(" i ")}`;
    const nowy = k.nowy && !ofertyKoloru(k).some((o) => s.wlaczone.has(o.id));
    const linie = pokazane.map((o, i) => `<div class="oferta-linia">
      <span class="rozmiar-duzy">${o.rozmiar}</span><span>${stat(o.zamowienia, "liczba-glowna")}</span><span>${stat(o.pary)}</span>
      <span>${stat(o.wizyty)}</span><span>${stat(o.ulubione)}</span>
      <span><button type="button" class="ocena-przycisk" data-ocena data-f="o-${k.id}-${i}" aria-expanded="${rozwiniety}" aria-label="Ocena ${o.ocena}, pokaż punkty">${o.ocena}${ikona("chevron-down", "icon-sm")}</button></span></div>`);
    return `<tr class="kolor-wiersz ${zaznaczony ? "wybrany" : ""} ${rozwiniety ? "rozwiniety" : ""}" data-kolor="${k.id}">
      <td class="td-wybor"><label class="pole-wybor"><input type="checkbox" class="checkbox" data-zaznacz data-f="z-${k.id}" ${zaznaczony ? "checked" : ""} ${zablokowany ? "disabled" : ""} aria-label="${nazwa}"></label></td>
      <td><div class="tozsamosc"><div class="foto">${F.foto(k.id)}</div><div>
        <div class="font-medium">${k.model}</div><div>${k.kolor}</div>
        <div class="text-xs text-muted">${k.nazwa}</div><div class="text-xs text-muted">dodano ${dzien(k.dataDodania)}</div></div></div></td>
      <td class="blok">${linie.join("")}<div class="oferta-stopka">
        ${zablokowany ? `<span class="text-sm text-success">wyróżniona</span>` : ""}
        ${pokazane.some((o) => o.zamowienia) ? `<span class="badge badge-secondary">ma zamówienie</span>` : ""}
        ${nowy ? `<span class="badge badge-outline">nowy, bez wyróżnień</span>` : ""}
        ${zaznaczony && wybierane(k).length > 1 ? `<label class="kilka"><input type="checkbox" class="checkbox" data-kilka data-f="k-${k.id}" ${w.kilka ? "checked" : ""}>Kilka rozmiarów</label>` : ""}
        ${powody.map((p) => `<span class="warunek">${ikona("triangle-alert", "icon-sm")}<span>${p}</span></span>`).join("")}
      </div></td>
      <td class="blok"><div class="kolor-linia"><span>${stat(k.zamowienia)}</span><span class="liczba ${k.konwersja ? "" : "zero"}">${liczba(k.konwersja)}%</span><div>${wyroznienie(k)}</div></div></td>
      <td class="blok">${siatka(k, pokazane, zaznaczony)}</td>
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

  const grupa = (id, nazwa, ids) => `<tbody data-kotwica="${id}"><tr class="grupa"><th colspan="5" scope="rowgroup">${nazwa}</th></tr>
    ${ids.map((o) => wiersz(F.kolor(F.oferta(o).kolorId))).join("")}</tbody>`;

  function propozycjeHtml() {
    if (!s.propozycje) {
      return `<div class="pusto" data-kotwica="nowe"><p class="font-medium">Brak propozycji</p><p class="text-sm text-muted">Oferty możesz wybrać z listy niżej.</p></div>`;
    }
    return `<table class="tabela" aria-label="Propozycje">${naglowekTabeli(false)}${grupa("nowe", "Nowe", F.propozycje.nowe)}${grupa("sprawdzone", "Sprawdzone", F.propozycje.sprawdzone)}</table>`;
  }

  function rysujPozostale() {
    const { wszystkie, widoczne } = pozostale();
    const ile = widoczne.reduce((n, k) => n + ofertyKoloru(k).filter((o) => o.zamowienia >= minimum()).length, 0);
    const ukryte = wszystkie.filter((k) => !widoczne.includes(k))
      .reduce((n, k) => n + (s.wybor.get(k.id)?.zaznaczony ? s.wybor.get(k.id).rozmiary.length : 0), 0);
    q("[data-ile]").textContent = `${ofert(ile)}, kolory: ${widoczne.length}`;
    q("[data-ukryte]").textContent = ukryte ? `Filtr ukrywa wybrane oferty: ${ukryte}` : "";
    q("[data-wyczysc]").hidden = !s.filtr;
    zFokusem(() => {
      q("[data-pozostale]").innerHTML = widoczne.length
        ? `<table class="tabela" aria-label="Pozostałe oferty">${naglowekTabeli(true)}<tbody>${widoczne.map(wiersz).join("")}</tbody></table>`
        : `<div class="pusto"><p class="font-medium">Brak ofert z taką liczbą zamówień</p><p class="text-sm text-muted">Zmniejsz minimum albo wyczyść filtr.</p></div>`;
    });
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

  // ---------- Pasek i strona ----------

  function rysujPasek() {
    const w = wybrane();
    const nowe = new Set(F.propozycje.nowe.map((id) => F.oferta(id).kolorId));
    const gdzie = (o) => (!proponowany(o.kolorId) ? "pozostale" : nowe.has(o.kolorId) ? "nowe" : "sprawdzone");
    const ile = (g) => w.filter((o) => gdzie(o) === g).length;
    const zle = w.filter(powod).length;
    const skok = (g, tekst) => `<button type="button" class="skok" data-skok="${g}" data-f="skok-${g}">${tekst}: ${ile(g)}</button>`;
    zFokusem(() => {
      q("[data-pasek]").innerHTML = `<div class="pasek-suma tabular" role="status">${ofert(w.length)}, ${zl(w.length * F.KOSZT)}</div>
        <nav class="row gap-4" aria-label="Wybrane w częściach listy">${s.propozycje ? skok("nowe", "Nowe") + skok("sprawdzone", "Sprawdzone") : ""}${skok("pozostale", "Pozostałe")}</nav>
        <div class="grow">${zle ? `<span class="pasek-ostrzezenie text-sm">${ikona("triangle-alert")}Oferty z ostrzeżeniem: ${zle}</span>` : ""}</div>
        <button type="button" class="btn btn-important" data-wlacz data-f="wlacz" ${w.length ? "" : "disabled"}>Włącz wyróżnienia</button>`;
    });
    if (s.filtr) {
      const ukryte = w.filter((o) => gdzie(o) === "pozostale" && !q(`[data-kolor="${o.kolorId}"]`)).length;
      q("[data-ukryte]").textContent = ukryte ? `Filtr ukrywa wybrane oferty: ${ukryte}` : "";
    }
  }

  function ostrzezenieRyzyka() {
    if (!s.ryzyko.size) return "";
    const lista = [...s.ryzyko].map((id) => F.oferta(id)).map((o) => `${F.kolor(o.kolorId).model}, ${F.kolor(o.kolorId).kolor}, rozmiar ${o.rozmiar}`).join("; ");
    return `<div class="komunikat komunikat-grozny" role="alert">${ikona("triangle-alert", "icon-lg")}<div class="grow"><b>Wygaśnięcie niepotwierdzone: ${lista}</b><br>Bez potwierdzenia Allegro odnowi wyróżnienie ${KONIEC} za ${zl(F.KOSZT)}.</div>
      <button type="button" class="btn btn-destructive" data-ryzyko data-f="ryzyko">Ponów wyłączenie odnowienia</button></div>`;
  }

  function rysuj() {
    const laduje = s.tryb === "ladowanie";
    const tresc = {
      lista: () => `${ostrzezenieRyzyka()}
        ${s.stare ? `<div class="komunikat" role="status">${ikona("clock", "icon-lg")}<div class="grow"><b>Dane są sprzed 3 dni.</b> Statystyki i trwające wyróżnienia mogły się zmienić.</div><button type="button" class="btn" data-odswiez>${ikona("refresh-cw")}Odśwież dane</button></div>` : ""}
        <div class="pasek" data-pasek></div>
        ${propozycjeHtml()}
        <div class="pozostale-naglowek stack gap-2" data-kotwica="pozostale"><h2 class="text-lg font-medium">Pozostałe oferty</h2>
          ${s.propozycje ? `<p class="text-sm text-muted">Kolory bez propozycji. Inne rozmiary proponowanych kolorów są wyżej, w ich wierszach.</p>` : ""}
          <div class="row filtr"><label class="label" for="filtr-c">Minimum zamówień oferty</label><input id="filtr-c" class="input" type="number" min="0" inputmode="numeric" placeholder="0" value="${s.filtr}">
            <button type="button" class="btn btn-ghost" data-wyczysc hidden>${ikona("x")}Wyczyść</button>
            <span class="text-sm text-muted" data-ile role="status"></span><span class="text-sm" data-ukryte role="status"></span></div></div>
        <div data-pozostale></div>`,
      ladowanie: () => `<div role="status" aria-label="Pobieranie danych z Allegro"><div class="skeleton" style="height:3.75rem;border-radius:2px"></div>${`<div class="skeleton szkielet"></div>`.repeat(6)}</div>`,
      blad: () => `<div class="pusto" role="alert"><div class="stack gap-2" style="align-items:center">${ikona("circle-alert", "icon-xl text-destructive")}<p class="font-medium">Nie udało się pobrać danych z Allegro</p>
        <p class="text-sm text-muted">Nie pokazujemy listy, bo byłaby niepełna.</p><button type="button" class="btn" data-odswiez>${ikona("refresh-cw")}Spróbuj ponownie</button></div></div>`,
    }[s.tryb];
    root.innerHTML = `<div data-tlo><div class="naglowek row between"><h1 class="text-2xl font-medium">Wyróżnienia</h1>
      <div class="row gap-4"><span class="text-sm text-muted" role="status">${laduje ? "Pobieranie danych z Allegro…" : s.tryb === "blad" ? "" : `Dane z ${s.daneZ}`}</span>
      ${s.tryb === "blad" || s.stare ? "" : `<button type="button" class="btn" data-odswiez data-f="odswiez" ${laduje ? "disabled" : ""}>${ikona("refresh-cw", laduje ? "spin" : "")}Odśwież dane</button>`}</div></div>
      ${tresc()}</div><div data-okno></div>`;
    if (s.tryb === "lista") {
      rysujPozostale();
      rysujPasek();
    }
    rysujOkno();
  }

  // ---------- Okno: potwierdzenie, włączanie, wynik ----------

  function stanOferty(o) {
    const w = s.wyniki.get(o.id) ?? "czeka";
    const linia = (ik, tekst, klasa = "") => `<div class="stan-linia ${klasa}">${ik}<span>${tekst}</span></div>`;
    const ponow = (tekst) => `<button type="button" class="btn btn-sm" data-ponow="${o.id}" data-f="p-${o.id}">${tekst}</button>`;
    return {
      czeka: () => linia(ikona("clock"), "czeka", "text-muted"),
      wtoku: () => linia(ikona("loader-circle", "spin"), "włączanie"),
      sprawdzanie: () => linia(ikona("loader-circle", "spin"), "wyłączanie odnowienia"),
      ok: () => linia(ikona("check", "text-success"), `włączone do ${KONIEC}`),
      blad: () => linia(ikona("circle-alert", "text-destructive"), "Nie włączono. Allegro nie odpowiedziało.", "text-destructive") + ponow("Ponów"),
      ryzyko: () => linia(ikona("triangle-alert", "text-destructive"), "<b>Włączone, ale wygaśnięcie niepotwierdzone</b>", "text-destructive") + ponow("Ponów wyłączenie odnowienia"),
    }[w]();
  }

  function tabelaOkna(zWynikiem) {
    const lista = s.okno === "wynik"
      ? [...s.lista].sort((a, b) => (s.kolejnosc.get(a.id) ?? 9) - (s.kolejnosc.get(b.id) ?? 9))
      : s.okno === "potwierdzenie" ? [...s.lista].sort((a, b) => Number(Boolean(powod(b))) - Number(Boolean(powod(a)))) : s.lista;
    return `<div class="okno-lista" tabindex="0" role="region" aria-label="Wybrane oferty" data-f="okno-lista"><table class="table tabular"><thead><tr><th style="width:3rem"></th><th>Oferta</th><th class="num">Rozmiar</th>
      ${zWynikiem ? `<th class="stan">Wynik</th>` : `<th class="num">Zamówienia</th><th class="num">Pary</th><th class="num">Wizyty</th><th class="num">Ulubione</th><th class="num">Ocena</th>`}</tr></thead><tbody>
      ${lista.map((o) => {
        const k = F.kolor(o.kolorId);
        const p = powod(o);
        return `<tr data-oferta="${o.id}"><td><div class="foto">${F.foto(k.id)}</div></td><td>${k.model}, ${k.kolor}${!zWynikiem && p ? `<div class="warunek">${ikona("triangle-alert", "icon-sm")}<span>${p}</span></div>` : ""}</td>
          <td class="num font-bold">${o.rozmiar}</td>${zWynikiem ? `<td class="stan">${stanOferty(o)}</td>` : `<td class="num font-bold">${o.zamowienia}</td><td class="num">${o.pary}</td><td class="num">${o.wizyty}</td><td class="num">${o.ulubione}</td><td class="num text-muted">${o.ocena}</td>`}</tr>`;
      }).join("")}</tbody></table></div>`;
  }

  const licz = (...stany) => s.lista.filter((o) => stany.includes(s.wyniki.get(o.id))).length;

  function trescOkna() {
    const n = s.lista.length;
    if (s.okno === "potwierdzenie") {
      const zle = s.lista.filter(powod).length;
      return `<div class="dialog-header"><h2 class="dialog-title" id="okno-tytul">Włączyć wyróżnienia? ${ofert(n)}, ${zl(n * F.KOSZT)}</h2></div>
        <button type="button" class="dialog-close" data-zamknij aria-label="Zamknij">${ikona("x")}</button>
        <dl class="fakty text-sm"><div><dt>Koszt</dt><dd><b>${zl(n * F.KOSZT)}</b>, po ${zl(F.KOSZT)} za ofertę</dd></div>
          <div><dt>Dodatkowa prowizja</dt><dd><b>0,75 prowizji podstawowej</b> od sprzedaży wyróżnionej oferty</dd></div>
          <div><dt>Koniec po 10 dniach</dt><dd><b>${KONIEC}</b>, bez odnowienia</dd></div></dl>
        ${zle ? `<div class="komunikat">${ikona("triangle-alert", "icon-lg")}<div><b>Oferty z ostrzeżeniem: ${zle}.</b> Są na początku listy.</div></div>` : ""}
        ${tabelaOkna(false)}
        <div class="dialog-footer"><button type="button" class="btn btn-outline" data-zamknij data-f="wroc">Wróć do listy</button><button type="button" class="btn btn-important" data-potwierdz data-f="potwierdz">Włącz za ${zl(n * F.KOSZT)}</button></div>`;
    }
    if (s.okno === "wlaczanie") {
      const gotowe = licz("ok", "blad", "ryzyko");
      return `<div class="dialog-header"><h2 class="dialog-title" id="okno-tytul">Włączanie wyróżnień: ${gotowe} z ${n}</h2><p class="dialog-description">Nie zamykaj tej strony.</p></div>
        <div class="postep" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${gotowe}" aria-label="Postęp"><div style="width:${(100 * gotowe) / n}%"></div></div>${tabelaOkna(true)}`;
    }
    const bledy = licz("blad"), ryzyko = licz("ryzyko"), wlaczone = licz("ok", "ryzyko", "sprawdzanie");
    return `<div class="dialog-header"><h2 class="dialog-title" id="okno-tytul">Włączone wyróżnienia: ${wlaczone} z ${n}</h2>
        <p class="dialog-description">Koszt: ${zl(wlaczone * F.KOSZT)}.${ryzyko || licz("sprawdzanie") ? "" : ` Koniec: ${KONIEC}, bez odnowienia.`}${bledy ? " Za nieudane nie ma opłaty." : ""}</p></div>
      <button type="button" class="dialog-close" data-zamknij aria-label="Zamknij">${ikona("x")}</button>
      ${ryzyko ? `<div class="komunikat komunikat-grozny" role="alert">${ikona("triangle-alert", "icon-lg")}<div><b>Wygaśnięcie niepotwierdzone: ${ofert(ryzyko)}.</b> Bez potwierdzenia Allegro odnowi wyróżnienie ${KONIEC} za ${zl(F.KOSZT)}. Ponów wyłączenie odnowienia.</div></div>` : ""}
      ${tabelaOkna(true)}
      <div class="dialog-footer">${bledy > 1 ? `<button type="button" class="btn" data-ponow-wszystkie data-f="pw">${ikona("refresh-cw")}Ponów nieudane (${bledy})</button>` : ""}<button type="button" class="btn btn-important" data-zamknij data-f="gotowe">Wróć do listy</button></div>`;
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
    if (!s.okno || s.okno === "wlaczanie") return;
    if (s.okno === "wynik") {
      if (licz("wtoku", "sprawdzanie")) return;
      for (const o of s.lista) {
        const w = s.wyniki.get(o.id);
        if (w === "blad") continue; // nieudane zostają wybrane
        s.wlaczone.add(o.id);
        if (w === "ryzyko") s.ryzyko.add(o.id);
        const wybor = s.wybor.get(o.kolorId);
        if (!wybor) continue;
        wybor.rozmiary = wybor.rozmiary.filter((r) => r !== o.rozmiar);
        if (!wybor.rozmiary.length) s.wybor.delete(o.kolorId);
      }
    }
    s.okno = null;
    przejdz("Wyróżnienia", "lista");
    q("[data-wlacz]:not(:disabled)")?.focus({ preventScroll: true });
  }

  // ---------- Przepływ ----------

  const czekaj = (f, ms) => zegar.push(setTimeout(f, ms));

  // Pasek makiety pokazuje bieżący moment pracy, ale wybór i przewinięcie zostają.
  function przejdz(ekran, stan) {
    const y = window.scrollY;
    root.innerHTML = "";
    zywe = true;
    const kliknij = (sel, tekst) => [...document.querySelectorAll(sel)].find((b) => b.textContent === tekst)?.click();
    kliknij(".mockup-toolbar button", ekran);
    kliknij("[data-screen].mockup-active .mockup-states button", stan);
    zywe = false;
    root = document.querySelector("[data-screen].mockup-active [data-when].mockup-active");
    rysuj();
    window.scrollTo(0, y);
  }

  function otworzPotwierdzenie() {
    s.lista = wybrane();
    if (!s.lista.length) return;
    s.okno = "potwierdzenie";
    przejdz("Potwierdzenie", s.lista.some(powod) ? "z ofertą niespełniającą warunków" : "zwykłe");
  }

  function wlaczaj(doIlu = Number.POSITIVE_INFINITY) {
    const nastepna = () => {
      const i = s.lista.findIndex((o) => !s.wyniki.has(o.id));
      if (i === -1) {
        s.okno = "wynik";
        s.kolejnosc = new Map();
        przejdz("Wynik", "wszystkie włączone");
        return;
      }
      s.wyniki.set(s.lista[i].id, "wtoku");
      rysujOkno();
      if (i >= doIlu) return; // ekran „Włączanie” w makiecie zatrzymuje się w połowie
      czekaj(() => {
        s.wyniki.set(s.lista[i].id, "ok");
        nastepna();
      }, 220);
    };
    nastepna();
  }

  function ponow(ids) {
    for (const id of ids) {
      const w = s.wyniki.get(id);
      if (w !== "blad" && w !== "ryzyko") continue;
      s.wyniki.set(id, w === "blad" ? "wtoku" : "sprawdzanie");
      czekaj(() => {
        s.wyniki.set(id, "ok");
        rysujOkno();
      }, 900);
    }
    rysujOkno();
  }

  function odswiezDane() {
    s.tryb = "ladowanie";
    rysuj();
    czekaj(() => {
      s.tryb = "lista";
      s.stare = false;
      s.daneZ = "11.12.2026, 09:42";
      rysuj();
    }, 1200);
  }

  const dodaj = (id) => {
    const o = F.oferta(id);
    s.wybor.set(o.kolorId, { rozmiary: [o.rozmiar], zaznaczony: true, kilka: false });
  };
  const wynikiOk = () => {
    s.lista = wybrane();
    s.wyniki = new Map(s.lista.map((o) => [o.id, "ok"]));
    s.okno = "wynik";
  };
  const ustawWynik = (id, w) => s.wyniki.set(id, w);

  const STANY = {
    "Wyróżnienia": {
      "ładowanie": () => (s.tryb = "ladowanie"),
      "błąd pobrania z Allegro": () => (s.tryb = "blad"),
      "dane nieaktualne": () => Object.assign(s, { stare: true, daneZ: "08.12.2026, 06:10" }),
      "brak propozycji": () => { s.propozycje = false; s.wybor.clear(); },
      "nic niewybrane": () => s.wybor.forEach((w) => (w.zaznaczony = false)),
    },
    "Pozostałe oferty": {
      "po sortowaniu i filtrze": () => Object.assign(s, { sort: { pole: "zamowienia", rosnaco: false }, filtr: "2" }),
      "filtr bez trafień": () => (s.filtr = "20"),
      "dodana oferta niespełniająca warunków": () => dodaj("k8-42"),
    },
    "Punktacja oferty": {
      "sprawdzona": () => (s.rozwiniety = "k12"),
      "nowa": () => (s.rozwiniety = "k17"),
      "niespełniony warunek": () => (s.rozwiniety = "k8"),
    },
    "Potwierdzenie": {
      "zwykłe": () => { s.lista = wybrane(); s.okno = "potwierdzenie"; },
      "z ofertą niespełniającą warunków": () => { dodaj("k8-42"); s.lista = wybrane(); s.okno = "potwierdzenie"; },
    },
    "Włączanie": { "w toku": () => { s.lista = wybrane(); s.okno = "wlaczanie"; } },
    "Wynik": {
      "wszystkie włączone": wynikiOk,
      "część nieudana": () => { wynikiOk(); ustawWynik("k7-42", "blad"); ustawWynik("k35-38", "blad"); },
      "brak potwierdzonego wygaśnięcia": () => { wynikiOk(); ustawWynik("k6-43", "ryzyko"); },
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
    const nazwa = ekran.dataset.screen;
    STANY[nazwa][panel.dataset.when]?.();
    ustalKolejnosc();
    rysuj();
    window.scrollTo(0, 0);
    if (nazwa === "Włączanie") wlaczaj(8);
    const cel = nazwa === "Pozostałe oferty"
      ? (panel.dataset.when.startsWith("dodana") ? '[data-kolor="k8"]' : '[data-kotwica="pozostale"]')
      : nazwa === "Punktacja oferty" ? `[data-kolor="${s.rozwiniety}"]` : null;
    if (cel) q(cel).scrollIntoView();
  }

  // Kolejność w wyniku: najpierw problemy. Po ponowieniu wiersz nie zmienia miejsca.
  function ustalKolejnosc() {
    const waga = { ryzyko: 0, blad: 1 };
    s.kolejnosc = new Map([...s.wyniki].map(([id, w]) => [id, waga[w] ?? 9]));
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

  document.addEventListener("click", (e) => {
    if (e.target.closest(".mockup-states button")) return zPaska();
    if (!root?.contains(e.target)) return;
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
      rysujPozostale();
    } else if ("wyczysc" in d) {
      s.filtr = "";
      q("#filtr-c").value = "";
      rysujPozostale();
      q("#filtr-c").focus();
    } else if ("skok" in d) q(`[data-kotwica="${d.skok}"]`).scrollIntoView();
    else if ("wlacz" in d) otworzPotwierdzenie();
    else if ("potwierdz" in d) {
      if (s.okno !== "potwierdzenie") return;
      s.okno = "wlaczanie";
      s.wyniki = new Map();
      przejdz("Włączanie", "w toku");
      wlaczaj();
    } else if ("ponow" in d) ponow([d.ponow]);
    else if ("ponowWszystkie" in d) ponow(s.lista.filter((o) => s.wyniki.get(o.id) === "blad").map((o) => o.id));
    else if ("zamknij" in d) zamknijOkno();
    else if ("odswiez" in d) odswiezDane();
    else if ("ryzyko" in d) {
      b.disabled = true;
      b.innerHTML = `${ikona("loader-circle", "spin")}Wyłączanie odnowienia`;
      czekaj(() => { s.ryzyko.clear(); rysuj(); }, 900);
    }
  });

  document.addEventListener("change", (e) => {
    const id = e.target.closest("[data-kolor]")?.dataset.kolor;
    if (!id) return;
    const k = F.kolor(id);
    const w = s.wybor.get(id);
    if ("zaznacz" in e.target.dataset) {
      if (w) w.zaznaczony = e.target.checked;
      else s.wybor.set(id, { rozmiary: [pokazywane(k)[0].rozmiar], zaznaczony: true, kilka: false });
    } else if ("kilka" in e.target.dataset) {
      w.kilka = e.target.checked;
      if (!w.kilka && w.rozmiary.length > 1) {
        w.rozmiary = [w.rozmiary.map((r) => oferta(k, r)).sort((a, b) => b.ocena - a.ocena)[0].rozmiar];
      }
    }
    odswiezWiersz(id);
  });

  document.addEventListener("input", (e) => {
    if (e.target.id !== "filtr-c") return;
    s.filtr = e.target.value;
    rysujPozostale();
  });

  // Przed mockup.js (faza capture): okno zamyka się przez stan strony, a w trakcie włączania wcale.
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
