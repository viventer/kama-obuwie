# F7. Wariant B: lista do porównania i przegląd kolorów

Makieta: [mockup/wyroznienia-b.html](mockup/wyroznienia-b.html). Zasady wspólne: [mockup-plan.md](mockup-plan.md).

## 1. Przebieg pracy

U góry leży zwarta lista porównawcza: jeden wiersz to jedna oferta, rozmiar zmienia się w wierszu, a każda oferta dodana z dołu trafia do tej samej listy. Niżej jest przegląd całego asortymentu pogrupowany po kolorach, w którym każdy rozmiar ma własny wiersz z pełnymi statystykami, w tych samych kolumnach co u góry.

Powód podziału: to dwa różne zadania. U góry porównuje się około 20 gotowych kandydatów ze sobą. Na dole najpierw ocenia się kolor (zamówienia koloru, konwersja, wcześniejsze wyróżnienie), a potem wybiera w nim rozmiar.

## 2. Rozważone i odrzucone

1. **Zwykła tabela, 20 + 128 wierszy:** w pozostałych ofertach ten sam kolor powtarza się 3–5 razy z identycznymi danymi koloru, a sąsiednie rozmiary rozchodzą się po sortowaniu.
2. **Karta po karcie (zostaw albo odrzuć):** szybkie klikanie, ale widać jedną ofertę naraz, więc porównania nie ma.
3. **Cała strona w blokach kolorów, także propozycje:** spójne, ale 20 propozycji ginie wśród około 60 innych rozmiarów i zajmuje ponad trzy ekrany.
4. **Przypięta oferta jako wzorzec i różnice względem niej:** dobre do pojedynczej zamiany, ale wymaga dodatkowego kroku i przestaje pokazywać zwykłe liczby. Zapisane jako sugestia.
5. **Boczny panel „Twój wybór”:** przy 1280 px zabiera około 300 px, czyli połowę kolumn ze statystykami.

## 3. Układ

1. **Pasek przyklejony u góry:** nazwa, przejście Propozycje / Pozostałe, wiek danych z odświeżaniem, liczba i koszt, „Włącz wyróżnienia”.
2. **Propozycje:** grupy „Nowe”, „Sprawdzone”, a po pierwszym dodaniu „Dodane z pozostałych”.
3. **Pozostałe oferty:** filtr zamówień i bloki kolorów. Dane koloru podane raz na blok.
4. **Wspólne kolumny obu części:** model i kolor, rozmiar, „Ta oferta” (zamówienia, pary, wizyty, ulubione), „Cały kolor” (zamówienia, konwersja, data dodania, wyróżnienie), ocena.
5. **Okno potwierdzenia:** lista ofert po lewej, koszt i warunki po prawej. To samo okno pokazuje włączanie i wynik.

## 4. Decyzje

| Decyzja | Uzasadnienie |
|---|---|
| Pasek obok liczby, wspólna skala kolumny na całej stronie | Porównanie wzrokiem bez czytania każdej liczby. Propozycję i ofertę z dołu porównuje się w tej samej skali |
| Zero wyszarzone i bez paska | Brak zamówień widać od razu, bez ostrzegawczego koloru |
| Rozmiary u góry jako mała tabela: rozmiar, zamówienia, pary | Zmiana rozmiaru to jedno kliknięcie z danymi przed oczami, bez otwierania listy |
| Oferta dodana na dole pojawia się u góry | Jeden wybór w jednym miejscu. Strona nie przeskakuje pod kursorem |
| Odznaczenie u góry zostawia wiersz bez tła, z czytelnymi statystykami. Odznaczenie ręcznie dodanej na dole usuwa ją z góry | U góry łatwo porównać i cofnąć, na dole przypadkowe kliknięcie nie zostawia śladu |
| Rozmiar proponowany jest też w bloku koloru na dole, z dopiskiem „w propozycjach” i tym samym zaznaczeniem | Blok pokazuje cały kolor. Taka oferta nie wpływa na liczbę ani kolejność pozostałych |
| Sortowanie dołu układa kolory według najlepszej pozostałej oferty koloru | Rozmiary jednego koloru zostają razem |
| Filtr ukrywa kolory bez pasującej oferty, a niepasujące rozmiary wyszarza | Nie gubi się informacja o sąsiednich rozmiarach |
| Nagłówki sortują także propozycje, ale tylko wewnątrz grup | Ułatwia porównanie, a „Nowe” dalej są pierwsze. Trzecie kliknięcie wraca do kolejności propozycji |
| Ocena w ostatniej kolumnie, bez paska. Rozbicie w dymku przy ocenie | Drugorzędna, a wiersze nie rozsuwają się przy otwieraniu |
| Potwierdzenie, włączanie i wynik w jednym oknie | Ta sama lista zmienia tylko ostatnią kolumnę. W wyniku problemy są pierwsze |
| Brak potwierdzonego wygaśnięcia zostaje na stronie po zamknięciu okna | To jedyny stan, który sam z siebie kosztuje pieniądze |

## 5. Krytyka planu i poprawki przed budową

- Propozycje w blokach kolorów miały ponad trzy ekrany. **Poprawka:** u góry jeden wiersz na ofertę, około 60 px.
- Dolny pasek wyboru zasłaniałby ostatnie wiersze i kłócił się z paskiem makiet. **Poprawka:** wszystko w jednym pasku u góry.
- Dodanie oferty na dole wydłuża listę u góry i przesuwa stronę pod kursorem. **Poprawka:** wyrównanie przewinięcia.
- Dodana oferta niespełniająca warunków traciłaby powód po przeniesieniu do góry. **Poprawka:** powód jest pod rozmiarami, w bloku koloru i w potwierdzeniu.
- Pasek w tle liczby przecinał cyfry i utrudniał czytanie (widoczne na pierwszych zrzutach). **Poprawka:** pasek obok liczby.
- Wyszarzenie odznaczonych wierszy zasłaniało statystyki, które mają być zawsze czytelne. **Poprawka:** znika tylko tło zaznaczenia.
- Zmiana rozmiaru na ofertę, która już jest w wyborze, dałaby duplikat. **Poprawka:** taki rozmiar i rozmiar już wyróżniony są zablokowane.

## 6. Słabe strony

- Dół jest długi (37 kolorów, około 170 wierszy). Cała strona ma około 6300 px, czyli 8 ekranów przy 1280 × 800. Ratuje to sortowanie i filtr: od 1 zamówienia zostają 22 kolory.
- Wiersze są gęste, 11 kolumn przy 1280 px. Na węższym ekranie tabela się nie zmieści.
- Sortowanie kolorami oznacza, że dwie mocne oferty różnych kolorów może dzielić kilka słabszych rozmiarów.
- Ten sam rozmiar bywa widoczny dwa razy: u góry i w bloku swojego koloru.
- Wspólna skala sprawia, że nowe oferty z małą liczbą wizyt mają bardzo krótkie paski. To prawda o danych, ale zaniża wrażenie o ofertach wystawionych kilka dni temu.

## 7. Sugestie spoza zasad (niezbudowane)

- Przypięcie jednej oferty jako wzorca i pokazanie różnic w pozostałych wierszach.
- Filtr „tylko nowe” w pozostałych ofertach.
- Wizyty na dzień od wystawienia dla ofert młodszych niż 30 dni, bo 30-dniowa suma działa na ich niekorzyść.
- Ostrzeżenie w wyborze, gdy zaznaczono dwa rozmiary tego samego koloru.
