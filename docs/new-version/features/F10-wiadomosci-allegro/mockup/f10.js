// Wspólne dane makiet F10 (fikcyjne). Ładuj po mockup.js, przed skryptem wariantu. Wynik: window.F10.
// Agent wariantu nie zmienia tego pliku. Własne dane dopisuje w swoim pliku .js.
//
// F10.watki(): nowa kopia wszystkich wątków. Pola wątku:
//   id, zakladka: "wiadomosci" | "dyskusje" | "reklamacje"
//   zrodlo: "messaging" (wiadomość, problem z zakupem) | "issues" (starsza dyskusja, reklamacja)
//   login, temat, powod (tekst dla człowieka), powodKod (kod Allegro albo null)
//   ofertaId?, zamowienieId?            klucze do F10.OFERTY i F10.ZAMOWIENIA
//   stan: "do_odpowiedzi" | "przypomnienie" | "rozwiazane" | "nie_wymaga" | "zakonczone"   (stan u nas, spec §3.4)
//   allegroStatus: tekst statusu w Allegro, np. „Otwarta”, „Zgłoszona”, „Uznana”, „Zamknięta”
//   ostatnia: { kiedy (ISO), od: "kupujacy" | "my" }
//   przypomnienie?: { data (ISO dnia), notatka }      notatka?: { tekst, kto, kiedy }
//   otwartyPrzez?: "Anna"               ktoś inny ma otwarty wątek
//   termin24h?: ISO                     dyskusja: termin pierwszej odpowiedzi (24 h roboczych)
//   reklamacja?: { zlozono, termin (decisionDueDate), oczekiwanie, podstawa, darmowyZwrot (isFreeReturnAvailable),
//                  decyzja: null | { rozwiazanie, kwota?, kiedy }, odeslanie: null | { sposob, kiedy },
//                  czesciowa?: "odeslanie_bez_decyzji" (stan „Dokończ”) }
//   zwrotWplaty?: { mozliwy: false, powod, kwota }   „Zwróć wpłatę” niedostępne: zamówienie ma już zwrot (link do Sales Center)
//   wiadomosci: [{ od: "kupujacy" | "my" | "allegro", kto?, kiedy, tekst, zalaczniki?: [{ nazwa, typ: "jpg" | "pdf", rozmiar }] }]
//   propozycja: stan propozycji AI (spec §3.5):
//     { stan: "gotowa" | "pytania" | "wybor" | "bez_szablonu" | "generowanie" | "blad" | "limit",
//       szablon?, wariant?, skad?: "dane" | "czlowiek", uzasadnienie?: „z danych: …”,
//       wartosci?: { nazwa pola: wartość }  wartości wstawione przez kod (do podświetlenia i porównania z kontekstem),
//       tekst?, tekst2? (po „Wygeneruj ponownie” albo „Popraw promptem”),
//       pytania?: [{ pytanie, przyklad }], tekstPoPytaniach?,
//       warianty?: [{ id, nazwa, tekst }]   (stan „wybor”: człowiek wybiera),
//       powod? (stan „blad”) }
//
// F10.OFERTY[id]: { marka, kodProducenta, sku, nazwa, kolor, cena, rozmiary: { "38": 2, … } (stan), dlugosciWkladek: { "38": 24.5 } }
// F10.ZAMOWIENIA[id]: { numer (skrót do wyświetlenia), data, imie, pozycje: [{ nazwa, rozmiar, ilosc, cena, status }],
//   wysylka: { przewoznik, numer, status, kiedy }, zwroty: [{ kwota, data, numer, czego }] , smart }
// F10.szablony(): kopia szablonów A–F: { id, nazwa, zakladki, opis, aktualizacja: { kto, kiedy },
//   warianty: [{ id, nazwa, wybor: "dane" | "czlowiek", regula?, tekst, statystyka: { wyslane, bezZmian, poprawione, odNowa } }] }
// F10.zasady(): kopia zasad dla AI: [{ id, tekst, kto, kiedy }]
// F10.POLA[zakladka]: pola danych dozwolone w szablonach, np. {kwota_zwrotu}. Pole spoza listy = błąd zapisu.
// F10.ODESLANIE: sposoby odesłania w oknie uznania (kod Allegro, etykieta, opis)
// F10.wskaznik(watki): { liczba, pilne, podglad (do 6 pozycji, kolejność ze spec §3.2) }
// F10.foto(kolor), F10.ikona(nazwa, klasy), F10.JA = "Ty", F10.DZIS = "2026-12-14", F10.TERAZ = "2026-12-14T10:20"
(() => {
  const OFERTY = {
    "17845521093": {
      marka: "Venezia", kodProducenta: "VNZ-SNK-2041", sku: "VEN-SNK2041-BIA",
      nazwa: "Sneakersy damskie skórzane białe na grubej podeszwie Venezia",
      kolor: "biały",
      cena: "249,99 zł",
      rozmiary: { 36: 1, 37: 3, 38: 2, 39: 0, 40: 1, 41: 0 },
      dlugosciWkladek: { 36: 23.5, 37: 24, 38: 24.5, 39: 25.5, 40: 26, 41: 26.5 },
    },
    "17845530218": {
      marka: "Lasso", kodProducenta: "LS-TRZ-7730", sku: "LAS-TRZ7730-BRA",
      nazwa: "Trzewiki męskie skórzane ocieplane brązowe Lasso",
      kolor: "brązowy",
      cena: "319,00 zł",
      rozmiary: { 41: 2, 42: 1, 43: 1, 44: 0, 45: 1, 46: 0 },
      dlugosciWkladek: { 41: 27, 42: 27.5, 43: 28.5, 44: 29, 45: 30, 46: 30.5 },
    },
    "17845544870": {
      marka: "Bartek", kodProducenta: "BRT-11782", sku: "BAR-11782-GRA",
      nazwa: "Kozaki dziecięce zimowe ocieplane granatowe z odblaskiem",
      kolor: "granatowy",
      cena: "159,99 zł",
      rozmiary: { 27: 2, 28: 1, 29: 3, 30: 0, 31: 2, 32: 1 },
      dlugosciWkladek: { 27: 17.5, 28: 18, 29: 18.5, 30: 19.5, 31: 20, 32: 20.5 },
    },
    "17845561102": {
      marka: "Sergio Leone", kodProducenta: "SL-BT-552", sku: "SER-BT552-CZA",
      nazwa: "Botki damskie na słupku zamszowe czarne z suwakiem",
      kolor: "czarny",
      cena: "189,99 zł",
      rozmiary: { 36: 0, 37: 1, 38: 0, 39: 2, 40: 0, 41: 0 },
      dlugosciWkladek: { 36: 23.5, 37: 24, 38: 24.5, 39: 25.5, 40: 26, 41: 26.5 },
    },
    "17845579934": {
      marka: "Lasocki Kids", kodProducenta: "CI12-2655-01", sku: "LAK-26550-SZA",
      nazwa: "Półbuty dziecięce sznurowane skórzane szare",
      kolor: "szary",
      cena: "119,99 zł",
      rozmiary: { 25: 1, 26: 0, 27: 2, 28: 1 },
      dlugosciWkladek: { 25: 16.5, 26: 17, 27: 17.5, 28: 18 },
    },
    "17845582240": {
      marka: "Venezia", kodProducenta: "VNZ-KOZ-0918", sku: "VEN-KOZ0918-CZA",
      nazwa: "Kozaki damskie skórzane za kolano czarne na płaskiej podeszwie",
      kolor: "czarny",
      cena: "359,00 zł",
      rozmiary: { 37: 1, 38: 2, 39: 1, 40: 0 },
      dlugosciWkladek: { 37: 24, 38: 24.5, 39: 25.5, 40: 26 },
    },
  };

  const ZAMOWIENIA = {
    z1: {
      numer: "7f3c2a91", data: "2026-12-09", imie: "Aleksandra", smart: true,
      pozycje: [{ nazwa: OFERTY["17845521093"].nazwa, rozmiar: "37", ilosc: 1, cena: "249,99 zł", status: "wysłane" }],
      wysylka: { przewoznik: "InPost Paczkomat", numer: "620133489201774412337761", status: "doręczona", kiedy: "2026-12-11" },
      zwroty: [],
    },
    z2: {
      numer: "b81e04c7", data: "2026-11-28", imie: "Marta", smart: true,
      pozycje: [{ nazwa: OFERTY["17845561102"].nazwa, rozmiar: "38", ilosc: 1, cena: "189,99 zł", status: "anulowane" }],
      wysylka: null,
      zwroty: [{ kwota: "189,99 zł", data: "2026-12-03", numer: "ZW-4471-2026", czego: "całe zamówienie (brak rozmiaru)" }],
    },
    z3: {
      numer: "c0d9551e", data: "2026-12-05", imie: "Joanna", smart: true,
      pozycje: [
        { nazwa: OFERTY["17845579934"].nazwa, rozmiar: "26", ilosc: 1, cena: "119,99 zł", status: "anulowane, brak na stanie" },
        { nazwa: OFERTY["17845579934"].nazwa, rozmiar: "27", ilosc: 1, cena: "119,99 zł", status: "wysłane" },
      ],
      wysylka: { przewoznik: "InPost Paczkomat", numer: "620133489201774412339902", status: "doręczona", kiedy: "2026-12-09" },
      zwroty: [{ kwota: "119,99 zł", data: "2026-12-06", numer: "ZW-4502-2026", czego: "rozmiar 26 (brak na stanie)" }],
    },
    z4: {
      numer: "4ae7f012", data: "2026-11-20", imie: "Krzysztof", smart: false,
      pozycje: [{ nazwa: OFERTY["17845530218"].nazwa, rozmiar: "43", ilosc: 1, cena: "319,00 zł", status: "wysłane" }],
      wysylka: { przewoznik: "DPD", numer: "1000634988211U", status: "w drodze od 8 dni", kiedy: "2026-11-21" },
      zwroty: [],
    },
    z5: {
      numer: "e5b2c38d", data: "2026-11-02", imie: "Ewa", smart: true,
      pozycje: [{ nazwa: OFERTY["17845582240"].nazwa, rozmiar: "38", ilosc: 1, cena: "359,00 zł", status: "wysłane" }],
      wysylka: { przewoznik: "InPost Paczkomat", numer: "620133489201774412301145", status: "doręczona", kiedy: "2026-11-04" },
      zwroty: [],
    },
    z6: {
      numer: "91fd60a4", data: "2026-11-10", imie: "Dominika", smart: false,
      pozycje: [{ nazwa: OFERTY["17845561102"].nazwa, rozmiar: "39", ilosc: 1, cena: "189,99 zł", status: "wysłane" }],
      wysylka: { przewoznik: "DPD", numer: "1000634990412U", status: "doręczona", kiedy: "2026-11-13" },
      zwroty: [],
    },
    z7: {
      numer: "38c1aa5f", data: "2026-12-04", imie: "Natalia", smart: true,
      pozycje: [{ nazwa: OFERTY["17845521093"].nazwa, rozmiar: "39", ilosc: 1, cena: "249,99 zł", status: "wysłane" }],
      wysylka: { przewoznik: "InPost Paczkomat", numer: "620133489201774412340018", status: "doręczona", kiedy: "2026-12-07" },
      zwroty: [],
    },
    z8: {
      numer: "d7702be3", data: "2026-11-24", imie: "Paweł", smart: true,
      pozycje: [
        { nazwa: OFERTY["17845530218"].nazwa, rozmiar: "42", ilosc: 1, cena: "319,00 zł", status: "anulowane, brak na stanie" },
        { nazwa: OFERTY["17845544870"].nazwa, rozmiar: "31", ilosc: 1, cena: "159,99 zł", status: "wysłane" },
      ],
      wysylka: { przewoznik: "InPost Paczkomat", numer: "620133489201774412322590", status: "doręczona", kiedy: "2026-11-27" },
      zwroty: [{ kwota: "319,00 zł", data: "2026-11-25", numer: "ZW-4398-2026", czego: "rozmiar 42 (brak na stanie)" }],
    },
    z9: {
      numer: "5c03e9b8", data: "2026-12-12", imie: "Piotr", smart: false,
      pozycje: [{ nazwa: OFERTY["17845530218"].nazwa, rozmiar: "45", ilosc: 1, cena: "319,00 zł", status: "do wysłania" }],
      wysylka: null,
      zwroty: [],
    },
    z10: {
      numer: "a61b7f20", data: "2026-12-08", imie: "Grzegorz", smart: false,
      pozycje: [{ nazwa: OFERTY["17845530218"].nazwa, rozmiar: "44", ilosc: 1, cena: "319,00 zł", status: "wysłane" }],
      wysylka: { przewoznik: "DPD", numer: "1000635001877U", status: "doręczona", kiedy: "2026-12-10" },
      zwroty: [],
    },
    z11: {
      numer: "f20c6d14", data: "2026-12-09", imie: "Ewa", smart: true,
      pozycje: [{ nazwa: OFERTY["17845582240"].nazwa, rozmiar: "38", ilosc: 1, cena: "359,00 zł", status: "wysłane" }],
      wysylka: { przewoznik: "InPost Paczkomat", numer: "620133489201774412344471", status: "doręczona", kiedy: "2026-12-11" },
      zwroty: [],
    },
  };

  const m = (od, kiedy, tekst, reszta = {}) => ({ od, kiedy, tekst, ...reszta });

  const WATKI = [
    // ——— Wiadomości ———
    {
      id: "w1", zakladka: "wiadomosci", zrodlo: "messaging", login: "ola_biega",
      temat: "Rozmiar 38", powod: "Pytanie o rozmiar", powodKod: null,
      ofertaId: "17845521093", zamowienieId: "z1",
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      ostatnia: { kiedy: "2026-12-14T09:42", od: "kupujacy" },
      wiadomosci: [
        m("kupujacy", "2026-12-14T09:42", "Dzien dobry, kupilam u Panstwa te sneakersy w 37 ale jednak sa troche za male w palcach. Czy jest jeszcze 38? Jak tak to chcialabym jeszcze jedna pare zamowic albo wymienic jak sie da. Pozdrawiam"),
      ],
      propozycja: {
        stan: "gotowa", szablon: "E", wariant: "E1", skad: "dane",
        uzasadnienie: "z danych: rozmiar 38 w tej ofercie, stan 2 szt.",
        wartosci: { rozmiar: "38", stan_rozmiaru: "dostępny" },
        tekst: "Dzień dobry,\n\ndziękujemy za wiadomość. Rozmiar 38 tych sneakersów jest obecnie dostępny, więc może Pani złożyć kolejne zamówienie bezpośrednio w ofercie.\n\nJeśli woli Pani wymianę obecnej pary, prosimy o zwrot butów w rozmiarze 37 przez formularz zwrotu Allegro i zakup rozmiaru 38. Wpłatę za zwróconą parę oddamy zaraz po jej otrzymaniu.\n\nPozdrawiamy\nKama Obuwie",
        tekst2: "Dzień dobry,\n\nrozmiar 38 jest dostępny. Najszybciej będzie złożyć nowe zamówienie w tej samej ofercie, a parę w rozmiarze 37 odesłać przez formularz zwrotu Allegro. Pieniądze za nią zwrócimy od razu po otrzymaniu paczki.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "w2", zakladka: "wiadomosci", zrodlo: "messaging", login: "tomek.k88",
      temat: "44?", powod: "Pytanie o rozmiar", powodKod: null,
      ofertaId: "17845530218", zamowienieId: null,
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      ostatnia: { kiedy: "2026-12-14T08:05", od: "kupujacy" },
      wiadomosci: [m("kupujacy", "2026-12-14T08:05", "czy bedzie 44? w ofercie nie ma a potrzebuje na prezent przed swietami")],
      propozycja: {
        stan: "gotowa", szablon: "E", wariant: "E2", skad: "dane",
        uzasadnienie: "z danych: rozmiar 44 w tej ofercie, stan 0 szt.",
        wartosci: { rozmiar: "44", stan_rozmiaru: "niedostępny" },
        tekst: "Dzień dobry,\n\ndziękujemy za zainteresowanie. Rozmiar 44 tych trzewików jest obecnie niedostępny. Nie mamy jeszcze terminu kolejnej dostawy, więc nie możemy obiecać, że zdąży przed świętami.\n\nPozdrawiamy\nKama Obuwie",
        tekst2: "Dzień dobry,\n\nniestety rozmiar 44 jest w tej chwili wyprzedany i nie znamy terminu dostawy. Jeśli rozmiar wróci, pojawi się w ofercie.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "w3", zakladka: "wiadomosci", zrodlo: "messaging", login: "mama_jasia",
      temat: "Wymiana kozaków", powod: "Wymiana rozmiaru", powodKod: null,
      ofertaId: "17845544870", zamowienieId: "z8",
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      otwartyPrzez: "Anna",
      ostatnia: { kiedy: "2026-12-13T19:31", od: "kupujacy" },
      wiadomosci: [
        m("kupujacy", "2026-12-13T19:31", "Dzień dobry, kozaki dla synka w rozmiarze 31 są za duże, czy mogę je wymienić na 30? Buty nie były noszone, tylko przymierzone w domu.", { zalaczniki: [{ nazwa: "kozaki.jpg", typ: "jpg", rozmiar: "1,2 MB" }] }),
      ],
      propozycja: {
        stan: "gotowa", szablon: "F", wariant: "F2", skad: "dane",
        uzasadnienie: "z danych: rozmiar 30 w tej ofercie, stan 0 szt. Zasada „Wymiana”",
        wartosci: { rozmiar_docelowy: "30", stan_rozmiaru: "niedostępny" },
        tekst: "Dzień dobry,\n\ndziękujemy za wiadomość. Wymiany robimy przez zwrot i nowy zakup, ale rozmiar 30 tych kozaków jest teraz niedostępny.\n\nMogą Państwo zwrócić buty przez formularz zwrotu Allegro w ciągu 30 dni od otrzymania. Wpłatę oddamy zaraz po otrzymaniu paczki.\n\nPozdrawiamy\nKama Obuwie",
        tekst2: "Dzień dobry,\n\nrozmiar 30 jest niestety wyprzedany, więc wymiana nie jest teraz możliwa. Buty mogą Państwo zwrócić przez formularz zwrotu Allegro (30 dni od otrzymania), a pieniądze oddamy po otrzymaniu paczki.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "w4", zakladka: "wiadomosci", zrodlo: "messaging", login: "kasia_zak",
      temat: "kiedy 41?", powod: "Pytanie o dostawę", powodKod: null,
      ofertaId: "17845521093", zamowienieId: null,
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      ostatnia: { kiedy: "2026-12-14T07:58", od: "kupujacy" },
      wiadomosci: [m("kupujacy", "2026-12-14T07:58", "Hej, kiedy bedzie 41 w tych bialych? Czekam juz 2 tygodnie i ciagle nie ma :(")],
      propozycja: {
        stan: "pytania",
        uzasadnienie: "brak danych o dostawie rozmiaru 41 w ofercie, zasadach i szablonach",
        pytania: [
          { pytanie: "Czy rozmiar 41 tych sneakersów będzie jeszcze dostępny?", przyklad: "tak, zamówiony u producenta" },
          { pytanie: "Jeśli tak, kiedy mniej więcej?", przyklad: "około 20 grudnia" },
        ],
        tekstPoPytaniach: "Dzień dobry,\n\ndziękujemy za cierpliwość. Rozmiar 41 tych sneakersów jest zamówiony u producenta i spodziewamy się go około 20 grudnia. Po dostawie pojawi się w ofercie.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "w5", zakladka: "wiadomosci", zrodlo: "messaging", login: "user_7731",
      temat: "Re: zamówienie", powod: "Podziękowanie", powodKod: null,
      ofertaId: null, zamowienieId: "z10",
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      ostatnia: { kiedy: "2026-12-12T16:10", od: "kupujacy" },
      wiadomosci: [
        m("my", "2026-12-11T12:02", "Dzień dobry, paczka została nadana, numer przesyłki DPD: 1000635001877U. Pozdrawiamy, Kama Obuwie", { kto: "Anna" }),
        m("kupujacy", "2026-12-12T16:10", "Dziękuję, dotarło wszystko ok"),
      ],
      propozycja: {
        stan: "bez_szablonu",
        uzasadnienie: "wiadomość nie zawiera pytania. Można oznaczyć „Nie wymaga odpowiedzi”",
        tekst: "Dzień dobry,\n\ndziękujemy za informację i życzymy wygodnego noszenia!\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "w6", zakladka: "wiadomosci", zrodlo: "messaging", login: "pmajewski",
      temat: "Faktura VAT", powod: "Faktura", powodKod: null,
      ofertaId: "17845530218", zamowienieId: "z9",
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      ostatnia: { kiedy: "2026-12-14T10:02", od: "kupujacy" },
      wiadomosci: [m("kupujacy", "2026-12-14T10:02", "Witam, zapomniałem zaznaczyć fakturę przy zakupie. Czy mogę prosić o fakturę VAT na firmę? NIP podam w kolejnej wiadomości.")],
      propozycja: {
        stan: "bez_szablonu", skad: null,
        uzasadnienie: "bez szablonu, na podstawie zasady „Faktura”",
        tekst: "Dzień dobry,\n\noczywiście, wystawimy fakturę VAT na firmę. Prosimy o podanie w odpowiedzi nazwy firmy, adresu i numeru NIP. Fakturę wyślemy w tej rozmowie w ciągu 2 dni roboczych.\n\nPozdrawiamy\nKama Obuwie",
        tekst2: "Dzień dobry,\n\nnie ma problemu. Prosimy o dane firmy (nazwa, adres, NIP), a fakturę prześlemy tutaj w ciągu 2 dni roboczych.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "w7", zakladka: "wiadomosci", zrodlo: "messaging", login: "zuza_k",
      temat: "Długość wkładki", powod: "Pytanie o rozmiar", powodKod: null,
      ofertaId: "17845582240", zamowienieId: null,
      stan: "rozwiazane", allegroStatus: "Otwarty",
      ostatnia: { kiedy: "2026-12-12T11:20", od: "my" },
      wiadomosci: [
        m("kupujacy", "2026-12-12T10:44", "Jaka jest długość wkładki w 39?"),
        m("my", "2026-12-12T11:20", "Dzień dobry, długość wkładki w rozmiarze 39 to 25,5 cm. Pozdrawiamy, Kama Obuwie", { kto: "Ty" }),
      ],
      propozycja: null,
    },
    {
      id: "w8", zakladka: "wiadomosci", zrodlo: "messaging", login: "bart_nowak",
      temat: "Kolor na żywo", powod: "Pytanie o produkt", powodKod: null,
      ofertaId: "17845561102", zamowienieId: null,
      stan: "przypomnienie", allegroStatus: "Otwarty",
      przypomnienie: { data: "2026-12-14", notatka: "Zrobić zdjęcie botek przy dziennym świetle i odesłać" },
      notatka: { tekst: "Zrobić zdjęcie botek przy dziennym świetle i odesłać", kto: "Anna", kiedy: "2026-12-11T15:05" },
      ostatnia: { kiedy: "2026-12-11T15:04", od: "my" },
      wiadomosci: [
        m("kupujacy", "2026-12-11T14:30", "Czy ta czerń to bardziej grafit? Na zdjęciu wygląda na szary."),
        m("my", "2026-12-11T15:04", "Dzień dobry, sprawdzimy i prześlemy zdjęcie przy dziennym świetle. Pozdrawiamy, Kama Obuwie", { kto: "Anna" }),
      ],
      propozycja: null,
    },

    // ——— Dyskusje ———
    {
      id: "d1", zakladka: "dyskusje", zrodlo: "messaging", login: "marta_lisowska",
      temat: "Brak zwrotu pieniędzy", powod: "Brak zwrotu wpłaty", powodKod: "NO_REFUND",
      ofertaId: "17845561102", zamowienieId: "z2",
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      termin24h: "2026-12-15T09:15",
      ostatnia: { kiedy: "2026-12-14T09:15", od: "kupujacy" },
      wiadomosci: [
        m("allegro", "2026-12-14T09:15", "Kupujący zgłosił problem z zakupem: Brak zwrotu pieniędzy po anulowaniu zamówienia."),
        m("kupujacy", "2026-12-14T09:15", "Zamówienie zostało anulowane 2 tygodnie temu i dalej nie mam pieniędzy na koncie!!! Dostałam tylko smsa że nie ma rozmiaru. Proszę o pilny zwrot 189,99 zł bo inaczej zgłoszę sprawę dalej."),
      ],
      propozycja: {
        stan: "gotowa", szablon: "A", wariant: "A1", skad: "dane",
        uzasadnienie: "z danych: pełny zwrot 189,99 zł z 3 grudnia (ZW-4471-2026)",
        wartosci: { kwota_zwrotu: "189,99 zł", data_zwrotu: "3 grudnia 2026", numer_zwrotu: "ZW-4471-2026" },
        tekst: "Dzień dobry,\n\nprzepraszamy za kłopot. Zwrot wpłaty w kwocie 189,99 zł wykonaliśmy 3 grudnia 2026 przez Allegro (numer zwrotu ZW-4471-2026). Pieniądze wracają tą samą drogą, którą była opłacona transakcja, więc mogą być widoczne na koncie albo w Allegro Pay z opóźnieniem zależnym od banku.\n\nJeśli środków nadal nie ma, prosimy o informację, sprawdzimy to z Allegro.\n\nPozdrawiamy\nKama Obuwie",
        tekst2: "Dzień dobry,\n\nbardzo przepraszamy, że informacja do Pani nie dotarła. Zwrot 189,99 zł został wykonany 3 grudnia 2026 przez Allegro (ZW-4471-2026), tą samą metodą, którą opłacono zamówienie. Jeśli nie widzi go Pani na koncie, prosimy o wiadomość, wyjaśnimy to z Allegro.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "d2", zakladka: "dyskusje", zrodlo: "messaging", login: "joanna.w",
      temat: "Brak produktu w przesyłce", powod: "Brak produktu w przesyłce", powodKod: "NO_PRODUCT_IN_THE_SHIPMENT",
      ofertaId: "17845579934", zamowienieId: "z3",
      stan: "do_odpowiedzi", allegroStatus: "Otwarty",
      termin24h: "2026-12-14T17:40",
      ostatnia: { kiedy: "2026-12-12T17:40", od: "kupujacy" },
      wiadomosci: [
        m("allegro", "2026-12-12T17:40", "Kupujący zgłosił problem z zakupem: Brak produktu w przesyłce."),
        m("kupujacy", "2026-12-12T17:40", "Otrzymałam tylko jedne buty w rozmiarze 27, brak butów w rozmiarze 26. Proszę o zwrot wpłaty albo dosłanie.", { zalaczniki: [{ nazwa: "paczka.jpg", typ: "jpg", rozmiar: "2,0 MB" }] }),
      ],
      propozycja: {
        stan: "wybor", szablon: "B", skad: "czlowiek",
        uzasadnienie: "w zamówieniu jest zwrot 119,99 zł z 6 grudnia za rozmiar 26, ale kupująca prosi też o dosłanie. Wybierz wariant",
        wartosci: { kwota_zwrotu: "119,99 zł", data_zwrotu: "6 grudnia 2026", rozmiar: "26" },
        warianty: [
          {
            id: "B1", nazwa: "Rozmiar niedostępny, zwrot był",
            tekst: "Dzień dobry,\n\nprzepraszamy za zamieszanie. Rozmiaru 26 zabrakło w magazynie, dlatego wysłaliśmy tylko rozmiar 27, a za rozmiar 26 zwróciliśmy 119,99 zł 6 grudnia 2026. Informację wysłaliśmy SMS-em na numer z zamówienia, ale widocznie nie dotarła.\n\nRozmiar 26 jest nadal niedostępny, więc nie możemy go dosłać.\n\nPozdrawiamy\nKama Obuwie",
          },
          {
            id: "B2", nazwa: "Nasz błąd, zwrotu nie było",
            tekst: "Dzień dobry,\n\nbardzo przepraszamy, to nasza pomyłka przy pakowaniu. Wpłatę za brakujący rozmiar 26 zwrócimy dzisiaj.\n\nPozdrawiamy\nKama Obuwie",
          },
        ],
      },
    },
    {
      id: "d3", zakladka: "dyskusje", zrodlo: "issues", login: "krzysiek_m",
      temat: "Nie otrzymałem przedmiotu", powod: "Starsza dyskusja: nie otrzymałem przedmiotu", powodKod: "DISPUTE",
      ofertaId: "17845530218", zamowienieId: "z4",
      stan: "przypomnienie", allegroStatus: "Trwa",
      przypomnienie: { data: "2026-12-14", notatka: "DPD prowadzi reklamację przesyłki. Sprawdzić status, jeśli dalej w drodze, zaproponować zwrot." },
      notatka: { tekst: "DPD prowadzi reklamację przesyłki. Sprawdzić status, jeśli dalej w drodze, zaproponować zwrot.", kto: "Ty", kiedy: "2026-12-10T13:22" },
      ostatnia: { kiedy: "2026-12-10T13:20", od: "my" },
      wiadomosci: [
        m("kupujacy", "2026-11-29T18:02", "Paczka od tygodnia stoi w DPD, nikt nic nie wie."),
        m("my", "2026-11-30T09:11", "Dzień dobry, zgłosiliśmy reklamację przesyłki w DPD, damy znać, jak tylko odpowiedzą. Pozdrawiamy, Kama Obuwie", { kto: "Ty" }),
        m("kupujacy", "2026-12-09T20:45", "I co z ta paczka?"),
        m("my", "2026-12-10T13:20", "Dzień dobry, DPD nadal szuka paczki. Jeśli nie znajdzie jej do środy, zwrócimy pieniądze. Pozdrawiamy, Kama Obuwie", { kto: "Ty" }),
      ],
      propozycja: null,
    },
    {
      id: "d4", zakladka: "dyskusje", zrodlo: "messaging", login: "pawel_r",
      temat: "Paczka uszkodzona", powod: "Paczka uszkodzona", powodKod: "PACKAGE_DAMAGED",
      ofertaId: "17845544870", zamowienieId: "z8",
      stan: "zakonczone", allegroStatus: "Zamknięty",
      ostatnia: { kiedy: "2026-12-01T10:00", od: "my" },
      wiadomosci: [
        m("kupujacy", "2026-11-28T08:12", "Karton był rozdarty, ale buty całe."),
        m("my", "2026-11-28T09:40", "Dzień dobry, przepraszamy, dziękujemy za informację. Pozdrawiamy, Kama Obuwie", { kto: "Anna" }),
        m("allegro", "2026-12-01T10:00", "Problem zamknięty automatycznie: przesyłka doręczona, brak dalszej rozmowy."),
      ],
      propozycja: null,
    },

    // ——— Reklamacje ———
    {
      id: "r1", zakladka: "reklamacje", zrodlo: "issues", login: "natalia_k",
      temat: "Odkleja się podeszwa", powod: "Wada wykryta podczas użytkowania", powodKod: "DEFECT_DETECTED_DURING_USE",
      ofertaId: "17845521093", zamowienieId: "z7",
      stan: "do_odpowiedzi", allegroStatus: "Zgłoszona",
      reklamacja: { zlozono: "2026-12-08", termin: "2026-12-22", oczekiwanie: "Zwrot pieniędzy", podstawa: "Rękojmia (niezgodność z umową)", darmowyZwrot: true, decyzja: null, odeslanie: null },
      ostatnia: { kiedy: "2026-12-08T21:14", od: "kupujacy" },
      wiadomosci: [
        m("kupujacy", "2026-12-08T21:14", "Po 4 dniach noszenia w prawym bucie odkleja się podeszwa przy palcach. Buty noszone tylko do pracy, nie po śniegu. W załączniku zdjęcia. Proszę o zwrot pieniędzy.", { zalaczniki: [{ nazwa: "podeszwa1.jpg", typ: "jpg", rozmiar: "1,8 MB" }, { nazwa: "podeszwa2.jpg", typ: "jpg", rozmiar: "1,6 MB" }] }),
      ],
      propozycja: {
        stan: "gotowa", szablon: "C", wariant: "C-zwrot-bez-odeslania", skad: "czlowiek",
        uzasadnienie: "wybór w oknie „Uznaj reklamację”: zwrot wpłaty, bez odesyłania (domyślnie)",
        wartosci: { kwota_zwrotu: "249,99 zł" },
        tekst: "Dzień dobry,\n\nbardzo przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy całą kwotę 249,99 zł. Butów nie trzeba odsyłać.\n\nPozdrawiamy\nKama Obuwie",
        tekst2: "Dzień dobry,\n\nprzykro nam, że buty nie wytrzymały. Reklamację uznajemy, zwrócimy 249,99 zł, a butów nie trzeba odsyłać.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "r2", zakladka: "reklamacje", zrodlo: "issues", login: "dominika_88",
      temat: "Pęknięty zamek", powod: "Wada wykryta podczas użytkowania", powodKod: "DEFECT_DETECTED_DURING_USE",
      ofertaId: "17845561102", zamowienieId: "z6",
      stan: "do_odpowiedzi", allegroStatus: "Zgłoszona",
      reklamacja: { zlozono: "2026-12-02", termin: "2026-12-16", oczekiwanie: "Naprawa", podstawa: "Rękojmia (niezgodność z umową)", darmowyZwrot: false, decyzja: null, odeslanie: null },
      ostatnia: { kiedy: "2026-12-02T12:30", od: "kupujacy" },
      wiadomosci: [
        m("kupujacy", "2026-12-02T12:30", "Zamek w lewej botce się rozszedł i nie da się go zapiąć. Proszę o naprawę.", { zalaczniki: [{ nazwa: "zamek.jpg", typ: "jpg", rozmiar: "0,9 MB" }] }),
      ],
      propozycja: {
        stan: "gotowa", szablon: "C", wariant: "C-zwrot-odeslanie", skad: "czlowiek",
        uzasadnienie: "wybór w oknie „Uznaj reklamację”: zwrot wpłaty, prośba o odesłanie (zamek da się wymienić). Darmowy zwrot Allegro niedostępny: zamówienie bez Smart!",
        wartosci: { kwota_zwrotu: "189,99 zł", sposob_odeslania: "na własną rękę, koszt zwrócimy" },
        tekst: "Dzień dobry,\n\nprzepraszamy za problem z zamkiem. Prosimy o odesłanie botek na nasz adres: Kama Obuwie, ul. Przykładowa 12, 00-001 Miasto. Koszt przesyłki zwrócimy razem z wpłatą 189,99 zł zaraz po otrzymaniu butów.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "r3", zakladka: "reklamacje", zrodlo: "issues", login: "ewa_t",
      temat: "Przetarcie na cholewce", powod: "Towar niezgodny z ofertą", powodKod: "PRODUCT_INCONSISTENT_WITH_THE_OFFER",
      ofertaId: "17845582240", zamowienieId: "z11",
      stan: "do_odpowiedzi", allegroStatus: "Zgłoszona",
      reklamacja: { zlozono: "2026-12-14", termin: "2026-12-28", oczekiwanie: "Zwrot pieniędzy", podstawa: "Rękojmia (niezgodność z umową)", darmowyZwrot: true, decyzja: null, odeslanie: null },
      ostatnia: { kiedy: "2026-12-14T08:50", od: "kupujacy" },
      wiadomosci: [
        m("kupujacy", "2026-12-14T08:50", "Buty przyszły z przetarciem na cholewce, zauważyłam dopiero teraz przy przymierzaniu. Nie były noszone, mają metki. Zakup 9 grudnia.", { zalaczniki: [{ nazwa: "przetarcie.jpg", typ: "jpg", rozmiar: "1,1 MB" }] }),
      ],
      propozycja: {
        stan: "gotowa", szablon: "D", wariant: "D1", skad: "czlowiek",
        uzasadnienie: "szablon D: zgłoszenie 5 dni po zakupie, buty nienoszone. Darmowy zwrot Allegro dostępny (Smart!)",
        wartosci: { kwota_zwrotu: "359,00 zł", sposob_odeslania: "darmowy zwrot Allegro" },
        tekst: "Dzień dobry,\n\nprzepraszamy za uszkodzenie. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni: w Allegro wygeneruje Pani darmową etykietę zwrotną. Po otrzymaniu butów zwrócimy całą kwotę 359,00 zł.\n\nPozdrawiamy\nKama Obuwie",
      },
    },
    {
      id: "r4", zakladka: "reklamacje", zrodlo: "issues", login: "pawel_r",
      temat: "Odbarwienie skóry", powod: "Wada wykryta podczas użytkowania", powodKod: "DEFECT_DETECTED_DURING_USE",
      ofertaId: "17845544870", zamowienieId: "z8",
      stan: "do_odpowiedzi", allegroStatus: "Uznana",
      reklamacja: {
        zlozono: "2026-12-05", termin: "2026-12-19", oczekiwanie: "Zwrot pieniędzy", podstawa: "Rękojmia (niezgodność z umową)", darmowyZwrot: true,
        decyzja: { rozwiazanie: "Zwrot wpłaty", kiedy: "2026-12-14T10:05" }, odeslanie: { sposob: "Nie prosimy o odesłanie", kiedy: "2026-12-14T10:05" },
      },
      ostatnia: { kiedy: "2026-12-14T10:05", od: "my" },
      wiadomosci: [
        m("kupujacy", "2026-12-05T15:40", "Kozaki syna odbarwiły się po pierwszym deszczu, skóra zrobiła się biała w plamy."),
        m("my", "2026-12-14T10:05", "Dzień dobry, przepraszamy za wadę. Uznajemy reklamację i zwrócimy 159,99 zł. Butów nie trzeba odsyłać. Pozdrawiamy, Kama Obuwie", { kto: "Ty" }),
      ],
      zwrotWplaty: { mozliwy: false, powod: "To zamówienie ma już zwrot wpłaty (ZW-4398-2026 za rozmiar 42). Kolejny zrób w Allegro.", kwota: "159,99 zł" },
      propozycja: null,
    },
    {
      id: "r5", zakladka: "reklamacje", zrodlo: "issues", login: "grzegorz_s",
      temat: "Pęknięta podeszwa", powod: "Wada wykryta podczas użytkowania", powodKod: "DEFECT_DETECTED_DURING_USE",
      ofertaId: "17845530218", zamowienieId: "z10",
      stan: "rozwiazane", allegroStatus: "Zgłoszona",
      reklamacja: {
        zlozono: "2026-12-10", termin: "2026-12-24", oczekiwanie: "Wymiana", podstawa: "Rękojmia (niezgodność z umową)", darmowyZwrot: false,
        decyzja: null, odeslanie: { sposob: "Odesłanie na własną rękę", kiedy: "2026-12-11T09:00" }, czesciowa: "odeslanie_bez_decyzji",
      },
      notatka: { tekst: "Prośba o odesłanie poszła, decyzja nie przeszła (błąd Allegro). Dokończyć.", kto: "Ty", kiedy: "2026-12-11T09:01" },
      ostatnia: { kiedy: "2026-12-11T09:00", od: "my" },
      wiadomosci: [
        m("kupujacy", "2026-12-10T19:02", "Podeszwa pękła w poprzek po tygodniu. Proszę o wymianę na nowe."),
        m("my", "2026-12-11T09:00", "Dzień dobry, przepraszamy. Prosimy o odesłanie butów na nasz adres, wymienimy je na nową parę. Pozdrawiamy, Kama Obuwie", { kto: "Ty" }),
      ],
      propozycja: null,
    },
    {
      id: "r6", zakladka: "reklamacje", zrodlo: "issues", login: "ewa_t",
      temat: "Rozklejony nosek", powod: "Wada wykryta podczas użytkowania", powodKod: "DEFECT_DETECTED_DURING_USE",
      ofertaId: "17845582240", zamowienieId: "z5",
      stan: "zakonczone", allegroStatus: "Uznana, zakończona",
      reklamacja: {
        zlozono: "2026-11-14", termin: "2026-11-28", oczekiwanie: "Zwrot pieniędzy", podstawa: "Rękojmia (niezgodność z umową)", darmowyZwrot: false,
        decyzja: { rozwiazanie: "Zwrot wpłaty", kiedy: "2026-11-15T10:12" }, odeslanie: { sposob: "Nie prosimy o odesłanie", kiedy: "2026-11-15T10:12" },
      },
      ostatnia: { kiedy: "2026-11-15T10:12", od: "my" },
      wiadomosci: [
        m("kupujacy", "2026-11-14T17:30", "Nosek się rozkleił."),
        m("my", "2026-11-15T10:12", "Dzień dobry, przepraszamy, uznajemy reklamację i zwracamy 359,00 zł. Butów nie trzeba odsyłać. Pozdrawiamy, Kama Obuwie", { kto: "Anna" }),
      ],
      propozycja: null,
    },
  ];

  const s = (wyslane, bezZmian, poprawione, odNowa) => ({ wyslane, bezZmian, poprawione, odNowa });
  const SZABLONY = [
    {
      id: "A", nazwa: "Brak zwrotu wpłaty", zakladki: ["dyskusje", "wiadomosci"],
      opis: "Kupujący pisze, że nie dostał zwrotu pieniędzy po anulowaniu albo zwrocie.",
      aktualizacja: { kto: "Ty", kiedy: "2026-12-10T14:00" },
      warianty: [
        { id: "A1", nazwa: "Zwrot był, informacja nie dotarła", wybor: "dane", regula: "pełny zwrot w Allegro dla zamówienia", statystyka: s(6, 5, 1, 0),
          tekst: "Dzień dobry,\n\nprzepraszamy za kłopot. Zwrot wpłaty w kwocie {kwota_zwrotu} wykonaliśmy {data_zwrotu} przez Allegro (numer zwrotu {numer_zwrotu}). …" },
        { id: "A2", nazwa: "Zwrotu nie było", wybor: "dane", regula: "brak zwrotu w Allegro dla zamówienia", statystyka: s(1, 0, 1, 0),
          tekst: "Dzień dobry,\n\nbardzo przepraszamy, zwrot rzeczywiście nie został wykonany. Zwrócimy {kwota_do_zwrotu} jeszcze dziś. …" },
        { id: "A3", nazwa: "Zwrot częściowy, jednego rozmiaru zabrakło", wybor: "dane", regula: "zwrot części zamówienia w Allegro", statystyka: s(3, 2, 1, 0),
          tekst: "Dzień dobry,\n\nrozmiaru {rozmiar} zabrakło w magazynie, dlatego za niego zwróciliśmy {kwota_zwrotu} {data_zwrotu}. Informację wysłaliśmy SMS-em, ale widocznie nie dotarła. …" },
      ],
    },
    {
      id: "B", nazwa: "Brak części zamówienia", zakladki: ["dyskusje", "wiadomosci"],
      opis: "W paczce brakuje jednej z zamówionych par.",
      aktualizacja: { kto: "Anna", kiedy: "2026-12-09T10:30" },
      warianty: [
        { id: "B1", nazwa: "Rozmiar niedostępny, zwrot był", wybor: "dane", regula: "pozycja anulowana i zwrot za nią", statystyka: s(4, 3, 1, 0),
          tekst: "Dzień dobry,\n\nprzepraszamy za zamieszanie. Rozmiaru {rozmiar} zabrakło w magazynie, dlatego za niego zwróciliśmy {kwota_zwrotu} {data_zwrotu}. …" },
        { id: "B2", nazwa: "Nasz błąd, zwrotu nie było", wybor: "czlowiek", statystyka: s(1, 0, 0, 1),
          tekst: "Dzień dobry,\n\nbardzo przepraszamy, to nasza pomyłka przy pakowaniu. Wpłatę za brakujący rozmiar {rozmiar} zwrócimy dzisiaj. …" },
      ],
    },
    {
      id: "C", nazwa: "Wada towaru: uznanie", zakladki: ["reklamacje"],
      opis: "Reklamacja wady (rozklejenie, pęknięcie, zamek). Tekst składa się z rozwiązania i sposobu odesłania wybranych w oknie uznania.",
      aktualizacja: { kto: "Ty", kiedy: "2026-12-10T14:20" },
      warianty: [
        { id: "C-zwrot-bez-odeslania", nazwa: "Zwrot wpłaty, bez odsyłania", wybor: "czlowiek", statystyka: s(9, 8, 1, 0),
          tekst: "Dzień dobry,\n\nbardzo przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy całą kwotę {kwota_zwrotu}. Butów nie trzeba odsyłać. …" },
        { id: "C-zwrot-odeslanie", nazwa: "Zwrot wpłaty, z odesłaniem", wybor: "czlowiek", statystyka: s(2, 1, 1, 0),
          tekst: "Dzień dobry,\n\nprzepraszamy za problem. Prosimy o odesłanie butów: {sposob_odeslania}. Po otrzymaniu zwrócimy {kwota_zwrotu}. …" },
        { id: "C-wymiana", nazwa: "Wymiana na nową parę", wybor: "czlowiek", statystyka: s(1, 1, 0, 0),
          tekst: "Dzień dobry,\n\nprzepraszamy za wadę. Wymienimy buty na nową parę w rozmiarze {rozmiar}. …" },
        { id: "C-czesciowy", nazwa: "Częściowy zwrot", wybor: "czlowiek", statystyka: s(1, 0, 1, 0),
          tekst: "Dzień dobry,\n\nprzepraszamy za drobną wadę. Proponujemy częściowy zwrot {kwota_czesciowa}, buty zostają u Państwa. …" },
      ],
    },
    {
      id: "D", nazwa: "Wada do 30 dni, buty nieużywane", zakladki: ["reklamacje"],
      opis: "Wada zgłoszona do 30 dni od zakupu, buty bez śladów użytkowania: zwrot jak w ciągu 30 dni.",
      aktualizacja: { kto: "Ty", kiedy: "2026-12-10T14:25" },
      warianty: [
        { id: "D1", nazwa: "Odesłanie jak zwrot, potem zwrot wpłaty", wybor: "czlowiek", statystyka: s(2, 2, 0, 0),
          tekst: "Dzień dobry,\n\nprzepraszamy za uszkodzenie. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni: {sposob_odeslania}. Po otrzymaniu butów zwrócimy {kwota_zwrotu}. …" },
      ],
    },
    {
      id: "E", nazwa: "Dostępność rozmiaru", zakladki: ["wiadomosci"],
      opis: "Pytanie, czy jest dany rozmiar w ofercie, której dotyczy wiadomość. Inny kolor albo model: bez szablonu.",
      aktualizacja: { kto: "Ty", kiedy: "2026-12-08T09:00" },
      warianty: [
        { id: "E1", nazwa: "Rozmiar dostępny", wybor: "dane", regula: "stan rozmiaru w ofercie > 0", statystyka: s(20, 18, 2, 0),
          tekst: "Dzień dobry,\n\ndziękujemy za wiadomość. Rozmiar {rozmiar} jest obecnie dostępny. …" },
        { id: "E2", nazwa: "Rozmiar niedostępny", wybor: "dane", regula: "stan rozmiaru w ofercie = 0", statystyka: s(11, 7, 3, 1),
          tekst: "Dzień dobry,\n\ndziękujemy za zainteresowanie. Rozmiar {rozmiar} jest obecnie niedostępny. …" },
      ],
    },
    {
      id: "F", nazwa: "Wymiana na inny rozmiar", zakladki: ["wiadomosci", "dyskusje"],
      opis: "Kupujący chce wymienić buty na inny rozmiar. Odpowiedź według zasady „Wymiana”.",
      aktualizacja: { kto: "Anna", kiedy: "2026-12-09T10:40" },
      warianty: [
        { id: "F1", nazwa: "Rozmiar docelowy dostępny", wybor: "dane", regula: "stan rozmiaru docelowego > 0", statystyka: s(5, 3, 2, 0),
          tekst: "Dzień dobry,\n\nwymiany robimy przez zwrot i nowy zakup. Rozmiar {rozmiar_docelowy} jest dostępny. …" },
        { id: "F2", nazwa: "Rozmiar docelowy niedostępny", wybor: "dane", regula: "stan rozmiaru docelowego = 0", statystyka: s(2, 1, 1, 0),
          tekst: "Dzień dobry,\n\nwymiany robimy przez zwrot i nowy zakup, ale rozmiar {rozmiar_docelowy} jest teraz niedostępny. …" },
      ],
    },
  ];

  const ZASADY = [
    { id: "z1", tekst: "Wymiana: nie wymieniamy bezpośrednio. Kupujący zwraca buty przez formularz zwrotu Allegro i kupuje nowy rozmiar. Wpłatę za zwrot oddajemy po otrzymaniu paczki.", kto: "Ty", kiedy: "2026-12-08T09:10" },
    { id: "z2", tekst: "Wysyłka: zamówienia opłacone do 13:00 w dni robocze wysyłamy tego samego dnia.", kto: "Ty", kiedy: "2026-12-08T09:12" },
    { id: "z3", tekst: "Faktura: wystawiamy fakturę VAT na firmę na prośbę kupującego, w ciągu 2 dni roboczych, w rozmowie na Allegro.", kto: "Anna", kiedy: "2026-12-09T11:00" },
    { id: "z5", tekst: "Reklamacja: koszt odesłania reklamowanego towaru pokrywamy my. Gdy nie ma darmowego zwrotu Allegro, wysyłamy własną etykietę.", kto: "Ty", kiedy: "2026-12-14T10:15" },
    { id: "z4", tekst: "Zwroty: 30 dni od otrzymania towaru, przez formularz zwrotu Allegro. Zwrot wpłaty po otrzymaniu paczki.", kto: "Ty", kiedy: "2026-12-08T09:15" },
  ];

  const POLA = {
    wiadomosci: ["rozmiar", "stan_rozmiaru", "rozmiar_docelowy", "dlugosc_wkladki", "model", "kwota_zwrotu", "kwota_do_zwrotu", "data_zwrotu", "numer_zwrotu", "numer_przesylki"],
    dyskusje: ["rozmiar", "model", "kwota_zwrotu", "kwota_do_zwrotu", "data_zwrotu", "numer_zwrotu", "numer_przesylki", "rozmiar_docelowy"],
    reklamacje: ["rozmiar", "model", "kwota_zwrotu", "kwota_czesciowa", "sposob_odeslania", "termin_decyzji"],
  };

  const ODESLANIE = [
    { kod: "RETURN_NOT_REQUIRED", etykieta: "Nie prosimy o odesłanie", opis: "Buty zostają u kupującego." },
    { kod: "RETURN_ALLEGRO_FREE_RETURN", etykieta: "Darmowy zwrot Allegro", opis: "Kupujący sam generuje darmową etykietę. Tylko Allegro Smart! w okresie na odstąpienie.", niedostepnyPowod: "Niedostępne: zamówienie bez Allegro Smart! albo po okresie na odstąpienie." },
    { kod: "RETURN_REQUIRED_SELLER_LABEL", etykieta: "Nasza etykieta", opis: "Dołączasz plik etykiety zwrotnej." },
    { kod: "RETURN_REQUIRED_CUSTOM", etykieta: "Odesłanie na własną rękę", opis: "Kupujący odsyła sam, w treści podajemy adres." },
  ];

  const DZIS = "2026-12-14";
  const TERAZ = "2026-12-14T10:20";
  const dni = (od, doDaty) => Math.round((Date.parse(doDaty) - Date.parse(od)) / 86400000);

  const pilnaReklamacja = (w) => w.zakladka === "reklamacje" && w.reklamacja && !w.reklamacja.decyzja && w.stan !== "zakonczone" && dni(DZIS, w.reklamacja.termin) <= 3;
  const czeka = (w) => w.stan === "do_odpowiedzi" || (w.stan === "przypomnienie" && w.przypomnienie && w.przypomnienie.data <= DZIS);

  const wskaznik = (watki) => {
    const wazne = watki.filter((w) => czeka(w) || pilnaReklamacja(w));
    const ranga = (w) => (pilnaReklamacja(w) ? 0 : w.zakladka === "dyskusje" && w.termin24h && w.ostatnia.od === "kupujacy" ? 1 : 2);
    const podglad = wazne
      .slice()
      .sort((a, b) => ranga(a) - ranga(b) || Date.parse(a.ostatnia.kiedy) - Date.parse(b.ostatnia.kiedy))
      .slice(0, 6);
    return { liczba: wazne.length, pilne: watki.filter(pilnaReklamacja).length, podglad };
  };

  const HEX = { biały: "#f2efe9", brązowy: "#7a4b2a", granatowy: "#23345c", czarny: "#222", szary: "#9a9a9a" };
  const foto = (kolor) => `<svg viewBox="0 0 128 112" role="img" aria-label="But, ${kolor ?? "bez koloru"}"><rect width="128" height="112" fill="#fff"/>
    <path d="M22 78c-2-14 2-28 8-36 5 5 17 6 24 1l20 18c9 7 25 8 31 14 3 3 3 7 2 10H24c-1 0-2-3-2-7z" fill="${HEX[kolor] ?? HEX.szary}" stroke="#0005"/>
    <path d="M20 84h88c2 4 0 9-5 9H25c-4 0-6-5-5-9z" fill="#f4f2ee" stroke="#0004"/></svg>`;
  const ikona = (nazwa, klasy = "") => `<svg class="icon ${klasy}" aria-hidden="true"><use href="../../../shared/icons.svg#i-${nazwa}"/></svg>`;
  const kopia = (x) => JSON.parse(JSON.stringify(x));

  window.F10 = {
    OFERTY, ZAMOWIENIA, POLA, ODESLANIE, JA: "Ty", DZIS, TERAZ,
    watki: () => kopia(WATKI),
    watek: (id) => kopia(WATKI.find((w) => w.id === id)),
    szablony: () => kopia(SZABLONY),
    zasady: () => kopia(ZASADY),
    wskaznik, pilnaReklamacja, czeka, dni, foto, ikona,
  };
})();
