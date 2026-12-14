# F1. Plan wariantu B

Status: makieta gotowa ([wystawianie-b.html](mockup/wystawianie-b.html)). Zmiany wprowadzone przy budowie są w §9.

## 1. Główna myśl

**Jedna sprawa naraz, praca na wyjątkach.** System porządkuje i wypełnia, ile może, a na ekranie stoi to, co wymaga decyzji. Przegląd całości nie znika: wraca w stałych momentach (po „Gotowe”, przed zatwierdzeniem importu) i jest dostępny jednym kliknięciem.

Zasada bezpieczeństwa: system nigdy nie pisze „sprawdzone”. Pisze, co sam zauważył, a za sprawdzone uznaje tylko to, co potwierdził człowiek.

## 2. Przebieg

### Anna (48 zdjęć)

Na ekranie jest jedna grupa, jej wszystkie zdjęcia i pytanie **„Co to jest?”**: „Ten sam kolor co poprzednio”, „Inny kolor tego samego modelu”, „Nowy model”, „Kolor wcześniejszego modelu”. Klawisze 1–4 i Enter.

| Grupa | Działanie | Kliki |
|---|---|---|
| g1 | pierwsza, więc od razu „Nowy model”: marka, kod, kolor, „Dalej” | 1 |
| g2 (dwa kolory) | podpowiedź „12 zdjęć, zwykle 6”. Klik w pierwsze zdjęcie beżowych, „Od tego zdjęcia inny kolor”. Dalej dwie grupy: odpowiedź, kolor, „Dalej” | 2 + 4 |
| g3, g4 (jeden kolor) | g3 „Nowy model”, „Dalej”. Przy g4 „Ten sam kolor co poprzednio”, scala i przechodzi dalej | 2 + 1 |
| g5 | „Inny kolor tego samego modelu”, „Dalej” | 2 |
| g6, g7 (zdjęcie w złej grupie) | klik w ostatnie zdjęcie g6, „Do następnej grupy”. Potem odpowiedź i „Dalej” przy obu | 2 + 4 |
| g8 (Lavora 15310) | „Nowy model”, „Wystaw tylko nowy kolor”, „Dalej” | 3 |
| Koniec | przegląd sesji otwiera się sam, „Zatwierdź 4 modele” | 1 |

Razem 22 kliki (większość to 1–4 i Enter), 8 pól tekstowych, 12 wyborów koloru.

### Marek (Lavora 14452, 3 kolory)

| Etap | Działanie | Kliki | Pola |
|---|---|---|---|
| Zdjęcia | kolor po kolorze: „Następny kolor” dwa razy, „Gotowe” | 3 | |
| Dane podstawowe | ceny, tabela, stany, „Gotowe” | 3 | 8 |
| Parametry | „Uzupełnij z AI”, odpowiedź na pytanie o platformę, „Zaakceptuj 8 propozycji”, „Gotowe” | 3 | 1 |
| Tytuł | „Zaproponuj tytuły”, wybór, „Kopiuj do pozostałych kolorów”, „Gotowe” | 4 | |
| Opis | „Wygeneruj opis”, czyta całość, „Zaakceptuj 4 sekcje”, „Gotowe” | 3 | |
| Wystawienie | cena Allegro i sklepu, „Wystaw” | 1 | 2 |
| Przejścia | Enter w oknie „Co dalej?” po każdym z 5 „Gotowe” | 5 | |

Razem 22 kliknięcia i 11 pól po otwarciu modelu.

## 3. Ekrany

**Wystawianie.** Lista podzielona według tego, co trzeba zrobić, nie tabela etapów:
1. **Wymaga poprawki:** nieudane oferty, błędy obróbki, cofnięte „Gotowe”.
2. **Do uzupełnienia.**
3. **Gotowe do wystawienia.**
4. **Trwa lub czeka:** publikacja w toku, kolor czekający na wystawienie modelu.

Wiersz: zdjęcia kolorów, model, „2 z 5 gotowe”, klikalne nazwy niegotowych etapów ze stanem, kto edytuje który etap i jeden przycisk z najbliższą sprawą, np. „Wpisz stan rozmiaru 44”, który otwiera od razu to pole. Filtr „Czeka na etap”. Nad listą niedokończone importy („22 zdjęcia, 2 sprawy, Dokończ”) i obszar na zdjęcia. Upuścić pliki można w dowolnym miejscu ekranu.

**Import.** Trzy części jednego okna:
- **Góra, zawsze widoczna:** postęp wgrywania i wycinania, „Sprawdzono 3 z 8 grup” i okładki grup ze stanem (niesprawdzona, gotowa, pominięta). Klik wraca do grupy. To tylko nawigacja, zdjęć się tu nie układa. Obok „Przegląd sesji”, „Cofnij”, „Dodaj zdjęcia”.
- **Środek:** wszystkie zdjęcia grupy w dużych kafelkach z godziną. Nad nimi „Poprzednia grupa” z jej **trzema ostatnimi** zdjęciami, bo błędy podziału leżą na granicy. Klik zaznacza, Shift zaznacza zakres. Działania: „Od tego zdjęcia inny kolor”, „Do poprzedniej grupy”, „Do następnej grupy”, „Przenieś do…”, „Powiększ”, „Usuń”. Przeciąganie na okładkę działa równolegle. Przy poprzedniej grupie jest „Przenieś tutaj”.
- **Prawa strona:** pytanie „Co to jest?”, potem tylko potrzebne pola. Ostatnio użyte marki są do kliknięcia. Komunikat o istniejącym modelu pojawia się pod kodem. „Dalej” wymaga odpowiedzi i danych, „Pomiń na razie” zostawia sprawę na później.

Żadna odpowiedź nie jest zaznaczona z góry. Podpowiedź o nietypowej liczbie zdjęć liczy się z liczby zdjęć w pozostałych grupach, bez AI.

**Przegląd sesji** (w tym samym oknie, dostępny zawsze, na końcu otwiera się sam): przyszłe modele, a w nich każdy kolor ze **wszystkimi** zdjęciami, nie tylko okładką. Klik w kolor wraca do grupy. Pola wyboru przy kompletnych modelach i „Zatwierdź 3 z 4 modeli”. Niekompletne mają nazwany brak i zostają w imporcie.

**Karta modelu: wybór etapu i modelu.** Treść etapu ma całą szerokość. U góry jest jeden przycisk: „Lavora 14452 · Parametry · 2 z 5 gotowe”. Otwiera okno **„Przejdź do”** (też Ctrl+K):
- sześć etapów tego modelu ze stanem i nazwanymi brakami,
- niżej inne otwarte modele, każdy z najbliższą sprawą, rozwijane do etapów,
- pole wyszukiwania: kod, marka albo etap. Znajduje też nieotwarte wersje robocze.

Dowolny etap tego modelu i najbliższa sprawa innego to 2 kliki. Otwarte modele mają „Zamknij kartę”.

**„Gotowe”.** Nie przenosi samo. Oznacza etap i otwiera to samo okno z tytułem „Co dalej?”: co zostało w tym modelu i w innych. Pierwsza niegotowa sprawa jest podświetlona, Enter ją otwiera, strzałki i klik wybierają inną, Escape zostawia na miejscu. Gdy czegoś brakuje, „Gotowe” jest niedostępne, a obok stoi „Zostały 2 sprawy: stan rozmiaru 38…” i „Pokaż następną”, które ustawia kursor w polu. Wyczyszczenie wymaganego pola cofa „Gotowe” i podaje powód.

**Zdjęcia.** Jeden kolor naraz, duże kafelki. Błędy obróbki na początku („Ponów”, „Podmień”, „Usuń”). Przełącznik ciemnego tła ujawnia resztki na krawędziach. Powiększenie pokazuje wycięte obok surowego. Kolejność: przeciąganie albo „W lewo”, „W prawo”, „Ustaw jako miniaturę”. Miniatura to pierwsze zdjęcie, jak w obecnej aplikacji. „Dodaj zdjęcie AI”, „Odłóż kolor”. Pasek „Gotowe” wypisuje nieobejrzane kolory i prowadzi do następnego, ale nie blokuje.

**Dane podstawowe.** Ceny i tabela rozmiarów, niżej stany: rozmiary w wierszach, jedna liczba „Wszystkie kolory”. Osobne stany to **wyjątek dla koloru**: „Inne stany ma: + biały, + czarny, + beżowy” dodaje kolumnę koloru. Jej pola pokazują szaro liczbę wspólną, dopóki ktoś nie wpisze innej. „Brak w dostawie” ustawia zera w całym kolorze. Usunięcie wyjątku przywraca stany wspólne. Przy zerze od razu „bez oferty”, pod tabelą liczba ofert i lista pominiętych.

**Parametry.** Trzy grupy: „Potrzebna odpowiedź” (pytania AI i puste wymagane), „Propozycje do sprawdzenia” (nazwa, wartość, „Zmień”, obok zdjęcia modelu), „Znane” (zablokowane, zwinięte). „Zaakceptuj propozycje” obejmuje tylko widoczne wartości, zdjęcia modelu stoją obok nich. „Popraw z AI” przyjmuje polecenie.

**Tytuł.** Jedno duże pole dla jednego koloru z trzema propozycjami i licznikiem. Pozostałe kolory to zwykły tekst pod spodem: podgląd tytułu po skopiowaniu, a po nim „skopiowany” lub „zmieniony osobno”. „Zmień” przenosi kolor do dużego pola. Wybór propozycji jest jej akceptacją. „Kopiuj do pozostałych kolorów” można cofnąć.

**Opis.** Jeden ciągły tekst, tak jak zobaczy go klient. Propozycje są oznaczone na marginesie. Klik w sekcję otwiera edycję, „Popraw z AI”, „Wygeneruj ponownie” i „Zaakceptuj”. Na górze „Zaakceptuj 4 sekcje”.

**Wystawienie.** Jedna kolumna, od decyzji do skutku: braki z odnośnikami, ceny trzech kanałów, warunki w jednym zdaniu z „Zmień” (ostatnio użyte), a potem **„Co się stanie”**: „Powstanie 15 ofert Allegro w 3 kolorach”, „Nie powstanie: rozmiar 38 we wszystkich kolorach”, sklep, Merchant Center. Kolory z rozmiarami jako krótkie zdania, przy każdym „Odłóż kolor”. Przycisk „Wystaw 15 ofert”.

**Wynik i śledzenie.** Na górze sprawy do rozwiązania: oferta, błąd i **wskazane pole do poprawy na miejscu**, „Popraw i ponów”. Innych danych nie da się zmienić. Obok „Ponów wszystkie nieudane (2)”. Niżej wiersz na kolor z rozmiarami i ich stanem (wystawiona, trwa, błąd, pominięta), sklep i Merchant Center. Na każdym ekranie w nagłówku jest licznik „Wystawianie 11 z 15”, który przy porażce zmienia się w „2 oferty do poprawy”. Po sukcesie karta się zamyka, a licznik zostawia potwierdzenie z odnośnikiem do ofert. Kto patrzy na wynik, widzi potwierdzenie z przyciskiem „Co dalej?”.

## 4. Gdzie są stany

| Ekran | Pokazanie |
|---|---|
| Wystawianie | przełącznik: pusty, przeciąganie, import, lista, ktoś edytuje. Przeciąganie także naprawdę |
| Import | wgrywanie i błąd pliku z przełącznika. Grupy, braki i zatwierdzenie całości lub części działają. Istniejące modele po wpisaniu kodu (TR-90, 15310, K-115) i z przełącznika |
| Zdjęcia | przełącznik sześciu stanów, podmiana i „Gotowe” naprawdę |
| Dane podstawowe | wszystko działa, przełącznik ustawia gotowe przypadki i nowo dołączony kolor („Stany przejęte ze wspólnych, sprawdź”) |
| Parametry, Tytuł, Opis | przełącznik siedmiu stanów AI, główna ścieżka naprawdę |
| Wystawienie | stany wynikają z danych, przełącznik wybiera przypadek |
| Wynik | w toku, sukces, porażka, ponawianie: z opóźnieniem i z przełącznika |
| Każdy etap | wspólny przełącznik zapisu i blokady w nagłówku karty |
| Sam nowy kolor | Lavora 15310: Parametry i Opis zablokowane i gotowe, wszystkie ceny podpowiedziane i edytowalne |

## 5. Walidacja: co nie działało i co zmieniłem

- **g2 może przejść niezauważona.** Trzy zabezpieczenia: podpowiedź o liczbie zdjęć, widoczne wszystkie zdjęcia grupy, przegląd sesji ze wszystkimi zdjęciami.
- **g6 nie ma nietypowej liczby zdjęć** (7), więc podpowiedź jej nie wykryje. Dlatego przy g7 widać trzy ostatnie zdjęcia g6, a obce zdjęcie można zabrać stamtąd jednym przyciskiem.
- **Osobne pytania o kolor i o model** dawały dwa przejścia przez grupy. Jest jedno pytanie z czterema odpowiedziami.
- **Enter mógł przeklikać grupy bez patrzenia.** Nic nie jest zaznaczone z góry, a „Dalej” wymaga koloru.
- **Nieznany kod zatrzymywał kolejkę.** Doszło „Pomiń na razie”.
- **Kolor z tą samą trójką w jednym modelu** blokuje „Dalej” i proponuje „Ten sam kolor”.
- **Samodzielne przejście po „Gotowe” zabierało przegląd.** Okno „Co dalej?” kosztuje Enter, ale pokazuje, co zostało.
- **Pełne rozdzielenie stanów** kazało pilnować wszystkich kolorów, gdy różni się jeden. Wyjątek dotyczy tylko jego.
- **Przerwane wgrywanie:** przeglądarka nie dokończy go po zamknięciu, więc import prosi o ponowne wskazanie brakujących plików. Dodane zdjęcia tworzą nowe grupy na końcu kolejki.

## 6. Decyzje i powody

- **Propozycja do decyzji użytkownika (poza makietą):** jeden przycisk na model, który uruchamia AI dla parametrów, tytułu i opisu. Oszczędza 2 kliki i czekanie, ale AGENTS.md §2 dopuszcza dziś akcje AI tylko przy polach.
- „Zaakceptuj” zbiorczo działa tylko wtedy, gdy wszystkie zatwierdzane wartości mieszczą się na ekranie. W przeciwnym razie zostaje akceptacja pojedyncza.
- Nic nie generuje się samo, także po zmianie parametru.
- „Gotowe” nie akceptuje propozycji AI. To osobne kliknięcie.
- Blokada dotyczy etapu (plan.md). W trakcie publikacji model jest tylko do odczytu.
- Kolor już wystawiony (identyczna trójka) nie ma przycisku „osobny model”. Można zmienić kolor, kod albo usunąć grupę.
- Odłożenie koloru wyjaśnia skutek i daje „Cofnij”. Ostatniego koloru nie da się odłożyć.

## 7. Słabe strony

- Anna klika więcej niż przy pracy na wszystkich zdjęciach naraz, a grupy widzi po kolei. Przy sesji przemieszanej wybiera model z listy.
- Dwa kolory w grupie o zwykłej liczbie zdjęć wykryje tylko człowiek. Podobne odcienie nadal łatwo przeoczyć.
- Etapów nie widać stale. Zmiana etapu to 2 kliki, nie 1.
- „Zaakceptuj propozycje” zachęca do akceptacji bez czytania.
- Okno „Co dalej?” może męczyć osobę, która zawsze idzie po kolei.

## 8. Nowe komponenty i ikony

Okno „Przejdź do / Co dalej?” (shadcn Command do dodania), okładki grup, kafelek z zaznaczaniem, pole z wartością przejętą, licznik publikacji, powiadomienie z „Cofnij”, Badge z base.css. Brak ikon nożyczek i uchwytu przeciągania, zamiast powiększenia `search`.

## 9. Zmiany z budowy

- Po odpowiedzi na „Co to jest?” pozostałe odpowiedzi się zwijają („Zmień odpowiedź”), żeby dane, komunikat i „Dalej” mieściły się na laptopie.
- „Następny kolor” przeniesiony do dolnego paska, bo pod zdjęciami zasłaniał go pasek „Gotowe”.
- „Cofnij” znika po następnej zmianie. Inaczej cofnięcie zabrałoby też późniejszą pracę.
- Pole z pytania AI nie zmienia miejsca podczas pisania.
- Propozycje AI w pasku braków to jedna sprawa („8 propozycji AI do sprawdzenia”), a nie osobna dla każdego pola.
- Po sukcesie „Co dalej?” nie otwiera się samo. Okno nad ekranem bez działania użytkownika przeszkadzałoby.
- „Co dalej?” sprawdzone: po „Gotowe” (klik albo Ctrl+Enter) wystarcza Enter. Escape, „Zostań tutaj” i klik w tło zostawiają w tym samym miejscu etapu, a okno nie otwiera się przy dalszych poprawkach.
- Wersja robocza z samym nowym kolorem ma kolor w nazwie („Lavora 15310, zielony”), bo kod jest taki sam jak modelu.

**Uproszczenia makiety:** wybór i podmiana pliku, „Dodaj zdjęcia” i „Dodaj zdjęcie AI” nie otwierają okna wyboru ani nie tworzą zdjęć. Przerwane wgrywanie i kilka istniejących modeli o tym samym kodzie nie są pokazane. Zapis jest udawany.
