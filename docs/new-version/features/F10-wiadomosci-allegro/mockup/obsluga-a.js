// Wariant A „Kolejka z kontrolą danych”. Jedna strona rysowana w aktywnym panelu stanu (ekran + stan
// z paska makiety), a w #rama menu, wskaźniki (F9 bez zmian i nowy „Obsługa klienta”) i okna.
// Przełącznik stanów zaczyna od czystych danych z f10.js. Zakładki, filtry i przyciski w treści
// pracują na tych samych danych, więc liczniki zmieniają się po wysłaniu.
// Tylko makieta: ?stan=<nazwa stanu> w adresie wybiera stan przy otwarciu (do sprawdzania).
(() => {
  const F = window.F10;
  const { DZIS, JA } = F;
  const LOKALNE = new Set(["message-square-text", "paperclip", "calendar"]);
  const ik = (n, k = "") => (LOKALNE.has(n) ? `<svg class="icon ${k}" aria-hidden="true"><use href="#i-${n}"/></svg>` : F.ikona(n, k));
  const txt = (x) => String(x ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // ---------- Dane wariantu (uzupełnienie f10.js) ----------

  const ZAKLADKI = [
    { id: "wiadomosci", nazwa: "Wiadomości", ekran: "Wiadomości" },
    { id: "dyskusje", nazwa: "Dyskusje", ekran: "Dyskusje" },
    { id: "reklamacje", nazwa: "Reklamacje", ekran: "Reklamacje" },
  ];
  const JUTRO = "2026-12-15";
  const ZA2 = "2026-12-16";
  // Przypomnienie „2 dni robocze przed terminem decyzji” (24 i 25.12 to święta).
  const PRZED_TERMINEM = { r1: "2026-12-18", r2: "2026-12-14", r3: "2026-12-22" };
  const ADRES = "Kama Obuwie, ul. Przykładowa 12, 00-001 Miasto";
  const OSTATNIE_POBRANIE = "10:15";
  const SPRAWDZANE = ["kwota_zwrotu", "data_zwrotu", "numer_zwrotu", "rozmiar", "rozmiar_docelowy", "stan_rozmiaru", "kwota_czesciowa"];
  const POLA_WARIANTU = { B1: ["kwota_zwrotu", "data_zwrotu", "rozmiar"], B2: ["rozmiar"] };
  const NAZWY_POL = { kwota_zwrotu: "kwota zwrotu", data_zwrotu: "data zwrotu", numer_zwrotu: "numer zwrotu", rozmiar: "rozmiar", rozmiar_docelowy: "rozmiar docelowy", stan_rozmiaru: "stan rozmiaru", kwota_czesciowa: "kwota" };
  const NOWA_W_MIEDZYCZASIE = { od: "kupujacy", kiedy: "2026-12-14T10:19", tekst: "A jeszcze jedno, czy 38 jest w tym samym odcieniu bieli co 37? Bo chce miec dwie takie same pary", nowa: true };
  // Propozycje „na żądanie” dla wątków bez propozycji w f10.js: AI pyta, bo danych brakuje.
  const DODATKOWE = {
    d3: {
      stan: "pytania", uzasadnienie: "w danych nie ma odpowiedzi DPD ani decyzji o zwrocie",
      pytania: [{ pytanie: "Co odpowiedziało DPD w sprawie paczki?", przyklad: "paczka zaginęła" }, { pytanie: "Co proponujemy kupującemu?", przyklad: "zwrot 319,00 zł dziś" }],
      tekstPoPytaniach: "Dzień dobry,\n\nprzepraszamy, że trwało to tak długo. DPD potwierdziło, że paczka zaginęła, dlatego zwrócimy całą kwotę 319,00 zł jeszcze dziś.\n\nPozdrawiamy\nKama Obuwie",
    },
    inne: {
      stan: "pytania", uzasadnienie: "ostatnia wiadomość jest od nas, nie wiadomo, co dopisać",
      pytania: [{ pytanie: "Co chcesz przekazać kupującemu?", przyklad: "paczka nadana dziś" }],
      tekstPoPytaniach: "Dzień dobry,\n\nuzupełniamy informację z poprzedniej wiadomości.\n\nPozdrawiamy\nKama Obuwie",
    },
  };
  const RODZAJ = { wiadomosci: "Wiadomość", dyskusje: "Dyskusja", reklamacje: "Reklamacja" };
  const STANY_U_NAS = { do_odpowiedzi: "Do odpowiedzi", przypomnienie: "Przypomnienie", rozwiazane: "Rozwiązane", nie_wymaga: "Nie wymaga odpowiedzi", zakonczone: "Zakończone" };

  // ---------- Daty ----------

  const DNI_TYG = ["nd", "pn", "wt", "śr", "cz", "pt", "sb"];
  const MIES = ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"];
  const dzien = (d) => { const x = new Date(`${d.slice(0, 10)}T12:00`); return `${x.getDate()}.${String(x.getMonth() + 1).padStart(2, "0")}`; };
  const dzienTyg = (d) => `${DNI_TYG[new Date(`${d.slice(0, 10)}T12:00`).getDay()]} ${dzien(d)}`;
  const godz = (iso) => iso.slice(11, 16).replace(/^0/, "");
  const kiedy = (iso) => { const d = iso.slice(0, 10); return d === DZIS ? `dziś ${godz(iso)}` : d === "2026-12-13" ? `wczoraj ${godz(iso)}` : `${dzien(d)} ${godz(iso)}`; };
  const zaIle = (termin) => { const n = F.dni(DZIS, termin); return n < 0 ? `${-n} dni po terminie` : n === 0 ? "dziś" : n === 1 ? "jutro" : `za ${n} dni`; };
  const slownie = (d) => { const x = new Date(`${d}T12:00`); return `${x.getDate()} ${MIES[x.getMonth()]} ${x.getFullYear()}`; };

  // ---------- Stan makiety ----------

  let s;
  let ekran;
  let stanMakiety;
  let root;
  let wewn = false;
  let zegar = [];

  const watek = (id) => s.watki.find((w) => w.id === id);
  const ui = (id) => (s.ui[id] ??= { tekst: null, oryginal: null, tryb: null, wariant: null, poprawka: false, polecenie: "", gen: false, alert: null, wysylanie: false, zal: [], koniec: null, zakonczenie: false, przyp: false, odp: {}, notatkaRob: null, zwrot: false, edNotatki: false });
  const zamowienie = (w) => (w.zamowienieId ? F.ZAMOWIENIA[w.zamowienieId] : null);
  const oferta = (w) => (w.ofertaId ? F.OFERTY[w.ofertaId] : null);
  const pilna = (w) => F.pilnaReklamacja(w);
  const doZrobienia = (w) => F.czeka(w) || pilna(w);
  const ranga = (w) => (pilna(w) ? 0 : w.zakladka === "dyskusje" && w.termin24h && w.ostatnia.od === "kupujacy" && w.stan === "do_odpowiedzi" ? 1 : 2);
  const wgPilnosci = (a, b) => ranga(a) - ranga(b) || Date.parse(a.ostatnia.kiedy) - Date.parse(b.ostatnia.kiedy);
  const licznik = (tab) => s.watki.filter((w) => w.zakladka === tab && doZrobienia(w)).length;
  const szablon = (id) => F.szablony().find((t) => t.id === id);
  const cenaPozycji = (w) => zamowienie(w)?.pozycje[0]?.cena ?? "0,00 zł";
  const naLiczbe = (k) => Number(String(k).replace(/[^\d,]/g, "").replace(",", "."));
  const zl = (n) => `${n.toFixed(2).replace(".", ",")} zł`;

  function fresh() {
    return {
      watki: F.watki(), ui: {}, tab: "wiadomosci", filtr: "zrobic", sort: "zlozono", szukaj: "", otwarty: null, tabela: false,
      tryb: null, okno: null, menu: false, podglad: false, stare: false, notka: null, konfliktPrzy: null,
      szablony: F.szablony(), szablon: "E", edycja: null, zapisano: null, zasady: F.zasady(), edZasady: null, zasadyZapisano: null,
    };
  }

  // ---------- Listy ----------

  function lista(tab = s.tab) {
    let l = s.watki.filter((w) => w.zakladka === tab);
    const q = s.szukaj.trim().toLowerCase();
    if (q) l = l.filter((w) => w.login.toLowerCase().includes(q) || (zamowienie(w)?.numer ?? "").includes(q));
    else if (s.filtr === "zrobic") l = l.filter((w) => doZrobienia(w) || w.id === s.otwarty);
    else if (s.filtr === "nierozwiazane") l = l.filter((w) => w.stan !== "zakonczone");
    else if (s.filtr === "zakonczone") l = l.filter((w) => w.stan === "zakonczone");
    if (tab === "reklamacje" && (s.filtr !== "zrobic" || q)) {
      return l.sort((a, b) => (s.sort === "termin" ? a.reklamacja.termin.localeCompare(b.reklamacja.termin) : b.reklamacja.zlozono.localeCompare(a.reklamacja.zlozono)));
    }
    if (s.filtr === "zrobic" && !q) return l.sort(wgPilnosci);
    return l.sort((a, b) => Date.parse(b.ostatnia.kiedy) - Date.parse(a.ostatnia.kiedy));
  }
  const trybTabeli = () => (s.filtr !== "zrobic" || s.szukaj.trim()) && (s.tabela || !s.otwarty);

  // Następna sprawa do zrobienia (w tej zakładce, potem w pozostałych).
  function nastepna(pomin) {
    const czeka = (tab) => s.watki.filter((w) => w.zakladka === tab && doZrobienia(w) && w.id !== pomin && !s.ui[w.id]?.koniec).sort(wgPilnosci);
    const tu = czeka(s.tab)[0];
    if (tu) return { w: tu };
    const inne = ZAKLADKI.filter((z) => z.id !== s.tab).map((z) => ({ z, n: czeka(z.id).length })).filter((x) => x.n);
    return { inne };
  }

  // ---------- Propozycja: tekst, wartości z danych ----------

  function trybPropozycji(w) {
    const u = ui(w.id);
    if (u.gen) return "generowanie";
    if (u.tryb) return u.tryb;
    return w.propozycja?.stan ?? "brak";
  }
  function startTekst(w) {
    const u = ui(w.id);
    if (u.tekst !== null) return;
    const p = w.propozycja;
    const t = p && ["gotowa", "bez_szablonu"].includes(p.stan) ? p.tekst : "";
    u.tekst = t;
    u.oryginal = t;
  }
  function wartosci(w) {
    const p = w.propozycja;
    if (!p?.wartosci) return [];
    const u = ui(w.id);
    const wariant = u.wariant ?? p.wariant;
    const klucze = POLA_WARIANTU[wariant] ?? Object.keys(p.wartosci);
    return klucze.filter((k) => SPRAWDZANE.includes(k) && p.wartosci[k]).map((k) => ({ k, v: p.wartosci[k], zrodlo: zrodlo(w, k, p.wartosci[k]), jest: (u.tekst ?? "").includes(p.wartosci[k]) }));
  }
  function zrodlo(w, k, v) {
    const zw = zamowienie(w)?.zwroty?.[0];
    if (["kwota_zwrotu", "data_zwrotu", "numer_zwrotu"].includes(k)) return zw && w.zakladka !== "reklamacje" ? `zwrot ${zw.numer}` : "wartość pozycji w zamówieniu";
    if (k === "stan_rozmiaru") {
      const r = w.propozycja.wartosci.rozmiar ?? w.propozycja.wartosci.rozmiar_docelowy;
      return `oferta: ${oferta(w)?.rozmiary[r] ?? 0} szt.`;
    }
    if (k === "rozmiar" && w.zakladka === "dyskusje") return "zamówienie: pozycja anulowana";
    return k === "rozmiar" || k === "rozmiar_docelowy" ? "z wiadomości" : "dane";
  }
  const naglowekSzablonu = (w, wariantId) => {
    const p = w.propozycja;
    const t = p?.szablon ? szablon(p.szablon) : null;
    const war = t?.warianty.find((x) => x.id === (wariantId ?? p.wariant));
    return { t, war };
  };

  // ---------- Strona: Obsługa klienta ----------

  function stronaObslugi() {
    const zakl = ZAKLADKI.map((z) => {
      const n = s.tryb === "uprawnienia" ? "–" : licznik(z.id);
      const akt = z.id === s.tab;
      return `<button type="button" class="tabs-trigger" data-state="${akt ? "active" : "inactive"}" aria-selected="${akt}" role="tab" data-co="zakladka" data-z="${z.id}" data-f="zak-${z.id}">${z.nazwa}<span class="licz ${n && n !== "–" ? "" : "text-muted"}">${n}</span></button>`;
    }).join("");
    const filtry = [["zrobic", "Do zrobienia"], ...(s.tab === "reklamacje" ? [["nierozwiazane", "Nierozwiązane"], ["zakonczone", "Zakończone"]] : []), ["wszystkie", "Wszystkie z 30 dni"]];
    const naglowek = `<div class="gora obsluga-gora">
        <h1 class="text-2xl font-medium naglowek">Obsługa klienta</h1>
        <div class="tabs-list" role="tablist" aria-label="Rodzaj spraw">${zakl}</div>
        <span class="grow"></span>
        <p class="text-sm text-muted synchro">${s.stare ? `${ik("cloud-off", "icon-sm zle")} Brak aktualnych danych z Allegro, ostatnio 9:31` : `${ik("refresh-cw", "icon-sm")} Pobrano z Allegro ${OSTATNIE_POBRANIE}, następne 10:30`}</p>
      </div>
      <div class="narzedzia">
        ${s.tryb === "uprawnienia" ? "" : `<div class="toggle-group filtry" role="group" aria-label="Filtr">${filtry.map(([id, n]) => `<button type="button" class="toggle toggle-sm" data-state="${s.filtr === id && !s.szukaj ? "on" : "off"}" aria-pressed="${s.filtr === id && !s.szukaj}" data-co="filtr" data-v="${id}" data-f="filtr-${id}">${n}</button>`).join("")}</div>
        ${s.tab === "reklamacje" ? `<label class="label" for="sort">Sortuj</label><select class="select sortuj" id="sort" data-pole="sort" data-f="sort"><option value="zlozono" ${s.sort === "zlozono" ? "selected" : ""}>Data złożenia, najnowsze</option><option value="termin" ${s.sort === "termin" ? "selected" : ""}>Termin decyzji, najbliższy</option></select>` : ""}
        <div class="szukaj">${ik("search", "icon-sm text-muted")}<input class="input" type="search" placeholder="Login albo nr zamówienia" aria-label="Szukaj po loginie albo numerze zamówienia" data-pole="szukaj" data-f="szukaj" value="${txt(s.szukaj)}"></div>`}
      </div>`;
    if (s.tryb === "uprawnienia") {
      return `${naglowek}<div class="komunikat-tresc zle-ramka" role="alert">${ik("lock", "icon-lg")}<div class="grow"><p class="font-medium">Połączenie z Allegro nie obejmuje wiadomości.</p><p class="text-sm text-muted">Bez tego nie pobierzemy wiadomości, dyskusji ani reklamacji. Połącz konto ponownie i zaakceptuj nowe uprawnienia.</p></div><button type="button" class="btn btn-important btn-sm" data-co="zewn" data-t="Makieta: tu otwiera się łączenie konta Allegro (/admin-auth/allegro-connect).">Połącz konto ponownie${ik("external-link")}</button></div>`;
    }
    const l = lista();
    if (s.filtr === "zrobic" && !s.szukaj && l.length === 0) {
      const inne = ZAKLADKI.filter((z) => z.id !== s.tab && licznik(z.id));
      return `${naglowek}<div class="pusto">${ik("circle-check", "icon-xl dobrze")}<p class="font-medium">Wszystko odpisane.</p><p class="text-sm text-muted">Nowe wiadomości sprawdzamy co 15 minut (7:00–21:00).</p>
        <div class="row">${inne.map((z) => `<button type="button" class="btn btn-sm" data-co="zakladka" data-z="${z.id}">${z.nazwa}: ${licznik(z.id)} do zrobienia${ik("arrow-right")}</button>`).join("")}
        <button type="button" class="btn btn-ghost btn-sm" data-co="filtr" data-v="wszystkie">Wszystkie z 30 dni</button></div></div>`;
    }
    if (trybTabeli()) return naglowek + tabela(l);
    if (!s.otwarty || !l.some((w) => w.id === s.otwarty)) s.otwarty = l[0]?.id ?? null;
    const w = watek(s.otwarty);
    return `${naglowek}<div class="praca">
      ${kolejka(l)}
      ${w ? widokWatku(w) : `<div class="pusto">${ik("search")}<p>Nic nie pasuje do wyszukiwania.</p></div>`}
      ${w ? kontekst(w) : ""}
    </div>`;
  }

  function znacznikPropozycji(w) {
    if (s.ui[w.id]?.koniec) return "";
    if (!["do_odpowiedzi"].includes(w.stan) || !w.propozycja) return "";
    const st = trybPropozycji(w);
    const m = { gotowa: ["sparkles", "Propozycja"], bez_szablonu: ["sparkles", "Propozycja bez szablonu"], pytania: ["info", "Pytania od AI"], wybor: ["list-checks", "Wybierz wariant"], generowanie: ["loader-circle", "AI pisze"], blad: ["circle-alert", "Bez propozycji"], limit: ["circle-alert", "Bez propozycji"] }[st];
    return m ? `<span class="znak ${st === "pytania" || st === "wybor" ? "uwaga" : ""}">${ik(m[0], `icon-sm ${st === "generowanie" ? "spin" : ""}`)}${m[1]}</span>` : "";
  }
  function pilnosc(w) {
    if (w.reklamacja && !w.reklamacja.decyzja && w.stan !== "zakonczone") {
      const n = F.dni(DZIS, w.reklamacja.termin);
      return `<span class="znak ${n <= 3 ? "zle" : ""}">${ik(n <= 3 ? "triangle-alert" : "clock", "icon-sm")}decyzja do ${dzien(w.reklamacja.termin)}, ${zaIle(w.reklamacja.termin)}</span>`;
    }
    if (ranga(w) === 1) return `<span class="znak ${w.termin24h.startsWith(DZIS) ? "zle" : ""}">${ik("clock", "icon-sm")}1. odpowiedź do ${w.termin24h.startsWith(DZIS) ? "" : `${dzienTyg(w.termin24h)} `}${godz(w.termin24h)}</span>`;
    if (w.stan === "przypomnienie" && w.przypomnienie) return `<span class="znak">${ik("bell", "icon-sm")}przypomnienie ${w.przypomnienie.data <= DZIS ? "na dziś" : dzienTyg(w.przypomnienie.data)}</span>`;
    return "";
  }
  function stanBadge(w) {
    const u = s.ui[w.id];
    if (u?.koniec && w.stan === "do_odpowiedzi") return `<span class="badge badge-outline">Wysłano</span>`;
    const cls = w.stan === "do_odpowiedzi" ? "badge" : "badge badge-outline";
    return `<span class="${cls}">${STANY_U_NAS[w.stan]}</span>`;
  }

  function kolejka(l) {
    const tytul = s.szukaj ? `Wyniki: ${l.length}` : s.filtr === "zrobic" ? `Kolejka: ${l.filter(doZrobienia).length}` : `${{ wszystkie: "Wszystkie z 30 dni", nierozwiazane: "Nierozwiązane", zakonczone: "Zakończone" }[s.filtr]}: ${l.length}`;
    return `<nav class="kolejka" aria-label="Sprawy">
      <div class="kolejka-gora"><p class="text-sm font-medium">${tytul}</p>${s.filtr !== "zrobic" || s.szukaj ? `<button type="button" class="btn btn-ghost btn-sm" data-co="tabela">Tabela</button>` : `<span class="text-xs text-muted">pilne na górze</span>`}</div>
      <ul data-s="kolejka">${l.map((w) => {
        const akt = w.id === s.otwarty;
        const zrobione = s.ui[w.id]?.koniec || !doZrobienia(w);
        return `<li><button type="button" class="pozycja ${akt ? "aktywna" : ""} ${zrobione && s.filtr === "zrobic" ? "zrobiona" : ""}" data-co="otworz" data-w="${w.id}" data-f="poz-${w.id}" ${akt ? 'aria-current="true"' : ""}>
          <span class="poz-1"><b>${txt(w.login)}</b><span class="text-xs text-muted">${kiedy(w.ostatnia.kiedy)}</span></span>
          <span class="poz-2">${txt(w.temat)}${w.zakladka !== "wiadomosci" ? ` · ${txt(w.powod)}` : ""}</span>
          <span class="poz-3">${zrobione && s.ui[w.id]?.koniec ? `<span class="znak dobrze">${ik("check", "icon-sm")}${txt(s.ui[w.id].koniec.opis ?? "Wysłano")}</span>` : `${pilnosc(w)}${znacznikPropozycji(w)}`}${s.filtr !== "zrobic" || s.szukaj ? stanBadge(w) : ""}</span>
        </button></li>`;
      }).join("")}</ul></nav>`;
  }

  function tabela(l) {
    const rekl = s.tab === "reklamacje";
    const kol = ["Kupujący", rekl ? "Powód" : "Temat", "Oferta / zamówienie", rekl ? "Złożono" : "Ostatnia wiadomość", ...(rekl ? ["Termin decyzji"] : []), "Stan u nas", "Propozycja"];
    if (!l.length) return `<div class="pusto">${ik("search")}<p class="font-medium">Brak spraw dla „${txt(s.szukaj)}”.</p><p class="text-sm text-muted">Szukamy po loginie i numerze zamówienia z ostatnich 30 dni.</p><button type="button" class="btn btn-sm" data-co="wyczysc">Wyczyść wyszukiwanie</button></div>`;
    return `<div class="table-container"><table class="table tabela"><thead><tr>${kol.map((k) => `<th>${k}</th>`).join("")}</tr></thead><tbody>
      ${l.map((w) => {
        const z = zamowienie(w);
        const of = oferta(w);
        const term = rekl ? (() => {
          const r = w.reklamacja;
          if (r.decyzja) return `<span class="text-muted">decyzja ${dzien(r.decyzja.kiedy)}</span>`;
          if (w.stan === "zakonczone") return "–";
          const n = F.dni(DZIS, r.termin);
          return `<span class="${n <= 3 ? "zle font-medium" : ""}">${n <= 3 ? ik("triangle-alert", "icon-sm") : ""} ${dzien(r.termin)}, ${zaIle(r.termin)}</span>`;
        })() : "";
        return `<tr><td><button type="button" class="link-wiersz" data-co="otworz" data-w="${w.id}" data-f="tab-${w.id}">${txt(w.login)}</button></td>
          <td>${txt(rekl ? w.powod : w.temat)}</td>
          <td class="text-muted"><span class="przyciete">${of ? txt(of.nazwa) : "–"}</span>${z ? `<span class="mono text-xs">zam. ${z.numer}</span>` : ""}</td>
          <td>${rekl ? dzien(w.reklamacja.zlozono) : kiedy(w.ostatnia.kiedy)}</td>${rekl ? `<td>${term}</td>` : ""}
          <td>${stanBadge(w)}</td><td>${znacznikPropozycji(w) || '<span class="text-muted">–</span>'}</td></tr>`;
      }).join("")}</tbody></table></div>`;
  }

  // ---------- Wątek ----------

  function widokWatku(w) {
    const z = zamowienie(w);
    const u = ui(w.id);
    const banery = [];
    if (w.otwartyPrzez) banery.push(`<div class="baner" role="note">${ik("user", "icon-sm")}<p><b>${w.otwartyPrzez} ma otwarty ten wątek</b> (od 10:12). Możecie pisać oboje, ustalcie, kto odpowiada.</p></div>`);
    if (w.stan === "przypomnienie" && w.przypomnienie && w.przypomnienie.data <= DZIS) banery.push(`<div class="baner przyp" role="note">${ik("bell", "icon-sm")}<div class="grow"><p><b>Przypomnienie na dziś.</b> ${txt(w.przypomnienie.notatka)}</p><p class="text-xs text-muted">Notatka: ${txt(w.notatka?.kto)}, ${kiedy(w.notatka?.kiedy ?? DZIS)}</p></div></div>`);
    if (w.reklamacja && w.stan === "rozwiazane" && !w.reklamacja.decyzja) {
      const n = F.dni(DZIS, w.reklamacja.termin);
      banery.push(`<div class="baner ${n <= 3 ? "zle-ramka" : ""}" role="${n <= 3 ? "alert" : "note"}">${ik("triangle-alert", `icon-sm ${n <= 3 ? "zle" : ""}`)}<div class="grow"><p><b>Oznaczona jako rozwiązana, ale bez decyzji w Allegro.</b> Termin decyzji ${dzienTyg(w.reklamacja.termin)}, ${zaIle(w.reklamacja.termin)}. Brak decyzji do terminu oznacza uznanie reklamacji.</p></div></div>`);
    }
    const allegroLink = w.zrodlo === "issues" ? "Otwórz w Allegro" : "Otwórz w Allegro";
    return `<article class="watek" aria-label="Sprawa ${txt(w.login)}">
      <header class="watek-gora">
        <div class="grow"><h2 class="text-lg font-medium">${txt(w.login)} <span class="text-muted font-normal">· ${txt(w.temat)}</span></h2>
          <p class="text-xs text-muted">${txt(w.powod)}${w.powodKod && w.powodKod !== "DISPUTE" ? ` (${w.powodKod})` : ""}${w.zrodlo === "issues" && w.zakladka === "dyskusje" ? " · starsza dyskusja" : ""}${z ? ` · zamówienie ${z.numer}` : " · bez zamówienia"} · Allegro: ${txt(w.allegroStatus)}</p></div>
        ${stanBadge(w)}
        <button type="button" class="btn btn-ghost btn-sm" data-co="zewn" data-t="Makieta: tu otwiera się wątek w Allegro w nowej karcie." aria-label="${allegroLink}, nowa karta" title="${allegroLink}">${ik("external-link")}</button>
      </header>
      ${w.reklamacja ? przebieg(w) : ""}
      ${banery.join("")}
      <div class="rozmowa" data-s="rozmowa-${w.id}">${w.wiadomosci.map(wiadomosc).join("")}</div>
      ${pisanie(w, u)}
    </article>`;
  }

  function wiadomosc(m) {
    if (m.od === "allegro") return `<p class="sys">${ik("info", "icon-sm")}${txt(m.tekst)} · ${kiedy(m.kiedy)}</p>`;
    const kto = m.od === "my" ? `${m.kto === JA ? "Ty" : txt(m.kto ?? "Sklep")}` : "Kupujący";
    return `<div class="wiad ${m.od === "my" ? "nasza" : ""} ${m.nowa ? "nowa" : ""}">
      <p class="wiad-kto">${m.nowa ? `<span class="badge">Nowa</span>` : ""}<b>${kto}</b><span>${kiedy(m.kiedy)}</span></p>
      <p class="wiad-tresc">${txt(m.tekst).replace(/\n/g, "<br>")}</p>
      ${m.zalaczniki?.length ? `<div class="zal">${m.zalaczniki.map((a) => `<button type="button" class="plik" data-co="zewn" data-t="Makieta: podgląd załącznika ${txt(a.nazwa)}.">${ik(a.typ === "pdf" ? "text" : "image", "icon-sm")}${txt(a.nazwa)}<span class="text-muted">${a.rozmiar}</span></button>`).join("")}</div>` : ""}
    </div>`;
  }

  // Przebieg reklamacji: odesłanie → decyzja → zwrot wpłaty, z terminem.
  function przebieg(w) {
    const r = w.reklamacja;
    const u = ui(w.id);
    const n = F.dni(DZIS, r.termin);
    const zeZwrotem = r.decyzja && /zwrot/i.test(r.decyzja.rozwiazanie);
    const kwota = r.decyzja?.kwota ?? w.zwrotWplaty?.kwota ?? cenaPozycji(w);
    const krok = (nazwa, stan, tresc, akcja = "") => `<li class="krok" data-stan="${stan}"><span class="krok-ikona">${ik({ ok: "circle-check", zle: "circle-alert", czeka: "clock", brak: "minus" }[stan], `icon-sm ${stan === "ok" ? "dobrze" : stan === "zle" ? "zle" : "text-muted"}`)}</span><div><p class="text-xs text-muted">${nazwa}</p><p class="text-sm">${tresc}</p>${akcja}</div></li>`;
    const odesl = r.odeslanie ? krok("Odesłanie", "ok", `${txt(r.odeslanie.sposob)} · ${dzien(r.odeslanie.kiedy)}`) : krok("Odesłanie", "brak", "jeszcze nie wybrane");
    let decyzja;
    if (r.decyzja) decyzja = krok("Decyzja", "ok", `Uznana: ${txt(r.decyzja.rozwiazanie)}${r.decyzja.kwota ? ` ${r.decyzja.kwota}` : ""} · ${dzien(r.decyzja.kiedy)}`);
    else if (r.czesciowa === "odeslanie_bez_decyzji") decyzja = krok("Decyzja", "zle", "<b>Nie wysłana</b>: Allegro odrzuciło zapytanie 11.12. Prośba o odesłanie przeszła.", `<button type="button" class="btn btn-sm btn-important" data-co="dokoncz" data-w="${w.id}" data-f="dokoncz" ${u.wysylanie ? "disabled" : ""}>${u.wysylanie ? `${ik("loader-circle", "spin")}Wysyłanie…` : "Dokończ: wyślij uznanie z wymianą"}</button>`);
    else if (r.odeslanie && w.przypomnienie) decyzja = krok("Decyzja", "czeka", `po otrzymaniu butów, przypomnienie ${dzienTyg(w.przypomnienie.data)}`);
    else decyzja = krok("Decyzja", "brak", w.stan === "zakonczone" ? "–" : "brak");
    let zwrot;
    if (!r.decyzja) zwrot = krok("Zwrot wpłaty", "brak", "po uznaniu ze zwrotem");
    else if (!zeZwrotem) zwrot = krok("Zwrot wpłaty", "brak", "nie dotyczy");
    else if (w.stan === "zakonczone" || u.zwrot) zwrot = krok("Zwrot wpłaty", "ok", `${kwota} · ${u.zwrot ? "zlecony dziś" : "wykonany"}`);
    else if (w.zwrotWplaty?.mozliwy === false) zwrot = krok("Zwrot wpłaty", "czeka", `<b>${kwota}</b>: ${txt(w.zwrotWplaty.powod)}`, `<button type="button" class="btn btn-sm" data-co="zewn" data-t="Makieta: tu otwiera się zwrot wpłaty w Sales Center (nowa karta)." data-f="sales">Zwróć w Sales Center${ik("external-link")}</button>`);
    else zwrot = krok("Zwrot wpłaty", "czeka", `<b>do zrobienia</b>: ${kwota}`, `<button type="button" class="btn btn-sm btn-important" data-co="zwrot" data-w="${w.id}" data-f="zwrot">Zwróć wpłatę ${kwota}</button>`);
    const term = r.decyzja || w.stan === "zakonczone"
      ? `<p class="termin text-sm text-muted">${ik("calendar", "icon-sm")}${r.decyzja ? `Decyzja wysłana ${dzien(r.decyzja.kiedy)}, termin był do ${dzien(r.termin)}` : `Termin decyzji był ${dzien(r.termin)}`}</p>`
      : `<p class="termin text-sm ${n <= 3 ? "zle font-medium" : ""}">${ik(n <= 3 ? "triangle-alert" : "calendar", "icon-sm")}Decyzja do ${dzienTyg(r.termin)}, ${zaIle(r.termin)}</p>`;
    return `<section class="przebieg" aria-label="Przebieg reklamacji">
      <div class="przebieg-gora"><p class="text-sm"><b>Reklamacja</b> złożona ${dzien(r.zlozono)} · oczekuje: ${txt(r.oczekiwanie)} · ${txt(r.podstawa)}</p>${term}</div>
      <ol class="kroki">${odesl}${decyzja}${zwrot}</ol></section>`;
  }

  // Pole odpowiedzi i wszystko, co je zastępuje (pytania, wybór wariantu, „co dalej”).
  function pisanie(w, u) {
    if (w.stan === "zakonczone") return `<div class="pisz koniec"><p class="text-sm text-muted">${ik("lock", "icon-sm")} Sprawa zakończona w Allegro, odpowiedź nie jest już możliwa. Nowa sprawa tego kupującego pojawi się jako osobny wątek.</p></div>`;
    if (u.koniec) return coDalej(w, u);
    if (w.zakladka !== "wiadomosci" && w.stan === "do_odpowiedzi" && w.ostatnia.od === "my" && !u.piszeDalej) {
      return coDalej(w, u, { naglowek: `Ostatnia odpowiedź: ${kiedy(w.ostatnia.kiedy)}.`, dopisek: "Sprawa nie ma jeszcze oznaczenia, więc liczy się jako „Do odpowiedzi”.", bezOznaczenia: true });
    }
    const st = trybPropozycji(w);
    if (st === "pytania") return pytania(w, u);
    if (st === "wybor" && !u.wariant) return wyborWariantu(w);
    startTekst(w);
    return `<div class="pisz">${pasekPropozycji(w, u, st)}
      ${u.poprawka ? `<div class="poprawka"><label class="label" for="polecenie">Co zmienić w propozycji?</label><div class="row"><input class="input" id="polecenie" data-pole="polecenie" data-f="polecenie" placeholder="np. krócej, bez zdania o wymianie" value="${txt(u.polecenie)}"><button type="button" class="btn btn-sm btn-important" data-co="popraw" data-f="popraw-tak">Popraw</button><button type="button" class="btn btn-sm btn-ghost" data-co="popraw-anuluj">Anuluj</button></div></div>` : ""}
      <label class="tylko-czytnik" for="odp">Odpowiedź do ${txt(w.login)}</label>
      <textarea class="textarea odp" id="odp" data-pole="tekst" data-f="tekst" rows="7" placeholder="${st === "generowanie" ? "Możesz pisać sam. Gotowa propozycja nie nadpisze Twojego tekstu." : "Napisz odpowiedź"}" ${u.wysylanie ? "readonly" : ""}>${txt(u.tekst)}</textarea>
      <div class="pod-tekstem" id="pod-tekstem">${podTekstem(w, u)}</div>
      ${u.zal.length ? `<div class="zal">${u.zal.map((a, i) => `<span class="plik">${ik(a.typ === "pdf" ? "text" : "image", "icon-sm")}${txt(a.nazwa)}<span class="text-muted">${a.rozmiar}</span><button type="button" class="btn btn-ghost btn-icon mini" data-co="usun-zal" data-i="${i}" aria-label="Usuń załącznik ${txt(a.nazwa)}">${ik("x", "icon-sm")}</button></span>`).join("")}</div>` : ""}
      ${u.alert ? alertWysylki(w, u) : pasekAkcji(w, u)}
      ${u.przyp ? `<div class="przyp-wybor">${wyborPrzypomnienia(w, u, false)}</div>` : ""}
    </div>`;
  }

  function podTekstem(w, u) {
    const v = trybPropozycji(w) === "gotowa" || trybPropozycji(w) === "wybor" ? wartosci(w) : [];
    const dl = (u.tekst ?? "").length;
    return `${v.length ? `<ul class="wartosci" aria-label="Wartości z danych w tekście">${v.map((x) => `<li class="wart ${x.jest ? "" : "brak"}">${ik(x.jest ? "check" : "triangle-alert", "icon-sm")}<span><mark>${txt(x.v)}</mark> <span class="text-muted">${NAZWY_POL[x.k]}, ${txt(x.zrodlo)}</span>${x.jest ? "" : ` <b>brak w tekście</b>`}</span></li>`).join("")}</ul>` : "<span></span>"}
      <span class="text-xs ${dl > 2000 ? "zle" : "text-muted"} znaki">${dl} / 2000</span>`;
  }

  function pasekPropozycji(w, u, st) {
    const p = w.propozycja;
    const akcjeAI = `<div class="ai-akcje"><button type="button" class="btn btn-ghost btn-sm" data-co="ponownie" data-f="ponownie" ${u.gen ? "disabled" : ""}>${ik("refresh-cw")}Wygeneruj ponownie</button>${st === "gotowa" || st === "bez_szablonu" || st === "wybor" ? `<button type="button" class="btn btn-ghost btn-sm" data-co="poprawka" data-f="poprawka" aria-expanded="${u.poprawka}" ${u.gen ? "disabled" : ""}>${ik("wand-sparkles")}Popraw promptem</button>` : ""}</div>`;
    if (st === "generowanie") return `<div class="propozycja-gora">${ik("loader-circle", "spin")}<p class="grow text-sm"><b>AI przygotowuje odpowiedź…</b> <span class="text-muted">zwykle kilka sekund</span></p></div>`;
    if (st === "blad") return `<div class="propozycja-gora zle-ramka" role="alert">${ik("circle-alert", "zle")}<div class="grow"><p class="text-sm"><b>Nie udało się przygotować odpowiedzi.</b> ${txt(p.powod)}</p><p class="text-xs text-muted">Możesz napisać ją sam albo spróbować jeszcze raz.</p></div><button type="button" class="btn btn-sm" data-co="ponownie" data-f="ponownie">${ik("refresh-cw")}Spróbuj ponownie</button></div>`;
    if (st === "limit") return `<div class="propozycja-gora zle-ramka" role="alert">${ik("circle-alert", "zle")}<div class="grow"><p class="text-sm"><b>Limit AI wyczerpany.</b> Propozycje wrócą jutro o 0:00. Napisz odpowiedź sam.</p></div></div>`;
    if (st === "reczne") return `<div class="propozycja-gora">${ik("pencil", "text-muted")}<p class="grow text-sm text-muted">Piszesz sam, bez propozycji AI.</p><button type="button" class="btn btn-ghost btn-sm" data-co="ponownie" data-f="ponownie">${ik("sparkles")}Przygotuj propozycję</button></div>`;
    if (st === "brak") return `<div class="propozycja-gora"><p class="grow text-sm text-muted">Brak propozycji: ostatnia wiadomość jest od nas.</p><button type="button" class="btn btn-sm" data-co="ponownie" data-f="ponownie">${ik("sparkles")}Przygotuj propozycję</button></div>`;
    if (st === "bez_szablonu") return `<div class="propozycja-gora dwa">${ik("sparkles", "text-brand")}<div class="grow"><div class="row between"><p class="text-sm"><b>Bez szablonu</b> <span class="text-muted">· tylko z „Zasad dla AI”</span></p>${akcjeAI}</div><p class="text-xs text-muted">${txt(p.uzasadnienie)}</p></div></div>`;
    const { t, war } = naglowekSzablonu(w, u.wariant);
    const zDanych = p.skad === "dane" && !u.wariant;
    const skad = w.zakladka === "reklamacje"
      ? `<span class="badge badge-outline">wybierasz w oknie uznania</span> <span class="text-muted">${txt(p.uzasadnienie.replace(/^wybór w oknie „Uznaj reklamację”: /, "teraz: "))}</span>`
      : zDanych ? `<span class="badge badge-outline">${ik("check")}z danych</span> <span class="text-muted">${txt(p.uzasadnienie.replace(/^z danych: /, ""))}</span>`
        : u.odp && Object.keys(u.odp).length ? `<span class="badge badge-outline">z Twoich odpowiedzi</span> <span class="text-muted">${txt(Object.values(u.odp).join("; "))}</span> <button type="button" class="btn-link text-xs" data-co="zmien-odp">Zmień odpowiedzi</button>`
          : `<span class="badge badge-outline">${ik("user")}wybrany przez Ciebie</span> <button type="button" class="btn-link text-xs" data-co="zmien-wariant">Zmień wariant</button>`;
    const tytul = war ? `${war.id.length <= 3 ? `${war.id} · ` : ""}${txt(war.nazwa)}` : t ? `Szablon ${t.id}` : "Propozycja z Twoich odpowiedzi";
    return `<div class="propozycja-gora dwa">${ik("sparkles", "text-brand")}<div class="grow"><div class="row between"><p class="text-sm"><b>${tytul}</b>${u.poprawiona ? ` <span class="badge badge-secondary">poprawiona</span>` : ""}</p>${akcjeAI}</div><p class="text-xs skad">${t ? `<span class="text-muted">Szablon ${t.id}: ${txt(t.nazwa)} ·</span>` : ""}${skad}</p></div></div>`;
  }

  function pasekAkcji(w, u) {
    const wiad = w.zakladka === "wiadomosci";
    const rekl = w.zakladka === "reklamacje";
    const pusty = !(u.tekst ?? "").trim();
    const wysyl = u.wysylanie ? `${ik("loader-circle", "spin")}Wysyłanie…` : null;
    const lewo = `<button type="button" class="btn btn-ghost btn-sm" data-co="zalacz" data-f="zalacz" title="Obrazy i PDF, do 2 MB">${ik("paperclip")}Załącz</button>
      ${wiad && w.stan !== "nie_wymaga" ? `<button type="button" class="btn btn-ghost btn-sm" data-co="nie-wymaga" data-f="nie-wymaga">${ik("check-check")}Nie wymaga odpowiedzi</button>` : ""}
      ${wiad ? `<button type="button" class="btn btn-ghost btn-sm" data-co="przyp" data-f="przyp" aria-expanded="${u.przyp}">${ik("bell")}Przypomnij</button>` : ""}`;
    let prawo;
    if (rekl && !w.reklamacja.decyzja && !w.reklamacja.odeslanie) {
      prawo = `<button type="button" class="btn btn-sm" data-co="wyslij" data-f="wyslij" ${u.wysylanie || pusty ? "disabled" : ""}>${wysyl ?? "Wyślij tylko wiadomość"}</button>
        <button type="button" class="btn btn-sm btn-important" data-co="uznaj" data-f="uznaj">${ik("check")}Uznaj reklamację…</button>`;
    } else {
      const konczenie = w.zrodlo === "issues" && w.zakladka === "dyskusje";
      prawo = `${konczenie ? `<button type="button" class="toggle toggle-outline toggle-sm" data-state="${u.zakonczenie ? "on" : "off"}" aria-pressed="${u.zakonczenie}" data-co="zakonczenie" data-f="zakonczenie" title="Wiadomość pójdzie z prośbą o zakończenie dyskusji (END_REQUEST)">${ik(u.zakonczenie ? "check" : "square", "icon-sm")}Poproś o zakończenie</button>` : ""}
        <button type="button" class="btn btn-sm btn-important" data-co="wyslij" data-f="wyslij" ${u.wysylanie || pusty ? "disabled" : ""}>${wysyl ?? `${ik("send")}${u.zakonczenie ? "Wyślij z prośbą o zakończenie" : "Wyślij"}`}</button>`;
    }
    return `<div class="akcje"><div class="row">${lewo}</div><div class="row">${prawo}</div></div>`;
  }

  function alertWysylki(w, u) {
    if (u.alert === "konflikt") {
      return `<div class="alert-wysylki" role="alert">${ik("triangle-alert", "zle")}<div class="grow"><p class="text-sm"><b>Od otwarcia wątku pojawiła się nowa wiadomość</b> (wyżej, oznaczona „Nowa”). Twoja odpowiedź mogła jej nie uwzględniać.</p></div>
        <button type="button" class="btn btn-sm" data-co="wroc" data-f="wroc">Wróć</button><button type="button" class="btn btn-sm btn-important" data-co="wyslij-mimo" data-f="wyslij-mimo">Wyślij mimo to</button></div>`;
    }
    return `<div class="alert-wysylki" role="alert">${ik("circle-alert", "zle")}<div class="grow"><p class="text-sm"><b>Nie udało się wysłać.</b> Allegro nie odpowiedziało. Tekst i załączniki zostały. Przed ponowieniem sprawdzimy, czy wiadomość jednak nie doszła.</p></div>
      <button type="button" class="btn btn-sm btn-important" data-co="wyslij-mimo" data-f="ponow" ${u.wysylanie ? "disabled" : ""}>${u.wysylanie ? `${ik("loader-circle", "spin")}Wysyłanie…` : `${ik("refresh-cw")}Spróbuj ponownie`}</button></div>`;
  }

  function pytania(w, u) {
    const p = w.propozycja;
    return `<div class="pisz"><div class="propozycja-gora uwaga-ramka">${ik("info", "text-brand")}<div class="grow"><p class="text-sm"><b>AI potrzebuje Twojej odpowiedzi</b>, zanim coś zaproponuje.</p><p class="text-xs text-muted">Powód: ${txt(p.uzasadnienie)}. Odpowiedzi trafią tylko do tej propozycji.</p></div></div>
      <form class="pytania" data-co-submit="pytania">${p.pytania.map((q, i) => `<div class="field"><label class="label" for="pyt-${i}">${i + 1}. ${txt(q.pytanie)}</label><input class="input" id="pyt-${i}" data-pole="odp" data-i="${i}" data-f="pyt-${i}" placeholder="np. ${txt(q.przyklad)}" value="${txt(u.odp[i] ?? "")}" ${u.bladPytan && !(u.odp[i] ?? "").trim() ? 'aria-invalid="true" aria-describedby="pyt-blad"' : ""}></div>`).join("")}
        ${u.bladPytan ? `<p class="field-error zle" id="pyt-blad" role="alert">Odpowiedz na oba pytania albo napisz odpowiedź sam.</p>` : ""}
        <div class="akcje"><div class="row"><button type="button" class="btn btn-ghost btn-sm" data-co="pisz-sam" data-f="pisz-sam">${ik("pencil")}Napisz sam</button></div>
        <div class="row"><button type="button" class="btn btn-sm btn-important" data-co="przygotuj" data-f="przygotuj">${ik("sparkles")}Przygotuj odpowiedź</button></div></div></form></div>`;
  }

  function wyborWariantu(w) {
    const p = w.propozycja;
    const t = szablon(p.szablon);
    const zw = zamowienie(w)?.zwroty?.[0];
    const warunek = { B1: zw ? `${ik("check", "icon-sm dobrze")}w zamówieniu: pozycja ${p.wartosci.rozmiar} anulowana, zwrot ${zw.kwota} z ${dzien(zw.data)} (${zw.numer})` : "", B2: `${ik("minus", "icon-sm")}zakłada, że zwrotu nie było, a w danych jest zwrot ${zw?.kwota ?? ""}` };
    return `<div class="pisz"><div class="propozycja-gora uwaga-ramka">${ik("list-checks", "text-brand")}<div class="grow"><p class="text-sm"><b>Szablon ${t.id}: ${txt(t.nazwa)}</b> · wybierz wariant</p><p class="text-xs text-muted">${txt(p.uzasadnienie)}</p></div></div>
      <div class="warianty" role="radiogroup" aria-label="Wariant odpowiedzi">${p.warianty.map((v) => `<button type="button" class="wariant-karta" role="radio" aria-checked="false" data-co="wariant" data-v="${v.id}" data-f="war-${v.id}">
        <span class="radio" aria-hidden="true"></span><span class="grow"><b>${v.id}: ${txt(v.nazwa)}</b><span class="text-xs warunek">${warunek[v.id] ?? ""}</span><span class="wariant-tekst">${txt(v.tekst.split("\n\n")[1] ?? "")}</span></span></button>`).join("")}</div>
      <div class="akcje"><div class="row"><button type="button" class="btn btn-ghost btn-sm" data-co="pisz-sam" data-f="pisz-sam">${ik("pencil")}Napisz sam</button></div><div class="row"><button type="button" class="btn btn-sm btn-important" disabled>${ik("send")}Wyślij</button></div></div></div>`;
  }

  function wyborPrzypomnienia(w, u, zRozwiazane) {
    const nota = u.notatkaRob ?? w.notatka?.tekst ?? "";
    return `<div class="field"><label class="label" for="nota">Notatka do wątku <span class="text-muted font-normal">(opcjonalnie, widać ją w wątku i na liście)</span></label>
        <textarea class="textarea" id="nota" rows="2" data-pole="nota" data-f="nota" placeholder="np. czekamy na odpowiedź DPD">${txt(nota)}</textarea></div>
      <div class="zamknij-wybor" role="group" aria-label="Co dalej">
        ${zRozwiazane ? `<button type="button" class="btn btn-sm btn-important" data-co="zamknij" data-v="rozwiazane" data-f="z-rozw">${ik("circle-check")}Rozwiązane</button><span class="text-sm text-muted">albo przypomnij:</span>` : `<span class="text-sm text-muted">Przypomnij:</span>`}
        <button type="button" class="btn btn-sm" data-co="zamknij" data-v="${JUTRO}" data-f="z-jutro">${ik("bell")}Jutro, ${dzienTyg(JUTRO)}</button>
        <button type="button" class="btn btn-sm" data-co="zamknij" data-v="${ZA2}" data-f="z-2dni">Za 2 dni robocze, ${dzienTyg(ZA2)}</button>
        <span class="data-wybor"><label class="tylko-czytnik" for="data-przyp">Inna data przypomnienia</label><input class="input" type="date" id="data-przyp" min="${JUTRO}" data-pole="dataPrzyp" data-f="data-przyp" value="${u.dataPrzyp ?? ""}"><button type="button" class="btn btn-sm" data-co="zamknij" data-v="data" data-f="z-data" ${u.dataPrzyp ? "" : "disabled"}>${ik("calendar")}Ustaw</button></span>
      </div>
      <p class="text-xs text-muted">Przypomnienie wraca o 7:00 w wybranym dniu.${zRozwiazane ? " Bez wyboru sprawa zostaje „Do odpowiedzi”." : ""}</p>`;
  }

  function coDalej(w, u, k = u.koniec) {
    const nast = nastepna(w.id);
    const dalej = nast.w
      ? `<button type="button" class="btn btn-sm ${k.wybor || w.zakladka === "wiadomosci" ? "btn-important" : ""}" data-co="otworz" data-w="${nast.w.id}" data-f="nastepna">Następna: ${txt(nast.w.login)}, ${txt(nast.w.temat)}${ik("arrow-right")}</button>`
      : nast.inne.length ? `<span class="text-sm text-muted">W tej zakładce wszystko.</span>${nast.inne.map((x) => `<button type="button" class="btn btn-sm btn-important" data-co="zakladka" data-z="${x.z.id}" data-f="nastepna">${x.z.nazwa}: ${x.n}${ik("arrow-right")}</button>`).join("")}`
        : `<span class="text-sm dobrze">${ik("circle-check", "icon-sm")} Wszystko odpisane.</span>`;
    const naglowek = `<p class="text-sm">${ik(k.bezOznaczenia ? "info" : "circle-check", k.bezOznaczenia ? "text-muted" : "dobrze")} <b>${txt(k.naglowek)}</b> ${k.dopisek ? `<span class="text-muted">${txt(k.dopisek)}</span>` : ""}</p>`;
    const zwrot = w.reklamacja?.decyzja && /zwrot/i.test(w.reklamacja.decyzja.rozwiazanie) && !u.zwrot && w.zwrotWplaty?.mozliwy !== false
      ? `<p class="text-sm uwaga-tekst">${ik("triangle-alert", "icon-sm")} Pieniądze jeszcze nie wyszły: <button type="button" class="btn btn-sm btn-important" data-co="zwrot" data-w="${w.id}" data-f="zwrot2">Zwróć wpłatę ${w.reklamacja.decyzja.kwota ?? cenaPozycji(w)}</button></p>` : "";
    if (w.zakladka === "wiadomosci" || k.wybor) {
      return `<div class="pisz koniec" role="status">${naglowek}
        ${k.wybor ? `<p class="text-sm">${ik(k.wybor === "Rozwiązane" ? "check" : "bell", "icon-sm")} ${txt(k.wybor)}${k.nota ? ` · notatka: „${txt(k.nota)}”` : ""} <button type="button" class="btn-link text-xs" data-co="zmien-wybor">Zmień</button></p>` : ""}
        ${zwrot}
        ${u.przyp && !k.wybor ? `<div class="przyp-wybor">${wyborPrzypomnienia(w, u, false)}</div>` : ""}
        <div class="row wrap">${w.zakladka === "wiadomosci" && !k.wybor && !u.przyp ? `<button type="button" class="btn btn-ghost btn-sm" data-co="przyp" data-f="przyp">${ik("bell")}Przypomnij</button>` : ""}${k.cofnij ? `<button type="button" class="btn btn-ghost btn-sm" data-co="cofnij" data-f="cofnij">${ik("undo-2")}Cofnij</button>` : ""}<span class="grow"></span>${dalej}</div></div>`;
    }
    return `<div class="pisz koniec co-dalej" role="group" aria-label="Co dalej z tą sprawą">${naglowek}${zwrot}
      <p class="text-sm font-medium">Co dalej z tą sprawą?</p>
      ${wyborPrzypomnienia(w, u, true)}
      <div class="row wrap">${k.bezOznaczenia ? `<button type="button" class="btn btn-ghost btn-sm" data-co="pisz-dalej" data-f="pisz-dalej">${ik("pencil")}Napisz kolejną wiadomość</button>` : ""}<span class="grow"></span>${nast.w ? `<button type="button" class="btn btn-ghost btn-sm" data-co="otworz" data-w="${nast.w.id}" data-f="pomin">Zostaw „Do odpowiedzi”, następna${ik("arrow-right")}</button>` : ""}</div></div>`;
  }

  // ---------- Kontekst: oferta, zamówienie, zwroty, notatka ----------

  function kontekst(w) {
    const of = oferta(w);
    const z = zamowienie(w);
    const u = ui(w.id);
    const wart = w.propozycja?.wartosci ?? {};
    const wartWidoczne = ["gotowa", "wybor"].includes(trybPropozycji(w)) && !u.koniec;
    const rozm = wartWidoczne ? (wart.rozmiar_docelowy ?? (w.zakladka === "wiadomosci" ? wart.rozmiar : null)) : null;
    const zwrotZaznaczony = (zw) => wartWidoczne && (wart.numer_zwrotu === zw.numer || wart.kwota_zwrotu === zw.kwota);
    const oferty = of ? `<section class="kontekst-blok"><h3 class="text-xs text-muted">Oferta</h3>
      <div class="row oferta"><span class="foto">${F.foto(of.kolor)}</span><div class="grow"><p class="text-sm font-medium przyciete-2">${txt(of.nazwa)}</p><p class="text-xs text-muted">${of.cena} · <span class="mono">${w.ofertaId}</span></p></div></div>
      <p class="text-xs text-muted">Rozmiary i stan teraz</p>
      <ul class="rozmiary">${Object.entries(of.rozmiary).map(([r, n]) => `<li class="${n ? "" : "zero"} ${rozm === r ? "zazn" : ""}" title="wkładka ${String(of.dlugosciWkladek[r]).replace(".", ",")} cm"><b>${r}</b><span>${n ? `${n} szt.` : "brak"}</span></li>`).join("")}</ul></section>` : "";
    const zam = z ? `<section class="kontekst-blok"><h3 class="text-xs text-muted">Zamówienie <span class="mono">${z.numer}</span> · ${dzien(z.data)}${z.smart ? " · Smart!" : ""}</h3>
      <p class="text-sm">Imię: ${txt(z.imie)} <span class="text-xs text-muted">→ ${["Aleksandra", "Marta", "Joanna", "Ewa", "Dominika", "Natalia"].includes(z.imie) ? "„Pani”" : "„Pan”"}</span></p>
      <ul class="pozycje">${z.pozycje.map((p) => `<li><span class="grow">rozm. <b class="${wartWidoczne && (wart.rozmiar === p.rozmiar) && w.zakladka !== "wiadomosci" ? "zazn-t" : ""}">${p.rozmiar}</b> · ${p.cena}</span><span class="text-xs ${/anul/.test(p.status) ? "uwaga-tekst" : "text-muted"}">${txt(p.status)}</span></li>`).join("")}</ul>
      ${z.wysylka ? `<p class="text-xs text-muted">${txt(z.wysylka.przewoznik)} · ${txt(z.wysylka.status)} ${dzien(z.wysylka.kiedy)}<br><span class="mono">${z.wysylka.numer}</span></p>` : `<p class="text-xs text-muted">Bez wysyłki</p>`}
      <h3 class="text-xs text-muted zwroty-tyt">Zwroty wpłat w Allegro</h3>
      ${z.zwroty.length ? `<ul class="zwroty">${z.zwroty.map((zw) => `<li class="${zwrotZaznaczony(zw) ? "zazn" : ""}"><b>${zw.kwota}</b> · ${dzien(zw.data)}.${zw.data.slice(0, 4)}<br><span class="mono text-xs">${zw.numer}</span> <span class="text-xs text-muted">${txt(zw.czego)}</span></li>`).join("")}</ul>` : `<p class="text-sm text-muted">Brak zwrotów wpłat.</p>`}</section>`
      : `<section class="kontekst-blok"><h3 class="text-xs text-muted">Zamówienie</h3><p class="text-sm text-muted">Wiadomość sprzed zakupu, bez zamówienia. Zwracamy się „Państwo” albo bez zaimka.</p></section>`;
    const nota = u.edNotatki
      ? `<div class="field"><label class="label tylko-czytnik" for="nota-k">Notatka do wątku</label><textarea class="textarea" id="nota-k" rows="3" data-pole="notaK" data-f="nota-k">${txt(u.notaK ?? w.notatka?.tekst ?? "")}</textarea><div class="row end"><button type="button" class="btn btn-ghost btn-sm" data-co="nota-anuluj">Anuluj</button><button type="button" class="btn btn-sm btn-important" data-co="nota-zapisz" data-f="nota-zapisz">Zapisz</button></div></div>`
      : w.notatka ? `<p class="text-sm">${txt(w.notatka.tekst)}</p><p class="text-xs text-muted">${txt(w.notatka.kto)}, ${kiedy(w.notatka.kiedy)} <button type="button" class="btn-link text-xs" data-co="nota-edytuj" data-f="nota-edytuj">Edytuj</button></p>`
        : `<button type="button" class="btn btn-ghost btn-sm" data-co="nota-edytuj" data-f="nota-edytuj">${ik("plus")}Dodaj notatkę</button>`;
    return `<aside class="kontekst" aria-label="Kontekst sprawy" data-s="kontekst">${oferty}${zam}<section class="kontekst-blok"><h3 class="text-xs text-muted">Notatka do wątku</h3>${nota}</section></aside>`;
  }

  // ---------- Okna: uznanie reklamacji, zwrot wpłaty ----------

  function tekstUznania(w, o) {
    const kw = cenaPozycji(w);
    const rozmiar = zamowienie(w)?.pozycje[0]?.rozmiar ?? "";
    const sposob = { free: "w Allegro wygeneruje Pani darmową etykietę zwrotną (w szczegółach zamówienia, „Zwroty”)", label: "etykietę zwrotną dołączamy do tej wiadomości", custom: `prosimy o odesłanie butów na adres: ${ADRES}. Koszt przesyłki zwrócimy` }[o.sposob];
    const co = { zwrot: `zwrócimy całą kwotę ${kw}`, wymiana: `wyślemy nową parę w rozmiarze ${rozmiar}`, czesciowy: `zwrócimy ${o.kwota ? zl(naLiczbe(o.kwota)) : "…"}` }[o.rozw];
    let srodek;
    if (o.odsyl === "nie") srodek = o.rozw === "czesciowy" ? `Uznajemy reklamację i proponujemy częściowy zwrot: ${co}. Buty zostają u Pani.` : `Uznajemy reklamację i ${co}. Butów nie trzeba odsyłać.`;
    else if (w.propozycja?.szablon === "D") srodek = `Najprościej będzie potraktować to jak zwrot w ciągu 30 dni: ${sposob}. Po otrzymaniu butów ${co}.`;
    else if (o.kiedy === "po") srodek = `Prosimy o odesłanie butów: ${sposob}. Po ich otrzymaniu ${co}.`;
    else srodek = `Uznajemy reklamację. Prosimy o odesłanie butów: ${sposob}. ${co[0].toUpperCase()}${co.slice(1)} po ich otrzymaniu.`;
    const wstep = w.propozycja?.szablon === "D" ? "przepraszamy za uszkodzenie." : "bardzo przepraszamy za wadę butów.";
    return `Dzień dobry,\n\n${wstep} ${srodek}\n\nPozdrawiamy\nKama Obuwie`;
  }
  function otworzUznanie(w, zmiany = {}) {
    const d = w.propozycja?.szablon === "D" || w.propozycja?.wariant === "C-zwrot-odeslanie";
    const o = { typ: "uznaj", id: w.id, rozw: "zwrot", kwota: "", odsyl: d ? "tak" : "nie", sposob: w.reklamacja.darmowyZwrot ? "free" : "custom", kiedy: "po", etykieta: null, edytowany: false, blad: null, ...zmiany };
    o.tekst = tekstUznania(w, o);
    s.okno = o;
  }
  const radio = (nazwa, wartosc, akt, etykieta, opis = "", wyl = false, f = "") => `<label class="radio-wiersz ${wyl ? "wyl" : ""}"><input type="radio" class="radio-input" name="${nazwa}" value="${wartosc}" data-pole="okno-${nazwa}" ${akt ? "checked" : ""} ${wyl ? "disabled" : ""} data-f="${f || `${nazwa}-${wartosc}`}"><span><span class="text-sm">${etykieta}</span>${opis ? `<span class="text-xs text-muted opis">${opis}</span>` : ""}</span></label>`;

  function oknoUznania() {
    const o = s.okno;
    const w = watek(o.id);
    const kw = cenaPozycji(w);
    const r = w.reklamacja;
    const przyp = PRZED_TERMINEM[w.id];
    const zaPozno = o.odsyl === "tak" && o.kiedy === "po" && przyp <= DZIS;
    const kwotaBlad = o.rozw === "czesciowy" && (!o.kwota || naLiczbe(o.kwota) <= 0 || naLiczbe(o.kwota) > naLiczbe(kw)) ? (naLiczbe(o.kwota) > naLiczbe(kw) ? `Kwota nie może być większa niż wartość pozycji (${kw}).` : "Wpisz kwotę częściowego zwrotu.") : null;
    const SP = { free: "Darmowy zwrot Allegro", label: "Nasza etykieta", custom: "Odesłanie na własną rękę" };
    const kroki = [];
    if (o.odsyl === "nie") kroki.push(`Sposób odesłania: <b>Nie prosimy o odesłanie</b>, z wiadomością`);
    else kroki.push(`Prośba o odesłanie: <b>${SP[o.sposob]}</b>, z wiadomością${o.sposob === "label" ? " i plikiem etykiety" : ""}`);
    if (o.odsyl === "nie" || o.kiedy === "teraz") kroki.push(`Decyzja: <b>uznana, ${{ zwrot: `zwrot wpłaty ${kw}`, wymiana: "wymiana", czesciowy: `częściowy zwrot ${o.kwota ? zl(naLiczbe(o.kwota)) : "…"}` }[o.rozw]}</b>`);
    const potem = o.odsyl === "tak" && o.kiedy === "po" ? `Decyzja nie idzie teraz. Przypomnimy ${dzienTyg(przyp)} o 7:00 (2 dni robocze przed terminem ${dzien(r.termin)}). Brak decyzji do terminu oznacza uznanie.` : null;
    const przycisk = o.odsyl === "tak" && o.kiedy === "po" ? "Poproś o odesłanie" : "Uznaj reklamację";
    return `<div class="dialog-overlay" data-co="tlo-okna"><div class="dialog okno-uznania" role="dialog" aria-modal="true" aria-labelledby="okno-tytul">
      <button type="button" class="dialog-close" data-co="zamknij-okno" aria-label="Zamknij">${ik("x")}</button>
      <div class="dialog-header"><h2 class="dialog-title" id="okno-tytul">Uznaj reklamację: ${txt(w.login)}, ${txt(w.temat.toLowerCase())}</h2>
        <p class="dialog-description">Zamówienie ${zamowienie(w).numer} · pozycja ${kw} · decyzja do ${dzienTyg(r.termin)}, ${zaIle(r.termin)}${w.propozycja?.szablon === "D" ? " · szablon D: wada do 30 dni, buty nieużywane" : ""}</p></div>
      <div class="okno-kolumny">
        <div class="okno-wybory">
          <fieldset><legend class="label">1. Rozwiązanie</legend>
            ${radio("rozw", "zwrot", o.rozw === "zwrot", `Zwrot wpłaty, ${kw}`)}
            ${radio("rozw", "wymiana", o.rozw === "wymiana", "Wymiana na nową parę", `rozmiar ${zamowienie(w).pozycje[0].rozmiar}, kupująca oczekuje: ${txt(r.oczekiwanie.toLowerCase())}`)}
            ${radio("rozw", "czesciowy", o.rozw === "czesciowy", "Częściowy zwrot", "buty zostają u kupującej")}
            ${o.rozw === "czesciowy" ? `<div class="field wciecie"><label class="label" for="kwota">Kwota zwrotu</label><div class="row"><input class="input kwota" id="kwota" inputmode="decimal" data-pole="okno-kwota" data-f="kwota" value="${txt(o.kwota)}" placeholder="0,00" ${kwotaBlad && o.kwota ? 'aria-invalid="true"' : ""} aria-describedby="kwota-opis"><span class="text-sm text-muted">zł, najwyżej ${kw}</span></div><p id="kwota-opis" class="${kwotaBlad && o.kwota ? "field-error zle" : "field-description"}">${kwotaBlad && o.kwota ? kwotaBlad : "Wartość pozycji w zamówieniu."}</p></div>` : ""}
          </fieldset>
          <fieldset><legend class="label">2. Odesłanie butów</legend>
            ${radio("odsyl", "nie", o.odsyl === "nie", "Nie prosimy o odesłanie", "buty zostają u kupującej")}
            ${radio("odsyl", "tak", o.odsyl === "tak", "Prosimy o odesłanie")}
            ${o.odsyl === "tak" ? `<div class="wciecie">
              ${radio("sposob", "free", o.sposob === "free", "Darmowy zwrot Allegro", r.darmowyZwrot ? "kupująca sama generuje etykietę, bez kosztu dla nas" : "Niedostępne: zamówienie bez Allegro Smart! albo po okresie na odstąpienie.", !r.darmowyZwrot)}
              ${radio("sposob", "label", o.sposob === "label", "Nasza etykieta", "dołączasz plik etykiety")}
              ${o.sposob === "label" ? `<div class="wciecie">${o.etykieta ? `<span class="plik">${ik("text", "icon-sm")}${o.etykieta}<span class="text-muted">84 KB</span></span>` : `<button type="button" class="btn btn-sm" data-co="etykieta" data-f="etykieta">${ik("upload")}Dołącz etykietę (PDF, do 2 MB)</button>`}${o.blad === "etykieta" ? `<p class="field-error zle" role="alert">Dołącz plik etykiety albo wybierz inny sposób odesłania.</p>` : ""}</div>` : ""}
              ${radio("sposob", "custom", o.sposob === "custom", "Odesłanie na własną rękę", "w wiadomości podajemy adres")}
            </div>
            <fieldset class="wciecie"><legend class="label">3. Kiedy decyzja</legend>
              ${radio("kiedy", "po", o.kiedy === "po", "Po otrzymaniu butów", `teraz tylko prośba o odesłanie, przypomnienie ${dzienTyg(przyp)}`)}
              ${radio("kiedy", "teraz", o.kiedy === "teraz", "Uznaj od razu", "decyzja idzie razem z prośbą o odesłanie")}
              ${zaPozno ? `<p class="field-error zle" role="alert">${ik("triangle-alert", "icon-sm")} Przypomnienie wypadłoby dziś, a termin to ${dzienTyg(r.termin)}. Buty nie zdążą wrócić: wybierz „Uznaj od razu”.</p>` : ""}
            </fieldset>` : ""}
          </fieldset>
        </div>
        <div class="okno-tekst">
          <div class="field"><div class="row between"><label class="label" for="tekst-uznania">Wiadomość do kupującej</label><span class="text-xs text-muted">Szablon ${w.propozycja?.szablon === "D" ? "D" : "C"}${o.edytowany ? ", zmieniony" : ", z wyborów obok"}</span></div>
            <textarea class="textarea" id="tekst-uznania" rows="9" data-pole="okno-tekst" data-f="tekst-uznania">${txt(o.tekst)}</textarea>
            ${o.edytowany ? `<p class="field-description">Zmieniłeś tekst, więc zmiana wyborów go nie nadpisze. <button type="button" class="btn-link text-xs" data-co="tekst-od-nowa">Złóż od nowa</button></p>` : `<p class="field-description">Tekst zmienia się razem z wyborami.</p>`}</div>
          <div class="co-wyslemy"><p class="text-sm font-medium">Co wyślemy do Allegro</p><ol>${kroki.map((k) => `<li class="text-sm">${k}</li>`).join("")}</ol>
            ${potem ? `<p class="text-sm">${ik("bell", "icon-sm")} ${potem}</p>` : ""}
            ${o.rozw !== "wymiana" ? `<p class="text-sm text-muted">${ik("info", "icon-sm")} Pieniądze nie wychodzą. Zwrot wpłaty to osobny krok po uznaniu.</p>` : ""}</div>
        </div>
      </div>
      <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij-okno" data-f="okno-anuluj">Anuluj</button>
        <button type="button" class="btn btn-important" data-co="uznaj-tak" data-f="uznaj-tak" ${kwotaBlad || o.wysylanie ? "disabled" : ""}>${o.wysylanie ? `${ik("loader-circle", "spin")}Wysyłanie…` : `${ik(przycisk === "Uznaj reklamację" ? "check" : "send")}${przycisk}`}</button></div>
    </div></div>`;
  }

  function oknoZwrotu() {
    const w = watek(s.okno.id);
    const z = zamowienie(w);
    const kw = w.reklamacja.decyzja?.kwota ?? cenaPozycji(w);
    return `<div class="dialog-overlay" data-co="tlo-okna"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="okno-tytul">
      <button type="button" class="dialog-close" data-co="zamknij-okno" aria-label="Zamknij">${ik("x")}</button>
      <div class="dialog-header"><h2 class="dialog-title" id="okno-tytul">Zwrot wpłaty</h2><p class="dialog-description">Istniejący formularz zwrotu, wypełniony z reklamacji.</p></div>
      <div class="zarys-formularza">
        <div class="field"><span class="label">Zamówienie</span><p class="input wypelnione mono">${z.numer} · ${txt(w.login)}</p></div>
        <div class="field"><span class="label">Kwota</span><p class="input wypelnione">${kw}</p></div>
        <div class="field"><span class="label">Powód</span><p class="input wypelnione">Reklamacja uznana</p></div>
        <i></i><i></i>
      </div>
      <p class="mockup-note">Makieta: to tylko zarys formularza z src/modules/returns. Pieniądze wychodzą dopiero po jego potwierdzeniu.</p>
      <div class="dialog-footer"><button type="button" class="btn" data-co="zamknij-okno" data-f="okno-anuluj">Anuluj</button><button type="button" class="btn btn-important" data-co="zwrot-tak" data-f="zwrot-tak">Zwróć ${kw}</button></div>
    </div></div>`;
  }

  // ---------- Ustawienia ----------

  function naglowekUstawien(akt) {
    return `<p class="text-sm text-muted">Ustawienia</p><div class="gora"><h1 class="text-2xl font-medium naglowek">${akt}</h1></div>
      <div class="tabs-list ustawienia-nav" role="navigation" aria-label="Ustawienia">${["Szablony odpowiedzi", "Zasady dla AI"].map((n) => `<button type="button" class="tabs-trigger" data-state="${n === akt ? "active" : "inactive"}" ${n === akt ? 'aria-current="page"' : ""} data-co="ekran" data-v="${n}">${n}</button>`).join("")}</div>`;
  }
  const procent = (st) => (st.wyslane ? Math.round((100 * st.bezZmian) / st.wyslane) : 0);
  const dozwolone = (t) => [...new Set(t.zakladki.flatMap((z) => F.POLA[z]))];
  const nieznane = (t, tekst) => [...tekst.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((p) => !dozwolone(t).includes(p));

  function stronaSzablonow() {
    const t = s.szablony.find((x) => x.id === s.szablon);
    const lewa = s.szablony.map((x) => {
      const suma = x.warianty.reduce((a, v) => ({ w: a.w + v.statystyka.wyslane, b: a.b + v.statystyka.bezZmian }), { w: 0, b: 0 });
      return `<li><button type="button" class="pozycja ${x.id === s.szablon ? "aktywna" : ""}" data-co="szablon" data-v="${x.id}" ${x.id === s.szablon ? 'aria-current="true"' : ""}><span class="poz-1"><b>${x.id}. ${txt(x.nazwa)}</b></span><span class="poz-2">${x.zakladki.map((z) => ZAKLADKI.find((q) => q.id === z).nazwa).join(", ")} · ${x.warianty.length} ${x.warianty.length === 1 ? "wariant" : x.warianty.length < 5 ? "warianty" : "wariantów"}</span><span class="poz-3 text-xs text-muted">${suma.b} z ${suma.w} wysłanych bez zmian</span></button></li>`;
    }).join("");
    const wiersze = t.warianty.map((v) => {
      const ed = s.edycja?.wariant === v.id;
      const st = v.statystyka;
      const wiersz = `<tr ${ed ? 'data-state="selected"' : ""}><td><b>${v.id}</b> ${txt(v.nazwa)}</td><td class="text-sm">${v.wybor === "dane" ? `z danych: ${txt(v.regula)}` : "wybiera człowiek"}</td>
        <td><div class="stat" aria-label="${st.bezZmian} z ${st.wyslane} bez zmian"><span class="stat-pasek"><span style="width:${procent(st)}%"></span></span><span class="text-sm"><b>${st.bezZmian} z ${st.wyslane}</b> bez zmian</span></div><p class="text-xs text-muted">poprawione ${st.poprawione} · od nowa ${st.odNowa}</p></td>
        <td>${ed ? "" : `<button type="button" class="btn btn-sm btn-ghost" data-co="edytuj-wariant" data-v="${v.id}" data-f="ed-${v.id}">${ik("pencil")}Edytuj</button>`}</td></tr>`;
      return wiersz + (ed ? `<tr class="edytor-wiersz"><td colspan="4">${edytor(t, v)}</td></tr>` : "");
    }).join("");
    return `${naglowekUstawien("Szablony odpowiedzi")}
      <p class="text-sm text-muted opis-strony">Z szablonów AI składa propozycje. Wariant wybierają dane albo człowiek, nigdy AI. Statystyka z wysłanych odpowiedzi: bez zmian, poprawione, napisane od nowa.</p>
      ${s.zapisano ? `<div class="baner dobrze-ramka" role="status">${ik("circle-check", "dobrze")}<p>Zapisano wariant ${s.zapisano}. Nowe propozycje użyją nowego tekstu.</p></div>` : ""}
      <div class="ustawienia">
        <nav class="kolejka" aria-label="Szablony"><ul>${lewa}</ul></nav>
        <section class="card szablon">
          <div class="card-header"><h2 class="card-title">Szablon ${t.id}: ${txt(t.nazwa)}</h2><p class="card-description">${txt(t.opis)}</p><p class="text-xs text-muted">Zakładki: ${t.zakladki.map((z) => ZAKLADKI.find((q) => q.id === z).nazwa).join(", ")} · zmienił: ${txt(t.aktualizacja.kto)}, ${kiedy(t.aktualizacja.kiedy)}</p></div>
          <div class="card-content"><div class="table-container"><table class="table"><thead><tr><th>Wariant</th><th>Wybór</th><th>Wysłane</th><th><span class="tylko-czytnik">Akcje</span></th></tr></thead><tbody>${wiersze}</tbody></table></div></div>
        </section>
      </div>`;
  }

  function edytor(t, v) {
    const e = s.edycja;
    const bledy = nieznane(t, e.tekst);
    const pola = dozwolone(t);
    return `<div class="edytor">
      <div class="row wrap edytor-gora"><div class="field grow"><label class="label" for="ed-nazwa">Nazwa wariantu</label><input class="input" id="ed-nazwa" data-pole="ed-nazwa" data-f="ed-nazwa" value="${txt(e.nazwa)}"></div>
        <div class="field"><label class="label" for="ed-wybor">Kto wybiera wariant</label><select class="select" id="ed-wybor" data-pole="ed-wybor" data-f="ed-wybor">${v.regula ? `<option value="dane" ${e.wybor === "dane" ? "selected" : ""}>Dane: ${txt(v.regula)}</option>` : ""}<option value="czlowiek" ${e.wybor === "czlowiek" ? "selected" : ""}>Wybiera człowiek</option></select></div></div>
      <div class="field"><label class="label" for="ed-tekst">Tekst</label>
        <textarea class="textarea" id="ed-tekst" rows="6" data-pole="ed-tekst" data-f="ed-tekst" ${bledy.length ? 'aria-invalid="true" aria-describedby="ed-blad"' : ""}>${txt(e.tekst)}</textarea>
        ${bledy.length ? `<p class="field-error zle" id="ed-blad" role="alert">Nieznane pole ${bledy.map((b) => `{${txt(b)}}`).join(", ")}. Takiej wartości nie mamy w danych zakładek ${t.zakladki.map((z) => ZAKLADKI.find((q) => q.id === z).nazwa).join(", ")}. Wybierz pole z listy niżej. Z nieznanym polem nie zapiszemy.</p>` : ""}
        <p class="field-description">Pola danych (klik wstawia w miejscu kursora). Wartości wstawia kod, AI dopasowuje tylko resztę tekstu.</p>
        <div class="pola">${pola.map((p) => `<button type="button" class="pole-chip" data-co="wstaw-pole" data-v="${p}">{${p}}</button>`).join("")}</div></div>
      <div class="row end"><button type="button" class="btn btn-ghost btn-sm" data-co="ed-anuluj" data-f="ed-anuluj">Anuluj</button><button type="button" class="btn btn-sm btn-important" data-co="ed-zapisz" data-f="ed-zapisz">Zapisz wariant</button></div>
    </div>`;
  }

  function stronaZasad() {
    return `${naglowekUstawien("Zasady dla AI")}
      <p class="text-sm text-muted opis-strony">Gdy żaden szablon nie pasuje, AI odpowiada tylko na podstawie tych zasad. Czego tu nie ma, o to AI zapyta. Jedna sprawa w jednej zasadzie, krótko.</p>
      ${s.zasadyZapisano ? `<div class="baner dobrze-ramka" role="status">${ik("circle-check", "dobrze")}<p>Zapisano zasadę.</p></div>` : ""}
      <ul class="zasady">${s.zasady.map((z) => {
        const ed = s.edZasady?.id === z.id;
        const [tyt, ...reszta] = z.tekst.split(": ");
        return `<li class="card zasada">${ed ? `<div class="card-content stack"><div class="field"><label class="label" for="zas-tekst">Zasada „${txt(tyt)}”</label><textarea class="textarea" id="zas-tekst" rows="4" data-pole="zas-tekst" data-f="zas-tekst">${txt(s.edZasady.tekst)}</textarea><p class="field-description">${s.edZasady.tekst.length} / 500 znaków. Nie obiecuj tu zwrotów, rabatów ani terminów, których sklep nie dotrzymuje.</p></div>
            <div class="row end"><button type="button" class="btn btn-ghost btn-sm" data-co="zas-anuluj">Anuluj</button><button type="button" class="btn btn-sm btn-important" data-co="zas-zapisz" data-f="zas-zapisz">Zapisz</button></div></div>`
          : `<div class="card-content row zasada-wiersz"><div class="grow"><p><b>${txt(tyt)}</b>: ${txt(reszta.join(": "))}</p><p class="text-xs text-muted">${txt(z.kto)}, ${kiedy(z.kiedy)}</p></div><button type="button" class="btn btn-ghost btn-sm" data-co="zas-edytuj" data-v="${z.id}" data-f="zas-${z.id}">${ik("pencil")}Edytuj</button></div>`}</li>`;
      }).join("")}</ul>
      <button type="button" class="btn btn-sm dodaj" data-co="zas-dodaj">${ik("plus")}Dodaj zasadę</button>`;
  }

  // ---------- Strona innej części panelu (dla wskaźnika) ----------

  function stronaZamowien() {
    const wiersze = [["7f3c2a91", "Allegro", "Paczkomat InPost", "249,99 zł"], ["5c03e9b8", "Allegro", "DPD", "319,00 zł"], ["a61b7f20", "Sklep", "Paczkomat InPost", "159,99 zł"], ["c0d9551e", "Allegro", "Paczkomat InPost", "239,98 zł"], ["91fd60a4", "Allegro", "DPD", "189,99 zł"], ["38c1aa5f", "Sklep", "Paczkomat InPost", "249,99 zł"]];
    return `<div class="gora"><h1 class="text-2xl font-medium naglowek">Nowe zamówienia</h1></div>
      <div class="table-container tlo-strony"><table class="table"><thead><tr><th><span class="tylko-czytnik">Wybór</span></th><th>Numer</th><th>Kanał</th><th>Dostawa</th><th>Kwota</th></tr></thead>
      <tbody>${wiersze.map((r) => `<tr><td><span class="checkbox"></span></td>${r.map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="mockup-note">Makieta: zarys strony Zamówienia. Wskaźnik „Obsługa klienta” jest w lewym górnym rogu pod wskaźnikiem „Akcje w tle” (F9 D bez zmian), na każdej stronie panelu.</p>`;
  }

  // ---------- Rama: menu, wskaźniki, okna ----------

  function rama() {
    const { liczba, pilne, podglad } = F.wskaznik(s.watki);
    const opis = s.stare ? `brak aktualnych danych z Allegro, czeka: ${liczba}` : liczba ? `czeka: ${liczba}${pilne ? `, pilne reklamacje: ${pilne}` : ""}` : "nic nie czeka";
    const znaki = liczba
      ? `<span>${ik("message-square-text", s.stare ? "text-muted" : "")}${liczba}</span>${pilne ? `<span class="zle">${ik("triangle-alert", "zle")}${pilne}</span>` : ""}${s.stare ? `<span>${ik("cloud-off", "zle")}</span>` : ""}`
      : `${ik("message-square-text", "text-muted")}${s.stare ? ik("cloud-off", "zle") : ""}`;
    return `<div class="rog">
        <button type="button" class="btn btn-ghost btn-icon" data-co="menu" data-f="menu" aria-label="Otwórz menu" aria-expanded="${s.menu}">${ik("panel-left")}</button>
        <button type="button" class="wskaznik" aria-label="Akcje w tle, nic się nie dzieje" title="Akcje w tle, nic się nie dzieje" data-co="zewn" data-t="Makieta: wskaźnik „Akcje w tle” z F9 D, bez zmian.">${ik("activity", "text-muted")}</button>
        <button type="button" class="wskaznik wsk-obsluga ${pilne && !s.stare ? "pilny" : ""}" data-co="podglad" data-f="podglad" aria-haspopup="dialog" aria-expanded="${s.podglad}" aria-label="Obsługa klienta, ${opis}" title="Obsługa klienta, ${opis}">${znaki}</button>
        ${s.podglad ? podgladWsk(liczba, podglad) : ""}
      </div>
      ${s.menu ? menu(liczba) : ""}
      ${s.okno?.typ === "uznaj" ? oknoUznania() : s.okno?.typ === "zwrot" ? oknoZwrotu() : ""}
      ${s.notka ? `<p class="mockup-note notka" role="status">${txt(s.notka)}</p>` : ""}`;
  }

  function podgladWsk(liczba, lista) {
    const opis = (w) => {
      if (pilna(w)) return [`triangle-alert`, "zle", `Reklamacja · decyzja do ${dzienTyg(w.reklamacja.termin)}, ${zaIle(w.reklamacja.termin)}`];
      if (ranga(w) === 1) return ["clock", w.termin24h.startsWith(DZIS) ? "zle" : "", `Dyskusja · 1. odpowiedź do ${w.termin24h.startsWith(DZIS) ? "dziś " : `${dzienTyg(w.termin24h)} `}${godz(w.termin24h)}`];
      if (w.stan === "przypomnienie") return ["bell", "", `${RODZAJ[w.zakladka]} · przypomnienie na dziś`];
      return ["message-square-text", "", `${RODZAJ[w.zakladka]} · ${w.ostatnia.od === "my" ? "bez oznaczenia po naszej odpowiedzi" : kiedy(w.ostatnia.kiedy)}`];
    };
    const pozycje = lista.map((w) => {
      const [i, k, m] = opis(w);
      return `<li><button type="button" data-co="idz" data-w="${w.id}" data-f="idz-${w.id}">${ik(i, k)}<span class="grow"><b>${txt(w.login)}</b> · ${txt(w.temat)}<span class="podglad-meta ${k}">${m}</span></span></button></li>`;
    }).join("");
    return `<div class="popover podglad" role="dialog" aria-label="Obsługa klienta, podgląd">
      ${s.stare ? `<p class="podglad-stare" role="alert">${ik("cloud-off", "zle")}<span><b>Brak aktualnych danych z Allegro.</b> Ostatnie udane pobranie 9:31, lista może być nieaktualna. Powód w „Akcjach w tle”.</span></p>` : ""}
      ${liczba ? `<p class="text-xs text-muted podglad-tyt">Czeka ${liczba}${liczba > lista.length ? `, pokazujemy ${lista.length} najpilniejszych` : ""}</p><ul>${pozycje}</ul>` : `<p class="podglad-brak text-sm text-muted">Nic nie czeka. Nowe wiadomości sprawdzamy co 15 minut (7:00–21:00).</p>`}
      <button type="button" class="btn btn-ghost btn-sm" data-co="idz" data-f="idz-wszystkie">Wszystkie${ik("arrow-right")}</button></div>`;
  }

  function menu(n) {
    const grupy = [["Produkty", ["Tworzenie produktów", "Wystawione produkty", "Tabele rozmiarów", "Kategorie"]], ["Sprzedaż", ["Zamówienia", "Zwroty", "Obsługa klienta"]], ["Oferty", ["Zarządzanie ofertami", "Synchronizacja z Allegro", "Google Merchant Center"]], ["Raporty", ["Raporty"]], ["Ustawienia", ["Szablony odpowiedzi", "Zasady dla AI"]]];
    const cel = { "Obsługa klienta": "Wiadomości", "Szablony odpowiedzi": "Szablony odpowiedzi", "Zasady dla AI": "Zasady dla AI", Zamówienia: "Wskaźnik" };
    return `<div class="sheet-overlay" data-co="zamknij-menu"><nav class="sheet sheet-left menu" aria-label="Menu">
      <p class="text-2xl font-medium">Admin Panel</p>
      <a href="#" data-co="zewn" data-t="Makieta: Akcje w tle (F9).">Akcje w tle</a>
      ${grupy.map(([g, linki]) => `<div><p class="text-xs text-muted">${g}${g === "Ustawienia" ? ' <span class="badge badge-outline">nowe</span>' : ""}</p>${linki.map((l) => `<a href="#" ${cel[l] ? `data-co="ekran" data-v="${cel[l]}"` : 'data-co="zewn" data-t="Makieta: inna strona panelu."'} data-f="menu-${l}">${l}${l === "Obsługa klienta" && n ? `<span class="liczba" aria-label="czeka: ${n}">${n}</span>` : ""}</a>`).join("")}</div>`).join("")}</nav></div>`;
  }

  // ---------- Rysowanie ----------

  function strona() {
    if (["Wiadomości", "Dyskusje", "Reklamacje"].includes(ekran)) return stronaObslugi();
    if (ekran === "Szablony odpowiedzi") return stronaSzablonow();
    if (ekran === "Zasady dla AI") return stronaZasad();
    return stronaZamowien();
  }
  function rysuj() {
    const a = document.activeElement;
    const f = a?.dataset?.f;
    const sel = a && "selectionStart" in a && a.type !== "radio" && a.type !== "date" ? [a.selectionStart, a.selectionEnd] : null;
    const przew = {};
    document.querySelectorAll("[data-s]").forEach((n) => (przew[n.dataset.s] = n.scrollTop));
    root.innerHTML = strona();
    document.getElementById("rama").innerHTML = rama();
    document.querySelectorAll("[data-s]").forEach((n) => { if (n.dataset.s in przew) n.scrollTop = przew[n.dataset.s]; });
    document.querySelector(".panel-main").toggleAttribute("inert", Boolean(s.okno || s.menu));
    if (f) {
      const n = document.querySelector(`#rama [data-f="${CSS.escape(f)}"], .mockup-active .mockup-active [data-f="${CSS.escape(f)}"]`);
      if (n && !n.disabled) {
        n.focus({ preventScroll: true });
        if (sel && "setSelectionRange" in n) try { n.setSelectionRange(...sel); } catch { /* pole bez zaznaczenia */ }
      }
    }
  }
  const fokus = (f) => setTimeout(() => document.querySelector(`#rama [data-f="${f}"], .mockup-active .mockup-active [data-f="${f}"]`)?.focus({ preventScroll: true }), 0);
  const oglos = (t) => (document.getElementById("ogloszenia").textContent = t);
  // Tylko makieta: ?szybko=1 skraca „wysyłanie” i „generowanie” dla automatycznego sprawdzania ścieżek.
  const TEMPO = new URLSearchParams(location.search).has("szybko") ? 0.1 : 1;
  const pozniej = (ms, fn) => zegar.push(setTimeout(fn, ms * TEMPO));
  let zegarNotki;
  function notka(t) {
    s.notka = t;
    clearTimeout(zegarNotki);
    zegarNotki = setTimeout(() => { s.notka = null; rysuj(); }, 3500);
    rysuj();
  }

  // ---------- Zmiany stanu ----------

  function przewinRozmowe() {
    const r = document.querySelector(".rozmowa");
    if (r) r.scrollTop = r.scrollHeight;
  }
  function otworz(id) {
    const w = watek(id);
    if (w.zakladka !== s.tab) { s.tab = w.zakladka; idzEkran(ZAKLADKI.find((z) => z.id === w.zakladka).ekran); }
    s.otwarty = id;
    s.tabela = false;
    if (!doZrobienia(w) && s.filtr === "zrobic" && !s.ui[id]?.koniec) s.filtr = "wszystkie";
    rysuj();
    przewinRozmowe();
    oglos(`Otwarto sprawę ${w.login}`);
  }
  function wyslano(w, opis = {}) {
    const u = ui(w.id);
    const tekst = u.tekst;
    w.wiadomosci = w.wiadomosci.map((m) => ({ ...m, nowa: false }));
    w.wiadomosci.push({ od: "my", kto: JA, kiedy: F.TERAZ, tekst });
    w.ostatnia = { kiedy: F.TERAZ, od: "my" };
    u.wysylanie = false;
    u.alert = null;
    u.przyp = false;
    const statystyka = !u.oryginal ? "napisana bez propozycji" : u.oryginal === tekst ? "wysłana bez zmian" : "poprawiona";
    if (w.zakladka === "wiadomosci") {
      w.stan = "rozwiazane";
      u.koniec = { naglowek: "Wysłano dziś 10:20.", dopisek: `Stan: Rozwiązane. Propozycja ${statystyka}.`, opis: "Wysłano", ...opis };
    } else {
      u.koniec = { naglowek: u.zakonczenie ? "Wysłano z prośbą o zakończenie dyskusji." : "Wysłano dziś 10:20.", dopisek: `Propozycja ${statystyka}.`, opis: "Wysłano", ...opis };
    }
    oglos("Wiadomość wysłana");
  }
  function wyslij(w, mimo = false) {
    const u = ui(w.id);
    if (!mimo && s.konfliktPrzy === w.id) {
      s.konfliktPrzy = null;
      w.wiadomosci.push({ ...NOWA_W_MIEDZYCZASIE });
      w.ostatnia = { kiedy: NOWA_W_MIEDZYCZASIE.kiedy, od: "kupujacy" };
      u.alert = "konflikt";
      rysuj();
      przewinRozmowe();
      fokus("wroc");
      return;
    }
    u.wysylanie = true;
    rysuj();
    pozniej(800, () => { wyslano(w); rysuj(); fokus(w.zakladka === "wiadomosci" ? "nastepna" : "z-rozw"); przewinRozmowe(); });
  }
  function generuj(w, z) {
    const u = ui(w.id);
    u.gen = true;
    u.poprawka = false;
    rysuj();
    pozniej(1300, () => {
      u.gen = false;
      const p = w.propozycja;
      if (z === "pytania") {
        u.tryb = "gotowa";
        u.tekst = p.tekstPoPytaniach;
      } else if (!p || ["blad", "limit"].includes(p.stan) || u.tryb === "reczne") {
        w.propozycja = F.watek(w.id).propozycja ?? DODATKOWE[w.id] ?? DODATKOWE.inne;
        Object.assign(u, { tryb: null, wariant: null, odp: {}, tekst: null });
        startTekst(w);
      } else {
        const war = u.wariant ? p.warianty?.find((v) => v.id === u.wariant) : null;
        const baza = war?.tekst ?? p.tekst ?? p.tekstPoPytaniach;
        const inny = (!war && p.tekst2) || baza.replace(/\n\nPozdrawiamy/, "\n\nDziękujemy za cierpliwość.\n\nPozdrawiamy");
        u.tekst = u.tekst === inny ? baza : inny;
        if (z === "popraw") u.poprawiona = true;
      }
      u.oryginal = u.tekst;
      rysuj();
      oglos("Propozycja gotowa");
    });
  }
  function zamknijSprawe(w, v) {
    const u = ui(w.id);
    const nota = (u.notatkaRob ?? w.notatka?.tekst ?? "").trim();
    if (nota && nota !== w.notatka?.tekst) w.notatka = { tekst: nota, kto: JA, kiedy: F.TERAZ };
    if (v === "rozwiazane") {
      w.stan = "rozwiazane";
      w.przypomnienie = null;
      u.koniec = { ...(u.koniec ?? { naglowek: "Zapisano.", dopisek: "" }), wybor: "Rozwiązane", nota, opis: "Rozwiązane" };
    } else {
      const d = v === "data" ? u.dataPrzyp : v;
      w.stan = "przypomnienie";
      w.przypomnienie = { data: d, notatka: nota };
      u.koniec = { ...(u.koniec ?? { naglowek: "Zapisano.", dopisek: "" }), wybor: `Przypomnienie ${dzienTyg(d)} o 7:00`, nota, opis: `Przypomnienie ${dzienTyg(d)}` };
    }
    u.przyp = false;
    rysuj();
    fokus("nastepna");
    oglos(u.koniec.wybor);
  }
  function uznaj() {
    const o = s.okno;
    const w = watek(o.id);
    if (o.odsyl === "tak" && o.sposob === "label" && !o.etykieta) { o.blad = "etykieta"; rysuj(); return; }
    o.wysylanie = true;
    rysuj();
    pozniej(900, () => {
      const SP = { free: "Darmowy zwrot Allegro", label: "Nasza etykieta", custom: "Odesłanie na własną rękę" };
      const r = w.reklamacja;
      const u = ui(w.id);
      r.odeslanie = { sposob: o.odsyl === "nie" ? "Nie prosimy o odesłanie" : SP[o.sposob], kiedy: F.TERAZ };
      const roz = { zwrot: "Zwrot wpłaty", wymiana: "Wymiana", czesciowy: "Częściowy zwrot" }[o.rozw];
      const kwota = o.rozw === "zwrot" ? cenaPozycji(w) : o.rozw === "czesciowy" ? zl(naLiczbe(o.kwota)) : null;
      w.wiadomosci.push({ od: "my", kto: JA, kiedy: F.TERAZ, tekst: o.tekst });
      w.ostatnia = { kiedy: F.TERAZ, od: "my" };
      if (o.odsyl === "tak" && o.kiedy === "po") {
        w.allegroStatus = "Czeka na odesłanie";
        w.stan = "przypomnienie";
        w.przypomnienie = { data: PRZED_TERMINEM[w.id], notatka: `Czekamy na buty. Po otrzymaniu: uznanie, ${roz.toLowerCase()}${kwota ? ` ${kwota}` : ""}.` };
        w.notatka = { tekst: w.przypomnienie.notatka, kto: JA, kiedy: F.TERAZ };
        u.koniec = { naglowek: "Prośba o odesłanie wysłana.", dopisek: "", wybor: `Przypomnienie ${dzienTyg(PRZED_TERMINEM[w.id])} o 7:00, 2 dni robocze przed terminem`, opis: "Czeka na buty" };
      } else {
        r.decyzja = { rozwiazanie: roz, kwota, kiedy: F.TERAZ };
        w.allegroStatus = "Uznana";
        u.koniec = { naglowek: "Reklamacja uznana.", dopisek: `Wysłano ${o.odsyl === "nie" ? "sposób odesłania i decyzję" : "prośbę o odesłanie i decyzję"}.`, opis: "Uznana" };
      }
      s.okno = null;
      rysuj();
      przewinRozmowe();
      fokus(r.decyzja && /zwrot/i.test(roz) ? "zwrot" : "nastepna");
      oglos(u.koniec.naglowek);
    });
  }

  const AKCJE = {
    zakladka: (b) => { s.tab = b.dataset.z; s.otwarty = null; s.tabela = false; s.szukaj = ""; if (s.filtr === "nierozwiazane" || s.filtr === "zakonczone") s.filtr = "zrobic"; idzEkran(ZAKLADKI.find((z) => z.id === s.tab).ekran); },
    filtr: (b) => { s.filtr = b.dataset.v; s.szukaj = ""; s.tabela = b.dataset.v !== "zrobic"; s.otwarty = b.dataset.v === "zrobic" ? null : s.otwarty; rysuj(); },
    tabela: () => { s.tabela = true; rysuj(); },
    wyczysc: () => { s.szukaj = ""; rysuj(); fokus("szukaj"); },
    otworz: (b) => otworz(b.dataset.w),
    wyslij: () => wyslij(watek(s.otwarty)),
    "wyslij-mimo": () => { const w = watek(s.otwarty); ui(w.id).alert = null; wyslij(w, true); },
    wroc: () => { ui(s.otwarty).alert = null; rysuj(); fokus("tekst"); },
    ponownie: () => generuj(watek(s.otwarty), "ponownie"),
    poprawka: () => { const u = ui(s.otwarty); u.poprawka = !u.poprawka; rysuj(); if (u.poprawka) fokus("polecenie"); },
    "popraw-anuluj": () => { ui(s.otwarty).poprawka = false; rysuj(); },
    popraw: () => generuj(watek(s.otwarty), "popraw"),
    przygotuj: () => {
      const w = watek(s.otwarty);
      const u = ui(w.id);
      if (w.propozycja.pytania.some((_, i) => !(u.odp[i] ?? "").trim())) { u.bladPytan = true; rysuj(); return; }
      u.bladPytan = false;
      generuj(w, "pytania");
    },
    "zmien-odp": () => { const u = ui(s.otwarty); u.tryb = "pytania"; u.tekst = null; rysuj(); },
    "pisz-sam": () => { const u = ui(s.otwarty); u.tryb = "reczne"; u.tekst = ""; u.oryginal = null; rysuj(); fokus("tekst"); },
    wariant: (b) => { const w = watek(s.otwarty); const u = ui(w.id); u.wariant = b.dataset.v; u.tryb = "gotowa"; u.tekst = w.propozycja.warianty.find((v) => v.id === b.dataset.v).tekst; u.oryginal = u.tekst; rysuj(); fokus("wyslij"); },
    "zmien-wariant": () => { const u = ui(s.otwarty); u.wariant = null; u.tryb = null; u.tekst = null; rysuj(); },
    zalacz: () => { ui(s.otwarty).zal.push({ nazwa: "potwierdzenie-zwrotu.pdf", typ: "pdf", rozmiar: "212 KB" }); notka("Makieta: wybór pliku z dysku pominięty, dołączono przykładowy PDF."); },
    "usun-zal": (b) => { ui(s.otwarty).zal.splice(Number(b.dataset.i), 1); rysuj(); },
    "nie-wymaga": () => { const w = watek(s.otwarty); w.stan = "nie_wymaga"; ui(w.id).koniec = { naglowek: "Oznaczono: nie wymaga odpowiedzi.", dopisek: "Nic nie wysłaliśmy. Nowa wiadomość kupującego przywróci „Do odpowiedzi”.", opis: "Nie wymaga odpowiedzi", cofnij: true }; rysuj(); fokus("nastepna"); },
    cofnij: () => { const w = watek(s.otwarty); w.stan = "do_odpowiedzi"; ui(w.id).koniec = null; rysuj(); },
    przyp: () => { const u = ui(s.otwarty); u.przyp = !u.przyp; rysuj(); if (u.przyp) fokus("z-jutro"); },
    zamknij: (b) => zamknijSprawe(watek(s.otwarty), b.dataset.v),
    "zmien-wybor": () => { const w = watek(s.otwarty); const u = ui(w.id); w.stan = "do_odpowiedzi"; u.koniec = { ...u.koniec, wybor: null, opis: "Wysłano" }; if (w.zakladka === "wiadomosci") { w.stan = "rozwiazane"; u.przyp = true; } rysuj(); },
    "pisz-dalej": () => { ui(s.otwarty).piszeDalej = true; rysuj(); fokus("tekst"); },
    zakonczenie: () => { const u = ui(s.otwarty); u.zakonczenie = !u.zakonczenie; rysuj(); },
    uznaj: () => { otworzUznanie(watek(s.otwarty)); rysuj(); fokus("rozw-zwrot"); },
    "uznaj-tak": uznaj,
    "zamknij-okno": () => { const f = s.okno?.typ === "zwrot" ? "zwrot" : "uznaj"; s.okno = null; rysuj(); fokus(f); },
    "tlo-okna": (b, ev) => { if (ev.target === b) AKCJE["zamknij-okno"](); },
    etykieta: () => { s.okno.etykieta = "etykieta-zwrotna-DPD.pdf"; s.okno.blad = null; rysuj(); },
    "tekst-od-nowa": () => { const o = s.okno; o.edytowany = false; o.tekst = tekstUznania(watek(o.id), o); rysuj(); },
    zwrot: (b) => { s.okno = { typ: "zwrot", id: b.dataset.w }; rysuj(); fokus("zwrot-tak"); },
    "zwrot-tak": () => { const w = watek(s.okno.id); ui(w.id).zwrot = true; s.okno = null; rysuj(); fokus(w.zakladka === "reklamacje" && ui(w.id).koniec ? "z-rozw" : "nastepna"); oglos("Zwrot wpłaty zlecony"); },
    dokoncz: (b) => {
      const w = watek(b.dataset.w);
      const u = ui(w.id);
      u.wysylanie = true;
      rysuj();
      pozniej(900, () => { u.wysylanie = false; w.reklamacja.decyzja = { rozwiazanie: "Wymiana", kiedy: F.TERAZ }; delete w.reklamacja.czesciowa; w.allegroStatus = "Uznana"; rysuj(); oglos("Decyzja wysłana"); notka("Decyzja wysłana: uznanie z wymianą. Wcześniej sprawdziliśmy w Allegro, że jej tam nie ma."); });
    },
    "nota-edytuj": () => { ui(s.otwarty).edNotatki = true; rysuj(); fokus("nota-k"); },
    "nota-anuluj": () => { const u = ui(s.otwarty); u.edNotatki = false; u.notaK = undefined; rysuj(); },
    "nota-zapisz": () => { const w = watek(s.otwarty); const u = ui(w.id); const t = (u.notaK ?? w.notatka?.tekst ?? "").trim(); w.notatka = t ? { tekst: t, kto: JA, kiedy: F.TERAZ } : null; u.edNotatki = false; rysuj(); },
    zewn: (b) => notka(b.dataset.t),
    podglad: () => { s.podglad = !s.podglad; s.menu = false; rysuj(); },
    idz: (b) => {
      s.podglad = false;
      if (!["Wiadomości", "Dyskusje", "Reklamacje"].includes(ekran)) {
        const w = b.dataset.w ? watek(b.dataset.w) : null;
        s.tab = w?.zakladka ?? "wiadomosci";
        s.otwarty = w?.id ?? null;
        s.filtr = "zrobic";
        idzEkran(ZAKLADKI.find((z) => z.id === s.tab).ekran);
      } else if (b.dataset.w) otworz(b.dataset.w);
      else { s.filtr = "zrobic"; s.szukaj = ""; rysuj(); }
    },
    menu: () => { s.menu = !s.menu; s.podglad = false; rysuj(); },
    "zamknij-menu": (b, ev) => { if (ev.target === b) { s.menu = false; rysuj(); fokus("menu"); } },
    ekran: (b, ev) => { ev.preventDefault(); s.menu = false; s.edycja = null; s.edZasady = null; s.zapisano = null; s.zasadyZapisano = null; if (ZAKLADKI.some((z) => z.ekran === b.dataset.v)) { s.tab = ZAKLADKI.find((z) => z.ekran === b.dataset.v).id; s.filtr = "zrobic"; s.otwarty = null; } idzEkran(b.dataset.v); },
    szablon: (b) => { s.szablon = b.dataset.v; s.edycja = null; s.zapisano = null; rysuj(); },
    "edytuj-wariant": (b) => { const v = s.szablony.find((t) => t.id === s.szablon).warianty.find((x) => x.id === b.dataset.v); s.edycja = { wariant: v.id, nazwa: v.nazwa, tekst: v.tekst, wybor: v.wybor }; s.zapisano = null; rysuj(); fokus("ed-tekst"); },
    "ed-anuluj": () => { s.edycja = null; rysuj(); },
    "ed-zapisz": () => {
      const t = s.szablony.find((x) => x.id === s.szablon);
      if (nieznane(t, s.edycja.tekst).length) { rysuj(); fokus("ed-tekst"); return; }
      const v = t.warianty.find((x) => x.id === s.edycja.wariant);
      Object.assign(v, { nazwa: s.edycja.nazwa, tekst: s.edycja.tekst, wybor: s.edycja.wybor });
      t.aktualizacja = { kto: JA, kiedy: F.TERAZ };
      s.zapisano = `${v.id} „${v.nazwa}”`;
      s.edycja = null;
      rysuj();
    },
    "wstaw-pole": (b) => {
      const pole = document.getElementById("ed-tekst");
      const [a, z] = [pole.selectionStart, pole.selectionEnd];
      s.edycja.tekst = `${s.edycja.tekst.slice(0, a)}{${b.dataset.v}}${s.edycja.tekst.slice(z)}`;
      rysuj();
      const n = document.getElementById("ed-tekst");
      n.focus();
      n.setSelectionRange(a + b.dataset.v.length + 2, a + b.dataset.v.length + 2);
    },
    "zas-edytuj": (b) => { const z = s.zasady.find((x) => x.id === b.dataset.v); s.edZasady = { id: z.id, tekst: z.tekst }; s.zasadyZapisano = null; rysuj(); fokus("zas-tekst"); },
    "zas-anuluj": () => { s.edZasady = null; rysuj(); },
    "zas-zapisz": () => { const z = s.zasady.find((x) => x.id === s.edZasady.id); Object.assign(z, { tekst: s.edZasady.tekst, kto: JA, kiedy: F.TERAZ }); s.edZasady = null; s.zasadyZapisano = true; rysuj(); },
    "zas-dodaj": () => { const z = { id: `z${s.zasady.length + 1}`, tekst: "Nowa zasada: ", kto: JA, kiedy: F.TERAZ }; s.zasady.push(z); s.edZasady = { id: z.id, tekst: z.tekst }; rysuj(); fokus("zas-tekst"); },
  };

  function naPole(ev) {
    const p = ev.target.dataset?.pole;
    if (!p) return;
    const v = ev.target.value;
    const u = s.otwarty ? ui(s.otwarty) : null;
    if (p === "tekst") { u.tekst = v; const n = document.getElementById("pod-tekstem"); if (n) n.innerHTML = podTekstem(watek(s.otwarty), u); const b = document.querySelector('[data-f="wyslij"]'); if (b && !u.wysylanie) b.disabled = !v.trim(); return; }
    if (p === "szukaj") { s.szukaj = v; s.otwarty = null; s.tabela = true; rysuj(); return; }
    if (p === "sort") { s.sort = v; rysuj(); return; }
    if (p === "polecenie") { u.polecenie = v; return; }
    if (p === "odp") { u.odp[ev.target.dataset.i] = v; return; }
    if (p === "nota") { u.notatkaRob = v; return; }
    if (p === "notaK") { u.notaK = v; return; }
    if (p === "dataPrzyp") { u.dataPrzyp = v; rysuj(); return; }
    if (p.startsWith("okno-")) {
      const o = s.okno;
      const k = p.slice(5);
      if (k === "tekst") { o.tekst = v; o.edytowany = true; return; }
      o[k] = v;
      if (k === "odsyl" && v === "tak") o.kiedy = "po";
      if (!o.edytowany) o.tekst = tekstUznania(watek(o.id), o);
      rysuj();
      return;
    }
    if (p === "ed-tekst") { s.edycja.tekst = v; rysuj(); return; }
    if (p === "ed-nazwa") { s.edycja.nazwa = v; return; }
    if (p === "ed-wybor") { s.edycja.wybor = v; return; }
    if (p === "zas-tekst") { s.edZasady.tekst = v; return; }
  }

  // ---------- Sceny: stan z przełącznika makiety ----------

  const zrob = (id, f) => () => { s.otwarty = id; f?.(watek(id), ui(id)); };
  const SCENY = {
    "propozycja gotowa": zrob("w1"),
    generowanie: zrob("w1", (w, u) => { u.gen = true; u.tekst = ""; }),
    "pytania AI": zrob("w4"),
    "pytania wypełnione → propozycja": zrob("w4", (w, u) => { u.odp = { 0: "tak, zamówiony u producenta", 1: "około 20 grudnia" }; u.tryb = "gotowa"; u.tekst = w.propozycja.tekstPoPytaniach; u.oryginal = u.tekst; }),
    "bez szablonu": zrob("w6"),
    "błąd AI": zrob("w1", (w) => { w.propozycja = { ...w.propozycja, stan: "blad", powod: "W tekście zabrakło rozmiaru 38 z danych oferty, więc go nie pokazujemy." }; }),
    "limit AI": zrob("w1", (w) => { w.propozycja = { ...w.propozycja, stan: "limit" }; }),
    "nic do zrobienia": () => { s.watki.filter((w) => w.zakladka === "wiadomosci").forEach((w) => { if (w.stan === "do_odpowiedzi") w.stan = "rozwiazane"; if (w.przypomnienie) w.przypomnienie.data = JUTRO; }); },
    "wszystkie z 30 dni": () => { s.filtr = "wszystkie"; s.tabela = true; },
    "ktoś inny w wątku": zrob("w3"),
    "nowa wiadomość w międzyczasie": zrob("w1", (w, u) => { startTekst(w); s.konfliktPrzy = "w1"; wyslij(w); }),
    "błąd wysyłki": zrob("w1", (w, u) => { startTekst(w); u.alert = "blad"; }),
    "po wysłaniu": zrob("w1", (w, u) => { startTekst(w); wyslano(w); }),
    "brak uprawnień Allegro": () => { s.tryb = "uprawnienia"; },
    "brak zwrotu: wariant z danych (A1)": zrob("d1"),
    "wybór wariantu przez człowieka (B)": zrob("d2"),
    "po wysłaniu: wybór Rozwiązane/Przypomnij": zrob("d1", (w, u) => { startTekst(w); wyslano(w); }),
    "przypomnienie z notatką na dziś": zrob("d3"),
    "starsza dyskusja z „Poproś o zakończenie”": zrob("d3", (w, u) => { u.tekst = "Dzień dobry,\n\nczy paczka już do Pana dotarła? Jeśli tak, prosimy o zakończenie dyskusji w Allegro.\n\nPozdrawiamy\nKama Obuwie"; u.oryginal = null; u.zakonczenie = true; }),
    "zakończona w Allegro": () => { s.filtr = "wszystkie"; s.otwarty = "d4"; },
    lista: () => { s.filtr = "nierozwiazane"; s.tabela = true; },
    "termin za 2 dni": zrob("r2"),
    "wątek z wadą": zrob("r1"),
    "okno uznania bez odesłania": zrob("r1", (w) => otworzUznanie(w)),
    "okno z odesłaniem (darmowy zwrot dostępny)": zrob("r3", (w) => otworzUznanie(w)),
    "darmowy zwrot niedostępny": zrob("r2", (w) => otworzUznanie(w)),
    "po uznaniu: „Zwróć wpłatę”": zrob("r1", (w, u) => {
      w.reklamacja.odeslanie = { sposob: "Nie prosimy o odesłanie", kiedy: F.TERAZ };
      w.reklamacja.decyzja = { rozwiazanie: "Zwrot wpłaty", kwota: "249,99 zł", kiedy: F.TERAZ };
      w.allegroStatus = "Uznana";
      w.wiadomosci.push({ od: "my", kto: JA, kiedy: F.TERAZ, tekst: w.propozycja.tekst });
      w.ostatnia = { kiedy: F.TERAZ, od: "my" };
      u.koniec = { naglowek: "Reklamacja uznana.", dopisek: "Wysłano sposób odesłania i decyzję.", opis: "Uznana" };
    }),
    "zamówienie ma już zwrot (Sales Center)": zrob("r4"),
    "częściowa porażka „Dokończ”": () => { s.filtr = "nierozwiazane"; s.otwarty = "r5"; },
    "rozwiązana bez decyzji z ostrzeżeniem": zrob("r2", (w) => {
      w.wiadomosci.push({ od: "my", kto: "Anna", kiedy: "2026-12-03T09:30", tekst: "Dzień dobry, prosimy o zdjęcie zamka z bliska, sprawdzimy, czy da się go wymienić. Pozdrawiamy, Kama Obuwie" });
      w.wiadomosci.push({ od: "kupujacy", kiedy: "2026-12-03T18:02", tekst: "Wysłałam zdjęcie wyżej, czekam na decyzję" });
      w.wiadomosci.push({ od: "my", kto: "Anna", kiedy: "2026-12-04T08:15", tekst: "Dziękujemy, wrócimy z odpowiedzią. Pozdrawiamy, Kama Obuwie" });
      w.ostatnia = { kiedy: "2026-12-04T08:15", od: "my" };
      w.stan = "rozwiazane";
      w.notatka = { tekst: "Zapytać producenta o wymianę zamka", kto: "Anna", kiedy: "2026-12-04T08:16" };
      w.propozycja = null;
    }),
    "nic nie czeka": () => { s.watki.forEach((w) => { if (w.stan === "do_odpowiedzi") w.stan = "rozwiazane"; if (w.przypomnienie) w.przypomnienie.data = JUTRO; if (w.reklamacja && !w.reklamacja.decyzja) w.reklamacja.decyzja = { rozwiazanie: "Zwrot wpłaty", kiedy: "2026-12-12T10:00" }; }); },
    "kilka spraw": () => { s.watki.filter((w) => w.zakladka === "reklamacje").forEach((w) => { if (w.stan === "do_odpowiedzi") w.stan = "rozwiazane"; if (!w.reklamacja.decyzja) w.reklamacja.decyzja = { rozwiazanie: "Zwrot wpłaty", kiedy: "2026-12-12T10:00" }; }); s.watki.filter((w) => w.zakladka === "wiadomosci" && ["w2", "w5", "w6"].includes(w.id)).forEach((w) => (w.stan = "rozwiazane")); },
    "pilna reklamacja": () => {},
    "rozwinięty podgląd": () => { s.podglad = true; },
    "brak aktualnych danych z Allegro": () => { s.stare = true; s.podglad = true; },
    "lista szablonów ze statystyką": () => {},
    "edycja wariantu": () => { AKCJE_SCENY.edytuj("E1"); },
    "nieznane pole danych": () => { AKCJE_SCENY.edytuj("E1"); s.edycja.tekst = "Dzień dobry,\n\ndziękujemy za wiadomość. Rozmiar {rozmiar} jest obecnie dostępny w cenie {cena}. …"; },
    "zmiana zapisana": () => { AKCJE_SCENY.edytuj("E1"); s.edycja.tekst = "Dzień dobry,\n\ndziękujemy za wiadomość. Rozmiar {rozmiar} jest teraz dostępny, długość wkładki {dlugosc_wkladki} cm. …"; const t = s.szablony.find((x) => x.id === "E"); const v = t.warianty[0]; v.tekst = s.edycja.tekst; t.aktualizacja = { kto: JA, kiedy: F.TERAZ }; s.zapisano = `${v.id} „${v.nazwa}”`; s.edycja = null; },
    "lista zasad": () => {},
    edycja: () => { const z = s.zasady[0]; s.edZasady = { id: z.id, tekst: `${z.tekst} Wymiana jest bezpłatna tylko przy wadzie.` }; },
  };
  const AKCJE_SCENY = { edytuj: (id) => { const v = s.szablony.find((t) => t.id === "E").warianty.find((x) => x.id === id); s.edycja = { wariant: v.id, nazwa: v.nazwa, tekst: v.tekst, wybor: v.wybor }; } };

  // ---------- Start, nawigacja ----------

  const slug = (t) => t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  function idzEkran(nazwa) {
    if (nazwa === ekran) { rysuj(); return; }
    wewn = true;
    location.hash = slug(nazwa);
  }

  function zacznij() {
    const sekcja = document.querySelector("[data-screen].mockup-active");
    ekran = sekcja.dataset.screen;
    root = sekcja.querySelector("[data-when].mockup-active");
    document.querySelectorAll("[data-when]").forEach((p) => { if (p !== root) p.innerHTML = ""; });
    if (wewn) {
      wewn = false;
      rysuj();
      przewinRozmowe();
      return;
    }
    zegar.forEach(clearTimeout);
    zegar = [];
    stanMakiety = root.dataset.when;
    s = fresh();
    s.tab = ZAKLADKI.find((z) => z.ekran === ekran)?.id ?? "wiadomosci";
    if (ekran === "Wskaźnik" || ["Wiadomości", "Dyskusje", "Reklamacje", "Szablony odpowiedzi", "Zasady dla AI"].includes(ekran)) SCENY[stanMakiety]?.();
    if (s.otwarty) startTekst(watek(s.otwarty));
    rysuj();
    przewinRozmowe();
    if (s.okno) fokus(s.okno.typ === "uznaj" ? "rozw-zwrot" : "zwrot-tak");
  }

  document.addEventListener("click", (ev) => {
    if (ev.target.closest(".mockup-states button")) { zacznij(); return; }
    const b = ev.target.closest("[data-co]");
    if (!b || b.disabled) return;
    const fn = AKCJE[b.dataset.co];
    if (!fn) return;
    if (b.tagName === "A") ev.preventDefault();
    fn(b, ev);
  });
  document.addEventListener("input", (ev) => { if (ev.target.type !== "radio" && ev.target.tagName !== "SELECT") naPole(ev); });
  document.addEventListener("change", (ev) => { if (ev.target.type === "radio" || ev.target.tagName === "SELECT") naPole(ev); });
  document.addEventListener("submit", (ev) => ev.preventDefault());
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape") return;
    if (s.okno) AKCJE["zamknij-okno"]();
    else if (s.menu || s.podglad) { const f = s.menu ? "menu" : "podglad"; s.menu = false; s.podglad = false; rysuj(); fokus(f); }
  });

  document.addEventListener("DOMContentLoaded", () => {
    document.addEventListener("mockup:screen", zacznij);
    const q = new URLSearchParams(location.search);
    if (q.get("motyw") === "jasny") document.documentElement.classList.add("light");
    const stan = q.get("stan");
    const przycisk = stan && [...document.querySelectorAll("[data-screen].mockup-active .mockup-states button")].find((b) => b.textContent === stan);
    if (przycisk) przycisk.click();
    else zacznij();
  });
})();
