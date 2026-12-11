# Review gałęzi `refactor/stage-1` przed merge do `main`

Data: 2026-12-10. Zakres: `git diff main...HEAD` (merge-base `d75b4bc`, HEAD `8c37e78`, 139 plików, +9881 linii).

**Zatwierdzone przez właściciela 2026-12-11:** cała lista oraz D1a, D2a, D3a, D4a, D5a. Przed merge robimy wszystko oprócz R18, R20, R23 i R24.

## 1. Werdykt

**Jeszcze nie scalać.** Merge przejdzie bez konfliktów (`git merge-tree` czysty), kod aplikacji to mały diff, a testy są zielone. Dwie rzeczy blokują:

1. **R1:** webhook P24 nadal odpowiada 200, gdy padnie odczyt z Firestore. Potwierdzenie prawdziwej płatności może przepaść. Hotfix miał zamknąć właśnie ten typ błędu (B20).
2. **R7:** `npm run test:e2e` ma na sztywno adres, bazę i kontener **innego worktree**. Po merge każdy, kto uruchomi E2E, wyczyści cudzą bazę e2e, zrobi `FLUSHALL`, zrestartuje cudzy kontener i przetestuje cudzy kod.

Główne słabości siatki testów:

- **Za dużo testów.** Jest ich 368, proponuję 96.
- **87 z 205 zielonych testów `int` (42%) potwierdza istniejący błąd**, a nie działanie aplikacji. 79 z nich to macierz auth.
- **Część testów nie wykryje regresji, którą ma wykrywać:** QStash (R12), awaria weryfikacji P24 (R3).
- **Sandbox w większości nie testuje naszego kodu.** Sterowniki wołają API Allegro, InPost, GMC i P24 własnym kodem, z pominięciem funkcji aplikacji (R10).
- **Brakuje testów najważniejszych ścieżek:** opłaconego zamówienia P24 (`UNPAID → NEW`), zakupu w przeglądarce i cofnięcia statystyk po usunięciu zamówienia.

## 2. Liczby: teraz i propozycja

| Warstwa | Testy teraz | Testy docelowo | Linie teraz | Linie docelowo (szacunek) |
|---|---:|---:|---:|---:|
| unit | 146 | **55** | 1352 | ~650 |
| int | 205 (w tym macierz 161) | **32** | 1642 | ~950 |
| sandbox | 10 | **5** | 122 | ~80 |
| e2e | 7 | **4** | 567 (69 testy, 498 wsparcie) | ~380 |
| **Razem testy** | **368** | **96** | 3683 | ~2060 |
| `tests/drivers` | | | 1566 | ~650 |
| `tests/support` + `fixtures` + `infra` | | | 1374 | ~1000 |
| `scripts/test` + `own-db.ts` | | | 1128 | ~750 |

`unit` i `int` policzone z raportów JSON z uruchomienia, `sandbox` i `e2e` z plików (nieuruchamiane).

### 2.1 Unit: ocena plików

| Plik (`tests/unit/…`) | Teraz | Cel | Co zostaje, co usunąć |
|---|---:|---:|---|
| `helpers/prices` | 21 | 9 | Zostaje: najniższa cena z 30 dni (3, wymóg prawny), próg promocji (1), historia cen: dopisanie i przycięcie (2), cena DTC z zapasem AL1 (1), mikros GMC (1), procent (1). Usunąć: etykiety (wygląd), klucze przedziałów (pokrywa `url`), mediana, cena psychologiczna, przedziały filtrów, `isProductPriceInRange` (pokrywa `applyFilters`) |
| `helpers/externalId` | 13 | 5 | Zostaje: parsowanie rozmiaru, zakresu i braku rozmiaru w jednej tabeli, wiele znaczników, legacy, round-trip, `cleanOld`. Reszta to warianty |
| `helpers/sizes` | 9 | 2 | Zostaje: dopasowanie zakresu, widoczny zakres kategorii. Resztę pokrywają `facets` i `applyFilters` |
| `helpers/store` | 8 | 3 | Zostaje: progi godzinowe, święto, święto ruchome. Usunąć komunikaty (wygląd) i asercję utrwalającą błąd B24 |
| `helpers/titles` | 8 | 2 | Po jednym na funkcję, przypadki w tabeli wewnątrz testu |
| `listingFilters/applyFilters` | 8 | 4 | Zostaje: rozmiar, kategoria i kolor, cena OR/AND, sortowanie |
| `listingFilters/url` | 8 | 3 | Zostaje: round-trip, obce parametry, śmieciowy URL |
| `listingFilters/normalizeColor` | 8 | 1 | Jedna tabela |
| `helpers/allegroOffers` | 7 | 3 | Zostaje: usuwanie parametrów, podmiana zmiennych, opis. Usunąć test utrwalający B23 |
| `helpers/signature` | 7 | 2 | Zostaje: rozbicie podpisu i zamrożony hash legacy |
| `lib/search/ranking` | 7 | 3 | Zostaje: rozpoznanie intencji, podbicie intencją, remis na korzyść dostępnych |
| `lib/search/synonyms` | 6 | 2 | Obie strony synonimu, tagi |
| `listingFilters/facets` | 6 | 2 | Zostaje: kategorie z licznikami, rozmiary z dostępnością |
| `server-actions/helpers` | 5 | 2 | Zostaje: format numeru z cyfrą kanału, `isValidSKU`. Usunąć test z mockiem `Math.random` |
| `offers/helpers/offers` | 5 | 2 | Cztery komunikaty o brakach w jednym teście |
| `assortment/.../allegroParameters` | 4 | 3 | Usunąć `getColorVariantName` |
| `helpers/availability` | 4 | 1 | Wybór klucza w jednym teście. Znika test sortowania |
| `listingFilters/extractAttributes` | 4 | 2 | |
| `helpers/datetime` | 3 | 2 | |
| `helpers/text` | 3 | 0 | Usunąć plik, pokrywają go synonimy i ranking |
| `helpers/orders` | 2 | 1 | |
| **nowy** `helpers/p24Sign` | 0 | 1 | Stały wektor podpisu (R3) |

Co tracimy: warianty brzegowe (pusty tekst, `null`), etykiety i drobne funkcje cenowe. Błąd w nich będzie widoczny i tani w naprawie. Ochrona pieniędzy, powiązań z Allegro i wyszukiwania zostaje.

### 2.2 Int: ocena plików

| Plik (`tests/int/…`) | Teraz | Cel | Decyzja |
|---|---:|---:|---|
| `auth-matrix/matrix` | 161 | 7 | Przepisać na pętle (R12) |
| `auth-matrix/allegro-status` (B18) | 1 | 1 | Zostaje |
| `sessions/session` | 11 | 6 | Zostaje: login z rolą, pierwsze logowanie daje UNVERIFIED i FORBIDDEN, VERIFIED kontra ADMIN, zły token, wylogowanie, wygasła lub unieważniona sesja. Usunąć: brak sesji (macierz), `/me`, ciasteczko bez rekordu |
| `_smoke/sessionRefresh` | 3 | 1 | Przenieść do `sessions/`. Zostaje udane odświeżenie, dwa pozostałe dublują `session.test` |
| `_smoke/tokenRefresh` | 3 | 1 | Przenieść do `sessions/`. Zostaje prawdziwa wymiana w emulatorze. Znika kontrola, że produkcja ignoruje zmienną emulatora (temat B26) |
| `_smoke/known-bug` | 3 | 0 | B2 wchodzi do testu QStash. Fixture'y i tak sprawdza każdy test |
| `_smoke/env`, `isolation-a/b` | 4 | 0 | Testy samej infrastruktury. `assertIntEnv` i tak działa przy starcie każdego pliku, a izolacja czeka sztywne 1,5 s |
| `catalog/store-catalog` | 2 | 1 | Scalić |
| `catalog/product-delete` (B12) | 1 | 1 | Zostaje |
| `checkout/cod`, `cart-price`, `address` (B27) | 3 | 3 | Zostają |
| `stats/sales-daily` | 1 | 0 | Te same asercje co `cod` |
| `offers/al1-preserves-al2` | 1 | 1 | Zostaje, chroni dane historyczne |
| `orders/delete` (B1) | 1 | 2 | Dodać cofnięcie `salesDaily` (R15) |
| `orders/response` (B9) | 1 | 0 | Utrwala kontrakt sprzeczny z kodem klienta (D3) |
| `orders/validation` (B3) | 2 | 1 | Zostaje brak stanu |
| `p24/register` | 2 | 2 | Zostają |
| `p24/status` | 2 | 3 | Poprawić (R3), dodać sukces z ponowieniem (R2) |
| `search/store-search` | 3 | 2 | Usunąć ranking, pokrywa go unit |

### 2.3 Macierz auth: czy 161 przypadków ma sens

**Chroni coś ważnego.** Przed hotfixem endpointy panelu nie miały żadnej autoryzacji. Kontrola, że każdy nowy endpoint musi dostać wpis w polityce, powinna zostać.

**Osobny test na endpoint nie daje dodatkowej ochrony.** Ten sam efekt daje pętla, która zbiera niezgodności i wypisuje listę winnych. Sam test statyczny (grep za `guardRoute`) byłby słabszy, bo nie pokaże, czy guard działa przed odczytem danych.

**Dziś macierz ma też dziury:**

- Nie sprawdza **ról**. Po cięciu `b4b701b` żaden test nie wykryje trasy panelu, która wpuści konto UNVERIFIED, czyli każdego, kto zalogował się przez Google. Podział `ADMIN` / `ADMIN_OR_VERIFIED` w `policy.ts` jest martwym opisem.
- 73 wpisy B11/B15 to ten sam błąd opisany 73 razy.
- Testy QStash nie wykryją usunięcia weryfikacji podpisu (R12).

### 2.4 Sandbox i E2E

| Plik | Teraz | Cel | Decyzja |
|---|---:|---:|---|
| `sandbox/p24/access`, `methods` | 2 | 1 | Zastąpić rejestracją transakcji przez `registerTransaction` |
| `sandbox/inpost/*` | 3 | 1 | `createInpostShipment` i `getInpostShipmentLabel` z aplikacji. Usunąć organizację i geowidget |
| `sandbox/allegro/me` | 2 | 1 | Zostaje `/me`. Lista pól tokenu sprawdza skrypt, który sam to już sprawdza |
| `sandbox/allegro/offer` | 1 | 0 | Usunąć (D2) |
| `sandbox/gmc/product` | 1 | 1 | Przez `insertProductsToGoogleMerchantCenter` |
| `sandbox/resend/send` | 1 | 1 | Zostaje, jako jedyny wysyła przez kod aplikacji |
| `e2e/home`, `listing`, `product` | 4 | 2 | Jeden test kategorii, jeden pełny zakup COD (R8) |
| `e2e/admin-gate` | 2 | 1 | Usunąć test 401, dubluje macierz |
| `e2e/orders` | 1 | 1 | Zostaje |

## 3. Długość plików

| Plik | Linie | Co zrobić |
|---|---:|---|
| `scripts/dev-stack/own-db.ts` | 642 | Zmniejszyć do ~350 przez usunięcie martwego kodu (R18). Dzielenie na pliki nic nie da |
| `tests/drivers/integrations/allegro.ts` | 515 | Do ~40: zostaje `/me`, reszta to własna implementacja wystawiania ofert (R10) |
| `scripts/dev-stack.sh` | 365 | Zostawić |
| `scripts/test/allegro-token-lease.ts` | 337 | Do ~250: `util.parseEnv` z Node zamiast własnego parsera, bez podwójnych kontroli |
| `tests/drivers/integrations/inpost.ts` | 272 | Do ~60 (R10) |
| `tests/int/auth-matrix/policy.ts` | 245 | Lista danych, nie dzielić. Skróci się do ~170 po R12 |
| `tests/unit/helpers/prices.test.ts` | 205 | Skróci się po cięciu. Nie dzielić |
| `tests/int/auth-matrix/matrix.test.ts` | 191 | Do ~90 (R12) |
| `tests/drivers/integrations/gmc.ts` | 180 | Do ~90. Kontrolę konta testowego **zostawić** |
| `tests/support/env/sandbox.ts` | 168 | Do ~70 (R11) |
| `tests/drivers/auth.ts`, `tests/support/route.ts` | 155, 152 | `auth.ts` zostawić. Z `route.ts` usunąć `serveRoutes` (R16) |
| `tests/int/auth-matrix/discover.ts` | 150 | Do ~80: prostsze wykrywanie `use server` |

## 4. Lista poprawek

Grupy A–F mają rozłączne pliki, więc można je robić równolegle. Każdy agent od razu tłumaczy na angielski pliki swojej grupy (R21). Grupa G idzie na końcu.

### Grupa A: płatności P24
Pliki: `app/api/p24/**`, `helpers/p24Sign.ts`, `server-actions/p24.ts`, `tests/int/p24/**`, `tests/drivers/p24.ts`, `tests/unit/helpers/p24Sign.test.ts`

**R1. Błąd Firestore w webhooku kończy się odpowiedzią 200** · *blokuje merge* · S
- `app/api/p24/status/route.ts:163-166`.
- Zewnętrzny `catch` zwraca 200 także wtedy, gdy rzuci odczyt zamówienia (linie 68-72). P24 uzna powiadomienie za dostarczone, a opłacone zamówienie zostanie jako nieopłacone. 200 dostaje też niepoprawny JSON.
- Poprawka: niepoprawne dane → 400, każdy nieoczekiwany błąd → 503. Dodatkowo log w linii 74 wypisuje całe zamówienia z danymi klientów (zastane), zostawić samo ID.

**R2. Ścieżka „zapłacono” nie ma żadnego testu, a podpis nie był sprawdzony na prawdziwym powiadomieniu** · *przed merge, bezwzględnie przed wdrożeniem* · M
- Hotfix odrzuca powiadomienia ze złym podpisem. Jeśli nasz sposób liczenia różni się od P24 choćby kolejnością pól, **wszystkie** płatności dostaną 400. Kolejność zgadza się z opisem w `p24Schemas.ts`, ale to tylko dokumentacja.
- Komentarz w `tests/int/p24/status.test.ts:54-55` twierdzi, że sukces jest testowany w sandboksie. To nieprawda: sandbox P24 tylko odczytuje metody i dostęp.
- Poprawka: (a) jedna ręczna płatność w sandboksie na dev-stacku **z kodem tej gałęzi**, wynik do `LOG.md`; (b) test int: poprawne powiadomienie → `COMPLETED` i `NEW`, drugie identyczne nic nie zmienia. P24 zastępuje lokalny serwer HTTP, co jest wyjątkiem od zasady „bez mocków” (D1).

**R3. Test awarii P24 przejdzie także przy zepsutym podpisie** · *przed merge* · S
- `tests/int/p24/status.test.ts:67` sprawdza tylko `>= 400` i `INITIATED`. Odrzucony podpis daje 400 i `INITIATED`, więc test byłby zielony, gdyby webhook odrzucał wszystko. Do tego test i aplikacja liczą podpis tą samą funkcją.
- Poprawka: wymagać dokładnie 503, a w teście złego podpisu dokładnie 400. Dodać test unit ze stałym, wpisanym hashem.

**R4. Równoległe zapisy transakcji P24 mogą się nadpisać** · *przed merge* · M
- `register/route.ts:103-116` i `status/route.ts:118-133` czytają zamówienie, wołają P24 przez sieć i zapisują **całą** tablicę ze starego odczytu.
- Skutki: dwa kliknięcia „zapłać” gubią jeden `sessionId` i jego płatność dostanie 400; „zapłać ponownie” w trakcie webhooka cofa `COMPLETED` do `INITIATED`; dwa równoległe powiadomienia wysyłają dwa maile. Problem zastany, hotfix go nie zamyka.
- Poprawka: po odpowiedzi P24 zapis w `runTransaction`, który na nowo czyta zamówienie i dopisuje lub zmienia tylko jedną transakcję. W rejestracji ponownie sprawdzić `UNPAID`. W webhooku nie zmieniać na `NEW` zamówienia, które nie jest już `UNPAID` (dziś płatność przywraca zamówienie anulowane).

**R5. Błąd wysyłki maila wygląda jak awaria P24 i mail przepada** · *przed merge* · S
- `status/route.ts:133-159`: mail jest w tym samym `try` co weryfikacja. Gdy Resend padnie, zamówienie jest już `COMPLETED`, odpowiedź to 503, a ponowione powiadomienie kończy się w linii 89 bez maila.
- Poprawka: osobny `try/catch` na mail z własnym logiem, odpowiedź 200.

**R6. Brak `P24_CRC` oznacza podpis pustym kluczem** · *przed merge* · S
- `status/route.ts:44` używa `process.env.P24_CRC ?? ""`. Bez sekretu każdy może policzyć poprawny podpis. Ryzyko ogranicza późniejsza weryfikacja w P24, ale powinno to być odrzucane. Testy int dziś na tym polegają.
- `p24Sign.ts:34-41` podstawia wymyślone wartości za brakujące pola, a treść nie przechodzi przez Zod, choć schemat istnieje. Podpis podany jako liczba rzuca wyjątek, który kończy się odpowiedzią 200.
- Poprawka: brak CRC → błąd i 503; `TransactionNotificationDataSchema` z wymaganymi polami podpisu, bez wartości domyślnych; sterownik testowy ustawia własne CRC.

### Grupa B: E2E
Pliki: `tests/e2e/**`, `playwright.config.ts`, `scripts/test/e2e.sh`, `scripts/test/run.sh`

**R7. E2E wskazuje na sztywno inny worktree** · *blokuje merge* · M
- `tests/e2e/support/constants.ts:1-13`, `playwright.config.ts:14`, `lease.ts:29` (slot `"4"`): port 21040, baza `e2e-refactor-stage-1`, kontener `kama-obuwie-firestore-e2e-own-database-2`.
- Skutki: opisane w werdykcie. Dodatkowo gałąź `t3/firestore-e2e-own-database-2` stoi dziś na `d18a128`, czyli **bez hotfixa P24 i cen**. Jeśli stack działa z tego worktree, na co wskazuje nazwa, wyniki E2E w `LOG.md` nie potwierdzają tego kodu.
- Poprawka: port, nazwę kontenera i slot brać z `.env` bieżącego worktree, bazę z `.env.local`, resztę nazw wyliczać z ID bazy. Odmowa, gdy baza nie pasuje do `^e2e-` albo stack nie należy do tego worktree. Po poprawce powtórzyć E2E.

**R8. Brakuje najważniejszej ścieżki: zakupu** · *przed merge* · M
- PLAN §5 wymienia ją pierwszą. Obecne testy sprawdzają głównie, że strony się otwierają.
- Poprawka, 4 testy: zakup COD (produkt → koszyk → checkout → podziękowanie → zamówienie w panelu), kategoria, panel bez sesji, panel bez przekierowania na `allegro-connect`. Zakup musi podać numer mieszkania (B27). Seed powinien nadać kategorii stałe ID, bo `/listing/category-1` zależy dziś od licznika.

**R9. Dzierżawa tokenu rozpoznaje wynik po polskich komunikatach** · *przed merge* · S
- `lease.ts` i `probe-lease.ts` (113 linii) uruchamiają drugi proces i dopasowują tekst wyrażeniami regularnymi. Tłumaczenie komunikatów to zepsuje.
- Poprawka: usunąć `probe-lease.ts`, w `lease.ts` zostawić uruchomienie skryptu i sprawdzenie kodu wyjścia (~15 linii). `e2e.sh` scalić z `run.sh e2e`, który ma blokadę slotu i kontrolę Node, a dziś jest nieużywany.

### Grupa C: sandbox
Pliki: `tests/sandbox/**`, `tests/drivers/integrations/**`, `tests/support/env/**`

**R10. Testy sandbox nie testują naszego kodu** · *przed merge* · L
- `allegro.ts` sam buduje i wysyła ofertę, `inpost.ts` i `p24.ts` nie importują nic z aplikacji, `gmc.ts` używa tylko pomocniczych nazw i logowania. Zepsucie `createInpostShipment` albo `registerTransaction` niczego nie zaczerwieni.
- W `allegro.ts` nie uruchamia się też kod kończenia i aktywacji ofert (linie 385-478), bo oferta jest zawsze nieaktywna.
- Poprawka: 5 testów z §2.4 przez funkcje aplikacji. Ok. 750 linii mniej.
- Uwaga: opłaconej przesyłki InPost nie da się anulować (`LOG.md`: 400), więc każdy przebieg zostawia jedną w sandboksie, a `retry: 1` może zostawić dwie. Dla tego testu wyłączyć retry.

**R11. Każdy test sandbox zależy od tokenu Allegro** · *przed merge* · M
- `tests/support/env/sandbox.ts:157-167` pobiera token przed **każdym** plikiem, także P24, InPost, GMC i Resend. Gdy tokenowi zostało mniej niż 45 minut, pada cała warstwa.
- Własna blokada plikowa (linie 64-131) istnieje tylko dlatego, że wszystkie projekty czyszczą wspólny emulator. Przejmowanie blokady po martwym procesie ma wyścig.
- Poprawka: czyszczenie i dzierżawa tylko dla projektu `allegro`, blokada do usunięcia. Wspólne zmienne emulatora z `int.ts` i `sandbox.ts` do jednej funkcji. Usunąć podmianę ID projektu w `guards.ts`.

### Grupa D: testy int
Pliki: `tests/int/**` (bez `p24`), `tests/drivers/*.ts` (bez `p24.ts`), `tests/fixtures/**`, `tests/support/**` (bez `env`)

**R12. Macierz auth: 161 → 7 testów, zamknięcie dziur** · *przed merge* · M
- **Fałszywie zielone testy QStash:** `matrix.test.ts:184-190` używa `knownBug` z oczekiwanym 401. `knownBug` przechodzi przy każdej innej odpowiedzi, więc usunięcie weryfikacji podpisu i odpowiedź 200 też dałyby zielony test. To samo dotyczy B2.
- `matrix.test.ts:152` pomija timeout i wyjątek, więc przy błędzie trasy test przechodzi.
- Poprawka, 7 testów:
  1. polityka i kod zawierają te same wpisy,
  2. brak `use server` w środku pliku,
  3. trasy chronione bez sesji → 401,
  4. trasy chronione z rolą UNVERIFIED → 403, a tylko-ADMIN z rolą VERIFIED → 403,
  5. chronione akcje bez sesji → `UNAUTHORIZED`,
  6. lista akcji bez ochrony (B11, B15, B29) równa się **dokładnie** zapisanej liście: nowa luka i naprawiona luka dają czerwony test,
  7. QStash bez podpisu i ze złym podpisem → 401 lub 403.
- Każdy test zbiera niezgodności i wypisuje ich ID. Usunąć `auth-matrix/known-bug.ts` (kopia helpera z powodu jednej litery w ID).

**R14. Przyciąć pozostałe testy int według §2.2** · *przed merge* · M
- Katalog `_smoke` znika. Nieaktualne komentarze: `cod.test.ts:31` (B7 już naprawione), `_smoke/known-bug.test.ts:12` (opisuje 500, jest 403).

**R15. Brak testu cofnięcia sprzedaży** · *przed merge* · S
- PLAN §5 wymienia `deleteOrderReversingSale`. Test B1 sprawdza tylko dostępność.
- Poprawka: po usunięciu zamówienia `salesDaily` wraca do zera.

**R16. Martwy kod we wsparciu testów** · *przed merge* · S
- `serveRoutes` z pomocnikami (`route.ts:85-152`), `getRevalidations`, `revalidateTag` i `headers()` w shimach (aplikacja używa tylko `revalidatePath` i `cookies`).
- Reporter `known-bugs.ts` i `sandboxGap`: po R12 zostaje 5 znanych błędów, a ich ID widać w tytułach. `jose` służy jednemu testowi, wystarczy HMAC z `node:crypto`.

### Grupa E: testy unit
Pliki: `tests/unit/**` (bez `p24Sign`)

**R17. Przyciąć 146 → 54 testy według §2.1** · *przed merge* · M

### Grupa F: skrypty i infrastruktura
Pliki: `scripts/dev-stack/**`, `scripts/dev-stack.sh`, `scripts/test/{allegro-token-lease.ts,check-no-skip.sh,infra.sh}`, `tests/infra/**`, `vitest.config.ts`, `.gitignore`, `package.json`, `tsconfig.json`

**R18. Odchudzić `own-db.ts`** · *może poczekać* · M
- Obsługa `fieldOverrides`, indeksów wektorowych i gęstości (linie 380, 443-520) nie ma danych: plik indeksów ma 3 zwykłe indeksy i 0 nadpisań. Komendy `wipe` nikt nie woła. Kontrola IAM tylko wypisuje log.

**R19. `up` bez flagi po cichu wraca do wspólnej bazy** · *przed merge* · S
- `dev-stack.sh`: `setup` nadpisuje `.env.local`, a ID bazy zachowuje tylko `up --own-db`. Zwykłe `up` po restarcie przełącza stack na `(default)`, wspólną dla wszystkich.
- Poprawka: zachować istniejące `e2e-*` albo przerwać z komunikatem. `allegro-token` powinien sam brać slot z `.env`. `prune` zostawia bazy `e2e-*`, powinien przynajmniej je wypisać.

**R20. Drobiazgi infrastruktury** · *może poczekać* · S
- `emulator.Dockerfile:11-15`: końcowe `|| true` ukrywa błąd **całego** łańcucha, łącznie z instalacją `firebase-tools`.
- Profil `qstash` w `compose.yaml` nie jest nigdzie uruchamiany i używa `latest`. Wpis `.test-*.lock` w `.gitignore` jest nieaktualny.
- `--configLoader runner` jest przestarzały. Domyślny `bundle` działa (sprawdzone dla `unit`).

**R23. Błąd typów w testach zatrzyma build aplikacji** · *może poczekać* · S
- `tsconfig.json` obejmuje `tests/**`, a `next build` sprawdza cały ten zakres. Poprawka: osobny `tests/tsconfig.json`, a `npm run typecheck` sprawdza oba.

### Grupa G: język i dokumentacja

**R21. Polski w nowym kodzie** · *przed merge* · M, w ramach grup A–F

Liczby przybliżone (skrypt po polskich znakach i słowach). Komentarze liczone jako bloki, tytuły jako napisy w kodzie.

| Katalog | Pliki | Komentarze | Tytuły testów | Komunikaty i logi |
|---|---:|---:|---:|---:|
| `tests/unit` | 21 | 14 | 125 | 0 |
| `tests/int` | 25 | 27 | 68 | 25 + 21 opisów w `policy.ts` |
| `tests/support` | 16 | 54 | 0 | 35 |
| `tests/drivers` | 14 | 41 | 0 | 59 |
| `tests/e2e` | 13 | 10 | 7 | 26 |
| `tests/sandbox` | 9 | 0 | 11 | 1 |
| `tests/fixtures` | 6 | 9 | 0 | 0 |
| `scripts/dev-stack/own-db.ts` | 1 | 0 | 0 | 38 |
| `scripts/test` (`allegro-token-lease.ts`, `check-no-skip.sh`) | 2 | 5 | 0 | ok. 23 |
| `vitest.config.ts` | 1 | 2 | 0 | 0 |
| **Razem** | **108** | **~162** | **~211** | **~228** |

- **Kod aplikacji dodany na gałęzi:** 3 polskie komentarze: `status/route.ts:156-157` i dwa bloki w `helpers/p24Sign.ts`.
- **Zostaje po polsku:** dwa komunikaty w `register/route.ts:57,63`, asercje na tekstach sklepu, nazwy parametrów Allegro, frazy wyszukiwania, kolory i kategorie.
- Identyfikatory są po angielsku.
- Poza zakresem: ok. 425 linii starszych polskich komentarzy w kodzie aplikacji.
- Przyczyna: `stage-1-test-infra.md` §3 kazał pisać tytuły po polsku. Trzeba zmienić tę regułę, inaczej problem wróci.

**R22. Dokumentacja sprzeczna z kodem** · *przed merge* · S
- `stage-1-test-infra.md`: status „projekt do akceptacji, nic nie jest zaimplementowane”; opis CI, `tests/support/ids.ts` i `sandbox-leftovers.ts`, których nie ma.
- `PLAN.md`: B4, B7, B20, B21, B25 bez oznaczenia naprawy; §5 i §6 nadal mówią o stagingu i GitHub Actions.
- `docs/dev-stack.md`: `--own-db` opisane jako odłożone, `dev.env` zamiast `.env.dev`.
- Brak krótkiej instrukcji uruchamiania testów w `README.md`.

**R24. Przygotowanie do Next 16** · *może poczekać* · S
- `next lint` znika w Next 16, a korzysta z niego `npm run check` (planowane w 2.2).
- Shimy obejmują to, czego używa aplikacja. Przy wejściu `updateTag` albo `revalidateTag` z dwoma argumentami trzeba je rozszerzyć.

*(Numer R13 pominięty, treść weszła do R12.)*

### Co jest w porządku

- Handlery tras, asynchroniczne `params` i `cookies()` zgodne z Next 15.5.7. W nowym kodzie nie ma `any`.
- `computeP24Sign` słusznie trafił poza plik `"use server"`. Porównanie podpisu jest odporne na pomiar czasu.
- Cena pozycji i statystyki liczą się z ceny DTC po stronie serwera, test to potwierdza.
- Oba szwy (odbiorca maili, odświeżanie tokenu) nie zmieniają produkcji.
- Guardy chronią przed zapisem do `(default)` i prawdziwych usług. Sprzątanie Allegro i GMC dotyka tylko własnych danych.
- Nie ma przypadkowo dodanych plików ani sekretów w diffie.

## 5. Decyzje dla Ciebie

**D1. Test opłaconego zamówienia P24.** Prawdziwa weryfikacja wymaga zapłaty w przeglądarce.
- a) **Lokalny serwer udający P24 w jednym teście int oraz jedna ręczna płatność w sandboksie przed wdrożeniem (rekomendacja).** Wyjątek od zasady mocków, ale to ścieżka, na której zarabiasz.
- b) Tylko ręczna płatność. Bez mocka, ale regresja w refaktorze przejdzie niezauważona.
- c) Automatyczna płatność w E2E. Najwierniejsza, ale zależna od strony P24 i krucha.

**D2. Test wystawiania oferty na Allegro.**
- a) **Usunąć teraz, napisać przez kod aplikacji w etapie 4A (rekomendacja).** Do tego czasu wystawianie sprawdzasz ręcznie.
- b) Przepisać od razu na `postIndividualAllegroOffer`. Rozmiar L, opóźni merge.
- c) Zostawić. 500 linii utrzymania bez ochrony aplikacji.

**D3. Odpowiedź checkoutu (B9).** Zaakceptowany kontrakt `{ id, number }` odcina `order.summary.totalToPay`, którego używa pomiar zakupów.
- a) **Docelowo `{ id, number, totalToPay }`, test dopiero ze zmianą w 4B (rekomendacja).**
- b) Zostawić całe zamówienie i zamknąć B9.

**D4. QStash: 403 zamiast 401 (B2, B28).**
- a) **Uznać 403 za poprawne i zamknąć oba punkty (rekomendacja).** Żądanie i tak jest odrzucone.
- b) Wymusić 401 w etapie 3.4. Dodatkowy kod bez korzyści.

**D5. Kolejność prac.**
- a) **R1–R9 oraz przycięcie testów przed merge (rekomendacja).** Każdy test, który zostanie, będzie utrzymywany przez cały refaktor.
- b) Tylko R1 i R7 teraz, reszta po merge. Szybciej, ale etap 2 wystartuje na siatce z fałszywie zielonymi testami.

## 6. Co uruchomiono

| Komenda | Wynik |
|---|---|
| `npm run typecheck` | **błąd** lokalnie: w tym worktree nie ma zainstalowanego `@playwright/test`, choć jest w `package.json` i lockfile. Z pakietem wziętym z innego worktree: 0 błędów. Trzeba wykonać `npm ci` |
| `npm run lint` | 0 błędów, 4 znane ostrzeżenia (B14) |
| `npm run test:check` | OK |
| `npm run test:unit` | 146/146 |
| `npm run test:int` (infrastruktura już działała) | 205/205 w 7,4 s |
| `git merge-tree --write-tree main HEAD` | bez konfliktów |

Nie uruchomiono: sandbox, E2E, build, dev-stack, skrypty `own-db`. **Niepotwierdzone:** kiedy P24 ponawia powiadomienia i jak reaguje na ponowną weryfikację już potwierdzonej transakcji. Jeśli zwraca wtedy błąd, awaria Firestore tuż po udanej weryfikacji zostawi zamówienie nieopłacone mimo ponowień. Sprawdzić przy płatności z R2.
