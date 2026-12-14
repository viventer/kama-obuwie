// Wariant C: kolejka spraw. Po wejściu pierwsza sprawa jest otwarta, po domknięciu „Następna”.
// Obok odpowiedzi panel „Do sprawdzenia”: każda wartość wstawiona przez kod, jej źródło i to, czy nadal jest w tekście.
// Jedna strona rysowana w aktywnym panelu stanu (ekran + stan z paska makiety), a w #rama róg panelu
// (menu, wskaźnik F9 bez zmian, wskaźnik F10) i okna. Kit projektu nie ma mockup:state ani mockup.mark,
// więc stany i adres „#ekran/stan” obsługuje ten skrypt.
(() => {
  const F = window.F10;
  const ik = F.ikona;
  const ic = (n, k = "") => `<svg class="icon ${k}" aria-hidden="true"><use href="#c-${n}"/></svg>`;
  const txt = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // ---------- Dane tylko tego wariantu ----------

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
    data_zwrotu: "Data zwrotu", numer_zwrotu: "Numer zwrotu", kwota_do_zwrotu: "Kwota do zwrotu",
  };
  const NOWA_W_MIEDZYCZASIE = { od: "kupujacy", kiedy: "2026-12-14T10:19", tekst: "a i jeszcze jedno, czy moge odeslac te 37 paczkomatem? bo mam blisko" };
  const BLAD_AI = "W tekście od AI nie było stanu rozmiaru 44 z danych, więc propozycji nie pokazujemy.";
  const PROSBA_KONIEC = "Dzień dobry,\n\nczy sprawa jest już wyjaśniona? Jeśli tak, prosimy o zakończenie dyskusji w Allegro.\n\nPozdrawiamy\nKama Obuwie";
  const ADRES = "Kama Obuwie, ul. Przykładowa 12, 00-001 Miasto";
  const ZENSKIE = ["Aleksandra", "Marta", "Joanna", "Ewa", "Dominika", "Natalia"];
  const MESKIE = ["Krzysztof", "Paweł", "Piotr", "Grzegorz"];
  const SWIETA = ["2026-12-24", "2026-12-25", "2026-12-26", "2027-01-01", "2027-01-06"];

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
  const doZrobienia = (w) => F.czeka(w) || pilna(w);
  const czekaOd = (w) => (w.stan === "przypomnienie" && w.przypomnienie ? `${w.przypomnienie.data}T07:00` : w.ostatnia.kiedy);
  const bez24h = (w) => Boolean(w.zakladka === "dyskusje" && w.termin24h && w.ostatnia.od === "kupujacy");

  const FILTRY = {
    todo: ["Do zrobienia", doZrobienia],
    nierozwiazane: ["Nierozwiązane", (w) => w.reklamacja && !w.reklamacja.decyzja && w.stan !== "zakonczone"],
    zakonczone: ["Zakończone", (w) => w.stan === "zakonczone"],
    wszystkie: ["Wszystkie z 30 dni", () => true],
  };
  const filtryZakladki = (z) => (z === "reklamacje" ? ["todo", "nierozwiazane", "zakonczone", "wszystkie"] : ["todo", "wszystkie"]);

  function lista(z) {
    let l = s.watki.filter((w) => w.zakladka === z);
    const q = s.szukaj.trim().toLowerCase();
    if (q) l = l.filter((w) => w.login.toLowerCase().includes(q) || (zam(w)?.numer ?? "").includes(q));
    else l = l.filter(FILTRY[s.filtr[z]][1]);
    const nowsze = (a, b) => b.ostatnia.kiedy.localeCompare(a.ostatnia.kiedy);
    if (z === "reklamacje") {
      return l.sort((a, b) => (s.sort === "termin"
        ? (a.stan === "zakonczone") - (b.stan === "zakonczone") || a.reklamacja.termin.localeCompare(b.reklamacja.termin)
        : b.reklamacja.zlozono.localeCompare(a.reklamacja.zlozono)));
    }
    if (s.filtr[z] !== "todo" || q) return l.sort(nowsze);
    // Kolejka: dyskusje z terminem 24 h najpierw, potem od najdłużej czekającej.
    return l.sort((a, b) => bez24h(b) - bez24h(a) || (bez24h(a) && a.termin24h.localeCompare(b.termin24h)) || czekaOd(a).localeCompare(czekaOd(b)));
  }
  const todo = (z) => {
    const f = s.filtr[z], q = s.szukaj;
    s.filtr[z] = "todo"; s.szukaj = "";
    const l = lista(z);
    s.filtr[z] = f; s.szukaj = q;
    return l;
  };
  const licznik = (z) => s.watki.filter((w) => w.zakladka === z && doZrobienia(w)).length;
  const otwarty = (z) => {
    const id = s.otwarty[z];
    if (id) return watek(id);
    const l = lista(z);
    return l[0] ?? null;
  };

  function nowyStan() {
    return {
      watki: F.watki(), zakl: EKRAN_ZAKL[ekran] ?? "wiadomosci",
      filtr: { wiadomosci: "todo", dyskusje: "todo", reklamacje: "todo" }, sort: "zlozenie", szukaj: "",
      otwarty: {}, ed: {}, domk: {}, wyslane: new Set(), rozwin: new Set(),
      okno: null, pop: null, wsk: { otwarty: false, stare: false }, menu: false, brakUpr: false, scena: {},
      ust: { szablony: F.szablony(), edycja: null, zapisano: null, zasady: F.zasady(), edZas: null, zapisanaZas: null },
      notka: null, fokus: null,
    };
  }

  // Pole odpowiedzi jednego wątku.
  function ed(w) {
    if (!s.ed[w.id]) {
      const p = w.propozycja;
      const t = p && ["gotowa", "bez_szablonu"].includes(p.stan) && w.zakladka !== "reklamacje" ? p.tekst : "";
      s.ed[w.id] = {
        tekst: t, oryg: t, nr: 1, gen: false, prompt: null, pliki: [], pytOdp: (p?.pytania ?? []).map(() => ""), pytBledy: false,
        wariant: null, wysylka: null, reczny: false, wstaw: null, koniec: false, bezDecyzji: false, bladPola: null,
      };
    }
    return s.ed[w.id];
  }
  // Stan propozycji tak, jak widzi go pole odpowiedzi.
  function stanProp(w) {
    const e = ed(w), p = w.propozycja;
    if (e.koniec || w.zakladka === "reklamacje" || !p || e.reczny) return "reczny";
    if (e.gen) return "generowanie";
    if (p.stan === "wybor" && e.wariant) return "gotowa";
    return p.stan;
  }

  // ---------- Pomocnicze do treści ----------

  const typWatku = (w) => (w.zakladka === "wiadomosci" ? "Wiadomość" : w.zakladka === "reklamacje" ? "Reklamacja" : w.zrodlo === "issues" ? "Starsza dyskusja" : "Problem z zakupem");
  const STAN = { do_odpowiedzi: "Do odpowiedzi", przypomnienie: "Przypomnienie", rozwiazane: "Rozwiązane", nie_wymaga: "Nie wymaga odpowiedzi", zakonczone: "Zakończone" };
  const krotkaNazwa = (n) => n.split(" ").slice(0, 3).join(" ");

  function forma(w) {
    const z = zam(w);
    const imie = z?.imie;
    const wolno = ["Państwo"];
    if (z && ZENSKIE.includes(imie)) wolno.push("Pani");
    if (z && MESKIE.includes(imie)) wolno.push("Pan");
    const skad = !z ? "bez zamówienia: tylko „Państwo”" : wolno.length > 1 ? `imię z zamówienia: ${imie}, wolno „${wolno[1]}”` : `imię z zamówienia: ${imie}, niejednoznaczne`;
    return { wolno, skad };
  }
  const uzytaForma = (t) => (/\bPani(ą)?\b/.test(t) ? "Pani" : /\bPan(a|u|em)?\b/.test(t) ? "Pan" : "Państwo");
  const zwrotDo = (w) => { const f = forma(w).wolno; return f.includes("Pani") ? "Pani" : f.includes("Pan") ? "Pan" : "Państwo"; };

  function znak(ikona, tekst, klasa = "", wlasna = false) {
    return `<span class="znak ${klasa}">${wlasna ? ic(ikona) : ik(ikona)}${tekst}</span>`;
  }
  function znakProp(w) {
    const p = w.propozycja;
    if (!p || w.zakladka === "reklamacje" || w.stan === "rozwiazane" || w.stan === "zakonczone" || w.stan === "nie_wymaga") return "";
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
  function terminRekl(w, maly = true) {
    const r = w.reklamacja;
    if (!r) return "";
    if (r.decyzja) return znak("circle-check", `Uznana ${dm(r.decyzja.kiedy)}`, "dobrze");
    if (w.stan === "zakonczone") return "";
    const n = ileDni(r.termin);
    return pilna(w) ? znak("triangle-alert", `Termin ${dm(r.termin)}, ${zaIle(n)}`, "zle") : maly ? znak("clock", `Termin ${dm(r.termin)}, ${zaIle(n)}`) : "";
  }
  function pasekTerminu(w) {
    const r = w.reklamacja;
    const proc = Math.max(0, Math.min(100, (F.dni(r.zlozono, F.DZIS) / 14) * 100));
    const kl = r.decyzja || w.stan === "zakonczone" ? "koniec" : pilna(w) ? "pilny" : "";
    return `<span class="termin-pasek ${kl}" aria-hidden="true"><span style="width:${r.decyzja || w.stan === "zakonczone" ? 100 : proc}%"></span></span>`;
  }

  // ---------- Strona „Obsługa klienta” ----------

  function glowaStrony() {
    const zakladki = Object.keys(ZAKL).map((z) => {
      const n = s.brakUpr ? "–" : licznik(z);
      const p = z === "reklamacje" && !s.brakUpr && s.watki.some(pilna);
      return `<button type="button" class="tabs-trigger" role="tab" data-co="zakladka" data-z="${z}" data-f="zakl-${z}" data-state="${s.zakl === z ? "active" : "inactive"}" aria-selected="${s.zakl === z}">
        ${ZAKL[z]}<span class="licznik ${p ? "pilny" : ""}" aria-label="do zrobienia: ${n}${p ? ", w tym pilna" : ""}">${p ? ik("triangle-alert", "icon-sm") : ""}${n}</span></button>`;
    }).join("");
    const pob = s.brakUpr ? "Nie pobieramy: brak uprawnień" : s.wsk.stare ? `<span class="zle">Ostatnie pobranie 9:15</span>` : "Pobrano o 10:15";
    return `<div class="gora"><h1 class="naglowek text-2xl font-medium">Obsługa klienta</h1>
      <div class="tabs-list" role="tablist" aria-label="Rodzaj spraw">${zakladki}</div>
      <p class="pobrano">${pob}<br>sprawdzamy co 15 min, 7:00–21:00</p></div>`;
  }

  function stronaObslugi() {
    if (s.brakUpr) {
      return `${glowaStrony()}<div class="pusto">${ik("lock", "icon-xl text-muted")}
        <p class="text-lg font-medium">Połączenie z Allegro nie obejmuje wiadomości. Połącz konto ponownie.</p>
        <p class="text-sm text-muted">Bez tego nie pobierzemy wiadomości, dyskusji ani reklamacji. Lista i wskaźnik wrócą po pierwszym pobraniu.</p>
        <a href="#" class="btn btn-important" data-co="link" data-l="Połącz konto Allegro" data-f="polacz">${ik("external-link")}Połącz konto ponownie</a></div>`;
    }
    const z = s.zakl;
    const l = lista(z);
    const w = otwarty(z);
    if (w) s.otwarty[z] = w.id; // otwarta sprawa nie zmienia się, gdy kolejka się przesunie
    const nicTodo = s.filtr[z] === "todo" && !s.szukaj && l.length === 0 && !s.otwarty[z];
    if (nicTodo) {
      return `${glowaStrony()}<div class="pusto">${ik("circle-check", "icon-xl")}
        <p class="text-lg font-medium">Wszystko odpisane. Nowe wiadomości sprawdzamy co 15 minut (7:00–21:00).</p>
        <button type="button" class="btn btn-link" data-co="filtr" data-v="wszystkie" data-f="pusto-wszystkie">Wszystkie z 30 dni</button></div>`;
    }
    return `${glowaStrony()}<div class="biurko">${kolejka(z, l, w)}${w ? sprawa(w) : `<div class="sprawa pusto"><p class="text-muted">Wybierz sprawę z listy.</p></div>`}</div>
      ${stanM === "generowanie" ? `<p class="mockup-note" style="margin-top:1rem">Makieta: propozycja przyjdzie po 6 s. Jeśli zaczniesz pisać, nie nadpisze tekstu, tylko pokaże „Wstaw propozycję”.</p>` : ""}`;
  }

  function kolejka(z, l, otw) {
    const filtry = filtryZakladki(z).map((f) => `<button type="button" class="toggle toggle-sm" data-co="filtr" data-v="${f}" data-f="filtr-${f}" data-state="${s.filtr[z] === f && !s.szukaj ? "on" : "off"}" aria-pressed="${s.filtr[z] === f && !s.szukaj}">${FILTRY[f][0]}${f === "todo" ? ` (${licznik(z)})` : ""}</button>`).join("");
    const sort = z === "reklamacje" ? `<label class="tylko-czytnik" for="sort">Kolejność</label><select class="select" id="sort" data-co="sort" data-f="sort">
      <option value="zlozenie" ${s.sort === "zlozenie" ? "selected" : ""}>Od daty złożenia (najnowsze)</option>
      <option value="termin" ${s.sort === "termin" ? "selected" : ""}>Od terminu decyzji (najbliższy)</option></select>` : "";
    const wiersze = l.map((w, i) => wiersz(w, i, otw)).join("");
    const q = s.szukaj.trim();
    const pusto = q ? `Nic nie pasuje do „${txt(q)}”. Szukamy w loginach i numerach zamówień z 30 dni.` : "Nic tu nie ma.";
    const info = q ? `Szukasz we wszystkich z 30 dni` : s.filtr[z] === "todo" ? (z === "reklamacje" ? "Od daty złożenia" : "Kolejka: od najdłużej czekającej") : "Od najnowszej";
    return `<aside class="kolejka" aria-label="Sprawy: ${ZAKL[z]}">
      <div class="toggle-group" role="group" aria-label="Filtr">${filtry}</div>
      <div class="row"><label class="tylko-czytnik" for="szukaj">Szukaj po loginie albo numerze zamówienia</label>
        <input class="input" id="szukaj" type="search" placeholder="Login albo nr zamówienia" data-co="szukaj" data-f="szukaj" value="${txt(s.szukaj)}"></div>
      ${sort}
      <p class="kolejka-info"><span>${info}</span><span>${l.length}</span></p>
      <ul class="lista-czysta sprawy">${wiersze || `<li class="pusto-lista">${pusto}</li>`}</ul></aside>`;
  }

  function wiersz(w, i, otw) {
    const z = zam(w), o = ofe(w);
    const meta = [z ? `zam. ${z.numer}` : "", o ? krotkaNazwa(o.nazwa) : ""].filter(Boolean).join(" · ");
    const znaki = [];
    if (s.wyslane.has(w.id) && w.stan === "do_odpowiedzi") znaki.push(znak("triangle-alert", "Wysłano, bez oznaczenia", "zle"));
    if (w.stan === "przypomnienie" && w.przypomnienie) znaki.push(znak("bell", `Przypomnienie ${w.przypomnienie.data <= F.DZIS ? "dziś" : tydz(w.przypomnienie.data)}`, w.przypomnienie.data <= F.DZIS ? "niebieska" : ""));
    if (["rozwiazane", "nie_wymaga", "zakonczone"].includes(w.stan)) znaki.push(znak("check", STAN[w.stan]));
    if (s.filtr[w.zakladka] !== "todo" && w.stan === "do_odpowiedzi" && !s.wyslane.has(w.id)) znaki.push(znak("clock", "Do odpowiedzi"));
    if (bez24h(w)) znaki.push(znak("clock", `Odpowiedź do ${kiedy(w.termin24h)}`, ileDni(w.termin24h) <= 0 ? "zle" : ""));
    znaki.push(terminRekl(w));
    znaki.push(znakProp(w));
    if (w.otwartyPrzez) znaki.push(znak("user", `${w.otwartyPrzez} ma otwarty`));
    const czas = w.zakladka === "reklamacje" ? `złożona ${dm(w.reklamacja.zlozono)}` : kiedy(w.ostatnia.kiedy);
    return `<li><button type="button" class="sprawa-w" data-co="otworz" data-id="${w.id}" data-f="w-${w.id}" aria-current="${otw?.id === w.id}">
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
    return `<article class="sprawa" aria-label="Sprawa ${txt(w.login)}">
      <div class="s-glowa"><div class="grow"><h2>${txt(w.login)} <span class="text-muted">· ${txt(w.temat)}</span></h2>
        <p class="meta">${meta}${z ? ` · zamówienie <a href="#" data-co="link" data-l="Zamówienie ${z.numer}">${z.numer}</a>` : ""}</p></div>
        <div class="s-akcje">${akcjeGlowy(w)}${s.pop?.id === w.id ? popPrzypomnij(w) : ""}</div></div>
      <div class="s-tresc"><div class="s-lewa">${paskiWatku(w)}${rozmowa(w)}${dol(w)}</div>
        <div class="s-prawa">${kontekst(w)}</div></div></article>`;
  }

  function akcjeGlowy(w) {
    if (w.stan === "zakonczone") return "";
    const prz = `<button type="button" class="btn btn-sm btn-outline" data-co="przypomnij" data-id="${w.id}" data-f="prz-${w.id}" aria-expanded="${s.pop?.id === w.id}">${ik("bell")}Przypomnij</button>`;
    if (w.zakladka === "wiadomosci") {
      return w.stan === "do_odpowiedzi" || w.stan === "przypomnienie"
        ? `<button type="button" class="btn btn-sm btn-outline" data-co="niewymaga" data-id="${w.id}" data-f="nw-${w.id}">${ik("check")}Nie wymaga odpowiedzi</button>${prz}` : prz;
    }
    const roz = w.stan !== "rozwiazane" ? `<button type="button" class="btn btn-sm btn-outline" data-co="rozwiazane" data-id="${w.id}" data-f="roz-${w.id}">${ik("check")}Rozwiązane</button>` : "";
    return `${roz}${prz}`;
  }

  function paskiWatku(w) {
    const p = [];
    if (w.otwartyPrzez) p.push(`<div class="pasek-info info">${ik("user")}<p><b>${w.otwartyPrzez} ma otwarty ten wątek.</b> Możesz odpowiadać, ale sprawdź, czy nie piszecie jednocześnie.</p></div>`);
    if (w.notatka) {
      const prz = w.stan === "przypomnienie" && w.przypomnienie ? `Przypomnienie ${w.przypomnienie.data <= F.DZIS ? "na dziś" : tydz(w.przypomnienie.data)}. ` : "";
      p.push(`<div class="notatka"><b>${prz}Notatka</b> <span class="text-muted">(${w.notatka.kto}, ${kiedy(w.notatka.kiedy)})</span>: ${txt(w.notatka.tekst)}</div>`);
    } else if (w.stan === "przypomnienie" && w.przypomnienie) {
      p.push(`<div class="notatka"><b>Przypomnienie ${tydz(w.przypomnienie.data)}</b>${w.przypomnienie.notatka ? `: ${txt(w.przypomnienie.notatka)}` : ""}</div>`);
    }
    if (bez24h(w)) {
      const dzis = ileDni(w.termin24h) <= 0;
      p.push(`<div class="pasek-info ${dzis ? "zly" : "info"}">${ik("clock", dzis ? "zle" : "")}<p><b>Pierwsza odpowiedź do ${kiedy(w.termin24h)}.</b> Potem może włączyć się Allegro.</p></div>`);
    }
    if (w.zakladka === "reklamacje" && w.stan === "rozwiazane" && pilna(w)) {
      p.push(`<div class="pasek-info zly">${ik("triangle-alert", "zle")}<div><p><b>Brak decyzji w Allegro, termin ${dm(w.reklamacja.termin)} (${zaIle(ileDni(w.reklamacja.termin))}).</b></p>
        <p>Sprawa jest oznaczona jako rozwiązana, ale bez decyzji Allegro uzna reklamację automatycznie.</p></div></div>`);
    }
    if (w.stan === "zakonczone") {
      const k = w.wiadomosci.findLast((m) => m.od === "allegro");
      p.push(`<div class="pasek-info info">${ik("lock")}<p><b>Zakończona w Allegro${k ? ` ${dm(k.kiedy)}` : ""}.</b> Nowej wiadomości nie da się już wysłać.</p></div>`);
    }
    return p.join("");
  }

  function dymek(m, nowy = false) {
    const kto = m.od === "kupujacy" ? "Kupujący" : m.od === "allegro" ? "Allegro" : m.kto ?? "My";
    const zal = m.zalaczniki?.length ? `<span class="zalaczniki">${m.zalaczniki.map((a) => `<a href="#" class="zalacznik" data-co="link" data-l="${txt(a.nazwa)}"><span class="miniatura">${a.typ === "pdf" ? ic("file-text") : ik("image")}</span>${txt(a.nazwa)} <span class="text-muted">${a.rozmiar}</span></a>`).join("")}</span>` : "";
    return `<div class="dymek ${m.od} ${nowy ? "nowy" : ""}"><span class="dymek-kto">${kto} · ${kiedy(m.kiedy)}${nowy ? " · nowa" : ""}</span>${txt(m.tekst)}${zal}</div>`;
  }
  function rozmowa(w) {
    const m = w.wiadomosci;
    const ile = s.rozwin.has(w.id) ? m.length : Math.min(m.length, 2);
    const ukryte = m.length - ile;
    return `<div class="rozmowa" aria-label="Rozmowa">${ukryte ? `<button type="button" class="wczesniej" data-co="rozwin" data-id="${w.id}" data-f="rozwin-${w.id}">${ik("chevron-down")}Pokaż wcześniejsze (${ukryte})</button>` : ""}
      ${m.slice(m.length - ile).map((x) => dymek(x, x.nowy)).join("")}</div>`;
  }

  // Dół lewej kolumny: odpowiedź, domknięcie albo decyzja w reklamacji.
  function dol(w) {
    const d = s.domk[w.id];
    if (w.zakladka === "reklamacje") return decyzja(w, Boolean(d)) + (d?.wybor ? domknij(w) : d?.gotowe ? gotowe(w, d.gotowe) : "");
    if (d?.gotowe) return gotowe(w, d.gotowe);
    if (d?.wybor) return domknij(w);
    if (w.stan === "zakonczone") return "";
    if (w.stan === "rozwiazane" || w.stan === "nie_wymaga") {
      const e = ed(w);
      if (!e.mimo) return `<div class="pasek-info ok">${ik("circle-check", "dobrze")}<p>${w.stan === "rozwiazane" ? "Odpowiedziane, sprawa rozwiązana." : "Oznaczone: nie wymaga odpowiedzi."}</p>
        <button type="button" class="btn btn-sm" data-co="mimo" data-id="${w.id}" data-f="mimo-${w.id}">${ik("pencil")}Napisz jeszcze raz</button></div>`;
    }
    return odpowiedz(w);
  }

  function odpowiedz(w, opcje = {}) {
    const e = ed(w), p = w.propozycja, st = stanProp(w);
    let glowa = "", tresc = "";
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
      const war = p.warianty.map((v) => `<label class="wariant"><input type="radio" name="wariant-${w.id}" value="${v.id}" data-co="wariant" data-id="${w.id}" data-f="war-${v.id}">
        <span><b class="font-medium">${v.id}: ${txt(v.nazwa)}</b></span><span class="pierwsze">${txt(v.tekst.split("\n\n")[1] ?? "")}</span></label>`).join("");
      return `<div class="odpowiedz"><p class="prop-glowa"><span class="ai">${ik("sparkles")}Propozycja AI</span><span>Szablon ${p.szablon}: ${txt(szablon(p.szablon).nazwa)}</span></p>
        <p class="skad czlowiek">${ik("list-checks")}<span><b>Wybierz wariant:</b> ${txt(p.uzasadnienie.replace(/\. Wybierz wariant$/, ""))}.</span></p>
        <fieldset class="warianty" style="border:0;margin:0;padding:0"><legend class="tylko-czytnik">Wariant odpowiedzi</legend>${war}</fieldset>
        <div class="row"><button type="button" class="btn btn-sm btn-ghost" data-co="reczny" data-id="${w.id}" data-f="reczny">${ik("pencil")}Napisz bez AI</button></div></div>`;
    }
    if (st === "gotowa" || st === "bez_szablonu" || st === "po_pytaniach") {
      const wid = p.stan === "wybor" ? e.wariant : p.wariant;
      const war = p.szablon ? szablon(p.szablon).warianty.find((v) => v.id === wid) : null;
      const skad = p.stan === "wybor" ? `<p class="skad czlowiek">${ik("user")}<span><b>Wybrany przez Ciebie: ${wid}.</b> <button type="button" class="btn-link text-sm" data-co="zmienwariant" data-id="${w.id}" data-f="zmienwar">Zmień wariant</button></span></p>`
        : st === "po_pytaniach" ? `<p class="skad">${ic("circle-help")}<span><b>Z Twoich odpowiedzi.</b> <button type="button" class="btn-link text-sm" data-co="zmienodp" data-id="${w.id}" data-f="zmienodp">Zmień odpowiedzi</button></span></p>`
        : `<p class="skad">${ik(st === "bez_szablonu" ? "info" : "check")}<span>${txt(p.uzasadnienie)}</span></p>`;
      glowa = `<p class="prop-glowa"><span class="ai">${ik("sparkles")}Propozycja AI</span>
        ${p.szablon ? `<span>Szablon ${p.szablon}: ${txt(szablon(p.szablon).nazwa)}</span><span class="sep">›</span><span>Wariant ${wid}${war ? `: ${txt(war.nazwa)}` : ""}</span>` : `<span class="badge badge-outline">Bez szablonu</span>`}</p>${skad}
        ${st === "po_pytaniach" ? `<div class="odp-zwiniete"><dl>${p.pytania.map((q, i) => `<dt>${txt(q.pytanie)}</dt><dd>${txt(e.pytOdp[i])}</dd>`).join("")}</dl></div>` : ""}`;
    } else if (st === "generowanie") {
      glowa = `<p class="generuje" role="status">${ik("loader-circle", "spin")}AI przygotowuje odpowiedź. Możesz w tym czasie pisać sam.</p>`;
    } else if (st === "blad") {
      glowa = `<div class="pasek-info zly" role="alert">${ik("circle-alert", "zle")}<div><p><b>Nie udało się przygotować odpowiedzi.</b></p><p>${txt(p.powod ?? "")} Napisz ręcznie albo spróbuj ponownie.</p></div>
        <button type="button" class="btn btn-sm" data-co="generuj" data-id="${w.id}" data-f="gen">${ik("refresh-cw")}Spróbuj ponownie</button></div>`;
    } else if (st === "limit") {
      glowa = `<div class="pasek-info zly" role="alert">${ik("circle-alert", "zle")}<div><p><b>Limit AI wyczerpany.</b></p><p>Propozycje wrócą po odnowieniu limitu. Ręczne pisanie działa normalnie.</p></div></div>`;
    } else if (e.koniec) {
      glowa = `<p class="prop-glowa"><span class="ai">${ik("send")}Prośba o zakończenie dyskusji</span></p>
        <p class="skad">${ik("info")}<span>Kupujący dostanie prośbę o zakończenie (typ <span class="mono">END_REQUEST</span>). Treść możesz zmienić. <button type="button" class="btn-link text-sm" data-co="anulujkoniec" data-id="${w.id}" data-f="anulujkoniec">Zwykła odpowiedź</button></span></p>`;
    } else if (w.propozycja && e.reczny && w.zakladka !== "reklamacje") {
      glowa = `<p class="prop-glowa"><span>Piszesz bez propozycji AI.</span> <button type="button" class="btn-link text-sm" data-co="wrocprop" data-id="${w.id}" data-f="wrocprop">Wróć do propozycji</button></p>`;
    }
    if (w.wiadomosci.some((m) => m.nowy) && p && st !== "reczny") {
      glowa += `<div class="pasek-info info">${ik("info")}<p>Propozycja powstała przed nową wiadomością kupującego.</p><button type="button" class="btn btn-sm" data-co="generuj" data-id="${w.id}" data-f="gen2">${ik("refresh-cw")}Wygeneruj ponownie</button></div>`;
    }
    if (e.wstaw) glowa += `<div class="pasek-info info">${ik("sparkles", "niebieska")}<p>Propozycja AI jest gotowa. Wstawienie zastąpi Twój tekst.</p><button type="button" class="btn btn-sm" data-co="wstaw" data-id="${w.id}" data-f="wstaw">Wstaw propozycję</button></div>`;

    const maAI = w.propozycja && !e.koniec && w.zakladka !== "reklamacje" && ["gotowa", "bez_szablonu", "po_pytaniach"].includes(st);
    const popr = e.prompt !== null ? `<div class="popraw"><label class="tylko-czytnik" for="prompt">Co poprawić</label><input class="input" id="prompt" data-co="prompt" data-f="prompt" placeholder="Co poprawić? np. krócej, bez drugiego akapitu" value="${txt(e.prompt)}">
      <button type="button" class="btn btn-sm btn-important" data-co="popraw" data-id="${w.id}" data-f="popraw-ok">Popraw</button><button type="button" class="btn btn-sm btn-ghost" data-co="popraw-anuluj" data-id="${w.id}" data-f="popraw-x">Anuluj</button></div>` : "";
    const wys = e.wysylka;
    const nowa = wys === "nowa" ? `<div class="pasek-info zly" role="alert">${ik("triangle-alert", "zle")}<div><p><b>Od otwarcia wątku pojawiła się nowa wiadomość:</b></p><p>„${txt(NOWA_W_MIEDZYCZASIE.tekst)}” <span class="text-muted">(${kiedy(NOWA_W_MIEDZYCZASIE.kiedy)})</span></p>
      <div class="row" style="margin-top:0.5rem"><button type="button" class="btn btn-sm" data-co="wroc" data-id="${w.id}" data-f="wroc">${ik("undo-2")}Wróć</button><button type="button" class="btn btn-sm btn-destructive" data-co="wyslijmimo" data-id="${w.id}" data-f="wyslijmimo">${ik("send")}Wyślij mimo to</button></div></div></div>` : "";
    const blad = wys === "blad" ? `<div class="pasek-info zly" role="alert">${ik("circle-alert", "zle")}<div><p><b>Nie udało się wysłać.</b> Allegro nie odpowiedziało. Tekst i załączniki zostały.</p><p class="text-muted">Przed ponowieniem sprawdzimy, czy wiadomość jednak nie doszła.</p></div>
      <button type="button" class="btn btn-sm" data-co="wyslij" data-id="${w.id}" data-f="ponow">${ik("refresh-cw")}Spróbuj ponownie</button></div>` : "";
    const pliki = e.pliki.length ? `<div class="zalaczniki">${e.pliki.map((f, i) => `<span class="zalacznik"><span class="miniatura">${ic("file-text")}</span>${txt(f.nazwa)} <span class="text-muted">${f.rozmiar}</span><button type="button" data-co="usunplik" data-id="${w.id}" data-i="${i}" aria-label="Usuń ${txt(f.nazwa)}">${ik("x", "icon-sm")}</button></span>`).join("")}</div>` : "";
    const zablok = wys === "wysylanie" || wys === "nowa";
    const etykieta = e.koniec ? "Wyślij prośbę o zakończenie" : "Wyślij";
    const koniecBtn = w.zrodlo === "issues" && w.zakladka === "dyskusje" && !e.koniec ? `<button type="button" class="btn btn-sm btn-ghost" data-co="koniec" data-id="${w.id}" data-f="koniec">${ik("circle-stop")}Poproś o zakończenie</button>` : "";
    return `<div class="odpowiedz">${glowa}
      <label class="label tylko-czytnik" for="tekst-${w.id}">Odpowiedź do ${txt(w.login)}</label>
      <textarea class="textarea" id="tekst-${w.id}" data-co="tekst" data-id="${w.id}" data-f="tekst" maxlength="2000" ${zablok || e.gen ? "readonly" : ""} ${e.bladPola ? 'aria-invalid="true" aria-describedby="tekst-blad"' : ""} placeholder="${st === "generowanie" ? "Możesz pisać, propozycja nie nadpisze tekstu" : "Napisz odpowiedź"}">${txt(e.tekst)}</textarea>
      ${e.bladPola ? `<p class="field-error" id="tekst-blad" role="alert">${e.bladPola}</p>` : ""}
      ${pliki}${popr}${nowa}${blad}
      <div class="pod-polem">
        ${maAI && e.prompt === null ? `<button type="button" class="btn btn-sm btn-ghost" data-co="generuj" data-id="${w.id}" data-f="gen" ${zablok ? "disabled" : ""}>${ik("refresh-cw")}Wygeneruj ponownie</button>
          <button type="button" class="btn btn-sm btn-ghost" data-co="prompt-otworz" data-id="${w.id}" data-f="prompt-otworz" ${zablok ? "disabled" : ""}>${ik("wand-sparkles")}Popraw promptem</button>` : ""}
        ${koniecBtn}
        <button type="button" class="btn btn-sm btn-ghost" data-co="plik" data-id="${w.id}" data-f="plik">${ic("paperclip")}Dodaj plik</button>
        <span class="grow"></span><span class="znaki-licz" data-licz="${w.id}">${e.tekst.length} / 2000</span>
        <button type="button" class="btn btn-important" data-co="wyslij" data-id="${w.id}" data-f="wyslij" ${zablok || e.gen ? "disabled" : ""}>${wys === "wysylanie" ? `${ik("loader-circle", "spin")}Wysyłanie…` : `${ik("send")}${etykieta}`}</button></div></div>`;
  }

  function nastepnaHtml(w) {
    const nast = todo(w.zakladka).find((x) => x.id !== w.id);
    if (nast) return `<button type="button" class="btn btn-important" data-co="otworz" data-id="${nast.id}" data-f="nastepna">Następna: ${txt(nast.login)} · ${txt(nast.temat)}${ik("arrow-right")}</button>`;
    const inne = Object.keys(ZAKL).filter((z) => z !== w.zakladka && licznik(z)).map((z) => `<button type="button" class="btn btn-sm" data-co="zakladka" data-z="${z}" data-f="idz-${z}">${ZAKL[z]} (${licznik(z)})</button>`).join("");
    return `<span class="text-sm">To była ostatnia sprawa w ${ZAKL_MIEJSC[w.zakladka]}.</span>${inne}`;
  }
  function gotowe(w, tekst) {
    const prz = w.zakladka === "wiadomosci" && w.stan === "rozwiazane" ? `<button type="button" class="btn btn-sm btn-ghost" data-co="przypomnij" data-id="${w.id}" data-f="prz2">${ik("bell")}Przypomnij mimo to</button>` : "";
    return `<div class="gotowe" role="status">${ik("circle-check", "dobrze icon-lg")}<p>${tekst}</p>${prz}${nastepnaHtml(w)}</div>`;
  }

  // Przypomnienie: notatka i trzy terminy, każdy jednym kliknięciem.
  function terminy(w, pref) {
    const d = (pref === "dk" ? s.domk[w.id] : s.pop) ?? {};
    return `<div class="field"><label class="label" for="${pref}-notatka">Notatka do wątku <span class="text-muted font-medium">(opcjonalnie, widać ją w wątku i na liście)</span></label>
      <textarea class="textarea" id="${pref}-notatka" data-co="notatka" data-id="${w.id}" data-p="${pref}" data-f="${pref}-notatka" maxlength="500" placeholder="np. czekamy na odpowiedź DPD">${txt(d.notatka ?? w.notatka?.tekst ?? "")}</textarea></div>
      <div class="row">${pref === "dk" ? `<button type="button" class="btn btn-sm btn-important" data-co="domknij-roz" data-id="${w.id}" data-f="dk-roz">${ik("check")}Rozwiązane</button><span class="text-sm text-muted">albo przypomnij:</span>` : ""}
        <button type="button" class="btn btn-sm" data-co="ustaw" data-id="${w.id}" data-p="${pref}" data-d="${JUTRO}" data-f="${pref}-jutro">${ik("bell")}Jutro, ${tydz(JUTRO)}</button>
        <button type="button" class="btn btn-sm" data-co="ustaw" data-id="${w.id}" data-p="${pref}" data-d="${ZA_DWA}" data-f="${pref}-dwa">Za 2 dni robocze, ${tydz(ZA_DWA)}</button>
        ${d.data ? `<span class="data-wybor"><label class="tylko-czytnik" for="${pref}-data">Data przypomnienia</label><input class="input" type="date" id="${pref}-data" min="${JUTRO}" value="${d.dataV ?? ""}" data-co="datav" data-id="${w.id}" data-p="${pref}" data-f="${pref}-data">
          <button type="button" class="btn btn-sm" data-co="ustaw-date" data-id="${w.id}" data-p="${pref}" data-f="${pref}-data-ok">Przypomnij</button></span>${d.bladDaty ? `<span class="field-error" role="alert">Wybierz datę.</span>` : ""}`
          : `<button type="button" class="btn btn-sm btn-ghost" data-co="inna-data" data-id="${w.id}" data-p="${pref}" data-f="${pref}-inna">${ic("calendar")}Inna data</button>`}</div>`;
  }
  function domknij(w) {
    const d = s.domk[w.id];
    return `<div class="domknij" role="group" aria-labelledby="dk-tytul"><h3 id="dk-tytul">${ik("circle-check", "dobrze")} ${d.tytul ?? `Wysłano o ${godz(WYSLANO)}.`} Co dalej z tą sprawą?</h3>
      <p class="text-sm text-muted">Bez wyboru sprawa zostaje „Do odpowiedzi” i wróci w kolejce.</p>${terminy(w, "dk")}</div>`;
  }
  function popPrzypomnij(w) {
    return `<div class="popover" role="dialog" aria-label="Przypomnij" style="position:absolute;right:0;top:2.5rem;width:30rem;display:flex;flex-direction:column;gap:0.75rem">
      <p class="font-medium">Przypomnij o tej sprawie</p><p class="text-sm text-muted">Wróci na listę „Do zrobienia” o 7:00 w wybranym dniu.</p>${terminy(w, "pp")}</div>`;
  }

  // ---------- Reklamacja: decyzja i oś czasu ----------

  function os(w) {
    const r = w.reklamacja;
    const pr = (iso) => Math.max(0, Math.min(100, (F.dni(r.zlozono, iso.slice(0, 10)) / 14) * 100));
    const dzis = pr(F.DZIS);
    const kon = r.decyzja || w.stan === "zakonczone";
    return `<div class="os ${pilna(w) ? "pilna" : ""}" role="img" aria-label="Złożona ${dm(r.zlozono)}, dziś ${dm(F.DZIS)}, termin decyzji ${dm(r.termin)}">
      <div class="os-tor"><span style="width:${kon ? 100 : dzis}%"></span></div>
      <span class="os-pkt lewy" style="left:0%"><b>Złożona</b><span>${dm(r.zlozono)}</span></span>
      ${!kon && dzis > 8 ? `<span class="os-pkt dzis" style="left:${dzis}%">${dzis < 80 ? `<b>Dziś</b><span>${dm(F.DZIS)}</span>` : "<b>&nbsp;</b>"}</span>` : ""}

      <span class="os-pkt prawy termin" style="left:100%"><b>Termin ${pilna(w) ? `(${zaIle(ileDni(r.termin))})` : ""}</b><span>${dm(r.termin)}</span></span></div>`;
  }
  const domyslne = (w) => {
    const p = w.propozycja;
    const r = w.reklamacja;
    const d = p?.szablon === "D";
    return { rozw: r.oczekiwanie === "Wymiana" ? "wymiana" : "zwrot", odsyl: d, sposob: r.darmowyZwrot ? "RETURN_ALLEGRO_FREE_RETURN" : "RETURN_REQUIRED_CUSTOM", kiedy: "po", szablon: d ? "D" : "C" };
  };
  const ROZW = { zwrot: "Zwrot wpłaty", wymiana: "Wymiana", czesciowy: "Częściowy zwrot" };
  const male = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  const sposobNazwa = (k) => F.ODESLANIE.find((o) => o.kod === k).etykieta;

  function decyzja(w, domkniete = false) {
    const r = w.reklamacja, e = ed(w);
    const poz = zam(w).pozycje[0];
    const fakty = `<dl class="fakty"><dt>Kupujący oczekuje</dt><dd>${txt(r.oczekiwanie)}</dd><dt>Podstawa</dt><dd>${txt(r.podstawa)}</dd>
      <dt>Termin decyzji</dt><dd class="${pilna(w) ? "zle font-medium" : ""}">${tydz(r.termin)}${r.decyzja ? "" : `, ${zaIle(ileDni(r.termin))}`}. Bez decyzji Allegro uzna reklamację.</dd>
      ${r.odeslanie || r.decyzja ? `<dt>Wysłane</dt><dd>${[r.odeslanie && `${r.odeslanie.sposob === "Nie prosimy o odesłanie" ? "„Nie prosimy o odesłanie”" : `prośba o odesłanie (${txt(male(r.odeslanie.sposob))})`} ${dm(r.odeslanie.kiedy)}`, r.decyzja && `decyzja ${dm(r.decyzja.kiedy)}`].filter(Boolean).join(", ")}</dd>` : ""}
      <dt>Darmowy zwrot Allegro</dt><dd>${r.darmowyZwrot ? "dostępny (Allegro Smart!)" : "niedostępny (bez Allegro Smart!)"}</dd></dl>`;
    let srodek;
    if (r.czesciowa) {
      srodek = `<div class="pasek-info zly" role="alert">${ik("triangle-alert", "zle")}<div><p><b>Uznanie przeszło tylko w połowie.</b></p>
        <p>${ik("check", "dobrze icon-sm")} Prośba o odesłanie („${txt(r.odeslanie.sposob)}”) wysłana ${kiedy(r.odeslanie.kiedy)}.</p>
        <p>${ik("x", "zle icon-sm")} Decyzja (uznanie, wymiana) nie przeszła: Allegro zwróciło błąd.</p></div></div>
        <div class="row"><button type="button" class="btn btn-important" data-co="dokoncz" data-id="${w.id}" data-f="dokoncz" ${e.wysylka ? "disabled" : ""}>${e.wysylka ? `${ik("loader-circle", "spin")}Wysyłanie…` : `${ik("send")}Dokończ: wyślij decyzję`}</button>
        <span class="text-sm text-muted">Przed wysłaniem sprawdzimy, czy decyzja jednak nie doszła.</span></div>`;
    } else if (r.decyzja) {
      const kw = r.decyzja.kwota ?? poz.cena;
      const pieniadze = r.decyzja.rozwiazanie !== "Wymiana";
      let zwrot = "";
      if (pieniadze && w.zwrotWplaty?.mozliwy === false) {
        zwrot = `<div class="pasek-info info">${ik("info")}<div><p><b>${txt(w.zwrotWplaty.powod)}</b></p><p class="text-muted">Panel robi jeden zwrot na zamówienie. Kwota do zwrotu: ${w.zwrotWplaty.kwota}.</p></div>
          <a href="#" class="btn btn-sm" data-co="link" data-l="Sales Center: zwrot wpłaty" data-f="sc">Zwrot w Sales Center${ik("external-link")}<span class="tylko-czytnik"> (nowa karta)</span></a></div>`;
      } else if (pieniadze && w.stan === "zakonczone") {
        zwrot = "";
      } else if (pieniadze && w.zwrocono) {
        zwrot = `<div class="pasek-info ok">${ik("circle-check", "dobrze")}<p>Zwrot wpłaty ${kw} zlecony ${kiedy(w.zwrocono)}.</p></div>`;
      } else if (pieniadze) {
        zwrot = `<div class="row"><button type="button" class="btn btn-important" data-co="zwroc" data-id="${w.id}" data-f="zwroc">${ik("undo-2")}Zwróć wpłatę ${kw}</button>
          <span class="text-sm text-muted">Uznanie nie przelewa pieniędzy. Zwrot to osobny krok.</span></div>`;
      }
      srodek = `<div class="pasek-info ok">${ik("circle-check", "dobrze")}<p><b>Uznana ${kiedy(r.decyzja.kiedy)}:</b> ${txt(r.decyzja.rozwiazanie)}${r.decyzja.kwota ? ` ${r.decyzja.kwota}` : ""}. ${r.odeslanie ? txt(r.odeslanie.sposob) + "." : ""}</p></div>${zwrot}`;
    } else if (r.odeslanie) {
      srodek = `<div class="pasek-info info">${ik("package")}<div><p><b>Prośba o odesłanie wysłana ${kiedy(r.odeslanie.kiedy)}:</b> ${txt(r.odeslanie.sposob)}.</p>
        <p>Decyzja po otrzymaniu butów. ${w.przypomnienie ? `Przypomnienie: ${tydz(w.przypomnienie.data)}, 7:00.` : ""}</p></div>
        <button type="button" class="btn btn-sm btn-important" data-co="uznaj" data-id="${w.id}" data-f="uznaj">Uznaj teraz</button></div>`;
    } else {
      const o = domyslne(w);
      const kw = poz.cena;
      const opis = `${ROZW[o.rozw]}${o.rozw === "zwrot" ? ` ${kw}` : ""}, ${o.odsyl ? `odesłanie: ${male(sposobNazwa(o.sposob))}, decyzja po otrzymaniu` : "bez odesłania"}`;
      srodek = `<div class="propozycja-rekl">${ik("sparkles", "niebieska")}<div><p><b>Propozycja: ${opis}.</b></p>
        <p class="text-sm text-muted">Szablon ${o.szablon}${o.szablon === "D" ? `: ${txt(w.propozycja.uzasadnienie.replace(/^szablon D: /, ""))}` : ": wada towaru, uznanie. Wybory zmienisz w oknie."}</p></div>
        <button type="button" class="btn btn-important" data-co="uznaj" data-id="${w.id}" data-f="uznaj">Uznaj reklamację</button></div>
        <p class="text-xs text-muted">Odrzucić reklamację można tylko w Allegro.</p>`;
    }
    const bez = e.bezDecyzji ? odpowiedz(w) : `<button type="button" class="btn btn-sm btn-ghost" style="align-self:flex-start" data-co="bezdecyzji" data-id="${w.id}" data-f="bezdec">${ik("pencil")}Odpowiedz bez decyzji</button>`;
    return `<div class="decyzja" aria-label="Decyzja w reklamacji">${os(w)}${fakty}${srodek}</div>${r.czesciowa || r.decyzja || domkniete || w.stan === "zakonczone" ? "" : bez}`;
  }

  // ---------- Prawa kolumna ----------

  function kontrolaWiersze(w) {
    const e = ed(w), p = w.propozycja, st = stanProp(w);
    const wybor = st === "wybor";
    const zWart = p?.wartosci && ["gotowa", "bez_szablonu", "po_pytaniach", "wybor"].includes(st);
    const rows = !zWart ? [] : Object.entries(p.wartosci).filter(([k]) => POLE[k]).map(([k, v]) => {
      const uzyte = wybor || e.oryg.includes(v);
      const jest = e.tekst.includes(v);
      const stan = wybor ? `<span class="k-stan text-muted">do wyboru wariantu</span>` : !uzyte ? `<span class="k-stan text-muted">nie w tym wariancie</span>`
        : jest ? `<span class="k-stan dobrze">${ik("check", "icon-sm")}w tekście</span>` : `<span class="k-stan zle">${ik("triangle-alert", "icon-sm")}brak w tekście</span>`;
      return `<li class="k-wiersz ${!wybor && uzyte && !jest ? "brak" : ""} ${!wybor && !uzyte ? "nieuzyte" : ""}"><span><span class="k-nazwa">${POLE[k]}</span><br><span class="k-wart">${txt(v)}</span></span>${stan}
        <span class="k-zrodlo">${txt(ZRODLA[w.id]?.[k] ?? "dane z aplikacji")}</span></li>`;
    });
    if (!wybor && e.tekst) {
      const f = forma(w), u = uzytaForma(e.tekst), ok = f.wolno.includes(u);
      rows.push(`<li class="k-wiersz ${ok ? "" : "brak"}"><span><span class="k-nazwa">Zwracanie się</span><br><span class="k-wart">${u}</span></span>
        <span class="k-stan ${ok ? "dobrze" : "zle"}">${ik(ok ? "check" : "triangle-alert", "icon-sm")}${ok ? "zgodne" : "niezgodne"}</span><span class="k-zrodlo">${txt(f.skad)}</span></li>`);
    }
    return rows.join("");
  }
  function kontekst(w) {
    const e = ed(w), o = ofe(w), z = zam(w), p = w.propozycja;
    const czesci = [];
    const pole = (w.zakladka !== "reklamacje" || e.bezDecyzji) && !e.koniec && !s.domk[w.id] && w.stan !== "zakonczone" && (["do_odpowiedzi", "przypomnienie"].includes(w.stan) || e.mimo);
    const k = pole ? kontrolaWiersze(w) : "";
    if (k) czesci.push(`<section aria-labelledby="ks"><h3 id="ks">Do sprawdzenia</h3><ul class="lista-czysta kontrola" data-kontrola="${w.id}">${k}</ul></section>`);
    if (o) {
      const zazn = [p?.wartosci?.rozmiar, p?.wartosci?.rozmiar_docelowy, ...(z?.pozycje ?? []).map((x) => x.rozmiar)].filter(Boolean);
      czesci.push(`<section aria-labelledby="ko"><h3 id="ko">Oferta</h3><div class="foto-oferta"><span class="foto">${F.foto(o.kolor)}</span>
        <div><a href="#" data-co="link" data-l="Oferta ${txt(o.nazwa)}">${txt(o.nazwa)}</a><p class="text-muted">${o.cena}</p></div></div>
        <ul class="lista-czysta rozmiary" aria-label="Rozmiary i stany">${Object.entries(o.rozmiary).map(([r, n]) => `<li class="${n ? "" : "zero"} ${zazn.includes(r) ? "ten" : ""}"><b>${r}</b>${n} szt.</li>`).join("")}</ul></section>`);
    }
    if (z) {
      const kw = p?.wartosci?.kwota_zwrotu;
      czesci.push(`<section aria-labelledby="kz"><h3 id="kz">Zamówienie ${z.numer} · ${dm(z.data)}</h3>
        <ul class="lista-czysta ctx-lista">${z.pozycje.map((x) => `<li>${txt(krotkaNazwa(x.nazwa))}, <b class="font-medium">${x.rozmiar}</b> · ${x.cena}<br><span class="text-muted">${txt(x.status)}</span></li>`).join("")}
        <li>${ik("package", "icon-sm")} ${z.wysylka ? `${txt(z.wysylka.przewoznik)}: ${txt(z.wysylka.status)}${z.wysylka.kiedy ? ` ${dm(z.wysylka.kiedy)}` : ""}<br><span class="mono text-xs">${z.wysylka.numer}</span>` : "bez wysyłki"}</li></ul>
        <p class="font-medium" style="margin-top:0.5rem">Zwroty wpłat w Allegro</p>
        ${z.zwroty.length ? `<ul class="lista-czysta ctx-lista">${z.zwroty.map((x) => `<li class="${kw && x.kwota === kw ? "ten" : ""}"><b class="font-medium">${x.kwota}</b> · ${dm(x.data)} · ${x.numer}<br><span class="text-muted">${txt(x.czego)}</span></li>`).join("")}</ul>` : `<p class="text-muted">brak zwrotów</p>`}
        ${w.zwrotWplaty?.mozliwy === false ? "" : ""}</section>`);
    } else if (w.zakladka === "wiadomosci") {
      czesci.push(`<section><h3>Zamówienie</h3><p class="text-muted">Brak: kupujący pyta przed zakupem.</p></section>`);
    }
    return czesci.join("");
  }

  // ---------- Okna ----------

  function oknoUznaj() {
    const o = s.okno, w = watek(o.id), r = w.reklamacja, poz = zam(w).pozycje[0];
    const kw = o.rozw === "czesciowy" ? (zl(o.kwotaCz) ? naZl(zl(o.kwotaCz)) : "…") : poz.cena;
    const termin = dniRobocze(r.termin, -2);
    const roz = Object.entries(ROZW).map(([k, n]) => `<label class="opcja"><input type="radio" name="rozw" value="${k}" data-co="o-rozw" data-f="rozw-${k}" ${o.rozw === k ? "checked" : ""}><span>${n}${k === "zwrot" ? ` ${poz.cena}` : ""}</span></label>`).join("");
    const kwotaPole = o.rozw === "czesciowy" ? `<div class="kwota"><label class="label" for="kwota-cz">Kwota</label><input class="input" id="kwota-cz" inputmode="decimal" placeholder="np. 50,00" data-co="o-kwota" data-f="kwota-cz" value="${txt(o.kwotaCz)}" ${o.bledy.kwota ? 'aria-invalid="true" aria-describedby="kwota-blad"' : 'aria-describedby="kwota-opis"'}><span class="text-sm text-muted">zł</span></div>
      <p class="${o.bledy.kwota ? "field-error" : "field-description"}" id="${o.bledy.kwota ? "kwota-blad" : "kwota-opis"}" style="margin-left:1.5rem" ${o.bledy.kwota ? 'role="alert"' : ""}>${o.bledy.kwota ?? `Najwyżej wartość pozycji: ${poz.cena}.`}</p>` : "";
    const sposoby = F.ODESLANIE.filter((x) => x.kod !== "RETURN_NOT_REQUIRED").map((x) => {
      const wyl = x.kod === "RETURN_ALLEGRO_FREE_RETURN" && !r.darmowyZwrot;
      return `<label class="opcja ${wyl ? "wylaczona" : ""}"><input type="radio" name="sposob" value="${x.kod}" data-co="o-sposob" data-f="sp-${x.kod}" ${o.sposob === x.kod ? "checked" : ""} ${wyl ? "disabled" : ""}><span>${x.etykieta}${x.kod === "RETURN_ALLEGRO_FREE_RETURN" && !wyl ? " (domyślnie)" : ""}</span>
        <span class="opis">${wyl ? x.niedostepnyPowod : x.opis}</span></label>`;
    }).join("");
    const plik = o.sposob === "RETURN_REQUIRED_SELLER_LABEL" ? `<div class="row" style="margin-left:1.5rem">${o.plik ? `<span class="zalacznik"><span class="miniatura">${ic("file-text")}</span>${o.plik} <span class="text-muted">48 kB</span></span>` : `<button type="button" class="btn btn-sm" data-co="o-plik" data-f="o-plik">${ic("paperclip")}Dołącz etykietę (PDF, do 2 MB)</button>`}</div>
      ${o.bledy.plik ? `<p class="field-error" role="alert" style="margin-left:1.5rem">${o.bledy.plik}</p>` : ""}` : "";
    const odsyl = `<label class="opcja"><input type="radio" name="odsyl" value="nie" data-co="o-odsyl" data-f="ods-nie" ${!o.odsyl ? "checked" : ""}><span>Nie prosimy o odesłanie${o.szablon === "C" ? " (domyślnie)" : ""}</span><span class="opis">Buty zostają u kupującego.</span></label>
      <label class="opcja"><input type="radio" name="odsyl" value="tak" data-co="o-odsyl" data-f="ods-tak" ${o.odsyl ? "checked" : ""}><span>Prosimy o odesłanie</span></label>
      ${o.odsyl ? `<div class="podopcje" role="group" aria-label="Sposób odesłania">${sposoby}${plik}</div>` : ""}`;
    const kiedyD = o.odsyl ? `<fieldset><legend>3. Kiedy decyzja</legend>
      <label class="opcja"><input type="radio" name="kiedy" value="po" data-co="o-kiedy" data-f="k-po" ${o.kiedy === "po" ? "checked" : ""}><span>Po otrzymaniu butów (domyślnie)</span><span class="opis">Teraz idzie tylko prośba o odesłanie. Przypomnienie: ${tydz(termin)}, 2 dni robocze przed terminem ${dm(r.termin)}.</span></label>
      <label class="opcja"><input type="radio" name="kiedy" value="od_razu" data-co="o-kiedy" data-f="k-teraz" ${o.kiedy === "od_razu" ? "checked" : ""}><span>Uznaj od razu</span><span class="opis">Prośba o odesłanie i decyzja idą teraz.</span></label></fieldset>` : "";
    const kroki = [];
    const wiad = `z wiadomością obok`;
    if (o.tylkoDecyzja) kroki.push(`<li><b>Decyzja:</b> uznanie, ${male(ROZW[o.rozw])}${o.rozw !== "wymiana" ? ` ${kw}` : ""}, ${wiad}.</li>`);
    else if (!o.odsyl) kroki.push(`<li><b>„Nie prosimy o odesłanie”</b> ${wiad}.</li>`, `<li><b>Decyzja:</b> uznanie, ${male(ROZW[o.rozw])}${o.rozw !== "wymiana" ? ` ${kw}` : ""}.</li>`);
    else {
      kroki.push(`<li><b>Prośba o odesłanie:</b> ${male(sposobNazwa(o.sposob))}, ${wiad}.</li>`);
      kroki.push(o.kiedy === "po" ? `<li class="text-muted">Decyzja: nie teraz. Przypomnienie ${tydz(termin)}, 7:00.</li>` : `<li><b>Decyzja:</b> uznanie, ${male(ROZW[o.rozw])}${o.rozw !== "wymiana" ? ` ${kw}` : ""}.</li>`);
    }
    const przycisk = o.odsyl && o.kiedy === "po" && !o.tylkoDecyzja ? "Wyślij prośbę o odesłanie" : "Uznaj reklamację";
    const ostrzezenieKw = o.rozw !== "wymiana" && kw !== "…" && !o.tekst.includes(kw) ? `<p class="field-error" role="status">${ik("triangle-alert", "icon-sm")} W tekście nie ma kwoty ${kw}.</p>` : "";
    return `<div class="dialog-overlay" data-co="tlo-okna"><div class="dialog szeroki" role="dialog" aria-modal="true" aria-labelledby="ok-tytul">
      <div class="dialog-header"><h2 class="dialog-title" id="ok-tytul">${o.tylkoDecyzja ? "Uznaj reklamację: decyzja" : "Uznaj reklamację"} · ${txt(w.login)}, ${txt(w.temat)}</h2>
        <p class="dialog-description">Kupujący oczekuje: ${txt(r.oczekiwanie)}. Termin decyzji ${tydz(r.termin)}${pilna(w) ? `, <span class="zle font-medium">${zaIle(ileDni(r.termin))}</span>` : ""}. Szablon ${o.szablon}${o.szablon === "D" ? " (wada do 30 dni, buty nieużywane)" : " (wada towaru, uznanie)"}.</p></div>
      <div class="uznaj"><div>
        <fieldset><legend>1. Rozwiązanie</legend>${roz}${kwotaPole}</fieldset>
        ${o.tylkoDecyzja ? `<p class="text-sm text-muted" style="margin-top:1rem">Odesłanie już wysłane: ${txt(r.odeslanie.sposob)}, ${kiedy(r.odeslanie.kiedy)}.</p>` : `<fieldset><legend>2. Odesłanie butów</legend>${odsyl}</fieldset>${kiedyD}`}
      </div><div>
        <div class="field"><div class="row between"><label class="label" for="ok-tekst">Wiadomość do kupującego</label>
          ${o.edytowany ? `<button type="button" class="btn btn-sm btn-ghost" data-co="o-wstaw" data-f="o-wstaw">${ik("refresh-cw")}Wstaw tekst dla obecnych wyborów</button>` : `<span class="text-xs text-muted">z szablonu, zmienia się z wyborami</span>`}</div>
          <textarea class="textarea" id="ok-tekst" data-co="o-tekst" data-f="ok-tekst" maxlength="2000" ${o.bledy.tekst ? 'aria-invalid="true"' : ""}>${txt(o.tekst)}</textarea>
          ${o.bledy.tekst ? `<p class="field-error" role="alert">${o.bledy.tekst}</p>` : ""}${ostrzezenieKw}</div>
        <div class="pojdzie"><b>Do Allegro pójdzie po kliknięciu:</b><ol>${kroki.join("")}</ol>
          ${o.rozw !== "wymiana" ? `<p class="text-muted" style="margin-top:0.25rem">Pieniądze nie wychodzą. Zwrot wpłaty zrobisz osobno: „Zwróć wpłatę” w wątku.</p>` : ""}</div>
      </div></div>
      <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij" data-f="ok-anuluj">Anuluj</button>
        <button type="button" class="btn btn-important" data-co="o-wyslij" data-f="ok-wyslij" ${o.wysylka ? "disabled" : ""}>${o.wysylka ? `${ik("loader-circle", "spin")}Wysyłanie…` : `${ik("send")}${przycisk}`}</button></div></div></div>`;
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
    const r = w.reklamacja, poz = zam(w).pozycje[0];
    if (o.szablon === "D" && o.rozw === "zwrot" && o.odsyl && o.sposob === "RETURN_ALLEGRO_FREE_RETURN" && w.propozycja?.tekst) return w.propozycja.tekst;
    const f = zwrotDo(w);
    const gen = { Pani: "wygeneruje Pani", Pan: "wygeneruje Pan", Państwo: "wygenerują Państwo" }[f];
    const u = { Pani: "u Pani", Pan: "u Pana", Państwo: "u Państwa" }[f];
    const ods = {
      RETURN_ALLEGRO_FREE_RETURN: `Prosimy o odesłanie butów darmową przesyłką Allegro: etykietę ${gen} w szczegółach reklamacji w Allegro.`,
      RETURN_REQUIRED_SELLER_LABEL: "Prosimy o odesłanie butów z etykietą zwrotną, którą dołączamy do tej wiadomości.",
      RETURN_REQUIRED_CUSTOM: `Prosimy o odesłanie butów na adres: ${ADRES}.`,
    }[o.sposob];
    const kw = o.rozw === "czesciowy" ? (zl(o.kwotaCz) ? naZl(zl(o.kwotaCz)) : "{kwota_czesciowa}") : poz.cena;
    let srodek;
    if (o.tylkoDecyzja) srodek = `Otrzymaliśmy buty. Uznajemy reklamację i ${o.rozw === "wymiana" ? `wyślemy nową parę w rozmiarze ${poz.rozmiar}` : `zwrócimy ${o.rozw === "zwrot" ? "całą kwotę " : ""}${kw}`}.`;
    else if (o.rozw === "zwrot") srodek = o.odsyl ? `Uznajemy reklamację. ${ods} Po otrzymaniu butów zwrócimy całą kwotę ${kw}.` : `Uznajemy reklamację i zwrócimy całą kwotę ${kw}. Butów nie trzeba odsyłać.`;
    else if (o.rozw === "wymiana") srodek = o.odsyl ? `Uznajemy reklamację i wymienimy buty na nową parę w rozmiarze ${poz.rozmiar}. ${ods} Nową parę wyślemy po otrzymaniu butów.` : `Uznajemy reklamację i wyślemy nową parę w rozmiarze ${poz.rozmiar}. Butów nie trzeba odsyłać.`;
    else srodek = o.odsyl ? `Uznajemy reklamację i zwrócimy ${kw}. ${ods}` : `Uznajemy reklamację i proponujemy częściowy zwrot ${kw}. Buty zostają ${u}.`;
    return `Dzień dobry,\n\nbardzo przepraszamy za wadę butów. ${srodek}\n\nPozdrawiamy\nKama Obuwie`;
  }
  function otworzUznaj(w, zmiany = {}) {
    const d = domyslne(w);
    const o = { typ: "uznaj", id: w.id, ...d, kwotaCz: "", plik: null, edytowany: false, bledy: {}, wysylka: false, tylkoDecyzja: Boolean(w.reklamacja.odeslanie), ...zmiany };
    o.tekst = tekstUznania(w, o);
    s.okno = o;
    s.fokus = "rozw-" + o.rozw;
  }
  function przeliczUznaj() {
    const o = s.okno, w = watek(o.id), d = domyslne(w);
    // Szablon D tylko przy jego wyborach. Każda zmiana poza nimi to szablon C.
    o.szablon = d.szablon === "D" && o.rozw === "zwrot" && o.odsyl && o.sposob === "RETURN_ALLEGRO_FREE_RETURN" ? "D" : "C";
    if (!o.edytowany) o.tekst = tekstUznania(w, o);
  }

  // ---------- Róg panelu: menu, wskaźnik F9 (bez zmian), wskaźnik F10 ----------

  function metaPodgladu(w) {
    if (pilna(w)) return [`Reklamacja · termin ${dm(w.reklamacja.termin)}, ${zaIle(ileDni(w.reklamacja.termin))}${w.stan === "rozwiazane" ? " · rozwiązana bez decyzji" : ""}`, "zle"];
    if (bez24h(w)) return [`${typWatku(w)} · pierwsza odpowiedź do ${kiedy(w.termin24h)}`, ileDni(w.termin24h) <= 0 ? "zle" : ""];
    if (w.stan === "przypomnienie") return [`Przypomnienie na dziś · ${w.przypomnienie.notatka ?? ""}`, ""];
    return [`${typWatku(w)} · czeka od ${kiedy(w.ostatnia.kiedy)}`, ""];
  }
  function podglad(dane) {
    const stare = s.wsk.stare ? `<div class="pasek-info zly">${ik("cloud-off", "zle")}<p><b>Brak aktualnych danych z Allegro.</b> Ostatnie pobranie o 9:15. Liczby mogą być nieaktualne. Szczegóły w „Akcjach w tle”.</p></div>` : "";
    const pozycje = dane.podglad.map((w) => {
      const [m, k] = metaPodgladu(w);
      const ikona = pilna(w) ? ik("triangle-alert", "zle") : bez24h(w) ? ik("clock") : w.stan === "przypomnienie" ? ik("bell") : ic("message-square", "text-muted");
      return `<li><a href="#${ZAKL[w.zakladka].toLowerCase().replace("ś", "s")}" data-co="idz" data-id="${w.id}" data-f="p-${w.id}">${ikona}<span class="grow"><b>${txt(w.login)}</b> · ${txt(w.temat)}<span class="podglad-meta ${k}">${txt(m)}</span></span></a></li>`;
    }).join("");
    const brak = dane.liczba ? "" : `<p class="text-sm text-muted" style="padding:0.5rem">Nic nie czeka. Nowe wiadomości sprawdzamy co 15 minut (7:00–21:00).</p>`;
    return `<div class="popover podglad" role="dialog" aria-label="Obsługa klienta" style="top:0">
      <h2>Obsługa klienta${dane.liczba ? `: ${dane.liczba} do zrobienia` : ""}</h2>${stare}${brak}${pozycje ? `<ul class="lista-czysta">${pozycje}</ul>` : ""}
      <button type="button" class="btn btn-ghost btn-sm" data-co="idz" data-f="p-wszystkie">Wszystkie${dane.liczba > 6 ? ` (${dane.liczba})` : ""}${ik("arrow-right")}</button></div>`;
  }
  function rama() {
    const dane = s.brakUpr ? { liczba: 0, pilne: 0, podglad: [] } : F.wskaznik(s.watki);
    const opis = s.wsk.stare ? `brak aktualnych danych z Allegro${dane.liczba ? `, do zrobienia: ${dane.liczba}` : ""}`
      : dane.liczba ? `do zrobienia: ${dane.liczba}${dane.pilne ? `, pilne reklamacje: ${dane.pilne}` : ""}` : "nic nie czeka";
    const znaki = s.wsk.stare ? `<span>${ik("cloud-off", "zle")}</span>${dane.liczba ? `<span class="text-muted">${dane.liczba}</span>` : ""}`
      : dane.liczba ? `<span>${ic("message-square")}${dane.liczba}</span>${dane.pilne ? `<span class="zle">${ik("triangle-alert")}${dane.pilne}</span>` : ""}` : ic("message-square", "text-muted");
    return `<div class="rog">
        <button type="button" class="btn btn-ghost btn-icon" data-co="menu" data-f="menu" aria-label="Otwórz menu" aria-expanded="${s.menu}">${ik("panel-left")}</button>
        <button type="button" class="wskaznik" data-co="f9" aria-label="Akcje w tle, nic się nie dzieje" title="Akcje w tle, nic się nie dzieje">${ik("activity", "text-muted")}</button>
        <div style="position:relative"><button type="button" class="wskaznik ${dane.pilne && !s.wsk.stare ? "f10-pilny" : ""}" data-co="wsk" data-f="wsk" aria-haspopup="dialog" aria-expanded="${s.wsk.otwarty}" aria-label="Obsługa klienta, ${opis}" title="Obsługa klienta, ${opis}">${znaki}</button>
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
  const polaSzablonu = (sz) => [...new Set(sz.zakladki.flatMap((z) => F.POLA[z]))];
  function stronaSzablonow() {
    const u = s.ust;
    const karty = u.szablony.map((sz) => {
      const wiersze = sz.warianty.map((v) => {
        const st = v.statystyka;
        const edyt = u.edycja && u.edycja.sz === sz.id && u.edycja.war === v.id;
        const row = `<tr><td><b class="font-medium">${v.id}: ${txt(v.nazwa)}</b>${u.zapisano?.war === v.id && u.zapisano?.sz === sz.id ? ` <span class="badge badge-secondary">${ik("check")}zapisano</span>` : ""}</td>
          <td>${v.wybor === "dane" ? `z danych: ${txt(v.regula)}` : "wybiera człowiek"}</td>
          <td>${st.wyslane}</td><td><span class="statystyka"><span class="tor" aria-hidden="true"><span style="width:${st.wyslane ? (st.bezZmian / st.wyslane) * 100 : 0}%"></span></span>${st.bezZmian} z ${st.wyslane}</span></td>
          <td>${st.poprawione}</td><td>${st.odNowa}</td>
          <td>${edyt ? "" : `<button type="button" class="btn btn-sm btn-ghost" data-co="ed-war" data-sz="${sz.id}" data-war="${v.id}" data-f="ed-${v.id}" aria-label="Edytuj wariant ${v.id}">${ik("pencil")}Edytuj</button>`}</td></tr>`;
        return row + (edyt ? `<tr><td colspan="7">${edycjaWariantu(sz, v)}</td></tr>` : "");
      }).join("");
      return `<div class="card szablon"><div class="card-header"><div class="card-title">${sz.id}. ${txt(sz.nazwa)}</div>
        <div class="card-description">${sz.zakladki.map((z) => `<span class="badge badge-outline">${ZAKL[z]}</span>`).join(" ")} · Kiedy użyć: ${txt(sz.opis)} · Zmiana: ${sz.aktualizacja.kto}, ${kiedy(sz.aktualizacja.kiedy)}</div></div>
        <div class="card-content"><div class="table-container"><table class="table"><thead><tr><th>Wariant</th><th>Kto wybiera</th><th>Wysłane</th><th>Bez zmian</th><th>Poprawione</th><th>Od nowa</th><th><span class="tylko-czytnik">Akcje</span></th></tr></thead>
        <tbody>${wiersze}</tbody></table></div></div></div>`;
    }).join("");
    return `${glowaUstawien("Szablony odpowiedzi")}<p class="ust-opis">Szablony, z których AI składa propozycje. Wariant wybierają dane albo człowiek, nigdy AI. Statystyka z wysłanych odpowiedzi: bez zmian, poprawione, napisane od nowa. Edytują ADMIN i VERIFIED.</p>
      ${u.zapisano ? `<div class="pasek-info ok" role="status" style="margin-bottom:1rem">${ik("circle-check", "dobrze")}<p>Zapisano wariant ${u.zapisano.war}. Nowe propozycje użyją nowego tekstu.</p></div>` : ""}${karty}`;
  }
  function edycjaWariantu(sz, v) {
    const e = s.ust.edycja;
    const pola = polaSzablonu(sz);
    return `<div class="edycja" role="group" aria-label="Edycja wariantu ${v.id}">
      <div class="field"><label class="label" for="ew-nazwa">Nazwa wariantu</label><input class="input" id="ew-nazwa" data-co="ew-nazwa" data-f="ew-nazwa" value="${txt(e.nazwa)}"></div>
      <div class="field"><label class="label" for="ew-tekst">Tekst</label>
        <textarea class="textarea" id="ew-tekst" data-co="ew-tekst" data-f="ew-tekst" ${e.blad ? 'aria-invalid="true" aria-describedby="ew-blad"' : 'aria-describedby="ew-opis"'}>${txt(e.tekst)}</textarea>
        ${e.blad ? `<p class="field-error" id="ew-blad" role="alert">${e.blad}</p>` : `<p class="field-description" id="ew-opis">Pola w klamrach wstawia kod z danych. Kliknij pole, żeby wstawić je w miejscu kursora.</p>`}
        <div class="pola" role="group" aria-label="Pola danych dla zakładek: ${sz.zakladki.map((z) => ZAKL[z]).join(", ")}">${pola.map((p) => `<button type="button" class="btn btn-sm" data-co="ew-pole" data-p="${p}">{${p}}</button>`).join("")}</div></div>
      <div class="field"><label class="label" for="ew-wybor">Kto wybiera wariant</label><select class="select" id="ew-wybor" data-co="ew-wybor" data-f="ew-wybor">
        ${v.regula ? `<option value="dane" ${e.wybor === "dane" ? "selected" : ""}>Z danych: ${txt(v.regula)}</option>` : ""}<option value="czlowiek" ${e.wybor === "czlowiek" ? "selected" : ""}>Wybiera człowiek</option></select>
        <p class="field-description">Reguły wyboru z danych są w kodzie, z testami. Tu można tylko przełączyć na wybór przez człowieka.</p></div>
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
      s.domk[w.id] = { wybor: true, tytul: e.koniec ? `Prośba o zakończenie wysłana o ${godz(WYSLANO)}.` : null };
      s.wyslane.add(w.id);
      if (w.zakladka === "dyskusje") oznacz("po wysłaniu: wybór Rozwiązane/Przypomnij");
      s.fokus = "dk-roz";
    }
    oglos(`Wysłano odpowiedź do ${w.login}`);
    rysuj();
  }
  function wyslij(w) {
    const e = ed(w);
    if (!e.tekst.trim()) { e.bladPola = "Wpisz treść odpowiedzi."; s.fokus = "tekst"; rysuj(); return; }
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
  function generuj(w, nowyTekst) {
    const e = ed(w);
    e.gen = true;
    e.prompt = null;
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
      e.tekst = t ?? e.tekst;
      e.oryg = e.tekst;
      w.wiadomosci.forEach((m) => delete m.nowy);
      s.fokus = "tekst";
      rysuj();
    }, 1200);
  }
  const zrodloTerminu = (n) => (n.dataset.p === "dk" ? s.domk[n.dataset.id] : s.pop);
  function ustawPrzypomnienie(w, data, d = {}) {
    const not = (d.notatka ?? w.notatka?.tekst ?? "").trim();
    w.stan = "przypomnienie";
    w.przypomnienie = { data, notatka: not || null };
    w.notatka = not ? { tekst: not, kto: "Ty", kiedy: WYSLANO } : null;
    s.wyslane.delete(w.id);
    s.pop = null;
    s.domk[w.id] = { gotowe: `Przypomnienie: ${tydz(data)}, 7:00.${not ? " Notatka zapisana." : ""}` };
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
    link: (b) => notka(`Makieta: tu otwiera się „${b.dataset.l}”.`),
    f9: () => notka("Makieta: wskaźnik „Akcje w tle” z F9 zostaje bez zmian."),
    menu: () => { s.menu = !s.menu; s.wsk.otwarty = false; s.fokus = s.menu ? "menu-obsluga" : "menu"; rysuj(); },
    "zamknij-menu": (b, ev) => { if (ev.target === b) { s.menu = false; s.fokus = "menu"; rysuj(); } },
    wsk: () => { s.wsk.otwarty = !s.wsk.otwarty; s.menu = false; rysuj(); },
    idz: (b) => {
      const w = b.dataset.id ? watek(b.dataset.id) : F.wskaznik(s.watki).podglad[0];
      s.wsk.otwarty = false;
      const z = w?.zakladka ?? "wiadomosci";
      if (w) { s.otwarty[z] = w.id; s.filtr[z] = "todo"; }
      if (EKRAN_ZAKL[ekran] === z) { rysuj(); return; }
      idzDoEkranu(ZAKL[z]);
    },
    // Odpowiedź
    reczny: (b) => { const e = ed(kl(b)); e.reczny = true; e.tekst = ""; e.oryg = ""; s.fokus = "tekst"; rysuj(); },
    wrocprop: (b) => { const w = kl(b), e = ed(w); e.reczny = false; const p = w.propozycja; e.tekst = p.stan === "po_pytaniach" || p.stan === "gotowa" || p.stan === "bez_szablonu" ? p.tekst ?? "" : ""; e.oryg = e.tekst; rysuj(); },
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
    zmienwariant: (b) => { const e = ed(kl(b)); e.wariant = null; e.tekst = ""; rysuj(); },
    generuj: (b) => generuj(kl(b)),
    "prompt-otworz": (b) => { ed(kl(b)).prompt = ""; s.fokus = "prompt"; rysuj(); },
    "popraw-anuluj": (b) => { ed(kl(b)).prompt = null; s.fokus = "prompt-otworz"; rysuj(); },
    popraw: (b) => { const w = kl(b); const p = w.propozycja; generuj(w, p.tekst2 && ed(w).tekst !== p.tekst2 ? p.tekst2 : p.tekst); },
    wstaw: (b) => { const e = ed(kl(b)); e.tekst = e.wstaw; e.oryg = e.wstaw; e.wstaw = null; s.fokus = "tekst"; rysuj(); },
    plik: (b) => { const e = ed(kl(b)); e.pliki.push({ nazwa: e.pliki.length ? `zdjecie-${e.pliki.length + 1}.jpg` : "potwierdzenie-zwrotu.pdf", rozmiar: "0,4 MB" }); rysuj(); },
    usunplik: (b) => { ed(kl(b)).pliki.splice(Number(b.dataset.i), 1); s.fokus = "plik"; rysuj(); },
    wyslij: (b) => wyslij(kl(b)),
    wroc: (b) => { const w = kl(b); ed(w).wysylka = null; w.wiadomosci.push({ ...NOWA_W_MIEDZYCZASIE, nowy: true }); w.ostatnia = { kiedy: NOWA_W_MIEDZYCZASIE.kiedy, od: "kupujacy" }; s.fokus = "tekst"; rysuj(); },
    wyslijmimo: (b) => { const w = kl(b); w.wiadomosci.push({ ...NOWA_W_MIEDZYCZASIE }); ed(w).wysylka = null; wyslij(w); },
    koniec: (b) => { const w = kl(b), e = ed(w); e.koniec = true; e.zapas = e.tekst; e.tekst = PROSBA_KONIEC; e.oryg = PROSBA_KONIEC; s.fokus = "tekst"; rysuj(); },
    anulujkoniec: (b) => { const e = ed(kl(b)); e.koniec = false; e.tekst = e.zapas ?? ""; e.oryg = e.tekst; rysuj(); },
    mimo: (b) => { const e = ed(kl(b)); e.mimo = true; e.reczny = true; e.tekst = ""; s.fokus = "tekst"; rysuj(); },
    bezdecyzji: (b) => { const e = ed(kl(b)); e.bezDecyzji = true; s.fokus = "tekst"; rysuj(); },
    // Stany wątku
    niewymaga: (b) => { const w = kl(b); w.stan = "nie_wymaga"; s.domk[w.id] = { gotowe: "Oznaczone: nie wymaga odpowiedzi." }; s.fokus = "nastepna"; rysuj(); },
    rozwiazane: (b) => { const w = kl(b); w.stan = "rozwiazane"; s.wyslane.delete(w.id); s.domk[w.id] = { gotowe: "Oznaczone jako rozwiązane." }; s.fokus = "nastepna"; rysuj(); },
    "domknij-roz": (b) => {
      const w = kl(b), d = s.domk[w.id];
      w.stan = "rozwiazane";
      s.wyslane.delete(w.id);
      if (d.notatka?.trim()) w.notatka = { tekst: d.notatka.trim(), kto: "Ty", kiedy: WYSLANO };
      s.domk[w.id] = { gotowe: "Oznaczone jako rozwiązane." };
      s.fokus = "nastepna";
      rysuj();
    },
    przypomnij: (b) => { const w = kl(b); s.pop = s.pop?.id === w.id ? null : { id: w.id }; s.fokus = s.pop ? "pp-notatka" : `prz-${w.id}`; rysuj(); },
    ustaw: (b) => ustawPrzypomnienie(kl(b), b.dataset.d, zrodloTerminu(b)),
    "inna-data": (b) => { const d = zrodloTerminu(b); d.data = true; s.fokus = `${b.dataset.p}-data`; rysuj(); },
    "ustaw-date": (b) => { const d = zrodloTerminu(b); if (!d.dataV) { d.bladDaty = true; rysuj(); return; } ustawPrzypomnienie(kl(b), d.dataV, d); },
    // Reklamacje
    uznaj: (b) => { otworzUznaj(kl(b)); oznacz("okno uznania bez odesłania"); rysuj(); },
    zamknij: () => { s.fokus = s.okno?.typ === "zwrot" ? "zwroc" : "uznaj"; s.okno = null; rysuj(); },
    "tlo-okna": (b, ev) => { if (ev.target === b) { s.okno = null; rysuj(); } },
    "o-wstaw": () => { s.okno.edytowany = false; przeliczUznaj(); s.fokus = "ok-tekst"; rysuj(); },
    "o-plik": () => { s.okno.plik = "etykieta-zwrotna.pdf"; delete s.okno.bledy.plik; rysuj(); },
    "o-wyslij": () => {
      const o = s.okno, w = watek(o.id), poz = zam(w).pozycje[0];
      o.bledy = {};
      if (o.rozw === "czesciowy") {
        const k = zl(o.kwotaCz);
        if (!o.kwotaCz.trim()) o.bledy.kwota = "Wpisz kwotę.";
        else if (!(k > 0)) o.bledy.kwota = "Kwota musi być większa od zera.";
        else if (k > zl(poz.cena)) o.bledy.kwota = `Kwota nie może być większa niż wartość pozycji: ${poz.cena}.`;
      }
      if (o.odsyl && !o.tylkoDecyzja && o.sposob === "RETURN_REQUIRED_SELLER_LABEL" && !o.plik) o.bledy.plik = "Dołącz plik etykiety (PDF, do 2 MB).";
      if (!o.tekst.trim()) o.bledy.tekst = "Wpisz treść wiadomości.";
      if (Object.keys(o.bledy).length) { s.fokus = o.bledy.kwota ? "kwota-cz" : o.bledy.plik ? "o-plik" : "ok-tekst"; rysuj(); return; }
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
        if (o.odsyl && o.kiedy === "po" && !o.tylkoDecyzja) {
          const data = dniRobocze(r.termin, -2);
          w.stan = "przypomnienie";
          w.przypomnienie = { data, notatka: `Decyzja po otrzymaniu butów, termin ${dm(r.termin)}.` };
          s.domk[w.id] = { gotowe: `Prośba o odesłanie wysłana. Przypomnienie: ${tydz(data)}, 7:00 (2 dni robocze przed terminem decyzji).` };
          s.fokus = "nastepna";
        } else {
          r.decyzja = { rozwiazanie: ROZW[o.rozw], kwota: o.rozw === "czesciowy" ? kw : undefined, kiedy: WYSLANO };
          w.allegroStatus = "Uznana";
          s.domk[w.id] = { wybor: true, tytul: `Reklamacja uznana o ${godz(WYSLANO)}.` };
          s.wyslane.add(w.id);
          if (kw) oznacz("po uznaniu: „Zwróć wpłatę”");
          s.fokus = kw ? "zwroc" : "dk-roz";
        }
        oglos(`Wysłano do Allegro: ${w.login}`);
        rysuj();
      }, 400);
    },
    zwroc: (b) => { s.okno = { typ: "zwrot", id: b.dataset.id }; s.fokus = "zw-ok"; rysuj(); },
    "zwroc-ok": () => { const w = watek(s.okno.id); w.zwrocono = "2026-12-14T10:22"; s.okno = null; s.fokus = "dk-roz"; rysuj(); },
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
        s.domk[w.id] = { gotowe: "Decyzja wysłana: uznanie, wymiana. Reklamacja kompletna." };
        s.fokus = "nastepna";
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
      const n = document.getElementById("ew-tekst");
      n.setSelectionRange(a + b.dataset.p.length + 2, a + b.dataset.p.length + 2);
    },
    "ew-zapisz": () => {
      const e = s.ust.edycja, sz = szablon(e.sz);
      const pola = polaSzablonu(sz);
      const zle = [...e.tekst.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((p) => !pola.includes(p));
      if (zle.length) { e.blad = `Nieznane pole ${zle.map((p) => `{${p}}`).join(", ")}. Usuń je albo wstaw pole z listy poniżej. Bez tego nie zapiszemy.`; s.fokus = "ew-tekst"; oznacz("nieznane pole danych"); rysuj(); return; }
      if (!e.tekst.trim()) { e.blad = "Wpisz tekst wariantu."; rysuj(); return; }
      const v = sz.warianty.find((x) => x.id === e.war);
      Object.assign(v, { nazwa: e.nazwa, tekst: e.tekst, wybor: e.wybor });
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
      if (e.bladPola && n.value.trim()) { e.bladPola = null; }
      const l = document.querySelector(`[data-licz="${w.id}"]`);
      if (l) l.textContent = `${n.value.length} / 2000`;
      const k = document.querySelector(`[data-kontrola="${w.id}"]`);
      if (k) k.innerHTML = kontrolaWiersze(w);
      else if (n.value.length === 1) rysuj();
    } else if (co === "pyt") ed(otwarty(s.zakl)).pytOdp[Number(n.dataset.i)] = n.value;
    else if (co === "prompt") ed(otwarty(s.zakl)).prompt = n.value;
    else if (co === "szukaj") { s.szukaj = n.value; s.otwarty[s.zakl] = null; rysuj(); }
    else if (co === "notatka") { const d = zrodloTerminu(n); if (d) d.notatka = n.value; }
    else if (co === "datav") { const d = zrodloTerminu(n); if (d) { d.dataV = n.value; d.bladDaty = false; } }
    else if (co === "o-tekst") { s.okno.tekst = n.value; s.okno.edytowany = true; }
    else if (co === "o-kwota") { s.okno.kwotaCz = n.value; przeliczUznaj(); rysuj(); }
    else if (co === "ew-tekst") s.ust.edycja.tekst = n.value;
    else if (co === "ew-nazwa") s.ust.edycja.nazwa = n.value;
    else if (co === "ez-tekst") s.ust.edZas.tekst = n.value;
  }
  function zmiana(ev) {
    const n = ev.target, co = n.dataset?.co;
    if (!co) return;
    if (co === "sort") { s.sort = n.value; s.otwarty.reklamacje = null; rysuj(); }
    else if (co === "wariant") {
      const w = kl(n), e = ed(w), v = w.propozycja.warianty.find((x) => x.id === n.value);
      e.wariant = v.id; e.tekst = v.tekst; e.oryg = v.tekst; s.fokus = "tekst"; rysuj();
    } else if (co === "ew-wybor") s.ust.edycja.wybor = n.value;
    else if (co === "o-rozw") { s.okno.rozw = n.value; delete s.okno.bledy.kwota; przeliczUznaj(); s.fokus = n.value === "czesciowy" ? "kwota-cz" : `rozw-${n.value}`; rysuj(); }
    else if (co === "o-odsyl") {
      const o = s.okno;
      o.odsyl = n.value === "tak";
      if (o.odsyl) o.sposob = watek(o.id).reklamacja.darmowyZwrot ? "RETURN_ALLEGRO_FREE_RETURN" : "RETURN_REQUIRED_CUSTOM";
      przeliczUznaj();
      if (o.odsyl) oznacz(watek(o.id).reklamacja.darmowyZwrot ? "okno z odesłaniem (darmowy zwrot dostępny)" : "darmowy zwrot niedostępny");
      s.fokus = `ods-${n.value}`;
      rysuj();
    } else if (co === "o-sposob") { s.okno.sposob = n.value; przeliczUznaj(); s.fokus = `sp-${n.value}`; rysuj(); }
    else if (co === "o-kiedy") { s.okno.kiedy = n.value; s.fokus = n.dataset.f; rysuj(); }
  }

  // ---------- Sceny: stan makiety → dane na start ----------

  const nieCzeka = () => s.watki.forEach((w) => {
    if (w.stan === "do_odpowiedzi") w.stan = w.zakladka === "wiadomosci" ? "rozwiazane" : "rozwiazane";
    if (w.stan === "przypomnienie") w.przypomnienie.data = JUTRO;
    if (w.reklamacja && !w.reklamacja.decyzja && w.stan !== "zakonczone") w.reklamacja.decyzja = { rozwiazanie: "Zwrot wpłaty", kiedy: "2026-12-11T10:00" };
  });
  const otw = (id, filtr) => { const w = watek(id); s.otwarty[w.zakladka] = id; if (filtr) s.filtr[w.zakladka] = filtr; return w; };
  const SCENY = {
    "propozycja gotowa (E1: rozmiar dostępny‚ Pani z zamówienia)": () => otw("w1"),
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
    "błąd AI": () => { const w = otw("w2"); w.propozycja = { ...w.propozycja, stan: "blad", powod: BLAD_AI }; ed(w).tekst = ""; ed(w).oryg = ""; },
    "limit AI": () => { const w = otw("w6"); w.propozycja = { ...w.propozycja, stan: "limit" }; ed(w).tekst = ""; ed(w).oryg = ""; },
    "nic do zrobienia": () => { s.watki.filter((w) => w.zakladka === "wiadomosci").forEach((w) => { if (w.stan === "do_odpowiedzi") w.stan = "rozwiazane"; if (w.przypomnienie) w.przypomnienie.data = JUTRO; }); },
    "wszystkie z 30 dni": () => otw("w7", "wszystkie"),
    "ktoś inny w wątku": () => otw("w3"),
    "nowa wiadomość w międzyczasie": () => { const w = otw("w1"); ed(w).wysylka = "nowa"; },
    "błąd wysyłki": () => { const w = otw("w1"); ed(w).wysylka = "blad"; },
    "po wysłaniu": () => { const w = otw("w1"); const e = ed(w); w.wiadomosci.push({ od: "my", kto: "Ty", kiedy: WYSLANO, tekst: e.tekst }); w.ostatnia = { kiedy: WYSLANO, od: "my" }; w.stan = "rozwiazane"; s.domk.w1 = { gotowe: `Wysłano o ${godz(WYSLANO)}. Wątek rozwiązany.` }; },
    "brak uprawnień Allegro": () => { s.brakUpr = true; s.wsk.stare = true; },
    // Dyskusje
    "brak zwrotu: wariant z danych (A1)": () => otw("d1"),
    "wybór wariantu przez człowieka (B)": () => otw("d2"),
    "po wysłaniu: wybór Rozwiązane/Przypomnij": () => { const w = otw("d1"); const e = ed(w); w.wiadomosci.push({ od: "my", kto: "Ty", kiedy: WYSLANO, tekst: e.tekst }); w.ostatnia = { kiedy: WYSLANO, od: "my" }; s.domk.d1 = { wybor: true }; s.wyslane.add("d1"); },
    "przypomnienie z notatką na dziś": () => otw("d3"),
    "starsza dyskusja z „Poproś o zakończenie”": () => { const w = otw("d3"); const e = ed(w); e.koniec = true; e.tekst = e.oryg = PROSBA_KONIEC; s.rozwin.add("d3"); },
    "zakończona w Allegro": () => otw("d4", "wszystkie"),
    // Reklamacje
    "lista (sortowanie‚ filtry)": () => { s.filtr.reklamacje = "nierozwiazane"; },
    "termin za 2 dni": () => otw("r2"),
    "wątek z wadą": () => otw("r1"),
    "okno uznania bez odesłania": () => { otworzUznaj(otw("r1")); },
    "okno z odesłaniem (darmowy zwrot dostępny)": () => { const w = otw("r1"); otworzUznaj(w, { odsyl: true, sposob: "RETURN_ALLEGRO_FREE_RETURN" }); przeliczUznaj(); s.fokus = "ods-tak"; },
    "darmowy zwrot niedostępny": () => { const w = otw("r2"); otworzUznaj(w, { odsyl: true, sposob: "RETURN_REQUIRED_CUSTOM" }); przeliczUznaj(); s.fokus = "ods-tak"; },
    "po uznaniu: „Zwróć wpłatę”": () => {
      const w = otw("r1"), r = w.reklamacja;
      r.odeslanie = { sposob: "Nie prosimy o odesłanie", kiedy: WYSLANO };
      r.decyzja = { rozwiazanie: "Zwrot wpłaty", kiedy: WYSLANO };
      w.allegroStatus = "Uznana";
      w.wiadomosci.push({ od: "my", kto: "Ty", kiedy: WYSLANO, tekst: w.propozycja.tekst });
      w.ostatnia = { kiedy: WYSLANO, od: "my" };
      s.domk.r1 = { wybor: true, tytul: `Reklamacja uznana o ${godz(WYSLANO)}.` };
      s.wyslane.add("r1");
    },
    "zamówienie ma już zwrot (Sales Center)": () => otw("r4"),
    "częściowa porażka „Dokończ”": () => otw("r5", "nierozwiazane"),
    "rozwiązana bez decyzji z ostrzeżeniem": () => {
      const w = otw("r2");
      w.stan = "rozwiazane";
      w.notatka = { tekst: "Klientka odeśle botki sama, sprawdzimy zamek po otrzymaniu.", kto: "Anna", kiedy: "2026-12-03T11:40" };
      w.wiadomosci.push({ od: "my", kto: "Anna", kiedy: "2026-12-03T11:38", tekst: "Dzień dobry, prosimy o odesłanie botek, sprawdzimy zamek i wrócimy z decyzją. Pozdrawiamy, Kama Obuwie" });
      w.ostatnia = { kiedy: "2026-12-03T11:38", od: "my" };
    },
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
      if (ev.key !== "Escape") return;
      if (s.okno) { s.okno = null; s.fokus = "uznaj"; rysuj(); }
      else if (s.pop) { const id = s.pop.id; s.pop = null; s.fokus = `prz-${id}`; rysuj(); }
      else if (s.wsk.otwarty || s.menu) { s.wsk.otwarty = false; s.menu = false; s.fokus = "wsk"; rysuj(); }
    });
  });
})();
