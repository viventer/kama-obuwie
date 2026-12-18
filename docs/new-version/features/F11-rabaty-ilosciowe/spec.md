# F11. Rabaty ilościowe

Status: **gotowa do implementacji (DoR)**, 2026-12-15. Podział pracy i prompt: [implementation.md](implementation.md)
Makieta: wariant A ([mockup/rabaty-a.html](mockup/rabaty-a.html)), jedyny, zaakceptowany. Plan: [mockup-plan.md](mockup-plan.md)
Wyniki testów API: [api-notes.md](api-notes.md)

## 1. Cel i problem

Dziś po dodaniu nowych modeli właściciel ręcznie usuwa i zakłada od nowa rabat „−15% na 2. przedmiot” w każdej kategorii Allegro, bo rabatu nie da się edytować. F11 robi to co noc. Każda kategoria Allegro z co najmniej dwiema aktywnymi ofertami ma jeden rabat na wszystkie swoje aktywne oferty.

Rabat dostaje tańsza z dwóch par. Przy równych cenach to 7,5% wartości pary.

Strony używa jedna osoba, rzadko: przy uruchomieniu, zmianie procentu albo wykluczeniu kategorii.

**Poza zakresem:** osobny procent na kategorię, wykluczanie pojedynczych modeli, inny próg niż 2. przedmiot, historia przebiegów, e-mail, pomiar sprzedaży, ręczna edycja listy ofert.

## 2. User stories

- Jako właściciel nie robię nic, a nowe modele mają rabat najpóźniej następnego dnia rano.
- Widzę w jednej tabeli, które kategorie mają rabat i co zmieni najbliższy przebieg.
- Zmieniam procent, wykluczam kategorię albo wyłączam automat.
- Uruchamiam przebieg od razu, bez czekania na noc.
- Przejmuję rabat założony ręcznie, żeby zajmował się nim automat.
- Gdy noc się nie uda, widzę to we wskaźniku „Akcje w tle” na każdej stronie.

## 3. Przepływ

### 3.1. Strona „Rabaty ilościowe”

Menu panelu, grupa „Oferty”, adres `/admin-panel/offers/quantity-discounts`. Dostęp jak do całego panelu: VERIFIED i ADMIN (`panel.access`).

- **Pasek ustawień:** przełącznik „Co noc o 3:00”, pole „Rabat na 2. przedmiot” z procentem i „Zapisz”, przycisk „Uruchom teraz”, data i wynik ostatniego przebiegu.
- **Tabela kategorii**, czytana z Allegro przy każdym otwarciu strony:

| Kolumna | Zawartość |
|---|---|
| Kategoria | dwa ostatnie poziomy z Allegro, np. „Damskie › Sandały” |
| Aktywne oferty | liczba, a gdy część jest poza rabatem: „214, 12 bez rabatu” |
| Rabat teraz | „−15%”, „brak”, „wstrzymany przez Allegro”, „−20% na 88 ofert, założony ręcznie” |
| Następny przebieg | co się zmieni: „Bez zmian”, „Utworzy rabat”, „Doda 12 ofert”, „Zmieni z 15% na 20%”, „Usunie rabat” albo powód, dla którego nic nie zrobi |
| Automat | przełącznik kategorii. Wyłączony = wykluczona |

Zmiana przełącznika kategorii i procentu zapisuje się od razu po kliknięciu, a na Allegro działa dopiero przy następnym przebiegu. Najpierw stoją kategorie, w których coś się zmieni albo które wymagają decyzji, potem reszta alfabetycznie. Kolejność ustala się przy wczytaniu i nie zmienia się po kliknięciu. Tabela pokazuje kategorie z aktywnymi ofertami oraz te, w których został rabat zarządzany.

### 3.2. „Uruchom teraz”

1. Okno potwierdzenia podsumowuje kolumnę „Następny przebieg”: „Utworzy 3 rabaty, przebuduje 5, usunie 1. Pozostałe 14 kategorii bez zmian”.
2. Po potwierdzeniu strona pokazuje „Trwa uruchomienie”. Można z niej wyjść.
3. Po zakończeniu strona sama wczytuje świeżą tabelę.

Działa także, gdy nocny automat jest wyłączony. Uruchamia to samo zadanie co noc.

### 3.3. „Przejmij”

Przy rabacie spoza systemu. Po kliknięciu i potwierdzeniu rabat staje się zarządzany, a następny przebieg zastępuje go rabatem na wszystkie aktywne oferty kategorii, z procentem z ustawień. Gdy ręczny rabat już taki jest, zostaje bez zmian.

- Gdy kategoria ma kilka ręcznych rabatów, w tym na pojedyncze oferty, „Przejmij” obejmuje wszystkie naraz.
- Rabatu obejmującego kilka kategorii nie da się przejąć. Wiersz mówi, co usunąć w Allegro.
- „Przejmij” niczego nie zmienia na Allegro od razu. Gdy ręczny rabat już się zgadza, okno mówi, że zostanie bez zmian.
- Od 2 kategorii do przejęcia nad tabelą jest „Przejmij wszystkie (N)” z jednym oknem i listą kategorii.
- Serwer czyta rabaty z Allegro na nowo i przejmuje tylko te, które nadal należą do tej kategorii.

## 4. Przebieg

Zadanie porównuje stan docelowy z faktycznym i poprawia różnice. Nie śledzi „nowych produktów”, więc pominięta noc naprawia się sama.

1. Weź blokadę (§5). Zajęta: odpowiedz błędem, żeby QStash dostarczył wiadomość później.
2. Nocny przebieg przy wyłączonym automacie kończy się tutaj jako udany.
3. Pobierz aktywne oferty i rabaty obu typów. Błąd dowolnej strony albo liczba inna niż `totalCount` przerywa przebieg **przed jakąkolwiek zmianą**.
4. Dla każdej kategorii wybierz akcję, po kolei od góry tabeli, pierwszy pasujący wiersz:

| Sytuacja | Akcja |
|---|---|
| Rabat zarządzany zawiera aktywną ofertę innej kategorii (Allegro przeniosło ofertę), a żadna oferta tej kategorii nie jest w rabacie spoza systemu | Te kategorie najpierw: przebuduj, a gdy w kategorii zostały mniej niż 2 aktywne oferty albo jest wykluczona, usuń rabat |
| Wykluczona, ma rabat zarządzany | Usuń rabat |
| Wykluczona | Nic |
| Aktywna oferta jest w rabacie spoza systemu | Nic, powód w tabeli |
| Mniej niż 2 aktywne oferty | Nic. Rabat zarządzany zostaje, Allegro samo go wstrzymuje |
| Ponad 1000 aktywnych ofert | Błąd kategorii |
| Brak rabatu zarządzanego, a bez ofert pominiętych (§4.2) zostają mniej niż 2 | Nic, powód w tabeli. |
| Brak rabatu zarządzanego | Utwórz |
| Więcej niż jeden rabat zarządzany | Przebuduj |
| Procent inny niż w ustawieniach albo próg inny niż 2. przedmiot (po przejęciu) | Przebuduj |
| Aktywna oferta poza rabatem i nie na liście pominiętych (§4.2) | Przebuduj |
| W pozostałych przypadkach | Nic |

   **Oferta zajęta przez inną kategorię.** Gdy stara kategoria nie może oddać przeniesionej oferty (ma też ręczny rabat albo ponad 1000 ofert), nowa kategoria działa bez tej oferty: nie wysyła jej i nie liczy do „poza rabatem” ani do wymaganych 2 ofert. Strona mówi, która kategoria ją trzyma. Ponad 1000 aktywnych ofert to błąd także przy przeniesionej ofercie, chyba że kategoria jest wykluczona.
5. Przed każdym `DELETE` i `POST` przedłuż blokadę. Utracona blokada kończy przebieg. Po 4 minutach nie zaczynaj następnej kategorii: przebieg kończy się błędem, a następne dostarczenie robi resztę.
6. Błąd jednej kategorii nie zatrzymuje pozostałych. **Bezpiecznik:** gdy kategoria straciła rabat, bo Allegro nie odpowiada albo odrzuca wszystkie żądania (5xx, 429, 401, 403), przebieg nie zaczyna kolejnych przebudów. Tworzenie i usuwanie idą dalej, a przebudowy robi następne dostarczenie.
7. Zapisz wynik ostatniego przebiegu i zgłoś go do F9 (§4.3).

### 4.1. Przebudowa bez utraty rabatu

Rabatu nie da się zmienić ani utworzyć nowego przed usunięciem starego ([api-notes.md](api-notes.md), reguły 1 i 2). Przerwa trwa ok. 0,2 s. Każdy krok można bezpiecznie przerwać:

1. Zapisz w Firestore **zamiar**: listę ofert, procent i czas.
2. `DELETE` rabatów zarządzanych. 404 znaczy „już usunięty”.
3. `POST` nowej listy.
4. Z odpowiedzi `POST` zapisz identyfikator rabatu i **ostatnią przyjętą listę**, usuń zamiar.

| Przerwane po | Co widzi następny przebieg | Co robi |
|---|---|---|
| kroku 1 | stary rabat bez nowych ofert | przebudowuje |
| kroku 2 | kategoria bez rabatu | tworzy |
| kroku 3, także gdy `POST` nie odpowiedział | nieznany rabat, który pasuje do zamiaru: ten sam procent, oferty zawarte w jego liście, utworzony nie wcześniej niż minutę przed zamiarem i nie później niż 10 minut po nim | uznaje go za zarządzany i zapisuje jego identyfikator |

Po jednoznacznej odmowie `POST` zamiar jest kasowany. Bez tego ręczny rabat założony kilka dni później mógłby zostać uznany za nasz. Zamiar zapisuje się razem z bieżącymi `promotionIds`.

Następny przebieg nie czeka do rana: QStash dostarcza nieudaną wiadomość ponownie po 12 s, potem 2,5 min i 30 min ([dokumentacja](https://upstash.com/docs/qstash/features/retry)). Blokada wygasa po 2 min, więc po padnięciu serwera kategoria odzyskuje rabat po ok. 3 min, a w najgorszym razie po pół godziny.

### 4.2. Gdy Allegro odrzuci nową listę

Stary rabat jest już wtedy usunięty, więc liczy się szybki powrót jakiegokolwiek rabatu:

1. **Oferta zakończyła się w międzyczasie** (`InactiveOfferException`): odczekaj 3 s (lista aktywnych ofert spóźnia się ok. 1 s), pobierz aktywne oferty jeszcze raz i powtórz `POST`, najwyżej 2 razy.
2. **Treść błędu wskazuje oferty z naszej listy:** powtórz `POST` raz bez nich i zapisz je jako **pominięte** z powodem. Pominięta oferta nie wywołuje przebudowy co noc. Próbuje wejść przy każdej następnej przebudowie kategorii. Strona pokazuje ją przy liczbie ofert. Odmowa, która wymienia całą wysłaną listę, nie wskazuje żadnej oferty (punkt 3).
3. **Inna odmowa:** przywróć ostatnią przyjętą listę, tylko aktywne oferty, z procentem z ustawień. Kategoria liczy się jako nieudana.
4. **Przywrócenie też się nie udało:** kategoria jest bez rabatu. Powód zaczyna się od „BEZ RABATU”, a następne dostarczenie próbuje od nowa.

### 4.3. Zgłaszanie błędów (F9)

Jedno zadanie automatyczne `quantity-discounts` o tytule „Rabaty ilościowe na Allegro”.

- Błąd pobrania albo co najmniej jednej kategorii: `reportTaskFailure` i odpowiedź 500. Powód wymienia kategorie, najpierw te bez rabatu: „BEZ RABATU: Damskie › Sandały. Nieudane: Męskie › Półbuty (Allegro nie odpowiedziało)”.
- Udany przebieg: `reportTaskSuccess` usuwa wpis. Noc przy wyłączonym automacie niczego nie zgłasza.
- **Jedna próba na noc:** gdy wszystkie błędy to jednoznaczne odmowy listy, a poprzedni rabat udało się przywrócić, zadanie zgłasza błąd, ale odpowiada 200. Powtórka tej samej nocy dałaby ten sam wynik i znów zdjęła dobry rabat.
- Błąd pobrania nie ukrywa kategorii bez rabatu: powód wymienia te, które poprzedni przebieg zostawił w trakcie zmiany.
- Powód mieści się w 300 znakach: najpierw kategorie bez rabatu, a reszta jako „i 5 innych”.
- Zajęta blokada: odpowiedź 500 bez zgłoszenia, bo inny przebieg właśnie pracuje.
- „Ponów” w „Akcjach w tle” robi to samo co „Uruchom teraz”.

**Co przez to odpada z pierwotnego planu:** e-mail o błędzie, kolekcja przebiegów, ekran wyników, osobna kopia rabatu przed przebudową (zastępuje ją ostatnia przyjęta lista) i własne ponawianie. **Blokada zostaje**: blokady elementów F9 dotyczą akcji pracownika, nie zadań automatycznych, a dwa równoczesne `POST` tworzą dwa rabaty.

### 4.4. Kolejność ofert

- Model i kolor z `external.id` oferty: sygnatura bez ostatniego słowa to model, ostatnie słowo to kolor. Bez czytania Firestore. Oferta bez czytelnego `external.id` jest osobnym modelem.
- Dostępność modelu to liczba rozmiarów na stanie: różnych numerów rozmiaru, więc ten sam rozmiar w dwóch kolorach liczy się raz. Oferta bez rozmiaru w `external.id` jest osobnym rozmiarem.
- Runda bierze po jednej ofercie z każdego modelu, od modelu z największą dostępnością. Kolory modelu zmieniają się w kolejnych rundach, od koloru z największą liczbą rozmiarów na stanie. Wewnątrz koloru pierwszy jest rozmiar z największym stanem.
- Modele z mniej niż 3 rozmiarami na stanie idą na koniec: po wszystkich rundach pozostałych modeli, w swoich rundach i w tej samej kolejności.
- Remisy rozstrzyga suma par, potem ID oferty, więc wynik jest powtarzalny.
- Sama zmiana kolejności, np. po zmianie stanów, nie wywołuje przebudowy.

### 4.5. Stany strony

| Stan | Co widać |
|---|---|
| Ładowanie | pasek ustawień od razu, tabela jako szkielet z „Pobieram oferty i rabaty z Allegro” |
| Błąd pobrania z Allegro | ustawienia działają, zamiast tabeli powód i „Spróbuj ponownie”. „Uruchom teraz” nieaktywne |
| Trwa przebieg | zamiast tabeli „Trwa uruchomienie”, ustawienia zablokowane |
| Brak aktywnych ofert | „Brak aktywnych ofert na Allegro” |
| Nic do zmiany | „Uruchom teraz” nieaktywne z wyjaśnieniem |
| Po nieudanym przebiegu | nad tabelą liczba nieudanych kategorii i link do „Akcji w tle”, gdzie są powody i „Ponów” |
| Brak uprawnień | jak w całym panelu: odesłanie do logowania albo na stronę braku dostępu |

**Akcje grupowe** (AGENTS.md §6): brak akcji na wybranych elementach. „Uruchom teraz” uruchamia zadanie automatyczne, tak jak „Ponów” w F9. „Przejmij wszystkie” zapisuje tylko u nas i niczego nie wysyła do Allegro. Wynik dla każdej kategorii widać w tabeli, która powstaje z danych Allegro.

## 5. Dane

**Firestore**, dwie nowe kolekcje, tylko z serwera:

| Dokument | Pola |
|---|---|
| `quantityDiscountSettings/main` | `enabled`, `percentage`, `excludedCategoryIds`, `updatedAt`, `updatedBy`, `lastRun` (`at`, `created`, `rebuilt`, `removed`, `failed`, `unchanged`, `error`: powód przerwania całego przebiegu albo brak) |
| `quantityDiscounts/<categoryId>` | `promotionIds` (zarządzane), `takenOver` (czy to przejęte rabaty ręczne, których przebieg jeszcze nie zastąpił), `acceptedOfferIds` (w kolejności; po przejęciu oferty przejętych rabatów), `skipped` (`offerId`, `reason`), `pending` (`offerIds`, `percentage`, `at`) albo brak, `updatedAt` |

Brak dokumentu ustawień = automat wyłączony, 15%, bez wykluczeń. Dokument kategorii ma najwyżej ok. 40 kB (1000 ofert w dwóch listach).

**Redis:** `quantity-discounts:lock`, wartość `<runId>:queued` albo `<właściciel>:running` (każde dostarczenie ma własny identyfikator, żeby zawieszone nie uznało blokady następnego za swoją), wygasa po 2 min, przedłużana przed każdym `DELETE` i `POST`. Wartość `queued` ustawia kliknięcie, żeby strona od razu pokazała „Trwa uruchomienie”.

**Zod:** `percentage` całkowite, 15–30. `offerIds` najwyżej 1000. `categoryId` z samych cyfr.

Ustawienia zapisuje jedna osoba, więc ostatni zapis wygrywa. Przełącznik kategorii zmienia tylko swój wpis (`arrayUnion`, `arrayRemove`).

## 6. Wywołania zewnętrzne

Allegro, bez opłat za wywołania:

| Wywołanie | Kiedy |
|---|---|
| `GET /sale/offers?publication.status=ACTIVE` po 1000 | otwarcie strony, przebieg. Ścisłe pobieranie z F7: `fetchActiveOffers` w `src/integrations/allegro/promotions.ts`, z dodanym `categoryId` |
| `GET /sale/loyalty/promotions?promotionType=CROSS_MULTIPACK` i `MULTIPACK` | otwarcie strony, przebieg |
| `POST`, `DELETE /sale/loyalty/promotions`, `GET` szczegółów | przebieg |
| `GET /sale/categories/{id}` | nazwy kategorii i rodziców, zapamiętane w procesie |

Każde `POST` i `DELETE` ma limit 15 s. Po braku odpowiedzi na `POST` przebieg czeka 5 s i szuka rabatu pasującego do zamiaru.

Zmiana od 12.01.2027: gdy Allegro wyłączy filtr `MULTIPACK`, jego odczyt zwróci błąd. Odmowa 400 albo 422 tego jednego filtra znaczy „brak takich rabatów”. Każdy inny błąd przerywa przebieg.

QStash: jeden harmonogram, `CRON_TZ=Europe/Warsaw 0 3 * * *`, `retries: 3`.

Uprawnienia Allegro: `allegro:api:sale:offers:read` i `:write`, aplikacja już je ma.

## 7. AI

Brak.

## 8. Kryteria akceptacji

- [ ] K1. Drugi przebieg bez zmian w ofertach nie wysyła żadnego `POST` ani `DELETE`.
- [ ] K2. Nowa aktywna oferta powoduje przebudowę tylko swojej kategorii.
- [ ] K3. Błąd pobrania dowolnej strony ofert albo rabatów nie zmienia żadnego rabatu.
- [ ] K4. Przebieg przerwany po `DELETE` albo po `POST` bez odpowiedzi: następny kończy z dokładnie jednym rabatem w kategorii i uznaje go za zarządzany.
- [ ] K5. Odrzucona lista: przebieg przywraca ostatnią przyjętą listę, a gdy to niemożliwe, zgłasza „BEZ RABATU”.
- [ ] K6. Oferta wskazana w odmowie jest pominięta, reszta kategorii ma rabat, a następna noc nie przebudowuje jej z tego powodu.
- [ ] K7. Rabat spoza systemu nie jest zmieniany bez „Przejmij”, a rabatu na kilka kategorii nie da się przejąć.
- [ ] K8. Dwa równoczesne uruchomienia tworzą jeden rabat na kategorię.
- [ ] K9. Zmiana procentu przebudowuje wszystkie rabaty zarządzane, wykluczenie kategorii usuwa jej rabat, wyłączony automat nic nie zmienia.
- [ ] K10. Błąd jednej kategorii nie zatrzymuje pozostałych i trafia do „Akcji w tle”, a udany przebieg usuwa wpis.
- [ ] K11. Kolejność: kolory modelu na zmianę, pierwsze miejsca zajmują różne modele od najlepiej dostępnego, modele z mniej niż 3 rozmiarami są na końcu, ten sam zestaw ofert daje ten sam wynik.
- [ ] K12. Kolumna „Następny przebieg” i przebieg korzystają z tej samej funkcji wyboru akcji.
- [ ] K13. Strona i akcje wymagają `panel.access`, zadanie wymaga podpisu QStash.
- [ ] K14. Oferta przeniesiona do innej kategorii trafia w jednym przebiegu do rabatu nowej kategorii.

## 9. Zarys implementacji

- Moduł `src/modules/quantity-discounts`: `schemas.ts`, `actions.ts` (zapis procentu, automat wł./wył., kategoria wł./wył., uruchom, przejmij), czyste funkcje `plan.ts` (wybór akcji) i `order.ts` (kolejność), `server/{service,queries,run,rebuild,store}.ts`, komponenty strony.
- Klient `src/integrations/allegro/quantity-discounts.ts`: odczyt ścisły, utworzenie, usunięcie.
- Wejście zadania `src/app/api/jobs/quantity-discounts/route.ts`, wpisy w `AUTOMATIC_TASKS` i `systemTasks`.
- Uprawnienie: istniejące `panel.access`.
- `getAllAllegroOffers` jest zabronione: przy błędzie oddaje niepełną listę.

**Wycofanie:** wyłączenie automatu zatrzymuje zmiany, istniejące rabaty zostają.

## 10. Ryzyka

| Ryzyko | Co z nim |
|---|---|
| Marża: rabat działa od dwóch par z tej samej kategorii, także na towar przeceniony | świadoma decyzja właściciela, kategorię można wykluczyć |
| Oferta ze Strefy Okazji może odrzucić całą listę bez wskazania, która to | §4.2 punkt 3: kategoria zostaje ze starą listą, a błąd wraca co noc, dopóki oferta nie wyjdzie ze Strefy |
| Wznowione rozmiary powodują przebudowę co noc w wielu kategoriach | przerwa ok. 0,2 s na kategorię o 3:00 |
| Każda osoba z dostępem do panelu może zmienić procent rabatu całego sklepu | świadoma decyzja właściciela; zakres 15–30% ogranicza pomyłkę, a `updatedBy` mówi, kto zmienił |

## 11. Decyzje

| Data | Decyzja | Zatwierdził |
|---|---|---|
| 2026-12-10 | 15% na 2. przedmiot, wspólnie dla wszystkich kategorii, zmieniane w ustawieniach. Kategoria to kategoria Allegro. Nowa kategoria dostaje rabat sama, jest lista wykluczeń. Limit 1000 ofert nie wymaga podziału, przekroczenie to błąd. Oferty przeplatane modelami | użytkownik |
| 2026-12-15 | Kolory: jeden model, kolory na zmianę w kolejnych rundach | użytkownik |
| 2026-12-15 | 15% wszędzie, wyłączyć można tylko całą kategorię | użytkownik |
| 2026-12-15 | Strona to jedna tabela kategorii, bez historii przebiegów i osobnego podglądu | użytkownik |
| 2026-12-15 | Ręczne rabaty przejmuje przycisk „Przejmij” w wierszu | użytkownik |
| 2026-12-15 | Dostęp: VERIFIED i ADMIN, bez osobnego uprawnienia | użytkownik (zmiana propozycji „tylko ADMIN”) |
| 2026-12-15 | Błędy tylko w „Akcjach w tle”, bez e-maila. Próg zawsze 2. przedmiot. Procent 15–30. Ustawienia zapisują się od razu, na Allegro działają od następnego przebiegu. Wykluczenie kategorii usuwa jej rabat. Po wyłączeniu automatu rabaty zostają, a „Uruchom teraz” działa. Okno z liczbą zmian przed uruchomieniem. Rabatu na kilka kategorii nie da się przejąć. Oferta wskazana w odmowie jest pomijana bez alarmu co noc | użytkownik |
| 2026-12-15 | „Przejmij wszystkie” nad tabelą od 2 kategorii | użytkownik |
| 2026-12-15 | Makieta A zaakceptowana | użytkownik |
| 2026-12-15 | Ustalenia agenta z testów i przeglądu: zamiar i ostatnia przyjęta lista zamiast kopii rabatu, własna blokada w Redis, model z `external.id` bez czytania Firestore, kategorie z przeniesioną ofertą najpierw, limit 4 min na przebieg | agent, do weta |
| 2026-12-16 | Po review kontraktu: pola `takenOver`, `unchanged` i `error`; oferta zajęta przez inną kategorię jest pomijana, a nie blokuje kategorii; zamiar ważny 10 minut; mniej niż 2 przyjmowane oferty to „nic” z powodem, bez alarmu co noc | użytkownik |
| 2026-12-16 | Po review kodu: bezpiecznik zatrzymujący przebudowy, gdy Allegro nie przyjmuje nowych rabatów; jedna próba na noc przy trwałej odmowie; osobne zdanie w oknie „Przejmij”, gdy rabat już się zgadza. Przy ofertach wskazywanych po jednej zostaje jedna powtórka | użytkownik |
| 2026-12-18 | Kolejność według dostępności: modele i kolory od największej liczby rozmiarów na stanie (ten sam rozmiar w dwóch kolorach liczy się raz), remis suma par; modele z mniej niż 3 rozmiarami po wszystkich rundach pozostałych; zmiana stanów nadal nie przebudowuje rabatu | użytkownik |

Otwartych pytań brak. Niesprawdzone zachowania Allegro: [api-notes.md](api-notes.md), „Niesprawdzone”.
