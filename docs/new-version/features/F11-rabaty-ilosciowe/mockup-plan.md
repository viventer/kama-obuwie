# F11. Plan makiety

Plan i makieta zaakceptowane przez użytkownika 2026-12-15: [mockup/rabaty-a.html](mockup/rabaty-a.html).

Jeden wariant (A). To prosta strona dla jednej osoby, a układ wynika z panelu: pasek ustawień i tabela. Szkice w tekście nie są projektem.

## Cel i moment użycia

Właściciel zagląda rzadko: przy uruchomieniu, po zmianie procentu, po sygnale błędu. W kilka sekund ma zobaczyć, czy wszystko działa i co zmieni najbliższy przebieg.

## Ekrany i stany

| Ekran | Stany |
|---|---|
| Rabaty | zwykły dzień, pierwsze uruchomienie, trwa przebieg, po nieudanej nocy, nic do zmiany, ładowanie, błąd Allegro, brak ofert |
| Okno uruchomienia | podsumowanie zmian |
| Okno przejęcia | jeden rabat, kilka rabatów w kategorii, wszystkie kategorie naraz |

Brak uprawnień to istniejąca strona panelu, bez makiety.

## Co działa po kliknięciu

- Automat nocny, procent z „Zapisz” i błędem poza 15–30, przełączniki kategorii. Po każdej zmianie kolumna „Następny przebieg” i liczby w oknie przeliczają się.
- „Uruchom teraz” → potwierdzenie → trwa → świeża tabela bez zmian do zrobienia.
- „Przejmij” → potwierdzenie → wiersz zmienia się na „Zastąpi ręczny rabat”.
- „Przejmij wszystkie” od 2 kategorii do przejęcia, jedno okno z listą.

## Dane

Ok. 12 kategorii z dwóch ostatnich poziomów Allegro: damskie, męskie, dziecięce, akcesoria. Trudne przypadki: 12 ofert poza rabatem, 2 oferty pominięte z powodem, kategoria z 1 ofertą, kategoria wykluczona z rabatem do usunięcia, ręczny rabat do przejęcia, ręczny rabat na dwie kategorie (nie da się przejąć).

## Teksty

- Nagłówek: „Rabaty ilościowe”. Pod nim: „−15% na tańszą z dwóch par z tej samej kategorii Allegro.”
- Przełącznik: „Co noc o 3:00”. Wyłączony: „Automat wyłączony. Obecne rabaty zostają bez zmian.”
- Okno uruchomienia: „Utworzy 1 rabat, przebuduje 2, usunie 1. Przebudowywane kategorie będą przez chwilę bez rabatu.” Przyciski: „Anuluj”, „Uruchom”.
- Okno przejęcia: „Automat usunie ten rabat przy następnym przebiegu i założy −15% na wszystkie 96 aktywnych ofert kategorii.” Przyciski: „Anuluj”, „Przejmij”.

## Wymagania

Szerokości 1280 i 1440 px, oba motywy, obsługa z klawiatury. Stan nigdy samym kolorem. Komponenty z `src/components/ui`, a przełącznik (`switch`) i `badge` przychodzą z F7.
