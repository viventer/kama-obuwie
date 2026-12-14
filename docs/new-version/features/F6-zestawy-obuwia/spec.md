# F6. Automatyczne zestawy obuwia na Allegro

Status: makieta zaakceptowana, przed DoR (testy na sandboxie z §6)
Makieta: wariant A (`mockup/zestawy-a.html`)

## 1. Cel i problem

Co tydzień nowe modele trzeba ręcznie połączyć w zestawy z innym obuwiem. Panel ma sam wykryć modele bez zestawu, ułożyć propozycje i po akceptacji opublikować je na Allegro.

**Poza zakresem:** zestawy z akcesoriami, rabaty, pomiar sprzedaży z zestawów, publikacja bez akceptacji, uzupełnianie istniejących zestawów.

## 2. User stories

- Widzę modele, w których ofertach nie wyświetla się żaden nasz zestaw, najpierw nowo wystawione.
- Dla każdego modelu dostaję gotową propozycję: 3–5 kategorii obuwia z sezonu, z najlepiej dostępnymi modelami.
- Mogę podmienić, usunąć lub dodać model albo kategorię.
- Przed publikacją widzę, które automatyczne zestawy Allegro zostaną usunięte i jakich innych modeli to dotyczy.
- Publikuję zaznaczone propozycje naraz i widzę wynik każdej z nich.

## 3. Przepływ

1. Oferty → Zestawy. Sezon jest ustawiony według daty, można go zmienić.
2. „Przygotuj propozycje” uruchamia sprawdzenie w tle.
3. Lista propozycji: zakładki „Nowe” (wystawione w ostatnich 30 dniach), „Starsze bez zestawu”, „Wymagają uwagi”.
4. Przegląd i ewentualne poprawki w szczegółach propozycji.
5. Zaznaczenie, „Opublikuj”, potwierdzenie z liczbą tworzonych i usuwanych zestawów.
6. Wynik per model. Nieudane można ponowić.

### 3.1. Które modele dostają propozycję

O wyniku decyduje to, czy zestaw **wyświetla się** w ofercie (`entryPoint`), a nie samo należenie do zestawu.

| Stan oferty | Działanie |
|---|---|
| Nie jest w żadnym zestawie | nowy zestaw |
| Jest w zestawie, ale się w niej nie wyświetla | nowy zestaw |
| Wyświetla się zestaw stworzony przez nas (`createdBy: USER`), także z akcesoriami | pomijamy |
| Wyświetla się tylko zestaw automatyczny (`createdBy: ALLEGRO`) | nowy zestaw, automatyczny do usunięcia |

Gdy tylko część rozmiarów modelu ma nasz zestaw, propozycja obejmuje pozostałe rozmiary, trafia do „Wymagają uwagi” i nie jest domyślnie zaznaczona.

### 3.2. Budowa zestawu

| Slot | Zawartość | Wyświetla zestaw |
|---|---|---|
| 0 | nowy model, wszystkie dostępne rozmiary | tak |
| 1–4 | po jednej innej kategorii, 1–2 modele, wszystkie dostępne rozmiary | nie |

W każdym slocie `requiredQuantity: 1`, a w zestawie `discount: null`.

### 3.3. Dobór

1. **Kategorie:** ta sama kategoria główna (męskie, damskie, dziecięce), oznaczona na wybrany sezon, inna niż kategoria nowego modelu. Chłopcy i dziewczynki razem.
2. **Modele:** tylko aktywne oferty ze stanem większym od zera. Dostępność liczymy wyłącznie w rozmiarach nowego modelu. Wszystkie kolory jednego buta to jeden model.
   - **Rotacja:** spośród modeli z co najmniej 5 dostępnymi rozmiarami wybieramy ten, który jest w najmniejszej liczbie zestawów, licząc też propozycje z tego samego sprawdzenia. Przy remisie decyduje liczba par.
   - Gdy żaden model nie ma 5 rozmiarów, bierzemy najlepiej dostępny.
3. **Drugi model** w kategorii dochodzi, gdy pierwszy ma mniej niż 5 dostępnych rozmiarów.
4. **Cel:** 5 kategorii łącznie z kategorią nowego modelu, minimum 3. Przy mniejszej liczbie propozycja trafia do „Wymagają uwagi” i nie da się jej opublikować bez uzupełnienia. Przy ręcznym dodawaniu dostępne są też kategorie spoza sezonu, oznaczone i na końcu listy.
5. **Limit 30 ofert w slocie:** większy nowy model dzielimy na kilka zestawów po pełnych kolorach, z tym samym dobranym obuwiem. W dobranym modelu bierzemy najlepiej dostępne kolory, aż do limitu.

### 3.4. Publikacja jednego zestawu

1. Ponowne sprawdzenie stanów i tego, czy model nie dostał w międzyczasie naszego zestawu.
2. Utworzenie nowego zestawu.
3. Dopiero po sukcesie usunięcie zestawów automatycznych. Odwrotna kolejność przy błędzie zostawiłaby model bez żadnego zestawu.

Zestaw automatyczny może wyświetlać się też w innych modelach. Po usunięciu stracą go również one, dlatego propozycja je wymienia. Przy następnym sprawdzeniu same trafią na listę bez zestawu.

## 4. Stany

- **Pusty:** wszystkie modele mają zestaw.
- **Ładowanie:** postęp sprawdzania, można wyjść z ekranu.
- **Błąd:** brak połączenia z Allegro, nieudane sprawdzenie. Niepełne pobranie ofert lub zestawów to błąd, nigdy częściowa lista, bo model z zestawem wyglądałby na model bez zestawu.
- **Brak sezonów:** kategorie bez ustawionego sezonu nie są dobierane, ekran je wymienia z linkiem do tabeli sezonów.
- **Za mało kategorii:** widać, czego brakuje, i można dodać ręcznie.
- **Częściowa porażka:** część zestawów powstała, część nie, z powodem z Allegro. Osobno: „zestaw utworzony, automatyczny nieusunięty” z ponowieniem samego usuwania.
- **Nieaktualna propozycja:** stan zmienił się od sprawdzenia, trzeba ją przejrzeć ponownie.

## 5. Dane

- **Firestore, `categories`:** nowe opcjonalne pole `seasons: ("wiosna" | "lato" | "jesień" | "zima")[]`, edytowane w tabeli zbiorczej „Sezony kategorii”. Kategoria całoroczna ma wszystkie cztery.
- **Redis:** stan sprawdzania i ostatnie propozycje, TTL 24 h. Poprawki użytkownika żyją tylko w otwartym ekranie.
- **Brak kopii zestawów w naszej bazie.** Źródłem prawdy jest Allegro, więc zestawy dodane ręcznie są widziane tak samo jak nasze.
- Kontrakty Zod: odpowiedzi Allegro (lista, szczegóły zestawu), propozycja, polecenie publikacji.

## 6. Wywołania zewnętrzne

Konto AL1. Bez dodatkowych kosztów API.

| Endpoint | Do czego |
|---|---|
| `GET /sale/offers` | aktywne oferty, kategorie, stany |
| `GET /sale/flexible-bundles` | lista zestawów, do 1000 na stronę |
| `GET /sale/flexible-bundles/{id}` | `entryPoint` ofert. Lista go nie zwraca, więc potrzebne jest jedno zapytanie na zestaw |
| `POST /sale/flexible-bundles` | utworzenie |
| `DELETE /sale/flexible-bundles/{id}` | usunięcie automatycznego |

Ograniczenia Allegro: 2–6 slotów, do 30 ofert w slocie, jedna najniższa kategoria Allegro na slot, oferta tylko raz w zestawie, oferty aktywne, bez dwóch ofert tego samego produktu z katalogu. Kategorie panelu z tym samym `allegroCategoryId` liczą się więc jako jedna.

### Do sprawdzenia przed kodem (sandbox)

- Przy tworzeniu `entryPoint` ustawia się na slocie, a w odpowiedzi jest przy każdej ofercie i w przykładzie Allegro różni się w obrębie slotu. Trzeba potwierdzić, że zestaw wyświetli się przy wszystkich rozmiarach nowego modelu.
- Czy można utworzyć nasz zestaw, gdy w ofercie wyświetla się jeszcze automatyczny. Jeśli nie, kolejność z §3.4 trzeba odwrócić.
- Dodatkowe limity, np. liczby zestawów z jedną ofertą. Dokumentacja API ich nie podaje.

## 7. AI

Nie dotyczy. Dobór to stałe reguły.

## 8. Kryteria akceptacji

- [ ] Model z wyświetlanym naszym zestawem nigdy nie dostaje propozycji, także gdy to zestaw z akcesoriami.
- [ ] Model należący do zestawu, który się w nim nie wyświetla, dostaje propozycję.
- [ ] Zestaw automatyczny jest usuwany dopiero po utworzeniu nowego. Naszych zestawów aplikacja nie usuwa ani nie zmienia.
- [ ] Nowy zestaw wyświetla się tylko w ofertach nowego modelu.
- [ ] Zestaw zawiera obuwie z jednej kategorii głównej, dobrane kategorie są z wybranego sezonu, a akcesoriów nie ma.
- [ ] Zestaw nie ma rabatu, ma 3–5 kategorii i do 30 ofert w slocie.
- [ ] Drugi model w kategorii pojawia się tylko, gdy pierwszy ma mniej niż 5 dostępnych rozmiarów.
- [ ] Dobór rozkłada modele w rotacji, a dostępność liczy tylko w rozmiarach nowego modelu.
- [ ] Model powyżej 30 ofert dostaje kilka zestawów, a kolor nigdy nie jest rozdzielony.
- [ ] Nic nie jest tworzone ani usuwane bez potwierdzenia.
- [ ] Podwójne kliknięcie albo ponowienie po przekroczeniu czasu nie tworzy drugiego zestawu.
- [ ] Błąd jednego zestawu nie zatrzymuje pozostałych.
- [ ] Niepełne pobranie danych z Allegro kończy sprawdzanie błędem.

## 9. Zarys implementacji

Po refaktorze, w `src/modules/bundles`:

- `schemas`: kontrakty z §5.
- `service`: czyste funkcje klasyfikacji (§3.1) i doboru (§3.3), bez wywołań API, testowane jednostkowo. Osobno sprawdzanie i publikacja.
- `actions`: uruchomienie sprawdzania, odczyt stanu, publikacja jednego zestawu. Serwer sam waliduje sloty i listę usuwanych zestawów, nie ufa danym z przeglądarki.
- Klient zestawów w `src/integrations/allegro`.
- Sprawdzanie jako zadanie QStash, jak obecna synchronizacja ofert. Publikacja bez kolejki, bo to kilka–kilkanaście zestawów tygodniowo.
- Pozycja „Zestawy” w menu Oferty, tabela sezonów kategorii.

Kolejność: test na sandboxie, reguły z testami, sprawdzanie, ekran, publikacja.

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

Znane ryzyko: pierwsza wersja nie uzupełnia zestawów. Gdy dobrane modele się wyprzedadzą, zestaw przestanie się pokazywać, ale nadal będzie blokował nową propozycję.

## 11. Plan makiety

**Cel:** sprawdzić, czy przegląd kilkunastu propozycji zajmuje kilka minut i czy widać, co zostanie usunięte.

| Ekran | Zawartość |
|---|---|
| Lista | sezon, „Przygotuj propozycje”, zakładki, wiersz: zdjęcie i nazwa modelu, dobrane kategorie z nazwami modeli, liczba ofert, ostrzeżenia, pole wyboru |
| Szczegóły propozycji | sloty po kolei, w każdym modele z dostępnymi rozmiarami i liczbą par, „Zmień”, „Usuń”, „Dodaj model”, „Dodaj kategorię”, sekcja „Zostaną usunięte” |
| Wybór modelu (dialog) | modele z danej kategorii od najlepiej dostępnych, wyszukiwarka, informacja, w ilu zestawach już są |
| Potwierdzenie (dialog) | ile zestawów powstanie, ile automatycznych zniknie i jakich innych modeli to dotyczy |
| Wynik | status każdego modelu, powód błędu, „Ponów” |
| Sezony kategorii | tabela: kategorie i cztery sezony |

**Stany:** wszystkie z §4, przełączane w makiecie.

**Główne teksty:** „Przygotuj propozycje”, „Opublikuj zaznaczone (6)”, „Zestaw Allegro do usunięcia”, „Za mało kategorii z sezonu: 2 z 3”, „Wszystkie modele mają już zestaw”.

**Wariant na start:** A, lista z rozwijanymi szczegółami w wierszu. Inne na prośbę.
