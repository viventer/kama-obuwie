# Testy

Mało testów, tylko kluczowe zachowania: pieniądze, zamówienia, stany, uprawnienia. Jak najmniej zamienników.

## 1. Warstwy i komendy

| Warstwa | Komenda | Co sprawdza | Środowisko |
|---|---|---|---|
| unit | `npm run test:unit` | czyste funkcje: ceny, rozmiary, filtry, wyszukiwarka, podpis P24 | Node, bez sieci |
| int | `npm run test:int` | zamówienia, P24, sesje, uprawnienia, katalog | emulatory Firebase, lokalny Redis |
| sandbox | `npm run test:sandbox` | nasze funkcje na prawdziwych API: Allegro, P24, InPost, GMC, Resend | emulatory + sandboxy z `.env.dev` |
| e2e | `npm run test:e2e` | zakup za pobraniem, kategoria, wejście do panelu | running stack of this worktree (`devbucket up`) on its `e2e-*` database |

- `npm run check` to bramka przed scaleniem: typy, lint (Biome), unit, int, build. Sandbox i e2e uruchamia się osobno. GitHub Actions nie używamy.
- `npm run ai-try` (próba polecenia AI na prawdziwym, płatnym modelu, F12 §7.4) nie jest testem i nie należy do `npm run check`.
- Wymagane: Node 22 i Docker. Inna wersja Node zatrzymuje testy z komunikatem.
- Każdy przebieg `sandbox` zostawia w InPost jedną przesyłkę, bo opłaconej nie da się anulować. Test zatrzymuje się na stanie `offer_selected`, gdy na koncie testowym InPost skończą się środki (`debt_collection`).

## 2. Pliki

```
tests/
  unit/ int/ sandbox/ e2e/   # testy
  drivers/                   # wspólne kroki kilku testów i fakeServices.ts, zamiennik usług
  fixtures/                  # dane testowe, sprawdzane schematami Zod aplikacji
  support/                   # emulatory, Redis, sesje, shimy Next
  infra/                     # Compose i obraz emulatorów
scripts/test/                # run.sh, infra.sh, check.sh, dzierżawa tokenu Allegro
```

Test woła akcję, serwis albo route wprost. Sterownik powstaje dopiero, gdy kilka testów powtarza te same kroki.

## 3. Zasady

- Testujemy kluczowe zachowania. Bez testów wyglądu, etykiet i wariantów tej samej reguły.
- Przypadki jednej reguły trafiają do tabeli w jednym teście, nie do `it.each`.
- Cały kod po angielsku: tytuły testów, komentarze, komunikaty, logi. Tytuł opisuje zachowanie: `it("restores offer stock when an order is deleted")`. Po polsku zostają tylko dane domenowe (teksty sklepu, parametry Allegro, frazy wyszukiwania).
- Nowy test ma się zaczerwienić, gdy zepsuje się zachowanie, którego pilnuje. Sprawdzamy to celowym zepsuciem kodu.
- Bez mocków poza trzema wyjątkami: czas, shimy `next/headers` i `next/cache` (aplikacja nie działa bez nich poza serwerem Next) oraz `tests/drivers/fakeServices.ts`, jeden lokalny serwer zastępujący P24, Resend, InPost, AI Gateway, QStash i Allegro w testach int: prawdziwe wywołania kosztują, wymagają zapłaty w przeglądarce albo nie dają się powtórzyć. Plik startowy int uruchamia go i zeruje przed każdym testem, a test importuje `fake`. Prawdziwe API sprawdzają testy sandbox.

## 4. Infrastruktura i izolacja

- Jeden projekt Compose `kama-test-infra` na maszynę: emulatory Firebase (20901–20904), Redis i SRH (20905). `scripts/test/infra.sh ensure|stop|status|rebuild`.
- Każdy worker dostaje własny projekt Firebase `demo-kama-s<slot>-w<worker>` i własną bazę Redis.
- `TEST_SLOT` (0–15) is required for int, sandbox, e2e and `npm run check`; without it they stop with a message. `run.sh` locks the slot for the run. Agents working in parallel set different values.
- `tests/support/env/guards.ts` przerywa testy, gdy środowisko wskazuje na prawdziwy projekt Firebase, chmurę Upstash albo produkcyjne adresy.

## 5. E2E

- First `devbucket up`. A worktree has its own `e2e-*` database, kept by later `up` runs. Never on the main checkout, which uses `(default)`. Details: `docs/dev-stack.md`.
- The address, container and database come from `.env` and `.env.local` of this worktree, the slot from `TEST_SLOT`. Przed pierwszym zapisem testy odmawiają pracy, gdy baza nie pasuje do `^e2e-` albo kontener należy do innego worktree.
- Przebieg czyści bazę `e2e-*` i Redis stacka, a potem wgrywa własne dane.
- Maile idą na `delivered@resend.dev`.
- Logowanie przez Google nie jest pokryte: testy logują się przez API. Do sprawdzenia ręcznie przed wdrożeniem.

## 6. Token Allegro

Testy dostają tylko kopię tokenu dostępu AL1 (dzierżawa). Refresh token nigdy nie jest kopiowany, bo jego rotacja rozłączyłaby inne środowiska. Gdy tokenowi zostało mniej niż 45 minut, dzierżawa odmawia i podaje godzinę.

## 7. Macierz autoryzacji

`tests/int/auth-matrix` sam wykrywa wszystkie route'y i wszystkie pliki `"use server"` z `src/**/*.{ts,tsx}`. Każdy endpoint domyślnie wymaga dostępu do panelu: bez sesji dostaje 401 albo `UNAUTHORIZED`, a rola UNVERIFIED 403 albo `FORBIDDEN`. `policy.ts` wymienia tylko wyjątki: publiczne, z sesją lub podpisem QStash. Nowy endpoint nie wymaga wpisu, a otwarty z pominięciem uprawnień zatrzymuje testy.

## 8. Pominięte testy

`.skip`, `.only` i `skipIf` zatrzymuje lint (reguły Biome `noSkippedTests` i `noFocusedTests`). `.todo` i `.fails` nie są sprawdzane, ale ich nie używamy. Błędu, który właściciel odłożył, nie opisuje test, tylko `docs/NOTES.md`.
