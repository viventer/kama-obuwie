# F1 K2: stan prac

Dla koordynatora i wątku, który przejmie pracę. Aktualizowany po każdym scaleniu, znika przy scaleniu do `main`.

## Stan

| Część | Gałąź | Stan |
|---|---|---|
| Warunki §1 K2 | – | spełnione 2026-12-16 na `bcbf2b2e`: typy, lint, 110 unit, 154 int, build. W nowym worktree najpierw `scripts/dev-stack.sh setup`, bez `.env.local` build pada |
| Fala 0: A1 | `feature/F1-wystawianie-a1` | scalona 2026-12-16 (`b047fc0a`), 17 uwag R1 poprawionych. Pełne `npm run check`: 251 unit, 159 int, build. W przeglądarce niesprawdzona, `useDraftCard.ts` nie ma testu |
| Fala 1: S1, I1, C1, C2 | `feature/F1-wystawianie-{s1,i1,c1,c2}` | w toku. TEST_SLOT: S1 11, I1 12, C1 13, C2 bez testów int. Scalanie: S1, C1, C2, I1 |
| F1b | – | może wyjść z tej gałęzi (ekran po fali 1) |
| F2–F5 | – | czekają: F2 i F3 na falę 1 |

Orkiestrator: wątek `aac1dbe1-c378-43d6-9fb7-13f4588d7992`. Sloty: koordynator 10, agenci 11–13. Otwartych pytań do użytkownika nie ma.

## Potwierdzenie ustaleń

**F1b §6 „Od F1 K2”:** punkty 1–4 przyjęte bez zmian. Punkt 5 przyjęty ze zmianą wpisaną w tej tabeli: dokument usuniętego zdjęcia zostaje do końca wersji roboczej, więc o usunięciu decyduje `isPhotoInUse`.

**F5 §9:** wszystkie punkty „F1 K2” robi K2.

| Co | Kto |
|---|---|
| pole `ai` i usługa tworząca zdjęcie AI (powtarzalna po podanym id) | A1 sygnatura, S1 |
| `publishDraft`: `isAiCoCreated: true` dla zdjęcia z polem `ai`, plik kopiowany bez zmian | W1 |
| bez „Podmień plikiem”, „Gotowe” nie patrzy na propozycje, „Wgraj gotowe” | C1 |
| `getProposals` na stronie karty. Każda funkcja dopisuje swoje klucze do jednej listy | A1 |

**F4 §9:**

| Co | Ustalenie |
|---|---|
| identyfikatory | `draftId`, `colorId`, id zdjęcia i sekcji: tylko `A-Za-z0-9_-`, wymusza to schemat. Nie zmieniają się przy przestawianiu i „Cofnij” |
| `descriptionBasis` | zapisuje serwer: przy pierwszym niepustym tekście opisu i od nowa przy każdym „Gotowe” w Opisie (jak w makiecie D). Zmiana parametru po wygenerowaniu, ale przed przyjęciem pierwszego tekstu, nie da ostrzeżenia: F4 bierze wartości specyfikacji z chwili przyjęcia |
| wspólne funkcje | wiersze specyfikacji wpisane od razu i rozpoznanie nazwy koloru w tekście: czyste funkcje w `drafts`, powstają w A1 |
| sekcja dodana bez odświeżania | nie ma jej w odczycie strony, etap traktuje to jako stan „Brak” |

## Drobne decyzje koordynatora

- Pliki wersji roboczej leżą pod `drafts/{photoId}/…`, niezależnie od importu i modelu, więc przeniesienie zdjęcia nie rusza plików.
- Ostrzeżenie o cudzej specyfikacji pamięta nowe, opcjonalne pole sekcji opisu z nazwą modelu źródłowego.
- Gdy zaimportowane pole zawiera specyfikację, a model nie ma własnej gotowej, import nie dokłada pustej sekcji Specyfikacja, bo byłyby dwie.
- Wgrane zdjęcie AI dostaje format „pion”, gdy jest wyższe niż szersze, inaczej „kwadrat”.
- „Zmień” (marka, kod, kolory): kontrakt A1, usługa S1, okno C1.
- Blokada należy do osoby, ale zwalnia ją tylko okno, które ostatnio jej używało.
- Sprawdzenie dostępu do `ai-proposals/` przed produkcją (F5 §8) zostaje: decyzja o publicznym odczycie dotyczyła zdjęć wersji roboczych.
- `hooks/useDraftCard.ts` i pliki wspólne modułu (`schemas`, `action-schemas`, `types`, `stages`, `transitions`, `saveQueue`, `revision`) w fali 1 zmienia tylko koordynator.
- `drafts/server` zwraca produkt i wszystkie wersje robocze istniejącego modelu (`ExistingModel`).

## Do potwierdzenia przez właściciela

- „Zmień” pozwala tylko na osobny model, dołączenie do istniejącego idzie przez import.
- Zmiana marki, kodu albo koloru cofa „Gotowe” w Tytule.
- Słowo „krem” w tekście daje uwagę o kolorze „kremowy”.
- Próg 3 minut w grupowaniu zdjęć do dostrojenia przy odbiorze.
