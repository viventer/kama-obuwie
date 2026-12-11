# F7. Wariant A: jedna tabela porównawcza

## Pomysł

Propozycje i pozostałe oferty mają identyczne kolumny i tę samą skalę słupków, więc ofertę z dołu strony porównuje się z propozycją liczba do liczby. Wszystko, co zostanie wybrane, zbiera się na górze, a liczba, koszt i przycisk włączenia jadą razem z ekranem.

## Układ

1. Nagłówek: tytuł, data danych, „Odśwież dane”.
2. Pasek przyklejony do góry: liczba i koszt wyboru, skoki „Do wyróżnienia” i „Pozostałe oferty”, „Włącz wyróżnienia”.
3. „Do wyróżnienia”: grupy Nowe, Sprawdzone i (gdy coś dodano) Dodane z listy poniżej.
4. „Pozostałe oferty”: filtr, sortowanie w nagłówkach kolumn, 20 wierszy na stronę.

Kolumny: zaznaczenie, oferta, sześć statystyk, rozmiary koloru, wcześniejsze wyróżnienie, data dodania, ocena. Nagłówki kolumn też są przyklejone.

## Decyzje

| Decyzja | Dlaczego |
|---|---|
| Tabela, nie karty | Porównywanie to czytanie kolumny z góry na dół. Przy kartach te same liczby leżą w różnych miejscach |
| Pod każdą liczbą cienki słupek, skala wspólna dla wszystkich ofert | Różnicę 16 i 155 wizyt widać bez czytania. Zera są wyszarzone, więc sprzedające się oferty same się wyróżniają |
| Wszystkie rozmiary w wierszu: rozmiar, pary, zamówienia. W górnej tabeli kliknięcie zmienia ofertę | Zmiana na miejscu, bez listy rozwijanej. Po zmianie widać, jaki rozmiar był proponowany |
| Oferta dodana z dołu pojawia się też na górze, a na dole zostaje zaznaczona na swoim miejscu | Wiersz nie ucieka spod kursora, a góra jest pełnym wyborem do przejrzenia |
| Przy pozostałych ofertach informacja, że inny rozmiar koloru jest już wybrany | Dwa wyróżnienia jednego koloru zwykle się nie opłacają, a łatwo to przeoczyć |
| Rozbicie oceny rozwija się pod wierszem, można otworzyć kilka naraz | Tak działają dzisiejsze tabele panelu. Nie zasłania statystyk i pozwala porównać dwa rozbicia |
| Potwierdzenie w oknie, oferty niespełniające warunków na jego początku | To ostatnie miejsce, w którym można się wycofać przed kosztem |
| Włączanie i wynik zastępują tabele, zamiast zostać w oknie | Okno łatwo zamknąć razem z ostrzeżeniem. Problemy są na górze, a ostrzeżenie o braku wygaśnięcia zostaje też po powrocie do ofert |
| Przy błędzie pobrania nie ma listy, tylko ponowienie albo świadome przejście do poprzednich danych | Niepełna lub stara lista nie może wyglądać na aktualną |

## Co poprawiło sprawdzenie planu

- Filtr i sortowanie są tylko przy pozostałych ofertach. Propozycje mają stałą kolejność z punktacji.
- Pierwotnie dodana oferta przenosiła się na górę. Przy dobieraniu kilku pod rząd lista skakałaby pod kursorem, stąd zaznaczenie w obu miejscach.
- Podpisy „dostępne pary” i „zamówienia” przy każdym rozmiarze zabierały szerokość statystykom. Są raz, w przyklejonym nagłówku kolumny.
- „Nowy, bez wyróżnień” stoi w kolumnie wcześniejszego wyróżnienia, nie obok nazwy: to ta sama informacja.

## Słabe strony

- Gęsto: przy 1280 px mieści się około 8 wierszy naraz. 20 propozycji to ponad dwa ekrany przewijania.
- W pozostałych ofertach rozmiary jednego koloru to osobne wiersze z powtórzoną rozmiarówką.
- Statystyki wybranego rozmiaru powtarzają się w kolumnach i w rozmiarówce.
- Sortowanie po ocenie miesza nowe ze sprawdzonymi, choć ich ocen nie wolno porównywać wprost (spec §2.2).
- Oferty z różnych grup nie leżą obok siebie. Porównanie odbywa się przez wspólną skalę, nie przez zestawienie dwóch wybranych.

## Sugestie (nie ma ich w makiecie)

- Sortowanie propozycji wewnątrz grup po kliknięciu kolumny.
- Wyszukiwarka po modelu w pozostałych ofertach. Przy prawdziwej liczbie ofert może być potrzebna od początku.
- Ostrzeżenie w potwierdzeniu, gdy wybrano dwa rozmiary jednego koloru.

## Do pamiętania przy kodzie

- Brak odpowiedzi Allegro nie znaczy, że wyróżnienia nie włączono. Ponowienie najpierw sprawdza stan oferty, inaczej grozi podwójnym kosztem.
- Włączanie musi działać po stronie serwera także po zamknięciu karty przeglądarki.
- Nowe elementy spoza `components/ui`: Badge, słupek pod liczbą, rozmiarówka w wierszu, pasek wyboru, komunikat (Alert).

W makiecie włączenie po kliknięciu kończy się jedną ofertą nieudaną i jedną bez potwierdzonego wygaśnięcia (przy co najmniej 6 ofertach), żeby dało się sprawdzić ponowienie. Ponowienie zawsze się udaje.
