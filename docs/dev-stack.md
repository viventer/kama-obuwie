# Środowiska deweloperskie dla wątków

Każdy wątek w T3 Code pracuje we własnym worktree (`~/.t3/worktrees/kama-obuwie/...`) i może uruchomić własny stack Docker pod adresem `https://<slug>-dev.kama-obuwie.pl`.

```text
https://<slug>-dev.kama-obuwie.pl
  → Cloudflare (DNS, TLS, Access)
  → cloudflared (dev/tunnel)  → Traefik (dev/proxy)  → app tego worktree
```

| Element | Gdzie | Wspólny czy osobny |
|---|---|---|
| Next.js dev | kontener `app` | osobny |
| Redis (API zgodne z Upstash) | `redis` + `redis-http` | osobny |
| QStash | `qstash dev` | osobny |
| Firestore, Auth, Storage | projekt Firebase dev | wspólny |
| Allegro (tylko AL1), Przelewy24, InPost | sandboxy | wspólne |

## Jednorazowa konfiguracja maszyny

1. **Klucze sandboxów.** Skopiuj `.env.dev.example` do `.env.dev` w głównym checkoucie repo (ignorowany przez git) i uzupełnij. Tylko projekt Firebase dev i sandboxy. Przy `DEV_STACK=1` serwer nie wystartuje z produkcyjną konfiguracją (`src/lib/devStackGuard.ts`).
2. **Tunel Cloudflare** (Zero Trust → Networks → Tunnels):
   - utwórz tunel typu `cloudflared`, skopiuj token do `.env.tunnel` w głównym checkoucie repo jako `TUNNEL_TOKEN=<token>`,
   - tunel jest zarządzany lokalnie: nie ma reguł „Public hostnames” w panelu, a `dev/tunnel/compose.yaml` uruchamia go z `--url http://traefik:80`, więc cały ruch trafia do Traefika, który wybiera stack po nazwie hosta.
3. **Cloudflare Access — przed rekordem DNS**, żeby żadne środowisko nie było publiczne nawet przez chwilę (Zero Trust → Access → Applications):
   - aplikacja „Self-hosted” dla hosta `*-dev.kama-obuwie.pl` z polityką „Allow” dla Twojego adresu e-mail,
   - druga aplikacja dla `*-dev.kama-obuwie.pl` ze ścieżką `/api/p24/status` i polityką „Bypass” (webhook P24),
   - **nie** używaj `*.kama-obuwie.pl`: Access działa po nazwie hosta, nie po rekordach DNS, więc objąłby też inne proxowane adresy domeny. Jeśli panel nie przyjmie `*-dev`, dodawaj środowiska pojedynczo albo użyj osobnej poddomeny,
   - po konfiguracji sprawdź w oknie incognito, że `kama-obuwie.pl` otwiera się bez logowania.
4. **Rekord DNS** (Domains → `kama-obuwie.pl` → DNS → Records), dopiero po Access:
   - Type `CNAME`, Name `*`, Target `<ID tunelu>.cfargotunnel.com`, Proxy status **Proxied**,
   - rekordy jawne (`dev`, poczta itd.) mają pierwszeństwo przed `*`, więc istniejące adresy działają jak dotąd.
   - rekord `*` kieruje do tunelu także adresy spoza wzorca `*-dev` (np. `foo.kama-obuwie.pl`), które nie są objęte Access. Traefik zwraca dla nich 404, bo routuje tylko hosty z etykietą `dev.host`, a `dev-stack.sh` nadaje wyłącznie nazwy `<slug>-dev`. Nie dodawaj do sieci `dev-proxy` kontenerów z innymi hostami.
5. **Konto serwisowe projektu dev** musi mieć prawo zmiany konfiguracji Firebase Auth (rola „Firebase Authentication Admin”), bo skrypt dodaje domenę środowiska do „Authorized domains”.
6. **Autoryzacja Allegro AL1 (raz dla wszystkich środowisk).** Token sandboxa leży we wspólnym Firestore (`allegroAuthData/tokens`). Autoryzuj ze stacka głównego checkoutu: `https://main-dev.kama-obuwie.pl` (slot 0, branch `main`). W aplikacji sandbox Allegro AL1 musi być zarejestrowany redirect URI `https://main-dev.kama-obuwie.pl/api/auth/allegro/callback?account=AL1`. Autoryzacja z innych środowisk się nie uda, bo ich adresów nie ma w Allegro. Środowiska korzystają z niego wspólnie; odświeżanie odbywa się w transakcji, więc nie unieważniają sobie tokenu.

## Codzienna praca

Przyciski w T3 Code odpowiadają komendom:

| Komenda | Co robi |
|---|---|
| `scripts/dev-stack.sh setup` | Uruchamiane automatycznie przy tworzeniu worktree: slot portów, `.env`, `.env.local`, `npm ci`. Bez Dockera. Wypisuje używaną bazę. |
| `scripts/dev-stack.sh up` | Proxy i tunel, domena w Firebase Auth, budowa i start stacka. Adres liczony z aktualnej nazwy brancha. Baza bez zmian (patrz niżej). |
| `scripts/dev-stack.sh up --own-db [id]` | Jak `up`, a stack dostaje własną bazę `e2e-<slug>` (albo podane `id`): tworzy ją, jeśli trzeba, i stosuje indeksy z `firestore.indexes.json`. |
| `scripts/dev-stack.sh up --shared-db` | Jak `up`, ale wraca do wspólnej bazy `(default)`. Własna baza `e2e-*` zostaje, nie jest usuwana. Działa też z `setup`. |
| `scripts/dev-stack.sh allegro-token` | Dzierżawi token dostępowy AL1 do bazy `e2e-*` tego stacka. Slot z `TEST_SLOT`, a bez niego z `DEV_SLOT` w `.env` (0–15). |
| `scripts/dev-stack.sh info` | Adres, porty, projekt Firebase i baza. |
| `scripts/dev-stack.sh down` | Zatrzymuje stack, dane Redis zostają. |
| `scripts/dev-stack.sh destroy [--own-db [id]]` | Usuwa stack, wolumeny i domenę z Firebase Auth. Wspólnego Firestore nie dotyka. Z `--own-db` usuwa też bazę `e2e-*` (użytkowników Auth i obiekty Storage tej bazy również). |
| `scripts/dev-stack.sh prune` | Usuwa stacki, których worktree już nie istnieje. Potem wypisuje bazy `e2e-*`, których nie używa żaden worktree (bez usuwania). Brak sieci kończy się ostrzeżeniem. |

- Slug pochodzi z nazwy brancha bez prefiksu `t3/`, `feature/`, `fix/`, `chore/`: `t3/fix-checkout` → `https://fix-checkout-dev.kama-obuwie.pl`. T3 nadaje branchowi nazwę po pierwszej wiadomości, więc `up` uruchamiaj po niej.
- Bezpośredni dostęp bez tunelu: `http://localhost:<APP_PORT>` (porty od `21000`, po 10 na slot). Logowanie Google działa tylko pod domeną.
- `CUTOUT_SERVICE_URL` w `.env.dev` to adres usługi usuwania tła w projekcie dev, wspólnej dla wszystkich stacków. Bez niego zdjęcia są od razu gotowe jako surowe. Pierwsze zdjęcie po przerwie trwa ok. minuty.
- `.env.local` jest nadpisywany z `.env.dev` (główny checkout) przy każdym `setup`/`up`. Trwałe zmiany rób w `.env.dev`. Wyjątek: `FIRESTORE_DATABASE_ID` zaczynające się od `e2e-` jest zachowywane, więc zwykłe `up` po restarcie nie wraca po cichu do wspólnej bazy. Skrypt zawsze wypisuje, której bazy używa. Powrót do wspólnej: `up --shared-db`.
- Po zmergowaniu brancha: `destroy`, potem usunięcie wątku. Raz na jakiś czas `prune`.

## Synchronizacje (QStash)

Lokalny QStash woła workery przez sieć Dockera (`INTERNAL_BASE_URL=http://app:3000`), więc nie trzeba niczego rejestrować w Upstash. Harmonogram synchronizacji zamówień Allegro nie jest tworzony automatycznie: kilka środowisk synchronizowałoby ten sam sandbox do tej samej bazy. Sync uruchamiasz ręcznie z panelu. UI lokalnego QStash: `http://localhost:<QSTASH_PORT>`.

## Ograniczenia

- Wszystkie środowiska piszą do jednej bazy Firestore w projekcie dev. Zmiany schematu, statystyk sprzedaży i synchronizacji mogą wpływać na inne środowiska. Gdy to problem, środowisko może dostać własną nazwaną bazę `e2e-*` (`up --own-db`; tworzenie i indeksy są zautomatyzowane). Seed i relay OAuth Allegro nie są; token Allegro dzierżawi `allegro-token`.
- Allegro jest jednokontowe (AL1). Konto AL2 zostało usunięte z aplikacji; sandbox AL2 nie jest potrzebny.
- Środowiska działają tylko, gdy ta maszyna jest włączona.
- **Pamięć Dockera.** Docker Desktop na tej maszynie ma limit 7,5 GB (Settings → Resources), niezależnie od 31 GB RAM hosta. Kompilacja tras w `next dev` potrzebuje 1,5–2 GB; gdy limit jest zajęty przez inne stacki (np. yt-comments), kontener `app` ginie z OOM (`docker inspect ... --format '{{.State.OOMKilled}}'`). Podnieś limit albo zatrzymuj nieużywane stacki.
