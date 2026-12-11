# F7. Wspólne zasady makiet

> Zasady dla wariantów A, B i C. Wariant D powstał później i zmienia część z nich: [plan-d.md](plan-d.md).

Trzy warianty (A, B, C). Każdy projektuje i buduje osobny agent: sam robi plan, sam rozstrzyga szczegóły i nie zna pozostałych wariantów. Tu jest tylko to, co ustalone z użytkownikiem. O reszcie decyduje agent wariantu.

## 1. Cel

Sesja co około 3 dni, kilka minut: otwieram zakładkę, przeglądam propozycje i ich statystyki, poprawiam wybór, włączam wyróżnienia.

Ocena jest podpowiedzią. Ostatecznie wybiera człowiek, na podstawie statystyk. Interfejs ma mu ułatwić porównywanie statystyk między ofertami.

## 2. Ustalone zasady przepływu

1. Miejsce: Oferty → Wyróżnienia, jedna strona pracy.
2. Na samej górze są propozycje (do 20), gotowe i zaznaczone: najpierw „Nowe”, potem „Sprawdzone”. Zbędne się odznacza.
3. Pod nimi, na tej samej stronie, są wszystkie pozostałe aktywne oferty. Sortowanie: data dodania (domyślnie, od najnowszych), ocena i statystyki. Filtr po minimalnej liczbie zamówień. Oznaczenia „ma zamówienie” i „nowy, bez wyróżnień”.
4. **Przy każdej ofercie bez klikania widać statystyki z 30 dni:** zamówienia tej oferty, zamówienia całego koloru, dostępne pary, wizyty, ulubione, konwersja koloru. Do tego data dodania oraz wcześniejsze wyróżnienie koloru (kiedy i ile sprzedał w jego trakcie) albo informacja, że nie było żadnego lub że właśnie trwa.
5. **Ocena 1–100 jest zawsze widoczna,** ale mniej ważna wizualnie niż statystyki. Rozbicie na kryteria dopiero po kliknięciu.
6. Nie ma tekstowych uzasadnień typu „3 zamówienia, pełnia sezonu”. Mówią statystyki.
7. Widać pozostałe rozmiary koloru, ich pary i zamówienia. Propozycję można zmienić na inny rozmiar na miejscu.
8. Z pozostałych ofert można dodać każdą. Jeśli nie spełnia warunków (`niespelnione`, `czekaNaSezon`), widać powód, ale bez blokady. Wyjątek: ofertę już wyróżnioną nie da się zaznaczyć.
9. Propozycje i oferty dodane ręcznie tworzą jeden wybór. Liczba i koszt są zawsze widoczne, np. „14 ofert, 82,60 zł”.
10. Włączenie tylko po potwierdzeniu, które podaje: oferty, koszt (5,90 zł za każdą), dodatkową prowizję od sprzedaży wyróżnionej oferty (0,75 prowizji podstawowej) i datę końca po 10 dniach bez odnowienia.
11. Wynik każdej oferty osobno, nieudane można ponowić. Najważniejsze ostrzeżenie to brak potwierdzonego wygaśnięcia, bo grozi płatnym odnowieniem.
12. Widać, z kiedy są dane, i można je odświeżyć.

**Nie ma:** AI, edycji punktów, widoku wyników dawnych wyróżnień, odkładania ofert na później, przycisku dobierającego kolejną propozycję. Nowych funkcji agent nie dodaje. Dobry pomysł spoza zasad zapisuje w swoim planie jako sugestię.

## 3. Czym mają się różnić warianty

Przebiegiem pracy i sposobem porównywania ofert, a nie wyglądem: jak pokazać statystyki i rozmiary, jak przejść od propozycji do pozostałych ofert, jak kontrolować wybór, gdzie otwiera się rozbicie oceny, jak wygląda potwierdzenie i wynik.

## 4. Ekrany i stany

Te same nazwy `data-screen` w każdym wariancie. Oznaczają momenty pracy, nie osobne strony.

| Ekran | Stany |
|---|---|
| `Wyróżnienia` | lista, ładowanie, błąd pobrania z Allegro, dane nieaktualne, brak propozycji, nic niewybrane |
| `Pozostałe oferty` | lista, po sortowaniu i filtrze, filtr bez trafień, dodana oferta niespełniająca warunków |
| `Punktacja oferty` | sprawdzona, nowa, niespełniony warunek |
| `Potwierdzenie` | zwykłe, z ofertą niespełniającą warunków |
| `Włączanie` | w toku |
| `Wynik` | wszystkie włączone, część nieudana, brak potwierdzonego wygaśnięcia |

Zaznaczanie, zmiana rozmiaru, sortowanie, filtr, liczba i koszt działają naprawdę, na wspólnych danych.

## 5. Pliki

```text
mockup/
  f7.js                      wspólne: dane i zdjęcia (opis pól w nagłówku)
  wyroznienia-<x>.html       wariant (x = a, b, c)
  wyroznienia-<x>.js, .css   kod i style wariantu
plan-<x>.md                  plan wariantu, decyzje i sugestie jego agenta
```

`data-variants="wyroznienia-a.html,wyroznienia-b.html,wyroznienia-c.html"`. Plików wspólnych (`f7.js`, `shared/`, ten plik, `spec.md`) agent wariantu nie zmienia.

Szerokość laptopa (1280–1440 px), wygląd panelu z `shared/`. Dane są fikcyjne, dziś jest 11.12.2026.
