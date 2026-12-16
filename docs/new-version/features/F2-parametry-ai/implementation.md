# F2. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-15: spec zaakceptowana, kodu brak. F2 wdraża się w etapie 3 ([wdrozenie.md](../../wdrozenie.md) §5, pozycja 3C), z gałęzi `feature/F1-wystawianie` i do niej wraca. Ścieżki w `src/modules/drafts` i `src/modules/ai` powstają w F1 K2 i F0. Nazwy wzięto z ich `implementation.md` i z gałęzi `feature/F0-fundament-ai` (`26d063c1`), więc przed startem sprawdź je w kodzie.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie, dane i teksty: [spec.md](spec.md),
2. teksty i zachowanie paska: [spec F0](../F0-fundament-ai/spec.md) §4 i gotowy `AiProposalBar`,
3. wygląd: ekran „Parametry” w [makiecie D F1](../F1-wystawianie/mockup/wystawianie-d.html#parametry), poza różnicami ze spec §4. Osobnej makiety F2 nie ma i nie trzeba jej robić (decyzja użytkownika),
4. struktura kodu: `docs/architecture.md`, `docs/testing.md`, potem kod na gałęzi,
5. podział pracy: ten plik.

Kod makiety to wzór wyglądu, nie kodu. Warianty A, B i C z F1 są odrzucone.

## 1. Warunki startu

Niespełniony warunek 1–4 = stop i informacja dla użytkownika. Warunek 5 zatrzymuje tylko pomiar trafności w V1.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Fala 1 z F1 K2 jest scalona na `feature/F1-wystawianie`, etap Parametry działa bez AI | `src/modules/drafts/components/stages/ParametersStage.tsx` bez „not implemented”, stan w `progress-k2.md` |
| 2 | F0 jest w `main` i na tej gałęzi | `src/modules/ai/components/AiProposalBar.tsx`, `src/server/ai/service.ts` |
| 3 | Podgląd zdjęcia z F1 ma dłuższy bok 1024 px | spec F1 §9 i kod tworzący `thumbPath` w `src/modules/drafts/client` |
| 4 | `npm run check` przechodzi na czystej gałęzi bazowej | uruchomić |
| 5 | Klucz dev w `.env.dev` ma dostęp do `openai/gpt-6-luna` | fala 0, jedno wywołanie. Odmowa 403 znaczy darmowe kredyty (F0 D15) |

## 2. Pytania na start

Jedno, zadaj je od razu:

| # | Pytanie | Rekomendacja |
|---|---|---|
| Q1 | Na zdjęciach których 5 modeli zmierzyć trafność? Zdjęcia trafią do dostawcy modelu przez AI Gateway. Użytkownik wskazuje folder i podaje prawdziwe wartości parametrów | 5 różnych butów: sneakersy, botki, sandały, dziecięce, ocieplane. Bez tego wiadomo tylko, że funkcja działa, a nie czy trafia |

Bez odpowiedzi praca idzie dalej, a pomiar czeka. **Żadnych prawdziwych zdjęć butów nie wysyłaj poza tym folderem.**

## 3. Warianty zrównoleglenia

| | A. Jeden implementer (rekomendowany) | B. Serwer i ekran osobno | C. Kontrakt, serwer, ekran i testy osobno |
|---|---|---|---|
| Podział | jeden agent: reguły, serwer, ekran | dwóch agentów po krótkiej fali kontraktu | czterech agentów |
| Konflikty | brak | małe, ale odczyt wersji (spec §5) jest potrzebny obu stronom | duże w `parametersProposal.ts` |
| Czas | średni | podobny: dochodzi kontrakt i scalanie | dłuższy |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego A:** sednem jest jedna czysta funkcja, z której korzysta i serwer, i ekran. Reszta to jedno zadanie F0, dwie akcje i jeden etap karty. Podział nie skróciłby pracy. To ocena, nie pomiar.

## 4. Przebieg

```
Fala 0   sprawdzenia i kontrakt       koordynator
Fala 1   P1 reguły → serwer → ekran   1 agent
Fala 2   R1 review                    1 recenzent, poprawki: P1
         V1 sprawdzenie i trafność    1 agent
Fala 3   scalenie do feature/F1-wystawianie   koordynator F1 K2
         odbiór razem z całym wystawianiem    użytkownik
```

| Rola | Model |
|---|---|
| Koordynator, R1, V1 | Opus 5.5 |
| P1 | Sonnet 5.5 |

Wyjątków dla Opusa nie ma: błąd w F2 nie powoduje podwójnej opłaty ani utraty danych. Pieniędzy pilnuje F0, a do wersji roboczej zapisuje tylko człowiek.

**Gałęzie.** Główna `feature/F2-parametry-ai` od `feature/F1-wystawianie` po fali 1 K2. Agent P1 na `feature/F2-parametry-ai-p1`, w osobnym worktree. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<od orkiestratora>`. W nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady. Pełne `npm run check` uruchamia koordynator.
- **Dev-stack:** w etapie 3 oba miejsca zajmują zwykle wystawianie i F6 ([wdrozenie.md](../../wdrozenie.md) §5). Potrzebny jest tylko w V1. Gdy `docker ps` pokazuje dwa, nie uruchamiaj trzeciego: V1 robi się wtedy po scaleniu, na stacku koordynatora K2, za jego zgodą.
- **Płatne wywołania** tylko kluczem dev, razem najwyżej 1 USD: fala 0 i V1. Testy int i unit korzystają z udawanego Gateway z F0.

## 5. Zakres i własność plików

### Fala 0: koordynator

Wynik trafia do `tech-notes.md` w tym katalogu.

1. **Model.** Jedno wywołanie `openai/gpt-6-luna` ze schematem ze spec §5 (25 pól, razem 900 wartości) i rysunkiem zamiast zdjęcia buta. Sprawdź: czy dostawca przyjmuje schemat, czy 6000 tokenów wystarcza razem z rozumowaniem, czas, koszt. To samo dla zapasowego `anthropic/claude-haiku-5.5`.
2. **Parametry Allegro.** Na stacku albo w logu formularza z K2 zapisz dla 2–3 kategorii obuwia: liczbę parametrów, długości list, nazwy z „materiał” i „wkładk”, obecność `requiredIf`, `displayedIf` i `range`. Tylko odczyt. Jeśli żaden stack nie działa, robi to V1.
3. **Zapis etapu z K2.** Sprawdź, czy da się poczekać na zakończenie `save`. Jeśli nie, poproś koordynatora K2 o taką możliwość. Sam tego pliku nie zmieniasz.
4. Kontrakty z §6 jako otypowane, puste funkcje.

Gdy schemat okaże się dla modelu za duży, zmniejsz sumę wartości w jednym miejscu (stała) i zapisz powód. Inne rozwiązanie to pytanie do użytkownika (§9).

### Fala 1: P1

| Krok | Pliki | Kryteria (spec §8) |
|---|---|---|
| 1. Reguły | `src/modules/drafts/parametersProposal.ts` i test unit z tabelą przypadków ze spec §5 i §7 | K2–K8, K16 |
| 2. Serwer | `src/modules/drafts/server/parametersAi.ts`, eksport w `drafts/server/service.ts`, akcje w `drafts/actions.ts`, wpisy w `src/server/ai/models.ts` i `src/modules/ai/server/tasks.ts`, `tests/fixtures/ai/*`, `prompts.lock.json`, test int | K9, K11, K14, K15 |
| 3. Ekran | `src/modules/drafts/components/stages/ParametersStage.tsx`, `stages/parameters/*` | K1, K10, K12, K13, K17, K18 |

**Zasady dla P1:**
- Prompt ma `PARAMETERS_RULES` i `PARAMETERS_FIXED` według [F12](../F12-instrukcje-ai/spec.md) §3. Materiały jako pytanie, wartości z list i `VALUE` tylko dla cech widocznych są w `_FIXED`. Przykłady w `tests/fixtures/ai/examples/F2.parameters.json` dopiero, gdy `ai-try` jest na gałęzi bazowej. F2 na skrypt nie czeka.

- Wejście dla modelu buduje serwer ze świeżo odczytanej wersji roboczej. Z przeglądarki przychodzą tylko `draftId`, `fix` i numer wersji.
- Przeglądarka przed generowaniem i przed akceptacją czeka na zakończenie autozapisu. Inaczej serwer zobaczy stary stan.
- Wszystkie reguły ze spec §5 są w jednej czystej funkcji. Komponent i serwer nie mają własnych wersji tych reguł.
- Komponent z hookiem dostaje `key` z identyfikatorem kategorii, żeby zmiana kategorii zaczynała od czystego stanu, a potem woła `refresh()`.
- Przyjęcie zapisuje przez `save` z propsów etapu, nie własną akcją.
- Pola wyboru i lista z wyszukiwaniem są już w `catalog/components` i w etapie z K2. Użyj ich.
- Nowych zależności nie ma.

### Czego F2 nie zmienia

Szyna karty, schemat wersji roboczej, `stages.ts` (braki), inne etapy, silnik F0 poza jednym wpisem modelu, moduł `offers`. Potrzebną zmianę zgłoś koordynatorowi K2 albo F0.

**Pliki wspólne z F3 i innymi:** `src/server/ai/models.ts`, `src/modules/ai/server/tasks.ts`, `drafts/actions.ts`, `drafts/server/service.ts`, `prompts.lock.json`. Tylko dopisanie własnych linii. Konflikt rozwiązuje gałąź scalana jako druga.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `spec.md`, ten plik, `tech-notes.md`, spec F0 §4 i §7, spec F1 §2 „Parametry” i §9, funkcję `stageParams` z `../F1-wystawianie/mockup/wystawianie-d.js`), kryteria, polecenia z §4, zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy może doprecyzować fala 0, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `selectAiFields(parameters, draft)` | pola dla AI według spec §7, z `askOnly` |
| `selectAiPhotos(draft, photos)` | ścieżki podglądów: 4 z pierwszego koloru i po 2 z następnych, bez zdjęć AI |
| `parametersOutput(input)` | schemat Zod ze spec §5 |
| `readParametersProposal({ output, parameters, draft })` | `{ proposals: { name, value }[], features: string[], questions: { name, required, text, candidates }[] }` według tabeli „Jak czytać wersję”, razem z marką i wymaganymi polami, których AI nie dostała |
| `parametersSubjectKey(draftId, categoryId)` | `draft_{draftId}_params_{categoryId}` |
| `parametersTask` | `F2.parameters`, według spec §7 |
| `generateParameters(actor, { draftId, fix? })` | `authorize` → wersja robocza i blokada osoby → odmowy z K15 → parametry z Allegro → `requestProposal`. Zwraca jego wynik |
| `acceptParametersProposal(actor, { draftId, n })` | czyta wersję roboczą i wersję propozycji. Gdy nic nie czeka, ustala `edited` i woła `markProposalAccepted`. Inaczej nic nie robi. Powtarzalne |

**Testy** (mało, `docs/testing.md`):
- unit: jedna tabela dla `readParametersProposal`, jedna dla wyboru pól i zdjęć, wzór promptu z F0,
- int: od `generateParameters` przez podpisaną wiadomość do wersji propozycji, z niezmienionym `productDrafts` (K9), odmowa bez blokady (K14), akceptacja z `edited` (K11). Na udawanym Gateway i Allegro z `tests/drivers/fakeServices.ts`.

Bez testów komponentów.

## 7. Scalenie, review, odbiór

**R1 sprawdza:** podział promptu na `_RULES` i `_FIXED` (F12 §3), czy jakakolwiek ścieżka zapisuje wynik AI bez kliknięcia, materiał jako propozycję, wartość spoza listy, pole wymagane, które zniknęło z ekranu, wypełnienie pola w trakcie generowania, zmianę kategorii w trakcie generowania, dwie osoby i dwa okna, żądanie wprost na serwer, schemat z polem opcjonalnym albo `null`, dane bez `untrusted`, treść promptu w logach, zgodność z makietą D i spec §4, klawiaturę.

**V1 w aplikacji**, 1280 i 1440 px, oba motywy:
- każdy stan ze spec §4. Limity przez wpisane liczniki w Redis stacka, błąd przez zły `AI_GATEWAY_BASE_URL`,
- pełna ścieżka: kategoria, generowanie, praca w innym etapie, powrót, odpowiedzi, przyjęcie, „Gotowe”,
- zmiana kategorii i powrót, odświeżenie w połowie pracy, druga osoba na tym samym modelu,
- wykonanie etapu bez AI.

**Trafność** (po odpowiedzi na Q1): 5 modeli, po jednym generowaniu. Tabela: parametr, propozycja albo pytanie, prawdziwa wartość, trafione. Pod nią: ile propozycji było błędnych, ile pytań miało właściwą odpowiedź wśród podpowiedzi, koszt z `aiUsage`. Progu nie ma: czy wystarczy, decyduje użytkownik. Gdy nie, zmiana modelu to wpis w `models.ts` i ponowny pomiar.

**Scalenie** do `feature/F1-wystawianie` robi koordynator K2, po zielonym `npm run check` i zamkniętym review. Do `main` trafia całe wystawianie razem, po jednym odbiorze użytkownika.

**Przekazanie** w jednej wiadomości: gałąź i SHA, co przeklikać, tabela kryteriów K1–K18 (spełnione, niespełnione, niesprawdzone i dlaczego), tabela trafności, koszt, odstępstwa, drobne decyzje, ryzyka.

W commicie scalenia: status spec „wdrożona na gałęzi wystawiania”, w `docs/NOTES.md` tylko to, czego nie widać w kodzie, np. prawdziwe długości list Allegro.

## 8. Uruchomienie (robi użytkownik)

Nic ponad listę F0 ([implementation.md](../F0-fundament-ai/implementation.md) §8): klucz prod z budżetem i płatne kredyty. Bez kredytów wybrany model może odmawiać.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne i projekt `kama-obuwie-prod`, push, PR, wdrożenie, scalenie do `main`, operacje masowe na wspólnej bazie i sandboxie, tworzenie ofert, wysyłanie zdjęć spoza folderu z Q1, płatne wywołania ponad 1 USD, nowe zależności, nowe pola w danych, `any`, `skip`, rozszerzanie zakresu.

**Nie należą do F2:** propozycja kategorii, pole na opis od dostawcy, podobne modele jako kontekst, obsługa `requiredIf` w formularzu, tytuły i opisy.

**Koordynator pyta użytkownika, gdy:** Luna i model zapasowy odrzucają schemat albo są niedostępne na kluczu dev, koszt kliknięcia przekracza 0,02 USD, w kategoriach obuwia jest `requiredIf`, spec i makieta D są sprzeczne poza różnicami ze spec §4, kryterium nie da się spełnić. Pytania zbiera i zadaje razem. Decyzje trafiają do spec §10.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej F2: odpowiedź na Q1, stan fal, gałąź, ostatni commit, wydany koszt AI, otwarte pytania. Aktualizuje go po każdej fali. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu, `tech-notes.md` zostaje.

## 11. Prompt

```text
Wdróż funkcję F2: parametry z AI w etapie „Parametry” nowego wystawiania.

Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1). Pracujesz z gałęzi
feature/F1-wystawianie i do niej wracasz. Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3 oraz implementation.md i spec.md
w docs/new-version/features/F2-parametry-ai/. Osobnej makiety nie ma: wzorem jest ekran
„Parametry” z makiety D F1, a różnice opisuje spec §4.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli warunek 1–4 nie jest spełniony,
zatrzymaj się i napisz, czego brakuje. Zadaj od razu pytanie Q1 z §2 i pracuj dalej.

Potem pracuj dokładnie według implementation.md, wariant A: fala 0, jeden implementer (P1),
review (R1), sprawdzenie w aplikacji i pomiar trafności (V1).

Zgadzam się na:
- subagentów w osobnych worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F2-parametry-ai*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro,
  tylko gdy na maszynie działa najwyżej jeden inny,
- odczyt list parametrów Allegro w działającej aplikacji,
- płatne wywołania AI Gateway kluczem dev, razem najwyżej 1 USD,
- wysłanie do modelu zdjęć z folderu, który podam w odpowiedzi na Q1, i żadnych innych.

Nie zgadzam się na push, PR, wdrożenie, scalenie do main ani operacje masowe na wspólnej
bazie i sandboxie.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Przekazanie” w §7.
```
