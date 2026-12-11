// Wariant B: po lewej lista akcji z powodami, po prawej jedna otwarta akcja.
// Jedna strona panelu rysowana w aktywnym panelu stanu (ekran + stan z paska makiety).
// Rysowanie łączy nowy HTML z istniejącym (scal), więc postęp w tle nie rusza fokusu, przewinięcia ani tego, co otwarte.
(() => {
  const F = window.F9;
  const { ikona, licz, JA } = F;
  const TERAZ = "dziś, 10:20";
  const LIMIT = 5;

  let s; // stan strony
  let root; // aktywny panel
  let czasy = [];

  const nowyStan = (akcje = F.akcje()) => ({
    widok: "akcje", // "akcje" | "zamowienia" | "oferty" | "karta"
    tryb: "lista", // "lista" | "ladowanie" | "blad"
    akcje, wybrana: null,
    filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "",
    zalatwiane: new Set(), // elementy ruszone w otwartej akcji: zostają na miejscu razem z wynikiem
    rozwiniete: new Set(), // "akcja:udane" itd.
    wskazany: null, // element, do którego prowadził ostatni klik na liście
    okno: null, podglad: null, menu: false, powrot: null, komunikaty: [],
    uklad: null, kluczUkladu: "",
  });

  // ---------- Teksty ----------

  const esc = (t) => String(t).replace(/[&<>"]/g, (z) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[z]);
  const odmiana = (n, jeden, kilka, wiele) => {
    const d = n % 10, d2 = n % 100;
    return n === 1 ? jeden : d >= 2 && d <= 4 && !(d2 >= 12 && d2 <= 14) ? kilka : wiele;
  };
  const RZECZ = {
    wystawianie: ["pozycja", "pozycje", "pozycji"], tlo: ["zdjęcie", "zdjęcia", "zdjęć"], wyroznienia: ["oferta", "oferty", "ofert"],
    etykiety: ["zamówienie", "zamówienia", "zamówień"], zestawy: ["zestaw", "zestawy", "zestawów"], ceny: ["oferta", "oferty", "ofert"],
    system: ["zadanie", "zadania", "zadań"],
  };
  const ile = (a, n) => `${n} ${odmiana(n, ...RZECZ[a.rodzaj])}`;
  const zdanie = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);
  const maly = (t) => t[0].toLowerCase() + t.slice(1);
  const SPRAWA = {
    dane: { ikona: "pencil", tekst: "Popraw dane" },
    sprawdz: { ikona: "search", tekst: "Wymaga sprawdzenia" },
    ostrzezenie: { ikona: "triangle-alert", tekst: "Udane, ale wymaga uwagi" },
    przejsciowy: { ikona: "refresh-cw", tekst: "Można ponowić" },
  };
  const KOLEJNOSC = ["dane", "sprawdz", "ostrzezenie", "przejsciowy"];
  const STAN = {
    nieudana: { ikona: "circle-alert", klasa: "text-destructive", tekst: "Nieudana" },
    trwa: { ikona: "loader-circle", klasa: "text-brand spin", tekst: "Trwa" },
    udana: { ikona: "circle-check", klasa: "text-success", tekst: "Udana" },
    zatrzymana: { ikona: "circle-stop", klasa: "text-muted", tekst: "Zatrzymana" },
    zalatwiona: { ikona: "check-check", klasa: "text-muted", tekst: "Załatwiona ręcznie" },
  };

  // Wszystko się wykonało, ale coś trzeba jeszcze domknąć: to nie jest „Nieudana”.
  const stan = (a) =>
    a.stan === "nieudana" && a.elementy.filter(nieudany).every((e) => e.stan === "ostrzezenie") ? { ikona: "triangle-alert", klasa: "", tekst: "Wymaga uwagi" } : STAN[a.stan];

  const nieudany = (e) => F.NIEUDANE.includes(e.stan);
  const trwaElement = (e) => F.W_TOKU.includes(e.stan);
  const udany = (e) => e.stan === "udany";
  const akcja = (id) => s.akcje.find((a) => a.id === id);
  const pelnaNazwa = (a, e) =>
    a.grupy && a.rodzaj === "wystawianie" ? `${e.grupa}, ${e.nazwa.startsWith("Rozmiar") ? maly(e.nazwa) : e.nazwa}`
      : ["wyroznienia", "zestawy"].includes(a.rodzaj) ? `${e.nazwa}, ${e.opis}` : e.nazwa;
  const wgSprawy = (a) => a.elementy.filter(nieudany).sort((x, y) => KOLEJNOSC.indexOf(x.stan) - KOLEJNOSC.indexOf(y.stan));
  const powod = (e) => `${zdanie(e.powod)}${e.stan === "przejsciowy" ? ` ${e.proby} ${odmiana(e.proby, "próba", "próby", "prób")} bez skutku.` : ""}`;

  const meta = (a) => {
    const rodzaj = F.RODZAJE[a.rodzaj];
    const czesci = a.rodzaj === "system" ? ["Zadanie automatyczne"] : a.tytul.startsWith(rodzaj) ? [a.autor] : [rodzaj, a.autor];
    czesci.push(a.kiedy);
    if (a.powtorzenia && a.stan === "nieudana") czesci.push(`${a.powtorzenia} ${odmiana(a.powtorzenia, "awaria", "awarie", "awarii")} z rzędu`);
    return czesci.join(" · ");
  };
  const ktoZamknal = (a) =>
    a.stan === "zalatwiona" ? `Załatwione ręcznie: ${a.zalatwil.kto}, ${a.zalatwil.kiedy}`
      : a.zatrzymal && a.stan !== "udana" ? `Zatrzymane: ${a.zatrzymal.kto}, ${a.zatrzymal.kiedy}` : "";
  // Etykieta potwierdzona ręcznie nie wróciła z InPostu do panelu, więc nie ma jej w pliku.
  function wynik(a) {
    const n = a.elementy.filter((e) => udany(e) && !e.potwierdzil).length;
    return a.wynik && n && a.stan !== "trwa" ? `Pobierz ${n} ${odmiana(n, "etykietę", "etykiety", "etykiet")}` : "";
  }
  const postep = (l) => `<span class="b-pasek" role="progressbar" aria-label="Postęp" aria-valuemin="0" aria-valuemax="${l.razem}" aria-valuenow="${l.gotowe - l.pominiete}"><span style="width:${(100 * (l.gotowe - l.pominiete)) / l.razem}%"></span></span>`;

  // ---------- Lista: filtry i sekcje ----------

  // Zadanie automatyczne, które się naprawiło, nie zostaje na liście.
  const naLiscie = () => s.akcje.filter((a) => !(a.rodzaj === "system" && a.stan === "udana"));
  const sekcja = (a) => (a.stan === "nieudana" ? "nieudane" : a.stan === "trwa" ? "trwajace" : "zakonczone");
  const bezOgonkow = (t) => t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "");
  const slowa = () => bezOgonkow(s.szukaj).split(/\s+/).filter(Boolean);

  // null: akcja nie pasuje. Tablica: elementy, dzięki którym pasuje (pusta, gdy pasuje sam tytuł).
  function trafienia(a) {
    const szukane = slowa();
    const opis = bezOgonkow(`${a.tytul} ${F.RODZAJE[a.rodzaj]} ${a.autor}`);
    if (szukane.every((x) => opis.includes(x))) return [];
    const elementy = a.elementy.filter((e) => {
      const tekst = `${opis} ${bezOgonkow(`${e.nazwa} ${e.opis ?? ""} ${e.grupa ?? ""}`)}`;
      return szukane.every((x) => tekst.includes(x));
    });
    return elementy.length ? elementy : null;
  }
  const bezStanu = () => naLiscie().filter((a) => (!s.moje || a.autor === JA) && (!s.rodzaj || a.rodzaj === s.rodzaj) && trafienia(a));
  const FILTRY = {
    wszystkie: ["Wszystkie", () => true], nieudane: ["Nieudane", (a) => a.stan === "nieudana"],
    trwajace: ["Trwające", (a) => a.stan === "trwa"], udane: ["Udane", (a) => a.stan === "udana"],
  };
  const widoczne = () => bezStanu().filter(FILTRY[s.filtr][1]).sort((a, b) => b.data.localeCompare(a.data));

  // Dopóki kursor albo fokus klawiatury jest na liście, wiersze nie zmieniają miejsc.
  function ukladListy() {
    const klucz = [s.filtr, s.moje, s.rodzaj, s.szukaj].join("|");
    const lista = root.querySelector(".b-lista");
    const zajeta = lista && (lista.matches(":hover") || lista.querySelector(":focus-visible"));
    if (!s.uklad || !zajeta || klucz !== s.kluczUkladu) {
      s.kluczUkladu = klucz;
      s.uklad = { nieudane: [], trwajace: [], zakonczone: [] };
      for (const a of widoczne()) s.uklad[sekcja(a)].push(a.id);
    }
    return s.uklad;
  }
  const kolejnoscNaLiscie = () => Object.values(s.uklad ?? ukladListy()).flat();

  function filtrZmieniony() {
    s.uklad = null;
    const ids = Object.values(ukladListy()).flat();
    if (!ids.includes(s.wybrana)) wybierz(ids[0] ?? null);
  }

  function wybierz(id, elementId = null) {
    if (id !== s.wybrana) s.zalatwiane = new Set();
    s.wybrana = id;
    s.wskazany = elementId;
    const e = elementId && akcja(id).elementy.find((x) => x.id === elementId);
    if (!e) return;
    const pozycja = wgSprawy(akcja(id)).indexOf(e);
    if (pozycja >= LIMIT || (pozycja >= 0 && akcja(id).grupy)) s.rozwiniete.add(`${id}:nieudane`);
    if (udany(e) && !s.zalatwiane.has(e.id)) s.rozwiniete.add(`${id}:udane`);
    if (trwaElement(e)) s.rozwiniete.add(`${id}:trwa`);
    if (e.stan === "pominiety") s.rozwiniete.add(`${id}:pominiete`);
  }

  // ---------- Lista: HTML ----------

  function wierszListy(a) {
    const l = licz(a);
    const st = stan(a);
    const otwarta = a.id === s.wybrana;
    const bledy = a.stan === "zalatwiona" ? [] : wgSprawy(a);
    const pokazane = bledy.slice(0, LIMIT);
    const znalezione = slowa().length ? (trafienia(a) ?? []).filter((e) => !pokazane.includes(e)) : [];
    const linia = (e, tresc, ik, klasa = "") => `<li data-k="l-${e.id}"><button type="button" class="b-linia" data-akcja="${a.id}" data-element="${e.id}">${ikona(ik, `icon-sm ${klasa}`)}<span>${tresc}</span></button></li>`;
    const zamkniecie = ktoZamknal(a);
    return `<li class="b-akcja ${otwarta ? "otwarta" : ""}" data-k="a-${a.id}">
      <button type="button" class="b-akcja-glowa" data-akcja="${a.id}" ${otwarta ? 'aria-current="true"' : ""}>
        ${ikona(st.ikona, st.klasa)}<span class="sr-only">${st.tekst}:</span>
        <span class="grow"><span class="b-tytul">${esc(a.tytul)}</span><span class="b-meta">${esc(meta(a))}</span>
          ${zamkniecie ? `<span class="b-meta">${zamkniecie}</span>` : ""}
          ${a.stan === "trwa" ? postep(l) : ""}</span>
        <span class="b-licznik">${a.stan === "trwa" ? l.gotowe - l.pominiete : l.udane} z ${l.razem}</span>${ikona("chevron-right", "icon-sm b-strzalka")}
      </button>
      ${pokazane.length || znalezione.length ? `<ul class="b-linie">
        ${pokazane.map((e) => linia(e, `<b>${esc(pelnaNazwa(a, e))}</b> <span class="sr-only">${SPRAWA[e.stan].tekst}.</span><span class="b-powod">${esc(zdanie(e.powod))}</span>`, SPRAWA[e.stan].ikona)).join("")}
        ${bledy.length > LIMIT ? `<li data-k="wiecej"><button type="button" class="b-linia" data-akcja="${a.id}" data-wiecej>${ikona("ellipsis", "icon-sm")}<span>i jeszcze ${bledy.length - LIMIT}</span></button></li>` : ""}
        ${znalezione.slice(0, 3).map((e) => linia(e, `<b>${esc(pelnaNazwa(a, e))}</b> <span class="b-powod">${stanSlownie(e)}</span>`, nieudany(e) ? SPRAWA[e.stan].ikona : udany(e) ? "check" : "clock")).join("")}
        ${znalezione.length > 3 ? `<li class="b-reszta" data-k="reszta">i jeszcze ${znalezione.length - 3} pasujących</li>` : ""}
      </ul>` : ""}</li>`;
  }
  const stanSlownie = (e) => (nieudany(e) ? esc(zdanie(e.powod)) : { udany: "gotowe", wtoku: "w toku", czeka: "czeka", ponawianie: "czeka na następną próbę", pominiety: "pominięte" }[e.stan]);

  function listaHtml() {
    const u = ukladListy();
    const blok = (klucz, tytul) => (u[klucz].length
      ? `<section data-k="s-${klucz}" aria-labelledby="b-s-${klucz}"><h2 id="b-s-${klucz}">${tytul} <span class="text-muted">${u[klucz].length}</span></h2><ul>${u[klucz].map((id) => wierszListy(akcja(id))).join("")}</ul></section>` : "");
    const pusta = !Object.values(u).flat().length;
    return `<div class="b-lista" data-k="lista">${pusta ? pustaLista() : ""}${blok("nieudane", "Nieudane")}${blok("trwajace", "Trwające")}${blok("zakonczone", "Zakończone, ostatnie 7 dni")}</div>`;
  }
  function pustaLista() {
    const inne = s.moje || s.rodzaj || slowa().length;
    const tekst = s.filtr !== "wszystkie" && !inne ? { nieudane: "Brak nieudanych akcji", trwajace: "Nic teraz nie trwa", udane: "Brak udanych akcji z ostatnich 7 dni" }[s.filtr] : "Nic nie pasuje do filtrów";
    return `<div class="b-pusto" data-k="pusto"><p>${tekst}</p><button type="button" class="btn btn-sm" data-wyczysc data-k="wyczysc">Wyczyść filtry</button></div>`;
  }

  function filtryHtml() {
    const pula = bezStanu();
    return `<div class="b-filtry" data-k="filtry">
      <div class="tabs-list" role="group" aria-label="Stan akcji">${Object.entries(FILTRY).map(([k, [t, f]]) => `<button type="button" class="tabs-trigger" data-filtr="${k}" data-state="${s.filtr === k ? "active" : "inactive"}" aria-pressed="${s.filtr === k}">${t} <span>${pula.filter(f).length}</span></button>`).join("")}</div>
      <label class="label b-moje"><input type="checkbox" class="checkbox" data-moje ${s.moje ? "checked" : ""}>Tylko moje</label>
      <span class="b-rodzaj"><select class="select" data-rodzaj aria-label="Rodzaj akcji"><option value="">Rodzaj: wszystkie</option>${Object.entries(F.RODZAJE).map(([k, t]) => `<option value="${k}" ${s.rodzaj === k ? "selected" : ""}>${t}</option>`).join("")}</select>${ikona("chevron-down")}</span>
      <span class="b-szukaj">${ikona("search")}<input class="input" type="search" data-szukaj value="${esc(s.szukaj)}" placeholder="Szukaj zamówienia, oferty lub modelu" aria-label="Szukaj zamówienia, oferty lub modelu"></span>
    </div>`;
  }

  // ---------- Otwarta akcja (zakładka i karta modelu) ----------

  function elementHtml(a, e) {
    const st = nieudany(e) ? SPRAWA[e.stan] : null;
    const p = (atr, tekst, klasa = "", ik = "") => `<button type="button" class="btn btn-sm ${klasa}" ${atr} data-k="${atr.split(/[ =]/)[0]}" aria-label="${tekst}: ${esc(pelnaNazwa(a, e))}">${tekst}${ik ? ikona(ik) : ""}</button>`;
    const przyciski = {
      dane: () => p("data-popraw", e.popraw) + p("data-ponow", "Ponów", "btn-outline"),
      przejsciowy: () => p("data-ponow", "Ponów"),
      ostrzezenie: () => p("data-ponow", e.akcjaFunkcji),
      sprawdz: () => p("data-usluga", e.usluga, "", "external-link") + p("data-wykonalo", "Wykonało się", "btn-outline") + p("data-niewykonalo", "Nie wykonało się, ponów", "btn-outline"),
    }[e.stan]?.() ?? "";
    const tresc = st
      ? `<p class="b-sprawa">${ikona(st.ikona, "icon-sm")}${st.tekst}</p><p>${esc(powod(e))}${e.ryzyko ? ` ${esc(e.ryzyko)}` : ""}</p>${e.znowu ? `<p class="text-muted">Ponowione ${TERAZ}, ten sam błąd.</p>` : ""}`
      : udany(e) ? `<p class="b-sprawa">${ikona("check", "icon-sm text-success")}${e.potwierdzil ? `Wykonane, potwierdzone ręcznie: ${e.potwierdzil}` : e.powt ? `Gotowe po ponowieniu, ${TERAZ}` : "Gotowe"}</p>`
        : `<p class="b-sprawa">${ikona(e.stan === "wtoku" ? "loader-circle" : "clock", `icon-sm ${e.stan === "wtoku" ? "spin" : ""}`)}${e.stan === "wtoku" ? "Ponawianie w toku" : "Czeka na ponowienie"}</p>`;
    return `<li class="b-element ${e.stan === "sprawdz" ? "pionowy" : ""} ${s.wskazany === e.id ? "wskazany" : ""}" tabindex="-1" data-k="e-${e.id}" data-e="${e.id}">
      ${e.kolor && !a.grupy ? `<span class="b-foto">${F.foto(e.kolor)}</span>` : ""}
      <div class="grow"><p>${nazwaHtml(e)}</p>${tresc}</div>
      ${przyciski ? `<div class="b-przyciski">${przyciski}</div>` : ""}</li>`;
  }
  const nazwaHtml = (e) => `<a href="#" data-link="${esc(e.nazwa)}">${esc(e.nazwa)}</a>${e.opis ? ` <span class="text-muted">${esc(e.opis)}</span>` : ""}`;

  const grupaHtml = (a, g, tresc, zPaskiem = false) => {
    const l = licz({ elementy: a.elementy.filter((e) => e.grupa === g) });
    return `<div class="b-grupa" data-k="g-${g}"><h4><span class="b-foto maly">${F.foto(g)}</span><span>${g}</span><span class="text-muted">${l.gotowe - l.nieudane} z ${l.razem}${zPaskiem && l.wtoku ? ", w toku" : zPaskiem && l.czeka === l.razem ? ", czeka" : ""}</span>${zPaskiem ? postep(l) : ""}</h4>${tresc}</div>`;
  };
  // Elementy w kolorach albo jedna lista.
  function podzial(a, elementy, rysujListe) {
    if (!a.grupy) return rysujListe(elementy);
    return a.grupy.map((g) => [g, elementy.filter((e) => e.grupa === g)]).filter(([, x]) => x.length).map(([g, x]) => grupaHtml(a, g, rysujListe(x))).join("");
  }
  const krotkaLista = (a) => (elementy) => `<ul class="b-krotka">${elementy.map((e) => `<li data-k="e-${e.id}" data-e="${e.id}" tabindex="-1" class="${s.wskazany === e.id ? "wskazany" : ""}">
      ${ikona({ udany: "check", wtoku: "loader-circle", pominiety: "skip-forward" }[e.stan] ?? "clock", `icon-sm ${e.stan === "wtoku" ? "spin" : udany(e) ? "text-success" : ""}`)}
      <span>${nazwaHtml(e)}${trwaElement(e) ? ` <span class="text-muted">· ${stanSlownie(e)}</span>` : e.potwierdzil ? ` <span class="text-muted">· potwierdzone ręcznie: ${e.potwierdzil}</span>` : ""}</span></li>`).join("")}</ul>`;

  function zwijana(a, co, elementy, tytul) {
    if (!elementy.length) return "";
    const klucz = `${a.id}:${co}`;
    const otwarte = s.rozwiniete.has(klucz);
    return `<div class="b-zwijana" data-k="z-${co}"><h3><button type="button" class="btn btn-ghost btn-sm" data-rozwin="${klucz}" aria-expanded="${otwarte}">${ikona(otwarte ? "chevron-down" : "chevron-right")}${tytul}</button></h3>
      ${otwarte ? podzial(a, elementy, krotkaLista(a)) : ""}</div>`;
  }

  function doZalatwieniaHtml(a) {
    const kolejnosc = (e) => KOLEJNOSC.indexOf(nieudany(e) ? e.stan : e.byl);
    let lista = a.elementy.filter((e) => nieudany(e) || s.zalatwiane.has(e.id)).sort((x, y) => kolejnosc(x) - kolejnosc(y));
    if (!lista.length) return "";
    if (a.grupy) lista = a.grupy.flatMap((g) => lista.filter((e) => e.grupa === g));
    const klucz = `${a.id}:nieudane`;
    const wszystkie = s.rozwiniete.has(klucz);
    let wolne = LIMIT;
    const pokazane = lista.filter((e) => s.zalatwiane.has(e.id) || wszystkie || wolne-- > 0);
    const n = lista.filter(nieudany).length;
    const reszta = lista.length - pokazane.length;
    return `<section data-k="nieudane"><h3>${!n ? "Załatwiane teraz" : a.stan === "zalatwiona" ? `Nieudane: ${n}` : `Do załatwienia: ${n}`}</h3>
      ${podzial(a, pokazane, (x) => `<ul class="b-elementy">${x.map((e) => elementHtml(a, e)).join("")}</ul>`)}
      ${reszta || (wszystkie && lista.length > LIMIT) ? `<button type="button" class="btn btn-ghost btn-sm" data-rozwin="${klucz}" aria-expanded="${wszystkie}" data-k="wiecej">${ikona(wszystkie ? "chevron-down" : "chevron-right")}${wszystkie ? "Pokaż tylko pierwsze 5" : `Pokaż pozostałe ${reszta}`}</button>` : ""}</section>`;
  }

  function trwaHtml(a, l) {
    if (a.stan !== "trwa") return "";
    const trwaja = a.elementy.filter((e) => trwaElement(e) && !s.zalatwiane.has(e.id));
    if (!trwaja.length) return "";
    const kolejka = ["wtoku", "ponawianie", "czeka"].flatMap((st) => trwaja.filter((e) => e.stan === st));
    const ponawiane = trwaja.filter((e) => e.stan === "ponawianie");
    const zostalo = [l.wtoku && `w toku: ${l.wtoku}`, l.czeka && `czeka: ${l.czeka}`].filter(Boolean).join(", ");
    return `<section data-k="trwa"><h3>Zostało: ${l.wtoku + l.czeka} <span class="text-muted">(${zostalo})</span></h3>
      ${a.grupy ? `<div class="b-postep-grup">${a.grupy.map((g) => grupaHtml(a, g, "", true)).join("")}</div>` : ""}
      ${ponawiane.length ? `<ul class="b-elementy">${ponawiane.map((e) => `<li class="b-element" tabindex="-1" data-k="e-${e.id}" data-e="${e.id}">${e.kolor && !a.grupy ? `<span class="b-foto">${F.foto(e.kolor)}</span>` : ""}<div class="grow"><p>${nazwaHtml(e)}</p><p class="b-sprawa">${ikona("clock", "icon-sm")}System ponowi sam</p><p>${esc(e.powod)}</p></div></li>`).join("")}</ul>` : ""}
      ${zwijana(a, "trwa", kolejka.filter((e) => e.stan !== "ponawianie"), "Pokaż, co jest w toku i co czeka")}</section>`;
  }

  // Ile obejmie „Ponów nieudane” i dlaczego reszta zostaje.
  function zakresPonowienia(a) {
    const n = (st) => a.elementy.filter((e) => e.stan === st).length;
    const reszta = [n("dane") && `${n("dane")} do poprawki`, n("sprawdz") && `${n("sprawdz")} do sprawdzenia`, n("ostrzezenie") && `${n("ostrzezenie")} z ostrzeżeniem`].filter(Boolean).join(" i ");
    if (a.elementy.length === 1 || !licz(a).nieudane) return { n: 0, opis: "" };
    if (!n("przejsciowy")) return { n: 0, opis: n("ostrzezenie") || licz(a).nieudane < 2 || a.stan !== "nieudana" ? "" : `Tych spraw nie da się ponowić zbiorczo (${reszta}). Załatw je po kolei poniżej.` };
    return { n: n("przejsciowy"), opis: `„Ponów nieudane” ponowi ${n("przejsciowy")}.${reszta ? ` Pominie ${reszta}.` : ""}` };
  }

  function akcjaHtml(a, karta = false) {
    const l = licz(a);
    const st = stan(a);
    const { n: doPonowienia, opis } = zakresPonowienia(a);
    const nastepna = !karta && a.stan !== "nieudana" && a.stan !== "trwa"
      && (s.zalatwiane.size || a.zalatwil?.kiedy === TERAZ) && widoczneNieudane().find((x) => x.id !== a.id);
    const p = (atr, tekst, ik, klasa = "") => `<button type="button" class="btn btn-sm ${klasa}" ${atr} data-k="${atr.split(/[ =]/)[0]}">${ik ? ikona(ik) : ""}${tekst}</button>`;
    const przyciski = [
      wynik(a) && p("data-wynik", wynik(a), "download", a.stan === "udana" ? "btn-important" : ""),
      doPonowienia && p("data-ponow-nieudane", "Ponów nieudane", "refresh-cw", "btn-important"),
      l.pominiete && a.stan !== "trwa" && p("data-uruchom", `Uruchom pominięte (${l.pominiete})`, "play"),
      a.stan === "nieudana" && p("data-zalatwione", "Oznacz jako załatwione", "check-check", "btn-outline").replace("<button", '<button title="Zdejmuje akcję z nieudanych. Niczego nie wykonuje."'),
      a.stan === "trwa" && l.czeka && p("data-zatrzymaj", "Zatrzymaj", "circle-stop", "btn-destructive"),
      nastepna && p(`data-akcja="${nastepna.id}" data-nastepna`, `Następna nieudana: ${esc(nastepna.tytul)}`, "arrow-right"),
    ].filter(Boolean).join("");
    const udaneReszta = a.elementy.filter((e) => udany(e) && !s.zalatwiane.has(e.id));
    const pominiete = a.elementy.filter((e) => e.stan === "pominiety");
    return `<section class="card b-otwarta ${karta ? "w-karcie" : ""}" tabindex="-1" data-k="o-${a.id}" data-otwarta="${a.id}" aria-labelledby="b-otwarta-tytul">
      <header><div class="row between b-otwarta-glowa"><div><h2 id="b-otwarta-tytul">${karta ? "Publikacja" : esc(a.tytul)}</h2><p class="b-meta">${esc(meta(a))}</p></div>
        <div class="b-stan"><p>${ikona(st.ikona, st.klasa)}<b>${st.tekst}</b></p><p>${a.stan === "trwa" ? `${l.gotowe - l.pominiete} z ${l.razem}${l.nieudane ? `, nieudane: ${l.nieudane}` : ""}` : `udane: ${l.udane} z ${l.razem}`}</p></div></div>
        ${a.stan === "trwa" ? postep(l) : ""}
        ${ktoZamknal(a) ? `<p class="text-sm">${ktoZamknal(a)}${a.stan === "trwa" ? ". To, co było w toku, jeszcze się kończy." : ""}</p>` : ""}
        ${a.rodzaj === "system" && a.stan === "udana" ? `<p class="text-sm">Zadanie znowu działa, więc zniknęło z listy.</p>` : ""}
        ${przyciski ? `<div class="row wrap">${przyciski}</div>` : ""}
        ${opis ? `<p class="text-sm text-muted">${opis}</p>` : ""}</header>
      <div class="b-tresc">${doZalatwieniaHtml(a)}${trwaHtml(a, l)}
        ${pominiete.length ? `<section data-k="pominiete">${zwijana(a, "pominiete", pominiete, `Pominięte: ${pominiete.length} <span class="text-muted">zatrzymane przed rozpoczęciem</span>`)}</section>` : ""}
        ${udaneReszta.length ? `<section data-k="udane">${zwijana(a, "udane", udaneReszta, `${udaneReszta.length < l.udane - a.elementy.filter((e) => e.stan === "ostrzezenie").length ? "Pozostałe udane" : "Udane"}: ${udaneReszta.length}`)}</section>` : ""}</div></section>`;
  }
  const widoczneNieudane = () => kolejnoscNaLiscie().map(akcja).filter((a) => a.stan === "nieudana");

  // ---------- Strony panelu ----------

  function stronaAkcji() {
    const naglowek = `<h1 class="text-2xl font-medium" data-k="h1">Akcje w tle</h1>`;
    if (s.tryb === "ladowanie") {
      return `${naglowek}<div data-k="lad" aria-busy="true"><p class="sr-only" role="status">Ładowanie akcji</p><div class="skeleton" style="height:2.5rem;margin-block:1rem 1.5rem"></div>
        <div class="b-uklad"><div class="stack">${'<div class="skeleton" style="height:5.5rem"></div>'.repeat(5)}</div><div class="skeleton" style="height:28rem"></div></div></div>`;
    }
    if (s.tryb === "blad") {
      return `${naglowek}<div class="b-cale" role="alert" data-k="blad">${ikona("cloud-off", "icon-xl")}<p>Nie udało się odczytać stanu akcji.<br><span class="text-muted">Same akcje działają dalej.</span></p><button type="button" class="btn" data-odczytaj>Spróbuj ponownie</button></div>`;
    }
    if (!naLiscie().length) {
      return `${naglowek}<div class="b-cale" data-k="brak">${ikona("activity", "icon-xl")}<p>Nic nie działa w tle.<br><span class="text-muted">Akcje z ostatnich 7 dni pojawią się tutaj.</span></p></div>`;
    }
    const otwarta = s.wybrana && akcja(s.wybrana);
    return `${naglowek}${filtryHtml()}<div class="b-uklad ${otwarta ? "" : "sama-lista"}" data-k="uklad">${listaHtml()}${otwarta ? akcjaHtml(otwarta) : ""}</div>`;
  }

  // Zarys innych stron panelu: tylko tło dla wskaźnika i komunikatu.
  const ZAMOWIENIA = [
    ["K7MPX24", "11.12, 9:31", "Sneakersy damskie Lavora 2214, biały, 38", "Paczkomat", "189,99 zł", "Nowe"], ["B4TRW94", "11.12, 9:12", "Botki damskie Lavora 8031, czarny, 39", "Paczkomat", "249,99 zł", "Nowe"],
    ["H9DQS64", "11.12, 8:54", "Kapcie domowe Befado 235D, szary, 37", "Paczkomat", "59,99 zł", "Nowe"], ["R3VNC84", "11.12, 8:20", "Trampki męskie Big Star KK174, granatowy, 43", "Paczkomat", "159,99 zł", "Nowe"],
    ["W6JYL44", "11.12, 7:48", "Kozaki damskie Lavora 9120, czarny, 38", "Paczkomat", "229,99 zł", "Nowe"], ["T2KLM71", "10.12, 22:15", "Półbuty męskie Wojas 10063, brązowy, 42", "Paczkomat", "319,99 zł", "Nowe"],
    ["P8ZXD35", "10.12, 21:02", "Śniegowce dziecięce Kornecki 6512, różowy, 29", "Paczkomat", "139,99 zł", "Nowe"], ["C1HGF96", "10.12, 19:40", "Mokasyny damskie Lavora 4417, beżowy, 37", "Paczkomat", "179,99 zł", "Nowe"],
    ["A2PLK83", "8.12, 8:41", "Trzewiki dziecięce Bartek 11703, granatowy, 27", "Paczkomat", "209,99 zł", "Wysłane"], ["F6RTY41", "8.12, 7:55", "Buty trekkingowe Alpinex 702, zielony, 41", "Paczkomat", "279,99 zł", "Wysłane"],
  ];
  const OFERTY = [
    ["Sneakersy damskie Lavora 2214", "biały", "189,99 zł", 24], ["Botki damskie Lavora 8031", "czarny", "249,99 zł", 17], ["Trampki męskie Big Star KK174", "granatowy", "159,99 zł", 31],
    ["Kapcie domowe Befado 235D", "szary", "59,99 zł", 46], ["Śniegowce dziecięce Kornecki 6512", "różowy", "139,99 zł", 12], ["Półbuty męskie Wojas 10063", "brązowy", "319,99 zł", 8],
    ["Kozaki damskie Lavora 9120", "czarny", "229,99 zł", 19], ["Mokasyny damskie Lavora 4417", "beżowy", "179,99 zł", 22],
  ];
  const tabela = (tytul, naglowki, wiersze) => `<h1 class="text-2xl font-medium" data-k="h1">${tytul}</h1><table class="table b-zarys" data-k="t-${tytul}"><thead><tr>${naglowki.map((n) => `<th>${n}</th>`).join("")}</tr></thead><tbody>${wiersze.map((w) => `<tr>${w.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const STRONY = {
    akcje: stronaAkcji,
    zamowienia: () => tabela("Zamówienia", ["Numer", "Data", "Produkt", "Dostawa", "Kwota", "Status"], ZAMOWIENIA),
    oferty: () => tabela("Zarządzanie ofertami", ["Zdjęcie", "Model", "Kolor", "Cena", "Pary"], OFERTY.map(([m, k, c, n]) => [`<span class="b-foto">${F.foto(k)}</span>`, m, k, c, n])),
    karta: () => {
      const a = akcja(s.wybrana);
      return `<div class="row gap-4" data-k="glowa"><span class="b-foto duzy">${F.foto("czarny")}</span><div><h1 class="text-2xl font-medium">${a.tytul}</h1><p class="text-sm text-muted">Kolory: ${a.grupy.join(", ")}</p></div></div>
        <ol class="b-etapy" data-k="etapy" aria-label="Etapy wystawiania">${["Zdjęcia", "Dane podstawowe", "Parametry", "Tytuł", "Opis"].map((e) => `<li>${ikona("check", "icon-sm text-success")}${e}</li>`).join("")}<li aria-current="step"><b>Publikacja</b></li></ol>
        ${akcjaHtml(a, true)}`;
    },
  };

  // ---------- Wskaźnik, menu, komunikat, okno ----------

  const liczAkcje = () => ({ nieudane: naLiscie().filter((a) => a.stan === "nieudana").length, trwa: naLiscie().filter((a) => a.stan === "trwa").length });

  function wskaznikHtml() {
    const { nieudane, trwa } = liczAkcje();
    const nieznany = s.tryb !== "lista";
    const opis = s.tryb === "blad" ? "nie udało się odczytać stanu" : nieznany ? "ładowanie"
      : [nieudane && `nieudane: ${nieudane}`, trwa && `trwające: ${trwa}`].filter(Boolean).join(", ") || "nic się nie dzieje";
    const tresc = s.tryb === "blad" ? ikona("cloud-off") : nieznany || !(nieudane || trwa) ? ikona("activity", "text-muted")
      : `${nieudane ? `<span>${ikona("circle-alert", "text-destructive")}${nieudane}</span>` : ""}${trwa ? `<span>${ikona("loader-circle", "text-brand spin")}${trwa}</span>` : ""}`;
    return `<div class="b-rog" data-k="rog">
      <button type="button" class="btn btn-ghost btn-icon" data-menu aria-label="Otwórz menu" aria-expanded="${s.menu}">${ikona("panel-left")}</button>
      <button type="button" class="b-wskaznik" data-wskaznik aria-haspopup="dialog" aria-expanded="${Boolean(s.podglad)}" aria-label="Akcje w tle, ${opis}" title="Akcje w tle, ${opis}">${tresc}</button>
      ${s.podglad ? podgladHtml() : ""}</div>`;
  }
  // Kolejność ustalona przy otwarciu: pozycja nie ucieka spod kursora, zmienia się tylko jej treść.
  function otworzPodglad() {
    const lista = naLiscie().sort((a, b) => b.data.localeCompare(a.data));
    const wg = (stan, f = () => true) => lista.filter((a) => a.stan === stan && f(a));
    s.podglad = [...wg("nieudana"), ...wg("trwa"), ...wg("udana", (a) => a.autor === JA)].slice(0, 6).map((a) => a.id);
  }
  function podgladHtml() {
    const pozycje = s.podglad.map((id) => {
      const a = akcja(id), l = licz(a), st = stan(a);
      const wynikAkcji = a.stan === "trwa" ? `${l.gotowe - l.pominiete} z ${l.razem}${l.nieudane ? `, nieudane: ${l.nieudane}` : ""}` : l.nieudane ? `do załatwienia: ${l.nieudane} z ${l.razem}` : `udane: ${l.udane} z ${l.razem}`;
      return `<li data-k="p-${id}"><button type="button" data-idz="${id}">${ikona(st.ikona, st.klasa)}<span class="grow"><span class="sr-only">${st.tekst}:</span> <b>${esc(a.tytul)}</b><span class="b-meta">${[wynikAkcji, a.autor, a.kiedy].join(" · ")}</span>${a.stan === "trwa" ? postep(l) : ""}</span></button></li>`;
    });
    const { nieudane, trwa } = liczAkcje();
    const brak = s.tryb !== "lista" ? "Nie udało się odczytać stanu akcji. Same akcje działają dalej." : nieudane || trwa ? "" : "Teraz nic nie działa w tle.";
    return `<div class="popover b-podglad" role="dialog" aria-label="Akcje w tle" data-k="podglad">${brak ? `<p class="b-podglad-brak text-sm text-muted">${brak}</p>` : ""}
      ${s.tryb === "lista" && pozycje.length ? `<ul>${pozycje.join("")}</ul>` : ""}<button type="button" class="btn btn-ghost btn-sm" data-idz="">Wszystkie akcje w tle${ikona("arrow-right")}</button></div>`;
  }

  function menuHtml() {
    if (!s.menu) return "";
    const { nieudane } = liczAkcje();
    const link = (id, t, reszta = "") => `<button type="button" class="btn btn-ghost" data-strona="${id}" ${s.widok === id ? 'aria-current="page"' : ""}>${t}${reszta}</button>`;
    return `<div class="sheet-overlay" data-k="menu" id="b-menu"><nav class="sheet sheet-left b-menu" data-pulapka aria-label="Menu"><p class="text-2xl font-medium">Admin Panel</p>
      ${link("akcje", "Akcje w tle", nieudane ? `<span class="text-muted">nieudane: ${nieudane}</span>` : "")}${link("zamowienia", "Zamówienia")}${link("oferty", "Zarządzanie ofertami")}
      <button type="button" class="sheet-close" data-zamknij-menu aria-label="Zamknij menu">${ikona("x")}</button></nav></div>`;
  }

  function komunikatyHtml() {
    return `<div class="b-komunikaty" role="status" data-k="komunikaty">${s.komunikaty.map(({ id }) => {
      const a = akcja(id), l = licz(a);
      const dobrze = !l.nieudane;
      const tekst = dobrze ? `gotowe, ${ile(a, l.razem)}` : `udane ${l.udane} z ${l.razem}, do załatwienia: ${l.nieudane}`;
      return `<div class="b-komunikat" data-k="t-${id}">${ikona(dobrze ? "circle-check" : "circle-alert", dobrze ? "text-success" : "text-destructive")}<p class="grow"><b>${esc(a.tytul)}</b><br>${tekst}</p>
        ${dobrze ? (wynik(a) ? `<button type="button" class="btn btn-sm" data-wynik="${id}">${ikona("download")}${wynik(a)}</button>` : "") : `<button type="button" class="btn btn-sm" data-idz="${id}">Zobacz nieudane</button>`}
        <button type="button" class="btn btn-ghost btn-icon" data-zamknij-komunikat="${id}" aria-label="Zamknij komunikat">${ikona("x")}</button></div>`;
    }).join("")}</div>`;
  }

  function oknoHtml() {
    if (!s.okno) return "";
    const a = akcja(s.okno.akcja);
    const l = licz(a);
    let tytul, tresc, przyciski;
    const wroc = (t = "Wróć") => `<button type="button" class="btn btn-ghost" data-zamknij-okno data-k="wroc">${t}</button>`;
    if (s.okno.typ === "zatrzymaj" && (a.stan !== "trwa" || !l.czeka)) {
      tytul = a.stan === "trwa" ? "Nic już nie czeka" : "Akcja już się skończyła";
      tresc = "<p>Nie ma czego zatrzymywać. Wszystkie pozycje są wykonane albo w toku.</p>";
      przyciski = wroc("Zamknij");
    } else if (s.okno.typ === "zatrzymaj") {
      tytul = `Zatrzymać „${esc(a.tytul)}”?`;
      tresc = `<p>Wykonane i będące w toku zostaną.</p><p>Pominięte zostaną te, które jeszcze czekają: <b>${ile(a, l.czeka)}</b>. Możesz je później uruchomić.</p>`;
      przyciski = `${wroc()}<button type="button" class="btn btn-destructive" data-zatrzymaj-tak data-k="tak">Zatrzymaj</button>`;
    } else {
      const e = a.elementy.find((x) => x.id === s.okno.element);
      tytul = "Na pewno się nie wykonało?";
      tresc = `<p><b>${esc(pelnaNazwa(a, e))}</b></p><p class="b-ryzyko">${ikona("triangle-alert")}<span>${esc(e.ryzyko)}</span></p><p>Jeśli jeszcze tego nie sprawdzono, najpierw zajrzyj do usługi. Zapiszemy, kto zdecydował o ponowieniu.</p>`;
      przyciski = `<button type="button" class="btn" data-usluga-okno data-k="usluga">${e.usluga}${ikona("external-link")}</button><span class="grow"></span>${wroc()}<button type="button" class="btn btn-destructive" data-ponow-tak data-k="tak">Ponów</button>`;
    }
    return `<div class="dialog-overlay" data-k="okno"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="b-okno-tytul" aria-describedby="b-okno-tresc" data-pulapka>
      <h2 class="dialog-title" id="b-okno-tytul">${tytul}</h2><div class="stack gap-2 text-sm" id="b-okno-tresc">${tresc}</div><div class="dialog-footer">${przyciski}</div></div></div>`;
  }

  // ---------- Rysowanie ----------

  // Dopasowuje istniejące węzły do nowego HTML. data-k trzyma tożsamość elementów listy.
  function scal(stary, nowy) {
    for (const { name } of [...stary.attributes]) if (!nowy.hasAttribute(name)) stary.removeAttribute(name);
    for (const { name, value } of nowy.attributes) if (stary.getAttribute(name) !== value) stary.setAttribute(name, value);
    scalDzieci(stary, nowy);
  }
  function scalDzieci(stary, nowy) {
    const klucz = (n) => n.nodeType === 1 && n.dataset.k;
    const zKluczem = new Map([...stary.children].filter(klucz).map((n) => [n.dataset.k, n]));
    let miejsce = stary.firstChild;
    for (const n of [...nowy.childNodes]) {
      let cel = klucz(n) ? zKluczem.get(n.dataset.k) : null;
      if (!klucz(n)) {
        cel = miejsce;
        while (cel && (klucz(cel) || cel.nodeName !== n.nodeName)) cel = cel.nextSibling;
      }
      if (!cel || cel.nodeName !== n.nodeName) {
        stary.insertBefore(n, miejsce);
        continue;
      }
      if (cel === miejsce) miejsce = miejsce.nextSibling;
      else stary.insertBefore(cel, miejsce);
      if (n.nodeType === 1) scal(cel, n);
      else if (cel.data !== n.data) cel.data = n.data;
    }
    while (miejsce) {
      const dalej = miejsce.nextSibling;
      miejsce.remove();
      miejsce = dalej;
    }
  }

  function rysuj() {
    const aktywny = root.contains(document.activeElement) ? document.activeElement : null;
    const przodkowie = [];
    for (let n = aktywny; n && n !== root; n = n.parentElement) przodkowie.push(n);
    const szablon = document.createElement("div");
    szablon.innerHTML = `<div data-k="strona">${STRONY[s.widok]()}</div>${wskaznikHtml()}${menuHtml()}${komunikatyHtml()}${oknoHtml()}`;
    scalDzieci(root, szablon);
    // Przycisk zniknął (np. po „Ponów”): fokus zostaje na najbliższym elemencie, w którym był.
    if (aktywny && document.activeElement !== aktywny) {
      przodkowie.find((n) => n.isConnected && (n === aktywny || n.tabIndex === -1 && n.hasAttribute("tabindex")))?.focus({ preventScroll: true });
    }
  }
  const q = (sel) => root.querySelector(sel);

  function fokusNaOtwartej(elementId, przewin = true) {
    const cel = (elementId && q(`.b-otwarta [data-e="${CSS.escape(elementId)}"]`)) || q(".b-otwarta");
    cel?.focus({ preventScroll: true });
    if (przewin && elementId) cel?.scrollIntoView({ block: "nearest" });
  }

  // ---------- Praca w tle ----------

  function zakoncz(a, e) {
    const byl = e.byl;
    if (e.powt && byl === "dane" && !e.poprawiony) Object.assign(e, { stan: "dane", znowu: true });
    else Object.assign(e, { stan: "udany", znowu: false });
    if (a.elementy.some(trwaElement)) return;
    const l = licz(a);
    a.stan = l.pominiete ? "zatrzymana" : l.nieudane ? "nieudana" : "udana";
    const otwarta = s.wybrana === a.id && ["akcje", "karta"].includes(s.widok);
    if (a.autor === JA && !otwarta) pokazKomunikat(a);
  }
  function krok() {
    for (const a of s.akcje) {
      if (a.stan !== "trwa") continue;
      for (const e of a.elementy) {
        if (e.stan === "wtoku") {
          e.zostalo ??= 2 + 3 * a.elementy.filter((x) => x.stan === "wtoku" && x.zostalo !== undefined).length;
          if (--e.zostalo <= 0) zakoncz(a, e);
        } else if (e.stan === "ponawianie") {
          const sek = Number(e.powod.match(/(\d+) s$/)?.[1] ?? 0) - 1;
          if (sek > 0) e.powod = e.powod.replace(/\d+ s$/, `${sek} s`);
          else Object.assign(e, { stan: "wtoku", zostalo: 3 });
        }
      }
      for (const e of a.elementy) {
        const miejsca = e.powt ? 8 : 3;
        if (e.stan === "czeka" && a.elementy.filter((x) => x.stan === "wtoku").length < miejsca) Object.assign(e, { stan: "wtoku", zostalo: e.powt ? 2 : 9 });
      }
    }
    if (s.akcje.some((a) => a.stan === "trwa") || s.zmiana) rysuj();
    s.zmiana = s.akcje.some((a) => a.stan === "trwa");
  }

  function ponow(a, elementy) {
    for (const e of elementy) {
      Object.assign(e, { byl: e.stan, powt: true, stan: elementy.length > 8 ? "czeka" : "wtoku", zostalo: 3 });
      if (elementy.length <= LIMIT) s.zalatwiane.add(e.id);
    }
    a.stan = "trwa";
    delete a.zalatwil;
  }
  function wykonaloSie(a, e) {
    s.zalatwiane.add(e.id);
    Object.assign(e, { byl: e.stan, stan: "udany", potwierdzil: `${JA}, ${TERAZ}` });
    if (a.stan !== "trwa") a.stan = licz(a).pominiete ? "zatrzymana" : licz(a).nieudane ? "nieudana" : "udana";
  }
  function zatrzymaj(a) {
    for (const e of a.elementy) if (["czeka", "ponawianie"].includes(e.stan)) e.stan = "pominiety";
    a.zatrzymal = { kto: JA, kiedy: TERAZ };
    if (!a.elementy.some(trwaElement)) a.stan = "zatrzymana";
  }

  const czekaj = (f, ms) => czasy.push(setTimeout(f, ms));
  function pokazKomunikat(a) {
    s.komunikaty = [...s.komunikaty.filter((k) => k.id !== a.id), { id: a.id }];
    if (licz(a).nieudane) return;
    // Udany znika sam po 10 s, ale nie spod kursora ani fokusu.
    const zniknij = () => {
      const k = q(`[data-k="t-${a.id}"]`);
      if (k?.matches(":hover, :focus-within")) return czekaj(zniknij, 2000);
      s.komunikaty = s.komunikaty.filter((x) => x.id !== a.id);
      rysuj();
    };
    czekaj(zniknij, 10000);
  }

  // Przejścia, których makieta nie pokazuje: krótka notatka zamiast martwego linku.
  function notatka(tekst) {
    document.querySelector(".b-notatka")?.remove();
    const n = Object.assign(document.createElement("div"), { className: "mockup-note b-notatka", textContent: `Makieta: ${tekst}` });
    document.body.append(n);
    czekaj(() => n.remove(), 5000);
  }

  // ---------- Stany z paska makiety ----------

  const bez = (...stany) => F.akcje().filter((a) => !stany.includes(a.stan));
  const zamien = (id, nowa) => F.akcje().map((a) => (a.id === id ? nowa : a));
  const element = (a, id) => akcja(a).elementy.find((e) => e.id === id);
  const naStronie = (widok, akcje) => Object.assign(nowyStan(akcje), { widok });
  const STANY = {
    "Akcje w tle": {
      "pełna lista": () => {},
      "tylko trwające": () => (s = nowyStan(F.akcje().filter((a) => a.stan === "trwa"))),
      "brak akcji": () => (s = nowyStan([])),
      "filtr bez wyników": () => Object.assign(s, { filtr: "nieudane", moje: true, szukaj: "kalosze" }),
      "ładowanie": () => (s.tryb = "ladowanie"),
      "błąd odczytu": () => (s.tryb = "blad"),
    },
    "Nieudane": {
      "różne powody": () => (s.filtr = "nieudane"),
      "100 nieudanych": () => { s = nowyStan([F.akcja("wiele"), ...F.akcje()]); wybierz("wiele"); },
      "udane z ostrzeżeniem": () => { s = nowyStan([F.akcja("ostrzezenie"), ...F.akcje()]); wybierz("ostrz"); },
      "po ponowieniu": () => {
        wybierz("wyst-1");
        const e = element("wyst-1", "biały-gmc");
        s.zalatwiane.add(e.id);
        Object.assign(e, { byl: "przejsciowy", stan: "udany", powt: true });
      },
      "oznaczanie jako załatwione": () => { wybierz("etyk-1"); Object.assign(akcja("etyk-1"), { stan: "zalatwiona", zalatwil: { kto: JA, kiedy: TERAZ } }); },
    },
    "Wymaga sprawdzenia": {
      "element": () => wybierz("etyk-1", "N5QWE12"),
      "ostrzeżenie przed ponowieniem": () => { wybierz("etyk-1", "N5QWE12"); s.okno = { typ: "ponow", akcja: "etyk-1", element: "N5QWE12" }; },
      "po decyzji „Wykonało się”": () => { wybierz("etyk-1"); wykonaloSie(akcja("etyk-1"), element("etyk-1", "N5QWE12")); },
    },
    "Trwające": {
      "w toku z błędem": () => wybierz("wyr-1"),
      "potwierdzenie zatrzymania": () => { wybierz("wyr-1"); s.okno = { typ: "zatrzymaj", akcja: "wyr-1" }; },
      "po zatrzymaniu": () => {
        wybierz("wyr-1");
        zatrzymaj(akcja("wyr-1"));
        for (const e of akcja("wyr-1").elementy) if (e.stan === "wtoku") e.stan = "udany";
        akcja("wyr-1").stan = "zatrzymana";
      },
    },
    "Wystawianie modelu": {
      "w toku": () => { s = naStronie("karta", zamien("wyst-1", F.akcja("wystawianieTrwa"))); wybierz("wyst-1"); },
      "częściowo nieudane": () => { s = naStronie("karta"); wybierz("wyst-1"); },
      "udane": () => { s = naStronie("karta", zamien("wyst-1", F.akcja("wystawianieUdane"))); wybierz("wyst-1"); s.rozwiniete.add("wyst-1:udane"); },
    },
    "Wskaźnik": {
      "nic się nie dzieje": () => (s = naStronie("zamowienia", bez("nieudana", "trwa"))),
      "trwa": () => (s = naStronie("zamowienia", bez("nieudana"))),
      "nieudane i trwa": () => (s.widok = "zamowienia"),
      "rozwinięta lista": () => { s.widok = "zamowienia"; otworzPodglad(); },
      "inna strona panelu": () => (s.widok = "oferty"),
    },
    "Komunikat": {
      "udana z wynikiem": () => {
        s.widok = "zamowienia";
        const a = akcja("etyk-1");
        a.elementy.forEach((e) => (e.stan = "udany"));
        a.stan = "udana";
        pokazKomunikat(a);
      },
      "z błędami": () => { s.widok = "zamowienia"; pokazKomunikat(akcja("etyk-1")); },
    },
  };

  function zPaska() {
    const ekran = document.querySelector("[data-screen].mockup-active");
    const panel = ekran?.querySelector("[data-when].mockup-active");
    if (!panel) return;
    czasy.forEach(clearTimeout);
    czasy = [];
    document.querySelector(".b-notatka")?.remove();
    document.querySelectorAll("[data-when]").forEach((p) => p.replaceChildren());
    root = panel;
    s = nowyStan();
    STANY[ekran.dataset.screen][panel.dataset.when]();
    if (s.widok === "akcje" && s.tryb === "lista" && !s.wybrana) s.wybrana = Object.values(ukladListy()).flat()[0] ?? null;
    rysuj();
    window.scrollTo(0, 0);
    if (s.wskazany) q(`.b-otwarta [data-e="${s.wskazany}"]`)?.scrollIntoView({ block: "nearest" });
    if (s.okno) q("[data-zamknij-okno]").focus({ preventScroll: true });
  }

  // ---------- Zdarzenia ----------

  const opener = () => { s.powrot = document.activeElement; };
  function wrocFokus(zapas) {
    const cel = s.powrot?.isConnected ? s.powrot : zapas && q(zapas);
    s.powrot = null;
    cel?.focus({ preventScroll: true });
  }
  function otworzOkno(okno) { opener(); s.okno = okno; rysuj(); q("[data-zamknij-okno]").focus(); }
  function zamknijOkno() { s.okno = null; rysuj(); wrocFokus(".b-otwarta"); }
  function zamknijPodglad(fokus = true) { s.podglad = null; rysuj(); if (fokus) q("[data-wskaznik]").focus(); }
  function zamknijMenu() { s.menu = false; rysuj(); q("[data-menu]").focus(); }
  function idz(id) {
    Object.assign(s, { widok: "akcje", podglad: null, menu: false, filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "", uklad: null });
    s.komunikaty = s.komunikaty.filter((k) => k.id !== id);
    wybierz(id || Object.values(ukladListy()).flat()[0] || null);
    rysuj();
    q("[data-szukaj]") && (q("[data-szukaj]").value = "");
    window.scrollTo(0, 0);
    fokusNaOtwartej(null);
  }

  document.addEventListener("click", (z) => {
    if (z.target.closest(".mockup-states button")) return zPaska();
    if (!root) return;
    if (s.podglad && !z.target.closest(".b-rog, .mockup-toolbar")) zamknijPodglad(false);
    if (!root.contains(z.target)) return;
    if (z.target.classList.contains("dialog-overlay")) return zamknijOkno();
    if (z.target.classList.contains("sheet-overlay")) return zamknijMenu();
    const link = z.target.closest("a[data-link]");
    if (link) { z.preventDefault(); return notatka(`tu otwiera się „${link.dataset.link}”.`); }
    const b = z.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    const a = b.closest("[data-otwarta]") && akcja(b.closest("[data-otwarta]").dataset.otwarta);
    const e = a?.elementy.find((x) => x.id === b.closest("[data-e]")?.dataset.e);

    if ("filtr" in d) { s.filtr = d.filtr; filtrZmieniony(); rysuj(); }
    else if ("wyczysc" in d) {
      Object.assign(s, { filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "" });
      q("[data-szukaj]").value = ""; q("[data-moje]").checked = false; q("[data-rodzaj]").value = "";
      filtrZmieniony(); rysuj(); q("[data-szukaj]").focus();
    } else if ("akcja" in d) {
      wybierz(d.akcja, d.element);
      if ("wiecej" in d) s.rozwiniete.add(`${d.akcja}:nieudane`);
      rysuj();
      if (!d.element) q(".b-otwarta").scrollTop = 0;
      // Z klawiatury i po kliknięciu elementu fokus przechodzi do otwartej akcji.
      if (d.element || "nastepna" in d || "wiecej" in d || z.detail === 0) fokusNaOtwartej(d.element);
    } else if ("rozwin" in d) {
      if (!s.rozwiniete.delete(d.rozwin)) s.rozwiniete.add(d.rozwin);
      rysuj();
    } else if ("ponow" in d) { ponow(a, [e]); rysuj(); }
    else if ("ponowNieudane" in d) { ponow(a, a.elementy.filter((x) => x.stan === "przejsciowy")); rysuj(); }
    else if ("popraw" in d) { e.poprawiony = true; notatka(`„${e.popraw}” otwiera właściwe miejsce. Przyjmujemy, że dane są już poprawione, więc „Ponów” teraz się uda.`); }
    else if ("usluga" in d) notatka(`„${e.usluga}” otwiera usługę w nowej karcie.`);
    else if ("uslugaOkno" in d) notatka("link otwiera usługę w nowej karcie, a okno zostaje.");
    else if ("wykonalo" in d) { wykonaloSie(a, e); rysuj(); }
    else if ("niewykonalo" in d) otworzOkno({ typ: "ponow", akcja: a.id, element: e.id });
    else if ("ponowTak" in d) {
      const o = s.okno;
      ponow(akcja(o.akcja), [akcja(o.akcja).elementy.find((x) => x.id === o.element)]);
      s.okno = null;
      rysuj();
      fokusNaOtwartej(o.element, false);
    } else if ("zatrzymaj" in d) otworzOkno({ typ: "zatrzymaj", akcja: a.id });
    else if ("zatrzymajTak" in d) { zatrzymaj(akcja(s.okno.akcja)); zamknijOkno(); }
    else if ("uruchom" in d) {
      for (const x of a.elementy) if (x.stan === "pominiety") x.stan = "czeka";
      delete a.zatrzymal;
      a.stan = "trwa";
      rysuj();
    } else if ("zalatwione" in d) { Object.assign(a, { stan: "zalatwiona", zalatwil: { kto: JA, kiedy: TERAZ } }); rysuj(); }
    else if ("wynik" in d) notatka(`${b.textContent.trim()}: zapisuje jeden plik PDF.`);
    else if ("zamknijOkno" in d) zamknijOkno();
    else if ("zamknijKomunikat" in d) { s.komunikaty = s.komunikaty.filter((k) => k.id !== d.zamknijKomunikat); rysuj(); }
    else if ("wskaznik" in d) {
      if (s.podglad) return zamknijPodglad();
      otworzPodglad(); rysuj(); q(".b-podglad button").focus();
    } else if ("idz" in d) idz(d.idz);
    else if ("menu" in d) { s.menu = true; rysuj(); q("#b-menu button").focus(); }
    else if ("zamknijMenu" in d) zamknijMenu();
    else if ("strona" in d) { if (d.strona === "akcje") return idz(""); Object.assign(s, { widok: d.strona, menu: false }); rysuj(); window.scrollTo(0, 0); q("[data-menu]").focus(); }
    else if ("odczytaj" in d) {
      s.tryb = "ladowanie"; rysuj();
      czekaj(() => { s.tryb = "lista"; s.wybrana = Object.values(ukladListy()).flat()[0]; rysuj(); fokusNaOtwartej(null); }, 1200);
    }
  });

  document.addEventListener("input", (z) => {
    if (!root?.contains(z.target)) return;
    if ("szukaj" in z.target.dataset) s.szukaj = z.target.value;
    else if ("moje" in z.target.dataset) s.moje = z.target.checked;
    else if ("rodzaj" in z.target.dataset) s.rodzaj = z.target.value;
    else return;
    filtrZmieniony();
    rysuj();
  });

  document.addEventListener("keydown", (z) => {
    if (!root) return;
    if (z.key === "Escape") {
      if (s.okno) zamknijOkno();
      else if (s.menu) zamknijMenu();
      else if (s.podglad) zamknijPodglad();
      else if (document.activeElement?.closest?.(".b-otwarta")) q(`.b-akcja-glowa[data-akcja="${s.wybrana}"]`)?.focus();
      return;
    }
    const pulapka = q("[data-pulapka]");
    if (z.key === "Tab" && pulapka) {
      const cele = [...pulapka.querySelectorAll("button")];
      const i = cele.indexOf(document.activeElement);
      const nastepny = i < 0 ? 0 : (i + (z.shiftKey ? -1 : 1) + cele.length) % cele.length;
      z.preventDefault();
      cele[nastepny].focus();
    }
    // Strzałki na liście przechodzą między akcjami bez otwierania ich.
    const glowa = document.activeElement?.closest?.(".b-akcja-glowa");
    if (glowa && ["ArrowDown", "ArrowUp"].includes(z.key)) {
      const glowy = [...root.querySelectorAll(".b-akcja-glowa")];
      const cel = glowy[glowy.indexOf(glowa) + (z.key === "ArrowDown" ? 1 : -1)];
      if (cel) { z.preventDefault(); cel.focus(); }
    }
  });

  // Kursor zszedł z listy: można pokazać aktualną kolejność.
  document.addEventListener("mouseout", (z) => {
    const lista = z.target.closest?.(".b-lista");
    if (lista && !lista.contains(z.relatedTarget)) setTimeout(() => root.contains(lista) && rysuj());
  });

  document.addEventListener("mockup:screen", zPaska);
  document.addEventListener("DOMContentLoaded", () => {
    zPaska();
    setInterval(() => root && krok(), 1000);
  });
})();
