// F9, wariant C. Akcja składa się ze „spraw”: wspólny powód + co z nim zrobić + elementy.
(() => {
  const { RODZAJE, NIEUDANE, W_TOKU, JA, foto, ikona: ik } = F9;
  const TERAZ = "dziś, 10:20";

  // ---------- Słownik ----------

  const CO = {
    dane: { tekst: "Do poprawy", ikona: "pencil" },
    sprawdz: { tekst: "Wymaga sprawdzenia", ikona: "search" },
    przejsciowy: { tekst: "Do ponowienia", ikona: "refresh-cw" },
    ostrzezenie: { tekst: "Udane, ale dokończ", ikona: "triangle-alert" },
    ponawianie: { tekst: "Ponowi się samo", ikona: "clock" },
    pominiety: { tekst: "Pominięte", ikona: "skip-forward" },
  };
  const KOLEJNOSC = Object.keys(CO);
  const RZECZOWNIK = {
    wystawianie: ["pozycja", "pozycje", "pozycji", "nieudana"],
    tlo: ["zdjęcie", "zdjęcia", "zdjęć", "nieudane"],
    wyroznienia: ["oferta", "oferty", "ofert", "nieudana"],
    etykiety: ["zamówienie", "zamówienia", "zamówień", "nieudane"],
    zestawy: ["zestaw", "zestawy", "zestawów", "nieudany"],
    ceny: ["oferta", "oferty", "ofert", "nieudana"],
    system: ["zadanie", "zadania", "zadań", "nieudane"],
  };
  const odm = (n, [jeden, kilka, wiele]) => {
    const d = n % 10, s = n % 100;
    return n === 1 ? jeden : d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
  };
  const ile = (n, formy) => `${n} ${odm(n, formy)}`;
  const esc = (t) => String(t).replace(/[&<>"]/g, (z) => `&#${z.charCodeAt(0)};`);
  const tytul = (a) => (["wystawianie", "tlo"].includes(a.rodzaj) ? `${RODZAJE[a.rodzaj]}: ${a.tytul}` : a.tytul);
  const przez = (kto) => (kto === JA ? "Ty" : kto);

  // ---------- Stan ----------

  let s, root;
  const wspolne = document.getElementById("wspolne");
  const nowyStan = (akcje = F9.akcje()) => ({
    akcje, uklad: new Map(akcje.map((a) => [a.id, a.stan])),
    filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "",
    rozw: new Set(), okno: null, podglad: false, menu: false, widok: "lista", odczyt: "ok",
    karta: null, komunikaty: [], info: "", infoDo: 0, wskazana: null, trzymaj: false,
  });

  const akcja = (id) => s.akcje.find((a) => a.id === id);
  const licz = (a, ...stany) => a.elementy.filter((e) => stany.includes(e.stan)).length;
  const udane = (a) => licz(a, "udany", "ostrzezenie");
  // Sprawa elementu: obecna albo ta, z której go właśnie ponowiono (wiersz nie zmienia miejsca).
  const sprawa = (e) => e.slad ?? (CO[e.stan] ? e : null);
  const wBiegu = (e) => W_TOKU.includes(e.stan);

  function ustalStan(a) {
    if (a.elementy.some(wBiegu)) a.stan = "trwa";
    else if (licz(a, ...NIEUDANE)) a.stan = a.zalatwil ? "zalatwiona" : "nieudana";
    else if (licz(a, "pominiety")) a.stan = "zatrzymana";
    else a.stan = "udana";
    if (a.stan === "udana") { delete a.zalatwil; delete a.zatrzymal; }
  }

  // ---------- Filtry ----------

  const slowa = () => s.szukaj.toLowerCase().split(/\s+/).filter(Boolean);
  const opisE = (e) => `${e.nazwa} ${e.opis ?? ""} ${e.grupa ?? ""}`.toLowerCase();
  const naglowekT = (a) => `${tytul(a)} ${RODZAJE[a.rodzaj]}`.toLowerCase();
  const wTytule = (a) => slowa().every((w) => naglowekT(a).includes(w));
  const trafiony = (a, e) => slowa().length > 0 && !wTytule(a) && slowa().every((w) => `${naglowekT(a)} ${opisE(e)}`.includes(w));
  const pasujeReszta = (a) => (!s.moje || a.autor === JA) && (!s.rodzaj || a.rodzaj === s.rodzaj)
    && (slowa().length === 0 || wTytule(a) || a.elementy.some((e) => trafiony(a, e)));
  const FILTRY = { wszystkie: ["Wszystkie", () => true], nieudana: ["Nieudane", (x) => x === "nieudana"], trwa: ["Trwające", (x) => x === "trwa"], udana: ["Udane", (x) => x === "udana"] };
  const podswietl = (t) => {
    const w = slowa().map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    return w.length ? t.split(new RegExp(`(${w.join("|")})`, "gi")).map((c, i) => (i % 2 ? `<mark>${esc(c)}</mark>` : esc(c))).join("") : esc(t);
  };

  // ---------- Akcja i jej sprawy ----------

  const link = (tekst, cel) => `<a class="nazwa" href="#" data-d="otworz" data-cel="${esc(cel)}">${tekst}</a>`;
  const btn = (d, tekst, { klasa = "btn-outline", ikona = "", dane = "", k = "" } = {}) =>
    `<button type="button" class="btn btn-sm ${klasa}" data-d="${d}" ${dane} data-k="${k || `${d}`}">${ikona ? ik(ikona) : ""}${esc(tekst)}</button>`;

  function sprawy(elementy) {
    const mapa = new Map();
    for (const e of elementy) {
      const x = sprawa(e);
      if (!x) continue;
      const klucz = `${x.stan}|${x.stan === "pominiety" ? "" : x.powod}`;
      if (!mapa.has(klucz)) mapa.set(klucz, { klucz, stan: x.stan, powod: x.powod, proby: x.proby, ryzyko: x.ryzyko, elementy: [] });
      mapa.get(klucz).elementy.push(e);
    }
    return [...mapa.values()].sort((a, b) => KOLEJNOSC.indexOf(a.stan) - KOLEJNOSC.indexOf(b.stan));
  }

  // Najwyżej 5 elementów w akcji bez rozwijania, ale każda sprawa pokazuje przynajmniej jeden, póki starcza miejsca.
  function przydzial(lista) {
    const przydz = new Map(lista.map((x) => [x, 0]));
    let zostalo = 5;
    for (const x of lista) if (zostalo > 0) { przydz.set(x, 1); zostalo--; }
    for (const x of lista) { const d = Math.min(zostalo, x.elementy.length - przydz.get(x)); if (d > 0) { przydz.set(x, przydz.get(x) + d); zostalo -= d; } }
    return przydz;
  }

  function prawa(a, e) {
    const dane = `data-a="${a.id}" data-e="${e.id}"`;
    const napis = (ikona, tekst, klasa = "") => `<span class="stan">${ik(ikona, klasa)}${esc(tekst)}</span>`;
    if (e.slad && e.stan === "wtoku") return napis("loader-circle", e.kto ? `${e.kto} już to ponawia` : "Ponawianie…", "spin");
    if (e.slad && e.stan === "czeka") return napis("clock", "Czeka na ponowienie");
    if (e.slad && e.stan === "udany") return napis("circle-check", e.potwierdzil ? `Wykonane, potwierdzone: ${przez(e.potwierdzil)}` : "Udane", "ikona-ok");
    if (a.stan === "zalatwiona" && s.uklad.get(a.id) !== "zalatwiona") return "";
    if (e.stan === "dane") return btn("popraw", e.popraw, { klasa: "btn-important", dane }) + btn("ponow", "Ponów", { dane });
    if (e.stan === "przejsciowy") return btn("ponow", "Ponów", { klasa: e.wielu ? "btn-outline" : "btn-important", dane });
    if (e.stan === "ostrzezenie") return btn("ponow", e.akcjaFunkcji, { klasa: "btn-important", dane });
    if (e.stan === "sprawdz") return btn("usluga", e.usluga, { klasa: "btn-important", ikona: "external-link", dane })
      + btn("wykonalo", "Wykonało się", { dane }) + btn("pytaj", "Nie wykonało się, ponów", { dane });
    return "";
  }

  const opisLubGrupa = (e) => (e.opis ? `, ${podswietl(e.opis)}` : "");

  function wierszElementu(a, e, x, powod) {
    const stan = e.slad ? { wtoku: "ponawianie", czeka: "czeka na ponowienie", udany: "udane" }[e.stan] ?? "" : CO[e.stan]?.tekst ?? "";
    return `<div class="sprawa-element" data-k="e-${e.id}" tabindex="-1" role="group" aria-label="${esc(`${e.nazwa}: ${stan}`)}">
      <div class="grow">${powod}<div>${link(podswietl(e.nazwa), e.nazwa)}<span class="opis">${opisLubGrupa(e)}</span>${e.znowu && !e.slad ? `<span class="znowu">. Ponowione ${e.znowu}, <b>wynik ten sam</b></span>` : ""}</div>
      ${x.ryzyko ? `<div class="ryzyko">${esc(x.ryzyko)}</div>` : ""}
      </div>
      <div class="przyciski">${prawa(a, e)}</div></div>`;
  }

  function wierszSprawy(a, x, limit, przedrostek) {
    const klucz = `${a.id}/${przedrostek}${x.klucz}`;
    const zrobione = x.elementy.every((e) => e.slad && e.stan === "udany");
    const { tekst, ikona } = zrobione ? { tekst: "Załatwione", ikona: "check" } : CO[x.stan];
    const n = x.elementy.length;
    const formy = RZECZOWNIK[a.rodzaj];
    let powod = `<b>${esc(x.powod ?? "Zatrzymane przed rozpoczęciem")}</b>`;
    const dopiski = [];
    if (n > 1) dopiski.push(ile(n, formy));
    if (x.proby && x.stan === "przejsciowy") dopiski.push(`system próbował ${x.proby} razy`);
    if (dopiski.length) powod += ` <span>(${dopiski.join(", ")})</span>`;
    const wTrakcie = x.elementy.filter((e) => e.slad && wBiegu(e)).length;
    if (n > 1 && wTrakcie) powod += ` <span>Ponowiono ${n - wTrakcie} z ${n}.</span>`;

    let tresc = "";
    if (x.stan === "pominiety") {
      tresc = a.stan === "zatrzymana" ? "" : `<div class="sprawa-element" data-k="pom" tabindex="-1"><div class="grow"><div>${powod}</div><div class="opis">${a.zatrzymal ? `Zatrzymane: ${przez(a.zatrzymal.kto)}, ${a.zatrzymal.kiedy}` : ""}</div></div>
        <div class="przyciski">${btn("uruchom", "Uruchom pominięte", { klasa: "btn-important", dane: `data-a="${a.id}"` })}</div></div>`;
    } else {
      const kolejne = [...x.elementy].sort((p, q) => trafiony(a, q) - trafiony(a, p));
      const pelne = s.rozw.has(klucz) || limit >= n;
      tresc = kolejne.slice(0, pelne ? n : limit).map((e) => wierszElementu(a, { ...e, wielu: n > 1 }, x, n === 1 ? `<div>${powod}</div>` : "")).join("");
      if (n > limit) tresc += `<button type="button" class="btn btn-sm btn-ghost wiecej" data-k="wiecej" data-d="rozwin" data-r="${esc(klucz)}" aria-expanded="${pelne}">${ik("chevron-right")}${pelne ? "Zwiń" : limit ? `Pokaż pozostałe ${n - limit}` : `Pokaż ${ile(n, formy)}`}</button>`;
    }
    return `<div class="sprawa ${zrobione ? "zrobione" : ""}" data-k="s-${esc(x.klucz)}"><div class="sprawa-co">${ik(ikona)}<span>${tekst}</span></div>
      <div>${(n === 1 && limit !== 0) || (x.stan === "pominiety" && tresc) ? "" : `<div class="sprawa-powod">${powod}</div>`}${tresc}</div></div>`;
  }

  const STAN_KAFLA = { czeka: ["clock", "czeka"], wtoku: ["loader-circle", "w toku"], udany: ["check", ""], pominiety: ["skip-forward", "pominięte"] };
  function kafle(a, elementy, waskie) {
    if (!elementy.length) return "";
    return `<ul class="kafle ${waskie ? "kafle-waskie" : "kafle-calosc"}" data-k="kafle">${elementy.map((e) => {
      const [ikona, tekst] = STAN_KAFLA[e.stan] ?? ["minus", ""];
      return `<li data-k="${e.id}">${ik(ikona, e.stan === "udany" ? "ikona-ok" : e.stan === "wtoku" ? "spin" : "")}<span class="tekst">${e.stan === "udany" ? `<span class="sr-only">udane: </span>` : ""}${link(podswietl(e.nazwa), e.nazwa)}<span class="opis">${waskie ? "" : opisLubGrupa(e)}</span></span>${tekst ? `<span class="opis">${tekst}</span>` : ""}</li>`;
    }).join("")}</ul>`;
  }

  function tresc(a, wszystko) {
    const reszta = (elementy) => elementy.filter((e) => !sprawa(e) || (e.stan === "pominiety" && !e.slad));
    if (!a.grupy) {
      const lista = sprawy(a.elementy);
      const limit = przydzial(lista.filter((x) => x.stan !== "pominiety"));
      return lista.map((x) => wierszSprawy(a, x, limit.get(x), "")).join("") + (wszystko ? kafle(a, reszta(a.elementy), false) : "");
    }
    const grupy = a.grupy.map((g) => { const el = a.elementy.filter((e) => e.grupa === g); return { g, el, lista: sprawy(el) }; });
    const limit = przydzial(grupy.flatMap((x) => x.lista.filter((y) => y.stan !== "pominiety")));
    return grupy.filter((x) => wszystko || x.lista.length).map(({ g, el, lista }) => `<div class="grupa" data-k="g-${g}">
      <div class="grupa-nazwa"><span class="foto">${foto(g)}</span><div><b>${g}</b><small>${el.filter((e) => ["udany", "ostrzezenie"].includes(e.stan)).length} z ${el.length}</small></div></div>
      <div>${lista.map((x) => wierszSprawy(a, x, limit.get(x), `${g}/`)).join("")}${wszystko ? kafle(a, reszta(el), true) : ""}</div></div>`).join("");
  }

  const wynikTekst = (a) => {
    const n = a.elementy.filter((e) => e.stan === "udany" && !e.potwierdzil).length;
    return `Pobierz ${ile(n, ["etykietę", "etykiety", "etykiet"])}`;
  };
  const przyciskWyniku = (a) => (a.wynik ? btn("wynik", wynikTekst(a), { ikona: "download", dane: `data-a="${a.id}"` }) : "");

  function pasek(a) {
    const n = a.elementy.filter((e) => !wBiegu(e)).length;
    const proc = Math.round((n / a.elementy.length) * 100);
    return `<div class="postep" role="progressbar" aria-label="Postęp: ${esc(tytul(a))}" aria-valuenow="${proc}" aria-valuemin="0" aria-valuemax="100"><i style="width:${proc}%"></i></div>`;
  }

  // Bloki liczb: jedno zdanie o stanie całej akcji.
  function podsumowanie(a) {
    const razem = a.elementy.length;
    const zle = licz(a, ...NIEUDANE);
    if (a.stan === "trwa") {
      const tok = licz(a, "wtoku"), czeka = licz(a, "czeka", "ponawianie"), pom = licz(a, "pominiety");
      const [, , wielu, nieudana] = RZECZOWNIK[a.rodzaj];
      if (razem === 1) return "<b>W toku</b>";
      return [`<b>${razem - tok - czeka - pom} z ${razem} ${wielu} gotowe</b>`, zle ? `w tym <b>${ile(zle, [nieudana, "nieudane", "nieudanych"])}</b>` : "", tok ? `${tok} w toku` : "", czeka ? `${czeka} czeka` : "", pom ? ile(pom, ["pominięte", "pominięte", "pominiętych"]) : ""].filter(Boolean).join(", ");
    }
    if (a.rodzaj === "system") return a.stan === "udana" ? "<b>Udane.</b> Wpis zniknie z listy" : `<b>${ile(a.powtorzenia, ["awaria", "awarie", "awarii"])} z rzędu</b>`;
    return `<b>${udane(a)} z ${razem} udanych</b>${zle ? `, ${zle} do załatwienia` : ""}`;
  }

  function blok(a, karta = false) {
    const trwa = a.stan === "trwa";
    const nowaZal = a.stan === "zalatwiona";
    const ikona = trwa ? ik("loader-circle", "spin") : a.stan === "nieudana" ? ik("circle-alert", "ikona-zle") : a.stan === "udana" ? ik("circle-check", "ikona-ok") : nowaZal ? ik("check-check") : ik("circle-stop");
    const dane = `data-a="${a.id}"`;
    const doPonowienia = licz(a, "przejsciowy");
    const pominie = [licz(a, "dane") && `${ile(licz(a, "dane"), RZECZOWNIK[a.rodzaj])} do poprawy`, licz(a, "sprawdz") && `${licz(a, "sprawdz")} do sprawdzenia`].filter(Boolean).join(" i ");
    const p = [];
    if (doPonowienia > 1 && !nowaZal) p.push(btn("ponow-wszystkie", `Ponów nieudane (${doPonowienia})`, { klasa: "btn-important", ikona: "refresh-cw", dane }));
    if (a.stan !== "trwa" || udane(a)) p.push(przyciskWyniku(a));
    if (a.stan === "nieudana") p.push(btn("zalatw", "Oznacz jako załatwione", { klasa: "btn-ghost", ikona: "check-check", dane }));
    if (trwa && licz(a, "czeka", "ponawianie")) p.push(btn("zatrzymaj", "Zatrzymaj", { ikona: "circle-stop", dane }));
    const otwarte = karta || s.rozw.has(`r:${a.id}`);
    const inne = a.elementy.filter((e) => !sprawa(e) || e.stan === "pominiety").length;
    const pominietych = licz(a, "pominiety");
    const nazwa = a.rodzaj === "wystawianie" && !karta ? `<a class="nazwa" href="#wystawianie-modelu" data-d="karta" ${dane}>${podswietl(tytul(a))}</a>` : podswietl(tytul(a));
    const trafienia = karta ? "" : szukane(a);
    return `<article class="akcja ${nowaZal ? "zalatwiona" : ""} ${s.wskazana === a.id ? "wskazana" : ""}" data-k="a-${a.id}" id="a-${a.id}">
      <div class="akcja-naglowek" tabindex="-1" data-k="nag">${ikona}
        <div class="grow"><h3>${nazwa}</h3>
        <div class="akcja-opis">${nowaZal ? `<b>Załatwione ręcznie:</b> ${przez(a.zalatwil.kto)}, ${a.zalatwil.kiedy} · ${udane(a)} z ${a.elementy.length} udanych · zlecone: ` : `${podsumowanie(a)} · `}${przez(a.autor)}, ${a.kiedy}</div>
        </div>
        <div class="akcja-przyciski">${doPonowienia > 1 && pominie && !nowaZal ? `<span class="akcja-pominie">Pominie ${pominie}</span>` : ""}${p.join("")}</div>${trwa && a.elementy.length > 1 ? pasek(a) : ""}</div>
      ${trafienia}
      ${tresc(a, otwarte)}
      ${!karta && inne ? `<div class="akcja-stopka" data-k="stopka"><button type="button" class="btn btn-sm btn-ghost" data-k="r" data-d="rozwin" data-r="r:${a.id}" aria-expanded="${otwarte}">${ik("chevron-right")}${otwarte ? "Zwiń" : trwa ? `Pokaż ${inne === a.elementy.length ? "wszystkie" : "pozostałe"} ${inne}` : `Pokaż ${[ile(inne - pominietych, ["udane", "udane", "udanych"]), pominietych && ile(pominietych, ["pominięte", "pominięte", "pominiętych"])].filter(Boolean).join(" i ")}`}</button></div>` : ""}
    </article>`;
  }

  // Trafienia szukania, których nie widać, bo są w zwiniętej części.
  function szukane(a) {
    if (s.rozw.has(`r:${a.id}`)) return "";
    const t = a.elementy.filter((e) => trafiony(a, e) && (!sprawa(e) || !["nieudana", "trwa"].includes(a.stan)));
    if (!t.length) return "";
    return `<div class="trafienie" data-k="traf">${t.slice(0, 3).map((e) => `${link(podswietl(e.grupa ? `${e.nazwa}, ${e.grupa}` : e.nazwa), e.nazwa)} <span class="opis">${e.stan === "udany" ? "udane" : CO[e.stan]?.tekst.toLowerCase() ?? STAN_KAFLA[e.stan]?.[1] ?? ""}</span>`).join(" · ")}${t.length > 3 ? ` <span class="opis">i jeszcze ${t.length - 3}</span>` : ""}</div>`;
  }

  function zakonczona(a) {
    const otwarte = s.rozw.has(`r:${a.id}`);
    const trwa = a.stan === "trwa";
    const n = a.elementy.length;
    const stan = {
      udana: [ik("circle-check", "ikona-ok"), `Udane, ${n} z ${n}`, ""],
      zalatwiona: [ik("check-check"), `Załatwione ręcznie, ${udane(a)} z ${n} udanych`, a.zalatwil && `${przez(a.zalatwil.kto)}, ${a.zalatwil.kiedy}`],
      zatrzymana: [ik("circle-stop"), `Zatrzymane, ${udane(a)} z ${n} udanych`, a.zatrzymal && `${przez(a.zatrzymal.kto)}, ${a.zatrzymal.kiedy}`],
      trwa: [ik("loader-circle", "spin"), `W toku, ${udane(a)} z ${n}`, ""],
      nieudana: [ik("circle-alert", "ikona-zle"), `${udane(a)} z ${n} udanych`, ""],
    }[a.stan];
    return `<article class="zakonczona ${s.wskazana === a.id ? "wskazana" : ""}" data-k="z-${a.id}" id="a-${a.id}"><div class="zakonczona-wiersz" data-k="w">
      <button type="button" class="rozwin" data-k="r" data-d="rozwin" data-r="r:${a.id}" aria-expanded="${otwarte}">${ik("chevron-right")}<h3>${podswietl(tytul(a))}</h3></button>
      <div class="zakonczona-stan">${stan[0]}<div>${stan[1]}${stan[2] ? `<small>${stan[2]}</small>` : ""}</div></div>
      <div class="text-muted">${przez(a.autor)}, ${a.kiedy}</div>
      <div class="przyciski">${trwa ? "" : przyciskWyniku(a)}${a.stan === "zatrzymana" ? btn("uruchom", "Uruchom pominięte", { dane: `data-a="${a.id}"` }) : ""}</div></div>
      ${szukane(a)}${otwarte ? tresc(a, true) : ""}</article>`;
  }

  // ---------- Strony ----------

  function listaAkcji() {
    if (s.odczyt === "laduje") return `<div aria-busy="true"><span class="sr-only">Wczytywanie akcji</span>${[11, 8, 8, 3, 3, 3].map((h) => `<div class="skeleton" style="height:${h}rem;margin-bottom:.75rem"></div>`).join("")}</div>`;
    if (s.odczyt === "blad") return `<div class="pusto" role="alert">${ik("cloud-off", "icon-xl")}<p><b>Nie udało się odczytać stanu akcji.</b><br>Same akcje działają dalej.</p>${btn("odczytaj", "Spróbuj ponownie", { klasa: "btn-important" })}</div>`;
    if (!s.akcje.length) return `<div class="pusto">${ik("circle-check", "icon-xl")}<p>Nic nie działa w tle.<br>Akcje z ostatnich 7 dni pojawią się tutaj.</p></div>`;
    const widoczne = s.akcje.filter((a) => pasujeReszta(a) && FILTRY[s.filtr][1](s.uklad.get(a.id))).sort((a, b) => b.data.localeCompare(a.data));
    const w = (f) => widoczne.filter((a) => f(s.uklad.get(a.id)));
    const zle = w((x) => x === "nieudana"), trwa = w((x) => x === "trwa"), koniec = w((x) => !["nieudana", "trwa"].includes(x));
    if (!widoczne.length) {
      const sam = !s.moje && !s.rodzaj && !s.szukaj.trim();
      const tekst = !sam ? "Nic nie pasuje do filtrów" : { nieudana: "Brak nieudanych akcji", trwa: "Nic teraz nie trwa", udana: "Brak udanych akcji z ostatnich 7 dni" }[s.filtr];
      return `<div class="pusto">${ik(sam && s.filtr === "nieudana" ? "circle-check" : "list-filter", "icon-xl")}<p>${tekst}</p>${btn("czysc", sam ? "Pokaż wszystkie" : "Wyczyść filtry")}</div>`;
    }
    return (zle.length ? `<section class="sekcja" data-k="zle"><h2>Nieudane</h2>${zle.map((a) => blok(a)).join("")}</section>` : "")
      + (trwa.length ? `<section class="sekcja" data-k="trwa"><h2>Trwające</h2>${trwa.map((a) => blok(a)).join("")}</section>` : "")
      + (koniec.length ? `<section class="sekcja" data-k="koniec"><h2>Zakończone <small>ostatnie 7 dni</small></h2><div class="zakonczone">${koniec.map(zakonczona).join("")}</div></section>` : "");
  }

  function strona() {
    const gotowe = s.odczyt === "ok";
    const bezStanu = s.akcje.filter(pasujeReszta);
    const rodzaje = Object.entries(RODZAJE).filter(([k]) => k === s.rodzaj || s.akcje.some((a) => a.rodzaj === k));
    return `<h1 class="tytul-strony">Akcje w tle</h1>
      ${!s.akcje.length || s.odczyt === "blad" ? "" : `<div class="filtry">
        <div class="tabs-list" role="group" aria-label="Stan akcji">${Object.entries(FILTRY).map(([k, [nazwa, f]]) => `<button type="button" class="tabs-trigger" data-k="${k}" data-d="filtr" data-f="${k}" data-state="${s.filtr === k ? "active" : ""}" aria-pressed="${s.filtr === k}">${nazwa} ${gotowe ? `<span>${bezStanu.filter((a) => f(a.stan)).length}</span>` : ""}</button>`).join("")}</div>
        <select class="select" data-z="rodzaj" aria-label="Rodzaj akcji"><option value="">Rodzaj: wszystkie</option>${rodzaje.map(([k, v]) => `<option value="${k}" ${s.rodzaj === k ? "selected" : ""}>${v}</option>`).join("")}</select>
        <div class="szukaj">${ik("search")}<input class="input" type="search" data-z="szukaj" value="${esc(s.szukaj)}" placeholder="Szukaj zamówienia, oferty lub modelu" aria-label="Szukaj zamówienia, oferty lub modelu"></div>
        <label class="label"><input type="checkbox" class="checkbox" data-z="moje" ${s.moje ? "checked" : ""}>Tylko moje</label></div>`}
      <div class="lista" data-k="lista">${listaAkcji()}</div>`;
  }

  function kartaModelu() {
    const a = akcja(s.karta);
    const etapy = ["Zdjęcia", "Dane podstawowe", "Parametry", "Tytuł", "Opis"];
    const pod = a.stan === "trwa" ? "Wystawianie działa w tle. Możesz zamknąć tę stronę."
      : a.stan === "udana" ? "Model jest wystawiony, wersja robocza została zamknięta."
        : "Wersja robocza zostanie, dopóki wszystko się nie uda.";
    return `<div class="naglowek-karty"><p>Wystawianie</p><h1 class="text-2xl font-medium">${a.tytul}</h1></div>
      <ol class="etapy">${etapy.map((e) => `<li>${ik("check")}${e}</li>`).join("")}<li aria-current="step">Publikacja</li></ol>
      <div class="lista" data-k="lista">${blok(a, true)}</div>
      <p class="pod-akcja">${pod} <a class="nazwa" href="#akcje-w-tle" data-d="pokaz" data-a="${a.id}">Zobacz w „Akcjach w tle”</a></p>
      ${a.stan === "udana" ? "" : `<h2 class="font-medium" style="margin-bottom:.5rem">Ceny</h2>
      <div class="ceny">${[["Allegro", "229,99"], ["Sklep", "219,99"], ["Sklep stacjonarny", "239,99"]].map(([n, c], i) => `<label class="field"><span class="label">${n}, zł</span><input class="input" value="${c}" ${i === 0 ? 'id="cena-allegro"' : ""}></label>`).join("")}</div>`}`;
  }

  function zamowienia() {
    const w = [["K7MPX24", "Sneakersy damskie Lavora 2214, 38", "179,99 zł", "Nowe"], ["B4TRW94", "Botki damskie Lavora 8031, 37", "249,99 zł", "Nowe"], ["H9DQS64", "Kapcie domowe Befado 235D, 39", "59,99 zł", "Nowe"], ["R3VNC84", "Kozaki damskie Lavora 9120, 40", "229,99 zł", "Spakowane"], ["W6JYL44", "Półbuty męskie Wojas 10063, 43", "319,99 zł", "Spakowane"], ["T2KLM71", "Trampki męskie Big Star KK174, 42", "139,99 zł", "Spakowane"]];
    return `<div class="zarys"><h1 class="tytul-strony">Zamówienia</h1><div class="table-container"><table class="table"><thead><tr><th>Numer</th><th>Produkt</th><th>Kwota</th><th>Status</th></tr></thead><tbody>${w.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
  }
  function oferty() {
    const w = F9.SCENARIUSZE.wiele().elementy.slice(0, 24);
    return `<div class="zarys"><h1 class="tytul-strony">Zarządzanie ofertami</h1><div class="table-container"><table class="table"><thead><tr><th></th><th>Model</th><th>Kolor i rozmiar</th><th>Cena</th><th>Sztuki</th><th></th></tr></thead><tbody>${w.map((e, i) => `<tr><td><span class="foto">${foto(e.kolor)}</span></td><td>${e.nazwa}</td><td>${e.opis}</td><td>${149 + ((i * 37) % 160)},99 zł</td><td>${1 + (i % 5)}</td><td style="text-align:right"><button type="button" class="btn btn-sm btn-outline">Edytuj</button></td></tr>`).join("")}</tbody></table></div></div>`;
  }

  // ---------- Wspólne dla każdej strony: wskaźnik, podgląd, menu, okna, komunikaty ----------

  const liczba = (stan) => s.akcje.filter((a) => a.stan === stan).length;

  function wskaznik() {
    const zle = liczba("nieudana"), trwa = liczba("trwa");
    const brak = s.odczyt === "blad", laduje = s.odczyt === "laduje";
    const opis = brak ? "nie udało się odczytać stanu" : laduje ? "wczytywanie" : [zle && ile(zle, ["nieudana", "nieudane", "nieudanych"]), trwa && ile(trwa, ["trwająca", "trwające", "trwających"])].filter(Boolean).join(", ") || "nic się nie dzieje";
    return `<div class="rog" data-k="rog"><button type="button" class="btn btn-ghost btn-icon" data-k="menu" data-d="menu" aria-label="Menu" aria-expanded="${s.menu}">${ik("panel-left")}</button>
      <button type="button" class="wskaznik" data-k="wskaznik" data-d="podglad" aria-expanded="${s.podglad}" aria-label="Akcje w tle: ${opis}" title="Akcje w tle: ${opis}">${brak ? ik("cloud-off", "icon-lg") : laduje || (!zle && !trwa) ? ik("activity", "icon-lg") : ""}
      ${!brak && !laduje && zle ? `<span class="zle" data-k="zle">${ik("circle-alert")}${zle}</span>` : ""}${!brak && !laduje && trwa ? `<span data-k="trwa">${ik("loader-circle", "spin")}${trwa}</span>` : ""}</button></div>`;
  }

  function podglad() {
    const poDacie = (f) => s.akcje.filter(f).sort((a, b) => b.data.localeCompare(a.data));
    const poz = [...poDacie((a) => a.stan === "nieudana"), ...poDacie((a) => a.stan === "trwa"), ...poDacie((a) => a.stan === "udana" && a.autor === JA)].slice(0, 6);
    const CO_KROTKO = { dane: "do poprawy", sprawdz: "do sprawdzenia", przejsciowy: "do ponowienia", ostrzezenie: "do dokończenia" };
    const opis = (a) => {
      if (a.stan === "trwa") return podsumowanie(a).replace(/<\/?b>/g, "").replace(/, \d+ w toku.*/, "");
      if (a.stan === "udana") return `Udane, ${a.elementy.length} z ${a.elementy.length}`;
      return KOLEJNOSC.filter((x) => NIEUDANE.includes(x) && licz(a, x)).map((x) => `${licz(a, x)} ${CO_KROTKO[x]}`).join(", ");
    };
    return `<div class="popover podglad" data-k="podglad" role="dialog" aria-label="Akcje w tle, podgląd"><h2>Akcje w tle</h2>
      ${s.odczyt === "blad" ? `<p class="text-sm" style="padding:.5rem">Nie udało się odczytać stanu akcji. Same akcje działają dalej.</p>` : poz.length ? `<ul>${poz.map((a) => `<li data-k="p-${a.id}"><a href="#akcje-w-tle" data-d="pokaz" data-a="${a.id}">${a.stan === "nieudana" ? ik("circle-alert", "ikona-zle") : a.stan === "trwa" ? ik("loader-circle", "spin") : ik("circle-check", "ikona-ok")}
        <span class="grow"><b>${esc(tytul(a))}</b>${a.stan === "trwa" ? pasek(a) : ""}<span>${opis(a)}</span><small>${przez(a.autor)}, ${a.kiedy}</small></span></a></li>`).join("")}</ul>` : `<p class="text-sm text-muted" style="padding:.5rem">Nic nie działa w tle.</p>`}
      <div class="podglad-stopka"><a class="btn btn-sm btn-ghost" href="#akcje-w-tle" data-d="pokaz" data-a="">Wszystkie akcje w tle</a></div></div>`;
  }

  function menu() {
    const n = liczba("nieudana");
    const L = (t, d = 'data-d="nic"', dopisek = "") => `<a href="#" ${d}>${t}${dopisek}</a>`;
    return `<nav class="menu" data-k="menu-b" aria-label="Menu panelu"><div class="menu-gora">Admin Panel<button type="button" class="btn btn-ghost btn-icon" data-d="menu" aria-label="Zamknij menu">${ik("x")}</button></div>
      ${L("Akcje w tle", 'data-d="pokaz" data-a=""', n ? `<span class="badge badge-destructive">${ik("circle-alert")}${n}<span class="sr-only"> ${odm(n, ["nieudana", "nieudane", "nieudanych"])}</span></span>` : "")}
      <p>Produkty</p>${L("Tworzenie produktów")}${L("Wystawione produkty")}${L("Tabele rozmiarów")}${L("Kategorie")}
      <p>Sprzedaż</p>${L("Zamówienia")}${L("Zwroty")}<p>Oferty</p>${L("Zarządzanie ofertami")}${L("Synchronizacja z Allegro")}${L("Google Merchant Center")}</nav>`;
  }

  function okno() {
    const a = akcja(s.okno.a);
    const e = a?.elementy.find((x) => x.id === s.okno.e);
    let t;
    if (s.okno.typ === "zatrzymaj") {
      const czeka = licz(a, "czeka", "ponawianie");
      t = { tytul: `Zatrzymać „${tytul(a)}”?`, tresc: `<p><b>Wykonane i będące w toku zostaną.</b> ${czeka ? `Pominiemy ${ile(czeka, RZECZOWNIK[a.rodzaj])}, które jeszcze czekają. Można je później uruchomić.`.replace(/(1 \S+), które jeszcze czekają\. Można je/, "$1, które jeszcze czeka. Można je") : "Nic już nie czeka, reszta zaraz się skończy."}</p>`, nie: "Nie zatrzymuj", tak: "Zatrzymaj", d: "zatrzymaj-tak", klasa: "btn-destructive" };
    } else {
      t = { tytul: `Ponowić: ${e.nazwa}${e.grupa ? `, ${e.grupa}` : ""}?`, tresc: `<p><b>${esc(e.ryzyko)}</b></p><p class="text-sm" style="margin-top:.5rem">Najpierw sprawdź w usłudze, czy to się jednak nie wykonało.</p><p style="margin-top:.75rem">${btn("usluga", e.usluga, { ikona: "external-link", dane: `data-a="${a.id}" data-e="${e.id}"` })}</p>`, nie: "Anuluj", tak: "Nie wykonało się, ponów", d: "ponow-tak", klasa: "btn-destructive" };
    }
    return `<div class="dialog-overlay" data-k="okno"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="okno-t" aria-describedby="okno-o"><h2 class="dialog-title" id="okno-t" style="line-height:1.4">${esc(t.tytul)}</h2><div id="okno-o">${t.tresc}</div>
      <div class="dialog-footer"><button type="button" class="btn btn-outline" data-k="nie" data-d="zamknij-okno">${t.nie}</button><button type="button" class="btn ${t.klasa}" data-k="tak" data-d="${t.d}">${t.tak}</button></div></div></div>`;
  }

  function komunikaty() {
    return `<div class="komunikaty" data-k="kom" role="region" aria-label="Komunikaty">${s.komunikaty.map((k) => {
      const a = akcja(k.a);
      const zle = licz(a, ...NIEUDANE);
      return `<div class="komunikat" data-k="k-${k.id}" role="status">${k.ok ? ik("circle-check", "ikona-ok icon-lg") : ik("circle-alert", "ikona-zle icon-lg")}<div class="grow"><b>${esc(tytul(a))}</b><p>${k.ok ? `Udane, ${a.elementy.length} z ${a.elementy.length}.` : `${udane(a)} z ${a.elementy.length} udanych, ${zle} do załatwienia.`}</p>
        ${k.ok ? przyciskWyniku(a) : `<a class="btn btn-sm btn-important" href="#akcje-w-tle" data-d="pokaz" data-a="${a.id}" data-kom="${k.id}">Zobacz, co się nie udało</a>`}</div>
        <button type="button" class="dialog-x" data-d="zamknij-kom" data-kom="${k.id}" aria-label="Zamknij komunikat">${ik("x")}</button></div>`;
    }).join("")}</div>`;
  }

  // ---------- Rysowanie: zmieniamy tylko różnice, więc fokus, przewinięcie i kliknięcie w trakcie zostają ----------

  const kl = (n) => (n.nodeType === 1 ? n.getAttribute("data-k") : null);
  function atrybuty(a, b) {
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    if (a.type === "checkbox") a.checked = b.hasAttribute("checked");
    if (a.tagName === "SELECT") queueMicrotask(() => { if (a.value !== s[a.dataset.z]) a.value = s[a.dataset.z]; });
    if (a.dataset?.z === "szukaj" && a.value !== s.szukaj) a.value = s.szukaj;
  }
  function polacz(a, b) {
    if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
    atrybuty(a, b);
    const nowe = new Set([...b.childNodes].map(kl).filter(Boolean));
    for (const n of [...a.childNodes]) if (kl(n) && !nowe.has(kl(n))) n.remove();
    const stare = new Map([...a.childNodes].filter(kl).map((n) => [kl(n), n]));
    let ref = a.firstChild;
    for (const n of [...b.childNodes]) {
      const k = kl(n);
      const m = k ? stare.get(k) : ref && !kl(ref) && ref.nodeName === n.nodeName ? ref : null;
      if (!m || m.nodeName !== n.nodeName) { a.insertBefore(n, ref); if (m) m.remove(); continue; }
      if (m !== ref) a.insertBefore(m, ref);
      else ref = m.nextSibling;
      polacz(m, n);
    }
    while (ref) { const n = ref.nextSibling; ref.remove(); ref = n; }
  }
  function wstaw(gdzie, html) {
    const t = document.createElement("template");
    t.innerHTML = `<div>${html.replace(/\s*\n\s*/g, "")}</div>`;
    const b = t.content.firstChild;
    for (const { name, value } of gdzie.attributes) b.setAttribute(name, value);
    polacz(gdzie, b);
  }

  function rysuj() {
    const trescStrony = { lista: strona, karta: kartaModelu, zamowienia, oferty }[s.widok]();
    wstaw(root.firstChild, trescStrony + (s.notka ? `<p class="mockup-note" data-k="notka" style="margin-top:1rem">${s.notka}</p>` : ""));
    wstaw(wspolne, wskaznik() + (s.podglad ? podglad() : "") + (s.menu ? menu() : "") + komunikaty()
      + (s.info ? `<div class="mockup-note makieta-info" data-k="info">Makieta: ${esc(s.info)}</div>` : "") + (s.okno ? okno() : "")
      + `<div class="sr-only" aria-live="polite" data-k="live">${esc(s.ogloszenie ?? "")}</div>`);
  }
  const q = (sel) => root.querySelector(sel) ?? wspolne.querySelector(sel);
  const fokus = (sel) => q(sel)?.focus({ preventScroll: true });
  const powiedz = (t) => { s.info = t; s.infoDo = Date.now() + 5000; };

  // ---------- Porządkowanie: akcja zmienia sekcję dopiero, gdy nie przeszkadza to w pracy ----------

  let klawiatura = false, zmiana = 0;
  const wolne = () => {
    const l = root.querySelector(".lista");
    return !l || (!l.matches(":hover") && !(klawiatura && l.contains(document.activeElement)) && !s.okno);
  };
  const doPorzadku = (a) => !a.elementy.some((e) => e.slad && wBiegu(e)) && (s.uklad.get(a.id) !== a.stan || a.elementy.some((e) => e.slad));
  function porzadkuj(wymus) {
    let cos = false;
    for (const a of [...s.akcje]) {
      if (!wymus && !doPorzadku(a)) continue;
      for (const e of a.elementy) if (!wBiegu(e)) { delete e.slad; delete e.kto; }
      if (s.uklad.get(a.id) !== a.stan) cos = true;
      s.uklad.set(a.id, a.stan);
      if (a.rodzaj === "system" && a.stan === "udana") s.akcje = s.akcje.filter((x) => x !== a);
      cos = true;
    }
    return cos;
  }
  function porzadkujWTle() {
    if (s.trzymaj || Date.now() - zmiana < 3000 || !s.akcje.some(doPorzadku) || !wolne()) return false;
    const kotwica = [...root.querySelectorAll(".akcja, .zakonczona")].find((n) => n.getBoundingClientRect().top >= 0 && !doPorzadku(akcja(n.id.slice(2))));
    const gora = kotwica?.getBoundingClientRect().top;
    porzadkuj(false);
    rysuj();
    if (kotwica?.isConnected && window.scrollY > 0) window.scrollBy(0, kotwica.getBoundingClientRect().top - gora);
    return true;
  }

  // ---------- Czynności na elementach ----------

  const slad = ({ stan, powod, proby, popraw, usluga, ryzyko, akcjaFunkcji }) => ({ stan, powod, proby, popraw, usluga, ryzyko, akcjaFunkcji });
  function ponow(a, e, takty = 3) {
    e.slad = e.slad && !wBiegu(e) ? e.slad : slad(e);
    e.stan = takty === null ? "czeka" : "wtoku";
    e.takty = takty;
    zmiana = Date.now();
    ustalStan(a);
  }
  function koniecPonowienia(a, e) {
    delete e.kto;
    if (e.slad.stan === "dane" && !e.poprawiony) {
      Object.assign(e, { stan: "dane", znowu: TERAZ });
      delete e.slad;
    } else e.stan = "udany";
    s.ogloszenie = `${e.nazwa}: ${e.stan === "udany" ? "udane" : "znowu nieudane"}`;
    zmiana = Date.now();
  }
  function zatrzymaj(a) {
    for (const e of a.elementy) if (["czeka", "ponawianie"].includes(e.stan)) { e.stan = "pominiety"; delete e.slad; delete e.powod; }
    a.zatrzymal = { kto: JA, kiedy: TERAZ };
    zmiana = Date.now();
    ustalStan(a);
  }
  function wykonalo(a, e, kto = JA) {
    e.slad = slad(e);
    Object.assign(e, { stan: "udany", potwierdzil: kto });
    zmiana = Date.now();
    ustalStan(a);
  }
  function zalatw(a) {
    a.zalatwil = { kto: JA, kiedy: TERAZ };
    zmiana = Date.now();
    ustalStan(a);
  }
  function nowyKomunikat(a) {
    s.komunikaty.push({ id: `${a.id}-${Date.now()}`, a: a.id, ok: a.stan === "udana", do: Date.now() + 8000 });
  }

  // ---------- Zegar: 1 s. Zwykły postęp co 4 s, ponowienia szybciej ----------

  let takt = 0;
  setInterval(() => {
    if (!s || !root) return;
    takt++;
    const bylo = [];
    for (const a of s.akcje) {
      if (a.stan !== "trwa") continue;
      const pon = a.elementy.filter((e) => e.slad && wBiegu(e));
      for (const e of pon) if (e.stan === "wtoku" && --e.takty <= 0) koniecPonowienia(a, e);
      for (const e of pon.filter((x) => x.stan === "czeka").slice(0, Math.max(0, 8 - pon.filter((x) => x.stan === "wtoku").length))) Object.assign(e, { stan: "wtoku", takty: 1 });
      for (const e of a.elementy) if (e.stan === "ponawianie") {
        const sek = (e.sek ?? 40) - 1;
        e.sek = sek;
        if (sek % 5 === 0) e.powod = e.powod.replace(/za \d+ s/, `za ${Math.max(sek, 5)} s`);
        if (sek <= 0) { e.stan = "wtoku"; delete e.powod; }
      }
      if (takt % 4 === 0) {
        const zwykle = a.elementy.filter((e) => !e.slad);
        const w = zwykle.find((e) => e.stan === "wtoku");
        const dalej = zwykle.find((e) => e.stan === "czeka");
        if (w) w.stan = "udany";
        if (dalej && zwykle.filter((e) => e.stan === "wtoku").length < 3) dalej.stan = "wtoku";
      }
      ustalStan(a);
      if (a.stan !== "trwa") { zmiana = Date.now(); bylo.push(a); }
    }
    for (const a of bylo) if (a.autor === JA && !["lista", "karta"].includes(s.widok)) nowyKomunikat(a);
    const najechany = wspolne.querySelector(".komunikaty:hover, .komunikaty:focus-within");
    for (const k of s.komunikaty) if (najechany) k.do = Math.max(k.do, Date.now() + 3000);
    s.komunikaty = s.komunikaty.filter((k) => !k.ok || k.do > Date.now());
    if (s.info && s.infoDo < Date.now()) s.info = "";
    if (!porzadkujWTle()) rysuj();
  }, 1000);

  // ---------- Zdarzenia ----------

  let otwieracz = null;
  function zamknijOkno(cel) {
    s.okno = null;
    rysuj();
    if (cel) fokus(cel);
    else if (otwieracz?.isConnected) otwieracz.focus({ preventScroll: true });
  }
  const wiersz = (a, e) => `#a-${a.id} [data-k="e-${e.id}"]`;

  function pokazAkcje(id) {
    s.podglad = s.menu = false;
    if (s.widok !== "lista") {
      przeniesienie = { akcje: s.akcje, karta: null, id };
      location.hash = "akcje-w-tle";
      return;
    }
    const a = akcja(id);
    porzadkuj(true);
    if (!a || !pasujeReszta(a) || !FILTRY[s.filtr][1](a.stan)) Object.assign(s, { filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "" });
    s.wskazana = a ? id : null;
    if (a && !["nieudana", "trwa"].includes(a.stan)) s.rozw.add(`r:${id}`);
    rysuj();
    const n = a && q(`#a-${id}`);
    if (!n) { window.scrollTo(0, 0); fokus('[data-k="wszystkie"]'); return; }
    n.scrollIntoView({ block: "start" });
    n.querySelector('[data-k="nag"], .rozwin').focus({ preventScroll: true });
  }

  const CZYNNOSCI = {
    filtr: (d) => { s.filtr = d.f; porzadkuj(true); },
    czysc: () => { Object.assign(s, { filtr: "wszystkie", moje: false, rodzaj: "", szukaj: "" }); porzadkuj(true); rysuj(); fokus('[data-k="wszystkie"]'); },
    odczytaj: () => { s.odczyt = "laduje"; const t = s; setTimeout(() => { if (t === s) { s.odczyt = "ok"; rysuj(); } }, 900); },
    rozwin: (d) => { if (!s.rozw.delete(d.r)) s.rozw.add(d.r); },
    otworz: (d) => powiedz(`tu otwiera się „${d.cel}”.`),
    nic: () => { s.menu = false; powiedz("zarys menu, bez przejścia."); },
    wynik: (d, a) => powiedz(`pobiera się plik PDF: ${wynikTekst(a).replace("Pobierz ", "")}.`),
    usluga: (d, a, e) => powiedz(`„${e.usluga}” otwiera usługę w nowej karcie, od razu na wyszukiwaniu tego elementu.`),
    popraw: (d, a, e) => {
      e.poprawiony = true;
      if (a.rodzaj === "wystawianie" && s.widok === "lista") return przejdzDoKarty(a, true);
      if (s.widok === "karta") { q("#cena-allegro").scrollIntoView({ block: "center" }); q("#cena-allegro").focus(); }
      powiedz(`„${e.popraw}” otwiera właściwe miejsce. Makieta uznaje dane za poprawione, teraz „Ponów” się uda.`);
    },
    ponow: (d, a, e) => { ponow(a, e); rysuj(); fokus(wiersz(a, e)); },
    "ponow-wszystkie": (d, a) => { for (const e of a.elementy) if (e.stan === "przejsciowy") ponow(a, e, null); s.ogloszenie = "Ponawianie rozpoczęte"; rysuj(); fokus(`#a-${a.id} [data-k="nag"]`); },
    uruchom: (d, a) => { a.elementy.filter((e) => e.stan === "pominiety").forEach((e, i) => { e.stan = i < 3 ? "wtoku" : "czeka"; }); delete a.zatrzymal; zmiana = Date.now(); ustalStan(a); rysuj(); fokus(`#a-${a.id} [data-k="nag"], #a-${a.id} .rozwin`); },
    zalatw: (d, a) => { zalatw(a); rysuj(); fokus(`#a-${a.id} [data-k="nag"]`); },
    zatrzymaj: (d) => { s.okno = { typ: "zatrzymaj", a: d.a }; },
    "zatrzymaj-tak": () => { const a = akcja(s.okno.a); zatrzymaj(a); zamknijOkno(`#a-${a.id} [data-k="nag"]`); },
    pytaj: (d) => { s.okno = { typ: "ponow", a: d.a, e: d.e }; },
    "ponow-tak": () => { const a = akcja(s.okno.a), e = a.elementy.find((x) => x.id === s.okno.e); ponow(a, e); zamknijOkno(wiersz(a, e)); },
    wykonalo: (d, a, e) => { wykonalo(a, e); rysuj(); fokus(wiersz(a, e)); },
    "zamknij-okno": () => zamknijOkno(),
    podglad: () => { s.podglad = !s.podglad; s.menu = false; },
    menu: () => { s.menu = !s.menu; s.podglad = false; },
    pokaz: (d) => { s.komunikaty = s.komunikaty.filter((k) => k.id !== d.kom); pokazAkcje(d.a); },
    karta: (d, a) => przejdzDoKarty(a, false),
    "zamknij-kom": (d) => { s.komunikaty = s.komunikaty.filter((k) => k.id !== d.kom); },
  };
  function przejdzDoKarty(a, cena) {
    przeniesienie = { akcje: s.akcje, karta: a.id, cena };
    location.hash = "wystawianie-modelu";
  }

  document.addEventListener("click", (z) => {
    if (z.target.closest(".mockup-states button")) return zPaska();
    if (!s) return;
    const n = z.target.closest("[data-d]");
    if (!n) {
      if (z.target.classList.contains("dialog-overlay")) return zamknijOkno();
      if ((s.podglad && !z.target.closest(".podglad")) || (s.menu && !z.target.closest(".menu"))) { s.podglad = s.menu = false; rysuj(); }
      return;
    }
    if (n.tagName === "A") z.preventDefault();
    if (s.podglad && !n.closest(".podglad, .wskaznik")) s.podglad = false;
    s.wskazana = null;
    s.trzymaj = false;
    const d = { ...n.dataset };
    const a = d.a ? akcja(d.a) : null;
    if (["zatrzymaj", "pytaj"].includes(d.d)) otwieracz = n;
    CZYNNOSCI[d.d](d, a, a?.elementy.find((e) => e.id === d.e));
    rysuj();
    if (s.okno && !wspolne.querySelector(".dialog").contains(document.activeElement)) fokus('[data-k="nie"]');
    if (d.d === "podglad" && s.podglad) fokus(".podglad a");
    if (d.d === "menu") fokus(s.menu ? ".menu button" : '[data-k="menu"]');
  });
  function zmianaPola(z) {
    const pole = z.target.dataset?.z;
    if (!pole) return;
    s[pole] = pole === "moje" ? z.target.checked : z.target.value;
    s.wskazana = null;
    porzadkuj(true);
    rysuj();
  }
  document.addEventListener("input", zmianaPola);
  document.addEventListener("pointermove", (z) => { if (s?.trzymaj && z.target.closest?.(".lista")) s.trzymaj = false; });
  document.addEventListener("pointerdown", () => (klawiatura = false), true);
  document.addEventListener("keydown", (z) => {
    klawiatura = true;
    if (!s) return;
    if (z.key === "Escape") {
      if (s.okno) zamknijOkno();
      else if (s.podglad || s.menu) { const cel = s.podglad ? '[data-k="wskaznik"]' : '[data-k="menu"]'; s.podglad = s.menu = false; rysuj(); fokus(cel); }
    }
    if (z.key === "Tab" && s.okno) {
      const f = [...wspolne.querySelectorAll(".dialog button")];
      const i = f.indexOf(document.activeElement);
      z.preventDefault();
      f[(i + (z.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  }, true);

  // ---------- Stany makiety ----------

  let przeniesienie = null;
  const tylko = (...ids) => ids.map((id) => F9.akcja(id));
  const elem = (a, id) => akcja(a).elementy.find((e) => e.id === id);
  const zmienAkcje = (akcje) => { s.akcje = akcje; s.uklad = new Map(akcje.map((a) => [a.id, a.stan])); };
  const bez = (...ids) => F9.akcje().filter((a) => !ids.includes(a.id));
  const STANY = {
    "Akcje w tle": {
      "pełna lista": () => {},
      "tylko trwające": () => zmienAkcje(tylko("wyr-1", "tlo-1")),
      "brak akcji": () => zmienAkcje([]),
      "filtr bez wyników": () => Object.assign(s, { filtr: "nieudana", rodzaj: "zestawy", moje: true }),
      "ładowanie": () => (s.odczyt = "laduje"),
      "błąd odczytu": () => (s.odczyt = "blad"),
    },
    "Nieudane": {
      "różne powody": () => (s.filtr = "nieudana"),
      "100 nieudanych": () => { zmienAkcje([F9.akcja("wiele"), ...F9.akcje()]); s.filtr = "nieudana"; s.rodzaj = "wyroznienia"; },
      "udane z ostrzeżeniem": () => { zmienAkcje([F9.akcja("ostrzezenie"), ...bez("wyst-1", "etyk-1", "sys-1")]); s.filtr = "nieudana"; },
      "po ponowieniu": () => {
        s.filtr = "nieudana";
        s.trzymaj = true;
        const a = akcja("wyst-1");
        const gmc = elem("wyst-1", "biały-gmc");
        gmc.slad = slad(gmc);
        gmc.stan = "udany";
        elem("wyst-1", "czarny-39").znowu = TERAZ;
        ponow(a, elem("etyk-1", "H9DQS64"), 30);
        elem("etyk-1", "H9DQS64").poprawiony = true;
        ponow(akcja("sys-1"), elem("sys-1", "sync"), 45);
        elem("sys-1", "sync").kto = "Anna";
        s.akcje.forEach(ustalStan);
      },
      "oznaczanie jako załatwione": () => { s.trzymaj = true; zalatw(akcja("etyk-1")); s.filtr = "nieudana"; },
    },
    "Wymaga sprawdzenia": {
      "element": () => { zmienAkcje(tylko("etyk-1", "wyst-1")); s.filtr = "nieudana"; },
      "ostrzeżenie przed ponowieniem": () => { s.filtr = "nieudana"; s.okno = { typ: "ponow", a: "etyk-1", e: "N5QWE12" }; },
      "po decyzji „Wykonało się”": () => {
        zmienAkcje(tylko("etyk-1", "wyst-1"));
        s.filtr = "nieudana"; s.trzymaj = true;
        wykonalo(akcja("etyk-1"), elem("etyk-1", "N5QWE12"));
        s.notka = "Do rozstrzygnięcia w spec: po „Wykonało się” system nie zna numeru przesyłki, więc do pobrania jest nadal 10 etykiet, choć udanych jest 11.";
      },
    },
    "Trwające": {
      "w toku z błędem": () => (s.filtr = "trwa"),
      "potwierdzenie zatrzymania": () => { s.filtr = "trwa"; s.okno = { typ: "zatrzymaj", a: "wyr-1" }; },
      "po zatrzymaniu": () => {
        zmienAkcje(bez("wyst-1", "etyk-1", "sys-1"));
        const a = akcja("wyr-1");
        zatrzymaj(a);
        for (const e of a.elementy) if (e.stan === "wtoku") e.stan = "udany";
        ustalStan(a);
        s.uklad.set(a.id, a.stan);
      },
    },
    "Wystawianie modelu": {
      "w toku": () => karta("wystawianieTrwa"),
      "częściowo nieudane": () => karta("wyst-1"),
      "udane": () => karta("wystawianieUdane"),
    },
    "Wskaźnik": {
      "nic się nie dzieje": () => { zmienAkcje(F9.akcje().filter((a) => !["nieudana", "trwa"].includes(a.stan))); s.widok = "zamowienia"; },
      "trwa": () => { zmienAkcje(bez("wyst-1", "etyk-1", "sys-1")); s.widok = "zamowienia"; },
      "nieudane i trwa": () => (s.widok = "zamowienia"),
      "rozwinięta lista": () => Object.assign(s, { widok: "zamowienia", podglad: true }),
      "inna strona panelu": () => (s.widok = "oferty"),
    },
    "Komunikat": {
      "udana z wynikiem": () => {
        s.widok = "zamowienia";
        const a = akcja("etyk-1");
        for (const e of a.elementy) { e.stan = "udany"; delete e.powod; }
        ustalStan(a);
        nowyKomunikat(a);
        s.notka = "Komunikat znika po 8 s, najechanie go zatrzymuje. Kliknij stan jeszcze raz, żeby go powtórzyć.";
      },
      "z błędami": () => { s.widok = "zamowienia"; nowyKomunikat(akcja("etyk-1")); },
    },
  };
  function karta(id) {
    const a = F9.akcja(id);
    zmienAkcje([a, ...bez("wyst-1")]);
    Object.assign(s, { widok: "karta", karta: a.id });
  }

  function zPaska() {
    const ekran = document.querySelector("[data-screen].mockup-active");
    const panel = ekran?.querySelector("[data-when].mockup-active");
    if (!panel) return;
    document.querySelectorAll("[data-when]").forEach((p) => p.replaceChildren());
    wspolne.replaceChildren();
    root = panel;
    root.innerHTML = '<div class="c"></div>';
    const p = przeniesienie;
    przeniesienie = null;
    if (p) {
      s = nowyStan(p.akcje);
      if (p.karta) Object.assign(s, { widok: "karta", karta: p.karta });
    } else {
      s = nowyStan();
      STANY[ekran.dataset.screen][panel.dataset.when]();
    }
    rysuj();
    window.scrollTo(0, 0);
    if (s.okno) fokus('[data-k="nie"]');
    // mockup.js przewija na górę zaraz po zdarzeniu, więc ustawiamy się dopiero po nim.
    if (p) setTimeout(() => {
      if (!p.karta) return pokazAkcje(p.id);
      if (!p.cena) return;
      powiedz("„Popraw cenę” otwiera kartę modelu na cenach. Makieta uznaje dane za poprawione, teraz „Ponów” się uda.");
      rysuj();
      q("#cena-allegro").scrollIntoView({ block: "center" });
      q("#cena-allegro").focus({ preventScroll: true });
    });
  }
  document.addEventListener("mockup:screen", zPaska);
  document.addEventListener("DOMContentLoaded", zPaska);
})();
