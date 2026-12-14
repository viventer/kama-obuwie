# F9. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-11: spec i makieta D zaakceptowane, kodu brak. Refaktor (etapy 1–5) jest w lokalnym `main`. Ścieżki niżej sprawdzono na etapie 4. Jeśli etap 5 coś przeniósł, obowiązuje nowe miejsce.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie: [spec.md](spec.md),
2. wygląd, teksty i układ: [makieta D](mockup/akcje-d.html) i [plan-d.md](plan-d.md),
3. struktura kodu: `docs/architecture.md` i `docs/testing.md`, potem kod w `main`. Starsze dokumenty refaktoru odradzały postęp na element i własne ponowienia. **F9 je zastępuje** decyzją użytkownika,
4. podział pracy: ten plik.

Warianty A, B i C są odrzucone, nie wzoruj się na nich. Szkic układu w spec §3.3 nie jest projektem.

## 1. Warunki startu

Niespełniony warunek 1–3 = stop i informacja dla użytkownika.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Etap 5 refaktoru jest w lokalnym `main`. Ustala reguły importów i zmienia te same pliki: `biome.json`, macierz uprawnień, route pobierania zamówień, `useRunAction` | jest `docs/architecture.md`, a `git branch --merged main` pokazuje `refactor/stage-5` |
| 2 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 3 | Nikt inny nie zmienia plików z §5, zwłaszcza synchronizacji ofert i GMC | `git worktree list`, świeże gałęzie. Naprawa synchronizacji to osobny wątek właściciela (`docs/NOTES.md`) |

**Panel nie otworzy się bez połączenia z Allegro** (`src/app/admin-panel/layout.tsx` odsyła do łączenia konta). Na stacku z własną bazą daje je `scripts/dev-stack.sh allegro-token`: kopię tokenu ważną najwyżej kilka godzin, więc przed V1 i odbiorem trzeba ją odnowić. Innych kluczy F9 nie potrzebuje.

## 2. Pytania na start

Brak. Wszystkie decyzje są w spec §10. Nowe pytania tylko w przypadkach z §9.

## 3. Warianty zrównoleglenia

| | A. Jeden agent po kolei | B. Trzech agentów (rekomendowany) | C. Pięciu agentów |
|---|---|---|---|
| Podział | – | silnik, zakładka, wskaźnik z zadaniami automatycznymi | osobno silnik, pilnowanie, lista, okna, wskaźnik |
| Konflikty | brak | małe: każdy plik ma jednego właściciela | duże: silnik i pilnowanie zmieniają te same skrypty Redis, lista i okna ten sam stan |
| Czas pracy agentów | 9–12 h | **6–8 h** | 6–8 h |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** ekran i silnik dzielą się czysto na kontrakcie. Więcej agentów nie pomaga, bo ciężkie testy idą po kolei, a wynik scala jedna osoba. Czasy to szacunek, nie pomiar.

## 4. Przebieg

```
Fala 0   A1 podstawy             1 agent, potem review kontraktu (R1)
Fala 1   S1 silnik            ┐
         U1 zakładka          ├  3 agentów równolegle
         P1 wskaźnik i reszta ┘
Fala 2   scalenie                koordynator
         R1 serwer, R2 ekran     2 recenzentów równolegle
         poprawki                autor każdej części
         V1 sprawdzenie          1 agent
Fala 3   odbiór                  użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, A1, S1, R1 | Opus 5.5 | kontrakt, równoległość i ponawianie: błąd tutaj oznacza później podwójne opłaty w F7 i etykietach |
| U1, P1, R2, V1 | Sonnet 5.5 | |

**Gałęzie.** Główna `feature/F9-akcje-w-tle` od aktualnego `main`, agenci `feature/F9-<część>`, każdy w osobnym worktree. Fala 1 powstaje z gałęzi głównej **po scaleniu A1**. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny, 0..15>`, w nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez wspólną blokadę: `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady.
- Agenci uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki int. Pełne `npm run check` i E2E tylko koordynator.
- Działa **jeden** dev-stack z własną bazą (`scripts/dev-stack.sh up --own-db`), na gałęzi głównej: w fali 0 dla A1, potem od fali 2. Skrypt bez argumentu też podnosi stack, więc informacji szukaj przez `info`. Pamięć Dockera jest ograniczona (`docs/dev-stack.md`): przed `up` sprawdź, co już działa, i nie zatrzymuj cudzych stacków bez pytania.
- `TEST_SLOT` nie może się powtarzać między agentami ani z `DEV_SLOT` innych działających worktree (`.env`).
- **E2E czyści bazę `e2e-*` i Redis stacka**, razem z akcjami testowymi i kontami. Uruchamiaj je przed przygotowaniem danych do V1 i odbioru, nie po.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi.

**Dwa miejsca w kodzie**, bo moduły mogą zależeć od siebie tylko w jedną stronę:

| Skrót | Katalog | Co zawiera | Kto importuje |
|---|---|---|---|
| `silnik/` | `src/server/background-actions/` | zapis w Redis, zlecanie, wykonanie elementu, pilnowanie, zgłaszanie awarii zadań. Nie zna żadnej funkcji | każdy moduł i route'y synchronizacji |
| `modul/` | `src/modules/background-actions/` | rejestr operacji, akcje panelu, odczyty, zakładka, wskaźnik | tylko `src/app`. Komponenty także strony funkcji |

Funkcja (np. F7) zleca akcję przez `silnik/service.ts` i eksportuje swoją operację z `server/service.ts` swojego modułu. Rejestr w `modul/server/operations.ts` importuje te operacje. Dzięki temu nie ma cyklu ani odwróconej zależności.

### Fala 0: A1, podstawy

Najpierw sprawdź na dev-stacku, bo na tym stoi reszta, i zapisz wynik w `tech-notes.md` w tym katalogu:
- czy `redis.eval` ze skryptem Lua działa przez lokalne API Redis (dev-stack i `tests/infra`), także przy kilku kluczach,
- czy QStash przyjmuje razem `flowControl`, `delay` i wysyłkę wielu wiadomości jednym żądaniem (`batchJSON`). Typy SDK na to pozwalają, dokumentacja tego nie mówi. Gdy lokalny `qstash dev` czegoś nie obsługuje, zapisz to i nie opieraj na tym poprawności, tylko szybkość.

Potem:

1. `silnik/types.ts`: typy z §6, bez kodu. Ekran importuje z niego tylko typy (`import type`).
2. `silnik/store.ts`: jedyne miejsce, które dotyka kluczy z spec §5.3. Skrypty Lua: utwórz akcję z blokadami, zajmij element, zapisz wynik, zatrzymaj, uruchom pominięte, ponów, oznacz jako załatwione, usuń stare. Zmiana stanu elementu, licznika, stanu akcji i blokady zawsze w jednym skrypcie, według tabeli przejść ze spec §5.2. Testy int, w tym równoległe.
3. `modul/fixtures.ts`: dane z `mockup/f9.js` i początku `akcje-d.js` w kształcie typów, dla wszystkich stanów makiety. Nie wchodzą do produkcji.
4. Puste, otypowane funkcje z błędem „not implemented”: `silnik/{errors,service,run-item,watchdog,system-tasks}.ts`, `modul/server/{operations,service,queries}.ts`.
5. `modul/schemas.ts` (wejścia akcji) i `modul/actions.ts` (§6) przez `createAction`. `GET src/app/api/background-actions/route.ts` z `guardRoute`. Worker `POST src/app/api/jobs/background-actions/route.ts` przez `qstashPostHandler`, woła tylko `modul/server/service`. Wpisy w `tests/int/auth-matrix/policy.ts`, jeśli macierz po etapie 5 ich wymaga.
6. Strona `src/app/admin-panel/background-actions/page.tsx` z `requirePageUser()`.
7. Puste komponenty `modul/components/list/ActionsView.tsx` i `modul/components/indicator/BackgroundActions.tsx`, ten drugi osadzony w `src/app/admin-panel/layout.tsx`. Link „Akcje w tle” w `src/components/admin/AppSidebar.tsx`.

Koniec: `npm run check` przechodzi, R1 sprawdził typy i skrypty Lua, scalone. Późniejszą zmianę kontraktu robi koordynator i informuje wszystkich.

**Odczyt stanu to wyjątek od `docs/architecture.md`**, która każe panelowi używać tylko akcji. Przeglądarka wysyła akcje serwera po kolei, więc zawieszone odpytywanie wstrzymałoby kliknięcia pracownika. A1 dopisuje ten wyjątek do `docs/architecture.md` razem z opisem `silnik/` i `modul/`. Wszystkie zmiany stanu idą normalnie: akcja przez `createAction` i `useRunAction`.

### Fala 1

| Agent | Zakres | Pliki |
|---|---|---|
| **S1. Silnik** | zlecenie, worker, automatyczne próby, `verify`, zatrzymanie, uruchomienie pominiętych, ponawianie, „Wykonało się” z numerem, pilnowanie, sprzątanie po 7 dniach, operacja testowa ze skryptem | `silnik/{errors,service,run-item,watchdog}.ts`, `modul/server/{operations,service,queries,test-operation}.ts`, `scripts/background-actions-demo.ts`, testy |
| **U1. Zakładka** | sekcje, filtry, szukanie, pas akcji, wiersz sprawy, wiersz wspólnego powodu, udane i pominięte po rozwinięciu, „Ułóż listę”, okna (zatrzymanie, ponowienie z ostrzeżeniem, numer), stany strony | `modul/components/list/*`, strona `background-actions` |
| **P1. Wskaźnik i zadania automatyczne** | wskaźnik, podgląd, komunikaty, odpytywanie z przerwami, liczba przy linku w menu; zgłaszanie awarii synchronizacji | `modul/components/indicator/*`, `modul/hooks/useBackgroundActions.ts`, `layout.tsx`, `AppSidebar.tsx`, `silnik/system-tasks.ts`, 3 route'y synchronizacji niżej, testy |

**S1, zasady:**

1. **Kolejność przy jednym elemencie:** zajmij (zapis „w toku” z terminem 5 min, to jest zamiar) → gdy poprzednia próba nie ma znanego wyniku: `verify` → `perform` → zapisz wynik. Zajęcie nieudane, bo element ma inny stan albo termin jeszcze trwa: odpowiedz 200 i nic nie rób.
2. **Jedna wiadomość działa najwyżej 4 min.** Cloud Run domyślnie przerywa żądanie po 5 min, a `apphosting.yaml` tego nie zmienia (dokumentacja, 2026-12-11). Operacja dostaje `AbortSignal` na 4 min.
3. **Klasyfikacja błędu:** `DataError` → od razu „Nieudany” z powodem i miejscem poprawki. `RetryableError`, czyli pewność, że operacja się nie wykonała (np. 429) → następna próba. Każdy inny wyjątek, przerwanie i padnięcie workera → wynik nieznany, czyli `verify`.
4. **`verify` mówi „nie wiadomo”:** operacja bezpieczna do powtórzenia → następna próba. Operacja z `repeatRisk` → „Wymaga sprawdzenia”, nigdy automatyczna powtórka.
5. Następna próba to nowa wiadomość z opóźnieniem 60 s, potem 300 s. Własne ponowienia QStash (`retries: 3`) służą tylko temu, żeby wiadomość dotarła. Wynik operacji zawsze daje odpowiedź 200.
6. `deduplicationId` działa w QStash tylko 10 min, więc chroni przed podwójną wysyłką, ale nie przed podwójnym wykonaniem. Przed nim chroni wyłącznie zajęcie elementu.
7. Zapis akcji jest przed wysłaniem wiadomości. Gdy wysyłka się nie uda, akcja zostaje, a wiadomości dośle pilnowanie. Pracownik nie widzi błędu.
8. **Pilnowanie** co 15 min: elementy „w toku” po terminie i „czeka” albo „ponawianie” po czasie dostają nową wiadomość. Nadmiarowa jest nieszkodliwa. Akcja bez żadnego postępu przez 1 h kończy niewykonane elementy jako nieudane z błędem przejściowym, a niepewne jako „Wymaga sprawdzenia”.
9. Równoległość z `flowControl`: klucz to rodzaj akcji, liczba z definicji operacji. Funkcja zna limity swojej usługi.
10. Ręczne ponowienie zaczyna liczyć próby od nowa i zawsze zaczyna od `verify`. Odpowiedź „wykonane” kończy element jako udany bez wykonywania. Po „Nie wykonało się, ponów” odpowiedź „nie wiadomo” nie zatrzymuje, bo zdecydował pracownik. Kto zdecydował, trafia do elementu i do `perform`, żeby funkcja zapisała to u siebie.
11. Powody błędów przed zapisem: najwyżej 300 znaków, bez e-maili i numerów telefonów. Do logów przez `logError`, nigdy obiekt błędu.
12. **Operacja testowa** jest w rejestrze tylko poza produkcją. Wynik wynika z klucza elementu: udany, przejściowy, błąd danych, wspólny błąd danych, niepewny, wolny, przerwany, wymagający numeru. Skrypt zleca akcję z wybraną liczbą i rodzajem elementów oraz wybranym autorem, tylko na lokalnym stacku z bazą `e2e-*`. Wzór uruchamiania: `rebuild-sales-daily` w `package.json`. Skrypt i operacja zostają w repozytorium, bo przydadzą się przy F1 i F7.

**U1, zasady:**
- Teksty, układ i zachowanie z makiety D dosłownie, także nazwy dla czytnika ekranu i przenoszenie fokusu. Kod makiety nie jest wzorem, w szczególności ręczne rysowanie HTML.
- Kolejność listy żyje w stanie ekranu i zmienia się tylko po „Ułóż listę”, zmianie filtra albo wejściu na stronę (K18).
- `ActionBlock` to jeden komponent pasa z wierszami, z tytułem i rozwinięciem jako propsami. Użyje go karta modelu w F1 i strona F7, więc nie może zależeć od filtrów zakładki.
- Dane udanych elementów dociągane po rozwinięciu i przy szukaniu, nie przy każdym odczycie.
- Wspólny powód: grupowanie po `fix.key` i treści powodu, od 2 elementów, jako czysta funkcja z testem unit.

**P1, zasady:**
- Przerwy w odczycie według spec §5.4, jeden hook dla całego panelu. Zakładka i wskaźnik nie odpytują osobno.
- Komunikat powstaje z porównania dwóch kolejnych odczytów: moja akcja trwała, a już nie trwa. Po wejściu do panelu zakończone wcześniej akcje nie dają komunikatu.
- Komunikat przez `sonner` (`toast.custom`), bez zmiany `useToast`, z którego korzysta reszta aplikacji.
- **Zadania automatyczne:** `reportTaskFailure` i `reportTaskSuccess` w `api/sync/allegro-offers/worker`, `api/sync/gmc/availability/worker` i `api/sync/allegro-orders`. Awaria: w istniejącym `catch` i tam, gdzie zadanie kończy się stanem `error` (w GMC także, gdy `result.success` jest fałszywe). Sukces: tylko po udanym końcu całości. Licznik powtórzeń rośnie raz na przebieg, nie na ponowienie wiadomości. Przebieg ofert i GMC rozpoznaje `jobId` ze stanu synchronizacji, a pobieranie zamówień: każde wywołanie. „Ponów” (rejestr w `modul/server/operations.ts`, dopisuje go S1 według ustaleń P1) uruchamia zadanie od nowa: oferty przez `startAllegroSync`, GMC i zamówienia przez wiadomość QStash do istniejących route'ów `api/sync/gmc/availability` i `api/sync/allegro-orders`. Odmowę, np. „Synchronizacja jest już w toku”, pokazuje jako komunikat.
- Błąd samego zgłoszenia jest tylko logowany i nie może zmienić wyniku synchronizacji. **Nie naprawiaj przy okazji synchronizacji**: znane błędy z `docs/NOTES.md` są odłożone przez właściciela.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, właściwe sekcje `docs/NOTES.md`, `spec.md`, ten plik, `tech-notes.md`, a U1 i P1 także makietę D z CSS i JS oraz `plan-d.md`), swoje kryteria z §6, polecenia z §4, zakazy z §9, obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy pól A1 może doprecyzować, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `ActionSummary` | id, rodzaj, tytuł, autor (id i imię z `users`, a gdy go brak, początek e-maila; dla zadań „System”), początek, koniec, stan, liczniki według stanu elementu, przycisk wyniku (tekst, adres), kto i kiedy zatrzymał albo załatwił, liczba powtórzeń dla zadań automatycznych |
| Stan akcji | trwa, nieudana, udana, zatrzymana, załatwiona ręcznie |
| `ActionItem` | klucz, nazwa, opis, grupa, zdjęcie, link, stan, powód, `fix` (`key`, tekst przycisku, link), ostrzeżenie z tekstem przycisku, link do usługi i treść ostrzeżenia o powtórce, nazwa usługi w odmianach `check.serviceIn` („w InPost”) i `check.serviceFrom` („z InPostu”) (2026-12-14), czy trzeba podać numer i jaki, próby, czas następnej próby, kto ponowił, kto teraz załatwia (`claimedBy`), link i opis wyniku |
| Stan elementu | czeka, w toku, ponawianie, udany, udany z ostrzeżeniem, błąd danych, błąd przejściowy, wymaga sprawdzenia, pominięty |
| `BackgroundOperation` | `type`, `label` (do filtra „Rodzaj”), `settings` (Zod, ustawienia wybrane przy zleceniu), `perform(item, context)`, `verify(item, context)` → wykonane z wynikiem, niewykonane albo nie wiadomo, `parallelism`, opcjonalnie `itemNoun` (formy dla 1, 2–4 i 5+, 2026-12-14), `repeatRisk` (z `serviceIn` i `serviceFrom`), `confirmManually`, `resolveWarning`, `onFinished` |
| `context` | kto zlecił, ustawienia akcji, `AbortSignal`, numer próby, kto wybrał „Nie wykonało się, ponów” |
| Wynik `perform` | link i opis wyniku, opcjonalnie ostrzeżenie z tekstem przycisku. Błędy: `DataError(reason, fix)` i `RetryableError(reason)` |
| `startBackgroundAction(actor, operation, { id, title, items, result? })` | identyfikator nadaje przeglądarka. Powtórzone zlecenie z tym samym identyfikatorem zwraca istniejącą akcję. Element zablokowany przez inną akcję: `CONFLICT` z nazwą elementu i nic się nie zaczyna. To samo przy ponawianiu |
| `getActiveItems(type)` | które elementy są teraz w trakcie, dla stron funkcji |
| `GET /api/background-actions` | podsumowania, `labels` i `nouns` (rodzaj → `itemNoun`, 2026-12-14). Z `?items=1` także nieudane i trwające elementy. Z `?id=` komplet elementów jednej akcji |
| Akcje panelu | `retryItems`, `retryFailed`, `confirmItem` (z numerem albo bez), `resolveWarning`, `stopAction`, `runSkipped`, `markResolved`, `searchItems` |
| `reportTaskFailure(key, { title, reason, runId })`, `reportTaskSuccess(key)` | jeden wpis na zadanie |

**Kryteria ze spec §6 i kto za nie odpowiada.** Zgodnie z `docs/testing.md` testów jest mało: kilka testów int silnika, w których przypadki jednej reguły są w jednej tabeli. Wygląd i zachowanie ekranu sprawdza V1, bez testów komponentów.

| Agent | Kryteria |
|---|---|
| A1 | K3 (równoległe zajęcie i podwójne zlecenie), K10, K17 |
| S1 | K1, K2, K4, K5, K6, K7, K8, K9, K16 (z operacją testową) |
| U1 | K2, K8, K11, K15, K18 |
| P1 | K12, K13, K14 |

Testy silnika wysyłają podpisane wiadomości wprost do route'a (`tests/support/qstash.ts`), a opóźnienia sprawdzają na zapisanym czasie następnej próby, bez czekania. Jeden test E2E (U1): akcja testowa z jednym nieudanym elementem, ponowienie, wynik bez przeładowania strony.

## 7. Scalenie, review, odbiór

**Scalanie** po kolei: S1, P1, U1. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check` i E2E. Nie może zostać żadne „not implemented”, a `fixtures.ts` nie może być importowane poza testami.

| | Zakres |
|---|---|
| R1 (serwer) | podwójne wykonanie: dwie wiadomości, dwie osoby, worker przerwany w każdym kroku, spóźniona wiadomość po ręcznym ponowieniu, zatrzymanie w trakcie zajmowania; liczniki równe sumie elementów; akcja, która nigdy się nie kończy; blokada, która nie puszcza; podpis QStash; dane osobowe w Redis i logach; operacja testowa niedostępna na produkcji |
| R2 (ekran) | zgodność z makietą D i tekstami, klawiatura i fokus, zmiana danych w tle, liczba odczytów na minutę w każdym wierszu spec §5.4, brak wpływu na sklep i strony poza panelem |

**V1, sprawdzenie w aplikacji** na dev-stacku z własną bazą, przy 1280 i 1440 px, w obu motywach, na akcjach z operacji testowej:
- każdy stan z przełącznika makiety D. Wyjątek: ekran „Wystawianie modelu”, bo kartę modelu buduje dopiero F1. Tu V1 sprawdza `ActionBlock` z kolorami jako grupami w zakładce,
- zamknięcie karty w trakcie i powrót, dwie osoby naraz (drugie konto w bazie `e2e-*`, sesja jak w `tests/e2e/support/auth.ts`), restart kontenera aplikacji w trakcie akcji, zatrzymany i wznowiony lokalny QStash,
- akcja na 100 elementach: czas, liczba poleceń Redis z logu `[redis-commands]`, płynność listy,
- wymuszona awaria pobierania zamówień, np. chwilowo błędny adres API Allegro w kontenerze: wpis na liście, po udanym przebiegu znika. Synchronizacji ofert **nie uruchamiaj**: potrafi wyzerować stany na wspólnym sandboxie (`docs/NOTES.md`). Jej zgłaszanie, tak jak GMC, sprawdzają testy int.

**Odbiór.** Użytkownik loguje się przez Google. We własnej bazie jego konto powstaje przy pierwszym logowaniu bez uprawnień, więc koordynator prosi o zalogowanie się, a potem ustawia temu kontu `role: "VERIFIED"` w bazie `e2e-*`. Przed odbiorem odnawia token Allegro.

Koordynator przekazuje w jednej wiadomości: adres dev-stacka, gotowe akcje testowe (jedna z nich zlecona „przez” użytkownika, żeby zobaczył komunikat) i listę do przeklikania, tabelę kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), odstępstwa, drobne decyzje, ryzyka i listę z §8.

Scalenie do lokalnego `main` dopiero po akceptacji. W tym samym commicie: opis podłączania operacji w `docs/architecture.md` (dla F1, F1b, F6 i F7), poprawka kontraktu w `implementation.md` F7, jeśli nazwy się zmieniły, i poprawka notatki „Panel nie wie o nieudanej aktywacji oferty”, jeśli się zdezaktualizuje. **Wdrożenie na produkcję nie należy do tego zadania.**

## 8. Uruchomienie (robi użytkownik, osobna decyzja)

1. W panelu Upstash, przy bazie Redis sklepu, sprawdzić, że **Eviction** jest wyłączone. Włączone mogłoby usuwać stan akcji i sesje.
2. Nowych zmiennych, kluczy ani harmonogramów nie ma.
3. Do czasu F7 i F1 w zakładce będą tylko nieudane zadania automatyczne. To jest zgodne z planem.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne, produkcyjny Firebase, push i wdrożenie; operacje na sandboxach Allegro i InPost poza pobraniem zamówień z §7; zapis do wspólnej bazy dev; zmiana istniejących kolekcji Firestore i kluczy Redis; nowe zależności; zmiana asercji w istniejących testach albo `skip`; `any`; rozszerzanie zakresu. **Nie należą do F9:** podłączanie istniejących akcji (ceny, etykiety, statusy), wystawianie, wyróżnienia, naprawa synchronizacji, powiadomienia e-mail, ustawienia.

**Koordynator pyta użytkownika, gdy:** spec i makieta są sprzeczne, QStash albo Redis działa inaczej, niż zakłada §5 i nie da się tego obejść wewnątrz modułu, trzeba zmienić kontrakt w sposób widoczny dla F1 albo F7, kryterium nie da się spełnić. Pozostali agenci pracują dalej. Decyzje trafiają do spec §10.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: stan każdej części, gałąź, ostatni commit, otwarte pytania. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F9: wspólny moduł i zakładkę „Akcje w tle”.

Jesteś koordynatorem. Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md oraz
docs/new-version/features/F9-akcje-w-tle/implementation.md i spec.md.
Zaakceptowana makieta: mockup/akcje-d.html w tym samym katalogu.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli któryś nie jest spełniony (np. etap 5
refaktoru nie jest jeszcze w main), zatrzymaj się i napisz, czego brakuje.

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 (A1), trzech agentów
równolegle (S1, U1, P1), recenzenci i sprawdzenie w aplikacji.

Zgadzam się na:
- uruchamianie agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F9-*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro
  (scripts/dev-stack.sh allegro-token),
- pobranie zamówień z sandboxa Allegro do tej własnej bazy, żeby sprawdzić zgłaszanie awarii.

Nie zgadzam się na push, wdrożenie ani scalenie do main bez mojej akceptacji.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Odbiór” w §7.
```
