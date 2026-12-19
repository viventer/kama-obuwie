# F12. Zasady AI w panelu

Status: **gotowa do implementacji** (spec i makieta A zaakceptowane 2026-12-17, plan wdrożenia zaakceptowany). Instrukcja dla agentów: [implementation.md](implementation.md). Zastępuje spec z 2026-12-16 (opcja A: zasady w kodzie, zmienia je agent). Poprzednia wersja jest w historii Git (`ec04a8de`), jej decyzje są w §12 jako zmienione.
Makieta: wariant A (`mockup/zasady-a.html`), **zaakceptowana 2026-12-17**. Jeden wariant z wyboru użytkownika, innych nie było.

## 1. Cel i problem

Prośba użytkownika z 2026-12-17: zasady AI dla parametrów, tytułów, opisów, zdjęć i odpowiedzi do klientów mają być zmieniane w osobnej zakładce panelu i działać od razu, bez wdrożenia. Najbardziej w pierwszych tygodniach po starcie funkcji AI. Powód: zmiana przez wątek agenta i wdrożenie „nie będzie się chciała” i będzie odkładana.

Ocena projektanta: powód jest prawdziwy. Opcja A działała tylko pod warunkiem, że użytkownikowi chce się za każdym razem uruchamiać wątek i czekać na wdrożenie. Stara spec sama zapisała ten warunek jako ryzyko powrotu do opcji C.

**Co F12 robi:** strona „Ustawienia › Zasady AI”. Każdy obszar AI ma tam swoje zasady stylu (pola tekstowe) z historią wersji. Zapis działa od następnego wywołania AI. Reguły stałe są widoczne do odczytu i zostają w kodzie.

**Czego F12 nie robi:** nie ma AI w zakładce (pomocy, próby, czatu), nie zmienia reguł stałych, schematów ani modeli, nie ma zasad per kategoria, testów A/B ani statystyki wersji. Szablony odpowiedzi F10 mają własną stronę.

## 2. Rozpoznanie (2026-12-17)

### W kodzie (gałąź `feature/F1-wystawianie`, wystawianie jeszcze niewdrożone)

| Zadanie | Plik | Zasady (`_RULES`) | Reguły stałe (`_FIXED`) | `version` |
|---|---|---|---|---|
| `F2.parameters` | `src/modules/drafts/server/parametersAi.ts` | `PARAMETERS_RULES`: 3 linie o pytaniach | wybór z list, statusy VALUE/ASK/SKIP, 200 znaków pytania | 1 |
| `F3.titles` | `src/modules/drafts/server/titlesTask.ts` | `TITLES_RULES`: budowa tytułu, 10 przykładów | 8 tytułów, długość z danych, zakazane słowa, cechy tylko z danych | 1 |
| `F4.sales/advantages/own/rewrite` | `src/modules/drafts/server/descriptionTasks.ts` | wspólne `DESCRIPTION_RULES` (ton, puste zwroty, 4 przykłady) i `COMMANDS[x].rules` (długości, liczba akapitów i zalet) | wspólne `DESCRIPTION_FIXED` i `COMMANDS[x].fixed` (format bloków, zakazy) | 2 |
| `F4.specification` | jw. | `SPECIFICATION_RULES`: ile i jakie parametry | tylko nazwy z listy, 1–8 | 1 |

- `system` zadania to **stały tekst** sklejany przy imporcie (`${FIXED}\n\nZasady sklepu:\n${RULES}`). `buildTaskMessage` (`src/server/ai/task.ts`) zwraca go bez zmian. Silnik nie ma miejsca, w którym zasady mogłyby przyjść z bazy, więc F12 go zmienia (§7).
- `promptVersion` to `version` z pliku zadania, zapisywany w `aiProposals.versions[]` i `aiUsage`. Test `expectPromptSnapshot` (`tests/support/aiPrompts.ts`) z `prompts.lock.json` zatrzymuje `npm run check`, gdy treść promptu zmieni się bez podbicia wersji. Snapshot obejmuje `system`, a więc i zasady.
- `scripts/ai-try.ts`: próba na prawdziwym modelu kluczem dev, przykłady w `tests/fixtures/ai/examples/<zadanie>.json`.
- F5 (zdjęcia) i F10 (odpowiedzi) nie są zbudowane. Ich spec zakładają układ `_RULES`/`_FIXED`.
- F10 planował w nowej sekcji „Ustawienia” strony „Szablony odpowiedzi” (`replyTemplates`) i „Zasady dla AI” (`replyRules/main`), edytowane przez ADMIN i VERIFIED (spec F10 §3.7, §5).
- Menu panelu (`src/components/admin/AppSidebar.tsx`) nie ma jeszcze grupy „Ustawienia”. Role: `UNVERIFIED`, `VERIFIED`, `ADMIN` (`src/server/auth/permissions.ts`). UNVERIFIED nie ma dostępu do panelu.

### Koszty

F12 nie woła AI. Jedyny koszt to jeden odczyt Firestore przy każdym wywołaniu AI (kilka tysięcy miesięcznie, pomijalne) i zapisy przy zmianie zasad.

### Zewnętrzne usługi

Bez nowych.

### Dlaczego nie „wszystkie reguły w Firestore” (opcja B)

Reguły stałe pilnują rzeczy, które sprawdza kod albo które są niebezpieczne: format wyniku (schemat Zod) i liczby sprawdzane przez `check` (tytuł 60–69 znaków), `untrusted` (teksty klientów i katalogu to dane), cechy buta tylko z danych, wierność buta na zdjęciu AI, kwoty, daty i forma zwracania się w F10. Zmiana takiej reguły w panelu nie zmienia kodu, który ją sprawdza: każde kliknięcie kończy się płatnym „Błędem” albo przechodzi wynik, który nie powinien. Użytkownik wybrał C (§12).

## 3. Co jest zasadą, a co regułą stałą

| Zasady: panel, działa od razu | Reguły stałe: kod, agent i wdrożenie |
|---|---|
| ton, słownictwo, zwroty do unikania | akceptacja każdego wyniku przez człowieka |
| budowa tekstu, o ile kod jej nie sprawdza | format wyniku i wszystko, co sprawdza kod, np. tytuł 60–69 znaków (F3 §5), układ rozpoznawany przez sklep (F4 §5) |
| przykłady do naśladowania | wartości tylko z list Allegro, materiały zawsze jako pytanie (F2) |
| długość, której kod nie sprawdza, np. opis 300–500 znaków | cechy buta tylko z danych, uwagi o cechach bez pokrycia (F3, F4) |
| zdjęcia AI: naturalność, poza, osoba, ubranie, światło, nastrój, kompozycja, dobór scen | `untrusted`: teksty klientów i z katalogu to dane, nie polecenia |
| ton odpowiedzi do klientów i informacje o firmie (np. przerwa w wysyłce, zasada wymiany) | kwoty, daty, stany i forma zwracania się wstawiane i sprawdzane przez kod (F10) |
| | zdjęcia AI: wierność buta, prawidłowa para, białe tło miniaturki, kadr i format, zakaz scen sugerujących niepotwierdzone cechy, bez napisów i znaków wodnych (F5 §3) |
| | model, liczba zdjęć na wejściu, limity i budżet |

**Pierwszeństwo dla modelu** (bez zmian): reguły stałe → „Co poprawić?” → zasady → wzory z podobnych ofert. `_FIXED` każdego zadania mówi to jednym zdaniem, więc zasada sprzeczna z regułą stałą przegrywa. Zasada, która jej przeczy, i tak może dawać gorsze wyniki albo więcej odrzuceń przez `check`. Dlatego pod każdym obszarem widać reguły stałe (§4.2).

**Zmiana reguły stałej** dalej idzie przez agenta: zmiana w kodzie, podbicie `version`, testy i zwykłe wdrożenie.

**Układ w kodzie do czasu F12** (kontrakt dla F5 i każdego nowego zadania przed F12): zasady i reguły stałe to osobne stałe `<NAZWA>_RULES` i `<NAZWA>_FIXED`, a `system` to `${FIXED}\n\nZasady sklepu:\n${RULES}`. Liczba sprawdzana przez kod jest w `_FIXED` albo w danych wejściowych, nigdy w `_RULES`. Przykłady są w `_RULES` i spełniają reguły stałe. F12 zamienia ten układ na §7.1.

## 4. Przepływ

### 4.1. User stories

- Po kilku dniach tytuły mają za dużo przymiotników. Otwieram „Zasady AI › Tytuły”, dopisuję zasadę i zapisuję. Następne „Zaproponuj tytuły” u każdego pracownika już jej używa.
- Nie wiem, jak sformułować zmianę. Klikam „Kopiuj dla agenta”, wklejam tekst w rozmowę z agentem przy projekcie, razem ustalamy nową treść, wklejam ją w pole i zapisuję.
- Zmiana pogorszyła opisy. W historii widzę, kto i kiedy zmienił, porównuję z poprzednią wersją i klikam „Przywróć”.
- Wysyłka ma przerwę świąteczną. Pracownik wpisuje to w „Odpowiedzi › Informacje o firmie”, a propozycje odpowiedzi do klientów od razu to uwzględniają.

### 4.2. Strona „Zasady AI”

Menu: nowa grupa **„Ustawienia”**, pozycja **„Zasady AI”** (`/admin-panel/settings/ai-rules`). Gdy F10 powstanie, w tej samej grupie dojdzie „Szablony odpowiedzi”.

Obszary (kolejność w menu strony) i ich pola:

| Obszar | Pole (klucz) | Etykieta | Używają go zadania | Wartość początkowa |
|---|---|---|---|---|
| Parametry | `questions` | Pytania do człowieka | `F2.parameters` | `PARAMETERS_RULES` |
| Tytuły | `titles` | Tytuły | `F3.titles` | `TITLES_RULES` |
| Opisy | `allTexts` | Wszystkie teksty: ton, zwroty, przykłady | `F4.sales`, `.advantages`, `.own`, `.rewrite` | `DESCRIPTION_RULES` |
| | `sales` | Opis sprzedażowy | `F4.sales` | `COMMANDS.sales.rules` |
| | `advantages` | Zalety | `F4.advantages` | `COMMANDS.advantages.rules` |
| | `own` | Własna sekcja | `F4.own` | `COMMANDS.own.rules` |
| | `rewrite` | Poprawka tekstu | `F4.rewrite` | `COMMANDS.rewrite.rules` |
| | `specification` | Specyfikacja | `F4.specification` | `SPECIFICATION_RULES` |
| | `questions` | Pytania do sprzedawcy | `F4.questions` | `QUESTIONS_RULES` |
| Zdjęcia | `thumbnail` | Miniaturka: realizm, poza, osoba, światło, kadr, wszystko, czego nie pilnuje reguła stała | `F5.thumbnail` | z F5 |
| | `inUse` | Zdjęcie w użyciu: realizm, naturalność póz, osoba, ubranie, światło, nastrój, jakie sceny lubimy | `F5.inUse`, `F5.sameShot`, `F5.scenes` | z F5 |
| Odpowiedzi | `tone` | Ton i sposób pisania | `F10.reply`, `F10.claim` | z F10 |
| | `company` | Informacje o firmie | `F10.reply`, `F10.claim` | pusty (dawne `replyRules`) |

Pole, które zniknęło z kodu, zostaje w zapisanych wersjach, ale strona go nie pokazuje i silnik go nie używa. Obszar pokazuje się, gdy istnieje choć jedno jego zadanie w rejestrze `src/modules/ai/server/tasks.ts`. Przed F5 i F10 strona ma trzy obszary. Pola zdjęć i odpowiedzi to propozycja: ostateczne klucze ustala koordynator F12 razem z kodem F5 i F10 (§9). Zdjęcia mają po jednym polu na rodzaj zdjęcia (decyzja użytkownika), a każde obejmuje wszystko, czego nie pilnują reguły stałe, nie tylko scenę, pozę, ubranie i światło. Propozycje scen (`F5.scenes`) korzystają z pola „Zdjęcie w użyciu”, bo opisuje ono, jakie sceny lubimy.

**Widok obszaru:**
- nagłówek: nazwa obszaru, „Wersja 4 · zmienił Jan Kowalski, 17 grudnia, 14:02” albo „Wersja z kodu (jeszcze nie zmieniana w panelu)”,
- każde pole: etykieta, krótki opis, czego dotyczy, pole tekstowe z licznikiem „1240 / 6000” i znacznikiem „zmienione”, gdy treść różni się od zapisanej,
- pod polami zwinięte „Reguły stałe (tylko do odczytu)”: dla każdego zadania obszaru pełny `system` z miejscem na zasady oznaczonym `‹zasady: Tytuły›`, z dopiskiem „Zmiana przez agenta i wdrożenie”,
- przyciski: **„Zapisz”** z polem „Co zmieniono? (opcjonalnie)”, **„Odrzuć zmiany”**, **„Kopiuj dla agenta”**, link **„Historia”**.

**Zapis:**
1. Kod sprawdza długość każdego pola (najwyżej 6000 znaków) i to, że wersja na ekranie jest nadal najnowsza.
2. Zapisuje całą nową wersję obszaru: wszystkie pola, także niezmienione i te wzięte z kodu.
3. Komunikat „Zapisano wersję 5. Działa od następnego generowania.” Generowanie, które już trwa, kończy się na zasadach z chwili, gdy silnik je odczytał.

**Kopiuj dla agenta:** kopiuje do schowka jeden tekst: obszar, numer wersji, obecne treści pól (z niezapisanymi zmianami, z dopiskiem, że nie są zapisane), reguły stałe każdego zadania i krótką instrukcję dla agenta: „To zasady AI ze sklepu kama-obuwie. Zaproponuj nową treść pól. Nie powtarzaj i nie osłabiaj reguł stałych. Nowa zasada zastępuje starą na ten sam temat. Właściciel wklei ją w panelu.”

### 4.3. Historia obszaru

Lista wersji od najnowszej: numer, kto, kiedy, „Co zmieniono?”, które pola się zmieniły. Najstarsza pozycja to „Wersja z kodu”, gdy obszar powstał z wartości początkowej.

- **Porównaj z obecną:** dla każdego zmienionego pola różnica linia po linii (usunięte, dodane). Bez zmian w polu: „bez zmian”.
- **Przywróć:** zapisuje treść tej wersji jako nową wersję z opisem „Przywrócono wersję 3”. Wymaga potwierdzenia. Nie kasuje wersji pośrednich.
- Wersji się nie usuwa.

### 4.4. Praca z agentem

Zasady zmienia się w panelu, a ustalać ich treść można z agentem w zwykłej rozmowie przy projekcie (decyzja z 2026-12-17). Agent:
- dostaje treść z „Kopiuj dla agenta”, bo bez zgody właściciela nie czyta produkcyjnej bazy (główny `AGENTS.md`),
- proponuje pełną nową treść pól, a nie dopiski, i wskazuje sprzeczność z regułą stałą zamiast ją obchodzić,
- może zrobić próbę skryptem `ai-try` z nową treścią (`--rules <plik>`, §7.4) na kluczu dev, jeśli są kredyty. Bez kredytów mówi, że próby nie było. Plik z treścią trzyma poza repozytorium (repo jest publiczne, a „Informacje o firmie” to dane firmy),
- zmianę reguły stałej robi w kodzie, osobnym zleceniem i wdrożeniem.

## 5. Stany

| Stan | Co widać |
|---|---|
| Wersja z kodu | nagłówek „Wersja z kodu (jeszcze nie zmieniana w panelu)”, pola wypełnione wartościami początkowymi, historia z jedną pozycją |
| Nowe pole z kodu | obszar ma wersję w panelu, ale kod dodał pole (np. F5 po F12): przy polu „Z kodu, jeszcze nie zapisane w panelu”. Zapis obszaru zapisuje je razem z resztą |
| Niezapisane zmiany | znacznik „zmienione” przy polu, „Zapisz” aktywne. Wyjście ze strony albo zmiana obszaru: przeglądarka pyta, czy porzucić zmiany |
| Za długie pole | czerwona ramka karty pola (samo pole tekstowe bez czerwonej ramki), licznik na czerwono, „Zapisz” odmawia z komunikatem „Pole „Tytuły” ma 6230 znaków, najwyżej 6000.” |
| Zapisywanie | „Zapisz” z kręciołkiem i zablokowane, pola tylko do odczytu do końca zapisu. Drugie kliknięcie albo powtórzona akcja z tą samą treścią i tą samą wersją bazową, gdy ostatnią wersję zapisała ta sama osoba z tą treścią, kończy się sukcesem zamiast konfliktu |
| Konflikt | ktoś zapisał w międzyczasie: „Ktoś zapisał nowszą wersję (5, Anna, 14:10). Skopiuj swoje zmiany i otwórz obszar ponownie.” Twoje pola zostają na ekranie, zapis jest zablokowany |
| Błąd zapisu | zwykły błąd akcji panelu, treść zostaje na ekranie |
| Pusty obszar | brak zadań tego obszaru w kodzie: obszaru nie ma w menu strony |
| Puste pole | dozwolone. Zadanie działa wtedy na samych regułach stałych |
| Ładowanie | zwykłe ładowanie strony serwerowej |
| Brak uprawnień | UNVERIFIED nie wchodzi do panelu. VERIFIED i ADMIN mogą wszystko (§12) |
| Błąd odczytu zasad przy wywołaniu AI | wywołanie kończy się stanem „Błąd” paska F0 („Nie udało się wygenerować propozycji…”), bez kosztu modelu. Brak powrotu do treści z kodu, żeby nikt nie dostał wyniku z niewidocznych zasad |

**Akcje grupowe:** brak.

## 6. Dane

### 6.1. Firestore `aiRules/{area}`

Obecna wersja obszaru. `area`: `parameters`, `titles`, `descriptions`, `photos`, `replies`. Brak dokumentu = wersja 0 (z kodu).

```ts
const AiRulesArea = z.enum(["parameters", "titles", "descriptions", "photos", "replies"]);

const AiRulesVersion = z.object({
  area: AiRulesArea,
  version: z.number().int().positive(),          // 1, 2, 3…
  fields: z.record(z.string(), z.string().max(6000)),
  note: z.string().max(200).nullable(),           // „Co zmieniono?”
  restoredFrom: z.number().int().nonnegative().nullable(), // 0 = z kodu
  changedFields: z.array(z.string()),             // dla listy historii
  updatedBy: z.string(), updatedByName: z.string(),
  updatedAt: z.string(),
});
```

### 6.2. Firestore `aiRules/{area}/versions/{version}`

Ta sama treść co dokument obszaru, zapisywana raz i niezmieniana. Zapis w jednej transakcji: odczyt `aiRules/{area}`, porównanie `version` z wersją z ekranu, zapis `versions/{n+1}` i nowego `aiRules/{area}`. Bez TTL: kilkadziesiąt wersji rocznie, po kilka KB.

Wersja 0 nie jest zapisywana: to wartości początkowe z kodu dla danego `promptVersion`.

### 6.3. Zmiany w F0

- `aiProposals.versions[]` i `aiUsage` dostają `rulesVersion: z.number().int().nullable()`: wersja obszaru użyta w wywołaniu, `0` dla wartości z kodu, `null` dla zadań bez zasad i starych wpisów (czytane z domyślnym `null`).
- **Z czego powstał wynik:** `taskId` + `promptVersion` (reguły stałe i wartości początkowe z kodu) + `rulesVersion` (treść z panelu). Pole, które kod dodał po ostatnim zapisie obszaru, bierze wartość początkową z kodu tej samej `promptVersion`, więc para nadal jednoznacznie wskazuje treść.
- Rezerwacja i koszt bez zmian. Zasady wliczają się do tokenów wejścia jak dziś.

### 6.4. Odczyt

`getAiRulesPage(actor, area)` w `src/modules/ai/server/queries.ts`: obszary z rejestru, obecna wersja, pola z wartościami początkowymi i znacznikiem „z kodu”, reguły stałe do podglądu. `getAiRulesHistory(actor, area)`: lista wersji, a dla wybranej pełna treść do porównania.

## 7. Silnik AI (F0) i zadania

### 7.1. Zadanie deklaruje swoje zasady

Zamiast stałego tekstu w `system` zadanie z zasadami podaje obszar, pola z wartościami początkowymi i funkcję składającą `system`:

```ts
defineAiTask({
  id: "F3.titles",
  version: 2,                          // podbita raz przy przejściu na F12, bo zmienia się kontrakt
  rules: {
    area: "titles",
    fields: { titles: { label: "Tytuły", default: TITLES_DEFAULT_RULES } },
  },
  system: (rules) => `${TITLES_FIXED}\n\nZasady sklepu:\n${rules.titles}`,
  // …reszta bez zmian
});
```

- Zadanie bez `rules` (np. zadanie testowe F0) ma `system` jako stały tekst, jak dziś.
- Ta sama nazwa pola w kilku zadaniach obszaru ma tę samą etykietę i wartość początkową. Pilnuje tego test rejestru.
- Stałe w kodzie zmieniają nazwę na `<NAZWA>_DEFAULT_RULES`. Komentarz mówi, że to tylko wartość początkowa i stan dla testów, a na produkcji po pierwszym zapisie liczy się panel.

### 7.2. Wywołanie

1. Worker, tuż przed wywołaniem modelu, czyta `aiRules/{area}`. Brak dokumentu: wartości początkowe, `rulesVersion: 0`. Brak pola w dokumencie: wartość początkowa tego pola.
2. `buildTaskMessage(task, input, correction, rules)` składa `system` z zasad. Ta sama funkcja służy szacunkowi kosztu przy rezerwacji, testom i `ai-try`.
3. `rulesVersion` trafia do zapisanej wersji propozycji i do dziennika.
4. Błąd odczytu kończy zlecenie stanem „Błąd” bez wywołania modelu i zwalnia rezerwację.

Szacunek kosztu przy rezerwacji liczy z wartości początkowych albo z górnej granicy 6000 znaków na pole. Wybiera koordynator, byle rezerwacja nie była niższa niż prawdziwy koszt przy pełnych polach.

### 7.3. Testy promptów

`expectPromptSnapshot` buduje wiadomość z wartościami początkowymi. Snapshoty i `prompts.lock.json` pilnują dalej reguł stałych i wartości początkowych. Treść z panelu nie jest pokryta testem: to świadoma cena działania bez wdrożenia, a hamulcem są reguły stałe, `check`, akceptacja człowieka i „Przywróć”.

### 7.4. `ai-try`

Nowa opcja `--rules <plik.json>`: `{ "<pole>": "treść" }` podmienia pola obszaru zadania. Bez niej skrypt używa wartości początkowych, nie czyta Firestore.

## 8. Kryteria akceptacji

**Zasady w wywołaniu**
- [ ] K1. Bez dokumentu `aiRules/titles` wiadomość `F3.titles` jest identyczna z zapisanym snapshotem wartości początkowych, a wersja propozycji i wpis dziennika mają `rulesVersion: 0`.
- [ ] K2. Po zapisie wersji 1 z inną treścią pola następne wywołanie wysyła tę treść w `system` i zapisuje `rulesVersion: 1`. Bez wdrożenia i bez restartu.
- [ ] K3. Pole, którego nie ma w zapisanej wersji, bierze wartość początkową z kodu.
- [ ] K4. Wspólne pole `allTexts` zmienia `system` wszystkich czterech zadań tekstów F4, a pole `sales` tylko `F4.sales`.
- [ ] K5. Błąd odczytu `aiRules` daje stan „Błąd” bez wywołania modelu i bez kosztu w liczniku.
- [ ] K6. Reguły stałe są w `system` niezależnie od treści pól, także pustych.

**Zapis i historia**
- [ ] K7. Zapis tworzy `versions/{n+1}` i nowy `aiRules/{area}` w jednej transakcji, z autorem, datą, opisem i listą zmienionych pól.
- [ ] K8. Zapis z nieaktualnej wersji (ktoś zapisał w międzyczasie) jest odrzucony komunikatem konfliktu i niczego nie zapisuje.
- [ ] K9. Pole dłuższe niż 6000 znaków jest odrzucone przez serwer, także przy wywołaniu akcji z pominięciem formularza.
- [ ] K10. „Przywróć” wersję 3 tworzy nową wersję z treścią wersji 3 i `restoredFrom: 3`. „Przywróć” wersji z kodu daje `restoredFrom: 0`.
- [ ] K11. Porównanie pokazuje usunięte i dodane linie każdego zmienionego pola.
- [ ] K12. VERIFIED i ADMIN zapisują i przywracają, UNVERIFIED i gość dostają odmowę (macierz uprawnień w testach int).

**Strona**
- [ ] K13. Obszar bez zadań w rejestrze nie pokazuje się.
- [ ] K14. „Kopiuj dla agenta” kopiuje obecne treści pól (z niezapisanymi zmianami i dopiskiem), reguły stałe zadań obszaru i instrukcję dla agenta.
- [ ] K15. Wyjście z niezapisanymi zmianami pyta o potwierdzenie.

**Inne**
- [ ] K16. `ai-try --rules plik.json` wysyła podane treści zamiast wartości początkowych i dalej odmawia w konfiguracji produkcyjnej.
- [ ] K17. Test rejestru: to samo pole w kilku zadaniach obszaru ma tę samą etykietę i wartość początkową.

## 9. Wpływ na inne funkcje i kolejność

**Kolejność (decyzja 2026-12-17):** F12 zaraz po wystawianiu. Wystawianie (F1, F1b, F2–F5) wchodzi na produkcję z zasadami w kodzie i na F12 nie czeka. Do wdrożenia F12 zmianę zasad robi agent drogą ze starej spec (`ec04a8de`, §4: gałąź od `production`, podbicie wersji, „wdróż”).

| Kto | Co zmienia | Kiedy |
|---|---|---|
| **Koordynator F12** | silnik F0 (`rules`, `system(rules)`, odczyt w workerze, `rulesVersion`), rejestr i strona w `src/modules/ai`, akcje zapisu i przywracania, grupa „Ustawienia” w menu, `ai-try --rules`. Przepina gotowe zadania F2, F3, F4 i F5 na `rules` z `_DEFAULT_RULES`, podbija ich `version`, aktualizuje snapshoty | start po scaleniu F5 do `feature/F1-wystawianie` i scaleniu wystawiania do `main`. Gałąź od `main` |
| **F5** (w budowie albo zaraz) | nic nowego w kodzie F5. W spec F5 §7 dopisane, które pola panelu dostanie. Pisze `_RULES` i `_FIXED` jak dziś (układ z §3 starej spec). Dobrze, jeśli `_RULES` od razu dzieli na dwie stałe odpowiadające polom `thumbnail` i `inUse` (z tej drugiej korzystają też `F5.sameShot` i `F5.scenes`), ale to nie warunek | bez zmian |
| **F10** | zamiast `replyRules/main` i strony „Zasady dla AI” używa obszaru `replies` z polami `tone` i `company`. Strona „Szablony odpowiedzi” zostaje. Zadania `F10.reply` i `F10.claim` od razu w układzie z §7.1. Dopisane w spec F10 §3.7, §5, §7, §10 i na początku jej `implementation.md` | start po F12 w `main` (F10 i tak czeka na etap 3) |
| **F0 spec** | §7.2 i decyzja D22: odsyłacz do kontraktu F12 (`rulesVersion`, `rules`, `system(rules)`) | zrobione 2026-12-17 w tej gałęzi |
| **`AGENTS.md` (nowa wersja) §2** | reguły stałe w kodzie, zasady stylu w panelu po F12. Wyjątek `ai-try` zostaje | zrobione 2026-12-17 w tej gałęzi |
| **`wdrozenie.md`** | §3 „Produkcja”: wyjątek dla zmiany zasad przez agenta znika po wdrożeniu F12. Nowa pozycja wdrożenia F12 w etapie 3 albo 4 | orkiestrator |
| **`docs/architecture.md`** sekcja AI | punkt o `rules` i odczycie zasad | koordynator F12, w kodzie |

Odsyłacze „F12 §4” i „F12 §5” w `wdrozenie.md` §3, decyzji D21 F0 oraz planach F3 i F4 dotyczą poprzedniej wersji tej spec (`ec04a8de`): droga zmiany przez agenta i skrypt próby. Treść skryptu próby jest teraz w §7.4.

Gdy F10 wystartuje przed F12 (zmiana kolejności przez użytkownika), F10 robi `replyRules` według swojej spec, a F12 przenosi je do `aiRules/replies` jednym skryptem. To gorsza droga: dwa razy ta sama strona.

**Szacunek:** agenci 6–10 h, czas użytkownika ok. 1 h (makieta, odbiór). Odbiór na dev bez płatnego AI: zapis, historia i treść wiadomości sprawdzane na podstawionym Gateway (jak V1 w F3 i F4). Pierwsza prawdziwa zmiana zasad działa dopiero na produkcji.

## 10. Zarys implementacji

| Gdzie | Co |
|---|---|
| `src/server/ai/` | typ `rules` w `AiTaskBase`, `system: string \| (rules) => string`, `loadRules(area)` (odczyt Firestore), `buildTaskMessage` z zasadami, `rulesVersion` w zapisie wersji i dzienniku |
| `src/modules/ai/` | katalog obszarów z rejestru zadań, `server/queries.ts` (`getAiRulesPage`, `getAiRulesHistory`), `server/service.ts` (`saveAiRules`, `restoreAiRules`, `authorize`), `actions.ts`, komponenty strony |
| `src/app/admin-panel/settings/ai-rules/` | strona obszaru i historia, bez logiki |
| `src/modules/drafts/server/*Task*.ts`, `parametersAi.ts`, pliki F5 | `_DEFAULT_RULES`, `rules`, `system(rules)`, podbite `version` |
| `tests/fixtures/ai/` | nowe snapshoty po podbiciu wersji |
| `scripts/ai-try.ts` | `--rules` |
| `src/components/admin/AppSidebar.tsx` | grupa „Ustawienia” |

## 11. Ryzyka

- **Zasady bez testów.** Treść z panelu nie przechodzi przez snapshot ani próbę. Zła zasada działa od razu u wszystkich. Hamulce: reguły stałe mają pierwszeństwo, `check` odrzuca złe wyniki, każdy wynik akceptuje człowiek, „Przywróć” jednym kliknięciem.
- **Więcej osób przy zasadach** (VERIFIED też, decyzja użytkownika). Zasady mogą zacząć sobie przeczyć. Historia pokazuje autora każdej zmiany.
- **Rozrastanie się zasad.** Dopisywane po jednej zaczną sobie przeczyć i dłuższy tekst kosztuje więcej tokenów przy każdym wywołaniu. Limit 6000 znaków na pole i instrukcja „nowa zastępuje starą” w „Kopiuj dla agenta”.
- **Koszt zasad.** 6000 znaków to ok. 2000 tokenów, przy Sol ok. 0,004 USD na wywołanie. Przy 150 wywołaniach opisów miesięcznie to ok. 0,6 USD. Do przyjęcia, ale pełne pola w każdym obszarze podnoszą koszt tekstów o kilkanaście procent.
- **Wzory ciągną w swoją stronę.** F3 i F4 pokazują modelowi także nasze podobne tytuły i opisy. Nowa zasada będzie z nimi konkurować, dopóki nie przybędzie ofert w nowym stylu.
- **Zmiana w kodzie po zapisie w panelu nic nie zmienia na produkcji.** Agent, który poprawi `_DEFAULT_RULES`, zmienia tylko testy i nowe pola. Nazwa i komentarz to mówią, a koordynator F12 dopisuje to do `docs/NOTES.md`.
- **Pierwsze tygodnie bez F12.** Wystawianie startuje z zasadami w kodzie. Poprawki do czasu wdrożenia F12 idą przez agenta i wdrożenie, czyli tak, jak użytkownik chciał uniknąć. Im szybciej F12 po wystawianiu, tym krócej to trwa.

## 12. Decyzje

| Data | Decyzja | Zatwierdził |
|---|---|---|
| 2026-12-16 | ~~Opcja A: zasady w kodzie, zmienia je agent, każda zmiana przez wdrożenie~~ **Zmienione 2026-12-17:** opcja C, zasady w panelu | użytkownik |
| 2026-12-16 | ~~Próba przed i po na 3 butach przed każdym wdrożeniem zmiany zasad~~ **Zmienione 2026-12-17:** bez próby w panelu. `ai-try` zostaje dla agentów | użytkownik |
| 2026-12-16 | ~~Strony F10 „Szablony odpowiedzi” i „Zasady dla AI” zostają w panelu, podział: fakty w panelu, ton w kodzie~~ **Zmienione 2026-12-17:** ton i informacje o firmie w obszarze „Odpowiedzi” nowej zakładki. Szablony na osobnej stronie | użytkownik |
| 2026-12-16 | ~~Wdrożenie samej zmiany zasad z gałęzi `production` po „wdróż”~~ **Zmienione 2026-12-17:** obowiązuje tylko do wdrożenia F12 | użytkownik |
| 2026-12-16 | Zasady stylu osobno od reguł stałych (`_RULES` / `_FIXED`), pierwszeństwo: reguły stałe → „Co poprawić?” → zasady → wzory. Bez zapisu „Co poprawić?” na stałe. Zostaje | użytkownik |
| 2026-12-16 | Skrypt próby `ai-try` na kluczu dev (F0 D21). Zostaje, dostaje `--rules` | użytkownik |
| 2026-12-17 | Opcja C: zasady stylu edytowane w panelu i działające od następnego wywołania, reguły stałe w kodzie. Opcja B (wszystko w panelu) odrzucona | użytkownik |
| 2026-12-17 | Bez AI w zakładce. Co zmienić, użytkownik ustala z agentem w rozmowie przy projekcie, a w zakładce tylko edytuje treść. Zasada „bez czatu z AI” bez zmian | użytkownik |
| 2026-12-17 | Kolejność: F12 zaraz po wystawianiu, osobne wdrożenie. Wystawianie na F12 nie czeka | użytkownik |
| 2026-12-17 | Zasady zmieniają ADMIN i VERIFIED, wszystkie obszary. Rekomendacja projektanta (styl tylko ADMIN) odrzucona | użytkownik |
| 2026-12-17 | Bez próby w panelu. Zmianę sprawdza się na najbliższym prawdziwym generowaniu, zła zmiana: „Przywróć” | użytkownik |
| 2026-12-17 | Szablony odpowiedzi F10 na osobnej stronie „Ustawienia › Szablony odpowiedzi”, jak w planie F10 | użytkownik |
| 2026-12-17 | Zdjęcia: szerszy zakres niż scena, poza, ubranie i światło (np. „pozy bardziej naturalne”) | użytkownik |
| 2026-12-17 | Zdjęcia: pole na każdy rodzaj zdjęcia, „Miniaturka” i „Zdjęcie w użyciu”, bez wspólnego pola „Wszystkie zdjęcia”. Propozycje scen korzystają z pola „Zdjęcie w użyciu” (dopowiedzenie projektanta, do weta) | użytkownik |
| 2026-12-17 | Spec zaakceptowana ze zmianą pól zdjęć, razem z P1–P6 | użytkownik |
| 2026-12-17 | Domyślne 1–11: strona „Ustawienia › Zasady AI”, obszary i pola jak w kodzie, historia wersji z porównaniem i „Przywróć”, `rulesVersion` w `aiProposals` i `aiUsage`, start z treści z kodu bez migracji (`_DEFAULT_RULES`), reguły stałe do odczytu, „Kopiuj dla agenta”, 6000 znaków na pole, konflikt przy dwóch zapisach, działanie od następnego wywołania bez pamięci podręcznej i bez powrotu do kodu przy błędzie odczytu, stara droga do wdrożenia F12 | użytkownik |
| 2026-12-17 | P1. Wersja liczona na obszar, nie na pole. Zapis obszaru zapisuje wszystkie jego pola | projektant, do weta |
| 2026-12-17 | P2. Historia w podkolekcji `aiRules/{area}/versions`, bez TTL | projektant, do weta |
| 2026-12-17 | P3. Opcjonalne „Co zmieniono?” do 200 znaków | projektant, do weta |
| 2026-12-17 | P4. Puste pole dozwolone | projektant, do weta |
| 2026-12-17 | P5. F10 startuje po F12 w `main` i od razu używa obszaru `replies`. F5 nie zmienia planu | projektant, do weta |
| 2026-12-17 | P6. `version` zadań F2–F5 podbita raz przy przejściu na F12 | projektant, do weta |
| 2026-12-17 | Makieta: jeden wariant | użytkownik |
| 2026-12-17 | P7. Makieta A: obszary w kolumnie po lewej z numerem wersji, pola jedno pod drugim, stały pasek zapisu na dole strony, historia w panelu bocznym (Sheet), komunikat po zapisie jako powiadomienie (sonner) | projektant, do weta |
| 2026-12-17 | P8. Konflikt ma przyciski „Kopiuj moje zmiany” i „Otwórz ponownie”. Nowe pole z kodu ma też informację nad polami, bo pole może być daleko w dół strony | projektant, do weta |
| 2026-12-17 | Plan wdrożenia zaakceptowany. Zmiana: stronę (U1) pisze Grok 4.7 zamiast Sonnet 5.5 | użytkownik |
| 2026-12-17 | Makieta A zaakceptowana z P7 i P8. Zmiana: przy za długim polu czerwona ramka tylko na karcie, nie na polu tekstowym | użytkownik |
| 2026-12-17 | Wdrożenie: zadanie `F4.questions` (doszło po makiecie) dostaje pole „Pytania do sprzedawcy” (`questions`) w obszarze Opisy, wartość początkowa `QUESTIONS_RULES` | użytkownik |
| 2026-12-17 | Wdrożenie: zdjęcia dwa pola jak w planie. Miniaturka = wspólne linie `PHOTOS_RULES` + linia o miniaturce. Zdjęcie w użyciu = wspólne linie + linia o zdjęciu w użyciu + „Propozycje scen:” + `SCENES_RULES`. Wiadomości zadań F5 z wartościami początkowymi zmieniają się (wyjątek od K1 i zasady „różnica zero linii”), F5 nie wysłało nic do prawdziwego modelu | użytkownik |
| 2026-12-19 | Merge of `main` into F12: the prompt changes of 2026-12-18 are now the initial values of the fields. F2–F4 messages are the same as in `main`, F5 differ only by the two fields. Task versions raised once more, above those in production (F2 3, F3 4, F4 texts 7, `F4.questions` 3, F5 3) | coordinator |
| 2026-12-19 | Two fixed rules changed. `SCENES_FIXED`: a scene gives only the place, pose and season, because the field „Zdjęcie w użyciu” also carries hints for the photo itself (`F5.scenes` v4). `TITLES_FIXED`: no „jak przykłady”, because the examples can be removed in the panel (`F3.titles` v5) | user |
