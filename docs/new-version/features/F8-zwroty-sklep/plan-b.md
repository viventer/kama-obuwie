# F8. Wariant B: plan makiety

Makieta: `mockup/klient-b.html`, `mockup/panel-b.html`. Zasady wspólne: [mockup-plan.md](mockup-plan.md), funkcja: [spec.md](spec.md).

## 1. Główna myśl

**Klient wypełnia jedną stronę, a pracownik pracuje na jednej karcie zwrotu.**

- **Klient:** bez kreatora krok po kroku. Wybór zamówienia, produkty, konto i podsumowanie to jedna strona, która się rozwija. Podsumowanie wygląda jak paragon, liczy się na bieżąco i stoi tuż nad przyciskiem.
- **Pracownik:** tabela jest ułożona według tego, co trzeba zrobić. Każdy zwrot ze sklepu otwiera tę samą kartę z boku. Na dole karty jest zawsze jedna następna czynność.

## 2. Przebieg klienta

| Krok | Ekran | Co robi klient |
|---|---|---|
| 1 | Zwroty | klika „Zgłoś zwrot” |
| 2 | Potwierdzenie zamówienia | wpisuje e-mail i, jeśli zna, numer zamówienia |
| 3 | Twój zwrot (Wybór zamówienia, Produkty, Podsumowanie) | zaznacza buty i powód, sprawdza kwotę, potwierdza |
| 4 | Kod nadania | przepisuje kod na paczkę |

| Sytuacja | Kliknięcia | Pola |
|---|---|---|
| Jeden produkt, klient zna numer | 4: Zgłoś zwrot, Pokaż zamówienie, powód, Potwierdzam zwrot | 2 |
| Jeden z kilku produktów, link z e-maila, kilka zamówień | 7: Zgłoś zwrot, Wyślij link, link w wiadomości, zamówienie, produkt, powód, Potwierdzam zwrot | 1 |
| Pobranie, 2 takie same pary, klient zna numer | 5: jak w pierwszym wierszu i liczba par | 3 (numer konta; właściciel jest wpisany z zamówienia) |

**Jeden formularz zamiast wyboru metody.** E-mail jest potrzebny zawsze, a numer zamówienia jest nieobowiązkowy. Puste pole: wysyłamy link. Wypełnione: od razu pokazujemy zamówienie. Przycisk zmienia napis, więc wiadomo, co się stanie. Gdy numer i e-mail do siebie nie pasują, jeden przycisk wysyła link na wpisany adres.

## 3. Przebieg pracownika

| Zadanie | Kliknięcia | Pola |
|---|---|---|
| Zwrot wpłaty P24 | 2: „Zwróć wpłatę” w wierszu, „Zwróć 129,99 zł” na karcie | 0 |
| Zwrot za pobraniem | 3: „Zwróć wpłatę”, „Dalej: dane do przelewu”, „Wpłata została zwrócona”. Do tego przelew w banku i kopiowanie danych | 0 |
| Uszkodzone buty | +1: „Uszkodzone” przy parze | 0 |
| Inna kwota | +1 | 2: kwota i powód |
| Paczka jest, ale status jeszcze o tym nie wie | +1: „Mam już tę paczkę” | 0 |
| Przyjęcie zgłoszenia po terminie | 2 | 0 |
| Odrzucenie zgłoszenia po terminie | 3 | 0, powód jest podpowiedziany i można go zmienić |
| Odrzucenie opłaconego zamówienia | 3: menu, Odrzuć, „Odrzuć i zwróć 249,99 zł” | 0 |

Nie ma dodatkowego okna „Czy na pewno?”. Przycisk sam zawiera kwotę, a kwotę i produkty widać tuż nad nim. Okno potwierdzenia klika się odruchowo, więc nie chroni przed pomyłką. Chroni za to odblokowanie kwoty osobnym przyciskiem i wymagany powód jej zmiany.

## 4. Ekrany

### Klient

- **Zwroty:** obecna strona z nowym przyciskiem i poprawionymi terminami (30 dni na zgłoszenie, potem 14 dni na nadanie).
- **Potwierdzenie zamówienia:** jeden formularz. Błędy stoją przy polach. Wygasły link i przekroczony limit prób to komunikaty nad tym samym formularzem, więc zawsze jest co dalej zrobić.
- **Wybór zamówienia:** lista zamówień z terminem zwrotu. Zamówień, których nie można zwrócić, nie ukrywamy: są na końcu z powodem. Jedno zamówienie otwiera się od razu.
- **Produkty:** po zaznaczeniu produktu rozwija się pod nim liczba par (tylko gdy kupiono więcej) i powód. Jedyny produkt jest zaznaczony z góry. Przy wcześniej zgłoszonym produkcie jest „Pokaż kod”.
- **Podsumowanie:** paragon z produktami, dostawą, kwotą oraz informacją, dokąd i kiedy wrócą pieniądze. Na komputerze stoi po prawej i nie znika przy przewijaniu.
- **Kod nadania:** kod, data i trzy czynności. Przy braku kodu jasny zakaz wysyłania paczki.
- **E-maile:** wygląd obecnych wiadomości sklepu.

Przycisk „Potwierdzam zwrot” nigdy nie jest szary bez wyjaśnienia. Po kliknięciu strona pokazuje, czego brakuje, i przewija do pierwszego błędu.

### Panel

- **Zwroty:** jedna tabela z trzema grupami: „Do zrobienia”, „Czekamy”, „Zakończone”. Nad nią wyszukiwarka, filtr źródła, filtr statusu i „Odśwież statusy”. Wyszukiwarka zna też kod nadania i numer paczki, bo pracownik zaczyna od paczki w ręku. Enter przy jednym wyniku otwiera kartę.
- **Karta zwrotu:** panel z boku, taki sam dla każdego statusu. Lista pozostaje na miejscu, a po zakończeniu karta podaje następny zwrot do zrobienia.
- **Zatwierdzenie:** każda para to osobny wiersz, także gdy klient kupił dwie takie same. Przy każdej wybiera się „Na stan” albo „Uszkodzone”. Dzięki temu z dwóch par jedna może wrócić do sprzedaży, a druga nie.
- **Po zleceniu zwrotu:** lista czterech spraw (wpłata, stan magazynowy, dokument, e-mail). Każda ma swój wynik i, jeśli trzeba, własne „Ponów”. Częściowa porażka nie wymaga osobnego ekranu.
- **Brak odpowiedzi P24:** karta nie pozwala ponowić zwrotu w ciemno. Najpierw sprawdza P24, a potem pyta pracownika, co tam zobaczył.
- **Wpłata w zamówieniu:** ta sama karta z tym samym formularzem, otwierana z menu zamówienia. Odrzucenie opłaconego zamówienia zawsze obejmuje zwrot całej pozostałej wpłaty.
- **Zwroty z Allegro:** te same działania co dziś (zwrot wpłaty, okno z przelewem przy pobraniu, dokument).

## 5. Odrzucone podejścia

| Podejście | Dlaczego nie |
|---|---|
| Klient: kreator z osobnymi krokami | 3 dodatkowe przyciski „Dalej”, a większość zwrotów to jeden produkt |
| Klient: lista produktów ze wszystkich zamówień naraz | Jeden kod dotyczy jednego zamówienia. Po zaznaczeniu butów z dwóch zamówień trzeba by tłumaczyć, skąd dwa kody |
| Klient: wybór „mam link / mam numer” na początku | Decyzja, której klient nie powinien podejmować. Pole e-mail i tak jest w obu drogach |
| Klient: pasek z kwotą przyklejony na dole telefonu | Zasłania pola przy otwartej klawiaturze, a strona jest krótka |
| Klient: domyślnie wszystkie sztuki albo jedna | Każda wartość domyślna bywa błędna. Przy 2 parach klient wybiera liczbę sam |
| Panel: osobna strona zwrotu, jak dziś przy Allegro | Po każdym zwrocie trzeba wracać do tabeli i szukać następnego |
| Panel: rozwijany wiersz | Formularz w tabeli rozpycha listę i ginie przy przewijaniu |
| Panel: zakładki „Do zrobienia”, „W drodze” | Ukrywają zwroty. Pracownik szuka paczki i nie wie, w której zakładce jest |
| Panel: wybór „odrzuć bez zwrotu wpłaty” | Łatwo zostawić klienta bez pieniędzy |

## 6. Sprawdzenie planu przed budową

Co poprawiłem po przejściu przez stany z mockup-plan.md §4:

1. **Wygasły link.** Po wygaśnięciu system nie zna już adresu, więc sam przycisk „Wyślij nowy link” nie zadziała. Zostaje pole e-mail.
2. **Powód zwrotu.** Ustawa pozwala odstąpić od umowy bez podania przyczyny. Powód jest wymagany, ale jedną z odpowiedzi jest „Nie podaję”.
3. **Dwie takie same pary.** Pierwotnie pracownik wpisywał liczbę sztuk. Nie dało się wtedy oznaczyć jednej pary jako uszkodzonej. Stąd osobny wiersz na parę.
4. **Paczka w ręku przed odświeżeniem statusu.** Statusy zmieniają się 3 razy dziennie. Bez „Mam już tę paczkę” pracownik czekałby kilka godzin. Ten sam przycisk obsługuje paczkę nadaną innym przewoźnikiem.
5. **„Zakończony” mimo braku stanu.** Wpłata wyszła, więc status to „Zakończony”, ale zwrot zostaje w grupie „Do zrobienia”, dopóki stan nie wróci.
6. **Pobranie na małym laptopie.** W pierwszej wersji dane konta były pod listą par i chowały się pod przyciskiem „Wpłata została zwrócona”. Teraz przelew to osobny krok karty.
7. **Odrzucenie, bo butów nie ma.** Obecny e-mail o anulowaniu podaje właśnie brak w magazynie. Automatyczny powrót na stan wystawiłby wtedy do sprzedaży buty, których nie ma. Dlatego przy odrzucaniu można to odznaczyć.
8. **Zwrot całej wpłaty za niewysłane zamówienie.** Samo oddanie pieniędzy zostawiłoby zamówienie do wysłania. Karta mówi, że zamówienie zostanie też odrzucone, tak jak dziś przy Allegro.

## 7. Nowe komponenty i odstępstwa

- **Badge** (znany brak, opisany w mockups.md).
- **Alert**: ramka z komunikatem. Standardowy komponent shadcn, dziś nie ma go w `components/ui`.
- **Lista spraw** z wynikiem i przyciskiem „Ponów”: mały własny komponent.
- **Nagłówek grupy w tabeli:** zwykły wiersz tabeli, bez nowego komponentu.
- **Sheet** szerszy niż domyślny (36rem zamiast 24rem).
- Z tabeli zwrotów znika kolumna z polami wyboru i tekst „wybrano 0 z n”: dziś nic nie robią.
- Statusy z Allegro mają w tabeli te same nazwy co statusy sklepu (np. „Doręczony” to „Dostarczony”). Inaczej filtr miałby po dwie nazwy na to samo.

## 8. Znane słabości

- Przy zamówieniu z wieloma produktami podsumowanie na telefonie jest dopiero po przewinięciu.
- Nieobowiązkowy numer zamówienia może skłaniać część osób do szukania go, choć nie muszą.
- Karta zasłania prawą część tabeli. Porównanie dwóch zwrotów obok siebie nie jest możliwe.
- Brak okna „Czy na pewno?” to świadome odejście od obecnego formularza Allegro.
- Przy 5 i więcej takich samych parach lista par robi się długa. W sklepie to rzadkość.
- Grupa „Do zrobienia” dla Allegro wymaga sprawdzenia w naszej bazie, czy wpłatę już zwrócono. Samo „Dostarczony” z Allegro nie wystarczy, bo przy pobraniu Allegro nie wie o przelewie.

## 9. Luki w spec.md znalezione przy projektowaniu

1. Brak statusu na odmowę po obejrzeniu paczki (pusta paczka, inne lub zniszczone buty). „Odrzucony” dotyczy tylko zgłoszeń po terminie.
2. Brak statusu po odmowie P24. W makiecie zwrot zostaje „Dostarczony”, a na karcie jest powód odmowy.
3. „Zakończony” znaczy tylko „wpłata zwrócona”, więc nie widać, że stan magazynowy nie wrócił.
4. §7 nie ma zapytania do P24 o status zwrotu, a bez niego „Wymaga sprawdzenia” rozstrzyga się tylko ręcznie.
5. Nie wiadomo, kiedy wraca stan: po zleceniu zwrotu czy po potwierdzeniu z P24. Makieta zakłada potwierdzenie.
6. Wymagany powód zwrotu a ustawowe prawo do odstąpienia bez podania przyczyny.
7. Jednorazowy link może zużyć program pocztowy, który sam sprawdza adresy. Link powinien być zużywany dopiero po otwarciu strony w przeglądarce. Nie określono też, jak długo klient pozostaje potem zalogowany do zamówień.
8. `/info/returns` i regulamin mówią o 30 dniach na **nadanie** paczki, a nowa zasada to 30 dni na zgłoszenie i 14 dni na nadanie.
9. Maili jest co najmniej pięć, a nie dwa: dochodzi „czeka na decyzję” i późniejszy kod po awarii InPost.
10. Obecny e-mail o anulowaniu zawsze podaje brak towaru w magazynie, także gdy zrezygnował klient.
11. Zamówienia w etapie „Wysłane” nie mają dziś akcji „Zwróć wpłatę”. Trzeba ją dodać.
12. Klient nie może poprawić ani anulować zgłoszenia, a pomyłka blokuje produkt do wygaśnięcia kodu.

Czas blokady po zbyt wielu próbach (15 minut), format kodu (10 cyfr) i powody zwrotu to założenia makiety.
