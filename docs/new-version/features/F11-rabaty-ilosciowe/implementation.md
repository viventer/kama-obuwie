# F11. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-15: spec i makieta A zaakceptowane, kodu brak. F9 jest w `main`. F7 jest w trakcie: nazwy z niego pochodzą z gałęzi `feature/F7-wyroznienia`. Gdy kod w `main` nazywa coś inaczej, obowiązuje kod.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie: [spec.md](spec.md),
2. zachowanie Allegro: [api-notes.md](api-notes.md),
3. wygląd, teksty i układ: [makieta A](mockup/rabaty-a.html) z `rabaty-a.css` i `rabaty-a.js`,
4. struktura kodu: `docs/architecture.md` i `docs/testing.md`, potem kod w `main`,
5. podział pracy: ten plik.

Kod makiety pokazuje wygląd i teksty, nie jest wzorem kodu. Dane są wymyślone.

## 1. Warunki startu

Niespełniony warunek 1–3 = stop i informacja dla użytkownika.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | F9 jest w lokalnym `main` | pliki `src/server/background-actions/system-tasks.ts` i `src/modules/background-actions/server/system-tasks.ts` |
| 2 | F7 jest w lokalnym `main`: ścisłe pobieranie ofert i przełącznik | `fetchActiveOffers` w `src/integrations/allegro/promotions.ts`, pliki `src/components/ui/switch.tsx` i `alert.tsx` |
| 3 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 4 | Nikt inny nie zmienia `promotions.ts`, `src/modules/catalog/server/allegroCategories.ts` ani wspólnych plików z §5 | `git worktree list`, świeże gałęzie, `wdrozenie.md` §7. Kolizja: ustalić przez orkiestratora |

Warunek 2 nie zatrzymuje na stałe. Gdyby F11 miało wyprzedzić F7, decyduje użytkownik: ścisłe pobieranie trzeba wtedy napisać w F11, a F7 na nie przełączyć.

**Panel nie otworzy się bez połączenia z Allegro.** Na stacku z własną bazą token daje `scripts/dev-stack.sh allegro-token`. Kopia jest ważna kilka godzin, więc przed V1 i odbiorem trzeba ją odnowić. Innych kluczy F11 nie potrzebuje.

## 2. Pytania na start

Brak. Wszystkie decyzje są w spec §11. Nowe pytania tylko w przypadkach z §9.

## 3. Warianty zrównoleglenia

| | A. Jeden agent po kolei | B. Podstawy, potem dwóch agentów (rekomendowany) | C. Trzech agentów od razu |
|---|---|---|---|
| Podział | – | kontrakty i reguły, potem przebieg i strona | reguły, przebieg, strona |
| Konflikty | brak | małe: każdy plik ma jednego właściciela | duże: przebieg i strona zależą od reguł, których jeszcze nie ma |
| Czas | najdłuższy | krótszy o czas budowy strony | podobny do B, więcej poprawek |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** strona korzysta tylko z gotowego widoku danych i akcji, więc może powstawać obok przebiegu. Funkcja jest mała, dalszy podział dołożyłby tylko scalanie.

## 4. Przebieg

```
Fala 0   A1 podstawy i reguły     1 agent, potem review kontraktu (R1)
Fala 1   S1 przebieg           ┐  2 agentów równolegle
         U1 strona             ┘
Fala 2   scalenie                 koordynator
         R1 serwer, R2 ekran      2 recenzentów równolegle
         poprawki                 autor każdej części
         V1 sprawdzenie           1 agent, sandbox Allegro
Fala 3   odbiór                   użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, R1, R2, V1 | Opus 5.5 | `wdrozenie.md` §2 |
| A1, S1 | Opus 5.5 (wyjątek z `wdrozenie.md` §2) | błąd w regułach albo przebudowie ustawia zły rabat w całym sklepie na Allegro albo zostawia kategorie bez rabatu |
| U1 | Sonnet 5.5 | zwykły kod ekranu |

**Gałęzie.** Główna `feature/F11-rabaty-ilosciowe` od aktualnego `main`, agenci `feature/F11-<część>`, każdy w osobnym worktree. Fala 1 powstaje z gałęzi głównej **po scaleniu A1**. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny>`, w nowym worktree `npm ci --prefer-offline`. Potrzebne są dwa `TEST_SLOT` z zakresu od orkiestratora: jeden dla A1, S1 i koordynatora po kolei, drugi dla U1.
- `typecheck`, `build`, `check` i testy int przez wspólną blokadę: `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady.
- Agenci uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki int. Pełne `npm run check` tylko koordynator.
- Jeden dev-stack z własną bazą (`scripts/dev-stack.sh up --own-db`), dopiero od fali 2. Najwyżej dwa na maszynie: sprawdź `docker ps`, cudzych nie zatrzymuj.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi. `modul/` to `src/modules/quantity-discounts/`, `klient` to `src/integrations/allegro/quantity-discounts.ts`.

### Fala 0: A1, podstawy i reguły

1. `modul/schemas.ts`: ustawienia, dokument kategorii, wejścia akcji, typy widoku z §6.
2. Czyste funkcje z testami unit: `modul/plan.ts` (własność rabatów i wybór akcji, spec §4 i §4.1) i `modul/order.ts` (kolejność, spec §4.4, na `parseExternalId`, `cleanOldExternalId` i `normalizeSignature` z modułu `offers`).
3. `klient`: `fetchQuantityDiscounts` (oba typy, strony po 5000, kontrola `totalCount`, Zod), `createQuantityDiscount`, `deleteQuantityDiscount`. Odmowę rozpoznaje po `AllegroError.allegroErrors[].code`.
4. `categoryId` w `fetchActiveOffers` (`src/integrations/allegro/promotions.ts`), bez zmiany zachowania dla F7.
5. Nazwa kategorii z rodzicem („Damskie › Sandały”): funkcja w `src/modules/catalog/server/allegroCategories.ts`, eksport przez `queries.ts`. Nazwy zapamiętane w procesie. Błąd nazwy nie zatrzymuje przebiegu: wtedy nazwą jest numer kategorii.
6. `modul/server/store.ts`: odczyt i zapis Firestore, blokada w Redis (zajmij, przedłuż, zwolnij tylko swoją). Wzór skryptów: `src/modules/promotions/server/refresh.ts`.
7. Puste, otypowane funkcje z błędem „not implemented”: `modul/server/{run,rebuild}.ts`, `modul/server/service.ts`, `modul/server/queries.ts`. Akcje w `modul/actions.ts` przez `createAction`.
8. Route `src/app/api/jobs/quantity-discounts/route.ts` przez `qstashPostHandler`, wpisy `quantityDiscounts` w `AUTOMATIC_TASKS` i w `systemTasks` („Ponów” woła `startRun`), reguły importu w `biome.json` (wzór: wpisy F7), wyjątek w `tests/int/auth-matrix/policy.ts`, link „Rabaty ilościowe” w `AppSidebar.tsx` pod „Wyróżnienia”.
9. `modul/fixtures.ts`: widok dla każdego stanu makiety. Nie wchodzi do produkcji.
10. Strona `src/app/admin-panel/offers/quantity-discounts/page.tsx` z `requirePageUser()` i pusty komponent `modul/components/QuantityDiscountsScreen.tsx`.

Koniec: `npm run check` przechodzi, R1 sprawdził typy i reguły wyboru akcji, scalone. Późniejszą zmianę kontraktu robi koordynator i informuje obu agentów.

### Fala 1

| Agent | Zakres | Pliki |
|---|---|---|
| **S1. Przebieg** | przebieg, przebudowa, przywracanie, pominięte, zgłaszanie do F9, start z panelu, ustawienia, przejęcie, odczyt widoku | `modul/server/*`, `klient`, route zadania, `tests/int/quantity-discounts/*`, rozszerzenie `tests/drivers/fakeServices.ts` |
| **U1. Strona** | pasek ustawień, tabela, wszystkie stany, okna, odświeżanie w trakcie przebiegu | `modul/components/*`, strona `quantity-discounts` |

**S1, zasady:**

1. **Kolejność przy jednej kategorii** według spec §4.1: zamiar w Firestore → przedłuż blokadę → `DELETE` → przedłuż blokadę → `POST` → zapis. Nigdy `DELETE` bez zapisanego zamiaru.
2. Przebieg czyta Allegro i dokumenty od nowa przy każdym dostarczeniu. Nic nie przechodzi między dostarczeniami w pamięci ani w treści wiadomości poza `runId`.
3. Brak odpowiedzi na `POST` (`AllegroError.status === 0` albo 5xx): czekaj 5 s, pobierz rabaty i poszukaj pasującego do zamiaru. Znaleziony: zapisz. Nieznaleziony: kategoria nieudana, następne dostarczenie decyduje od nowa. Nie powtarzaj `POST` w tym samym przebiegu.
4. `DELETE` z 404 to sukces. `DELETE` bez odpowiedzi: pobierz rabaty i sprawdź. Gdy nadal jest, kategoria jest nieudana.
5. Odmowy według spec §4.2. Numery ofert z treści błędu bierz tylko wtedy, gdy są na wysłanej liście. `MultipackAlreadyDefinedException` nie jest powodem do pominięcia: ktoś właśnie założył rabat, kategoria jest nieudana, a następny odczyt pokaże go jako ręczny.
6. 429 i 5xx przy pobieraniu: błąd całego przebiegu, bez zmian.
7. Zajęta blokada: odpowiedź 500 bez `reportTaskFailure`. Błąd przebiegu: `reportTaskFailure` i 500. Wzór: `src/app/api/jobs/promotions-refresh/route.ts`, ale tam zajęta blokada daje 200. **Tu nie może**, bo po padnięciu serwera nikt by nie dokończył kategorii bez rabatu.
8. „Uruchom teraz”: wiadomość z `runId`, `retries: 3`, `timeout: "5m"`. Nie udało się wysłać: zwolnij blokadę i pokaż błąd.
9. „Przejmij”: lista `categoryId` z przeglądarki, rabaty czytane na nowo z Allegro. Nic innego z przeglądarki nie jest zaufane.
10. Najpierw odczyt ofert, potem rabatów: wznowiona oferta jest na liście aktywnych do 4 s wcześniej niż w rabacie.
11. Do Allegro idą aktywne oferty kategorii bez `blocked`. Listy z jedną ofertą nie wysyłaj nigdy (powstałby `MULTIPACK`): gdy po odmowach zostaje mniej niż 2, kategoria kończy bez rabatu i bez błędu, z zapisanymi `skipped`.
12. Każdy `POST` poprzedza `saveIntent` z listą, która naprawdę idzie. Po jednoznacznej odmowie usuń zamiar (`saveDiscounts` z pustym `promotionIds` i starą `acceptedOfferIds`). Rabat rozpoznany po zamiarze zapisz także przy akcji `none`.
13. Gdy kategoria, która miała oddać przeniesioną ofertę, nadal ma stary rabat (nieudany `DELETE` albo pominięta), nie ruszaj kategorii, która ją przejmuje: jest nieudana bez zmian na Allegro.
14. Przywracana lista zawiera tylko oferty aktywne w tej kategorii. Zamiana ofert między dwiema kategoriami kończy się wtedy w drugim dostarczeniu, a nie w pierwszym.
15. W logach liczby i numery kategorii, bez pełnych list ofert i bez obiektu błędu.

**U1, zasady:**
- Teksty, układ i stany z makiety A dosłownie, także nazwy dla czytnika ekranu i powrót fokusu po zamknięciu okna. Okna, tabela, przełącznik i pole z `src/components/ui`.
- Ustawienia renderują się od razu, tabela w `Suspense`. Błąd Allegro dotyczy tylko tabeli.
- Teksty kolumny „Następny przebieg” powstają z `planCategory`, nie z osobnej logiki.
- Podczas przebiegu strona odświeża się co 5 s przez `router.refresh()`, a serwer nie czyta wtedy Allegro. Odświeżanie kończy się razem z przebiegiem.
- Kolejność wierszy jest stała do ponownego wczytania strony.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, sekcje `docs/NOTES.md` o Allegro, `spec.md`, `api-notes.md`, ten plik, a U1 także makietę), swoje kryteria z §6, polecenia z §4, zakazy z §9, reguły właściciela z `wdrozenie.md` §3 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy A1 może doprecyzować, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `AllegroQuantityDiscount` | `id`, `kind` (`cross`, `single`), `percentage` (liczba), `forEachQuantity`, `offerIds` w kolejności, `createdAt`, `suspended` |
| `planCategories({ settings, categories, discounts, offers })` | wynik dla każdej kategorii w kolejności wykonania. Czysta funkcja, wspólna dla strony i przebiegu (K12) |
| `CategoryPlan` | `categoryId`, `activeOfferIds`, `owned` (rabaty zarządzane, także rozpoznane po zamiarze), `manual` (rabaty spoza systemu i numery innych kategorii, które obejmują), `skipped`, `uncovered` (aktywne poza rabatem), `action` |
| `action` | `none` z powodem (`up_to_date`, `excluded`, `manual`, `too_few`), `create`, `rebuild` z powodami (nowe oferty, procent, kilka rabatów, przeniesiona oferta), `remove`, `error` (ponad 1000 ofert) |
| `orderOffers(offers)` | lista identyfikatorów według spec §4.4 |
| `QuantityDiscountsSettingsView` | ustawienia, `lastRun`, `running` |
| `QuantityDiscountsTableView` | kategorie z nazwami i `CategoryPlan`, liczba zmian według rodzaju, albo `{ error }` z polskim powodem |
| Akcje panelu | `setAutomation({ enabled })`, `setPercentage({ percentage })`, `setCategoryExcluded({ categoryId, excluded })`, `takeOver({ categoryIds })`, `startRun()` |
| `runQuantityDiscounts(actor, { runId?, trigger })` | `trigger`: `night` albo `panel`. Noc przy wyłączonym automacie: `skipped`. Zajęta blokada: wyjątek `RunBusyError`. Nieudane kategorie: wyjątek z gotowym powodem, po zapisaniu `lastRun` |

Wiadomość z harmonogramu nie ma treści, więc brak `runId` znaczy `night`.

**Kryteria ze spec §8 i kto za nie odpowiada.** Testów jest mało: przypadki jednej reguły w jednej tabeli.

| Agent | Kryteria | Testy |
|---|---|---|
| A1 | K2, K7, K9 (wybór akcji), K11, K12, K14 | unit: jedna tabela dla `planCategories`, jeden test kolejności |
| S1 | K1, K3, K4, K5, K6, K8, K10, K13 | int na route zadania z podpisaną wiadomością (`tests/support/qstash.ts`). K4: przerwanie po `DELETE` i zgubiona odpowiedź na `POST`. K13 pokrywa istniejąca macierz uprawnień |
| U1 | K9 i K12 na ekranie | bez testów komponentów, sprawdza V1 |

Zamiennik Allegro w `tests/drivers/fakeServices.ts` dostaje rabaty z regułami z `api-notes.md`, których pilnują testy: jedna oferta w jednym rabacie, odmowa dla nieaktywnej, brak `PUT`, odpowiedź zgubiona po wykonaniu. Nic więcej.

## 7. Scalenie, review, odbiór

**Scalanie** po kolei: S1, U1. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check`. Nie może zostać żadne „not implemented”, a `fixtures.ts` nie może być importowane poza testami.

| | Zakres |
|---|---|
| R1 (serwer) | przerwanie po każdym kroku przebudowy; dwa przebiegi naraz; blokada, która wygasła w trakcie; niepełna lista ofert; przywracanie, gdy oferty skończyły się w międzyczasie; rabat ręczny nietknięty; kategoria bez rabatu zawsze zgłoszona; podpis QStash |
| R2 (ekran) | zgodność z makietą i tekstami, wszystkie stany, klawiatura i fokus, liczba odczytów Allegro podczas przebiegu, oba motywy |

**V1, sprawdzenie w aplikacji** na dev-stacku z własną bazą, przy 1280 i 1440 px.

**Uwaga, wspólny sandbox.** Przebieg obejmuje **wszystkie** aktywne oferty konta, także oferty testowe innych wątków. Dlatego:
1. Najpierw wznów własne oferty `[TEST F11]` z `api-notes.md` (do 11, nie twórz nowych bez potrzeby) i otwórz stronę. Automat zostaje wyłączony.
2. Wyłącz w tabeli każdą kategorię, w której są cudze aktywne oferty, i potwierdź w oknie „Uruchom teraz”, że zmiany dotyczą tylko Twoich kategorii.
3. Gdy cudza oferta jest w kategorii 19912 albo 5547, nie uruchamiaj przebiegu i zapytaj koordynatora.
4. Między krokami sprawdzaj listę od nowa: inny wątek mógł coś wystawić.

Do sprawdzenia:
- pierwsze uruchomienie, potem drugie bez zmian: w logu zero `POST` i `DELETE`,
- zakończenie i wznowienie oferty, nowa oferta, zmiana procentu i powrót, wyłączenie kategorii,
- rabat założony przez API poza systemem: w jednej kategorii do przejęcia i na obie kategorie, którego nie da się przejąć,
- restart kontenera aplikacji w trakcie przebiegu i ponowne dostarczenie wiadomości,
- błędny adres API Allegro w kontenerze: błąd na stronie, wpis w „Akcjach w tle”, który znika po udanym przebiegu,
- każdy stan z przełącznika makiety. Stanów, których nie da się wywołać, sprawdź na `fixtures.ts`.

Po testach usuń rabaty i zakończ oferty.

**Odbiór.** Użytkownik loguje się przez Google. We własnej bazie jego konto powstaje bez uprawnień, więc koordynator prosi o zalogowanie się, a potem ustawia temu kontu `role: "VERIFIED"` w bazie `e2e-*`. Przed odbiorem odnawia token Allegro.

Koordynator przekazuje w jednej wiadomości: adres dev-stacka, przygotowane oferty (nowa oferta poza rabatem, ręczny rabat do przejęcia, kategoria do wyłączenia) i listę do przeklikania, tabelę kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), odstępstwa, drobne decyzje, ryzyka i listę z §8.

Scalenie do lokalnego `main` robi orkiestrator po akceptacji.

## 8. Uruchomienie na produkcji (robi użytkownik, osobna decyzja)

1. Wdrożenie. Automat jest wtedy wyłączony, więc nic się nie zmienia.
2. Otwórz „Oferty” → „Rabaty ilościowe”. Sprawdź liczbę kategorii i czas ładowania. To pierwszy pomiar na prawdziwych danych.
3. Wyłącz kategorie, które mają nie mieć rabatu, **zanim** cokolwiek przejmiesz.
4. Usuń w Allegro rabaty obejmujące kilka kategorii. Potem „Przejmij wszystkie”.
5. Sprawdź kolumnę „Następny przebieg” i kliknij „Uruchom teraz” w dzień, gdy możesz patrzeć.
6. Na Allegro obejrzyj jedną ofertę: czy rabat jest widoczny, jakie oferty są pokazane i w jakiej kolejności.
7. W panelu Upstash dodaj harmonogram QStash na `POST /api/jobs/quantity-discounts`: `CRON_TZ=Europe/Warsaw 0 3 * * *`, 3 ponowienia, bez treści.
8. Włącz automat na stronie. Rano sprawdź wynik i „Akcje w tle”.

**Wycofanie:** wyłącz automat. Rabaty na Allegro zostają i można je zmieniać ręcznie.

Nowych zmiennych, kluczy ani zależności nie ma.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne, produkcyjny Firebase i konto Allegro, push i wdrożenie; zmiana cudzych ofert i rabatów na sandboxie; zapis do wspólnej bazy dev; `getAllAllegroOffers`; nowe zależności; zmiana asercji w istniejących testach albo `skip`; `any`; rozszerzanie zakresu (osobny procent na kategorię, wykluczanie modeli, historia przebiegów, e-mail).

**Koordynator pyta użytkownika, gdy:** spec i makieta są sprzeczne, Allegro działa inaczej niż w `api-notes.md`, trzeba zmienić dane w Firestore względem spec §5, kryterium nie da się spełnić, kod F7 lub F9 wymaga zmiany zachowania. Drugi agent pracuje dalej. Decyzje trafiają do spec §11.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: stan każdej części, gałąź, ostatni commit, otwarte pytania, stan ofert testowych na sandboxie. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F11: rabaty ilościowe na Allegro.

Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1). Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3 oraz implementation.md, spec.md
i api-notes.md w docs/new-version/features/F11-rabaty-ilosciowe/.
Zaakceptowana makieta: mockup/rabaty-a.html w tym samym katalogu.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli któryś z 1–3 nie jest spełniony,
zatrzymaj się i napisz, czego brakuje.

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 (A1), dwóch agentów
równolegle (S1, U1), recenzenci i sprawdzenie w aplikacji.

Zgadzam się na:
- uruchamianie agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F11-*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro
  (scripts/dev-stack.sh allegro-token),
- wznowienie własnych ofert [TEST F11] na sandboxie Allegro (najwyżej 12) i rabaty wyłącznie
  na nich, według §7. Po testach usuń rabaty i zakończ oferty.

Nie zgadzam się na push, PR, wdrożenie, scalenie do main bez mojej akceptacji, konto
produkcyjne Allegro ani zmianę cudzych ofert i rabatów.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Odbiór” w §7.
```
