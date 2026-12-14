// Wariant B: lista jako start, sprawa na całą szerokość (Rozmowa | Odpowiedź | Dane), po wysłaniu „Domknięcie” i „Następna sprawa”.
// Jedna strona rysowana w aktywnym panelu stanu (ekran + stan z paska makiety), a w #rama róg z menu i wskaźnikami,
// okna i komunikaty. Każdy stan z paska zaczyna od czystych danych z f10.js. Przejścia klikane (zakładki, wskaźnik,
// menu) zmieniają ekran makiety, ale zostawiają dane („zywe”).
(() => {
  const F = window.F10;

  // ---------- Pomocnicze ----------

  const LOKALNE = new Set(["message-square", "paperclip", "calendar", "file-text", "inbox", "arrow-left", "sticky-note"]);
  const ikona = (n, k = "") => (LOKALNE.has(n) ? `<svg class="icon ${k}" aria-hidden="true"><use href="#i-${n}"/></svg>` : F.ikona(n, k));
  const txt = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const MIES = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
  const DT = ["nd", "pn", "wt", "śr", "czw", "pt", "sob"];
  const dd = (iso) => new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  const dzien = (iso) => { const x = dd(iso); return `${x.getDate()}.${String(x.getMonth() + 1).padStart(2, "0")}`; };
  const dzienTyg = (iso) => `${DT[dd(iso).getDay()]} ${dzien(iso)}`;
  const dzienSlownie = (iso) => { const x = dd(iso); return `${x.getDate()} ${MIES[x.getMonth()]}`; };
  const godz = (iso) => iso.slice(11, 16).replace(/^0/, "");
  const ileDni = (iso) => F.dni(F.DZIS, iso.slice(0, 10));
  const kiedy = (iso) => { const r = -ileDni(iso); return r === 0 ? `dziś ${godz(iso)}` : r === 1 ? `wczoraj ${godz(iso)}` : `${dzien(iso)}, ${godz(iso)}`; };
  const isoDnia = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const robocze = (iso, n) => { const x = dd(iso); const k = Math.sign(n); for (let i = Math.abs(n); i; ) { x.setDate(x.getDate() + k); if (x.getDay() % 6) i--; } return isoDnia(x); };
  const JUTRO = "2026-12-15";
  const ZA2 = robocze(F.DZIS, 2);
  const zaDni = (n) => (n === 0 ? "dziś" : n === 1 ? "jutro" : n < 0 ? `${-n} dni temu` : `za ${n} dni`);
  const naLiczbe = (k) => Number(String(k).replace(/[^\d,]/g, "").replace(",", "."));
  const zl = (n) => `${n.toFixed(2).replace(".", ",")} zł`;
  const odmien = (n, [jeden, dwa, piec]) => { const d = n % 10, s2 = n % 100; return `${n} ${n === 1 ? jeden : d >= 2 && d <= 4 && !(s2 >= 12 && s2 <= 14) ? dwa : piec}`; };

  const ZAKLADKI = [
    { id: "wiadomosci", nazwa: "Wiadomości", ekran: "Wiadomości" },
    { id: "dyskusje", nazwa: "Dyskusje", ekran: "Dyskusje" },
    { id: "reklamacje", nazwa: "Reklamacje", ekran: "Reklamacje" },
  ];
  const zak = (id) => ZAKLADKI.find((z) => z.id === id);
  const STAN = { do_odpowiedzi: "Do odpowiedzi", przypomnienie: "Przypomnienie", rozwiazane: "Rozwiązane", nie_wymaga: "Nie wymaga odpowiedzi", zakonczone: "Zakończone" };
  const POLE = { rozmiar: "Rozmiar", stan_rozmiaru: "Stan rozmiaru", rozmiar_docelowy: "Rozmiar docelowy", kwota_zwrotu: "Kwota zwrotu", kwota_do_zwrotu: "Kwota do zwrotu", data_zwrotu: "Data zwrotu", numer_zwrotu: "Numer zwrotu", kwota_czesciowa: "Kwota częściowego zwrotu", sposob_odeslania: "Sposób odesłania" };

  // ---------- Dane tylko tego wariantu ----------

  // Zwracanie się, gdy wynika z zamówienia (spec §7). Pokazywane przy źródle propozycji.
  const ZWRACANIE = { w1: "Pani, z imienia Aleksandra w zamówieniu" };
  // Wybór wariantu B: warunek każdego wariantu zestawiony z danymi zamówienia.
  const WARUNKI = {
    B1: { ok: true, tekst: "Pasuje, gdy za brakujący rozmiar był zwrot. W danych: zwrot 119,99 zł z 6.12 (ZW-4502-2026) za rozmiar 26." },
    B2: { ok: false, tekst: "Pasuje, gdy zwrotu nie było. W danych zwrot za rozmiar 26 jest, więc tekst byłby nieprawdziwy." },
  };
  // Starsza dyskusja po przypomnieniu: propozycja powstaje dopiero na żądanie, AI pyta o stan reklamacji w DPD.
  const D3_PROPOZYCJA = {
    stan: "pytania",
    uzasadnienie: "w danych nie ma wyniku reklamacji przesyłki w DPD",
    pytania: [
      { pytanie: "Czy DPD odnalazło paczkę?", przyklad: "nie, reklamacja przesyłki trwa" },
      { pytanie: "Kiedy DPD ma odpowiedzieć?", przyklad: "do środy 16 grudnia" },
    ],
    tekstPoPytaniach: "Dzień dobry,\n\nprzepraszamy, że to tak długo trwa. DPD nadal szuka paczki i obiecało odpowiedź do środy 16 grudnia. Damy Panu znać od razu, gdy ją dostaniemy.\n\nPozdrawiamy\nKama Obuwie",
  };
  const D3_RECZNY = "Dzień dobry,\n\nDPD nadal prowadzi reklamację przesyłki, a my czekamy na ich odpowiedź. Jeśli paczka do Pana dotarła albo sprawa jest już załatwiona, prosimy o zakończenie dyskusji.\n\nPozdrawiamy\nKama Obuwie";
  const NOWA_W1 = { od: "kupujacy", kiedy: "2026-12-14T10:19", tekst: "A i jeszcze jedno, jaka jest dlugosc wkladki w 38? W 37 mam 24 cm i nie wiem czy nie lepiej od razu 39" };
  const PELNY_E1 = "Dzień dobry,\n\ndziękujemy za wiadomość. Rozmiar {rozmiar} tych butów jest obecnie {stan_rozmiaru}, więc można złożyć zamówienie bezpośrednio w ofercie.\n\nPozdrawiamy\nKama Obuwie";
  const PRZYKLAD = { rozmiar: "38", stan_rozmiaru: "dostępny", rozmiar_docelowy: "39", dlugosc_wkladki: "24,5 cm", model: "Sneakersy Venezia", kwota_zwrotu: "189,99 zł", data_zwrotu: "3 grudnia 2026", numer_zwrotu: "ZW-4471-2026", numer_przesylki: "620133489201774412337761" };
  const REGULY = { E: ["stan rozmiaru w ofercie > 0", "stan rozmiaru w ofercie = 0"], A: ["pełny zwrot w Allegro dla zamówienia", "brak zwrotu w Allegro dla zamówienia", "zwrot części zamówienia w Allegro"], B: ["pozycja anulowana i zwrot za nią"], F: ["stan rozmiaru docelowego > 0", "stan rozmiaru docelowego = 0"] };
  const ADRES = "Kama Obuwie, ul. Przykładowa 12, 00-001 Miasto";

  // ---------- Stan strony ----------

  let s;
  let root;
  let ekran;
  let zywe = false;
  const W = (id) => s.watki.find((w) => w.id === id);
  const OF = (w) => (w.ofertaId ? F.OFERTY[w.ofertaId] : null);
  const ZAM = (w) => (w.zamowienieId ? F.ZAMOWIENIA[w.zamowienieId] : null);
  const szablon = (id) => s.szablony.find((t) => t.id === id);
  const wariant = (tid, vid) => szablon(tid)?.warianty.find((v) => v.id === vid);

  function nowyStan() {
    return {
      watki: F.watki(), szablony: F.szablony(), zasady: F.zasady(),
      tab: "wiadomosci", widok: "lista", filtr: "dozrobienia", sort: "zlozono", szukaj: "",
      otwarty: null, kolejka: [], okno: null, podglad: false, menu: false, komunikat: null, notka: null,
      tryb: "ok", edycja: null, zapisano: null, zasadaEdycja: null, zasadaTekst: "",
    };
  }

  const doZrobienia = (w) => F.czeka(w) || F.pilnaReklamacja(w);
  const dyskusja24h = (w) => w.zakladka === "dyskusje" && w.termin24h && w.ostatnia.od === "kupujacy" && w.stan === "do_odpowiedzi";
  const ranga = (w) => (F.pilnaReklamacja(w) ? 0 : dyskusja24h(w) ? 1 : 2);
  const licznik = (tab) => s.watki.filter((w) => w.zakladka === tab && doZrobienia(w)).length;

  function lista(tab = s.tab, filtr = s.filtr) {
    let l = s.watki.filter((w) => w.zakladka === tab);
    if (filtr === "dozrobienia") l = l.filter(doZrobienia);
    else if (filtr === "nierozwiazane") l = l.filter((w) => w.reklamacja && !w.reklamacja.decyzja && w.stan !== "zakonczone");
    else if (filtr === "zakonczone") l = l.filter((w) => w.stan === "zakonczone");
    else l = l.filter((w) => -ileDni(w.ostatnia.kiedy) <= 30);
    const q = s.szukaj.trim().toLowerCase();
    if (q) l = l.filter((w) => w.login.toLowerCase().includes(q) || (ZAM(w)?.numer ?? "").includes(q));
    if (tab === "reklamacje") l.sort(s.sort === "termin" ? (a, b) => a.reklamacja.termin.localeCompare(b.reklamacja.termin) : (a, b) => b.reklamacja.zlozono.localeCompare(a.reklamacja.zlozono));
    else if (filtr === "dozrobienia") l.sort((a, b) => ranga(a) - ranga(b) || a.ostatnia.kiedy.localeCompare(b.ostatnia.kiedy));
    else l.sort((a, b) => b.ostatnia.kiedy.localeCompare(a.ostatnia.kiedy));
    return l;
  }

  // ---------- Wątek: propozycja i tekst odpowiedzi ----------

  function przygotuj(w) {
    if (w._init) return;
    w._init = true;
    w._zal = [];
    const p = w.propozycja;
    if (p && ["gotowa", "bez_szablonu"].includes(p.stan) && w.zakladka !== "reklamacje") ustawTekst(w, p.tekst);
    else w._tekst = "";
    if (p?.pytania) w._odp = p.pytania.map(() => "");
  }
  function ustawTekst(w, t) {
    w._tekst = t;
    w._bazowy = t;
  }
  const wartosci = (w) => {
    const p = w.propozycja;
    if (!p?.wartosci) return {};
    if (p.stan === "wybor" && !w._wariant) return {};
    if (w._wariant === "B2") return { rozmiar: p.wartosci.rozmiar };
    return p.wartosci;
  };
  function oznacz(tekst, wart) {
    const v = Object.values(wart).filter(Boolean).sort((a, b) => b.length - a.length);
    const e = txt(tekst);
    if (!v.length) return `${e}\n`;
    const re = new RegExp(v.map((x) => txt(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
    return `${e.replace(re, (m) => `<mark>${m}</mark>`)}\n`;
  }
  const brakujace = (w, tekst = w._tekst) => Object.entries(wartosci(w)).filter(([, v]) => !tekst.includes(v));

  function wynikWysylki(w) {
    if (!w._bazowy) return "napisana bez propozycji";
    return w._tekst === w._bazowy ? "wysłano bez zmian" : "poprawiona przed wysłaniem";
  }

  // ---------- Rysowanie: Obsługa klienta ----------

  function naglowek(tytul, opis) {
    return `<div class="gora"><h1 class="text-2xl font-medium naglowek">${tytul}</h1>${opis ? `<p class="text-sm text-muted">${opis}</p>` : ""}</div>`;
  }

  function obsluga() {
    const sync = s.tryb === "nieaktualne" ? `${ikona("cloud-off", "icon-sm")} Ostatnie pobranie z Allegro 9:30` : "Pobrano z Allegro 10:15 · następne ok. 10:30";
    const zakladki = ZAKLADKI.map((z) => {
      const n = licznik(z.id);
      const pilne = z.id === "reklamacje" ? s.watki.filter(F.pilnaReklamacja).length : 0;
      return `<button type="button" class="tabs-trigger" role="tab" data-state="${s.tab === z.id ? "active" : "inactive"}" aria-selected="${s.tab === z.id}" data-co="zakladka" data-tab-id="${z.id}">${z.nazwa}<span class="licznik" aria-label="do zrobienia: ${n}">${n}</span>${pilne ? `<span class="licznik-pilny" title="Pilne reklamacje: ${pilne}">${ikona("circle-alert", "icon-sm")}<span class="tylko-czytnik">pilne: ${pilne}</span></span>` : ""}</button>`;
    }).join("");
    const brakUpr = s.tryb === "brak_uprawnien"
      ? `<div class="alert alert-zle" role="alert">${ikona("lock")}<div class="grow"><p class="font-medium">Połączenie z Allegro nie obejmuje wiadomości. Połącz konto ponownie.</p><p class="text-sm text-muted">Bez tego nie pobierzemy wiadomości, dyskusji ani reklamacji i nie wyślemy odpowiedzi.</p></div><button type="button" class="btn btn-important btn-sm" data-co="notka" data-t="W aplikacji: przejście do /admin-auth/allegro-connect.">Połącz konto ponownie</button></div>`
      : "";
    return `${naglowek("Obsługa klienta", sync)}
      <div class="pasek-zakladek"><div class="tabs-list zakladki" role="tablist" aria-label="Rodzaj spraw">${zakladki}</div>${s.widok === "sprawa" && W(s.otwarty) ? nawigacja(W(s.otwarty)) : ""}</div>
      ${brakUpr}
      ${s.widok === "sprawa" && W(s.otwarty) ? sprawa(W(s.otwarty)) : listaWidok()}`;
  }

  function listaWidok() {
    const rekl = s.tab === "reklamacje";
    const filtry = [["dozrobienia", `Do zrobienia (${licznik(s.tab)})`], ...(rekl ? [["nierozwiazane", "Nierozwiązane"], ["zakonczone", "Zakończone"]] : []), ["wszystkie", "Wszystkie z 30 dni"]];
    const l = s.tryb === "brak_uprawnien" ? [] : lista();
    const narzedzia = `<div class="narzedzia">
        <div class="toggle-group filtry" role="radiogroup" aria-label="Filtr">${filtry.map(([id, n]) => `<button type="button" class="toggle toggle-outline toggle-sm" role="radio" aria-checked="${s.filtr === id}" data-state="${s.filtr === id ? "on" : "off"}" data-co="filtr" data-filtr="${id}">${n}</button>`).join("")}</div>
        ${rekl ? `<label class="label sortuj" for="sort">Sortuj</label><select id="sort" class="select select-natywny" data-pole="sort"><option value="zlozono"${s.sort === "zlozono" ? " selected" : ""}>od daty złożenia</option><option value="termin"${s.sort === "termin" ? " selected" : ""}>po terminie decyzji</option></select>` : ""}
        <input class="input szukaj" type="search" data-pole="szukaj" value="${txt(s.szukaj)}" placeholder="Szukaj po loginie albo numerze zamówienia" aria-label="Szukaj po loginie albo numerze zamówienia">
        ${s.filtr === "dozrobienia" && l.length ? `<button type="button" class="btn btn-important btn-sm" data-co="otworz" data-id="${l[0].id}" data-f="zacznij">${ikona("play")}Zacznij od pierwszej</button>` : ""}
      </div>`;
    if (s.tryb === "brak_uprawnien") return `${narzedzia}<div class="pusto">${ikona("cloud-off", "icon-xl text-muted")}<p>Sprawy pojawią się po ponownym połączeniu konta.</p></div>`;
    if (!l.length) return `${narzedzia}${pusto()}`;
    const naglowki = rekl
      ? ["", "Kupujący", "Powód", "Zamówienie", "Złożono", "Termin decyzji", "Decyzja", "Stan u nas"]
      : ["", "Kupujący", "Temat", "Oferta / zamówienie", "Ostatnia wiadomość", "Stan u nas", "Odpowiedź"];
    return `${narzedzia}<div class="table-container lista-spraw"><table class="table"><thead><tr>${naglowki.map((h) => `<th>${h || '<span class="tylko-czytnik">Pilność</span>'}</th>`).join("")}</tr></thead>
      <tbody>${l.map((w) => (rekl ? wierszReklamacji(w) : wiersz(w))).join("")}</tbody></table></div>
      ${s.filtr === "dozrobienia" ? `<p class="text-xs text-muted pod-lista">Kolejność: ${rekl ? (s.sort === "termin" ? "po terminie decyzji" : "od najnowszej reklamacji") : "najpierw dyskusje z terminem pierwszej odpowiedzi, potem od najdłużej czekającej"}. „Następna sprawa” idzie w tej kolejności.</p>` : ""}`;
  }

  function pusto() {
    if (s.szukaj.trim()) return `<div class="pusto">${ikona("search", "icon-xl text-muted")}<p>Nic nie pasuje do „${txt(s.szukaj)}”.</p><button type="button" class="btn btn-sm" data-co="wyczysc">Wyczyść wyszukiwanie</button></div>`;
    if (s.filtr !== "dozrobienia") return `<div class="pusto">${ikona("inbox", "icon-xl text-muted")}<p>Brak spraw w tym widoku.</p></div>`;
    const inne = ZAKLADKI.filter((z) => z.id !== s.tab && licznik(z.id)).map((z) => `<button type="button" class="btn btn-link btn-sm" data-co="zakladka" data-tab-id="${z.id}">${z.nazwa}: ${licznik(z.id)}</button>`);
    return `<div class="pusto">${ikona("check-check", "icon-xl dobrze")}<p class="font-medium">Wszystko odpisane. Nowe wiadomości sprawdzamy co 15 minut (7:00–21:00).</p>
      <button type="button" class="btn btn-link btn-sm" data-co="filtr" data-filtr="wszystkie">Wszystkie z 30 dni</button>
      ${inne.length ? `<p class="text-sm text-muted row">Czekają jeszcze: ${inne.join("")}</p>` : ""}</div>`;
  }

  function znakPilnosci(w) {
    if (F.pilnaReklamacja(w)) return `<span title="Termin decyzji za 3 dni lub mniej">${ikona("circle-alert", "zle")}<span class="tylko-czytnik">Pilne: termin decyzji</span></span>`;
    if (dyskusja24h(w)) return `<span title="Termin pierwszej odpowiedzi">${ikona("clock", "ostrz")}<span class="tylko-czytnik">Termin pierwszej odpowiedzi</span></span>`;
    if (w.stan === "przypomnienie" && w.przypomnienie?.data <= F.DZIS) return `<span title="Przypomnienie na dziś">${ikona("bell", "niebieska")}<span class="tylko-czytnik">Przypomnienie na dziś</span></span>`;
    return "";
  }
  function stanKomorka(w) {
    let t = STAN[w.stan];
    if (w.stan === "przypomnienie" && w.przypomnienie) t += ` ${w.przypomnienie.data <= F.DZIS ? "na dziś" : dzienTyg(w.przypomnienie.data)}`;
    const extra = dyskusja24h(w) ? `<span class="podpis ostrz-tekst">odpowiedz do ${dzienTyg(w.termin24h)}, ${godz(w.termin24h)}</span>` : "";
    const nota = w.notatka ? `<span class="podpis notatka-skrot" title="${txt(w.notatka.tekst)}">${ikona("sticky-note", "icon-sm")}${txt(w.notatka.tekst)}</span>` : "";
    return `<span class="badge ${w.stan === "do_odpowiedzi" ? "" : "badge-outline"}">${t}</span>${extra}${nota}`;
  }
  function odpowiedzKomorka(w) {
    const p = w.propozycja;
    if (!p || w.stan === "zakonczone") return '<span class="text-muted">—</span>';
    const m = {
      gotowa: [ikona("sparkles", "icon-sm"), `Gotowa${p.wariant && !p.wariant.startsWith("C") ? ` · ${p.wariant}` : ""}`],
      bez_szablonu: [ikona("sparkles", "icon-sm"), "Gotowa · bez szablonu"],
      pytania: [ikona("circle-alert", "icon-sm niebieska"), `Pytania AI (${p.pytania?.length})`],
      wybor: [ikona("list-checks", "icon-sm niebieska"), "Wybierz wariant"],
      generowanie: [ikona("loader-circle", "icon-sm obrot"), "AI przygotowuje"],
      blad: [ikona("triangle-alert", "icon-sm ostrz"), "Błąd AI"],
      limit: [ikona("circle-stop", "icon-sm"), "Limit AI"],
    }[p.stan];
    return `<span class="row gap-1">${m[0]}${m[1]}</span>`;
  }
  function wiersz(w) {
    const of = OF(w), z = ZAM(w);
    return `<tr data-co="otworz" data-id="${w.id}"${w.id === s.otwarty ? ' data-state="selected"' : ""}>
      <td class="kol-ikona">${znakPilnosci(w)}</td>
      <td><button type="button" class="link-wiersz" data-co="otworz" data-id="${w.id}" data-f="w-${w.id}">${txt(w.login)}</button>${w.otwartyPrzez ? `<span class="podpis">${ikona("user", "icon-sm")}${w.otwartyPrzez} ma otwarty</span>` : ""}</td>
      <td class="kol-temat"><span class="font-medium">${txt(w.temat)}</span><span class="podpis">${txt(w.powod)}</span></td>
      <td class="kol-oferta"><span class="ucinaj" title="${txt(of?.nazwa ?? "")}">${of ? txt(of.nazwa) : "—"}</span>${z ? `<span class="podpis">zam. ${z.numer}</span>` : ""}</td>
      <td>${kiedy(w.ostatnia.kiedy)}<span class="podpis">${w.ostatnia.od === "kupujacy" ? "od kupującego" : "od nas"}</span></td>
      <td class="kol-stan">${stanKomorka(w)}</td>
      <td>${odpowiedzKomorka(w)}</td></tr>`;
  }
  function pasekTerminu(r, pilny) {
    const minelo = Math.max(0, Math.min(14, F.dni(r.zlozono, F.DZIS)));
    return `<span class="pasek-terminu${pilny ? " pilny" : ""}" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i${i < minelo ? ' class="minal"' : ""}></i>`).join("")}</span>`;
  }
  function terminKomorka(w) {
    const r = w.reklamacja;
    if (w.stan === "zakonczone") return `<span class="text-muted">${dzien(r.termin)}</span>`;
    if (r.decyzja) return `<span class="text-muted">${dzien(r.termin)} · decyzja wysłana</span>`;
    const n = ileDni(r.termin), pilny = F.pilnaReklamacja(w);
    return `<span class="termin${pilny ? " zle" : ""}">${pilny ? ikona("circle-alert", "icon-sm") : ""}<b>${dzienTyg(r.termin)}</b> · ${zaDni(n)}</span>${pasekTerminu(r, pilny)}`;
  }
  function decyzjaKomorka(w) {
    const r = w.reklamacja;
    if (r.czesciowa) return `<span class="row gap-1 ostrz-tekst">${ikona("triangle-alert", "icon-sm")}Odesłanie bez decyzji</span>`;
    if (r.decyzja) return `Uznana: ${r.decyzja.rozwiazanie.toLowerCase()}<span class="podpis">${dzien(r.decyzja.kiedy)}</span>`;
    if (r.odeslanie) return `Czeka na odesłanie<span class="podpis">${r.odeslanie.sposob}</span>`;
    return '<span class="text-muted">brak</span>';
  }
  function wierszReklamacji(w) {
    const z = ZAM(w), r = w.reklamacja;
    const ostrz = w.stan === "rozwiazane" && F.pilnaReklamacja(w) ? `<span class="podpis zle">${ikona("triangle-alert", "icon-sm")}bez decyzji w Allegro</span>` : "";
    return `<tr data-co="otworz" data-id="${w.id}">
      <td class="kol-ikona">${znakPilnosci(w)}</td>
      <td><button type="button" class="link-wiersz" data-co="otworz" data-id="${w.id}" data-f="w-${w.id}">${txt(w.login)}</button></td>
      <td class="kol-temat"><span class="font-medium">${txt(w.temat)}</span><span class="podpis">oczekuje: ${txt(r.oczekiwanie.toLowerCase())}</span></td>
      <td>${z ? `zam. ${z.numer}` : "—"}<span class="podpis">${z ? `${z.pozycje[0].cena}${z.smart ? " · Smart!" : ""}` : ""}</span></td>
      <td>${dzien(r.zlozono)}</td>
      <td class="kol-termin">${terminKomorka(w)}</td>
      <td>${decyzjaKomorka(w)}</td>
      <td class="kol-stan">${stanKomorka(w)}${ostrz}</td></tr>`;
  }

  // ---------- Sprawa ----------

  function nawigacja(w) {
    const i = s.kolejka.indexOf(w.id);
    const poprz = i > 0 ? s.kolejka[i - 1] : null;
    const nast = s.kolejka.slice(i + 1).find((id) => W(id)) ?? null;
    const nazwaFiltra = { dozrobienia: "do zrobienia", wszystkie: "z 30 dni", nierozwiazane: "nierozwiązanych", zakonczone: "zakończonych" }[s.filtr];
    const z = zak(w.zakladka);
    return `<nav class="nawigacja" aria-label="Kolejka spraw">
        <button type="button" class="btn btn-ghost btn-sm" data-co="lista" data-f="lista">${ikona("arrow-left")}Lista</button>
        <span class="text-sm text-muted">${z.nazwa} · sprawa <b class="tekst">${i + 1} z ${s.kolejka.length}</b> ${nazwaFiltra}</span>
        <span class="grow"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-co="otworz" data-id="${poprz ?? ""}" ${poprz ? "" : "disabled"}>${ikona("chevron-left")}Poprzednia</button>
        <button type="button" class="btn btn-ghost btn-sm" data-co="otworz" data-id="${nast ?? ""}" ${nast ? "" : "disabled"}>Następna${ikona("chevron-right")}</button>
      </nav>`;
  }

  function sprawa(w) {
    przygotuj(w);
    const msg = w.zakladka === "wiadomosci" && !w._po && w.stan !== "zakonczone";
    return `<header class="sprawa-gora">
        <div class="grow"><h2 class="text-xl font-medium">${txt(w.login)} · ${txt(w.temat)}</h2>
          <p class="text-sm text-muted">${txt(w.powod)}${w.powodKod && w.zakladka === "dyskusje" && w.zrodlo === "messaging" ? ` (${w.powodKod})` : ""} · w Allegro: ${txt(w.allegroStatus)}</p></div>
        ${msg ? `<button type="button" class="btn btn-ghost btn-sm" data-co="nie-wymaga">${ikona("check")}Nie wymaga odpowiedzi</button><button type="button" class="btn btn-ghost btn-sm" data-co="przypomnij-pokaz" aria-expanded="${Boolean(w._przypomnij)}">${ikona("bell")}Przypomnij</button>` : ""}
        <span class="badge ${w.stan === "do_odpowiedzi" ? "" : "badge-outline"}">${STAN[w.stan]}${w.stan === "przypomnienie" && w.przypomnienie ? ` ${dzienTyg(w.przypomnienie.data)}` : ""}</span>
      </header>
      ${msg && w._przypomnij ? `<div class="przypomnij-panel">${przypomnijWybor(w)}</div>` : ""}
      ${w.otwartyPrzez ? `<p class="info-linia">${ikona("user")}<span><b>${w.otwartyPrzez} ma otwarty ten wątek.</b> Możesz odpowiadać, ale sprawdź, czy nie piszecie jednocześnie.</span></p>` : ""}
      ${dyskusja24h(w) ? `<p class="info-linia ostrz-ramka">${ikona("clock")}<span>Pierwsza odpowiedź do <b>${dzienTyg(w.termin24h)}, ${godz(w.termin24h)}</b> (24 h robocze). Potem może włączyć się Allegro.</span></p>` : ""}
      ${w.reklamacja ? osReklamacji(w) : ""}
      ${w.notatka || (w.stan === "przypomnienie" && w.przypomnienie) ? notatkaPas(w) : ""}
      <div class="sprawa-siatka">
        <section class="kol kol-rozmowa" aria-labelledby="h-rozmowa">${rozmowa(w)}</section>
        <section class="kol kol-odp" aria-labelledby="h-odp">${kolumnaOdpowiedzi(w)}</section>
        <aside class="kol kol-dane" aria-labelledby="h-dane">${dane(w)}</aside>
      </div>`;
  }

  function notatkaPas(w) {
    const dzis = w.stan === "przypomnienie" && w.przypomnienie?.data <= F.DZIS;
    const n = w.notatka;
    return `<div class="notatka-pas${dzis ? " dzis" : ""}">${ikona(dzis ? "bell" : "sticky-note")}<div class="grow">
      ${dzis ? `<p class="font-medium">Przypomnienie na dziś</p>` : w.stan === "przypomnienie" ? `<p class="font-medium">Przypomnienie ${dzienTyg(w.przypomnienie.data)}, 7:00</p>` : ""}
      ${n ? `<p><span class="text-muted">Notatka do wątku (${txt(n.kto)}, ${kiedy(n.kiedy)}):</span> ${txt(n.tekst)}</p>` : ""}</div></div>`;
  }

  function osReklamacji(w) {
    const r = w.reklamacja;
    const pilny = F.pilnaReklamacja(w);
    const zakres = 14, minelo = Math.max(0, Math.min(zakres, F.dni(r.zlozono, F.DZIS)));
    const pkt = (iso) => `${(100 * Math.max(0, Math.min(zakres, F.dni(r.zlozono, iso.slice(0, 10))))) / zakres}%`;
    const zdarzenia = [
      { iso: r.zlozono, t: `Złożona ${dzien(r.zlozono)}`, ok: true },
      r.odeslanie ? { iso: r.odeslanie.kiedy, t: `Odesłanie: ${r.odeslanie.sposob.toLowerCase()}`, ok: true } : null,
      r.decyzja ? { iso: r.decyzja.kiedy, t: `Decyzja: ${r.decyzja.rozwiazanie.toLowerCase()}`, ok: true } : null,
    ].filter(Boolean);
    const ostrz = w.stan === "zakonczone" || r.decyzja ? "" : pilny
      ? `<p class="os-ostrz zle" role="alert">${ikona("circle-alert")}<span><b>Termin decyzji ${dzienTyg(r.termin)}, ${zaDni(ileDni(r.termin))}.</b> Brak decyzji do tego dnia oznacza uznanie reklamacji${w.stan === "rozwiazane" ? ". Sprawa jest oznaczona jako rozwiązana, ale decyzji w Allegro nie ma" : ""}.</span></p>`
      : `<p class="text-sm text-muted">Termin decyzji ${dzienTyg(r.termin)}, ${zaDni(ileDni(r.termin))}. Brak decyzji oznacza uznanie.</p>`;
    return `<div class="os${pilny ? " pilna" : ""}">
      <div class="os-tor" role="img" aria-label="Reklamacja złożona ${dzien(r.zlozono)}, dziś ${dzien(F.DZIS)}, termin decyzji ${dzien(r.termin)}">
        <span class="os-postep" style="width:${(100 * minelo) / zakres}%"></span>
        ${zdarzenia.map((e) => `<span class="os-pkt" style="left:${pkt(e.iso)}" title="${txt(e.t)}"></span>`).join("")}
        ${w.stan !== "zakonczone" ? `<span class="os-dzis" style="left:${(100 * minelo) / zakres}%"><span>dziś</span></span>` : ""}
      </div>
      <div class="os-opis"><span>${zdarzenia.map((e) => `${ikona("check", "icon-sm dobrze")}${txt(e.t)}`).join(" · ")}${r.decyzja ? "" : ` · ${ikona("minus", "icon-sm")}decyzja: brak`}</span><span class="os-termin${pilny ? " zle" : ""}">termin ${dzien(r.termin)}</span></div>
      ${ostrz}
      <p class="text-sm"><span class="text-muted">Kupujący oczekuje:</span> ${txt(r.oczekiwanie)} · <span class="text-muted">podstawa:</span> ${txt(r.podstawa)}</p>
    </div>`;
  }

  function rozmowa(w) {
    const wiad = w.wiadomosci.map((m) => {
      const kto = m.od === "kupujacy" ? w.login : m.od === "allegro" ? "Allegro" : m.kto === "Ty" ? "Ty" : m.kto;
      const zal = (m.zalaczniki ?? []).map((a) => `<button type="button" class="zalacznik" data-co="notka" data-t="W aplikacji: podgląd pliku ${txt(a.nazwa)} z Allegro.">${ikona(a.typ === "pdf" ? "file-text" : "image")}${txt(a.nazwa)}<span class="text-muted">${a.rozmiar}</span></button>`).join("");
      return `<li class="msg msg-${m.od}${m._nowa ? " msg-nowa" : ""}"><p class="msg-kto"><b>${txt(kto)}</b><span>${kiedy(m.kiedy)}</span>${m._nowa ? '<span class="badge">nowa</span>' : ""}</p><p class="msg-tekst">${txt(m.tekst)}</p>${zal ? `<div class="row wrap gap-1">${zal}</div>` : ""}</li>`;
    }).join("");
    return `<h3 class="kol-tytul" id="h-rozmowa">Rozmowa</h3><ol class="rozmowa">${wiad}</ol><p class="text-xs text-muted">Pobrano z Allegro przy otwarciu, ${godz(F.TERAZ)}.</p>`;
  }

  // ---------- Kolumna „Odpowiedź” ----------

  function kolumnaOdpowiedzi(w) {
    const tyt = `<h3 class="kol-tytul" id="h-odp">${w.zakladka === "reklamacje" ? "Decyzja i odpowiedź" : "Odpowiedź"}</h3>`;
    if (w.stan === "zakonczone") return `${tyt}<div class="karta-odp"><p class="row font-medium">${ikona("lock")}Sprawa zakończona w Allegro</p><p class="text-sm text-muted">Allegro zamknęło sprawę${w.wiadomosci.at(-1).od === "allegro" ? ` ${dzien(w.wiadomosci.at(-1).kiedy)}: ${txt(w.wiadomosci.at(-1).tekst)}` : ""}. Odpowiedzieć już się nie da. Jeśli kupujący napisze nową wiadomość, pojawi się jako nowy wątek.</p></div>`;
    if (w._po) return tyt + domkniecie(w);
    if (w.zakladka === "reklamacje") return tyt + kolumnaReklamacji(w);
    return tyt + edytor(w);
  }

  function zrodloPropozycji(w) {
    const p = w.propozycja;
    if (!p) return "";
    if (w._poPytaniach) return `<p class="zrodlo">${ikona("info", "icon-sm")}<span>Na podstawie Twoich odpowiedzi: ${w._odp.filter(Boolean).map((o) => `„${txt(o)}”`).join(", ")}. <button type="button" class="btn-link-maly" data-co="zmien-odp">Zmień odpowiedzi</button></span></p>`;
    if (p.stan === "bez_szablonu") return `<p class="zrodlo"><span class="badge badge-outline">Bez szablonu</span><span>${txt(p.uzasadnienie)}</span></p>`;
    const t = szablon(p.szablon);
    const vid = w._wariant ?? p.wariant;
    const v = wariant(p.szablon, vid);
    const skad = w._wariant
      ? `wybór: Ty (${vid}). <button type="button" class="btn-link-maly" data-co="zmien-wariant">Zmień wariant</button>`
      : p.skad === "dane" ? txt(p.uzasadnienie) : `wybierz wariant`;
    return `<div class="zrodlo"><span class="badge badge-outline">Szablon ${t.id} · ${txt(t.nazwa)}</span>${v ? `<span class="badge badge-outline">Wariant ${v.id} · ${txt(v.nazwa)}</span>` : ""}
      <p class="zrodlo-skad">${ikona(p.skad === "dane" && !w._wariant ? "check" : "user", "icon-sm")}<span>${skad}${ZWRACANIE[w.id] ? `. Zwracanie się: ${ZWRACANIE[w.id]}` : ""}</span></p></div>`;
  }

  function poleOdpowiedzi(w, opcje = {}) {
    const wart = wartosci(w);
    return `<div class="pole-odp"><div class="lustro textarea" aria-hidden="true" data-lustro="${w.id}">${oznacz(w._tekst, wart)}</div>
      <textarea class="textarea" id="odp-${w.id}" data-pole="tekst" data-id="${w.id}" data-f="tekst" maxlength="2000" aria-label="Odpowiedź do ${txt(w.login)}" placeholder="${txt(opcje.placeholder ?? "Napisz odpowiedź")}" ${w._wysylanie ? "readonly" : ""}>${txt(w._tekst)}</textarea></div>
      <div class="pod-polem"><span data-zmiana="${w.id}">${statusEdycji(w)}</span><span data-znaki="${w.id}">${w._tekst.length} / 2000</span></div>
      ${w._zal.length ? `<div class="row wrap gap-1">${w._zal.map((a, i) => `<span class="zalacznik">${ikona("image")}${a}<button type="button" class="btn btn-ghost btn-icon mini" data-co="usun-zal" data-i="${i}" aria-label="Usuń załącznik ${a}">${ikona("x")}</button></span>`).join("")}</div>` : ""}`;
  }
  function statusEdycji(w) {
    if (!w._bazowy) return w._tekst ? "Piszesz bez propozycji" : "";
    return w._tekst === w._bazowy ? "Propozycja bez zmian" : `${ikona("pencil", "icon-sm")}Zmieniono propozycję`;
  }
  function ostrzezenieWartosci(w) {
    const b = brakujace(w);
    if (!w._tekst || !b.length) return "";
    return `<p class="ostrz-wartosci" role="status">${ikona("triangle-alert")}<span>W tekście nie ma wartości z danych: ${b.map(([k, v]) => `<b>${txt(v)}</b> (${POLE[k] ?? k})`).join(", ")}. Sprawdź przed wysłaniem.</span></p>`;
  }

  function edytor(w) {
    const p = w.propozycja;
    const gen = w._gen || p?.stan === "generowanie";
    let gora = "", pole = true, akcjeAI = Boolean(p) && !["limit", "generowanie"].includes(p?.stan) && !w._reczny;
    if (gen) {
      gora = `<p class="ai-pasek" role="status">${ikona("loader-circle", "obrot")}<span>AI przygotowuje odpowiedź. Możesz pisać od razu: gotowa propozycja nie zastąpi Twojego tekstu.</span></p>`;
      akcjeAI = false;
    } else if (!p) {
      gora = `<div class="ai-brak"><p class="text-sm text-muted">Propozycji nie ma, bo ostatnia wiadomość jest od nas.</p><button type="button" class="btn btn-sm" data-co="przygotuj-nowa">${ikona("sparkles")}Przygotuj propozycję</button></div>`;
    } else if (p.stan === "pytania" && !w._poPytaniach && !w._reczny) {
      return pytania(w) + stopka(w, false);
    } else if (p.stan === "wybor" && !w._wariant && !w._reczny) {
      return wyborWariantu(w) + stopka(w, false);
    } else if (p.stan === "blad") {
      gora = `<div class="alert alert-ostrz" role="alert">${ikona("triangle-alert")}<div class="grow"><p class="font-medium">Nie udało się przygotować odpowiedzi</p><p class="text-sm">${txt(p.powod)} Napisz ręcznie albo spróbuj jeszcze raz.</p><button type="button" class="btn btn-sm w-alercie" data-co="generuj">${ikona("refresh-cw")}Wygeneruj ponownie</button></div></div>`;
      akcjeAI = false;
    } else if (p.stan === "limit") {
      gora = `<div class="alert" role="status">${ikona("circle-stop")}<div class="grow"><p class="font-medium">Limit AI wyczerpany</p><p class="text-sm text-muted">Napisz odpowiedź ręcznie. Wysyłka działa normalnie.</p></div></div>`;
    } else gora = zrodloPropozycji(w);
    if (w._czekaPropozycja) gora += `<p class="ai-pasek">${ikona("sparkles")}<span>Propozycja gotowa, ale już piszesz.</span><button type="button" class="btn btn-sm" data-co="wstaw-propozycje">Wstaw propozycję</button></p>`;
    if (w._nieaktualna) gora += `<p class="ai-pasek">${ikona("info")}<span>Propozycja odpowiada na poprzednią wiadomość kupującego.</span><button type="button" class="btn btn-sm" data-co="generuj">${ikona("refresh-cw")}Wygeneruj ponownie</button></p>`;
    const ai = akcjeAI ? `<div class="row wrap gap-1 akcje-ai">
        <button type="button" class="btn btn-ghost btn-sm" data-co="generuj">${ikona("refresh-cw")}Wygeneruj ponownie</button>
        <button type="button" class="btn btn-ghost btn-sm" data-co="popraw" aria-expanded="${Boolean(w._popraw)}">${ikona("wand-sparkles")}Popraw promptem</button></div>
      ${w._popraw ? `<div class="popraw"><label class="label" for="popraw-${w.id}">Co poprawić?</label><div class="row"><input class="input" id="popraw-${w.id}" data-pole="popraw" data-f="popraw" placeholder="np. krócej, bez drugiego akapitu" value="${txt(w._poprawTekst ?? "")}"><button type="button" class="btn btn-sm" data-co="popraw-wyslij">Popraw</button></div></div>` : ""}` : "";
    return `${gora}${ai}${pole ? poleOdpowiedzi(w, { placeholder: gen ? "AI przygotowuje odpowiedź, możesz pisać od razu" : "Napisz odpowiedź" }) : ""}${stopka(w, true)}`;
  }

  function pytania(w) {
    const p = w.propozycja;
    return `<div class="pytania"><p class="row font-medium">${ikona("circle-alert", "niebieska")}AI potrzebuje odpowiedzi, zanim przygotuje tekst</p>
      <p class="text-sm text-muted">Powód: ${txt(p.uzasadnienie)}.</p>
      ${p.pytania.map((q, i) => `<div class="field"><label class="label" for="pyt-${w.id}-${i}">${txt(q.pytanie)}</label><input class="input" id="pyt-${w.id}-${i}" data-pole="odp" data-i="${i}" data-f="pyt-${i}" placeholder="np. ${txt(q.przyklad)}" value="${txt(w._odp[i])}"${w._bladPytan && i === 0 ? ' aria-invalid="true" aria-describedby="pyt-blad"' : ""}></div>`).join("")}
      ${w._bladPytan ? '<p class="field-error zle" id="pyt-blad">Odpowiedz przynajmniej na pierwsze pytanie.</p>' : ""}
      <div class="row gap-2"><button type="button" class="btn btn-important btn-sm" data-co="przygotuj">${ikona("sparkles")}Przygotuj odpowiedź</button><button type="button" class="btn btn-ghost btn-sm" data-co="recznie">Napiszę sam</button></div></div>`;
  }

  function wyborWariantu(w) {
    const p = w.propozycja;
    const t = szablon(p.szablon);
    return `<fieldset class="warianty"><legend class="font-medium">Szablon ${t.id} · ${txt(t.nazwa)}: wybierz wariant</legend>
      <p class="text-sm text-muted">Danych nie wystarczy do wyboru: ${txt(p.uzasadnienie.replace(/\. Wybierz wariant$/, ""))}.</p>
      ${p.warianty.map((v) => { const wr = WARUNKI[v.id]; return `<label class="wariant-karta"><input type="radio" class="radio" name="wariant-${w.id}" value="${v.id}" data-co="wariant" data-f="wariant-${v.id}">
        <span class="grow"><span class="font-medium">${v.id} · ${txt(v.nazwa)}</span>
        ${wr ? `<span class="warunek ${wr.ok ? "dobrze" : "ostrz-tekst"}">${ikona(wr.ok ? "check" : "triangle-alert", "icon-sm")}${txt(wr.tekst)}</span>` : ""}
        <span class="podglad-tekstu">${oznacz(v.tekst, p.wartosci).trim()}</span></span></label>`; }).join("")}
      <button type="button" class="btn btn-ghost btn-sm" data-co="recznie">Napiszę sam</button></fieldset>`;
  }

  function stopka(w, wysylka) {
    const starsza = w.zakladka === "dyskusje" && w.zrodlo === "issues";
    const bladW = w._blad ? `<div class="alert alert-zle" role="alert">${ikona("triangle-alert")}<div class="grow"><p class="font-medium">Nie udało się wysłać</p><p class="text-sm">${txt(w._blad)}</p><button type="button" class="btn btn-sm w-alercie" data-co="wyslij" data-f="ponow">${ikona("refresh-cw")}Spróbuj ponownie</button></div></div>` : "";
    const konczenie = w._konczenie ? `<div class="konczenie" role="group" aria-label="Prośba o zakończenie">
        <p class="text-sm">Wyślemy tekst z pola razem z prośbą o zakończenie dyskusji (<span class="mono">END_REQUEST</span>). Kupujący zdecyduje, czy ją zakończyć.</p>
        <div class="row gap-2 end"><button type="button" class="btn btn-sm" data-co="konczenie-anuluj">Anuluj</button><button type="button" class="btn btn-important btn-sm" data-co="wyslij" data-tryb="koniec" ${w._tekst.trim() ? "" : "disabled"}>${ikona("send")}Wyślij z prośbą o zakończenie</button></div></div>` : "";
    const lewe = [
      wysylka ? `<button type="button" class="btn btn-ghost btn-sm" data-co="dolacz">${ikona("paperclip")}Dołącz plik</button>` : "",
      starsza && wysylka && !w._konczenie ? `<button type="button" class="btn btn-ghost btn-sm" data-co="konczenie">${ikona("circle-check")}Poproś o zakończenie</button>` : "",
    ].join("");
    return `${bladW}${wysylka ? `<div data-ostrz="${w.id}">${ostrzezenieWartosci(w)}</div>` : ""}${konczenie}
      <div class="stopka-odp"><div class="row wrap gap-1">${lewe}</div>
        ${wysylka && !w._konczenie ? `<button type="button" class="btn btn-important" data-co="wyslij" data-f="wyslij" data-wyslij="${w.id}" ${w._tekst.trim() && !w._wysylanie ? "" : "disabled"}>${w._wysylanie ? `${ikona("loader-circle", "obrot")}Wysyłanie` : `${ikona("send")}Wyślij`}</button>` : ""}</div>`;
  }

  function przypomnijWybor(w, opcje = {}) {
    return `<div class="przypomnij">
      <div class="field"><label class="label" for="nota-${w.id}">Notatka do wątku <span class="text-muted">(opcjonalnie, widać ją w wątku i na liście)</span></label>
        <textarea class="textarea nota" id="nota-${w.id}" data-pole="nota" data-f="nota" maxlength="500" placeholder="np. czekamy na odpowiedź DPD">${txt(w._nota ?? "")}</textarea></div>
      <div class="row wrap gap-2 wybory">
        ${opcje.rozwiazane ? `<button type="button" class="btn btn-important btn-sm" data-co="oznacz" data-jak="rozwiazane" data-f="rozwiazane">${ikona("check")}Rozwiązane</button><span class="text-sm text-muted lub">albo przypomnij:</span>` : '<span class="text-sm text-muted">Przypomnij:</span>'}
        <button type="button" class="btn btn-sm" data-co="oznacz" data-jak="przypomnienie" data-data="${JUTRO}">${ikona("bell")}Jutro, ${dzienTyg(JUTRO)}</button>
        <button type="button" class="btn btn-sm" data-co="oznacz" data-jak="przypomnienie" data-data="${ZA2}">${ikona("bell")}Za 2 dni robocze, ${dzienTyg(ZA2)}</button>
        <span class="row gap-1 data-wybor"><input type="date" class="input input-data" data-pole="data" min="${JUTRO}" value="${w._data ?? ""}" aria-label="Wybrana data przypomnienia"><button type="button" class="btn btn-sm" data-co="oznacz" data-jak="przypomnienie" data-data="wybrana" ${w._data ? "" : "disabled"}>${ikona("calendar")}Ustaw datę</button></span>
      </div>
      <p class="text-xs text-muted">Przypomnienie wraca o 7:00 w wybranym dniu.</p></div>`;
  }

  // ---------- Domknięcie ----------

  function domkniecie(w) {
    const msg = w.zakladka === "wiadomosci";
    const ost = [...w.wiadomosci].reverse().find((m) => m.od === "my");
    const linie = [];
    if (w._po === "wyslano") linie.push(`<li class="krok-ok">${ikona("circle-check", "dobrze")}<span><b>Wysłano ${godz(ost.kiedy)}${w._koniec ? " z prośbą o zakończenie dyskusji" : ""}.</b> ${msg ? "Wątek rozwiązany." : ""} <span class="text-muted">Do statystyki: ${w._wynik}${w.propozycja?.szablon ? `, szablon ${w.propozycja.szablon}${(() => { const v = wariant(w.propozycja.szablon, w._wariant ?? w.propozycja.wariant); return v ? ` (${v.id.startsWith("C-") ? v.nazwa.toLowerCase() : v.id})` : ""; })()}` : ""}.</span></span></li>`);
    if (w._po === "nie_wymaga") linie.push(`<li class="krok-ok">${ikona("circle-check", "dobrze")}<span><b>Oznaczono: nie wymaga odpowiedzi.</b> Wątek wróci, gdy kupujący napisze.</span><button type="button" class="btn btn-ghost btn-sm" data-co="cofnij">${ikona("undo-2")}Cofnij</button></li>`);
    if (w.zakladka === "reklamacje") linie.push(...krokiReklamacji(w));
    const oznaczone = w._oznaczenie;
    let dalej;
    if (oznaczone) {
      dalej = `<li class="krok-ok">${ikona("circle-check", "dobrze")}<span><b>${oznaczone}</b>${w._nota ? ` Notatka: „${txt(w._nota)}”.` : ""}${w.zakladka === "reklamacje" && zwrotNiezlecony(w) ? ` <span class="ostrz-tekst">Zwrot wpłaty nadal niezlecony.</span>` : ""}</span><button type="button" class="btn btn-ghost btn-sm" data-co="cofnij">${ikona("undo-2")}Cofnij</button></li>`;
    } else if (w._po === "nie_wymaga") {
      dalej = "";
    } else if (msg) {
      dalej = w._przypomnij ? `<li class="krok">${przypomnijWybor(w)}</li>` : `<li class="krok">${ikona("bell", "text-muted")}<span class="grow text-sm text-muted">Przypomnienie jest opcjonalne.</span><button type="button" class="btn btn-ghost btn-sm" data-co="przypomnij-pokaz">Przypomnij</button></li>`;
    } else if (w._autoPrzypomnienie) {
      dalej = `<li class="krok-ok">${ikona("bell", "niebieska")}<span><b>Przypomnienie ${dzienTyg(w.przypomnienie.data)}, 7:00</b>, 2 dni robocze przed terminem decyzji. Notatka: „${txt(w.przypomnienie.notatka)}”.</span></li>`;
    } else {
      dalej = `<li class="krok krok-wybor"><p class="font-medium">Co dalej z tą sprawą?</p>${przypomnijWybor(w, { rozwiazane: true })}</li>`;
    }
    const nast = nastepnaId();
    const bezWyboru = !oznaczone && !msg && !w._autoPrzypomnienie && w._po !== "nie_wymaga";
    return `<div class="domkniecie"><p class="kol-podtytul">Domknięcie</p><ol class="kroki">${linie.join("")}${dalej}</ol>
      <div class="stopka-odp">${bezWyboru ? `<p class="text-xs text-muted">Bez wyboru sprawa zostaje „Do odpowiedzi” i wraca na listę.</p>` : "<span></span>"}
        <button type="button" class="btn ${bezWyboru ? "" : "btn-important"}" data-co="nastepna" data-f="nastepna">${nast ? `Następna sprawa: ${txt(W(nast).login)}` : "Wróć do listy"}${ikona("arrow-right")}</button></div></div>`;
  }

  const zwrotNiezlecony = (w) => { const r = w.reklamacja; return r?.decyzja && /zwrot/i.test(r.decyzja.rozwiazanie) && !w._zwrot && w.zwrotWplaty?.mozliwy !== false; };

  function krokiReklamacji(w) {
    const r = w.reklamacja, out = [];
    if (r.decyzja) out.push(`<li class="krok-ok">${ikona("circle-check", "dobrze")}<span><b>Reklamacja uznana ${kiedy(r.decyzja.kiedy)}:</b> ${r.decyzja.rozwiazanie.toLowerCase()}${r.decyzja.kwota ? ` ${r.decyzja.kwota}` : ""}. Odesłanie: ${(r.odeslanie?.sposob ?? "Nie prosimy o odesłanie").toLowerCase()}.</span></li>`);
    else if (r.odeslanie) out.push(`<li class="krok-ok">${ikona("circle-check", "dobrze")}<span><b>Prośba o odesłanie wysłana ${kiedy(r.odeslanie.kiedy)}:</b> ${r.odeslanie.sposob.toLowerCase()}. Decyzja po otrzymaniu butów, najpóźniej ${dzienTyg(r.termin)}.</span></li>`);
    if (r.decyzja && /zwrot/i.test(r.decyzja.rozwiazanie)) {
      const kw = r.decyzja.kwota ?? w.zwrotWplaty?.kwota ?? ZAM(w).pozycje[0].cena;
      if (w.zwrotWplaty?.mozliwy === false) out.push(`<li class="krok">${ikona("info", "niebieska")}<span class="grow"><b>Zwrot wpłaty ${kw}</b><span class="podpis">${txt(w.zwrotWplaty.powod)}</span></span><button type="button" class="btn btn-sm" data-co="notka" data-t="W aplikacji: otwiera zwrot tego zamówienia w Sales Center w nowej karcie. W makiecie bez połączenia z Allegro.">${ikona("external-link")}Zwrot w Sales Center</button></li>`);
      else if (w._zwrot) out.push(`<li class="krok-ok">${ikona("circle-check", "dobrze")}<span><b>Zwrot wpłaty ${kw} zlecony ${godz(F.TERAZ)}.</b> Stan zwrotu w „Zwroty”.</span></li>`);
      else out.push(`<li class="krok">${ikona("circle-alert", "ostrz")}<span class="grow"><b>Zwrot wpłaty ${kw}</b><span class="podpis">Uznanie nie przelewa pieniędzy. Zwrot to osobny krok.</span></span><button type="button" class="btn btn-important btn-sm" data-co="zwrot" data-f="zwrot">Zwróć wpłatę</button></li>`);
    }
    return out;
  }

  function kolumnaReklamacji(w) {
    const r = w.reklamacja;
    if (r.czesciowa) return dokoncz(w);
    if (r.decyzja || r.odeslanie) return domkniecie(w);
    const p = w.propozycja;
    const t = p ? szablon(p.szablon) : null;
    return `<div class="decyzja-karta"><p class="text-sm">Reklamację uznajesz tutaj razem z wiadomością. Odrzucenie tylko w Sales Center.</p>
      ${p ? `<p class="zrodlo-skad">${ikona("sparkles", "icon-sm")}<span>Propozycja AI: szablon ${t.id} · ${txt(t.nazwa)}. ${t.id === "D" ? `${txt(p.uzasadnienie.replace(/^szablon D: /, ""))}. ` : ""}Rozwiązanie i odesłanie wybierasz w oknie uznania.</span></p>` : ""}
      <button type="button" class="btn btn-important" data-co="uznaj-otworz" data-f="uznaj-otworz">${ikona("circle-check")}Uznaj reklamację</button></div>
      <details class="bez-decyzji"${w._bezDecyzji ? " open" : ""}><summary data-co="bez-decyzji">Wiadomość bez decyzji (np. prośba o zdjęcie)</summary>${w._bezDecyzji ? poleOdpowiedzi(w) + stopka(w, true) : ""}</details>`;
  }

  function dokoncz(w) {
    const r = w.reklamacja;
    return `<div class="alert alert-ostrz" role="alert">${ikona("triangle-alert")}<div class="grow"><p class="font-medium">Uznanie niedokończone</p>
      <ol class="kroki">
        <li class="krok-ok">${ikona("circle-check", "dobrze")}<span>Prośba o odesłanie wysłana ${kiedy(r.odeslanie.kiedy)}: ${r.odeslanie.sposob.toLowerCase()}.</span></li>
        <li class="krok">${ikona("circle-alert", "zle")}<span class="grow">Decyzja (uznana, wymiana) nie została wysłana: Allegro nie odpowiedziało.</span></li>
      </ol>
      <p class="text-sm text-muted">Przed wysłaniem sprawdzimy w Allegro, czy decyzja jednak nie przeszła. Drugiej nie wyślemy.</p></div></div>
      <div class="stopka-odp"><span></span><button type="button" class="btn btn-important" data-co="dokoncz" data-f="dokoncz" ${w._dokonczWToku ? "disabled" : ""}>${w._dokonczWToku ? `${ikona("loader-circle", "obrot")}Wysyłanie` : "Dokończ: wyślij decyzję"}</button></div>`;
  }

  // ---------- Kolumna „Dane” ----------

  function dane(w) {
    const wart = wartosci(w);
    const of = OF(w), z = ZAM(w);
    const wpisy = Object.entries(wart);
    const wstawione = wpisy.length && !w._po && w.zakladka !== "reklamacje" && w.stan !== "zakonczone" ? `<div class="dane-blok wstawione"><p class="dane-tytul">Wstawione z danych</p><ul data-wstawione="${w.id}">${wstawioneLista(w)}</ul></div>` : "";
    const zapytany = wart.rozmiar_docelowy ?? wart.rozmiar;
    const ofHtml = of ? `<div class="dane-blok"><p class="dane-tytul">Oferta</p><div class="oferta"><span class="foto">${F.foto(of.kolor)}</span><div><p class="text-sm font-medium">${txt(of.nazwa)}</p><p class="text-xs text-muted">${of.cena} · ${w.ofertaId}</p></div></div>
      <p class="text-xs text-muted rozm-op">Rozmiary i stan teraz</p><ul class="rozmiary">${Object.entries(of.rozmiary).map(([r, n]) => `<li class="${n ? "" : "zero"}${r === zapytany ? " zapytany" : ""}"><b>${r}</b><span>${n ? `${n} szt.` : "brak"}</span></li>`).join("")}</ul></div>` : "";
    const zHtml = z ? `<div class="dane-blok"><p class="dane-tytul">Zamówienie ${z.numer}</p>
      <p class="text-xs text-muted">${dzien(z.data)} · imię: ${z.imie}${z.smart ? " · Allegro Smart!" : ""}</p>
      <ul class="pozycje">${z.pozycje.map((p) => `<li><span class="grow">${txt(p.nazwa.split(" ").slice(0, 3).join(" "))}, rozm. <b>${p.rozmiar}</b></span><span class="kwota">${p.cena}</span><span class="podpis">${txt(p.status)}</span></li>`).join("")}</ul>
      ${z.wysylka ? `<p class="text-xs"><span class="text-muted">Wysyłka:</span> ${z.wysylka.przewoznik}, ${txt(z.wysylka.status)}${z.wysylka.kiedy ? ` (${dzien(z.wysylka.kiedy)})` : ""}<br><span class="mono numer">${z.wysylka.numer}</span></p>` : '<p class="text-xs text-muted">Bez wysyłki.</p>'}
      <p class="dane-pod">Zwroty wpłat z Allegro</p>${z.zwroty.length ? `<ul class="zwroty">${z.zwroty.map((r) => `<li><b class="kwota">${r.kwota}</b> · ${dzien(r.data)} · <span class="mono">${r.numer}</span><span class="podpis">${txt(r.czego)}</span></li>`).join("")}</ul>` : '<p class="text-xs text-muted">Brak zwrotów.</p>'}</div>` : '<div class="dane-blok"><p class="dane-tytul">Zamówienie</p><p class="text-xs text-muted">Wątek bez zamówienia: kupujący jeszcze nie kupił. Zwracanie się: „Państwo” albo bez zaimka.</p></div>';
    return `<h3 class="kol-tytul" id="h-dane">Dane</h3>${wstawione}${ofHtml}${zHtml}`;
  }
  function wstawioneLista(w) {
    const z = ZAM(w), of = OF(w);
    let poprzednie = "";
    return Object.entries(wartosci(w)).map(([k, v]) => {
      const jest = w._tekst ? w._tekst.includes(v) : null;
      const zw = z?.zwroty?.[0];
      const zrodlo = /zwrot/.test(k) ? (zw ? `zwrot ${zw.numer} w Allegro` : "zamówienie") : /rozmiar/.test(k) && of ? `oferta, stan ${of.rozmiary[v] ?? of.rozmiary[wartosci(w).rozmiar] ?? 0} szt.` : k === "sposob_odeslania" ? "wybór w oknie uznania" : "dane";
      const pokaz = zrodlo === poprzednie ? "jw." : zrodlo;
      poprzednie = zrodlo;
      return `<li><span class="w-nazwa">${POLE[k] ?? k}</span><mark>${txt(v)}</mark><span class="w-zrodlo">${pokaz}</span>${jest === null ? "" : jest ? `<span class="w-stan dobrze">${ikona("check", "icon-sm")}w tekście</span>` : `<span class="w-stan ostrz-tekst">${ikona("triangle-alert", "icon-sm")}brak w tekście</span>`}</li>`;
    }).join("");
  }

  // ---------- Okna ----------

  function oknoHtml() {
    const o = s.okno;
    if (!o) return "";
    if (o.typ === "nowa") {
      const w = W(o.id);
      return `<div class="dialog-overlay" data-co="tlo"><div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby="ok-t" aria-describedby="ok-o">
        <div class="dialog-header"><h2 class="dialog-title" id="ok-t">Od otwarcia wątku pojawiła się nowa wiadomość</h2></div>
        <div id="ok-o" class="dialog-description"><blockquote class="cytat"><p class="msg-kto"><b>${txt(w.login)}</b><span>${kiedy(NOWA_W1.kiedy)}</span></p><p>${txt(NOWA_W1.tekst)}</p></blockquote>
        <p>Twoja odpowiedź mogła tego nie uwzględniać.</p></div>
        <div class="dialog-footer"><button type="button" class="btn" data-co="nowa-wroc" data-f="okno-wroc">Wróć</button><button type="button" class="btn btn-important" data-co="nowa-wyslij">Wyślij mimo to</button></div></div></div>`;
    }
    if (o.typ === "zwrot") {
      const w = W(o.id), z = ZAM(w), r = w.reklamacja;
      const kw = r.decyzja.kwota ?? z.pozycje[0].cena;
      return `<div class="dialog-overlay" data-co="tlo"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="zw-t">
        <button type="button" class="dialog-close" data-co="zamknij" aria-label="Zamknij">${ikona("x")}</button>
        <div class="dialog-header"><h2 class="dialog-title" id="zw-t">Zwrot wpłaty</h2><p class="dialog-description">Zamówienie ${z.numer} · ${txt(w.login)}</p></div>
        <p class="mockup-note">Zarys istniejącego formularza zwrotu (src/modules/returns), otwartego z reklamacji z zamówieniem i kwotą. Jego wygląd się nie zmienia.</p>
        <div class="zarys-formularza"><div class="field"><span class="label">Pozycja</span><p class="text-sm">${txt(z.pozycje[0].nazwa)}, rozm. ${z.pozycje[0].rozmiar}</p></div>
          <div class="field"><label class="label" for="zw-k">Kwota</label><input class="input" id="zw-k" value="${kw}" readonly></div>
          <div class="field"><span class="label">Powód</span><p class="text-sm">Reklamacja uznana: ${txt(w.temat.toLowerCase())}</p></div>
          <i></i><i></i></div>
        <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij">Anuluj</button><button type="button" class="btn btn-important" data-co="zwrot-tak" data-f="zwrot-tak">Zwróć ${kw}</button></div></div></div>`;
    }
    if (o.typ === "uznaj") return oknoUznania();
    return "";
  }

  const FREE = "RETURN_ALLEGRO_FREE_RETURN", LABEL = "RETURN_REQUIRED_SELLER_LABEL", CUSTOM = "RETURN_REQUIRED_CUSTOM";
  const ROZW = [["zwrot", "Zwrot wpłaty"], ["wymiana", "Wymiana na nową parę"], ["czesciowy", "Częściowy zwrot"]];
  function otworzUznanie(w) {
    const d = w.propozycja?.szablon === "D";
    const oczek = { "Zwrot pieniędzy": "zwrot", Wymiana: "wymiana" }[w.reklamacja.oczekiwanie] ?? null;
    s.okno = { typ: "uznaj", id: w.id, szablon: d ? "D" : "C", rozw: d ? "zwrot" : oczek, kwota: "", odsyl: d, sposob: d && w.reklamacja.darmowyZwrot ? FREE : null, kiedy: "po", plik: false, edytowany: false, bledy: [], wysylanie: false };
    zloz();
  }
  function wiadomoscUznania(o, w) {
    const z = ZAM(w), cena = z.pozycje[0].cena, rozm = z.pozycje[0].rozmiar;
    const kwota = o.rozw === "czesciowy" ? (o.kwota ? zl(naLiczbe(o.kwota)) : "{kwota_czesciowa}") : cena;
    const sposob = { [FREE]: "z darmową etykietą zwrotną, którą wygenerują Państwo w szczegółach reklamacji w Allegro", [LABEL]: "z etykietą zwrotną z załącznika", [CUSTOM]: `na adres: ${ADRES}` }[o.sposob] ?? "{sposob_odeslania}";
    const sposobD = { [FREE]: "w szczegółach reklamacji w Allegro wygenerują Państwo darmową etykietę zwrotną", [LABEL]: "etykietę zwrotną przesyłamy w załączniku", [CUSTOM]: `prosimy o odesłanie butów na adres: ${ADRES}` }[o.sposob] ?? "{sposob_odeslania}";
    const pozniej = o.odsyl && o.kiedy === "po";
    if (o.szablon === "D") return `Dzień dobry,\n\nprzepraszamy za uszkodzenie. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni: ${sposobD}. Po otrzymaniu butów zwrócimy całą kwotę ${cena}.\n\nPozdrawiamy\nKama Obuwie`;
    const rozw = { zwrot: pozniej ? `Po otrzymaniu butów uznamy reklamację i zwrócimy całą kwotę ${kwota}.` : `Uznajemy reklamację i zwrócimy całą kwotę ${kwota}.`, wymiana: pozniej ? `Po otrzymaniu butów wymienimy je na nową parę w rozmiarze ${rozm}.` : `Uznajemy reklamację i wymienimy buty na nową parę w rozmiarze ${rozm}.`, czesciowy: `Uznajemy reklamację i proponujemy częściowy zwrot ${kwota}.` }[o.rozw] ?? "";
    const ode = o.odsyl ? `Prosimy o odesłanie butów ${sposob}.` : o.rozw === "czesciowy" ? "Buty zostają u Państwa." : "Butów nie trzeba odsyłać.";
    return `Dzień dobry,\n\nbardzo przepraszamy za wadę butów. ${o.odsyl ? `${ode} ${rozw}` : `${rozw} ${ode}`}\n\nPozdrawiamy\nKama Obuwie`;
  }
  function zloz() {
    const o = s.okno, w = W(o.id);
    o.tekst = wiadomoscUznania(o, w);
    o.edytowany = false;
    o.zmienione = false;
  }
  const wariantUznania = (o) => (o.szablon === "D" ? "D1" : o.rozw === "wymiana" ? "C-wymiana" : o.rozw === "czesciowy" ? "C-czesciowy" : o.odsyl ? "C-zwrot-odeslanie" : "C-zwrot-bez-odeslania");
  const sposobNazwa = (k) => F.ODESLANIE.find((x) => x.kod === k)?.etykieta;
  function bledyUznania(o, w) {
    const b = {};
    const max = naLiczbe(ZAM(w).pozycje[0].cena);
    if (!o.rozw) b.rozw = "Wybierz rozwiązanie.";
    if (o.rozw === "czesciowy") {
      const k = naLiczbe(o.kwota);
      if (!o.kwota.trim() || !k) b.kwota = "Podaj kwotę częściowego zwrotu.";
      else if (k > max) b.kwota = `Kwota nie może być większa niż wartość pozycji: ${zl(max)}.`;
    }
    if (o.odsyl && !o.sposob) b.sposob = "Wybierz sposób odesłania.";
    if (o.odsyl && o.sposob === LABEL && !o.plik) b.plik = "Dołącz plik etykiety zwrotnej (PDF, do 2 MB).";
    if (!o.tekst.trim()) b.tekst = "Wiadomość nie może być pusta.";
    return b;
  }
  function oknoUznania() {
    const o = s.okno, w = W(o.id), z = ZAM(w), r = w.reklamacja;
    const b = o.pokazBledy ? bledyUznania(o, w) : (() => { const x = bledyUznania(o, w); return x.kwota && o.kwota ? { kwota: x.kwota } : {}; })();
    const max = z.pozycje[0].cena;
    const d = o.szablon === "D";
    const radio = (name, val, on, label, opis, dis) => `<label class="opcja${dis ? " wylaczona" : ""}"><input type="radio" class="radio" name="${name}" value="${val}" data-co="uz" data-k="${name}" data-f="uz-${name}-${val}" ${on ? "checked" : ""} ${dis ? "disabled" : ""}><span><span class="opcja-nazwa">${label}</span>${opis ? `<span class="podpis">${opis}</span>` : ""}</span></label>`;
    const przyp = robocze(r.termin, -2);
    const wariantV = wariant(o.szablon, wariantUznania(o));
    const kroki = [];
    if (o.odsyl) kroki.push(`Prośba o odesłanie: <b>${sposobNazwa(o.sposob) ?? "sposób do wybrania"}</b>, z wiadomością obok.`);
    else kroki.push("Informacja: <b>nie prosimy o odesłanie</b>.");
    if (!o.odsyl || o.kiedy === "teraz") kroki.push(`Decyzja: <b>reklamacja uznana</b>${o.rozw ? `, ${ROZW.find((x) => x[0] === o.rozw)[1].toLowerCase()}${o.rozw === "czesciowy" && o.kwota ? ` ${zl(naLiczbe(o.kwota))}` : ""}` : ""}${o.odsyl ? "" : ", z wiadomością obok"}.`);
    else kroki.push(`Decyzji jeszcze nie wysyłamy. Przypomnimy <b>${dzienTyg(przyp)}</b>, 2 dni robocze przed terminem (${dzien(r.termin)}).`);
    const przycisk = o.odsyl ? (o.kiedy === "po" ? "Wyślij prośbę o odesłanie" : "Wyślij prośbę i uznaj") : "Uznaj i wyślij";
    const err = (k) => (b[k] ? `<p class="field-error zle" id="uz-e-${k}">${b[k]}</p>` : "");
    return `<div class="dialog-overlay" data-co="tlo"><div class="dialog okno-uznania" role="dialog" aria-modal="true" aria-labelledby="uz-t" aria-describedby="uz-o">
      <button type="button" class="dialog-close" data-co="zamknij" aria-label="Zamknij">${ikona("x")}</button>
      <div class="dialog-header"><h2 class="dialog-title" id="uz-t">Uznaj reklamację: ${txt(w.login)} · ${txt(w.temat)}</h2>
        <p class="dialog-description" id="uz-o">Zamówienie ${z.numer} · ${txt(z.pozycje[0].nazwa)}, rozm. ${z.pozycje[0].rozmiar} · ${max}${z.smart ? " · Smart!" : ""}. Termin decyzji ${dzienTyg(r.termin)}. Kupujący oczekuje: ${txt(r.oczekiwanie.toLowerCase())}.</p></div>
      <div class="uz-siatka">
        <div class="uz-wybory">
          <fieldset><legend>Szablon</legend>
            ${radio("szablon", "C", !d, "C. Wada towaru: uznanie")}
            ${radio("szablon", "D", d, "D. Wada do 30 dni, buty nieużywane", "Odesłanie jak przy zwrocie w 30 dni, potem zwrot wpłaty.")}</fieldset>
          <fieldset${d ? " disabled" : ""}><legend>1. Rozwiązanie</legend>
            ${ROZW.map(([v, l]) => radio("rozw", v, o.rozw === v, l, v === "czesciowy" ? `Buty zostają u kupującego. Najwyżej ${max}.` : "")).join("")}
            ${o.rozw === "czesciowy" ? `<div class="field kwota-pole"><label class="label" for="uz-kwota">Kwota częściowego zwrotu</label><div class="row"><input class="input" id="uz-kwota" inputmode="decimal" data-pole="uz-kwota" data-f="uz-kwota" value="${txt(o.kwota)}" placeholder="np. 50,00" ${b.kwota ? 'aria-invalid="true" aria-describedby="uz-e-kwota"' : ""}><span class="text-sm">zł</span></div>${err("kwota")}</div>` : ""}
            ${err("rozw")}${!o.rozw && !b.rozw ? `<p class="text-xs text-muted">Kupujący oczekuje: ${txt(r.oczekiwanie.toLowerCase())}. Tego nie ma w panelu, wybierz rozwiązanie.</p>` : o.rozw && !d && { "Zwrot pieniędzy": "zwrot", Wymiana: "wymiana" }[r.oczekiwanie] === o.rozw ? `<p class="text-xs text-muted">Zaznaczone, bo tego oczekuje kupujący.</p>` : ""}</fieldset>
          <fieldset${d ? " disabled" : ""}><legend>2. Czy prosimy o odesłanie butów?</legend>
            ${radio("odsyl", "nie", !o.odsyl, "Nie, buty zostają u kupującego", "Tak jest w ok. 90% reklamacji.")}
            ${radio("odsyl", "tak", o.odsyl, "Tak, prosimy o odesłanie")}
            ${o.odsyl ? `<div class="pod-opcje">${radio("sposob", FREE, o.sposob === FREE, "Darmowy zwrot Allegro", r.darmowyZwrot ? "Kupujący sam generuje darmową etykietę. Bez kosztu dla nas." : `${F.ODESLANIE[1].niedostepnyPowod}`, !r.darmowyZwrot)}
              ${radio("sposob", LABEL, o.sposob === LABEL, "Nasza etykieta", "Dołączasz plik etykiety zwrotnej.")}
              ${o.sposob === LABEL ? `<div class="row gap-2 plik">${o.plik ? `<span class="zalacznik">${ikona("file-text")}etykieta-zwrotna.pdf<span class="text-muted">0,2 MB</span></span>` : ""}<button type="button" class="btn btn-sm" data-co="uz-plik">${ikona("paperclip")}${o.plik ? "Zmień plik" : "Dołącz etykietę"}</button></div>${err("plik")}` : ""}
              ${radio("sposob", CUSTOM, o.sposob === CUSTOM, "Odesłanie na własną rękę", "W treści podajemy adres.")}${err("sposob")}
              ${!o.sposob && !r.darmowyZwrot && !b.sposob ? `<p class="text-xs text-muted">Darmowy zwrot jest niedostępny, więc nic nie jest zaznaczone.</p>` : ""}</div>` : ""}</fieldset>
          ${o.odsyl ? `<fieldset${d ? " disabled" : ""}><legend>3. Kiedy decyzja?</legend>
            ${radio("kiedy", "po", o.kiedy === "po", "Po otrzymaniu butów", `Teraz idzie tylko prośba o odesłanie. Przypomnimy ${dzienTyg(przyp)}.`)}
            ${radio("kiedy", "teraz", o.kiedy === "teraz", "Uznaj od razu", "Prośba o odesłanie i decyzja idą teraz.")}
            ${o.kiedy === "po" && przyp <= F.DZIS ? `<p class="os-ostrz zle text-sm">${ikona("triangle-alert")}<span>Termin decyzji jest za blisko, żeby czekać na buty: przypomnienie wypadłoby dziś. Rozważ „Uznaj od razu”.</span></p>` : ""}</fieldset>` : ""}
        </div>
        <div class="uz-wiadomosc">
          <div class="row between"><label class="label" for="uz-tekst">Wiadomość do kupującego</label><span class="text-xs text-muted">${wariantV ? `Szablon ${o.szablon} · ${txt(wariantV.nazwa)}` : ""}</span></div>
          ${o.zmienione ? `<p class="ai-pasek">${ikona("info")}<span>Zmieniłeś wybory, a tekst był poprawiany ręcznie.</span><button type="button" class="btn btn-sm" data-co="uz-zloz">Złóż tekst od nowa</button></p>` : ""}
          <div class="pole-odp"><div class="lustro textarea" aria-hidden="true" data-lustro="uznanie">${oznacz(o.tekst, { k: o.rozw === "czesciowy" ? (o.kwota ? zl(naLiczbe(o.kwota)) : "") : z.pozycje[0].cena })}</div>
            <textarea class="textarea" id="uz-tekst" data-pole="uz-tekst" data-f="uz-tekst" ${b.tekst ? 'aria-invalid="true"' : ""}>${txt(o.tekst)}</textarea></div>${err("tekst")}
          <div class="co-wyslemy"><p class="font-medium text-sm">Co wyślemy do Allegro</p><ol>${kroki.map((k) => `<li>${k}</li>`).join("")}</ol>
            <p class="text-xs text-muted">Uznanie nie przelewa pieniędzy. ${o.rozw === "wymiana" ? "Wymianę wysyłasz poza panelem." : "Zwrot wpłaty zrobisz w następnym kroku."}</p></div>
        </div>
      </div>
      <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij">Anuluj</button><button type="button" class="btn btn-important" data-co="uznaj" data-f="uznaj" ${o.wysylanie ? "disabled" : ""}>${o.wysylanie ? `${ikona("loader-circle", "obrot")}Wysyłanie` : przycisk}</button></div>
    </div></div>`;
  }

  // ---------- Róg: menu, wskaźniki, podgląd, komunikat ----------

  function rama() {
    const wsk = F.wskaznik(s.watki);
    const stary = s.tryb === "nieaktualne";
    const opis = [wsk.liczba ? `czeka: ${wsk.liczba}` : "nic nie czeka", wsk.pilne ? `pilne reklamacje: ${wsk.pilne}` : "", stary ? "brak aktualnych danych z Allegro" : ""].filter(Boolean).join(", ");
    const znaki = `${wsk.liczba || stary ? `<span>${ikona("message-square", wsk.liczba ? "" : "text-muted")}${wsk.liczba || ""}</span>` : ikona("message-square", "text-muted")}${wsk.pilne ? `<span class="zle">${ikona("circle-alert")}${wsk.pilne}</span>` : ""}${stary ? `<span class="ostrz">${ikona("cloud-off")}</span>` : ""}`;
    return `<div class="rog">
        <button type="button" class="btn btn-ghost btn-icon" data-co="menu" data-f="menu" aria-label="Otwórz menu" aria-expanded="${s.menu}">${ikona("panel-left")}</button>
        <button type="button" class="wskaznik" data-co="f9" aria-label="Akcje w tle, nic się nie dzieje" title="Akcje w tle, nic się nie dzieje">${ikona("activity", "text-muted")}</button>
        <div class="wsk-box"><button type="button" class="wskaznik wsk-obsluga${wsk.pilne ? " pilny" : ""}" data-co="podglad" data-f="podglad" aria-haspopup="dialog" aria-expanded="${s.podglad}" aria-label="Obsługa klienta, ${opis}" title="Obsługa klienta, ${opis}">${znaki}</button>
        ${s.podglad ? podglad(wsk, stary) : ""}</div>
      </div>
      ${s.menu ? menu(wsk.liczba) : ""}${oknoHtml()}
      ${s.komunikat ? `<div class="komunikaty"><div class="komunikat" role="status">${ikona("circle-check", "dobrze")}<span class="grow">${s.komunikat.t}</span>${s.komunikat.cofnij ? `<button type="button" class="btn btn-ghost btn-sm" data-co="cofnij-kom">Cofnij</button>` : ""}<button type="button" class="btn btn-ghost btn-icon mini" data-co="kom-zamknij" aria-label="Zamknij komunikat">${ikona("x")}</button></div></div>` : ""}
      ${s.notka ? `<p class="mockup-note notka" role="status">${txt(s.notka)}</p>` : ""}`;
  }

  function podglad(wsk, stary) {
    const poz = wsk.podglad.map((w) => {
      const pilny = F.pilnaReklamacja(w);
      const rodzaj = { wiadomosci: "Wiadomość", dyskusje: "Dyskusja", reklamacje: "Reklamacja" }[w.zakladka];
      const [ik, meta] = pilny ? [ikona("circle-alert", "zle"), `<span class="zle">termin decyzji ${dzienTyg(w.reklamacja.termin)}, ${zaDni(ileDni(w.reklamacja.termin))}${w.stan === "rozwiazane" ? ", oznaczona jako rozwiązana" : ""}</span>`]
        : dyskusja24h(w) ? [ikona("clock", "ostrz"), `pierwsza odpowiedź do ${dzienTyg(w.termin24h)}, ${godz(w.termin24h)}`]
        : w.stan === "przypomnienie" ? [ikona("bell", "niebieska"), "przypomnienie na dziś"]
        : [ikona("message-square", "text-muted"), `czeka od ${kiedy(w.ostatnia.kiedy)}`];
      return `<li><button type="button" data-co="idz" data-id="${w.id}" data-f="idz-${w.id}">${ik}<span class="grow"><b>${rodzaj}: ${txt(w.temat)}</b><span class="podglad-meta">${txt(w.login)} · ${meta}</span></span></button></li>`;
    }).join("");
    return `<div class="popover podglad" role="dialog" aria-label="Obsługa klienta">
      <p class="podglad-tytul">Obsługa klienta${wsk.liczba ? ` · czeka ${wsk.liczba}` : ""}</p>
      ${stary ? `<p class="podglad-stary">${ikona("cloud-off")}<span><b>Brak aktualnych danych z Allegro.</b> Ostatnie udane pobranie o 9:30. Liczby mogą być nieaktualne.</span></p>` : ""}
      ${poz ? `<ul>${poz}</ul>` : '<p class="podglad-brak text-sm text-muted">Nic nie czeka. Nowe sprawy sprawdzamy co 15 minut (7:00–21:00).</p>'}
      <button type="button" class="btn btn-ghost btn-sm" data-co="wszystkie" data-f="wszystkie">Wszystkie${ikona("arrow-right")}</button></div>`;
  }

  function menu(n) {
    const grupy = [["Produkty", ["Tworzenie produktów", "Wystawione produkty", "Tabele rozmiarów", "Kategorie"]], ["Sprzedaż", ["Zamówienia", "Zwroty", "Obsługa klienta"]], ["Oferty", ["Zarządzanie ofertami", "Synchronizacja z Allegro", "Google Merchant Center"]], ["Raporty", ["Raporty"]], ["Ustawienia", ["Szablony odpowiedzi", "Zasady dla AI"]]];
    const cel = { "Obsługa klienta": "Wiadomości", "Szablony odpowiedzi": "Szablony odpowiedzi", "Zasady dla AI": "Zasady dla AI" };
    return `<div class="sheet-overlay" data-co="zamknij-menu"><nav class="sheet sheet-left menu" aria-label="Menu">
      <p class="text-2xl font-medium">Admin Panel</p><a href="#" data-co="notka" data-t="Akcje w tle: zakładka z F9, bez zmian.">Akcje w tle</a>
      ${grupy.map(([g, linki]) => `<div><p class="text-xs text-muted">${g}</p>${linki.map((l) => cel[l] ? `<a href="#" data-co="menu-idz" data-cel="${cel[l]}" data-f="menu-${l}">${l}${l === "Obsługa klienta" && n ? `<span class="liczba" aria-label="czeka: ${n}">${n}</span>` : ""}</a>` : `<a href="#" data-co="notka" data-t="Inna strona panelu, poza makietą.">${l}</a>`).join("")}</div>`).join("")}</nav></div>`;
  }

  // ---------- Inne strony: zarys zamówień, szablony, zasady ----------

  function zarysZamowien() {
    const dane = [["7f3c2a91", "Allegro", "Paczkomat InPost", "249,99 zł"], ["b81e04c7", "Sklep", "Kurier DPD", "189,99 zł"], ["c0d9551e", "Allegro", "Paczkomat InPost", "239,98 zł"], ["4ae7f012", "Allegro", "Kurier DPD", "319,00 zł"], ["5c03e9b8", "Allegro", "Kurier DPD", "319,00 zł"]];
    return `${naglowek("Nowe zamówienia")}
      <p class="mockup-note wsk-nota">Wskaźnik „Obsługa klienta” to drugi kafel w lewym górnym rogu, pod wskaźnikiem „Akcje w tle” z F9 (bez zmian). Jest na każdej stronie panelu, także na pozostałych ekranach tej makiety. Kliknij go.</p>
      <div class="table-container tlo-strony"><table class="table"><thead><tr><th><span class="tylko-czytnik">Wybór</span></th><th>Numer</th><th>Źródło</th><th>Dostawa</th><th>Kwota</th></tr></thead>
      <tbody>${dane.map((w) => `<tr><td><span class="checkbox"></span></td>${w.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function statystyka(st) {
    if (!st.wyslane) return '<span class="text-muted">jeszcze nie wysłano</span>';
    const pr = (n) => `${(100 * n) / st.wyslane}%`;
    return `<span class="stat"><span class="stat-tekst"><b>${st.bezZmian} z ${st.wyslane}</b> bez zmian · ${st.poprawione} poprawione · ${st.odNowa} od nowa</span>
      <span class="stat-pasek" aria-hidden="true"><i class="bz" style="width:${pr(st.bezZmian)}"></i><i class="po" style="width:${pr(st.poprawione)}"></i><i class="on" style="width:${pr(st.odNowa)}"></i></span></span>`;
  }

  function szablonyStrona() {
    if (s.edycja) return edycjaWariantu();
    const zap = s.zapisano ? `<div class="alert alert-dobrze" role="status">${ikona("circle-check", "dobrze")}<p class="grow"><b>Zapisano wariant ${s.zapisano}.</b> Nowe propozycje użyją tej wersji. Propozycje już gotowe w wątkach zostają bez zmian.</p></div>` : "";
    return `${naglowek("Szablony odpowiedzi", "Ustawienia")}
      <p class="text-sm text-muted opis-strony">AI dobiera tekst do wiadomości kupującego, a pola w nawiasach { } wstawia kod z danych. Wariant wybierają dane albo człowiek, nigdy AI. <button type="button" class="btn-link-maly" data-co="menu-idz" data-cel="Zasady dla AI">Zasady dla AI</button></p>
      ${zap}
      <div class="szablony">${s.szablony.map((t) => `<section class="card szablon" aria-labelledby="sz-${t.id}">
        <div class="card-header"><h2 class="card-title" id="sz-${t.id}">${t.id}. ${txt(t.nazwa)}</h2><p class="card-description">${txt(t.opis)}</p>
          <div class="card-action text-xs text-muted">${t.zakladki.map((z) => zak(z).nazwa).join(", ")} · zmiana: ${txt(t.aktualizacja.kto)}, ${kiedy(t.aktualizacja.kiedy)}</div></div>
        <div class="card-content"><table class="table"><thead><tr><th>Wariant</th><th>Kto wybiera</th><th>Statystyka</th><th><span class="tylko-czytnik">Akcje</span></th></tr></thead><tbody>
        ${t.warianty.map((v) => `<tr${s.zapisano && s.zapisano.startsWith(v.id) ? ' data-state="selected"' : ""}><td><b>${v.id}</b> ${txt(v.nazwa)}</td><td>${v.wybor === "dane" ? `${ikona("check", "icon-sm")} dane: ${txt(v.regula)}` : `${ikona("user", "icon-sm")} człowiek`}</td><td>${statystyka(v.statystyka)}</td>
          <td class="text-right"><button type="button" class="btn btn-ghost btn-sm" data-co="edytuj-wariant" data-t="${t.id}" data-v="${v.id}" aria-label="Edytuj wariant ${v.id}">${ikona("pencil")}Edytuj</button></td></tr>`).join("")}
        </tbody></table></div></section>`).join("")}</div>`;
  }

  function edycjaWariantu() {
    const e = s.edycja, t = szablon(e.t), v = wariant(e.t, e.v);
    const dozw = [...new Set(t.zakladki.flatMap((z) => F.POLA[z]))];
    const uzyte = [...e.tekst.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]);
    const zle = [...new Set(uzyte.filter((p) => !dozw.includes(p)))];
    const podglad = e.tekst.replace(/\{([^}]*)\}/g, (m, p) => (dozw.includes(p) ? PRZYKLAD[p] ?? `[${p}]` : m));
    return `<button type="button" class="btn btn-ghost btn-sm powrot" data-co="edycja-anuluj">${ikona("arrow-left")}Szablony odpowiedzi</button>
      ${naglowek(`${v.id}. ${txt(e.nazwa)}`, `Szablon ${t.id}. ${txt(t.nazwa)} · ${t.zakladki.map((z) => zak(z).nazwa).join(", ")}`)}
      <div class="edycja-siatka"><div class="stack">
        <div class="field"><label class="label" for="ed-nazwa">Nazwa wariantu</label><input class="input" id="ed-nazwa" data-pole="ed-nazwa" value="${txt(e.nazwa)}"></div>
        <div class="field"><label class="label" for="ed-tekst">Tekst</label>
          <textarea class="textarea ed-tekst" id="ed-tekst" data-pole="ed-tekst" data-f="ed-tekst" ${zle.length ? 'aria-invalid="true" aria-describedby="ed-blad"' : ""}>${txt(e.tekst)}</textarea>
          <div data-ed-blad>${zle.length ? `<p class="field-error zle" id="ed-blad">Nieznane pole: ${zle.map((p) => `{${txt(p)}}`).join(", ")}. Wybierz pole z listy poniżej albo popraw nazwę. Bez tego nie zapiszesz.</p>` : ""}</div></div>
        <div class="field"><span class="label">Pola danych (${t.zakladki.map((z) => zak(z).nazwa).join(", ")}), kliknij, żeby wstawić</span><div class="row wrap gap-1">${dozw.map((p) => `<button type="button" class="btn btn-outline btn-sm pole-chip" data-co="wstaw-pole" data-p="${p}">{${p}}</button>`).join("")}</div></div>
        <div class="field"><label class="label" for="ed-wybor">Kto wybiera ten wariant</label><select class="select select-natywny" id="ed-wybor" data-pole="ed-wybor">${(REGULY[t.id] ?? []).map((r) => `<option${r === e.wybor ? " selected" : ""}>dane: ${txt(r)}</option>`).join("")}<option${e.wybor === "czlowiek" ? " selected" : ""}>człowiek (wybór wariantu przy propozycji)</option></select>
          <p class="field-description">Reguły z danych są w kodzie. Nową regułę dodaje programista.</p></div>
      </div>
      <div class="stack"><div class="card podglad-szablonu"><div class="card-header"><h2 class="card-title">Podgląd na przykładowych danych</h2></div><div class="card-content"><p class="msg-tekst" data-ed-podglad>${txt(podglad)}</p></div></div>
        <p class="text-sm"><span class="text-muted">Statystyka:</span> ${statystyka(v.statystyka)}</p>
        <p class="text-xs text-muted">Ostatnia zmiana szablonu: ${txt(t.aktualizacja.kto)}, ${kiedy(t.aktualizacja.kiedy)}.</p></div></div>
      <div class="stopka-odp"><span></span><div class="row gap-2"><button type="button" class="btn" data-co="edycja-anuluj">Anuluj</button><button type="button" class="btn btn-important" data-co="edycja-zapisz" data-f="ed-zapisz" ${zle.length || !e.tekst.trim() ? "disabled" : ""}>Zapisz</button></div></div>`;
  }

  function zasadyStrona() {
    return `${naglowek("Zasady dla AI", "Ustawienia")}
      <p class="text-sm text-muted opis-strony">Poza szablonami AI odpowiada tylko na podstawie tych zasad. Jedna sprawa w jednej zasadzie, krótko. Czego tu nie ma, o to AI zapyta.</p>
      <ul class="zasady">${s.zasady.map((z) => s.zasadaEdycja === z.id ? `<li class="zasada edytowana"><label class="label" for="za-${z.id}">Treść zasady</label>
          <textarea class="textarea" id="za-${z.id}" data-pole="zasada" data-f="zasada" maxlength="500">${txt(s.zasadaTekst)}</textarea>
          <div class="row between"><span class="text-xs text-muted" data-zasada-znaki>${s.zasadaTekst.length} / 500</span><div class="row gap-2"><button type="button" class="btn btn-sm" data-co="zasada-anuluj">Anuluj</button><button type="button" class="btn btn-important btn-sm" data-co="zasada-zapisz" ${s.zasadaTekst.trim() ? "" : "disabled"}>Zapisz</button></div></div></li>`
        : `<li class="zasada"><p class="grow">${txt(z.tekst)}<span class="podpis">${txt(z.kto)}, ${kiedy(z.kiedy)}</span></p>
          <button type="button" class="btn btn-ghost btn-sm" data-co="zasada-edytuj" data-id="${z.id}" aria-label="Edytuj zasadę: ${txt(z.tekst.split(":")[0])}">${ikona("pencil")}Edytuj</button>
          <button type="button" class="btn btn-ghost btn-sm" data-co="zasada-usun" data-id="${z.id}" aria-label="Usuń zasadę: ${txt(z.tekst.split(":")[0])}">${ikona("trash-2")}Usuń</button></li>`).join("")}</ul>
      <button type="button" class="btn btn-sm" data-co="zasada-dodaj">${ikona("plus")}Dodaj zasadę</button>`;
  }

  // ---------- Rysowanie całości ----------

  function rysuj() {
    const html = ekran === "Wskaźnik" ? zarysZamowien() : ekran === "Szablony odpowiedzi" ? szablonyStrona() : ekran === "Zasady dla AI" ? zasadyStrona() : obsluga();
    root.innerHTML = html;
    document.getElementById("rama").innerHTML = rama();
    document.querySelector(".panel-main").toggleAttribute("inert", Boolean(s.okno || s.menu));
    for (const r of document.querySelectorAll("input[type=radio][data-co=wariant]")) r.checked = false;
  }
  const fokus = (f) => document.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: f !== "lista" });
  const oglos = (t) => (document.getElementById("ogloszenia").textContent = t);
  let zegarNotki;
  function notka(t) {
    s.notka = t;
    clearTimeout(zegarNotki);
    zegarNotki = setTimeout(() => { s.notka = null; rysuj(); }, 4000);
    rysuj();
  }
  function komunikat(t, cofnij) {
    s.komunikat = { t, cofnij };
    oglos(t.replace(/<[^>]+>/g, ""));
  }

  // ---------- Zmiany stanu ----------

  function otworz(id, kolejka) {
    const w = W(id);
    if (!w) return;
    s.tab = w.zakladka;
    if (kolejka) s.kolejka = kolejka;
    else if (!s.kolejka.includes(id) || s.widok !== "sprawa") {
      const l = lista(w.zakladka).map((x) => x.id);
      s.kolejka = l.includes(id) ? l : [id];
    }
    s.otwarty = id;
    s.widok = "sprawa";
    przygotuj(w);
  }
  function nastepnaId() {
    const i = s.kolejka.indexOf(s.otwarty);
    return s.kolejka.slice(i + 1).find((id) => { const w = W(id); return w && (s.filtr !== "dozrobienia" || doZrobienia(w)); }) ?? null;
  }
  function wyslij(w, koniec) {
    const tekst = w._tekst;
    w.wiadomosci.push({ od: "my", kto: "Ty", kiedy: F.TERAZ, tekst, zalaczniki: w._zal.map((n) => ({ nazwa: n, typ: "jpg", rozmiar: "0,8 MB" })) });
    if (koniec) { w.wiadomosci.push({ od: "allegro", kiedy: F.TERAZ, tekst: "Sprzedający poprosił o zakończenie dyskusji." }); w._koniec = true; }
    w.ostatnia = { kiedy: F.TERAZ, od: "my" };
    w._wynik = wynikWysylki(w);
    w._po = "wyslano";
    w._blad = null;
    w._konczenie = false;
    w._przypomnij = false;
    if (w.zakladka === "wiadomosci") w.stan = "rozwiazane";
    if (w.propozycja && w.propozycja.stan !== "limit") w.propozycja = { ...w.propozycja, stan: w.propozycja.stan === "generowanie" ? "gotowa" : w.propozycja.stan };
  }
  function oznaczWatek(w, jak, data) {
    w._przed = { stan: w.stan, przypomnienie: w.przypomnienie, notatka: w.notatka };
    const nota = (w._nota ?? "").trim();
    if (nota) w.notatka = { tekst: nota, kto: "Ty", kiedy: F.TERAZ };
    if (jak === "rozwiazane") { w.stan = "rozwiazane"; w.przypomnienie = null; w._oznaczenie = "Oznaczono: rozwiązane."; }
    else { w.stan = "przypomnienie"; w.przypomnienie = { data, notatka: nota }; w._oznaczenie = `Przypomnienie ${dzienTyg(data)}, 7:00.`; }
    if (!w._po) w._po = jak === "rozwiazane" ? "oznaczono" : "przypomnienie";
    w._przypomnij = false;
  }
  function cofnijOznaczenie(w) {
    Object.assign(w, w._przed);
    w._oznaczenie = null;
    if (w._po === "przypomnienie" || w._po === "nie_wymaga" || w._po === "oznaczono") w._po = null;
  }
  function generuj(w, tekstNowy) {
    w._gen = true;
    w._genOd = w._tekst;
    w._popraw = false;
    w._czekaPropozycja = null;
    rysuj();
    setTimeout(() => {
      w._gen = false;
      const nowy = tekstNowy ?? w.propozycja?.tekst2 ?? w.propozycja?.tekst ?? "";
      if (w.propozycja?.stan === "blad" || w.propozycja?.stan === "generowanie") w.propozycja = { ...F.watek(w.id).propozycja, stan: F.watek(w.id).propozycja.stan === "generowanie" ? "gotowa" : F.watek(w.id).propozycja.stan };
      if (w._tekst === w._genOd) ustawTekst(w, nowy || w.propozycja.tekst);
      else w._czekaPropozycja = nowy || w.propozycja.tekst;
      w._nieaktualna = false;
      if (s.otwarty === w.id) { rysuj(); oglos("Propozycja gotowa."); }
    }, 1000);
  }
  function uznaj(w, o) {
    const r = w.reklamacja;
    const sposob = o.odsyl ? sposobNazwa(o.sposob) : "Nie prosimy o odesłanie";
    r.odeslanie = { sposob, kiedy: F.TERAZ };
    const decyzjaTeraz = !o.odsyl || o.kiedy === "teraz";
    if (decyzjaTeraz) r.decyzja = { rozwiazanie: ROZW.find((x) => x[0] === o.rozw)[1].replace(" na nową parę", ""), kwota: o.rozw === "czesciowy" ? zl(naLiczbe(o.kwota)) : null, kiedy: F.TERAZ };
    w.wiadomosci.push({ od: "my", kto: "Ty", kiedy: F.TERAZ, tekst: o.tekst });
    w.ostatnia = { kiedy: F.TERAZ, od: "my" };
    w.allegroStatus = decyzjaTeraz ? "Uznana" : "Czeka na odesłanie";
    w._po = "wyslano";
    w._wynik = o.edytowany ? "poprawiona przed wysłaniem" : "wysłano bez zmian";
    w.propozycja = { ...(w.propozycja ?? {}), szablon: o.szablon, wariant: wariantUznania(o) };
    if (!decyzjaTeraz) {
      w.stan = "przypomnienie";
      w.przypomnienie = { data: robocze(r.termin, -2), notatka: "Decyzja po otrzymaniu butów." };
      w._autoPrzypomnienie = true;
    }
  }

  // ---------- Sceny: stan z paska makiety ----------

  function scena(id, filtr) {
    if (filtr) s.filtr = filtr;
    const w = W(id);
    s.tab = w.zakladka;
    const l = lista(w.zakladka).map((x) => x.id);
    if (!l.includes(id)) s.filtr = "wszystkie";
    otworz(id, lista(w.zakladka).map((x) => x.id));
    return w;
  }
  const SCENY = {
    "propozycja gotowa": () => scena("w1"),
    generowanie: () => { W("w1").propozycja.stan = "generowanie"; scena("w1"); },
    "pytania AI": () => scena("w4"),
    "pytania wypełnione → propozycja": () => { const w = scena("w4"); w._odp = ["tak, zamówiony u producenta", "około 20 grudnia"]; w._poPytaniach = true; ustawTekst(w, w.propozycja.tekstPoPytaniach); },
    "bez szablonu": () => scena("w6"),
    "błąd AI": () => { Object.assign(W("w2").propozycja, { stan: "blad", powod: "W tekście zabrakło rozmiaru 44 z danych oferty, więc propozycji nie pokazujemy." }); scena("w2"); },
    "limit AI": () => { W("w6").propozycja = { stan: "limit" }; scena("w6"); },
    "nic do zrobienia": () => { s.watki.filter((w) => w.zakladka === "wiadomosci" && F.czeka(w)).forEach((w) => (w.stan = "rozwiazane")); },
    "wszystkie z 30 dni": () => { s.filtr = "wszystkie"; },
    "ktoś inny w wątku": () => scena("w3"),
    "nowa wiadomość w międzyczasie": () => { const w = scena("w1"); w._nowaCzeka = true; s.okno = { typ: "nowa", id: "w1" }; },
    "błąd wysyłki": () => { const w = scena("w1"); w._blad = "Allegro nie odpowiedziało w czasie. Tekst został w polu. Przed ponowieniem sprawdzimy, czy wiadomość jednak nie doszła."; },
    "po wysłaniu": () => { const w = scena("w1"); wyslij(w); },
    "brak uprawnień Allegro": () => { s.tryb = "brak_uprawnien"; },
    "brak zwrotu: wariant z danych (A1)": () => scena("d1"),
    "wybór wariantu przez człowieka (B)": () => scena("d2"),
    "po wysłaniu: wybór Rozwiązane/Przypomnij": () => { const w = scena("d1"); wyslij(w); },
    "przypomnienie z notatką na dziś": () => scena("d3"),
    "starsza dyskusja z „Poproś o zakończenie”": () => { const w = scena("d3"); w._reczny = true; w._tekst = D3_RECZNY; w._konczenie = true; },
    "zakończona w Allegro": () => scena("d4", "wszystkie"),
    lista: () => { s.tab = "reklamacje"; },
    "termin za 2 dni": () => scena("r2"),
    "wątek z wadą": () => scena("r1"),
    "okno uznania bez odesłania": () => { otworzUznanie(scena("r1")); },
    "okno z odesłaniem (darmowy zwrot dostępny)": () => { otworzUznanie(scena("r1")); Object.assign(s.okno, { odsyl: true, sposob: FREE, kiedy: "po" }); zloz(); },
    "darmowy zwrot niedostępny": () => { otworzUznanie(scena("r2")); Object.assign(s.okno, { rozw: "zwrot", odsyl: true, sposob: null, kiedy: "po" }); zloz(); },
    "po uznaniu: „Zwróć wpłatę”": () => { const w = scena("r1"); otworzUznanie(w); uznaj(w, s.okno); s.okno = null; },
    "zamówienie ma już zwrot (Sales Center)": () => scena("r4"),
    "częściowa porażka „Dokończ”": () => scena("r5", "nierozwiazane"),
    "rozwiązana bez decyzji z ostrzeżeniem": () => { const w = W("r2"); w.stan = "rozwiazane"; w.notatka = { tekst: "Odpisane w Sales Center, czekamy na zdjęcie zamka z bliska.", kto: "Anna", kiedy: "2026-12-03T09:10" }; s.tab = "reklamacje"; s.sort = "termin"; },
    "nic nie czeka": () => { s.watki.forEach((w) => { if (doZrobienia(w)) w.stan = "rozwiazane"; if (F.pilnaReklamacja(w)) w.reklamacja.decyzja = { rozwiazanie: "Zwrot wpłaty", kiedy: "2026-12-14T09:00" }; }); },
    "kilka spraw": () => { s.watki = s.watki.filter((w) => w.id !== "r2"); },
    "pilna reklamacja": () => {},
    "rozwinięty podgląd": () => { s.podglad = true; },
    "brak aktualnych danych z Allegro": () => { s.tryb = "nieaktualne"; s.podglad = true; },
    "lista szablonów ze statystyką": () => {},
    "edycja wariantu": () => edytuj("E", "E1"),
    "nieznane pole danych": () => { edytuj("E", "E1"); s.edycja.tekst = PELNY_E1.replace("{stan_rozmiaru}", "{dostepnosc}"); },
    "zmiana zapisana": () => { edytuj("E", "E1"); zapiszEdycje(); },
    "lista zasad": () => {},
    edycja: () => { s.zasadaEdycja = "z1"; s.zasadaTekst = s.zasady[0].tekst; },
  };
  function edytuj(t, v) {
    const x = wariant(t, v);
    s.edycja = { t, v, nazwa: x.nazwa, tekst: t === "E" && v === "E1" ? PELNY_E1 : x.tekst.replace(/ …$/, ""), wybor: x.regula ?? "czlowiek" };
  }
  function zapiszEdycje() {
    const e = s.edycja, t = szablon(e.t), v = wariant(e.t, e.v);
    Object.assign(v, { nazwa: e.nazwa, tekst: e.tekst });
    t.aktualizacja = { kto: "Ty", kiedy: F.TERAZ };
    s.zapisano = `${v.id} „${v.nazwa}”`;
    s.edycja = null;
  }

  // ---------- Zdarzenia ----------

  function przejdz(nazwaEkranu) {
    if (nazwaEkranu === ekran) { rysuj(); return; }
    zywe = true;
    [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === nazwaEkranu)?.click();
  }

  const AKCJE = {
    zakladka: (b) => { s.tab = b.dataset.tabId; s.widok = "lista"; s.filtr = "dozrobienia"; s.szukaj = ""; przejdz(zak(s.tab).ekran); },
    filtr: (b) => { s.filtr = b.dataset.filtr; s.widok = "lista"; rysuj(); },
    wyczysc: () => { s.szukaj = ""; rysuj(); },
    otworz: (b) => { if (!b.dataset.id) return; otworz(b.dataset.id); rysuj(); window.scrollTo(0, 0); fokus("lista"); },
    lista: () => { s.widok = "lista"; rysuj(); fokus(`w-${s.otwarty}`); },
    nastepna: () => {
      const n = nastepnaId();
      if (n) { otworz(n); rysuj(); window.scrollTo(0, 0); fokus("lista"); oglos(`Otwarto sprawę ${W(n).login}.`); }
      else { s.widok = "lista"; rysuj(); oglos("To była ostatnia sprawa w kolejce."); }
    },
    generuj: () => generuj(W(s.otwarty)),
    popraw: () => { const w = W(s.otwarty); w._popraw = !w._popraw; rysuj(); if (w._popraw) fokus("popraw"); },
    "popraw-wyslij": () => generuj(W(s.otwarty)),
    "wstaw-propozycje": () => { const w = W(s.otwarty); ustawTekst(w, w._czekaPropozycja); w._czekaPropozycja = null; rysuj(); },
    przygotuj: () => {
      const w = W(s.otwarty);
      if (!w._odp[0].trim()) { w._bladPytan = true; rysuj(); fokus("pyt-0"); return; }
      w._bladPytan = false; w._poPytaniach = true; w._tekst = "";
      generuj(w, w.propozycja.tekstPoPytaniach);
    },
    "przygotuj-nowa": () => { const w = W(s.otwarty); w.propozycja = { ...D3_PROPOZYCJA }; w._odp = D3_PROPOZYCJA.pytania.map(() => ""); w._gen = true; rysuj(); setTimeout(() => { w._gen = false; rysuj(); fokus("pyt-0"); }, 1000); },
    "zmien-odp": () => { const w = W(s.otwarty); w._poPytaniach = false; rysuj(); fokus("pyt-0"); },
    recznie: () => { const w = W(s.otwarty); w._reczny = true; rysuj(); fokus("tekst"); },
    wariant: (b) => { const w = W(s.otwarty); w._wariant = b.value; ustawTekst(w, w.propozycja.warianty.find((v) => v.id === b.value).tekst); rysuj(); fokus("tekst"); },
    "zmien-wariant": () => { const w = W(s.otwarty); w._wariant = null; rysuj(); },
    dolacz: () => { const w = W(s.otwarty); w._zal.push(`zdjecie-${w._zal.length + 1}.jpg`); rysuj(); oglos("Dołączono plik."); },
    "usun-zal": (b) => { W(s.otwarty)._zal.splice(Number(b.dataset.i), 1); rysuj(); },
    wyslij: (b) => {
      const w = W(s.otwarty);
      if (!w._tekst.trim() || w._wysylanie) return;
      if (w._nowaCzeka) { s.okno = { typ: "nowa", id: w.id }; rysuj(); fokus("okno-wroc"); return; }
      const koniec = b.dataset.tryb === "koniec";
      w._wysylanie = true; w._blad = null; rysuj();
      setTimeout(() => { w._wysylanie = false; wyslij(w, koniec); rysuj(); fokus(w.zakladka === "wiadomosci" ? "nastepna" : "rozwiazane"); oglos("Wysłano odpowiedź."); }, 200);
    },
    "nowa-wroc": () => { const w = W(s.okno.id); w.wiadomosci.push({ ...NOWA_W1, _nowa: true }); w.ostatnia = { kiedy: NOWA_W1.kiedy, od: "kupujacy" }; w._nowaCzeka = false; w._nieaktualna = true; s.okno = null; rysuj(); fokus("tekst"); },
    "nowa-wyslij": () => { const w = W(s.okno.id); w.wiadomosci.push({ ...NOWA_W1, _nowa: true }); w._nowaCzeka = false; s.okno = null; wyslij(w); rysuj(); fokus("nastepna"); },
    "nie-wymaga": () => { const w = W(s.otwarty); w._przed = { stan: w.stan, przypomnienie: w.przypomnienie, notatka: w.notatka }; w.stan = "nie_wymaga"; w._po = "nie_wymaga"; rysuj(); fokus("nastepna"); },
    "przypomnij-pokaz": () => { const w = W(s.otwarty); w._przypomnij = !w._przypomnij; rysuj(); if (w._przypomnij) fokus("nota"); },
    oznacz: (b) => {
      const w = W(s.otwarty);
      const data = b.dataset.data === "wybrana" ? w._data : b.dataset.data;
      oznaczWatek(w, b.dataset.jak, data);
      rysuj(); fokus("nastepna"); oglos(w._oznaczenie);
    },
    cofnij: () => { cofnijOznaczenie(W(s.otwarty)); rysuj(); },
    konczenie: () => { const w = W(s.otwarty); w._konczenie = true; rysuj(); },
    "konczenie-anuluj": () => { W(s.otwarty)._konczenie = false; rysuj(); },
    "bez-decyzji": (b, ev) => { ev.preventDefault(); const w = W(s.otwarty); w._bezDecyzji = !w._bezDecyzji; w._reczny = true; rysuj(); if (w._bezDecyzji) fokus("tekst"); },
    "uznaj-otworz": () => { otworzUznanie(W(s.otwarty)); rysuj(); fokus("uznaj"); },
    uz: (b) => {
      const o = s.okno, k = b.dataset.k, v = b.value;
      if (k === "szablon") { o.szablon = v; if (v === "D") Object.assign(o, { rozw: "zwrot", odsyl: true, sposob: W(o.id).reklamacja.darmowyZwrot ? FREE : null, kiedy: "po" }); }
      if (k === "rozw") o.rozw = v;
      if (k === "odsyl") { o.odsyl = v === "tak"; if (o.odsyl && !o.sposob && W(o.id).reklamacja.darmowyZwrot) o.sposob = FREE; }
      if (k === "sposob") o.sposob = v;
      if (k === "kiedy") o.kiedy = v;
      if (o.edytowany) o.zmienione = true; else zloz();
      rysuj(); fokus(`uz-${k}-${v}`);
    },
    "uz-zloz": () => { zloz(); rysuj(); fokus("uz-tekst"); },
    "uz-plik": () => { s.okno.plik = true; rysuj(); },
    uznaj: () => {
      const o = s.okno, w = W(o.id);
      const b = bledyUznania(o, w);
      if (Object.keys(b).length) { o.pokazBledy = true; rysuj(); document.querySelector(".okno-uznania [aria-invalid=true], .okno-uznania .field-error")?.scrollIntoView({ block: "center" }); return; }
      o.wysylanie = true; rysuj();
      setTimeout(() => { uznaj(w, o); s.okno = null; rysuj(); fokus(w._autoPrzypomnienie ? "nastepna" : "zwrot"); oglos("Wysłano do Allegro."); }, 200);
    },
    zwrot: () => { s.okno = { typ: "zwrot", id: s.otwarty }; rysuj(); fokus("zwrot-tak"); },
    "zwrot-tak": () => { const w = W(s.okno.id); w._zwrot = true; s.okno = null; komunikat(`Zlecono zwrot wpłaty ${w.reklamacja.decyzja.kwota ?? ZAM(w).pozycje[0].cena} dla ${w.login}.`); rysuj(); fokus("rozwiazane"); },
    dokoncz: () => {
      const w = W(s.otwarty);
      w._dokonczWToku = true; rysuj();
      setTimeout(() => { w._dokonczWToku = false; delete w.reklamacja.czesciowa; w.reklamacja.decyzja = { rozwiazanie: "Wymiana", kiedy: F.TERAZ }; w.allegroStatus = "Uznana"; w._po = "oznaczono"; w._oznaczenie = "Sprawa zostaje oznaczona jako rozwiązana."; rysuj(); fokus("nastepna"); oglos("Decyzja wysłana."); }, 200);
    },
    zamknij: () => { s.okno = null; rysuj(); },
    tlo: (b, ev) => { if (ev.target === b) { s.okno = null; rysuj(); } },
    podglad: () => { s.podglad = !s.podglad; s.menu = false; rysuj(); },
    idz: (b) => { const w = W(b.dataset.id); s.podglad = false; s.filtr = "dozrobienia"; s.szukaj = ""; s.tab = w.zakladka; s.widok = "sprawa"; otworz(w.id, lista(w.zakladka, "dozrobienia").map((x) => x.id)); przejdz(zak(w.zakladka).ekran); },
    wszystkie: () => { const p = F.wskaznik(s.watki).podglad[0]; s.podglad = false; s.tab = p?.zakladka ?? "wiadomosci"; s.widok = "lista"; s.filtr = "dozrobienia"; przejdz(zak(s.tab).ekran); },
    f9: () => notka("Wskaźnik „Akcje w tle” z F9, bez zmian (makieta F9 wariant D)."),
    menu: () => { s.menu = !s.menu; s.podglad = false; rysuj(); },
    "zamknij-menu": (b, ev) => { if (ev.target === b) { s.menu = false; rysuj(); } },
    "menu-idz": (b, ev) => { ev.preventDefault(); s.menu = false; const c = b.dataset.cel; if (c === "Wiadomości") { s.tab = "wiadomosci"; s.widok = "lista"; } if (c === "Szablony odpowiedzi") { s.edycja = null; } przejdz(c); },
    notka: (b, ev) => { ev.preventDefault(); s.menu = false; notka(b.dataset.t); },
    "kom-zamknij": () => { s.komunikat = null; rysuj(); },
    "cofnij-kom": () => { s.komunikat = null; rysuj(); },
    "edytuj-wariant": (b) => { edytuj(b.dataset.t, b.dataset.v); s.zapisano = null; rysuj(); window.scrollTo(0, 0); fokus("ed-tekst"); },
    "edycja-anuluj": () => { s.edycja = null; rysuj(); },
    "edycja-zapisz": () => { zapiszEdycje(); rysuj(); window.scrollTo(0, 0); },
    "wstaw-pole": (b) => {
      const ta = document.getElementById("ed-tekst");
      const at = ta.selectionStart ?? s.edycja.tekst.length;
      s.edycja.tekst = `${s.edycja.tekst.slice(0, at)}{${b.dataset.p}}${s.edycja.tekst.slice(ta.selectionEnd ?? at)}`;
      rysuj(); const t2 = document.getElementById("ed-tekst"); t2.focus(); const p = at + b.dataset.p.length + 2; t2.setSelectionRange(p, p);
    },
    "zasada-edytuj": (b) => { s.zasadaEdycja = b.dataset.id; s.zasadaTekst = s.zasady.find((z) => z.id === b.dataset.id).tekst; rysuj(); fokus("zasada"); },
    "zasada-anuluj": () => { if (s.zasady.find((z) => z.id === s.zasadaEdycja && !z.tekst)) s.zasady = s.zasady.filter((z) => z.tekst); s.zasadaEdycja = null; rysuj(); },
    "zasada-zapisz": () => { Object.assign(s.zasady.find((z) => z.id === s.zasadaEdycja), { tekst: s.zasadaTekst.trim(), kto: "Ty", kiedy: F.TERAZ }); s.zasadaEdycja = null; komunikat("Zapisano zasadę. Nowe propozycje już z niej korzystają."); rysuj(); },
    "zasada-usun": (b) => { const z = s.zasady.find((x) => x.id === b.dataset.id); s.usunieta = { z, i: s.zasady.indexOf(z) }; s.zasady = s.zasady.filter((x) => x !== z); komunikat(`Usunięto zasadę „${txt(z.tekst.split(":")[0])}”.`, true); rysuj(); },
    "zasada-dodaj": () => { const id = `n${Date.now()}`; s.zasady.push({ id, tekst: "", kto: "Ty", kiedy: F.TERAZ }); s.zasadaEdycja = id; s.zasadaTekst = ""; rysuj(); fokus("zasada"); },
  };
  AKCJE["cofnij-kom"] = () => { if (s.usunieta) { s.zasady.splice(s.usunieta.i, 0, s.usunieta.z); s.usunieta = null; } s.komunikat = null; rysuj(); };

  function poWpisaniu(el) {
    const p = el.dataset.pole;
    const w = s?.otwarty ? W(s.otwarty) : null;
    if (p === "tekst") {
      w._tekst = el.value;
      const l = document.querySelector(`[data-lustro="${w.id}"]`);
      if (l) l.innerHTML = oznacz(w._tekst, wartosci(w));
      const set = (sel, html) => { const n = document.querySelector(sel); if (n) n.innerHTML = html; };
      set(`[data-zmiana="${w.id}"]`, statusEdycji(w));
      set(`[data-znaki="${w.id}"]`, `${w._tekst.length} / 2000`);
      set(`[data-ostrz="${w.id}"]`, ostrzezenieWartosci(w));
      set(`[data-wstawione="${w.id}"]`, wstawioneLista(w));
      const b = document.querySelector(`[data-wyslij="${w.id}"]`);
      if (b) b.disabled = !w._tekst.trim();
    } else if (p === "odp") w._odp[Number(el.dataset.i)] = el.value;
    else if (p === "popraw") w._poprawTekst = el.value;
    else if (p === "nota") w._nota = el.value;
    else if (p === "data") { w._data = el.value; const b = el.parentElement.querySelector("button"); if (b) b.disabled = !el.value; }
    else if (p === "szukaj") { s.szukaj = el.value; const poz = el.selectionStart; rysuj(); const n = document.querySelector("[data-pole=szukaj]"); n.focus(); n.setSelectionRange(poz, poz); }
    else if (p === "sort") { s.sort = el.value; rysuj(); document.getElementById("sort")?.focus(); }
    else if (p === "uz-tekst") { s.okno.tekst = el.value; s.okno.edytowany = true; const l = document.querySelector('[data-lustro="uznanie"]'); const z = ZAM(W(s.okno.id)); if (l) l.innerHTML = oznacz(el.value, { k: s.okno.rozw === "czesciowy" ? (s.okno.kwota ? zl(naLiczbe(s.okno.kwota)) : "") : z.pozycje[0].cena }); }
    else if (p === "uz-kwota") { s.okno.kwota = el.value; if (!s.okno.edytowany) zloz(); const poz = el.selectionStart; rysuj(); const n = document.getElementById("uz-kwota"); n.focus(); n.setSelectionRange(poz, poz); }
    else if (p === "ed-nazwa") s.edycja.nazwa = el.value;
    else if (p === "ed-wybor") s.edycja.wybor = el.value;
    else if (p === "ed-tekst") {
      s.edycja.tekst = el.value;
      const t = szablon(s.edycja.t); const dozw = [...new Set(t.zakladki.flatMap((z) => F.POLA[z]))];
      const zle = [...new Set([...el.value.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((x) => !dozw.includes(x)))];
      document.querySelector("[data-ed-blad]").innerHTML = zle.length ? `<p class="field-error zle" id="ed-blad">Nieznane pole: ${zle.map((x) => `{${txt(x)}}`).join(", ")}. Wybierz pole z listy poniżej albo popraw nazwę. Bez tego nie zapiszesz.</p>` : "";
      el.toggleAttribute("aria-invalid", Boolean(zle.length)); if (zle.length) el.setAttribute("aria-invalid", "true");
      document.querySelector("[data-ed-podglad]").textContent = el.value.replace(/\{([^}]*)\}/g, (m, x) => (dozw.includes(x) ? PRZYKLAD[x] ?? `[${x}]` : m));
      document.querySelector('[data-f="ed-zapisz"]').disabled = Boolean(zle.length) || !el.value.trim();
    } else if (p === "zasada") { s.zasadaTekst = el.value; document.querySelector("[data-zasada-znaki]").textContent = `${el.value.length} / 500`; document.querySelector('[data-co="zasada-zapisz"]').disabled = !el.value.trim(); }
  }

  // ---------- Start ----------

  function zacznij() {
    const sekcja = document.querySelector("[data-screen].mockup-active");
    ekran = sekcja.dataset.screen;
    root = sekcja.querySelector("[data-when].mockup-active");
    for (const p of document.querySelectorAll("[data-when]")) if (p !== root) p.replaceChildren();
    if (zywe) { zywe = false; rysuj(); return; }
    s = nowyStan();
    s.tab = { Dyskusje: "dyskusje", Reklamacje: "reklamacje" }[ekran] ?? "wiadomosci";
    SCENY[root.dataset.when]?.();
    rysuj();
    if (s.okno?.typ === "nowa") fokus("okno-wroc");
  }

  // Adapter dla check.mjs (ux-plan): kit projektu nie ma window.mockup, więc odczyt ekranów i stanów idzie przez pasek makiety.
  const slug = (t) => t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  window.mockup = {
    themes: () => ["dark", "light"],
    setTheme: (t) => document.documentElement.classList.toggle("light", t === "light"),
    get screens() { return [...document.querySelectorAll("[data-screen]")].map((n) => ({ name: n.dataset.screen, id: slug(n.dataset.screen) })); },
    showScreen: (id) => { const n = [...document.querySelectorAll("[data-screen]")].find((x) => slug(x.dataset.screen) === id); [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === n?.dataset.screen)?.click(); },
    get states() {
      return [...document.querySelectorAll("[data-states]")].map((c) => {
        const names = c.dataset.states.split(",").map((x) => x.trim());
        return { names, screen: c.closest("[data-screen]").dataset.screen, container: c, initial: names[0], show: (name) => { c.dataset.state = name; [...c.previousElementSibling.querySelectorAll("button")].find((b) => b.textContent === name)?.click(); } };
      });
    },
  };

  document.addEventListener("DOMContentLoaded", () => {
    zacznij();
    document.addEventListener("mockup:screen", zacznij);
    document.addEventListener("click", (ev) => {
      if (ev.target.closest(".mockup-states button")) { zacznij(); return; }
      if (ev.target.closest(".mockup-toolbar")) return;
      const b = ev.target.closest("[data-co]");
      if (s.podglad && !ev.target.closest(".wsk-box")) { s.podglad = false; if (!b) rysuj(); }
      if (!b) return;
      if (b.tagName === "TR" && ev.target.closest("button, a, input")) return;
      if (b.disabled || b.getAttribute("aria-disabled") === "true") return;
      if (b.type === "radio" && b.dataset.co === "uz") return; // obsługa w „change”
      AKCJE[b.dataset.co]?.(b, ev);
    });
    document.addEventListener("change", (ev) => {
      const r = ev.target;
      if (r.matches("input[type=radio][data-co=uz]")) { r.dataset.f = `uz-${r.dataset.k}-${r.value}`; AKCJE.uz(r); }
      else if (r.matches("[data-pole=sort], [data-pole=ed-wybor]")) poWpisaniu(r);
    });
    document.addEventListener("input", (ev) => { if (ev.target.dataset?.pole && ev.target.dataset.pole !== "sort") poWpisaniu(ev.target); });
    document.addEventListener("keydown", (ev) => {
      if (ev.key !== "Escape") return;
      if (s.okno) { s.okno = null; rysuj(); } else if (s.menu || s.podglad) { s.menu = false; s.podglad = false; rysuj(); fokus("podglad"); }
    });
  });
})();
