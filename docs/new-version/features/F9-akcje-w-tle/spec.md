# F9. Akcje w tle

Status: **gotowa do implementacji**. Plan i makieta D zaakceptowane 2026-12-11. Instrukcja dla agentów: [implementation.md](implementation.md).
Makieta: [akcje-d.html](mockup/akcje-d.html), zasady w [mockup-plan.md](mockup-plan.md).

## 1. Cel i problem

Pracownik zleca akcję na wielu elementach i od razu zajmuje się czymś innym. Jedno miejsce pokazuje, co trwa, co się udało, co się nie udało i dlaczego, oraz pozwala ponowić nieudane.

F9 to dwie rzeczy: **zakładka** dla pracownika i **wspólny moduł**, z którego korzystają wszystkie funkcje ([AGENTS.md](../../AGENTS.md) §6). Pierwszym i najważniejszym użytkownikiem jest wystawianie ofert (F1), więc F9 powstaje przed F1 i F7.

**Poza zakresem:** generowanie tekstów i zdjęć przez AI (stan zostaje przy polu, wzorzec z F0), projekt grupowych etykiet (osobna funkcja), zmiany w starszych funkcjach (§9).

## 2. Pojęcia

| Pojęcie | Znaczenie |
|---|---|
| Akcja | jedno zlecenie, np. „Wystawianie: Sneakersy X” albo „Etykiety InPost”. Jeden wiersz na liście |
| Element | jedna oferta, zamówienie lub zdjęcie w akcji. Ma własny wynik |
| Grupa | opcjonalny podział elementów, np. kolor w wystawianiu |
| Zadanie automatyczne | uruchamiane przez system, np. nocne pobieranie danych. Na liście tylko po awarii |

## 3. Co widzi pracownik

### 3.1. Wskaźnik na każdej stronie panelu

- Stale w rogu, bo menu boczne jest domyślnie zwinięte. Pokazuje liczbę nieudanych i trwających akcji. Ta sama liczba nieudanych jest przy linku „Akcje w tle” w menu.
- Klik rozwija podgląd do 6 pozycji: nieudane i trwające wszystkich osób, potem moje ostatnio udane. Pod nimi link „Wszystkie akcje w tle”.
- Podgląd nie ma przycisków ponawiania. Pozycja prowadzi do akcji w zakładce.
- Kolejność pozycji nie zmienia się, dopóki podgląd jest otwarty. Akcja tylko z ostrzeżeniami ma nazwę „Wymaga uwagi”.

### 3.2. Komunikat o końcu

Dotyczy tylko moich akcji, gdy mam otwarty panel. Nie pojawia się w zakładce ani w karcie tego modelu, bo tam wynik już widać. Kilka komunikatów układa się jeden nad drugim.

| Wynik | Zachowanie |
|---|---|
| wszystko się udało | komunikat znika sam po 10 s, ale nie spod kursora ani fokusu. Ma przycisk wyniku, jeśli akcja go daje, np. „Pobierz etykiety” |
| coś się nie udało | zostaje do zamknięcia i ma link do akcji |

### 3.3. Zakładka „Akcje w tle”

Szkic pokazuje treść i kolejność. Wygląd i rozmieszczenie: makieta D.

```text
Akcje w tle                                          [ ] Tylko moje
[Wszystkie 9] [Nieudane 2] [Trwające 1] [Udane 6]
[Rodzaj: wszystkie v]   [Szukaj zamówienia lub oferty        ]

Nieudane
! Wystawianie: Sneakersy X          12 z 18      dziś 10:12, Anna
    Czarny
      5 rozmiarów       Allegro odrzuciło zdjęcie
                        [Popraw zdjęcia] [Ponów poprawione (5)]
    Biały
      Merchant Center   Brak odpowiedzi po 3 próbach            [Ponów]
    > Pokaż 12 udanych
                                              [Oznacz jako załatwione]
! Etykiety InPost                   10 z 12      dziś 9:42, Anna
    #1042   Zły numer telefonu                         [Popraw] [Ponów]
    #1057   Nie wiadomo, czy przesyłka powstała        [Otwórz InPost]
                             [Wykonało się] [Nie wykonało się, ponów]
    > Pokaż 10 udanych
    [Pobierz 10 etykiet] [Oznacz jako załatwione]

Trwające
o Wyróżnienia Allegro   [#####----] 14 z 30, 1 nieudane
                                    dziś 9:50, Ty           [Zatrzymaj]

Zakończone, ostatnie 7 dni
v Zmiana cen                        24 z 24      wczoraj, Anna
```

- Sekcje są zawsze w kolejności: nieudane, trwające, zakończone. „Zakończone” to akcje udane, „Załatwione ręcznie” i „Zatrzymane”. Zatrzymana akcja, która ma nieudane elementy, zostaje w „Nieudanych”, bo inaczej zatrzymanie ukryłoby błąd. Filtr „Udane” pokazuje tylko akcje w pełni udane.
- Nieudane elementy z powodami widać od razu, udane po rozwinięciu.
- **Wspólny powód.** Elementy z tym samym błędem danych i tym samym miejscem poprawki to jeden wiersz, np. „15 rozmiarów”, z przyciskami „Popraw…” i „Ponów poprawione (15)”. Ten sam powód w różnych miejscach, np. zły telefon w dwóch zamówieniach, to osobne wiersze. Przy szukaniu elementy są osobno.
- **Lista nie przestawia się podczas pracy.** Liczby i stany zmieniają się od razu, a akcja przechodzi do właściwej sekcji po „Ułóż listę”, zmianie filtra albo ponownym wejściu.
- Gdy wierszy z nieudanymi jest więcej niż 5, widać 5 i „Pokaż pozostałe”. Bez tego awaria Allegro przy 100 ofertach zasłoni resztę strony.
- Każdy widzi wszystkie akcje i może je ponawiać, zatrzymywać i oznaczać jako załatwione. Przy akcji jest autor.
- Akcja, która jeszcze trwa, jest tylko w „Trwających”, razem z licznikiem i powodami błędów. Nieudany element można ponowić bez czekania na koniec.
- Rodzaj i szukanie działają razem z filtrem stanu. Szukanie obejmuje elementy, np. numer zamówienia, sygnaturę lub nazwę modelu.
- Nazwa elementu prowadzi do zamówienia, oferty albo karty modelu.

### 3.4. Stany elementu i co można zrobić

| Stan | Co widać | Przyciski |
|---|---|---|
| czeka | „czeka” | – |
| w toku | „w toku” | – |
| ponawianie | „Brak odpowiedzi, następna próba za 5 min” | – |
| udany | link do wyniku | – |
| udany z ostrzeżeniem | skutek do załatwienia, np. „Włączone, ale odnowi się płatnie 18.12” | przycisk funkcji, np. „Ponów wyłączenie odnowienia” |
| nieudany, błąd danych | powód z usługi | „Popraw” (otwiera właściwe miejsce), „Ponów” |
| nieudany, błąd przejściowy | powód i liczba prób | „Ponów” |
| wymaga sprawdzenia | czego nie wiadomo i czym grozi powtórka | link do usługi, „Wykonało się”, „Nie wykonało się, ponów” z ostrzeżeniem o drugiej opłacie |
| pominięty | „zatrzymane przed rozpoczęciem” | „Uruchom pominięte” przy akcji |

- **„Ponów nieudane”** obejmuje błędy przejściowe. Nie rusza elementów „Wymaga sprawdzenia” ani błędów danych, bo te wymagają decyzji albo poprawki.
- **„Wykonało się” wymaga numeru**, gdy panel go potrzebuje: numeru przesyłki InPost przy etykiecie, numeru oferty Allegro przy wystawianiu. Bez niego nie da się pobrać etykiety ani połączyć oferty z modelem. Serwer sprawdza w usłudze, czy numer istnieje i dotyczy tego zamówienia albo tej sygnatury i rozmiaru, i dopiero wtedy zapisuje go tak, jak zrobiłaby to akcja. Gdy numer się nie zgadza albo usługa nie odpowiada, okno zostaje z wyjaśnieniem, a stan elementu się nie zmienia. Przy operacjach bez numeru (np. wyróżnienie) okna nie ma.
- **Ponowienie** zostaje w tej samej akcji: 10 z 12 zmienia się w 12 z 12. Zamówienie lub oferta są czytane na nowo, więc poprawka działa. Ustawienia wybrane przy zlecaniu zostają. Gdy akcja nie ma już sensu (np. zamówienie anulowane), element kończy się z powodem.
- **„Oznacz jako załatwione”** zdejmuje akcję z nieudanych i zapisuje, kto i kiedy to zrobił. Niczego nie wykonuje. Po rozwinięciu załatwionej akcji jej elementy nadal można ponowić.
- **„Zatrzymaj”** pomija tylko elementy, które czekają, także na następną próbę. Okno potwierdzenia mówi wprost: „Wykonane i będące w toku zostaną”.

### 3.5. Strona, z której wyszła akcja

Pokazuje ten sam stan co zakładka i te same możliwości ponowienia, np. karta modelu w F1. Elementów w trakcie nie da się wysłać drugi raz. „Popraw” w zakładce otwiera kartę modelu na właściwym etapie.

### 3.6. Zadania automatyczne

Trafiają na listę tylko po awarii, z autorem „System”. Powtarzająca się awaria tego samego zadania to jeden wpis z liczbą powtórzeń, który znika sam po udanym przebiegu. Dotyczy m.in. synchronizacji ofert i nocnych zadań. Wymaga to podłączenia każdego z nich do modułu. W pierwszej wersji: synchronizacja ofert, dostępność w Google Merchant Center i pobieranie zamówień z Allegro. „Ponów” uruchamia całe zadanie od nowa.

Wpis mówi o awarii całego zadania. Pojedyncze zamówienie zgubione przy udanym pobieraniu nadal widać tylko w logu (znany błąd w `docs/NOTES.md`, odłożony).

### 3.7. Stany strony

| Stan | Treść |
|---|---|
| brak akcji | „Nic nie działa w tle. Akcje z ostatnich 7 dni pojawią się tutaj.” |
| filtr bez wyników | „Brak nieudanych akcji” albo „Nic nie pasuje do filtrów” i „Wyczyść filtry” |
| błąd odczytu | „Nie udało się odczytać stanu akcji. Same akcje działają dalej.” i „Spróbuj ponownie” |
| równoczesne ponowienie | druga osoba widzi „Anna już to ponawia”, element uruchamia się raz |

## 4. Użytkownicy modułu

| Funkcja | Akcja | Element | Jak sprawdzić, czy już się wykonało |
|---|---|---|---|
| F1 publikacja | jedna na model, grupy = kolory | oferta rozmiaru na Allegro; osobno wpis koloru w Merchant Center | zapisany identyfikator, a gdy go brak, wyszukanie oferty na Allegro po sygnaturze (`external.id`, filtr jest w dokumentacji) i rozmiarze. Operacja powinna też sprawdzić, czy oferta się aktywowała, bo dziś panel tego nie wie |
| F1b usuwanie tła | jedna na import, autor = osoba wgrywająca | zdjęcie | plik wynikowy w Storage |
| F6 zestawy | jedna na zlecenie | propozycja zestawu | odczyt zestawów oferty |
| F7 wyróżnienia | jedna na zlecenie | oferta | opcje promowania oferty |
| Etykiety (później) | jedna na zlecenie | zamówienie | lista przesyłek InPost po dacie i telefonie odbiorcy. Po numerze zamówienia szukać się nie da (dokumentacja ShipX, 2026-12-11), więc wynik bywa niejednoznaczny |

**Merchant Center nie czeka na oferty Allegro.** Wpis prowadzi do sklepu, więc moduł nie potrzebuje zależności między elementami. Dziś kolejność jest odwrotna.

**Złe wycięcie tła to nie porażka.** „Nieudane” oznacza brak wyniku. Jakość ocenia pracownik w karcie modelu.

**Wystawianie wymaga zmian w F1**, bo obecny kod nie nadaje się wprost do wykonania po jednym elemencie:
- `postOffer` (`src/modules/offers/server/post-offer.ts`) tworzy po 4 rozmiary naraz i zapisuje identyfikatory dopiero po całym wariancie. Jeden element musi tworzyć jedną ofertę i od razu zapisać jej identyfikator.
- Rozmiary zapisują się do tego samego dokumentu, więc każdy zapisuje tylko swoje pole.
- Utworzenie oferty tworzy też produkt w katalogu Allegro. Trzeba sprawdzić na sandboxie, czy rozmiary wysłane równolegle nie utworzą kilku produktów. Jeśli tak, oferty jednego modelu idą po kolei.
- Wersja robocza znika dopiero, gdy wszystkie elementy się udały. „Oznacz jako załatwione” jej nie zamyka.

## 5. Strona techniczna

### 5.1. Podział odpowiedzialności

Silnik jest w `src/server/background-actions` (kolejka, próby, stany, blokady), a rejestr operacji, zakładka i wskaźnik w `src/modules/background-actions`. Podział wynika z reguły, że moduły zależą od siebie tylko w jedną stronę: funkcja zleca akcję silnikowi, a moduł zna funkcje. Funkcja dostarcza:

- `perform(element)`: operację na jednym elemencie,
- `verify(element)`: wykonane, niewykonane albo nie wiadomo,
- rozpoznanie błędu: przejściowy albo błąd danych,
- teksty, link elementu, opcjonalnie grupę i przycisk wyniku,
- przy błędzie danych: link „Popraw” i klucz miejsca poprawki, np. `zdjecia-czarny` albo `cena`. Ten sam klucz i powód łączą elementy w jeden wiersz,
- `confirmManually(element, number)`: opcjonalnie, gdy „Wykonało się” wymaga numeru. Sprawdza numer w usłudze i zapisuje wynik, razem z nazwą i formatem pola,
- `onFinished`: opcjonalny krok po udanym końcu całości, bezpieczny przy powtórzeniu.

### 5.2. Przebieg

1. Przeglądarka nadaje akcji identyfikator, więc podwójne kliknięcie daje jedną akcję.
2. Serwer sprawdza uprawnienia, zakłada blokady elementów i zapisuje akcję, potem wysyła wiadomości do QStash, jedną na element.
3. Worker zajmuje element na czas wykonania. Druga taka sama wiadomość nic nie robi.
4. Przed wywołaniem usługi zapisuje zamiar, po nim wynik.
5. Błąd przejściowy: następna próba po 1 min i po 5 min. Gdy nie wiadomo, czy operacja się wykonała, przed próbą jest `verify`. Trzecia nieudana próba to „Nieudane”.
6. Błąd danych: od razu „Nieudane”. `verify` nie umie odpowiedzieć, a powtórka grozi opłatą lub duplikatem: „Wymaga sprawdzenia”.
7. Ostatni element kończy akcję i ustala jej stan.

**Przejścia elementu:**

| Stan | Zdarzenie | Nowy stan |
|---|---|---|
| czeka, ponawianie | worker zajął element | w toku |
| czeka, ponawianie | „Zatrzymaj” | pominięty |
| w toku | wykonane | udany albo udany z ostrzeżeniem |
| w toku | błąd danych | błąd danych |
| w toku | na pewno niewykonane, próba 1 albo 2 | ponawianie |
| w toku | na pewno niewykonane, próba 3 | błąd przejściowy |
| w toku | wynik nieznany, `verify`: wykonane | udany |
| w toku | wynik nieznany, `verify`: niewykonane albo „nie wiadomo” przy operacji bezpiecznej do powtórzenia | jak „na pewno niewykonane” |
| w toku | wynik nieznany, `verify`: „nie wiadomo”, a powtórka grozi opłatą lub duplikatem | wymaga sprawdzenia |
| błąd danych, błąd przejściowy | „Ponów” | czeka, próby od nowa |
| wymaga sprawdzenia | „Wykonało się”, numer przyjęty | udany |
| wymaga sprawdzenia | „Nie wykonało się, ponów” | czeka, z zapisem, kto tak zdecydował |
| udany z ostrzeżeniem | przycisk funkcji | udany, a po niepowodzeniu bez zmiany |
| pominięty | „Uruchom pominięte” | czeka |

**Stan akcji**, pierwszy pasujący warunek:

| Warunek | Stan |
|---|---|
| jest element czekający, w toku albo ponawiany | trwa |
| oznaczona jako załatwiona (ponowienie zdejmuje to oznaczenie) | załatwiona ręcznie |
| jest błąd, „Wymaga sprawdzenia” albo ostrzeżenie | nieudana |
| jest element pominięty | zatrzymana |
| w pozostałych przypadkach | udana |

**Blokada elementu** trwa, dopóki element czeka, jest w toku, jest ponawiany albo wymaga sprawdzenia (§10). Nowa akcja na takim elemencie dostaje odmowę ze wskazaniem akcji, w której jest element.

**Pilnowanie utkniętych akcji.** Każda akcja ma opóźnioną wiadomość kontrolną, co 15 min aż do końca. Wykrywa elementy, których wiadomość nie dotarła albo których worker padł w trakcie. Bez tego akcja mogłaby „trwać” bez końca, jak dziś może utknąć synchronizacja ofert. Akcja bez żadnego postępu przez godzinę kończy się: niewykonane elementy są nieudane, niepewne wymagają sprawdzenia.

**Jeden element ma najwyżej 4 min.** Serwer (Cloud Run) domyślnie przerywa żądanie po 5 min, a ustawienia App Hosting tego nie zmieniają. Dłuższą pracę funkcja dzieli na elementy.

**Równoległość** ogranicza QStash osobno dla każdego rodzaju akcji, żeby 100 wyróżnień nie wstrzymało wystawiania.

### 5.3. Dane w Redis

| Klucz | Zawartość |
|---|---|
| `bg:actions` | hash: identyfikator → podsumowanie (rodzaj, tytuł, autor, czasy, stan, liczniki) |
| `bg:items:<id>` | hash: element → stan, powód, próby, czasy, ustawienia z akcji |
| `bg:locks:<rodzaj>` | hash: element → akcja, która go teraz wykonuje |

- Jedno podsumowanie na wszystkie akcje oznacza, że wskaźnik potrzebuje jednej komendy, a osobne indeksy filtrów są zbędne. Zakładka dociąga elementy nieudanych i trwających akcji, a elementy udanych dopiero po rozwinięciu albo przy szukaniu. Na liście będą najwyżej setki akcji.
- Element, licznik i blokada zmieniają się jednym skryptem Lua. Inaczej dwa równoległe workery rozjadą liczniki.
- Nieudane i trwające nie wygasają. Udane, zatrzymane i załatwione są usuwane 7 dni po zakończeniu.
- Autor jest zapisany z identyfikatorem i imieniem z `users`.
- Bez danych osobowych klientów. Elementem jest numer zamówienia, nie nazwisko. Powody błędów z usług są czyszczone z danych odbiorcy przed zapisem.
- Baza jest wspólna z sesjami i wyszukiwarką, więc przed wdrożeniem trzeba potwierdzić w panelu Upstash, że usuwanie starych danych (eviction) jest wyłączone.

**Trwały ślad** zapisuje funkcja u siebie w Firestore: przesyłka w zamówieniu, wyróżnienie w historii. Przy operacjach płatnych także kto zlecił i kto wybrał „Nie wykonało się, ponów”. Po 7 dniach z Redisa tego się nie odtworzy.

### 5.4. Odświeżanie

| Sytuacja | Odczyt |
|---|---|
| otwarta zakładka albo strona akcji, coś trwa | co 5 s |
| inna strona panelu, moja akcja trwa | co 15 s |
| nic mojego nie trwa | co 60 s |
| zlecenie akcji, przejście na inną stronę, powrót do karty przeglądarki | od razu, najwyżej raz na 15 s |
| karta niewidoczna albo 10 min bez ruchu | wcale |

Koszt odczytu to 2 komendy Redis (sesja i akcje) oraz 1 odczyt Firestore (rola). Wskaźnik, dla 4 kart otwartych 8 h przez 22 dni, co 60 s: ok. 42 tys. odczytów, czyli 84 tys. komend i **ok. 0,17 USD miesięcznie**. Przy odczycie co 30 s byłoby ok. 0,34 USD. Koszt nie jest więc problemem w żadnym wariancie. Rzadsze odczyty zmniejszają głównie ruch na serwerze.

QStash: 1 USD za 100 tys. wiadomości. Akcja na 100 elementach to ok. 100 wiadomości, plus ponowienia.

### 5.5. Uprawnienia

Wszystkie akcje i odczyty wymagają `panel.access`, jak reszta panelu. Worker przyjmuje tylko wiadomości z podpisem QStash.

## 6. Kryteria akceptacji

- [ ] K1. Po zamknięciu przeglądarki akcja kończy się sama, a po powrocie widać wynik.
- [ ] K2. Błąd jednego elementu nie zatrzymuje pozostałych, a powód widać bez rozwijania.
- [ ] K3. Podwójne kliknięcie, podwójna wiadomość i dwie osoby naraz wykonują element raz.
- [ ] K4. Błąd przejściowy jest powtarzany po 1 i 5 min, błąd danych wcale.
- [ ] K5. Brak odpowiedzi nigdy nie powoduje powtórki bez sprawdzenia. Niepewny element trafia do „Wymaga sprawdzenia”.
- [ ] K6. Przerwany worker i niewysłana wiadomość kończą się wykonaniem, porażką albo „Wymaga sprawdzenia”, nigdy wiecznym „trwa”.
- [ ] K7. Ponowienie używa poprawionych danych i ustawień z akcji, a wynik zmienia się w tej samej akcji, w zakładce i na stronie funkcji.
- [ ] K8. „Ponów nieudane” pomija błędy danych i „Wymaga sprawdzenia”.
- [ ] K9. „Zatrzymaj” pomija czekające elementy, a pominięte można później uruchomić.
- [ ] K10. Nieudana akcja nie znika sama. Udana, zatrzymana i załatwiona znika po 7 dniach.
- [ ] K11. Filtry stanu, „Tylko moje”, rodzaj i szukanie działają razem.
- [ ] K12. Wskaźnik jest widoczny na każdej stronie panelu, a komunikat o końcu dostaje tylko autor.
- [ ] K13. Nieudane zadanie automatyczne pojawia się na liście, udane nie.
- [ ] K14. Niewidoczna karta nie odpytuje serwera.
- [ ] K15. Elementy z tym samym błędem danych i miejscem poprawki są jednym wierszem, a „Ponów poprawione” ponawia tylko te z nich, które są nadal nieudane.
- [ ] K16. „Wykonało się” nie przyjmuje numeru pustego, w złym formacie, nieznanego usłudze ani należącego do innego zamówienia lub oferty. Po przyjęciu etykieta lub oferta jest dostępna jak po zwykłym wykonaniu.
- [ ] K17. Zatrzymana akcja z nieudanym elementem jest w „Nieudanych”.
- [ ] K18. Zmiana danych w tle nie przestawia listy, nie przewija strony, nie zabiera fokusu i nie zamyka okna.

## 7. Ryzyka

| Ryzyko | Ograniczenie |
|---|---|
| Nikt nie sprząta nieudanych i wskaźnik stale pokazuje liczbę, aż ludzie przestaną na niego patrzeć | „Oznacz jako załatwione” jednym kliknięciem. Po miesiącu sprawdzić, ile spraw wisi |
| „Nie wykonało się, ponów” kliknięte bez sprawdzenia | ostrzeżenie o opłacie, link do usługi, zapis osoby |
| Funkcja bez dobrego `verify` zasypie listę sprawami „Wymaga sprawdzenia” | `verify` jest sprawdzane na sandboxie, zanim spec funkcji będzie gotowa do implementacji |
| Po samym F9 zakładka pokaże tylko nieudane zadania automatyczne | zgodne z kolejnością: pierwsze akcje pracownika dadzą F7 i F1 |
| Dokumentacja QStash nie mówi, czy limit równoległości łączy się z opóźnieniem i wysyłką zbiorczą | sprawdza A1 na początku. Wpływa na szybkość, nie na poprawność |
| Pracownik nie znajdzie numeru przesyłki albo oferty w usłudze | link do usługi w oknie. Jeśli nie ma go w usłudze, element się nie wykonał i właściwe jest „Nie wykonało się, ponów” |
| Dokumentacje nie podają formatu numerów. InPost 24 cyfry i Allegro 10–11 cyfr wynikają z przykładów | ustala to funkcja, która podłącza operację. Rozstrzyga odpowiedź usługi (InPost i Allegro pozwalają szukać po numerze), format tylko łapie literówki |
| Moduł rozrośnie się o potrzeby przyszłych funkcji | pierwsza wersja obsługuje tylko F1, F1b, F7 i zadania automatyczne |

## 8. Implementacja

Start po scaleniu etapu 5 refaktoru z lokalnym `main`: ustala reguły zależności między modułami i zmienia część tych samych plików (2026-12-11 w toku). Szacunek orientacyjny: agenci 8–12 h, użytkownik 2–3 h. Podział pracy i prompt: [implementation.md](implementation.md).

| Krok | Co | Zależy od |
|---|---|---|
| 1 | Moduł: zapis, worker, próby, sprawdzanie, pilnowanie, zatrzymanie, testy na sztucznej operacji | – |
| 2 | Zakładka, wskaźnik, komunikat | kontrakt z kroku 1, makieta |
| 3 | Zgłaszanie awarii przez istniejące synchronizacje | 1 |
| 4 | Pierwsze prawdziwe użycie: publikacja w F1 | 1, 2, krok 1 z F1 |

## 9. Starsze funkcje (później)

1. **Zmiana cen i dostępności oferty.** Refaktor przeniósł ją na serwer i pokazuje ostrzeżenia dla rozmiarów, więc dawny błąd z fałszywym „Ceny zostały zaktualizowane.” już nie występuje. Zostaje brak ponowienia nieudanych rozmiarów. Mniej pilne niż wcześniej.
2. **Etykiety i statusy zamówień grupowo.** Nowa funkcja, nie przeróbka: dziś etykieta powstaje pojedynczo, w formularzu z wymiarami. Wymaga własnego projektu (skąd wymiary, jeden PDF, podjazd kuriera).

## 10. Decyzje użytkownika (2026-12-11)

| Temat | Decyzja |
|---|---|
| Wiersz listy | akcja, nieudane elementy od razu rozwinięte |
| Widoczność | wszyscy widzą i ponawiają wszystko, filtr „Tylko moje” |
| Zakres | akcje zlecone i nieudane zadania automatyczne |
| Czas na liście | udane 7 dni, nieudane do załatwienia |
| Sygnał | stały wskaźnik z rozwijaną listą bez przycisków akcji, komunikat o moich akcjach |
| Ponawianie | w tej samej akcji, pojedynczo i zbiorczo, na aktualnych danych z ustawieniami akcji |
| Niepewny wynik | link do usługi i decyzja pracownika |
| Zatrzymanie | tylko nierozpoczęte elementy |
| Trwa z błędami | w „Trwających”, z licznikiem |
| Wynik | przycisk przy akcji, np. „Pobierz etykiety” |
| Układ | trzy sekcje, filtry stanu, „Tylko moje”, rodzaj, szukanie |
| Automatyczne powtórki | 2: po 1 min i po 5 min |
| Zapis | Redis. Trwały ślad tylko w danych funkcji. Redis i QStash mają płatny plan |
| Odświeżanie | odpytywanie serwera, rzadsze niż pierwotnie proponowane |
| Kolejność | osobna funkcja, przed F1 i F7 |
| Wystawianie | jedna akcja na model, kolory jako grupy, ponawianie w zakładce i w karcie modelu |
| Usuwanie tła | jedna akcja na import |
| AI (F2–F5) | poza zakładką |
| Makieta | widoki akcji i wystawiania z A, wskaźnik i komunikat z B |
| Wspólny powód | jeden wiersz i „Ponów poprawione (N)” |
| Zatrzymana z błędami | zostaje w „Nieudanych” |
| „Wykonało się” | wymaga numeru przesyłki albo oferty |
| Załatwiona ręcznie | jej elementy nadal można ponowić |
| Ustalenia agenta do makiety D ([plan-d.md](plan-d.md) §3) | przyjęte |
| Ustalenia agenta do wdrożenia | przyjęte: akcja bez postępu przez godzinę kończy się; element w innej trwającej akcji blokuje nową; na start 3 zadania automatyczne, a „Ponów” uruchamia całe zadanie |
| Blokada przy „Wymaga sprawdzenia” (2026-12-14) | element czekający na sprawdzenie nadal blokuje nowe akcje na tym samym elemencie, do „Wykonało się”, „Nie wykonało się, ponów” albo usunięcia akcji po 7 dniach od końca. „Oznacz jako załatwione” blokady nie zdejmuje. Chroni przed drugą opłatą lub duplikatem |
| P1–P5 (odstępy odświeżania, „Zakończone”, jeden wpis na powtarzającą się awarię, Merchant Center bez czekania, kolejność starszych funkcji) | przyjęte |
| Odmiana nazw w kontrakcie (2026-12-14) | operacja podaje `itemNoun` (formy dla 1, 2–4 i 5+, domyślnie „element”), odczyt listy zwraca je w `nouns` (rodzaj → formy), a „Wymaga sprawdzenia” dostaje nazwę usługi w odmianach `serviceIn` („w InPost”) i `serviceFrom` („z InPostu”) |
| „Zatrzymaj” a niepewne elementy (2026-12-14, przegląd R1) | elementy, które mogły się już wykonać (wynik nieznany albo ręczne ponowienie, czyli start od `verify`), nie są pomijane, tylko kończą się normalnie i zachowują blokadę. „Zatrzymaj” pomija tylko nierozpoczęte |

## 11. Zmiany w innych dokumentach

Wprowadzone: `AGENTS.md` §6, `plan.md`, spec, instrukcja wdrożenia i makieta D w F7.

**Zostaje F1.** Jej spec jest na gałęzi `t3/offer-creation-ux-flow`. Przy scaleniu tej gałęzi trzeba zmienić:
- §2 i §10: publikacja przez moduł F9, jeden element na ofertę, zamiast zadania obsługującego porcje ofert,
- §13: krok 5 zależy od F9, a krok 1 musi tworzyć jedną ofertę na wywołanie i od razu zapisywać jej identyfikator,
- wynik publikacji: ta sama akcja w karcie modelu i w zakładce.

## 12. Makieta

Obowiązuje [wariant D](mockup/akcje-d.html) ([plan-d.md](plan-d.md)), synteza trzech niezależnych wariantów. Ekrany, stany i dane: [mockup-plan.md](mockup-plan.md).

| Wariant | Co weszło do D |
|---|---|
| A | zakładka i karta modelu |
| B | wskaźnik, podgląd, komunikaty |
| C | nic |
