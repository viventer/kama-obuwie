# F12. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-17: spec i makieta A zaakceptowane, kodu brak. Nazwy plików zadań AI pochodzą z gałęzi `feature/F1-wystawianie` (F2–F4 zbudowane, F5 w budowie). Gdy kod w `main` nazywa coś inaczej, obowiązuje kod.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie: [spec.md](spec.md),
2. wygląd, teksty i układ: [makieta A](mockup/zasady-a.html) z `zasady-a.css` i `zasady-a.js` (teksty dosłownie, także okien i powiadomień),
3. struktura kodu: `docs/architecture.md` (sekcja „AI (F0)”) i `docs/testing.md`, potem kod w `main`,
4. podział pracy: ten plik.

Kod makiety pokazuje wygląd i teksty, nie jest wzorem kodu. Treści Zdjęć i Odpowiedzi w makiecie są wymyślone. `mockup-brief.md` był wejściem do makiety i nie jest już źródłem.

## 1. Warunki startu

Niespełniony warunek 1–3 = stop i informacja dla użytkownika.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Wystawianie razem z F5 jest w lokalnym `main` | w `main`: `src/modules/drafts/server/titlesTask.ts`, `descriptionTasks.ts`, `parametersAi.ts` i zadania `F5.*` wpisane w `src/modules/ai/server/tasks.ts` |
| 2 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 3 | Nikt inny nie zmienia `src/server/ai/*`, `src/modules/ai/*` ani plików zadań AI. W szczególności F10 nie jest w trakcie wdrażania | `git worktree list`, świeże gałęzie, `wdrozenie.md` §7. Kolizja: ustalić przez orkiestratora |
| 4 | Wystawianie jest już na produkcji albo czeka na wdrożenie bez F12 | `wdrozenie.md` §7. Nie zatrzymuje pracy, ale F12 nie może wejść do `production` przed wystawianiem |

**Gdy F5 nie zdążyło do `main`:** F12 może ruszyć bez niego tylko za zgodą użytkownika. Wtedy obszar „Zdjęcia” powstaje w F5 (F5 dostaje kontrakt §6 jako zadanie), a F12 nie dotyka plików F5.

## 2. Pytania na start

Brak. Wszystkie decyzje są w spec §12. Jedna sprawa do rozstrzygnięcia w kodzie, bez pytania, chyba że się nie da:

- **Podział zasad F5 na pola.** Spec §4.2: pole `thumbnail` dla `F5.thumbnail`, pole `inUse` dla `F5.inUse`, `F5.sameShot` i `F5.scenes`. Gdy F5 ma osobne `_RULES` dla scen, ich treść trafia na koniec wartości początkowej `inUse` pod nagłówkiem „Propozycje scen:”. Gdy w `_RULES` F5 jest coś, czego pilnuje kod (np. długość sceny), przenieś to do `_FIXED` i napisz o tym w podsumowaniu. Gdy podział zmieniałby sens zasad, zapytaj użytkownika.

## 3. Warianty zrównoleglenia

| | A. Jeden agent po kolei | B. Kontrakty, potem dwóch agentów (rekomendowany) | C. Trzech agentów od razu |
|---|---|---|---|
| Podział | – | kontrakty i strona startowa, potem serwer i ekran | silnik, zapis i historia, ekran |
| Konflikty | brak | małe: każdy plik ma jednego właściciela | silnik i zapis dzielą schematy i katalog obszarów |
| Czas | najdłuższy | krótszy o czas budowy ekranu | podobny do B, więcej scalania |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** ekran potrzebuje tylko widoku danych, akcji i danych do stanów makiety, a te powstają w fali 0. Serwer jest mały, ale dotyka silnika F0 i wszystkich zadań, więc lepiej, żeby robił go jeden agent.

## 4. Przebieg

```
Fala 0   A1 kontrakty              1 agent, potem review kontraktu (R1)
Fala 1   S1 silnik i zapis      ┐  2 agentów równolegle
         U1 strona (Grok 4.7)   ┘
Fala 2   scalenie                  koordynator
         R1 serwer, R2 ekran       2 recenzentów równolegle
         poprawki                  autor każdej części
         V1 sprawdzenie            1 agent, dev-stack z własną bazą
Fala 3   odbiór                    użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, R1, R2, V1 | Opus 5.5 | `wdrozenie.md` §2 |
| A1, S1 | Opus 5.5 (wyjątek z `wdrozenie.md` §2) | błąd w silniku zmienia prompt każdego płatnego wywołania AI albo kończy je płatnym „Błędem”, a błąd zapisu wersji gubi zasady bez śladu |
| U1 | Grok 4.7 (`delegate_task`, dostawca `cursor`, model `grok-4.7`) | zwykły kod ekranu. Wybór użytkownika 2026-12-17 zamiast Sonnet 5.5 z `wdrozenie.md` §2. Gdy model jest niedostępny, koordynator pyta użytkownika, nie zmienia go sam |

**Gałęzie.** Główna `feature/F12-zasady-ai` od aktualnego `main`, agenci `feature/F12-<część>`, każdy w osobnym worktree. Fala 1 powstaje z gałęzi głównej **po scaleniu A1**. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny>`, w nowym worktree `npm ci --prefer-offline`. Dwa `TEST_SLOT` z zakresu od orkiestratora: jeden dla A1, S1 i koordynatora po kolei, drugi dla U1.
- `typecheck`, `build`, `check` i testy int przez wspólną blokadę: `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady.
- Agenci uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki int. Pełne `npm run check` tylko koordynator.
- Jeden dev-stack z własną bazą (`scripts/dev-stack.sh up --own-db`), dopiero od fali 2. Najwyżej dwa na maszynie: sprawdź `docker ps`, cudzych nie zatrzymuj.
- **Bez płatnego AI.** Na dev nie ma płatnego klucza (decyzja użytkownika), a zasady i tak nie wymagają prawdziwego modelu: sprawdza się treść wiadomości wysłanej do Gateway. Testy int i V1 używają zamiennika Gateway z `tests/drivers/fakeServices.ts` przez `AI_GATEWAY_BASE_URL`.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi. `ai/` to `src/modules/ai/`, `silnik/` to `src/server/ai/`.

### Fala 0: A1, kontrakty

1. `silnik/types.ts`: pole `rules` w `AiTaskBase` (`area`, `fields: Record<klucz, { label, default }>`) i `system: string | ((rules: Record<string, string>) => string)` według spec §7.1. Typ `AiRulesArea`.
2. `silnik/schemas.ts`: `rulesVersion` w wersji propozycji i wpisie dziennika (`nullable`, czytane z domyślnym `null`, spec §6.3). Schematy `AiRulesVersion` z spec §6.1.
3. `ai/schemas.ts`: widoki strony (`AiRulesPageView`: obszary w kolejności z spec §4.2, obecna wersja albo „z kodu”, pola z treścią, `fromCode` i `default`, reguły stałe każdego zadania z miejscem `‹zasady: …›`; `AiRulesHistoryView`: lista wersji i treść wybranej), wejścia akcji z limitami (6000 znaków na pole, 200 na opis).
4. Puste, otypowane funkcje z błędem „not implemented”: `silnik/rules.ts` (`loadRules(area, fields)`), `ai/server/rules.ts` (`saveAiRules`, `restoreAiRules`), `getAiRulesPage` i `getAiRulesHistory` w `ai/server/queries.ts`. Akcje `saveAiRulesAction({ area, baseVersion, fields, note })` i `restoreAiRulesAction({ area, baseVersion, version })` w `ai/actions.ts` przez `createAction`.
5. `ai/fixtures.ts`: widok dla każdego stanu makiety (Obszar: 8 stanów, Historia: 3, Kopiuj dla agenta: 1). Nie wchodzi do produkcji.
6. Strona `src/app/admin-panel/settings/ai-rules/page.tsx` (`?area=titles`, domyślnie pierwszy obszar) z `requirePageUser()` i pusty komponent `ai/components/rules/AiRulesScreen.tsx`. Grupa „Ustawienia” z pozycją „Zasady AI” w `src/components/admin/AppSidebar.tsx`. Wpis strony w `tests/int/auth-matrix/policy.ts` (VERIFIED i ADMIN), reguły importu w `biome.json`, jeśli potrzebne.

Koniec: `npm run check` przechodzi, R1 sprawdził typy i zgodność z spec §6–§7, scalone. Późniejszą zmianę kontraktu robi koordynator i informuje obu agentów.

### Fala 1

| Agent | Zakres | Pliki |
|---|---|---|
| **S1. Silnik i zapis** | odczyt zasad i składanie `system`, `rulesVersion`, przepięcie zadań F2–F5, zapis, przywracanie, historia, odczyt strony, `ai-try --rules`, testy | `silnik/*`, `ai/server/*`, `ai/actions.ts`, `src/modules/drafts/server/titlesTask.ts`, `descriptionTasks.ts`, `parametersAi.ts`, pliki zadań F5, `tests/fixtures/ai/*`, `tests/support/aiPrompts.ts`, `tests/int/ai/*`, `scripts/ai-try.ts`, `docs/architecture.md` (sekcja AI), `docs/NOTES.md` |
| **U1. Strona** | ekran z makiety: obszary, pola, pasek zapisu, reguły stałe, historia w panelu bocznym, porównanie, przywracanie, kopiowanie, wszystkie stany | `ai/components/rules/*`, strona `settings/ai-rules` |

**S1, zasady:**

1. **Wywołanie** według spec §7.2. `loadRules` czyta `aiRules/{area}` w workerze tuż przed wywołaniem modelu. Brak dokumentu: wartości początkowe i `rulesVersion: 0`. Brak pola: wartość początkowa. Pole w dokumencie, którego nie ma w kodzie: pomijane. Błąd odczytu: stan „Błąd” bez wywołania modelu i zwolnienie rezerwacji (K5).
2. `buildTaskMessage(task, input, correction, rules)` jest jedynym miejscem składania `system`. Używają go worker, szacunek kosztu, testy promptów i `ai-try`. Szacunek nie może być niższy niż koszt przy pełnych polach (6000 znaków każde albo obecne zasady z bazy, do wyboru, z uzasadnieniem w podsumowaniu).
3. **Przepięcie zadań.** Stałe `_RULES` dostają nazwę `<NAZWA>_DEFAULT_RULES` z komentarzem z spec §7.1. Klucze i etykiety pól dosłownie z spec §4.2. `version` każdego przepiętego zadania rośnie o 1 (P6), snapshoty przez `UPDATE_PROMPTS=1`. Treść wiadomości z wartościami początkowymi musi być **identyczna** jak przed zmianą: diff starego i nowego pliku `.txt` każdego zadania pokazuje różnicę zero linii (K1).
4. **Test rejestru** (K17): to samo pole w kilku zadaniach obszaru ma tę samą etykietę i wartość początkową, a każdy klucz pola z spec §4.2 istnieje w kodzie.
5. **Zapis** według spec §6.2: transakcja, porównanie `baseVersion`, `versions/{n+1}` i nowy dokument obszaru, `changedFields` liczone na serwerze. Powtórzony zapis tej samej treści przez tę samą osobę z tą samą wersją bazową, gdy to ona zapisała `n+1` z tą treścią, zwraca sukces (spec §5, „Zapisywanie”). Konflikt to `AppError` z tekstem z makiety.
6. **Przywracanie** zapisuje treść wybranej wersji (albo wartości początkowe dla 0) jako nową wersję z `restoredFrom` i opisem „Przywrócono wersję N” / „Przywrócono wersję z kodu”.
7. `authorize`: VERIFIED i ADMIN. Autor w wersji to `uid` i nazwa z profilu.
8. **F10 jeszcze nie ma.** Obszar `replies` jest w enumie, ale bez zadań strona go nie pokazuje. F10 doda zadania z polami `tone` i `company` (spec §9).
9. `ai-try --rules <plik.json>` według spec §7.4. Plik spoza repozytorium.
10. W logach obszar i wersja, bez treści zasad.
11. `docs/NOTES.md`: notatka, że po pierwszym zapisie w panelu `_DEFAULT_RULES` nie zmienia produkcji (spec §11), i że zmiana zasad działającej funkcji to już panel, a nie droga ze starej F12.

**U1, zasady:**
- Teksty, układ i stany z makiety A dosłownie: nagłówek, opisy pól, licznik, znaczniki, pasek zapisu, komunikaty konfliktu i za długiego pola, okna przywracania i porzucenia zmian, powiadomienia (sonner). Komponenty z `src/components/ui`: `Textarea`, `Badge`, `Sheet`, `AlertDialog`, `Accordion` albo `details` dla reguł stałych, `Alert`.
- **Za długie pole:** czerwona ramka tylko na karcie pola, nie na samym polu tekstowym (decyzja użytkownika). `aria-invalid` zostaje.
- Widok różnic linii to nowy, mały komponent w `ai/components/rules/`. Bez nowej zależności: porównanie linii (LCS) w kilkudziesięciu liniach kodu, z jednym testem unit.
- Pytanie przy wyjściu ze strony z niezapisanymi zmianami (`beforeunload`) i własne okno przy zmianie obszaru w panelu.
- „Kopiuj dla agenta” buduje tekst w przeglądarce z widoku i obecnych pól, w układzie z makiety. Bez wywołania serwera.
- Strona serwerowa czyta przez `getAiRulesPage`, klient tylko formularz i panel historii. Historia ładowana przy otwarciu panelu (akcja albo strona z parametrem, wybór U1).

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `spec.md`, ten plik, a U1 także makietę), swoje kryteria z §6, polecenia z §4, zakazy z §9, reguły właściciela z `wdrozenie.md` §3 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy A1 może doprecyzować, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `rules` w zadaniu | `{ area: AiRulesArea, fields: Record<string, { label: string; default: string }> }` |
| `system` | `string` dla zadania bez `rules`, `(rules: Record<string, string>) => string` dla zadania z `rules` |
| `loadRules(area, fields)` | `{ version: number, values: Record<string, string> }`, `version: 0` bez dokumentu |
| `buildTaskMessage(task, input, correction?, rules?)` | bez `rules`: wartości początkowe |
| `rulesVersion` | `number \| null` w `aiProposals.versions[]` i `aiUsage` |
| `aiRules/{area}` i `versions/{n}` | spec §6.1–§6.2 |
| `saveAiRules(actor, { area, baseVersion, fields, note })` | `{ version }` albo `AppError` (konflikt, za długie pole, nieznane pole) |
| `restoreAiRules(actor, { area, baseVersion, version })` | `{ version }` albo `AppError` |
| `getAiRulesPage(actor, area)` | `AiRulesPageView` |
| `getAiRulesHistory(actor, area, version?)` | `AiRulesHistoryView` |

**Kryteria ze spec §8 i kto za nie odpowiada.** Testów mało: zachowanie silnika w int na zamienniku Gateway, reszta jedną tabelą przypadków.

| Agent | Kryteria | Testy |
|---|---|---|
| S1 | K1–K12, K16, K17 | int: wiadomość wysłana do zamiennika Gateway bez dokumentu, po zapisie, z brakującym polem, przy błędzie odczytu (K1–K6). int: zapis, konflikt, powtórzony zapis, za długie pole, przywracanie (K7–K10). Macierz uprawnień obejmuje akcje i stronę (K12). unit: test rejestru (K17). K11 porównanie: unit komponentu U1. K16 ręcznie |
| U1 | K11, K13–K15 | unit porównania linii. Reszta w V1 |

## 7. Scalenie, review, odbiór

**Scalanie** po kolei: S1, U1. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check`. Nie może zostać żadne „not implemented”, a `fixtures.ts` nie może być importowane poza testami.

| | Zakres |
|---|---|
| R1 (serwer) | treść wiadomości przed i po przepięciu identyczna dla każdego zadania; brak powrotu do kodu przy błędzie odczytu; rezerwacja nie niższa niż prawdziwy koszt; dwa zapisy naraz; powtórzony zapis; przywracanie wersji 0; stare wpisy bez `rulesVersion`; zasady nie trafiają do logów ani dziennika |
| R2 (ekran) | zgodność z makietą i tekstami, wszystkie stany, klawiatura i fokus (panel boczny, okna), pytanie przy wyjściu, oba motywy, czerwona ramka tylko na karcie |

**V1, sprawdzenie w aplikacji** na dev-stacku z własną bazą, przy 1280 i 1440 px, z Gateway zastąpionym przez zamiennik (`AI_GATEWAY_BASE_URL`), który zapisuje otrzymane wiadomości:
- wszystkie stany z przełącznika makiety. Stanów, których nie da się wywołać (konflikt, nowe pole z kodu), sprawdź na dwóch kartach i na `fixtures.ts`,
- zapis zasady w „Tytuły”, potem „Zaproponuj tytuły” w wersji roboczej: zamiennik dostał nową treść w `system`, a wersja propozycji ma `rulesVersion` równe zapisanej wersji,
- zmiana „Wszystkie teksty” zmienia wiadomość opisu sprzedażowego i zalet, a zmiana „Opis sprzedażowy” tylko jego,
- przywrócenie wersji z kodu i kolejne generowanie,
- konto VERIFIED zapisuje, konto bez roli nie wchodzi.

**Odbiór.** Użytkownik loguje się przez Google. We własnej bazie jego konto powstaje bez uprawnień, więc koordynator prosi o zalogowanie się, a potem ustawia temu kontu `role: "VERIFIED"` w bazie `e2e-*`.

Koordynator przekazuje w jednej wiadomości: adres dev-stacka, listę do przeklikania (zmiana i zapis, historia, porównanie, przywrócenie, kopiowanie, konflikt na dwóch kartach), tabelę kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), odstępstwa, drobne decyzje, ryzyka i listę z §8. Wprost pisze, że prawdziwy model nie dostał żadnego zapytania z zasadami z panelu.

Scalenie do lokalnego `main` robi orkiestrator po akceptacji.

## 8. Uruchomienie na produkcji (robi użytkownik, osobna decyzja)

1. Wdrożenie po wystawianiu, nigdy razem z nim w jednym kroku, chyba że użytkownik zdecyduje inaczej. Nowych zmiennych, kluczy, zależności, indeksów ani skryptów danych nie ma. Do pierwszego zapisu w panelu AI działa dokładnie tak jak przed wdrożeniem.
2. Otwórz „Ustawienia” → „Zasady AI”. Każdy obszar ma „Wersja z kodu”.
3. Pierwsza zmiana: mała, w jednym obszarze, z opisem w „Co zmieniono?”. Potem „Generuj ponownie” na wystawianym bucie i porównaj wynik.
4. Zła zmiana: „Historia” → „Przywróć”.
5. Orkiestrator usuwa z `wdrozenie.md` §3 wyjątek dla zmiany zasad przez agenta.

**Wycofanie kodu:** poprzednia wersja aplikacji ignoruje `aiRules` i wraca do treści z kodu. Zapisane zasady zostają w Firestore i wrócą po ponownym wdrożeniu.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne, produkcyjny Firebase, push i wdrożenie; płatne wywołania AI; zapis do wspólnej bazy dev; nowe zależności (także biblioteka do porównywania tekstu); zmiana reguł stałych `_FIXED`, schematów wyników, `check` i modeli; zmiana asercji w istniejących testach albo `skip`; `any`; rozszerzanie zakresu (AI w zakładce, próba w panelu, zasady per kategoria, testy A/B, statystyka wersji, osobne uprawnienia per obszar).

**Koordynator pyta użytkownika, gdy:** spec i makieta są sprzeczne, przepięcie zmienia treść wiadomości z wartościami początkowymi, zasady F5 nie dają się rozdzielić na pola bez zmiany sensu, kryterium nie da się spełnić, kod F0, F5 albo F10 wymaga zmiany zachowania spoza spec. Drugi agent pracuje dalej. Decyzje trafiają do spec §12.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: stan każdej części, gałąź, ostatni commit, otwarte pytania. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F12: zasady AI w panelu.

Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1). Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3 oraz implementation.md i spec.md
w docs/new-version/features/F12-instrukcje-ai/.
Zaakceptowana makieta: mockup/zasady-a.html w tym samym katalogu.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli któryś z 1–3 nie jest spełniony,
zatrzymaj się i napisz, czego brakuje.

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 (A1), dwóch agentów
równolegle (S1, U1), recenzenci i sprawdzenie w aplikacji.

Zgadzam się na:
- uruchamianie agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F12-*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i zamiennik AI Gateway
  zamiast prawdziwego modelu.

Nie zgadzam się na push, PR, wdrożenie, scalenie do main bez mojej akceptacji, płatne
wywołania AI ani zapis do wspólnej bazy dev.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Odbiór” w §7.
```
