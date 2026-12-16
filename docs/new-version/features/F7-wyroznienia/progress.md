# F7. Postęp wdrożenia

Prowadzi koordynator. Nowy wątek zaczyna od tego pliku. Znika przy scaleniu do `main`.

**Odpowiedzi na pytania z §2 (2026-12-15):** Q1 tak (Switch z `@radix-ui/react-switch`, innych zależności brak). Q2 tak (zamówienia wprost z Allegro). Q3: uprawnienie billing włącza użytkownik sam, brak nie blokuje.

**Zmiany względem implementation.md:** F7 nie zmienia `src/modules/offers` ani istniejących plików `src/integrations/allegro`. Modele: A0, A1, S3, R1, R2, V1 Opus 5.5, A2, S1, U1, U2 Sonnet 5.5. Sandbox: najwyżej 3 własne oferty, tytuł `[TEST F7]`, zakończyć po testach. `TEST_SLOT` 6–9.

| Część | Gałąź | Stan | Commit |
|---|---|---|---|
| warunki startu (§1) | `feature/F7-wyroznienia` od `70bf8863` | spełnione | |
| A0 | `feature/F7-A0` | scalone, [api-notes.md](api-notes.md) | `1c586b89` |
| A1 | `feature/F7-A1` | scalone, R1 sprawdził kontrakty, poprawki w gałęzi głównej | `19108338` |
| A2 | `feature/F7-A2` | scalone | `6813e25f` |
| S1 | `feature/F7-S1` | scalone | `79119652` |
| S3 | `feature/F7-S3` | scalone | `2d77311a` |
| U1 | `feature/F7-U1` | scalone | `d5a68fc8` |
| U2 | `feature/F7-U2` | scalone | `0576b354` |
| R2 | recenzja strony | zrobione, poprawki U1 scalone | `e14f4f05` |
| R1 | recenzja serwera | zrobione, brak drogi do drugiej opłaty | kontrakt `dc5c91f4` |
| poprawki S3 po R1 | `feature/F7-S3-poprawki` | scalone | `88c7029e` |
| poprawki S1 po R1 | `feature/F7-S1-poprawki` | scalone | `6ccf57c8` |
| V1 | dev-stack z własną bazą | zrobione, błędy 1–5 i 7 poprawione przez koordynatora | `ad240d3b` |
| odbiór | `feature/F7-wyroznienia` | czeka na użytkownika, potem scalenie do `main` i notatki w `docs/NOTES.md` | |

**Oferty testowe na sandboxie** `7782722174`, `7782722175`, `7782722176`: zakończone 2026-12-15 16:46. Po jednej opłacie 19,00 zł.

## Ustalenia koordynatora

- Postęp akcji: `ActionBlock` z F9, nie komunikat z makiety (AGENTS.md §6).
- Płatne odnowienia spoza panelu: samo ostrzeżenie, bez przycisku (spec §6).
- Zamówienia: opłacone i wszystkie anulowane (spec §11). Kolejka nowych: 30 dni wstecz (spec §8).
- `client.ts` nie przyjmuje `signal` i F7 go nie zmienia. S3 sprawdza token i czas przed płatnym żądaniem. Docelowo `signal` powinien dodać właściciel pliku (K1).

- Rozliczenia: A0 potwierdził na sandboxie `GET /billing/billing-entries` → 200. Na produkcji uprawnienie doda użytkownik i połączy konto ponownie.

- Zamówienia starej oferty po ponownym wystawieniu: dopasowane też po sygnaturze, tylko w pamięci.

**Po scaleniu `main` z F0 (2026-12-16, `e6804dc7`):** pełny `npm run check` zielony, e2e na nowym kodzie jeszcze nie. Stack stoi, uruchomić dopiero po sygnale orkiestratora: `scripts/dev-stack.sh up --own-db`, potem `allegro-token` (12 h). Skrypty do odbioru (dane z makiety, rola, sesja): `~/.cache/kama-f7-odbior/d.sh`, `/tmp/f7-v1` już nie istnieje.

**Dev-stack:** `kama-obuwie-f7-wyroznienia`, https://f7-wyroznienia-dev.kama-obuwie.pl (lokalnie http://localhost:21170), baza `e2e-f7-wyroznienia`.

## Na odbiór

- Konwersja: spec §4 mówi sztuki / wizyty, makieta i zatwierdzony skrypt zamówienia / wizyty. Przyjęte zamówienia.
- Data `NEW_QUEUE_START`, mapa kategorii, teksty spoza makiety, koszt 5,90 zł (sandbox naliczył 19,00 zł).
- Czekanie nowych liczone od daty dodania, także poza sezonem (jak w `ocena.mts`).
- Kolory bez aktywnej oferty nie są na liście. Okresy z przerwą do 1 h liczą się jako jeden. Ponad 2% niepołączonych ofert widać tylko w logu.
- Nieznany wynik włączenia przy cudzym pakiecie: ostrzeżenie może wisieć do 10 dni.
- Ostatni wynik akcji wraca na stronę przez 24 h (spec §8 nie podaje czasu).
- Po przeładowaniu strony propozycje są znowu zaznaczone. Link do Sales Center w ostrzeżeniu: do decyzji.
- Siatka z ponad 10 rozmiarami przewija się bez widocznej wskazówki.
- Faktyczne wygaśnięcie po 10 dniach niesprawdzone.

## Otwarte pytania

Brak blokujących.
