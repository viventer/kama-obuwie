# F6. Plan makiety automatu zestawów

18 grudnia 2026. Plan zaakceptowany przez użytkownika. Jeden wariant z rozwijaną listą błędów. Podstawa — [zaakceptowana specyfikacja](spec.md) i [obecna makieta F6](../mockup/zestawy-a.html). Proponowany jeden wariant w osobnym pliku `../mockup/automat-a.html`. Obecna makieta pozostaje bez zmian.

> 19 grudnia: układ i teksty części automatu zastąpione wzorem z zakładki „Rabaty ilościowe” ([uzasadnienie](plan-a.md)). Przykładowe teksty niżej opisują treść, a nie dosłowne brzmienie.

## Cel i ekran

Rano na ekranie „Zestawy obuwia” sprzedawca sprawdza, czy automat zadziałał i które modele nadal wymagają pracy. Może uruchomić pojedyncze sprawdzenie bez włączania harmonogramu. Jeden ekran i dwa dialogi. Użyć wspólnych elementów panelu, obu motywów i zawijania przy małej szerokości.

1. Pod tytułem pasek „Automat” z przełącznikiem „Co noc o 4:00”, informacją „Sezon z kalendarza · Zima” i przyciskiem „Uruchom teraz”. Przy wyłączeniu wyjaśnić, że istniejące zestawy zostają. Podczas pracy pokazać etap i postęp. Wyłączenie dotyczy przyszłych nocy.
2. Ostatni wynik z datą, godziną i źródłem. Przykład z 18 grudnia, godz. 04:00 — „Utworzono 12 zestawów · Usunięto 8 zestawów Allegro · Pominięto 3 modele”. Rozwinięcie pokazuje jeden poprawiony model, jeden z częścią rozmiarów w zestawie i jeden ze zbyt małą liczbą kategorii. Gdy w ostatnim przebiegu są błędy, podać liczbę modeli z błędem.
3. „Do sprawdzenia” z łączną liczbą modeli ze wszystkich otwartych błędów F9. Bez błędów sekcja znika. Po rozwinięciu dostępne wszystkie modele, przyczyna, skutek, dalsza próba lub działanie ręczne i przejście do właściwego miejsca. Przykład — „Śniegowce Luna · 17 grudnia. Usunięto zestaw Allegro. Nowy nie powstał. Minęło 30 dni od wystawienia. Przygotuj propozycję ręcznie.” Ten błąd pozostaje przy udanym wyniku z 18 grudnia. Nie dublować mechanizmu obsługi F9.
4. Osobno „Propozycje ręczne” z dotychczasowym wyborem sezonu, „Sezony kategorii”, „Przygotuj propozycje” i zakładkami „Nowe”, „Starsze bez zestawu”, „Wymagają uwagi”. Pokazać przykład zapisanej poprawki. Wybranie wiosny w tej sekcji nie zmienia zimy w automacie.

## Dialogi i interakcje

- „Włączyć nocne tworzenie zestawów?” — pierwsza noc, zakres 30 dni, pominięcie poprawek i częściowo pokrytych modeli, możliwość usunięcia zestawu Allegro także z innych modeli i brak gwarancji zastąpienia. „Anuluj” i „Włącz automat”. Włączenie nie rozpoczyna publikacji.
- „Uruchom teraz” → „Sprawdzamy oferty i zestawy…” → „Opublikować 6 zestawów dla 5 modeli?” z informacją o 4 usuwanych zestawach Allegro oraz nazwami 2 innych modeli, w których znikną. „Anuluj” zachowuje poprzedni wynik. „Opublikuj 6 zestawów” → postęp → wynik. Dostępne także z wyłączonym harmonogramem. Bez zmian do wykonania pominąć dialog. Nieaktualny podgląd prowadzi do ponownego sprawdzenia.
- Symulować wyjście i powrót podczas pracy, blokadę ponownego uruchomienia, rozwijanie powodów pominięć, dostęp do błędów i przejście do modelu. Po wygaśnięciu propozycji pokazać drogę do ponownego przygotowania z ochroną bieżących poprawek. Link do F9 pokazuje kontekst błędu, bez odtwarzania całej zakładki.

## Stany do przełączenia w makiecie

- Pierwsze otwarcie, wczytywanie, niedostępne ustawienia z „Spróbuj ponownie”, harmonogram włączony i wyłączony.
- Sprawdzanie, oczekiwanie na potwierdzenie, nieaktualny podgląd, publikacja w toku, konflikt z ręczną publikacją.
- Sukces z wcześniejszym otwartym błędem, brak nowych modeli, wszystkie pominięte, częściowy sukces, awaria odczytu Allegro, brak dostępu do wyników F9. Niedostępne dane nie dają wyniku zero.
- Błąd po usunięciu z kolejną próbą, przekroczony wiek, wynik nieznany, który automat sprawdza sam następnej nocy (zmiana z 19 grudnia), naprawienie jednego z dwóch modeli bez ukrywania drugiego.

## Granice i następny krok

Dane przykładowe, bez połączeń z usługami i bez zmian aplikacji. Bez historii przebiegów, nowej strony błędów i przebudowy edytora ręcznego. [Makieta A](../mockup/automat-a.html) zaakceptowana 19 grudnia. Przełącznik stanów przy tytule służy wyłącznie do symulacji. Dalej: [plan implementacji](implementation.md).
