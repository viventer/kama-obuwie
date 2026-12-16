# F3. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-15: spec zaakceptowana, kodu brak. F3 wdraża się w etapie 3 ([wdrozenie.md](../../wdrozenie.md) §5, pozycja 3D), z gałęzi `feature/F1-wystawianie` i do niej wraca, równolegle z F2. Ścieżki w `src/modules/drafts` powstają w F1 K2, a w `src/modules/ai` i `src/server/ai` w F0. Nazwy wzięto z ich `implementation.md` i z gałęzi `feature/F0-fundament-ai` (`9c6f2988`), więc przed startem sprawdź je w kodzie.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie, dane i teksty: [spec.md](spec.md),
2. teksty i zachowanie paska: [spec F0](../F0-fundament-ai/spec.md) §4 i gotowy `AiProposalBar`,
3. wygląd: ekran „Tytuł” w [makiecie D F1](../F1-wystawianie/mockup/wystawianie-d.html), poza różnicami ze spec §4. Osobnej makiety F3 nie ma i nie trzeba jej robić,
4. styl tytułów: [wzory-tytulow.md](wzory-tytulow.md), a nie przykłady z makiety,
5. struktura kodu: `docs/architecture.md` (sekcja „AI (F0)” ma listę kroków dla funkcji), `docs/testing.md`, potem kod na gałęzi,
6. podział pracy: ten plik.

Kod makiety to wzór wyglądu, nie kodu. Warianty A, B i C z F1 są odrzucone.

## 1. Warunki startu

Niespełniony warunek 1–4 = stop i informacja dla użytkownika. Warunek 5 zatrzymuje tylko porównanie modeli.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Fala 1 z F1 K2 jest scalona na `feature/F1-wystawianie`, etap Tytuł działa bez AI | `src/modules/drafts/components/stages/TitlesStage.tsx` ma pola kolorów, kopiowanie i Merchant Center. Stan w `progress-k2.md` |
| 2 | F0 jest w `main` i na tej gałęzi | `src/modules/ai/components/AiProposalBar.tsx`, `src/server/ai/service.ts`, `findSimilarProducts` w `src/modules/offers/server/queries.ts` |
| 3 | Strona karty podaje etapom stan propozycji z `getProposals` albo koordynator K2 zgodził się to dodać | strona `src/app/admin-panel/drafts/[id]` i propsy etapu |
| 4 | `npm run check` przechodzi na czystej gałęzi bazowej | uruchomić |
| 5 | Klucz dev w `.env.dev` ma dostęp do `openai/gpt-6-luna` i `openai/gpt-6.2-sol` | fala 0, po jednym wywołaniu. Odmowa 403 znaczy darmowe kredyty (F0 D15) |

## 2. Pytania na start

Jedno, zadaj je od razu:

| # | Pytanie | Rekomendacja |
|---|---|---|
| Q1 | Na których 5 butach porównać Lunę i Sol? Potrzebne są po 2 zdjęcia i prawdziwe parametry. Zdjęcia trafią do dostawców modeli przez AI Gateway | ten sam folder i te same parametry co w F2 (jego Q1), jeśli już istnieją. Wśród nich jeden but w kolorze popularnym i jeden w rzadkim |

Bez odpowiedzi praca idzie dalej, a porównanie czeka. **Zgoda na folder dana w wątku F2 nie obejmuje F3: zapytaj. Żadnych prawdziwych zdjęć butów nie wysyłaj poza wskazanym folderem.**

## 3. Warianty zrównoleglenia

| | A. Jeden implementer (rekomendowany) | B. Serwer i ekran osobno | C. Reguły, serwer, ekran i prompt osobno |
|---|---|---|---|
| Podział | jeden agent: reguły, serwer, ekran | dwóch agentów po krótkiej fali kontraktu | czterech agentów |
| Konflikty | brak | małe, ale krótki kontrakt i scalanie zajmą tyle, co zysk | duże w `titlesProposal.ts` |
| Czas | średni | podobny: dochodzi kontrakt i scalanie | dłuższy |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego A:** F3 jest mniejsze od F2. Sednem jest jedna czysta funkcja, która odsiewa wynik modelu. Równoległość daje samo F2 w osobnym wątku. To ocena, nie pomiar.

## 4. Przebieg

```
Fala 0   sprawdzenia, próba polecenia, kontrakt    koordynator
Fala 1   P1 reguły → serwer → ekran                1 agent
Fala 2   R1 review                                 1 recenzent, poprawki: P1
         V1 sprawdzenie i porównanie modeli        1 agent
Fala 3   scalenie do feature/F1-wystawianie        koordynator F1 K2
         odbiór razem z całym wystawianiem         użytkownik
```

| Rola | Model |
|---|---|
| Koordynator, R1, V1 | Opus 5.5 |
| P1 | Sonnet 5.5 |

Wyjątków dla Opusa nie ma: błąd w F3 nie powoduje podwójnej opłaty ani utraty danych. Pieniędzy pilnuje F0, a do wersji roboczej zapisuje tylko człowiek.

**Gałęzie.** Główna `feature/F3-tytuly-ai` od `feature/F1-wystawianie` po fali 1 K2. Agent P1 na `feature/F3-tytuly-ai-p1`, w osobnym worktree. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<od orkiestratora, inny niż F2>`. W nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady. Pełne `npm run check` uruchamia koordynator.
- **Dev-stack** potrzebny jest tylko w V1. Gdy `docker ps` pokazuje dwa, nie uruchamiaj trzeciego: V1 robi się wtedy po scaleniu, na stacku koordynatora K2, za jego zgodą.
- **Płatne wywołania** tylko kluczem dev, razem najwyżej 1 USD: fala 0 i V1. Testy int i unit korzystają z udawanego Gateway z F0.

## 5. Zakres i własność plików

### Fala 0: koordynator

Wynik trafia do `tech-notes.md` w tym katalogu.

1. **Próba polecenia.** Koordynator buduje najpierw `scripts/ai-try.ts` i wpis `ai-try` w `package.json` ([F12](../F12-instrukcje-ai/spec.md) §5) i robi próbę nim. Trzy wymyślone buty zapisuje w `tests/fixtures/ai/examples/F3.titles.json`. Szkic promptu, dane 3 wymyślonych butów, podobne tytuły z `wzory-tytulow.md`, bez zdjęć butów. Po 3 wywołania na Lunie i na Sol. Zapisz: ile z 5 tytułów mieści się w 60–69 znakach i przechodzi reguły ze spec §5, obce znaki, czas, koszt, czy 4000 tokenów wystarcza razem z rozumowaniem.
2. Gdy na Lunie zostają zwykle mniej niż 3 dobre tytuły, popraw polecenie, a potem zwiększ liczbę zamawianych tytułów (najwyżej do 8). Przedziału 60–69 nie zmieniaj sam, to decyzja użytkownika.
3. **Zapis etapu z K2.** Sprawdź, czy da się poczekać na zakończenie `save` i skąd etap bierze stan propozycji. Brak zgłoś koordynatorowi K2 razem z koordynatorem F2, jeśli działa. Sam tych plików nie zmieniasz.
4. Kontrakty z §6 jako otypowane, puste funkcje.

### Fala 1: P1

| Krok | Pliki | Kryteria (spec §8) |
|---|---|---|
| 1. Reguły | `src/modules/drafts/titlesProposal.ts` i test unit z tabelą przypadków ze spec §5 | K1–K4, K6, K7, K16 |
| 2. Serwer | `src/modules/drafts/server/titlesAi.ts`, test int, `tests/fixtures/ai/F3.titles.v1.txt`, dopiski w plikach wspólnych (niżej) | K5, K8, K10, K13, K14 |
| 3. Ekran | `src/modules/drafts/components/stages/TitlesStage.tsx`, `stages/titles/*` | K9, K11, K12, K15, K17 |

**Zasady dla P1:**
- Prompt ma `TITLES_RULES` i `TITLES_FIXED` według F12 §3. W `_RULES` wzór tytułu, inne nazwy buta i 10 przykładów. W `_FIXED` długość, zakazy ze spec §5, cechy tylko z danych, marka, kolor i reguły tytułu wzorcowego.

- Wejście dla modelu buduje serwer ze świeżo odczytanej wersji roboczej. Z przeglądarki przychodzą tylko `draftId`, `colorId`, `fix` i numer wersji.
- Przeglądarka przed generowaniem i przed akceptacją czeka na zakończenie autozapisu. Gdy zapis się nie uda, nie woła akceptacji.
- Wszystkie reguły ze spec §5 są w jednej czystej funkcji, wołanej tylko z transformacji schematu wyniku. Limit z F1 (najdłuższy rozmiar, 72) weź z `drafts/stages.ts`, nie licz go drugi raz.
- Wybór zapisuje przez `save` z propsów etapu, tą samą drogą co ręczna zmiana tytułu, żeby Merchant Center podążał za nim bez osobnego kodu.
- Każdy kolor to osobny komponent z `useAiProposal` i `key` z kluczem propozycji.
- Treść paska rysuje propozycje także po akceptacji.
- Nowych zależności nie ma.

### Podział plików z F2 i K2

| Pliki | Właściciel |
|---|---|
| `drafts/titlesProposal.ts`, `drafts/server/titlesAi.ts`, `stages/TitlesStage.tsx`, `stages/titles/*`, `tests/**` z nazwą `titles`, `tests/fixtures/ai/F3.*` | **F3** |
| `drafts/parametersProposal.ts`, `drafts/server/parametersAi.ts`, `stages/ParametersStage.tsx`, `stages/parameters/*`, `tests/fixtures/ai/F2.*` | F2, zakazane dla F3 |
| szyna i strona karty, schemat wersji roboczej, `stages.ts`, hook autozapisu, inne etapy | F1 K2, zakazane dla F3 |
| silnik F0 (`src/server/ai`, `src/modules/ai`) poza wpisami niżej, moduł `offers` | zakazane dla F3 |

**Miejsca rejestracji.** Pięć plików musi dostać wpis i od F2, i od F3, bo tak działa F0 i `docs/architecture.md`. Nikt nie jest ich właścicielem: każdy dopisuje tylko swoje linie, niczego nie przestawia ani nie formatuje cudzych.

| Plik | Dopisek F3 |
|---|---|
| `src/server/ai/models.ts` | wpis `titles` |
| `src/modules/ai/server/tasks.ts` | import i `titlesTask` na liście |
| `src/modules/drafts/server/service.ts` | eksport z `titlesAi.ts` |
| `src/modules/drafts/actions.ts` | dwie akcje |
| `tests/fixtures/ai/prompts.lock.json` | wpis `F3.titles`, tylko przez `UPDATE_PROMPTS=1` |
| `scripts/ai-try.ts`, wpis `ai-try` w `package.json`, `tests/fixtures/ai/examples/F3.*` | F3, nowe (F12 §5). Razem z nimi `docs/architecture.md` („Jak funkcja podłącza swoje pole”, krok 2: `_RULES`, `_FIXED`, `ai-try`) i jedno zdanie w `docs/testing.md`: `ai-try` nie jest testem i nie należy do `npm run check` |

Konflikt rozwiązuje gałąź scalana jako druga: zostają wpisy obu funkcji. Konfliktu w `prompts.lock.json` nie łącz ręcznie: weź wersję z gałęzi bazowej i uruchom swój test promptu z `UPDATE_PROMPTS=1`.

F3 nie importuje niczego z plików F2, nawet gdy potrzebuje podobnej funkcji (np. wyboru zdjęć). Wspólną część może wydzielić później koordynator K2.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres, pliki dozwolone i zakazane z tabel wyżej, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `spec.md`, `wzory-tytulow.md`, ten plik, `tech-notes.md`, spec F0 §4 i §7, spec F1 §2 „Tytuły”, „Długość tytułu”, „Tytuł Merchant Center” i §9, funkcję `stageTitles` z `../F1-wystawianie/mockup/wystawianie-d.js`), kryteria, polecenia z §4, zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy może doprecyzować fala 0, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `titleSubjectKey(draftId, colorId)` | `draft_{draftId}_title_{colorId}`. Z tej funkcji korzysta też strona karty, gdy czyta stan propozycji |
| `usableTitles(titles, input)` | dobre tytuły w kolejności modelu według tabeli ze spec §5 |
| `titlesOutput(input)` | schemat wyniku z transformacją, spec §5. Ekran czyta wersję zwykłym schematem `{ titles: string[] }` |
| `titleLengths(draft, { isFix })` | `maxLength`: mniejsza z liczb 69 i limitu F1. `minLength`: 60, a przy poprawce 12 |
| `isPopularColor(color)` | sześć kolorów ze spec §10 P1, stała w kodzie |
| `selectTitlePhotos(color, photos)` | 2 pierwsze ścieżki podglądów, bez zdjęć AI |
| `titlesTask` | `F3.titles`, według spec §7. `check` zwraca powód, gdy lista po transformacji jest pusta |
| `generateTitles(actor, { draftId, colorId, fix? })` | `authorize` → wersja robocza i blokada osoby → odmowa z K13, odmowa w trybie poprawki → podobne tytuły i tytuł wzorcowy → `requestProposal`. Zwraca jego wynik |
| `acceptTitle(actor, { draftId, colorId, n })` | ta sama blokada, czyta zapisany tytuł i wersję, ustala `edited`, woła `markProposalAccepted`. Nie zapisuje tytułu. Powtarzalne |

**Odsiewanie jest w transformacji schematu wyniku**, a nie w `check` ani na ekranie (spec §2 i §5). `check` sprawdza tylko, czy coś zostało. Dzięki temu ekran i poprawka widzą tę samą listę i nie potrzebują danych, których przeglądarka nie zna.

**Testy** (mało, `docs/testing.md`):
- unit: jedna tabela dla `usableTitles` (w niej każdy wiersz tabeli ze spec §5), wzór promptu z F0,
- int: od `generateTitles` przez podpisaną wiadomość do wersji propozycji, z niezmienionym `productDrafts` (K8) i tytułem innego koloru na wejściu (K5), odmowa bez blokady (K14), akceptacja z `edited` (K10). Na udawanym Gateway z `tests/drivers/fakeServices.ts`.

Bez testów komponentów.

## 7. Scalenie, review, odbiór

**R1 sprawdza:** podział promptu na `_RULES` i `_FIXED` (F12 §3), `ai-try` działające tylko na kluczu dev, czy jakakolwiek ścieżka zapisuje wynik AI bez kliknięcia, tytuł z cechą bez pokrycia, hasłem reklamowym, obcym znakiem albo ponad 69 znaków, propozycję wstawioną do innego koloru, dwa kolory generowane naraz, kopiowanie pierwszego tytułu w trakcie generowania, „Cofnij” po kolejnym wyborze i po ręcznym tytule Merchant Center, nieudany zapis przed akceptacją, dwie osoby i dwa okna, żądanie wprost na serwer, dane bez `untrusted`, kod producenta w wejściu, treść promptu w logach, pliki spoza tabeli własności z §5, zgodność ze spec §4, klawiaturę.

**V1 w aplikacji**, 1280 i 1440 px, oba motywy:
- każdy stan ze spec §4. Limity przez wpisane liczniki w Redis stacka, błąd przez zły `AI_GATEWAY_BASE_URL`,
- model z trzema kolorami: generowanie dla pierwszego, wybór, generowanie dla drugiego (popularny) i trzeciego (rzadki), „krócej”, powrót do poprzedniej wersji, „Cofnij”, „Gotowe”,
- długie nazwy rozmiarów („36-37”), model bez kategorii, z niegotowymi parametrami, nowy kolor wystawionego modelu,
- odświeżenie w trakcie generowania, druga osoba na tym samym modelu,
- wykonanie etapu bez AI.

**Porównanie modeli** (po odpowiedzi na Q1). Przez `ai-try` z `--model` i `--photos`. Ten sam prompt i dane, 5 butów, każdy raz na Lunie i raz na Sol. Baza dev nie ma naszych tytułów, więc jako podobne tytuły idzie 5 pasujących z `wzory-tytulow.md`, te same dla obu modeli. Wynik w jednej tabeli: but, propozycje A, propozycje B, bez nazw modeli. Przypisanie A i B jest losowe dla każdego buta i zapisane w `tech-notes.md`. Użytkownik wybiera przy każdym bucie A, B albo „bez różnicy”. Dopiero potem koordynator podaje: który model wygrał ile razy, ile z 5 tytułów przeszło reguły, czas i koszt z dziennika. Rekomendacja: Sol tylko przy wyraźnej przewadze (co najmniej 4 z 5), bo jest ok. 20 razy droższy. Decyduje użytkownik. Zmiana modelu to wpis `titles` w `models.ts`.

**Scalenie** do `feature/F1-wystawianie` robi koordynator K2, po zielonym `npm run check` i zamkniętym review. Kolejność F2 i F3 jest dowolna. Druga gałąź najpierw scala bazową do siebie i rozwiązuje konflikty w miejscach rejestracji (§5). Do `main` trafia całe wystawianie razem, po jednym odbiorze użytkownika.

**Przekazanie** w jednej wiadomości: gałąź i SHA, co przeklikać, tabela kryteriów K1–K17 (spełnione, niespełnione, niesprawdzone i dlaczego), tabela porównania z miejscem na wybór, koszt, odstępstwa, drobne decyzje, ryzyka.

W commicie scalenia: status spec „wdrożona na gałęzi wystawiania”, w `docs/NOTES.md` tylko to, czego nie widać w kodzie, np. ile tytułów z pięciu zwykle przechodzi reguły.

## 8. Uruchomienie (robi użytkownik)

Nic ponad listę F0 ([implementation.md](../F0-fundament-ai/implementation.md) §8): klucz prod z budżetem i płatne kredyty. Bez kredytów wybrany model może odmawiać.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne i projekt `kama-obuwie-prod` (zgoda na odczyt tytułów była jednorazowa i już wykorzystana), push, PR, wdrożenie, scalenie do `main`, operacje masowe na wspólnej bazie i sandboxie, tworzenie ofert, wysyłanie zdjęć spoza folderu z Q1, płatne wywołania ponad 1 USD, nowe zależności, nowe pola w danych, `any`, `skip`, zmiany w plikach F2 i K2, rozszerzanie zakresu.

**Nie należą do F3:** lista słów kluczowych, dane o wyszukiwaniach na Allegro, osobne tytuły Merchant Center, jeden przycisk dla wszystkich kolorów, zmiana tytułów już wystawionych ofert, zmiana `findSimilarProducts`, opisy.

**Koordynator pyta użytkownika, gdy:** żaden z modeli nie mieści się zwykle w 60–69 znakach, Luna i Haiku są niedostępne na kluczu dev, koszt kliknięcia na Lunie przekracza 0,01 USD, reguły ze spec §5 często odrzucają dobre tytuły, spec i makieta D są sprzeczne poza różnicami ze spec §4, kryterium nie da się spełnić. Pytania zbiera i zadaje razem. Decyzje trafiają do spec §10.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej F3: odpowiedź na Q1, stan fal, gałąź, ostatni commit, wydany koszt AI, otwarte pytania. Aktualizuje go po każdej fali. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu, `tech-notes.md` zostaje.

## 11. Prompt

```text
Wdróż funkcję F3: tytuły z AI w etapie „Tytuł” nowego wystawiania.

Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1). Pracujesz z gałęzi
feature/F1-wystawianie i do niej wracasz. Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3 oraz implementation.md, spec.md
i wzory-tytulow.md w docs/new-version/features/F3-tytuly-ai/. Osobnej makiety nie ma: wzorem jest
ekran „Tytuł” z makiety D F1, a różnice opisuje spec §4.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli warunek 1–4 nie jest spełniony,
zatrzymaj się i napisz, czego brakuje. Zadaj od razu pytanie Q1 z §2 i pracuj dalej.

Potem pracuj dokładnie według implementation.md, wariant A: fala 0, jeden implementer (P1),
review (R1), sprawdzenie w aplikacji i porównanie Luny z Sol w ciemno (V1).
Równolegle może pracować F2: trzymaj się podziału plików z §5.

Zgadzam się na:
- subagentów w osobnych worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F3-tytuly-ai*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db), tylko gdy na maszynie
  działa najwyżej jeden inny,
- płatne wywołania AI Gateway kluczem dev, razem najwyżej 1 USD,
- wysłanie do modeli zdjęć z folderu, który podam w odpowiedzi na Q1, i żadnych innych.

Nie zgadzam się na push, PR, wdrożenie, scalenie do main, odczyt produkcji ani operacje masowe
na wspólnej bazie i sandboxie.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Przekazanie” w §7.
```
