# F2. Parametry z AI

Status: **wdrożona na gałęzi wystawiania** (2026-12-16), odbiór razem z F1. Zaakceptowana przez użytkownika 2026-12-15, otwartych pytań nie ma.
Makieta: osobnej nie ma (decyzja użytkownika, §10). Wzór wyglądu: ekran „Parametry” w [makiecie D z F1](../F1-wystawianie/mockup/wystawianie-d.html#parametry). Różnice względem niej są w §4 i mają pierwszeństwo. Pasek AI: gotowy `AiProposalBar` z F0.
Podział prac: [implementation.md](implementation.md). Wdrożenie z gałęzi `feature/F1-wystawianie` (etap 3, pozycja 3C).

F2 stoi na [F0](../F0-fundament-ai/spec.md) (wywołanie modelu, limity, wersje, pasek) i [F1](../F1-wystawianie/spec.md) (wersja robocza, etap Parametry). Tu jest tylko to, co F2 dodaje.

## 1. Cel i problem

Kategoria obuwia na Allegro ma wiele parametrów, każdy z listą wartości. Dziś każdy wybiera się ręcznie. F2 proponuje te, które widać na zdjęciach, i pyta o te, których nie widać.

**Czego F2 nie robi:** nie wybiera kategorii, nie odczytuje materiałów ze zdjęć, nie mierzy butów, nie zmienia pól już wypełnionych.

## 2. Rozpoznanie (2026-12-15)

### W kodzie

- Parametry kategorii: `getProductParameters` (`src/modules/catalog/server/allegroProducts.ts`), jedno `GET` bez pamięci podręcznej.
- Zapis: `{ required: { nazwa: wartość }, optional: { … } }` (`ProductParametersSchema`). Klucz to nazwa parametru, wartość to napis z listy, kilka napisów albo liczba.
- Formularz pomija parametry z `allegroParametersToSkip` (rozmiar, długość wkładki, kolory, kod producenta, EAN). „Marka” nie jest pominięta: to osobne pole z listą Allegro.
- Formularz patrzy tylko na `required`. Ignoruje `requiredIf`, `displayedIf` i `range`.
- F0 (gałąź `feature/F0-fundament-ai`, `26d063c1`): `output(input)` pozwala zbudować schemat dla kategorii. Zaakceptowana jest cała wersja, nie pojedyncze pole. F0 nie zmniejsza zdjęć. Pasek rysuje treść funkcji nad przyciskami i wyszarza ją podczas generowania.

### Na zewnątrz

| Fakt | Źródło |
|---|---|
| Parametr produktu: typ (`dictionary`, `integer`, `float`, `string`), `required`, `requiredIf`, `displayedIf`, `unit`, ograniczenia `multipleChoices`, `min`, `max`, `precision`, `range` (wtedy dwie wartości), `minLength`, `maxLength`, `allowedNumberOfValues` | docs: developer.allegro.pl/swagger.yaml, `CategoryProductParameter` |
| `dependsOnValueIds` przy wartości listy nie jest opisane dla tego odczytu, ale przychodzi: kod używa go dla odcieni | kod: `getShoeColors` |
| Nazwy parametrów i długość list w naszych kategoriach | **nieznane.** Dokumentacja ich nie podaje, a sandboxa nie odczytywano (decyzja użytkownika). Dlatego limity z §7 działają dla każdej długości |
| OpenAI: najwyżej 1000 wartości list w schemacie, 120 tys. znaków, każde pole wymagane | docs, ze streszczenia strony: developers.openai.com/api/docs/guides/structured-outputs |
| Anthropic: najwyżej 24 pola opcjonalne i 16 pól z kilkoma typami (także `null`), wartość może wrócić z inną wielkością liter | docs, ze streszczenia strony: platform.claude.com/docs/en/build-with-claude/structured-outputs |
| `openai/gpt-6-luna`: 0,10 USD za 1 mln tokenów wejścia, 0,50 USD za 1 mln wyjścia, obraz na wejściu, schemat wyniku, dostawcy nie trenują na danych | docs: ai-gateway.vercel.sh/v1/models, 2026-12-15 |
| `anthropic/claude-haiku-5.5`: te same ceny i możliwości | jak wyżej |
| Czy te modele działają na darmowych kredytach Vercel (F0 D15) | nieznane, sprawdza fala 0 |
| Jakość rozpoznawania butów | nieznana, nikt jej nie mierzył |

## 3. Przepływ

### User stories

- Jako osoba wystawiająca wybieram kategorię, klikam „Uzupełnij z AI” i w tym czasie pracuję w innym etapie.
- Przeglądam propozycje obok zdjęć. Przyjmuję pojedynczo albo wszystkie naraz, a złe zmieniam.
- O to, czego nie widać, AI mnie pyta. Odpowiadam jednym kliknięciem, patrząc na metkę albo but.
- Gdy AI nie działa albo limit się skończył, wypełniam wszystko ręcznie jak dotąd.

### Kroki

1. **Kategoria.** Człowiek wybiera ją z listy naszych kategorii. Dopiero wtedy pojawiają się parametry i przycisk „Uzupełnij z AI”.
2. **Generowanie.** Najpierw zapisuje się to, co czeka na autozapis. Serwer czyta wersję roboczą i parametry kategorii z Allegro, wybiera pola dla AI (§7) i zleca jedno wywołanie przez F0.
3. **Wynik** to wersja propozycji: propozycje wartości i pytania.
4. **Przyjęcie.** „Przyjmij” przy polu, zmiana wartości albo „Zaakceptuj N propozycji” zapisuje wartości w wersji roboczej zwykłym autozapisem etapu. Odpowiedź na pytanie od razu jest wartością pola, bez drugiego wywołania AI.
5. **Poprawka.** „Co poprawić?” z F0, np. „to są botki, nie sneakersy”. Dotyczy tylko pól nadal pustych.
6. **„Gotowe”** według zasad F1: wszystkie wymagane pola wypełnione.

### Zasady

- **AI uzupełnia tylko puste pola.** Wypełnione dostaje jako wiedzę o bucie. Żeby dostać nową propozycję, trzeba pole wyczyścić i wygenerować ponownie. Gdy AI nie ma czego uzupełnić, „Generuj ponownie” odmawia bez wywołania modelu.
- **Co czeka na decyzję, wynika z danych:** propozycja jest widoczna, gdy pokazana wersja ma wartość, a pole jest puste. Nie ma osobnego zapisu „odrzucone”. Skutek: wyczyszczone pole pokazuje propozycję z tej wersji jeszcze raz.
- **Materiały zawsze jako pytanie.** Parametr, którego nazwa zawiera „materiał” albo „wkładk” (wielkość liter bez znaczenia), nigdy nie jest propozycją. AI podpowiada najwyżej cztery prawdopodobne wartości. Pilnuje tego kod, nie prompt.
- **Liczby i teksty nie idą do AI.** Wysokości obcasa nie da się zmierzyć ze zdjęcia. Wymagane pole tego typu jest na liście pytań ze swoją nazwą i jednostką, opcjonalne jest zwykłym polem.
- **Marka.** Kod szuka marki modelu na liście Allegro (bez różnicy wielkości liter i spacji na końcach) i pokazuje ją razem z propozycjami. Gdy marka w danych podstawowych jest pusta, kod szuka tak samo wartości „bez marki”. Gdy jej nie ma na liście, pole jest pytaniem, a pełną listę przeszukuje człowiek.
- **Cechy produktu.** AI może zaproponować tylko: „na co dzień”, „eleganckie”, „ocieplane”, „ciepłe”, „miękkie wnętrze”. Pozostałych 13 cech ze zdjęcia nie widać („wodoodporne”, „antypoślizgowe”, „zdrowotne”, „polski producent”, „lekkie” i inne), więc zaznacza je człowiek.
- **Zmiana kategorii.** Wartości, których nowa kategoria nie ma, znikają (tak jak dziś). Propozycje należą do kategorii: po zmianie trzeba je wygenerować, a po powrocie do poprzedniej są z powrotem.
- **Podobnych modeli z katalogu AI nie dostaje**, bo łatwo przeniosłaby cudzy błąd.
- **Blokada.** Generować i przyjmować może tylko osoba, która edytuje model. Inni widzą wartości i propozycje tylko do odczytu, bez przycisków i paska. Generowanie przedłuża blokadę jak każdy zapis.
- **Nowy kolor wystawionego modelu** i tryb poprawki po publikacji: parametry są zablokowane, AI nie ma.

## 4. Stany i ekran

Układ etapu z góry na dół:

1. karta „Kategoria”,
2. karta „Potrzebne odpowiedzi”, gdy są pytania,
3. pasek F0 z kartą „Propozycje do sprawdzenia” (zdjęcia po lewej, pola po prawej, jak w makiecie D),
4. karta „Parametry”, a gdy wyżej coś czeka, „Uzupełnione”: wypełnione pola i puste pola opcjonalne,
5. „Pozostałe dane” i wiersz „Znane z importu” z F1, bez zmian.

### Różnice względem makiety D

| Miejsce | Makieta D | F2 |
|---|---|---|
| Kategoria | jeden z parametrów, proponuje ją AI | osobna karta na górze, wybiera człowiek |
| Pasek AI | nad propozycjami, stare teksty | pod kartą propozycji, bo tak rysuje go `AiProposalBar`. Teksty ze spec F0 §4, do tego przełącznik wersji i limit firmy |
| Pytanie | wszystkie wartości jako przyciski | najwyżej 4 prawdopodobne i „Inna wartość”, która otwiera pełną listę z wyszukiwaniem |
| Pytanie o liczbę | treść pisze AI | nazwa pola z jednostką i pole liczbowe |
| Cechy produktu | propozycja w „Pozostałych danych” z własnymi przyciskami | jeden wiersz na liście propozycji. Po przyjęciu zaznaczają się w „Pozostałych danych” |
| W trakcie generowania | pola parametrów znikają | pola zostają i można je wypełniać. Wyszarzona jest tylko poprzednia lista propozycji |
| Model edytowany przez kogoś innego | – | wartości, pytania i propozycje tylko do odczytu, bez przycisków i paska |

### Stany

| Stan | Co widać |
|---|---|
| Bez kategorii | karta „Kategoria” i tekst „Wybierz kategorię, żeby zobaczyć parametry.” Bez przycisku AI |
| Parametry się wczytują | wskaźnik ładowania zamiast kart 2–4 |
| Allegro nie odpowiada | „Nie udało się pobrać parametrów z Allegro.” i „Spróbuj ponownie”. Reszta etapu działa |
| Brak | „Uzupełnij z AI” nad kartą „Parametry” |
| Generowanie, Poprawka | pasek F0, pola nadal do edycji |
| Propozycja | pytania i propozycje. Pod tytułem pytań: „AI nie ma pewności. Zostały 2 z 4.” Pod tytułem propozycji: „Porównaj ze zdjęciami. Zmieniona wartość jest od razu przyjęta.” |
| Same pytania | karta pytań i pasek z „Co poprawić?”, bez karty propozycji |
| AI nic nie rozpoznała | „AI nie rozpoznała niczego na zdjęciach. Wypełnij pola ręcznie albo napisz, co poprawić.” |
| Zaakceptowane | pasek „Zaakceptowano 14:02, Anna”. Nieodpowiedziane pytania opcjonalne zostają |
| Błąd, limit osoby, limit firmy, budżet od 80% | pasek F0. Poprzednia wersja zostaje i da się z niej korzystać |
| Nie ma pustych pól dla AI, a ktoś klika „Generuj ponownie” | komunikat „AI nie ma już czego uzupełnić. Wyczyść pole, które ma zaproponować od nowa.” |
| Model bez zdjęć | komunikat „Dodaj najpierw zdjęcia modelu.” |
| Zostały propozycje opcjonalne | przy „Gotowe”: „Niezaakceptowane propozycje (2) nie zostaną zapisane.” (z makiety D) |

- Pytania wymagane są przed opcjonalnymi, przy opcjonalnym jest „opcjonalne”. Odpowiedziane pytanie zostaje na liście z ikoną zatwierdzenia do wyjścia z etapu, żeby dało się je od razu poprawić.
- Klawiatura: „Przyjmij: Zapięcie” i „Zmień: Zapięcie” jako etykiety przycisków. Po przyjęciu fokus przechodzi na następną propozycję, a po ostatniej na pasek.

**Częściowa porażka:** nie ma. Jedno wywołanie daje jedną wersję albo błąd.

**Akcje grupowe:** brak. Generowanie zostaje przy polu ([AGENTS.md](../../AGENTS.md) §6).

## 5. Dane

Nowych kolekcji, pól, kluczy Redis ani plików nie ma.

| Gdzie | Co |
|---|---|
| Firestore `aiProposals/draft_{draftId}_params_{categoryId}` | wersje propozycji (F0). Klucz z kategorią rozdziela propozycje różnych kategorii |
| Firestore `productDrafts` | przyjęte wartości w `parameters` i `features`, zapisane autozapisem F1 |
| Redis `ai:job:{jobId}` | wejście zlecenia, do 10 minut (F0) |

```ts
// Wynik modelu. Budowany dla pól z wejścia, każde pole wymagane, bez null i bez pól opcjonalnych.
const field = (values: [string, ...string[]]) => z.object({
  status: z.enum(["VALUE", "ASK", "SKIP"]),  // widać na zdjęciach | nie widać, zapytaj | nie dotyczy
  values: z.array(z.enum(values)),           // VALUE: wybrane, ASK: prawdopodobne
  question: z.string(),                      // tylko ASK, inaczej pusty
});
// { parameters: { p_<id parametru>: field(lista Allegro) }, features?: z.array(z.enum(AI_FEATURES)) }
// `features` jest w schemacie tylko wtedy, gdy w wersji roboczej cechy są puste.

// Wejście zlecenia, budowane wyłącznie na serwerze.
type ParametersInput = {
  brand: string; manufacturerCode: string; colors: string[]; category: string;
  fields: { id: string; name: string; multiple: boolean; askOnly: boolean; values: string[] }[];
  known: { name: string; value: string }[];  // pola już wypełnione
  withFeatures: boolean;
  images: string[];                          // ścieżki podglądów w Storage
};
```

### Jak czytać wersję

Jedna czysta funkcja zamienia wersję, parametry kategorii i wersję roboczą na listę propozycji i pytań. Używa jej ekran i serwer.

| Wynik modelu | Na ekranie |
|---|---|
| pole już wypełnione | nic |
| `VALUE` z jedną wartością albo z kilkoma przy polu wielokrotnego wyboru | propozycja |
| `VALUE` z kilkoma wartościami przy polu jednokrotnego wyboru | pytanie z tymi wartościami |
| `VALUE` przy polu „tylko pytanie” (materiały) | pytanie z tymi wartościami |
| `ASK` | pytanie z najwyżej 4 pierwszymi wartościami. Pusta albo dłuższa niż 200 znaków treść: sama nazwa pola |
| `SKIP` albo brak pola w wyniku | wymagane: pytanie z samą nazwą. Opcjonalne: zwykłe puste pole |
| wartość, której lista Allegro już nie ma | pomijana |
| wartość zależna od innej (`dependsOnValueIds`), niezgodna z wypełnionymi polami i propozycjami | pomijana, a pole jak przy `SKIP` |

**Koniec pracy z wersją.** Gdy po zapisie nie czeka już żadna propozycja ani żadne pytanie wymagane z tej wersji, F2 woła `markProposalAccepted`. `edited` jest prawdą, gdy któraś zapisana wartość różni się od proponowanej. Odpowiedzi na pytania się do tego nie liczą.

## 6. Wywołania zewnętrzne

| Usługa | Wywołanie | Koszt |
|---|---|---|
| Allegro | `GET /sale/categories/{id}/product-parameters`, raz na wejście do etapu i raz na generowanie | brak |
| AI Gateway przez F0 | `openai/gpt-6-luna`, zapasowy `anthropic/claude-haiku-5.5` | poniżej |

**Szacunek** dla modelu z 3 kolorami: 8 zdjęć po ok. 1500 tokenów, do 10 tys. tokenów poleceń i list, do 6 tys. tokenów wyniku razem z rozumowaniem. Razem **poniżej 0,01 USD za kliknięcie**. Przy 30 modelach i 2–3 kliknięciach na model to **poniżej 1 USD miesięcznie** z budżetu 50 USD.

**Zdjęcia opuszczają firmę.** Niepublikowane jeszcze zdjęcia produktu idą do dostawcy modelu, tak jak zakłada plan. F0 zawsze wysyła zakaz trenowania na danych. Danych osób w wywołaniu nie ma.

## 7. AI

Zadanie `F2.parameters`, wersja 1, klucz modelu `parameters`, `zeroDataRetention: false`, limit czasu 60 s, `maxOutputTokens` 6000.

**Zdjęcia:** najwyżej 4 z pierwszego koloru i po 2 z każdego następnego, w kolejności z karty. Bez zdjęć zrobionych przez AI. AI dostaje podgląd (`thumbPath`, dłuższy bok 1024 px), a nie surowy plik.

**Które pola dostaje AI:**

1. tylko puste i tylko z listą wartości, bez pól z `allegroParametersToSkip` i bez „Marki”, „Rozmiaru US”, „Rozmiaru UK” i „Tęgości”,
2. bez list dłuższych niż 100 wartości,
3. najpierw wymagane, potem opcjonalne, w kolejności Allegro, dopóki suma wartości nie przekroczy 900. Pole, które się nie mieści, jest pomijane.

Wymagane pole, którego AI nie dostała, trafia do pytań z pełną listą. Dzięki temu długość list Allegro nie może zatrzymać funkcji ani zgubić pola.

**Treść polecenia** (dokładny tekst powstaje przy wdrożeniu i jest wersjonowany):

- opisz but ze zdjęć wyłącznie wartościami z list,
- `VALUE` tylko, gdy cecha jest wyraźnie widoczna. Przy wątpliwości `ASK` z najbardziej prawdopodobnymi wartościami i krótkim pytaniem po polsku, które mówi, gdzie sprawdzić odpowiedź,
- pola oznaczone jako „tylko pytanie” zawsze `ASK`,
- parametry są wspólne dla wszystkich kolorów, więc nie opisuj różnic między nimi,
- marka, kod, kolory, kategoria i wypełnione pola jako dane przez `untrusted`.

**Testy promptu** według F0 §7.2: stałe wejście i wzór w `tests/fixtures/ai`, wpis w `prompts.lock.json`, zapisane odpowiedzi.

## 8. Kryteria akceptacji

**Propozycje i pytania**
- [ ] K1. Bez kategorii nie ma parametrów ani przycisku AI. Po wyborze są.
- [ ] K2. Wartość spoza listy Allegro nie może się pojawić jako propozycja ani podpowiedź, także gdy model ją zwróci albo lista zmieniła się po wygenerowaniu.
- [ ] K3. Parametr z „materiał” albo „wkładk” w nazwie jest pytaniem, także gdy model odpowie `VALUE`.
- [ ] K4. Każde puste pole wymagane jest na ekranie propozycją, pytaniem albo polem. Żadne nie ginie, także gdy AI go nie dostała albo pominęła.
- [ ] K5. Pola wypełnione nie są zmieniane i nie mają propozycji, także gdy wypełniono je w trakcie generowania.
- [ ] K6. Lista dłuższa niż 100 wartości nie trafia do modelu, a suma wartości w schemacie nie przekracza 1000. Schemat nie ma pól opcjonalnych ani `null`.
- [ ] K7. Cechy spoza pięciu z §3 nie są proponowane.
- [ ] K8. Marka z listy Allegro jest propozycją, spoza listy pytaniem.

**Zapis i akceptacja**
- [ ] K9. Samo generowanie nie zmienia `productDrafts`. Niezaakceptowana propozycja nie trafia do oferty.
- [ ] K10. „Przyjmij”, zmiana wartości, „Zaakceptuj N propozycji” i odpowiedź na pytanie zapisują wartości w kształcie, który dziś czyta publikacja.
- [ ] K11. Po przyjęciu ostatniej propozycji i odpowiedzi na wymagane pytania wersja jest zaakceptowana, z poprawnym `edited`. Powtórzenie nic nie psuje.
- [ ] K12. Po odświeżeniu strony widać te same propozycje i pytania, bez przyjętych.

**Sytuacje szczególne**
- [ ] K13. Po zmianie kategorii propozycje poprzedniej nie są widoczne, a po powrocie są.
- [ ] K14. Osoba, która nie edytuje modelu, nie może generować ani przyjąć, także wysyłając żądanie wprost na serwer.
- [ ] K15. Bez pustych pól dla AI i bez zdjęć akcja odmawia z tekstem z §4 i nie woła modelu.
- [ ] K16. Do modelu idą najwyżej 4 zdjęcia pierwszego koloru i po 2 następnych, bez zdjęć AI, jako podglądy.
- [ ] K17. Przy błędzie, limicie osoby i limicie firmy wszystkie pola da się wypełnić ręcznie i kliknąć „Gotowe”.
- [ ] K18. Nowy kolor wystawionego modelu i tryb poprawki nie mają paska AI.

## 9. Zarys implementacji

| Miejsce | Co |
|---|---|
| `src/modules/drafts/parametersProposal.ts` | czyste funkcje: wybór pól i zdjęć dla AI, schemat wyniku, odczyt wersji, dopasowanie marki |
| `src/modules/drafts/server/parametersAi.ts` | zadanie F0, zlecenie, akceptacja |
| `src/modules/drafts/components/stages/ParametersStage.tsx` i `stages/parameters/` | karta kategorii, pytania, propozycje |
| `src/server/ai/models.ts`, `src/modules/ai/server/tasks.ts` | po jednym wpisie |

**Czego F2 potrzebuje od innych:**

| Od kogo | Co | Stan |
|---|---|---|
| F1 | podgląd zdjęcia (`thumbPath`) to JPEG z dłuższym bokiem 1024 px | zgoda użytkownika 2026-12-15, do wpisania w spec F1 §9 przez orkiestratora |
| F1 K2 | zapis etapu, na którego zakończenie można poczekać, zanim ruszy generowanie i akceptacja | do sprawdzenia w fali 0 |
| F0 | nic ponad obecny kontrakt | – |

## 10. Decyzje i otwarte pytania

| Data | Decyzja / pytanie | Zatwierdził |
|---|---|---|
| 2026-12-15 | Kategorię wybiera człowiek przed AI. Zastępuje propozycję kategorii z makiety D F1 | użytkownik |
| 2026-12-15 | Danych, których nie widać, szuka się na metce i w bucie. Bez pola na opis od dostawcy | użytkownik |
| 2026-12-15 | Materiały i wkładka zawsze jako pytanie, pilnuje tego kod | użytkownik |
| 2026-12-15 | Różne modele do różnych funkcji: do parametrów tani (Luna od OpenAI), do opisów (F4) mocniejszy (Sol), bo tam liczy się kreatywność | użytkownik |
| 2026-12-15 | Bez odczytu sandboxa przy projekcie, tylko dokumentacja. Skutek: limity list w kodzie zamiast dopasowania do znanych długości | użytkownik |
| 2026-12-15 | Podgląd zdjęcia w F1 ma dłuższy bok 1024 px i to on idzie do AI | użytkownik |
| 2026-12-15 | AI dostaje najwyżej 4 zdjęcia pierwszego koloru i po 2 z każdego następnego. Zastępuje domyślne „najwyżej 8” | użytkownik |
| 2026-12-15 | Bez osobnej makiety F2, wystarcza makieta D z F1. Różnice opisuje §4 | użytkownik |
| 2026-12-15 | Domyślne bez uwag użytkownika: wypełnione pola bez zmian, 2–4 podpowiedzi i „Inna wartość”, pominięte wymagane pole do pytań, cechy na wspólnej liście i bez tych, których nie widać, propozycje osobno dla kategorii, „Gotowe” z niezaakceptowanymi opcjonalnymi, marka dopasowana przez kod, bez kopiowania z podobnych modeli, bez AI przy cudzej blokadzie i nowym kolorze | użytkownik |
| 2026-12-15 | P1. Konkretny model: `openai/gpt-6-luna`, zapasowy `anthropic/claude-haiku-5.5` w tej samej cenie | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | P2. Liczby i teksty nie idą do AI. Bez opisu od dostawcy AI nie ma skąd ich wziąć. Zawęża zapis w plan.md §5 F2 | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | P3. AI proponuje tylko 5 z 18 cech produktu | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | P4. Wyczyszczone pole pokazuje propozycję ponownie, bez osobnego zapisu odrzuceń | projektant, zaakceptowane przez użytkownika |
| 2026-12-15 | Spec i plan wdrożenia zaakceptowane | użytkownik |
| 2026-12-16 | „Rozmiar US”, „Rozmiar UK” i „Tęgość” nie idą do AI. Zostają w formularzu jako zwykłe pola | użytkownik |
| 2026-12-16 | Bez pomiaru trafności przed wdrożeniem i bez kupowania na niego kredytów. Jakość i koszt sprawdza użytkownik po wdrożeniu | użytkownik |
| 2026-12-16 | `requiredIf` dla „EAN (GTIN)” bez obsługi | użytkownik |

## 11. Ryzyka

- **Jakość nieznana.** Taniego modelu nikt nie sprawdzał na naszych butach. Użytkownik sprawdza trafność po wdrożeniu (§10). Zmiana modelu to jeden wpis w konfiguracji.
- **Odruchowe „Zaakceptuj wszystkie”.** Materiały są poza tą listą, ale zły fason albo zapięcie nadal może przejść. Zdjęcia są obok propozycji.
- **`requiredIf`.** Formularz go ignoruje, dziś i w F1. Jeśli nasze kategorie go mają, brak pola wyjdzie dopiero przy publikacji jako błąd Allegro z „Popraw”. Występuje przy EAN i 347 markach ([tech-notes.md](tech-notes.md)), zostaje bez obsługi (§10).
- **Darmowe kredyty.** Luna i model zapasowy są na nich zablokowane (403, sprawdzone kluczem dev 2026-12-16). Bez płatnych kredytów na koncie klucza produkcyjnego funkcja pokaże po wdrożeniu tylko błąd.
