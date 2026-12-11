// Wspólne dane makiet F9 (fikcyjne). Ładuj po mockup.js, przed skryptem wariantu. Wynik: window.F9.
//
// F9.akcje(): nowa kopia listy akcji, od najnowszej. Każdy wariant zmienia ją po swojemu.
//   id, rodzaj (klucz F9.RODZAJE), tytul, autor ("Ty" | "Anna" | "Kasia" | "System"), kiedy, data (do sortowania)
//   stan: "nieudana" | "trwa" | "udana" | "zatrzymana" | "zalatwiona"
//   wynik?: { tekst } przycisk wyniku, np. „Pobierz 10 etykiet”
//   zalatwil?: { kto, kiedy }            zatrzymal?: { kto, kiedy }
//   powtorzenia?: liczba awarii z rzędu (tylko System)
//   grupy?: kolejność grup (kolory w wystawianiu)
//   elementy: [{ id, nazwa, opis?, grupa?, kolor?, stan, powod?, proby?, popraw?, usluga?, ryzyko?, akcjaFunkcji? }]
//     stan: "czeka" | "wtoku" | "ponawianie" | "udany" | "ostrzezenie" | "dane" | "przejsciowy" | "sprawdz" | "pominiety"
//       dane         = nieudany, błąd danych: popraw = tekst przycisku „Popraw…”, potem „Ponów”
//       przejsciowy  = nieudany po 3 próbach: „Ponów”
//       sprawdz      = „Wymaga sprawdzenia”: usluga = tekst linku, ryzyko = czym grozi powtórka
//       ostrzezenie  = udany, ale coś zostało do zrobienia: akcjaFunkcji = tekst przycisku
// F9.akcja(id)             nowa kopia jednej akcji, także z F9.SCENARIUSZE
// F9.SCENARIUSZE           dodatkowe akcje do stanów makiety: „wiele” (100 nieudanych), „wystawianieTrwa”, „wystawianieUdane”, „ostrzezenie”
// F9.licz(akcja)           { razem, gotowe, udane, nieudane, sprawdz, pominiete, czeka, wtoku }
// F9.koniec(stan)          czy element ma już wynik
// F9.foto(kolor), F9.ikona(nazwa, klasy), F9.JA, F9.DZIS
(() => {
  const RODZAJE = {
    wystawianie: "Wystawianie",
    tlo: "Usuwanie tła",
    wyroznienia: "Wyróżnienia",
    etykiety: "Etykiety",
    zestawy: "Zestawy",
    ceny: "Zmiana cen",
    system: "Zadania automatyczne",
  };

  const el = (id, nazwa, stan, reszta = {}) => ({ id, nazwa, stan, ...reszta });

  // Wystawianie: kolor → rozmiary na Allegro i jeden wpis w Merchant Center.
  const wystawianie = (kolory, wyjatki = {}, domyslny = "udany") =>
    Object.entries(kolory).flatMap(([kolor, rozmiary]) => [
      ...rozmiary.map((r) => el(`${kolor}-${r}`, `Rozmiar ${r}`, domyslny, { grupa: kolor, kolor, opis: "oferta Allegro", ...wyjatki[`${kolor}-${r}`] })),
      el(`${kolor}-gmc`, "Merchant Center", domyslny, { grupa: kolor, kolor, opis: "wpis w Google", ...wyjatki[`${kolor}-gmc`] }),
    ]);

  const SNEAKERSY = { czarny: ["36", "37", "38", "39", "40"], biały: ["36", "37", "38", "39", "40"], różowy: ["36", "37", "38", "39", "40"] };

  const zamowienia = (numery, wyjatki = {}) =>
    numery.map((n) => el(n, `Zamówienie ${n}`, "udany", { opis: "Paczkomat, gabaryt B", ...wyjatki[n] }));

  const modele = [
    ["Sneakersy damskie Lavora 2214", "biały"], ["Botki damskie Lavora 8031", "czarny"], ["Trampki męskie Big Star KK174", "granatowy"],
    ["Kapcie domowe Befado 235D", "szary"], ["Śniegowce dziecięce Kornecki 6512", "różowy"], ["Półbuty męskie Wojas 10063", "brązowy"],
    ["Kozaki damskie Lavora 9120", "czarny"], ["Trzewiki dziecięce Bartek 11703", "granatowy"], ["Mokasyny damskie Lavora 4417", "beżowy"],
    ["Buty trekkingowe Alpinex 702", "zielony"],
  ];
  const rozmiary = ["37", "38", "39"];
  const oferty = (ile, stan) =>
    Array.from({ length: ile }, (_, i) => {
      const [model, kolor] = modele[i % modele.length];
      const r = rozmiary[Math.floor(i / modele.length) % rozmiary.length];
      return el(`o${i + 1}`, model, stan(i), { kolor, opis: `${kolor}, rozmiar ${r}` });
    });

  const LISTA = () => [
    {
      id: "wyst-1", rodzaj: "wystawianie", tytul: "Sneakersy damskie Lavora 2231", autor: "Anna", kiedy: "dziś, 10:12", data: "2026-12-11T10:12", stan: "nieudana",
      grupy: ["czarny", "biały", "różowy"],
      elementy: wystawianie(SNEAKERSY, {
        "czarny-39": { stan: "dane", powod: "Allegro odrzuciło ofertę: cena nie może być niższa niż 1,00 zł", popraw: "Popraw cenę" },
        "biały-gmc": { stan: "przejsciowy", powod: "Google nie odpowiedziało", proby: 3 },
        "różowy-37": { stan: "sprawdz", powod: "Allegro nie potwierdziło, czy oferta powstała", usluga: "Szukaj na Allegro", ryzyko: "Jeśli oferta już istnieje, powstanie druga taka sama." },
      }),
    },
    {
      id: "etyk-1", rodzaj: "etykiety", tytul: "Etykiety InPost", autor: "Ty", kiedy: "dziś, 9:42", data: "2026-12-11T09:42", stan: "nieudana",
      wynik: { tekst: "Pobierz 10 etykiet" },
      elementy: zamowienia(["K7MPX24", "B4TRW94", "H9DQS64", "R3VNC84", "W6JYL44", "T2KLM71", "P8ZXD35", "N5QWE12", "C1HGF96", "M4BVR58", "Y7TTA20", "D3SKU67"], {
        H9DQS64: { stan: "dane", powod: "InPost odrzucił przesyłkę: nieprawidłowy numer telefonu odbiorcy", popraw: "Popraw zamówienie" },
        N5QWE12: { stan: "sprawdz", powod: "InPost nie potwierdził, czy przesyłka powstała", usluga: "Otwórz w InPost", ryzyko: "Jeśli przesyłka już istnieje, zapłacisz za drugą." },
      }),
    },
    {
      id: "sys-1", rodzaj: "system", tytul: "Synchronizacja ofert z Allegro", autor: "System", kiedy: "dziś, 3:00", data: "2026-12-11T03:00", stan: "nieudana", powtorzenia: 3,
      elementy: [el("sync", "Pobranie ofert z Allegro", "przejsciowy", { powod: "Allegro nie odpowiedziało. Trzecia noc z rzędu, od 9.12.", proby: 3 })],
    },
    {
      id: "wyr-1", rodzaj: "wyroznienia", tytul: "Wyróżnienia na Allegro", autor: "Ty", kiedy: "dziś, 10:18", data: "2026-12-11T10:18", stan: "trwa",
      elementy: oferty(30, (i) => (i < 13 ? "udany" : i === 13 ? "dane" : i === 14 ? "ponawianie" : i < 18 ? "wtoku" : "czeka")).map((e, i) =>
        i === 13 ? { ...e, powod: "Allegro odrzuciło wyróżnienie: oferta jest zakończona", popraw: "Otwórz ofertę" }
          : i === 14 ? { ...e, powod: "Allegro nie odpowiedziało. Druga próba za 40 s", proby: 1 } : e),
    },
    {
      id: "tlo-1", rodzaj: "tlo", tytul: "Import zdjęć z 11.12, 4 modele", autor: "Kasia", kiedy: "dziś, 10:15", data: "2026-12-11T10:15", stan: "trwa",
      grupy: ["czarny", "biały"],
      elementy: Array.from({ length: 46 }, (_, i) => el(`z${i + 1}`, `IMG_${4120 + i}.jpg`, i < 31 ? "udany" : i < 34 ? "wtoku" : "czeka", { grupa: i % 2 ? "biały" : "czarny", kolor: i % 2 ? "biały" : "czarny" })),
    },
    {
      id: "wyst-2", rodzaj: "wystawianie", tytul: "Botki damskie Lavora 8031", autor: "Ty", kiedy: "dziś, 9:12", data: "2026-12-11T09:12", stan: "udana",
      grupy: ["czarny", "beżowy"], elementy: wystawianie({ czarny: ["36", "37", "38", "39"], beżowy: ["37", "38", "39"] }),
    },
    {
      id: "wyr-2", rodzaj: "wyroznienia", tytul: "Wyróżnienia na Allegro", autor: "Anna", kiedy: "wczoraj, 14:30", data: "2026-12-10T14:30", stan: "zatrzymana", zatrzymal: { kto: "Anna", kiedy: "wczoraj, 14:31" },
      elementy: oferty(20, (i) => (i < 8 ? "udany" : "pominiety")),
    },
    {
      id: "ceny-1", rodzaj: "ceny", tytul: "Zmiana cen: Kozaki damskie Lavora 9120", autor: "Kasia", kiedy: "wczoraj, 12:05", data: "2026-12-10T12:05", stan: "udana",
      elementy: ["36", "37", "38", "39", "40", "41"].map((r) => el(`c${r}`, `Rozmiar ${r}`, "udany", { opis: "249,99 zł → 229,99 zł", kolor: "czarny" })),
    },
    {
      id: "zest-1", rodzaj: "zestawy", tytul: "Publikacja zestawów", autor: "Anna", kiedy: "9.12, 11:20", data: "2026-12-09T11:20", stan: "zalatwiona", zalatwil: { kto: "Kasia", kiedy: "9.12, 13:02" },
      elementy: oferty(7, (i) => (i === 4 ? "dane" : "udany")).map((e, i) => (i === 4 ? { ...e, powod: "Allegro odrzuciło zestaw: za mało aktywnych ofert", popraw: "Otwórz zestaw" } : e)),
    },
    {
      id: "etyk-2", rodzaj: "etykiety", tytul: "Etykiety InPost", autor: "Kasia", kiedy: "8.12, 10:03", data: "2026-12-08T10:03", stan: "udana", wynik: { tekst: "Pobierz 9 etykiet" },
      elementy: zamowienia(["A2PLK83", "F6RTY41", "G9MNB27", "J4VCX75", "L8QAZ19", "S1EDC62", "U5RFV38", "X3TGB94", "Z7YHN50"]),
    },
  ];

  const SCENARIUSZE = {
    // Krótka awaria Allegro w trakcie dużej akcji.
    wiele: () => ({
      id: "wiele", rodzaj: "wyroznienia", tytul: "Wyróżnienia na Allegro", autor: "Anna", kiedy: "dziś, 10:05", data: "2026-12-11T10:05", stan: "nieudana",
      elementy: oferty(100, (i) => (i % 50 === 0 ? "dane" : "przejsciowy")).map((e, i) =>
        i % 50 === 0 ? { ...e, powod: "Allegro odrzuciło wyróżnienie: oferta jest zakończona", popraw: "Otwórz ofertę" } : { ...e, powod: "Allegro nie odpowiedziało", proby: 3 }),
    }),
    wystawianieTrwa: () => ({
      ...LISTA()[0], autor: "Ty", kiedy: "dziś, 10:19", data: "2026-12-11T10:19", stan: "trwa",
      elementy: wystawianie(SNEAKERSY).map((e, i) => ({ ...e, stan: i < 7 ? "udany" : i < 9 ? "wtoku" : "czeka" })),
    }),
    wystawianieUdane: () => ({ ...LISTA()[0], autor: "Ty", stan: "udana", elementy: wystawianie(SNEAKERSY) }),
    // Wyróżnienie włączone, ale odnowi się płatnie.
    ostrzezenie: () => ({
      id: "ostrz", rodzaj: "wyroznienia", tytul: "Wyróżnienia na Allegro", autor: "Ty", kiedy: "dziś, 9:50", data: "2026-12-11T09:50", stan: "nieudana",
      elementy: oferty(8, (i) => (i === 2 ? "ostrzezenie" : "udany")).map((e, i) => (i === 2 ? { ...e, powod: "Włączone, ale odnowi się płatnie 21.12 za 5,90 zł", akcjaFunkcji: "Ponów wyłączenie odnowienia" } : e)),
    }),
  };

  const NIEUDANE = ["dane", "przejsciowy", "sprawdz", "ostrzezenie"];
  const W_TOKU = ["czeka", "wtoku", "ponawianie"];
  const ile = (a, ...stany) => a.elementy.filter((e) => stany.includes(e.stan)).length;
  const licz = (a) => ({
    razem: a.elementy.length,
    gotowe: a.elementy.length - ile(a, ...W_TOKU),
    udane: ile(a, "udany", "ostrzezenie"),
    nieudane: ile(a, ...NIEUDANE),
    sprawdz: ile(a, "sprawdz"),
    pominiete: ile(a, "pominiety"),
    czeka: ile(a, "czeka", "ponawianie"),
    wtoku: ile(a, "wtoku"),
  });

  const HEX = {
    biały: "#f1efe9", czarny: "#2b2b2e", beżowy: "#d3bd98", różowy: "#e79ab4", granatowy: "#2f4370", brązowy: "#7b4f31", zielony: "#5d8460", szary: "#8d9096",
  };
  const foto = (kolor) => `<svg viewBox="0 0 128 112" role="img" aria-label="But, ${kolor ?? "bez koloru"}"><rect width="128" height="112" fill="#fff"/>
    <path d="M22 78c-2-14 2-28 8-36 5 5 17 6 24 1l20 18c9 7 25 8 31 14 3 3 3 7 2 10H24c-1 0-2-3-2-7z" fill="${HEX[kolor] ?? HEX.szary}" stroke="#0005"/>
    <path d="M20 84h88c2 4 0 9-5 9H25c-4 0-6-5-5-9z" fill="#f4f2ee" stroke="#0004"/></svg>`;
  const ikona = (nazwa, klasy = "") => `<svg class="icon ${klasy}" aria-hidden="true"><use href="../../../shared/icons.svg#i-${nazwa}"/></svg>`;

  window.F9 = {
    RODZAJE, SCENARIUSZE, NIEUDANE, W_TOKU, licz, foto, ikona, JA: "Ty", DZIS: "2026-12-11",
    koniec: (stan) => !W_TOKU.includes(stan),
    akcje: LISTA,
    akcja: (id) => SCENARIUSZE[id]?.() ?? LISTA().find((a) => a.id === id),
  };
})();
