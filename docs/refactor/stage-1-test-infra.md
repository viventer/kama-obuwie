# Etap 1.1: infrastruktura testów (projekt)

Status: **PROJEKT DO AKCEPTACJI** (2026-12-09). Autor: Architect. Nic z tego nie jest jeszcze zaimplementowane.
Podstawa: `PLAN.md` (§4, §5, Etap 1, D0–D10, B1–B19), `docs/dev-stack.md`, `inventory/auth-hotfix.md`, `al2-removal.md`, kod na `refactor/stage-1` (`d75b4bc`).

Decyzje do podjęcia przez Ciebie są zebrane w §11 (oznaczone **T1…T13**). W tekście odwołuję się do nich jako „(→ T3)”.

---

## 1. Cele i nie-cele

**Cele 1.1**
1. Cztery warstwy uruchamiane jedną komendą każda: `test:unit`, `test:int`, `test:sandbox`, `test:e2e`, plus `typecheck`.
2. Izolacja danych: równoległe przebiegi (agenci 1.2–1.6, Verifier) nie widzą nawzajem swoich danych i **nigdy** nie piszą do wspólnej bazy `(default)` projektu dev (jedyny, jawnie zaprojektowany wyjątek: odczyt i transakcyjne odświeżenie jednego dokumentu `allegroAuthData/tokens`, §5.3).
3. Warstwa sterowników testowych (→ T2), dzięki której Etapy 3–4 zmieniają w testach tylko importy i sterowniki, nie asercje.
4. Mechanizm „znany błąd” (§8), który nie pozwala bugowi zniknąć po cichu ani zostać naprawionym bez zmiany testu.
5. Macierz autoryzacji generowana z kodu (§7).
6. Własna nazwana baza Firestore dla E2E (`up --own-db`), seed, indeksy, token Allegro, logowanie (§5).
7. CI L1 w GitHub Actions bez sekretów (§9).
8. Po jednym teście „dymnym” na warstwę, który dowodzi, że infrastruktura działa. Właściwe testy piszą 1.2–1.6.

**Nie-cele**
- Pisanie testów domenowych (to 1.2–1.6).
- Naprawa bugów (B1–B19 i nowe), poza decyzją T9.
- Pokrycie kodu jako metryka. Nie wprowadzamy progu coverage.
- Testy komponentów React (RTL/jsdom). Zachowanie UI pokrywa E2E.
- Zmiany zachowania produkcji. Wszystkie szwy z §6 są no-op bez zmiennych testowych.

---

## 2. Narzędzia i wersje

Wersje: **aktualna stabilna w dniu instalacji, przypięta dokładnie** (bez `^`) w `devDependencies`, żeby kroki równoległe nie dostały różnych wersji. Poniżej oczekiwane linie główne, do potwierdzenia przy instalacji.

| Narzędzie | Wersja | Po co | Uzasadnienie / alternatywa odrzucona |
|---|---|---|---|
| Vitest | 4.x | unit, int, sandbox (`test.projects`) | Natywne ESM/TS, projekty w jednym configu, `--project`. Jest odpada (ESM, aliasy, wolniejszy). |
| Playwright `@playwright/test` | 1.5x, tylko Chromium | E2E | Standard. Jeden silnik wystarczy (sklep nie ma logiki zależnej od przeglądarki). |
| Firebase Emulator Suite (`firebase-tools`) | 14+/15, w obrazie Dockera | Firestore, Auth, Storage w `int` i `sandbox` | **Bez** `@firebase/rules-unit-testing`: aplikacja używa wyłącznie Admin SDK (reguły nie są w repo i nie są egzekwowane wobec Admin SDK), więc ta biblioteka nic nie wnosi. Wystarczy REST emulatora do czyszczenia danych. |
| JDK | 21 (w obrazie) | emulator Firestore/Storage | **Na hoście nie ma Javy** (`java: command not found`). Obraz Dockera zamiast instalacji na hoście: ta sama konfiguracja lokalnie i w CI. |
| Redis + `hiett/serverless-redis-http` (SRH) | `redis:7.4-alpine`, SRH przypięty digestem | Redis w `int`/`sandbox` | Ten sam klient `@upstash/redis` co produkcja. SRH w trybie `file` (wiele tokenów → wiele baz Redis), patrz §4.3. |
| `qstash dev` | obraz `public.ecr.aws/upstash/qstash`, przypięty | dostarczanie wiadomości w `sandbox` (łańcuch synchronizacji) | W `int` niepotrzebny (§4.5). |
| `jose` | jako jawna devDependency | podpisywanie żądań QStash w testach | Już jest tranzytywnie (`@upstash/qstash`), ale nie wolno polegać na zależności tranzytywnej. |
| Node | **22** (`.nvmrc`) | wszystko | Domyślny Node hosta to **v26.14**, na którym `firebase-admin` (JWT) i `next build` nie działają. Skrypty testowe odmawiają startu na innym majorze niż 22. |
| Docker | 29.x (jest) | infrastruktura testów | Limit pamięci Docker Desktop 7,5 GB (§12). |

**Skrypty w `package.json`** (krok 1.1a/1.1b):

| Skrypt | Komenda | Uwagi |
|---|---|---|
| `typecheck` | `tsc --noEmit` | Dziś brak; potrzebny w L1. |
| `test:unit` | `vitest run --project unit` | Bez Dockera i sieci. |
| `test:int` | `scripts/test/run.sh int` | Wymusza Node 22, uruchamia infrastrukturę, jeśli nie działa, bierze blokadę worktree, potem `vitest run --project int`. |
| `test:sandbox` | `scripts/test/run.sh sandbox` | `npm run test:sandbox -- --project sandbox:p24` dla jednej integracji (zgodne z §4 PLAN). |
| `test:e2e` | `scripts/test/run.sh e2e` | Playwright na dev-stacku worktree z własną bazą. |
| `test:infra:up` / `:down` / `:status` | `scripts/test/infra.sh …` | Wspólna infrastruktura testów maszyny. |
| `test:check` | `scripts/test/check-no-skip.sh` | Zakaz `.skip/.only/.todo/fixme` (§8). |
| `test` | `test:unit && test:int` | Lokalny skrót L1 bez buildu. |

Projekty Vitest: `unit`, `int`, `sandbox:allegro`, `sandbox:p24`, `sandbox:inpost`, `sandbox:resend`, `sandbox:gmc`. `test:sandbox` bez `--project` uruchamia wszystkie `sandbox:*`.

---

## 3. Struktura katalogów, nazewnictwo, własność

```
tests/
  support/                 # 1.1, ZAMROŻONE po 1.1 (zmiany tylko przez supervisora)
    env/                   # unit.ts, int.ts, sandbox.ts, e2e.ts, guards.ts, slot.ts
    next/                  # request-context.ts, headers.ts, cache.ts (→ T1)
    shims/empty.ts         # alias dla "server-only"
    firebase.ts            # wipe projektu emulatora, użytkownicy Auth, signIn
    redis.ts               # klient na bazę workera, flush
    session.ts             # asAnonymous / asRole(role) przez PRAWDZIWY /api/auth/login
    route.ts               # callRoute(handler, {method, path, params, body, cookies})
    qstash.ts              # signedQstashRequest(url, body) (prawdziwy podpis HS256)
    known-bug.ts           # knownBug(), sandboxGap() (§8)
    reporters/known-bugs.ts
    ids.ts                 # runId, prefix danych w sandboksach
  fixtures/                # 1.1: buildery walidowane schematami Zod aplikacji
    category.ts product.ts offer.ts order.ts frontend-order.ts user.ts
  drivers/                 # warstwa sterowników (→ T2); plik = obszar, właściciel = agent obszaru
  unit/                    # 1.2, lustro ścieżek źródeł: tests/unit/lib/search/ranking.test.ts
  int/
    orders/ checkout/ stats/ p24/            # 1.3a
    sessions/ auth-matrix/                    # 1.3b
    catalog/ offers/ search/                  # 1.4
    _smoke/                                   # 1.1
  sandbox/
    allegro/ p24/ inpost/ resend/ gmc/        # 1.5
  e2e/
    support/               # 1.1: global-setup.ts, seed-runner.ts, own-db-guard.ts, auth.ts
    seed/                  # 1.6 (dane seedu), start od minimalnego seedu z 1.1
    *.spec.ts              # 1.6
  infra/                   # 1.1: compose.yaml, emulator.Dockerfile, srh-tokens.gen.ts
firebase.json              # 1.1: WYŁĄCZNIE sekcja "emulators" (bez firestore/hosting/deploy)
firestore.indexes.json     # eksport z (default) projektu dev (§5.2)
vitest.config.ts  playwright.config.ts  .github/workflows/ci.yml
scripts/test/{run.sh,infra.sh,check-no-skip.sh,allegro-token-lease.ts}
scripts/dev-stack/own-db.ts
```

**Nazewnictwo**
- `*.test.ts` dla Vitest, `*.spec.ts` dla Playwright.
- Cały kod po angielsku: tytuły testów, komentarze, komunikaty, logi. Tytuł opisuje zachowanie: `it("restores offer stock when an order is deleted")`. Po polsku zostają tylko dane domenowe (teksty sklepu, parametry Allegro, frazy wyszukiwania).
- Znany błąd: tytuł z prefiksem `[BUG B1]` nadawanym przez helper (§8).
- Dane w sandboksach: prefiks `KT-<runId>-` (np. `KT-1209T1530-a7f3-`), `runId` z `tests/support/ids.ts`.

**Zasady importu**
- Testy `int`/`sandbox` importują kod aplikacji **tylko przez `tests/drivers/*`** (→ T2). Wyjątki: macierz autoryzacji (enumeruje moduły globem) oraz `fixtures/` (importują schematy Zod).
- `unit` importuje czyste funkcje bezpośrednio (Etap 3/4 zmieni tylko ścieżki).
- E2E nie importuje kodu aplikacji poza schematami w seedzie.

**Własność (równoległe 1.2–1.6)**

| Krok | Może tworzyć/zmieniać | Zakazane |
|---|---|---|
| 1.2 unit | `tests/unit/**` | wszystko inne, w tym `tests/support/**`, `tests/fixtures/**` |
| 1.3a int zamówienia/checkout/statystyki/P24 | `tests/int/{orders,checkout,stats,p24}/**`, `tests/drivers/{orders,checkout,stats,p24}.ts` | jw. |
| 1.3b int sesje + macierz auth | `tests/int/{sessions,auth-matrix}/**`, `tests/drivers/auth.ts` | jw. |
| 1.4 int katalog/oferty/wyszukiwarka | `tests/int/{catalog,offers,search}/**`, `tests/drivers/{catalog,offers,search}.ts` | jw. |
| 1.5 sandbox | `tests/sandbox/**`, `tests/drivers/integrations/*.ts` | jw. |
| 1.6 e2e | `tests/e2e/**` poza `tests/e2e/support/**` | jw. |

**Pliki współdzielone zakazane dla 1.2–1.6:** `package.json`, `package-lock.json`, `vitest.config.ts`, `playwright.config.ts`, `firebase.json`, `firestore.indexes.json`, `tsconfig.json`, `eslint.config.mjs`, `.github/**`, `tests/support/**`, `tests/fixtures/**`, `tests/infra/**`, `tests/e2e/support/**`, `scripts/**`, cały kod aplikacji. Brakujący builder albo helper: agent tworzy go lokalnie w swoim katalogu (`tests/int/orders/_fixtures.ts`) i zgłasza w raporcie. Supervisor po scaleniu decyduje o przeniesieniu do `fixtures/`.

Nowy znany błąd agent oznacza ID `NEW-<krok>-<n>` (np. `NEW-1.4-1`). Supervisor nadaje numer `B20+` w `PLAN.md` §10 przy scaleniu. Rejestr w kodzie nie jest potrzebny, bo reporter zbiera ID z testów (§8).

---

## 4. Środowiska warstw

### 4.1 Wspólne zasady env
- **Żadna warstwa nie czyta `.env.local` worktree.** Plik zawiera `UPSTASH_REDIS_URL` wskazujący **chmurę Upstash** (`*.upstash.io`) i token QStash. `compose.yaml` nadpisuje je tylko w kontenerze, więc każdy proces na hoście, który wczyta `.env.local`, rozmawia z chmurą. Vitest sam nie ładuje `.env*` do `process.env`, a my tego nie dodajemy.
- Env ustawia `tests/support/env/<warstwa>.ts` (setupFile) **przed** importem kodu aplikacji. Moduły aplikacji czytają env przy załadowaniu (`firebaseAdmin.ts`, `redis.ts`, `p24.ts`, `orderEmails.ts`).
- `guards.ts` przerywa przebieg (nie test), gdy: Node ≠ 22; w `int`/`sandbox` brakuje `FIRESTORE_EMULATOR_HOST`/`FIREBASE_AUTH_EMULATOR_HOST`/`FIREBASE_STORAGE_EMULATOR_HOST`; projectId nie zaczyna się od `demo-`; `UPSTASH_REDIS_URL` nie jest `127.0.0.1`; w `sandbox` nie przechodzi `assertDevStackIsIsolated()` (wywołane z `DEV_STACK=1`, bez zmiany kodu); w `e2e` `FIRESTORE_DATABASE_ID` nie pasuje do `^e2e-[a-z0-9-]+$`.
- Klucz prywatny Firebase w `unit`/`int`: `firebase-admin` waliduje PEM przez `forge` już w `cert()`, więc atrapa tekstowa nie wystarczy. Setup generuje jednorazowy klucz RSA (`crypto.generateKeyPairSync`). Żadnych sekretów.

### 4.2 `unit`
- Środowisko `node`, `pool: "threads"`, brak Dockera i sieci.
- Env: wartości atrapy + hosty emulatorów i wszystkie bazowe URL-e integracji ustawione na `http://127.0.0.1:9` (port zamknięty, natychmiastowy `ECONNREFUSED`). Dzięki temu import modułu z efektem ubocznym nie wywraca testu, a przypadkowe I/O kończy się głośnym błędem zamiast ruchu w sieci.

### 4.3 `int`: topologia (→ T3)
**Rekomendacja: jedna wspólna infrastruktura testów na maszynę** (projekt Compose `kama-test-infra`, analogicznie do wspólnego Traefika), uruchamiana na żądanie przez `run.sh`, z przestrzeniami nazw per (slot worktree, worker Vitest):

| Zasób | Port hosta | Izolacja |
|---|---|---|
| Firestore emulator | 20901 | projectId `demo-kama-s<slot>-w<worker>` |
| Auth emulator | 20902 | jw. (stan Auth jest per projekt) |
| Storage emulator | 20903 | bucket `demo-kama-s<slot>-w<worker>.appspot.com` |
| Emulator hub | 20904 | UI wyłączone |
| SRH (REST Redis) | 20905 | token `s<slot>w<worker>` → baza Redis `slot*8 + worker` (`redis --databases 128`) |
| `qstash dev` (profil `qstash`) | 20906 | tylko `sandbox` |

- `slot` = `DEV_SLOT` z `.env` worktree (pisze go `dev-stack.sh setup`), w CI 0. `worker` = `VITEST_POOL_ID` (1..8, `maxWorkers ≤ 8`).
- **Dlaczego slot × worker, a nie „unikalny projectId na przebieg/plik” (PLAN §5):** `firebase-admin` jest zależnością zewnętrzną (nie inline'owaną przez Vite), a `firebaseAdmin.ts` robi `getApps()[0]`. Jeśli worker wykona kilka plików w jednym procesie, drugi plik po cichu dostanie aplikację z projectId pierwszego. Slot per worker jest poprawny niezależnie od tego, czy Vitest izoluje proces per plik. Dodatkowo projectId z `runId` zostawiałby w długo żyjącym emulatorze dane każdego przebiegu.
- **Dlaczego bazy Redis, a nie prefiks kluczy (PLAN §5):** klucze są zaszyte w kodzie (`session:*`, `allegroAuthData`, `allegro:sync`, `gmc:sync`, `allegro:lastEventId`, cache indeksu wyszukiwarki, zbiory SKU). Prefiks wymagałby przepisania warstwy Redis. Osobna baza na workera daje izolację bez zmiany kodu. SRH w trybie `file` mapuje token na connection string z numerem bazy; config generuje `tests/infra/srh-tokens.gen.ts`. **Do potwierdzenia w 1.1b:** czy SRH (Redix) honoruje `/N` w URI. Jeśli nie, plan B: osobny kontener SRH na slot.
- **Czyszczenie:** `beforeAll` w setupFile każdego pliku czyści projekt workera (Firestore `DELETE /emulator/v1/projects/<p>/databases/(default)/documents`, Auth `DELETE /emulator/v1/projects/<p>/accounts`, pliki w buckecie, `FLUSHDB`). `afterAll` robi to samo, żeby nie trzymać danych w pamięci emulatora. Czyszczenie na starcie jest ważniejsze, bo działa też po przerwanym przebiegu.
- **Współbieżność w jednym worktree** (implementer i Verifier naraz): `run.sh` bierze `flock` na `.test-int.lock`. Drugi przebieg czeka.
- **Projekt dev nie jest osiągalny:** projectId `demo-*` sprawia, że emulator nie łączy się z Google, a hosty emulatorów w env kierują Admin SDK do emulatora.
- Pamięć: jeden JVM emulatora (~0,7–1 GB) na maszynę zamiast jednego na worktree. Przy 4 agentach to różnica ok. 3 GB w limicie 7,5 GB.

**Konfiguracja Vitest `int`:** `pool: "forks"` (gRPC Firestore w worker_threads bywa niestabilny), `maxWorkers: 4`, `testTimeout: 20_000`, `hookTimeout: 30_000`, `retry: 0` (int jest deterministyczny, flaky = bug).

**Zewnętrzne integracje w `int`:** wszystkie bazowe URL-e (Allegro, P24, InPost, GMC) = `http://127.0.0.1:9`. To nie jest mock: kod wykonuje prawdziwe żądanie i dostaje prawdziwy błąd połączenia. Pozwala to deterministycznie testować ścieżki błędów (np. P24 B20, §8). E-mail: `RESEND_API_KEY=re_test_dummy`, `RESEND_BASE_URL=http://127.0.0.1:9` (SDK Resend 6.6 czyta `RESEND_BASE_URL`). Checkout loguje błąd wysyłki, zamówienie powstaje. Treść maili testuje `sandbox:resend`.

### 4.4 Kontekst żądania Next w Vitest (→ T1)
Bez kontekstu żądania kod aplikacji nie działa w Vitest. Sprawdzone w Next 15.5.7: `revalidatePath` poza żądaniem rzuca `Invariant: static generation store missing` (`next/dist/server/web/spec-extension/revalidate.js:79`), a jest wołane w ścieżce checkoutu (`syncOffersAvailabilityInternal`). `cookies()` poza żądaniem też rzuca. Bez tego nie przejdzie ani checkout, ani `requireUser`.

Rekomendacja: aliasy w `vitest.config.ts`:
- `server-only` → `tests/support/shims/empty.ts`. Nie używamy warunku `react-server` globalnie, bo zmieniłby rozwiązywanie `react` i zepsułby renderowanie szablonów maili.
- `next/headers` → `tests/support/next/headers.ts`: `cookies()`/`headers()` czytają z `AsyncLocalStorage` ustawianego przez `withRequest()`/`callRoute()`. Poza zakresem rzucają, jak Next.
- `next/cache` → `tests/support/next/cache.ts`: `revalidatePath`/`revalidateTag` zapisują wywołania w bieżącym kontekście, więc test może sprawdzić, *czy* cache został unieważniony. Poza zakresem rzucają.
- `"use server"` to w Vitest zwykły literał, więc akcje są zwykłymi funkcjami async. `next/server` (`NextRequest`/`NextResponse`) i `next/navigation` (`redirect` rzuca `NEXT_REDIRECT`) działają bez zmian.

To odstępstwo od „mockujemy tylko czas”. Podmieniamy jednak kontekst frameworka (dostarczenie ciasteczek wejściowych, rejestr unieważnień), a nie zachowanie aplikacji ani zewnętrznej usługi. Prawdziwy framework testuje L2 (E2E). W Etapie 2 (Next 16) shim trzeba dopasować do nowych sygnatur (`revalidateTag(tag, profile)`, `updateTag`). To kilka linii w jednym pliku.

### 4.5 QStash w `int`
- Trasy workerów i `qstashPostHandler` testujemy w procesie: `signedQstashRequest()` buduje **prawdziwy** JWT HS256 kluczem `QSTASH_CURRENT_SIGNING_KEY` (publiczne klucze `qstash dev`, te same co w `compose.yaml`). Weryfikuje go prawdziwy `verifySignatureAppRouter`. B2 (zły podpis → 500) to jeden test.
- `qstash dev` w `int` nie jest potrzebny. Publikację z workerów (łańcuch paczek) wymusza tylko synchronizacja Allegro, a ta i tak wymaga sandboksa. Odchodzę tu od PLAN §5, bo serwer bez konsumenta to tylko koszt.

### 4.6 `sandbox`
- Dane aplikacji: emulator (projectId `demo-kama-s<slot>-sbx`, Redis jak w `int`). Prawdziwe są tylko zewnętrzne API.
- Klucze: `.env.dev` z głównego checkoutu (ta sama ścieżka co w `dev-stack.sh`: `git rev-parse --git-common-dir`). Loader bierze **tylko** klucze sandboksów (lista dozwolonych: `AL1_*`, `ALLEGRO_*`, `NEXT_PUBLIC_ALLEGRO_*`, `P24_*`, `NEXT_PUBLIC_P24_*`, `INPOST_*`, `NEXT_PUBLIC_INPOST_*`, `RESEND_API_KEY`, `GOOGLE_MERCHANT_*`). Firebase i Upstash pochodzą z env testowego. Potem `assertDevStackIsIsolated()`.
- Token Allegro: dzierżawa tokenu dostępu (§5.3), zapisana do emulatora przez `globalSetup`.
- Łańcuch synchronizacji: profil `qstash` infrastruktury plus `tests/support/route.ts#serveRoutes()`, czyli efemeryczny serwer `node:http` w procesie testu, który przekazuje żądania do handlerów tras. `qstash dev` dociera do niego przez `host.docker.internal` (`extra_hosts: host-gateway`).
- `retry: 1` (PLAN §8), `maxWorkers: 1` per projekt integracji. Sandboksy są wspólne i wolne.
- Brakujące klucze (GMC dziś) → `sandboxGap("GAP-GMC", …)`, raportowane głośno (§8), nie `skip`.
- Sprzątanie: `afterAll` kończy oferty Allegro z prefiksem `KT-<runId>-` (sandbox nie pozwala usuwać ofert, tylko je zakończyć), anuluje przesyłki InPost. `scripts/test/sandbox-leftovers.ts` tylko **listuje** pozostałości po prefiksie `KT-`. Masowe sprzątanie wyłącznie za Twoją zgodą (AGENTS.md).
- Zakaz w `sandbox`: synchronizacja wszystkich ofert, operacje masowe na ofertach sandboxa (B19: testy same tworzą i kończą swoje oferty).

### 4.7 Jak uruchamia się `int`
- **Lokalnie:** `npm run test:int` → `run.sh`: sprawdzenie Node 22 → `infra.sh ensure` (start `kama-test-infra`, jeśli nie działa; `--wait` na healthcheckach; obraz emulatora budowany raz) → `flock` → `vitest run --project int`. Infrastruktura zostaje uruchomiona (szybkie kolejne przebiegi). `test:infra:down` ją zatrzymuje.
- **CI:** ten sam `infra.sh ensure` (Compose na runnerze), slot 0, potem ten sam Vitest (§9).

---

## 5. Środowisko E2E z własną bazą (D8)

### 5.1 Przepływ `scripts/dev-stack.sh up --own-db`
1. `own-db.ts ensure e2e-<slug>`: tworzy bazę Firestore (Native, lokalizacja odczytana z `(default)`), jeśli nie istnieje. Odmawia, gdy projekt ∉ `DEV_FIREBASE_PROJECT_IDS` albo nazwa ∉ `^e2e-`.
2. `own-db.ts apply-indexes e2e-<slug>`: wdraża `firestore.indexes.json` (indeksy złożone + `fieldOverrides`) przez REST Firestore Admin API i czeka na `READY`. Na pustej bazie to minuty.
3. `env_set .env.local FIRESTORE_DATABASE_ID e2e-<slug>` (po skopiowaniu `.env.dev`, więc przetrwa każde `up`). `firebaseAdmin.ts` już honoruje tę zmienną. **Zmiana kodu aplikacji nie jest potrzebna.**
4. Zwykłe `up`.

`destroy --own-db` dodatkowo usuwa bazę, użytkownika testowego Auth i prefiks Storage. Bez flagi baza zostaje, bo usuwanie jest nieodwracalne.

Wykonanie: skrypt w stylu `scripts/dev-stack/authorized-domains.ts` (token konta serwisowego dev z `.env.dev`, REST). Konto serwisowe potrzebuje jednorazowo ról `roles/datastore.owner` (tworzenie/usuwanie bazy) i `roles/datastore.indexAdmin` (→ T5). Alternatywa: drukowanie komend `gcloud` do ręcznego wykonania przez Ciebie.

**Nie** dodajemy sekcji `firestore` do `firebase.json` ani `.firebaserc`. `firebase deploy` w repo nie może mieć celu, który da się pomylić z produkcją.

### 5.2 Indeksy
- Źródło: `own-db.ts export-indexes` czyta indeksy z `(default)` projektu dev (tylko odczyt metadanych) i zapisuje `firestore.indexes.json`. Wymaga roli `datastore.indexAdmin` albo `datastore.viewer` (odczyt). Plik commitujemy.
- Ryzyko: dev może mieć mniej indeksów niż produkcja, bo indeksy tworzone z linków w błędach powstawały osobno. Proponuję jednorazowe porównanie liczby i listy indeksów z konsolą produkcji, które robisz Ty, tylko do odczytu. Agent nie używa kluczy produkcyjnych.
- **Emulator nie egzekwuje indeksów złożonych.** Brakujący indeks wyjdzie dopiero w E2E (L2), nie w L1. To świadoma luka (§12).

### 5.3 Token Allegro AL1 (→ T4)
Fakty z kodu: `server-actions/allegro/auth.ts` czyta i odświeża `allegroAuthData/tokens` przez `adminDB`, czyli w **bazie środowiska**. Odświeżanie zużywa refresh token (rotacja), dlatego dziś jest transakcją na jednym wspólnym dokumencie. Redirect URI jest zarejestrowany tylko dla `main-dev`.

| Opcja | Opis | Za | Przeciw |
|---|---|---|---|
| A. Kopia refresh tokena do własnej bazy | skrypt kopiuje cały dokument | prosto | **Odrzucona.** Pierwsze odświeżenie w jednej bazie unieważnia token w drugiej. Rozłącza AL1 wszystkim środowiskom do ręcznej reautoryzacji. |
| **B. Dzierżawa tokenu dostępu (rekomendacja)** | `scripts/test/allegro-token-lease.ts` czyta wspólny dokument, a gdy token jest wygasły, odświeża go **istniejącą funkcją aplikacji** (`getAllegroUserAccessTokens`, ta sama transakcja). Do własnej bazy/emulatora zapisuje **tylko** `{AL1: {accessToken, expiresAt}}`, bez refresh tokena. | zero zmian w kodzie aplikacji; zero ryzyka rotacji; ten sam mechanizm dla `sandbox` (emulator) i E2E (własna baza) | Token żyje ok. 12 h; po wygaśnięciu środowisko z własną bazą głośno zgłasza „Brak refresh tokena”, trzeba ponowić dzierżawę. Gdy wspólny token ma mniej niż `minTtl` (domyślnie 45 min) i jeszcze nie wygasł, skrypt nie może wymusić odświeżenia bez zmiany kodu. Kończy się wtedy komunikatem „spróbuj po HH:MM”. |
| C. Szew `ALLEGRO_TOKENS_DATABASE_ID` | dokument tokenów czytany i odświeżany w `(default)`, reszta danych we własnej bazie | środowisko działa dowolnie długo | zmiana w kodzie tokenów tuż przed 4A; nie działa w `sandbox`, bo proces z `FIRESTORE_EMULATOR_HOST` nie dosięgnie prawdziwej bazy |
| D. Osobne konto/aplikacja sandbox Allegro dla E2E | własna autoryzacja | pełna izolacja | relay OAuth, kolejny redirect URI i konto do utrzymania; przerost formy przy jednym właścicielu |

Rekomendacja: **B**. Do C przechodzimy, jeśli środowiska z własną bazą zaczną żyć dłużej niż dzień. Dzierżawa odpala się w `globalSetup` E2E i `sandbox` oraz ręcznie przez `dev-stack.sh allegro-token`. Skrypt potrzebuje Redisa (funkcja cache'uje token), więc dostaje lokalny SRH z infrastruktury testów, **nigdy** `.env.local`.

Obejście B18 w E2E: po `FLUSHALL` Redisa stacka `/api/allegro/status` zwraca `AL1:false` i sidebar przekierowuje admina na `/admin-auth/allegro-connect`. `globalSetup` po zalogowaniu wywołuje jedną trasę admina korzystającą z Allegro (np. `GET /api/allegro/categories`), co rozgrzewa cache. Robi to przez API aplikacji, a nie przez wpis do Redisa. Test znanego błędu B18 jest osobny (1.3b).

### 5.4 Użytkownicy i logowanie
- Logowanie w aplikacji odbywa się **wyłącznie** przez `signInWithPopup` Google. Playwright tego nie zautomatyzuje, więc pozycja „login” z PLAN §5 nie może przejść przez UI.
- `globalSetup`: Admin SDK tworzy (idempotentnie) użytkownika `e2e-<slug>-admin` w Auth projektu dev (Auth jest wspólny dla wszystkich baz, stąd uid z prefiksem slugu; to jeden użytkownik, nie operacja masowa). Następnie custom token → REST `signInWithCustomToken` → `idToken` + `refreshToken` → **prawdziwy** `POST /api/auth/login` → cookie `sessionId` → `storageState`. Rola: seed `users/e2e-<slug>-admin {role: "ADMIN"}` we własnej bazie. Analogicznie `e2e-<slug>-unverified` do testów 403.
- UI testujemy pod kątem: przekierowania bez sesji, wylogowania i 403 dla roli bez uprawnień. Formularz logowania Google zostaje nieprzetestowany (luka, §12).

### 5.5 Seed
- Fixtures, nie kopia danych dev. `tests/e2e/support/seed-runner.ts` przed każdym przebiegiem: guard (`^e2e-`) → `recursiveDelete` kolekcji głównych **własnej** bazy → zapis seedu przez buildery z `tests/fixtures` (walidowane Zod). 1.1 dostarcza seed minimalny: 1 kategoria, 1 tabela rozmiarów, 2 produkty, 2 oferty DTC z dostępnością, użytkownicy. 1.6 rozszerza seed w `tests/e2e/seed/`.
- Storage (wspólny bucket dev): kilka małych zdjęć pod prefiksem `e2e/<slug>/`, nadpisywane przy każdym przebiegu, usuwane przy `destroy --own-db`.
- Redis stacka: `docker compose -p <projekt> exec -T redis redis-cli FLUSHALL` przed seedem (cache indeksu wyszukiwarki, sesje, tokeny). Redis jest lokalny dla stacka, więc nikt inny tego nie odczuje.
- Kolejność globalSetup: guardy → flush Redis → wipe + seed → dzierżawa tokenu Allegro → logowanie (storageState) → rozgrzanie cache Allegro → rozgrzanie tras (`next dev` kompiluje na żądanie).

### 5.6 Adres, P24 i webhook (→ T6, T7)
- **Rekomendacja:** Playwright `baseURL = http://localhost:<APP_PORT>` z `.env` worktree. Pomija Cloudflare Access (bez tokenu serwisowego i bez wycieku nagłówków `CF-Access-*` do P24). Cookie `secure` jest wyłączone poza produkcją, więc sesja działa po HTTP.
- Webhook P24 idzie przez tunel: `urlStatus = NEXT_PUBLIC_BASE_URL/api/p24/status` (`https://<slug>-dev.kama-obuwie.pl`), a reguła Access „Bypass” dla tej ścieżki już istnieje. Test P24: rejestracja → strona sandboksa P24 → płatność testowa → **nie** podążamy za `urlReturn` (publiczny host za Access) → polling statusu zamówienia przez panel na `localhost` do „opłacone” (timeout 90 s).
- Tryb serwera: `next dev` w stacku (→ T7). Rozgrzanie tras w globalSetup, `workers: 1`, `fullyParallel: false` (jedna baza, checkout zmienia stany), `retries: 1` z trace na retry.
- E-maile: checkout wysyła prawdziwy e-mail. Dziś odbiorca spoza produkcji jest zaszyty (`studio.codebucket@gmail.com`), więc każdy przebieg E2E zaśmieca Twoją skrzynkę. Szew S2 (§6) pozwala ustawić `delivered@resend.dev`.
- Zakazy w E2E: zapisy do sandboksa Allegro (pipeline produktu = publikacja w sklepie, nie na Allegro), synchronizacje.

---

## 6. Wymagane szwy w kodzie

Każdy to osobny, mały commit z L1, recenzowany jak zmiana produkcyjna. Bez ustawionych zmiennych zachowanie jest identyczne jak dziś.

| # | Plik | Zmiana | Po co | Ryzyko produkcyjne |
|---|---|---|---|---|
| S1 | — | **Brak zmiany** w `firebase/firebaseAdmin.ts` | Admin SDK 13.2 sam honoruje `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST`; `FIRESTORE_DATABASE_ID` jest już obsłużone | brak |
| S2 | `server-actions/emails/orderEmails.ts` | odbiorca poza produkcją: `process.env.EMAIL_NONPROD_RECIPIENT ?? "studio.codebucket@gmail.com"` | E2E/sandbox wysyłają na `delivered@resend.dev`, zgodnie z PLAN §5 | brak: gałąź produkcyjna (`isProduction`) nietknięta. Do sprawdzenia w 1.5: czy nadawca `onboarding@resend.dev` może pisać na `delivered@resend.dev` (jeśli nie, potrzebna zweryfikowana domena dev) |
| S3 | `lib/firebaseTokenRefresh.ts` | gdy ustawione `FIREBASE_AUTH_EMULATOR_HOST`, bazowy URL `http://<host>/securetoken.googleapis.com` zamiast `https://securetoken.googleapis.com` | test „wygasła/odwołana sesja → odświeżenie” w `int` nie może wołać prawdziwego Google (dziś poszedłby tam z fałszywym kluczem API i „przeszedłby” przypadkiem) | brak: zmienna nigdy nie jest ustawiona na App Hosting. Dodatkowa ochrona: szew ignoruje zmienną przy `NEXT_PUBLIC_NODE_ENV=production` |
| S4 | `scripts/dev-stack.sh`, `scripts/dev-stack/own-db.ts` | `up --own-db`, `destroy --own-db`, `allegro-token` | §5 | tylko narzędzia dev; guard projektu dev i `^e2e-` |
| S5 | `package.json`, configi | skrypty, devDependencies | §2 | build produkcyjny bez zmian (devDependencies) |
| (opcja) S6 | `server-actions/allegro/auth.ts` | `ALLEGRO_TOKENS_DATABASE_ID` | tylko gdy wybierzesz T4=C | niskie, ale dotyka kodu tokenów |

Świadomie **nie** proponuję: prefiksu kluczy Redis (§4.3), wstrzykiwania zależności do akcji, flag „test mode” w logice biznesowej.

---

## 7. Macierz autoryzacji

### 7.1 Enumeracja (generowana, nie ręczna)
- **Akcje:** glob plików z dyrektywą `"use server"` na górze (dziś 30 plików, 128 eksportów, część to typy). Test importuje każdy moduł i bierze eksporty `typeof === "function"`. Dziś nie ma inline'owych `"use server"`. Test strażnik wykrywa je grepem i failuje, jeśli się pojawią, bo nie da się ich enumerować przez import.
- **Trasy:** glob `app/api/**/route.ts` (dziś 56), eksporty `GET|POST|PUT|PATCH|DELETE`. Ścieżka URL z katalogu; segmenty dynamiczne wypełnia `test-id`.
- **Polityka:** `tests/int/auth-matrix/policy.ts` (1.3b), mapa `"server-actions/orders/orders.ts#createOrder"` / `"DELETE /api/orders/[id]"` → `{ access: "ADMIN_OR_VERIFIED" | "ADMIN" | "PUBLIC" | "QSTASH" | "OAUTH", reason?, bug? }`. Stan początkowy z `inventory/auth-hotfix.md`.
- **Reguła kompletności:** element bez wpisu w polityce → czerwony test „nowy eksport/trasa bez polityki”. To spełnia wymóg PLAN, że nowa akcja bez auth czerwieni CI: nie da się jej dodać bez świadomej decyzji w polityce, a decyzja jest potem weryfikowana. Wpis bez odpowiadającego elementu też jest błędem (martwa polityka).

### 7.2 Przypadki
Dla każdej akcji i trasy bez `PUBLIC`, wewnątrz `withRequest()`:

| Sesja | Oczekiwanie: akcja | Oczekiwanie: trasa |
|---|---|---|
| brak | rzuca `AuthorizationError("UNAUTHORIZED")` | 401 |
| `UNVERIFIED` (prawdziwy login przez emulator Auth + `/api/auth/login`) | `FORBIDDEN` | 403 |
| `VERIFIED` przy polityce `ADMIN` | `FORBIDDEN` | 403 |
| rola dozwolona | **nie** rzuca `AuthorizationError` (może rzucić inny błąd przez brak argumentów) | status ≠ 401/403 |

- `QSTASH`: brak podpisu → 401, zły podpis → 401 (B2 dziś daje 500 → znany błąd), poprawny podpis → ≠ 401/403.
- Akcje wołane są bez argumentów. Funkcja bez guardu może wtedy coś zrobić, ale tylko na izolowanym projekcie emulatora, a każde wyjście na zewnątrz trafia w `127.0.0.1:9`. Timeout przypadku 10 s.
- Kolejność „auth przed walidacją” jest egzekwowana: akcja, która przy braku sesji rzuca błąd walidacji zamiast `AuthorizationError`, jest czerwona.

### 7.3 Znane braki
Około 40 eksportów z ignorowanym `verifyUser` (B11) i eksporty B15 (`getAllegroUserAccessToken(s)`, `exchangeCodeForTokens`, `checkAccountInfo`, `createOrder`, `updateOrder`, `registerTransaction`…) dostają w polityce `bug: "B11"`/`"B15"` i przechodzą przez `knownBug()` (§8). Etap 4 przeniesie je do `server-only` i usunie z globu. Wtedy wpis polityki znika jako martwy, co jest jawną zmianą w przeglądzie.

`createOrder` dziś nie ma auth, a checkout (`POST /api/orders`) go potrzebuje. Polityka: `bug: "B11"` z uzasadnieniem. Docelowo serwis checkoutu bez sesji i akcja admina z sesją.

### 7.4 Warstwa HTTP
- **L1 (int):** handlery tras wołane w procesie (`callRoute`). Testuje logikę guardów, nie routing Next.
- **L2 (E2E):** `tests/e2e/auth-matrix.api.spec.ts` (1.6) wysyła prawdziwe żądania HTTP bez cookie na `localhost:<APP_PORT>` dla tej samej listy tras (statyczny parse `export … GET|POST…` z `route.ts`, bez importu kodu). To następca skryptu curl z hotfixa (58 kombinacji).
- **Akcje osiągalne z bundli** (opcjonalnie, krok 1.1h): po `next build` skrypt czyta `.next/server/server-reference-manifest.json` i sprawdza, że każda wystawiona akcja ma w polityce wpis inny niż `PUBLIC` bez uzasadnienia. **Do weryfikacji:** czy manifest w 15.5 zawiera nazwę pliku i eksportu dla ID.

---

## 8. Mechanizm „znany błąd”

**Helper zamiast gołego `it.fails`.** `it.fails` przechodzi przy *dowolnym* błędzie, także przy zepsutym fixturze, braku emulatora czy literówce. Test znanego błędu byłby wtedy zielony z niewłaściwego powodu.

```ts
knownBug("B1", "usunięcie zamówienia przywraca stan oferty", async () => {
  // asercje POPRAWNEGO zachowania
});
```
Semantyka (`tests/support/known-bug.ts`):
- tytuł `[BUG B1] …`, ID musi pasować do `^(B\d+|NEW-1\.\d-\d+)$`,
- ciało rzuca **błąd asercji** (`AssertionError` z `expect`) → test zielony, wpis „potwierdzony” w raporcie,
- ciało rzuca inny błąd (TypeError, sieć, timeout) → test **czerwony** („test znanego błędu nie działa”),
- ciało przechodzi → test **czerwony**: „B1 już nie występuje, usuń oznaczenie (TEST-CHANGE)”. Naprawa buga wymusza świadomą zmianę testu.

Playwright: `knownBugE2E("B4", …)` = `test.fail()` plus adnotacja `{type: "known-bug", description: "B4"}`. Tam rozróżnienie typu błędu jest słabsze, co akceptujemy.

**Raportowanie:** reporter Vitest (i Playwright) na końcu drukuje tabelę `ID | test | status` i zapisuje `test-results/known-bugs.json`. Verifier wkleja ją do `LOG.md`, a CI publikuje jako artefakt i summary joba.

**Luki sandboksów:** `sandboxGap("GAP-GMC", "brak kluczy konta testowego GMC")` dla brakującego klucza zgłasza wpis w tym samym raporcie (sekcja „Luki”) i oznacza test jako pominięty **z ID**. Nic nie znika po cichu.

**Zakazy (`test:check`, w L1):** `it.skip`, `describe.skip`, `.only`, `.todo`, `test.fixme`, `it.fails` poza helperem. Do tego `allowOnly: false` w Vitest i `forbidOnly: true` w Playwright.

**Wstępne przypisanie znanych błędów:**

| ID | Warstwa / krok | Oczekiwane POPRAWNE zachowanie (asercja) |
|---|---|---|
| B1 | int 1.3a | po `DELETE /api/orders/[id]` dostępność oferty wraca do stanu sprzed zamówienia |
| B2 | int 1.1 (dowód mechanizmu) | zły nagłówek `Upstash-Signature` → 401 |
| B3 | int 1.3a | `POST /api/orders` z nieistniejącą ofertą / brakiem stanu → 4xx z komunikatem (kontrakt → T10) |
| B4 | int 1.3a | powiadomienie P24 z błędnym `sign` → odrzucone (4xx), transakcja pozostaje `INITIATED`, `verifyTransaction` niewołane |
| B7 | int 1.3a | `lineItems[].price` = cena DTC z bazy, nie z koszyka; przychód w `salesDaily` liczony z ceny serwerowej (koszyk z `price: 0.01` przy DTC 199) |
| B9 | int 1.3a | odpowiedź `POST /api/orders` nie zawiera pól wewnętrznych (`stats`…); kontrakt → T10 |
| **B20 (nowy)** | int 1.3a + sandbox 1.5 | błąd/wyjątek `verifyTransaction` (P24 niedostępny: `127.0.0.1:9` w int; nieistniejący `orderId` w sandboksie) **nie** oznacza transakcji jako `FAILED` terminalnie, a handler odpowiada kodem ≠ 2xx, żeby P24 ponowił; kolejne poprawne powiadomienie potwierdza płatność |
| B18 | int 1.3b | `/api/allegro/status` = `AL1:true`, gdy token jest w Firestore, a Redis pusty |
| B11/B15 | int 1.3b (macierz) | wywołanie bez sesji → `UNAUTHORIZED` |
| B8, B16 | e2e 1.6 (opcjonalnie) | strona thank-you nie ujawnia danych bez sekretu; nawigacja po etykiecie Allegro |
| B12 | int 1.4 | do ustalenia przez 1.4: błąd spójności przy usuwaniu produktu czy tylko dane dev |

Uwaga do B20: to nowy problem z dzisiejszej analizy, nie tylko B4. Fałszywe powiadomienie ze znanym `sessionId` (bez podpisu, B4) albo przejściowy błąd P24 przy weryfikacji oznacza transakcję jako `FAILED`. `FAILED` i `COMPLETED` dają wczesne 200 bez weryfikacji, więc prawdziwa płatność nie zostanie już nigdy potwierdzona automatycznie. Proponuję też B21: `POST /api/p24/register` nie sprawdza `paymentType`/statusu zamówienia (punkt 8 inwentarza hotfixa, nieobecny w backlogu).

---

## 9. CI (L1) i co zostaje lokalnie

`.github/workflows/ci.yml`, trigger `push` (wszystkie gałęzie) i `workflow_dispatch`, `concurrency` per ref z anulowaniem. Jeden job `l1` na `ubuntu-latest`, timeout 30 min:

1. checkout, `actions/setup-node` (`node-version-file: .nvmrc`, cache npm), `npm ci`
2. `npm run typecheck` → `npm run lint` → `npm run test:check` → `npm run test:unit`
3. `scripts/test/infra.sh ensure` (Compose; obraz emulatora budowany z cache `type=gha`)
4. `npm run test:int` (slot 0, reporter JUnit + known-bugs)
5. `npm run build` z env-atrapą: wygenerowany klucz PEM, projectId `demo-kama-ci`, `FIRESTORE_EMULATOR_HOST` wskazujący działający emulator. Prerender stron, które czytają Firestore, dostanie wtedy puste dane zamiast błędu połączenia z Google. **Do weryfikacji w 1.1h**, bo baseline budował z prawdziwą bazą dev.
6. artefakty: `test-results/**`, summary znanych błędów.

**Sekrety w GitHub: żadne.** Emulatory i atrapy ich nie potrzebują.

**Lokalnie (maszyna musi być włączona):** `test:sandbox`, `test:e2e`, cała bramka L2. Nightly sandbox (PLAN 1.1 wymienia `nightly-sandbox.yml`) proponuję jako lokalne zadanie cykliczne, nie workflow GitHub (→ T8).

**Uwaga o roli CI przy D10:** praca idzie lokalnymi merge'ami bez PR. CI zadziała tylko dla gałęzi wypchniętych na GitHub. Faktyczną bramką L1 pozostaje przebieg lokalny implementera i Verifiera, a CI jest siatką bezpieczeństwa. Jeśli gałęzie etapu nie są pushowane, CI nic nie da.

---

## 10. Podział 1.1 na kroki

Każdy krok: jeden commit, diff ≤ ok. 400 linii (bez lockfile), L1 na końcu (od 1.1b z `test:int`).

| Krok | Zawartość | Zależy od | Bramka / „done” |
|---|---|---|---|
| **1.1a** Fundament | devDeps (vitest, jose), `vitest.config.ts` (projekty, alias `@`, aliasy shimów, JSX automatic), `tests/support/env/{unit,guards}.ts`, `shims/empty.ts`, `next/{headers,cache,request-context}.ts`, skrypty `typecheck`/`test:unit`/`test:check`, `check-no-skip.sh`, 1 test unit (`generateOrderNumber`) | — | `typecheck`, lint, `test:unit` zielone; guard Node 22 działa (czerwony na v26) |
| **1.1b** Infrastruktura | `tests/infra/{compose.yaml,emulator.Dockerfile,srh-tokens.gen.ts}`, `firebase.json` (tylko emulators, `singleProjectMode: false`, host `0.0.0.0`), `scripts/test/{infra.sh,run.sh}` (flock, slot) | 1.1a | `infra.sh ensure` startuje z zimnego stanu; potwierdzone `/N` w SRH; dwa równoległe `run.sh int` z różnych worktree nie kolidują |
| **1.1c** Wsparcie int | `env/int.ts`, `firebase.ts`, `redis.ts`, `route.ts`, `session.ts`, `qstash.ts`, smoke: izolacja dwóch workerów, `asRole("ADMIN")` → `requireUser` OK, anonim → `UNAUTHORIZED` | 1.1b | `test:int` zielony 3× z rzędu |
| **1.1c-S3** Szew | `lib/firebaseTokenRefresh.ts` (S3) + test int odświeżenia sesji przez emulator | 1.1c | L1; review Opus (auth) |
| **1.1d** Fixtures i znane błędy | `tests/fixtures/*` (parse przez schematy Zod aplikacji), `known-bug.ts`, reporter, `sandboxGap`, test `[BUG B2]` jako dowód mechanizmu | 1.1c | reporter pokazuje B2; sztucznie zepsuty fixture daje czerwony, nie zielony |
| **1.1e** Sandbox env | `env/sandbox.ts` (allowlista kluczy z `.env.dev`, `assertDevStackIsIsolated`), `allegro-token-lease.ts`, projekty `sandbox:*`, `serveRoutes`, profil `qstash`, smoke: P24 `testAccess`, Allegro `GET /me` z dzierżawionym tokenem | 1.1c ‖ 1.1d | wymaga Twojej zgody na wywołania sandboksów; zielone `test:sandbox` |
| **1.1e-S2** Szew | `orderEmails.ts` (S2) | 1.1a | L1 |
| **1.1f** Własna baza | `own-db.ts` (export-indexes/ensure/apply-indexes/wipe/delete, guardy), `dev-stack.sh up/destroy --own-db`, `allegro-token`, `firestore.indexes.json` (eksport) | 1.1a ‖ 1.1c | **wymaga Ciebie:** role SA (T5), zgoda na `up --own-db`; baza `e2e-refactor-stage-1` utworzona, indeksy `READY` |
| **1.1g** Playwright | `playwright.config.ts`, `tests/e2e/support/*` (global setup z §5.5, logowanie API), seed minimalny, 2 smoke: home renderuje produkt z seedu; panel zamówień otwiera się z `storageState` i bez przekierowania na allegro-connect | 1.1f, 1.1d, 1.1e (dzierżawa) | zgoda na `up`; `test:e2e` zielone 2× z rzędu |
| **1.1h** CI | `.github/workflows/ci.yml`, build w CI z atrapą env, opcjonalnie skrypt manifestu akcji | 1.1d | zielony run na GitHub (wymaga pusha gałęzi) |

Równoległość: po 1.1c można prowadzić równolegle 1.1d, 1.1e, 1.1f (różne pliki; `package.json` zmienia tylko 1.1a/1.1b, później skrypty dopisuje supervisor). 1.1g na końcu. Maksymalnie 3 implementerów naraz.

**Start 1.2–1.6:** 1.2 może ruszyć po 1.1a. 1.3a/1.3b/1.4 po 1.1d. 1.5 po 1.1e. 1.6 po 1.1g. Rekomenduję podział 1.3 na 1.3a i 1.3b (→ T12), bo w obecnej postaci to krok L z najbardziej ryzykownym obszarem.

---

## 11. Decyzje dla Ciebie

**T1. Kontekst żądania Next w Vitest** (§4.4)
- a) **Shimy `next/headers` i `next/cache` przez alias (REKOMENDACJA).** Za: stabilne API publiczne, przeżyje Next 16 z drobną poprawką, testy w procesie szybkie. Przeciw: odstępstwo od „mockujemy tylko czas”; framework realnie testuje dopiero E2E.
- b) Uruchamianie w wewnętrznych `workAsyncStorage`/`workUnitAsyncStorage` Next. Za: prawdziwy kod Next. Przeciw: API wewnętrzne, prawie na pewno pęknie w Etapie 2, czyli dokładnie wtedy, gdy testy mają chronić.
- c) Tylko HTTP na `next start`. Za: maksymalna wierność. Przeciw: build przy każdym kroku (minuty, 6 GB RAM), akcje nieosiągalne bez ID, L1 przestaje być „na każdy krok”.

**T2. Warstwa sterowników `tests/drivers/*`** (§3)
- a) **Testy int/sandbox wołają kod tylko przez sterowniki (REKOMENDACJA).** Etap 3/4 zmienia sygnatury (`service(ctx, input)`), usuwa route'y (konsolidacja API) i przenosi akcje. Bez sterowników zmiana dotknie asercji w dziesiątkach plików, a zasada „tylko importy” z §4 PLAN będzie fikcją. Zmiana sterownika = przegląd „bez zmiany asercji”.
- b) Importy bezpośrednie i akceptacja, że Etap 4 przepisze testy z `TEST-CHANGE`. Za: mniej kodu teraz. Przeciw: siatka testów traci wartość dokładnie w refaktorze, dla którego powstaje.
- Konsekwencja a): testy route'ów, które znikną w Etapie 4, opisują zachowanie (np. „admin usuwa zamówienie”), a sterownik dziś woła `DELETE /api/orders/[id]`, jutro akcję.

**T3. Topologia infrastruktury int** (§4.3)
- a) **Wspólna na maszynę, namespacing slot × worker (REKOMENDACJA).** Jeden JVM, porty stałe, szybki start.
- b) Per worktree (projekt Compose na slot). Prostsze, ale ok. 1 GB RAM na worktree przy limicie Dockera 7,5 GB i działających dev-stackach.
- c) Efemeryczna na przebieg (`emulators:exec`). Najczystsze, ale +10–20 s każdego przebiegu i problem z portami przy równoległości.

**T4. Token Allegro dla własnej bazy i sandboxa** (§5.3): **B, dzierżawa tokenu dostępu (REKOMENDACJA)**; C (szew `ALLEGRO_TOKENS_DATABASE_ID`), jeśli środowiska z własną bazą mają żyć dłużej niż 12 h; A odrzucona; D przerost formy.

**T5. Kto zarządza nazwanymi bazami**
- a) **Konto serwisowe dev dostaje jednorazowo `roles/datastore.owner` i `roles/datastore.indexAdmin`, skrypt z guardami (REKOMENDACJA).** Automatyzacja `up --own-db`. Przeciw: SA z `.env.dev` (obecne w każdym worktree) może usuwać bazy w projekcie dev, także `(default)`. Mitygacja: guard `^e2e-` w skrypcie, ale to tylko konwencja, nie IAM. IAM Conditions na nazwę zasobu bazy jest możliwy, warto ustawić.
- b) Ty uruchamiasz komendy `gcloud` drukowane przez skrypt. Bezpieczniej, ale ręcznie przy każdym nowym środowisku E2E (raz na etap, więc akceptowalne).
- Jeśli wolisz minimum uprawnień SA: **b**.

**T6. Adres E2E:** **`http://localhost:<APP_PORT>` (REKOMENDACJA)** vs publiczna domena z tokenem serwisowym Cloudflare Access (pełniejsza ścieżka, ale wymaga nowego tokenu, polityki Access i ostrożności z nagłówkami wobec stron P24).

**T7. Tryb serwera w E2E**
- a) **`next dev` jak dziś (REKOMENDACJA na Etap 1).** Bez zmian w stacku. Przeciw: wolne pierwsze wejścia, nakładka dev, inne zachowanie cache niż produkcja.
- b) Profil `next build && next start` w stacku. Bliżej App Hosting, ale build potrzebuje ok. 6 GB w kontenerze przy limicie Dockera 7,5 GB, co przy innych stackach skończy się OOM. Wrócić do tego w Etapie 2.

**T8. Nightly sandbox:** **lokalne zadanie cykliczne (REKOMENDACJA)**: bez sekretów sandboksów i SA dev w GitHub, zgodnie z PLAN 0.3. Alternatywa: `nightly-sandbox.yml` w GitHub z sekretami, co jest sprzeczne z PLAN §0 i 0.3 i wymaga dzierżawy tokenu z GitHub do wspólnej bazy dev.

**T9. B7 i P24 (B4/B20): naprawa przed testami czy znany błąd?**
- a) Naprawa przed testami. Przeciw: zmiana płatności bez siatki, ten sam wzorzec co przy AL2.
- b) **Testy znanych błędów w 1.3a, potem natychmiast osobny hotfix na `main` (REKOMENDACJA).** Test jest specyfikacją naprawy: po hotfiksie `knownBug` sam robi się czerwony i zostaje zamieniony na zwykły test. Kolejność: B20 + B4 (utrata potwierdzeń prawdziwych płatności; podpis `sign` P24 to kilka linii, bo `getSign` już istnieje), potem B7 (integralność pozycji i statystyk; kwota do zapłaty jest liczona po stronie serwera, więc klient nie płaci mniej).
- c) Czekać do Etapu 4. Przeciw: B20 może dziś gubić płatności, Etap 4 jest za kilka tygodni.
- Niezależnie od tego: produkcja nadal nie ma hotfixa auth (PLAN §8). Naprawy P24 na `main` też nie trafią na produkcję bez Twojej decyzji o wdrożeniu.

**T10. Kontrakty dla B3 i B9:** testy znanego błędu potrzebują oczekiwanego zachowania. Propozycja: B3, czyli nieistniejąca oferta / brak stanu / brak SKU → `400` lub `409` z komunikatem dla klienta (nie 500); B9, czyli odpowiedź `{ id, number }`, bo agent 1.3a sprawdzi, czego używa klient po checkout. **Potrzebna Twoja akceptacja**, inaczej test utrwali przypadkowy kontrakt.

**T11. Build w CI:** dla repo prywatnego standardowy runner Linux ma ok. 7–8 GB RAM, a build ustawia `--max-old-space-size=6144`. a) **spróbować na standardowym runnerze, przy OOM większy runner (płatny, grosze za przebieg) (REKOMENDACJA)**; b) build tylko lokalnie. Brakuje informacji: widoczność repo `viventer/kama-obuwie` i plan GitHub (`gh` nie jest zalogowany).

**T12. Podział 1.3:** **1.3a (zamówienia, checkout, statystyki, P24) i 1.3b (sesje, macierz auth, B18) (REKOMENDACJA)** vs jeden krok L.

**T13. Szew S2 (odbiorca e-maili poza produkcją):** **tak (REKOMENDACJA)**, bo inaczej każdy przebieg E2E i sandbox:resend wysyła prawdziwy mail na Twój adres gmail; vs pozostawienie.

---

## 12. Ryzyka

| Ryzyko | Skutek | Mitygacja |
|---|---|---|
| Emulator nie egzekwuje indeksów złożonych | brakujący indeks wychodzi dopiero w L2 albo na produkcji | E2E na prawdziwej nazwanej bazie z indeksami z dev; jednorazowe porównanie z produkcją (§5.2) |
| Shimy Next (T1) rozjadą się z frameworkiem | zielone int, czerwona produkcja | E2E w L2; shim rzuca poza kontekstem jak Next; aktualizacja shimu jako jawny punkt Etapu 2.1 |
| SRH nie obsługuje numeru bazy w URI | izolacja Redis per worker nie działa | weryfikacja w 1.1b; plan B: SRH na slot |
| Limit pamięci Dockera 7,5 GB | OOM emulatora albo `app` dev-stacka | jedna wspólna infrastruktura (T3a); `next dev` zamiast buildu w stacku (T7a); `test:infra:down` po pracy |
| Node 26 na hoście | niejasne błędy `firebase-admin`/build | twardy guard Node 22 w `run.sh` i setupach |
| `.env.local` wskazuje chmurę Upstash | test albo skrypt na hoście zapisze do chmury (np. `npm run rebuild-sales-daily` już dziś czyta `.env.local`) | loadery nigdy nie czytają `.env.local`; guard `UPSTASH_REDIS_URL` = `127.0.0.1`. Do rozważenia poza 1.1: usunięcie `UPSTASH_*`/`QSTASH_TOKEN` chmury z `.env.dev` |
| Dzierżawa tokenu Allegro przy prawie wygasłym tokenie | sandbox/E2E nie startuje przez maks. ok. 45 min | jasny komunikat z godziną; przejście na T4=C, jeśli to uciążliwe |
| Bug w skrypcie dzierżawy | utrata refresh tokena AL1 w sandboksie (wszystkie środowiska rozłączone) | skrypt nie implementuje odświeżania sam, tylko woła istniejącą transakcję aplikacji; nigdy nie zapisuje do `(default)`; odwracalne przez reautoryzację z `main-dev` |
| SA dev z prawem usuwania baz (T5a) | pomyłka usuwa `(default)` dev | guard `^e2e-`, IAM Condition na nazwę bazy albo T5b |
| Flaky sandboksy i `next dev` w E2E | czerwone bramki bez zmiany kodu | `retry: 1` tylko w sandbox/e2e, trace na retry, rozgrzanie tras; flaky int = bug |
| Logowanie Google niepokryte | regresja formularza logowania niewykryta | ręczny smoke logowania przy L2 (checklista w podsumowaniu etapu) |
| `knownBug` utrwala zły kontrakt (B3/B9) | naprawa „pod test” zamiast pod potrzebę | T10: kontrakt akceptujesz Ty |
| Wywołanie akcji bez argumentów w macierzy | akcja bez guardu wykona zapis | tylko izolowany projekt emulatora; zewnętrzne URL-e = `127.0.0.1:9` |
| CI nieuruchamiane przy lokalnych merge'ach (D10) | fałszywe poczucie bezpieczeństwa | L1 lokalnie u implementera i Verifiera jest bramką; CI tylko przy pushu |
| Koszt nazwanej bazy | grosze za odczyty (brak darmowego limitu) | jedna baza na etap, `destroy --own-db` po etapie |

---

## Sprzeczności z PLAN.md wykryte przy projektowaniu

1. PLAN §5 (tabela i e2e) nadal mówi o **stagingu** i „webhooku na stagingu”. D8 to zastąpiło dev-stackiem z własną bazą.
2. „W testach wolno zmieniać tylko ścieżki importów” (§4) jest niewykonalne przy planowanych w Etapie 3/4 zmianach sygnatur (`service(ctx, input)`) i usuwaniu route'ów. Rozwiązanie: T2.
3. „Mocki tylko dla czasu” (§5) jest niewykonalne in-process: Next 15.5 rzuca na `revalidatePath`/`cookies` poza żądaniem. Rozwiązanie: T1.
4. „Unikalny prefiks kluczy w Redis” (§5) jest niemożliwy bez przepisania warstwy Redis, bo klucze są zaszyte. Zastąpione bazą Redis na workera.
5. „Unikalny projectId na przebieg” jest zawodny przy globalnym rejestrze `firebase-admin` (`getApps()[0]`). Zastąpione slotem na workera.
6. E2E „login” przez UI jest niemożliwy (tylko popup Google). Logowanie idzie przez API z custom tokenem.
7. `nightly-sandbox.yml` w GitHub (1.1) kłóci się z §0 („sandboksy lokalnie”) i 0.3 („sekrety w GitHub tylko dla L1”). → T8.
8. PLAN §5 mówi o Resend `delivered@resend.dev`, a kod wysyła poza produkcją na zaszyty adres gmail. → S2/T13.
9. `docs/plans/worktree-dev-stack.md` (wariant C) zakładał „osobny token Allegro dla każdego środowiska” i relay OAuth. Przy jednym redirect URI i rotacji refresh tokena to nie działa bez relay; dzierżawa (T4) go nie wymaga.
10. Drobne: `docs/dev-stack.md` i komentarz w `dev-stack.sh` mówią o `dev.env`, a plik to `.env.dev`. `.env.dev` (kopiowany do `.env.local`) nadal zawiera klucze `AL2_*` i stary komentarz o AL2. Na hoście nie ma Javy, a PLAN 0.3 jej wymaga (tu zastąpione obrazem Dockera).

---

## Rozstrzygnięcia (2026-12-09)

| # | Decyzja |
|---|---|
| T1 | a) shimy `next/headers` i `next/cache` (wyjątek od „mockujemy tylko czas”, zaakceptowany) |
| T2 | a) sterowniki `tests/drivers/*` |
| T3 | a) wspólna infrastruktura na maszynę, slot × worker |
| T4 | B) dzierżawa access tokenu Allegro (bez refresh tokenu) |
| T5 | a) konto serwisowe dev zarządza bazami `e2e-*`. Najpierw sprawdzić, czy obecne role SA wystarczą; jeśli nie, supervisor podaje właścicielowi dokładne komendy `gcloud` (z warunkiem IAM na `e2e-*`) |
| T6 | `http://localhost:<APP_PORT>` |
| T7 | `next dev` w Etapie 1 |
| T8 | sandbox nightly jako lokalne zadanie cykliczne |
| T9 | b) testy znanych błędów w 1.3a, potem osobny hotfix na `main`: najpierw B20 + B4 (P24), potem B7 |
| T10 | kontrakty zaakceptowane: B3 → 400/409 z komunikatem; B9 → `{ id, number }` (1.3a potwierdza, czego używa klient) |
| T11 / CI | **Bez GitHub Actions.** Bramka L1 tylko lokalnie: skrypt `npm run check` (typecheck → lint → test:check → test:unit → test:int → build). Krok 1.1h = skrypt `check`, nie workflow |
| T12 | 1.3 dzielone na 1.3a i 1.3b |
| T13 | szew S2 tak |
