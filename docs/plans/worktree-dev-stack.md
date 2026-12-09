# Plan: osobne środowisko dla każdego wątku (worktree)

Status: **szkic do akceptacji**, nic nie jest jeszcze zaimplementowane.

## Cel

Każdy nowy wątek w T3 Code dostaje własny git worktree, własny stack Docker i własny publiczny adres HTTPS, np. `https://<branch>-dev.kama-obuwie.pl`. Agenci pracują równolegle i nie wpływają na siebie ani na produkcję. Wzorzec pochodzi z `~/projects/yt-comments` (`t3.json`, `scripts/dev-stack.sh`, sloty portów, wspólny Traefik), rozszerzony o Cloudflare Tunnel.

## Zasady

1. **Żadnych produkcyjnych danych ani kluczy w worktree.**
2. **Prawdziwe integracje zamiast zaślepek.** Oferta wystawiona w worktree pojawia się w sandboxie Allegro, płatność przechodzi przez sandbox P24, etykieta powstaje w sandboxie InPost.
3. **Zaślepki tylko w testach automatycznych** i tylko tam, gdzie prawdziwe wywołanie jest niemożliwe albo niedeterministyczne.
4. **Sandboxy zewnętrzne są wspólne** dla wszystkich środowisk (decyzja podjęta). Izolowane są tylko dane aplikacji: baza, Redis i kolejka.
5. **Wszystkie adresy pochodzą z jednej zmiennej** `NEXT_PUBLIC_BASE_URL`, którą skrypt ustawia per środowisko. Nic w kodzie ani w konfiguracji nie zakłada konkretnej domeny.

## Podjęte decyzje

- Wspólne sandboxy Allegro i P24 dla wszystkich środowisk.
- W środowiskach dev działa tylko jedno konto Allegro (AL1). Usunięcie AL2 z aplikacji to osobna zmiana, poza tym planem; do tego czasu kod AL2 w dev jest nieskonfigurowany i jego akcje kończą się jawnym błędem.
- Stała domena przez Cloudflare Tunnel zamiast tymczasowego tunelu.
- Geowidget InPost w trybie sandbox.

## Adresy środowisk: `<branch>-dev.kama-obuwie.pl`

### Da się to zrobić?

Tak. Mechanizm:

```text
przeglądarka / P24 / Allegro
        │  https://feature-x-dev.kama-obuwie.pl
        ▼
Cloudflare (DNS *.kama-obuwie.pl → tunel, TLS, Cloudflare Access)
        │  jeden nazwany tunel, wildcard ingress
        ▼
cloudflared (kontener na tej maszynie) → Traefik :80 → kontener app danego worktree
```

- **Jeden** nazwany tunel i **jeden** wildcardowy rekord DNS obsługują wszystkie środowiska. Dodanie nowego środowiska nie wymaga żadnej zmiany w Cloudflare: Traefik kieruje ruch po nagłówku `Host` (etykieta `dev.host` kontenera, jak w yt-comments).
- `cloudflared` i Traefik są wspólne dla całej maszyny i działają stale.

### Ważne ograniczenia i koszty

1. **Format nazwy (decyzja: darmowy).** Darmowy certyfikat Cloudflare (Universal SSL) obejmuje tylko jeden poziom subdomeny: `*.kama-obuwie.pl`. Dlatego adresy mają format `<slug>-dev.kama-obuwie.pl`, a nie `<slug>.dev.kama-obuwie.pl` (to wymagałoby Advanced Certificate Manager, ~10 USD/mies.). Nie koliduje z obecnym `dev.kama-obuwie.pl`.
2. **DNS jest w Cloudflare (sprawdzone 2026-12-08).** Serwery nazw `kama-obuwie.pl` to `finley.ns.cloudflare.com` i `delilah.ns.cloudflare.com`; `dev.kama-obuwie.pl` jest już proxowany przez Cloudflare. Nie trzeba niczego przenosić.
   - Przy dodawaniu rekordu wildcard sprawdzić, czy w strefie nie ma już `*.kama-obuwie.pl`. Wildcard nie nadpisuje rekordów jawnych (`dev`, `www`, `powiadomienia`), więc istniejące adresy działają dalej.
3. **Środowiska są publiczne w internecie.** Panel admina każdego worktree byłby dostępny dla każdego, kto zgadnie adres. Ochrona: **Cloudflare Access** (darmowy do 50 użytkowników) na cały wildcard, z logowaniem e-mailem lub Google, oraz wyjątki (bypass) tylko dla ścieżek wołanych przez serwery zewnętrzne: `/api/p24/status`. Webhook P24 i tak jest weryfikowany podpisem.
4. **Maszyna musi działać.** Środowiska są dostępne tylko, gdy ten komputer jest włączony. Dla dev to akceptowalne.
5. **Nazwa z brancha, nie z katalogu.** T3 tworzy worktree w `~/.t3/worktrees/kama-obuwie/t3-<hash>`, więc nazwa katalogu jest nieczytelna (w yt-comments daje to hosty typu `t3-60fac32d-6b0fc6b33c572fa0.yt-comments.localhost`). Slug powstaje z nazwy brancha bez prefiksu `t3/` lub `feature/`: `t3/fix-checkout` → `fix-checkout-dev.kama-obuwie.pl`. Małe litery i myślniki, maks. 63 znaki etykiety DNS łącznie z `-dev`; przy kolizji krótki hash. T3 nadaje branchowi opisową nazwę dopiero po pierwszej wiadomości w wątku, dlatego slug jest liczony przy `up`, a nie przy tworzeniu worktree.

**Szacowany koszt czasu:** około pół dnia (tunel, wildcard, Access, ewentualnie relay OAuth opisany niżej). Koszt pieniężny: zero.

## Jak obejść adresy rejestrowane w usługach zewnętrznych

Ogólna reguła: adres przekazywany **w każdym wywołaniu** nie jest problemem, bo bierze się z `NEXT_PUBLIC_BASE_URL`. Problemem są tylko adresy **rejestrowane z góry** w panelu usługi.

| Usługa | Jak dziś ustawiany jest adres | Rozwiązanie w środowiskach dev |
|---|---|---|
| **Przelewy24** | `urlStatus` i `urlReturn` w każdej rejestracji transakcji (`server-actions/p24.ts:90`) | Nic nie trzeba robić. Wystarczy publiczny adres środowiska i bypass w Access dla `/api/p24/status`. |
| **QStash** | URL w każdym `publishJSON`; harmonogram (cron sync zamówień Allegro) w panelu Upstash | Lokalny `qstash dev` w każdym stacku. Woła aplikację po sieci Dockera (`http://app:3000`), więc żadnej rejestracji, żadnego ruchu przez internet i żadnych osieroconych harmonogramów w Upstash. Harmonogram tworzy skrypt `up` w lokalnym QStash. |
| **Allegro OAuth** | redirect URI musi być zarejestrowany w aplikacji Allegro, bez wildcardów | **Relay OAuth** (niżej). |
| **Firebase Auth (logowanie Google)** | lista „Authorized domains” w projekcie Firebase, bez wildcardów | Zależy od wariantu Firebase (niżej). Przy prawdziwym projekcie skrypt dodaje domenę środowiska przez API przy `setup` i usuwa przy `destroy`. |
| **InPost geowidget** | token powiązany z domeną (do sprawdzenia w sandboxie) | Jeśli sandbox wymaga listy domen: zarejestrować wildcard albo kilka stałych domen; do weryfikacji w Etapie 0. |

### Relay OAuth dla Allegro

**W wariancie B (wspólny projekt Firebase) relay nie jest potrzebny na start.** Token Allegro leży wtedy w jednym dokumencie, który czytają wszystkie środowiska, więc wystarczy jedna autoryzacja wykonana ze stałego, zarejestrowanego adresu (`main-dev.kama-obuwie.pl`, stack głównego checkoutu). Relay staje się potrzebny dopiero, gdy któreś środowisko dostanie własną bazę (wariant C).

Allegro przyjmuje tylko zarejestrowane redirect URI. Rejestrujemy **jeden** stały adres, np. `https://auth-dev.kama-obuwie.pl/allegro/callback`:

1. Środowisko `feature-x` rozpoczyna logowanie z `redirect_uri` = adres relay i parametrem `state`, który zawiera adres środowiska oraz losowy token (anty-CSRF, zapisany w Redis środowiska).
2. Allegro przekierowuje przeglądarkę do relay z `code` i `state`.
3. Relay sprawdza, czy adres ze `state` pasuje do wzorca `https://*-dev.kama-obuwie.pl` (ochrona przed open redirect), i przekierowuje przeglądarkę do `https://feature-x-dev.kama-obuwie.pl/api/auth/allegro/callback?code=…&state=…`.
4. Środowisko weryfikuje `state` i wymienia `code` na token, podając jako `redirect_uri` adres relay (musi być identyczny z tym z kroku 1).

Relay to ~30 linii. Rekomendacja: **Cloudflare Worker** (darmowy, działa niezależnie od tej maszyny). Alternatywa: mały kontener za Traefikiem. W kodzie aplikacji zmiana dotyczy tylko `app/api/auth/allegro/route.ts` i callbacku: zmienna `ALLEGRO_REDIRECT_URI` (domyślnie obecny adres, w dev adres relay) oraz obsługa `state`.

To samo rozwiązanie zadziała później dla każdej innej usługi z rejestrowanym redirect URI.

## Firebase: trzy warianty

Fakty z kodu, które wpływają na wybór:

- Firestore jest używany **wyłącznie po stronie serwera** (Admin SDK, `firebase/firebaseAdmin.ts`). W przeglądarce używane są tylko Auth (logowanie Google w `LoginForm.tsx`) i Analytics.
- Token Allegro leży w Firestore (`allegroAuthData/tokens`), a Allegro wydaje nowy refresh token przy każdym odświeżeniu.
- W repo nie ma `firebase.json` ani `firestore.indexes.json`; indeksy złożone istnieją tylko w konsoli.

### A. Emulator Firebase w każdym stacku

Emulator to program uruchamiany lokalnie (Java), który odtwarza API Firestore, Auth i Storage. Aplikacja łączy się z nim zamiast z Google; dane żyją w wolumenie Dockera danego worktree.

Zalety:
- pełna izolacja wszystkiego (baza, użytkownicy, pliki),
- zero kosztów i zero konfiguracji w konsoli,
- logowanie bez rejestracji domen (emulator Auth ich nie sprawdza),
- reset środowiska = usunięcie wolumenu.

Wady:
- **różnice z produkcją**: emulator nie wymaga indeksów złożonych, więc zapytanie bez indeksu działa w dev i pada na produkcji,
- logowanie Google w emulatorze to sztuczny ekran wyboru konta, nie prawdziwe Google,
- pliki w emulatorze Storage mają adresy emulatora; zdjęcia z seeda trzeba do niego wgrać, a adresy w dokumentach przepisać,
- seed do utrzymania (każda zmiana schematu),
- zmiany w `firebase/firebase.ts` i `firebaseAdmin.ts`, ~1 GB RAM na stack (JVM),
- brak podglądu w konsoli Firebase (jest osobny Emulator UI).

### B. Jeden wspólny prawdziwy projekt dev dla wszystkich środowisk

Zalety:
- zero nowej technologii, działa jak produkcja (indeksy, limity, prawdziwe logowanie Google, prawdziwe adresy Storage),
- podgląd danych w konsoli Firebase,
- jedna autoryzacja Allegro wystarcza wszystkim środowiskom (relay potrzebny tylko raz).

Wady:
- **brak izolacji danych**, czyli cel planu nie jest spełniony: agent testujący zmianę statusów zamówień albo `rebuild-sales-daily` zmienia dane widoczne dla pozostałych; branch ze zmianą schematu zapisuje dokumenty, których inne branche nie rozumieją,
- **wyścig o token Allegro**: kilka środowisk odświeża ten sam refresh token, a kod trzyma go w pamięci (`refreshTokensCache`). Środowisko z nieaktualnym tokenem dostanie błąd. Wymaga przerobienia odświeżania na transakcję z ponownym odczytem,
- dane testowe nigdy się nie czyszczą,
- każda domena środowiska musi być dodana do Authorized domains (automatyzowalne, ale to kolejny krok, który może się nie udać).

### C. Hybryda: prawdziwy projekt dev, osobna baza Firestore na środowisko

Firestore pozwala mieć w jednym projekcie wiele **nazwanych baz danych**. Każde środowisko dostaje własną bazę (`wt-feature-x`), a Auth i Storage są wspólne w projekcie dev.

Zalety:
- izolacja danych jak w emulatorze, ale na prawdziwym Firestore (indeksy, limity, konsola),
- zmiana w kodzie to jedna linia w `firebaseAdmin.ts`: `getFirestore(adminApp, process.env.FIRESTORE_DATABASE_ID ?? "(default)")`, bo przeglądarka nie używa Firestore,
- prawdziwe logowanie Google i prawdziwe adresy Storage, bez emulatora i bez JVM,
- token Allegro osobny dla każdego środowiska (bo osobna baza), więc nie ma wyścigu.

Wady:
- **seed przez eksport/import**: skrypt tworzy bazę (`gcloud firestore databases create`) i importuje zrzut z GCS. Trwa to kilka minut, a nie sekundy,
- **indeksy trzeba wdrażać do każdej bazy**, więc trzeba najpierw wyciągnąć je z konsoli do `firestore.indexes.json` w repo (i tak warto to mieć),
- koszt: darmowy limit Firestore dotyczy tylko bazy `(default)`; nazwane bazy płacą od pierwszego odczytu. Przy danych dev to grosze, ale nie zero,
- limit liczby baz w projekcie (do sprawdzenia, kilkadziesiąt-sto) i konieczność usuwania bazy przy `destroy`,
- Auth i Storage wspólne: użytkownicy panelu i wgrane pliki są widoczne dla wszystkich środowisk (w praktyce nieszkodliwe),
- domeny środowisk trzeba dodawać do Authorized domains (jak w B),
- każde środowisko musi raz autoryzować Allegro przez relay.

### Porównanie

| | A. Emulator | B. Wspólny projekt | C. Baza na środowisko |
|---|---|---|---|
| Izolacja danych | pełna | brak | Firestore tak, Auth/Storage nie |
| Zgodność z produkcją | najniższa | pełna | pełna |
| Zmiany w kodzie | średnie | naprawa odświeżania tokenu Allegro | 1 linia + `state` w OAuth |
| Start nowego środowiska | sekundy | natychmiast | kilka minut (import) |
| Koszt | 0 | ~0 | grosze |
| RAM na stack | +~1 GB | 0 | 0 |
| Utrzymanie | seed + zdjęcia | brak | seed + indeksy w repo |

### Jak poważne są problemy wariantu B w praktyce

**1. Token Allegro (problem pewny, ale łatwy do naprawy).** Kod (`server-actions/allegro/auth.ts`) trzyma refresh token w pamięci procesu (`refreshTokensCache`), a access token w Redis. W wariancie B każde środowisko ma własny Redis i własny proces, więc każde odświeża token samodzielnie. Pierwsze odświeżenie zapisuje nowy refresh token w Firestore; pozostałe środowiska mają w pamięci stary i przy następnym odświeżeniu dostaną błąd (zakładając, że Allegro unieważnia zużyty refresh token; do potwierdzenia, ale trzeba to zakładać). Naprawa, ~2–3 godziny:
- odświeżanie w transakcji Firestore: odczyt aktualnego tokenu z bazy (bez cache), odświeżenie, zapis,
- access token i czas wygaśnięcia zapisywane także w dokumencie Firestore, żeby środowiska korzystały z jednego tokenu zamiast każde odświeżać własny,
- przy błędzie `invalid_grant` ponowny odczyt z bazy i jedna ponowna próba.

Ta sama słabość dotyczy produkcji przy kilku instancjach App Hosting jednocześnie odświeżających token, więc naprawa ma wartość niezależnie od tego planu.

**2. Kolizje danych (problem realny, ale sytuacyjny).** Większość pracy (UI sklepu, panel, wystawianie ofert) tylko czyta albo tworzy nowe dokumenty i nie przeszkadza innym. Problem pojawia się w konkretnych przypadkach:
- **zmiana schematu w branchu**: branch zapisuje dokumenty w nowym formacie, a środowiska na starszym kodzie walidują je Zodem i rzucają błąd na stronach z tymi danymi,
- **`salesDaily` i statystyki**: dwa środowiska z różną logiką naliczania aktualizują ten sam agregat; `rebuild-sales-daily` w jednym nadpisuje wszystko,
- **synchronizacje**: stan zadań sync jest w Redis środowiska, więc dwa środowiska mogą jednocześnie synchronizować ten sam sandbox do tej samej bazy,
- **debugowanie**: dane zmieniają się „same”, bo zrobił to inny agent.

**3. Logowanie Google.** Każda domena środowiska musi trafić do Authorized domains. To skrypt, ale dotyczy też wariantu C.

### Rekomendacja

**Start na B, z gotową furtką do C.** Twoja intuicja jest rozsądna: B jest najtańsze, a kolizje z punktu 2 dotyczą mniejszości zadań. Warunki:

1. Naprawa odświeżania tokenu Allegro (punkt 1) jest **obowiązkowa** przed uruchomieniem drugiego środowiska.
2. Od początku `firebaseAdmin.ts` czyta `FIRESTORE_DATABASE_ID` (domyślnie `(default)`). To jedna linia i nic nie kosztuje.
3. Gdy zadanie dotyka schematu, zamówień, statystyk albo synchronizacji, środowisko startuje z własną bazą: `dev-stack.sh up --own-db` (wariant C tylko dla tego środowiska). Wtedy dopiero potrzebne są: seed, `firestore.indexes.json` i relay OAuth. Można je zbudować później, kiedy pierwszy raz okażą się potrzebne.
4. `AGENTS.md` mówi agentowi, kiedy ma poprosić o `--own-db`, i zabrania na wspólnej bazie skryptów masowych (`rebuild-sales-daily`, pełny sync z nadpisaniem).

Emulatora (A) nie rekomenduję: daje izolację kosztem zgodności z produkcją, a brakujące indeksy złożone to w tej aplikacji realne ryzyko.

**Warunek wstępny B:** wspólny projekt musi być osobnym projektem dev, nie produkcyjnym. Sprawdzone 2026-12-08: projekt dev to `kama-obuwie-ap` (133 zamówienia, brak `kama-obuwie.pl` w Authorized domains); bezpiecznik dopuszcza tylko ten projekt.

## Docelowa architektura

**Wspólne dla maszyny (uruchamiane raz):**
- `cloudflared` z nazwanym tunelem i wildcard ingress `*-dev.kama-obuwie.pl → traefik:80`,
- Traefik (`dev-proxy`, współdzielony z yt-comments),
- Cloudflare Worker z relay OAuth (w chmurze Cloudflare).

**Na każde środowisko (worktree):**

| Usługa | Kontener | Zastępuje |
|---|---|---|
| `app` | Next.js dev (`node:22`, bind mount kodu, wolumeny na `node_modules` i `.next`, Chromium dla Puppeteera) | — |
| `redis` + `redis-http` | Redis + `serverless-redis-http` (REST zgodny z Upstash) | Upstash Redis |
| `qstash` | `qstash dev` | chmurowy QStash |
| — | baza `(default)` wspólnego projektu dev (wariant B); na żądanie własna nazwana baza (wariant C) | produkcyjny Firestore |

**Integracje:**

| Integracja | Tryb |
|---|---|
| Allegro (tylko AL1) | wspólny sandbox, prawdziwe wywołania, autoryzacja przez relay |
| Przelewy24 | wspólny sandbox, webhook przez publiczny adres środowiska |
| InPost ShipX + geowidget | sandbox, jeśli uda się założyć konto; inaczej jawny błąd przy tworzeniu przesyłki |
| Google Merchant Center | wyłączone, jak dziś poza produkcją (GMC nie ma sandboxa) |
| Resend | prawdziwe wysyłki na adres testowy, jak dziś poza produkcją |
| Google Analytics | wyłączone (pusty `NEXT_PUBLIC_ANALYTICS_MEASUREMENT_ID`), żeby dev nie zaśmiecał statystyk |

## Etapy

### Etap 0: konta, domena i dane (blokuje resztę)

1. Cloudflare (DNS już tam jest): nazwany tunel, rekord wildcard `*.kama-obuwie.pl` → tunel, aplikacja Access z wyjątkiem dla `/api/p24/status`.
2. Projekt Firebase dev: potwierdzić, że jest osobny od produkcyjnego, i sprawdzić, czy ma sensowne dane (produkty, kategorie, konto admina) oraz token sandboxa Allegro AL1. Jeśli danych brak, jednorazowo je przygotować (zrzut z zanonimizowanej produkcji albo ręcznie).
3. Sprawdzić, czy kategorie i parametry Allegro w danych dev istnieją w sandboxie, inaczej wystawianie ofert się nie powiedzie.
4. Jednorazowa autoryzacja AL1 odbywa się z `main-dev.kama-obuwie.pl` (stack głównego checkoutu); ten adres jest zarejestrowany jako redirect URI w aplikacji sandbox AL1.
5. InPost: sprawdzić i założyć sandbox ShipX, sprawdzić wymagania domenowe geowidgetu.
6. Odłożone do pierwszego użycia `--own-db`: `firestore.indexes.json`, seed w GCS, relay OAuth.

### Etap 1: zmiany w kodzie aplikacji

1. **Odświeżanie tokenu Allegro odporne na wiele środowisk** (transakcja, wspólny access token w Firestore, ponowna próba po `invalid_grant`). Warunek uruchomienia drugiego środowiska.
2. `firebase/firebaseAdmin.ts`: `FIRESTORE_DATABASE_ID` (domyślnie `(default)`).
3. `INTERNAL_BASE_URL` (domyślnie `NEXT_PUBLIC_BASE_URL`) dla callbacków QStash w `app/api/sync/**` i `server-actions/allegro/sync/**`, żeby lokalny QStash wołał `http://app:3000`.
4. Sprawdzić, czy `@upstash/qstash` czyta `QSTASH_URL` z env; jeśli nie, przekazać `baseUrl` jawnie.
5. Bezpiecznik przy starcie serwera: gdy `DEV_STACK=1`, odmowa startu, jeśli projekt Firebase jest produkcyjny, Redis wskazuje Upstash albo hosty Allegro, P24 lub ShipX są produkcyjne.

### Etap 2: Docker

1. `Dockerfile.dev` z `npm ci`, entrypointem jak w yt-comments i Chromium dla Puppeteera.
2. `compose.yaml` (app, redis, redis-http, qstash); `app` w sieci `dev-proxy` z etykietą `dev.host=<slug>-dev.kama-obuwie.pl`.
3. `.dockerignore`.
4. `dev/proxy/compose.yaml`: Traefik + `cloudflared` (token tunelu z pliku lokalnego poza repo). Ta sama nazwa projektu `dev-proxy` co w yt-comments; do decyzji, czy wydzielić proxy do wspólnego katalogu poza oboma repo, żeby kopie się nie rozjechały.

### Etap 3: `scripts/dev-stack.sh`

- `setup`: slug z nazwy brancha, slot portów od `21000` (yt-comments zajmuje `20000+`), `.env` z kluczami sandboxów z `.env.dev` z głównego checkoutu (ignorowany przez git), `NEXT_PUBLIC_BASE_URL=https://<slug>-dev.kama-obuwie.pl`, `FIRESTORE_DATABASE_ID=(default)`. Bez Dockera i bez wywołań do chmury.
- `up`: proxy i tunel, utworzenie bazy Firestore i import seeda (tylko za pierwszym razem), wdrożenie indeksów, dodanie domeny do Authorized domains, `docker compose up --wait`, utworzenie harmonogramu w lokalnym QStash, wypisanie adresu i linku do autoryzacji Allegro.
- `up --own-db` (później): utworzenie nazwanej bazy `wt-<slug>`, import seeda, wdrożenie indeksów; środowisko wymaga wtedy autoryzacji Allegro przez relay.
- `down`: zatrzymuje kontenery.
- `destroy`: kontenery, wolumeny, domena w Authorized domains i ewentualna nazwana baza. Odmawia w checkoucie głównym i nigdy nie usuwa bazy `(default)`.
- `info`: adres, porty, nazwa bazy, stan autoryzacji Allegro.

Porty zostają przydatne do dostępu bezpośredniego (`localhost:<port>`), ale podstawowym adresem jest domena.

### Etap 4: T3 Code i agenci

1. `t3.json` w katalogu głównym repo (zacommitowany na `main`, bo T3 czyta go z projektu):
   - `defaultThreadEnvMode: "worktree"`: każdy nowy wątek dostaje własny worktree i branch (`t3/<nazwa>`) w `~/.t3/worktrees/kama-obuwie/`. Dziś projekt w T3 nie ma tego ustawienia (`defaultThreadEnvMode: null`). Ręcznie da się nadal wybrać pracę w głównym checkoucie.
   - skrypt `setup` z `runOnWorktreeCreate: true`: przydziela slot portów, kopiuje `.env.dev` z głównego checkoutu do `.env.local` i robi `npm ci` na hoście. Bez Dockera.
   - przyciski: `Start stack` (`up`, `async`), `Stack info`, `Stop stack` (`down`), `Remove stack` (`destroy`).
2. **Dlaczego `npm ci` na hoście:** worktree powstaje bez `node_modules` i bez plików `.env*` (nie są w git). Agent musi móc uruchomić `tsc` i `lint` bez startowania Dockera. `node_modules` w kontenerze to osobny wolumen, bo natywne zależności (`sharp`, Puppeteer) są budowane pod system kontenera. Koszt: ~1–2 min i ~1 GB dysku na worktree.
3. **Stack nie startuje automatycznie z wątkiem.** Wątek bez potrzeby podglądu w przeglądarce (refaktor, review, plan) nie zużywa RAM. Agent pyta przed `up`, albo uruchamiasz go przyciskiem.
4. **Sprzątanie.** T3 nie zatrzymuje stacka po zakończeniu wątku. W yt-comments jest dziś 12 worktree i 5 działających stacków, czyli zasoby wyciekają. Stąd `dev-stack.sh prune` (zatrzymuje i usuwa stacki worktree, których już nie ma, oraz domeny w Authorized domains) i zasada: po zmergowaniu brancha `destroy`.
5. **Scalanie pracy:** wątek kończy się commitem na swoim branchu; merge do `main` robisz Ty (albo agent na prośbę). Bez automatycznego merge.
6. `AGENTS.md`:
   - stack w worktree nie jest uruchomiony domyślnie; agent pyta przed `up`,
   - zakaz produkcyjnych kluczy i produkcyjnego projektu Firebase,
   - na wspólnej bazie dev bez skryptów masowych (`rebuild-sales-daily`, pełny sync z nadpisaniem); przy zmianach schematu, zamówień, statystyk lub synchronizacji agent prosi o `up --own-db`,
   - integracje testuje się na sandboxach, mocki tylko w testach,
   - sandboxy są wspólne: bez pytania żadnych operacji masowych na Allegro,
   - poprawić instrukcję o `node_modules/next/dist/docs/`, która nie pasuje do Next 15.5.7.
7. `docs/dev-stack.md`: uruchamianie, autoryzacja Allegro, reset danych, aktualizacja seeda i indeksów.

### Etap 5: weryfikacja na prawdziwych sandboxach

1. Dwa środowiska równolegle pod `https://<slug>-dev.kama-obuwie.pl`, za Cloudflare Access; osobne Redis i QStash.
2. Logowanie Google do panelu admina w obu.
3. Wymuszone wygaśnięcie access tokenu Allegro w obu środowiskach jednocześnie: oba odświeżają bez błędu i dalej działają.
4. Wystawienie oferty i jej edycja widoczne w interfejsie sandboxa Allegro.
5. Zamówienie w sklepie z płatnością P24 sandbox: webhook dociera przez Access bypass, status i `salesDaily` się aktualizują.
6. Zakup w sandboxie Allegro i import przez sync zamówień z lokalnego QStash.
7. Przesyłka i etykieta w sandboxie InPost (jeśli dostępny).
8. Bezpiecznik blokuje start z produkcyjną konfiguracją.
9. `destroy` usuwa tylko zasoby tego środowiska i nie dotyka wspólnej bazy.

## Testy automatyczne

Poza zakresem planu. Reguła na przyszłość: testy integracyjne korzystają z osobnej nazwanej bazy Firestore (lub emulatora, jeśli zależy nam na szybkości), lokalnego Redis i QStash. Zaślepki tylko dla wywołań zewnętrznych, których nie da się wykonać deterministycznie (błąd płatności P24, 429 z Allegro). Testy na prawdziwym sandboxie oznaczone osobno i uruchamiane ręcznie.

## Ustalenia (2026-12-08)

1. Wariant Firebase: B (wspólny projekt dev) z furtką do C (`--own-db`).
2. Osobny projekt Firebase dev istnieje i nie jest produkcyjnym.
3. Stary `dev.kama-obuwie.pl` (backend App Hosting) nie jest już potrzebny; jego rolę przejmuje `main-dev.kama-obuwie.pl`. Jeśli ten backend nadal działa na projekcie dev, trzeba go wyłączyć, bo starym kodem odświeżałby wspólny token Allegro poza transakcją.
4. Cloudflare Access: dostęp ma tylko jedna osoba (właściciel repo). Polityka: logowanie jednym adresem e-mail; wyjątek bez logowania tylko dla `/api/p24/status`. Skonfigurowane i sprawdzone z zewnątrz 2026-12-08: `*-dev` wymaga logowania, `/api/p24/status` przechodzi bez niego.

## Pytania otwarte

Brak blokujących. Przed Etapem 0 do sprawdzenia w konsolach: dane i token sandboxa w projekcie dev, adres zarejestrowany w aplikacji sandbox AL1, dostępność sandboxa InPost.

## Koszty i ryzyka

- **Pamięć.** Ograniczeniem nie jest 31 GB RAM hosta, tylko limit maszyny wirtualnej Docker Desktop: 7,5 GB (sprawdzone przy wdrożeniu). Przy 5 działających stackach yt-comments (~5,5 GB) kontener `app` kama-obuwie ginie z OOM przy kompilacji pierwszej większej trasy. Wymagane: podnieść limit Docker Desktop (np. do 16 GB) albo zatrzymywać nieużywane stacki.
- **Publiczna ekspozycja.** Bez Cloudflare Access każde środowisko z panelem admina jest dostępne z internetu. Access jest obowiązkowy, nie opcjonalny.
- **Zależność od jednej maszyny.** Środowiska działają tylko, gdy ten komputer jest włączony i tunel działa.
- **Wspólne sandboxy.** Oferty i zamówienia z jednego środowiska są widoczne w synchronizacji innych.
- **Osierocone zasoby.** Usunięcie worktree bez `destroy` zostawia domenę w Authorized domains (i ewentualną nazwaną bazę Firestore). Potrzebna komenda `dev-stack.sh prune`, która usuwa zasoby środowisk bez istniejącego worktree.
- **Rozbieżności sandboxa Allegro z produkcją** (kategorie, część funkcji wysyłkowych).
- **Wspólna baza (wariant B).** Branch ze zmianą schematu może zepsuć strony w innych środowiskach; agent musi w takim przypadku użyć `--own-db`. To reguła w `AGENTS.md`, nie zabezpieczenie techniczne.
- **Utrzymanie seeda i `firestore.indexes.json`** (dopiero od pierwszego `--own-db`).
- **Szacowany nakład (wariant B):** Etap 0 około pół dnia, Etapy 1–4 około 2 dni, Etap 5 pół dnia. Pierwsze użycie `--own-db` to dodatkowy dzień (seed, indeksy, relay).

## Czego ten plan nie obejmuje

- Usunięcia AL2 z aplikacji (osobna zmiana).
- CI i testów automatycznych.
- Środowisk preview w chmurze, niezależnych od tej maszyny.
