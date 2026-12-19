// Przykład oceny ofert F7 na zmyślonych danych. Uruchomienie: node ocena.mts (Node 22.18+)
// Zasady: ../spec.md §2. To wzór do dyskusji, nie kod aplikacji.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DZIS = "2026-12-11";
const LICZBA_PROPOZYCJI = 20;
const UDZIAL_NOWYCH = 0.6;
const MIN_OCENA = 45; // tylko sprawdzone: niżej nie proponujemy, nawet gdy zostają wolne miejsca
const MIN_SEZON_NOWYCH = 0.3; // nowy kolor bez zamówień poniżej tego wskaźnika czeka na sezon
const DNI_PRZERWY = 7; // przerwa po wyróżnieniu, w którym nic się nie sprzedało
const DNI_PIERWSZENSTWA = 14; // nowy kolor czekający dłużej wchodzi przed resztą nowych
const SREDNIA_KONWERSJA = 0.015;

type Rozmiar = { r: string; pary: number; zam: number; wizyty: number; ulub: number };
type Kolor = {
  model: string; kolor: string; kategoria: string; dniOdWystawienia: number;
  // ostatnie wyróżnienie: sprzedaż całego koloru w jego trakcie i ile dni temu się skończyło; null = nigdy
  wyroznienie: { sprzedaz: number; dniTemu: number } | null;
  trwa?: string;
  rozmiary: Rozmiar[]; // pełna rozmiarówka po kolei, także z zerowym stanem
};

const r = (nazwa: string, pary: number, zam: number, wizyty: number, ulub: number): Rozmiar =>
  ({ r: nazwa, pary, zam, wizyty, ulub });

const kolory: Kolor[] = [
  { model: "Botki Lea", kolor: "czarny", kategoria: "Damskie botki/kozaki", dniOdWystawienia: 45, wyroznienie: { sprzedaz: 5, dniTemu: 8 },
    rozmiary: [r("36", 2, 0, 40, 2), r("37", 3, 3, 120, 9), r("38", 4, 1, 90, 7), r("39", 5, 0, 60, 4), r("40", 2, 1, 35, 2), r("41", 0, 0, 10, 0)] },
  { model: "Botki Lea", kolor: "beżowy", kategoria: "Damskie botki/kozaki", dniOdWystawienia: 45, wyroznienie: { sprzedaz: 2, dniTemu: 8 },
    rozmiary: [r("36", 1, 0, 20, 1), r("37", 4, 2, 70, 5), r("38", 3, 1, 50, 4), r("39", 3, 0, 40, 2), r("40", 0, 0, 12, 0)] },
  { model: "Trapery Norden", kolor: "brązowy", kategoria: "Męskie zimowe", dniOdWystawienia: 30, wyroznienie: { sprzedaz: 3, dniTemu: 8 },
    rozmiary: [r("41", 2, 0, 30, 1), r("42", 1, 3, 95, 6), r("43", 6, 0, 70, 5), r("44", 3, 0, 40, 2)] },
  { model: "Kapcie Filc", kolor: "szary", kategoria: "Damskie kapcie", dniOdWystawienia: 60, wyroznienie: { sprzedaz: 0, dniTemu: 8 },
    rozmiary: [r("37", 3, 1, 45, 2), r("38", 5, 2, 60, 3), r("39", 4, 1, 50, 2)] },
  { model: "Kozaki Mira", kolor: "czarny", kategoria: "Damskie botki/kozaki", dniOdWystawienia: 50, wyroznienie: { sprzedaz: 0, dniTemu: 8 },
    rozmiary: [r("37", 4, 0, 80, 3), r("38", 4, 0, 95, 4), r("39", 4, 0, 70, 2)] },
  { model: "Sneakersy Volt", kolor: "białe", kategoria: "Męskie sportowe", dniOdWystawienia: 40, wyroznienie: { sprzedaz: 1, dniTemu: 8 },
    rozmiary: [r("41", 2, 0, 40, 3), r("42", 0, 2, 110, 8), r("43", 4, 1, 75, 5), r("44", 3, 0, 50, 2), r("45", 2, 0, 20, 1)] },
  { model: "Śniegowce Yeti", kolor: "granatowy", kategoria: "Dziecięce śniegowce", dniOdWystawienia: 9, wyroznienie: null,
    rozmiary: [r("27", 2, 0, 25, 2), r("28", 3, 1, 40, 4), r("29", 3, 0, 35, 3), r("30", 2, 0, 18, 1)] },
  { model: "Kapcie Miś", kolor: "brązowy", kategoria: "Męskie kapcie", dniOdWystawienia: 3, wyroznienie: null,
    rozmiary: [r("42", 3, 0, 8, 0), r("43", 4, 0, 11, 1), r("44", 3, 0, 6, 0)] },
  { model: "Półbuty Classic", kolor: "czarny", kategoria: "Męskie półbuty", dniOdWystawienia: 6, wyroznienie: null,
    rozmiary: [r("41", 2, 0, 9, 0), r("42", 2, 0, 14, 1), r("43", 2, 0, 12, 1), r("44", 1, 0, 5, 0)] },
  { model: "Sandały Rio", kolor: "beżowy", kategoria: "Damskie sandały", dniOdWystawienia: 190, wyroznienie: { sprzedaz: 6, dniTemu: 140 },
    rozmiary: [r("37", 4, 1, 20, 3), r("38", 5, 0, 15, 2), r("39", 4, 0, 12, 1)] },
  { model: "Sandały Sol", kolor: "złoty", kategoria: "Damskie sandały", dniOdWystawienia: 190, wyroznienie: { sprzedaz: 4, dniTemu: 5 },
    rozmiary: [r("37", 4, 2, 60, 6), r("38", 5, 4, 90, 9), r("39", 4, 1, 50, 4)] },
  { model: "Espadryle Lato", kolor: "granatowy", kategoria: "Damskie espadryle", dniOdWystawienia: 20, wyroznienie: null,
    rozmiary: [r("37", 3, 0, 4, 0), r("38", 3, 0, 6, 0), r("39", 3, 0, 3, 0)] },
  { model: "Trekkingi Alp", kolor: "zielony", kategoria: "Męskie trekkingowe", dniOdWystawienia: 35, wyroznienie: { sprzedaz: 2, dniTemu: 8 },
    rozmiary: [r("41", 0, 1, 30, 1), r("42", 3, 2, 60, 4), r("43", 2, 1, 45, 3), r("44", 0, 0, 12, 0)] },
  { model: "Trekkingi Alp", kolor: "szary", kategoria: "Męskie trekkingowe", dniOdWystawienia: 35, wyroznienie: { sprzedaz: 2, dniTemu: 8 },
    rozmiary: [r("40", 3, 2, 50, 3), r("41", 0, 0, 15, 0), r("42", 2, 0, 30, 1), r("43", 3, 1, 40, 2)] },
  { model: "Śniegowce Polar", kolor: "czarny", kategoria: "Dziecięce śniegowce", dniOdWystawienia: 25, wyroznienie: { sprzedaz: 5, dniTemu: 0 }, trwa: "29",
    rozmiary: [r("28", 3, 2, 50, 4), r("29", 3, 2, 90, 6), r("30", 4, 1, 45, 3)] },
];

// --- sezon: popularność na najbliższe 10 dni względem średniej rocznej kategorii (1 = przeciętnie)
const katalog = dirname(fileURLToPath(import.meta.url));
const popularnosc = new Map<string, number[]>();
let dzial = "";
for (const wiersz of readFileSync(join(katalog, "popularnosc-kategorii.csv"), "utf8").trim().split(/\r?\n/).slice(1)) {
  const [d, nazwa, ...miesiace] = wiersz.split(",");
  dzial = d || dzial;
  popularnosc.set(`${dzial} ${nazwa}`, miesiace.map(Number));
}
const sezon = (kategoria: string) => {
  const m = popularnosc.get(kategoria);
  if (!m) throw new Error(`Brak kategorii w arkuszu: ${kategoria}`);
  const year = m.reduce((a, b) => a + b, 0);
  let suma = 0;
  for (let i = 0; i < 10; i++) suma += m[new Date(Date.parse(DZIS) + i * 86_400_000).getUTCMonth()];
  const index = suma * 12 / (10 * year);
  const peak = suma >= 8 * Math.max(...m);
  const share = peak ? 1 : index >= 1.15 ? 0.75 : index >= 0.6 ? 0.5 : index >= 0.2 ? 0.25 : 0;
  return { index, share };
};

// --- warunki obowiązkowe: poza oceną
const dostepny = (x?: Rozmiar) => !!x && x.pary > 0;
const sasiedzi = (k: Kolor, i: number) => Number(dostepny(k.rozmiary[i - 1])) + Number(dostepny(k.rozmiary[i + 1]));
const odrzuc = (k: Kolor, i: number): string | null => {
  if (!dostepny(k.rozmiary[i])) return "brak par";
  if (k.trwa === k.rozmiary[i].r) return "ta oferta jest już wyróżniona";
  const ile = k.rozmiary.filter(dostepny).length;
  if (ile < 3) return `w kolorze dostępne tylko ${ile} rozmiary`;
  if (k.trwa && (ile < 5 || Math.abs(i - k.rozmiary.findIndex(x => x.r === k.trwa)) < 3)) return "warunki drugiego wyróżnienia";
  if (ile === 3 && sasiedzi(k, i) !== 2) return "wymagane oba sąsiednie rozmiary";
  if (ile === 4 && ![i - 1, i, i + 1].some(j => dostepny(k.rozmiary[j]) && sasiedzi(k, j) === 2)) return "brak trzech kolejnych rozmiarów";
  return sasiedzi(k, i) === 0 ? "brak sąsiednich rozmiarów" : null;
};

// --- punkty: każde kryterium ma maksimum, `udzial` zwraca 0-1. Suma maksimów to 100.
const nasyc = (n: number, polowa: number) => n / (n + polowa);
const suma = (k: Kolor, pole: "zam" | "wizyty") => k.rozmiary.reduce((a, x) => a + x[pole], 0);

type Kryterium = { nazwa: string; maks: number; udzial: (k: Kolor, i: number) => number };
const EFEKT = "efekt wyr.";
const KRYTERIA: Kryterium[] = [
  // 1 zamówienie = 10 pkt z 16, kolejne dokładają coraz mniej.
  { nazwa: "zam. oferty", maks: 16, udzial: (k, i) => nasyc(k.rozmiary[i].zam, 0.6) },
  // Do 30 dni w pełni, potem maleje do zera po 90 dniach: letni wynik nic nie mówi o zimie.
  { nazwa: EFEKT, maks: 15, udzial: ({ wyroznienie: w }) =>
    w ? nasyc(w.sprzedaz, 1) * Math.min(1, Math.max(0, (90 - w.dniTemu) / 60)) : 0 },
  { nazwa: "bez trwającego wyr.", maks: 12, udzial: (k) => Number(!k.trwa) },
  { nazwa: "sezon", maks: 12, udzial: (k) => sezon(k.kategoria).share },
  { nazwa: "zam. koloru", maks: 9, udzial: (k) => nasyc(suma(k, "zam"), 2) },
  { nazwa: "pary", maks: 9, udzial: (k, i) => Math.min(k.rozmiary[i].pary, 3) / 3 },
  { nazwa: "sąsiedzi", maks: 9, udzial: (k, i) => Number(sasiedzi(k, i) === 2) },
  // Wygładzenie: 100 wizyt ze średnią konwersją, żeby 1 sprzedaż z 5 wizyt nie dała 20%.
  { nazwa: "konwersja", maks: 9, udzial: (k) =>
    Math.min(1, (suma(k, "zam") + 100 * SREDNIA_KONWERSJA) / (suma(k, "wizyty") + 100) / (2 * SREDNIA_KONWERSJA)) },
  { nazwa: "wizyty", maks: 6, udzial: (k, i) => [3, 8, 15, 26, 41, 71].filter(n => k.rozmiary[i].wizyty >= n).length / 6 },
  { nazwa: "ulubione", maks: 3, udzial: (k, i) => [1, 3, 6].filter(n => k.rozmiary[i].ulub >= n).length / 3 },
];
const razem = KRYTERIA.reduce((a, c) => a + c.maks, 0);
if (razem !== 100) throw new Error(`Punkty sumują się do ${razem}, a nie do 100`);

type Oferta = { k: Kolor; i: number; nowa: boolean; ocena: number; odrzucona: string | null; punkty: { nazwa: string; pkt: number }[] };
const ocen = (k: Kolor, i: number): Oferta => {
  const nowa = k.wyroznienie === null;
  // Nowa oferta nie ma efektu wyróżnienia, więc jego punkty rozkładają się proporcjonalnie na resztę.
  const kryteria = KRYTERIA.filter((c) => !nowa || c.nazwa !== EFEKT);
  const skala = 100 / kryteria.reduce((a, c) => a + c.maks, 0);
  const punkty = kryteria.map((c) => ({ nazwa: c.nazwa, pkt: c.maks * skala * c.udzial(k, i) }));
  return { k, i, nowa, punkty, odrzucona: odrzuc(k, i), ocena: Math.max(1, Math.round(punkty.reduce((a, p) => a + p.pkt, 0))) };
};

// --- ocena i wybór
const rozmiar = (o: Oferta) => o.k.rozmiary[o.i];
const opis = (o: Oferta) => `${o.k.model} ${o.k.kolor} ${rozmiar(o).r}`;
const wedlugOceny = (a: Oferta, b: Oferta) => b.ocena - a.ocena;

const wszystkie = kolory.flatMap((k) => k.rozmiary.map((_, i) => ocen(k, i))).filter((o) => rozmiar(o).pary > 0);
console.log("NIE DO ZAPROPONOWANIA, mimo oceny");
for (const o of wszystkie) if (o.odrzucona) console.log(`${String(o.ocena).padStart(4)}  ${opis(o)}: ${o.odrzucona}`);
const oferty = wszystkie.filter((o) => !o.odrzucona);

const tabela = (lista: Oferta[]) => {
  for (const o of lista.sort(wedlugOceny)) {
    const x = rozmiar(o);
    console.log(`${String(o.ocena).padStart(4)}  ${opis(o).padEnd(28)} pary ${x.pary}, zam. ${x.zam} (kolor ${suma(o.k, "zam")}), sezon ${sezon(o.k.kategoria).index.toFixed(2)}`);
    console.log(`      ${o.punkty.map((p) => `${p.nazwa} ${p.pkt.toFixed(0)}`).join(" | ")}`);
  }
};
console.log("\nOCENY: SPRAWDZONE"); tabela(oferty.filter((o) => !o.nowa));
console.log("\nOCENY: NOWE"); tabela(oferty.filter((o) => o.nowa));

// Jeden rozmiar na kolor. Najpierw nowe (najwyżej UDZIAL_NOWYCH miejsc), potem sprawdzone. W każdej grupie
// osobno: najpierw kolor z modelu, którego w tej grupie jeszcze nie ma. Rozmiary kolorów jednego modelu w miarę możliwości różne, także między grupami.
const czekaNaSezon = (o: Oferta) => suma(o.k, "zam") === 0 && sezon(o.k.kategoria).index < MIN_SEZON_NOWYCH;
const pierwszenstwo = (o: Oferta) => Number(o.k.dniOdWystawienia > DNI_PIERWSZENSTWA);
const nowe = oferty.filter((o) => o.nowa && !czekaNaSezon(o)).sort((a, b) => pierwszenstwo(b) - pierwszenstwo(a) || wedlugOceny(a, b));
// Po wyróżnieniu bez sprzedaży kolor czeka DNI_PRZERWY dni, ze sprzedażą wraca od razu.
const odpoczywa = (o: Oferta) => !o.k.trwa && o.k.wyroznienie?.sprzedaz === 0 && o.k.wyroznienie.dniTemu < DNI_PRZERWY;
const sprawdzone = oferty.filter((o) => !o.nowa && !odpoczywa(o) && o.ocena >= MIN_OCENA).sort(wedlugOceny);
const wybrane: Oferta[] = [];
const dobierz = (grupa: Oferta[], doIlu: number) => {
  for (const przebieg of [1, 2]) {
    for (const kandydat of grupa) {
      if (wybrane.length >= doIlu) return;
      if (wybrane.some((w) => w.k === kandydat.k)) continue;
      const tenModel = wybrane.filter((w) => w.k.model === kandydat.k.model);
      if (przebieg === 1 && tenModel.some((w) => w.nowa === kandydat.nowa)) continue;
      const zajete = new Set(tenModel.map((w) => rozmiar(w).r));
      wybrane.push(grupa.find((o) => o.k === kandydat.k && !zajete.has(rozmiar(o).r)) ?? kandydat);
    }
  }
};
dobierz(nowe, Math.floor(LICZBA_PROPOZYCJI * UDZIAL_NOWYCH));
dobierz(sprawdzone, LICZBA_PROPOZYCJI);
console.log("\nPROPOZYCJE (po jednej na kolor, najpierw nowe)");
for (const o of wybrane) console.log(`${String(o.ocena).padStart(4)}  ${opis(o)}${o.nowa ? " [nowa]" : ""}`);
const czekajace = new Set(oferty.filter((o) => o.nowa && czekaNaSezon(o)).map((o) => `${o.k.model} ${o.k.kolor}`));
console.log("\nNOWE CZEKAJĄCE NA SEZON"); for (const n of czekajace) console.log(`      ${n}`);
