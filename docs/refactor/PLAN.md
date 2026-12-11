# Plan refaktoryzacji kama-obuwie → Next.js 16

Status: **ZAAKCEPTOWANY (2026-12-08), aktualizacja 2026-12-09** (staging → dev-stack, hotfix zrobiony, baseline, backlog problemów). Zakres: wyłącznie restrukturyzacja i poprawa istniejącego kodu. **Bez fundamentów AI i bez Cache Components.** Architektura (warstwa serwisów z auth i Zod) jest jednak taka, żeby AI dało się dołożyć później bez przebudowy.

## 0. Ustalenia (z wywiadu)

| Temat | Decyzja |
|---|---|
| Next 16 | Aktualizacja **po** napisaniu testów, **przed** refaktorem |
| Testy | Vitest (unit + integracja) + Playwright E2E. **Minimum mocków**: prawdziwe sandboksy i emulatory |
| Sandboksy | Allegro, Przelewy24, InPost ShipX, konto testowe GMC |
| Dane w testach | Emulatory Firestore/Auth/Storage, lokalny Redis i QStash do integracji. E2E na dev-stacku worktree z **własną nazwaną bazą Firestore** w projekcie dev (D8) |
| CI | Tylko lokalnie: `npm run check` (L1). Bez GitHub Actions. E2E i sandboksy lokalnie na dev-stacku |
| Struktura | Moduły domenowe w `src/modules/*` |
| `app/api` | Konsolidacja: odczyty przez RSC, mutacje przez Server Actions. Route'y tylko dla webhooków, workerów i plików |
| Workflow | Worktree na każdą część, branch `refactor/stage-N` na etap, merge lokalny do `main` po Twoim review (bez PR, praca solo). `main` nie wdraża; produkcja = gałąź `production` |
| Node | 22 (`.nvmrc`), zgodnie z App Hosting. Node 26 psuje `next build` |
| Freeze | Na `main` tylko hotfixy (rebase na bieżący branch etapu) |
| Dodatkowo | Zod 4, Biome (akceptujemy utratę części reguł ESLint), przeniesienie do `src/`, React Compiler na końcu |
| Poza zakresem | Cache Components, fundamenty AI (przyszły kierunek: AI w panelu przez Vercel AI Gateway) |

## 1. Stan wyjściowy: najważniejsze fakty

1. **Next 15.5.7** (nie 16), React 19.0, Zod 3.24, `next lint`, brak `node_modules`, a więc brak `node_modules/next/dist/docs`.
2. **Zero testów.**
3. **KRYTYCZNE, bezpieczeństwo (analiza statyczna, nieweryfikowana na produkcji):**
   - `verifyUser()` **zwraca `false` zamiast rzucać błąd**, a **46 z 47 wywołań ignoruje wynik** (`await verifyUser([...])` bez `if`). W praktyce prawie żadna Server Action nie ma autoryzacji.
   - ~22 route'y mutujące w `app/api` nie sprawdzają sesji, np.:
     - `DELETE/PATCH /api/orders/[id]`,
     - `DELETE /api/products/[id]`,
     - `POST /api/allegro/orders/refunds` (zwroty pieniędzy!),
     - `POST /api/email/send` (otwarty przekaźnik maili z domeny sklepu),
     - `PUT /api/allegro/orders/status/[id]`,
     - `/api/offers/*`, `/api/categories/*`, `/api/sizing-tables/*`, `/api/merchant-center/*`, `/api/inpost/shipment`.
   - `firebase/getters.ts` ma `"use server"`, więc generyczne `getDocument(s)FromAdminDB(collection, id)` to potencjalne publiczne akcje. Dziś klient importuje z tego pliku tylko typ, ale to bomba z opóźnionym zapłonem.
   - **To nie może czekać na refaktor. Patrz Etap 0 i decyzja D0.**
4. Dwie równoległe warstwy backendu: 56 route handlerów i ok. 68 akcji. 44 pliki UI wołają `/api` przez axios/SWR.
5. Logika rozproszona po `helpers/`, `lib/`, `server-actions/` (10 z 40 plików to nie akcje), `firebase/getters.ts` i `components/*/helpers/`. Pliki mają do 1057 linii. Jest 89× `any`.
6. Hosting: Firebase App Hosting (Cloud Run, wiele instancji), wdrożenie z gałęzi `production`. Jeden `apphosting.yaml` dla dev i produkcji.
7. **Aktualizacja 2026-12-09:** punkt 3 jest naprawiony w kodzie (hotfix na `main`, patrz Etap 0.1), ale **niewdrożony na produkcję** (Twoja decyzja). Baseline: `docs/refactor/inventory/baseline.md`.

## 2. Architektura docelowa (skrót, szczegóły w ADR z Etapu 3)

```
src/
  app/                      # tylko routing, layouty, page = kompozycja; zero logiki domenowej
    (store)/ admin/ admin-auth/
    api/                    # TYLKO: webhooks (p24, allegro oauth), jobs/ (QStash), files/ (etykiety, PDF, ZIP)
  modules/
    <domena>/               # catalog, offers, orders, checkout, shipping, returns, stats, store-search, auth
      schemas.ts            # Zod 4: kontrakt dokumentu + DTO
      server/
        repo.ts             # jedyny dostęp do Firestore dla tej domeny ("server-only")
        service.ts          # logika biznesowa; przyjmuje ctx {user}; wołana przez akcje, route'y i joby
        queries.ts          # odczyty dla RSC
      actions.ts            # "use server": cienkie, przez createAction(auth + Zod + Result)
      components/           # komponenty domeny (server domyślnie, client tylko gdzie interakcja)
  integrations/             # adaptery zewnętrzne, bez wiedzy o domenie
    allegro/ p24/ inpost/ gmc/ resend/
  server/                   # infrastruktura wspólna ("server-only")
    auth/                   # getSession() (React cache), requireUser(roles) RZUCA
    action.ts               # createAction / Result<T>
    route.ts                # withRoute: auth|signature + Zod + błędy dla route handlerów
    jobs/                   # QStash: publish + verify + chaining (uogólnione z upstash/)
    firebase/ redis/
    env.ts                  # Zod-walidowane env, rozdział server/public
  components/ui/            # shadcn
  components/shared/        # współdzielone, bez domeny
  lib/                      # czyste utilsy bez I/O
  proxy.ts                  # optymistyczny redirect /admin (tylko obecność cookie), NIE pełna auth
```

**Reguły zależności** (egzekwowane w CI przez `noRestrictedImports` w Biome):
- `app → modules → integrations/server/lib`.
- `modules/X` nie importuje `modules/Y/server/*`, tylko publiczny `modules/Y/index.ts`.
- `integrations` nie importują `modules`.
- `components/ui` niczego domenowego.

**Dlaczego to ma znaczenie dla przyszłego AI (nie budujemy go teraz):** narzędzie AI = `service` + schemat Zod + `ctx.user`. Jeśli serwis jest jedynym wejściem do danych i sam sprawdza uprawnienia, model nie może zrobić nic, czego nie mógłby zrobić zalogowany użytkownik. Bez tej warstwy każdy tool byłby kolejną dziurą, taką jak dzisiejsze route'y.

## 3. Agenci i modele

| Rola | Model | Zadania | Uprawnienia |
|---|---|---|---|
| **Supervisor** | Opus 5.5, effort *medium* | Prowadzi plan, pisze briefy, przydziela pliki, scala worktree, uruchamia bramki na scalonym wyniku, eskaluje decyzje do Ciebie, prowadzi `docs/refactor/LOG.md` | Pełne, ale **nie pisze kodu produkcyjnego** poza rozwiązywaniem konfliktów |
| **Architect** | Opus 5.5, *medium* | ADR-y: struktura modułów, auth, błędy, konsolidacja API. Projekt testów. Podział etapu na kroki | Tylko odczyt i `docs/` |
| **Implementer** ×N | Sonnet 5.5 | Kod i testy w izolowanym worktree, jeden krok = jeden commit | Tylko pliki z briefu |
| **Verifier** | Sonnet 5.5 | Niezależnie odpala bramki i raportuje wynik. Nie naprawia | Tylko odczyt i uruchamianie |
| **Reviewer** | Opus 5.5 *medium* dla ryzykownych (auth, płatności, zwroty). Sonnet 5.5 dla mechanicznych | Review diffu pod kątem poprawności i zgodności z ADR | Tylko odczyt |
| **Explorer** | Sonnet 5.5 (typ Explore) | Inwentaryzacje: mapy route'ów, wywołań, zależności | Tylko odczyt |

Limit równoległości: **maks. 4 implementerów naraz.** Więcej nie przyspieszy, bo wąskim gardłem jest review i scalanie przez supervisora oraz konflikty w plikach współdzielonych.

**Własność plików:** każdy brief wymienia pliki, które agent może zmieniać. Pliki współdzielone (`src/server/*`, `components/ui`, `package.json`, configi, sidebar, `schemas` używane przez więcej niż jeden moduł) zmienia tylko agent wyznaczony przez supervisora, w osobnym kroku przed częściami równoległymi.

## 4. Protokół kroku (obowiązuje każdy krok każdego etapu)

1. **Brief** (supervisor): cel, pliki w zakresie, pliki zakazane, kryterium „done”, które testy muszą przechodzić.
2. **Implementacja** (Sonnet, worktree z brancha etapu): diff ≤ ok. 400 linii (wyjątek: czyste przenosiny plików). **Jeden commit.**
3. **Bramka L1** (implementer sam, potem Verifier niezależnie):
   `typecheck` → `lint` (Biome) → `test:unit` → `test:int` (emulatory) → `next build`.
   Jeśli krok dotyka integracji X, dochodzi też `test:sandbox --project=X`.
4. **Review** (Reviewer; Opus dla obszarów ryzykownych).
5. **Scalenie** (supervisor) do `refactor/stage-N` i **ponowne L1 na scalonym wyniku.** To łapie konflikty semantyczne między agentami.
6. Wpis w `docs/refactor/LOG.md`: co, kto, wynik bramek, odstępstwa.

**Koniec etapu, bramka L2:**
- dev-stack worktree etapu (`scripts/dev-stack.sh up`, za Twoją zgodą) na **własnej nazwanej bazie Firestore**,
- Playwright E2E na adresie `https://<slug>-dev.kama-obuwie.pl`,
- pełny `test:sandbox`,
- podsumowanie etapu i diff do `main`,
- **Twoje review** i merge do `main`,
- wdrożenie na `production` to osobna decyzja, poza bramką.

**Zasady dotyczące testów w trakcie refaktoru:**
- W ramach refaktoru wolno zmieniać w testach **tylko ścieżki importów**.
- Każda zmiana asercji wymaga zgody supervisora i oznaczenia `TEST-CHANGE:` w commicie i PR. Inaczej testy przestają cokolwiek gwarantować.
- Czerwony test = stop. Nie wolno „naprawiać” go przez `skip`.

## 5. Strategia testów

**Zasada:** testujemy kluczowe zachowania przez stabilne granice (funkcje serwisowe, HTTP webhooków, UI w E2E), a nie wygląd ani szczegóły implementacji.

Warstwy, komendy, izolacja i wyjątki od zasady „bez mocków”: `stage-1-test-infra.md`.

**Zakres docelowy całego refaktoru (tylko kluczowe funkcje). Stan po etapie 1: `stage-1-review.md` §2:**
- **unit:**
  - `generateOrderNumber`, SKU, ceny, tytuły, rozmiary,
  - filtry listingów (`applyFilters`, `facets`, URL),
  - wyszukiwarka (parsowanie intencji, synonimy, ranking),
  - dostępność, hashe sygnatur i `externalId` legacy,
  - podpis P24,
  - mapowanie parametrów Allegro,
  - transformacja `FrontendOrder → Order`.
- **int:**
  - złożenie zamówienia z koszyka (dostępność, sumy, numer, statystyki),
  - przejścia statusów,
  - `deleteOrderReversingSale` (korekta statystyk),
  - CRUD produktów, ofert, kategorii i tabel rozmiarów,
  - budowa indeksu wyszukiwarki z Firestore,
  - agregacja sprzedaży i dashboard,
  - sesje (login → sesja w Redis → `requireUser`, wygasła sesja, zła rola),
  - **macierz autoryzacji:** dla *każdej* akcji i route'a admina wywołanie bez sesji ⇒ odrzucone. Generowana automatycznie z listy eksportów, żeby nowa akcja bez auth od razu zatrzymała `npm run check`.
- **sandbox:**
  - Allegro: OAuth i odświeżanie tokenu (AL1), kategorie i parametry, cykl oferty (draft → edycja → zakończenie), pobranie zdarzeń zamówień, etykieta w Shipment Management (jeśli sandbox na to pozwala; do zweryfikowania w Etapie 1),
  - P24: rejestracja transakcji i weryfikacja,
  - InPost: utworzenie przesyłki i pobranie etykiety PDF,
  - Resend: wysyłka szablonu,
  - GMC: osobne darmowe konto testowe (insert/update produktu i dostępności).
- **e2e:**
  - gość: home → listing z filtrem → produkt → koszyk → checkout COD → thank-you → zamówienie widoczne w panelu,
  - checkout P24: test int z lokalnym serwerem P24 i ręczna płatność w sandboxie przed wdrożeniem (D1),
  - wyszukiwarka,
  - login, logout i redirect bez sesji,
  - panel: zmiana statusu zamówienia,
  - smoke pipeline'u produktu (utworzenie → publikacja oferty w sklepie).

**Luki:** brak (GMC ma konto testowe). Operacje nieobsługiwane przez sandboksy zostaną wypisane w Etapie 1.5.

## 6. Etapy

Legenda: ‖ = części równoległe, → = kolejność. Rozmiar: S/M/L to rozmiar względny, nie termin.

### Etap 0: Hotfix bezpieczeństwa i przygotowanie

**Status 2026-12-09:**
- 0.1 zrobione: gałąź `hotfix/auth` zmergowana do lokalnego `main` (fast-forward), zweryfikowana na dev (macierz 58 kombinacji route×metoda: 401/403; P24 i webhook odporne na podmianę kwoty). Inwentarz: `inventory/auth-hotfix.md`. **Niewdrożona na produkcję.** Sekrety `QSTASH_*_SIGNING_KEY` dodane.
- 0.2 zrobione w zakresie (a) i (b) przez `inventory/auth-hotfix.md`. (c) graf zależności odłożony do Etapu 3.1 (D9).
- 0.3 zmienione przez D8 (bez projektu staging), patrz niżej.
- 0.4 zrobione: `inventory/baseline.md` (tsc 0, lint 4 ostrzeżenia, build OK na Node 22).

0.1 **Hotfix auth** (Sonnet implementuje, Opus reviewuje, M). *Wymaga decyzji D0.*
- `requireUser(roles)` **rzuca**. Zamiana 46 gołych wywołań.
- Usunięcie `"use server"` z `firebase/getters.ts` i dodanie `server-only`.
- Wspólny guard sesji na wszystkich mutujących i adminowych route'ach `app/api`.
- Zostają publiczne tylko te endpointy, których wymaga sklep: `POST /api/orders`, `p24/*`, search, geowidget token. Każdy z nich do przeglądu: rate limit, walidacja.
- `/api/email/send` zamknąć całkowicie (wysyłka tylko z serwera).
- Test: macierz autoryzacji. Na start w uproszczonej wersji: skrypt `curl` na lokalnym buildzie, bo infrastruktury testów jeszcze nie ma.

0.2 ‖ **Inwentaryzacja** (Explorer ×2, S): `docs/refactor/inventory/`
- (a) route'y: metoda, auth, kto woła z UI;
- (b) akcje: auth, kto woła, czy to w ogóle akcja;
- (c) graf zależności `helpers/lib/server-actions`.

0.3 ‖ **Środowiska** (Ty + supervisor, S), po D8:
- ~~projekt Firebase staging + backend App Hosting~~ → dev-stack + własna nazwana baza (realizacja w 1.1),
- klucze sandboxów: P24, InPost i Allegro AL1 są w `.env.dev`; **brakuje**: konto testowe GMC (`GOOGLE_MERCHANT_*`), `NEXT_PUBLIC_BASE_URL`, `INPOST_GEOWIDGET`,
- `.env.test.example`,
- Docker lokalnie (Redis), Java (emulator).

0.4 **Baseline** (Verifier, S): `npm ci`, `tsc`, `lint`, `build` na obecnym kodzie, zapis błędów zastanych. Nie naprawiamy ich tu, tylko dokumentujemy.

### Etap 1: Siatka testów na obecnym kodzie (Next 15, bez refaktoru)

1.1 **Infrastruktura testów** (Sonnet, Opus projektuje, M) → blokuje resztę:
- **izolowana baza dla E2E (D8):** nazwana baza Firestore w projekcie dev (`FIRESTORE_DATABASE_ID`), indeksy z `firestore.indexes.json`, seed (fixtures, nie kopia bazy dev), token Allegro AL1 dla tej bazy (dziś leży we wspólnym `allegroAuthData/tokens`; do rozstrzygnięcia: kopia tokenu albo odczyt z bazy domyślnej). To jest `up --own-db` odłożone w `docs/dev-stack.md`,
- Vitest z projektami `unit/int/sandbox`, Firebase Emulator Suite (`firebase.json`), Redis w Dockerze, `qstash dev`, helpery i fixture'y seedujące, Playwright config,
- ~~GitHub Actions~~ → `npm run check` lokalnie (T11),
- skrypty `npm run test:*`.

Potem ‖ (4 agentów Sonnet, każdy we własnym katalogu `tests/`):
- 1.2 **unit** (M),
- 1.3 **int: zamówienia/checkout/statystyki/sesje i macierz auth** (L),
- 1.4 **int: katalog/oferty/wyszukiwarka** (M),
- 1.5 **sandbox: Allegro/P24/InPost/Resend** (L, wymaga 0.3),
- 1.6 **e2e** (M, wymaga izolowanej bazy z 1.1).

Bramka: wszystko zielone na obecnym kodzie. Testy, które ujawniły realne bugi, są oznaczone i zgłoszone Tobie. Naprawy bugów to osobne decyzje, nie po cichu.

### Etap 2: Next 16 i toolchain (osobny merge, żeby izolować regresje aktualizacji)

Kolejność: 2.1 → (2.2 ‖ 2.3) → 2.4.

- 2.1 **Aktualizacja Next 16** (Sonnet, Opus review, M):
  - `@next/codemod upgrade`, React 19.2,
  - **najpierw lektura `node_modules/next/dist/docs`** (AGENTS.md),
  - `images.domains` → `remotePatterns`, nowe sygnatury `revalidateTag`, sprawdzenie `serverActions.bodySizeLimit`,
  - Turbopack w buildzie: WASM `multilingual-stemmer`, `sharp`, `puppeteer`,
  - wersja Node na App Hosting.
- 2.2 ‖ **Biome** zamiast `next lint`/ESLint (Sonnet, S): config, autofixy formatowania w **jednym osobnym commicie** (żeby nie mieszać ze zmianami logiki), usunięcie pakietów ESLint.
- 2.3 ‖ **Zod 4** (Sonnet, Opus review, M):
  - migracja schematów i resolverów,
  - **walidacja nowych schematów na danych z projektu dev** (skrypt tylko do odczytu, parsuje każdy dokument), bo zmiany semantyki Zod 4 mogą odrzucić istniejące dokumenty. Ryzyko: dev może nie zawierać wszystkich historycznych kształtów z produkcji (np. stare zamówienia, `legacyProducts`), więc raport zawiera też liczność per kolekcja do porównania.
- 2.4 **Porządek w zależnościach** (Sonnet, S): duplikaty (`tailwind-animate`/`tw-animate-css`), martwe `@types/puppeteer`, `knip` raport martwego kodu (tylko raport).

### Etap 3: Szkielet architektury

- 3.1 **ADR-y** (Architect, Opus, M):
  - struktura modułów i reguły zależności,
  - kontrakt `service(ctx, input)`, `createAction`, `withRoute`, model błędów i `Result`,
  - `env.ts`,
  - strategia auth (proxy = optymistycznie, DAL = autorytatywnie),
  - mapa „który route znika, czym jest zastąpiony” (na podstawie 0.2).
  - **Do Twojej akceptacji.**
- 3.2 **Przeniesienie do `src/`** (Sonnet, S): jeden mechaniczny commit, aliasy w `tsconfig`. **W tym czasie żaden inny krok nie jest w toku.**
- Potem ‖:
  - 3.3 **`src/server/*`**: `auth`, `action`, `route`, `env`, `firebase`, `redis` (Sonnet, Opus review, M),
  - 3.4 **`src/server/jobs`**: uogólnienie wzorca QStash z `upstash/` na reużywalny runner jobów (Sonnet, S),
  - 3.5 **`proxy.ts`** i reguły zależności (`noRestrictedImports` w Biome) w CI (Sonnet, S).

### Etap 4: Migracja do modułów i konsolidacja API

**4A. Integracje** ‖ (każda to osobny agent, S–M):
- `integrations/allegro` (klient HTTP, OAuth/tokeny AL1, typy),
- `p24`, `inpost`, `gmc`, `resend`.

Tylko przeniesienie i wyczyszczenie interfejsu, bez zmian zachowania. Bramka obejmuje `test:sandbox` danej integracji.

**4B. Moduły domenowe** ‖ (maks. 4 naraz, każdy to seria krótkich kroków):
- fala 1: `catalog` (produkty, kategorie, tabele rozmiarów, SKU, pliki), `orders` + `checkout`, `store-search`, `stats`;
- fala 2: `offers` + GMC, `shipping` (etykiety, pickup), `returns` + refunds, `reports`.

Kroki dla każdego modułu:
1. `schemas.ts` + `repo.ts` (przeniesienie dostępu do Firestore),
2. `service.ts` (logika z `server-actions`, `helpers`, `components/*/helpers`) z `ctx`,
3. `actions.ts` przez `createAction`,
4. odczyty w UI: axios/SWR → RSC + `queries`,
5. mutacje w UI → akcje, a stare route'y usunięte,
6. przeniesienie komponentów domeny,
7. `any` = 0 w module, rozbicie plików powyżej ok. 300 linii, gdzie to ma sens.

Każdy krok to osobny commit z L1. Pliki współdzielone (np. typy zamówień używane przez `shipping`) przechodzą w pierwszej kolejności przez właściciela modułu.

**4C. Sprzątanie po migracji** (Sonnet, S): usunięcie pustych `helpers/`, `server-actions/`, `firebase/getters.ts`, `upstash/`, a także `axios`. SWR zostaje tylko tam, gdzie dane są odświeżane w tle (dostępność produktu, cache zamówień).

### Etap 5: Domknięcie

Równolegle:
- `knip` → usunięcie martwego kodu,
- `any` = 0 globalnie,
- aktualizacja `AGENTS.md` (konwencje modułów, protokół testów, jak dodać nową funkcję przez serwis),
- README.

### Etap 6: React Compiler (osobny PR)

- 6.1 Włączenie `reactCompiler` (Sonnet, S) i pełne L1 + L2.
- 6.2 Przegląd komponentów, które łamią reguły Reacta (mutacje propsów, efekty z niestabilnymi zależnościami). Brak lintera dla Compilera w Biome, więc opieramy się na E2E i ręcznym przeglądzie (Opus review).

## 7. Poza zakresem (świadomie)

- Zmiany kształtu dokumentów w Firestore (żadnych migracji danych w tym refaktorze).
- Redesign UI.
- Nowe funkcje, w tym jakiekolwiek fundamenty AI.
- Cache Components / `use cache` (odrzucone: duże ryzyko przy wielu instancjach App Hosting, umiarkowany zysk).
- Upload zdjęć bezpośrednio do Storage zamiast przez akcję z limitem 128 MB. Warto to zrobić, ale to osobny temat.

## 8. Ryzyka

| Ryzyko | Mitygacja |
|---|---|
| Hotfix auth zablokuje coś, czego używa sklep anonimowo | Inwentaryzacja 0.2 przed hotfixem i lista publicznych endpointów do Twojej akceptacji |
| Sandbox Allegro/InPost nie wspiera części operacji (zwroty, refundy, pickup) | Weryfikacja w 1.5. Brakujące obszary dostaną test tylko-odczyt i trafią do listy luk. Bez cichego mockowania |
| Flaky testy sandboxów blokują kroki | Sandbox nie jest częścią L1, chyba że krok dotyka danej integracji. Retry ×1. Zgłoszenie, nie `skip` |
| Zod 4 odrzuca dane produkcyjne | Walidacja na danych z dev przed merge, porównanie liczności z produkcją |
| Konflikty przy równoległej pracy | Własność plików, maks. 4 agentów, freeze na `main`, przeniesienie `src/` jako krok solo |
| Hotfixy na `main` w trakcie etapu | Supervisor rebase'uje branch etapu w ciągu doby i puszcza L1 |
| **Hotfix auth niewdrożony na produkcję** | Produkcja nadal ma otwarte akcje i route'y admina (usuwanie/edycja zamówień i ofert, przekaźnik maili, płatność P24 dowolną kwotą). Refaktor tego nie zamyka, bo trafi na produkcję dopiero po wdrożeniu. Decyzja o wdrożeniu należy do Ciebie |
| E2E bez App Hosting | Dev-stack nie testuje Cloud Run, sekretów ani wielu instancji. Przed wdrożeniem etapu na produkcję: rollout na backend dev i smoke |

## 9. Rozstrzygnięcia (2026-12-08)

| # | Decyzja |
|---|---|
| D0 | Hotfix auth teraz, przed resztą planu |
| D1 | Cache Components wyrzucone z zakresu |
| D2 | GMC: osobne darmowe konto testowe |
| D3 | Granice modułów: `noRestrictedImports` w Biome |
| D4 | SWR tylko dla odświeżania w tle, axios usunięty |
| D5 | Walidacja Zod 4 na danych z projektu dev |
| D6 | Biome zaakceptowany mimo utraty części reguł ESLint |
| D7 | React Compiler jako ostatni etap |
| — | Żadnych fundamentów AI w tym planie |
| D8 (2026-12-09) | Zamiast projektu staging: dev-stack worktree + własna nazwana baza Firestore w projekcie dev |
| D9 (2026-12-09) | Graf zależności (0.2c) odłożony do Etapu 3.1 |
| D10 (2026-12-09) | Refaktor w worktree `refactor/stage-N`; merge lokalny do `main` bez PR; `main` nie wdraża |
| D11 (2026-12-09) | Etap 1.1 według `stage-1-test-infra.md` z rozstrzygnięciami T1–T13: shimy Next w Vitest, sterowniki testów, CI tylko lokalnie (`npm run check`), konto serwisowe dev zarządza bazami `e2e-*`, P24/B7 jako znane błędy w 1.3a, potem hotfix |

## 10. Backlog problemów znalezionych przy hotfixie i baseline

Nie naprawiamy po cichu. Każdy punkt to osobna decyzja; testy z Etapu 1 mają je ujawnić (test oznaczony jako znany błąd, nie `skip`).

| # | Problem | Gdzie | Propozycja etapu |
|---|---|---|---|
| B1 | Usunięcie zamówienia nie przywraca stanów magazynowych oferty (cofa tylko statystyki) | `deleteOrderReversingSale` | test w 1.3, naprawa po decyzji |
| B2 | **Zamknięte (D4): żądanie jest odrzucane, zostaje bez zmian.** Zły podpis QStash nie daje 401. W 1.3b biblioteka zwraca 403 (wcześniejszy opis „500” był niedokładny). Brak nagłówka też daje 403 (B28) | `upstash/qstashRoute.ts` | 3.4 |
| B3 | `POST /api/orders` połyka błędy bez logu, przy złych danych 500 | `app/api/orders/route.ts` | 4B `checkout` |
| B4 | **Naprawione w etapie 1.** Webhook P24 nie weryfikuje pola `sign` | `app/api/p24/status` | **bezpieczeństwo**, osobny hotfix po decyzji |
| B5 | Brak rate limitingu na publicznych endpointach (zamówienia, P24, wyszukiwarka) | `app/api/*` | po decyzji |
| B6 | OAuth Allegro: `state` = `sessionId` | `app/api/auth/allegro*` | **bezpieczeństwo**, 4A `allegro` |
| B7 | **Naprawione w etapie 1.** Ceny pozycji (`lineItems[].price`) przychodzą z koszyka klienta | checkout | **bezpieczeństwo**, osobny hotfix po decyzji |
| B8 | Strony podziękowania i szczegółów zamówienia czytelne po samym ID | `app/(store)` | 4B `orders` |
| B9 | **Decyzja D3: docelowo `{ id, number, totalToPay }`.** `POST /api/orders` zwraca całe zamówienie (`{ id, order }`, nie `{ id, number }`). Checkout w przeglądarce bierze `id` i `order.summary.totalToPay`; numer dociąga strona podziękowania z Firestore. Kontrakt T10 `{ id, number }` odciąłby pole, którego klient dziś używa | `app/api/orders/route.ts` | 4B `checkout`; kształt odpowiedzi do decyzji przed zmianą |
| B10 | Rola VERIFIED ma prawie pełne uprawnienia admina | auth | decyzja przy ADR auth (3.1) |
| B11 | ~40 wywołań `verifyUser` poza ścieżkami klienta ignoruje wynik (nieosiągalne z klienta, ale mylące) | `server-actions/*` | 4B, zastąpienie przez `ctx` |
| B12 | `DELETE /api/products/[id]` kasuje tylko produkt. Oferta z tym `productId` zostaje. Potwierdzone testem 1.4, to ścieżka w kodzie, nie tylko brudne dane dev | `app/api/products/[id]` | naprawa po decyzji |
| B13 | Brak env w dev: `NEXT_PUBLIC_BASE_URL`, `INPOST_GEOWIDGET`, `GOOGLE_MERCHANT_*` | `.env.dev` | 0.3 |
| B14 | 4 ostrzeżenia lintu `<a>` zamiast `<Link>` | `info/*`, `Header.tsx` | 2.2 (Biome) |
| B15 | Moduły `"use server"` eksportują funkcje bez auth: gettery tokenów Allegro i `exchangeCodeForTokens` (`server-actions/allegro/auth.ts`), `editAllegroOffer`/`getAllegroOffer` z obejściem `skipAuth`/`userId` (`offers.ts`), funkcje `shipmentManagement.ts`. Ich ID akcji nie trafiają do publicznych bundli (sprawdzone na buildzie 2026-12-09) i w Next 15 są losowe per build, więc dziś nie da się ich wywołać z zewnątrz, ale to jedna pomyłka od wycieku tokenu AL1 | `server-actions/allegro/*` | **bezpieczeństwo**, 4A `allegro` (przeniesienie do `server-only`) |
| B16 | `ordersColumns.tsx`: po `router.push` do etykiety Allegro brak `return`, więc od razu przechodzi też na zwykłą stronę etykiety; dialog „zamówienie ma zwroty” nie blokuje nawigacji | `components/adminPanel/orders/tables/ordersColumns.tsx` | 4B `shipping` |
| B17 | `getAllegroUserAccessToken(account)` sprawdza konto tylko typem; runtime „AL2” z akcji bez guardu daje `Bearer undefined` i 401 z Allegro (bez wycieku tokenu) | `server-actions/allegro/auth.ts` | 4A `allegro` |
| B18 | `/api/allegro/status` czyta tylko cache tokenów w Redis: na świeżym środowisku zwraca `AL1:false`, choć token jest w Firestore (sidebar może przekierować admina do łączenia konta) | `app/api/allegro/status/route.ts` | 4A `allegro` |
| B19 | Oferty w bazie dev wskazują na ID ofert, których nie ma w sandboksie AL1 (sandbox pusty) — testy sandbox (1.5) muszą same tworzyć i sprzątać oferty | dane dev / sandbox | 1.5 |
| B20 | **Naprawione w etapie 1.** P24: wyjątek przy weryfikacji transakcji (np. timeout) albo podrobione powiadomienie ze znanym `sessionId` oznacza transakcję FAILED na stałe; ponowione powiadomienie P24 dostaje 200 bez zmian → zapłacone zamówienie zostaje „nieopłacone” | `app/api/p24/status/route.ts` | hotfix po 1.3a (D11) |
| B21 | **Naprawione w etapie 1.** `POST /api/p24/register` nie sprawdza typu płatności ani statusu zamówienia | `app/api/p24/register/route.ts` | hotfix razem z B20 |
| B22 | E-mail konta serwisowego Firebase w zmiennej `NEXT_PUBLIC_*`: dziś używany tylko po stronie serwera, ale każde użycie w kodzie klienta wkleiłoby go do bundla (klucz prywatny ma poprawną nazwę) | `firebase/firebaseAdmin.ts`, `apphosting.yaml` | Etap 3 (`env.ts`) |
| B23 | `removeDynamicSizeAndInsoleParameters` usuwa tylko parametr „rozmiar”; dziecięcy „Rozmiar (new)” zostaje (test unit przypina obecne zachowanie) | `helpers/allegroOffers.ts:25` | do decyzji, 4A |
| B24 | `calculateShippingDays` nie traktuje niedzieli jako dnia wolnego przy liczeniu świąt: zamówienie 24.12 przed 13:00 dostaje datę wysyłki w niedzielę 27.12 | `helpers/store.ts` ~96–155 | do decyzji |
| B25 | **Naprawione w etapie 1.** `getSign` P24 nieeksportowalny (plik `"use server"`, klucze czytane przy imporcie) — wymaga czystej funkcji `computeP24Sign` przed testem i przed hotfixem B4/B20 | `server-actions/p24.ts` | hotfix P24 |
| B26 | Samo ustawienie `FIREBASE_AUTH_EMULATOR_HOST` przełącza Admin SDK w tryb emulatora (akceptuje tokeny `alg:none`); brak blokady startu w produkcji i w `devStackGuard` | `instrumentation.ts`, `lib/devStackGuard.ts` | **bezpieczeństwo (utwardzenie)**, Etap 3 (`env.ts`) |
| B27 | **Zamknięte 2026-12-11: nie dotyczy klientów.** Formularz wysyła pusty numer mieszkania jako `""`, więc zamówienie się zapisuje (potwierdzone zakupem P24 i E2E). Błąd 500 wychodzi tylko przy bezpośrednim wywołaniu API bez tego pola | `transformFrontendOrderToOrder` | przy okazji 4B `checkout` |
| B28 | **Zamknięte (D4): żądanie jest odrzucane, zostaje bez zmian.** Brak nagłówka `Upstash-Signature` daje 403, nie 401. | `upstash/qstashRoute.ts` | razem z B2, etap 3.4 |
| B29 | `getPostOfferBody` woła `requireUser`, ale najpierw destrukturyzuje argument, więc wywołanie bez argumentów rzuca `TypeError` zamiast `UNAUTHORIZED`. | `server-actions/allegro/offers.ts` | 4A, razem z B15 |
| B30 | Klient zapłacił przez P24, nasz zapis po weryfikacji padł, a klient nie wrócił na stronę: zamówienie zostaje nieopłacone. Aplikacja sprawdza status w P24 tylko przy ponownym powiadomieniu i przy „Ponów płatność” | `app/api/p24/*` | zadanie cykliczne sprawdzające zamówienia UNPAID, etap 3.4 (`jobs`) |
| B31 | Bez `EMAIL_NONPROD_RECIPIENT` dev-stack wysyła maile zamówień na zaszyty w kodzie adres gmail. E2E ustawia bezpieczny adres samo | wysyłka e-maili | 4A `resend` |
| B32 | Klient może opłacić jedno zamówienie dwa razy, jeśli otworzy dwie strony płatności P24 przed zapłaceniem pierwszej: każda to osobna transakcja P24. Potwierdzone w sandboxie 2026-12-11: druga wpłata 13 s po opłaceniu zamówienia została przyjęta. Kolejna próba po opłaceniu jest blokowana. Druga wpłata ma `isRedundant: true` i wpis `P24 PAYMENT NOT APPLIED` w logu, strona zamówienia obiecuje zwrot nadpłaty, ale nikt go nie zleca. To samo dotyczy wpłaty do zamówienia już anulowanego | `server-actions/p24Internal.ts` (`reportUnappliedPayment`) | osobna funkcja: obsługa zwrotów P24 w panelu (decyzja właściciela 2026-12-11, bez maila). Automatyczny zwrot powinien objąć też te dwa przypadki |
| B33 | Formularz zwrotu dla zamówienia ze sklepu (DTC) zapisuje zwrot i pokazuje „Wpłata została zwrócona.”, ale niczego nie zleca w P24. Pieniądze wracają tylko przy zamówieniach Allegro | `components/adminPanel/orders/forms/SendRefundForm.tsx` | jak B32. Do tego czasu zwrot trzeba zrobić ręcznie w panelu P24 |

## 11. Warunki przed pierwszym wdrożeniem refaktoru na produkcję

- [ ] **Nadpłaty P24 (B32):** albo działa automatyczny zwrot przez API P24, albo sklep wysyła właścicielowi mail o wpłacie do zwrotu (druga wpłata, wpłata do anulowanego zamówienia). Miejsce w kodzie: `reportUnappliedPayment` w `server-actions/p24Internal.ts`. Adres poda właściciel. Decyzja z 2026-12-11.
- [ ] **Sekrety produkcyjne:** `QSTASH_*_SIGNING_KEY` i `P24_CRC` są ustawione. Bez `P24_CRC` webhook odpowiada 503, a bez kluczy QStash synchronizacje są odrzucane.
- [ ] **Logowanie przez Google** do panelu sprawdzone ręcznie (testy go nie obejmują).
- [ ] **Rollout na backend dev i smoke** (§8).
