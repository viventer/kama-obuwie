# F1. Nowy proces wystawiania

Status: do akceptacji. Przepływ i makieta są zaakceptowane. Do „gotowej do implementacji” brakuje odpowiedzi na pytania z §6 i przeglądu obecnej logiki wystawiania (§7).
Makieta: [wariant D](mockup/wystawianie-d.html), połączenie wariantów A, B i C z poprawkami użytkownika ([co skąd](plan-d.md)). Warianty A, B i C są odrzucone i zostają tylko do porównania.

Oznaczenia: §1–§5 są ustalone z użytkownikiem, poza szkicem technicznym w §3. Ten szkic i §7–§13 to propozycje do akceptacji. Gdy spec i makieta D różnią się, pytaj użytkownika.

| § | Treść | § | Treść |
|---|---|---|---|
| 1 | Cel i zakres | 8 | Stany |
| 2 | Przepływ | 9 | Dane |
| 3 | Nowy kolor i istniejący model | 10 | Wywołania zewnętrzne |
| 4 | Rozmiar ze stanem 0 | 11 | AI |
| 5 | Decyzje | 12 | Kryteria akceptacji |
| 6 | Otwarte pytania | 13 | Zarys implementacji |
| 7 | Obecny kod: luki i pola | | |

## 1. Cel i zakres

Dziś model przechodzi przez sześć osobnych ekranów z listami (`create-products/*`), a dane wpisuje się przed zdjęciami. Nowy przepływ zaczyna się od zdjęć całej sesji, a potem prowadzi model przez jedną kartę z etapami. Zmienia się przepływ użytkownika. Logika tworzenia ofert i kontrakty API zostają.

User stories są w [plan.md §5, F1](../../plan.md).

Zakres:

- Tylko obuwie. Akcesoria poza tą wersją.
- Każdy model zaczyna się od zdjęć.
- Edycja modeli już wystawionych poza zakresem, z dwoma wyjątkami:
  - dołączenie nowego koloru (§3),
  - utworzenie oferty dla rozmiaru, który przy wystawieniu miał stan 0 (§4). Obejmuje to konieczne poprawki obecnych ekranów edycji.

## 2. Przepływ

### Część A: zdjęcia i modele (osoba od zdjęć)

1. **Start.** Ekran „Wystawianie”: lista wersji roboczych i obszar, na który można przeciągnąć zdjęcia. Przycisk wyboru plików działa równolegle.
2. **Import.** Użytkownik wrzuca naraz surowe zdjęcia z całej sesji. Usuwanie tła startuje od razu po wgraniu każdego zdjęcia, niezależnie od dalszych kroków.
   Import zapisuje się sam (zdjęcia, grupy, wpisane dane), więc można go przerwać i dokończyć później. Niedokończony import jest widoczny na ekranie „Wystawianie”.
3. **Sprawdzenie grup.** System dzieli zdjęcia po czasie wykonania. Użytkownik scala, dzieli i przenosi zdjęcia, aż jedna grupa odpowiada jednemu kolorowi. Pracuje na surowych zdjęciach. Każde surowe zdjęcie jest powiązane ze swoją wersją po obróbce.
4. **Łączenie w modele.** Użytkownik łączy grupy w modele i podaje:
   - dla modelu, wspólnie dla wszystkich kolorów: markę i kod producenta. Jeśli taki model już istnieje, system proponuje dołączenie do niego (§3),
   - dla każdej grupy: wariant kolorystyczny z wartości Allegro, w kolejności: kolor, odcień, kolor dodatkowy.
   Model łączy się przez przeciągnięcie karty koloru na kartę innego koloru. Gdy system rozbił jeden kolor na dwie grupy, użytkownik zaznacza obie i klika „To ten sam kolor”.
   Kroki 2–4 odbywają się w jednym wspólnym oknie dla wszystkich modeli z importu.
5. **Zatwierdzenie.** Osoba od zdjęć kończy pracę, a modele rozdzielają się na osobne karty. Powstają wersje robocze. Zatwierdzić można też tylko modele z kompletem danych, reszta zostaje w imporcie. Od tej chwili w karcie modelu widać zdjęcia po obróbce. Zdjęcia jeszcze nieobrobione są oznaczone.

### Część B: uzupełnianie modelu (osoba wystawiająca)

6. **Wybór z listy.** Przy każdej wersji roboczej widać stan etapów i kto nad nią pracuje. Można otworzyć kilka modeli w kartach.
7. **Karta modelu.** Widoczny jest jeden etap naraz. Między etapami przechodzi się swobodnie, zmiany zapisują się same.

| # | Etap | Co robi użytkownik | Poziom |
|---|---|---|---|
| 1 | Zdjęcia | sprawdza wycięcia, podmienia złe, dodaje i usuwa zdjęcia, przenosi je między kolorami, ustala kolejność i miniaturę, opcjonalnie dodaje zdjęcia AI | kolor |
| 2 | Dane podstawowe | cena zakupu, cena sugerowana, tabela rozmiarów, dostępność rozmiarów | model, dostępność można rozdzielić na kolory |
| 3 | Parametry | kategoria i parametry Allegro z pomocą AI. Kolor i kod producenta są już znane, nie podaje się ich ponownie | model |
| 4 | Tytuł | wybiera lub poprawia propozycję AI, kopiuje tytuł do innych kolorów, w razie potrzeby zmienia go osobno | kolor |
| 5 | Opis | układa sekcje, generuje i akceptuje teksty, wybiera zdjęcia albo importuje opis z innego modelu (niżej) | model |
| 6 | Wystawienie | ceny, dostawa, zwroty, reklamacje, gwarancja, podsumowanie i publikacja | model |

8. **„Gotowe”.** Etapy 1–5 kończy się przyciskiem „Gotowe”, dostępnym dopiero po wypełnieniu wymaganych pól. Późniejsza zmiana nie cofa „Gotowe”, dopóki wymagane pola są wypełnione. Wyjątki: zmiana parametru po napisaniu opisu cofa „Gotowe” w Opisie (niżej), a dołączenie koloru w Zdjęciach i Tytule oraz w Danych podstawowych (§3).

**Dostępność.** Domyślnie jedna tabela rozmiarów wspólna dla wszystkich kolorów. Opcja „Rozdziel na kolory” pozwala wpisać osobne stany. Każdy rozmiar z tabeli wymaga wpisanej liczby, także 0:
- 0 trzeba wpisać świadomie. Puste pole to brak danych i blokuje „Gotowe”.
- Dla rozmiaru ze stanem 0 nie powstaje ani oferta, ani szkic na Allegro. Formularz od razu to pokazuje.
- Jeśli cały model ma same zera, „Gotowe” jest możliwe, ale publikacja nie.

**Parametry** są zawsze wspólne dla modelu, a kolory różnią się tylko kolorem. Inaczej Allegro nie połączy ofert w zestaw wielowariantowy. Gdy jeden kolor buta dziecięcego jest dla dziewczynki, a drugi dla chłopca, zaznacza się obie wartości.

**Tytuły.** Akcja „Kopiuj do pozostałych kolorów” przenosi tytuł i podmienia w nim nazwę koloru. Każdy tytuł można potem zmienić niezależnie, np. gdy jeden kolor buta dziecięcego jest dziewczęcy, a drugi chłopięcy.

**Zdjęcia po imporcie.** Zatwierdzenie importu nie zamyka zdjęć. Przy każdym kolorze można dodać nowe (przycisk albo upuszczenie plików na kolor, tło usuwa się od razu), usunąć wybrane i przenieść do innego koloru tego modelu (przeciągnięcie albo okno zdjęcia). Usunięcie i przeniesienie da się cofnąć. Między modelami zdjęcie usuwa się w jednym i wgrywa w drugim. Gdy opis używa numerów, które się przesunęły, pojawia się przypomnienie.

**Zdjęcia AI.** Po ostatnim zdjęciu koloru jest puste miejsce z wyborem „Miniaturka” albo „Zdjęcie w użyciu”. To jedyne dwa rodzaje. Po akceptacji miniaturka trafia na pierwsze miejsce, a zdjęcie w użyciu na koniec. Kolejność można zmienić.

**Tabela rozmiarów.** Wybór z wyszukiwaniem. „Dodaj nową tabelę” otwiera okno z tymi samymi polami co dziś (nazwa, charakterystyka, rozmiary z długością wkładki). Po „Dodaj tabelę” nowa tabela jest na liście i od razu wybrana.

**Pytania AI w Parametrach.** AI może zadać dowolną liczbę pytań o to, czego nie widać na zdjęciach. Odpowiedzi są nad propozycjami.

**Opis.** Lista sekcji, które można dodawać, usuwać i przestawiać:

| Sekcja | Treść |
|---|---|
| Tytuł oferty | wstawia się sam, dla każdego koloru jego własny |
| Zwykła sekcja | zdjęcia i teksty w wybranym układzie. Tekst wpisuje użytkownik albo generuje AI. Dowolna liczba |
| Rozmiarówka | stałe zdjęcie i instrukcja z całą tabelą rozmiarów. Obowiązkowa, bez edycji, można ją przestawić |

Polecenie dla AI wybiera się przy generowaniu tekstu, nie przy dodawaniu sekcji:

| Polecenie | Co powstaje |
|---|---|
| Opis sprzedażowy | nagłówek i krótki tekst sprzedażowy |
| Specyfikacja | lista danych z Parametrów |
| Zalety produktu | lista zalet |
| Własne polecenie | tekst według wpisanego polecenia |

- Gotowe polecenia są zapisane w kodzie. Nie ma ekranu do ich edycji ani edytora schematów opisu.
- Nowy opis ma układ: tytuł, trzy zwykłe sekcje z poleceniami Opis sprzedażowy, Specyfikacja i Zalety produktu, rozmiarówka. „Wygeneruj teksty” uzupełnia wszystkie trzy. Polecenie można w każdej zmienić.
- W sekcji z poleceniem Specyfikacja rozmiar, długość wkładki i kolor są wpisane od razu jako zmienne.
- Nową sekcję można wstawić w dowolnym miejscu: przed pierwszą, między dwiema i na końcu.
- Zdjęcie i pole tekstowe zajmują po połowie karty i mają ten sam rozmiar. Dłuższy tekst przewija się w polu.
- Układ sekcji: zdjęcie i tekst, tekst i zdjęcie, dwa zdjęcia, dwa teksty, jedno zdjęcie, jeden tekst. Dwa teksty to nowość, reszta jest w obecnym edytorze.
- Zdjęcia wybiera użytkownik, miejsca są na początku puste. Wybiera się numer, a każdy kolor wstawia swoje zdjęcie o tym numerze. Widać podgląd dla każdego koloru.
- Numer musi mieć każdy kolor. Brak zdjęcia to błąd: nie da się kliknąć „Gotowe” ani wystawić modelu. W wyborze zdjęcia takie numery są nieaktywne. Błąd może się pojawić po imporcie opisu, usunięciu zdjęcia albo dołączeniu koloru. Naprawia go inny numer albo dodanie zdjęcia.
- Nowy kolor wystawionego modelu ma opis zablokowany, więc ten błąd pokazuje się w etapie Zdjęcia i trzeba dodać zdjęcie.
- Opis pamięta parametry, na podstawie których powstał. Gdy któryś się zmieni, Opis traci „Gotowe” i pokazuje, co się zmieniło (stara i nowa wartość). Teksty zostają bez zmian. Użytkownik poprawia je ręcznie albo uzupełnia specyfikację ponownie, a potem klika „Gotowe”. Powrót do starej wartości usuwa ostrzeżenie.
- Akceptacji wymagają tylko nowe teksty wygenerowane przez AI. Wpisane ręcznie i zaimportowane są gotowe od razu.
- Import z innego modelu przenosi teksty, układ i numery zdjęć. Tytuł, specyfikacja i rozmiarówka są z bieżącego modelu: gotowa specyfikacja zostaje, niegotową trzeba uzupełnić.

### Część C: publikacja

9. **Ceny.** Jedna cena na cały model, osobno dla każdego kanału sprzedaży. Cena sugerowana wpisuje się sama tylko do ceny POS i można ją zmienić. Ceny Allegro i sklepu wpisuje się ręcznie. Formularz nie pozwala różnicować ceny według koloru ani rozmiaru. Robi się to po wystawieniu, w edycji oferty.
10. **Podsumowanie.** Podgląd, braki z odnośnikami do etapów i liczba ofert, które powstaną (bez rozmiarów ze stanem 0). Osobno lista rozmiarów, dla których oferta nie powstanie, i ostrzeżenie o kolorach z samymi zerami. Publikacja jest możliwa, gdy etapy 1–5 są gotowe i co najmniej jeden rozmiar w modelu ma stan większy niż 0.
11. **Publikacja.** Wszystkie kolory z tej wersji roboczej i wszystkie kanały naraz. Kolor, który wstrzymuje resztę, można wcześniej odłożyć do osobnej wersji roboczej (§3). Publikacja trwa w tle, więc można zamknąć kartę i pracować dalej. Widać postęp dla każdego koloru i rozmiaru. Rozmiary ze stanem 0 są oznaczone jako pominięte i nie liczą się jako błąd.
12. **Wynik.** Po pełnym sukcesie karta się zamyka. Po częściowej porażce widać błędy, a ponowienie dotyczy tylko nieudanych ofert i nie tworzy duplikatów. Model znika z wersji roboczych dopiero, gdy wszystko się uda.

## 3. Nowy kolor i istniejący model

### Wykrywanie istniejącego modelu

Po wpisaniu marki i kodu producenta system szuka modelu o tej samej marce i kodzie. Porównuje zapis znormalizowany (bez spacji, myślników i wielkości liter), bo `AB-123` i `ab 123` to ten sam kod. Nigdy nie łączy sam, tylko proponuje:

| Co znaleziono | Propozycja |
|---|---|
| wersja robocza | dołącz kolor do tej wersji roboczej |
| wystawiony model | osobna wersja robocza tylko z nowym kolorem |
| ten sam kolor w wersji roboczej | dołącz zdjęcia do tego koloru |
| ten sam kolor w wystawionym modelu | komunikat, że kolor już istnieje. Nie da się go utworzyć drugi raz |
| stary produkt z importu (`legacyProducts`) | ostrzeżenie i nowy, pełny model. Stare oferty zostają bez zmian |

Użytkownik może odrzucić propozycję i utworzyć osobny model.

Dołączenie koloru do wersji roboczej cofa „Gotowe” w etapach Zdjęcia, Dane podstawowe i Tytuł, bo nikt jeszcze nie sprawdził ich dla nowego koloru. Przy wspólnym stanie nowy kolor przejmuje liczby par, więc trzeba je potwierdzić.

### Wersja robocza z samym nowym kolorem

- Przejęte z modelu i zablokowane: marka, kod, tabela rozmiarów, parametry, opis.
- Do uzupełnienia: zdjęcia, tytuł, dostępność, ceny. Ceny są podpowiedziane z pierwszego wystawienia modelu i można je zmienić.
- Tak samo działa kolor odłożony z wersji roboczej. Można go wystawić dopiero po wystawieniu modelu.

### Szkic techniczny

- Nowe pole ze znormalizowanym kodem w `products`, uzupełnione jednorazowo dla istniejących produktów. Zapytanie Firestore po tym polu, marka porównywana na wynikach.
- Sprawdzenie w trakcie wpisywania i drugi raz przy zatwierdzaniu, w transakcji. Dwie osoby nie utworzą wtedy tego samego modelu jednocześnie.
- Wyników może być kilka, bo w bazie mogą już istnieć duplikaty. Wtedy użytkownik wybiera z listy ze zdjęciem.

## 4. Rozmiar ze stanem 0

### Zachowanie

| Miejsce | Rozmiar ze stanem 0 | Kolor z samymi zerami |
|---|---|---|
| Nasza baza | zapisany ze stanem 0 | zapisany normalnie |
| Allegro | brak oferty i szkicu | brak ofert |
| Sklep | widoczny, nieaktywny | ukryty na liście, w wyszukiwarce i w wyborze koloru. Strona produktu nie otwiera go jako domyślnego (dziś otwiera, gdy jest pierwszy) |
| Merchant Center | wysyłany jako niedostępny, bo późniejsza zmiana stanu tylko aktualizuje istniejący wpis | tak samo |

Kolor z samymi zerami publikuje się razem z modelem i działa potem jak kolor wyprzedany.

### Oferta po zwiększeniu stanu

Jeden mechanizm tworzy brakujące oferty przy publikacji, przy ponawianiu nieudanych i po zwiększeniu stanu. Zasada: stan większy niż 0 i brak oferty Allegro oznacza, że trzeba ją utworzyć.

- Przed utworzeniem sprawdza, czy oferta już istnieje. Nie tworzy duplikatów.
- Używa ceny ustawionej dla rozmiaru, a gdy jej nie ma, ceny podstawowej.
- Wysyła te same dane co pierwsze wystawienie, w tym stawkę VAT i ustawienie faktury.
- Gdy Allegro zwróci błąd, stan zostaje zapisany, a lista ofert pokazuje „Brak oferty Allegro” z przyciskiem „Ponów”.

Punktem wyjścia jest `app/api/allegro/offers/individual/route.ts`. Dziś nie sprawdza duplikatów, pomija cenę rozmiaru oraz VAT i fakturę.

### Konieczne poprawki obecnych ekranów

- „Zmień dostępność” i „Edytuj ofertę” nie próbują tworzyć ofert dla stanu 0.
- „Zmień ceny” zapisuje cenę rozmiaru bez oferty i nie pokazuje błędu.

### Dlaczego nie szkice

Według dokumentacji Allegro szkic (INACTIVE) może mieć stan 0, ale nieedytowany przez 120 dni jest bezpowrotnie usuwany. Tworzenie oferty od nowa i tak byłoby potrzebne. Nie testowano tego na sandboxie.

## 5. Decyzje

| Data | Decyzja | Zatwierdził |
|---|---|---|
| 2026-12-10 | Import także przez przeciągnięcie zdjęć | użytkownik |
| 2026-12-10 | Usuwanie tła od razu po wgraniu, nie po utworzeniu wersji roboczych | użytkownik |
| 2026-12-10 | Każdy model zaczyna się od zdjęć | użytkownik |
| 2026-12-10 | Dane identyfikujące model i wariant kolorystyczny podaje osoba od zdjęć przy łączeniu w modele | użytkownik |
| 2026-12-10 | Osobny etap „Dane podstawowe” zaraz po zdjęciach, z tabelą rozmiarów i dostępnością | użytkownik |
| 2026-12-10 | Kopiowanie tytułu między kolorami z możliwością osobnej zmiany | użytkownik |
| 2026-12-10 | Tylko obuwie | użytkownik |
| 2026-12-10 | Przy wystawianiu jedna cena na model, osobno dla każdego kanału | użytkownik |
| 2026-12-10 | Etap kończy ręczne „Gotowe” | użytkownik |
| 2026-12-10 | Publikacja wszystkich kolorów i kanałów naraz | użytkownik |
| 2026-12-10 | Autozapis importu, można do niego wrócić | użytkownik |
| 2026-12-10 | Podpowiedź dołączenia, gdy kod producenta już istnieje (szczegóły i szkic techniczny z §3 do akceptacji) | użytkownik |
| 2026-12-10 | Nowy kolor wystawionego modelu i kolor odłożony to osobna wersja robocza z przejętymi danymi | użytkownik |
| 2026-12-10 | Dane modelu to marka i kod producenta, bez osobnej nazwy | użytkownik |
| 2026-12-10 | Dostępność domyślnie wspólna, z opcją rozdzielenia na kolory | użytkownik |
| 2026-12-10 | Przy wystawianiu można wpisać 0 sztuk, bez oferty i szkicu na Allegro. Puste pole blokuje „Gotowe”. Model musi mieć co najmniej jeden rozmiar ze stanem większym niż 0. Zastępuje regułę „co najmniej 1 sztuka” | użytkownik |
| 2026-12-10 | Zwiększenie stanu tworzy brakującą ofertę tym samym mechanizmem co ponawianie. Konieczne poprawki trzech ekranów edycji wchodzą do F1 | użytkownik |
| 2026-12-10 | Kolor z samymi zerami publikuje się razem z modelem, z ostrzeżeniem. Sklep nie otwiera go jako domyślnego | użytkownik |
| 2026-12-10 | Gdy oferta po zwiększeniu stanu nie powstanie, stan zostaje, a lista ofert pokazuje „Ponów” | użytkownik |
| 2026-12-10 | Parametry zawsze wspólne dla modelu (warunek zestawów wielowariantowych) | użytkownik |
| 2026-12-10 | „Gotowe” zostaje, dopóki wymagane pola są wypełnione | użytkownik |
| 2026-12-10 | Cena sugerowana wpisuje się tylko do ceny POS | użytkownik |
| 2026-12-10 | Kod pasujący do starego produktu z importu: ostrzeżenie i nowy model, stare oferty bez zmian | użytkownik |
| 2026-12-10 | Ceny nowego koloru w wystawionym modelu podpowiedziane z pierwszego wystawienia | użytkownik |
| 2026-12-10 | Import w jednym wspólnym oknie dla wszystkich modeli, potem osobne karty z jednym widocznym etapem naraz | użytkownik |
| 2026-12-10 | Import można zatwierdzić częściowo: kompletne modele przechodzą dalej | użytkownik |
| 2026-12-10 | Publikacja trwa w tle | użytkownik |
| 2026-12-10 | Każdy wariant makiety projektuje i buduje osobny agent, który sam rozstrzyga szczegóły w granicach ustalonego przepływu | użytkownik |
| 2026-12-10 | AI uruchamia się osobno w każdym etapie. Bez wspólnego przycisku dla parametrów, tytułu i opisu | użytkownik |
| 2026-12-10 | Makieta D: karta, zdjęcia, dane podstawowe, opis, wystawienie i wynik z A, parametry i tytuł z B, import z C, wszystko z poprawkami | użytkownik |
| 2026-12-10 | Import: duży prostokąt to model, małe to kolory. Przeciągnięcie koloru na kolor łączy je w model, ten sam kolor scala zaznaczenie i „To ten sam kolor” | użytkownik |
| 2026-12-10 | Kolejność pól: kolor, odcień, kolor dodatkowy | użytkownik |
| 2026-12-10 | Zdjęcia AI tylko dwóch rodzajów: miniaturka i zdjęcie w użyciu | użytkownik |
| 2026-12-10 | Tabela rozmiarów z wyszukiwaniem i dodawaniem nowej w oknie | użytkownik |
| 2026-12-10 | Opis z sekcji, numery zdjęć wspólne dla kolorów, zdjęcia wybiera użytkownik | użytkownik |
| 2026-12-10 | Rozmiarówka obowiązkowa i bez edycji treści | użytkownik |
| 2026-12-10 | Specyfikacja to zwykła sekcja: rozmiar, długość wkładki i kolor wpisane od razu, resztę uzupełnia AI (zastępuje „z Parametrów bez AI”) | użytkownik |
| 2026-12-10 | Bez sekcji „Same zdjęcia”. Wstawianie sekcji między innymi. Zdjęcie i tekst po połowie karty | użytkownik |
| 2026-12-10 | Marka to pole tekstowe. Kolor, odcień i kolor dodatkowy to listy z wyszukiwaniem | użytkownik |
| 2026-12-10 | Import opisu z innego modelu, z tymi samymi numerami zdjęć | użytkownik |
| 2026-12-10 | Teksty z importowanego opisu bez akceptacji, wymagają jej tylko nowe teksty AI (P4) | użytkownik |
| 2026-12-10 | Brak zdjęcia o wybranym numerze w którymś kolorze blokuje wystawienie (P5) | użytkownik |
| 2026-12-10 | Zmiana parametru po napisaniu opisu cofa Opis do sprawdzenia, bez zmiany tekstów (P6) | użytkownik |
| 2026-12-10 | Zmiana parametru nie cofa Tytułu i nie pokazuje przy nim ostrzeżenia | użytkownik |
| 2026-12-10 | Makieta D zaakceptowana, z poprawkami niżej | użytkownik |
| 2026-12-10 | Dołączenie koloru cofa „Gotowe” także w Danych podstawowych (P2) | użytkownik |
| 2026-12-10 | W etapie Zdjęcia można dodawać, usuwać i przenosić zdjęcia między kolorami (P3) | użytkownik |
| 2026-12-10 | Jeden rodzaj zwykłej sekcji. Zamiast sekcji „Opis sprzedażowy”, „Zalety produktu” i „Własna sekcja” gotowe i własne polecenia przy AI. Zastępuje wcześniejsze rodzaje sekcji | użytkownik |
| 2026-12-10 | Gotowe polecenia w kodzie, bez ekranu edycji i bez edytora schematów opisu | użytkownik |
| 2026-12-10 | Błąd wspólnego parametru po częściowej publikacji pominięty: skoro jedna oferta przeszła, wspólne parametry są poprawne (P1) | użytkownik |
| 2026-12-10 | Tworzenie i wystawianie ofert zostaje takie jak dziś, razem z kontraktami API. Zmienia się przepływ użytkownika. Logika ma być oddzielona od interfejsu, a przed implementacją trzeba ją sprawdzić pod kątem luk | użytkownik |

## 6. Otwarte pytania

P1–P6 są rozstrzygnięte (§5). Przepływ się nie zmienia, ale porównanie z obecnym formularzem pokazało pola, których makieta D nie ma.

| # | Pytanie | Rekomendacja |
|---|---|---|
| P7 | **Producent odpowiedzialny** (GPSR). Bez niego obecny kod odmawia utworzenia oferty. Gdzie go wybierać? | etap Parametry, pole wymagane, podpowiedziane z ostatniego modelu tej samej marki |
| P8 | **Cechy produktu** („lekkie”, „antypoślizgowe”…). Dziś wymagane, używa ich wyszukiwarka sklepu. Gdzie je wybierać? | etap Parametry, nieobowiązkowe, z propozycją AI |
| P9 | **Tytuł Merchant Center** dla każdego koloru (3–140 znaków) i przełącznik „Dodaj do Merchant Center”. Dziś tytuł kopiuje się z tytułu oferty i można go zmienić | kopiować zawsze automatycznie, bez pola i bez przełącznika |
| P10 | Pominąć **okres gwarancji, pasujące kategorie i inne informacje**? Dwóch pierwszych nie czyta nic poza formularzami, trzecie widać tylko w podglądzie produktu w panelu | pominąć |
| P11 | Gdzie trzymać wersje robocze (§9)? | nowa kolekcja `productDrafts`. `products` i `offers` powstają dopiero przy publikacji, w obecnym kształcie |
| P12 | Co z modelami, które w dniu wdrożenia będą w starym procesie? | dokończyć na starych ekranach, bez migracji. Plan zakładał migrację. Stare ekrany i tak zostają dla akcesoriów |
| P13 | Blokada całego modelu czy jednego etapu? Makieta D blokuje cały model, plan zakładał etap | cały model. Etapy zależą od siebie (zdjęcia i parametry zmieniają opis) |

## 7. Obecny kod: luki i pola

### Pola z obecnego formularza

| Dziś | W nowym przepływie |
|---|---|
| marka, kod producenta, kolory | import |
| ceny, tabela rozmiarów, dostępność | Dane podstawowe, Wystawienie |
| kategoria główna | wynika z wybranej kategorii (`categories.rootCategory`). Jest potrzebna do parametrów Allegro |
| zdjęcie poglądowe (`samplePhoto`) | pierwsze zdjęcie pierwszego koloru. Używają go listy w panelu |
| EAN | wyłączony także dziś |
| SKU | nadawany automatycznie przy publikacji, jak dziś |
| producent odpowiedzialny, cechy, Merchant Center, gwarancja i inne | P7–P10 |

Obecne ograniczenia do zachowania: tytuł 12–72 znaki, marka i kod do 32 znaków, nazwa tabeli rozmiarów do 32 znaków, cena sugerowana większa niż cena zakupu.

### Luki znalezione przy pisaniu spec

To wstępna lista z czytania kodu. Nie jest pełnym przeglądem i nic nie było uruchamiane.

1. **Publikacją steruje przeglądarka** (`PostOfferForm.tsx`). Zamknięcie karty przerywa ją w połowie. Ustalona publikacja w tle wymaga przeniesienia tej samej sekwencji na serwer.
2. **Częściowa porażka gubi oferty.** `postAllegroOffer` tworzy rozmiary po kolei i zwraca identyfikatory dopiero na końcu. Gdy trzeci rozmiar się nie uda, dwa pierwsze działają na Allegro, a w bazie nie ma ich identyfikatorów. Ponowienie utworzy duplikaty.
3. **`creationStage: "done"`** zapisuje się po pierwszym kolorze, choć następne mogą się nie udać.
4. **Stan 0** jest dziś zabroniony przy wystawianiu (`validateAvailability`), a `postAllegroOffer` tworzy ofertę dla każdego rozmiaru z tabeli. Oba miejsca trzeba dostosować do §4.
5. **Nazwa koloru** (`getColorVariantName`) bierze odcień zamiast koloru. „Beżowy, kremowy” i „biały, kremowy” to dziś ten sam klucz „kremowy”. Klucz łączy zdjęcia, SKU, oferty i sygnaturę, więc takie dwa kolory w jednym modelu się pomieszają.
6. **Odczyt sygnatury** (`parseSignature`) bierze ostatnie słowo jako kolor, więc „butelkowa zieleń” odczyta błędnie.
7. **Tworzenie pojedynczej oferty** (`offers/individual`) nie sprawdza duplikatów, pomija VAT, fakturę i cenę rozmiaru (§4).
8. Marka jest wpisywana ręcznie, więc porównanie modeli pomija wielkość liter i spacje na końcach. Przy dołączaniu do istniejącego modelu zostaje jego pisownia. Literówki to nie wykryje: powstanie osobny model.
9. `convertToAllegroDescription` dla zdjęcia o zbyt wysokim numerze wstawia zdjęcie rozmiarówki albo `undefined`. Serwer musi to sprawdzić i odmówić publikacji, nie tylko formularz.
10. Sklep rozpoznaje zalety po znaku ✅, a opis sprzedażowy po nagłówku `<h2>` bez słów „dane”, „cechy”, „zalety” itd. (`helpers/productInfo.ts`). Ta metoda zostaje, więc gotowe polecenia muszą dawać tekst w tym formacie. Tekstu z własnego polecenia sklep może nie rozpoznać.
11. Zmienna `{kolor}` wstawia dziś formę podstawową, więc „w kolorze {kolor}” da „w kolorze biały”. Makieta pokazuje poprawną odmianę, aplikacja musi ją dodać albo AI ma unikać takich zdań.
12. `POST /api/sizing-tables` zawsze zapisuje charakterystykę „normalna”, a tabela powstaje na Allegro dopiero przy edycji. Okno dodawania musi zapisać obie rzeczy od razu.

### Przegląd przed implementacją

Wynik: lista „zostaje bez zmian”, „luka do poprawy”, „do oddzielenia od interfejsu”, a przy każdej luce propozycja i koszt. Bez zmian w kodzie. Zakres:

- tworzenie ofert: `PostOfferForm.tsx`, `app/api/allegro/offers/*`, `server-actions/allegro/offers.ts`, `server-actions/offers/offers.ts`, `helpers/allegroOffers.ts`, `allegroParameters.ts`,
- zmiana stanu i ceny po wystawieniu, synchronizacja ofert, strona produktu w sklepie (`helpers/productInfo.ts`), Merchant Center,
- potwierdzenie albo odrzucenie luk 1–12,
- czy Allegro przyjmuje sekcję opisu z dwoma tekstami (nowy układ w makiecie D),
- czy refaktor nie zmienił już tych miejsc. Porównaj z `docs/refactor/PLAN.md` i gałęziami `refactor/*`.

## 8. Stany

Wszystkie są w makiecie D pod przełącznikiem „Stan”, chyba że napisano inaczej.

| Miejsce | Stany |
|---|---|
| Wystawianie | pusta lista, wersje robocze, niedokończony import, model edytowany przez kogoś innego, model w trakcie publikacji, nieudane oferty |
| Import | wgrywanie, błąd pliku (ponów albo usuń), po podziale, komplet danych, znaleziony istniejący model (§3) |
| Zdjęcia | usuwanie tła, błąd obróbki, zdjęcie AI w trakcie i do akceptacji, nowe zdjęcia po dołączeniu koloru, brak zdjęcia używanego w opisie |
| Dane podstawowe | brak tabeli rozmiarów, puste pole, same zera, stany rozdzielone na kolory, dołączony kolor do potwierdzenia |
| Parametry, Tytuł, Opis | wzorzec AI: brak, generowanie, propozycja, zaakceptowane, błąd, limit. Opis także: zmieniony parametr, brak zdjęcia o numerze, opis z innego modelu |
| Wystawienie | braki z odnośnikami, gotowe, kolor z samymi zerami, model z samymi zerami, kolor czeka na model |
| Wynik | w toku, częściowa porażka, ponawianie, sukces |
| Zapis | zapisywanie, zapisano, błąd zapisu z ponowieniem. Przy błędzie wpisane dane zostają na ekranie |
| Blokada | model tylko do odczytu z nazwą osoby. Zwalnia się po zamknięciu karty albo po 10 minutach bez zmian |

Uprawnienia jak dziś: role ADMIN i VERIFIED. Brak połączenia z Allegro (wygasły token) nie blokuje pracy nad wersją roboczą, blokuje Parametry i publikację komunikatem z odnośnikiem do połączenia konta (**propozycja**, makieta tego nie pokazuje).

## 9. Dane

**Cała sekcja to propozycja (P11).** Zmiany w bazie wymagają zgody użytkownika i izolowanej bazy deweloperskiej (główny `AGENTS.md`).

Zasada: `products` i `offers` zachowują obecny kształt. Praca w toku jest osobno, więc sklep, wyszukiwarka i synchronizacje jej nie widzą.

| Gdzie | Co | Kiedy znika |
|---|---|---|
| Firestore `photoImports/{id}` | import: właściciel, zdjęcia (plik, czas wykonania, stan), grupy z kolorem, karty z marką i kodem, decyzja o dołączeniu | po zatwierdzeniu wszystkich modeli |
| Firestore `productDrafts/{id}` | wersja robocza modelu | po pełnym sukcesie publikacji |
| Firestore `products`, `offers` | jak dziś, zapis przy publikacji. Nowe pole `manufacturerCodeNormalized` w `products` (§3) z jednorazowym uzupełnieniem | — |
| Storage | zdjęcie surowe i wersja po obróbce, powiązane identyfikatorem zdjęcia. Publiczne adresy tylko dla wersji po obróbce | surowe: po publikacji albo po ustalonym czasie (do decyzji w F1b) |
| Redis | blokada modelu `draft-lock:{id}` z TTL 10 minut, otwarte karty użytkownika | TTL |

Szkic kontraktu wersji roboczej:

```ts
const DraftPhoto = z.object({
  id: z.string(), rawPath: z.string().optional(), editedPath: z.string().optional(),
  state: z.enum(["processing", "ready", "failed"]), source: z.enum(["import", "upload", "replaced", "ai"]),
});
const DraftColor = z.object({
  id: z.string(), color: z.string(), shade: z.string().optional(), additionalColor: z.string().optional(),
  photos: z.array(DraftPhoto), // kolejność = numery zdjęć w opisie
  title: z.string(), stock: z.record(z.string(), z.number().int().min(0).nullable()).optional(),
});
const DraftSection = z.object({
  id: z.string(), kind: z.enum(["title", "text", "size"]),
  row: DescriptionRowSchema, // obecny kształt, do products.description trafia bez zmian
  promptId: z.string().optional(), status: z.enum(["empty", "proposal", "ready"]),
});
const ProductDraft = z.object({
  brand: z.string().max(32), manufacturerCode: z.string().max(32),
  addsColorTo: z.string().optional(), // id produktu: wersja robocza tylko z nowym kolorem
  waitsForDraft: z.string().optional(), // kolor odłożony z innej wersji roboczej
  colors: z.array(DraftColor), basics: DraftBasics, parameters: ProductParametersSchema, categoryId: z.string().optional(),
  description: z.array(DraftSection), descriptionBasis: ProductParametersSchema.optional(), // parametry, na których powstał opis
  offerSettings: DraftOfferSettings, // ceny i warunki
  doneStages: z.array(DraftStage), publication: DraftPublication.optional(),
  updatedAt: z.string(), updatedBy: z.string(),
});
```

- Pusty stan to `null`, a 0 to świadomie wpisane zero. W `offers` zostaje obecny zapis tekstowy.
- Autozapis wysyła tylko zmieniony etap. Serwer sprawdza blokadę i odrzuca zapis osoby, która ją straciła.
- `publication` przechowuje stan każdej pary kolor i rozmiar (czeka, trwa, gotowa z identyfikatorem Allegro, błąd, pominięta). Identyfikator zapisuje się od razu po utworzeniu oferty, bo od tego zależy brak duplikatów.
- „Gotowe” i braki liczy jedna wspólna funkcja. Używa jej interfejs i serwer przed publikacją.

## 10. Wywołania zewnętrzne

Kontrakty i kolejność zostają jak w obecnym kodzie. Testy tylko na sandboxie.

| Kiedy | Co | Uwagi |
|---|---|---|
| Parametry | kategorie i parametry Allegro, producenci odpowiedzialni | obecne odczyty, można trzymać w pamięci podręcznej |
| Tabela rozmiarów | zapis u nas i na Allegro | dziś na Allegro trafia dopiero przy edycji (§7) |
| Wystawienie | warunki dostawy, zwrotów, reklamacji i gwarancji | obecne odczyty |
| Publikacja | `POST /sale/product-offers`, jedno wywołanie na kolor i rozmiar ze stanem większym niż 0. Tworzy też produkt w katalogu | przykład: 3 kolory × 5 rozmiarów = 15 wywołań |
| Publikacja | Merchant Center, jeden wpis na kolor. Błąd nie cofa ofert Allegro | jak dziś |
| Publikacja w tle | zadanie QStash, używane już do synchronizacji | jedno zadanie obsługuje małą porcję ofert i zleca następną |

Nowych płatnych usług w F1 nie ma. Koszty AI i usuwania tła opisują F0, F1b i F2–F5.

## 11. AI

F1 buduje miejsca na AI, a same akcje powstają w F1b i F2–F5. **Cały przepływ musi działać bez AI**: każde pole da się wypełnić ręcznie, a przycisku nie widać, dopóki jego funkcja nie istnieje.

| Miejsce | Funkcja | Ustalone w makiecie |
|---|---|---|
| Usuwanie tła | F1b | startuje samo, złe wycięcie można ponowić albo podmienić plikiem |
| Parametry | F2 | propozycje i dowolna liczba pytań o to, czego nie widać na zdjęciach |
| Tytuł | F3 | kilka propozycji, kopiowanie do innych kolorów z podmianą koloru |
| Opis | F4 | polecenia: Opis sprzedażowy, Specyfikacja, Zalety produktu, własne. „Wygeneruj teksty” dla całości |
| Zdjęcia | F5 | miniaturka i zdjęcie w użyciu, porównanie z oryginałem |

Wynik AI zawsze czeka na akceptację. Teksty ręczne i zaimportowane jej nie wymagają.

## 12. Kryteria akceptacji

**Import**
- [ ] K1. Upuszczenie wielu zdjęć dzieli je na grupy po czasie wykonania i od razu zleca usuwanie tła każdego wgranego zdjęcia.
- [ ] K2. Po odświeżeniu strony import ma te same zdjęcia, grupy i wpisane dane.
- [ ] K3. Przeciągnięcie koloru na inny łączy je w model. „To ten sam kolor” scala grupy w jedną, w kolejności zdjęć. Obie czynności da się cofnąć i wykonać bez przeciągania.
- [ ] K4. Zatwierdzić można tylko modele z marką, kodem, kolorem każdej grupy i wgranymi zdjęciami. Reszta zostaje w imporcie.
- [ ] K5. Kod „TR-90” i „tr 90” tej samej marki jest rozpoznany jako ten sam model, niezależnie od wielkości liter w marce. Każdy wiersz tabeli z §3 ma test.
- [ ] K6. Dwie osoby zatwierdzające jednocześnie ten sam model nie tworzą dwóch wersji roboczych bez świadomej decyzji.

**Karta modelu**
- [ ] K7. „Gotowe” jest nieaktywne, dopóki brakuje wymaganego pola. Lista braków prowadzi do pola.
- [ ] K8. Zmiana zapisuje się sama. Błąd zapisu jest widoczny i nie kasuje wpisanych danych.
- [ ] K9. Druga osoba widzi model tylko do odczytu i nie może nadpisać zmian, także wysyłając zapis bezpośrednio na serwer.
- [ ] K10. Dołączenie koloru cofa „Gotowe” w Zdjęciach, Danych podstawowych i Tytule.

**Zdjęcia i dane podstawowe**
- [ ] K11. Zdjęcie można dodać, usunąć, przenieść do innego koloru i ustawić w kolejności. Usunięcie i przeniesienie da się cofnąć.
- [ ] K12. Puste pole liczby par blokuje „Gotowe”, a 0 nie.
- [ ] K13. Nowa tabela rozmiarów po dodaniu jest wybrana, ma wpisaną charakterystykę i istnieje na Allegro.

**Parametry, tytuł, opis**
- [ ] K14. Parametry są identyczne w ofertach wszystkich kolorów, poza kolorem.
- [ ] K15. Kopiowanie tytułu podmienia nazwę koloru w poprawnej formie. Tytuł dłuższy niż limit blokuje „Gotowe”.
- [ ] K16. Sekcję można wstawić w dowolnym miejscu, przestawić i usunąć. Rozmiarówki nie da się usunąć ani edytować.
- [ ] K17. Numer zdjęcia, którego nie ma któryś kolor, blokuje „Gotowe” i publikację. Serwer też ją odrzuca.
- [ ] K18. Zmiana parametru po napisaniu opisu cofa „Gotowe” w Opisie i pokazuje starą i nową wartość. Teksty i Tytuł się nie zmieniają.
- [ ] K19. Import opisu przenosi teksty, układ i numery zdjęć, bez tytułu, specyfikacji i rozmiarówki. Nie wymaga akceptacji i da się go cofnąć.
- [ ] K20. Niezaakceptowany tekst AI blokuje „Gotowe” i nigdy nie trafia do oferty.

**Publikacja**
- [ ] K21. Powstają oferty tylko dla rozmiarów ze stanem większym niż 0. Model z samymi zerami nie daje się wystawić.
- [ ] K22. Publikacja trwa po zamknięciu karty przeglądarki.
- [ ] K23. Gdy część ofert się nie uda, utworzone mają zapisane identyfikatory, a ponowienie tworzy tylko brakujące. Przerwanie zadania w dowolnym momencie nie tworzy duplikatów.
- [ ] K24. Dokumenty `products` i `offers` oraz żądanie do Allegro mają ten sam kształt co w obecnym procesie, poza poprawkami z przeglądu (§7). Sprawdza to test porównawczy.
- [ ] K25. Błąd Merchant Center nie cofa ofert Allegro i jest widoczny w wyniku.
- [ ] K26. Model znika z wersji roboczych dopiero po pełnym sukcesie.
- [ ] K27. Kolor odłożony albo dodawany do wystawionego modelu ma zablokowane parametry i opis. Odłożonego nie da się wystawić przed modelem.

**Po wystawieniu (§4)**
- [ ] K28. Zmiana stanu z 0 na większy tworzy ofertę raz, z tą samą ceną, VAT i fakturą co pierwsze wystawienie. Przy błędzie stan zostaje, a lista pokazuje „Ponów”.
- [ ] K29. Kolor z samymi zerami nie jest widoczny na liście, w wyszukiwarce ani w wyborze koloru w sklepie.
- [ ] K30. Stary proces dla akcesoriów działa bez zmian.

## 13. Zarys implementacji

Start po refaktorze, na strukturze z `docs/refactor/PLAN.md` §2. Nazwy są propozycją.

| Krok | Co | Zależy od |
|---|---|---|
| 1 | Wydzielenie publikacji od interfejsu: serwis przyjmuje gotowe dane modelu, tworzy oferty przez obecny kod Allegro i zapisuje wynik po każdej ofercie. Najpierw testy obecnego zachowania, potem poprawki luk | przegląd (§7) |
| 2 | Moduł `drafts`: schematy, repozytorium, braki etapów, blokada, autozapis | P11, P13 |
| 3 | Import: wgrywanie, podział po czasie, łączenie w modele, wykrywanie istniejącego modelu | 2 |
| 4 | Lista wersji roboczych i karta z etapami bez AI | 2 |
| 5 | Wystawienie i wynik: zadanie w tle, ponawianie | 1, 4 |
| 6 | Nowy kolor, odłożony kolor, rozmiar ze stanem 0, poprawki ekranów edycji i sklepu | 1, 5 |

- Krok 1 jest najważniejszy i daje korzyść także bez nowego interfejsu.
- Kroki 3 i 4 mogą iść równolegle.
- Komponenty spoza `components/ui` są wymienione w [plan-d.md](plan-d.md).
- Kod makiety służy do odczytania zachowania. Nie przenosi się go do aplikacji.
- Stare ekrany `create-products/*` zostają dla akcesoriów i modeli w toku (P12).
