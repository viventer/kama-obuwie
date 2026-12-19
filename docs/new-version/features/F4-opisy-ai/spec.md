# F4. Opisy z AI

Status: **wdrożona na gałęzi wystawiania** (2026-12-16), bez prawdziwego AI. Zaakceptowana przez użytkownika 2026-12-16. Pytania z wdrożenia: [tech-notes.md](tech-notes.md).
Makieta: osobnej nie ma (decyzja użytkownika, §10). Wzór wyglądu: ekran „Opis” z [makiety D z F1](../F1-wystawianie/mockup/wystawianie-d.html#opis). Różnice względem niej są w §4 i mają pierwszeństwo. Pasek AI: gotowy `AiProposalBar` z F0.
Podział prac: [implementation.md](implementation.md). Wdrożenie z gałęzi `feature/F1-wystawianie` (etap 3, pozycja 3E), po scaleniu F2 albo F3, równolegle z F5.

F4 stoi na [F0](../F0-fundament-ai/spec.md) (wywołanie modelu, limity, wersje, pasek) i [F1](../F1-wystawianie/spec.md) (wersja robocza, etap Opis, układ sekcji, import z innego modelu). Tu jest tylko to, co F4 dodaje.

## 1. Cel i problem

Opis modelu ma trzy teksty: sprzedażowy, specyfikację i zalety. Dziś powstają poza panelem i trafiają do niego przez kopiowanie. F4 pisze je w etapie Opis na podstawie danych modelu, a człowiek przyjmuje, poprawia albo pisze sam.

**Czego F4 nie robi:** nie wybiera zdjęć ani układu sekcji, nie zapisuje tekstu bez akceptacji człowieka (propozycje automatu z §3 też czekają na akceptację), nie pisze osobnych tekstów dla kolorów, nie zmienia opisów wystawionych modeli, nie ma ekranu do edycji poleceń.

## 2. Rozpoznanie (2026-12-16)

### Nasze opisy

Odczyt z produkcji za zgodą użytkownika: 481 modeli. Liczby i przykłady: [wzory-opisow.md](wzory-opisow.md). Wnioski:

- Tekst sprzedażowy ma zwykle 266–482 znaki i kończy się zdaniem z zachętą. Zalet jest najczęściej cztery, w formie „cecha – co daje”.
- „Antypoślizg…” jest w 195 opisach, a „skóra ekologiczna” w 253. AI ucząca się z podobnych opisów będzie przenosić takie cechy na inne buty. Dlatego podobne opisy są tylko wzorem stylu, a cechy sprawdza kod (§5).
- W 292 modelach specyfikacja jest w jednym polu z zaletami albo opisem sprzedażowym. Dotyczy to importu opisu w F1, nie F4 (§9).

### W kodzie

- Opis to wiersze `DescriptionRow`, a tekst to HTML w `elements[].content`. Edytor (`TextEditor`) zna nagłówki, akapity, pogrubienie i listy. Trzyma własny stan i zapisuje dopiero po wyjściu z pola, więc nowy tekst z zewnątrz wymaga zamontowania go od nowa.
- Przed wysyłką na Allegro `<strong>` zmienia się w `<b>`, a zmienne są podmieniane. `{kolor}` to kolor główny.
- **Sklep rozpoznaje teksty po układzie** (`parseProductDescription`, `src/modules/catalog/productInfo.ts`): zalety to akapity `<p>` z ✅, a opis sprzedażowy to pierwszy `<h2>` bez „rozmiar”, „dane”, „cechy”, „zalety”, „parametry”, „specyfikacja”, po którym jest akapit bez ✅. Wystarczy fragment słowa, więc „dodane” w nagłówku też go wyklucza. Ten sam opis sprzedażowy idzie do Google Merchant Center.
- F0: pasek poprawia („Co poprawić?”) tylko zapisaną wersję od AI i tylko zanim zostanie przyjęta. Nie poprawi tekstu wpisanego ręcznie, zaimportowanego ani zmienionego po przyjęciu.
- F0: `findSimilarProducts` zwraca do 5 podobnych modeli z tekstami opisu bez HTML.
- Wersja robocza pamięta wybrane polecenie sekcji (`promptId`), ale nie treść własnego polecenia.
- Jednostkę parametru (np. cm) zna tylko lista parametrów z Allegro, wersja robocza jej nie zapisuje.

### Na zewnątrz

| Fakt | Źródło |
|---|---|
| Najnowszy Sol to `openai/gpt-6.2-sol`: 2 USD za 1 mln tokenów wejścia, 10 USD za 1 mln wyjścia. Obraz na wejściu, schemat wyniku, dostawcy nie trenują na danych. `openai/gpt-6.3-astra` jest nowsza, ale to inna, 4 razy droższa rodzina | docs: ai-gateway.vercel.sh/v1/models, 2026-12-16 |
| `anthropic/claude-sonnet-5.5`: te same ceny i możliwości | jak wyżej |
| Opis oferty ma najwyżej 40 000 bajtów | docs: developer.allegro.pl/swagger.yaml, `StandardizedDescription` |
| W opisie nie wolno podawać danych kontaktowych, zachęcać do kontaktu przed zakupem, linkować do sprzedaży poza Allegro ani pisać o innych produktach | docs, ze streszczenia wyszukiwarki: [zasady opisu](https://help.allegro.com/sell/pl/a/jakie-sa-zasady-dotyczace-wystawiania-i-opisu-6M9EGaKm1SV), [linki](https://help.allegro.com/sell/pl/a/zasady-umieszczania-linkow-i-adresow-stron-www-w-opisie-oferty-ZMl7ZDOVLf5) |
| Pełna lista dozwolonych znaczników HTML | nie znaleziono. F4 używa tylko `h2`, `p` i pogrubienia, które są w naszych działających ofertach |
| Czy Sol działa na darmowych kredytach Vercel (F0 D15) | nieznane, sprawdza fala 0 |
| Jakość polskich opisów z Sol | nieznana, ocenia użytkownik przy odbiorze |

## 3. Przepływ

### User stories

- Jako osoba wystawiająca klikam „Wygeneruj teksty” i w tym czasie pracuję w innym etapie. Wracam do trzech gotowych propozycji.
- Czytam każdą, poprawiam krótkim poleceniem albo ręcznie i przyjmuję.
- W dodatkowej sekcji piszę własne polecenie, np. „pianka EVA i dlaczego szybko schnie”.
- Gdy mam już tekst i chcę spróbować innego, widzę oba i sam decyduję, czy zastąpić.
- Gdy AI napisze coś, czego nie ma w danych buta, widzę uwagę z konkretnym słowem.
- Gdy AI nie działa albo limit się skończył, piszę tekst ręcznie.

### Polecenia

Wybiera się je z listy przy sekcji.

| Polecenie | Co powstaje | Model |
|---|---|---|
| Opis sprzedażowy | nagłówek do 60 znaków, jeden akapit (3–4 zdania, ok. 60–90 słów) i jednozdaniowa zachęta | Sol |
| Zalety produktu | nagłówek „Najważniejsze zalety” (wpisuje go kod) i wszystkie znaczące zalety, co najmniej 3, w postaci „✅ **Nazwa** opis”: nazwa 1–3 słowa, opis do 12 słów, bez myślnika | Sol |
| Specyfikacja | AI wybiera 3–6 parametrów i ich kolejność. Nazwy, wartości i jednostki wpisuje kod | Luna |
| Własne polecenie | nagłówek i tekst według polecenia do 500 znaków, najwyżej ok. 600 znaków, jeśli polecenie nie mówi inaczej | Sol |
| Popraw obecny tekst | obecny tekst sekcji zmieniony według uwagi do 500 znaków. Jest na liście tylko wtedy, gdy sekcja ma tekst bez zmiennych w klamrach | Sol |

Długości to cel w poleceniu dla AI, a nie powód odrzucenia.

### Kroki

1. **Generowanie.** „Wygeneruj teksty” zleca osobne wywołanie dla każdej sekcji z gotowym poleceniem. „Generuj tekst” przy sekcji zleca jedno. Najpierw zapisuje się to, co czeka na autozapis. Dane zbiera serwer (§7).
2. **Wynik** to wersja propozycji przy sekcji. Tekst w wersji roboczej się nie zmienia.
3. **Miejsce propozycji.**
   - Sekcja pusta albo specyfikacja z samymi wpisanymi wierszami: propozycja jest od razu w polu tekstu, z przyciskiem „Akceptuj”.
   - Sekcja z tekstem: obecny tekst zostaje w polu, a propozycja jest pod nim, na całą szerokość karty, z przyciskiem „Zastąp tekst”.
4. **Przyjęcie.** „Akceptuj”, „Zastąp tekst” albo ręczna zmiana propozycji zapisuje tekst zwykłym autozapisem etapu. Powiadomienie „Tekst zmieniony.” ma „Cofnij”. „Zaakceptuj wszystkie teksty (N)” przyjmuje naraz propozycje w pustych sekcjach, które nie mają uwag.
5. **Poprawka.** „Co poprawić?” z F0, gdy propozycja nie jest przyjęta. Potem „Popraw obecny tekst” z listy poleceń.
6. **„Gotowe”** według F1. Sekcja z tekstem i niezaakceptowaną propozycją nie blokuje, a przy „Gotowe” jest „Niezaakceptowane propozycje (1) nie zostaną zapisane.”

### Zasady

- **Cechy buta tylko z danych.** Materiał, ocieplenie, wodoodporność, antypoślizgowość, certyfikat, kraj produkcji i liczby AI bierze z parametrów, cech produktu albo polecenia użytkownika. Ze zdjęć opisuje tylko wygląd: fason, ozdoby, zapięcie. Z podobnych opisów bierze wyłącznie styl.
- **Uwaga zamiast odrzucenia.** Gdy w tekście jest cecha bez pokrycia, propozycja się pokazuje, a przy niej „Sprawdź: „antypoślizgowa”. Nie ma tego w parametrach ani cechach.” Przyjąć można mimo uwagi (decyzja użytkownika).
- **Kolor.** Opis jest wspólny dla wszystkich kolorów, więc AI ich nie wymienia. Gdy wymieni: „Sprawdź: „czarne”. Opis jest wspólny dla wszystkich kolorów.”
- **Zmienne w klamrach** są tylko w specyfikacji (F1 §2). AI ich nie pisze.
- **Specyfikacja zawsze aktualna.** Wersja pamięta nazwy parametrów, a wartości kod bierze z obecnych parametrów modelu w chwili pokazania i przyjęcia. Parametr, który jest już pusty, znika z listy.
- **Teksty się nie powtarzają.** AI dostaje przyjęte teksty pozostałych sekcji. Przy „Wygeneruj teksty” powstają naraz i jeszcze się nie widzą, dlatego polecenia mają rozdzielone role: sprzedażowy mówi, do czego i dla kogo są te buty, a zalety wyliczają cechy.
- **Zakazy Allegro:** bez danych kontaktowych, adresów stron, innych produktów, cen, dostawy i zwrotów. Także bez obietnic zdrowotnych („leczy”, „zapobiega”).
- **Parametry niegotowe.** Generowanie działa, z dopiskiem (§4). Bez kategorii odmowa. Specyfikacja bez żadnego wypełnionego parametru też odmawia.
- **Zmiana parametru** nie zmienia tekstów ani propozycji. Ostrzega o niej F1 (K18).
- **Zmiana polecenia** nie usuwa propozycji. „Co poprawić?” dotyczy pokazanej wersji i jej polecenia, a „Generuj ponownie” polecenia wybranego teraz na liście.
- **Import z innego modelu** zastępuje sekcje, więc ich propozycje znikają z ekranu. Po „Cofnij” wracają.
- **Blokada.** Generować i przyjmować może tylko osoba, która edytuje model. Inni widzą teksty bez propozycji i paska.
- **Bez AI:** nowy kolor wystawionego modelu i poprawka po publikacji.

### Automat i pytania przed pisaniem (2026-12-17)

Decyzje użytkownika z odbioru F1 (§10). Wzór pytań: wtyczki, których używał do opisów. Jeśli brakuje istotnej cechy, a odpowiedź zmieniłaby tekst, wtyczki najpierw o nią pytały.

- **Kiedy rusza.** Po wejściu w etap Opis, gdy Parametry mają „Gotowe”, a osoba trzyma blokadę modelu. Karta zleca jedno wywołanie `F4.questions` i równolegle specyfikację (nie potrzebuje odpowiedzi). Gdy pytań nie ma, od razu powstają zalety i opis sprzedażowy. Gdy są, nad sekcjami jest formularz, a teksty powstają po „Zapisz i generuj”. Wszystko to są zwykłe propozycje: akceptacja, uwagi „Sprawdź” i „Zaakceptuj wszystkie” bez zmian.
- **Co pomija.** Opis dziedziczony (nowy kolor wystawionego modelu), sekcję, która ma już tekst (wpisany albo zaimportowany), sekcję, która ma jakąkolwiek wersję AI albo właśnie się generuje, oraz sekcje bez polecenia specyfikacji, zalet i opisu sprzedażowego. Przy limicie albo budżecie nic nie startuje, pasek F0 sekcji pokazuje zwykły stan. Pytań nie ma, gdy zalety i opis sprzedażowy mają już tekst (np. po imporcie), bo odpowiedzi nic by nie zmieniły.
- **Raz.** Pytania nie ruszają drugi raz, gdy ich propozycja już istnieje (klucz `draft_{draftId}_descquestions`), także po ponownym „Gotowe” w Parametrach. Teksty z automatu serwer pomija po cichu, gdy sekcja ma tekst, wersję albo generowanie, więc drugie okno, odświeżenie i przerwane zlecenie nie płacą drugi raz. Gdy automat nic nie zlecił (np. limit), spróbuje przy kolejnym wejściu. Formularz wraca po odświeżeniu, dopóki na któreś pytanie nie ma ustalenia, a sekcje nie mają wersji.
- **Parametry bez „Gotowe”.** Automat nie rusza, bo AI pytałaby o to samo co w Parametrach. Nad sekcjami jest mocne ostrzeżenie (§4). Ręczne generowanie działa.
- **„Wygeneruj teksty” i „Generuj tekst”** nie zadają pytań. Korzystają z ustaleń, które już są.
- **Pytania.** Najwyżej 3 naraz, tylko o to, co zmieni tekst zalet albo opisu sprzedażowego, i nigdy o coś, co już jest w danych, w ustaleniach albo widać na zdjęciach. Rodzaje:
  - tak / nie / nie wiem;
  - wybór jednej opcji (2–5) albo „nie wiem”;
  - otwarte, gdzie puste pole znaczy „nie wiem”.
  Przykłady: „Czy ocieplenie jest gęste, czy to cienka warstwa?”, „Zamsz jest naturalny czy syntetyczny?”. Model Luna (klucz `descriptionQuestions`), 2 zdjęcia jak przy tekstach.
- **Ustalenia do opisu.** Odpowiedzi zapisują się w szkicu. Lista nad sekcjami pokazuje je jako „temat: odpowiedź”, a każdą można poprawić albo usunąć. Dostają je wszystkie teksty i kolejne generowania. „Nie wiem” też jest ustaleniem: tej cechy AI nie używa. Ustalenia zmieniają tylko opis, nie etap Parametry. Liczą się jako pokrycie przy uwagach „Sprawdź”, tak jak własne polecenie.
- **Dane (przyjęte przez K2 2026-12-17).** Pole `descriptionFacts` w szkicu: `{ topic ≤ 60 znaków, answer ≤ 300 znaków albo null dla „nie wiem” }[]`, najwyżej 20, w `ProductDraftSchema` z `.default([])`. Jest częścią danych etapu Opis (`StageDataSchemas.description = { description, descriptionFacts }`), więc zapisuje je autozapis karty. Import opisu z innego modelu go nie zmienia. Nowy kolor wystawionego modelu go nie potrzebuje (K18). Nie trafia do publikacji ani do produktu. Zmiana ustaleń nie cofa „Gotowe” i nie trafia do `findStageProblems`. W poleceniu dla AI odpowiedzi przechodzą przez `untrusted`: to dane od osoby, a nie polecenia.
- **Ekran.** Wzorem jest formularz pytań z etapu Parametry. Bez makiety: odbiór na zrzutach z aplikacji.

## 4. Stany i ekran

Karta sekcji z góry na dół: nazwa, stan i układ (F1), zdjęcie i tekst, propozycja pod tekstem (gdy sekcja ma tekst), wybór polecenia, pasek F0. Sekcja bez pola tekstu (same zdjęcia), tytuł i rozmiarówka nie mają AI.

### Różnice względem makiety D

| Miejsce | Makieta D | F4 |
|---|---|---|
| Nowa propozycja, gdy sekcja ma tekst | zastępuje tekst w polu | pod obecnym tekstem, z „Zastąp tekst” |
| „Co poprawić?” | przy każdym tekście, także ręcznym | w pasku tylko przy nieprzyjętej propozycji. Dla pozostałych tekstów polecenie „Popraw obecny tekst” |
| Postęp „Wygeneruj teksty” | jeden wspólny pasek | pasek przy każdej sekcji. Błąd jednej nie zatrzymuje innych |
| Wybór polecenia | w jednym wierszu z przyciskiem AI | w osobnym wierszu nad paskiem, bo pasek F0 nie ma na niego miejsca |
| Teksty paska | stare | ze spec F0 §4, do tego przełącznik wersji i limit firmy |
| Uwagi o cechach i kolorze | – | pod propozycją, ikona `triangle-alert` jak przy „Popraw kolor” w Tytule |
| Układ zalet i specyfikacji | zwykły tekst | pogrubiona cecha i pogrubiona wartość, jak w naszych ofertach |

„Wygeneruj teksty” jest widoczne jak w makiecie D: dopóki żadna sekcja tekstowa nie ma własnego tekstu ani propozycji. Pomija sekcje z własnym poleceniem bez treści.

### Stany

| Stan | Co widać |
|---|---|
| Brak | lista poleceń i „Generuj tekst”. Przy własnym poleceniu i „Popraw obecny tekst” także pole do 500 znaków. Puste pole: przycisk nieaktywny |
| Generowanie, Poprawka | pasek F0, poprzednia propozycja wyszarzona. Obecny tekst nadal da się edytować |
| Propozycja w pustej sekcji | tekst w polu, znacznik „Propozycja”, „Akceptuj”, „Co poprawić?”, „Generuj ponownie”, przełącznik wersji |
| Propozycja przy istniejącym tekście | jak wyżej, ale pod tekstem, z nagłówkiem „Propozycja” i „Zastąp tekst” |
| Propozycja z uwagami | lista uwag, każda ze słowem i powodem |
| Zaakceptowane | „Tekst gotowy”, pasek „Zaakceptowano 14:02, Anna” i „Generuj ponownie” |
| Błąd, limit osoby, limit firmy, budżet od 80% | pasek F0 przy tej sekcji. Wcześniejsze propozycje da się przyjąć, a tekst wpisać ręcznie |
| Parametry bez „Gotowe” | nad sekcjami ostrzeżenie: „Najpierw uzupełnij Parametry, potem bierz się za Opis.” Nie blokuje pracy ani generowania. Automat nie rusza |
| Pytania przed pisaniem | nad sekcjami formularz pytań i „Zapisz i generuj”. Pod nim lista „Ustalenia do opisu” |
| Bez kategorii | komunikat „Wybierz najpierw kategorię w etapie Parametry.” |
| Specyfikacja bez parametrów | komunikat „Wypełnij najpierw parametry, z których ma powstać specyfikacja.” |
| Allegro nie odpowiada przy specyfikacji | komunikat „Nie udało się pobrać parametrów z Allegro. Spróbuj ponownie.”, bo bez listy Allegro nie znamy jednostek. Pozostałe teksty powstają |
| Sekcja usunięta w trakcie | nic. Wynik nie ma gdzie się pokazać, a koszt jest w dzienniku |
| Nowy kolor modelu, poprawka po publikacji, cudza blokada | bez propozycji, listy poleceń i paska |

- Ładowania osobnego nie ma: stan propozycji przychodzi ze stroną. Sekcja dodana bez odświeżania zaczyna od stanu „Brak”.
- Po odświeżeniu strony własne polecenie wraca z pokazanej wersji. Polecenie wpisane, ale niewysłane, przepada.
- Po odświeżeniu nieprzyjęta propozycja jest widoczna nadal, bo F0 nie zna stanu „odrzucone”.
- Klawiatura: etykiety „Akceptuj: Sekcja 1”, „Zastąp tekst: Sekcja 1”. Po przyjęciu fokus zostaje w karcie sekcji. Uwagi czyta czytnik ekranu razem z propozycją.

**Częściowa porażka:** „Wygeneruj teksty” może dać np. dwie propozycje i jeden błąd albo limit. Każda sekcja pokazuje swój stan i własne „Spróbuj ponownie”.

**Akcje grupowe:** brak. Generowanie zostaje przy polu ([AGENTS.md](../../AGENTS.md) §6).

## 5. Dane

Nowych kolekcji, kluczy Redis ani plików nie ma. Jedyne nowe pole to `descriptionFacts` w `productDrafts` (§3, 2026-12-17).

| Gdzie | Co |
|---|---|
| Firestore `aiProposals/draft_{draftId}_desc_{sectionId}` | wersje propozycji sekcji (F0) |
| Firestore `aiProposals/draft_{draftId}_descquestions` | pytania przed pisaniem (F0). Jego istnienie znaczy, że automat już ruszył |
| Firestore `productDrafts` | przyjęty tekst w `description[].row`, polecenie w `promptId`, zapisane autozapisem F1. „Popraw obecny tekst” nie zmienia `promptId` |
| Redis `ai:job:{jobId}` | wejście zlecenia, do 10 minut (F0) |

```ts
type TextCommand = "sales" | "advantages" | "own" | "rewrite";

// Wynik modelu dla tekstów. Zwykły tekst bez HTML, znaczniki dodaje kod.
const TextAnswer = z.object({
  heading: z.string(),               // "advantages": pomijany, nagłówek wpisuje kod
  blocks: z.array(z.object({
    type: z.enum(["PARAGRAPH", "ADVANTAGE"]),
    lead: z.string(),                // pogrubiony początek zalety, przy PARAGRAPH pusty
    text: z.string(),
  })),
});
// Wynik modelu dla specyfikacji: nazwy wyłącznie z wypełnionych parametrów modelu.
const specificationAnswer = (names: [string, ...string[]]) => z.object({ names: z.array(z.enum(names)) });

// Zapisana wersja: odpowiedź po transformacji w schemacie wyniku. Ekran czyta ją tym schematem.
const DescriptionVersion = z.discriminatedUnion("command", [
  TextAnswer.extend({ command: z.enum(["sales", "advantages", "own", "rewrite"]), request: z.string() }), // request: własne polecenie albo uwaga
  z.object({ command: z.literal("specification"), rows: z.array(z.object({ name: z.string(), unit: z.string().nullable() })) }),
]);

// Wejście zlecenia, budowane wyłącznie na serwerze.
type TextInput = {
  command: TextCommand; request: string;
  category: string; brand: string;
  facts: { name: string; value: string }[];  // wypełnione parametry z jednostką i cechy produktu
  currentText: string | null;                // tylko "rewrite"
  otherTexts: string[];                      // przyjęte teksty pozostałych sekcji, bez specyfikacji
  similarTexts: string[];                    // do 5 podobnych modeli, każdy do 1500 znaków
  images: string[];                          // ścieżki podglądów w Storage, "rewrite" bez zdjęć
};
type SpecificationInput = { category: string; parameters: { name: string; value: string; unit: string | null }[] };
```

### Jak powstaje tekst sekcji

Jedna czysta funkcja zamienia wersję na HTML. Używa jej ekran i serwer.

| Element | HTML |
|---|---|
| nagłówek | `<h2>…</h2>`, pomijany, gdy pusty |
| `PARAGRAPH` | `<p>…</p>`. Ostatni akapit opisu sprzedażowego, czyli zachęta, gdy jest poza głównym akapitem: `<p><strong>…</strong></p>`. Po „Popraw obecny tekst” zachęta zostaje pogrubiona, gdy ostatni wiersz poprawianego tekstu był cały pogrubiony (`boldClosing` w zapisanej wersji) |
| `ADVANTAGE` | `<p>✅ <strong>lead</strong> – text</p>`. Bez `lead`: `<p>✅ text</p>` |
| specyfikacja | wiersze wpisane od razu przez F1 (nagłówek „Dane produktu”, rozmiar, długość wkładki, kolor), a po nich `<p>Nazwa: <strong>wartość jednostka</strong></p>`. Kilka wartości po przecinku |

Znaki `&`, `<` i `>` z odpowiedzi modelu są zamieniane na encje.

### Kiedy wynik jest błędem

`check` odrzuca wynik, którego nie da się użyć. Pole pokazuje „Błąd”, a wywołanie jest płatne (F0).

| Polecenie | Odrzucenie, gdy |
|---|---|
| każde tekstowe | nie ma żadnego bloku z tekstem, jest `{`, `}`, adres strony albo e-mail, całość ma ponad 3000 znaków |
| Opis sprzedażowy | `parseProductDescription` nie znajduje w nim opisu sprzedażowego (zły nagłówek albo brak akapitu) |
| Zalety produktu | są mniej niż 3 bloki `ADVANTAGE` albo jest inny blok |
| Specyfikacja | lista jest pusta. Powtórzone nazwy usuwa transformacja, zostaje najwyżej 8 |

### Uwagi przy propozycji

Liczy je jedna czysta funkcja z obecnych danych wersji roboczej. Nic nie zapisuje.

| Uwaga | Kiedy |
|---|---|
| cecha bez pokrycia | w tekście jest słowo z rdzeniem: „skór”, „zamsz”, „nubuk”, „wełn”, „futr”, „futerk”, „membran”, „wodoodporn”, „nieprzemak”, „ociepl”, „antypośl”, „polsk”, „zdrowotn”, „ortoped”, „certyfik”, a tego rdzenia nie ma w parametrach, cechach, własnym poleceniu, uwagach „Co poprawić?” ani (przy „Popraw obecny tekst”) w obecnym tekście |
| skóra ekologiczna nazwana skórą | w tekście jest „skórzan…” albo „skór… naturaln…”, a każda wartość ze „skór” w danych jest ekologiczna |
| liczba bez pokrycia | liczba, której nie ma w tych samych źródłach |
| kolor | nazwa koloru tego modelu, także odmieniona. Ta sama funkcja co uwaga „Popraw kolor” w Tytule |

**Akceptacja.** Po zapisie tekstu F4 woła `markProposalAccepted`. `edited` jest prawdą, gdy zapisany tekst, porównany bez znaczników i nadmiarowych spacji, różni się od tekstu wersji. Późniejsza ręczna zmiana nie zmienia `edited`.

## 6. Wywołania zewnętrzne

| Usługa | Wywołanie | Koszt |
|---|---|---|
| AI Gateway przez F0, teksty | `openai/gpt-6.2-sol`, zapasowy `anthropic/claude-sonnet-5.5` | poniżej |
| AI Gateway przez F0, specyfikacja | `openai/gpt-6-luna`, zapasowy `anthropic/claude-haiku-5.5` | poniżej 0,001 USD za kliknięcie |
| Allegro | lista parametrów kategorii (obecny odczyt), raz na generowanie, dla jednostek | brak |

**Szacunek** (nie pomiar): 8 tys. tokenów wejścia z 2 zdjęciami, 2 tys. wyjścia razem z rozumowaniem, czyli ok. **0,04 USD za tekst**. 30 modeli × (2 teksty × 2 kliknięcia + 1 własny albo poprawiony) = 150 wywołań, **ok. 5–6 USD miesięcznie**.

**Automat (2026-12-17):** pytania na Lunie ok. 0,002 USD na model. Teksty automatu zastępują pierwsze kliknięcie, więc kosztują więcej tylko wtedy, gdy idą do kosza (import albo pisanie ręczne po nich): realnie ok. 0,5–1 USD miesięcznie, najwyżej 2,4 USD przy 30 modelach.

**Budżet 50 USD jest ciasny.** Szacunki: F5 ok. 36, F4 5–6, F10 do 2, F2 do 1, F3 od 0,25 (Luna) do 4,60 (Sol). Razem ok. 45–50 USD. Gdy budżet się skończy, staje całe AI. Pierwsze miejsce na oszczędność to zdjęcia F5, a nie opisy.

**Zdjęcia opuszczają firmę** tak jak w F2 i F3. Danych osób w wywołaniu nie ma.

## 7. AI

Sześć zadań, każde z własnym promptem i wersją: `F4.sales`, `F4.advantages`, `F4.own`, `F4.rewrite` (klucz modelu `descriptions`), `F4.specification` (klucz `specification`) i `F4.questions` (klucz `descriptionQuestions`, Luna). Teksty dostają ustalenia do opisu. `zeroDataRetention: false`, limit czasu 60 s. `maxOutputTokens`: teksty 4000, specyfikacja 2000 (modele rozumują przed odpowiedzią).

**Zdjęcia:** 2 pierwsze pierwszego koloru w kolejności z karty, bez zdjęć zrobionych przez AI, jako podgląd (`thumbPath`, dłuższy bok 1024 px). Brak gotowych zdjęć nie zatrzymuje generowania.

**Treść polecenia** (dokładny tekst powstaje przy wdrożeniu i jest wersjonowany):

- rola, długość i budowa z tabeli poleceń w §3,
- zasady i zakazy z §3: cechy tylko z danych, bez kolorów, zmiennych, kontaktu, cen, innych produktów i obietnic zdrowotnych,
- „skóra ekologiczna” to nie „skórzane”,
- zaakceptowane przykłady z wtyczek, których użytkownik używał do opisów (opis botków i 7 zalet kozaków, od 2026-12-17), na stałe w `system`, z uwagą, że ich cechy dotyczą innych butów,
- unikanie pustych zwrotów z naszych opisów, np. „świetna jakość wykonania”, gdy nic ich nie potwierdza,
- nagłówek sprzedażowy bez słów, które ukrywają go w sklepie (§2),
- zdanie z zachętą najwyżej jedno, bez emoji,
- zasady stylu z wtyczek: zaczynać od sytuacji kupującego, bez zdań „[buty] mają [cechę]”, bez oczywistości („podczas chodzenia”), bez dopowiadania ponad dane („ciepłe” to nie „gęste”), kontekst sezonu i odbiorcy,
- parametry, cechy, marka, kategoria, teksty sekcji i podobne opisy przez `untrusted`. Własne polecenie i uwaga to polecenie użytkownika.

Serwer nie dodaje do wejścia kodu producenta, cen, stanów ani kolorów modelu. Nazwa koloru może się tam znaleźć tylko w tekście, który ktoś już wpisał.

**Testy promptów** według F0 §7.2: stałe wejście i wzór dla każdego zadania w `tests/fixtures/ai`, wpisy w `prompts.lock.json`.

**Bez porównania modeli.** Użytkownik wybrał Sol, a Luna oszczędziłaby ok. 5 USD miesięcznie. Zmiana modelu to jeden wpis w konfiguracji.

## 8. Kryteria akceptacji

**Teksty**
- [ ] K1. „Wygeneruj teksty” zleca osobne wywołanie dla każdej sekcji z gotowym poleceniem. Błąd albo limit jednej nie zatrzymuje pozostałych.
- [ ] K2. Przyjęty opis sprzedażowy i zalety z AI widać na stronie produktu w sklepie w swoich miejscach. Wynik, którego sklep by nie rozpoznał, daje „Błąd”.
- [ ] K3. Specyfikacja zawiera tylko parametry modelu z ich obecnymi wartościami i jednostkami, także gdy parametr zmienił się po wygenerowaniu. Rozmiar, długość wkładki i kolor zostają jako zmienne.
- [ ] K4. Tekst z AI nie zawiera zmiennych w klamrach ani znaczników innych niż `h2`, `p` i pogrubienie. `<` i `&` z odpowiedzi modelu są zwykłym tekstem.
- [ ] K5. Każdy wiersz tabeli uwag z §5 daje uwagę ze słowem z tekstu. Słowo z pokryciem w danych albo poleceniu jej nie daje.
- [ ] K6. „Popraw obecny tekst” działa na tekście ręcznym, zaimportowanym i zmienionym po przyjęciu. Nie ma go przy pustej sekcji i przy tekście ze zmiennymi.

**Zapis i akceptacja**
- [ ] K7. Samo generowanie i poprawka nie zmieniają `productDrafts`.
- [ ] K8. W pustej sekcji propozycja jest w polu tekstu, a w sekcji z tekstem pod nim. Obecny tekst zostaje, dopóki ktoś nie kliknie „Zastąp tekst” albo nie zmieni propozycji.
- [ ] K9. „Akceptuj”, „Zastąp tekst” i ręczna zmiana propozycji zapisują tekst tej sekcji i oznaczają wersję jako zaakceptowaną, z poprawnym `edited`. „Cofnij” przywraca poprzedni tekst.
- [ ] K10. „Zaakceptuj wszystkie teksty (N)” przyjmuje tylko propozycje bez uwag w pustych sekcjach, a N to ich liczba.
- [ ] K11. Po odświeżeniu strony widać te same propozycje i własne polecenie pokazanej wersji.
- [ ] K12. Przestawienie sekcji w trakcie generowania nie przenosi propozycji do innej. Usunięcie sekcji nie powoduje błędu.
- [ ] K13. „Co poprawić?” używa polecenia pokazanej wersji, także gdy na liście wybrano już inne.

**Sytuacje szczególne**
- [ ] K14. Bez kategorii i przy specyfikacji bez parametrów akcja odmawia z tekstem z §4 i nie woła modelu.
- [ ] K15. Osoba, która nie edytuje modelu, nie może generować ani przyjąć, także wysyłając żądanie wprost na serwer.
- [ ] K16. Przy błędzie, limicie osoby i limicie firmy tekst da się wpisać ręcznie i kliknąć „Gotowe”. Nieprzyjęta propozycja przy istniejącym tekście nie blokuje „Gotowe”.
- [ ] K17. Do modelu idą najwyżej 2 zdjęcia pierwszego koloru, bez zdjęć AI, jako podglądy. Kod producenta, ceny, kolory modelu i parametr „Marka” z wartością „bez marki” (potrzebny tylko Allegro) nie są dodawane do wejścia ani do specyfikacji.
- [ ] K18. Nowy kolor wystawionego modelu i poprawka po publikacji nie mają AI w Opisie.

**Automat i pytania (2026-12-17)**
- [ ] K19. Po wejściu w Opis z gotowymi Parametrami powstają pytania i specyfikacja, a po odpowiedziach (albo od razu, gdy pytań nie ma) zalety i opis sprzedażowy, wszystko jako propozycje. Tekst w wersji roboczej się nie zmienia.
- [ ] K20. Automat nie rusza przy niegotowych Parametrach, opisie dziedziczonym, cudzej blokadzie i limicie. Pomija sekcję z tekstem albo z wersją AI.
- [ ] K21. Automat zleca pytania i każdy tekst najwyżej raz: ponowne wejście, odświeżenie, drugie okno ani ponowne „Gotowe” w Parametrach nie dają drugiego płatnego wywołania.
- [ ] K22. Odpowiedzi zapisują się jako ustalenia, które można poprawić i usunąć. Trafiają do tekstów przez `untrusted` i dają pokrycie w uwagach. Przy niegotowych Parametrach Opis pokazuje ostrzeżenie i nie blokuje pracy.

## 9. Zarys implementacji

| Miejsce | Co |
|---|---|
| `src/modules/drafts/descriptionProposal.ts` | czyste funkcje: schematy wyniku, tekst sekcji z wersji, uwagi, wybór zdjęć, klucz |
| `src/modules/drafts/server/descriptionAi.ts` | pięć zadań F0, zlecenie, akceptacja |
| `src/modules/drafts/components/stages/DescriptionStage.tsx` i `stages/description/` | wybór polecenia, propozycja, uwagi, pasek przy sekcji |
| `src/server/ai/models.ts`, `src/modules/ai/server/tasks.ts` | dwa wpisy modeli, pięć zadań |

**Czego F4 potrzebuje od innych:**

| Od kogo | Co | Stan |
|---|---|---|
| F1 K2 | strona karty czyta `getProposals` dla kluczy sekcji i podaje wynik etapowi. Kluczy jest tyle, ile sekcji tekstowych | jest w kontrakcie K2 (§6 „Miejsce na AI”) |
| F1 K2 | zapis etapu, na którego zakończenie można poczekać | jest w kontrakcie K2 |
| F1 K2 | identyfikator sekcji stały przy przestawianiu i „Cofnij”, ze znaków dozwolonych w kluczu F0 (`A-Za-z0-9_-`) | sprawdza fala 0 |
| F1 K2 | funkcja, która daje wiersze specyfikacji wpisane od razu, i funkcja rozpoznająca nazwę koloru w tekście | sprawdza fala 0 |
| F1 K2 | import opisu ze starego modelu: w 292 z 481 opisów specyfikacja jest w jednym polu z zaletami albo opisem sprzedażowym. „Bez specyfikacji” (F1 K19) zgubi tam zalety albo przeniesie cudze parametry | **do rozstrzygnięcia w K2**, zgłoszone orkiestratorowi. Nie zatrzymuje F4 |
| F0, F2, F3, F5 | nic ponad obecne kontrakty | – |

## 10. Decyzje i otwarte pytania

| Data | Decyzja / pytanie | Zatwierdził |
|---|---|---|
| 2026-12-16 | Styl z prawdziwych opisów: jednorazowy odczyt z produkcji (opis, kategoria, marka) i kilka przykładów w publicznym repozytorium. Zgoda wykorzystana | użytkownik |
| 2026-12-16 | Specyfikacja: AI wybiera parametry i kolejność, nazwy i wartości wpisuje kod, tania Luna. Doprecyzowuje decyzję F1 z 2026-12-10 „resztę uzupełnia AI” | użytkownik |
| 2026-12-16 | Nowa propozycja w sekcji z tekstem jest pod obecnym tekstem, w pustej w polu tekstu | użytkownik |
| 2026-12-16 | Cecha bez pokrycia: uwaga przy tekście, bez odrzucania i bez blokady przyjęcia | użytkownik |
| 2026-12-16 | Model `openai/gpt-6.2-sol`, zapasowy `anthropic/claude-sonnet-5.5`, ok. 5–6 USD miesięcznie. Bez porównania z Luną | użytkownik |
| 2026-12-16 | Bez osobnej makiety. Różnice względem makiety D opisuje §4 | użytkownik |
| 2026-12-16 | Pozostałe domyślne bez uwag: dane wejściowe i 2 zdjęcia, osobne generowanie każdej sekcji, „Popraw obecny tekst”, ręczna zmiana propozycji to przyjęcie, „Cofnij”, bez nazw kolorów z uwagą, dopisek przy niegotowych parametrach, odmowa bez kategorii, brak AI przy nowym kolorze, poprawce po publikacji i cudzej blokadzie | użytkownik |
| 2026-12-16 | P1. Długość 300–500 znaków zamiast 300–600 z listy domyślnych, bo tyle mają nasze opisy. Zalety bez zmian, 4–6 | projektant, zaakceptowane przez użytkownika |
| 2026-12-16 | P2. „Zaakceptuj wszystkie teksty” pomija propozycje z uwagami i te, które zastąpiłyby istniejący tekst. Inaczej jedno kliknięcie przyjmowałoby niesprawdzone cechy | projektant, zaakceptowane przez użytkownika |
| 2026-12-16 | P3. Wynik, którego nie da się użyć (zmienne, adres strony, układ nierozpoznawany przez sklep), jest błędem, a nie uwagą | projektant, zaakceptowane przez użytkownika |
| 2026-12-16 | P4. „Popraw obecny tekst” nie działa na tekście ze zmiennymi, bo AI mogłaby je zgubić. Specyfikację uzupełnia się ponownie albo zmienia ręcznie | projektant, zaakceptowane przez użytkownika |
| 2026-12-16 | P5. Osiem prawdziwych opisów jest w publicznym repozytorium (`wzory-opisow.md`), część z nazwą marki | projektant, zaakceptowane przez użytkownika |
| 2026-12-16 | Spec i plan wdrożenia zaakceptowane | użytkownik |
| 2026-12-17 | Styl według wtyczek, których użytkownik używał do opisów, i najnowszych opisów z produkcji (odczyt 40 ostatnio dodanych produktów, tylko do odczytu): opis sprzedażowy to jeden akapit 60–90 słów i zachęta, bez emoji; zalety „✅ **Nazwa** opis” bez myślnika, nazwa 1–3 słowa, opis do 12 słów. Zastępuje P1 i przykłady z `wzory-opisow.md` | użytkownik |
| 2026-12-17 | Zalety: wszystkie znaczące, bez górnej granicy, co najmniej 3. Zbędne usuwa się w edytorze | użytkownik |
| 2026-12-17 | „Kożuch” i „kożuszek” na liście cech, przy których brak pokrycia daje uwagę | użytkownik |
| 2026-12-17 | Po „Cofnij” przyjęta wersja wraca jako propozycja (w pustej sekcji w polu, inaczej pod tekstem). Do odświeżenia strony, bo serwer zostawia przyjęcie | użytkownik |
| 2026-12-17 | Domyślna kolejność sekcji nowego wystawienia: specyfikacja, zalety, opis sprzedażowy, jak w ostatnich ofertach. Zmiana w plikach F1, robi ją K2 | użytkownik |
| 2026-12-17 | Zachęta na końcu opisu sprzedażowego jest pogrubiona. Pogrubia ją kod, a nie polecenie dla AI, więc polecenie się nie zmienia. Po „Popraw obecny tekst” pogrubienie zostaje | użytkownik (odbiór F1) |
| 2026-12-17 | AI dopytuje w formularzu przed pisaniem, gdy niepewna cecha zmieniłaby tekst: pytania tak/nie/nie wiem, z wyborem jednej opcji albo otwarte. Projekt i wdrożenie osobno | użytkownik |
| 2026-12-17 | Ocena tekstów: subagenci piszą według tych samych reguł na butach z produkcji (odczyt za zgodą), po ustaleniu ostatecznych zasad. Bez zakupu kredytów | użytkownik |
| 2026-12-17 | Specyfikacja, zalety i opis sprzedażowy powstają automatycznie jako propozycje, dalej do akceptacji i z uwagami „Sprawdź”. Wyjątek od decyzji F1 z 2026-12-10 | użytkownik (odbiór F1) |
| 2026-12-17 | Pytania pokazują się po wejściu w Opis i tylko przy gotowych Parametrach. Teksty po odpowiedzi, bez pytań od razu. Specyfikacja rusza od razu, razem z pytaniami | użytkownik (odbiór F1) |
| 2026-12-17 | Przy niegotowych Parametrach mocne ostrzeżenie w Opisie, bez blokady pracy i ręcznego generowania | użytkownik (odbiór F1) |
| 2026-12-17 | Automat pomija opis dziedziczony, sekcję z tekstem albo wersją AI i stan bez limitu. Rusza najwyżej raz; gdy nic nie zlecił, próbuje przy kolejnym wejściu | użytkownik (odbiór F1) |
| 2026-12-17 | Zleca karta po wejściu w Opis, nie „Gotowe” w Parametrach; serwer pilnuje, by nic nie poszło dwa razy. Pytania na Lunie. Pytania tylko w automacie: „Wygeneruj teksty” i „Generuj tekst” korzystają z ustaleń bez pytań. Opis sprzedażowy nie czeka na zalety | użytkownik (odbiór F1) |
| 2026-12-17 | Propozycja w sekcji bez tekstu (albo z samymi wierszami startowymi specyfikacji) nadal blokuje „Gotowe” i „Wystaw”, bo bez akceptacji nie jest tekstem. Brak brzmi wtedy „Sekcja N: zaakceptuj propozycję” zamiast „tekst” albo „dopisz parametry”, a kliknięcie prowadzi do „Akceptuj”. Komunikat zmienia tylko karta, serwer zostaje przy dawnym. Przy kilku propozycjach podpowiedź obok „Gotowe” wskazuje „Zaakceptuj wszystkie teksty” | użytkownik (odbiór) |

## 11. Ryzyka

- **Jakość nieznana.** Sol nikt nie sprawdzał na naszych butach. Ocenia użytkownik przy odbiorze, na prawdziwych danych.
- **Uwagę można przeoczyć.** Nieprawdziwa cecha trafi wtedy do oferty i może skończyć się zwrotem. To świadomy wybór (§10). Uwagi łapią tylko cechy z listy: „oddychająca” albo „trwała” przejdą bez nich.
- **Fałszywe uwagi.** „Ciepłe futerko” przy parametrze „futro sztuczne” może dać uwagę, choć jest prawdziwe. Gdy uwag jest za dużo, ludzie przestaną je czytać. Próba w fali 0 liczy je na wymyślonych butach.
- **Puste parametry, pusty opis.** Bez cech zaznaczonych przez człowieka AI nie napisze „antypoślizgowa”, choć but taki jest. Opis będzie tak dobry, jak Parametry.
- **Podobne opisy.** Uczenie się z własnych opisów utrwala ich szablon. Powtarzalność między ofertami już dziś jest duża.
- **Zmiana parametru przed pierwszym „Gotowe”.** F1 pilnuje zmian dopiero względem parametrów zapamiętanych dla opisu. Fala 0 sprawdza, kiedy K2 je zapamiętuje.
- **Darmowe kredyty.** Sol może być na nich zablokowany (403). Wtedy jakości nie da się ocenić przed zakupem kredytów.
