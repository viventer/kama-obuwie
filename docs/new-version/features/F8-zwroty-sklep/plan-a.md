# F8. Plan wariantu A: „jedna strona, jedna karta”

Status: **panel zaakceptowany 2026-12-11**, strona klienta zastąpiona wariantem D. Wspólne zasady: [mockup-plan.md](mockup-plan.md), [spec.md](spec.md).
Podgląd: [klient](http://localhost:4200/t3~inpost-returns-plan/features/F8-zwroty-sklep/mockup/klient-a.html), [panel](http://localhost:4200/t3~inpost-returns-plan/features/F8-zwroty-sklep/mockup/panel-a.html)

## 1. Główna myśl

- **Klient** wypełnia jedną stronę, bez „Dalej” i „Wstecz”. Zaznacza buty, a podsumowanie z kwotą od razu się zmienia. Typowe zamówienie w sklepie to 1–2 pary, więc kreator dzieliłby na ekrany trzy stuknięcia.
- **Pracownik** pracuje na liście „Do zrobienia”. Klika zwrot i z boku otwiera się jego karta. Ta sama karta służy do zwrotu wpłaty, wstrzymania, odrzucenia, nowego kodu i sprawdzania błędów.
- **Para butów to jeden wiersz.** Dwie takie same pary to dwa wiersze. Pracownik zaznacza to, co ma w ręku, i nie wpisuje ilości.
- **Kwota jest na przycisku**: „Zatwierdź i zwróć 179,99 zł”. Dzięki temu osobne pytanie „Czy na pewno?” jest zbędne.

## 2. Przebieg klienta

| # | Krok | Kliknięcia | Pola |
|---|---|---|---|
| 1 | Zwroty: „Zgłoś zwrot” | 1 | |
| 2 | E-mail, „Wyślij mi link” | 1 | 1 |
| 3 | Link w wiadomości | 1 | |
| 4 | Wybór zamówienia (pomijany, gdy do zwrotu jest tylko jedno) | 1 | |
| 5 | Strona zwrotu: buty, powód, „Potwierdzam zwrot” | 3 | |
| 6 | Kod nadania | | |

| Droga | Kliknięcia | Wpisane pola |
|---|---|---|
| Link, dwa zamówienia, jedna para | 7 | 1 |
| Link, jedno zamówienie z jedną parą (sama się zaznacza) | 5 | 1 |
| Numer i e-mail, zamówienie z jedną parą | 5 | 2 |
| Numer i e-mail, jedna z dwóch par | 6 | 2 |
| Pobranie, dwie takie same pary, numer i e-mail | 7 | 3 (numer konta; właściciel jest podpowiedziany) |

**Miejsca, w których można się pomylić**

| Pomyłka | Co robi makieta |
|---|---|
| Klient nie ma dostępu do poczty albo link nie przychodzi | Numer zamówienia można podać w tym samym miejscu, e-mail zostaje wpisany |
| Dwie takie same pary: ile wraca? | Pytanie „Ile par zwracasz?” bez domyślnej odpowiedzi |
| Przycisk nie działa i nie wiadomo dlaczego | Przycisk jest zawsze aktywny. Po kliknięciu pokazuje, czego brakuje, i tam przewija |
| Błąd w numerze konta | Liczba wpisanych cyfr na bieżąco, po 26 cyfrach suma kontrolna |
| InPost nie wydał kodu | „Zgłoszenie przyjęte. Nie wysyłaj go drugi raz” |
| Klient zgubił kod | Wchodzi tą samą drogą, a kod jest na liście zamówień |
| Buty z Allegro | Informacja na stronie Zwroty i przy nieznalezionym zamówieniu |
| Wada butów | Przy powodzie „Uszkodzone lub wadliwe” link do reklamacji |

## 3. Przebieg pracownika

| Zadanie | Kliknięcia | Pola |
|---|---|---|
| Zwrot P24 z listy | 2 (wiersz, „Zatwierdź i zwróć…”) | 0 |
| Zwrot P24 z paczką w ręku | 1 i Enter (kod lub numer w wyszukiwarce) | 1 |
| Uszkodzone buty | +1 („Wraca na stan”) | 0 |
| Część nie przyszła | +1 (odznaczenie pary) | 0 |
| Inna kwota | +1 („Zmień kwotę”) | 2 (kwota, powód dla klienta) |
| Pobranie | 2 w panelu, do 4 kopiowań, przelew w banku | 0 |
| Wstrzymanie zwrotu | 3 | 1 (co trzeba wyjaśnić) |
| Odrzucenie po sprawdzeniu paczki | 5 (wiersz, „Odrzuć zwrot”, lista, powód, przycisk) | 0 (wiadomość podpowiedziana, do zmiany) |
| Nowy kod | 2 | 0 |

## 4. Ekrany klienta

- **Zwroty.** Przycisk nad instrukcją, żeby na telefonie był widoczny bez przewijania. Niżej trzy kroki, pytania i adres.
- **Potwierdzenie zamówienia.** Jeden formularz. Domyślnie samo pole e-mail. „Mam numer zamówienia” dokłada drugie pole i zmienia przycisk na „Pokaż zamówienie”. Wygasły link to ten sam formularz z komunikatem i przyciskiem „Wyślij nowy link”.
- **Wybór zamówienia.** Karta zamówienia pokazuje buty i termin, bo klient pamięta buty, a nie numer. Zamówienia bez możliwości zwrotu są pod spodem z powodem. Gdy zwrócić można tylko jedno, klient od razu widzi stronę zwrotu.
- **Produkty i Podsumowanie.** To jedna strona w dwóch momentach. Na telefonie jedna kolumna, na komputerze podsumowanie stoi z prawej. Po wybraniu powodu karta butów zwija się do jednej linii, więc podsumowanie samo podjeżdża w górę.
- **Powody** są dla butów: za małe, za duże, nie podobają mi się, inne niż na zdjęciu, uszkodzone lub wadliwe, inny powód, nie chcę podawać.
- **Kod nadania.** Duży kod, kopiowanie, data ważności i rysunek paczki. Kod wyłącznie tutaj, w mailu i na liście zamówień.
- **E-maile.** Pięć wiadomości w układzie obecnych maili. Kod jest na samej górze.

## 5. Ekrany pracownika

- **Zwroty.** Zakładki „Do zrobienia”, „W drodze”, „Zakończone”, „Wszystkie” z liczbami. Obok filtr źródła i statusu. Wyszukiwanie zawsze przeszukuje wszystkie zakładki, żeby paczka w ręku nie „znikała” przez filtr. Enter przy jednym wyniku otwiera kartę.
- Najstarsze zadania są na górze, bo na zwrot wpłaty jest 14 dni.
- Kolumny: Zwrot, Klient, Produkty, Wpłata, Status, akcja. Każdy wiersz ma najwyżej jeden przycisk z tekstem. Allegro zachowuje „Zatwierdź i zwróć wpłatę” i „Pobierz dokument”.
- Statusy Allegro mają te same nazwy co w sklepie. Szczegół z Allegro, np. „prowizja zwrócona”, jest pod spodem.
- **Karta zwrotu** (Sheet z prawej): klient, przebieg paczki, buty, kwota i jeden główny przycisk na dole. Lista zostaje widoczna.
- **Wynik** to zawsze ta sama lista czterech kroków: wpłata, stan magazynowy, dokument, e-mail. Przy częściowej porażce „Ponów” jest tylko przy brakującym kroku. Taki zwrot ma status „Zakończony”, ale zostaje w „Do zrobienia” z dopiskiem „stan nie wrócił”, żeby nikt go nie przeoczył.
- **Pobranie.** Dane do przelewu stoją tuż nad przyciskiem „Wpłata została zwrócona” i są zawsze widoczne, bez przewijania. Każde pole ma „Kopiuj”.
- **Paczka jeszcze nie dotarła.** Statusy odświeżają się trzy razy dziennie, więc pracownik może mieć paczkę wcześniej niż status. Przycisk odblokowuje zaznaczenie „Mam tę paczkę u siebie”.
- **Brak odpowiedzi P24.** Nie ma „Spróbuj ponownie”. Jest „Sprawdź w Przelewy24”, a gdy to nie pomoże, ręczne oznaczenie wyniku.
- **Brak kodu InPost.** „Utwórz kod”. Drugi kod niczego nie psuje: płacimy tylko za nadane paczki, a nieużyty wygaśnie.
- **Wstrzymanie i odrzucenie.** Dwa mniejsze przyciski pod głównym, widoczne dopiero, gdy paczka jest u nas. Powód trafia do klienta w mailu. Przy uszkodzonych butach karta proponuje też obniżenie kwoty. Wstrzymany zwrot zostaje w „Do zrobienia”.
- **Nowy kod.** Przy wygasłym kodzie to główny przycisk, przy nieużytym mały link.
- **Odmowa P24.** Buty są już na stanie. Ponawia się tylko wpłata, a zwrot czeka w „Wymaga sprawdzenia”.

## 6. Odrzucone podejścia

| Podejście | Powód |
|---|---|
| Kreator krok po kroku | Przy 1–2 parach dokłada 3–4 kliknięcia i chowa wcześniejsze odpowiedzi |
| Dwie zakładki: „link” i „numer” | Równorzędny wybór przed pierwszym polem, e-mail wpisywany dwa razy |
| Wybór butów ze wszystkich zamówień naraz | Jeden kod to jedno zamówienie, więc trzeba by blokować część listy |
| Pole „ilość” albo plus i minus | Domyślna jedynka jest łatwa do przeoczenia |
| Osobna strona zwrotu w panelu | Gubi miejsce na liście przy kilku paczkach pod rząd |
| Okno dialogowe na środku | Za małe na buty, stan i kwotę, zasłania listę |
| Dodatkowe „Czy na pewno?” | Przy powtarzanej pracy klika się je odruchowo. Kwota na przycisku mówi więcej |
| Zaznaczanie wierszy i akcje zbiorcze | Dziś nic nie robią, a każdą paczkę i tak trzeba obejrzeć |

## 7. Uwagi do planu po sprawdzeniu

Zmiany wprowadzone przed budową:

1. Powód był zwykłym polem wymaganym. Klient nie musi podawać przyczyny odstąpienia (art. 27), więc doszło „Nie chcę podawać”.
2. Wyszukiwanie działało w obrębie zakładki. Paczka ze statusem „Nadany” nie byłaby widoczna w „Do zrobienia”.
3. Stan miał jeden przełącznik na produkt. Przy dwóch parach, z których jedna jest uszkodzona, to za mało. Stąd wiersz na parę.
4. Wygasły link miał ponawiać bez pytania o e-mail. Po 30 minutach danych już nie ma, więc e-mail jest podpowiadany tylko w tej samej przeglądarce.
5. Dane do przelewu były w treści karty i przy 768 px wysokości znikały pod przyciskiem. Przeszły do stopki.
6. Blokada zatwierdzenia przed statusem „Dostarczony” zatrzymywałaby pracę między odświeżeniami. Stąd „Mam tę paczkę u siebie”.

## 8. Nowe komponenty i odstępstwa

- Nowych komponentów spoza `components/ui` **nie ma**. Użyte: Button, Card, Input, Textarea, Checkbox, RadioGroup, ToggleGroup, Select, Sheet, Dialog, Tabs, Table, Tooltip, Skeleton, DropdownMenu.
- Status to istniejący w panelu wzór (`span` z tłem), a nie Badge.
- Ramka komunikatu (informacja, ostrzeżenie, błąd) i lista kroków wyniku to zwykły układ, ale powtarza się w wielu miejscach. Warto zrobić z nich wspólne komponenty.
- Sheet jest szerszy niż domyślny: 36rem zamiast 24rem.
- Z tabeli zwrotów znikają kolumna zaznaczania i licznik „wybrano 0 z N”, bo nic nie robią.

## 9. Znane słabości

- Przy zamówieniu z wieloma produktami strona klienta jest długa, a podsumowanie na telefonie daleko.
- Zwijanie karty po wyborze powodu przesuwa treść. Kogoś może to zaskoczyć.
- Karta zasłania ok. 40% listy przy 1366 px.
- Brak drugiego potwierdzenia opiera się na tym, że pracownik czyta kwotę na przycisku.
- Wiersz na parę jest niewygodny przy wielu sztukach tego samego produktu.
- Makieta pokazuje P24 jako potwierdzone po kilku sekundach. W praktyce czas nie jest znany.

## 10. Dane dodane do makiety

Zamówienia z mockup-plan.md §5 są bez zmian. Do pokazania pozostałych statusów na liście doszły zmyślone zamówienia `M2KHT53`, `D8WQA71`, `T5GBN36`, `C9RLY20`, `F6XPU88`, `J4SNE17`, `A9HUF35`, `P3ZKD71` i `G7TVA28`. W panelu zwroty są starsze o kilka dni niż w pliku klienta, bo paczki muszą już dotrzeć.

## 11. Luki i sprzeczności w spec.md

Makieta przyjmuje jedno z rozwiązań, ale decyzja należy do użytkownika.

| Temat | Problem | Co pokazuje makieta |
|---|---|---|
| Jednorazowy link | Niektóre skrzynki same otwierają linki w wiadomościach i mogą go zużyć przed klientem | Link od razu otwiera zamówienia. Przy wdrożeniu zużywać go dopiero po wejściu przeglądarki, nie przy samym pobraniu adresu |
| „Wyślij nowy link” | Po 30 minutach Redis kasuje dane, więc nie wiadomo, na jaki adres wysłać | Pole e-mail, podpowiedziane tylko w tej samej przeglądarce |
| Powód zwrotu | Prawo nie wymaga podania przyczyny odstąpienia | „Nie chcę podawać” |
| Mail przy awarii InPost | Potwierdzenie zgłoszenia jest obowiązkowe, a spec zna tylko mail z kodem | Ekran mówi, że kod przyjdzie. Brakuje osobnego maila „Zgłoszenie przyjęte, kod wkrótce” |
| „Wymaga sprawdzenia” | Spec nie mówi, jak z tego statusu wyjść | Sprawdzenie w P24 albo ręczne oznaczenie wyniku. Dla InPost: „Utwórz kod” |
| Częściowa porażka | „Zakończony” ukryłby brakujący krok | Zwrot zostaje w „Do zrobienia” |
| Zmieniona kwota | Dokument zwrotu ma kwoty przy produktach, a zmieniamy jedną sumę | Nie pokazano. Propozycja: osobny wiersz „Korekta” |
| 30 dni | Obecna strona mówi o nadaniu paczki, spec o zgłoszeniu | Zgłoszenie |
