// Wariant D: lista i karta modelu z A, wskaźnik i komunikat z B, do tego wspólny powód
// („Ponów poprawione”) i numer przy „Wykonało się”.
// Lista spraw: każdy nieudany element to wiersz „co, co się stało, co zrobić”.
// Jedna strona rysowana w aktywnym panelu stanu (ekran + stan z paska makiety), a w #rama
// menu, wskaźnik, okna i komunikat. Rysowanie poprawia istniejące węzły (popraw), więc zmiana
// danych w tle nie zabiera fokusu, nie przewija i nie zamyka niczego.
(() => {
  const F = window.F9;
  const { ikona, licz, JA } = F;
  const LIMIT = 5; // tyle nieudanych elementów widać bez rozwijania
  const W_PODGLADZIE = 6;

  // ---------- Dane tylko tego wariantu ----------

  // Błąd, który poprawia się w jednym miejscu dla wielu elementów: funkcja podaje to miejsce w `miejsce`.
  const wspolnyBlad = (a, ktore, miejsce, powod, popraw) =>
    a.elementy.forEach((e) => ktore(e) && Object.assign(e, { stan: "dane", miejsce, powod, popraw }));
  const jestOferta = (e) => e.opis === "oferta Allegro";
  function zeZdjeciem(a) {
    wspolnyBlad(a, (e) => jestOferta(e) && e.grupa === "czarny", "zdjecia-czarny", "Allegro odrzuciło zdjęcie główne: za mała rozdzielczość", "Popraw zdjęcia");
    return a;
  }
  function zCena(a) {
    a.elementy.forEach((e) => Object.assign(e, { stan: "udany" }));
    wspolnyBlad(a, jestOferta, "cena", "Allegro odrzuciło cenę: nie może być niższa niż 1,00 zł", "Popraw cenę");
    return a;
  }
  const akcjeD = () => F.akcje().map((a) => (a.id === "wyst-1" ? zeZdjeciem(a) : a));

  // Numer, bez którego „Wykonało się” nie połączy wyniku z panelem.
  const NUMERY = {
    etykiety: { nazwa: "Numer przesyłki", usluga: "InPost", dobry: /^\d{24}$/, wzor: "24 cyfry", po: "Bez numeru nie pobierzemy etykiety do druku." },
    wystawianie: { nazwa: "Numer oferty", usluga: "Allegro", dobry: /^\d{10,11}$/, wzor: "10 lub 11 cyfr", po: "Bez numeru oferta nie będzie połączona z modelem w panelu." },
  };

  let s; // stan strony
  let root; // aktywny panel
  let ekran;
  let stanMakiety;
  let zywe = false; // true: ekran zmienia sam przepływ (podgląd → zakładka), więc dane zostają

  // ---------- Pomocnicze ----------

  const odmien = (n, [jeden, dwa, piec]) => {
    const d = n % 10, s2 = n % 100;
    return `${n} ${n === 1 ? jeden : d >= 2 && d <= 4 && !(s2 >= 12 && s2 <= 14) ? dwa : piec}`;
  };
  const ELEMENTY = {
    wystawianie: ["element", "elementy", "elementów"],
    tlo: ["zdjęcie", "zdjęcia", "zdjęć"],
    wyroznienia: ["oferta", "oferty", "ofert"],
    etykiety: ["zamówienie", "zamówienia", "zamówień"],
    zestawy: ["zestaw", "zestawy", "zestawów"],
    ceny: ["oferta", "oferty", "ofert"],
    system: ["zadanie", "zadania", "zadań"],
  };
  const txt = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const akcja = (id) => s.akcje.find((a) => a.id === id);
  const element = (a, id) => a.elementy.find((e) => e.id === id);
  const zaczety = Date.now();
  const teraz = () => `10:${20 + Math.floor((Date.now() - zaczety) / 60000) % 40}`;
  const ile = (a, stan) => a.elementy.filter((e) => e.stan === stan).length;
  const nazwaPelna = (e) => `${e.nazwa}${e.grupa ? `, ${e.grupa}` : ""}`;
  // Tytuł, z którego widać, co się działo. Nazwa samego modelu albo importu tego nie mówi.
  const tytulAkcji = (a) => (["wystawianie", "tlo"].includes(a.rodzaj) ? `${F.RODZAJE[a.rodzaj]}: ${a.tytul}` : a.tytul);
  const problem = (e) => F.NIEUDANE.includes(e.stan) || e.stan === "ponawianie";

  // Rodzaj sprawy: nazwa, ikona i kolejność w akcji. „Do ponowienia” na końcu, bo załatwia je jeden przycisk.
  const SPRAWY = {
    dane: { nazwa: "Do poprawy", ikona: "pencil", nr: 0 },
    sprawdz: { nazwa: "Wymaga sprawdzenia", ikona: "search", nr: 1 },
    ostrzezenie: { nazwa: "Udane, ale zostało coś do zrobienia", ikona: "triangle-alert", nr: 2 },
    przejsciowy: { nazwa: "Do ponowienia", ikona: "refresh-cw", nr: 3 },
    ponawianie: { nazwa: "Ponowi się samo", ikona: "clock", nr: 4 },
    czeka: { nazwa: "Czeka na ponowienie", ikona: "clock", nr: 5 },
    wtoku: { nazwa: "Ponawianie", ikona: "loader-circle", nr: 5 },
    udany: { nazwa: "Udane", ikona: "circle-check", nr: 5 },
    pominiety: { nazwa: "Pominięte", ikona: "skip-forward", nr: 5 },
  };
  const SEKCJE = { nieudane: "Nieudane", trwajace: "Trwające", zakonczone: "Zakończone, ostatnie 7 dni" };
  const sekcja = (a) => (a.stan === "nieudana" ? "nieudane" : a.stan === "trwa" ? "trwajace" : "zakonczone");
  const STANY = {
    nieudana: { ikona: "circle-alert", klasa: "zle" },
    trwa: { ikona: "loader-circle", klasa: "obrot" },
    udana: { ikona: "circle-check", klasa: "dobrze" },
    zatrzymana: { ikona: "circle-stop", klasa: "text-muted" },
    zalatwiona: { ikona: "check-check", klasa: "text-muted" },
  };

  // ---------- Filtry i układ listy ----------

  const FILTRY = {
    wszystkie: ["Wszystkie", () => true],
    nieudane: ["Nieudane", (a) => a.stan === "nieudana"],
    trwajace: ["Trwające", (a) => a.stan === "trwa"],
    udane: ["Udane", (a) => a.stan === "udana"],
  };
  const szukane = () => s.szukaj.trim().toLowerCase();
  const pasuje = (...teksty) => teksty.filter(Boolean).join(" ").toLowerCase().includes(szukane());
  const pasujeTytul = (a) => pasuje(a.tytul, F.RODZAJE[a.rodzaj]);
  const pasujeElement = (e) => pasuje(e.nazwa, e.grupa, e.opis);
  // Szukanie trafiło w elementy, a nie w tytuł: pokazujemy tylko te elementy.
  const zawezona = (a) => Boolean(szukane()) && !pasujeTytul(a);
  const pozaStanem = (a) =>
    (!s.moje || a.autor === JA) && (!s.rodzaj || a.rodzaj === s.rodzaj) && (!szukane() || pasujeTytul(a) || a.elementy.some(pasujeElement));
  const saFiltry = () => s.filtr !== "wszystkie" || s.moje || s.rodzaj || szukane();

  const policzUklad = () =>
    s.akcje
      .filter((a) => pozaStanem(a) && FILTRY[s.filtr][1](a))
      .sort((a, b) => b.data.localeCompare(a.data))
      .map((a) => ({ id: a.id, sekcja: sekcja(a) }));

  // Kolejność wierszy jest zapamiętana: element po ponowieniu zostaje tam, gdzie był.
  function ulozWiersze(a) {
    const nr = (e) => (a.grupy ? a.grupy.indexOf(e.grupa) * 10 : 0) + SPRAWY[e.stan].nr;
    a.wiersze = a.elementy.filter(problem).sort((x, y) => nr(x) - nr(y)).map((e) => e.id);
    // Ten sam powód i to samo miejsce poprawki: jeden wiersz, jedna poprawka, jedno ponowienie.
    a.wspolne = Object.entries(Object.groupBy(a.elementy.filter((e) => e.stan === "dane" && e.miejsce), (e) => e.miejsce))
      .filter(([, e]) => e.length > 1).map(([miejsce, e]) => ({ miejsce, ids: e.map((x) => x.id) }));
  }
  function uloz() {
    s.akcje.forEach(ulozWiersze);
    s.uklad = policzUklad();
  }
  // Po zbiorczym ponowieniu udane wiersze zasłaniają te, które zostały.
  const doUlozenia = (a) => a.stan !== "trwa" && a.wiersze.length > LIMIT && a.wiersze.some((id) => element(a, id).stan === "udany");
  const zmienionyUklad = () => s.akcje.some(doUlozenia) || JSON.stringify(policzUklad()) !== JSON.stringify(s.uklad);

  function wiersze(a) {
    for (const e of a.elementy) if (problem(e) && !a.wiersze.includes(e.id)) a.wiersze.push(e.id);
    if (zawezona(a)) return a.wiersze.map((id) => element(a, id)).filter(pasujeElement);
    const wynik = [];
    for (const id of a.wiersze) {
      const wsp = a.wspolne.find((w) => w.ids.includes(id));
      if (!wsp) wynik.push(element(a, id));
      else if (!wynik.includes(wsp)) wynik.push(wsp);
    }
    return wynik;
  }
  const elementyWiersza = (a, w) => (w.ids ? w.ids.map((id) => element(a, id)) : [w]);

  // ---------- Wiersz elementu ----------

  const przycisk = (co, a, e, tekst, klasa = "", ik = "") =>
    `<button type="button" class="btn btn-sm ${klasa}" data-co="${co}" data-a="${a.id}" data-e="${e.id}" data-k="${co}" data-f="${co}-${a.id}-${e.id}"
      aria-label="${txt(tekst)}: ${txt(nazwaPelna(e))}">${ik && ikona(ik)}${txt(tekst)}</button>`;
  const doUslugi = (a, e, klasa) =>
    `<a href="#" class="btn btn-sm ${klasa}" data-link="${txt(e.usluga)}: ${txt(e.nazwa)}" data-k="usluga" data-f="usluga-${a.id}-${e.id}">${txt(e.usluga)}${ikona("external-link")}<span class="tylko-czytnik"> (nowa karta), ${txt(nazwaPelna(e))}</span></a>`;

  // Po prawej zawsze ponowienie, po lewej to, co trzeba zrobić wcześniej. Wyróżniony jest pierwszy krok.
  function kroki(a, e) {
    if (e.kto) return `<span class="stan-kroku">${ikona("loader-circle", "obrot")}${txt(e.kto)} już to ponawia</span>`;
    switch (e.stan) {
      case "dane":
        return przycisk("popraw", a, e, e.popraw, "btn-important", "pencil") + przycisk("ponow", a, e, "Ponów", "btn-outline", "refresh-cw");
      case "przejsciowy":
        return przycisk("ponow", a, e, "Ponów", ile(a, "przejsciowy") > 1 ? "btn-outline" : "btn-important", "refresh-cw");
      case "sprawdz":
        return doUslugi(a, e, "btn-important") + przycisk("wykonane", a, e, "Wykonało się", "btn-outline") + przycisk("niewykonane", a, e, "Nie wykonało się, ponów", "btn-outline");
      case "ostrzezenie":
        return przycisk("ponow", a, e, e.akcjaFunkcji, "btn-important", "refresh-cw");
      case "wtoku":
        return `<span class="stan-kroku">${ikona("loader-circle", "obrot")}w toku</span>`;
      case "czeka":
        return `<span class="stan-kroku">${ikona("clock")}czeka</span>`;
      case "udany":
        return `<span class="stan-kroku">${ikona("check", "dobrze")}udane</span>`;
      default:
        return "";
    }
  }

  function powodTekst(e) {
    if (e.stan === "udany") return txt(e.slad ?? "");
    if (e.stan === "pominiety") return "zatrzymane przed rozpoczęciem";
    const proby = e.proby && e.stan === "przejsciowy" ? `. ${odmien(e.proby, ["próba", "próby", "prób"])}` : "";
    return `${txt(proby ? e.powod.replace(/\.$/, "") : e.powod)}${proby}`;
  }

  function wierszElementu(a, e) {
    const sp = SPRAWY[e.stan];
    const wTrakcie = e.stan === "wtoku" || e.stan === "czeka";
    const klasaIkony = e.stan === "udany" ? "dobrze" : e.stan === "wtoku" ? "obrot" : problem(e) && e.stan !== "ponawianie" ? "zle" : "text-muted";
    return `<li class="wiersz" data-k="${e.id}">
      ${ikona(sp.ikona, klasaIkony)}
      <div class="co">${e.kolor ? `<span class="foto">${F.foto(e.kolor)}</span>` : ""}
        <div><a href="#" class="nazwa" data-link="${txt(nazwaPelna(e))}" data-f="el-${a.id}-${e.id}">${txt(e.nazwa)}</a>
        <p class="text-xs text-muted">${txt([e.grupa, e.opis].filter(Boolean).join(", "))}</p></div></div>
      <div class="powod"><p class="font-medium">${sp.nazwa}${e.nadal && F.NIEUDANE.includes(e.stan) ? `<span class="text-muted">, ponowione o ${e.nadal}, wynik ten sam</span>` : ""}</p>
        <p class="${wTrakcie || e.stan === "udany" ? "text-muted" : ""}">${powodTekst(e)}</p>
        ${e.ryzyko ? `<p class="ryzyko" ${e.stan === "sprawdz" ? "" : 'aria-hidden="true" data-ukryte'}>${txt(e.ryzyko)}</p>` : ""}</div>
      <div class="kroki" tabindex="-1" data-f="kroki-${a.id}-${e.id}">${kroki(a, e)}</div>
    </li>`;
  }

  // Wiele elementów z jednym powodem. Po ponowieniu zostają na liście te, które dalej się nie udały.
  function wierszWspolny(a, w) {
    const wszystkie = elementyWiersza(a, w);
    const zle = wszystkie.filter((e) => e.stan === "dane");
    const wTrakcie = wszystkie.filter((e) => F.W_TOKU.includes(e.stan));
    const te = !wTrakcie.length && zle.length ? zle : wszystkie;
    const e = te[0];
    const rozmiary = te.every((x) => x.nazwa.startsWith("Rozmiar"));
    const ileTych = odmien(te.length, rozmiary ? ["rozmiar", "rozmiary", "rozmiarów"] : ELEMENTY[a.rodzaj]);
    const grupy = [...new Set(te.map((x) => x.grupa))];
    const nazwy = grupy.map((g) => `${g ? `${g}: ` : ""}${te.filter((x) => x.grupa === g).map((x) => x.nazwa.replace("Rozmiar ", "")).join(", ")}`);
    const [ik, klasa, nazwa, opis] = wTrakcie.length
      ? ["loader-circle", "obrot", "Ponawianie", `gotowe ${wszystkie.length - wTrakcie.length} z ${wszystkie.length}`]
      : zle.length ? ["pencil", "zle", "Do poprawy", txt(e.powod)] : ["circle-check", "dobrze", "Udane", txt(e.slad ?? "")];
    const guzik = (co, tekst, kl, i) => `<button type="button" class="btn btn-sm ${kl}" data-co="${co}" data-a="${a.id}" data-w="${w.miejsce}" data-k="${co}" data-f="${co}-${a.id}-${w.miejsce}" aria-label="${txt(tekst)}: ${ileTych}">${ikona(i)}${txt(tekst)}</button>`;
    return `<li class="wiersz" data-k="w-${w.miejsce}">
      ${ikona(ik, klasa)}
      <div class="co"><span class="foto">${F.foto(grupy[0])}</span>
        <div><p class="font-medium">${ileTych}</p>${nazwy.map((n) => `<p class="text-xs text-muted">${txt(n)}</p>`).join("")}</div></div>
      <div class="powod"><p class="font-medium">${nazwa}${e.nadal && zle.length && !wTrakcie.length ? `<span class="text-muted">, ponowione o ${e.nadal}, wynik ten sam</span>` : ""}</p>
        <p class="${zle.length && !wTrakcie.length ? "" : "text-muted"}">${opis}</p>
        ${zle.length && !wTrakcie.length ? `<p class="text-muted">Jedna poprawka dotyczy wszystkich.</p>` : ""}</div>
      <div class="kroki" tabindex="-1" data-f="kroki-${a.id}-${w.miejsce}">${wTrakcie.length ? `<span class="stan-kroku">${ikona("loader-circle", "obrot")}w toku</span>`
        : zle.length ? guzik("poprawWspolne", e.popraw, "btn-important", "pencil") + guzik("ponowWspolne", `Ponów poprawione (${zle.length})`, "btn-outline", "refresh-cw")
          : `<span class="stan-kroku">${ikona("check", "dobrze")}udane</span>`}</div>
    </li>`;
  }
  const wiersz = (a, w) => (w.ids ? wierszWspolny(a, w) : wierszElementu(a, w));

  // ---------- Elementy bez problemu: zwięzła lista odnośników ----------

  const LINIE = [["udany", "Udane", "check"], ["wtoku", "W toku", "loader-circle"], ["czeka", "Czeka", "clock"], ["pominiety", "Pominięte", "skip-forward"]];
  const spokojne = (a) => a.elementy.filter((e) => !a.wiersze.includes(e.id) && !problem(e));

  function szczegoly(a, lista) {
    const nazwa = (e) => (a.grupy || !["wyroznienia", "zestawy"].includes(a.rodzaj) ? e.nazwa : `${e.nazwa}, ${e.opis}`);
    const linie = (elementy) =>
      LINIE.map(([stan, tekst, ik]) => {
        const te = elementy.filter((e) => e.stan === stan);
        return te.length
          ? `<div class="linia" data-k="${stan}"><p class="linia-stan">${ikona(ik, stan === "udany" ? "dobrze" : stan === "wtoku" ? "obrot" : "text-muted")}${tekst} (${te.length})</p>
            <ul class="${a.rodzaj === "wyroznienia" || a.rodzaj === "zestawy" ? "szerokie" : ""}">${te.map((e) => `<li data-k="${e.id}"><a href="#" data-link="${txt(nazwaPelna(e))}" data-f="el-${a.id}-${e.id}">${txt(nazwa(e))}</a></li>`).join("")}</ul></div>`
          : "";
      }).join("");
    if (!a.grupy) return `<div class="szczegoly" id="szczegoly-${a.id}" data-k="szczegoly">${linie(lista)}</div>`;
    const grupy = a.grupy.map((g) => {
      const te = lista.filter((e) => e.grupa === g);
      const caly = a.elementy.filter((e) => e.grupa === g);
      const opis = `udane ${caly.filter((e) => e.stan === "udany").length} z ${caly.length}`;
      return `<div class="grupa" data-k="${g}"><div class="co"><span class="foto">${F.foto(g)}</span><div><p class="font-medium">${g}</p><p class="text-xs text-muted">${opis}</p></div></div><div>${linie(te)}</div></div>`;
    });
    return `<div class="szczegoly" id="szczegoly-${a.id}" data-k="szczegoly">${grupy.join("")}</div>`;
  }

  // ---------- Pas akcji ----------

  function wynik(a) {
    const l = licz(a);
    const udane = `udane ${l.udane} z ${l.razem}`;
    switch (a.stan) {
      case "nieudana": {
        if (a.elementy.every((e) => ["udany", "ostrzezenie"].includes(e.stan))) return [`Do załatwienia: ${l.nieudane}`, udane];
        if (a.powtorzenia) return ["Nieudane", `${a.powtorzenia}. raz z rzędu`];
        return [`Nieudane: ${l.nieudane}`, l.pominiete ? `${udane}, pominięte: ${l.pominiete}` : udane];
      }
      case "trwa":
        return [
          `${a.konczy ? "Zatrzymywanie" : "Trwa"}, ${l.gotowe} z ${l.razem}`,
          [l.nieudane && `<b>nieudane: ${l.nieudane}</b>`, l.wtoku && `w toku: ${l.wtoku}`, l.czeka && `czeka: ${l.czeka}`].filter(Boolean).join(", "),
        ];
      case "zatrzymana":
        return ["Zatrzymana", `${udane}, pominięte: ${l.pominiete}`];
      case "zalatwiona":
        return ["Załatwiona ręcznie", udane];
      default:
        return ["Udana", udane];
    }
  }

  const tekstWyniku = (a) =>
    a.rodzaj === "etykiety" ? `Pobierz ${odmien(licz(a).udane, ["etykietę", "etykiety", "etykiet"])}` : a.wynik.tekst;

  // Co zrobi „Ponów nieudane”, a czego nie ruszy.
  function podzial(a) {
    const reszta = [["dane", "do poprawy"], ["sprawdz", "do sprawdzenia"], ["ostrzezenie", "z ostrzeżeniem"]]
      .map(([stan, opis]) => [ile(a, stan), opis]).filter(([n]) => n).map(([n, opis]) => `${n} ${opis}`).join(", ");
    if (!reszta || a.stan === "zalatwiona") return "";
    return ile(a, "przejsciowy") ? `„Ponów nieudane” pominie: ${reszta}` : a.stan === "nieudana" && wiersze(a).filter((w) => elementyWiersza(a, w).some((e) => F.NIEUDANE.includes(e.stan))).length > 1 ? `Do załatwienia osobno: ${reszta}` : "";
  }

  function pas(a, { tytul = tytulAkcji(a), poziom = "h3" } = {}) {
    const l = licz(a);
    const [glowny, drugi] = wynik(a);
    const st = STANY[a.stan];
    const doPonowienia = ile(a, "przejsciowy");
    const otwarta = s.otwarte.has(a.id);
    const maSzczegoly = !zawezona(a) && (spokojne(a).length > 0 || a.stan === "zalatwiona");
    const guzik = (co, tekst, klasa, ik) =>
      `<button type="button" class="btn btn-sm ${klasa}" data-co="${co}" data-a="${a.id}" data-k="${co}" data-f="${co}-${a.id}" aria-label="${txt(tekst)}: ${txt(tytulAkcji(a))}">${ikona(ik)}${txt(tekst)}</button>`;
    const guziki = [
      a.wynik && l.udane ? guzik("wynik", tekstWyniku(a), a.stan === "udana" ? "" : "btn-outline", "download") : "",
      a.stan === "trwa" && ile(a, "czeka") + ile(a, "ponawianie") > 0 ? guzik("zatrzymaj", "Zatrzymaj", "btn-outline", "circle-stop") : "",
      l.pominiete && a.stan !== "trwa" ? guzik("pominiete", `Uruchom pominięte (${l.pominiete})`, "btn-outline", "play") : "",
      doPonowienia && a.elementy.length > 1 && a.stan !== "zalatwiona" ? guzik("zbiorczo", `Ponów nieudane (${doPonowienia})`, doPonowienia > 1 ? "btn-important" : "btn-outline", "refresh-cw") : "",
      a.stan === "nieudana" ? guzik("zalatwione", "Oznacz jako załatwione", "btn-ghost", "check-check") : "",
    ].join("");
    const dopisek = podzial(a);
    const kto = a.stan === "zalatwiona" ? `, załatwione: ${a.zalatwil.kto}, ${a.zalatwil.kiedy}` : a.zatrzymal ? `, zatrzymane: ${a.zatrzymal.kto}, ${a.zatrzymal.kiedy}` : "";
    return `<div class="pas" data-k="pas">
      ${ikona(st.ikona, `icon-lg ${st.klasa}`)}
      <div class="tytul"><${poziom} class="font-medium" tabindex="-1" data-f="tytul-${a.id}">${txt(tytul)}</${poziom}>
        <p class="text-xs text-muted">${txt(a.autor)}, ${a.kiedy}${txt(kto)}</p></div>
      <div class="wynik"><p class="font-medium">${glowny}</p>
        ${a.stan === "trwa" ? `<div class="postep" role="progressbar" aria-label="Postęp: ${txt(tytulAkcji(a))}" aria-valuemin="0" aria-valuemax="${l.razem}" aria-valuenow="${l.gotowe}"><span style="width:${(100 * l.gotowe) / l.razem}%"></span></div>` : ""}
        ${maSzczegoly ? `<button type="button" class="rozwin" data-co="rozwin" data-a="${a.id}" data-f="rozwin-${a.id}" aria-expanded="${otwarta}" aria-controls="szczegoly-${a.id}" title="${otwarta ? "Ukryj" : "Pokaż"} elementy"><span>${drugi}</span>${ikona("chevron-down", "icon-sm")}</button>` : `<p class="text-xs text-muted">${drugi}</p>`}</div>
      <div class="guziki"><div class="row">${guziki}</div>${dopisek ? `<p class="text-xs text-muted">${dopisek}</p>` : ""}</div>
    </div>`;
  }

  function blokAkcji(a, opcje) {
    const otwarta = s.otwarte.has(a.id);
    const waska = zawezona(a);
    // Załatwiona jest zwinięta do pasa, także zaraz po kliknięciu.
    const w = a.stan === "zalatwiona" && !otwarta && !waska ? [] : wiersze(a);
    const widoczne = waska ? w : w.slice(0, LIMIT);
    const reszta = waska ? [] : w.slice(LIMIT);
    const pelna = s.pelne.has(a.id);
    const lista = waska ? spokojne(a).filter(pasujeElement) : otwarta ? spokojne(a) : [];
    const nieudanych = reszta.flatMap((w) => elementyWiersza(a, w)).filter((e) => F.NIEUDANE.includes(e.stan)).length;
    return `<li class="akcja ${s.wskazana === a.id ? "wskazana" : ""}" data-k="${a.id}" id="akcja-${a.id}">
      ${pas(a, opcje)}
      ${widoczne.length ? `<ul class="wiersze" data-k="w1">${widoczne.map((w) => wiersz(a, w)).join("")}</ul>` : ""}
      ${lista.length ? szczegoly(a, lista) : ""}
      ${waska ? `<p class="dopisek" data-k="dopisek">Pokazano tylko pasujące: ${w.length + lista.length} z ${a.elementy.length}</p>` : ""}
      ${reszta.length ? `<div class="dopisek" data-k="reszta"><button type="button" class="btn btn-sm btn-ghost" data-co="pelna" data-a="${a.id}" data-f="pelna-${a.id}" aria-expanded="${pelna}">${ikona("chevron-down", pelna ? "odwrocona" : "")}${pelna ? "Ukryj" : "Pokaż"} pozostałe (${nieudanych || reszta.length})</button></div>` : ""}
      ${pelna && reszta.length ? `<ul class="wiersze" data-k="w2">${reszta.map((w) => wiersz(a, w)).join("")}</ul>` : ""}
    </li>`;
  }

  // ---------- Strony ----------

  const naglowek = (tekst) => `<h1 class="naglowek text-xl font-medium">${tekst}</h1>`;

  function narzedzia() {
    const guziki = Object.entries(FILTRY).map(([id, [nazwa, test]]) => {
      const n = s.tryb === "lista" ? ` ${s.akcje.filter((a) => pozaStanem(a) && test(a)).length}` : "";
      return `<button type="button" class="tabs-trigger" data-co="filtr" data-filtr="${id}" data-f="filtr-${id}" aria-pressed="${s.filtr === id}" data-state="${s.filtr === id ? "active" : ""}">${nazwa}${n}</button>`;
    });
    const rodzaje = Object.entries(F.RODZAJE).map(([id, nazwa]) => `<option value="${id}">${nazwa}</option>`);
    return `<div class="narzedzia" role="search" aria-label="Filtry akcji">
      <div class="tabs-list" role="group" aria-label="Stan akcji">${guziki.join("")}</div>
      <label class="label"><input type="checkbox" class="checkbox" data-pole="moje" data-f="moje"> Tylko moje</label>
      <select class="select" data-pole="rodzaj" data-f="rodzaj" aria-label="Rodzaj akcji"><option value="">Rodzaj: wszystkie</option>${rodzaje.join("")}</select>
      <input type="search" class="input" data-pole="szukaj" data-f="szukaj" aria-label="Szukaj zamówienia, oferty lub modelu" placeholder="Zamówienie, oferta lub model">
      ${saFiltry() ? `<button type="button" class="btn btn-sm btn-ghost" data-co="wyczysc" data-f="wyczysc">${ikona("x")}Wyczyść filtry</button>` : ""}
    </div>`;
  }

  function trescListy() {
    if (s.tryb === "ladowanie") {
      const pasek = `<div class="akcja"><div class="pas"><span class="skeleton kratka"></span><span class="skeleton"></span><span class="skeleton"></span><span class="skeleton"></span></div></div>`;
      return `<div class="ladowanie" role="status"><span class="tylko-czytnik">Wczytywanie akcji</span>${pasek.repeat(6)}</div>`;
    }
    if (s.tryb === "blad") {
      return `<div class="pusto" role="alert">${ikona("cloud-off", "icon-xl text-muted")}<p class="font-medium">Nie udało się odczytać stanu akcji.</p><p class="text-sm text-muted">Same akcje działają dalej.</p>
        <button type="button" class="btn btn-important" data-co="odczytaj" data-f="odczytaj">${ikona("refresh-cw")}Spróbuj ponownie</button></div>`;
    }
    if (!s.akcje.length) return `<div class="pusto">${ikona("activity", "icon-xl text-muted")}<p class="font-medium">Nic nie działa w tle.</p><p class="text-sm text-muted">Akcje z ostatnich 7 dni pojawią się tutaj.</p></div>`;
    if (!s.uklad.length) {
      const samStan = !s.moje && !s.rodzaj && !szukane();
      const brak = { nieudane: "Brak nieudanych akcji", trwajace: "Brak trwających akcji", udane: "Brak udanych akcji" }[s.filtr];
      return `<div class="pusto"><p class="font-medium">${samStan && brak ? brak : "Nic nie pasuje do filtrów"}</p><button type="button" class="btn" data-co="wyczysc" data-f="wyczysc2">Wyczyść filtry</button></div>`;
    }
    return Object.entries(SEKCJE).map(([id, nazwa]) => {
      const te = s.uklad.filter((u) => u.sekcja === id);
      return te.length
        ? `<section class="sekcja" data-k="${id}" aria-labelledby="sekcja-${id}"><h2 id="sekcja-${id}" class="text-base font-medium">${nazwa}</h2><ul class="lista">${te.map((u) => blokAkcji(akcja(u.id))).join("")}</ul></section>`
        : "";
    }).join("");
  }

  function stronaAkcji() {
    const zmiana = s.tryb === "lista" && zmienionyUklad();
    return `<div class="gora">${naglowek("Akcje w tle")}
      ${zmiana ? `<div class="row zmiana"><span class="text-sm text-muted">Część akcji zmieniła stan</span><button type="button" class="btn btn-sm" data-co="uloz" data-f="uloz">${ikona("chevrons-up-down")}Ułóż listę</button></div>` : ""}</div>
      ${narzedzia()}<div class="tresc">${trescListy()}</div>`;
  }

  function stronaModelu() {
    const a = s.akcje.find((x) => x.rodzaj === "wystawianie" && x.id === s.model);
    const etapy = ["Zdjęcia", "Dane podstawowe", "Parametry", "Tytuł", "Opis", "Wystawienie"].map((e, i) =>
      `<li ${i === 5 ? 'aria-current="step"' : ""}>${i < 5 ? ikona("check", "icon-sm dobrze") : ""}${e}</li>`);
    const opis = a.stan === "trwa" ? "Możesz wyjść z tej strony. Publikacja działa dalej." : a.stan === "udana" ? "Wszystkie oferty są na Allegro, a kolory w Merchant Center." : "Udane oferty już działają. Zostały poniższe sprawy.";
    return `<p class="text-sm text-muted powrot">Wystawianie</p>${naglowek(txt(a.tytul))}
      <ol class="etapy" aria-label="Etapy">${etapy.join("")}</ol>
      <div class="zarys" aria-hidden="true"><span>Ceny i dostawa</span><i></i><i></i><i></i></div>
      <div class="gora"><h2 class="text-lg font-medium">Publikacja</h2><p class="text-sm text-muted">${opis}</p></div>
      <ul class="lista">${blokAkcji(a, { tytul: "Allegro i Merchant Center" })}</ul>`;
  }

  function stronaPanelu() {
    const oferty = stanMakiety === "inna strona panelu";
    const kolumny = oferty ? ["", "Model", "Kolor", "Cena", "Stan"] : ["", "Numer", "Kanał", "Dostawa", "Kwota"];
    const dane = oferty
      ? F.akcja("wiele").elementy.slice(0, 20).map((e) => [e.nazwa, e.kolor, "229,99 zł", "aktywna"])
      : F.akcja("etyk-1").elementy.concat(F.akcja("etyk-2").elementy).map((e, i) => [e.id, i % 3 ? "Allegro" : "Sklep", "Paczkomat InPost", `${189 + i * 10},99 zł`]);
    return `${naglowek(oferty ? "Zarządzanie ofertami" : "Nowe zamówienia")}
      <div class="table-container tlo-strony"><table class="table"><thead><tr>${kolumny.map((k) => `<th>${k || '<span class="tylko-czytnik">Wybór</span>'}</th>`).join("")}</tr></thead>
      <tbody>${dane.map((w) => `<tr><td><span class="checkbox"></span></td>${w.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  // ---------- Menu, wskaźnik, okna, komunikat ----------

  const liczAkcje = () => ({ nieudane: s.akcje.filter((a) => a.stan === "nieudana").length, trwa: s.akcje.filter((a) => a.stan === "trwa").length });
  const udzial = (l) => (100 * (l.gotowe - l.pominiete)) / l.razem;
  // Wszystko się wykonało, ale coś trzeba domknąć: to nie jest „Nieudana”.
  const tylkoOstrzezenia = (a) => a.stan === "nieudana" && a.elementy.every((e) => ["udany", "ostrzezenie"].includes(e.stan));

  // Kolejność ustalona przy otwarciu: pozycja nie ucieka spod kursora, zmienia się tylko jej treść.
  function otworzPodglad() {
    const lista = [...s.akcje].sort((a, b) => b.data.localeCompare(a.data));
    const wg = (stan, f = () => true) => lista.filter((a) => a.stan === stan && f(a));
    s.podglad = [...wg("nieudana"), ...wg("trwa"), ...wg("udana", (a) => a.autor === JA)].slice(0, W_PODGLADZIE).map((a) => a.id);
  }
  function podglad() {
    const pozycje = s.podglad.map(akcja).filter(Boolean).map((a) => {
      const l = licz(a);
      const st = tylkoOstrzezenia(a) ? { ikona: "triangle-alert", klasa: "", nazwa: "Wymaga uwagi" } : { ...STANY[a.stan], nazwa: wynik(a)[0] };
      const stan = a.stan === "trwa" ? `${l.gotowe - l.pominiete} z ${l.razem}${l.nieudane ? `, nieudane: ${l.nieudane}` : ""}` : l.nieudane ? `do załatwienia: ${l.nieudane} z ${l.razem}` : `udane: ${l.udane} z ${l.razem}`;
      return `<li data-k="p-${a.id}"><button type="button" data-co="idz" data-a="${a.id}" data-f="idz-${a.id}">${ikona(st.ikona, st.klasa)}<span class="grow"><span class="tylko-czytnik">${st.nazwa}:</span> <b>${txt(tytulAkcji(a))}</b>
        <span class="podglad-meta">${[stan, txt(a.autor), a.kiedy].join(" · ")}</span>${a.stan === "trwa" ? `<span class="postep" role="progressbar" aria-label="Postęp" aria-valuemin="0" aria-valuemax="${l.razem}" aria-valuenow="${l.gotowe - l.pominiete}"><span style="width:${udzial(l)}%"></span></span>` : ""}</span></button></li>`;
    });
    const { nieudane, trwa } = liczAkcje();
    const brak = s.tryb !== "lista" ? "Nie udało się odczytać stanu akcji. Same akcje działają dalej." : nieudane || trwa ? "" : "Teraz nic nie działa w tle.";
    return `<div class="popover podglad" role="dialog" aria-label="Akcje w tle" data-k="podglad">${brak ? `<p class="podglad-brak text-sm text-muted">${brak}</p>` : ""}
      ${s.tryb === "lista" && pozycje.length ? `<ul>${pozycje.join("")}</ul>` : ""}<button type="button" class="btn btn-ghost btn-sm" data-co="idz" data-f="idz">Wszystkie akcje w tle${ikona("arrow-right")}</button></div>`;
  }

  function rama() {
    const { nieudane, trwa } = liczAkcje();
    const nieznany = s.tryb !== "lista";
    const opis = s.tryb === "blad" ? "nie udało się odczytać stanu" : nieznany ? "ładowanie"
      : [nieudane && `nieudane: ${nieudane}`, trwa && `trwające: ${trwa}`].filter(Boolean).join(", ") || "nic się nie dzieje";
    const znaki = s.tryb === "blad" ? ikona("cloud-off") : nieznany || !(nieudane || trwa) ? ikona("activity", "text-muted")
      : `${nieudane ? `<span>${ikona("circle-alert", "zle")}${nieudane}</span>` : ""}${trwa ? `<span>${ikona("loader-circle", "obrot niebieska")}${trwa}</span>` : ""}`;
    return `<div class="rog" data-k="rog">
        <button type="button" class="btn btn-ghost btn-icon" data-co="menu" data-f="menu" aria-label="Otwórz menu" aria-expanded="${s.menu}">${ikona("panel-left")}</button>
        <button type="button" class="wskaznik" data-co="podglad" data-f="podglad" aria-haspopup="dialog" aria-expanded="${Boolean(s.podglad)}" aria-label="Akcje w tle, ${opis}" title="Akcje w tle, ${opis}">${znaki}</button>
        ${s.podglad ? podglad() : ""}</div>
      ${s.menu ? menu(nieznany ? 0 : nieudane) : ""}${s.okno ? okno() : ""}${komunikaty()}
      ${s.notka ? `<p class="mockup-note notka" data-k="notka" role="status">${txt(s.notka)}</p>` : ""}`;
  }

  function menu(n) {
    const grupy = [["Produkty", ["Tworzenie produktów", "Wystawione produkty", "Tabele rozmiarów", "Kategorie"]], ["Sprzedaż", ["Zamówienia", "Zwroty"]], ["Oferty", ["Zarządzanie ofertami", "Synchronizacja z Allegro", "Google Merchant Center"]], ["Raporty", ["Raporty"]]];
    return `<div class="sheet-overlay" data-co="zamknij-menu" data-k="menu"><nav class="sheet sheet-left menu" aria-label="Menu">
      <p class="text-2xl font-medium">Admin Panel</p>
      <a href="#akcje-w-tle" data-co="idz" data-f="menu-akcje">Akcje w tle${n ? `<span class="liczba" aria-label="nieudane: ${n}">${ikona("circle-alert", "icon-sm zle")}${n}</span>` : ""}</a>
      ${grupy.map(([g, linki]) => `<div><p class="text-xs text-muted">${g}</p>${linki.map((l) => `<a href="#" data-link="${l}">${l}</a>`).join("")}</div>`).join("")}</nav></div>`;
  }

  function okno() {
    const a = akcja(s.okno.a);
    let tresc;
    if (s.okno.typ === "zatrzymaj") {
      const l = licz(a);
      const n = (x) => odmien(x, ELEMENTY[a.rodzaj]);
      tresc = `<h2 class="dialog-title" id="okno-tytul">Zatrzymać: ${txt(tytulAkcji(a))}?</h2>
        <div class="dialog-description" id="okno-opis"><p><b>Wykonane i będące w toku zostaną.</b> Pominiemy tylko to, co czeka.</p>
          <ul class="liczby"><li>${ikona("check", "dobrze")}Gotowe: ${n(l.gotowe)}</li><li>${ikona("loader-circle")}W toku, dokończą się: ${n(l.wtoku)}</li><li>${ikona("skip-forward")}Pominięte: ${n(l.czeka)}</li></ul>
          <p>Pominięte możesz uruchomić później.</p></div>
        <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij" data-f="okno-nie">Nie zatrzymuj</button>
          <button type="button" class="btn btn-destructive" data-co="zatrzymaj-tak" data-f="okno-tak">Zatrzymaj</button></div>`;
    } else if (s.okno.typ === "numer") {
      const e = element(a, s.okno.e), n = NUMERY[a.rodzaj];
      tresc = `<h2 class="dialog-title" id="okno-tytul">Wykonało się: ${txt(nazwaPelna(e))}</h2>
        <div class="dialog-description numer" id="okno-opis"><p>Przepisz numer z ${n.usluga === "InPost" ? "InPostu" : "Allegro"}. ${n.po}</p>
          <div class="field"><label class="label" for="numer">${n.nazwa}</label>
            <input class="input" id="numer" data-f="numer" inputmode="numeric" autocomplete="off" aria-describedby="numer-opis" ${s.okno.blad ? 'aria-invalid="true"' : ""} ${s.okno.wpisany ? `value="${s.okno.wpisany}"` : ""}>
            <p id="numer-opis" class="${s.okno.blad ? "field-error zle" : "field-description"}" ${s.okno.blad ? 'role="alert"' : ""}>${s.okno.blad ?? n.wzor}</p></div>
          <p class="mockup-note">Makieta: wpisz dowolne ${n.wzor}. Numer zaczynający się od 0 pokaże błąd „nieznany”.</p></div>
        <div class="dialog-footer">${doUslugi(a, e, "btn-ghost")}<button type="button" class="btn btn-sm" data-co="zamknij" data-f="okno-nie">Anuluj</button>
          <button type="button" class="btn btn-sm btn-important" data-co="numer-tak" data-f="okno-tak">Zapisz</button></div>`;
    } else {
      const e = element(a, s.okno.e);
      const usluga = e.usluga.includes("InPost") ? "w InPost, czy przesyłki tam nie ma" : "na Allegro, czy oferty tam nie ma";
      tresc = `<h2 class="dialog-title" id="okno-tytul">Ponowić: ${txt(nazwaPelna(e))}?</h2>
        <div class="dialog-description ostrzezenie" id="okno-opis">${ikona("triangle-alert", "zle icon-lg")}<div><p class="font-medium">${txt(e.ryzyko)}</p><p>Najpierw sprawdź ${usluga}. Zapiszemy, kto ponowił.</p></div></div>
        <div class="dialog-footer">${doUslugi(a, e, "btn-ghost")}<button type="button" class="btn btn-sm" data-co="zamknij" data-f="okno-nie">Anuluj</button>
          <button type="button" class="btn btn-sm btn-destructive" data-co="ponow-tak" data-f="okno-tak">Nie wykonało się, ponów</button></div>`;
    }
    return `<div class="dialog-overlay" data-co="tlo-okna" data-k="okno"><div class="dialog" role="${s.okno.typ === "numer" ? "dialog" : "alertdialog"}" aria-modal="true" aria-labelledby="okno-tytul" aria-describedby="okno-opis">${tresc}</div></div>`;
  }

  function komunikaty() {
    return `<div class="komunikaty" role="status" data-k="komunikaty">${s.komunikaty.map((id) => {
      const a = akcja(id), l = licz(a), dobrze = !l.nieudane;
      return `<div class="komunikat" data-k="t-${id}">${ikona(dobrze ? "circle-check" : "circle-alert", dobrze ? "dobrze" : "zle")}
        <p class="grow"><b>${txt(tytulAkcji(a))}</b><br>${dobrze ? `gotowe, ${odmien(l.razem, ELEMENTY[a.rodzaj])}` : `udane ${l.udane} z ${l.razem}, do załatwienia: ${l.nieudane}`}</p>
        ${dobrze ? (a.wynik ? `<button type="button" class="btn btn-sm" data-co="wynik" data-a="${id}" data-f="kom-wynik-${id}">${ikona("download")}${tekstWyniku(a)}</button>` : "") : `<button type="button" class="btn btn-sm" data-co="idz" data-a="${id}" data-f="kom-idz-${id}">Zobacz nieudane</button>`}
        <button type="button" class="btn btn-ghost btn-icon" data-co="zamknij-komunikat" data-a="${id}" data-f="kom-x-${id}" aria-label="Zamknij komunikat">${ikona("x")}</button></div>`;
    }).join("")}</div>`;
  }

  // ---------- Rysowanie bez gubienia fokusu i przewinięcia ----------

  const klucz = (w) => w.dataset?.k;
  function popraw(stary, nowy) {
    if (stary.nodeType === 3) {
      if (stary.data !== nowy.data) stary.data = nowy.data;
      return;
    }
    if (stary.nodeType !== 1) return;
    for (const { name } of [...stary.attributes]) if (!nowy.hasAttribute(name)) stary.removeAttribute(name);
    for (const { name, value } of nowy.attributes) if (stary.getAttribute(name) !== value) stary.setAttribute(name, value);
    poprawDzieci(stary, nowy);
  }
  function poprawDzieci(stary, nowy) {
    const maja = new Set([...nowy.childNodes].map(klucz).filter(Boolean));
    for (const d of [...stary.childNodes]) if (klucz(d) && !maja.has(klucz(d))) d.remove();
    let biezacy = stary.firstChild;
    for (const n of [...nowy.childNodes]) {
      const k = klucz(n);
      const para = k ? [...stary.childNodes].find((d) => klucz(d) === k) : biezacy && !klucz(biezacy) ? biezacy : null;
      if (para && para.nodeName === n.nodeName) {
        if (para === biezacy) biezacy = biezacy.nextSibling;
        else stary.insertBefore(para, biezacy);
        popraw(para, n);
      } else stary.insertBefore(n, biezacy);
    }
    while (biezacy) {
      const nast = biezacy.nextSibling;
      biezacy.remove();
      biezacy = nast;
    }
  }
  function wstaw(cel, html) {
    const t = document.createElement("template");
    t.innerHTML = html.replace(/>\s+</g, "><");
    poprawDzieci(cel, t.content);
  }

  function rysuj() {
    wstaw(root, ekran === "Wystawianie modelu" ? stronaModelu() : ekran === "Wskaźnik" || ekran === "Komunikat" ? stronaPanelu() : stronaAkcji());
    wstaw(document.getElementById("rama"), rama());
    for (const pole of root.querySelectorAll("[data-pole]")) {
      const w = s[pole.dataset.pole];
      if (pole.type === "checkbox") pole.checked = w;
      else if (pole.value !== w) pole.value = w;
    }
    document.querySelector(".panel-main").toggleAttribute("inert", Boolean(s.okno || s.menu));
  }
  const fokus = (f) => document.querySelector(`#rama [data-f="${f}"], .mockup-active .mockup-active [data-f="${f}"]`)?.focus({ preventScroll: true });
  const oglos = (t) => (document.getElementById("ogloszenia").textContent = t);

  let zegarNotki;
  function notka(t) {
    s.notka = t;
    clearTimeout(zegarNotki);
    zegarNotki = setTimeout(() => { s.notka = null; rysuj(); }, 4000);
    rysuj();
  }

  // ---------- Zmiany stanu ----------

  function przelicz(a) {
    const byl = a.stan;
    if (a.elementy.some((e) => F.W_TOKU.includes(e.stan))) a.stan = "trwa";
    else if (a.elementy.some((e) => F.NIEUDANE.includes(e.stan))) a.stan = "nieudana";
    else if (a.elementy.some((e) => e.stan === "pominiety")) a.stan = "zatrzymana";
    else a.stan = "udana";
    if (a.stan !== "trwa") {
      a.konczy = false;
      if (a.zbiorczo && doUlozenia(a) && !s.pelne.has(a.id)) ulozWiersze(a);
      a.zbiorczo = false;
    }
    if (a.stan === "trwa" || byl !== "trwa" || a.autor !== JA) return;
    if (a.stan === "zatrzymana") return;
    pokazKomunikat(a);
  }

  // Bez komunikatu, gdy wynik widać na ekranie: w zakładce i w karcie tego modelu.
  const widacWynik = (a) => (ekran === "Wystawianie modelu" ? s.model === a.id : !["Wskaźnik", "Komunikat"].includes(ekran));
  function pokazKomunikat(a) {
    if (widacWynik(a)) return;
    s.komunikaty = [...s.komunikaty.filter((id) => id !== a.id), a.id];
    if (licz(a).nieudane) return;
    const ten = s;
    // Udany znika sam po 10 s, ale nie spod kursora ani fokusu.
    const zniknij = () => {
      if (s !== ten) return;
      const k = document.querySelector(`.komunikat[data-k="t-${a.id}"]`);
      if (k?.matches(":hover, :focus-within")) return setTimeout(zniknij, 2000);
      s.komunikaty = s.komunikaty.filter((id) => id !== a.id);
      rysuj();
    };
    setTimeout(zniknij, 10000);
  }

  function ponow(a, e) {
    if (F.W_TOKU.includes(e.stan)) return;
    // Bez poprawki błąd danych wraca. W dużej akcji co trzydziesty element nie udaje się jeszcze raz.
    const nr = a.elementy.indexOf(e);
    const wroci = e.stan === "dane" ? !e.poprawione : e.stan === "przejsciowy" && !e.nadal && a.elementy.length > 30 && nr % 30 === 7;
    e.poPonowieniu = wroci ? { stan: e.stan, nadal: true } : { stan: "udany" };
    e.poprzedni = e.stan;
    e.stan = "czeka";
    a.zalatwil = undefined;
  }

  function zakoncz(a, e) {
    const w = e.poPonowieniu ?? { stan: "udany" };
    e.poPonowieniu = undefined;
    e.kto = undefined;
    e.czas = undefined;
    e.stan = w.stan;
    if (w.nadal) {
      e.nadal = teraz();
      if (e.proby) e.proby += 3;
    } else if (a.wiersze.includes(e.id)) e.slad = `Ponowione o ${teraz()}`;
    const wsp = a.wspolne.find((x) => x.ids.includes(e.id));
    if (wsp) {
      const te = elementyWiersza(a, wsp);
      const zle = te.filter((x) => x.stan === "dane").length;
      if (!te.some((x) => F.W_TOKU.includes(x.stan))) oglos(`Ponowione poprawione: udane ${te.length - zle} z ${te.length}`);
    } else if (a.wiersze.includes(e.id) && a.elementy.length < 20) oglos(`${nazwaPelna(e)}: ${w.nadal ? "nadal nieudane" : "udane"}`);
  }

  // Co sekundę: zwykłe elementy trwają 5–8 s, ponawiane 2 s.
  function tik() {
    if (!s || s.tryb !== "lista") return;
    let zmiana = false;
    for (const a of s.akcje.filter((x) => x.stan === "trwa" && !x.stoi)) {
      zmiana = true;
      for (const e of a.elementy) {
        if (e.stan === "ponawianie") {
          e.sekundy = (e.sekundy ?? Number(e.powod.match(/(\d+) s/)?.[1] ?? 40)) - 1;
          e.powod = e.powod.replace(/\d+ s/, `${Math.max(e.sekundy, 1)} s`);
          if (e.sekundy <= 0) e.stan = "wtoku";
        } else if (e.stan === "wtoku") {
          e.czas = (e.czas ?? (e.poPonowieniu ? 2 : 5 + (a.elementy.indexOf(e) % 4))) - 1;
          if (e.czas <= 0) zakoncz(a, e);
        }
      }
      const ponawiane = a.elementy.filter((e) => e.stan === "czeka" && e.poPonowieniu);
      ponawiane.slice(0, 8).forEach((e) => (e.stan = "wtoku"));
      const wolne = 3 - a.elementy.filter((e) => e.stan === "wtoku").length;
      if (wolne > 0) a.elementy.filter((e) => e.stan === "czeka").slice(0, wolne).forEach((e) => (e.stan = "wtoku"));
      przelicz(a);
    }
    if (zmiana) rysuj();
  }

  // Przejście z podglądu, menu albo komunikatu do akcji w zakładce, na tych samych danych.
  function przejdz(id) {
    Object.assign(s, { podglad: null, menu: false, filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "", tryb: "lista", wskazana: id ?? null });
    s.komunikaty = []; // wyniki widać teraz na liście
    uloz();
    const juz = ekran === "Akcje w tle" || !["Wskaźnik", "Komunikat", "Wystawianie modelu"].includes(ekran);
    if (!juz) {
      zywe = true;
      [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === "Akcje w tle").click();
    } else rysuj();
    const cel = id && document.getElementById(`akcja-${id}`);
    if (cel) {
      fokus(`tytul-${id}`);
      cel.scrollIntoView({ block: cel.offsetHeight > innerHeight * 0.7 ? "start" : "center" });
    } else window.scrollTo(0, 0);
  }

  const CZYNNOSCI = {
    filtr: (b) => { s.filtr = b.dataset.filtr; uloz(); },
    wyczysc: () => { Object.assign(s, { filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "" }); uloz(); rysuj(); fokus("filtr-wszystkie"); },
    uloz: () => { uloz(); rysuj(); fokus(`filtr-${s.filtr}`); },
    rozwin: (b, a) => przelacz(s.otwarte, a.id),
    pelna: (b, a) => przelacz(s.pelne, a.id),
    odczytaj: () => {
      s.tryb = "ladowanie";
      const ten = s;
      setTimeout(() => { if (s === ten) { s.tryb = "lista"; uloz(); rysuj(); fokus("filtr-wszystkie"); } }, 1200);
    },
    popraw: (b, a, e) => { e.poprawione = true; notka(`Makieta: otwiera się „${e.popraw}” (${nazwaPelna(e)}). Po poprawce „Ponów” się uda.`); },
    ponow: (b, a, e) => { ponow(a, e); przelicz(a); rysuj(); fokus(`kroki-${a.id}-${e.id}`); },
    zbiorczo: (b, a) => { a.zbiorczo = true; a.elementy.filter((e) => e.stan === "przejsciowy").forEach((e) => ponow(a, e)); przelicz(a); rysuj(); fokus(`tytul-${a.id}`); },
    wykonane: (b, a, e) => { otworzOkno({ typ: "numer", a: a.id, e: e.id, powrot: b.dataset.f }); fokus("numer"); },
    "numer-tak": () => {
      const a = akcja(s.okno.a), e = element(a, s.okno.e), n = NUMERY[a.rodzaj];
      const numer = document.getElementById("numer").value.replace(/\s/g, "");
      const blad = !numer ? `Podaj ${n.nazwa.toLowerCase()}.` : !n.dobry.test(numer) ? `${n.nazwa} ma ${n.wzor}. Sprawdź, czy przepisany jest cały.`
        : numer.startsWith("0") ? nieznanyNumer(n) : "";
      if (blad) {
        s.okno.blad = blad;
        rysuj();
        return fokus("numer");
      }
      s.okno = null;
      wykonane(a, e, numer);
      oglos(`${nazwaPelna(e)}: oznaczone jako wykonane`);
      rysuj();
      fokus(`kroki-${a.id}-${e.id}`);
    },
    poprawWspolne: (b, a) => { const te = wspolny(a, b).map((id) => element(a, id)); te.forEach((e) => (e.poprawione = true)); notka(`Makieta: otwiera się „${te[0].popraw}”. Po poprawce „Ponów poprawione” się uda.`); },
    ponowWspolne: (b, a) => {
      wspolny(a, b).map((id) => element(a, id)).filter((e) => e.stan === "dane").forEach((e) => ponow(a, e));
      przelicz(a);
      rysuj();
      fokus(`kroki-${a.id}-${b.dataset.w}`);
    },
    niewykonane: (b, a, e) => otworzOkno({ typ: "ponow", a: a.id, e: e.id, powrot: b.dataset.f }),
    zatrzymaj: (b, a) => otworzOkno({ typ: "zatrzymaj", a: a.id, powrot: b.dataset.f }),
    zamknij: () => zamknijOkno(),
    "tlo-okna": (b, a, e, ev) => ev.target === b && zamknijOkno(),
    "ponow-tak": () => {
      const { a: ia, e: ie } = s.okno;
      const a = akcja(ia), e = element(a, ie);
      s.okno = null;
      CZYNNOSCI.ponow(null, a, e);
    },
    "zatrzymaj-tak": () => {
      const a = akcja(s.okno.a);
      s.okno = null;
      zatrzymaj(a);
      rysuj();
      fokus(`tytul-${a.id}`);
    },
    pominiete: (b, a) => { a.elementy.filter((e) => e.stan === "pominiety").forEach((e) => (e.stan = "czeka")); a.zatrzymal = undefined; przelicz(a); rysuj(); fokus(`tytul-${a.id}`); },
    zalatwione: (b, a) => { zalatw(a); rysuj(); fokus(`tytul-${a.id}`); oglos(`${a.tytul}: załatwione`); },
    wynik: (b, a) => notka(`Makieta: ${tekstWyniku(a).replace("Pobierz", "pobiera się plik PDF,")}.`),
    podglad: () => { if (s.podglad) s.podglad = null; else otworzPodglad(); s.menu = false; },
    menu: () => { s.menu = !s.menu; s.podglad = null; rysuj(); fokus(s.menu ? "menu-akcje" : "menu"); },
    "zamknij-menu": (b, a, e, ev) => { if (ev.target === b) { s.menu = false; rysuj(); fokus("menu"); } },
    idz: (b, a) => przejdz(a?.id),
    "zamknij-komunikat": (b, a) => { s.komunikaty = s.komunikaty.filter((id) => id !== a.id); },
  };

  const wspolny = (a, b) => a.wspolne.find((w) => w.miejsce === b.dataset.w).ids;
  const nieznanyNumer = (n) => `${n.usluga} nie ma ${n.nazwa === "Numer oferty" ? "oferty" : "przesyłki"} o tym numerze. Sprawdź, czy jest przepisany dobrze.`;
  function wykonane(a, e, numer) {
    e.stan = "udany";
    e.slad = `Oznaczone jako wykonane: ${JA}, ${teraz()}. ${NUMERY[a.rodzaj].nazwa}: ${numer}`;
    przelicz(a);
  }
  const przelacz = (zbior, id) => (zbior.has(id) ? zbior.delete(id) : zbior.add(id));
  function zatrzymaj(a) {
    a.elementy.filter((e) => e.stan === "czeka" || e.stan === "ponawianie").forEach((e) => (e.stan = e.poPonowieniu ? e.poprzedni : "pominiety"));
    a.konczy = true;
    a.zatrzymal = { kto: JA, kiedy: `dziś, ${teraz()}` };
    przelicz(a);
  }
  function zalatw(a) {
    a.stan = "zalatwiona";
    a.zalatwil = { kto: JA, kiedy: `dziś, ${teraz()}` };
    s.otwarte.delete(a.id);
    s.pelne.delete(a.id);
  }
  function otworzOkno(o) {
    s.okno = o;
    rysuj();
    fokus("okno-nie");
  }
  function zamknijOkno() {
    const { powrot } = s.okno;
    s.okno = null;
    rysuj();
    fokus(powrot);
  }

  document.addEventListener("click", (ev) => {
    if (!s) return;
    const link = ev.target.closest("[data-link]");
    if (link) {
      ev.preventDefault();
      notka(`Makieta: tu otwiera się ${link.dataset.link}`);
      return;
    }
    const b = ev.target.closest("[data-co]");
    if (s.podglad && !ev.target.closest(".rog") && !ev.target.closest(".mockup-toolbar, .mockup-states")) {
      s.podglad = null;
      rysuj();
    }
    if (!b) return;
    if (b.tagName === "A") ev.preventDefault();
    if (s.wskazana && b.dataset.co !== "idz") s.wskazana = null;
    const a = b.dataset.a && akcja(b.dataset.a);
    CZYNNOSCI[b.dataset.co](b, a, a && b.dataset.e && element(a, b.dataset.e), ev);
    rysuj();
  });
  document.addEventListener("input", (ev) => {
    const pole = ev.target.dataset?.pole;
    if (!pole) return;
    s[pole] = ev.target.type === "checkbox" ? ev.target.checked : ev.target.value;
    uloz();
    rysuj();
  });
  document.addEventListener("keydown", (ev) => {
    if (!s) return;
    if (ev.key === "Escape") {
      if (s.okno) zamknijOkno();
      else if (s.menu || s.podglad) {
        const f = s.menu ? "menu" : "podglad";
        s.menu = false; s.podglad = null;
        rysuj();
        fokus(f);
      }
    }
    if (ev.key === "Enter" && ev.target.id === "numer") { ev.preventDefault(); CZYNNOSCI["numer-tak"](); }
    if (ev.key === "Tab" && (s.okno || s.menu)) {
      const cele = [...document.querySelectorAll(s.okno ? ".dialog :is(button, a, input)" : ".menu a")];
      const i = cele.indexOf(document.activeElement);
      ev.preventDefault();
      cele[(i + (ev.shiftKey ? -1 : 1) + cele.length) % cele.length].focus();
    }
  }, true);

  // ---------- Stany makiety ----------

  const koniecPonowien = (a) => a.elementy.forEach((e) => { if (e.stan === "ponawianie" || e.stan === "dane") Object.assign(e, { stan: "udany", powod: undefined }); });
  const SCENY = {
    "tylko trwające": () => { s.akcje = s.akcje.filter((a) => a.stan === "trwa"); koniecPonowien(s.akcje.find((a) => a.id === "wyr-1")); },
    "brak akcji": () => { s.akcje = []; },
    "filtr bez wyników": () => { s.filtr = "nieudane"; s.rodzaj = "zestawy"; },
    "ładowanie": () => { s.tryb = "ladowanie"; },
    "błąd odczytu": () => { s.tryb = "blad"; },
    "różne powody": () => { s.filtr = "nieudane"; },
    "wspólny powód": () => { s.filtr = "nieudane"; s.akcje = s.akcje.map((a) => (a.id === "wyst-1" ? zCena(a) : a)); },
    "100 nieudanych": () => { s.filtr = "nieudane"; s.akcje.unshift(F.akcja("wiele")); },
    "udane z ostrzeżeniem": () => { s.filtr = "nieudane"; s.akcje = [F.akcja("ostrzezenie"), ...s.akcje.filter((a) => a.id !== "wyst-1")]; },
    "po ponowieniu": (po) => {
      s.filtr = "nieudane";
      po.push(() => {
        const w = akcja("wyst-1"), e = akcja("etyk-1");
        Object.assign(element(w, "biały-gmc"), { stan: "udany", slad: "Ponowione o 10:19" });
        w.elementy.filter((x) => x.miejsce).forEach((x) => (x.nadal = "10:19"));
        Object.assign(element(e, "H9DQS64"), { stan: "wtoku", kto: "Anna", czas: 25, poPonowieniu: { stan: "udany" } });
        Object.assign(element(e, "N5QWE12"), { stan: "udany", slad: "Oznaczone jako wykonane: Anna, 10:18. Numer przesyłki: 620999512345678901234567" });
        przelicz(e);
      });
    },
    "oznaczanie jako załatwione": (po) => { s.filtr = "nieudane"; po.push(() => zalatw(akcja("etyk-1"))); },
    element: () => samoSprawdzenie(),
    "podanie numeru": () => { samoSprawdzenie(); s.okno = { ...oknoNumeru }; },
    "numer nieznany": () => { samoSprawdzenie(); s.okno = { ...oknoNumeru, wpisany: "020999512345678901234567", blad: nieznanyNumer(NUMERY.etykiety) }; },
    "ostrzeżenie przed ponowieniem": () => { samoSprawdzenie(); s.okno = { typ: "ponow", a: "etyk-1", e: "N5QWE12", powrot: "niewykonane-etyk-1-N5QWE12" }; },
    "po decyzji „Wykonało się”": (po) => { samoSprawdzenie(); po.push(() => { const a = akcja("etyk-1"); wykonane(a, element(a, "N5QWE12"), "620999512345678901234567"); }); },
    "w toku z błędem": () => { s.filtr = "trwajace"; },
    "potwierdzenie zatrzymania": () => { s.filtr = "trwajace"; s.okno = { typ: "zatrzymaj", a: "wyr-1", powrot: "zatrzymaj-wyr-1" }; },
    "po zatrzymaniu": () => { zatrzymaj(akcja("wyr-1")); const a = akcja("wyr-1"); a.elementy.filter((e) => e.stan === "wtoku").forEach((e) => (e.stan = "udany")); przelicz(a); },
    "nic się nie dzieje": () => { s.akcje = s.akcje.filter((a) => !["nieudana", "trwa"].includes(a.stan)); },
    "rozwinięta lista": () => { otworzPodglad(); },
    "udana z wynikiem": () => { const a = akcja("etyk-1"); a.elementy.forEach((e) => (e.stan = "udany")); a.stan = "udana"; pokazKomunikat(a); },
    "z błędami": () => pokazKomunikat(akcja("etyk-1")),
  };
  const oknoNumeru = { typ: "numer", a: "etyk-1", e: "N5QWE12", powrot: "wykonane-etyk-1-N5QWE12" };
  function samoSprawdzenie() {
    s.filtr = "nieudane";
    s.akcje = s.akcje.filter((a) => ["etyk-1", "wyst-1"].includes(a.id));
    const [w, e] = [akcja("wyst-1"), akcja("etyk-1")];
    for (const a of [w, e]) a.elementy.forEach((x) => { if (["dane", "przejsciowy"].includes(x.stan)) x.stan = "udany"; });
  }

  function zacznij() {
    ekran = document.querySelector("[data-screen].mockup-active").dataset.screen;
    root = document.querySelector("[data-screen].mockup-active [data-when].mockup-active");
    stanMakiety = root.dataset.when;
    if (zywe) {
      zywe = false;
      rysuj();
      return;
    }
    s = {
      akcje: akcjeD(), tryb: "lista", filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "", uklad: [],
      otwarte: new Set(), pelne: new Set(), wskazana: null, okno: null, menu: false, podglad: null, komunikaty: [], notka: null, model: null,
    };
    const po = []; // zmiany po ułożeniu listy: widać je tak, jak zobaczyłby je pracownik w trakcie pracy
    if (ekran === "Wystawianie modelu") {
      const a = { "w toku": () => F.akcja("wystawianieTrwa"), "częściowo nieudane": () => ({ ...zeZdjeciem(F.akcja("wyst-1")), autor: JA }), udane: () => F.akcja("wystawianieUdane") }[stanMakiety]();
      s.akcje = [a, ...s.akcje.filter((x) => x.id !== a.id)];
      s.model = a.id;
      s.otwarte.add(a.id);
    } else if (ekran === "Wskaźnik" && stanMakiety === "trwa") {
      s.akcje = s.akcje.filter((a) => a.stan !== "nieudana");
      koniecPonowien(akcja("wyr-1"));
    } else SCENY[stanMakiety]?.(po);
    uloz();
    po.forEach((f) => f());
    root.replaceChildren();
    rysuj();
    if (s.okno) fokus(s.okno.typ === "numer" ? "numer" : "okno-nie");
  }

  document.addEventListener("DOMContentLoaded", () => {
    zacznij();
    document.addEventListener("mockup:screen", zacznij);
    document.addEventListener("click", (ev) => ev.target.closest(".mockup-states button") && zacznij());
    setInterval(tik, 1000);
  });
})();
