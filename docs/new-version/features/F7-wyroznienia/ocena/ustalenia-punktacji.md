# F7 — ustalenia dotyczące punktacji z 18 grudnia 2026

Stan na 18 grudnia 2026 r. Zmiany wprowadzono i sprawdzono lokalnie. Obowiązuje [specyfikacja](../spec.md) §2.1–2.5. Bez publikacji na produkcji.

## Plan wdrożenia

1. Zmienić progi i warunki we wspólnych regułach panelu i serwera. Zachować ręczny wybór, format danych i obsługę płatności.
2. Sprawdzić granice punktacji, sąsiedztwo i wybór kolejnego wyróżnienia. Porównać wyniki ze skryptem przykładowym.
3. Uaktualnić specyfikację i rejestr decyzji, sprawdzić typy, lint, testy i build.

## Decyzje

- Zapas danego rozmiaru daje 3 pkt za jedną parę, 6 za dwie i 9 za co najmniej trzy. Brak par nadal wyklucza ofertę.
- Wizyty zachowują wagę 6 pkt. Właściciel zatwierdził pełną skalę poniżej.
- Ulubione zachowują wagę 3 pkt. Właściciel zatwierdził pełną skalę poniżej.
- Sezon liczymy dla wszystkich kategorii z dotychczasowego arkusza. Bierzemy średnią popularność z 10 dni od dnia oceny włącznie. Najpierw sprawdzamy szczyt, potem pozostałe poziomy. Porównujemy wartości przed zaokrągleniem.

| Warunek | Punkty bazowe |
|---|---:|
| Co najmniej 80% najlepszego miesiąca kategorii | 12 |
| Poza szczytem, od 115% średniej rocznej | 9 |
| Od 60% do poniżej 115% średniej rocznej | 6 |
| Od 20% do poniżej 60% średniej rocznej | 3 |
| Poniżej 20% średniej rocznej | 0 |

Nowy kolor bez zamówień nadal czeka na sezon poniżej 30% średniej rocznej. W przedziale od 20% do poniżej 30% otrzymuje 3 pkt bazowe i nadal czeka. Przy dokładnie 30% może wejść do propozycji.

## Zatwierdzona skala wizyt

Liczymy wizyty z ostatnich 30 dni dla oferty konkretnego rozmiaru. Obie granice każdego przedziału są włączne. Dla nowych kolorów przelicznik 100/85 stosujemy po przyznaniu punktów bazowych.

| Wizyty | Punkty bazowe | Liczba ofert w raporcie |
|---:|---:|---:|
| 0–2 | 0 | 361 |
| 3–7 | 1 | 375 |
| 8–14 | 2 | 175 |
| 15–25 | 3 | 119 |
| 26–40 | 4 | 77 |
| 41–70 | 5 | 58 |
| 71 i więcej | 6 | 49 |

W raporcie właściciela z 1214 unikalnymi ofertami średnia wyniosła 1,63 pkt bazowego. Dokładnie 15 wizyt miało 18 ofert. Żadna nie miała dokładnie 71 wizyt, więc przy wdrożeniu trzeba osobno sprawdzić przejście z 5 na 6 pkt między 70 a 71 wizytami.

## Zatwierdzona skala ulubionych

Liczy się bieżąca liczba obserwujących ofertę konkretnego rozmiaru (`stats.watchersCount`). Dla nowych kolorów przelicznik 100/85 stosujemy po przyznaniu punktów bazowych.

| Obserwujący | Punkty bazowe |
|---:|---:|
| 0 | 0 |
| 1–2 | 1 |
| 3–5 | 2 |
| 6 i więcej | 3 |

Symulacja na kolumnie „Polubienia” z raportu za 30 dni dała kolejno 773, 331, 72 i 38 ofert. Nie potwierdzono, czy ta kolumna mierzy bieżącą liczbę obserwujących. Rozkład w F7 może być inny.

## Dokładnie trzy dostępne rozmiary w kolorze

Gdy dostępne są dokładnie trzy rozmiary, system może zaproponować wyłącznie środkowy rozmiar z dwoma dostępnymi bezpośrednimi sąsiadami. Sąsiedztwo wyznacza pełna lista rozmiarów modelu, także dla rozmiarów podwójnych. Liczymy różne rozmiary z aktywną ofertą i co najmniej jedną parą, niezależnie od łącznej liczby par.

- Przy 40, 41 i 45 w standardowej rozmiarówce system nie proponuje żadnej oferty tego koloru.
- Przy 40, 41 i 42 może zaproponować tylko 41. Jeśli 41 nie spełnia pozostałych warunków, system nie zastępuje go rozmiarem 40 ani 42.

To warunek automatycznej propozycji. Punktacja za sąsiadów i wybór ręczny pozostają bez zmian.

## Dokładnie cztery dostępne rozmiary w kolorze

Przy dokładnie czterech dostępnych rozmiarach kandydatem może być każdy rozmiar należący do grupy co najmniej trzech kolejnych dostępnych pozycji w pełnej rozmiarówce modelu, także skrajny. Pozostałe warunki i punktacja nadal obowiązują.

- Przy 36, 37, 38 i 39 kandydatami są wszystkie cztery rozmiary.
- Przy 36, 37, 38 i 42 kandydatami są 36, 37 i 38. Samotny 42 odpada.
- Przy 36, 37, 41 i 42 oraz przy 36, 37, 40 i 42 nie ma żadnego kandydata.

## Co najmniej pięć dostępnych rozmiarów w kolorze

Kandydat musi mieć co najmniej jednego dostępnego bezpośredniego sąsiada w pełnej rozmiarówce modelu. Wystarczy grupa dwóch kolejnych rozmiarów. Przy 36, 37, 41, 42 i 45 warunek sąsiedztwa spełniają 36, 37, 41 i 42. Samotny 45 wlicza się do pięciu dostępnych rozmiarów, ale sam nie może być kandydatem.

Jeden sąsiad wystarcza do spełnienia warunku, ale 9 pkt za sąsiedztwo nadal wymaga obu sąsiadów. Przy drugim wyróżnieniu obowiązują dodatkowo zasady poniżej.

## Trwające wyróżnienie w tym samym kolorze

Między rozmiarem z trwającym wyróżnieniem a proponowanym muszą być co najmniej dwie pozycje w pełnej rozmiarówce modelu. Pozycje liczymy także wtedy, gdy są wyprzedane. Przy wyróżnionym 39 w standardowej rozmiarówce odpadają 37, 38, 40 i 41. Najbliższe dopuszczalne rozmiary to 36 i 42. Decyzja dotyczy automatycznych propozycji. Wybór ręczny pozostaje bez zmian.

System może zaproponować drugie wyróżnienie tylko wtedy, gdy w tym samym kolorze dostępnych jest co najmniej 5 rozmiarów. Tak jak przy pierwszym wyróżnieniu, dostępny rozmiar ma aktywną ofertę i co najmniej jedną parę. Wyróżniony rozmiar również się liczy, jeśli spełnia te warunki.

Przy dostępnych wyłącznie rozmiarach 37–41 i wyróżnionym 39 nie ma kandydata mimo spełnienia minimum pięciu rozmiarów.

Waga kryterium pozostaje bez zmian. Brak trwającego wyróżnienia w kolorze daje 12 pkt bazowych, a trwające wyróżnienie daje 0 pkt w tym kryterium. Po spełnieniu warunków dostępności i odstępu drugie wyróżnienie nadal wymaga co najmniej 45 pkt łącznie po zaokrągleniu.

Gdy w tym samym kolorze trwają co najmniej dwa wyróżnienia, system nie proponuje kolejnego rozmiaru niezależnie od punktacji, odstępu i dostępności. Po wygaśnięciu jednego z dwóch wyróżnień przy kolejnym przeliczeniu system ponownie sprawdza warunki drugiego wyróżnienia. Limit dotyczy wyłącznie automatycznych propozycji.

## Weryfikacja

Zachowano sumę wag 100, przelicznik 100/85 dla nowych, próg 45 dla sprawdzonych oraz neutralne 6 pkt bazowych i ostrzeżenie przy braku przypisania kategorii. Dla balerin dziecięcych 18–27 grudnia średnia wynosi 23 przy średniej rocznej 446/12. Wynik wzrósł z 3,7 na 6 pkt bazowych.

Otwarte pozostają pochodzenie i okres pomiaru arkusza oraz wpływ zmian na rzeczywisty ranking sklepu. Analiza objęła dane lokalne. Nie odczytywano produkcji.

Przeszły typy, lint, 313 testów jednostkowych i 288 integracyjnych. Build przeszedł osobno z konfiguracją dev. Dodatkowo sprawdzono 3072 układy dostępności i wyróżnień oraz 39 kategorii dla wszystkich dni 2026 roku.

Następny krok przed scaleniem to pełny przebieg `npm run check` z konfiguracją dev w worktree. Po publikacji warto porównać propozycje z wyborem właściciela.
