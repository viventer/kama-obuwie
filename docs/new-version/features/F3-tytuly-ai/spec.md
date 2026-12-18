# F3. Tytuły z AI

Status: **gotowa do implementacji (DoR)**. Zaakceptowana przez użytkownika 2026-12-15, otwartych pytań nie ma.
**Change of 2026-12-18 (accepted by the owner):** the stage first offers titles of similar offered models to copy, chosen by the parameters without AI (§3a). AI titles stay as an extra button for models without a good pattern, with low reasoning (§7).
Makieta: osobnej nie ma, F3 nie dodaje niczego ponad ekran „Tytuł” z [makiety D z F1](../F1-wystawianie/mockup/wystawianie-d.html#tytul). Różnice względem niej są w §4 i mają pierwszeństwo. Pasek AI: gotowy `AiProposalBar` z F0.
Podział prac: [implementation.md](implementation.md). Wdrożenie z gałęzi `feature/F1-wystawianie` (etap 3, pozycja 3D), równolegle z F2.

F3 stoi na [F0](../F0-fundament-ai/spec.md) (wywołanie modelu, limity, wersje, pasek) i [F1](../F1-wystawianie/spec.md) (wersja robocza, etap Tytuł). Tu jest tylko to, co F3 dodaje.

## 1. Cel i problem

Tytuł to główne miejsce na słowa, po których kupujący znajdują ofertę, a ma tylko 72 znaki. Dziś każdy pisze się ręcznie. F3 proponuje dla każdego koloru trzy tytuły w stylu naszych dotychczasowych ofert, a człowiek wybiera albo poprawia.

**Czego F3 nie robi:** nie wpisuje tytułu bez kliknięcia, nie proponuje osobnych tytułów Merchant Center, nie pokazuje osobnej listy słów kluczowych, nie wie, czego klienci szukają na Allegro (nie mamy takich danych).

## 2. Rozpoznanie (2026-12-15)

### Nasze tytuły

Odczyt z produkcji za zgodą użytkownika: 1098 ofert z numerem na Allegro, razem z nieaktywnymi. Przykłady: [wzory-tytulow.md](wzory-tytulow.md).

| Co widać | Liczby |
|---|---|
| Na początku 2–4 słowa wielkimi literami: rodzaj i dla kogo | 93% |
| Podane, dla kogo (damskie, męskie, dziecięce…) | 95% |
| Co najmniej 60 znaków. Połowa ma 69 i więcej | 95% |
| Kolor w tytule | 26%. Najczęściej czarny (146), biały (34), brązowy (31), różowy (20), granatowy (19), beżowy (17) |
| Ten sam tytuł w kilku ofertach | 698 ofert |
| Hasła typu „promocja”, „nowość”, „hit”, „tanio” | 0 |
| Marka | rzadko |

Wzór: **RODZAJ DLA KOGO** + inne nazwy tego buta + cechy + okazja, np. `KAPCIE MĘSKIE Na Prezent Bambosze Ocieplane Góralskie Polskie Ciepłe`. To inny wzór niż przykładowe tytuły w makiecie D.

### W kodzie

- Oferta dostaje nazwę „tytuł + spacja + rozmiar”. Limit tytułu liczy F1 §2.
- Nazwa koloru w aplikacji to odcień, a gdy go nie ma, kolor (`getColorVariantName`). Do tytułu F3 bierze kolor główny („brązowe”, nie „koniakowe”).
- F0 (gałąź `feature/F0-fundament-ai`, `9c6f2988`):
  - `findSimilarProducts` (`src/modules/offers/server/queries.ts`) daje do 5 tytułów z tej samej kategorii, najpierw tej samej marki. Każdy to tytuł pierwszego koloru modelu. W makiecie i w bazie dev takich tytułów nie ma.
  - `check` przyjmuje albo odrzuca cały wynik, nie pojedynczy tytuł. Odrzucony jest płatny. Pojedyncze tytuły da się odsiać wcześniej, transformacją w schemacie wyniku: zapisuje się wtedy już odsiana lista, a schemat wysyłany do modelu się nie zmienia (sprawdzone na AI SDK z gałęzi F0, z podstawioną odpowiedzią).
  - Zaakceptowana jest cała wersja. Poprawka wysyła do modelu całą poprzednią wersję.
  - Pasek rysuje treść funkcji nad przyciskami także po akceptacji.
  - Model testowy F0 (`mistral/mistral-nemo`) wstawia obce znaki i do F3 się nie nadaje.

### Na zewnątrz

| Fakt | Źródło |
|---|---|
| Tytuł: 12–75 znaków, co najmniej 3 słowa, słowa kluczowe na początku, bez wielokrotnego powtarzania | docs: [pomoc Allegro](https://help.allegro.com/sell/pl/a/jak-utworzyc-dobry-tytul-oferty-6M9EGaK1gSW) |
| Nie wolno: „tanio”, „najtaniej itp.”, słów „typu „okazja”, „nowość”, „promocja”, „hit” itp.” (lista otwarta, więc też „bestseller” i „super cena”), informacji o fakturze i wysyłce, zwrotów niepasujących do produktu, obcych marek, oznaczeń wewnętrznych, znaków jako ozdobników, wielokrotnego powtarzania słów | jak wyżej, sprawdzone ponownie 2026-12-16 |
| O wielkich literach pomoc Allegro nic nie mówi | jak wyżej |
| Wyszukiwarka porównuje nazwy ofert z zapytaniem i rozumie znaczenie („bambosze” znajduje „kapcie”) | docs: [pomoc Allegro, trafność](https://help.allegro.com/sell/pl/a/jestem-sprzedajacym-na-czym-polega-sortowanie-po-trafnosci-AgbzAwo9LcR) |
| `openai/gpt-6-luna`: 0,10 / 0,50 USD za 1 mln tokenów wejścia / wyjścia. `openai/gpt-6.2-sol`: 2 / 10 USD. Oba: obraz na wejściu, schemat wyniku, dostawcy nie trenują na danych | docs: ai-gateway.vercel.sh/v1/models, 2026-12-15 |
| `anthropic/claude-haiku-5.5` kosztuje tyle co Luna, `anthropic/claude-sonnet-5.5` tyle co Sol | jak wyżej |
| Czy te modele działają na darmowych kredytach Vercel (F0 D15) | nieznane, sprawdza fala 0 |
| Jakość polskich tytułów z Luny i Sol | nieznana, sprawdza porównanie (§7) |

## 3. Przepływ

### User stories

- Jako osoba wystawiająca klikam „Zaproponuj tytuły” przy kolorze i w tym czasie pracuję dalej.
- Wybieram jedną z trzech propozycji, a potem mogę ją dopisać ręcznie albo wybrać inną.
- Przy następnym kolorze pierwsza propozycja trzyma się tytułu, który już wybrałem.
- Gdy AI nie działa albo limit się skończył, piszę tytuł ręcznie jak dotąd.

### Kroki

1. **Generowanie.** Przy każdym kolorze jest osobny przycisk. Najpierw zapisuje się to, co czeka na autozapis. Serwer zbiera dane (§7) i zleca jedno wywołanie przez F0.
2. **Wynik.** Model przygotowuje 8 tytułów, kod odrzuca niedozwolone (§5) i zapisuje najwyżej 3 pierwsze dobre. Te widać na ekranie.
3. **Wybór.** Kliknięcie propozycji zastępuje tytuł w polu i zapisuje go zwykłym autozapisem etapu. Powiadomienie ma „Cofnij”, które przywraca poprzedni tytuł. Lista zostaje, więc wybór można zmienić.
4. **Poprawka.** „Co poprawić?” z F0, np. „druga, ale bez słowa laczki”. Powstają nowe trzy propozycje. Tytuł w polu się nie zmienia.
5. **Reszta etapu** według F1: kopiowanie pierwszego tytułu, „Popraw kolor”, Merchant Center, „Gotowe”.

### Jak wygląda proponowany tytuł

- **Wzór** z §2: na początku wielkimi literami rodzaj i dla kogo.
- **Długość: 60–69 znaków, jak najbliżej 69.** Najdłuższy dopisek rozmiaru, np. „ 36-37”, ma 6 znaków, a Allegro przyjmuje 75. Gdy limit z F1 §2 jest mniejszy niż 69, obowiązuje mniejszy. Człowiek może wydłużyć tytuł do limitu z F1, czyli najwyżej 72.
- **Kolor nie jest konieczny.** Popularne kolory (czarny, biały, brązowy, różowy, granatowy, beżowy) AI dodaje, gdy warto, co najmniej w jednej propozycji. Mało popularnych, np. bordowego, nie dodaje wcale: inne słowo da więcej.
- **Marka** tylko wtedy, gdy zawiera ją któryś z podobnych tytułów.
- **Polecenie człowieka wygrywa:** po „dodaj markę” albo „dodaj bordowy” w „Co poprawić?” tytuł może mieć markę albo rzadki kolor.
- **Inne nazwy buta** („pantofle”, „laczki”) tak, ale tylko pasujące do tego buta.
- **Materiał, ocieplenie, wodoodporność, „polskie”, „zdrowotne”** tylko wtedy, gdy wynikają z parametrów, cech, tytułu innego koloru albo polecenia użytkownika. Nigdy ze zdjęcia ani z podobnych tytułów. Pilnuje tego kod (§5).
- **Nigdy:** kod producenta, rozmiar, cena, hasła reklamowe.

### Kolejne kolory

Gdy inny kolor modelu ma już tytuł, AI dostaje tytuł pierwszego z nich. Pierwsza propozycja to ten sam tytuł dopasowany do koloru:

| Tytuł wzorcowy | Ten kolor | Pierwsza propozycja |
|---|---|---|
| z kolorem | popularny | podmieniona nazwa koloru |
| z kolorem | mało popularny | bez koloru, w to miejsce inne słowo |
| bez koloru | dowolny | ten sam tytuł |

Pozostałe dwie używają innych słów, żeby model pasował do większej liczby wyszukiwań. Kolejności pilnuje polecenie, nie kod.

Dla nowego koloru wystawionego modelu wzorem jest tytuł pierwszego koloru z wystawionej oferty. Kolor odłożony bierze go z wersji roboczej modelu, a gdy ta już zniknęła, z oferty.

### Zasady

- **Propozycja nie zmienia pola.** Tytuł wpisany ręcznie zostaje, dopóki ktoś nie kliknie propozycji.
- **Parametry niegotowe.** Generowanie działa, ale pod paskiem jest dopisek (§4), bo bez parametrów AI nie może napisać np. „skórzana wkładka”.
- **Zmiana danych po wygenerowaniu.** Propozycje się nie zmieniają, tak jak sam tytuł (decyzja F1). Gdy nowa tabela rozmiarów ma krótszy limit, propozycja za długa ma czerwony licznik, a po wybraniu działa zwykły błąd długości z F1.
- **Blokada.** Generować i wybierać może tylko osoba, która edytuje model. Inni widzą tytuły bez propozycji i paska. Generowanie przedłuża blokadę jak każdy zapis.
- **Poprawka po publikacji:** bez AI. Pole tytułu poprawia się ręcznie.

## 3a. Titles of similar models (2026-12-18)

The owner writes a title by copying the title of a similar model and changing the words that do not fit. Many products share a title, and that is fine (owner, 2026-12-18). The card does the search: a card "Tytuły podobnych modeli" above "Tytuły ofert".

**Flow**

1. When the stage opens, the card saves what waits for autosave and reads the suggestions from the saved draft (`findSimilarTitles`). No AI, no cost, about a second.
2. First, when the colors join or wait for a model, its title with the badge "Ten model" (the same source as the pattern title in §3, "Kolejne kolory").
3. Then up to 5 titles of the offered models of the same category, most similar first, without repeated titles. The model the colors join is not repeated among them.
4. "Wstaw" (one color) or "Wstaw do wszystkich kolorów" puts the title into every color that can be changed. The toast "Tytuł wstawiony. Popraw słowa, które nie pasują." has "Cofnij", which leaves a title changed since then. "Popraw kolor" from F1 then points at a color name of another color.
5. The AI bar under each title stays as it was (§3), for the models without a good pattern.

**Ranking** (pure function `rankSimilarTitles` in `src/modules/drafts/similarTitles.ts`)

- Score: the share of compared parameters with the same value, plus half the share of the same features, plus 0.3 for the same brand. Values are compared without case and order. Not compared: the parameters of `allegroParametersToSkip`, brand, model, producer's color name, sole color, sizes US and UK, safety information, weight, condition.
- Gender ("Płeć") is a filter: a model for another gender comes only when there is none for the same one or the gender is missing.
- A tie goes to the newer product. The title of a model is the title of the offer of its first color that has one.

**Marked words** (pure function `markTitleWords`). A word is underlined with the reason as a tooltip and as text for screen readers when it is:

| Reason | When |
|---|---|
| "Kolor innego modelu." | a color name of the model the title comes from that is no color of this draft, word by word with the inflection of "Popraw kolor". A name of two words ("złoty róż") is not marked; "Popraw kolor" still points at it after "Wstaw" |
| "Marka innego modelu." | the brand of that model when it differs from the brand of this draft |
| "Tego nie ma w parametrach ani cechach modelu." | a feature stem of §5 ("ociepl", "skór", "polsk"…) without cover in the parameters and features of this draft. "Nieocieplane" is not marked |
| "Skóra tego modelu jest ekologiczna." | the title says leather and the only leather of this draft is ecological (rule of §5) |

The title of the joined model is checked only for colors: its features are the features of this model.

**States of the card**

| State | What shows |
|---|---|
| Reading | "Szukam podobnych tytułów…" |
| No category | "Wybierz najpierw kategorię w etapie Parametry." with "Przejdź do Parametrów" |
| No offered model with a title in the category | "W tej kategorii nie ma jeszcze wystawionych modeli z tytułem." |
| Read failed | toast with the reason, "Nie udało się pobrać podobnych tytułów." with "Spróbuj ponownie" |
| Read only card, correction after a publication | no card |

**Data:** nothing new is saved. Reads `products` of the category (brand, parameters, features, colors, offer ids) and the titles of their offers (`getCategoryModels` in `offers`). The same ranked titles go to the AI as `similarTitles`, instead of the newest products of the category.

**Measured on production** (2026-12-18, read only with the owner's consent, 476 products with a title; details in [tech-notes.md](tech-notes.md)):

| What the person sees | Title used as it is | At most 2 words to change |
|---|---|---|
| 1 best ranked title | 24% | 60% |
| 5 best ranked titles, the person chooses | 39% | 77% |
| a random title of the category (for comparison) | — | 28% |

Every product has at least 2 compared parameters (median 5).

## 4. Stany i ekran

Układ jednego koloru z góry na dół: nazwa koloru i miniatura, pole tytułu z uwagą „Popraw kolor” i licznikiem, propozycje, pasek F0. Karta „Tytuły Merchant Center” bez zmian.

### Różnice względem makiety D

| Miejsce | Makieta D | F3 |
|---|---|---|
| Przycisk „Zaproponuj tytuły” | nad polem, po prawej | w pasku pod polem, zawsze w tym samym miejscu. Pasek, który zmienia miejsce, gubi fokus |
| Teksty paska | stare | ze spec F0 §4, do tego przełącznik wersji i limit firmy |
| Przykładowe tytuły | „Sneakersy damskie Lavora skórzane białe…” | nasz wzór z §2 |
| Wybór propozycji | bez cofania | powiadomienie „Tytuł zmieniony.” z „Cofnij” |

Propozycja jest przyciskiem z tytułem i licznikiem „67/72” (72 to limit z F1 dla człowieka), a gdy jest taka sama jak pole, z napisem „wybrany”.

### Stany

| Stan | Co widać |
|---|---|
| Brak | „Zaproponuj tytuły” pod polem |
| Generowanie, Poprawka | pasek F0, poprzednie propozycje wyszarzone, pole nadal do edycji |
| Propozycja | 1–3 propozycje, „Co poprawić?”, „Generuj ponownie”, przełącznik wersji |
| Zaakceptowane | propozycje z oznaczonym „wybrany”, pasek „Zaakceptowano 14:02, Anna” |
| Model nie przygotował ani jednego dobrego tytułu | pasek „Błąd” z „Spróbuj ponownie” |
| Błąd, limit osoby, limit firmy, budżet od 80% | pasek F0. Wcześniejsze propozycje da się wybrać |
| Bez kategorii, a ktoś klika „Zaproponuj tytuły” | komunikat „Wybierz najpierw kategorię w etapie Parametry.” |
| Parametry bez „Gotowe” | pod paskiem: „Parametry nie są jeszcze gotowe, propozycje mogą być mniej trafne.” |
| Poprawka po publikacji, model edytowany przez kogoś innego | bez propozycji i paska |

- Ładowania osobnego nie ma: stan propozycji przychodzi ze stroną.
- Każdy kolor ma swój stan. Błąd jednego nie zatrzymuje drugiego.
- Klawiatura: propozycje są zwykłymi przyciskami (`aria-pressed` przy wybranej). Po wyborze fokus zostaje na propozycji.

**Częściowa porażka:** nie ma. Jedno wywołanie daje jedną wersję albo błąd.

**Akcje grupowe:** brak. Generowanie zostaje przy polu ([AGENTS.md](../../AGENTS.md) §6).

## 5. Dane

Nowych kolekcji, pól, kluczy Redis ani plików nie ma.

| Gdzie | Co |
|---|---|
| Firestore `aiProposals/draft_{draftId}_title_{colorId}` | wersje propozycji (F0), osobno dla koloru |
| Firestore `productDrafts` | wybrany tytuł w `colors[].title`, zapisany autozapisem F1 |
| Redis `ai:job:{jobId}` | wejście zlecenia, do 10 minut (F0) |

```ts
// Wynik modelu. Polecenie prosi o 8. Liczby i długości pilnuje kod, bo dostawcy różnie obsługują takie ograniczenia.
// Zapisana wersja ma już tylko najwyżej 3 dobre tytuły. Ekran czyta ją zwykłym schematem { titles: string[] }.
const titlesOutput = (input: TitlesInput) =>
  z.object({ titles: z.array(z.string()) })
    .transform(({ titles }) => ({ titles: usableTitles(titles, input).slice(0, 3) }));

// Wejście zlecenia, budowane wyłącznie na serwerze.
type TitlesInput = {
  category: string;                          // z „damskie”, „męskie” albo „dziecięce”, bo sama nazwa to np. „kapcie”
  brand: string; mentionBrand: boolean;      // true: któryś podobny tytuł ją zawiera
  color: string; mentionColor: boolean;      // kolor główny, true: popularny (§3)
  facts: { name: string; value: string }[];  // wypełnione parametry i cechy
  patternTitle: string | null;               // tytuł innego koloru
  similarTitles: string[];                   // do 5, bez powtórzeń
  minLength: number; maxLength: number;      // 60 i najwyżej 69. Przy poprawce minLength to 12
  instruction: string | null;                // przy poprawce, dla reguł z tabeli niżej
  earlierInstructions: string[];             // polecenia, z których powstała poprawiana wersja, od najnowszego
  images: string[];                          // ścieżki podglądów w Storage
};
```

### Które tytuły są dobre

Jedna czysta funkcja `usableTitles` odsiewa wynik modelu, zanim F0 go zapisze. Spacje na końcach i podwójne są wcześniej usuwane.

| Tytuł odpada, gdy | Szczegóły |
|---|---|
| ma złą długość | krócej niż `minLength` albo dłużej niż `maxLength`. Mniej niż 3 słowa |
| ma niedozwolony znak | dozwolone: litery polskie i łacińskie bez innych znaków diakrytycznych, spacja, `-`, `/`, `&`, `,`, `.`. Cyfry nie, bo mylą się z rozmiarem. Nazwa marki jest wyjątkiem, gdy `mentionBrand` |
| ma hasło reklamowe albo cenę | „tani…”, „najta…”, „okazj…”, „nowoś…”, „promocj…”, „wyprzeda…”, „przecen…”, „rabat…”, „gratis…”, „bestsel…”, „obniżk…”, „darmow…”, „wysyłk…”, „dostaw…”, „faktur…”, całe słowa „hit”, „zł” i „cena” |
| ma markę | przy `mentionBrand: false`. Prośba o markę w poleceniu ustawia `true` |
| ma cechę bez pokrycia | słowo z rdzeniem „skór”, „zamsz”, „nubuk”, „wodoodporn”, „wodoszczeln”, „nieprzemakaln”, „ociepl”, „polsk”, „zdrowotn”, „ortopedyczn”, „antypoślizg”, a tego rdzenia nie ma w `facts`, `patternTitle` ani w poleceniach. Liczy się najnowsze polecenie, które mówi o tej cesze: „usuń wodoodporne” odwołuje wcześniejsze „dopisz wodoodporne” |
| nazywa skórę ekologiczną skórą | jest „skórzan…”, „skór… naturaln…” albo samo „skóra”, a każda wartość ze „skór” w `facts` jest ekologiczna. `patternTitle` tego nie usprawiedliwia, wyraźne `instruction` tak. Ta sama reguła co w [F4](../F4-opisy-ai/spec.md) §5, najlepiej jedna wspólna funkcja |
| powtarza wcześniejszy na liście | bez różnicy wielkości liter |

Z pozostałych zapisują się 3 pierwsze. Gdy nie ma ani jednego, `check` odrzuca wynik, a pole pokazuje „Błąd”. Wywołanie jest wtedy płatne i liczy się do limitów (F0).

**Akceptacja.** Po zapisie wybranego tytułu F3 woła `markProposalAccepted`. `edited` jest prawdą, gdy zapisany tytuł różni się od wszystkich tytułów wersji. Późniejsza ręczna zmiana nie zmienia `edited`.

## 6. Wywołania zewnętrzne

| Usługa | Wywołanie | Koszt |
|---|---|---|
| AI Gateway przez F0 | `openai/gpt-6-luna`, zapasowy `anthropic/claude-haiku-5.5` | poniżej |

Allegro nie jest wołane.

**Szacunek** (nie pomiar): 4,3 tys. tokenów wejścia z 2 zdjęciami, 1,7 tys. wyjścia razem z rozumowaniem. 30 modeli × 3 kolory × 2 kliknięcia = 180 wywołań miesięcznie.

| | Luna | Sol |
|---|---|---|
| Jedno kliknięcie | ok. 0,001 USD | ok. 0,025 USD |
| Miesięcznie | ok. 0,25 USD | ok. 4,60 USD |

Budżet firmy to 50 USD na całe AI, z czego zdjęcia F5 mogą zająć ok. 36 USD.

**Zdjęcia opuszczają firmę.** Niepublikowane jeszcze zdjęcia produktu idą do dostawcy modelu, jak w F2. F0 zawsze wysyła zakaz trenowania na danych. Danych osób w wywołaniu nie ma.

## 7. AI

Zadanie `F3.titles`, wersja 1, klucz modelu `titles`, `zeroDataRetention: false`, limit czasu 60 s, `maxOutputTokens` 4000 (modele rozumują przed odpowiedzią).

Since 2026-12-18: version 3, `reasoning: "low"` (AI SDK, passed by the gateway to the provider), and the prompt no longer asks to count the characters of every title; it says a title within the limits usually has 8–10 words. The first call on production (default reasoning) took 27 s, with 2657 output tokens for 8 titles of about 250 tokens.

**Zdjęcia:** 2 pierwsze tego koloru w kolejności z karty, bez zdjęć zrobionych przez AI. AI dostaje podgląd (`thumbPath`, dłuższy bok 1024 px). Koloru bez gotowych zdjęć to nie zatrzymuje.

**Treść polecenia** (dokładny tekst powstaje przy wdrożeniu i jest wersjonowany):

- wzór z §2 i ok. 10 przykładów z [wzory-tytulow.md](wzory-tytulow.md), na stałe w `system`,
- 8 różnych tytułów od najlepszego, każdy w granicach długości, jak najbliżej górnej,
- zasady z §3 i lista zakazów z §5,
- przy tytule wzorcowym: pierwsza propozycja według tabeli z §3, reszta z innymi słowami,
- przy poprawce: numer w poleceniu użytkownika („druga”) to pozycja na liście poprzedniej wersji, którą F0 dołącza. Jest to ta sama lista, którą widać na ekranie,
- „skóra ekologiczna” to nie „skórzane”,
- marka, kolor, kategoria, dane i podobne tytuły przez `untrusted`.

**Wybór modelu.** Start z Luną, ocenia ją właściciel na produkcji (§10). Wynik próby Luny i Sol (`openai/gpt-6.2-sol`) na 5 butach: [tech-notes.md](tech-notes.md). Przejście na Sol to zmiana jednego wpisu w konfiguracji, z zapasowym `anthropic/claude-sonnet-5.5`.

**Testy promptu** według F0 §7.2: stałe wejście i wzór w `tests/fixtures/ai`, wpis w `prompts.lock.json`.

## 8. Kryteria akceptacji

**Titles of similar models (§3a, 2026-12-18)**
- [ ] K18. The card offers the title of the joined model first, then up to 5 titles of the category ranked by parameters, features and brand, without another gender when the same gender has a model, without repeated titles and without other categories.
- [ ] K19. "Wstaw" puts the title into every color that can be changed and "Cofnij" restores them. Reading needs no lock and writes nothing.
- [ ] K20. A color or brand of the source model and a feature or real leather without cover in the data of the draft are marked; the title of the joined model is marked only for colors.
- [ ] K21. The AI gets the same ranked titles as `similarTitles` and is called with low reasoning.


**Propozycje**
- [ ] K1. Każdy pokazany tytuł przechodzi wszystkie reguły z tabeli w §5, także gdy model zwróci inne. Widać najwyżej 3.
- [ ] K2. Propozycja ma 60–69 znaków, a przy krótszym limicie z F1 najwyżej tyle, ile ten limit. Ręcznie da się wpisać do limitu F1 (najwyżej 72). Po poleceniu „krócej” może mieć mniej niż 60.
- [ ] K3. „Skórzane”, „polskie” i inne cechy z tabeli pojawiają się tylko z pokryciem w danych modelu, tytule innego koloru albo poleceniu. But, którego jedyna skóra w danych jest ekologiczna, nie dostaje tytułu ze „skórzane”.
- [ ] K4. Marka nie pojawia się, gdy nie ma jej w żadnym podobnym tytule.
- [ ] K5. Gdy inny kolor ma tytuł, trafia on do wejścia jako wzór. Dla nowego koloru wystawionego modelu jest to tytuł z oferty.
- [ ] K6. Wynik bez ani jednego dobrego tytułu daje „Błąd”, a nie pustą listę.
- [ ] K7. Zapisana wersja zawiera tylko tytuły widoczne na ekranie, więc „popraw drugą” dotyczy tej, którą widzi człowiek.

**Zapis i akceptacja**
- [ ] K8. Samo generowanie i poprawka nie zmieniają `productDrafts`.
- [ ] K9. Kliknięcie propozycji zapisuje tytuł tego koloru, a Merchant Center podąża za nim według F1. „Cofnij” przywraca poprzedni tytuł i stan Merchant Center.
- [ ] K10. Wersja jest zaakceptowana po wyborze, z poprawnym `edited`. Można wybrać inną propozycję, także z poprzedniej wersji.
- [ ] K11. Po odświeżeniu strony widać te same propozycje i oznaczenie „wybrany”.
- [ ] K12. Dwa kolory generują się jednocześnie i żaden nie dostaje propozycji drugiego.

**Sytuacje szczególne**
- [ ] K13. Bez kategorii akcja odmawia z tekstem z §4 i nie woła modelu.
- [ ] K14. Osoba, która nie edytuje modelu, nie może generować ani wybrać, także wysyłając żądanie wprost na serwer.
- [ ] K15. Przy błędzie, limicie osoby i limicie firmy tytuł da się wpisać ręcznie i kliknąć „Gotowe”.
- [ ] K16. Do modelu idą najwyżej 2 zdjęcia tego koloru, bez zdjęć AI, jako podglądy. Kod producenta nie trafia do wejścia.
- [ ] K17. Tryb poprawki po publikacji nie ma paska AI, nowy kolor wystawionego modelu ma.

## 9. Zarys implementacji

| Miejsce | Co |
|---|---|
| `src/modules/drafts/titlesProposal.ts` | czyste funkcje: dobre tytuły, kolor i marka, wybór zdjęć, klucz |
| `src/modules/drafts/server/titlesAi.ts` | zadanie F0, zlecenie, akceptacja |
| `src/modules/drafts/components/stages/TitlesStage.tsx` i `stages/titles/` | propozycje i pasek przy kolorze |
| `src/server/ai/models.ts`, `src/modules/ai/server/tasks.ts` | po jednym wpisie |

**Czego F3 potrzebuje od innych:**

| Od kogo | Co | Stan |
|---|---|---|
| F1 K2 | strona karty czyta `getProposals` dla kluczy tytułów i podaje wynik etapowi w propsach. Bez tego pasek nie zna stanu po odświeżeniu | **brakuje w kontraktach K2**, do dopisania przez orkiestratora. To samo dotyczy F2, F4 i F5 |
| F1 K2 | zapis etapu, na którego zakończenie można poczekać (tego samego potrzebuje F2) | sprawdza fala 0 |
| F1 | podgląd zdjęcia z dłuższym bokiem 1024 px | jest w spec F1 §9 |
| F0 | nic ponad obecny kontrakt | – |
| F2 | nic. F3 działa także z parametrami wpisanymi ręcznie | – |

## 10. Decyzje i otwarte pytania

| Data | Decyzja / pytanie | Zatwierdził |
|---|---|---|
| 2026-12-15 | Start z Luną i porównanie z Sol przy wdrożeniu, na 5 butach, w ciemno | użytkownik |
| 2026-12-15 | Bez osobnej listy słów kluczowych. Są w samych tytułach. Zawęża zapis w plan.md §5 F3 | użytkownik |
| 2026-12-15 | Kolejny kolor: pierwsza propozycja trzyma się tytułu innego koloru, dwie pozostałe mają inne słowa | użytkownik |
| 2026-12-15 | Wzorem są nasze dotychczasowe tytuły. Jednorazowy odczyt tytułów z produkcji i podobne tytuły przy każdym kliknięciu | użytkownik |
| 2026-12-15 | Kolor nie jest konieczny, zwłaszcza mało popularny: „bordowe” daje mniej niż „czarne” | użytkownik |
| 2026-12-15 | Marka tylko wtedy, gdy mają ją podobne tytuły | użytkownik |
| 2026-12-15 | Długość dla AI: najlepiej 69, nie więcej, co najmniej 60. Człowiek może wydłużyć tytuł do 72 | użytkownik |
| 2026-12-15 | Pozostałe domyślne bez uwag: dane wejściowe i 2 zdjęcia, cechy tylko z pokryciem, pasujące inne nazwy buta, odmowa bez kategorii, dopisek przy niegotowych parametrach, odrzucanie złych tytułów przez kod, wybór z „Cofnij”, AI przy nowym kolorze, bez AI w poprawce po publikacji i przy cudzej blokadzie, bez kodu producenta, bez osobnych tytułów Merchant Center | użytkownik |
| 2026-12-15 | Bez osobnej makiety, jak w F2: F3 nie dodaje niczego, czego nie ma w makiecie D | orkiestrator (prompt) |
| 2026-12-15 | P1. Popularne kolory: czarny, biały, brązowy, różowy, granatowy, beżowy. To najczęstsze w naszych tytułach, a nie dane o wyszukiwaniach | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | P2. Minimum 60 znaków nie obowiązuje po „Co poprawić?”, bo inaczej „krócej” kończyłoby się błędem. Maksimum 69 obowiązuje zawsze | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | P3. AI nie używa cyfr, więc nie napisze np. „obcas 7 cm”. Cyfra na końcu myli się z rozmiarem, a w obejrzanej próbce naszych tytułów cyfry miały tylko środki do pielęgnacji i tytuły z resztką rozmiaru | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | P4. Cechy z tabeli w §5 sprawdza kod po rdzeniach słów. Czasem odrzuci dobry tytuł, np. „ocieplane”, gdy w danych jest tylko „ciepłe” | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | P5. 42 prawdziwe tytuły zapisane w repozytorium jako wzór (`wzory-tytulow.md`). Są publiczne na Allegro, ale repozytorium na GitHubie też jest publiczne | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | Spec i plan wdrożenia zaakceptowane | użytkownik |
| 2026-12-16 | Bez zakupu kredytów na dev. Luna zostaje, jakość sprawdzi właściciel na produkcji, a gdy będzie słaba, przejdzie na Sol. Zastępuje porównanie w ciemno. Próba na 5 butach z produkcji: [tech-notes.md](tech-notes.md) | użytkownik |
| 2026-12-16 | Kolejna poprawka pamięta, o co człowiek prosił wcześniej („krócej” po „dopisz wodoodporne”) | użytkownik |
| 2026-12-16 | Prośba o markę albo rzadki kolor wygrywa z regułą | użytkownik |
| 2026-12-16 | „Wodoszczelne”, „nieprzemakalne”, „nubuk” i samo „skóra” tylko z pokryciem w danych. „Bestseller”, „super cena” i podobne nigdy | użytkownik |
| 2026-12-16 | Po „Cofnij” pasek nadal pokazuje „Zaakceptowano”. Powiadomienia na górze ekranu, zmianę robi K2 | użytkownik |
| 2026-12-16 | Tytuł ze „skórzane” odpada, gdy skóra w danych modelu jest tylko ekologiczna. Wcześniejsza reguła rdzenia „skór” go przepuszczała | użytkownik |
| 2026-12-18 | Titles of similar models to copy, chosen by parameters without AI, before the AI titles (§3a). Identical titles of several products are fine. AI stays as an extra button | użytkownik |
| 2026-12-18 | AI titles: low reasoning and no instruction to count characters (prompt v3). The code rejects a wrong length anyway. Measured before: 27 s, 2657 output tokens, about 2400 of them reasoning | użytkownik |
| 2026-12-18 | Without RAG or embeddings: the parameters are structured fields, and comparing them came close to the best title that exists in the category (§3a) | użytkownik |

## 11. Ryzyka

- **Copied features (§3a).** A copied title can carry a feature the new shoe lacks. Marked words lower the risk; a feature outside the stems of §5 (e.g. "Na Rzep") is not marked and only a person catches it.
- **Low reasoning (§7).** More AI titles may miss the length 60–69, so more answers may end with "Błąd". Check on production (`aiUsage`, outcome `INVALID_OUTPUT`).

- **Jakość sprawdzona tylko w małej próbie**, bez zdjęć i bez AI Gateway ([tech-notes.md](tech-notes.md)). Rozstrzyga ocena właściciela na produkcji.
- **Długość 60–69 to wąski przedział.** Modele słabo liczą znaki, więc część tytułów odpadnie. Dlatego model robi 8, a nie 3. Przy 5 Lunie zostawały czasem tylko 2.
- **Podobne tytuły podobne do siebie.** 698 ofert dzieli dziś tytuł z inną, a AI uczy się z tych samych tytułów. Może utrwalać stary zestaw słów zamiast szukać lepszego. Danych, które słowa sprzedają, nie mamy.
- **Niepasujące nazwy buta.** Nasze tytuły łączą wiele nazw („Pantofle Laczki Klapki Ciapy”). Allegro zakazuje zwrotów, które nie pasują do produktu. Tego, czy but jest klapkiem, kod nie sprawdzi, musi to zrobić człowiek.
- **Obca marka z podobnych tytułów.** Gdy naszej marki jest mało, podobne tytuły pochodzą od innych marek i mogą je zawierać. Zakazuje tego polecenie, kod nie ma listy marek.
- **Darmowe kredyty.** Luna i Sol są na nich zablokowane (403), więc produkcja musi mieć płatne kredyty.
