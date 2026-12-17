# F6. Automatyczne zestawy obuwia na Allegro

Status: wdrożona w `main` 2026-12-17 (odbiór użytkownika 2026-12-17), na produkcji jeszcze nie
Makieta: wariant A ([mockup/zestawy-a.html](mockup/zestawy-a.html))
Wdrożenie: [implementation.md](implementation.md). Co wiemy o API: [api-notes.md](api-notes.md)

## 1. Cel i problem

Co tydzień nowe modele trzeba ręcznie połączyć w zestawy z innym obuwiem. Panel ma sam wykryć modele bez zestawu, ułożyć propozycje i po akceptacji opublikować je na Allegro.

**Poza zakresem:** zestawy z akcesoriami, rabaty, pomiar sprzedaży z zestawów, publikacja bez akceptacji, uzupełnianie, zmiana i usuwanie Waszych istniejących zestawów.

## 2. User stories

- Widzę modele, w których ofertach nie wyświetla się żaden nasz zestaw, najpierw nowo wystawione.
- Dla każdego modelu dostaję gotową propozycję: 3–5 kategorii obuwia z sezonu, z najlepiej dostępnymi modelami.
- Mogę podmienić, usunąć lub dodać model albo kategorię.
- Przed publikacją widzę, które automatyczne zestawy Allegro zostaną usunięte i jakich innych modeli to dotyczy.
- Publikuję zaznaczone propozycje naraz, wychodzę ze strony, a wynik każdej widzę po powrocie i w „Akcjach w tle”.
- Widzę, które Wasze zestawy przestały działać, bo dobrane buty się wyprzedały.

## 3. Przepływ

1. Oferty → Zestawy. Sezon jest ustawiony według daty, można go zmienić.
2. „Przygotuj propozycje” uruchamia sprawdzenie w tle. Gdy w obecnych propozycjach są poprawki, panel najpierw ostrzega, że przepadną.
3. Lista propozycji: zakładki „Nowe” (wystawione w ostatnich 30 dniach), „Starsze bez zestawu”, „Wymagają uwagi”.
4. Przegląd i ewentualne poprawki w szczegółach propozycji.
5. Zaznaczenie, „Opublikuj”, potwierdzenie z liczbą tworzonych i usuwanych zestawów.
6. Publikacja działa w tle (F9): jeden element to jeden zestaw. Nad listą jest pas akcji z postępem, potem z wynikiem. Wysłane propozycje są zablokowane, opublikowane znikają z listy, nieudane zostają z powodem.
7. „Popraw propozycję” otwiera właściwy wiersz. Po poprawce wystarczy „Ponów” w pasie albo w „Akcjach w tle”.

### 3.1. Które modele dostają propozycję

O wyniku decyduje to, czy zestaw **wyświetla się** w ofercie (`entryPoint`), a nie samo należenie do zestawu.

| Stan oferty | Działanie |
|---|---|
| Nie jest w żadnym zestawie | nowy zestaw |
| Jest w zestawie, ale się w niej nie wyświetla | nowy zestaw |
| Wyświetla się zestaw stworzony przez nas (`createdBy: USER`), także z akcesoriami | pomijamy |
| Wyświetla się tylko zestaw automatyczny (`createdBy: ALLEGRO`) | nowy zestaw, automatyczny do usunięcia |

Gdy tylko część rozmiarów modelu ma nasz zestaw, propozycja obejmuje pozostałe rozmiary, trafia do „Wymagają uwagi” i nie jest domyślnie zaznaczona.

**Niedziałające zestawy.** Nasz zestaw nie działa, gdy wyświetla się w aktywnej ofercie obuwia, ale w którejś jego kategorii wszystkie oferty są wyprzedane. Taki model nadal nie dostaje propozycji. Pasek nad listą wymienia model, wyprzedaną kategorię i link do Allegro. Usuwa użytkownik, w Allegro.

**Kategoria modelu** to kategoria jego produktu w panelu, a dla starych ofert kategoria ze starego produktu. Modeli bez kategorii nie ma w propozycjach ani w doborze, a lista podaje ich liczbę.

### 3.2. Budowa zestawu

| Slot | Zawartość | Wyświetla zestaw |
|---|---|---|
| 0 | nowy model, wszystkie dostępne rozmiary | tak |
| 1–4 | po jednej innej kategorii, 1–2 modele, wszystkie dostępne rozmiary | nie |

W każdym slocie `requiredQuantity: 1`, a w zestawie `discount: null`.

### 3.3. Dobór

1. **Kategorie:** ta sama kategoria główna (męskie, damskie, dziecięce), oznaczona na wybrany sezon, inna niż kategoria nowego modelu. Chłopcy i dziewczynki razem.
2. **Modele:** tylko aktywne oferty ze stanem większym od zera, wszystkie w tej samej kategorii Allegro co kategoria panelu (w slocie może być tylko jedna). Dostępność liczymy wyłącznie w rozmiarach nowego modelu. Wszystkie kolory jednego buta to jeden model.
   - **Rotacja:** spośród modeli z co najmniej 5 dostępnymi rozmiarami wybieramy ten, który jest w najmniejszej liczbie zestawów, licząc też propozycje z tego samego sprawdzenia. Przy remisie decyduje liczba par.
   - Gdy żaden model nie ma 5 rozmiarów, bierzemy najlepiej dostępny.
3. **Drugi model** w kategorii dochodzi, gdy pierwszy ma mniej niż 5 dostępnych rozmiarów.
4. **Cel:** 5 kategorii łącznie z kategorią nowego modelu, minimum 3. Przy mniejszej liczbie propozycja trafia do „Wymagają uwagi” i nie da się jej opublikować bez uzupełnienia. Przy ręcznym dodawaniu dostępne są też kategorie spoza sezonu, oznaczone i na końcu listy.
5. **Limit 30 ofert w slocie:** większy nowy model dzielimy na kilka zestawów po pełnych kolorach, z tym samym dobranym obuwiem. W dobranym modelu bierzemy najlepiej dostępne kolory, aż do limitu.

### 3.4. Publikacja jednego zestawu

Allegro nie utworzy zestawu, dopóki w ofertach wyświetla się inny. Stary trzeba więc usunąć **najpierw** ([api-notes.md](api-notes.md), reguła 1). Dlatego wszystko, co da się sprawdzić, sprawdzamy przed usunięciem.

1. **Świeży odczyt z Allegro:** oferty (stan, status, kategoria), ich produkty z katalogu, zestawy wyświetlane w ofertach nowego modelu.
2. **Odmowa, zanim cokolwiek się zmieni**, gdy:
   - model ma już nasz zestaw,
   - wyświetla się automatyczny, którego nie było w potwierdzonej propozycji,
   - cała kategoria się wyprzedała albo zostało mniej niż 3 kategorie,
   - w slocie są różne kategorie Allegro albo ponad 30 ofert,
   - dwie oferty w zestawie mają ten sam produkt z katalogu.

   Pojedyncze wyprzedane rozmiary są pomijane bez pytania.
3. **Usunięcie** potwierdzonych zestawów automatycznych. „Nie istnieje” liczy się jako usunięty. Gdy Allegro odmówi, nowy nie powstaje.
4. **Utworzenie.** Odmowa „inny zestaw jest już pokazywany” tuż po usunięciu jest normalna: powtarzamy co 1 s, najwyżej 30 s. Potem zwykłe ponowienia F9, a każde zaczyna od kroku 1.
5. **Sprawdzenie, czy wyświetla się we wszystkich rozmiarach.** Jeśli nie, ten sam zestaw zapisujemy jeszcze raz bez zmian (najwyżej 30 s), bo dopiero to przelicza wyświetlanie. Gdy dalej nie: „Udane z ostrzeżeniem” z listą rozmiarów i przyciskiem „Wyświetl we wszystkich”.

Porażka po kroku 3 mówi wprost, że automatyczny zestaw jest już usunięty i model nie ma żadnego. Porażka wcześniej mówi, że nic się nie zmieniło.

Zestaw automatyczny może wyświetlać się też w innych modelach. Po usunięciu stracą go również one, dlatego propozycja i potwierdzenie je wymieniają. Przy następnym sprawdzeniu same trafią na listę bez zestawu.

## 4. Stany

- **Przed pierwszym użyciem** (także gdy propozycje wygasły po 24 h): wyjaśnienie i „Przygotuj propozycje”.
- **Pusty:** wszystkie modele mają zestaw.
- **Ładowanie:** sprawdzanie w tle, można wyjść z ekranu. Druga osoba widzi to samo i nie uruchomi drugiego.
- **Błąd:** nieudane sprawdzenie po 3 próbach. Niepełne pobranie ofert lub zestawów to błąd, nigdy częściowa lista, bo model z zestawem wyglądałby na model bez zestawu.
- **Brak sezonów:** kategorie bez ustawionego sezonu nie są dobierane, ekran je wymienia z linkiem do tabeli sezonów.
- **Za mało kategorii:** widać, czego brakuje, i można dodać ręcznie.
- **Niedziałające zestawy:** pasek z listą (§3.1), rozwijany. Nie ma go, gdy wszystkie działają.
- **Publikowanie:** pas akcji z postępem i „Zatrzymaj”. Wysłane propozycje zablokowane, resztę można zaznaczać i publikować. Nowe sprawdzenie dopiero po zakończeniu publikacji.
- **Częściowa porażka:** pas akcji z powodem i następnym krokiem. Propozycja zostaje na liście z tym samym powodem. Model dzielony na dwa zestawy zostaje z tym, który się nie udał.
- **Nieaktualna propozycja:** ktoś ją zmienił albo przygotował nowe. Publikacja i „Ponów” odmawiają i odsyłają do listy, niczego nie zmieniając w Allegro.
- **Brak uprawnień:** jak w całym panelu (`panel.access`), bez osobnego stanu.

**Akcje grupowe** ([AGENTS.md](../../AGENTS.md) §6), bez odstępstw:

| | Publikacja zestawów | Sprawdzanie |
|---|---|---|
| Element | jeden zestaw | jeden, całe sprawdzenie |
| Wykonanie | §3.4 | odczyt z Allegro, dobór, zapis propozycji |
| Czy już się wykonało | w ofertach nowego modelu wyświetla się nasz zestaw z dokładnie tymi ofertami wejściowymi. Wyświetla się tylko w części: udane z ostrzeżeniem | są propozycje z tego sprawdzenia |
| Bez powtarzania (błąd danych) | odmowy z §3.4 pkt 2, odmowa usunięcia, odmowy Allegro z [api-notes.md](api-notes.md) poza „inny zestaw jest już pokazywany” | brak |
| Powtarzane | 429, 5xx, brak odpowiedzi, „inny zestaw jest już pokazywany” po 30 s | 429, 5xx, brak odpowiedzi, niepełna lista |
| Powtórka grozi duplikatem | nie: Allegro odmawia drugiego zestawu w tych samych ofertach. Wyjątkiem są dwa żądania w tej samej chwili, a te wyklucza blokada elementu w F9 | nie |

## 5. Dane

- **Firestore, `categories`:** nowe opcjonalne pole `seasons: ("wiosna" | "lato" | "jesień" | "zima")[]`, edytowane w tabeli zbiorczej „Sezony kategorii”. Kategoria całoroczna ma wszystkie cztery. Brak pola i pusta lista znaczą to samo: kategoria nie jest dobierana.
- **Redis, TTL 24 h** od sprawdzenia. Nowe sprawdzenie zastępuje wszystkie trzy klucze jednocześnie i tylko po pełnym sukcesie:

| Klucz | Zawartość |
|---|---|
| `bundles:check` | id sprawdzenia, sezon, kto i kiedy, kategorie bez sezonu, liczba modeli bez kategorii, niedziałające zestawy |
| `bundles:proposals` (hash) | klucz modelu → propozycja z numerem wersji |
| `bundles:candidates` | modele do wyboru w oknach „Zmień” i „Dodaj”, z rozmiarami, stanem i liczbą zestawów |

- **Poprawki zapisują się od razu na serwerze**, w propozycji. Bez tego „Ponów” wysłałoby wersję sprzed poprawki. Każdy zapis i publikacja podaje numer wersji, którą widział użytkownik. Niezgodny numer to odmowa „Ktoś zmienił tę propozycję”.
- **Stan publikacji** trzyma F9 (7 dni). W ustawieniach akcji jest tylko id sprawdzenia i klucze propozycji.
- **Brak kopii zestawów w naszej bazie.** Źródłem prawdy jest Allegro, więc zestawy dodane ręcznie są widziane tak samo jak nasze.
- **Kontrakty Zod:** odpowiedzi Allegro (lista, szczegóły, odmowa), `Season`, `Proposal`, `Candidate`, `CheckSummary`, wejścia akcji: sprawdzenie (sezon), zmiana propozycji (id sprawdzenia, klucz, wersja, sloty jako klucze modeli), publikacja (id sprawdzenia, klucze z wersjami), sezony (mapa kategoria → sezony). Oferty i listę usuwanych zestawów wylicza serwer, nie przychodzą z przeglądarki.

## 6. Wywołania zewnętrzne

Konto AL1. Bez dodatkowych kosztów API.

| Endpoint | Do czego |
|---|---|
| `GET /sale/offers` | aktywne oferty, kategorie, stany. Przed publikacją z listą `offer.id` |
| `GET /sale/product-offers/{id}` | produkt z katalogu, tylko przed publikacją |
| `GET /sale/flexible-bundles` | lista zestawów, do 1000 na stronę, strony przez `nextPage.id`. Przed publikacją z `offer.id` |
| `GET /sale/flexible-bundles/{id}` | `entryPoint` i dostępność ofert. Lista ich nie zwraca, więc potrzebne jest jedno zapytanie na zestaw |
| `POST /sale/flexible-bundles` | utworzenie |
| `PUT /sale/flexible-bundles/{id}` | ponowny zapis zestawu, który właśnie utworzyliśmy (§3.4 pkt 5) |
| `DELETE /sale/flexible-bundles/{id}` | usunięcie automatycznego |

Ograniczenia Allegro: 2–6 slotów, do 30 ofert w slocie, jedna najniższa kategoria Allegro na slot, oferta tylko raz w zestawie, oferty aktywne, bez dwóch ofert tego samego produktu z katalogu. Dwie kategorie panelu z tym samym `allegroCategoryId` liczymy jako jedną. To nasza zasada, dla różnorodności: Allegro pozwala na obie.

Wyniki testów na sandboxie, odmowy i **lista rzeczy niesprawdzonych**: [api-notes.md](api-notes.md). Najważniejsza z nich: usuwanie zestawów automatycznych przez API. Przyjmujemy, że działa (decyzja z 2026-12-15). Pierwszą publikację na produkcji użytkownik robi na jednym modelu według [implementation.md](implementation.md) §8. Odmowa Allegro nie zrobi szkody, bo przychodzi przed utworzeniem nowego.

## 7. AI

Nie dotyczy. Dobór to stałe reguły.

## 8. Kryteria akceptacji

- [ ] Model z wyświetlanym naszym zestawem nigdy nie dostaje propozycji, także gdy to zestaw z akcesoriami.
- [ ] Model należący do zestawu, który się w nim nie wyświetla, dostaje propozycję.
- [ ] Zestaw automatyczny jest usuwany dopiero, gdy przejdą wszystkie sprawdzenia z §3.4 pkt 2. Odmowa z tego punktu niczego nie zmienia w Allegro.
- [ ] Usuwane są tylko zestawy `ALLEGRO` pokazane w potwierdzeniu. Waszych zestawów aplikacja nie usuwa ani nie zmienia, poza ponownym zapisem tego, który właśnie utworzyła.
- [ ] Odmowa „inny zestaw jest już pokazywany” po usunięciu jest powtarzana, a zestaw powstaje bez udziału użytkownika.
- [ ] Gdy zestaw nie powstał po usunięciu automatycznego, powód mówi, że model nie ma teraz żadnego.
- [ ] Zestaw niewyświetlany w części rozmiarów kończy się ostrzeżeniem z listą rozmiarów, nie zwykłym sukcesem.
- [ ] Nasz zestaw z całą wyprzedaną kategorią jest na pasku niedziałających.
- [ ] Nowy zestaw wyświetla się tylko w ofertach nowego modelu.
- [ ] Zestaw zawiera obuwie z jednej kategorii głównej, dobrane kategorie są z wybranego sezonu, a akcesoriów nie ma.
- [ ] Zestaw nie ma rabatu, ma 3–5 kategorii i do 30 ofert w slocie.
- [ ] Drugi model w kategorii pojawia się tylko, gdy pierwszy ma mniej niż 5 dostępnych rozmiarów.
- [ ] Dobór rozkłada modele w rotacji, a dostępność liczy tylko w rozmiarach nowego modelu.
- [ ] Model powyżej 30 ofert dostaje kilka zestawów, a kolor nigdy nie jest rozdzielony.
- [ ] Nic nie jest tworzone ani usuwane bez potwierdzenia.
- [ ] Podwójne kliknięcie albo ponowienie po przekroczeniu czasu nie tworzy drugiego zestawu.
- [ ] Błąd jednego zestawu nie zatrzymuje pozostałych. Po zamknięciu karty publikacja trwa, a po powrocie widać postęp albo wynik.
- [ ] Propozycji w trakcie publikacji nie da się zmienić ani wysłać drugi raz, także z drugiego konta.
- [ ] „Ponów” po poprawce publikuje poprawioną wersję. Po nowym sprawdzeniu odmawia.
- [ ] Niepełne pobranie danych z Allegro kończy sprawdzanie błędem.

## 9. Zarys implementacji

Ścieżki po refaktorze. Podział na agentów i kontrakty: [implementation.md](implementation.md).

| Miejsce | Co |
|---|---|
| `src/modules/bundles/` (nowy) | `schemas.ts`, `actions.ts`, `rules/` (czyste funkcje: klasyfikacja §3.1, dobór §3.3, podział na sloty), `server/{service,queries,store,check,publish,start-publish}.ts`, `components/` |
| `src/integrations/allegro/flexible-bundles.ts` (nowy) | klient zestawów. Każde wywołanie przyjmuje `signal` |
| `src/modules/background-actions/server/operations.ts` | wpis dwóch operacji |
| `src/modules/catalog` | `seasons` w `CategorySchema`, zbiorczy zapis sezonów w `server/service.ts` |
| `src/app/admin-panel/offers/bundles/page.tsx`, `src/app/admin-panel/(assortment)/categories/seasons/page.tsx` | strony |
| `src/components/admin/AppSidebar.tsx` | „Zestawy” w grupie „Oferty” |
| `biome.json`, `docs/architecture.md` | nowy moduł w regułach importów |

**Nie używać** `getAllAllegroOffers` (`src/modules/offers/server/sync/allegroListing.ts`): połyka błędy i zwróciłby niepełną listę. Ścisłe pobieranie wszystkich aktywnych ofert i łączenie ich z modelami ma F7, jego kod trzeba przenieść do `offers` ([implementation.md](implementation.md) §5).

## 10. Decyzje i otwarte pytania

| Data | Decyzja | Zatwierdził |
|---|---|---|
| 2026-12-10 | Tylko zestawy elastyczne, tylko obuwie, bez rabatu, bez pomiaru sprzedaży | użytkownik |
| 2026-12-10 | Łączymy całe modele ze wszystkimi rozmiarami, po jednej kategorii na slot, 3–5 kategorii | użytkownik |
| 2026-12-10 | Dobór po sezonie i dostępności. Marka, styl i cena bez znaczenia, chłopcy i dziewczynki razem | użytkownik |
| 2026-12-10 | Nasz wyświetlany zestaw blokuje nowy, automatyczny zestaw Allegro usuwamy | użytkownik |
| 2026-12-10 | Zestaw wyświetla się tylko w nowym modelu | użytkownik |
| 2026-12-10 | Publikacja po akceptacji. Teraz spec i makieta, kod po refaktorze | użytkownik |
| 2026-12-10 | Rotacja modeli zamiast zawsze najlepiej dostępnego | użytkownik |
| 2026-12-10 | Dostępność liczona tylko w rozmiarach nowego modelu | użytkownik |
| 2026-12-10 | Kolory jednego buta to jeden model, powyżej 30 ofert podział po kolorach | użytkownik |
| 2026-12-10 | Każdy automatyczny zestaw wyświetlany w obsługiwanym modelu jest usuwany, niezależnie od zawartości | użytkownik |
| 2026-12-10 | Sprawdzanie i tworzenie tylko na kliknięcie | użytkownik |
| 2026-12-10 | Makieta A. Sezony w tabeli zbiorczej, „Nowe” to ostatnie 30 dni, lista bez rozmiarów | użytkownik („Jest OK”) |
| 2026-12-10 | Miniatury dobranych modeli tylko w szczegółach i w wyborze modelu. Na liście same nazwy | użytkownik |
| 2026-12-15 | Publikacja: sprawdzenie, usunięcie automatycznego, utworzenie. Zastępuje „najpierw utworzenie, potem usunięcie”, na co Allegro nie pozwala | użytkownik |
| 2026-12-15 | Bez sprawdzania usuwania zestawów automatycznych na produkcji przed kodem | użytkownik („Na pewno się da”). Agent: przez API nadal niesprawdzone, stąd pierwsza publikacja na jednym modelu |
| 2026-12-15 | Niedziałające zestawy pokazujemy na pasku, usuwa je użytkownik w Allegro. Zastępuje przyjęte wcześniej ryzyko | użytkownik |
| 2026-12-15 | Spec i zmieniona makieta A (pas akcji F9 zamiast ekranu „Wynik”) zaakceptowane | użytkownik |

**Wartości domyślne agenta, zatwierdzone przez użytkownika 2026-12-15:**

1. Sprawdzanie to też akcja F9, a nie osobne zadanie QStash: samo się ponawia i daje znać po zakończeniu. Nie pokazuje licznika „214 z 388”.
2. Poprawki w propozycjach zapisują się od razu na serwerze i widzi je cały zespół. Dotąd żyły tylko w otwartym ekranie.
3. „Przygotuj propozycje” ostrzega, gdy przepadną zapisane poprawki.
4. Model dzielony na dwa zestawy to dwa elementy w akcji. Każdy może się udać osobno.
5. Wyprzedane pojedyncze rozmiary są pomijane przy publikacji bez pytania. Wyprzedana cała kategoria to odmowa.
6. Gdy Allegro pokazuje inny zestaw automatyczny niż w potwierdzeniu, publikacja odmawia zamiast go usunąć.
7. Modele bez kategorii w panelu są pomijane, lista podaje tylko ich liczbę.
8. Sezony kategorii nie łączą się z tabelą popularności z F7, bo tamta służy do punktacji ofert.
9. W trakcie publikacji nie da się przygotować nowych propozycji.
10. Na liście jest stały przycisk „Sezony kategorii”. Strona sezonów leży przy kategoriach.

Znane ryzyka:
- Między usunięciem a utworzeniem model jest bez zestawu: w testach do 1 s, przy odmowie z nieznanego powodu do czasu poprawki.
- Allegro może odtwarzać automatyczne zestawy. W ofertach z naszym zestawem nie zaszkodzi to, bo wygrywa starszy, ale w pozostałych modelach wrócą.
- Wielkość i czas sprawdzania zależą od liczby zestawów na koncie (jedno zapytanie na zestaw), a tej liczby nie znamy.

## 11. Plan makiety

**Cel:** sprawdzić, czy przegląd kilkunastu propozycji zajmuje kilka minut i czy widać, co zostanie usunięte.

| Ekran | Zawartość |
|---|---|
| Lista | sezon, „Przygotuj propozycje”, pas akcji F9 z postępem i wynikiem (`ActionBlock`), pasek niedziałających zestawów, zakładki, wiersz: zdjęcie i nazwa modelu, dobrane kategorie z nazwami modeli, liczba ofert, ostrzeżenia, pole wyboru |
| Szczegóły propozycji | sloty po kolei, w każdym modele z dostępnymi rozmiarami i liczbą par, „Zmień”, „Usuń”, „Dodaj model”, „Dodaj kategorię”, sekcja „Zostaną usunięte” |
| Wybór modelu (dialog) | modele z danej kategorii od najlepiej dostępnych, wyszukiwarka, informacja, w ilu zestawach już są |
| Potwierdzenie (dialog) | ile zestawów powstanie, ile automatycznych zniknie najpierw, jakich innych modeli to dotyczy, co się stanie, gdy nowy nie powstanie |
| Przygotowanie od nowa (dialog) | tylko gdy są poprawki: w których modelach przepadną |
| Sezony kategorii | tabela: kategorie i cztery sezony |

**Stany:** wszystkie z §4, przełączane w makiecie.

**Główne teksty:** „Przygotuj propozycje”, „Opublikuj zaznaczone (6)”, „Zestaw Allegro do usunięcia”, „Za mało kategorii z sezonu: 2 z 3”, „Wszystkie modele mają już zestaw”.

**Wariant:** A, lista z rozwijanymi szczegółami w wierszu. Od 2026-12-15 bez ekranu „Wynik” (zastąpił go pas akcji F9) i bez odrzuconego pola sezonów w formularzu kategorii.
