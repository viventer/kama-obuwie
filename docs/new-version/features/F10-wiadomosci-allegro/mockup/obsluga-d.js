// Wariant D: połączenie wariantów według wyboru użytkownika (plan-d.md, mockup-plan.md §7).
// Podstawa to C (kolejka po lewej, sprawa, „Do sprawdzenia”, „Co dalej”, okno uznania, wskaźnik, ustawienia).
// Z A: okno sprawy reklamacji (odpowiedź jako główny element, pasek Odesłanie → Decyzja → Zwrot wpłaty).
// Jedna strona rysowana w aktywnym panelu stanu, a w #rama róg panelu (menu, wskaźnik F9 bez zmian,
// wskaźnik F10) i okna. Kit nie ma mockup:state ani mockup.mark, więc stany i adres „#ekran/stan”
// obsługuje ten skrypt. „?jasny” w adresie włącza jasny motyw (do sprawdzania).
(() => {
  const F = window.F10;
  // mama_jasia: forma „Pan” z imienia w zamówieniu (§7 pkt 3), a f10.js ma tekst z „Państwo” dla A–C.
  const watkiF10 = F.watki;
  F.watki = () => watkiF10().map((w) => {
    if (w.id !== "w3" || !w.propozycja) return w;
    const pan = (t) => t.replace("Mogą Państwo zwrócić", "Może Pan zwrócić").replace("Buty mogą Państwo zwrócić", "Buty może Pan zwrócić");
    return { ...w, propozycja: { ...w.propozycja, tekst: pan(w.propozycja.tekst), tekst2: pan(w.propozycja.tekst2) } };
  });
  const ik = F.ikona;
  const ic = (n, k = "") => `<svg class="icon ${k}" aria-hidden="true"><use href="#d-${n}"/></svg>`;
  const txt = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // ---------- Dane tylko tego wariantu (uzupełnienie f10.js) ----------

  const WYSLANO = "2026-12-14T10:21";
  const ZAKL = { wiadomosci: "Wiadomości", dyskusje: "Dyskusje", reklamacje: "Reklamacje" };
  const ZAKL_MIEJSC = { wiadomosci: "Wiadomościach", dyskusje: "Dyskusjach", reklamacje: "Reklamacjach" };
  const EKRAN_ZAKL = { "Wiadomości": "wiadomosci", "Dyskusje": "dyskusje", "Reklamacje": "reklamacje" };
  // Źródło każdej wartości wstawionej przez kod (panel „Do sprawdzenia”).
  const ZRODLA = {
    w1: { rozmiar: "z wiadomości kupującej", stan_rozmiaru: "oferta, rozmiar 38: 2 szt." },
    w2: { rozmiar: "z wiadomości kupującego", stan_rozmiaru: "oferta, rozmiar 44: 0 szt." },
    w3: { rozmiar_docelowy: "z wiadomości", stan_rozmiaru: "oferta, rozmiar 30: 0 szt." },
    d1: { kwota_zwrotu: "zwrot wpłaty w Allegro, całe zamówienie", data_zwrotu: "ten sam zwrot", numer_zwrotu: "ten sam zwrot" },
    d2: { kwota_zwrotu: "zwrot wpłaty w Allegro za rozmiar 26", data_zwrotu: "ten sam zwrot", rozmiar: "pozycja anulowana, brak na stanie" },
  };
  const POLE = {
    rozmiar: "Rozmiar", stan_rozmiaru: "Stan rozmiaru", rozmiar_docelowy: "Rozmiar docelowy", kwota_zwrotu: "Kwota zwrotu",
    data_zwrotu: "Data zwrotu", numer_zwrotu: "Numer zwrotu", kwota_do_zwrotu: "Kwota do zwrotu", termin_decyzji: "Termin decyzji",
  };
  // Zwykła odpowiedź w reklamacji też ma propozycję AI (§7 pkt 9). Bez szablonu: szablony C i D to decyzje,
  // a ich wiadomość powstaje w oknie „Uznaj reklamację”.
  const PROP_REKL = {
    r1: { stan: "bez_szablonu", uzasadnienie: "zwykła odpowiedź bez decyzji, z danych reklamacji: termin decyzji 22.12",
      wartosci: { termin_decyzji: "22 grudnia 2026" },
      tekst: "Dzień dobry,\n\ndziękujemy za zgłoszenie i zdjęcia. Sprawdzamy reklamację, a decyzję przekażemy najpóźniej 22 grudnia 2026.\n\nPozdrawiamy\nKama Obuwie",
      tekst2: "Dzień dobry,\n\notrzymaliśmy zgłoszenie i zdjęcia podeszwy. Odpowiemy z decyzją najpóźniej 22 grudnia 2026.\n\nPozdrawiamy\nKama Obuwie" },
    r2: { stan: "bez_szablonu", uzasadnienie: "zwykła odpowiedź bez decyzji, z danych reklamacji: termin decyzji 16.12",
      wartosci: { termin_decyzji: "16 grudnia 2026" },
      tekst: "Dzień dobry,\n\ndziękujemy za zgłoszenie i zdjęcie zamka. Sprawdzamy reklamację, a decyzję przekażemy najpóźniej 16 grudnia 2026.\n\nPozdrawiamy\nKama Obuwie" },
    r3: { stan: "bez_szablonu", uzasadnienie: "zwykła odpowiedź bez decyzji, z danych reklamacji: termin decyzji 28.12",
      wartosci: { termin_decyzji: "28 grudnia 2026" },
      tekst: "Dzień dobry,\n\ndziękujemy za zgłoszenie i zdjęcie. Sprawdzamy reklamację, a decyzję przekażemy najpóźniej 28 grudnia 2026.\n\nPozdrawiamy\nKama Obuwie" },
  };
  const ZRODLO_TERMINU = "reklamacja w Allegro: termin decyzji";
  const NOWA_W_MIEDZYCZASIE = { od: "kupujacy", kiedy: "2026-12-14T10:19", tekst: "a i jeszcze jedno, czy moge odeslac te 37 paczkomatem? bo mam blisko" };
  const PROSBA_KONIEC = "Dzień dobry,\n\nczy sprawa jest już wyjaśniona? Jeśli tak, prosimy o zakończenie dyskusji w Allegro.\n\nPozdrawiamy\nKama Obuwie";
  const ADRES = "Kama Obuwie, ul. Przykładowa 12, 00-001 Miasto";
  // Imiona jednoznaczne (w aplikacji: lista z PESEL, spec §11).
  const ZENSKIE = ["Aleksandra", "Marta", "Joanna", "Ewa", "Dominika", "Natalia"];
  const MESKIE = ["Krzysztof", "Paweł", "Piotr", "Grzegorz"];
  const SWIETA = ["2026-12-24", "2026-12-25", "2026-12-26", "2027-01-01", "2027-01-06"];
  const MIES = ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"];
  const MIES_D = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
  const DNI_PELNE = ["niedziela", "poniedziałek", "wtorek", "środa", "czwartek", "piątek", "sobota"];

  // ---------- Daty ----------

  const DNI_TYG = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"];
  const dt = (iso) => new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  const dwa = (n) => String(n).padStart(2, "0");
  const isoDnia = (x) => `${x.getFullYear()}-${dwa(x.getMonth() + 1)}-${dwa(x.getDate())}`;
  const godz = (iso) => { const x = dt(iso); return `${x.getHours()}:${dwa(x.getMinutes())}`; };
  const dm = (iso) => { const x = dt(iso); return `${x.getDate()}.${dwa(x.getMonth() + 1)}`; };
  const tydz = (iso) => `${DNI_TYG[dt(iso).getDay()]} ${dm(iso)}`;
  const ileDni = (iso) => F.dni(F.DZIS, iso.slice(0, 10));
  const kiedy = (iso) => { const r = -ileDni(iso); return r === 0 ? `dziś ${godz(iso)}` : r === 1 ? `wczoraj ${godz(iso)}` : `${dm(iso)} ${godz(iso)}`; };
  const zaIle = (n) => (n < 0 ? "po terminie" : n === 0 ? "dziś" : n === 1 ? "jutro" : `za ${n} dni`);
  function dniRobocze(iso, n) {
    const x = dt(iso);
    let k = Math.abs(n);
    while (k) {
      x.setDate(x.getDate() + Math.sign(n));
      if (x.getDay() !== 0 && x.getDay() !== 6 && !SWIETA.includes(isoDnia(x))) k--;
    }
    return isoDnia(x);
  }
  const JUTRO = dniRobocze(F.DZIS, 1);
  const ZA_DWA = dniRobocze(F.DZIS, 2);
  const zl = (t) => Number(String(t).replace(/[^\d,]/g, "").replace(",", "."));
  const naZl = (n) => `${n.toFixed(2).replace(".", ",")} zł`;
  // Przypomnienie przy odesłaniu: 2 dni robocze przed terminem decyzji, najwcześniej dziś.
  const przedTerminem = (r) => dniRobocze(r.termin, -2);

  // ---------- Stan ----------

  let s; // stan strony
  let root; // aktywny panel stanu
  let ekran;
  let stanM;
  let zywe = false; // przejście wywołane przez przepływ (zakładka, wskaźnik): dane zostają

  const zam = (w) => (w.zamowienieId ? F.ZAMOWIENIA[w.zamowienieId] : null);
  const ofe = (w) => (w.ofertaId ? F.OFERTY[w.ofertaId] : null);
  const watek = (id) => s.watki.find((w) => w.id === id);
  const pilna = (w) => F.pilnaReklamacja(w);
  const bezDecyzji = (w) => Boolean(w.reklamacja && !w.reklamacja.decyzja && w.stan !== "zakonczone");
  const czesciowa = (w) => Boolean(w.reklamacja?.czesciowa);
  const bezOznaczenia = (w) => w.zakladka !== "wiadomosci" && w.stan === "do_odpowiedzi" && w.ostatnia.od === "my";
  // „W toku” (spec §3.3): do odpowiedzi, przypomnienia na dziś i wcześniejsze, sprawy bez oznaczenia,
  // częściowe porażki, reklamacje bez decyzji.
  // Przypomnienie na później: sprawa zostaje w „W toku”, na dole, wyszarzona, poza licznikiem i wskaźnikiem.
  // W dniu przypomnienia wraca do kolejki (F.czeka).
  // Wyjątek (spec K13): pilna reklamacja bez decyzji zostaje czerwona, na górze i we wskaźniku mimo przypomnienia.
  const odlozona = (w) => w.stan === "przypomnienie" && Boolean(w.przypomnienie) && w.przypomnienie.data > F.DZIS && !pilna(w);
  const wToku = (w) => F.czeka(w) || czesciowa(w) || bezDecyzji(w) || odlozona(w);
  // Wskaźnik (spec §3.2 i §7 pkt 6): do odpowiedzi, przypomnienia na dziś, pilne reklamacje, częściowe porażki.
  const wazna = (w) => !odlozona(w) && (F.czeka(w) || pilna(w) || czesciowa(w));
  const czekaOd = (w) => (w.stan === "przypomnienie" && w.przypomnienie ? `${w.przypomnienie.data}T07:00` : w.ostatnia.kiedy);
  const bez24h = (w) => Boolean(w.zakladka === "dyskusje" && w.termin24h && w.ostatnia.od === "kupujacy" && w.stan === "do_odpowiedzi");

  function wskaznik(watki) {
    const wazne = watki.filter(wazna);
    const ranga = (w) => (pilna(w) ? 0 : bez24h(w) ? 1 : 2);
    const podglad = wazne.slice().sort((a, b) => ranga(a) - ranga(b) || Date.parse(czekaOd(a)) - Date.parse(czekaOd(b))).slice(0, 6);
    return { liczba: wazne.length, pilne: watki.filter(pilna).length, podglad };
  }

  const FILTRY = {
    wtoku: ["W toku", wToku],
    zakonczone: ["Zakończone", (w) => !wToku(w) && ["rozwiazane", "nie_wymaga", "zakonczone"].includes(w.stan)],
    wszystkie: ["Wszystkie", () => true],
  };

  function lista(z) {
    let l = s.watki.filter((w) => w.zakladka === z);
    const q = s.szukaj.trim().toLowerCase();
    if (q) l = l.filter((w) => w.login.toLowerCase().includes(q) || (zam(w)?.numer ?? "").includes(q));
    else l = l.filter(FILTRY[s.filtr[z]][1]);
    const nowsze = (a, b) => b.ostatnia.kiedy.localeCompare(a.ostatnia.kiedy);
    const naDol = s.filtr[z] === "wtoku" && !q ? (a, b) => odlozona(a) - odlozona(b) : () => 0;
    if (z === "reklamacje") {
      return l.sort((a, b) => naDol(a, b) || (s.sort === "termin"
        ? (a.stan === "zakonczone" || Boolean(a.reklamacja.decyzja)) - (b.stan === "zakonczone" || Boolean(b.reklamacja.decyzja)) || a.reklamacja.termin.localeCompare(b.reklamacja.termin)
        : b.reklamacja.zlozono.localeCompare(a.reklamacja.zlozono)));
    }
    if (s.filtr[z] !== "wtoku" || q) return l.sort(nowsze);
    // Kolejka: dyskusje z terminem 24 h najpierw, potem od najdłużej czekającej.
    return l.sort((a, b) => naDol(a, b) || bez24h(b) - bez24h(a) || (bez24h(a) && a.termin24h.localeCompare(b.termin24h)) || czekaOd(a).localeCompare(czekaOd(b)));
  }
  const todo = (z) => {
    const f = s.filtr[z], q = s.szukaj;
    s.filtr[z] = "wtoku"; s.szukaj = "";
    const l = lista(z);
    s.filtr[z] = f; s.szukaj = q;
    return l;
  };
  const licznik = (z) => s.watki.filter((w) => w.zakladka === z && wToku(w) && !odlozona(w)).length;
  const otwarty = (z) => {
    const id = s.otwarty[z];
    if (id) return watek(id);
    return lista(z)[0] ?? null;
  };

  function daneStartowe() {
    const watki = F.watki();
    for (const w of watki) {
      if (PROP_REKL[w.id]) w.propozycja = JSON.parse(JSON.stringify(PROP_REKL[w.id]));
      // f10.js ma r5 jako „Rozwiązane”, ale w D reklamacji bez decyzji nie da się tak oznaczyć (§7 pkt 5).
      if (w.id === "r5") w.stan = "do_odpowiedzi";
    }
    // Sprawy z przypomnieniem na później (decyzja użytkownika 2026-12-14): po jednej w Wiadomościach i Reklamacjach.
    watki.push({
      id: "w9", zakladka: "wiadomosci", zrodlo: "messaging", login: "lena_m", temat: "Rozmiar 31 przed świętami", powod: "Pytanie o produkt", powodKod: null,
      ofertaId: "17845544870", zamowienieId: null, stan: "przypomnienie", allegroStatus: "Otwarty",
      przypomnienie: { data: "2026-12-17", notatka: "Dostawa od producenta w czwartek. Sprawdzić rozmiar 31 i odpisać." },
      notatka: { tekst: "Dostawa od producenta w czwartek. Sprawdzić rozmiar 31 i odpisać.", kto: "Anna", kiedy: "2026-12-12T11:22" },
      ostatnia: { kiedy: "2026-12-12T11:20", od: "my" },
      wiadomosci: [
        { od: "kupujacy", kiedy: "2026-12-12T10:48", tekst: "Dzień dobry, czy będzie jeszcze rozmiar 31 przed świętami? Chciałabym kupić na prezent." },
        { od: "my", kiedy: "2026-12-12T11:20", tekst: "Dzień dobry, dostawę od producenta mamy w czwartek. Wtedy sprawdzimy rozmiar 31 i od razu napiszemy. Pozdrawiamy, Kama Obuwie", kto: "Anna" },
      ],
      propozycja: null,
    }, {
      id: "r7", zakladka: "reklamacje", zrodlo: "issues", login: "kuba_w", temat: "Puszcza szew w cholewce", powod: "Wada wykryta podczas użytkowania", powodKod: "DEFECT_DETECTED_DURING_USE",
      ofertaId: "17845530218", zamowienieId: "z8", stan: "przypomnienie", allegroStatus: "Zgłoszona",
      reklamacja: { zlozono: "2026-12-11", termin: "2026-12-25", oczekiwanie: "Naprawa", podstawa: "Rękojmia (niezgodność z umową)", darmowyZwrot: true, decyzja: null,
        odeslanie: { sposob: "Darmowy zwrot Allegro", kiedy: "2026-12-11T16:40" } },
      przypomnienie: { data: "2026-12-23", notatka: "Decyzja po otrzymaniu butów, termin 25.12." },
      ostatnia: { kiedy: "2026-12-11T16:40", od: "my" },
      wiadomosci: [
        { od: "kupujacy", kiedy: "2026-12-11T15:02", tekst: "W lewym bucie puszcza szew przy cholewce, po dwóch tygodniach. Proszę o naprawę." },
        { od: "my", kiedy: "2026-12-11T16:40", tekst: "Dzień dobry,\n\nbardzo przepraszamy za wadę butów. Prosimy o odesłanie butów darmową przesyłką Allegro: etykietę wygeneruje Pan w szczegółach reklamacji w Allegro. Po otrzymaniu butów sprawdzimy szew i przekażemy decyzję.\n\nPozdrawiamy\nKama Obuwie", kto: "Anna" },
      ],
      propozycja: null,
    });
    return watki;
  }
  function nowyStan() {
    const szablony = F.szablony();
    // Statystyka liczona od ostatniej zmiany wariantu (§7 pkt 10). f10.js ma tylko datę zmiany szablonu.
    szablony.forEach((sz) => sz.warianty.forEach((v) => { v.zmiana = sz.aktualizacja; }));
    return {
      watki: daneStartowe(), zakl: EKRAN_ZAKL[ekran] ?? "wiadomosci",
      filtr: { wiadomosci: "wtoku", dyskusje: "wtoku", reklamacje: "wtoku" }, sort: "zlozenie", szukaj: "",
      otwarty: {}, ed: {}, domk: {}, wyslane: new Set(), rozwin: new Set(), bladRozmowy: new Set(), ladowanie: false,
      okno: null, pop: null, wsk: { otwarty: false, stare: false }, menu: false, brakUpr: false, scena: {},
      ust: { szablony, edycja: null, zapisano: null, zasady: F.zasady(), edZas: null, zapisanaZas: null },
      notka: null, fokus: null,
    };
  }

  // Pole odpowiedzi jednego wątku. Propozycja tylko, gdy ostatnia wiadomość jest od kupującego.
  function ed(w) {
    if (!s.ed[w.id]) {
      const p = w.propozycja;
      const t = p && ["gotowa", "bez_szablonu"].includes(p.stan) && w.ostatnia.od === "kupujacy" ? p.tekst : "";
      s.ed[w.id] = {
        tekst: t, oryg: t, nr: 1, gen: false, prompt: "", wersje: [], wer: 0, polecenie: null, pliki: [], pytOdp: (p?.pytania ?? []).map(() => ""), pytBledy: false,
        wariant: null, wysylka: null, reczny: false, wstaw: null, koniec: false, bladPola: null, pisz: false,
      };
    }
    return s.ed[w.id];
  }
  // Stan propozycji tak, jak widzi go pole odpowiedzi.
  function stanProp(w) {
    const e = ed(w), p = w.propozycja;
    if (e.koniec || !p || e.reczny || w.ostatnia.od !== "kupujacy") return "reczny";
    if (e.gen) return "generowanie";
    if (p.stan === "wybor" && e.wariant) return "gotowa";
    return p.stan;
  }

  // ---------- Pomocnicze do treści ----------

  const typWatku = (w) => (w.zakladka === "wiadomosci" ? "Wiadomość" : w.zakladka === "reklamacje" ? "Reklamacja" : w.zrodlo === "issues" ? "Starsza dyskusja" : "Problem z zakupem");
  const STAN = { do_odpowiedzi: "Do odpowiedzi", przypomnienie: "Przypomnienie", rozwiazane: "Rozwiązane", nie_wymaga: "Nie wymaga odpowiedzi", zakonczone: "Zakończone" };
  const krotkaNazwa = (n) => n.split(" ").slice(0, 3).join(" ");

  // Zwracanie się (§7 pkt 3, spec §7): (1) forma z treści, (2) imię z zamówienia, (3) „Państwo”.
  // Przypadki 1 i 2 zawsze z ostrzeżeniem i źródłem.
  function forma(w) {
    const tresc = w.wiadomosci.filter((m) => m.od === "kupujacy").map((m) => m.tekst).join(" ");
    const zenska = tresc.match(/[\p{L}]*[aeiyu][łl](am|abym)(?![\p{L}])/iu);
    const meska = tresc.match(/[\p{L}]*[aeiyu][łl](em|bym)(?![\p{L}])/iu);
    if (zenska) return { forma: "Pani", skad: `z treści: „${zenska[0]}”`, ostrz: true };
    if (meska) return { forma: "Pan", skad: `z treści: „${meska[0]}”`, ostrz: true };
    const imie = zam(w)?.imie;
    if (imie && ZENSKIE.includes(imie)) return { forma: "Pani", skad: `z imienia w zamówieniu: ${imie} (właściciel konta)`, ostrz: true };
    if (imie && MESKIE.includes(imie)) return { forma: "Pan", skad: `z imienia w zamówieniu: ${imie} (właściciel konta)`, ostrz: true };
    return { forma: "Państwo", skad: imie ? `brak formy w treści, imię ${imie} niejednoznaczne` : "brak formy w treści i brak zamówienia", ostrz: false };
  }
  const uzytaForma = (t) => (/\bPani(ą|e)?\b/.test(t) ? "Pani" : /\bPan(a|u|em)?\b/.test(t) ? "Pan" : /\bPaństw(o|a|u|em)\b/.test(t) ? "Państwo" : null);
  const pustePola = (t) => [...new Set(t.match(/\{[a-z_]+\}/g) ?? [])];

  function znak(ikona, tekst, klasa = "", wlasna = false) {
    return `<span class="znak ${klasa}">${wlasna ? ic(ikona) : ik(ikona)}${tekst}</span>`;
  }
  function znakProp(w) {
    const p = w.propozycja;
    if (!p || !["do_odpowiedzi", "przypomnienie"].includes(w.stan) || w.ostatnia.od !== "kupujacy") return "";
    return {
      gotowa: znak("sparkles", "Propozycja", "niebieska"),
      bez_szablonu: znak("sparkles", "Propozycja bez szablonu", "niebieska"),
      pytania: znak("circle-help", "Pytania AI", "niebieska", true),
      wybor: znak("list-checks", "Wybierz wariant", "niebieska"),
      po_pytaniach: znak("sparkles", "Propozycja", "niebieska"),
      generowanie: znak("loader-circle", "AI przygotowuje"),
      blad: znak("circle-alert", "Błąd AI"),
      limit: znak("circle-alert", "Limit AI"),
    }[stanProp(w)] ?? "";
  }
  function terminRekl(w) {
    const r = w.reklamacja;
    if (!r) return "";
    if (r.decyzja) return znak("circle-check", `Uznana ${dm(r.decyzja.kiedy)}`, "dobrze");
    if (w.stan === "zakonczone") return "";
    const n = ileDni(r.termin);
    return pilna(w) ? znak("triangle-alert", `Termin ${dm(r.termin)}, ${zaIle(n)}`, "zle") : znak("clock", `Termin ${dm(r.termin)}, ${zaIle(n)}`);
  }
  function pasekTerminu(w) {
    const r = w.reklamacja;
    const proc = Math.max(0, Math.min(100, (F.dni(r.zlozono, F.DZIS) / 14) * 100));
    const kon = r.decyzja || w.stan === "zakonczone";
    return `<span class="termin-pasek ${kon ? "koniec" : pilna(w) ? "pilny" : ""}" aria-hidden="true"><span style="width:${kon ? 100 : proc}%"></span></span>`;
  }

  // ---------- Strona „Obsługa klienta” ----------

  function glowaStrony() {
    const zakladki = Object.keys(ZAKL).map((z) => {
      const n = s.brakUpr ? "–" : licznik(z);
      const p = z === "reklamacje" && !s.brakUpr && s.watki.some(pilna);
      return `<button type="button" class="tabs-trigger" role="tab" data-co="zakladka" data-z="${z}" data-f="zakl-${z}" data-state="${s.zakl === z ? "active" : "inactive"}" aria-selected="${s.zakl === z}">
        ${ZAKL[z]}<span class="licznik ${p ? "pilny" : ""}" aria-label="w toku: ${n}${p ? ", w tym pilna" : ""}">${p ? ik("triangle-alert", "icon-sm") : ""}${n}</span></button>`;
    }).join("");
    const pob = s.brakUpr ? "Nie pobieramy: brak uprawnień" : s.wsk.stare ? `<span class="zle">Ostatnie pobranie 9:15</span>` : "Pobrano o 10:15";
    return `<div class="gora"><h1 class="naglowek text-2xl font-medium">Obsługa klienta</h1>
      <div class="tabs-list" role="tablist" aria-label="Rodzaj spraw">${zakladki}</div>
      <p class="pobrano">${pob}<br>sprawdzamy co 15 min, 7:00–21:00</p></div>`;
  }

  function szkielet() {
    const wiersz = `<li class="szk-wiersz"><span class="skeleton" style="width:55%"></span><span class="skeleton" style="width:80%"></span><span class="skeleton" style="width:40%"></span></li>`;
    return `<div class="biurko" aria-busy="true"><aside class="kolejka" aria-label="Ładowanie listy">
        <div class="row"><span class="skeleton szk-filtr"></span><span class="skeleton szk-filtr"></span><span class="skeleton szk-filtr"></span></div>
        <span class="skeleton szk-pole"></span><ul class="lista-czysta sprawy">${wiersz.repeat(5)}</ul></aside>
      <div class="sprawa szk-sprawa" role="status"><span class="tylko-czytnik">Ładowanie spraw</span>
        <span class="skeleton" style="width:40%;height:1.25rem"></span><span class="skeleton" style="width:65%;height:0.875rem"></span>
        <span class="skeleton" style="width:70%;height:4rem;margin-top:1rem"></span><span class="skeleton" style="width:100%;height:11rem;margin-top:1rem"></span></div></div>`;
  }

  function stronaObslugi() {
    if (s.brakUpr) {
      return `${glowaStrony()}<div class="pusto">${ik("lock", "icon-xl text-muted")}
        <p class="text-lg font-medium">Połączenie z Allegro nie obejmuje wiadomości. Połącz konto ponownie.</p>
        <p class="text-sm text-muted">Bez tego nie pobierzemy wiadomości, dyskusji ani reklamacji. Lista i wskaźnik wrócą po pierwszym pobraniu.</p>
        <a href="#" class="btn btn-important" data-co="link" data-l="Połącz konto Allegro" data-f="polacz">${ik("external-link")}Połącz konto ponownie</a></div>`;
    }
    if (s.ladowanie) return `${glowaStrony()}${szkielet()}`;
    const z = s.zakl;
    const l = lista(z);
    const w = otwarty(z);
    if (w) s.otwarty[z] = w.id; // otwarta sprawa nie zmienia się, gdy kolejka się przesunie
    const nicTodo = s.filtr[z] === "wtoku" && !s.szukaj && l.length === 0 && !s.otwarty[z];
    if (nicTodo) {
      return `${glowaStrony()}<div class="pusto">${ik("circle-check", "icon-xl")}
        <p class="text-lg font-medium">Wszystko odpisane. Nowe wiadomości sprawdzamy co 15 minut (7:00–21:00).</p>
        <button type="button" class="btn btn-link" data-co="filtr" data-v="wszystkie" data-f="pusto-wszystkie">Wszystkie z 90 dni</button></div>`;
    }
    return `${glowaStrony()}<div class="biurko">${kolejka(z, l, w)}${w ? sprawa(w) : `<div class="sprawa pusto"><p class="text-muted">Wybierz sprawę z listy.</p></div>`}</div>
      ${stanM === "generowanie" ? `<p class="mockup-note" style="margin-top:1rem">Makieta: propozycja przyjdzie po 6 s. Jeśli zaczniesz pisać, nie nadpisze tekstu, tylko pokaże „Wstaw propozycję”.</p>` : ""}`;
  }

  function kolejka(z, l, otw) {
    const filtry = Object.keys(FILTRY).map((f) => `<button type="button" class="toggle toggle-sm" data-co="filtr" data-v="${f}" data-f="filtr-${f}" data-state="${s.filtr[z] === f && !s.szukaj ? "on" : "off"}" aria-pressed="${s.filtr[z] === f && !s.szukaj}">${FILTRY[f][0]}${f === "wtoku" ? ` (${licznik(z)})` : ""}</button>`).join("");
    const sort = z === "reklamacje" ? `<label class="tylko-czytnik" for="sort">Kolejność</label><select class="select" id="sort" data-co="sort" data-f="sort">
      <option value="zlozenie" ${s.sort === "zlozenie" ? "selected" : ""}>Data złożenia, od najnowszych</option>
      <option value="termin" ${s.sort === "termin" ? "selected" : ""}>Najbliższy termin</option></select>` : "";
    const wiersze = l.map((w) => wiersz(w, otw)).join("");
    const q = s.szukaj.trim();
    const pusto = q ? `Nic nie pasuje do „${txt(q)}”. Szukamy w loginach i numerach zamówień z 90 dni.` : "Nic tu nie ma.";
    const info = q ? "Szukasz we wszystkich z 90 dni" : z === "reklamacje" ? (s.sort === "termin" ? "Najbliższy termin na górze" : "Od daty złożenia, najnowsze") : s.filtr[z] === "wtoku" ? "Kolejka: od najdłużej czekającej" : "Od najnowszej, 90 dni";
    return `<aside class="kolejka" aria-label="Sprawy: ${ZAKL[z]}">
      <div class="toggle-group" role="group" aria-label="Filtr">${filtry}</div>
      <div class="row"><label class="tylko-czytnik" for="szukaj">Szukaj po loginie albo numerze zamówienia</label>
        <input class="input" id="szukaj" type="search" placeholder="Login albo nr zamówienia" data-co="szukaj" data-f="szukaj" value="${txt(s.szukaj)}"></div>
      ${sort}
      <p class="kolejka-info"><span>${info}</span><span>${l.length}</span></p>
      <ul class="lista-czysta sprawy">${wiersze || `<li class="pusto-lista">${pusto}</li>`}</ul></aside>`;
  }

  function wiersz(w, otw) {
    const z = zam(w), o = ofe(w);
    const meta = [z ? `zam. ${z.numer}` : "", o ? krotkaNazwa(o.nazwa) : ""].filter(Boolean).join(" · ");
    const znaki = [];
    if (czesciowa(w)) znaki.push(znak("circle-alert", "Uznanie niedokończone", "zle"));
    else if (bezOznaczenia(w)) znaki.push(znak("triangle-alert", s.wyslane.has(w.id) ? "Wysłano, bez oznaczenia" : "Bez oznaczenia", "zle"));
    if (w.stan === "przypomnienie" && w.przypomnienie) znaki.push(znak("bell", `Przypomnienie ${w.przypomnienie.data <= F.DZIS ? "dziś" : tydz(w.przypomnienie.data)}`, w.przypomnienie.data <= F.DZIS ? "niebieska" : ""));
    if (["rozwiazane", "nie_wymaga", "zakonczone"].includes(w.stan)) znaki.push(znak("check", STAN[w.stan]));
    if (bez24h(w)) znaki.push(znak("clock", `Odpowiedź do ${kiedy(w.termin24h)}`, ileDni(w.termin24h) <= 0 ? "zle" : ""));
    znaki.push(terminRekl(w));
    znaki.push(znakProp(w));
    if (w.otwartyPrzez) znaki.push(znak("user", `${w.otwartyPrzez} ma otwarty`));
    const czas = w.zakladka === "reklamacje" ? `złożona ${dm(w.reklamacja.zlozono)}` : kiedy(w.ostatnia.kiedy);
    return `<li><button type="button" class="sprawa-w ${odlozona(w) ? "odlozona" : ""}" data-co="otworz" data-id="${w.id}" data-f="w-${w.id}" aria-current="${otw?.id === w.id}">
      <span class="w-gora"><b>${txt(w.login)}</b><span class="w-czas">${czas}</span></span>
      <span class="w-temat">${txt(w.temat)}</span>
      ${meta ? `<span class="w-meta">${txt(meta)}</span>` : ""}
      <span class="w-znaki">${znaki.filter(Boolean).join("")}</span>
      ${w.reklamacja ? pasekTerminu(w) : ""}</button></li>`;
  }

  // ---------- Sprawa ----------

  function sprawa(w) {
    const z = zam(w);
    const meta = [w.powod.startsWith(typWatku(w)) ? null : typWatku(w), w.powod, `Allegro: ${w.allegroStatus}`, `u nas: ${STAN[w.stan]}`].filter(Boolean).map(txt).join(" · ");
    const lewa = s.bladRozmowy.has(w.id)
      ? `<div class="pasek-info zly" role="alert">${ik("cloud-off", "zle")}<div><p><b>Nie udało się pobrać rozmowy z Allegro.</b></p><p>Lista i dane obok są z naszej bazy. Odpowiedź napiszesz, gdy rozmowa się wczyta.</p></div>
          <button type="button" class="btn btn-sm" data-co="ponow-rozmowe" data-id="${w.id}" data-f="ponow-rozmowe">${ik("refresh-cw")}Spróbuj ponownie</button></div>`
      : `${w.reklamacja ? przebieg(w) : ""}${paskiWatku(w)}${rozmowa(w)}${dol(w)}`;
    return `<article class="sprawa" aria-label="Sprawa ${txt(w.login)}">
      <div class="s-glowa"><div class="grow"><h2>${txt(w.login)} <span class="text-muted">· ${txt(w.temat)}</span></h2>
        <p class="meta">${meta}${z ? ` · zamówienie ${z.numer}` : ""}</p></div>
        <div class="s-akcje">${akcjeGlowy(w)}${s.pop?.id === w.id ? popPrzypomnij(w) : ""}</div></div>
      <div class="s-tresc"><div class="s-lewa">${lewa}</div>
        <div class="s-prawa">${kontekst(w)}</div></div></article>`;
  }

  const POWOD_ROZW = "Dostępne po decyzji: uznaj reklamację tutaj albo odrzuć ją w Allegro.";
  function przyciskRozwiazane(w, f, klasa = "btn-outline") {
    if (bezDecyzji(w)) {
      return `<span class="z-powodem"><button type="button" class="btn btn-sm ${klasa}" disabled aria-describedby="${f}-powod" data-f="${f}">${ik("check")}Rozwiązane</button>
        <span class="powod" id="${f}-powod">${ik("lock", "icon-sm")}${POWOD_ROZW}</span></span>`;
    }
    return `<button type="button" class="btn btn-sm ${klasa}" data-co="${f === "dk-roz" ? "domknij-roz" : "rozwiazane"}" data-id="${w.id}" data-f="${f}">${ik("check")}Rozwiązane</button>`;
  }

  function akcjeGlowy(w) {
    if (w.stan === "zakonczone") return "";
    const prz = `<button type="button" class="btn btn-sm btn-outline" data-co="przypomnij" data-id="${w.id}" data-f="prz-${w.id}" aria-expanded="${s.pop?.id === w.id}">${ik("bell")}Przypomnij</button>`;
    if (w.zakladka === "wiadomosci") {
      return w.stan === "do_odpowiedzi" || w.stan === "przypomnienie"
        ? `<button type="button" class="btn btn-sm btn-outline" data-co="niewymaga" data-id="${w.id}" data-f="nw-${w.id}">${ik("check")}Nie wymaga odpowiedzi</button>${prz}` : prz;
    }
    // W reklamacji bez decyzji „Rozwiązane” jest przy „Co dalej” (nieaktywne z powodem), nie w nagłówku.
    const roz = w.stan !== "rozwiazane" && !bezDecyzji(w) ? przyciskRozwiazane(w, `roz-${w.id}`) : "";
    return `${roz}${prz}`;
  }

  function paskiWatku(w) {
    const p = [];
    if (w.otwartyPrzez) p.push(`<div class="pasek-info info">${ik("user")}<p><b>${w.otwartyPrzez} ma otwarty ten wątek.</b> Możesz odpowiadać, ale sprawdź, czy nie piszecie jednocześnie.</p></div>`);
    if (w.notatka) {
      const prz = w.stan === "przypomnienie" && w.przypomnienie ? `Przypomnienie ${w.przypomnienie.data <= F.DZIS ? "na dziś" : tydz(w.przypomnienie.data)}. ` : "";
      p.push(`<div class="notatka"><b>${prz}Notatka</b> <span class="text-muted">(${w.notatka.kto}, ${kiedy(w.notatka.kiedy)})</span>: ${txt(w.notatka.tekst)}</div>`);
    } else if (w.stan === "przypomnienie" && w.przypomnienie) {
      p.push(`<div class="notatka"><b>Przypomnienie ${w.przypomnienie.data <= F.DZIS ? "na dziś" : tydz(w.przypomnienie.data)}</b>${w.przypomnienie.notatka ? `: ${txt(w.przypomnienie.notatka)}` : ""}</div>`);
    }
    if (bez24h(w)) {
      const dzis = ileDni(w.termin24h) <= 0;
      p.push(`<div class="pasek-info ${dzis ? "zly" : "info"}">${ik("clock", dzis ? "zle" : "")}<p><b>Pierwsza odpowiedź do ${kiedy(w.termin24h)}.</b> Potem może włączyć się Allegro.</p></div>`);
    }
    // Reklamacja bez decyzji, która nie czeka na odpowiedź (przypomnienie później), a termin jest blisko.
    if (pilna(w) && w.stan !== "do_odpowiedzi" && !(w.przypomnienie && w.przypomnienie.data <= F.DZIS)) {
      p.push(`<div class="pasek-info zly">${ik("triangle-alert", "zle")}<div><p><b>Brak decyzji w Allegro, termin ${dm(w.reklamacja.termin)} (${zaIle(ileDni(w.reklamacja.termin))}).</b></p>
        <p>Przypomnienie jest ustawione na ${tydz(w.przypomnienie.data)}, czyli po terminie. Bez decyzji Allegro uzna reklamację automatycznie.</p></div></div>`);
    }
    if (w.stan === "zakonczone") {
      const k = w.wiadomosci.findLast((m) => m.od === "allegro");
      p.push(`<div class="pasek-info info">${ik("lock")}<p><b>Zakończona w Allegro${k ? ` ${dm(k.kiedy)}` : ""}.</b> Nowej wiadomości nie da się już wysłać.</p></div>`);
    }
    return p.join("");
  }

  function dymek(m) {
    const kto = m.od === "kupujacy" ? "Kupujący" : m.od === "allegro" ? "Allegro" : m.kto ?? "My";
    const zal = m.zalaczniki?.length ? `<span class="zalaczniki">${m.zalaczniki.map((a) => `<a href="#" class="zalacznik" data-co="link" data-l="${txt(a.nazwa)}"><span class="miniatura">${a.typ === "pdf" ? ic("file-text") : ik("image")}</span>${txt(a.nazwa)} <span class="text-muted">${a.rozmiar}</span></a>`).join("")}</span>` : "";
    return `<div class="dymek ${m.od} ${m.nowy ? "nowy" : ""}"><span class="dymek-kto">${kto} · ${kiedy(m.kiedy)}${m.nowy ? " · nowa" : ""}</span>${txt(m.tekst)}${zal}</div>`;
  }
  function rozmowa(w) {
    const m = w.wiadomosci;
    const ile = s.rozwin.has(w.id) ? m.length : Math.min(m.length, 2);
    const ukryte = m.length - ile;
    return `<div class="rozmowa" aria-label="Rozmowa">${ukryte ? `<button type="button" class="wczesniej" data-co="rozwin" data-id="${w.id}" data-f="rozwin-${w.id}">${ik("chevron-down")}Pokaż wcześniejsze (${ukryte})</button>` : ""}
      ${m.slice(m.length - ile).map(dymek).join("")}</div>`;
  }

  // ---------- Reklamacja: pasek przebiegu (z wariantu A) ----------

  function przebieg(w) {
    const r = w.reklamacja, e = ed(w);
    const n = ileDni(r.termin);
    const kw = r.decyzja?.kwota ?? w.zwrotWplaty?.kwota ?? zam(w).pozycje[0].cena;
    const zeZwrotem = r.decyzja && r.decyzja.rozwiazanie !== "Wymiana";
    const krok = (nazwa, stan, tresc, akcja = "") => `<li class="krok" data-stan="${stan}"><span class="krok-ikona">${ik({ ok: "circle-check", zle: "circle-alert", czeka: "clock", brak: "minus" }[stan], `icon-sm ${stan === "ok" ? "dobrze" : stan === "zle" ? "zle" : "text-muted"}`)}</span>
      <div><p class="text-xs text-muted">${nazwa}</p><p class="text-sm">${tresc}</p>${akcja}</div></li>`;
    const odesl = r.odeslanie ? krok("Odesłanie", "ok", `${txt(r.odeslanie.sposob)} · ${dm(r.odeslanie.kiedy)}`) : krok("Odesłanie", "brak", w.stan === "zakonczone" ? "–" : "jeszcze nie wybrane");
    let decyzja;
    if (r.decyzja) decyzja = krok("Decyzja", "ok", `Uznana: ${txt(r.decyzja.rozwiazanie)}${r.decyzja.kwota ? ` ${r.decyzja.kwota}` : ""} · ${dm(r.decyzja.kiedy)}`);
    else if (r.czesciowa) {
      decyzja = krok("Decyzja", "zle", `<b>Nie wysłana:</b> Allegro odrzuciło zapytanie ${dm(r.odeslanie.kiedy)}. Prośba o odesłanie przeszła.`,
        `<button type="button" class="btn btn-sm btn-important" data-co="dokoncz" data-id="${w.id}" data-f="dokoncz" ${e.wysylka ? "disabled" : ""}>${e.wysylka ? `${ik("loader-circle", "spin")}Wysyłanie…` : "Dokończ: wyślij uznanie z wymianą"}</button>
         <p class="text-xs text-muted">Przed wysłaniem sprawdzimy, czy decyzja jednak nie doszła.</p>`);
    } else if (r.odeslanie && r.odeslanie.sposob !== "Nie prosimy o odesłanie" && w.przypomnienie) {
      const dzis = w.przypomnienie.data <= F.DZIS;
      decyzja = krok("Decyzja", dzis ? "zle" : "czeka", `po otrzymaniu butów · przypomnienie ${dzis ? "<b>dziś</b>" : tydz(w.przypomnienie.data)}`);
    } else decyzja = krok("Decyzja", "brak", w.stan === "zakonczone" ? "–" : "brak");
    let zwrot;
    if (!r.decyzja) zwrot = krok("Zwrot wpłaty", "brak", "po uznaniu ze zwrotem");
    else if (!zeZwrotem) zwrot = krok("Zwrot wpłaty", "brak", "nie dotyczy");
    else if (w.stan === "zakonczone" || w.zwrocono) zwrot = krok("Zwrot wpłaty", "ok", `${kw} · ${w.zwrocono ? `zlecony ${kiedy(w.zwrocono)}` : "wykonany"}`);
    else if (w.zwrotWplaty?.mozliwy === false) {
      zwrot = krok("Zwrot wpłaty", "czeka", `<b>${kw}</b>: to zamówienie ma już zwrot wpłaty (${txt(zam(w).zwroty[0]?.numer ?? "")}). Kolejny zrób w Allegro.`,
        `<a href="#" class="btn btn-sm" data-co="link" data-l="Sales Center: zwrot wpłaty" data-f="sc">Zwrot w Sales Center${ik("external-link")}<span class="tylko-czytnik"> (nowa karta)</span></a>`);
    } else zwrot = krok("Zwrot wpłaty", "czeka", `<b>do zrobienia:</b> ${kw}`, `<button type="button" class="btn btn-sm btn-important" data-co="zwroc" data-id="${w.id}" data-f="zwroc">${ik("undo-2")}Zwróć wpłatę ${kw}</button>`);
    const term = r.decyzja || w.stan === "zakonczone"
      ? `<p class="termin text-sm text-muted">${ic("calendar", "icon-sm")}${r.decyzja ? `Decyzja wysłana ${dm(r.decyzja.kiedy)}, termin był do ${dm(r.termin)}` : `Termin decyzji był ${dm(r.termin)}`}</p>`
      : `<p class="termin text-sm ${pilna(w) ? "zle font-medium" : ""}">${pilna(w) ? ik("triangle-alert", "icon-sm") : ic("calendar", "icon-sm")}Decyzja do ${tydz(r.termin)}, ${zaIle(n)}. Bez decyzji Allegro uzna reklamację.</p>`;
    return `<section class="przebieg" aria-label="Przebieg reklamacji">
      <div class="przebieg-gora"><p class="text-sm"><b>Reklamacja</b> złożona ${dm(r.zlozono)} · oczekuje: ${txt(r.oczekiwanie)} · ${txt(r.podstawa)}</p>${term}</div>
      <ol class="kroki">${odesl}${decyzja}${zwrot}</ol></section>`;
  }

  // Dół lewej kolumny: odpowiedź albo „Co dalej”.
  function dol(w) {
    const d = s.domk[w.id];
    if (d?.gotowe) return gotowe(w, d);
    if (d?.wybor) return domknij(w);
    if (w.stan === "zakonczone") return "";
    const e = ed(w);
    if (w.stan === "nie_wymaga") {
      return `<div class="pasek-info ok">${ik("circle-check", "dobrze")}<p>Oznaczone: nie wymaga odpowiedzi${w.nieWymagaKiedy ? ` (${kiedy(w.nieWymagaKiedy)})` : ""}.</p>
        <button type="button" class="btn btn-sm" data-co="cofnij" data-id="${w.id}" data-f="cofnij">${ik("undo-2")}Cofnij</button></div>`;
    }
    if (w.stan === "rozwiazane" && !e.mimo) {
      return `<div class="pasek-info ok">${ik("circle-check", "dobrze")}<p>Odpowiedziane, sprawa rozwiązana.</p>
        <button type="button" class="btn btn-sm" data-co="mimo" data-id="${w.id}" data-f="mimo-${w.id}">${ik("pencil")}Napisz jeszcze raz</button></div>`;
    }
    if (bezOznaczenia(w) && !e.pisz) return domknij(w, { tytul: `Ostatnia odpowiedź: ${kiedy(w.ostatnia.kiedy)}. Sprawa nie ma oznaczenia, więc liczy się jako „Do odpowiedzi”.`, pisz: true });
    return odpowiedz(w);
  }

  function przyciskiWyslij(w, e, zablok, etykieta) {
    const blok = pustePola(e.tekst);
    const wys = e.wysylka === "wysylanie" ? `${ik("loader-circle", "spin")}Wysyłanie…` : null;
    const dis = zablok || e.gen || blok.length ? "disabled" : "";
    const powod = `<span class="powod" id="wyslij-powod" data-powod="${w.id}" ${blok.length ? "" : "hidden"}>${ik("lock", "icon-sm")}<span>Uzupełnij w tekście: ${blok.join(", ")}. Bez tego nie wyślemy.</span></span>`;
    const opis = blok.length ? 'aria-describedby="wyslij-powod"' : "";
    const r = w.reklamacja;
    if (r && !r.decyzja && !r.czesciowa && w.stan !== "zakonczone") {
      return `${powod}<button type="button" class="btn btn-sm" data-co="wyslij" data-id="${w.id}" data-f="wyslij" data-wyslij="${w.id}" ${dis} ${opis}>${wys ?? `${ik("send")}${r.odeslanie ? "Wyślij" : "Wyślij tylko wiadomość"}`}</button>
        <button type="button" class="btn btn-important" data-co="uznaj" data-id="${w.id}" data-f="uznaj">${ik("check")}Uznaj reklamację…</button>`;
    }
    return `${powod}<button type="button" class="btn btn-important" data-co="wyslij" data-id="${w.id}" data-f="wyslij" data-wyslij="${w.id}" ${dis} ${opis}>${wys ?? `${ik("send")}${etykieta}`}</button>`;
  }

  // Wspólny pasek AI z F0 (spec F0 §4): teksty dosłowne, wygląd jak aiBar w makiecie D F1. Trzymak h: pole odpowiedzi albo okno uznania.
  function wersjaAi(h) {
    if (!h.wersje.length && h.oryg) { h.wersje = [{ t: h.oryg, pol: null, wariant: h.wariant ?? null }]; h.wer = 0; }
    return h.wersje[h.wer];
  }
  function pasekAi(h, stan, gdzie, zablok = false) {
    const d = `data-gdzie="${gdzie}" data-f="ai-`;
    if (stan === "generowanie") return `<p class="generuje" role="status">${ik("loader-circle", "spin")}${h.polecenie ? `Poprawiam według polecenia: „${txt(h.polecenie)}”.` : "Przygotowuję propozycję. Możesz w tym czasie zająć się czymś innym."}</p>`;
    if (stan === "blad") return `<div class="pasek-info zly" role="alert">${ik("circle-alert", "zle")}<p>Nie udało się wygenerować propozycji. Spróbuj ponownie.</p><button type="button" class="btn btn-sm" data-co="ai-gen" ${d}gen-${gdzie}">${ik("refresh-cw")}Spróbuj ponownie</button></div>`;
    if (stan === "limit") return `<div class="pasek-info info" role="status">${ik("clock")}<p>Miesięczny budżet AI jest wykorzystany. Odnowi się 1 stycznia, możesz wpisać treść ręcznie.</p></div>`;
    const v = wersjaAi(h), ile = h.wersje.length, off = zablok ? "disabled" : "";
    const przel = ile > 1 ? `<span class="wersje"><button type="button" class="btn btn-sm btn-ghost" data-co="ai-wersja" data-k="-1" ${d}wstecz-${gdzie}" aria-label="Poprzednia wersja" ${h.wer === 0 || zablok ? "disabled" : ""}>‹</button><span aria-live="polite" ${v?.pol ? `title="Poprawka: ${txt(v.pol)}"` : ""}>Wersja ${h.wer + 1} z ${ile}</span><button type="button" class="btn btn-sm btn-ghost" data-co="ai-wersja" data-k="1" ${d}dalej-${gdzie}" aria-label="Następna wersja" ${h.wer === ile - 1 || zablok ? "disabled" : ""}>›</button></span>` : "";
    return `<div class="popraw"><input class="input" data-co="ai-prompt" ${d}prompt-${gdzie}" maxlength="500" placeholder="Co poprawić?" aria-label="Co poprawić w propozycji" value="${txt(h.prompt)}" ${off}>
      <button type="button" class="btn btn-sm" data-co="ai-popraw" ${d}popraw-${gdzie}" ${off}>${ik("wand-sparkles")}Popraw</button>
      <button type="button" class="btn btn-sm btn-ghost" data-co="ai-gen" ${d}gen-${gdzie}" ${off}>${ik("refresh-cw")}Generuj ponownie</button>${przel}</div>`;
  }

  function odpowiedz(w) {
    const e = ed(w), p = w.propozycja, st = stanProp(w);
    let glowa = "";
    if (st === "pytania") {
      const pyt = p.pytania.map((q, i) => {
        const zle = e.pytBledy && !e.pytOdp[i].trim();
        return `<div class="field"><label class="label" for="pyt-${i}">${txt(q.pytanie)}</label>
          <input class="input" id="pyt-${i}" data-co="pyt" data-i="${i}" data-f="pyt-${i}" placeholder="np. ${txt(q.przyklad)}" value="${txt(e.pytOdp[i])}" ${zle ? 'aria-invalid="true" aria-describedby="pyt-blad"' : ""}></div>`;
      }).join("");
      return `<div class="odpowiedz"><div class="pytania" role="group" aria-labelledby="pyt-tytul">
        <p class="prop-glowa"><span class="ai">${ic("circle-help")}<span id="pyt-tytul">AI potrzebuje odpowiedzi, zanim przygotuje tekst</span></span></p>
        <p class="text-sm text-muted">Powód: ${txt(p.uzasadnienie)}.</p>${pyt}
        ${e.pytBledy ? `<p class="field-error" id="pyt-blad" role="alert">Odpowiedz na każde pytanie. Jeśli nie wiesz, wpisz „nie wiem”.</p>` : ""}
        <div class="row"><button type="button" class="btn btn-sm btn-important" data-co="przygotuj" data-id="${w.id}" data-f="przygotuj">${ik("sparkles")}Przygotuj odpowiedź</button>
          <button type="button" class="btn btn-sm btn-ghost" data-co="reczny" data-id="${w.id}" data-f="reczny">${ik("pencil")}Napisz bez AI</button></div></div></div>`;
    }
    if (st === "wybor") {
      // Same nazwy wariantów: AI generuje tekst dopiero po wyborze (§7 pkt 2, K20).
      const war = p.warianty.map((v) => `<label class="wariant"><input type="radio" name="wariant-${w.id}" value="${v.id}" data-co="wariant" data-id="${w.id}" data-f="war-${v.id}">
        <span><b class="font-medium">${v.id}: ${txt(v.nazwa)}</b></span></label>`).join("");
      return `<div class="odpowiedz"><p class="prop-glowa"><span class="ai">${ik("sparkles")}Propozycja AI</span><span>Szablon ${p.szablon}: ${txt(szablon(p.szablon).nazwa)}</span></p>
        <p class="skad czlowiek">${ik("list-checks")}<span><b>Wybierz wariant:</b> ${txt(p.uzasadnienie.replace(/\. Wybierz wariant$/, ""))}. Tekst przygotujemy po wyborze.</span></p>
        <fieldset class="warianty" style="border:0;margin:0;padding:0"><legend class="tylko-czytnik">Wariant odpowiedzi</legend>${war}</fieldset>
        <div class="row"><button type="button" class="btn btn-sm btn-ghost" data-co="reczny" data-id="${w.id}" data-f="reczny">${ik("pencil")}Napisz bez AI</button></div></div>`;
    }
    if (st === "gotowa" || st === "bez_szablonu" || st === "po_pytaniach") {
      const wid = p.stan === "wybor" ? e.wariant : p.wariant;
      const war = p.szablon ? szablon(p.szablon).warianty.find((v) => v.id === wid) : null;
      const skad = p.stan === "wybor" ? `<p class="skad czlowiek">${ik("user")}<span><b>Wybrany przez Ciebie: ${wid}.</b> <button type="button" class="btn-link text-sm" data-co="zmienwariant" data-id="${w.id}" data-f="zmienwar">Zmień wariant</button></span></p>`
        : st === "po_pytaniach" ? `<p class="skad">${ic("circle-help")}<span><b>Z Twoich odpowiedzi.</b> <button type="button" class="btn-link text-sm" data-co="zmienodp" data-id="${w.id}" data-f="zmienodp">Zmień odpowiedzi</button></span></p>`
        : `<p class="skad">${ik(st === "bez_szablonu" ? "info" : "check")}<span>${txt(p.uzasadnienie)}${w.zakladka === "reklamacje" ? ". Decyzję i jej wiadomość przygotujesz w „Uznaj reklamację”." : ""}</span></p>`;
      glowa = `<p class="prop-glowa"><span class="ai">${ik("sparkles")}Propozycja AI</span>
        ${p.szablon ? `<span>Szablon ${p.szablon}: ${txt(szablon(p.szablon).nazwa)}</span><span class="sep">›</span><span>Wariant ${wid}${war ? `: ${txt(war.nazwa)}` : ""}</span>` : `<span class="badge badge-outline">Bez szablonu</span>`}</p>${skad}
        ${st === "po_pytaniach" ? `<div class="odp-zwiniete"><dl>${p.pytania.map((q, i) => `<dt>${txt(q.pytanie)}</dt><dd>${txt(e.pytOdp[i])}</dd>`).join("")}</dl></div>` : ""}`;
    } else if (st === "generowanie") {
      glowa = pasekAi(e, "generowanie", w.id);
    } else if (st === "blad" || st === "limit") {
      glowa = pasekAi(e, st, w.id);
    } else if (e.koniec) {
      glowa = `<p class="prop-glowa"><span class="ai">${ik("send")}Prośba o zakończenie dyskusji</span></p>
        <p class="skad">${ik("info")}<span>Kupujący dostanie prośbę o zakończenie (typ <span class="mono">END_REQUEST</span>). Treść możesz zmienić. <button type="button" class="btn-link text-sm" data-co="anulujkoniec" data-id="${w.id}" data-f="anulujkoniec">Zwykła odpowiedź</button></span></p>`;
    } else if (w.propozycja && e.reczny && w.ostatnia.od === "kupujacy") {
      glowa = `<p class="prop-glowa"><span>Piszesz bez propozycji AI.</span> <button type="button" class="btn-link text-sm" data-co="wrocprop" data-id="${w.id}" data-f="wrocprop">Wróć do propozycji</button></p>`;
    }
    if (w.wiadomosci.some((m) => m.nowy) && p && st !== "reczny") {
      glowa += `<div class="pasek-info info">${ik("info")}<p>Propozycja powstała przed nową wiadomością kupującego.</p><button type="button" class="btn btn-sm" data-co="generuj" data-id="${w.id}" data-f="gen2">${ik("refresh-cw")}Generuj ponownie</button></div>`;
    }
    if (e.wstaw) glowa += `<div class="pasek-info info">${ik("sparkles", "niebieska")}<p>Propozycja AI jest gotowa. Wstawienie zastąpi Twój tekst.</p><button type="button" class="btn btn-sm" data-co="wstaw" data-id="${w.id}" data-f="wstaw">Wstaw propozycję</button></div>`;

    const maAI = w.propozycja && !e.koniec && ["gotowa", "bez_szablonu", "po_pytaniach"].includes(st);
    const wys = e.wysylka;
    const nowa = wys === "nowa" ? `<div class="pasek-info zly" role="alert">${ik("triangle-alert", "zle")}<div><p><b>Od otwarcia wątku pojawiła się nowa wiadomość:</b></p><p>„${txt(NOWA_W_MIEDZYCZASIE.tekst)}” <span class="text-muted">(${kiedy(NOWA_W_MIEDZYCZASIE.kiedy)})</span></p>
      <div class="row" style="margin-top:0.5rem"><button type="button" class="btn btn-sm" data-co="wroc" data-id="${w.id}" data-f="wroc">${ik("undo-2")}Wróć</button><button type="button" class="btn btn-sm btn-destructive" data-co="wyslijmimo" data-id="${w.id}" data-f="wyslijmimo">${ik("send")}Wyślij mimo to</button></div></div></div>` : "";
    const blad = wys === "blad" ? `<div class="pasek-info zly" role="alert">${ik("circle-alert", "zle")}<div><p><b>Nie udało się wysłać.</b> Allegro nie odpowiedziało. Tekst i załączniki zostały.</p><p class="text-muted">Przed ponowieniem sprawdzimy, czy wiadomość jednak nie doszła.</p></div>
      <button type="button" class="btn btn-sm" data-co="wyslij" data-id="${w.id}" data-f="ponow">${ik("refresh-cw")}Spróbuj ponownie</button></div>` : "";
    const pliki = e.pliki.length ? `<div class="zalaczniki">${e.pliki.map((f, i) => `<span class="zalacznik"><span class="miniatura">${ic("file-text")}</span>${txt(f.nazwa)} <span class="text-muted">${f.rozmiar}</span><button type="button" data-co="usunplik" data-id="${w.id}" data-i="${i}" aria-label="Usuń ${txt(f.nazwa)}">${ik("x", "icon-sm")}</button></span>`).join("")}</div>` : "";
    const zablok = wys === "wysylanie" || wys === "nowa";
    if (maAI) glowa += pasekAi(e, "propozycja", w.id, zablok);
    const koniecBtn = w.zrodlo === "issues" && w.zakladka === "dyskusje" && !e.koniec ? `<button type="button" class="btn btn-sm btn-ghost" data-co="koniec" data-id="${w.id}" data-f="koniec">${ik("circle-stop")}Poproś o zakończenie</button>` : "";
    return `<div class="odpowiedz">${glowa}
      <label class="label tylko-czytnik" for="tekst-${w.id}">Odpowiedź do ${txt(w.login)}</label>
      <textarea class="textarea" id="tekst-${w.id}" data-co="tekst" data-id="${w.id}" data-f="tekst" maxlength="2000" ${zablok || e.gen ? "readonly" : ""} ${e.bladPola ? 'aria-invalid="true" aria-describedby="tekst-blad"' : ""} placeholder="${st === "generowanie" ? "Możesz pisać, propozycja nie nadpisze tekstu" : "Napisz odpowiedź"}">${txt(e.tekst)}</textarea>
      ${e.bladPola ? `<p class="field-error" id="tekst-blad" role="alert">${e.bladPola}</p>` : ""}
      ${pliki}${nowa}${blad}
      <div class="pod-polem">
        ${koniecBtn}
        <button type="button" class="btn btn-sm btn-ghost" data-co="plik" data-id="${w.id}" data-f="plik">${ic("paperclip")}Dodaj plik</button>
        <span class="grow"></span><span class="znaki-licz" data-licz="${w.id}">${e.tekst.length} / 2000</span></div>
      <div class="wyslij-wiersz">${przyciskiWyslij(w, e, zablok, e.koniec ? "Wyślij prośbę o zakończenie" : "Wyślij")}</div>
      ${w.reklamacja && !w.reklamacja.decyzja ? `<p class="text-xs text-muted">Odrzucić reklamację można tylko w Allegro.</p>` : ""}</div>`;
  }

  function nastepnaHtml(w) {
    const nast = todo(w.zakladka).find((x) => x.id !== w.id);
    if (nast) return `<button type="button" class="btn btn-important" data-co="otworz" data-id="${nast.id}" data-f="nastepna">Następna: ${txt(nast.login)} · ${txt(nast.temat)}${ik("arrow-right")}</button>`;
    const inne = Object.keys(ZAKL).filter((z) => z !== w.zakladka && licznik(z)).map((z) => `<button type="button" class="btn btn-sm" data-co="zakladka" data-z="${z}" data-f="idz-${z}">${ZAKL[z]} (${licznik(z)})</button>`).join("");
    return `<span class="text-sm">To była ostatnia sprawa w „W toku” w ${ZAKL_MIEJSC[w.zakladka]}.</span>${inne}`;
  }
  function gotowe(w, d) {
    const prz = w.zakladka === "wiadomosci" && w.stan === "rozwiazane" ? `<button type="button" class="btn btn-sm btn-ghost" data-co="przypomnij" data-id="${w.id}" data-f="prz2">${ik("bell")}Przypomnij mimo to</button>` : "";
    const cof = d.cofnij ? `<button type="button" class="btn btn-sm" data-co="cofnij" data-id="${w.id}" data-f="cofnij">${ik("undo-2")}Cofnij</button>` : "";
    return `<div class="gotowe ${d.ostrz ? "ostrz" : ""}" role="status">${ik(d.ostrz ? "triangle-alert" : "circle-check", `${d.ostrz ? "zle" : "dobrze"} icon-lg`)}<p>${d.gotowe}</p>${cof}${prz}${nastepnaHtml(w)}</div>`;
  }

  // Przypomnienie: notatka, dwa szybkie terminy i kalendarz, cały w swoim okienku (§7 Wiadomości: poprawka kalendarza).
  // Przypomnienie po terminie decyzji jest dozwolone, tylko z ostrzeżeniem (decyzja użytkownika 2026-12-14).
  const poTerminie = (w, data) => Boolean(data && w.reklamacja && !w.reklamacja.decyzja && data > w.reklamacja.termin);
  function kalendarz(w, pref, d) {
    const mies = d.mies ?? `${F.DZIS.slice(0, 7)}-01`;
    const x = dt(mies);
    const rok = x.getFullYear(), m = x.getMonth();
    const pierwszy = (new Date(rok, m, 1).getDay() + 6) % 7;
    const ile = new Date(rok, m + 1, 0).getDate();
    const pola = [];
    for (let i = 0; i < pierwszy; i++) pola.push(`<span></span>`);
    for (let n = 1; n <= ile; n++) {
      const iso = `${rok}-${dwa(m + 1)}-${dwa(n)}`;
      const dzien = new Date(rok, m, n);
      const nie = iso < JUTRO;
      const wyb = d.dataV === iso;
      pola.push(`<button type="button" class="kal-dzien ${iso === F.DZIS ? "dzis" : ""}" data-co="kal-dzien" data-id="${w.id}" data-p="${pref}" data-d="${iso}" data-f="${pref}-d-${iso}" ${nie ? "disabled" : ""} aria-pressed="${wyb}" aria-label="${n} ${MIES_D[m]} ${rok}, ${DNI_PELNE[dzien.getDay()]}">${n}</button>`);
    }
    const poprzedni = isoDnia(new Date(rok, m - 1, 1));
    const nastepny = isoDnia(new Date(rok, m + 1, 1));
    const moznaWstecz = poprzedni.slice(0, 7) >= F.DZIS.slice(0, 7);
    return `<div class="kalendarz" role="group" aria-label="Wybierz dzień przypomnienia">
      <div class="kal-gora"><button type="button" class="btn btn-ghost btn-icon btn-sm" data-co="kal-mies" data-id="${w.id}" data-p="${pref}" data-m="${poprzedni}" data-f="${pref}-kal-wstecz" aria-label="Poprzedni miesiąc" ${moznaWstecz ? "" : "disabled"}>${ik("chevron-left")}</button>
        <span class="font-medium text-sm" aria-live="polite">${MIES[m]} ${rok}</span>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" data-co="kal-mies" data-id="${w.id}" data-p="${pref}" data-m="${nastepny}" data-f="${pref}-kal-dalej" aria-label="Następny miesiąc">${ik("chevron-right")}</button></div>
      <div class="kal-siatka">${["pn", "wt", "śr", "cz", "pt", "sb", "nd"].map((t) => `<span class="kal-tyg" aria-hidden="true">${t}</span>`).join("")}${pola.join("")}</div>
      ${poTerminie(w, d.dataV) ? `<div class="pasek-info zly" role="status">${ik("triangle-alert", "zle")}<p><b>To po terminie decyzji ${tydz(w.reklamacja.termin)}.</b> Po terminie Allegro uzna reklamację automatycznie.</p></div>` : ""}
      <div class="kal-dol"><span class="text-xs text-muted">${d.dataV ? `Wróci ${tydz(d.dataV)} o 7:00.` : "Wybierz dzień."}</span>
        <button type="button" class="btn btn-sm btn-important" data-co="ustaw-date" data-id="${w.id}" data-p="${pref}" data-f="${pref}-data-ok" ${d.dataV ? "" : "disabled"}>${ik("bell")}${d.dataV ? `Przypomnij ${tydz(d.dataV)}` : "Przypomnij"}</button></div></div>`;
  }
  function terminy(w, pref) {
    const d = (pref === "dk" ? s.domk[w.id] : s.pop) ?? {};
    return `<div class="field"><label class="label" for="${pref}-notatka">Notatka do wątku <span class="text-muted font-medium">(opcjonalnie, widać ją w wątku i na liście)</span></label>
      <textarea class="textarea" id="${pref}-notatka" data-co="notatka" data-id="${w.id}" data-p="${pref}" data-f="${pref}-notatka" maxlength="500" placeholder="np. czekamy na odpowiedź DPD">${txt(d.notatka ?? w.notatka?.tekst ?? "")}</textarea></div>
      <div class="row terminy">${pref === "dk" ? `${przyciskRozwiazane(w, "dk-roz", "btn-important")}<span class="text-sm text-muted">albo przypomnij:</span>` : ""}
        <button type="button" class="btn btn-sm" data-co="ustaw" data-id="${w.id}" data-p="${pref}" data-d="${JUTRO}" data-f="${pref}-jutro">${ik("bell")}Jutro, ${tydz(JUTRO)}</button>
        <button type="button" class="btn btn-sm" data-co="ustaw" data-id="${w.id}" data-p="${pref}" data-d="${ZA_DWA}" data-f="${pref}-dwa">Za 2 dni robocze, ${tydz(ZA_DWA)}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-co="inna-data" data-id="${w.id}" data-p="${pref}" data-f="${pref}-inna" aria-expanded="${Boolean(d.data)}">${ic("calendar")}Inna data</button></div>
      ${d.data ? kalendarz(w, pref, d) : ""}`;
  }
  function domknij(w, opcje = {}) {
    const d = (s.domk[w.id] ??= {});
    const tytul = opcje.tytul ?? `${d.tytul ?? `Wysłano o ${godz(WYSLANO)}.`} Co dalej z tą sprawą?`;
    return `<div class="domknij" role="group" aria-labelledby="dk-tytul"><h3 id="dk-tytul">${ik(opcje.pisz ? "info" : "circle-check", opcje.pisz ? "text-muted" : "dobrze")} ${txt(tytul)}</h3>
      ${opcje.pisz ? "" : `<p class="text-sm text-muted">Bez wyboru sprawa zostaje „Do odpowiedzi” i wróci w kolejce.</p>`}
      ${d.zwrotTu && w.reklamacja?.decyzja && !w.zwrocono && w.zwrotWplaty?.mozliwy !== false && w.reklamacja.decyzja.rozwiazanie !== "Wymiana" ? `<p class="text-sm uwaga-tekst">${ik("triangle-alert", "icon-sm zle")} Pieniądze jeszcze nie wyszły. <button type="button" class="btn btn-sm btn-important" data-co="zwroc" data-id="${w.id}" data-f="zwroc2">${ik("undo-2")}Zwróć wpłatę ${w.reklamacja.decyzja.kwota ?? zam(w).pozycje[0].cena}</button></p>` : ""}
      ${terminy(w, "dk")}
      ${opcje.pisz ? `<div class="row"><button type="button" class="btn btn-sm btn-ghost" data-co="pisz" data-id="${w.id}" data-f="pisz">${ik("pencil")}Napisz kolejną wiadomość</button></div>` : ""}</div>`;
  }
  function popPrzypomnij(w) {
    return `<div class="popover przyp" role="dialog" aria-label="Przypomnij o tej sprawie">
      <p class="font-medium">Przypomnij o tej sprawie</p><p class="text-sm text-muted">Do tego dnia zostaje na dole „W toku”, wyszarzona. Wróci na górę kolejki o 7:00.</p>${terminy(w, "pp")}</div>`;
  }

  // ---------- Prawa kolumna ----------

  const polePisania = (w) => {
    const e = ed(w);
    return !e.koniec && !s.domk[w.id] && w.stan !== "zakonczone" && !s.bladRozmowy.has(w.id) && !(bezOznaczenia(w) && !e.pisz)
      && (["do_odpowiedzi", "przypomnienie"].includes(w.stan) || e.mimo);
  };
  function kontrolaWiersze(w) {
    const e = ed(w), p = w.propozycja, st = stanProp(w);
    const wybor = st === "wybor";
    const zWart = p?.wartosci && ["gotowa", "bez_szablonu", "po_pytaniach", "wybor"].includes(st);
    const rows = !zWart ? [] : Object.entries(p.wartosci).filter(([k]) => POLE[k]).map(([k, v]) => {
      const uzyte = wybor || e.oryg.includes(v);
      const jest = e.tekst.includes(v);
      const stan = wybor ? `<span class="k-stan text-muted">po wyborze wariantu</span>` : !uzyte ? `<span class="k-stan text-muted">nie w tym wariancie</span>`
        : jest ? `<span class="k-stan dobrze">${ik("check", "icon-sm")}w tekście</span>` : `<span class="k-stan zle">${ik("triangle-alert", "icon-sm")}brak w tekście</span>`;
      const zrodlo = k === "termin_decyzji" ? ZRODLO_TERMINU : ZRODLA[w.id]?.[k] ?? "dane z aplikacji";
      return `<li class="k-wiersz ${!wybor && uzyte && !jest ? "brak" : ""} ${!wybor && !uzyte ? "nieuzyte" : ""}"><span><span class="k-nazwa">${POLE[k]}</span><br><span class="k-wart">${txt(v)}</span></span>${stan}
        <span class="k-zrodlo">${txt(zrodlo)}${!wybor && uzyte && !jest ? ". Usunięte przy edycji: tylko ostrzeżenie, wysyłka działa." : ""}</span></li>`;
    });
    if (!wybor && e.tekst) {
      const f = forma(w), u = uzytaForma(e.tekst);
      const zgodna = !u || u === f.forma;
      const stan = !u ? `<span class="k-stan text-muted">nie użyto</span>` : !zgodna ? `<span class="k-stan zle">${ik("triangle-alert", "icon-sm")}inna niż ${f.forma}</span>`
        : f.ostrz ? `<span class="k-stan zle">${ik("triangle-alert", "icon-sm")}sprawdź</span>` : `<span class="k-stan dobrze">${ik("check", "icon-sm")}forma domyślna</span>`;
      const opis = !u ? `Gdyby tekst się zwracał: ${f.forma} (${f.skad})` : f.ostrz ? `${f.skad}. Pisać może ktoś inny niż właściciel konta.` : f.skad;
      rows.push(`<li class="k-wiersz ${u && (!zgodna || f.ostrz) ? "brak" : ""}"><span><span class="k-nazwa">Zwracanie się</span><br><span class="k-wart">${f.forma}${u ? "" : " <span class=\"text-muted font-normal\">(tekst bez formy)</span>"}</span></span>${stan}
        <span class="k-zrodlo">${txt(opis)}</span>${f.uwaga ? `<span class="mockup-note k-uwaga">${txt(f.uwaga)}</span>` : ""}</li>`);
    }
    return rows.join("");
  }
  function kontekst(w) {
    const o = ofe(w), z = zam(w), p = w.propozycja;
    const czesci = [];
    const k = polePisania(w) ? kontrolaWiersze(w) : "";
    if (k) czesci.push(`<section aria-labelledby="ks"><h3 id="ks">Do sprawdzenia</h3><ul class="lista-czysta kontrola" data-kontrola="${w.id}">${k}</ul></section>`);
    if (o) {
      const zazn = [p?.wartosci?.rozmiar, p?.wartosci?.rozmiar_docelowy, ...(z?.pozycje ?? []).map((x) => x.rozmiar)].filter(Boolean);
      czesci.push(`<section aria-labelledby="ko"><h3 id="ko">Oferta</h3><div class="foto-oferta"><span class="foto">${F.foto(o.kolor)}</span>
        <div><p>${txt(o.nazwa)}</p><p class="text-muted">${o.cena}</p></div></div>
        <a href="#" class="link-zew" data-co="link" data-l="allegro.pl/oferta/${w.ofertaId}">allegro.pl/oferta/${w.ofertaId}${ik("external-link", "icon-sm")}<span class="tylko-czytnik"> (nowa karta)</span></a>
        <dl class="produkt"><dt>Marka</dt><dd>${txt(o.marka)}</dd><dt>Kod producenta</dt><dd class="mono">${txt(o.kodProducenta)}</dd><dt>SKU</dt><dd class="mono">${txt(o.sku)}</dd></dl>
        <ul class="lista-czysta rozmiary" aria-label="Rozmiary i stany">${Object.entries(o.rozmiary).map(([r, n]) => `<li class="${n ? "" : "zero"} ${zazn.includes(r) ? "ten" : ""}"><b>${r}</b>${n} szt.</li>`).join("")}</ul></section>`);
    }
    if (z) {
      const kw = p?.wartosci?.kwota_zwrotu;
      czesci.push(`<section aria-labelledby="kz"><h3 id="kz">Zamówienie ${z.numer} · ${dm(z.data)}</h3>
        <p class="link-wyl"><button type="button" class="btn-link text-sm" disabled aria-describedby="kz-opis">Otwórz zamówienie w panelu</button><span class="text-xs text-muted" id="kz-opis">Zadziała później, gdy panel dostanie stronę zamówienia.</span></p>
        <ul class="lista-czysta ctx-lista">${z.pozycje.map((x) => `<li>${txt(krotkaNazwa(x.nazwa))}, <b class="font-medium">${x.rozmiar}</b> · ${x.cena}<br><span class="text-muted">${txt(x.status)}</span></li>`).join("")}
        <li>${ik("package", "icon-sm")} ${z.wysylka ? `${txt(z.wysylka.przewoznik)}: ${txt(z.wysylka.status)}${z.wysylka.kiedy ? ` ${dm(z.wysylka.kiedy)}` : ""}<br><span class="mono text-xs">${z.wysylka.numer}</span>` : "bez wysyłki"}</li></ul>
        <p class="font-medium" style="margin-top:0.5rem">Zwroty wpłat w Allegro</p>
        ${z.zwroty.length ? `<ul class="lista-czysta ctx-lista">${z.zwroty.map((x) => `<li class="${kw && x.kwota === kw ? "ten" : ""}"><b class="font-medium">${x.kwota}</b> · ${dm(x.data)} · ${x.numer}<br><span class="text-muted">${txt(x.czego)}</span></li>`).join("")}</ul>` : `<p class="text-muted">brak zwrotów</p>`}</section>`);
    } else if (w.zakladka === "wiadomosci") {
      czesci.push(`<section><h3>Zamówienie</h3><p class="text-muted">Brak: kupujący pyta przed zakupem.</p></section>`);
    }
    return czesci.join("");
  }

  // ---------- Okno „Uznaj reklamację” (z C, zmiany z §7 pkt 2 i 4) ----------

  const ROZW = { zwrot: "Zwrot wpłaty", wymiana: "Wymiana", czesciowy: "Częściowy zwrot" };
  const male = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const sposobNazwa = (k) => F.ODESLANIE.find((o) => o.kod === k).etykieta;
  const sposobDomyslny = (w) => (w.reklamacja.darmowyZwrot ? "RETURN_ALLEGRO_FREE_RETURN" : "RETURN_REQUIRED_SELLER_LABEL");
  const szablonOkna = (w, o) => (o.szablonD ? "D" : "C");
  // „Jak zwrot w 30 dni” (szablon D): przycisk tylko, gdy od doręczenia minęło najwyżej 30 dni. Wybiera człowiek.
  // Dni od doręczenia do zgłoszenia reklamacji (szablon D: „wada zgłoszona do 30 dni”).
  const odDoreczenia = (w) => { const x = zam(w)?.wysylka; return x?.status === "doręczona" ? F.dni(x.kiedy.slice(0, 10), w.reklamacja.zlozono) : null; };
  const mozeD = (w, o) => !o.tylkoDecyzja && odDoreczenia(w) !== null && odDoreczenia(w) <= 30;

  function oknoUznaj() {
    const o = s.okno, w = watek(o.id), r = w.reklamacja, poz = zam(w).pozycje[0];
    const kw = o.rozw === "czesciowy" ? (zl(o.kwotaCz) ? naZl(zl(o.kwotaCz)) : "…") : poz.cena;
    const przyp = przedTerminem(r);
    const zaPozno = przyp <= F.DZIS;
    const roz = Object.entries(ROZW).map(([k, n]) => `<label class="opcja"><input type="radio" name="rozw" value="${k}" data-co="o-rozw" data-f="rozw-${k}" ${o.rozw === k ? "checked" : ""} ${o.bledy.rozw ? 'aria-describedby="rozw-blad"' : ""}><span>${n}${k === "zwrot" ? ` ${poz.cena}` : ""}</span></label>`).join("");
    const kwotaPole = o.rozw === "czesciowy" ? `<div class="kwota"><label class="label" for="kwota-cz">Kwota</label><input class="input" id="kwota-cz" inputmode="decimal" placeholder="np. 50,00" data-co="o-kwota" data-f="kwota-cz" value="${txt(o.kwotaCz)}" ${o.bledy.kwota ? 'aria-invalid="true" aria-describedby="kwota-blad"' : 'aria-describedby="kwota-opis"'}><span class="text-sm text-muted">zł</span></div>
      <p class="${o.bledy.kwota ? "field-error" : "field-description"}" id="${o.bledy.kwota ? "kwota-blad" : "kwota-opis"}" style="margin-left:1.5rem" ${o.bledy.kwota ? 'role="alert"' : ""}>${o.bledy.kwota ?? `Najwyżej wartość pozycji: ${poz.cena}.`}</p>` : "";
    const plik = o.sposob === "RETURN_REQUIRED_SELLER_LABEL" ? `<div class="row" style="margin-left:1.5rem">${o.plik ? `<span class="zalacznik"><span class="miniatura">${ic("file-text")}</span>${o.plik} <span class="text-muted">48 kB</span><button type="button" data-co="o-plik-usun" aria-label="Usuń ${o.plik}">${ik("x", "icon-sm")}</button></span>` : `<button type="button" class="btn btn-sm" data-co="o-plik" data-f="o-plik" ${o.bledy.plik ? 'aria-describedby="plik-blad"' : ""}>${ic("paperclip")}Dołącz etykietę (PDF, do 2 MB)</button>`}</div>
      ${o.bledy.plik ? `<p class="field-error" id="plik-blad" role="alert" style="margin-left:1.5rem">${o.bledy.plik}</p>` : ""}` : "";
    const sposoby = F.ODESLANIE.filter((x) => x.kod !== "RETURN_NOT_REQUIRED").map((x) => {
      const wyl = x.kod === "RETURN_ALLEGRO_FREE_RETURN" && !r.darmowyZwrot;
      const dom = x.kod === sposobDomyslny(w);
      return `<label class="opcja ${wyl ? "wylaczona" : ""}"><input type="radio" name="sposob" value="${x.kod}" data-co="o-sposob" data-f="sp-${x.kod}" ${o.sposob === x.kod ? "checked" : ""} ${wyl ? "disabled" : ""}><span>${x.etykieta}${dom ? " (domyślnie)" : ""}</span>
        <span class="opis">${wyl ? x.niedostepnyPowod : x.kod === "RETURN_REQUIRED_SELLER_LABEL" && !r.darmowyZwrot ? "Koszt odesłania reklamowanego towaru pokrywamy my (zasada „Reklamacja”). Etykietę tworzysz poza panelem i dołączasz plik." : x.opis}</span></label>${x.kod === "RETURN_REQUIRED_SELLER_LABEL" ? plik : ""}`;
    }).join("");
    const odsyl = `<label class="opcja"><input type="radio" name="odsyl" value="nie" data-co="o-odsyl" data-f="ods-nie" ${!o.odsyl ? "checked" : ""}><span>Nie prosimy o odesłanie (domyślnie)</span><span class="opis">Buty zostają u kupującego. Decyzja idzie od razu.</span></label>
      <label class="opcja"><input type="radio" name="odsyl" value="tak" data-co="o-odsyl" data-f="ods-tak" ${o.odsyl ? "checked" : ""}><span>Prosimy o odesłanie</span><span class="opis">Decyzja zawsze po otrzymaniu butów.</span></label>
      ${o.odsyl ? `<div class="podopcje" role="group" aria-label="Sposób odesłania">${sposoby}</div>` : ""}`;
    const kiedyD = o.odsyl && !o.tylkoDecyzja ? (zaPozno
      ? `<div class="pasek-info zly" role="status" style="margin-top:0.75rem">${ik("triangle-alert", "zle")}<div><p><b>Przypomnienie wypada dziś</b> (2 dni robocze przed terminem ${tydz(r.termin)}).</p><p>Buty mogą nie dotrzeć przed terminem, a brak decyzji w terminie oznacza uznanie reklamacji.</p></div></div>`
      : `<div class="pasek-info info" style="margin-top:0.75rem">${ic("calendar")}<p>Decyzję wyślesz po otrzymaniu butów. Przypomnienie ${tydz(przyp)} o 7:00, 2 dni robocze przed terminem ${dm(r.termin)}.</p></div>`) : "";
    const kroki = [];
    const kwTxt = o.rozw && o.rozw !== "wymiana" ? ` ${kw}` : "";
    const rozwTxt = o.rozw ? `${male(ROZW[o.rozw])}${kwTxt}` : "<span class=\"text-muted\">rozwiązanie do wyboru</span>";
    if (o.tylkoDecyzja) kroki.push(`<li><b>Decyzja:</b> uznanie, ${rozwTxt}, z wiadomością obok.</li>`);
    else if (!o.odsyl) kroki.push(`<li><b>„Nie prosimy o odesłanie”</b> z wiadomością obok.</li>`, `<li><b>Decyzja:</b> uznanie, ${rozwTxt}.</li>`);
    else kroki.push(`<li><b>Prośba o odesłanie:</b> ${male(sposobNazwa(o.sposob))}${o.sposob === "RETURN_REQUIRED_SELLER_LABEL" ? " z plikiem etykiety" : ""}, z wiadomością obok.</li>`, `<li class="text-muted">Decyzja: nie teraz. Przypomnienie ${zaPozno ? "dziś" : tydz(przyp)}, 7:00.</li>`);
    const przycisk = o.odsyl && !o.tylkoDecyzja ? "Wyślij prośbę o odesłanie" : "Uznaj reklamację";
    const sz = szablonOkna(w, o);
    let wiad;
    if (!o.rozw) wiad = `<div class="wiad-pusto" id="ok-tekst-pusto">${ik("sparkles", "niebieska")}<p>Wiadomość przygotujemy po wyborze rozwiązania${o.tylkoDecyzja ? "" : " i odesłania"}${mozeD(w, o) ? " albo po „Jak zwrot w 30 dni”" : ""}.</p></div>`;
    else if (o.gen) wiad = `<div class="wiad-pusto">${pasekAi(o, "generowanie", "okno")}</div>`;
    else {
      const puste = pustePola(o.tekst);
      const brakKw = o.rozw !== "wymiana" && kw !== "…" && !o.tekst.includes(kw);
      wiad = `${pasekAi(o, "propozycja", "okno", Boolean(o.wysylka))}<textarea class="textarea" id="ok-tekst" data-co="o-tekst" data-f="ok-tekst" maxlength="2000" ${o.bledy.tekst ? 'aria-invalid="true" aria-describedby="ok-tekst-blad"' : ""}>${txt(o.tekst)}</textarea>
        ${o.bledy.tekst ? `<p class="field-error" id="ok-tekst-blad" role="alert">${o.bledy.tekst}</p>` : ""}
        ${puste.length && !o.bledy.tekst ? `<p class="field-error" role="status">${ik("lock", "icon-sm")} Uzupełnij w tekście: ${puste.join(", ")}. Bez tego nie wyślemy.</p>` : ""}
        ${brakKw && !puste.length ? `<p class="ostrz-tekst" role="status">${ik("triangle-alert", "icon-sm")} W tekście nie ma kwoty ${kw}. Wysyłka działa, sprawdź tekst.</p>` : ""}`;
    }
    return `<div class="dialog-overlay" data-co="tlo-okna"><div class="dialog szeroki" role="dialog" aria-modal="true" aria-labelledby="ok-tytul">
      <div class="dialog-header"><h2 class="dialog-title" id="ok-tytul" tabindex="-1" data-f="ok-tytul">${o.tylkoDecyzja ? "Uznaj reklamację: decyzja" : "Uznaj reklamację"} · ${txt(w.login)}, ${txt(w.temat)}</h2>
        <p class="dialog-description">Kupujący oczekuje: ${txt(r.oczekiwanie)}. Termin decyzji ${tydz(r.termin)}${pilna(w) ? `, <span class="zle font-medium">${zaIle(ileDni(r.termin))}</span>` : ""}.</p></div>
      <div class="uznaj"><div>
        ${mozeD(w, o) ? `<div class="jak30"><button type="button" class="btn btn-sm ${o.szablonD ? "btn-important" : ""}" data-co="o-jak30" data-f="o-jak30" aria-pressed="${Boolean(o.szablonD)}">${ik("undo-2")}Jak zwrot w 30 dni</button>
          <p class="text-xs text-muted">Doręczono ${dm(zam(w).wysylka.kiedy)}, zgłoszono ${odDoreczenia(w)} dni później. Zaznaczy zwrot wpłaty i odesłanie, tekst z szablonu D (wada do 30 dni, buty nieużywane).</p></div>` : ""}
        <fieldset><legend>1. Rozwiązanie</legend>${roz}${kwotaPole}${o.bledy.rozw ? `<p class="field-error" id="rozw-blad" role="alert">${o.bledy.rozw}</p>` : ""}</fieldset>
        ${o.tylkoDecyzja ? `<p class="text-sm text-muted" style="margin-top:1rem">Odesłanie już wysłane: ${txt(r.odeslanie.sposob)}, ${kiedy(r.odeslanie.kiedy)}. Uznaj po otrzymaniu butów.</p>` : `<fieldset><legend>2. Odesłanie butów</legend>${odsyl}</fieldset>`}
      </div><div>
        <div class="field"><div class="row between"><label class="label" for="ok-tekst">Wiadomość do kupującego${o.rozw ? ` <span class="text-muted font-normal">· szablon ${sz}</span>` : ""}</label>
          ${o.rozw && !o.gen && o.nieaktualny ? `<button type="button" class="btn btn-sm btn-ghost" data-co="o-wstaw" data-f="o-wstaw">${ik("refresh-cw")}Przygotuj dla nowych wyborów</button>` : ""}</div>
          ${o.rozw && !o.gen && o.nieaktualny ? `<p class="text-xs text-muted">Zmieniłeś wybory po edycji tekstu. Tekst zostaje, dopóki nie przygotujesz nowego.</p>` : ""}
          ${wiad}</div>
        <div class="pojdzie"><b>Do Allegro pójdzie po kliknięciu:</b><ol>${kroki.join("")}</ol>
          ${o.rozw !== "wymiana" ? `<p class="text-muted" style="margin-top:0.25rem">Pieniądze nie wychodzą. Zwrot wpłaty zrobisz osobno: „Zwróć wpłatę” w wątku.</p>` : ""}</div>${kiedyD}
      </div></div>
      <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij" data-f="ok-anuluj">Anuluj</button>
        <button type="button" class="btn btn-important" data-co="o-wyslij" data-f="ok-wyslij" ${o.wysylka || o.gen || pustePola(o.tekst).length ? "disabled" : ""}>${o.wysylka ? `${ik("loader-circle", "spin")}Wysyłanie…` : `${ik("send")}${przycisk}`}</button></div></div></div>`;
  }
  function oknoZwrot() {
    const w = watek(s.okno.id), r = w.reklamacja, z = zam(w);
    const kw = r.decyzja.kwota ?? z.pozycje[0].cena;
    return `<div class="dialog-overlay" data-co="tlo-okna"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="zw-tytul" style="max-width:36rem">
      <div class="dialog-header"><h2 class="dialog-title" id="zw-tytul">Zwrot wpłaty</h2><p class="dialog-description">Istniejący formularz zwrotu, z wpisanym zamówieniem i kwotą.</p></div>
      <div class="zarys-pola"><span class="text-muted">Zamówienie</span><b class="font-medium">${z.numer} · ${txt(w.login)}</b>
        <span class="text-muted">Kwota</span><b class="font-medium">${kw}</b>
        <span class="text-muted">Powód</span><i></i><span class="text-muted">Pozycje</span><i></i></div>
      <p class="mockup-note">Zarys formularza z src/modules/returns. Pieniądze wychodzą dopiero po jego potwierdzeniu.</p>
      <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij" data-f="zw-anuluj">Anuluj</button>
        <button type="button" class="btn btn-important" data-co="zwroc-ok" data-f="zw-ok">Zwróć ${kw}</button></div></div></div>`;
  }

  function tekstUznania(w, o) {
    const poz = zam(w).pozycje[0];
    const f = forma(w).forma;
    if (szablonOkna(w, o) === "D") {
      const sp = {
        RETURN_ALLEGRO_FREE_RETURN: `w Allegro ${{ Pani: "wygeneruje Pani", Pan: "wygeneruje Pan", Państwo: "wygenerują Państwo" }[f]} darmową etykietę zwrotną`,
        RETURN_REQUIRED_SELLER_LABEL: "etykietę zwrotną dołączamy do tej wiadomości, przesyłka jest na nasz koszt",
        RETURN_REQUIRED_CUSTOM: `prosimy odesłać buty na adres: ${ADRES}`,
      }[o.sposob];
      return `Dzień dobry,\n\nprzepraszamy za uszkodzenie. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni: ${sp}. Po otrzymaniu butów zwrócimy całą kwotę ${poz.cena}.\n\nPozdrawiamy\nKama Obuwie`;
    }
    const gen = { Pani: "wygeneruje Pani", Pan: "wygeneruje Pan", Państwo: "wygenerują Państwo" }[f];
    const u = { Pani: "u Pani", Pan: "u Pana", Państwo: "u Państwa" }[f];
    const ods = {
      RETURN_ALLEGRO_FREE_RETURN: `Prosimy o odesłanie butów darmową przesyłką Allegro: etykietę ${gen} w szczegółach reklamacji w Allegro.`,
      RETURN_REQUIRED_SELLER_LABEL: "Prosimy o odesłanie butów z etykietą zwrotną, którą dołączamy do tej wiadomości. Przesyłka jest na nasz koszt.",
      RETURN_REQUIRED_CUSTOM: `Prosimy o odesłanie butów na adres: ${ADRES}.`,
    }[o.sposob];
    const kw = o.rozw === "czesciowy" ? (zl(o.kwotaCz) ? naZl(zl(o.kwotaCz)) : "{kwota_czesciowa}") : poz.cena;
    let srodek;
    if (o.tylkoDecyzja) srodek = `Otrzymaliśmy buty. Uznajemy reklamację i ${o.rozw === "wymiana" ? `wyślemy nową parę w rozmiarze ${poz.rozmiar}` : `zwrócimy ${o.rozw === "zwrot" ? "całą kwotę " : ""}${kw}`}.`;
    else if (o.rozw === "zwrot") srodek = o.odsyl ? `${ods} Po otrzymaniu butów uznamy reklamację i zwrócimy całą kwotę ${kw}.` : `Uznajemy reklamację i zwrócimy całą kwotę ${kw}. Butów nie trzeba odsyłać.`;
    else if (o.rozw === "wymiana") srodek = o.odsyl ? `${ods} Po otrzymaniu butów uznamy reklamację i wyślemy nową parę w rozmiarze ${poz.rozmiar}.` : `Uznajemy reklamację i wyślemy nową parę w rozmiarze ${poz.rozmiar}. Butów nie trzeba odsyłać.`;
    else srodek = o.odsyl ? `${ods} Po otrzymaniu butów uznamy reklamację i zwrócimy ${kw}.` : `Uznajemy reklamację i proponujemy częściowy zwrot ${kw}. Buty zostają ${u}.`;
    return `Dzień dobry,\n\nbardzo przepraszamy za wadę butów. ${srodek}\n\nPozdrawiamy\nKama Obuwie`;
  }
  function otworzUznaj(w, zmiany = {}) {
    const o = { typ: "uznaj", id: w.id, rozw: null, odsyl: false, sposob: null, kwotaCz: "", plik: null, tekst: "", oryg: "", gen: false, prompt: "", wersje: [], wer: 0, polecenie: null, edytowany: false, nieaktualny: false,
      bledy: {}, wysylka: false, tylkoDecyzja: Boolean(w.reklamacja.odeslanie), ...zmiany };
    if (o.rozw) o.tekst = o.oryg = tekstUznania(w, o);
    s.okno = o;
    s.fokus = "ok-tytul";
  }
  // Wiadomość powstaje dopiero po wyborach (§7 pkt 2). Tekst edytowany ręcznie nie jest nadpisywany.
  function przeliczUznaj(wymus = false) {
    const o = s.okno, w = watek(o.id);
    if (!o.rozw) return;
    if (o.edytowany && !wymus) { o.nieaktualny = true; return; }
    // Inne wybory to inna propozycja w F0 (osobny klucz), więc wersje liczą się od nowa.
    o.gen = true;
    o.wersje = []; o.wer = 0; o.polecenie = null;
    o.nieaktualny = false;
    o.edytowany = false;
    const t = setTimeout(() => {
      if (s.okno !== o) return;
      o.gen = false;
      o.tekst = o.oryg = tekstUznania(w, o);
      rysuj();
    }, 700);
    o.zegar = t;
  }

  // ---------- Róg panelu: menu, wskaźnik F9 (bez zmian), wskaźnik F10 ----------

  // Wskaźnik z wariantu B (plan-b.md): drugi kafel pod F9, liczba spraw i czerwone „!” z liczbą pilnych reklamacji,
  // podgląd do 6 pozycji jako odnośniki do spraw, bez przycisków akcji. Liczenie według zasad D (wskaznik()).
  function pozycjaPodgladu(w) {
    const rodzaj = { wiadomosci: "Wiadomość", dyskusje: "Dyskusja", reklamacje: "Reklamacja" }[w.zakladka];
    const [ikona, meta] = pilna(w) ? [ik("circle-alert", "zle"), `<span class="zle">termin decyzji ${tydz(w.reklamacja.termin)}, ${zaIle(ileDni(w.reklamacja.termin))}${w.stan === "przypomnienie" ? ", przypomnienie później" : ""}</span>`]
      : czesciowa(w) ? [ik("circle-alert", "zle"), `<span class="zle">uznanie niedokończone: Dokończ</span>`]
      : bez24h(w) ? [ik("clock", "ostrz"), `pierwsza odpowiedź do ${tydz(w.termin24h)}, ${godz(w.termin24h)}`]
      : w.stan === "przypomnienie" ? [ik("bell", "niebieska"), "przypomnienie na dziś"]
      : [ic("message-square", "text-muted"), `czeka od ${kiedy(w.ostatnia.kiedy)}`];
    return `<li><a href="#${ZAKL[w.zakladka].toLowerCase().replace("ś", "s")}" data-co="idz" data-id="${w.id}" data-f="p-${w.id}">${ikona}<span class="grow"><b>${rodzaj}: ${txt(w.temat)}</b><span class="podglad-meta">${txt(w.login)} · ${meta}</span></span></a></li>`;
  }
  function podglad(dane) {
    const poz = dane.podglad.map(pozycjaPodgladu).join("");
    return `<div class="popover podglad" role="dialog" aria-label="Obsługa klienta">
      <p class="podglad-tytul">Obsługa klienta${dane.liczba ? ` · czeka ${dane.liczba}` : ""}</p>
      ${s.wsk.stare ? `<p class="podglad-stary">${ik("cloud-off")}<span><b>Brak aktualnych danych z Allegro.</b> Ostatnie udane pobranie o 9:15. Liczby mogą być nieaktualne.</span></p>` : ""}
      ${poz ? `<ul class="lista-czysta">${poz}</ul>` : '<p class="podglad-brak text-sm text-muted">Nic nie czeka. Nowe sprawy sprawdzamy co 15 minut (7:00–21:00).</p>'}
      <button type="button" class="btn btn-ghost btn-sm" data-co="idz" data-f="p-wszystkie">Wszystkie${ik("arrow-right")}</button></div>`;
  }
  function rama() {
    const dane = s.brakUpr ? { liczba: 0, pilne: 0, podglad: [] } : wskaznik(s.watki);
    const stary = s.wsk.stare;
    const opis = [dane.liczba ? `czeka: ${dane.liczba}` : "nic nie czeka", dane.pilne ? `pilne reklamacje: ${dane.pilne}` : "", stary ? "brak aktualnych danych z Allegro" : ""].filter(Boolean).join(", ");
    const znaki = `${dane.liczba || stary ? `<span>${ic("message-square", dane.liczba ? "" : "text-muted")}${dane.liczba || ""}</span>` : ic("message-square", "text-muted")}${dane.pilne ? `<span class="zle">${ik("circle-alert")}${dane.pilne}</span>` : ""}${stary ? `<span class="ostrz">${ik("cloud-off")}</span>` : ""}`;
    return `<div class="rog">
        <button type="button" class="btn btn-ghost btn-icon" data-co="menu" data-f="menu" aria-label="Otwórz menu" aria-expanded="${s.menu}">${ik("panel-left")}</button>
        <button type="button" class="wskaznik" data-co="f9" aria-label="Akcje w tle, nic się nie dzieje" title="Akcje w tle, nic się nie dzieje">${ik("activity", "text-muted")}</button>
        <div class="wsk-box"><button type="button" class="wskaznik wsk-obsluga${dane.pilne ? " pilny" : ""}" data-co="wsk" data-f="wsk" aria-haspopup="dialog" aria-expanded="${s.wsk.otwarty}" aria-label="Obsługa klienta, ${opis}" title="Obsługa klienta, ${opis}">${znaki}</button>
        ${s.wsk.otwarty ? podglad(dane) : ""}</div></div>
      ${s.menu ? menu(dane) : ""}${s.okno?.typ === "uznaj" ? oknoUznaj() : s.okno?.typ === "zwrot" ? oknoZwrot() : ""}
      ${s.notka ? `<p class="mockup-note" role="status" style="position:fixed;left:1.5rem;bottom:4.5rem;z-index:120;max-width:26rem;background:var(--popover)">${txt(s.notka)}</p>` : ""}`;
  }
  function menu(dane) {
    const grupy = [["Produkty", ["Tworzenie produktów", "Wystawione produkty", "Tabele rozmiarów", "Kategorie"]], ["Sprzedaż", ["Zamówienia", "Zwroty"]], ["Oferty", ["Zarządzanie ofertami", "Synchronizacja z Allegro", "Google Merchant Center"]], ["Raporty", ["Raporty"]]];
    const g = grupy.map(([n, l]) => `<div><p class="text-xs text-muted">${n}</p>${l.map((x) => `<a href="#" data-co="link" data-l="${x}">${x}</a>`).join("")}
      ${n === "Sprzedaż" ? `<a href="#wiadomosci" class="nowe" data-co="ekran" data-e="Wiadomości" data-f="menu-obsluga">Obsługa klienta<span class="licznik ${dane.pilne ? "pilny" : ""}">${dane.liczba}</span></a>` : ""}</div>`).join("");
    return `<div class="sheet-overlay" data-co="zamknij-menu"><nav class="sheet sheet-left menu" aria-label="Menu">
      <p class="text-2xl font-medium">Admin Panel</p><a href="#" data-co="link" data-l="Akcje w tle">Akcje w tle</a>${g}
      <div><p class="text-xs text-muted">Ustawienia</p><a href="#szablony-odpowiedzi" class="nowe" data-co="ekran" data-e="Szablony odpowiedzi" data-f="menu-szablony">Szablony odpowiedzi</a>
      <a href="#zasady-dla-ai" class="nowe" data-co="ekran" data-e="Zasady dla AI" data-f="menu-zasady">Zasady dla AI</a></div></nav></div>`;
  }

  // ---------- Zarys innej strony (ekran „Wskaźnik”) ----------

  function stronaZamowien() {
    return `<div class="gora"><h1 class="naglowek text-2xl font-medium">Zamówienia</h1></div>
      ${Array.from({ length: 7 }, () => `<div class="zarys"><i></i><i></i><i></i><i></i></div>`).join("")}
      <p class="mockup-note">Zarys strony „Zamówienia”. Wskaźnik „Obsługa klienta” stoi w lewym górnym rogu pod wskaźnikiem „Akcje w tle” z F9 (bez zmian) i jest na każdej stronie panelu. Kliknij go, żeby rozwinąć podgląd.</p>`;
  }

  // ---------- Ustawienia ----------

  function glowaUstawien(akt) {
    const t = ["Szablony odpowiedzi", "Zasady dla AI"].map((n) => `<button type="button" class="tabs-trigger" role="tab" data-co="ekran" data-e="${n}" data-f="ust-${n}" data-state="${akt === n ? "active" : "inactive"}" aria-selected="${akt === n}">${n}</button>`).join("");
    return `<div class="ust-gora"><h1 class="naglowek text-2xl font-medium">Ustawienia</h1><div class="tabs-list" role="tablist" aria-label="Ustawienia">${t}</div></div>`;
  }
  const szablon = (id) => s.ust.szablony.find((x) => x.id === id);
  // Pola dozwolone: wspólne dla wszystkich zakładek szablonu (§7 pkt 10).
  const polaSzablonu = (sz) => F.POLA[sz.zakladki[0]].filter((p) => sz.zakladki.every((z) => F.POLA[z].includes(p)));
  const wszystkiePola = [...new Set(Object.values(F.POLA).flat())];
  function stronaSzablonow() {
    const u = s.ust;
    const karty = u.szablony.map((sz) => {
      const wiersze = sz.warianty.map((v) => {
        const st = v.statystyka;
        const edyt = u.edycja && u.edycja.sz === sz.id && u.edycja.war === v.id;
        const row = `<tr><td><b class="font-medium">${v.id}: ${txt(v.nazwa)}</b>${u.zapisano?.war === v.id && u.zapisano?.sz === sz.id ? ` <span class="badge badge-secondary">${ik("check")}zapisano</span>` : ""}<br><span class="text-xs text-muted">zmiana: ${v.zmiana.kto}, ${kiedy(v.zmiana.kiedy)}</span></td>
          <td>${v.wybor === "dane" ? `z danych: ${txt(v.regula)}` : "wybiera człowiek"}</td>
          <td>${st.wyslane ? `<span class="statystyka"><span class="tor" aria-hidden="true"><span style="width:${(st.bezZmian / st.wyslane) * 100}%"></span></span>${st.bezZmian} z ${st.wyslane} bez zmian</span>` : `<span class="text-muted">jeszcze nic nie wysłano</span>`}</td>
          <td>${st.poprawione}</td><td>${st.odNowa}</td>
          <td>${edyt ? "" : `<button type="button" class="btn btn-sm btn-ghost" data-co="ed-war" data-sz="${sz.id}" data-war="${v.id}" data-f="ed-${v.id}" aria-label="Edytuj wariant ${v.id}">${ik("pencil")}Edytuj</button>`}</td></tr>`;
        return row + (edyt ? `<tr><td colspan="6">${edycjaWariantu(sz, v)}</td></tr>` : "");
      }).join("");
      return `<div class="card szablon"><div class="card-header"><div class="card-title">${sz.id}. ${txt(sz.nazwa)}</div>
        <div class="card-description">${sz.zakladki.map((z) => `<span class="badge badge-outline">${ZAKL[z]}</span>`).join(" ")} · Kiedy użyć: ${txt(sz.opis)} · Zmiana szablonu: ${sz.aktualizacja.kto}, ${kiedy(sz.aktualizacja.kiedy)}</div></div>
        <div class="card-content"><div class="table-container"><table class="table"><thead><tr><th>Wariant</th><th>Kto wybiera</th><th>Od ostatniej zmiany wariantu</th><th>Poprawione</th><th>Od nowa</th><th><span class="tylko-czytnik">Akcje</span></th></tr></thead>
        <tbody>${wiersze}</tbody></table></div></div></div>`;
    }).join("");
    return `${glowaUstawien("Szablony odpowiedzi")}<p class="ust-opis">Szablony, z których AI składa propozycje. Wariant wybierają dane albo człowiek, nigdy AI. Statystyka liczy wysłane odpowiedzi od ostatniej zmiany wariantu: bez zmian, poprawione, napisane od nowa. Edytują ADMIN i VERIFIED.</p>
      ${u.zapisano ? `<div class="pasek-info ok" role="status" style="margin-bottom:1rem">${ik("circle-check", "dobrze")}<p>Zapisano wariant ${u.zapisano.war}. Nowe propozycje użyją nowego tekstu, a statystyka liczy się od teraz.</p></div>` : ""}${karty}`;
  }
  function edycjaWariantu(sz, v) {
    const e = s.ust.edycja;
    const pola = polaSzablonu(sz);
    const wiele = sz.zakladki.length > 1;
    return `<div class="edycja" role="group" aria-label="Edycja wariantu ${v.id}">
      <div class="field"><label class="label" for="ew-nazwa">Nazwa wariantu</label><input class="input" id="ew-nazwa" data-co="ew-nazwa" data-f="ew-nazwa" value="${txt(e.nazwa)}"></div>
      <div class="field"><label class="label" for="ew-tekst">Tekst</label>
        <textarea class="textarea" id="ew-tekst" data-co="ew-tekst" data-f="ew-tekst" ${e.blad ? 'aria-invalid="true" aria-describedby="ew-blad"' : 'aria-describedby="ew-opis"'}>${txt(e.tekst)}</textarea>
        ${e.blad ? `<p class="field-error" id="ew-blad" role="alert">${e.blad}</p>` : `<p class="field-description" id="ew-opis">Pola w klamrach wstawia kod z danych. Kliknij pole, żeby wstawić je w miejscu kursora.${wiele ? ` Szablon działa w zakładkach ${sz.zakladki.map((z) => ZAKL[z]).join(" i ")}, więc są tu tylko pola wspólne dla nich.` : ""}</p>`}
        <div class="pola" role="group" aria-label="Pola danych wspólne dla zakładek: ${sz.zakladki.map((z) => ZAKL[z]).join(", ")}">${pola.map((p) => `<button type="button" class="btn btn-sm" data-co="ew-pole" data-p="${p}">{${p}}</button>`).join("")}</div></div>
      <div class="field"><label class="label" for="ew-wybor">Kto wybiera wariant</label><select class="select" id="ew-wybor" data-co="ew-wybor" data-f="ew-wybor">
        ${v.regula ? `<option value="dane" ${e.wybor === "dane" ? "selected" : ""}>Z danych: ${txt(v.regula)}</option>` : ""}<option value="czlowiek" ${e.wybor === "czlowiek" ? "selected" : ""}>Wybiera człowiek</option></select>
        <p class="field-description">Reguły wyboru z danych są w kodzie, z testami. Tu można tylko przełączyć na wybór przez człowieka.</p></div>
      <p class="text-xs text-muted">Po zapisie statystyka tego wariantu liczy się od nowa.</p>
      <div class="row"><button type="button" class="btn btn-sm btn-important" data-co="ew-zapisz" data-f="ew-zapisz">${ik("check")}Zapisz zmiany</button><button type="button" class="btn btn-sm" data-co="ew-anuluj" data-f="ew-anuluj">Anuluj</button></div></div>`;
  }
  function stronaZasad() {
    const u = s.ust;
    const lista = u.zasady.map((z) => {
      if (u.edZas?.id === z.id) {
        return `<div class="zasada"><div class="grow field"><label class="label" for="ez-tekst">Zasada</label><textarea class="textarea" id="ez-tekst" data-co="ez-tekst" data-f="ez-tekst" ${u.edZas.blad ? 'aria-invalid="true"' : ""}>${txt(u.edZas.tekst)}</textarea>
          ${u.edZas.blad ? `<p class="field-error" role="alert">${u.edZas.blad}</p>` : `<p class="field-description">Krótko i konkretnie. AI odpowiada spoza szablonów tylko na podstawie zasad.</p>`}
          <div class="row"><button type="button" class="btn btn-sm btn-important" data-co="ez-zapisz" data-f="ez-zapisz">${ik("check")}Zapisz</button><button type="button" class="btn btn-sm" data-co="ez-anuluj" data-f="ez-anuluj">Anuluj</button></div></div></div>`;
      }
      return `<div class="zasada"><div class="grow"><p>${txt(z.tekst) || `<span class="text-muted">(pusta)</span>`}</p><p class="text-xs text-muted" style="margin-top:0.25rem">${z.kto}, ${kiedy(z.kiedy)}${u.zapisanaZas === z.id ? " · zapisano" : ""}</p></div>
        <button type="button" class="btn btn-sm btn-ghost" data-co="ez-edytuj" data-id="${z.id}" data-f="ez-${z.id}" aria-label="Edytuj zasadę">${ik("pencil")}Edytuj</button></div>`;
    }).join("");
    return `${glowaUstawien("Zasady dla AI")}<div class="row between" style="margin-bottom:1rem"><p class="ust-opis" style="margin:0">Krótkie zasady spoza szablonów, np. wymiana i czas wysyłki. AI nie obiecuje niczego, czego tu nie ma.</p>
      <button type="button" class="btn btn-sm" data-co="ez-dodaj" data-f="ez-dodaj">${ik("plus")}Dodaj zasadę</button></div>${lista}`;
  }

  // ---------- Rysowanie ----------

  function strona() {
    if (EKRAN_ZAKL[ekran]) return stronaObslugi();
    if (ekran === "Wskaźnik") return stronaZamowien();
    if (ekran === "Szablony odpowiedzi") return stronaSzablonow();
    return stronaZasad();
  }
  function rysuj() {
    const a = document.activeElement;
    const f = a?.dataset?.f;
    const sel = a && typeof a.selectionStart === "number" && a.type !== "date" ? [a.selectionStart, a.selectionEnd] : null;
    const przewin = document.querySelector(".sprawy")?.scrollTop;
    root.innerHTML = strona();
    document.getElementById("rama").innerHTML = rama();
    const sp = document.querySelector(".sprawy");
    if (sp && przewin) sp.scrollTop = przewin;
    document.querySelector(".panel-main").toggleAttribute("inert", Boolean(s.okno || s.menu));
    const cel = s.fokus ?? f;
    s.fokus = null;
    if (cel) {
      const n = document.querySelector(`[data-f="${CSS.escape(cel)}"]`);
      if (n) {
        n.focus({ preventScroll: true });
        if (sel && cel === f && typeof n.setSelectionRange === "function") try { n.setSelectionRange(...sel); } catch { /* pole bez zaznaczenia */ }
      }
    }
  }
  const oglos = (t) => (document.getElementById("ogloszenia").textContent = t);
  let zegarNotki;
  function notka(t) {
    s.notka = t;
    clearTimeout(zegarNotki);
    zegarNotki = setTimeout(() => { s.notka = null; rysuj(); }, 3500);
    rysuj();
  }
  // Przełącza stan makiety bez czyszczenia danych (odpowiednik mockup.mark).
  function oznacz(nazwa) {
    const sekcja = document.querySelector("[data-screen].mockup-active");
    const panel = [...sekcja.querySelectorAll("[data-states] > [data-when]")].find((p) => p.dataset.when === nazwa);
    if (!panel || panel === root) return;
    sekcja.querySelectorAll("[data-states] > [data-when]").forEach((p) => p.classList.toggle("mockup-active", p === panel));
    sekcja.querySelectorAll(".mockup-states button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === nazwa)));
    root.replaceChildren();
    root = panel;
    stanM = nazwa;
    history.replaceState(null, "", `#${slug(ekran)}/${slug(nazwa)}`);
  }
  function idzDoEkranu(nazwa) {
    zywe = true;
    [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === nazwa)?.click();
  }

  // ---------- Działania ----------

  function zakonczWysylke(w) {
    const e = ed(w);
    w.wiadomosci.push({ od: "my", kto: "Ty", kiedy: WYSLANO, tekst: e.tekst, zalaczniki: e.pliki.length ? e.pliki : undefined });
    w.ostatnia = { kiedy: WYSLANO, od: "my" };
    w.wiadomosci.forEach((m) => delete m.nowy);
    e.wysylka = null;
    if (w.zakladka === "wiadomosci") {
      w.stan = "rozwiazane";
      s.domk[w.id] = { gotowe: `Wysłano o ${godz(WYSLANO)}. Wątek rozwiązany.` };
      oznacz("po wysłaniu");
      s.fokus = "nastepna";
    } else {
      w.stan = "do_odpowiedzi";
      s.domk[w.id] = { wybor: true, tytul: e.koniec ? `Prośba o zakończenie wysłana o ${godz(WYSLANO)}.` : null };
      s.wyslane.add(w.id);
      if (w.zakladka === "dyskusje") oznacz("po wysłaniu: wybór Rozwiązane/Przypomnij");
      if (w.zakladka === "reklamacje" && bezDecyzji(w)) oznacz("rozwiązane niedostępne bez decyzji");
      s.fokus = bezDecyzji(w) ? "dk-jutro" : "dk-roz";
    }
    oglos(`Wysłano odpowiedź do ${w.login}`);
    rysuj();
  }
  function wyslij(w) {
    const e = ed(w);
    if (!e.tekst.trim()) { e.bladPola = "Wpisz treść odpowiedzi."; s.fokus = "tekst"; rysuj(); return; }
    if (pustePola(e.tekst).length) { s.fokus = "tekst"; rysuj(); return; }
    e.bladPola = null;
    if (s.scena.nowaCzeka) { s.scena.nowaCzeka = false; e.wysylka = "nowa"; s.fokus = "wroc"; rysuj(); return; }
    e.wysylka = "wysylanie";
    rysuj();
    setTimeout(() => {
      if (s.ed[w.id] !== e) return;
      if (s.scena.bladWysylki) { s.scena.bladWysylki = false; e.wysylka = "blad"; s.fokus = "ponow"; rysuj(); return; }
      zakonczWysylke(w);
    }, 400);
  }
  function generuj(w, nowyTekst, polecenie = null) {
    const e = ed(w);
    wersjaAi(e);
    const reczne = !polecenie && e.tekst.trim() && e.tekst !== e.oryg;
    if (w.wiadomosci.some((m) => m.nowy)) { e.wersje = []; e.wer = 0; }
    e.gen = true;
    e.polecenie = polecenie;
    e.prompt = "";
    rysuj();
    setTimeout(() => {
      if (s.ed[w.id] !== e) return;
      e.gen = false;
      const p = w.propozycja;
      const bylBlad = p.stan === "blad" || p.stan === "limit";
      if (bylBlad) p.stan = p.tekst ? "gotowa" : "bez_szablonu";
      let t = nowyTekst;
      if (!t && p.stan === "wybor") t = p.warianty.find((v) => v.id === e.wariant)?.tekst;
      else if (!t && (bylBlad || p.stan === "po_pytaniach")) t = p.tekst;
      else if (!t) { t = e.nr === 1 && p.tekst2 ? p.tekst2 : p.tekst; e.nr = e.nr === 1 ? 2 : 1; }
      t = t ?? e.tekst;
      e.wersje.push({ t, pol: polecenie, wariant: e.wariant });
      e.wer = e.wersje.length - 1;
      // Tekst zmieniony ręcznie zastępuje dopiero „Wstaw propozycję”. Poprawka wychodzi z tekstu w polu, więc go zastępuje.
      if (reczne) e.wstaw = t; else { e.tekst = t; e.oryg = t; }
      w.wiadomosci.forEach((m) => delete m.nowy);
      s.fokus = "tekst";
      rysuj();
    }, 900);
  }
  function generujOkno(o, polecenie) {
    clearTimeout(o.zegar);
    o.gen = true; o.polecenie = polecenie; o.prompt = "";
    rysuj();
    o.zegar = setTimeout(() => {
      if (s.okno !== o) return;
      const t = polecenie ? o.tekst.replace("bardzo przepraszamy", "przepraszamy") : tekstUznania(watek(o.id), o);
      o.gen = false; o.edytowany = false;
      o.wersje.push({ t, pol: polecenie }); o.wer = o.wersje.length - 1;
      o.tekst = o.oryg = t;
      s.fokus = "ok-tekst";
      rysuj();
    }, 700);
  }
  function poprawAi(gdzie) {
    const h = gdzie === "okno" ? s.okno : ed(watek(gdzie)), pol = h.prompt.trim();
    if (!pol) { s.fokus = `ai-prompt-${gdzie}`; rysuj(); return; }
    if (gdzie === "okno") { generujOkno(h, pol); return; }
    const w = watek(gdzie), p = w.propozycja;
    generuj(w, p.tekst2 && h.tekst !== p.tekst2 ? p.tekst2 : p.tekst ?? h.tekst, pol);
  }
  const zrodloTerminu = (n) => (n.dataset.p === "dk" ? s.domk[n.dataset.id] : s.pop);
  function ustawPrzypomnienie(w, data, d = {}) {
    const not = (d.notatka ?? w.notatka?.tekst ?? "").trim();
    w.stan = "przypomnienie";
    w.przypomnienie = { data, notatka: not || null };
    w.notatka = not ? { tekst: not, kto: "Ty", kiedy: WYSLANO } : null;
    s.wyslane.delete(w.id);
    s.pop = null;
    s.domk[w.id] = { gotowe: `Przypomnienie: ${tydz(data)}, 7:00.${not ? " Notatka zapisana." : ""}${bezDecyzji(w) ? " Reklamacja bez decyzji zostaje w „W toku”." : ""}` };
    s.fokus = "nastepna";
    oglos(`Przypomnienie ustawione na ${tydz(data)}`);
    rysuj();
  }
  const kl = (b) => watek(b.dataset.id);

  const AKCJE = {
    zakladka: (b) => { idzDoEkranu(ZAKL[b.dataset.z]); },
    ekran: (b) => { s.menu = false; idzDoEkranu(b.dataset.e); },
    filtr: (b) => { s.filtr[s.zakl] = b.dataset.v; s.szukaj = ""; s.otwarty[s.zakl] = null; rysuj(); },
    otworz: (b) => { s.otwarty[s.zakl] = b.dataset.id; s.pop = null; if (b.dataset.f === "nastepna") s.fokus = `w-${b.dataset.id}`; rysuj(); window.scrollTo(0, 0); },
    rozwin: (b) => { s.rozwin.add(b.dataset.id); rysuj(); },
    link: (b) => notka(`Makieta: tu otwiera się „${b.dataset.l}” w nowej karcie.`),
    f9: () => notka("Makieta: wskaźnik „Akcje w tle” z F9 zostaje bez zmian."),
    menu: () => { s.menu = !s.menu; s.wsk.otwarty = false; s.fokus = s.menu ? "menu-obsluga" : "menu"; rysuj(); },
    "zamknij-menu": (b, ev) => { if (ev.target === b) { s.menu = false; s.fokus = "menu"; rysuj(); } },
    wsk: () => { s.wsk.otwarty = !s.wsk.otwarty; s.menu = false; rysuj(); },
    idz: (b) => {
      const w = b.dataset.id ? watek(b.dataset.id) : wskaznik(s.watki).podglad[0];
      s.wsk.otwarty = false;
      const z = w?.zakladka ?? "wiadomosci";
      if (w) { s.otwarty[z] = w.id; s.filtr[z] = "wtoku"; }
      if (EKRAN_ZAKL[ekran] === z) { rysuj(); return; }
      idzDoEkranu(ZAKL[z]);
    },
    "ponow-rozmowe": (b) => { s.bladRozmowy.delete(b.dataset.id); s.fokus = "tekst"; rysuj(); },
    // Odpowiedź
    reczny: (b) => { const e = ed(kl(b)); e.reczny = true; e.tekst = ""; e.oryg = ""; s.fokus = "tekst"; rysuj(); },
    wrocprop: (b) => { const w = kl(b), e = ed(w); e.reczny = false; const p = w.propozycja; e.tekst = ["po_pytaniach", "gotowa", "bez_szablonu"].includes(p.stan) ? p.tekst ?? "" : ""; e.oryg = e.tekst; rysuj(); },
    przygotuj: (b) => {
      const w = kl(b), e = ed(w);
      if (e.pytOdp.some((x) => !x.trim())) { e.pytBledy = true; s.fokus = `pyt-${e.pytOdp.findIndex((x) => !x.trim())}`; rysuj(); return; }
      e.pytBledy = false;
      w.propozycja.stan = "po_pytaniach";
      w.propozycja.tekst = w.propozycja.tekstPoPytaniach;
      oznacz("pytania wypełnione → propozycja");
      generuj(w, w.propozycja.tekstPoPytaniach);
    },
    zmienodp: (b) => { const w = kl(b); w.propozycja.stan = "pytania"; ed(w).tekst = ""; s.fokus = "pyt-0"; rysuj(); },
    zmienwariant: (b) => { const e = ed(kl(b)); e.wariant = null; e.tekst = ""; e.oryg = ""; s.fokus = "war-B1"; rysuj(); },
    generuj: (b) => generuj(kl(b)),
    "ai-gen": (b) => {
      if (b.dataset.gdzie !== "okno") return generuj(watek(b.dataset.gdzie));
      generujOkno(s.okno, null);
    },
    "ai-popraw": (b) => poprawAi(b.dataset.gdzie),
    "ai-wersja": (b) => {
      const g = b.dataset.gdzie, h = g === "okno" ? s.okno : ed(watek(g));
      h.wer += Number(b.dataset.k);
      const v = h.wersje[h.wer];
      if (g !== "okno" && h.tekst.trim() && h.tekst !== h.oryg) h.wstaw = v.t; else { h.tekst = v.t; h.oryg = v.t; }
      if (v.wariant) h.wariant = v.wariant;
      if (g === "okno") h.edytowany = false;
      rysuj();
    },
    wstaw: (b) => { const e = ed(kl(b)); e.tekst = e.wstaw; e.oryg = e.wstaw; e.wstaw = null; s.fokus = "tekst"; rysuj(); },
    plik: (b) => { const e = ed(kl(b)); e.pliki.push({ nazwa: e.pliki.length ? `zdjecie-${e.pliki.length + 1}.jpg` : "potwierdzenie-zwrotu.pdf", rozmiar: "0,4 MB" }); rysuj(); },
    usunplik: (b) => { ed(kl(b)).pliki.splice(Number(b.dataset.i), 1); s.fokus = "plik"; rysuj(); },
    wyslij: (b) => wyslij(kl(b)),
    wroc: (b) => { const w = kl(b); ed(w).wysylka = null; w.wiadomosci.push({ ...NOWA_W_MIEDZYCZASIE, nowy: true }); w.ostatnia = { kiedy: NOWA_W_MIEDZYCZASIE.kiedy, od: "kupujacy" }; s.fokus = "tekst"; rysuj(); },
    wyslijmimo: (b) => { const w = kl(b); w.wiadomosci.push({ ...NOWA_W_MIEDZYCZASIE }); ed(w).wysylka = null; wyslij(w); },
    koniec: (b) => { const w = kl(b), e = ed(w); e.koniec = true; e.zapas = e.tekst; e.tekst = PROSBA_KONIEC; e.oryg = PROSBA_KONIEC; s.fokus = "tekst"; rysuj(); },
    anulujkoniec: (b) => { const e = ed(kl(b)); e.koniec = false; e.tekst = e.zapas ?? ""; e.oryg = e.tekst; rysuj(); },
    mimo: (b) => { const e = ed(kl(b)); e.mimo = true; e.reczny = true; e.tekst = ""; s.fokus = "tekst"; rysuj(); },
    pisz: (b) => { const w = kl(b), e = ed(w); e.pisz = true; delete s.domk[w.id]; s.fokus = "tekst"; rysuj(); },
    // Stany wątku
    niewymaga: (b) => {
      const w = kl(b);
      w.stan = "nie_wymaga";
      w.nieWymagaKiedy = WYSLANO;
      s.domk[w.id] = { gotowe: "Oznaczone: nie wymaga odpowiedzi. Wątek zniknął z „W toku”.", cofnij: true };
      oznacz("nie wymaga odpowiedzi: cofnij");
      s.fokus = "cofnij";
      rysuj();
    },
    cofnij: (b) => {
      const w = kl(b);
      w.stan = "do_odpowiedzi";
      delete w.nieWymagaKiedy;
      delete s.domk[w.id];
      oglos(`Cofnięto: ${w.login} znów do odpowiedzi`);
      s.fokus = "tekst";
      rysuj();
    },
    rozwiazane: (b) => { const w = kl(b); if (bezDecyzji(w)) return; w.stan = "rozwiazane"; s.wyslane.delete(w.id); s.domk[w.id] = { gotowe: "Oznaczone jako rozwiązane." }; s.fokus = "nastepna"; rysuj(); },
    "domknij-roz": (b) => {
      const w = kl(b), d = s.domk[w.id];
      if (bezDecyzji(w)) return;
      w.stan = "rozwiazane";
      s.wyslane.delete(w.id);
      if (d?.notatka?.trim()) w.notatka = { tekst: d.notatka.trim(), kto: "Ty", kiedy: WYSLANO };
      s.domk[w.id] = { gotowe: "Oznaczone jako rozwiązane." };
      s.fokus = "nastepna";
      rysuj();
    },
    przypomnij: (b) => { const w = kl(b); s.pop = s.pop?.id === w.id ? null : { id: w.id }; s.fokus = s.pop ? "pp-notatka" : `prz-${w.id}`; rysuj(); },
    ustaw: (b) => ustawPrzypomnienie(kl(b), b.dataset.d, zrodloTerminu(b)),
    "inna-data": (b) => { const d = zrodloTerminu(b); d.data = !d.data; s.fokus = d.data ? `${b.dataset.p}-kal-dalej` : `${b.dataset.p}-inna`; rysuj(); },
    "kal-mies": (b) => { const d = zrodloTerminu(b); d.mies = b.dataset.m; s.fokus = b.dataset.f; rysuj(); },
    "kal-dzien": (b) => { const d = zrodloTerminu(b); d.dataV = b.dataset.d; s.fokus = `${b.dataset.p}-data-ok`; rysuj(); },
    "ustaw-date": (b) => { const d = zrodloTerminu(b); if (d?.dataV) ustawPrzypomnienie(kl(b), d.dataV, d); },
    // Reklamacje
    uznaj: (b) => { otworzUznaj(kl(b)); oznacz("okno uznania bez odesłania"); rysuj(); },
    zamknij: () => { s.fokus = s.okno?.typ === "zwrot" ? "zwroc" : "uznaj"; s.okno = null; rysuj(); },
    "tlo-okna": (b, ev) => { if (ev.target === b) { s.okno = null; rysuj(); } },
    "o-wstaw": () => { przeliczUznaj(true); s.fokus = "ok-tekst"; rysuj(); },
    "o-plik": () => { s.okno.plik = "etykieta-zwrotna-dpd.pdf"; delete s.okno.bledy.plik; oznacz("okno z odesłaniem (nasza etykieta)"); rysuj(); },
    "o-jak30": () => {
      const o = s.okno, w = watek(o.id);
      Object.assign(o, { szablonD: true, rozw: "zwrot", odsyl: true, sposob: sposobDomyslny(w) });
      delete o.bledy.rozw; delete o.bledy.kwota; delete o.bledy.plik;
      przeliczUznaj(true);
      oznacz("okno: jak zwrot w 30 dni");
      s.fokus = "o-jak30";
      rysuj();
    },
    "o-plik-usun": () => { s.okno.plik = null; s.fokus = "o-plik"; rysuj(); },
    "o-wyslij": () => {
      const o = s.okno, w = watek(o.id), poz = zam(w).pozycje[0];
      o.bledy = {};
      if (!o.rozw) o.bledy.rozw = "Wybierz rozwiązanie.";
      if (o.rozw === "czesciowy") {
        const k = zl(o.kwotaCz);
        if (!o.kwotaCz.trim()) o.bledy.kwota = "Wpisz kwotę.";
        else if (!(k > 0)) o.bledy.kwota = "Kwota musi być większa od zera.";
        else if (k > zl(poz.cena)) o.bledy.kwota = `Kwota nie może być większa niż wartość pozycji: ${poz.cena}.`;
      }
      if (o.odsyl && !o.tylkoDecyzja && o.sposob === "RETURN_REQUIRED_SELLER_LABEL" && !o.plik) o.bledy.plik = "Dołącz plik etykiety (PDF, do 2 MB).";
      if (o.rozw && !o.tekst.trim()) o.bledy.tekst = "Wpisz treść wiadomości.";
      if (Object.keys(o.bledy).length) { s.fokus = o.bledy.rozw ? "rozw-zwrot" : o.bledy.kwota ? "kwota-cz" : o.bledy.plik ? "o-plik" : "ok-tekst"; rysuj(); return; }
      o.wysylka = true;
      rysuj();
      setTimeout(() => {
        if (s.okno !== o) return;
        const r = w.reklamacja;
        const kw = o.rozw === "czesciowy" ? naZl(zl(o.kwotaCz)) : o.rozw === "zwrot" ? poz.cena : undefined;
        if (!o.tylkoDecyzja) r.odeslanie = { sposob: o.odsyl ? sposobNazwa(o.sposob) : "Nie prosimy o odesłanie", kiedy: WYSLANO };
        w.wiadomosci.push({ od: "my", kto: "Ty", kiedy: WYSLANO, tekst: o.tekst, zalaczniki: o.plik ? [{ nazwa: o.plik, typ: "pdf", rozmiar: "48 kB" }] : undefined });
        w.ostatnia = { kiedy: WYSLANO, od: "my" };
        s.okno = null;
        if (o.odsyl && !o.tylkoDecyzja) {
          const p = przedTerminem(r);
          const data = p < F.DZIS ? F.DZIS : p;
          w.stan = "przypomnienie";
          w.przypomnienie = { data, notatka: `Decyzja po otrzymaniu butów, termin ${dm(r.termin)}.` };
          const zaPozno = p <= F.DZIS;
          s.domk[w.id] = { ostrz: zaPozno, gotowe: zaPozno
            ? `Prośba o odesłanie wysłana. Przypomnienie: dziś, bo termin decyzji to ${tydz(r.termin)}. Buty mogą nie dotrzeć przed terminem.`
            : `Prośba o odesłanie wysłana. Przypomnienie: ${tydz(data)}, 7:00 (2 dni robocze przed terminem decyzji).` };
          if (zaPozno) oznacz("przypomnienie wypada dziś");
          s.fokus = "nastepna";
        } else {
          r.decyzja = { rozwiazanie: ROZW[o.rozw], kwota: o.rozw === "czesciowy" ? kw : undefined, kiedy: WYSLANO };
          w.allegroStatus = "Uznana";
          w.stan = "do_odpowiedzi";
          s.domk[w.id] = { wybor: true, tytul: `Reklamacja uznana o ${godz(WYSLANO)}.`, zwrotTu: true };
          s.wyslane.add(w.id);
          if (kw) oznacz("po uznaniu: „Zwróć wpłatę”");
          s.fokus = kw && w.zwrotWplaty?.mozliwy !== false ? "zwroc" : "dk-roz";
        }
        oglos(`Wysłano do Allegro: ${w.login}`);
        rysuj();
      }, 400);
    },
    zwroc: (b) => { s.okno = { typ: "zwrot", id: b.dataset.id }; s.fokus = "zw-ok"; rysuj(); },
    "zwroc-ok": () => { const w = watek(s.okno.id); w.zwrocono = "2026-12-14T10:22"; s.okno = null; s.fokus = "dk-roz"; oglos("Zwrot wpłaty zlecony"); rysuj(); },
    dokoncz: (b) => {
      const w = kl(b), e = ed(w);
      e.wysylka = "wysylanie";
      rysuj();
      setTimeout(() => {
        const r = w.reklamacja;
        delete r.czesciowa;
        r.decyzja = { rozwiazanie: "Wymiana", kiedy: WYSLANO };
        w.allegroStatus = "Uznana";
        e.wysylka = null;
        w.notatka = null;
        s.domk[w.id] = { wybor: true, tytul: "Decyzja wysłana: uznanie, wymiana. Reklamacja kompletna." };
        s.fokus = "dk-roz";
        rysuj();
      }, 900);
    },
    // Ustawienia
    "ed-war": (b) => { const v = szablon(b.dataset.sz).warianty.find((x) => x.id === b.dataset.war); s.ust.zapisano = null; s.ust.edycja = { sz: b.dataset.sz, war: v.id, nazwa: v.nazwa, tekst: v.tekst, wybor: v.wybor, blad: null }; s.fokus = "ew-tekst"; rysuj(); },
    "ew-anuluj": () => { const war = s.ust.edycja.war; s.ust.edycja = null; s.fokus = `ed-${war}`; rysuj(); },
    "ew-pole": (b) => {
      const t = document.getElementById("ew-tekst"), e = s.ust.edycja;
      const [a, z] = [t.selectionStart ?? e.tekst.length, t.selectionEnd ?? e.tekst.length];
      e.tekst = `${e.tekst.slice(0, a)}{${b.dataset.p}}${e.tekst.slice(z)}`;
      s.fokus = "ew-tekst";
      rysuj();
      document.getElementById("ew-tekst").setSelectionRange(a + b.dataset.p.length + 2, a + b.dataset.p.length + 2);
    },
    "ew-zapisz": () => {
      const e = s.ust.edycja, sz = szablon(e.sz);
      const pola = polaSzablonu(sz);
      const zle = [...new Set([...e.tekst.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((p) => !pola.includes(p)))];
      if (zle.length) {
        const nieznane = zle.filter((p) => !wszystkiePola.includes(p));
        const niewspolne = zle.filter((p) => wszystkiePola.includes(p));
        e.blad = [nieznane.length ? `Nieznane pole ${nieznane.map((p) => `{${p}}`).join(", ")}.` : "",
          niewspolne.length ? `Pole ${niewspolne.map((p) => `{${p}}`).join(", ")} nie działa we wszystkich zakładkach szablonu (${sz.zakladki.map((z) => ZAKL[z]).join(", ")}).` : "",
          "Usuń je albo wstaw pole z listy poniżej. Bez tego nie zapiszemy."].filter(Boolean).join(" ");
        s.fokus = "ew-tekst"; oznacz("nieznane pole danych"); rysuj(); return;
      }
      if (!e.tekst.trim()) { e.blad = "Wpisz tekst wariantu."; rysuj(); return; }
      const v = sz.warianty.find((x) => x.id === e.war);
      Object.assign(v, { nazwa: e.nazwa, tekst: e.tekst, wybor: e.wybor, zmiana: { kto: "Ty", kiedy: WYSLANO }, statystyka: { wyslane: 0, bezZmian: 0, poprawione: 0, odNowa: 0 } });
      sz.aktualizacja = { kto: "Ty", kiedy: WYSLANO };
      s.ust.edycja = null;
      s.ust.zapisano = { sz: sz.id, war: v.id };
      oznacz("zmiana zapisana");
      s.fokus = `ed-${v.id}`;
      rysuj();
    },
    "ez-edytuj": (b) => { s.ust.edZas = { id: b.dataset.id, tekst: s.ust.zasady.find((z) => z.id === b.dataset.id).tekst }; s.ust.zapisanaZas = null; s.fokus = "ez-tekst"; rysuj(); },
    "ez-anuluj": () => { const id = s.ust.edZas.id; s.ust.zasady = s.ust.zasady.filter((z) => z.tekst || z.id !== id); s.ust.edZas = null; rysuj(); },
    "ez-dodaj": () => { const id = `z${Date.now()}`; s.ust.zasady.push({ id, tekst: "", kto: "Ty", kiedy: WYSLANO }); s.ust.edZas = { id, tekst: "" }; s.fokus = "ez-tekst"; rysuj(); },
    "ez-zapisz": () => {
      const e = s.ust.edZas;
      if (!e.tekst.trim()) { e.blad = "Wpisz treść zasady."; s.fokus = "ez-tekst"; rysuj(); return; }
      Object.assign(s.ust.zasady.find((z) => z.id === e.id), { tekst: e.tekst.trim(), kto: "Ty", kiedy: WYSLANO });
      s.ust.zapisanaZas = e.id;
      s.ust.edZas = null;
      rysuj();
    },
  };

  // Pola: wpisywanie nie przerysowuje strony (fokus i kursor zostają), poza wyszukiwaniem.
  function wpis(ev) {
    const n = ev.target, co = n.dataset?.co;
    if (!co) return;
    if (co === "tekst") {
      const w = kl(n), e = ed(w);
      e.tekst = n.value;
      if (e.bladPola && n.value.trim()) e.bladPola = null;
      const l = document.querySelector(`[data-licz="${w.id}"]`);
      if (l) l.textContent = `${n.value.length} / 2000`;
      const k = document.querySelector(`[data-kontrola="${w.id}"]`);
      if (k) k.innerHTML = kontrolaWiersze(w);
      // Niewypełnione pole {…} blokuje „Wyślij” z powodem (§7 pkt 8).
      const puste = pustePola(n.value);
      const btn = document.querySelector(`[data-wyslij="${w.id}"]`);
      const powod = document.querySelector(`[data-powod="${w.id}"]`);
      if (btn && !e.wysylka && !e.gen) {
        btn.disabled = puste.length > 0;
        if (puste.length) btn.setAttribute("aria-describedby", "wyslij-powod"); else btn.removeAttribute("aria-describedby");
      }
      if (powod) { powod.hidden = !puste.length; powod.lastElementChild.textContent = `Uzupełnij w tekście: ${puste.join(", ")}. Bez tego nie wyślemy.`; }
      if (!k && n.value.length === 1) rysuj();
    } else if (co === "pyt") ed(otwarty(s.zakl)).pytOdp[Number(n.dataset.i)] = n.value;
    else if (co === "ai-prompt") (n.dataset.gdzie === "okno" ? s.okno : ed(watek(n.dataset.gdzie))).prompt = n.value;
    else if (co === "szukaj") { s.szukaj = n.value; s.otwarty[s.zakl] = null; rysuj(); }
    else if (co === "notatka") { const d = zrodloTerminu(n); if (d) d.notatka = n.value; }
    else if (co === "o-tekst") { s.okno.tekst = n.value; s.okno.edytowany = true; }
    else if (co === "o-kwota") { s.okno.kwotaCz = n.value; if (!s.okno.edytowany) { s.okno.tekst = s.okno.oryg = tekstUznania(watek(s.okno.id), s.okno); s.okno.wersje = []; } rysuj(); }
    else if (co === "ew-tekst") s.ust.edycja.tekst = n.value;
    else if (co === "ew-nazwa") s.ust.edycja.nazwa = n.value;
    else if (co === "ez-tekst") s.ust.edZas.tekst = n.value;
  }
  function zmiana(ev) {
    const n = ev.target, co = n.dataset?.co;
    if (!co) return;
    if (co === "sort") { s.sort = n.value; s.otwarty.reklamacje = null; rysuj(); }
    else if (co === "wariant") {
      // Wybór wariantu: dopiero teraz AI generuje tekst (§7 pkt 2).
      const w = kl(n), e = ed(w);
      e.wariant = n.value;
      e.tekst = "";
      e.oryg = "";
      generuj(w);
    } else if (co === "ew-wybor") s.ust.edycja.wybor = n.value;
    else if (co === "o-rozw") { if (n.value !== "zwrot") s.okno.szablonD = false; s.okno.rozw = n.value; delete s.okno.bledy.rozw; delete s.okno.bledy.kwota; przeliczUznaj(); s.fokus = n.value === "czesciowy" ? "kwota-cz" : `rozw-${n.value}`; rysuj(); }
    else if (co === "o-odsyl") {
      const o = s.okno, w = watek(o.id);
      o.odsyl = n.value === "tak";
      if (!o.odsyl) o.szablonD = false;
      o.sposob = o.odsyl ? sposobDomyslny(w) : null;
      delete o.bledy.plik;
      przeliczUznaj();
      if (o.odsyl) oznacz(w.reklamacja.darmowyZwrot ? "okno z odesłaniem (darmowy zwrot dostępny)" : "darmowy zwrot niedostępny");
      s.fokus = `ods-${n.value}`;
      rysuj();
    } else if (co === "o-sposob") { s.okno.sposob = n.value; delete s.okno.bledy.plik; przeliczUznaj(); s.fokus = `sp-${n.value}`; rysuj(); }
  }

  // ---------- Sceny: stan makiety → dane na start ----------

  const nieCzeka = () => s.watki.forEach((w) => {
    if (w.stan === "do_odpowiedzi") w.stan = "rozwiazane";
    if (w.stan === "przypomnienie") w.przypomnienie.data = JUTRO;
    if (w.reklamacja && !w.reklamacja.decyzja && w.stan !== "zakonczone") { w.reklamacja.decyzja = { rozwiazanie: "Zwrot wpłaty", kiedy: "2026-12-11T10:00" }; delete w.reklamacja.czesciowa; }
  });
  const otw = (id, filtr) => { const w = watek(id); s.otwarty[w.zakladka] = id; if (filtr) s.filtr[w.zakladka] = filtr; return w; };
  const wyslanoW = (w, tekst, kto = "Ty", kiedyW = WYSLANO) => { w.wiadomosci.push({ od: "my", kto, kiedy: kiedyW, tekst }); w.ostatnia = { kiedy: kiedyW, od: "my" }; };
  const SCENY = {
    "propozycja gotowa (E1: rozmiar dostępny; Pani z treści)": () => otw("w1"),
    "ładowanie": () => { s.ladowanie = true; },
    generowanie: () => { const w = otw("w1"); w.propozycja.stan = "generowanie"; ed(w).tekst = ""; setTimeout(() => {
      if (s.otwarty.wiadomosci !== "w1" || w.propozycja.stan !== "generowanie") return;
      const e = ed(w);
      w.propozycja.stan = "gotowa";
      if (e.tekst.trim()) e.wstaw = w.propozycja.tekst; else { e.tekst = w.propozycja.tekst; e.oryg = e.tekst; }
      rysuj();
    }, 6000); },
    "pytania AI": () => otw("w4"),
    "pytania wypełnione → propozycja": () => {
      const w = otw("w4"), e = ed(w);
      e.pytOdp = ["tak, zamówiony u producenta", "około 20 grudnia"];
      Object.assign(w.propozycja, { stan: "po_pytaniach", tekst: w.propozycja.tekstPoPytaniach });
      e.tekst = e.oryg = w.propozycja.tekst;
    },
    "bez szablonu": () => otw("w6"),
    "druga wersja po poprawce": () => {
      const w = otw("w1"), e = ed(w), p = w.propozycja;
      e.wersje = [{ t: p.tekst, pol: null, wariant: null }, { t: p.tekst2, pol: "krócej", wariant: null }];
      e.wer = 1; e.tekst = e.oryg = p.tekst2;
    },
    "błąd AI": () => { const w = otw("w2"); w.propozycja = { ...w.propozycja, stan: "blad" }; ed(w).tekst = ""; ed(w).oryg = ""; },
    "limit AI": () => { const w = otw("w6"); w.propozycja = { ...w.propozycja, stan: "limit" }; ed(w).tekst = ""; ed(w).oryg = ""; },
    "nic do zrobienia": () => { s.watki.filter((w) => w.zakladka === "wiadomosci").forEach((w) => { if (w.stan === "do_odpowiedzi") w.stan = "rozwiazane"; if (w.przypomnienie) w.przypomnienie.data = JUTRO; }); },
    "wszystkie (90 dni)": () => otw("w7", "wszystkie"),
    "ktoś inny w wątku": () => otw("w3"),
    "nowa wiadomość w międzyczasie": () => { const w = otw("w1"); ed(w).wysylka = "nowa"; },
    "błąd wysyłki": () => { const w = otw("w1"); ed(w).wysylka = "blad"; },
    "po wysłaniu": () => { const w = otw("w1"); wyslanoW(w, ed(w).tekst); w.stan = "rozwiazane"; s.domk.w1 = { gotowe: `Wysłano o ${godz(WYSLANO)}. Wątek rozwiązany.` }; },
    "nie wymaga odpowiedzi: cofnij": () => { const w = otw("w5"); w.stan = "nie_wymaga"; w.nieWymagaKiedy = WYSLANO; s.domk.w5 = { gotowe: "Oznaczone: nie wymaga odpowiedzi. Wątek zniknął z „W toku”.", cofnij: true }; },
    "Allegro nie odpowiada": () => { otw("w1"); s.bladRozmowy.add("w1"); },
    "brak uprawnień Allegro": () => { s.brakUpr = true; s.wsk.stare = true; },
    // Dyskusje
    "brak zwrotu: wariant z danych (A1)": () => otw("d1"),
    "wybór wariantu przez człowieka (B)": () => otw("d2"),
    "po wysłaniu: wybór Rozwiązane/Przypomnij": () => { const w = otw("d1"); wyslanoW(w, ed(w).tekst); s.domk.d1 = { wybor: true }; s.wyslane.add("d1"); },
    "przypomnienie z notatką na dziś": () => otw("d3"),
    "starsza dyskusja z „Poproś o zakończenie”": () => { const w = otw("d3"); const e = ed(w); e.koniec = true; e.tekst = e.oryg = PROSBA_KONIEC; s.rozwin.add("d3"); },
    "zakończona w Allegro": () => otw("d4", "wszystkie"),
    // Reklamacje
    "lista (sortowanie i filtry)": () => { s.sort = "termin"; },
    "termin za 2 dni": () => otw("r2"),
    "wątek z wadą": () => otw("r1"),
    "okno uznania bez odesłania": () => { otworzUznaj(otw("r1")); },
    "okno z odesłaniem (darmowy zwrot dostępny)": () => { const w = otw("r1"); otworzUznaj(w, { rozw: "zwrot", odsyl: true, sposob: "RETURN_ALLEGRO_FREE_RETURN" }); s.fokus = "ods-tak"; },
    "darmowy zwrot niedostępny": () => { const w = otw("r2"); otworzUznaj(w, { odsyl: true, sposob: "RETURN_REQUIRED_SELLER_LABEL" }); s.fokus = "ods-tak"; },
    "okno z odesłaniem (nasza etykieta)": () => { const w = otw("r2"); otworzUznaj(w, { rozw: "zwrot", odsyl: true, sposob: "RETURN_REQUIRED_SELLER_LABEL", plik: "etykieta-zwrotna-dpd.pdf" }); s.fokus = "ok-wyslij"; },
    "okno: jak zwrot w 30 dni": () => { otworzUznaj(otw("r3"), { szablonD: true, rozw: "zwrot", odsyl: true, sposob: "RETURN_ALLEGRO_FREE_RETURN" }); s.fokus = "o-jak30"; },
    "przypomnienie po terminie decyzji": () => { otw("r2"); s.pop = { id: "r2", data: true, dataV: "2026-12-18" }; s.fokus = "pp-data-ok"; },
    "przypomnienie wypada dziś": () => {
      const w = otw("r2"), r = w.reklamacja;
      r.odeslanie = { sposob: "Nasza etykieta", kiedy: WYSLANO };
      wyslanoW(w, "Dzień dobry,\n\nbardzo przepraszamy za wadę butów. Prosimy o odesłanie butów z etykietą zwrotną, którą dołączamy do tej wiadomości. Przesyłka jest na nasz koszt. Po otrzymaniu butów uznamy reklamację i zwrócimy całą kwotę 189,99 zł.\n\nPozdrawiamy\nKama Obuwie");
      w.wiadomosci.at(-1).zalaczniki = [{ nazwa: "etykieta-zwrotna-dpd.pdf", typ: "pdf", rozmiar: "48 kB" }];
      w.stan = "przypomnienie";
      w.przypomnienie = { data: F.DZIS, notatka: `Decyzja po otrzymaniu butów, termin ${dm(r.termin)}.` };
      s.domk.r2 = { ostrz: true, gotowe: `Prośba o odesłanie wysłana. Przypomnienie: dziś, bo termin decyzji to ${tydz(r.termin)}. Buty mogą nie dotrzeć przed terminem.` };
    },
    "po uznaniu: „Zwróć wpłatę”": () => {
      const w = otw("r1"), r = w.reklamacja;
      r.odeslanie = { sposob: "Nie prosimy o odesłanie", kiedy: WYSLANO };
      r.decyzja = { rozwiazanie: "Zwrot wpłaty", kiedy: WYSLANO };
      w.allegroStatus = "Uznana";
      wyslanoW(w, "Dzień dobry,\n\nbardzo przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy całą kwotę 249,99 zł. Butów nie trzeba odsyłać.\n\nPozdrawiamy\nKama Obuwie");
      s.domk.r1 = { wybor: true, tytul: `Reklamacja uznana o ${godz(WYSLANO)}.`, zwrotTu: true };
      s.wyslane.add("r1");
    },
    "zamówienie ma już zwrot (Sales Center)": () => otw("r4"),
    "częściowa porażka „Dokończ”": () => otw("r5"),
    "rozwiązana bez decyzji z ostrzeżeniem": () => {
      // W D reklamacji bez decyzji nie da się oznaczyć „Rozwiązane” (§7 pkt 5). Najbliższy przypadek:
      // sprawa „odłożona” przypomnieniem po terminie, bez decyzji, z terminem za 2 dni.
      const w = otw("r2");
      wyslanoW(w, "Dzień dobry, sprawdzamy u producenta, czy zamek da się wymienić, i wrócimy z decyzją. Pozdrawiamy, Kama Obuwie", "Anna", "2026-12-03T11:38");
      w.stan = "przypomnienie";
      w.przypomnienie = { data: "2026-12-18", notatka: "Czekamy na producenta w sprawie zamka." };
      w.notatka = { tekst: "Czekamy na producenta w sprawie zamka.", kto: "Anna", kiedy: "2026-12-03T11:40" };
    },
    "rozwiązane niedostępne bez decyzji": () => { const w = otw("r1"); wyslanoW(w, ed(w).tekst); s.domk.r1 = { wybor: true }; s.wyslane.add("r1"); s.fokus = "dk-roz"; },
    // Wskaźnik
    "nic nie czeka": () => nieCzeka(),
    "kilka spraw": () => { const r = watek("r2").reklamacja; r.zlozono = "2026-12-07"; r.termin = "2026-12-21"; },
    "pilna reklamacja": () => {},
    "rozwinięty podgląd": () => { s.wsk.otwarty = true; },
    "brak aktualnych danych z Allegro": () => { s.wsk.stare = true; s.wsk.otwarty = true; },
    // Ustawienia
    "lista szablonów ze statystyką": () => {},
    "edycja wariantu": () => { const v = szablon("E").warianty[0]; s.ust.edycja = { sz: "E", war: v.id, nazwa: v.nazwa, tekst: v.tekst, wybor: v.wybor, blad: null }; },
    "nieznane pole danych": () => {
      const v = szablon("E").warianty[0];
      const t = v.tekst.replace(" …", " Kolejna dostawa: {dostepny_od}. …");
      s.ust.edycja = { sz: "E", war: v.id, nazwa: v.nazwa, tekst: t, wybor: v.wybor, blad: "Nieznane pole {dostepny_od}. Usuń je albo wstaw pole z listy poniżej. Bez tego nie zapiszemy." };
    },
    "zmiana zapisana": () => {
      const sz = szablon("E"), v = sz.warianty[0];
      v.tekst = v.tekst.replace(" …", " Zamówienia opłacone do 13:00 wysyłamy tego samego dnia. …");
      v.zmiana = { kto: "Ty", kiedy: WYSLANO };
      v.statystyka = { wyslane: 0, bezZmian: 0, poprawione: 0, odNowa: 0 };
      sz.aktualizacja = { kto: "Ty", kiedy: WYSLANO };
      s.ust.zapisano = { sz: "E", war: "E1" };
    },
    "lista zasad": () => {},
    edycja: () => { s.ust.edZas = { id: "z1", tekst: s.ust.zasady[0].tekst }; },
  };

  // ---------- Start ----------

  function slug(t) {
    return t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  function zacznij() {
    ekran = document.querySelector("[data-screen].mockup-active").dataset.screen;
    root = document.querySelector("[data-screen].mockup-active [data-when].mockup-active");
    stanM = root.dataset.when;
    document.querySelectorAll("[data-screen] [data-when]").forEach((p) => { if (p !== root) p.replaceChildren(); });
    if (zywe && s) {
      zywe = false;
      if (EKRAN_ZAKL[ekran]) s.zakl = EKRAN_ZAKL[ekran];
      s.pop = null;
      rysuj();
      window.scrollTo(0, 0);
      return;
    }
    zywe = false;
    s = nowyStan();
    SCENY[stanM]?.();
    rysuj();
    root.querySelector(".edycja, .zasada .textarea")?.scrollIntoView({ block: "center" });
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (new URLSearchParams(location.search).has("jasny")) document.documentElement.classList.add("light");
    // Adres „#ekran/stan” otwiera stan (kit projektu obsługuje tylko „#ekran”).
    const [e, st] = decodeURIComponent(location.hash.slice(1)).split("/");
    if (st) {
      const bEkran = [...document.querySelectorAll(".mockup-toolbar button")].find((b) => slug(b.textContent) === e);
      bEkran?.click();
      const sekcja = document.querySelector("[data-screen].mockup-active");
      [...sekcja.querySelectorAll(".mockup-states button")].find((b) => slug(b.textContent) === st)?.click();
      history.replaceState(null, "", `#${e}/${st}`);
    }
    zacznij();
    document.addEventListener("mockup:screen", zacznij);
    document.addEventListener("click", (ev) => {
      const sb = ev.target.closest(".mockup-states button");
      if (sb) {
        zywe = false;
        zacznij();
        history.replaceState(null, "", `#${slug(ekran)}/${slug(sb.textContent)}`);
        return;
      }
      if (ev.target.closest(".mockup-toolbar")) return;
      const b = ev.target.closest("[data-co]");
      // Klik poza podglądem albo okienkiem przypomnienia zamyka je.
      let zmiana = false;
      if (s.wsk.otwarty && !ev.target.closest(".podglad, [data-co='wsk']")) { s.wsk.otwarty = false; zmiana = true; }
      if (s.pop && !ev.target.closest(".s-akcje .popover, [data-co='przypomnij']")) { s.pop = null; zmiana = true; }
      if (!b || b.matches("input, select, textarea")) { if (zmiana) rysuj(); return; }
      if (b.matches("a, button")) ev.preventDefault();
      if (AKCJE[b.dataset.co]) AKCJE[b.dataset.co](b, ev);
      else if (zmiana) rysuj();
    });
    document.addEventListener("input", wpis);
    document.addEventListener("change", zmiana);
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && ev.target.dataset?.co === "ai-prompt") { ev.preventDefault(); poprawAi(ev.target.dataset.gdzie); return; }
      if (ev.key !== "Escape") return;
      if (s.okno) { s.okno = null; s.fokus = "uznaj"; rysuj(); }
      else if (s.pop) { const id = s.pop.id; s.pop = null; s.fokus = `prz-${id}`; rysuj(); }
      else if (s.wsk.otwarty || s.menu) { s.wsk.otwarty = false; s.menu = false; s.fokus = "wsk"; rysuj(); }
    });
  });
})();
