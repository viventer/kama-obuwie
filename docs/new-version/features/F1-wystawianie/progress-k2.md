# F1 K2: stan prac

Dla koordynatora i wątku, który przejmie pracę. Aktualizowany po każdym scaleniu, znika przy scaleniu do `main`.

## Stan

| Część | Gałąź | Stan |
|---|---|---|
| Warunki §1 K2 | – | spełnione 2026-12-16 na `bcbf2b2e`: typy, lint, 110 unit, 154 int, build. W nowym worktree najpierw `scripts/dev-stack.sh setup`, bez `.env.local` build pada |
| Fala 0: A1 | `feature/F1-wystawianie-a1` | scalona 2026-12-16 (`b047fc0a`), 17 uwag R1 poprawionych. Pełne `npm run check`: 251 unit, 159 int, build. W przeglądarce niesprawdzona, `useDraftCard.ts` nie ma testu |
| Fala 1: S1, I1, C1, C2 | `feature/F1-wystawianie-{s1,i1,c1,c2}` | w toku. TEST_SLOT: S1 11, I1 12, C1 13, C2 bez testów int. Scalanie: S1, C1, C2, I1 |
| S1 | `feature/F1-wystawianie-s1` | scalona 2026-12-16 (`01b550fc`). Na gałęzi części: 251 unit, 174 int |
| C2, I1 | `feature/F1-wystawianie-{c2,i1}` | scalone 2026-12-16, z poprawkami koordynatora w `stages`, `importRules` i stronie importu. Na gałęzi: 263 unit, 177 int. Import opisu obejmuje też inne wersje robocze (jak w makiecie D) |
| F1b | własna, scala koordynator K2 | w toku od 2026-12-16. Testy całości czekają na S1, ekran na C1: dać znać po scaleniu fali 1 (wątek `mcp:launch:a9a9a1769c73cacd073e98a91eb1a2740e3895e876d46a277522fce07851c95c`) |
| F2–F5 | – | czekają: F2 i F3 na falę 1 |

Orkiestrator: wątek `aac1dbe1-c378-43d6-9fb7-13f4588d7992`. Sloty: koordynator 10, agenci 11–13. Otwartych pytań do użytkownika nie ma.

## Potwierdzenie ustaleń

**F1b §6 „Od F1 K2”:** punkty 1–4 przyjęte bez zmian. Punkt 5 przyjęty ze zmianą wpisaną w tej tabeli: dokument usuniętego zdjęcia zostaje do końca wersji roboczej, więc o usunięciu decyduje `isPhotoInUse`.

Uzupełnienia F1b z 2026-12-16, przyjęte:
- Pierwsza próba obróbki idzie zawsze, gdy dokument zdjęcia istnieje, bo tuż po `confirmUploads` zdjęcie nie jest jeszcze w kolorze ani grupie. `isPhotoInUse` decyduje przy powtórce i przy zamykaniu błędu.
- Po fali 1 F1b sam dopisuje na swojej gałęzi wywołania `settleCutout` (w `confirmReplacement`, `saveDraftStage` etapu Zdjęcia i `saveImport`, po udanym zapisie, nigdy nie rzuca) oraz `prepareReplacement` w `replacePhoto`. S1 i I1 niczego nie dopisują.
- F1b dodaje `addActionItems` w `src/server/background-actions`. Przy scaleniu sprawdzić, że publikacja działa bez zmian.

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

## Dla W1, z review S1

- `server/writes.ts`: `isRepeated`, `written`, `setDraft`, `savedOf`. `written` wymaga użytkownika, a `closeDraft` nie ma `actor`. `publicationRefusal.ts` importuje `publish.ts`, odwrotny import dałby cykl.
- Produkt dostaje `offersIds` i `done`, zanim zniknie wersja robocza: na tym stoi wykrywanie duplikatów (K6).
- `deleteDraft` po nieudanym „Wystaw” bez ofert musi posprzątać `products` i `offers` albo kolor dopisany do `colorVariants`.
- Testy odmów dla każdego `publicationState` i po pierwszym „Wystaw”: S1 nie mógł ich napisać, bo `readPublication` nie ma treści.
- `isAiCoCreated`, kopie zdjęć i zablokowane nazwy kolorów: `implementation.md` §6 i ustalenia F5 wyżej.

- Poprawka kategorii otwiera też parametry, a poprawka opisu wszystkie sekcje (`isFieldDisabled`). `saveFix` musi przyjąć je razem.
- Wersja robocza z ofertą znika z listy źródeł importu opisu (`getDraftDescriptions`), więc jej produkt musi mieć wtedy etap `postOffer` albo `done`.
- „Odłóż kolor” jest w etapie Wystawienie (makieta D). Gotowy przycisk: `stages/publish/PostponeColor.tsx` z C1.
- Po `closeDraft` strona karty nie znajdzie wersji roboczej: przekierować albo pokazać wynik, nie 404. Strona importu już przekierowuje na listę.

## Do sprawdzenia w przeglądarce (V1)

- Import: ok. 200 zdjęć (płynność, pamięć, postęp, ostrzeżenie przy zamykaniu), przeciąganie w Chrome i Firefoxie, shift-klik, podgląd z klawiatury, zerwana sieć i „Ponów”, odświeżenie w trakcie, druga osoba przy blokadzie, zatwierdzenie części i całości.
- Opis i Parametry: import z prawdziwych modeli (czy ostrzeżenie trafia), długie słowniki, numery zdjęć spoza modelu, brak producenta, fokus po kliknięciu w „Brakuje”, ciemny motyw.
- Stare ekrany edycji parametrów i opisu: C2 wydzielił z nich pola wyboru i edytor.

Odstępstwa od makiety: na liście „Co dalej” wskazuje etap bez pierwszego braku, a import nie liczy gotowych modeli (wymagałyby dodatkowych odczytów). przy producencie nie ma podpisu „Podpowiedziany z ostatnio wystawionego modelu”.

## Pytania do właściciela, zebrane

1. „Cofnij” w imporcie: cofnięcie dodania plików usuwa całą dodaną sesję z importu i nie ma ponowienia. Tak jest w makiecie. Rekomendacja: dodawania plików nie cofać, usuwać je ręcznie.

## Do potwierdzenia przez właściciela

- Po pierwszym „Wystaw” nie da się też odłożyć koloru ani dołączyć koloru do tej wersji roboczej.
- Nowy kolor wystawionego modelu przejmuje z jego pierwszej oferty ceny oraz warunki dostawy, zwrotów, reklamacji i gwarancji.

- „Zmień” pozwala tylko na osobny model, dołączenie do istniejącego idzie przez import.
- Zmiana marki, kodu albo koloru cofa „Gotowe” w Tytule.
- Słowo „krem” w tekście daje uwagę o kolorze „kremowy”.
- Próg 3 minut w grupowaniu zdjęć do dostrojenia przy odbiorze.

## Wspólny brief fali 1

**Lektura przed kodem:** główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, sekcje `docs/NOTES.md` o zadaniu, a w tym katalogu `spec.md`, `implementation.md` (§4–§7, §9, części K2), `tech-notes.md` i ten plik. Interfejs: także makieta D (`mockup/wystawianie-d.*`, `mockup/f1.*`) i `plan-d.md`. Potem komentarze kontraktu w `src/modules/drafts`, są wiążące.

**Gałąź i środowisko.** Własna gałąź `feature/F1-wystawianie-<symbol>` z commita, z którego powstał worktree. Najpierw `npm ci --prefer-offline` i `scripts/dev-stack.sh setup` (bez `.env.local` build pada). Każde polecenie:
`export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny>`.
`typecheck`, `build` i testy int przez `flock /tmp/kama-heavy.lock`. Na koniec: `typecheck`, `lint`, `test:unit` i własne pliki int. Pełne `check` i E2E robi koordynator. Dev-stacka nie uruchamiaj.

**Pliki.** Zmieniasz tylko swoje:

| Agent | Pliki |
|---|---|
| S1 | `drafts/server/{drafts,imports,photos,store,queries,lock,storage,service}.ts`, `tests/int/drafts/*` (bez plików wysyłki) |
| I1 | `drafts/components/import/*`, `drafts/client/*`, `drafts/server/uploads.ts`, `drafts/importRules.ts`, `drafts/photoGroups.ts` i ich testy, `tests/int/drafts/uploads.test.ts` |
| C1 | `drafts/components/{list,card}/*`, `drafts/components/stages/{Photos,Basics}Stage.tsx`, `stages/photos/*` bez `PhotoProcessing.tsx`, `stages/basics/*`, w `catalog` zdjęcia (`PhotosReorder`, `uploaders/*`) i tabele rozmiarów |
| C2 | `drafts/components/stages/{Parameters,Titles,Description}Stage.tsx`, `stages/{parameters,titles,description}/*` bez plików `*Ai.tsx`, w `catalog/components` katalogi `parameters`, `description`, `form`, w `offers` tylko wydzielenie wspólnej części z `TitlesField` i `MerchantCenterField` |

Pliki wspólne modułu (`schemas`, `action-schemas`, `types`, `actions`, `stages`, `transitions`, `description`, `colors`, `parameters`, `modelKey`, `saveQueue`, `revision`, `publicationState`, `fixtures`, `hooks/useDraftCard`, `stages/types`) zmienia koordynator. Gdy kontrakt ma lukę: rób resztę, a lukę i proponowaną zmianę opisz w odpowiedzi. Błąd, bez którego nie da się iść dalej, popraw najmniejszą zmianą w osobnym commicie i wymień go w odpowiedzi.

**Zasady.** Istniejących części używaj albo wydziel z nich wspólną część, nie kopiuj. Wydzielenie nie zmienia zachowania starych ekranów. Kod, komentarze i testy po angielsku, teksty dla użytkownika po polsku ze spec i makiety. Komponenty shadcn, dostępność z klawiatury, bez `any`, bez nowych zależności, bez warstw i opcji na zapas. Mało testów, tylko z `docs/testing.md`, bez testów komponentów.

**Zakazy:** wszystkie z `implementation.md` §9. W szczególności bez push i PR, bez `kama-obuwie-prod`, bez zapisu do wspólnej bazy dev, bez gołego `git stash`, bez zatrzymywania cudzych kontenerów, bez uruchamiania subagentów. Luki w bezpieczeństwie zgłoś w odpowiedzi, nie w plikach.

**Odpowiedź, po polsku, do 25 linii:** gałąź i SHA, co zrobione według kryteriów, wyniki poleceń z liczbami, czego nie sprawdzono, odstępstwa od spec lub makiety, luki kontraktu, pytania. Commity kończ `Co-Authored-By: Claude <noreply@anthropic.com>`.
