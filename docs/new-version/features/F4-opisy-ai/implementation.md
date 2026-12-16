# F4. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-16: spec zaakceptowana, kodu brak. F4 wdraża się w etapie 3 ([wdrozenie.md](../../wdrozenie.md) §5, pozycja 3E), z gałęzi `feature/F1-wystawianie` i do niej wraca, po scaleniu F2 albo F3 i równolegle z F5. Ścieżki w `src/modules/drafts` powstają w F1 K2, więc przed startem sprawdź je w kodzie. `src/modules/ai` i `src/server/ai` są już w `main`.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie, dane i teksty: [spec.md](spec.md),
2. teksty i zachowanie paska: [spec F0](../F0-fundament-ai/spec.md) §4 i gotowy `AiProposalBar`,
3. wygląd: ekran „Opis” w [makiecie D F1](../F1-wystawianie/mockup/wystawianie-d.html), poza różnicami ze spec §4. Osobnej makiety F4 nie ma i nie trzeba jej robić,
4. styl tekstów: [wzory-opisow.md](wzory-opisow.md), a nie przykłady z makiety,
5. struktura kodu: `docs/architecture.md` (sekcja „AI (F0)”), `docs/testing.md`, potem kod F2 albo F3 na gałęzi jako wzór,
6. podział pracy: ten plik.

Kod makiety to wzór wyglądu, nie kodu. Warianty A, B i C z F1 są odrzucone.

## 1. Warunki startu

Niespełniony warunek 1–4 = stop i informacja dla użytkownika. Warunek 5 zatrzymuje tylko próbę polecenia i ocenę tekstów.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Fala 1 z F1 K2 jest scalona na `feature/F1-wystawianie`, etap Opis działa bez AI: sekcje, układy, numery zdjęć, import | `src/modules/drafts/components/stages/DescriptionStage.tsx`. Stan w `progress-k2.md` |
| 2 | F2 albo F3 jest scalone do tej gałęzi | w `src/modules/ai/server/tasks.ts` jest zadanie F2 albo F3 |
| 3 | Strona karty podaje etapowi Opis stan propozycji z `getProposals` albo koordynator K2 zgodził się to dodać | strona `src/app/admin-panel/drafts/[id]` i propsy etapu |
| 4 | `npm run check` przechodzi na czystej gałęzi bazowej | uruchomić |
| 5 | Klucz dev w `.env.dev` ma dostęp do `openai/gpt-6.2-sol` i `openai/gpt-6-luna` | fala 0, po jednym wywołaniu. Odmowa 403 znaczy darmowe kredyty (F0 D15) |

## 2. Pytania na start

Jedno, zadaj je od razu:

| # | Pytanie | Rekomendacja |
|---|---|---|
| Q1 | Na których 5 butach pokazać Ci teksty do oceny? Potrzebne są po 2 zdjęcia, prawdziwe parametry i zaznaczone cechy. Zdjęcia trafią do dostawców modeli przez AI Gateway | ten sam folder i parametry co w F2 i F3, jeśli już istnieją. Wśród nich but ze skóry ekologicznej i but dziecięcy |

Bez odpowiedzi praca idzie dalej, a ocena czeka. **Zgoda na folder dana w wątku F2 albo F3 nie obejmuje F4: zapytaj. Żadnych prawdziwych zdjęć butów nie wysyłaj poza wskazanym folderem.**

## 3. Warianty zrównoleglenia

| | A. Jeden implementer | B. Serwer i ekran osobno (rekomendowany) | C. Osobny agent na każde polecenie |
|---|---|---|---|
| Podział | jeden agent: funkcje, serwer, ekran | po fali kontraktu: S1 funkcje, zadania i serwer, U1 ekran | pięciu agentów |
| Konflikty | brak | małe: granicą jest jeden plik z kontraktem i dwie akcje | duże: wspólny schemat, uwagi i budowanie tekstu |
| Czas | najdłuższy | krótszy, jeśli kontrakt z fali 0 jest kompletny | nie krótszy, dochodzi scalanie |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B, choć w F3 było A:** F4 jest większe. Serwer to pięć poleceń, uwagi i zgodność ze sklepem, a ekran to dwa miejsca propozycji, edytor z własnym stanem i „Zaakceptuj wszystkie”. Te części spotykają się tylko w kontrakcie. Gdy fala 0 wykaże, że K2 zostawił mało pracy na ekranie, koordynator może przejść na A. To ocena, nie pomiar.

## 4. Przebieg

```
Fala 0   sprawdzenia, próba polecenia, kontrakt    koordynator
Fala 1   S1 funkcje, zadania, serwer            ┐  2 agentów równolegle
         U1 ekran                               ┘
         scalenie S1, potem U1                     koordynator
Fala 2   R1 review                                 1 recenzent, poprawki: S1 i U1
         V1 sprawdzenie i teksty do oceny          1 agent
Fala 3   scalenie do feature/F1-wystawianie        koordynator F1 K2
         odbiór razem z całym wystawianiem         użytkownik
```

| Rola | Model |
|---|---|
| Koordynator, R1, V1 | Opus 5.5 |
| S1, U1 | Sonnet 5.5 |

Wyjątków dla Opusa nie ma: błąd w F4 nie powoduje podwójnej opłaty, bo pieniędzy pilnuje F0. Tekst w wersji roboczej zmienia tylko człowiek i może to cofnąć.

**Gałęzie.** Główna `feature/F4-opisy-ai` od `feature/F1-wystawianie`. Agenci na `feature/F4-opisy-ai-s1` i `feature/F4-opisy-ai-u1` od głównej po fali 0, każdy w osobnym worktree. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<od orkiestratora, inny dla każdego agenta i inny niż F5>`. W nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady. Pełne `npm run check` uruchamia koordynator.
- **Dev-stack** potrzebny jest U1 do obejrzenia ekranu i V1. Jeden na całe F4. Gdy `docker ps` pokazuje dwa, nie uruchamiaj trzeciego: U1 sprawdza wtedy ekran testami typów, a V1 robi się po scaleniu, na stacku koordynatora K2, za jego zgodą.
- **Płatne wywołania** tylko kluczem dev, razem najwyżej 3 USD: fala 0 i V1. Jeden tekst na Sol to ok. 0,04 USD. Testy int i unit korzystają z udawanego Gateway z F0.

## 5. Zakres i własność plików

### Fala 0: koordynator

Wynik trafia do `tech-notes.md` w tym katalogu.

1. **Próba polecenia.** Przez `ai-try` ([F12](../F12-instrukcje-ai/spec.md) §5, skrypt z F3), przykłady w `tests/fixtures/ai/examples/F4.*.json`. Jeśli F3 nie jest jeszcze na gałęzi bazowej, zapytaj koordynatora K2. Szkice promptów, dane 3 wymyślonych butów (w tym jeden ze skóry ekologicznej), podobne opisy z `wzory-opisow.md`, bez zdjęć butów. Opis sprzedażowy i zalety po 2 razy na Sol, specyfikacja raz na Lunie. Zapisz: długości, ile wyników odrzuca `check` ze spec §5, ile uwag i ile z nich fałszywych, czas, koszt, czy 4000 tokenów wystarcza razem z rozumowaniem.
2. Gdy fałszywych uwag jest więcej niż jedna na tekst, popraw listę rdzeni i polecenie. Usunięcie cechy z listy to decyzja użytkownika.
3. **Sprawdzenia w K2** (spec §9): stały identyfikator sekcji i jego znaki, funkcja wierszy specyfikacji, funkcja rozpoznająca kolor w tytule, moment zapamiętania `descriptionBasis`, czekanie na koniec `save`, stan propozycji dla sekcji dodanej bez odświeżania. Brak zgłoś koordynatorowi K2. Sam tych plików nie zmieniasz.
4. **Kontrakt:** `descriptionProposal.ts` ze schematami ze spec §5 i otypowanymi, pustymi funkcjami z §6, dwie puste akcje, wpisy w miejscach rejestracji, przykładowe wersje każdego polecenia dla U1. `npm run check` przechodzi.

### Fala 1

| Agent | Pliki | Kryteria (spec §8) |
|---|---|---|
| **S1** | `src/modules/drafts/descriptionProposal.ts` z testem unit, `src/modules/drafts/server/descriptionAi.ts` z testem int, `tests/fixtures/ai/F4.*`, wpisy F4 w miejscach rejestracji | K2–K5, K7, K13–K15, K17, `edited` z K9 |
| **U1** | `src/modules/drafts/components/stages/DescriptionStage.tsx`, `stages/description/*` | K1, K6, K8–K12, K16, K18 |

**Zasady dla S1:**
- Prompty mają układ z F12 §3. Ton, zwroty do unikania i przykłady wspólne dla tekstów są w jednym `DESCRIPTION_RULES`, a budowa i długość danego polecenia w jego własnych zasadach. Przykładów opisów 4, nie 6, bo `_RULES` ma do ok. 6000 znaków.

- Wejście dla modelu buduje serwer ze świeżo odczytanej wersji roboczej. Z przeglądarki przychodzą tylko `draftId`, `sectionId`, polecenie, treść własnego polecenia albo uwagi, `fix` i numer wersji.
- Przy `fix` polecenie i jego treść pochodzą z zapisanej wersji (`getProposalVersion`), a nie z przeglądarki.
- To, czy sklep rozpozna tekst, sprawdza prawdziwe `parseProductDescription` na zbudowanym HTML. Nie kopiuj listy słów. `productInfo.ts` się nie zmienia.
- Transformacja schematu wyniku dopisuje polecenie i jego treść, a w specyfikacji jednostki. Schemat wysyłany do modelu zawiera tylko jego odpowiedź.

**Zasady dla U1:**

- Przeglądarka przed generowaniem i przed akceptacją czeka na zakończenie autozapisu. Gdy zapis się nie uda, nie woła akceptacji.
- Tekst zapisuje `save` z propsów etapu, tą samą drogą co ręczna zmiana. „Zaakceptuj wszystkie” to jeden zapis etapu i jedna akcja akceptacji.
- Każda sekcja to osobny komponent z `useAiProposal` i `key` z kluczem propozycji. „Wygeneruj teksty” woła `generate()` każdej sekcji: akcje idą po kolei, każda trwa poniżej 1 s.
- `TextEditor` trzyma własny stan: po przyjęciu, „Cofnij” i zmianie pokazanej wersji potrzebuje nowego `key`. Nie może przy tym zgubić tekstu, który ktoś właśnie pisze. Sam plik edytora się nie zmienia, bo używa go też edycja wystawionego produktu.
- Samo wejście w pole propozycji i wyjście z niego bez zmiany nie jest przyjęciem. Edytor może zapisać ten sam tekst innymi znacznikami, więc porównuj treść funkcją z kontraktu.
- Nowych zależności nie ma.

### Podział plików z F2, F3, F5 i K2

| Pliki | Właściciel |
|---|---|
| pliki z tabeli fali 1, `tests/**` z nazwą `description` dla F4 | **F4** |
| miejsce na AI w `stages/PhotosStage.tsx` i jego podkatalog, zadania i pliki zdjęć AI, `tests/fixtures/ai/F5.*` | F5, zakazane dla F4 |
| pliki F2 (`parameters*`) i F3 (`titles*`) | F2 i F3, zakazane dla F4. Import czystej funkcji jest dozwolony tylko, gdy ta funkcja jest już na gałęzi bazowej |
| szyna i strona karty, schemat wersji roboczej, `stages.ts`, hook autozapisu, okno importu opisu, inne etapy | F1 K2, zakazane dla F4 |
| silnik F0 (`src/server/ai`, `src/modules/ai`) poza wpisami niżej, moduły `offers` i `catalog` | zakazane dla F4 |

**Miejsca rejestracji.** Pięć plików dostaje wpisy od kilku funkcji. Nikt nie jest ich właścicielem: każdy dopisuje tylko swoje linie, niczego nie przestawia ani nie formatuje cudzych.

| Plik | Dopisek F4 |
|---|---|
| `src/server/ai/models.ts` | wpisy `descriptions` i `specification` |
| `src/modules/ai/server/tasks.ts` | import i pięć zadań na liście |
| `src/modules/drafts/server/service.ts` | eksport z `descriptionAi.ts` |
| `src/modules/drafts/actions.ts` | dwie akcje |
| `tests/fixtures/ai/prompts.lock.json` | wpisy `F4.*`, tylko przez `UPDATE_PROMPTS=1` |

Konflikt rozwiązuje gałąź scalana jako druga: zostają wpisy obu funkcji. Konfliktu w `prompts.lock.json` nie łącz ręcznie: weź wersję z gałęzi bazowej i uruchom swój test promptów z `UPDATE_PROMPTS=1`.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres, pliki dozwolone i zakazane z tabel wyżej, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `spec.md`, `wzory-opisow.md`, ten plik, `tech-notes.md`, spec F0 §4 i §7, spec F1 §2 „Opis” i §9, a dla U1 funkcje `stageDescription`, `sectionCard` i `sectionAi` z `../F1-wystawianie/mockup/wystawianie-d.js`), kryteria, polecenia z §4, zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy może doprecyzować fala 0, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `descriptionSubjectKey(draftId, sectionId)` | `draft_{draftId}_desc_{sectionId}`. Z tej funkcji korzysta też strona karty |
| `DescriptionVersion` | schemat zapisanej wersji, spec §5. Czyta nim ekran i serwer |
| `sectionHtml(version, draft)` | HTML tekstu według tabeli ze spec §5. W specyfikacji wartości z obecnych parametrów |
| `descriptionWarnings(html, { draft, requests, currentText })` | lista `{ word, reason }` według tabeli uwag. `requests`: własne polecenie i uwagi wszystkich zapisanych wersji |
| `sameText(a, b)` | porównanie treści bez znaczników, encji i nadmiarowych spacji |
| `selectDescriptionPhotos(draft, photos)` | 2 pierwsze ścieżki podglądów pierwszego koloru, bez zdjęć AI |
| `salesTask`, `advantagesTask`, `ownTask`, `rewriteTask`, `specificationTask` | według spec §7. `check` według tabeli odrzuceń |
| `generateDescription(actor, { draftId, sectionId, command, request?, fix? })` | `authorize` → wersja robocza i blokada osoby → odmowy z K14, K18 i dla sekcji bez pola tekstu → parametry kategorii (jednostki) i podobne opisy → `requestProposal`. Zwraca jego wynik |
| `acceptDescriptions(actor, { draftId, sections: [{ sectionId, n }] })` | ta sama blokada, czyta zapisane teksty i wersje, ustala `edited`, woła `markProposalAccepted` dla każdej. Nie zapisuje tekstu. Powtarzalne |

Brak listy parametrów z Allegro nie zatrzymuje tekstów: wartości idą wtedy bez jednostek. Specyfikacja w takim przypadku odmawia komunikatem „Nie udało się pobrać parametrów z Allegro. Spróbuj ponownie.”, bo „Wysokość obcasa: 5” bez jednostki trafiłoby do oferty.

**Testy** (mało, `docs/testing.md`):
- unit: jedna tabela dla `descriptionWarnings` (każdy wiersz ze spec §5), `sectionHtml` z `parseProductDescription` (K2, K4), wzory promptów z F0,
- int: od `generateDescription` przez podpisaną wiadomość do wersji propozycji, z niezmienionym `productDrafts` (K7), „Co poprawić?” po zmianie polecenia (K13), odmowa bez blokady (K15), akceptacja dwóch sekcji z różnym `edited` (K9). Na udawanym Gateway z `tests/drivers/fakeServices.ts`.

Bez testów komponentów.

## 7. Scalenie, review, odbiór

**Scalanie fali 1:** S1, potem U1. Po każdej `typecheck` i `test:unit`, po U1 pełne `npm run check`.

**R1 sprawdza:** podział promptów na `_RULES` i `_FIXED` (F12 §3), czy jakakolwiek ścieżka zapisuje wynik AI bez kliknięcia, w tym samo wejście w pole propozycji, tekst pisany ręcznie w trakcie generowania, „Cofnij” po kolejnym przyjęciu i po imporcie opisu, przestawienie i usunięcie sekcji w trakcie, zmianę parametru między wygenerowaniem specyfikacji a przyjęciem, „Zaakceptuj wszystkie” przy uwagach i nieudanym zapisie, `<`, `&` i klamry w odpowiedzi modelu, polecenie z przeglądarki przy `fix`, dwie osoby i dwa okna, żądanie wprost na serwer, dane bez `untrusted`, kod producenta w wejściu, treść promptu w logach, pliki spoza tabeli własności z §5, zgodność ze spec §4, klawiaturę.

**V1 w aplikacji**, 1280 i 1440 px, oba motywy:
- każdy stan ze spec §4. Limity przez wpisane liczniki w Redis stacka, błąd przez zły `AI_GATEWAY_BASE_URL`,
- nowy model: „Wygeneruj teksty”, przyjęcie, „Co poprawić?”, powrót do poprzedniej wersji, ręczna zmiana propozycji, „Popraw obecny tekst”, „Cofnij”, „Gotowe”,
- sekcja z własnym poleceniem, import z innego modelu i poprawienie zaimportowanego tekstu,
- but ze skóry ekologicznej i własne polecenie z cechą, której nie ma w parametrach: uwagi według spec §5,
- podgląd opisu dla dwóch kolorów i dwóch rozmiarów. Gotowy opis przepuszczony przez `parseProductDescription`: opis sprzedażowy i zalety są na miejscu (K2),
- odświeżenie w trakcie generowania, druga osoba na tym samym modelu, wykonanie etapu bez AI.

**Teksty do oceny** (po odpowiedzi na Q1). Dla 5 butów: opis sprzedażowy, zalety i specyfikacja, pierwsza wersja bez poprawek, razem z danymi wejściowymi i uwagami. Baza dev nie ma naszych opisów, więc jako podobne idą pasujące z `wzory-opisow.md`. Użytkownik pisze przy każdym tekście: „biorę”, „po poprawce” albo „nie”. Gdy „nie” dostaną co najmniej 4 z 15 tekstów, koordynator poprawia polecenie i pokazuje te same buty jeszcze raz, w limicie z §4. Druga nieudana próba to pytanie do użytkownika o inny model.

**Scalenie** do `feature/F1-wystawianie` robi koordynator K2, po zielonym `npm run check` i zamkniętym review. Kolejność F4 i F5 jest dowolna. Druga gałąź najpierw scala bazową do siebie i rozwiązuje konflikty w miejscach rejestracji (§5). Do `main` trafia całe wystawianie razem, po jednym odbiorze użytkownika.

**Przekazanie** w jednej wiadomości: gałąź i SHA, co przeklikać, tabela kryteriów K1–K18 (spełnione, niespełnione, niesprawdzone i dlaczego), teksty do oceny, zmierzony koszt jednego tekstu i prognoza miesięczna, odstępstwa, drobne decyzje, ryzyka.

W commicie scalenia: status spec „wdrożona na gałęzi wystawiania”, w `docs/NOTES.md` tylko to, czego nie widać w kodzie, np. ile uwag przypada zwykle na tekst.

## 8. Uruchomienie (robi użytkownik)

Nic ponad listę F0 ([implementation.md](../F0-fundament-ai/implementation.md) §8): klucz prod z budżetem i płatne kredyty. Bez kredytów Sol może odmawiać. Po pierwszym miesiącu warto porównać koszt z dziennika z budżetem 50 USD, bo szacunki wszystkich funkcji zajmują go prawie w całości (spec §6).

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne i projekt `kama-obuwie-prod` (zgoda na odczyt opisów była jednorazowa i już wykorzystana), push, PR, wdrożenie, scalenie do `main`, operacje masowe na wspólnej bazie i sandboxie, tworzenie ofert, wysyłanie zdjęć spoza folderu z Q1, płatne wywołania ponad 3 USD, nowe zależności, nowe pola w danych, `any`, `skip`, zmiany w plikach F2, F3, F5 i K2, rozszerzanie zakresu.

**Nie należą do F4:** wybór zdjęć i układu sekcji przez AI, ekran edycji poleceń, osobne opisy dla kolorów, zmiana opisów wystawionych modeli, import opisu (K2), zmiana `parseProductDescription`, `findSimilarProducts` i `TextEditor`.

**Koordynator pyta użytkownika, gdy:** Sol jest niedostępny na kluczu dev, jeden tekst kosztuje ponad 0,08 USD, `check` odrzuca więcej niż 1 z 6 wyników, uwagi są zwykle fałszywe, K2 nie ma czegoś, bez czego kryterium nie da się spełnić, spec i makieta D są sprzeczne poza różnicami ze spec §4. Pytania zbiera i zadaje razem. Decyzje trafiają do spec §10.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej F4: odpowiedź na Q1, stan fal, gałęzie, ostatni commit, wydany koszt AI, otwarte pytania. Aktualizuje go po każdej fali. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu, `tech-notes.md` zostaje.

## 11. Prompt

```text
Wdróż funkcję F4: opisy z AI w etapie „Opis” nowego wystawiania.

Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1). Pracujesz z gałęzi
feature/F1-wystawianie i do niej wracasz. Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3 oraz implementation.md, spec.md
i wzory-opisow.md w docs/new-version/features/F4-opisy-ai/. Osobnej makiety nie ma: wzorem jest
ekran „Opis” z makiety D F1, a różnice opisuje spec §4.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli warunek 1–4 nie jest spełniony,
zatrzymaj się i napisz, czego brakuje. Zadaj od razu pytanie Q1 z §2 i pracuj dalej.

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 z kontraktem, dwóch
implementerów (S1 serwer, U1 ekran), review (R1), sprawdzenie w aplikacji i teksty do oceny (V1).
Równolegle może pracować F5: trzymaj się podziału plików z §5.

Zgadzam się na:
- subagentów w osobnych worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F4-opisy-ai*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db), tylko gdy na maszynie
  działa najwyżej jeden inny,
- płatne wywołania AI Gateway kluczem dev, razem najwyżej 3 USD,
- wysłanie do modeli zdjęć z folderu, który podam w odpowiedzi na Q1, i żadnych innych.

Nie zgadzam się na push, PR, wdrożenie, scalenie do main, odczyt produkcji ani operacje masowe
na wspólnej bazie i sandboxie.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Przekazanie” w §7.
```
