# F9. Stan wdrożenia

Prowadzi koordynator (implementation.md §10). Znika przy scaleniu do `main`.

Gałąź główna: `feature/F9-akcje-w-tle`. TEST_SLOT: koordynator 0, A1 i S1 1, U1 2, P1 3.

| Część | Gałąź | Stan | Ostatni commit |
|---|---|---|---|
| warunki startu | – | spełnione 2026-12-14 (check: build wymaga `.env.local` z `dev-stack.sh setup`) | – |
| A1 podstawy | `feature/F9-podstawy`, poprawki `fix/F9-podstawy-r1` | scalone po R1 | fb7be67 |
| S1 silnik | `feature/F9-silnik` | w toku (od ad17708) | – |
| U1 zakładka | `feature/F9-zakladka` | gotowe, czeka na scalenie po S1 i P1 | 5db85fd |
| P1 wskaźnik | `feature/F9-wskaznik` | gotowe, czeka na scalenie po S1 | d785bf6 |
| R1, R2, V1 | – | czeka | – |

## Ustalenia koordynatora

- `src/modules/background-actions/server/system-tasks.ts` (tablica `systemTasks`) należy do P1, `getSystemTask` w `operations.ts` do S1.
- Hook `useBackgroundActions` (P1) zwraca `{ data, error, refresh, loadAction }`, zakładka (U1) z niego korzysta. Podłączenie przy scaleniu.

## Otwarte pytania do użytkownika

- Q2 (od P1): rzeczownik elementu w komunikacie („3 zamówienia” z makiety). Kontrakt nie ma go per rodzaj; propozycja: opcjonalne `itemNoun` w `BackgroundOperation` (zmiana widoczna dla F1/F7).
- Q3 (od P1): trasy kolejkujące ofert i GMC ustawiają `error` bez zgłoszenia (poza listą implementation.md), a `getAllAllegroOffers` połyka błędy Allegro, więc awaria pobrania ofert nie trafi na listę.
- Do R1: test int P1 podmienia `syncAllegroOffers` i `syncGmcBatch` mockiem (docs/testing.md); P1 dodał eksport `startAllegroSync` w `offers/server/service.ts`.
- Q2 obejmuje też okna U1 (nazwa usługi i rzeczownik w oknach zatrzymania i sprawdzenia).
- Do scalenia: link do akcji `?action=` (P1) kontra `?akcja=` (U1), ujednolicić; prefiks „Wystawianie:” w U1 zależny od id typu — tytuł powinna dawać funkcja.
- Q1 zamknięte. Q1 (blokada przy „Wymaga sprawdzenia”): użytkownik wybrał blokadę, spec §5.2 i §10.
