# Etap 5: plan po przeglądzie jakości refaktoryzacji

Przegląd z 2026-12-11, czterech recenzentów, tylko czytanie. Szczegóły z miejscami w kodzie: `stage-5-quality-details.md` (części Z: zamówienia, O: oferty i katalog, S: sklep i wspólny kod, T: testy i dokumentacja; liczba to numer punktu w raporcie). Numery linii sprawdź przed edycją.

**Stan: zatwierdzony przez właściciela 2026-12-11, w toku na `refactor/stage-5`.** Zachowanie i teksty widoczne dla użytkownika się nie zmieniają. Błędy z `docs/NOTES.md` i `stage-4-review.md` są odłożone i nie wchodzą do tego planu.

## Ocena
Nowych zmian zachowania spowodowanych refaktorem nie znaleziono. Kod serwerowy (akcje, serwisy, zapytania, integracje) jest prosty i spójny: 4/5. Ekrany panelu i kasy to głównie stary kod w nowych folderach: 2–3/5. Synchronizacja ofert: 2/5. Testy: 4/5. Instrukcje dla agentów: 2/5.

## Krok 1: podstawa (po kolei, jeden agent)
1. Architektura w `AGENTS.md`: układ modułu, importy, akcja i serwis, czego nie budujemy, zasady testów. Poprawić `docs/new-version/AGENTS.md`, który odsyła do porzuconego projektu z `PLAN.md` §2 (T2, T4).
2. Martwy kod: 15 plików, nieużywane eksporty i schematy, `uuid` spoza `package.json` (S3, O13, Z10).
3. Kierunki zależności między modułami i reguła Biome, która ich pilnuje, także dla `src/app` (S4, O3, Z8, Z13).
4. Kod jednego modułu z folderów wspólnych do tego modułu, osobny commit z samymi przenosinami (S9).

## Krok 2: równolegle, cztery obszary
- **Zamówienia, wysyłka, zwroty:** jedna obsługa wyniku akcji (Z2, S15), jedna reguła zwrotu wpłaty (Z3), jedno miejsce kosztu dostawy (Z4), jeden zapis statusu (Z6), wspólne odczyty (Z5), wspólna oprawa e-maili (Z7).
- **Oferty i katalog:** jedna funkcja warunków sprzedaży i jedna walidacja (O1, O4), jedna tabela zamiast pięciu kopii (O2, O12), adresy zdjęć bez akcji serwerowej (O8, S16), wspólne odczyty (O9), drobne części formularzy (O6).
- **Sklep i wspólny serwer:** jedno ładowanie katalogu dla listingu i wyszukiwarki (S7), prostsza karta produktu i naprawa okien (S6), wspólne kategorie i reguła dostępności (S8), `[]` zamiast `null` (S10), odczyty stron przez moduły (S11), odpowiedzi API (S13), `stats` (S14).
- **Testy:** macierz uprawnień z samymi wyjątkami (T3), usunięcie `knownBug` i powtórzonych testów (T5, T7), nazwa zamiennika usług (T6), `/api/allegro/status` (T8) i dwa brakujące testy: zakup P24 z dostawą 9,99 zł oraz sprzedaż zmniejszająca stan na Allegro (T1).

## Krok 3: na końcu
1. Żądanie o etykietę i kwoty pobrania liczy serwer, nie przeglądarka (Z1, Z9). Wymaga prób na sandboxie InPost i Allegro. Przed F8.
2. Ostrzeżenia Biome do zera, potem błąd przy nowym ostrzeżeniu (S12).
3. Usunięcie dokumentów refaktoru, które są już tylko historią (T, tabela na końcu).

Rozbieżność między recenzentami: ostrzeżenia po zapisie są w ofertach zdaniami z serwera, a gdzie indziej kodami (O10, Z2). Wybór prowadzącego: zdania z serwera wszędzie.

## Nie teraz
- Synchronizacja ofert i `runAsSystem` (O7, S5): osobny wątek.
- Przebudowa ekranów kasy i drugi koszyk (Z14): razem z poprawkami kasy z `stage-4-review.md`.
- Jedno źródło powiązania produktu z ofertą (O5): zmiana danych, osobna decyzja przed F6.
- Dzielenie długich plików, tłumaczenie komentarzy, wspólny klient HTTP: tylko przy okazji albo wcale.

## Widoczne dla użytkownika: nie naprawiać
Właściciel odłożył okno „Wybierz rozmiar” (S1), stronę błędu panelu (S2), „Odrzuć” w edycji oferty (O6) i ujednolicenie tekstów odmowy zwrotu (Z3). Opisy są w `docs/NOTES.md`, sekcja „Błędy do naprawy”.
