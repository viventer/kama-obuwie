# F1. Nowy proces wystawiania

Status: gotowa do implementacji. Spec i makieta D z poprawkami zaakceptowane przez użytkownika 2026-12-15, otwartych pytań nie ma.
Makieta: [wariant D](mockup/wystawianie-d.html), połączenie wariantów A, B i C z poprawkami użytkownika ([co skąd](plan-d.md)). Warianty A, B i C są odrzucone i zostają tylko do porównania.
Podział prac: [implementation.md](implementation.md). Wdrożenie idzie w dwóch częściach: **K1** (publikacja na serwerze, obecny formularz) i **K2** (reszta).

Gdy spec i makieta D różnią się, obowiązuje spec w zachowaniu i makieta w wyglądzie. Sprzeczność zgłoś użytkownikowi.

| § | Treść | § | Treść |
|---|---|---|---|
| 1 | Cel i zakres | 8 | Stany |
| 2 | Przepływ | 9 | Dane |
| 3 | Nowy kolor i istniejący model | 10 | Wywołania zewnętrzne |
| 4 | Rozmiar ze stanem 0 | 11 | AI |
| 5 | Decyzje | 12 | Kryteria akceptacji |
| 6 | Pytania P1–P13 | 13 | Kolejność wdrożenia |
| 7 | Obecny kod: pola i luki | | |

## 1. Cel i zakres

Dziś model przechodzi przez sześć osobnych ekranów z listami (`create-products/*`), a dane wpisuje się przed zdjęciami. Nowy przepływ zaczyna się od zdjęć całej sesji, a potem prowadzi model przez jedną kartę z etapami. Zmienia się przepływ użytkownika. Żądania do Allegro i Google oraz kształt `products` i `offers` zostają, zmienia się kolejność i zapis wyniku (§7).

User stories są w [plan.md §5, F1](../../plan.md).

Zakres:

- Tylko obuwie. Akcesoria poza tą wersją. Stare ekrany „Tworzenie produktów” i „Wystaw ofertę” znikają razem z wdrożeniem, więc do czasu osobnej funkcji nowego akcesorium nie da się wystawić w panelu. Edycja wystawionych produktów i ofert zostaje.
- Każdy model zaczyna się od zdjęć.
- Edycja modeli już wystawionych poza zakresem, z dwoma wyjątkami:
  - dołączenie nowego koloru (§3),
  - utworzenie oferty dla rozmiaru, który przy wystawieniu miał stan 0 (§4). Obejmuje to konieczne poprawki obecnych ekranów edycji.

## 2. Przepływ

### Część A: zdjęcia i modele (osoba od zdjęć)

1. **Start.** Ekran „Wystawianie”: lista wersji roboczych i obszar, na który można przeciągnąć zdjęcia. Przycisk wyboru plików działa równolegle.
2. **Import.** Użytkownik wrzuca naraz surowe zdjęcia z całej sesji. Usuwanie tła startuje od razu po wgraniu każdego zdjęcia, niezależnie od dalszych kroków.
   Import zapisuje się sam (zdjęcia, grupy, wpisane dane), więc można go przerwać i dokończyć później. Niedokończony import jest widoczny na ekranie „Wystawianie”.
3. **Sprawdzenie grup.** System dzieli zdjęcia po czasie wykonania i wyglądzie, bez AI. Nowa grupa zaczyna się po przerwie dłuższej niż 3 minuty albo tam, gdzie zmienia się but na zdjęciach: rozkład kolorów środka 3 zdjęć przed tym miejscem i 3 po nim różni się w każdej parze bardziej niż próg (stałe w kodzie, `photoGroups.ts`). Liczy się najbardziej podobna para, więc pojedyncze inne ujęcie (podeszwa, wnętrze) nie dzieli koloru. Zdjęcie bez czasu wykonania w pliku ma czas modyfikacji pliku, a niedające się odczytać dzieli się tylko po czasie. Nie rozpoznaje dwóch kolejnych modeli o podobnych kolorach ani kolorów podobnych do siebie (np. złoty i różowy brokat). Zdjęcia pojawiają się w grupach, gdy przeglądarka zrobi miniatury wszystkich upuszczonych plików; do tego czasu widać „Dzielę N zdjęć na kolory…”. Użytkownik scala, dzieli i przenosi zdjęcia, aż jedna grupa odpowiada jednemu kolorowi. Pracuje na surowych zdjęciach. Każde surowe zdjęcie jest powiązane ze swoją wersją po obróbce.
4. **Łączenie w modele.** Użytkownik łączy grupy w modele i podaje dla każdej grupy wariant kolorystyczny z wartości Allegro, w kolejności: kolor, odcień, kolor dodatkowy. Marki i kodu producenta osoba od zdjęć nie podaje, bo często ich nie zna: wpisuje je osoba wystawiająca w Danych podstawowych (krok 7). Import nie szuka też istniejącego modelu i niczego nie dołącza (§3). Dwa kolory modelu nie mogą mieć tej samej nazwy (§7, luka 5): „beżowy, kremowy” i „biały, kremowy” to dla ofert ten sam „kremowy”. Import pokazuje błąd przy obu kolorach i nie pozwala zatwierdzić modelu.
   Model łączy się przez przeciągnięcie karty koloru na kartę innego koloru. Gdy system rozbił jeden kolor na dwie grupy, użytkownik zaznacza obie i klika „To ten sam kolor”.
   Kroki 2–4 odbywają się w jednym wspólnym oknie dla wszystkich modeli z importu.
5. **Zatwierdzenie.** Osoba od zdjęć kończy pracę, a modele rozdzielają się na osobne karty. Powstają wersje robocze. Każda zatwierdzona karta modelu daje nową wersję roboczą. Zatwierdzić można też tylko modele z kompletem danych (kolor każdej grupy, zdjęcia), reszta zostaje w imporcie. Niedokończony import sprzed tej zmiany, w którym ktoś już wpisał markę i kod, przekazuje je do wersji roboczej. Od tej chwili w karcie modelu widać zdjęcia po obróbce. Zdjęcia jeszcze nieobrobione są oznaczone.

   **Poprawka po zatwierdzeniu.** Do pierwszego kliknięcia „Wystaw” kolory można zmienić w karcie modelu: „Zmień” przy nazwie otwiera okno z kolorami i tymi samymi sprawdzeniami co import. Marka i kod mają własne pola w Danych podstawowych (niżej) i też są do zmiany tylko do pierwszego „Wystaw”. Potem żadne z nich nie, bo z marki, kodu i kolorów powstają numery ofert na Allegro. W wersji roboczej z samym nowym albo odłożonym kolorem marka i kod są tylko do odczytu, a „Zmień” zmienia tylko kolor.

### Część B: uzupełnianie modelu (osoba wystawiająca)

6. **Wybór z listy.** Przy każdej wersji roboczej widać stan etapów i kto nad nią pracuje. Można otworzyć kilka modeli w kartach.
7. **Karta modelu.** Widoczny jest jeden etap naraz. Między etapami przechodzi się swobodnie, zmiany zapisują się same.

| # | Etap | Co robi użytkownik | Poziom |
|---|---|---|---|
| 1 | Zdjęcia | sprawdza wycięcia, podmienia złe, dodaje i usuwa zdjęcia, przenosi je między kolorami, ustala kolejność i miniaturę, opcjonalnie dodaje zdjęcia AI | kolor |
| 2 | Dane podstawowe | marka i kod producenta (na górze), cena zakupu, cena w sklepie stacjonarnym (POS), tabela rozmiarów, dostępność rozmiarów | model, dostępność można rozdzielić na kolory |
| 3 | Parametry | kategoria i parametry Allegro z pomocą AI, producent odpowiedzialny, cechy produktu, inne informacje. Kolor i kod producenta są już znane, nie podaje się ich ponownie | model |
| 4 | Tytuł | wybiera lub poprawia propozycję AI, kopiuje pierwszy tytuł do innych kolorów, w razie potrzeby poprawia każdy osobno, sprawdza tytuły Merchant Center | kolor |
| 5 | Opis | układa sekcje, generuje i akceptuje teksty, wybiera zdjęcia albo importuje opis z innego modelu (niżej) | model |
| 6 | Wystawienie | ceny, dostawa, zwroty, reklamacje, gwarancja, podsumowanie i publikacja | model |

**Marka i kod producenta** są na górze Danych podstawowych i zapisują się razem z etapem:

- Kod jest wymagany. Pusty kod blokuje „Gotowe” w Danych podstawowych, więc także publikację. Do czasu wpisania kodu model nazywa się „Model #” i pierwsze 6 znaków id wersji roboczej (lista, nagłówek karty, akcja usuwania tła, komunikat blokady), nigdy kolorami.
- Marka jest nieobowiązkowa, bo część produktów jej nie ma. Pusta marka niczego nie blokuje. Przełącznik „Bez marki” tylko ukrywa pole i czyści markę, nie zapisuje żadnego tekstu. Klucz modelu (`modelKey`) bez marki powstaje z samego kodu, z tą samą normalizacją. Pustej marki nie ma w tytule, podpisie oferty, `{marka}` ani w poleceniach AI (wiersz „Marka:” jest pomijany). Marka naszego produktu i parametr Allegro „Marka” są niezależne: parametr wybiera się tylko w Parametrach.
- Producent odpowiedzialny jest ustawiany przy „Gotowe” w Danych podstawowych i tylko wtedy, gdy jest pusty: bez marki na domyślnego („Wolka24Hurt.eu”), z marką na producenta ostatniego modelu tej marki. Nie przy autozapisie, bo niedopisana marka mogłaby trafić w inną. „Bez marki” tylko ukrywa pole.
- Marka i kod są do zmiany do pierwszego „Wystaw”. W wersji roboczej z nowym kolorem wystawionego modelu i przy kolorze odłożonym są tylko do odczytu. Zmiana marki albo kodu nie cofa żadnego „Gotowe” i przechodzi na kolory odłożone z tego modelu.
- Odłożenie koloru do osobnej wersji roboczej jest odrzucane, dopóki model nie ma kodu.
- Po wpisaniu kodu karta szuka istniejącego modelu i może go zaproponować (§3).

8. **„Gotowe”.** Etapy 1–5 kończy się przyciskiem „Gotowe”, dostępnym dopiero po wypełnieniu wymaganych pól. Późniejsza zmiana nie cofa „Gotowe”, dopóki wymagane pola są wypełnione. Wyjątki: zmiana parametru po napisaniu opisu cofa „Gotowe” w Opisie (niżej), a dołączenie koloru w Zdjęciach i Tytule oraz w Danych podstawowych (§3).

**Dostępność.** Domyślnie jedna tabela rozmiarów wspólna dla wszystkich kolorów. Opcja „Rozdziel na kolory” pozwala wpisać osobne stany. Każdy rozmiar z tabeli wymaga wpisanej liczby, także 0:
- 0 trzeba wpisać świadomie. Puste pole to brak danych i blokuje „Gotowe”.
- Dla rozmiaru ze stanem 0 nie powstaje ani oferta, ani szkic na Allegro. Formularz od razu to pokazuje.
- Jeśli cały model ma same zera, „Gotowe” jest możliwe, ale publikacja nie.

**Parametry** są zawsze wspólne dla modelu, a kolory różnią się tylko kolorem. Inaczej Allegro nie połączy ofert w zestaw wielowariantowy. Gdy jeden kolor buta dziecięcego jest dla dziewczynki, a drugi dla chłopca, zaznacza się obie wartości.

Pod parametrami Allegro są trzy pola modelu:

| Pole | Zasada |
|---|---|
| Producent odpowiedzialny | wymagane, lista z konta Allegro. Podpowiedziany z ostatnio wystawionego modelu tej samej marki. Gdy wybranego producenta nie ma już na koncie albo Allegro nie poda listy, oferty dostają domyślnego („Wolka24Hurt.eu”), jak dziś. Etap Wystawienie mówi o tym przed publikacją. Nie blokuje |
| Cechy produktu | nieobowiązkowe, wielokrotny wybór ze stałej listy 18 cech (`availableProductFeatures`). Korzysta z nich wyszukiwarka sklepu. Propozycję AI dodaje F2 |
| Inne informacje | nieobowiązkowe, do 128 znaków, pole wielolinijkowe. Notatka widoczna tylko w panelu |

**Tytuły.** Pola tytułów wszystkich kolorów są pod sobą i każde można od razu edytować, jak w dzisiejszym formularzu. „Kopiuj pierwszy tytuł do pozostałych” wpisuje tytuł pierwszego koloru pozostałym, dosłownie. Gdy tytuł zawiera nazwę innego koloru tego modelu (także odmienioną, np. „białe”), przy polu jest uwaga „Popraw kolor”. Uwaga nie blokuje „Gotowe”. Każdy tytuł można potem zmienić niezależnie, np. gdy jeden kolor buta dziecięcego jest dziewczęcy, a drugi chłopięcy.

**Długość tytułu.** Allegro dostaje „tytuł + spacja + rozmiar”, najwyżej 75 znaków i co najmniej 3 słowa. Limit tytułu to 75 minus najdłuższa nazwa rozmiaru w tabeli minus spacja, najwyżej 72. Bez wybranej tabeli limit wynosi 72, a po jej wybraniu liczy się ponownie. Minimum 12 znaków.

**Tytuł Merchant Center.** Osobne pole dla każdego koloru, 3–140 znaków, pod listą tytułów ofert, z przełącznikiem „Dodaj do Merchant Center” (domyślnie włączony). Działa jak dziś: każda zmiana tytułu oferty (ręczna, kopiowanie, propozycja AI) zmienia też tytuł Merchant Center tego koloru, dopóki ktoś nie zmieni go ręcznie. Potem zostaje taki, jak go wpisano. Zmiana tytułu Merchant Center nie zmienia tytułu oferty. Wymagany tylko przy włączonym przełączniku.

**Zdjęcia po imporcie.** Zatwierdzenie importu nie zamyka zdjęć. Przy każdym kolorze można dodać nowe (przycisk albo upuszczenie plików na kolor, tło usuwa się od razu), usunąć wybrane i przenieść do innego koloru tego modelu (przeciągnięcie albo okno zdjęcia). Usunięcie i przeniesienie da się cofnąć. Między modelami zdjęcie usuwa się w jednym i wgrywa w drugim. Gdy opis używa numerów, które się przesunęły, pojawia się przypomnienie.

**Pliki.** JPEG, PNG i WebP, do 30 MB. Inny plik, w tym HEIC z iPhone'a, dostaje odmowę z wyjaśnieniem i nie przerywa wgrywania pozostałych.

**Surowe zdjęcia** zostają w Storage także po wystawieniu. Pobiera się je jako ZIP w szczegółach produktu (jak dziś) oraz w edycji zdjęć: w etapie Zdjęcia i na stronie edycji zdjęć wystawionego produktu.

**Zdjęcia AI.** Po ostatnim zdjęciu koloru jest puste miejsce z wyborem „Miniaturka” albo „Zdjęcie w użyciu”. To jedyne dwa rodzaje. Po akceptacji miniaturka trafia na pierwsze miejsce, a zdjęcie w użyciu na koniec. Kolejność można zmienić.

**Gotowe zdjęcie AI z pliku.** W tym samym miejscu jest „Wgraj gotowe” dla zdjęcia zrobionego poza panelem, np. w ChatGPT: wybór rodzaju i plik. Plik trafia do oferty bez zmian (bez usuwania tła i kadrowania, z zachowanymi metadanymi), z oznaczeniem AI, na miejsce właściwe dla rodzaju. Zastępuje zdjęcie AI tego samego rodzaju w tym kolorze. Działa bez F5 i niezależnie od limitów AI.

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
- Nowy opis ma układ: tytuł, trzy zwykłe sekcje z poleceniami Specyfikacja, Zalety produktu i Opis sprzedażowy (w tej kolejności, jak w ostatnich ofertach: decyzja właściciela 2026-12-17), rozmiarówka. „Wygeneruj teksty” uzupełnia wszystkie trzy. Polecenie można w każdej zmienić.
- W sekcji z poleceniem Specyfikacja rozmiar, długość wkładki i kolor są wpisane od razu jako zmienne, każda w swojej linii: „Kolor: {kolor}”. Zmiennych używa się tylko tu. Propozycje AI (F4) nie wstawiają ich do zdań, bo zmienna nie odmienia się przez przypadki.
- Nową sekcję można wstawić w dowolnym miejscu: przed pierwszą, między dwiema i na końcu.
- Zdjęcie i pole tekstowe zajmują po połowie karty i mają ten sam rozmiar. Dłuższy tekst przewija się w polu.
- Układ sekcji: zdjęcie i tekst, tekst i zdjęcie, dwa zdjęcia, jedno zdjęcie, jeden tekst. Wszystkie są w obecnym edytorze. Dwóch tekstów obok siebie Allegro nie przyjmuje.
- Zdjęcia wybiera użytkownik, miejsca są na początku puste. Wybiera się numer, a każdy kolor wstawia swoje zdjęcie o tym numerze. Widać podgląd dla każdego koloru.
- Numer musi mieć każdy kolor. Brak zdjęcia to błąd: nie da się kliknąć „Gotowe” ani wystawić modelu. W wyborze zdjęcia takie numery są nieaktywne. Błąd może się pojawić po imporcie opisu, usunięciu zdjęcia albo dołączeniu koloru. Naprawia go inny numer albo dodanie zdjęcia.
- Nowy kolor wystawionego modelu ma opis zablokowany, więc ten błąd pokazuje się w etapie Zdjęcia i trzeba dodać zdjęcie.
- Opis pamięta parametry, na podstawie których powstał. Gdy któryś się zmieni, Opis traci „Gotowe” i pokazuje, co się zmieniło (stara i nowa wartość). Teksty zostają bez zmian. Użytkownik poprawia je ręcznie albo uzupełnia specyfikację ponownie, a potem klika „Gotowe”. Powrót do starej wartości usuwa ostrzeżenie.
- Akceptacji wymagają tylko nowe teksty wygenerowane przez AI. Wpisane ręcznie i zaimportowane są gotowe od razu.
- Import z innego modelu przenosi teksty, układ i numery zdjęć. Tytuł, specyfikacja i rozmiarówka są z bieżącego modelu: gotowa specyfikacja zostaje, niegotową trzeba uzupełnić.
- **Specyfikacja w jednym polu z innym tekstem** (zaletami albo opisem sprzedażowym; tak ma większość starych opisów): pole przechodzi w całości, a przy sekcji jest ostrzeżenie „W tym tekście jest specyfikacja modelu {marka kod}. Popraw ją albo usuń.” z wymienionymi wierszami. Ostrzeżenie znika po zmianie tekstu albo po „Sprawdzone” i nie blokuje „Gotowe”. Pole z samą specyfikacją jest pomijane.

### Część C: publikacja

9. **Ceny.** Jedna cena na cały model, osobno dla każdego kanału sprzedaży. Cenę w sklepie stacjonarnym (POS, w produkcie `suggestedPrice`) wpisuje się ręcznie w Danych podstawowych. Ceny sklepu i Allegro w Wystawieniu wpisują się same jako cena zakupu × 2,73 zaokrąglona jak „Cena docelowa”, dopóki nikt ich nie zmienił ręcznie, i można je zmienić; „Wystaw” je zapisuje, więc późniejsza poprawka ceny zakupu ich nie zmienia (decyzja z 2026-12-17 w §5). Formularz nie pozwala różnicować ceny według koloru ani rozmiaru. Robi się to po wystawieniu, w edycji oferty.
10. **Podsumowanie.** Podgląd, braki z odnośnikami do etapów i liczba ofert, które powstaną (bez rozmiarów ze stanem 0). Osobno lista rozmiarów, dla których oferta nie powstanie, i ostrzeżenia: kolor z samymi zerami, zamiana producenta odpowiedzialnego. Publikacja jest możliwa, gdy etapy 1–5 są gotowe, co najmniej jeden rozmiar w modelu ma stan większy niż 0, a tabela rozmiarów istnieje na Allegro. Tabela bez odpowiednika na Allegro to brak z odnośnikiem „Popraw tabelę”.
11. **Publikacja.** Wszystkie kolory z tej wersji roboczej i wszystkie kanały naraz. Kolor, który wstrzymuje resztę, można wcześniej odłożyć do osobnej wersji roboczej (§3). Publikacja to jedna akcja w tle ([F9](../F9-akcje-w-tle/spec.md)): grupa to kolor, element to oferta jednego rozmiaru albo wpis koloru w Merchant Center. Można zamknąć kartę i pracować dalej. Karta modelu i zakładka „Akcje w tle” pokazują tę samą akcję z tymi samymi przyciskami. Karta jest wtedy tylko do odczytu.
    - Rozmiary ze stanem 0 nie są elementami akcji. Karta wymienia je osobno: „Bez oferty, stan 0: 36, 41”.
    - Oferta jest wystawiona, gdy Allegro odpowie 201 albo 202. Panel nie czeka na jej aktywację.
    - Po pierwszej udanej ofercie model jest wystawiony: w sklepie widać wszystkie jego kolory, także te, których oferty Allegro jeszcze trwają albo się nie udały.
    - Wpis w Merchant Center powstaje dopiero, gdy model jest w sklepie, bo prowadzi do jego strony. Nie zależy od ofert konkretnego koloru.
12. **Wynik.**
    - **Po „Wystaw” karta od razu otwiera następny otwarty model** (ten sam co przycisk „Następny: …”, w etapie Zdjęcia), po zapisaniu zmian z tego okna. Publikacja trwa w tle, a jej wynik zgłasza wskaźnik „Akcje w tle” i komunikat na końcu akcji z przyciskiem „Zobacz wynik” albo „Zobacz nieudane”, który prowadzi do wyniku w karcie tego modelu. Ekran wyniku zostaje, gdy nie ma innego otwartego modelu (ostatni model) albo zmiany nie dało się zapisać. Model z publikacją, która się nie udała w całości lub w części, zostaje na liście otwartych modeli, a otwarty z kolumny pokazuje wynik.
    - **Wszystko się udało:** wersja robocza znika, a karta pokazuje „Model wystawiony” z odnośnikiem do ofert.
    - **Część się nie udała:** karta pokazuje akcję z powodami. Błąd przejściowy ponawia się sam, potem przyciskiem „Ponów”. Przy błędzie danych „Popraw” otwiera właściwy etap karty, w którym do zmiany jest tylko błędne pole. Gdy powodu nie da się przypisać do pola, „Popraw” otwiera Wystawienie, a do zmiany są wszystkie pola oprócz marki, kodu i kolorów. Po „Zapisz poprawkę” wraca się do wyniku i klika „Ponów”.
    - **Nic się nie udało:** model nie jest jeszcze wystawiony, więc karta jest zwykłą wersją roboczą i można w niej zmienić wszystko oprócz marki, kodu i kolorów.
    - Poprawka wspólnych danych (parametry, opis, zdjęcia, tabela) trafia też do ofert już wystawionych, tak jak w dzisiejszej edycji produktu. Karta mówi o tym przed zapisem.
    - „Zatrzymaj” pomija nierozpoczęte oferty, a „Uruchom pominięte” je tworzy. Gdy akcji nie ma już w „Akcjach w tle” albo ktoś oznaczył ją jako załatwioną, karta wymienia brakujące oferty i ma przycisk „Wznów publikację”. Tworzy on tylko brakujące, w nowej akcji.
    - Model znika z wersji roboczych dopiero, gdy wszystkie oferty powstały.

### Usuwanie, blokada, strona główna

- **Usuwanie.** Wersję roboczą i import można usunąć po potwierdzeniu, razem ze zdjęciami. Nie da się usunąć modelu, który ma już choć jedną ofertę, ani takiego, który właśnie się publikuje. Gdy na model czeka odłożony kolor, najpierw trzeba usunąć ten kolor.
- **Blokada** obejmuje cały model albo cały import i należy do osoby. Każdy zapis ją przedłuża. Zwalnia się po wyjściu z karty modelu, a gdy ktoś zamknie przeglądarkę, po 10 minutach bez zmian. Nie ma przycisku „Przejmij”.
- **Ta sama osoba w dwóch oknach przeglądarki.** Zapis ze starszego okna jest odrzucany z komunikatem „Ten model zmieniono w innym oknie. Odśwież” i niczego nie nadpisuje.
- **Menu i strona główna.** „Wystawianie” zastępuje w menu „Tworzenie produktów”. Na stronie głównej licznik „Wersje robocze” zastępuje liczniki starych etapów.

## 3. Nowy kolor i istniejący model

### Wykrywanie istniejącego modelu

Wykrywa karta modelu, a nie import: po wpisaniu kodu (i marki, jeśli jest) w Danych podstawowych system szuka modeli z tym samym kluczem `modelKey` w wystawionych produktach, w innych wersjach roboczych i w `legacyProducts`. Porównuje zapis znormalizowany (bez spacji, myślników i wielkości liter), bo `AB-123` i `ab 123` to ten sam kod. Nigdy nie łączy sam, tylko proponuje. Przy znalezionym modelu Dane podstawowe pokazują podpowiedź ze zdjęciem modelu i przyciskiem „Dołącz jako nowy kolor”. Praca w pozostałych etapach trwa bez przeszkód.

| Co znaleziono | Co proponuje karta |
|---|---|
| wystawiony model | „Dołącz jako nowy kolor”: ta wersja robocza zmienia się na miejscu w wersję z samym nowym kolorem tego modelu |
| inna wersja robocza | „Dołącz jako nowy kolor”: kolory i zdjęcia przechodzą do tamtej wersji, a ta zostaje usunięta |
| ten sam kolor w innej wersji roboczej | dołącz zdjęcia do tego koloru (to samo „Dołącz”) |
| ten sam kolor w wystawionym modelu | odmowa: kolor już istnieje i nie da się go utworzyć drugi raz |
| stary produkt z importu (`legacyProducts`) | tylko ostrzeżenie. Bez blokady i bez dołączania, powstaje nowy, pełny model. Stare oferty zostają bez zmian |

Bez decyzji „Gotowe” w Danych podstawowych jest zablokowane (poza samym `legacyProducts`): „model o tym kodzie już istnieje: dołącz, zmień kod albo potwierdź osobny model”. „To osobny model” zapisuje potwierdzenie w wersji roboczej, ważne tylko dla bieżącego klucza (technicznie `separateModelKey`): zmiana marki albo kodu je kończy. Nie dotyczy to koloru, który wystawiony model o tej samej marce i kodzie już ma: takiego nie da się zatwierdzić także jako osobnego modelu.

**Dołączenie do wystawionego modelu.** Kolory i zdjęcia zostają. Z produktu przychodzą tabela rozmiarów, ceny, parametry, opis i ustawienia oferty. Parametry i Opis są od razu gotowe (przejęte). Stan magazynowy jest zerowany, bo nowy kolor ma własny. Okno potwierdzenia mówi o tym wprost. Odmowa, gdy kolor jest już w produkcie.

**Dołączenie do innej wersji roboczej.** Kolory i zdjęcia przechodzą do niej, a bieżąca wersja jest usuwana w tej samej transakcji. Karta otwiera tamtą wersję. Odmowa, gdy tamtą edytuje ktoś inny albo została już wysłana do publikacji. Dołączenie cofa w niej „Gotowe” w etapach Zdjęcia, Dane podstawowe i Tytuł, bo nikt jeszcze nie sprawdził ich dla nowego koloru. Przy wspólnym stanie nowy kolor przejmuje liczby par, więc trzeba je potwierdzić.

Dołączenie jest odmawiane, dopóki na bieżącą wersję czeka kolor odłożony z innej.

### Wersja robocza z samym nowym kolorem

- Przejęte z modelu i zablokowane: marka, kod, tabela rozmiarów, parametry, opis.
- Do uzupełnienia: zdjęcia, tytuł, dostępność, ceny. Ceny są podpowiedziane z pierwszego wystawienia modelu i można je zmienić.
- Tak samo działa kolor odłożony z wersji roboczej. Można go wystawić dopiero po wystawieniu modelu.
- Wersja z nowym kolorem powstaje albo przez dołączenie z karty (wyżej), albo przez odłożenie koloru.

### Jak to działa

- Karta czyta raz listę modeli: marka, kod i kolory z `products`, `legacyProducts` i `productDrafts` (tylko te pola). Porównanie znormalizowanego klucza odbywa się na tej liście, więc `products` nie dostaje nowego pola i nie trzeba uzupełniać bazy. Wyszukiwanie rusza po zmianie kodu albo marki.
- Drugie sprawdzenie jest przy samym dołączeniu (jedna akcja `joinModel`), na świeżych danych i w transakcji (§9). Dwie osoby nie dołączą jednocześnie do tej samej wersji roboczej bez odmowy, a „Wystaw” nadal odmawia koloru, który wystawiony model już ma.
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
- Stan i cenę czyta tuż przed utworzeniem. Gdy sprzedaż w sklepie zmieni stan w trakcie tworzenia, po zapisaniu identyfikatora oferta dostaje aktualny stan.
- Wysyła te same dane co pierwsze wystawienie, w tym stawkę VAT i ustawienie faktury.
- Gdy Allegro zwróci błąd, stan zostaje zapisany, a lista ofert pokazuje „Brak oferty Allegro” z przyciskiem „Ponów”.

Punktem wyjścia jest `createSizeOffer` w `src/modules/offers/server/allegro/sizeOffers.ts`. Dziś nie sprawdza duplikatów, pomija cenę rozmiaru oraz VAT i fakturę.

Ręczna zmiana stanu z 0 na więcej wznawia zakończoną ofertę, a gdy jej nie ma, tworzy ją. **Zwrot** zostaje jak dziś: wznawia istniejącą ofertę, nowej nie tworzy. Rozmiar bez oferty widać wtedy na liście ofert z przyciskiem „Ponów”.

### Konieczne poprawki obecnych ekranów

- „Zmień dostępność” i „Edytuj ofertę” nie próbują tworzyć ofert dla stanu 0.
- „Zmień ceny” zapisuje cenę rozmiaru bez oferty i nie pokazuje błędu.
- Strona produktu w sklepie nie otwiera jako domyślnego koloru z samymi zerami, jeśli inny jest dostępny.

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
| 2026-12-17 | Wyjątek od decyzji wyżej: w etapie Opis AI rusza samo, raz, po wejściu w etap, gdy Parametry mają „Gotowe”: pytania, potem specyfikacja, zalety i opis sprzedażowy jako propozycje do akceptacji ([F4](../F4-opisy-ai/spec.md) §3) | użytkownik (odbiór F1) |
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
| 2026-12-14 | Układ „dwa teksty” znika z edytora opisu (Q1) | użytkownik |
| 2026-12-14 | Oferta jest wystawiona po odpowiedzi Allegro 201 albo 202 (Q2) | użytkownik |
| 2026-12-14 | Dwa kolory jednego modelu o tej samej nazwie: odmowa przy imporcie i publikacji, bez zmiany klucza (Q3) | użytkownik |
| 2026-12-14 | Zwrot zostaje jak dziś. Ręczna zmiana stanu z 0 na więcej wznawia ofertę, a gdy jej nie ma, tworzy ją (Q4) | użytkownik |
| 2026-12-14 | Tabela rozmiarów bez odpowiednika na Allegro blokuje publikację (Q5) | użytkownik |
| 2026-12-14 | Zmienne tylko w specyfikacji, w formie „Kolor: {kolor}” (Q6) | użytkownik |
| 2026-12-14 | Kolizja SKU przy awarii Redis poza F1, notatka w `docs/NOTES.md` (Q7) | użytkownik |
| 2026-12-14 | Produkt jest wystawiony po pierwszej udanej ofercie, wersja robocza znika po pełnym sukcesie (Q8) | użytkownik |
| 2026-12-15 | W dniu wdrożenia nie będzie modeli w toku starego procesu. Nie ma migracji ani dokańczania na starych ekranach (P12) | użytkownik |
| 2026-12-15 | Blokada całego modelu, nie etapu (P13) | użytkownik |
| 2026-12-15 | Producent odpowiedzialny: pole wymagane w Parametrach, podpowiedziane z ostatniego modelu marki. Gdy producenta nie ma na koncie Allegro, oferta dostaje domyślnego, jak dziś, ale z ostrzeżeniem (P7) | użytkownik |
| 2026-12-15 | Cechy produktu: pole nieobowiązkowe w Parametrach, z propozycją AI (P8) | użytkownik |
| 2026-12-15 | Stare ekrany „Tworzenie produktów” i „Wystaw ofertę” znikają razem z wdrożeniem nowej karty. Do czasu osobnej funkcji nowego akcesorium nie da się wystawić w panelu | użytkownik |
| 2026-12-15 | Merchant Center jak dziś: tytuł przy każdym kolorze i przełącznik „Dodaj do Merchant Center”. Zmiana tytułu oferty zmienia tytuł Merchant Center, nie odwrotnie (P9) | użytkownik |
| 2026-12-15 | „Inne informacje” zostają w nowej karcie. Okres gwarancji i pasujące kategorie pominięte (P10) | użytkownik |
| 2026-12-15 | „Kopiuj do pozostałych kolorów” kopiuje tytuł dosłownie. Pole z cudzą nazwą koloru dostaje uwagę „popraw kolor” (K15) | użytkownik |
| 2026-12-15 | Błędne dane po częściowej publikacji poprawia się w karcie modelu: „Popraw” otwiera właściwy etap z odblokowanym tylko błędnym polem. Zastępuje pole w wyniku publikacji z makiety D | użytkownik |
| 2026-12-15 | Wersje robocze w osobnej kolekcji `productDrafts`. `products` i `offers` powstają przy publikacji (P11) | użytkownik |
| 2026-12-15 | Po pierwszej udanej ofercie w sklepie widać wszystkie kolory z publikacji | użytkownik |
| 2026-12-15 | Surowe zdjęcia zostają w Storage po wystawieniu i można je pobrać w szczegółach produktu i w edycji zdjęć, jak dziś | użytkownik |
| 2026-12-15 | Etap Tytuł jak dzisiejszy formularz: pola wszystkich kolorów pod sobą, kopiowanie z pierwszego do pozostałych, osobna lista tytułów Merchant Center z przełącznikiem. Tytuł Merchant Center podąża za tytułem oferty do pierwszej ręcznej zmiany. Zastępuje układ z wariantu B | użytkownik |
| 2026-12-15 | „Inne informacje” jako pole wielolinijkowe | użytkownik |
| 2026-12-15 | Limit tytułu liczony z najdłuższym rozmiarem. Uwaga o cudzym kolorze nie blokuje | domyślna, przyjęta |
| 2026-12-15 | Usuwanie wersji roboczych i importów ze zdjęciami, bez modeli z powstałymi ofertami | domyślna, przyjęta |
| 2026-12-15 | Poprawka wspólnych danych trafia też do wystawionych ofert. „Zatrzymaj” i „Wznów publikację” | domyślna, przyjęta |
| 2026-12-15 | Blokada należy do osoby, 10 minut, bez „Przejmij” | domyślna, przyjęta |
| 2026-12-15 | Licznik „Wersje robocze” na stronie głównej zamiast liczników etapów | domyślna, przyjęta |
| 2026-12-15 | Próg podziału 3 minuty, do dostrojenia przy odbiorze. JPEG, PNG, WebP do 30 MB, bez HEIC | domyślna, przyjęta |
| 2026-12-15 | Przeglądarka wysyła zdjęcia wprost do Storage (podpisany adres, CORS na zasobniku) | domyślna, przyjęta |
| 2026-12-15 | Kolekcje `photoImports` i `draftPhotos` obok `productDrafts`. Bez nowego pola w `products`. Bez nowych zależności npm | domyślna, przyjęta |
| 2026-12-15 | Spec i makieta D z poprawkami zaakceptowane | użytkownik |
| 2026-12-16 | Import opisu, w którym specyfikacja jest w jednym polu z innym tekstem: całe pole przechodzi, z ostrzeżeniem. Propozycja automatycznego wycinania wierszy odrzucona | użytkownik |
| 2026-12-16 | „Wgraj gotowe” dla zdjęcia AI zrobionego poza panelem, w miejscu na zdjęcia AI. Robi to K2, nie F5 | użytkownik |
| 2026-12-16 | Marka, kod i kolory do zmiany w karcie („Zmień”) tylko do pierwszego „Wystaw” | użytkownik |
| 2026-12-16 | Kolor, który wystawiony model o tej samej marce i kodzie już ma, zablokowany także jako osobny model | użytkownik |
| 2026-12-16 | Zdjęcia wersji roboczych w Storage mogą być publicznie czytelne | użytkownik |
| 2026-12-17 | Przełącznik „Bez marki” przy marce (import i „Zmień”): ukrywa pole i zapisuje markę „bez marki”, tę samą wartość co w parametrze Allegro i w starych produktach. Model bez marki rozpoznaje się po samym kodzie. Zapis tekstu zastąpiony niżej | użytkownik (odbiór) |
| 2026-12-17 | Marka i kod producenta przechodzą z importu do etapu Dane podstawowe (pola na górze, autozapis, do pierwszego „Wystaw”, tylko do odczytu w wersji z nowym albo odłożonym kolorem), bo osoba od zdjęć ich nie zna. Import zostaje przy kolorach i zdjęciach. Kod jest wymagany (blokuje „Gotowe” i publikację), marka nie (ok. 107 z 483 produktów jej nie ma). Do czasu kodu model nazywa się „Model #” i 6 znaków id wersji roboczej. Marka naszego produktu i parametr Allegro „Marka” są niezależne. Zmiana marki albo kodu nie cofa „Gotowe”. „Zmień” zmienia tylko kolory. Odłożenie koloru bez kodu odmowa. Zastępuje decyzje z 2026-12-10 (dane identyfikujące podaje osoba od zdjęć) i z 2026-12-16 („Zmień” zmienia markę i kod) | użytkownik |
| 2026-12-17 | Wykrywanie istniejącego modelu przechodzi z importu do karty: po wpisaniu kodu podpowiedź ze zdjęciem i „Dołącz jako nowy kolor” (do wystawionego modelu: zmiana wersji na miejscu w wersję z nowym kolorem, do innej wersji roboczej: przeniesienie kolorów i zdjęć, bieżąca usuwana). Bez decyzji „Gotowe” w Danych podstawowych zablokowane, „To osobny model” zapisuje potwierdzenie ważne dla bieżącego klucza. Sam `legacyProducts` to ostrzeżenie. Import niczego nie łączy. Zastępuje decyzję z 2026-12-10 o podpowiedzi dołączenia przy imporcie | użytkownik |
| 2026-12-17 | „Bez marki” tylko ukrywa pole i czyści markę, nie zapisuje tekstu „bez marki”. Pusta marka: klucz modelu z samego kodu, bez wiersza „Marka:” w poleceniach AI. Producent odpowiedzialny ustawia się przy „Gotowe” w Danych podstawowych, tylko gdy jest pusty (bez marki domyślny „Wolka24Hurt.eu”, z marką producent ostatniego modelu tej marki). Zastępuje decyzję z 2026-12-17 o zapisie marki „bez marki” (usuwa błąd, który wpisywał ten tekst do marki produktu, podpisu oferty, `{marka}`, poleceń AI i statystyk) | użytkownik |
| 2026-12-17 | W imporcie każde wgrane zdjęcie ma przycisk „Usuń” na kafelku, nie tylko przez zaznaczenie | użytkownik (odbiór) |
| 2026-12-17 | Cena sugerowana w Danych podstawowych to „Cena w sklepie stacjonarnym” (POS), wpisywana ręcznie. Ceny sklepu i Allegro w Wystawieniu wpisują się same jako cena zakupu × 2,73 zaokrąglona jak „Cena docelowa” (do 5 zł minus 1 gr), dopóki nikt ich nie zmienił ręcznie. Pola POS w Wystawieniu nie ma. „Podgląd oferty” usunięty. Zastępuje wcześniejszą decyzję z tego dnia o automatycznej cenie sugerowanej i decyzję z 2026-12-10 „Cena sugerowana wpisuje się tylko do ceny POS” | użytkownik (odbiór) |
| 2026-12-17 | W całym panelu przyciski, pola, selecty, comboboksy i przełączniki mają jedną wysokość 32 px (`sm` z shadcn) i tekst 14 px (na wąskim ekranie 16 px, żeby iPhone nie przybliżał). Panel bierze je z `src/components/admin/ui`, sklep zostaje bez zmian | użytkownik (odbiór) |
| 2026-12-17 | Wysokości pól przyjęte. Rozwijane listy w panelu (selecty, comboboksy, menu, popovery) mają kolor karty, element po najechaniu zostaje niebieski. Lista selecta ma szerokość pola, dłuższa opcja się zawija. Wyjątek: małe pole koloru w imporcie ma szerszą listę | użytkownik (odbiór) |
| 2026-12-17 | Karta „Parametry”: parametry w dwóch kolumnach obok siebie (na wąskim ekranie w jednej), nazwa nad polem, „(opcjonalny)” w nawiasie obok nazwy. Pola zajmują szerokość kolumny, a przycisk czyszczenia i jednostka stoją za polem, w miejscu zarezerwowanym w każdym wierszu, więc prawe krawędzie pól są w jednej linii | użytkownik (odbiór) |
| 2026-12-17 | Tooltipy w panelu mają tło i tekst karty (`bg-card`, `text-card-foreground`) i obramowanie w kolorze primary. Bez strzałki: strzałka Radix to wypełniony SVG bez linii obramowania, więc z ramką wyglądałaby na uciętą; popovery i listy panelu też nie mają strzałek. Dymek stoi 4 px od elementu. Sklep zostaje bez zmian | użytkownik (odbiór) |
| 2026-12-17 | Dolne paski karty, poprawki i importu mają tło i tekst karty (`bg-card`, `text-card-foreground`) zamiast niebieskiego koloru popupów i obramowanie w kolorze primary. Nakładka „Upuść tutaj…” w imporcie też ma tło karty, ale zostaje przy przerywanej ramce `border-ring` jako stan przeciągania. Cienie bez zmian | użytkownik (odbiór) |
| 2026-12-17 | Opcjonalny parametr bez wartości nie jest wysyłany do Allegro, bez „brak” i innych wypełniaczy. Każda wysłana wartość pochodzi z listy Allegro dla tego parametru. Model bez drugiego koloru nie ma parametru „Kolor dodatkowy” (w kategoriach obuwia jest opcjonalny, a słownik nie zna „brak”) | użytkownik (odbiór) |
| 2026-12-17 | Po „Wystaw” karta nie zostaje na wyniku publikacji, tylko od razu otwiera następny otwarty model, w tej samej kolejności co „Następny: …”. Wynik zgłasza wskaźnik „Akcje w tle” i komunikat na końcu akcji z odnośnikiem do wyniku w karcie modelu. Model z nieudaną publikacją zostaje na liście otwartych modeli i po otwarciu pokazuje wynik z „Ponów” i „Popraw”. Ekran wyniku zostaje przy ostatnim modelu i po wejściu z komunikatu, wskaźnika albo listy | użytkownik (odbiór) |
| 2026-12-17 | Wpis Merchant Center koloru, gdy nie powstała żadna oferta Allegro modelu i żaden rozmiar nie jest już w toku, kończy się od razu błędem danych („Popraw dane”) zamiast ponawiania przez ok. 6 minut z blokadą karty. Komunikat blokady w czasie publikacji podpowiada „Zatrzymaj” w wyniku publikacji | użytkownik (odbiór) |
| 2026-12-17 | Pola opcjonalne nie mają sztucznej wartości „brak”, „bez”, „nie dotyczy” i podobnych, dodanej tylko po to, żeby coś było wybrane. Pole zostaje puste, a obok stoi przycisk czyszczenia (X). Dotyczy m.in. gwarancji w „Wystawieniu”: lista podaje tylko gwarancje z konta Allegro, bez gwarancji oferta jej nie wysyła. Pola wymagane („Dostawa”, „Zwroty”, „Reklamacje”) też nie mają pustej pozycji. Wartości ze słownika Allegro wybierane świadomie zostają | użytkownik (odbiór) |
| 2026-12-18 | Import dzieli zdjęcia także po wyglądzie (rozkład kolorów, bez AI), nie tylko po przerwie 3 minut. Na produkcji sesja 6 modeli robiona bez przerw (najdłuższa 86 s, przerwy w obrębie modelu do 67 s) dała jeden model, a żaden próg czasu jej nie rozdziela. Na trzech sesjach właściciela (201 zdjęć, 24 kolory) reguła znalazła 22 granice z 24, z jednym zbędnym podziałem. AI do grupowania odrzucone na razie (koszt każdego importu). Zastępuje „grupowanie po czasie (bez AI)” z planu | użytkownik |

## 6. Pytania P1–P13

Wszystkie rozstrzygnięte, decyzje są w §5: P1–P6 z 2026-12-10, P7–P13 i K15 z 2026-12-15. Otwartych pytań nie ma. Rzeczy do sprawdzenia w trakcie wdrożenia, które nie zmieniają przepływu, są w [implementation.md](implementation.md) (sandbox Allegro w K1, CORS Storage w K2).

## 7. Obecny kod: pola i luki

Pełny przegląd z numerami linii: [przeglad-logiki.md](przeglad-logiki.md). Stan kodu na 2026-12-15 (`main` z F9).

### Gdzie co jest

| Co | Gdzie |
|---|---|
| Formularz „Wystaw ofertę” | `src/modules/offers/components/forms/PostOfferForm.tsx`, strona `src/app/admin-panel/offers/create/[id]/page.tsx` |
| Publikacja modelu | `src/modules/offers/server/post-offer.ts` |
| Oferta jednego rozmiaru po wystawieniu | `createSizeOffer` i `updateSizeOffers` w `src/modules/offers/server/allegro/sizeOffers.ts` |
| Żądanie do Allegro | `server/allegro/{productOffer,productContent,parameters,saleTerms}.ts`, opis: `src/modules/offers/allegroOffers.ts`, `external.id`: `src/modules/offers/externalId.ts` |
| Wywołania `/sale/product-offers` | `server/allegro/offers.ts`, klient `src/integrations/allegro/client.ts` |
| Edycja po wystawieniu | `server/edit-offer.ts` (ceny, dostępność, oferta), `server/product-content.ts` (zdjęcia, opis, parametry) |
| Merchant Center | `server/gmc/{sync,offerProducts}.ts` |
| Produkty, kategorie, tabele, pliki | `src/modules/catalog/{schemas,actions}.ts`, `server/{service,queries,files}.ts` |
| Nazwa koloru | `getColorVariantName` w `src/modules/catalog/colorVariants.ts` |
| Stare ekrany | `src/app/admin-panel/(assortment)/create-products/*`, `src/modules/catalog/components/create-products/*` |
| Akcje w tle | `src/server/background-actions`, `src/modules/background-actions`, opis w `docs/architecture.md` |

Ścieżki `server/…` bez modułu są w `src/modules/offers`.

### Pola z obecnego formularza

| Dziś | W nowym przepływie |
|---|---|
| kolory | import |
| marka, kod producenta | Dane podstawowe (§2) |
| ceny, tabela rozmiarów, dostępność | Dane podstawowe, Wystawienie |
| kategoria główna | wynika z wybranej kategorii (`categories.rootCategory`). Jest potrzebna do parametrów Allegro |
| zdjęcie poglądowe (`samplePhoto`) | pierwsze zdjęcie pierwszego koloru. Używają go listy w panelu |
| producent odpowiedzialny, cechy, inne informacje | Parametry (§2) |
| tytuł Merchant Center | Tytuł (§2) |
| „Dodaj do Merchant Center” | Tytuł (§2) |
| EAN | wyłączony także dziś |
| SKU | nadawany automatycznie przy pierwszej publikacji, raz na kolor |
| okres gwarancji, pasujące kategorie | pominięte. Stare dane zostają w bazie |

Obecne ograniczenia do zachowania: marka i kod do 32 znaków, nazwa tabeli rozmiarów do 32 znaków, cena sugerowana większa niż cena zakupu (dziś sprawdza to tylko formularz, ma też serwer).

### Luki i co z nimi

Numery jak w przeglądzie. K1 i K2 to części wdrożenia (§13).

| # | Luka | Rozwiązanie | Część |
|---|---|---|---|
| 1 | Publikacja to jedno długie żądanie, bez postępu i wznowienia | akcja w tle F9, jeden element na ofertę | K1 |
| 2 | Identyfikatory ofert zapisują się dopiero po całym kolorze | zapis od razu po każdej ofercie, tylko jej pola | K1 |
| 3 | `creationStage: "done"` po pierwszym kolorze | po pierwszej udanej ofercie, razem z `offersIds` i `SKU` wszystkich kolorów | K1 |
| 4, N3, N4 | Stan 0 zabroniony tylko w przeglądarce, jedna dostępność dla wszystkich kolorów, serwer nic nie sprawdza | dostępność osobno dla koloru, sprawdzenie na serwerze, elementy tylko dla stanu większego niż 0 | K1 |
| 5 | Dwa kolory o tej samej nazwie mieszają zdjęcia, SKU i oferty | odmowa przy publikacji (K1) i w imporcie (K2) | K1, K2 |
| 6 | `parseSignature` źle czyta kolor ze spacją | poza F1. Nowe oferty mają `productId`, więc publikacja jej nie używa | – |
| 7 | Oferta tworzona po zwiększeniu stanu bez sprawdzenia duplikatu, VAT, faktury i ceny rozmiaru | jedna wspólna operacja dla publikacji, ponowienia i zmiany stanu (§4) | K1 |
| 8 | Literówka w marce nie zostanie wykryta: powstanie osobny model | założenie, nie błąd. Przy dołączaniu zostaje pisownia istniejącego modelu | K2 |
| 9 | Numer zdjęcia spoza zakresu wstawia zdjęcie rozmiarówki albo `undefined` | sprawdzenie na serwerze przed publikacją i w brakach etapu Opis | K1, K2 |
| 10 | Sklep rozpoznaje zalety po ✅, a opis sprzedażowy po `<h2>` (`src/modules/catalog/productInfo.ts`) | bez zmian w kodzie. Wymaganie dla poleceń F4 | F4 |
| 11 | `{kolor}` nie odmienia się | zmienne tylko w specyfikacji (§2) | K2, F4 |
| 12, N12 | Nowa tabela rozmiarów trafia na Allegro dopiero przy edycji, a oferta bez niej powstaje po cichu | okno tworzy tabelę u nas i na Allegro naraz (K2), publikacja bez tabeli na Allegro jest zablokowana (K1) | K1, K2 |
| N1, N2 | Ponowienie nadaje nowe SKU i tworzy drugi komplet ofert | SKU raz, zapisany przed pierwszym wywołaniem Allegro | K1 |
| N5 | Odpowiedź 202 nie jest śledzona | bez zmian (Q2), notatka w `docs/NOTES.md` zostaje | – |
| N6 | Tytuł z rozmiarem przekracza 75 znaków | limit liczony z najdłuższym rozmiarem (§2) | K1 |
| N7 | Zwrot nie tworzy oferty | bez zmian (Q4), „Ponów” na liście ofert | K2 |
| N8 | „Zmień ceny” ostrzega o rozmiarze bez oferty | zapis bez ostrzeżenia | K1 |
| N9 | Cena sugerowana większa niż zakupu tylko w formularzu | reguła w schemacie etapu | K2 |
| N10 | Kolizja SKU przy awarii Redis | poza F1 (Q7), notatka w `docs/NOTES.md` | – |
| N11 | Merchant Center ma wpis na rozmiar | element akcji to kolor i wysyła wszystkie jego rozmiary | K1 |

## 8. Stany

Wszystkie są w makiecie D pod przełącznikiem „Stan”, chyba że napisano inaczej.

| Miejsce | Stany |
|---|---|
| Wystawianie | pusta lista, wersje robocze, niedokończony import, model edytowany przez kogoś innego, model w trakcie publikacji, nieudane oferty, usuwanie |
| Import | wgrywanie, błąd pliku (ponów albo usuń), po podziale, komplet danych, dwa kolory o tej samej nazwie |
| Zdjęcia | usuwanie tła, błąd obróbki, zdjęcie AI w trakcie i do akceptacji, nowe zdjęcia po dołączeniu koloru, brak zdjęcia używanego w opisie |
| Dane podstawowe | brak kodu, „Bez marki”, znaleziony istniejący model z „Dołącz” i „To osobny model” (§3), model tylko do odczytu, brak tabeli rozmiarów, puste pole, same zera, stany rozdzielone na kolory, dołączony kolor do potwierdzenia |
| Parametry, Tytuł, Opis | wzorzec AI z F0: brak, generowanie, propozycja, zaakceptowane, błąd, limit. Parametry także: brak producenta, lista producentów niedostępna. Tytuł także: nazwa innego koloru, za długi. Opis także: zmieniony parametr, brak zdjęcia o numerze, opis z innego modelu |
| Wystawienie | braki z odnośnikami, gotowe, kolor z samymi zerami, model z samymi zerami, kolor czeka na model, tabela bez odpowiednika na Allegro, zamiana producenta |
| Wynik | w toku, częściowa porażka, wymaga sprawdzenia, nic się nie udało, zatrzymana, oznaczona jako załatwiona, sukces. Poprawka w etapie jest pod Tytułem i Danymi podstawowymi („Poprawka po publikacji”). Wygląd i teksty akcji z [makiety F9](../F9-akcje-w-tle/mockup/akcje-d.html) |
| Zapis | zapisywanie, zapisano, błąd zapisu z ponowieniem, model zmieniony w innym oknie (bez makiety). Przy błędzie wpisane dane zostają na ekranie |
| Blokada | model tylko do odczytu z nazwą osoby |

Uprawnienia jak dziś: `panel.access`, role ADMIN i VERIFIED. Panel bez połączenia z Allegro odsyła do łączenia konta (`src/app/admin-panel/layout.tsx`), więc karta nie ma osobnego stanu „brak połączenia”. Gdy Allegro nie odpowiada, listy w Parametrach i Wystawieniu pokazują błąd z „Spróbuj ponownie”, a reszta karty działa.

## 9. Dane

`products` i `offers` zachowują obecny kształt. Praca w toku jest osobno, więc sklep, wyszukiwarka i synchronizacje jej nie widzą. Nowe są trzy kolekcje.

| Gdzie | Co | Kiedy znika |
|---|---|---|
| Firestore `photoImports/{id}` | import: osoba, grupy zdjęć z kolorem, karty modeli z kolorami i zdjęciami (starsze karty mogą mieć markę i kod, które przechodzą do wersji roboczej) | po zatwierdzeniu wszystkich modeli albo usunięciu |
| Firestore `productDrafts/{id}` | wersja robocza modelu bez samych zdjęć | po pełnym sukcesie publikacji albo usunięciu |
| Firestore `draftPhotos/{id}` | jedno zdjęcie: pliki, stan obróbki, źródło. Zapisują je import, karta, F1b i F5, każde osobno | razem z wersją roboczą |
| Firestore `products`, `offers` | jak dziś. Powstają przy kliknięciu „Wystaw”. Do pierwszej udanej oferty produkt nie ma `offersIds` i nie jest `done`, więc sklep go nie widzi | — |
| Storage `drafts/…` | surowe zdjęcie, podgląd i wersje po obróbce. Panel dostaje podpisane adresy odczytu, kod nie nadaje plikom publicznego dostępu. Zasobnik może mimo to pozwalać na odczyt bez podpisu i tak może zostać (decyzja z 2026-12-16) | razem z wersją roboczą |
| Storage `products/raw-photos/obuwie/{productId}`, `products/edited-photos/…` | kopia przy publikacji, w tym samym miejscu co dziś. Publiczne są tylko zdjęcia po obróbce | jak dziś |
| Redis `draft-lock:{id}` | osoba, która edytuje model albo import. TTL 10 minut, przedłużany zapisem | TTL |
| Redis `offer-create:{offerId}:{size}` | krótka blokada tworzenia oferty (§10) | po zapisaniu identyfikatora, TTL 5 minut |
| Przeglądarka, `localStorage` | otwarte modele (pasek kart) | gdy użytkownik je zamknie |

Surowe zdjęcia nie mają publicznych adresów także po wystawieniu. Pobieranie ZIP używa podpisanego linku i działa bez nich.

Szkic kontraktu (nazwy może doprecyzować fala 0 w K2, znaczenia nie):

```ts
const DraftPhoto = z.object({
  id: z.string(), importId: z.string().optional(), draftId: z.string().optional(),
  fileName: z.string(), takenAt: z.string(),                 // z EXIF albo data pliku
  rawPath: z.string().optional(), thumbPath: z.string(),     // zdjęcie AI nie ma surowego. thumbPath: JPEG, dłuższy bok 1024 px (wymaga tego F2)
  versions: z.array(z.object({ id: z.string(), path: z.string(), kind: z.enum(["cutout", "replaced", "ai"]) })),
  versionId: z.string().optional(),                          // wersja używana w karcie i w ofercie
  state: z.enum(["uploading", "processing", "ready", "failed"]), failure: z.string().optional(),
});
const DraftColor = z.object({
  id: z.string(), color: z.string(), shade: z.string().optional(), additionalColor: z.string().optional(),
  photoIds: z.array(z.string()),                             // kolejność = numery zdjęć w opisie
  title: z.string(),
  merchantTitle: z.string().optional(),                      // brak = taki jak title, wartość = zmieniony ręcznie
  stock: z.record(z.string(), z.number().int().min(0).nullable()).optional(), // gdy rozdzielone na kolory
});
const DraftSection = z.object({
  id: z.string(), kind: z.enum(["title", "text", "size"]),
  row: DescriptionRowSchema,                                 // obecny kształt, do products.description trafia bez zmian
  promptId: z.string().optional(),
});
const ProductDraft = z.object({
  revision: z.number().int(),                                // zapis ze starszą wersją jest odrzucany
  brand: z.string().max(32), manufacturerCode: z.string().max(32), // marka może być pusta, kod wpisuje się w Danych podstawowych
  modelKey: z.string(),                                      // znormalizowana marka i kod, bez marki sam kod (§3)
  separateModelKey: z.string().optional(),                   // klucz, dla którego potwierdzono „To osobny model”
  addsColorTo: z.string().optional(),                        // id produktu: wersja robocza tylko z nowym kolorem
  waitsForDraft: z.string().optional(),                      // kolor odłożony z innej wersji roboczej
  colors: z.array(DraftColor), basics: DraftBasics,          // ceny zakupu i sugerowana, tabela, wspólny stan
  categoryId: z.string().optional(), parameters: ProductParametersSchema,
  responsibleProducer: z.string().optional(), features: z.array(z.string()), otherInfo: z.string().max(128).optional(),
  description: z.array(DraftSection), descriptionBasis: ProductParametersSchema.optional(), // parametry, na których powstał opis
  offerSettings: DraftOfferSettings,                         // ceny, warunki, addToMerchantCenter
  doneStages: z.array(DraftStage),
  publication: z.object({ productId: z.string(), actionId: z.string(), offers: z.record(z.string(), z.object({ offerId: z.string(), SKU: z.string() })) }).optional(),
  updatedAt: z.string(), updatedBy: z.string(),
});
```

- Pusty stan to `null`, a 0 to świadomie wpisane zero. W `offers` zostaje obecny zapis tekstowy.
- **Autozapis** wysyła tylko zmieniony etap. Serwer sprawdza blokadę i `revision`.
- **Propozycje AI nie są w wersji roboczej.** Są w `aiProposals` ([F0](../F0-fundament-ai/spec.md)) z kluczem zawierającym id wersji roboczej. Do `productDrafts` trafia dopiero zaakceptowany wynik, zapisany zwykłym autozapisem etapu. Dlatego niezaakceptowany tekst nie może trafić do oferty.
- **Stan publikacji** nie jest kopiowany do wersji roboczej: postęp daje F9, a które oferty istnieją, mówi `offers.allegroOffersIds`. `publication` pamięta tylko identyfikatory nadane przed pierwszą próbą.
- **Braki i „Gotowe”** liczy jedna czysta funkcja na etap. Używa jej interfejs i serwer przed publikacją. Serwer dodatkowo sprawdza gotowe dane publikacji tą samą funkcją co stary formularz (K1).
- **Pliki.** Przeglądarka dostaje z akcji podpisane adresy zapisu (15 minut, jeden typ i najwyżej 30 MB na plik), wysyła plik i podgląd wprost do Storage, po czym potwierdza. Serwer sprawdza, że plik istnieje. Bez F1b wersją do użycia jest samo surowe zdjęcie.
- **Nowe kolekcje** nie wymagają indeksów złożonych. Reguły Firestore dla przeglądarki bez zmian: dostęp tylko z serwera.

## 10. Wywołania zewnętrzne

Kształt żądań zostaje. Testy tylko na sandboxie.

| Kiedy | Co | Uwagi |
|---|---|---|
| Parametry | kategorie i parametry Allegro, producenci odpowiedzialni | obecne odczyty |
| Tabela rozmiarów | zapis u nas i na Allegro w jednej operacji | odmowa Allegro: tabela zostaje u nas, okno pokazuje powód i „Ponów”, a publikacja jest zablokowana |
| Wystawienie | warunki dostawy, zwrotów, reklamacji i gwarancji | obecne odczyty |
| Publikacja | `POST /sale/product-offers`, jedno wywołanie na kolor i rozmiar ze stanem większym niż 0. Tworzy też produkt w katalogu | 3 kolory × 5 rozmiarów = 15 elementów akcji |
| Publikacja, sprawdzenie po nieznanym wyniku | `GET /sale/offers?external.id=…` (w dokumentacji Allegro) | gdy w bazie nie ma identyfikatora |
| Publikacja | Merchant Center, jeden element na kolor, w nim jeden wpis na rozmiar. Rozmiar ze stanem 0 idzie jako niedostępny | błąd nie cofa ofert Allegro |

**Publikacja przez F9.** „Wystaw” robi po kolei: sprawdzenie braków → nadanie identyfikatorów i SKU, zapis w wersji roboczej → kopia zdjęć → zapis `products` i `offers` → zlecenie akcji. Każdy krok można powtórzyć bez skutków ubocznych, więc drugie kliknięcie po awarii zaczyna od miejsca przerwania.

| Odpowiedź przy tworzeniu oferty | Co się dzieje |
|---|---|
| 201, 202 | identyfikator zapisany od razu, element udany |
| 429, brak ważnego tokenu, oferta tego rozmiaru właśnie powstaje w innym miejscu | na pewno się nie wykonało: następna próba po 1 i 5 minutach |
| 400–422 z powodem | błąd danych: powód z Allegro i „Popraw” do właściwego pola |
| brak odpowiedzi, przekroczony czas, 5xx | wynik nieznany: przed następną próbą panel szuka zapisanego identyfikatora, a potem oferty po `external.id`. Znaleziona jest podłączana, nie tworzona drugi raz |
| nie da się też sprawdzić | „Wymaga sprawdzenia”: link do Allegro i pole na numer oferty. Serwer przyjmuje numer tylko, gdy oferta ma właściwe `external.id` |

Nowych płatnych usług w F1 nie ma. Koszty AI i usuwania tła opisują F0, F1b i F2–F5. Jedna sesja (50 surowych zdjęć po 8 MB) to ok. 0,4 GB w Storage, które zostaje, jak dziś.

## 11. AI

F1 buduje miejsca na AI, a same akcje powstają w F1b i F2–F5. **Cały przepływ musi działać bez AI**: każde pole da się wypełnić ręcznie, a przycisku nie widać, dopóki jego funkcja nie istnieje.

| Miejsce | Funkcja | Ustalone w makiecie |
|---|---|---|
| Usuwanie tła | F1b | startuje samo, złe wycięcie podmienia się plikiem, a „Przywróć” wraca do wycięcia automatycznego. Bez „Wytnij ponownie” (decyzja w [F1b](../F1b-usuwanie-tla/spec.md), 2026-12-16) |
| Parametry i cechy | F2 | propozycje i dowolna liczba pytań o to, czego nie widać na zdjęciach |
| Tytuł | F3 | kilka propozycji dla każdego koloru. Kopiowanie między kolorami działa bez AI i jest dosłowne |
| Opis | F4 | polecenia: Opis sprzedażowy, Specyfikacja, Zalety produktu, własne. „Wygeneruj teksty” dla całości |
| Zdjęcia | F5 | miniaturka i zdjęcie w użyciu, porównanie z oryginałem |

Wynik AI zawsze czeka na akceptację. Teksty ręczne i zaimportowane jej nie wymagają.

## 12. Kryteria akceptacji

W nawiasie część wdrożenia (§13), która za kryterium odpowiada. „Część K1” to nie kryterium K1.

**Import** (część K2)
- [ ] K1. Upuszczenie wielu zdjęć dzieli je na grupy po czasie wykonania i wyglądzie. Każde wgrane zdjęcie od razu idzie do obróbki (bez F1b: jest od razu gotowe).
- [ ] K2. Po odświeżeniu strony import ma te same zdjęcia, grupy i wpisane dane.
- [ ] K3. Przeciągnięcie koloru na inny łączy je w model. „To ten sam kolor” scala grupy w jedną, w kolejności zdjęć. Obie czynności da się cofnąć i wykonać bez przeciągania.
- [ ] K4. Zatwierdzić można tylko modele z kolorem każdej grupy i wgranymi zdjęciami, bez marki i kodu. Reszta zostaje w imporcie. Każda zatwierdzona karta daje nową wersję roboczą, import niczego nie dołącza. Marka i kod wpisane w niedokończonym starym imporcie przechodzą do wersji roboczej.

**Karta modelu** (część K2)
- [ ] K7. „Gotowe” jest nieaktywne, dopóki brakuje wymaganego pola. Lista braków prowadzi do pola.
- [ ] K8. Zmiana zapisuje się sama. Błąd zapisu jest widoczny i nie kasuje wpisanych danych.
- [ ] K9. Druga osoba widzi model tylko do odczytu i nie może nadpisać zmian, także wysyłając zapis bezpośrednio na serwer. Zapis ze starszego okna tej samej osoby też jest odrzucany.
- [ ] K38. Marka i kod w Danych podstawowych i kolory w „Zmień” są do poprawy do pierwszego „Wystaw”, ze sprawdzeniami z importu. Potem, a także w wersji z nowym kolorem albo odłożonym, serwer odmawia zmiany marki i kodu. Zmiana marki albo kodu nie cofa „Gotowe” i przechodzi na kolory odłożone z modelu.
- [ ] K5. Kod „TR-90” i „tr 90” jest rozpoznany jako ten sam model (z tą samą marką, bez marki i z inną wielkością liter w marce). Każdy wiersz tabeli z §3 ma test. Znaleziony model pokazuje podpowiedź w Danych podstawowych, a „Gotowe” jest zablokowane do decyzji („Dołącz”, zmiana kodu albo „To osobny model”). Potwierdzenie przestaje obowiązywać po zmianie marki albo kodu. Samo `legacyProducts` to ostrzeżenie bez blokady.
- [ ] K6. Dołączenie do wystawionego modelu zmienia wersję na miejscu w wersję z nowym kolorem (dane modelu z produktu, Parametry i Opis gotowe, stan zerowany, odmowa dla koloru, który już jest). Dołączenie do innej wersji roboczej przenosi kolory i zdjęcia i usuwa bieżącą w jednej transakcji, z odmową dla edytowanej przez kogoś innego i wysłanej do publikacji. Dwie osoby dołączające jednocześnie nie tworzą dwóch wersji roboczych tego samego modelu bez świadomej decyzji.
- [ ] K10. Dołączenie koloru cofa „Gotowe” w Zdjęciach, Danych podstawowych i Tytule.
- [ ] K39. Pusty kod blokuje „Gotowe” w Danych podstawowych, a pusta marka niczego nie blokuje. „Bez marki” nie zapisuje tekstu. Model bez kodu nazywa się „Model #” z 6 znakami id. Polecenia AI pomijają wiersz „Marka:” przy pustej marce. Odłożenie koloru bez kodu jest odrzucane.

**Zdjęcia i dane podstawowe** (część K2)
- [ ] K11. Zdjęcie można dodać, usunąć, przenieść do innego koloru i ustawić w kolejności. Usunięcie i przeniesienie da się cofnąć.
- [ ] K37. Zdjęcie AI wgrane przez „Wgraj gotowe” trafia do oferty bez zmian w pliku, z `isAiCoCreated`, i nie przechodzi przez usuwanie tła.
- [ ] K12. Puste pole liczby par blokuje „Gotowe”, a 0 nie.
- [ ] K13. Nowa tabela rozmiarów po dodaniu jest wybrana, ma wpisaną charakterystykę i istnieje na Allegro.

**Parametry, tytuł, opis** (część K2)
- [ ] K14. Parametry są identyczne w ofertach wszystkich kolorów, poza kolorem.
- [ ] K15. „Kopiuj pierwszy tytuł do pozostałych” wpisuje ten sam tytuł i pokazuje „Popraw kolor” tam, gdzie tytuł zawiera nazwę innego koloru modelu. Uwaga nie blokuje. Tytuł dłuższy niż limit z §2 blokuje „Gotowe”.
- [ ] K16. Sekcję można wstawić w dowolnym miejscu, przestawić i usunąć. Rozmiarówki nie da się usunąć ani edytować. Układu z dwoma tekstami nie ma.
- [ ] K17. Numer zdjęcia, którego nie ma któryś kolor, blokuje „Gotowe” i publikację. Serwer też ją odrzuca (serwer: część K1).
- [ ] K18. Zmiana parametru po napisaniu opisu cofa „Gotowe” w Opisie i pokazuje starą i nową wartość. Teksty i Tytuł się nie zmieniają.
- [ ] K19. Import opisu przenosi teksty, układ i numery zdjęć, bez tytułu, osobnej specyfikacji i rozmiarówki. Specyfikacja połączona w jednym polu z innym tekstem przechodzi z ostrzeżeniem. Import nie wymaga akceptacji i da się go cofnąć.
- [ ] K20. Niezaakceptowana propozycja AI nigdy nie trafia do oferty, a pusta sekcja tekstowa blokuje „Gotowe”.
- [ ] K31. Brak producenta odpowiedzialnego blokuje „Gotowe” w Parametrach. Producent spoza konta Allegro jest zamieniany na domyślnego, a Wystawienie mówi o tym przed publikacją.
- [ ] K32. Zmiana tytułu oferty zmienia tytuł Merchant Center tego koloru, dopóki nie zmieniono go ręcznie, a odwrotnie nigdy. Przy wyłączonym „Dodaj do Merchant Center” wpisy nie powstają.

**Publikacja** (część K1, karta i wynik: część K2)
- [ ] K21. Powstają oferty tylko dla rozmiarów ze stanem większym niż 0. Model z samymi zerami nie daje się wystawić.
- [ ] K22. Publikacja trwa po zamknięciu karty przeglądarki.
- [ ] K23. Gdy część ofert się nie uda, utworzone mają zapisane identyfikatory, a ponowienie tworzy tylko brakujące. Przerwanie zadania w dowolnym momencie, dwa kliknięcia „Wystaw” i jednoczesna zmiana stanu nie tworzą duplikatów.
- [ ] K24. Dokumenty `products` i `offers` oraz żądanie do Allegro mają ten sam kształt co przed częścią K1, poza poprawkami z §7. Sprawdza to test porównawczy.
- [ ] K25. Błąd Merchant Center nie cofa ofert Allegro i jest widoczny w wyniku. Wpis nie powstaje, dopóki model nie jest w sklepie.
- [ ] K26. Po pierwszej udanej ofercie model jest `done`, a w sklepie widać wszystkie jego kolory z dostępnym rozmiarem. Wersja robocza znika dopiero po pełnym sukcesie (część K2).
- [ ] K27. Kolor odłożony albo dodawany do wystawionego modelu ma zablokowane parametry i opis. Odłożonego nie da się wystawić przed modelem (część K2).
- [ ] K33. Dwa kolory o tej samej nazwie, tabela bez odpowiednika na Allegro i tytuł za długi z rozmiarem zatrzymują publikację na serwerze, zanim powstanie pierwsza oferta.
- [ ] K34. „Popraw” otwiera właściwy etap z odblokowanym błędnym polem. Po zapisaniu i „Ponów” oferta powstaje z poprawioną wartością, a wspólna poprawka trafia też do ofert już wystawionych (część K2).
- [ ] K35. „Wystaw” po przerwaniu w dowolnym kroku daje ten sam produkt, te same oferty i te same SKU.

**Po wystawieniu (§4)**
- [ ] K28. Zmiana stanu z 0 na większy tworzy ofertę raz, z tą samą ceną, VAT i fakturą co pierwsze wystawienie. Przy błędzie stan zostaje (część K1), a lista ofert pokazuje „Brak oferty Allegro” i „Ponów” (część K2).
- [ ] K29. Strona produktu nie otwiera koloru z samymi zerami jako domyślnego, gdy inny jest dostępny. Na liście, w wyszukiwarce i w wyborze koloru takiego koloru nie widać, jak dziś (część K2).
- [ ] K30. Stare ekrany tworzenia produktów i „Wystaw ofertę” nie istnieją. Szczegóły produktu, edycja zdjęć, parametrów i opisu oraz edycja ofert działają bez zmian, także dla akcesoriów (część K2).
- [ ] K36. Surowe zdjęcia wystawionego modelu da się pobrać w szczegółach produktu i w edycji zdjęć (część K2).

## 13. Kolejność wdrożenia

Podział na agentów, pliki i prompty: [implementation.md](implementation.md).

| Krok | Co | Część |
|---|---|---|
| 1 | Publikacja przez F9 bez nowego interfejsu: jedna oferta na wywołanie, identyfikator zapisany od razu, SKU raz, sprawdzenie na serwerze, wspólne tworzenie brakującej oferty. Obecny formularz korzysta z nowej publikacji | **K1** |
| 2 | Moduł `drafts`: schematy, zapis, braki etapów, blokada, pliki | **K2** |
| 3 | Import: wgrywanie, podział po czasie, łączenie w modele. Wykrywanie istniejącego modelu i „Dołącz” są w karcie (krok 4) | **K2** |
| 4 | Lista wersji roboczych i karta z etapami bez AI, z marką i kodem w Danych podstawowych i wykrywaniem istniejącego modelu | **K2** |
| 5 | Wystawienie i wynik na publikacji z K1, poprawki w karcie | **K2** |
| 6 | Nowy kolor, odłożony kolor, lista ofert z „Ponów”, sklep, usunięcie starych ekranów | **K2** |

- K1 daje korzyść od razu: dzisiejsze przerwane publikacje przestają dublować oferty.
- F1b i F2–F5 wychodzą z gałęzi K2 i do niej wracają. Do `main` trafia całe wystawianie naraz.
- Kod makiety służy do odczytania zachowania. Nie przenosi się go do aplikacji.
- Nowe komponenty są wymienione w [plan-d.md](plan-d.md).
