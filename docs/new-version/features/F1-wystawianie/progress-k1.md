# F1 K1: stan prac

Znika przy scaleniu do `main`.

- Warunki startu: spełnione 2026-12-15.
- Fala 0 i 1: A1, P1 i E1 scalone na `feature/F1-publikacja`. Pełny `npm run check` zielony na `aab9628b` (72 unit, 106 int, build).
- Review R1 i wąskie sprawdzenie poprawek: bez otwartych uwag. Scenariusze recenzenta 1-5, 7, 8 i 10 powtórzone testami int na obecnym kodzie, wyniki prawidłowe. Scenariusz 6 to znane ryzyko (pytanie 1). Uwaga o synchronizacji po sygnaturze w `docs/NOTES.md`.
- `main` z F0 (`e1032a2d` i nowsze) dołączony 2026-12-16 w `a1b38f47`. Pełny check zielony (80 unit, 134 int, build), E2E 6/6.
- V1 wykonane 2026-12-16: 23 oferty oczekiwane, 23 powstały, bez duplikatów, wszystkie usunięte. Poprawione po V1: „Zmień ceny” dla nowych ofert i utrata danych formularza po odmowie (sprawdzone w przeglądarce).
- `main` z F7 dołączony w `66d9781e`. Pełny check zielony (110 unit, 154 int, build), E2E 7/7.
- Dane do odbioru gotowe: modele `[TEST F1]` TF1-O1 i TF1-O2 do wystawienia, TF1-O3 wystawiony (2 oferty). Baza `e2e-f1-publikacja`, stack `https://f1-publikacja-dev.kama-obuwie.pl`.
- Token Allegro odnawia `scripts/dev-stack.sh allegro-token`, działa 12 h.
- Zostało: odbiór użytkownika. Potem zakończyć własne oferty testowe, zatrzymać stack, a w commicie scalenia zmienić `docs/NOTES.md` i `docs/architecture.md` według implementation.md §7.

## Scenariusz V1 (sandbox, stack z własną bazą)

Przed danymi: E2E (czyści bazę i Redis stacka). Potem `allegro-token`, użytkownik loguje się, rola `VERIFIED`. Tytuły `[TEST F1]`, własne SKU, po teście zakończyć tylko własne oferty po numerach. Bez synchronizacji ofert.

1. Model z dwoma kolorami i jednym rozmiarem 0, z obecnego formularza: puste pole i same zera odmówione, oferty tylko dla stanu większego niż 0, po pierwszej udanej model w sklepie z oboma kolorami (K21, K26).
2. Zamknięcie karty w trakcie: akcja kończy się sama (K22). Restart **własnego** kontenera `app` w trakcie: liczba ofert na koncie równa liczbie rozmiarów ze stanem, bez duplikatów po `external.id` (K23).
3. Wymuszony błąd danych (np. tytuł odrzucony przez Allegro), „Popraw”, „Ponów”: powstają tylko brakujące. Każdy ekran „Popraw” otwiera się dla produktu bez ofert.
4. Dwa kliknięcia „Wystaw” oraz drugi formularz w drugiej karcie: jedna akcja, zrozumiała odmowa.
5. Poprawka kodu producenta po przerwanej próbie: oferta podłączona, bez drugiej.
6. Stan 0 → 3: jedna nowa oferta z ceną rozmiaru, VAT i fakturą, sprawdzone odczytem oferty (K28).
7. Ceny, dostępność i edycja oferty wystawionej wcześniej działają jak przedtem. Cena rozmiaru bez oferty bez ostrzeżenia (N8).
8. Merchant Center, jeśli klucze dev na to pozwalają: wpis czeka na sklep, błąd nie cofa ofert (K25). Inaczej „niesprawdzone”.
9. Wygląd: toast po „Wystaw” z przyciskiem „Akcje w tle”, oba motywy, 1280 i 1440 px.

## Decyzje użytkownika przy odbiorze (2026-12-16)

1. Sprzedaż przed zapisaniem numeru oferty: bardzo mało prawdopodobna, bez zadania.
2. Nazwa oferty wzięta z produktu w katalogu: poza F1, trzeba by potem edytować ofertę. Osobna funkcja.
3. „Bez marki”: produkcja sprawdzona odczytem Firestore. Zamiana „inna” na „bez marki” zostaje, bo część wystawionych produktów nadal ma starą wartość. Czy produkcyjne oferty różnych modeli dzielą produkt na Allegro, nie wiadomo, bo baza tego nie zapisuje.
4. Sygnatura po poprawce kodu producenta: zostaje stara, bez dalszych prac. Właściciel uważa ten przypadek za nierealny.

## Do podsumowania

- Drobne decyzje: podłączana oferta dostaje stan i cenę; minimum 3 słów tytułu bez rozmiaru; ponowne „Wystaw” nie zmienia kolorów już wystawionych; nieudany odczyt producentów powtarza próbę.
- Odstępstwo: silnik F9 dostał oprócz `resolveReplacedAction` odczyty `getFailedActions` i `getAction` (Biome nie wpuszcza modułu do magazynu akcji).
- Znane luki: `moveProductStage` i `updateProductAction` ze starego okna mogą cofnąć `done`; parametry zmienione w trakcie publikacji nie trafią do ofert, które już powstały; trzecia próba Merchant Center (ok. 6 min) może wyprzedzić trzecią próbę rozmiaru.
