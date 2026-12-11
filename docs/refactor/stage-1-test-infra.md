# Infrastruktura testów

Stan na 2026-12-11, po review etapu 1 (`stage-1-review.md`). Opisuje to, co działa. Pierwotny projekt z wariantami decyzji jest w historii gita (commit `476644d`).

## 1. Warstwy i komendy

| Warstwa | Komenda | Co sprawdza | Środowisko |
|---|---|---|---|
| unit | `npm run test:unit` | czyste funkcje: ceny, rozmiary, filtry, wyszukiwarka, podpis P24 | Node, bez sieci |
| int | `npm run test:int` | zamówienia, P24, sesje, uprawnienia, katalog | emulatory Firebase, lokalny Redis |
| sandbox | `npm run test:sandbox` | nasze funkcje na prawdziwych API: Allegro, P24, InPost, GMC, Resend | emulatory + sandboxy z `.env.dev` |
| e2e | `npm run test:e2e` | zakup za pobraniem, kategoria, wejście do panelu | działający dev-stack tego worktree na bazie `e2e-*` |

- `npm run check` to bramka przed scaleniem: typy, lint (Biome), `test:check`, unit, int, build. Sandbox i e2e uruchamia się osobno. GitHub Actions nie używamy.
- Wymagane: Node 22 i Docker. Inna wersja Node zatrzymuje testy z komunikatem.
- Każdy przebieg `sandbox` zostawia w InPost jedną przesyłkę, bo opłaconej nie da się anulować. Test zatrzymuje się na stanie `offer_selected`, gdy na koncie testowym InPost skończą się środki (`debt_collection`).

## 2. Pliki

```
tests/
  unit/ int/ sandbox/ e2e/   # testy
  drivers/                   # jedyne miejsce, przez które int i sandbox wołają kod aplikacji
  fixtures/                  # dane testowe, sprawdzane schematami Zod aplikacji
  support/                   # emulatory, Redis, sesje, shimy Next, knownBug
  infra/                     # Compose i obraz emulatorów
scripts/test/                # run.sh, infra.sh, check.sh, check-no-skip.sh, dzierżawa tokenu Allegro
```

Sterowniki są po to, żeby przy zmianie sygnatur i usuwaniu route'ów w etapach 3 i 4 zmieniał się sterownik, a nie asercje.

## 3. Zasady

- Testujemy kluczowe zachowania. Bez testów wyglądu, etykiet i wariantów tej samej reguły.
- Przypadki jednej reguły trafiają do tabeli w jednym teście, nie do `it.each`.
- Cały kod po angielsku: tytuły testów, komentarze, komunikaty, logi. Tytuł opisuje zachowanie: `it("restores offer stock when an order is deleted")`. Po polsku zostają tylko dane domenowe (teksty sklepu, parametry Allegro, frazy wyszukiwania).
- Nowy test ma się zaczerwienić, gdy zepsuje się zachowanie, którego pilnuje. Sprawdzamy to celowym zepsuciem kodu.
- Bez mocków poza trzema wyjątkami: czas, shimy `next/headers` i `next/cache` (aplikacja nie działa bez nich poza serwerem Next) oraz lokalny serwer zastępujący P24 i Resend w testach płatności, bo prawdziwa weryfikacja wymaga zapłaty w przeglądarce.

## 4. Infrastruktura i izolacja

- Jeden projekt Compose `kama-test-infra` na maszynę: emulatory Firebase (20901–20904), Redis i SRH (20905). `scripts/test/infra.sh ensure|stop|status|rebuild`.
- Każdy worker dostaje własny projekt Firebase `demo-kama-s<slot>-w<worker>` i własną bazę Redis.
- Slot pochodzi z `TEST_SLOT` albo `DEV_SLOT` w `.env` (0–15). `run.sh` blokuje slot na czas przebiegu. Agenci pracujący równolegle ustawiają różne `TEST_SLOT`.
- `tests/support/env/guards.ts` przerywa testy, gdy środowisko wskazuje na prawdziwy projekt Firebase, chmurę Upstash albo produkcyjne adresy.

## 5. E2E

- Najpierw `scripts/dev-stack.sh up --own-db`. Kolejne `up` zachowuje bazę `e2e-*`. Szczegóły: `docs/dev-stack.md`.
- Adres, kontener, slot i baza są odczytywane z `.env` i `.env.local` tego worktree. Przed pierwszym zapisem testy odmawiają pracy, gdy baza nie pasuje do `^e2e-` albo kontener należy do innego worktree.
- Przebieg czyści bazę `e2e-*` i Redis stacka, a potem wgrywa własne dane.
- Maile idą na `delivered@resend.dev`.
- Logowanie przez Google nie jest pokryte: testy logują się przez API. Do sprawdzenia ręcznie przed wdrożeniem.

## 6. Token Allegro

Testy dostają tylko kopię tokenu dostępu AL1 (dzierżawa). Refresh token nigdy nie jest kopiowany, bo jego rotacja rozłączyłaby inne środowiska. Gdy tokenowi zostało mniej niż 45 minut, dzierżawa odmawia i podaje godzinę.

## 7. Macierz autoryzacji

`tests/int/auth-matrix` sam wykrywa wszystkie route'y i server actions i porównuje je z `policy.ts`. Nowy endpoint bez wpisu zatrzymuje testy. Sprawdzany jest brak sesji, role UNVERIFIED i VERIFIED oraz podpis QStash. Lista akcji bez ochrony (B11, B15, B29) musi zgadzać się dokładnie, więc naprawioną lukę trzeba z niej usunąć.

## 8. Znane błędy

- `knownBug("B12", ...)` opisuje poprawne zachowanie. Test jest zielony, dopóki błąd istnieje, a czerwony po naprawie albo gdy sam test się zepsuje. ID pochodzi z backlogu w `PLAN.md` §10.
- `.skip`, `.only`, `.todo` i `.fails` są zakazane, pilnuje tego `npm run test:check`.

## 9. Decyzje właściciela

| # | Decyzja |
|---|---|
| T1 | Shimy `next/headers` i `next/cache`. Sprawdzone przy Next 16.5.1: aplikacja używa tylko `cookies()` i `revalidatePath()`, ich sygnatury się nie zmieniły |
| T2 | Sterowniki w `tests/drivers` |
| T3 | Wspólna infrastruktura na maszynę, izolacja slot × worker |
| T4 | Dzierżawa tokenu dostępu Allegro, bez refresh tokenu |
| T5 | Konto serwisowe dev zarządza bazami `e2e-*` |
| T6, T7 | E2E na `http://localhost:<APP_PORT>` i `next dev` |
| T8, T11 | Wszystko lokalnie, bez GitHub Actions |
| T10 | B3 → 400/409 z komunikatem. B9 zmienione przez D3 |
| T13 | Poza produkcją maile idą na `EMAIL_NONPROD_RECIPIENT` |
| D1 | Lokalny serwer zastępujący P24 w testach int i jedna ręczna płatność w sandboxie przed wdrożeniem |
| D2 | Test wystawiania oferty Allegro wróci w etapie 4A, przez kod aplikacji |
| D3 | Odpowiedź checkoutu docelowo `{ id, number, totalToPay }`, etap 4B |
| D4 | QStash: odrzucenie złego podpisu jest wystarczające. Brak podpisu daje 403, błędny kończy się wyjątkiem biblioteki i odpowiedzią 500 |
