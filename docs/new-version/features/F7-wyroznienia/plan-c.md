# F7. Wariant C: rozmiary koloru obok siebie

## 1. Pomysł

Jeden wiersz to jeden kolor. W dół porównujesz wybrane oferty między sobą, w bok porównujesz rozmiary tego koloru, a kliknięcie rozmiaru od razu go wybiera.

## 2. Układ

1. **Nagłówek:** tytuł, data danych, „Odśwież dane”.
2. **Pasek wyboru,** przyklejony u góry: liczba ofert i koszt, liczba ofert nowych, sprawdzonych i dodanych (kliknięcie przewija do części listy), „Włącz wyróżnienia”.
3. **Propozycje:** „Nowe”, potem „Sprawdzone”.
4. **Pozostałe oferty:** ta sama tabela i te same kolumny. Sortowanie w nagłówkach, filtr nad tabelą.

Wiersz koloru ma trzy bloki:

| Blok | Zawartość | Do czego |
|---|---|---|
| Wybrana oferta | rozmiar, zamówienia, pary, wizyty, ulubione, ocena | porównanie ofert w dół, duże liczby w stałych kolumnach |
| Cały kolor | zamówienia, konwersja, ostatnie wyróżnienie | czy kolor w ogóle warto wyróżnić |
| Rozmiary koloru | kolumna na rozmiar: zamówienia, pary, wizyty, ulubione, ocena | który rozmiar |

## 3. Decyzje

| Decyzja | Dlaczego |
|---|---|
| Wiersz to kolor, nie oferta | O rozmiarze decydują zamówienia i pary sąsiednich rozmiarów. Przy wierszu na ofertę leżą one daleko od siebie. 148 ofert mieści się w 37 wierszach |
| Liczby wybranej oferty są powtórzone w osobnym bloku | W samej siatce wybrany rozmiar raz jest drugi, raz czwarty, więc nie dałoby się czytać w dół |
| Kliknięcie rozmiaru **zamienia** wybór, nie dodaje | Zamiana to częsty ruch, a przy osobnych polach wyboru łatwo zostawić dwa rozmiary i zapłacić dwa razy. Drugi rozmiar wymaga zaznaczenia „Kilka rozmiarów” |
| Kliknięcie rozmiaru w niezaznaczonym wierszu zaznacza ofertę | Wszystkie statystyki już widać, więc osobny podgląd nie jest potrzebny |
| Pozostałe rozmiary proponowanych kolorów są tylko w wierszu propozycji | Bez powtórzeń. Lista niżej zawiera kolory bez propozycji i mówi o tym |
| W pozostałych ofertach wiersz pokazuje najlepszy rozmiar według sortowania, domyślnie według oceny | Kolejność wierszy zgadza się z liczbą, którą widać. Wybrany ręcznie rozmiar zostaje |
| Filtr liczy zamówienia pojedynczej oferty | Zgodnie z zasadami. Kolor jest widoczny, gdy co najmniej jeden dostępny rozmiar spełnia filtr. Gdy filtr ukrywa wybrane oferty, widać ile |
| Rozbicie oceny rozwija się pod wierszem, ze wszystkimi rozmiarami | Odpowiada na pytanie, czemu 38, a nie 39. Nie zasłania statystyk |
| Dodana oferta zostaje na swoim miejscu | Wiersz nie ucieka spod kursora. Całość wyboru widać w pasku i w potwierdzeniu |
| Potwierdzenie, włączanie i wynik to jedno okno z tą samą listą | Krótka lista wybranych ofert, jedna linijka na ofertę, to ostatnia szansa na porównanie. Potem przy tych samych wierszach pojawia się wynik |
| Brak potwierdzonego wygaśnięcia zostaje czerwonym ostrzeżeniem nad listą po zamknięciu okna | Grozi płatnym odnowieniem, nie może zniknąć razem z oknem |
| Oferta niespełniająca warunków ma powód w wierszu, a jej rozmiar mały trójkąt w siatce. W potwierdzeniu takie oferty są pierwsze | Na końcu przewijanej listy nikt by ich nie zauważył |
| Błąd pobrania nie pokazuje listy | Niepełna lista wyglądałaby jak poprawna |

## 4. Krytyczne sprawdzenie planu

Perspektywa: co 3 dni, kilka minut, 20 propozycji.

| Problem w pierwszej wersji | Poprawka |
|---|---|
| Sama siatka rozmiarów nie pozwalała porównać ofert między sobą | Osobny blok „Wybrana oferta” w stałych kolumnach |
| Siatka z samymi zamówieniami i parami wymagała klikania, żeby zobaczyć wizyty i ocenę innego rozmiaru | Pięć wartości dla każdego rozmiaru |
| Przełącznik „Kilka rozmiarów” przy każdym wierszu robił szum | Widać go tylko w zaznaczonych wierszach |
| Długa strona: do pozostałych ofert trzeba przewinąć 20 wierszy | Skróty w pasku wyboru |
| Przy przewijaniu ginęły nazwy kolumn | Nagłówek tabeli przyklejony pod paskiem |

## 5. Słabe strony

- **Wysoki wiersz.** Przy 1280 × 800 widać naraz 5 kolorów, w zwykłej tabeli byłoby około 10. Porównanie propozycji 1 i 15 wymaga przewijania, dopiero potwierdzenie pokazuje je w krótkiej liście. To główny koszt wariantu.
- **Dużo liczb.** Wiersz ma ich do 40. Pierwszy kontakt jest trudniejszy niż przy zwykłej tabeli.
- **Sortowanie ustawia kolory, nie oferty.** Dwa dobre rozmiary jednego koloru to jeden wiersz, więc nie powstanie ranking wszystkich 148 ofert.
- **Filtr i sortowanie nie obejmują kolorów z propozycji.** Ich rozmiary trzeba przejrzeć wyżej.
- **Szerokość.** Przy 1280 px mieści się 6 rozmiarów w wygodnej szerokości. Przy 8 kolumny będą ciasne.
- Przy nowych kolorach siatka to głównie zera, więc zajmuje miejsce i niewiele mówi.

## 6. Sugestie (nie ma ich w makiecie)

- „Odznacz wszystkie” dla grupy, gdy ktoś chce zacząć od zera.
- Wyszukiwanie po modelu w pozostałych ofertach.
- Przełącznik zwartego widoku bez siatki rozmiarów, jeśli długość strony okaże się problemem.
- Przy kilkuset kolorach: wczytywanie pozostałych ofert partiami.

## 7. Nowe komponenty spoza `components/ui`

- Siatka rozmiarów (kolumna na rozmiar jako przycisk).
- Przyklejony pasek wyboru.
- Badge (znany brak, zgłoszony w `mockups.md`) i pasek postępu.
- Tabela jest własna, bo wspólny `DataTable` nie obsługuje wiersza z blokami ani przyklejonego nagłówka.
