# F7. Wyróżnienia ofert na Allegro

Status: **wdrożone w kodzie i odebrane 2026-12-16**, jeszcze nie na produkcji. Punktacja to wersja startowa, do dopracowania po testach na prawdziwych danych (etap 4 w §8). Jak działa API: [api-notes.md](api-notes.md).

## 1. Cel

Osobna zakładka w panelu: lista ofert Allegro ze statystykami, dodawanie wyróżnień i propozycje, które oferty wyróżnić teraz. Propozycje wylicza punktacja z §2, bez AI. Wyróżnienia dodaje się mniej więcej co 3 dni. Liczy się tylko sprzedaż z Allegro z ostatnich 30 dni.

Pojęcia: **model** (marka i kod producenta) → **kolor** → **oferta** (jeden rozmiar). Wyniki liczymy dla koloru, wyróżniamy ofertę.

## 2. Zasady doboru

Dwa niezależne kroki: **warunki obowiązkowe** decydują, czy ofertę wolno zaproponować, a **ocena 1–100** mówi, na ile warto. Oferta z oceną 80, która nie spełnia warunków, nie jest proponowana. Ocenę liczymy i pokazujemy także wtedy.

### 2.1. Warunki obowiązkowe (poza oceną)

1. Oferta jest aktywna i ma dostępne pary.
2. W kolorze są dostępne co najmniej 3 rozmiary. Liczymy rozmiary z aktywną ofertą i zapasem. Sąsiedztwo wyznacza pełna rozmiarówka modelu, także przy rozmiarach podwójnych.
   - Przy 3 dostępnych wolno zaproponować tylko środkowy z trzech kolejnych rozmiarów.
   - Przy 4 dostępnych rozmiar musi należeć do grupy co najmniej trzech kolejnych dostępnych rozmiarów. Dopuszczamy też skrajne z tej grupy.
   - Od 5 dostępnych wystarczy jeden bezpośredni sąsiad.
3. Jeśli ostatnie wyróżnienie koloru nic nie sprzedało, minęło co najmniej **7 dni** od jego końca. Kolor, który sprzedał się w trakcie wyróżnienia, może wrócić od razu.
4. Drugie wyróżnienie w kolorze wymaga co najmniej 5 dostępnych rozmiarów (wliczamy wyróżniony, jeśli nadal jest dostępny). Między kandydatem a wyróżnionym muszą być co najmniej dwie pozycje w pełnej rozmiarówce, także wyprzedane. Przy co najmniej dwóch trwających wyróżnieniach nie proponujemy kolejnego.

Oczywisty warunek techniczny: ta sama oferta nie może być już wyróżniona. Ręcznie można wyróżnić każdą aktywną ofertę, panel pokazuje wtedy niespełniony warunek.

### 2.2. Punkty

Wagi 1–5 ocenił użytkownik, punkty są do nich proporcjonalne i sumują się do 100.

| Kryterium | Waga | Punkty | Jak liczone |
|---|---|---|---|
| Zamówienia tej oferty, 30 dni | 5 | 16 | 1 → **10**, 2 → 12,3, 3 → 13,3, 5 → 14,3. Wzór: 16 × n / (n + 0,6) |
| Efekt wcześniejszego wyróżnienia | 5 | 15 | sprzedaż całego koloru w jego trakcie: 1 → 7,5, 3 → 11,2, 5 → 12,5. W pełni do 30 dni od końca, potem maleje do zera po 90 dniach |
| W kolorze nie trwa inne wyróżnienie | 4 | 12 | trwa → 0 |
| Sezon | 4 | 12 | §2.3 |
| Zamówienia całego koloru, 30 dni | 3 | 9 | 1 → 3, 3 → 5,4, 5 → 6,4. Przenosi sprzedaż 38 na 39, gdy 38 się wyprzedał |
| Dostępne pary | 3 | 9 | 1 → 3, 2 → 6, od 3 → 9 |
| Oba sąsiednie rozmiary dostępne | 3 | 9 | tak albo nie, skrajny rozmiar: 0 |
| Konwersja koloru | 3 | 9 | komplet od 3%. Wygładzona: doliczamy 100 wizyt z konwersją 1,5%, żeby mała liczba wizyt nie zawyżała |
| Wizyty | 2 | 6 | 0–2 → 0, 3–7 → 1, 8–14 → 2, 15–25 → 3, 26–40 → 4, 41–70 → 5, od 71 → 6 |
| Ulubione | 1 | 3 | bieżąca liczba obserwujących ofertę. 0 → 0, 1–2 → 1, 3–5 → 2, od 6 → 3 |
| **Razem** | **33** | **100** | |

**Nowe** (kolory z ostatnich 7 dni bez historii wyróżnień) nie mają efektu wyróżnienia, więc jego 15 punktów rozkłada się proporcjonalnie na resztę (× 100/85). Ich ocen nie porównujemy z ocenami sprawdzonych: to osobne listy.

Liczba par nie zmienia punktów za zamówienia. Rozmiar z 3 zamówieniami i ostatnią parą wygrywa więc z rozmiarem bez zamówień i z 6 parami. Ryzyko: po sprzedaży tej pary opłacone wyróżnienie nie działa.

Punkty i progi są w konfiguracji. Przykładowe oferty i skrypt: [ocena/ocena.mts](ocena/ocena.mts).

### 2.3. Sezon jako przelicznik

Źródło: [arkusz popularności kategorii](ocena/popularnosc-kategorii.csv) (39 kategorii, 12 miesięcy). Wartości w nim są liczone względem szczytu danej kategorii, więc nie można ich porównywać wprost: w grudniu dziecięce klapki mają 30, a buty zimowe 23.

**Wskaźnik = średnia popularność z 10 dni od dnia oceny włącznie / średnia z 12 miesięcy kategorii.** Każdy dzień ma wartość swojego miesiąca. Sprawdzamy kolejno poniższe warunki bez zaokrąglania i bierzemy pierwszy spełniony.

| Warunek | Punkty bazowe |
|---|---:|
| Średnia z 10 dni osiąga co najmniej 80% najlepszego miesiąca | 12 |
| Wskaźnik od 1,15 | 9 |
| Wskaźnik od 0,60 | 6 |
| Wskaźnik od 0,20 | 3 |
| Wskaźnik poniżej 0,20 | 0 |

Przykład dla balerin dziecięcych 18 grudnia 2026 r. Średnia z 10 dni wynosi 23, a średnia roczna 446/12. Wskaźnik 0,619 daje 6 pkt. Próg oczekiwania nowych kolorów pozostaje równy 0,30 (§2.5).

Arkusz jest w kodzie jako dane, z mapą naszych kategorii. Nie ma ekranu do jego edycji. Kategorie spoza arkusza (np. damskie śniegowce, trekkingowe, halówki) przypisujemy do podobnej. Kategoria bez przypisania dostaje 6 pkt bazowych i ostrzeżenie. F6 ma osobną tabelę sezonów, jej wartości domyślne można wyliczyć z tego arkusza.

### 2.4. Z ocen do propozycji

1. Domyślnie do **20 propozycji**. Osoba wyróżniająca wybiera z nich, ile chce.
2. **Najpierw nowe**, do 60% miejsc (12 z 20). Pozostałe miejsca zajmują sprawdzone. Miejsca niewykorzystane przez nowe przechodzą na sprawdzone, odwrotnie nie.
3. W każdej grupie od najwyższej oceny.
4. W każdej grupie **osobno** najpierw kolor z modelu, którego w tej grupie jeszcze nie ma, potem pozostałe kolory. Nowy kolor nie blokuje więc sprawdzonego z tego samego modelu. Kolory jednego modelu dostają w miarę możliwości różne rozmiary, także między grupami.
5. Sprawdzone z oceną poniżej **45** nie są proponowane, nawet gdy zostają wolne miejsca. Próg wstępny, do sprawdzenia na prawdziwych danych.

### 2.5. Nowe kolory

Nowy jest kolor bez historii wyróżnień dodany w systemie dzisiaj lub w ciągu 6 poprzednich dni kalendarzowych według czasu w Polsce. Data dodania to pierwszy dzień. Brak daty lub data przyszła wykluczają status nowego. Etykieta, ocena i propozycje korzystają z tej samej daty.

Nowych nie odrzucamy za niską ocenę. Kolor bez zamówień ze wskaźnikiem sezonu poniżej 0,3 czeka w pozostałych ofertach z powodem w wierszu. Odblokowuje go pierwsze zamówienie lub początek sezonu. Od ósmego dnia lub po pierwszym wyróżnieniu kolor podlega zwykłym zasadom, w tym progowi 45 pkt. Bez historii dostaje 0 pkt za efekt wyróżnienia.

## 3. Zakładka

Oferty → Wyróżnienia. Zasady przepływu i zakres makiet: [mockup-plan.md](mockup-plan.md).

- Jedna strona: u góry do 20 zaznaczonych propozycji (§2.4), najpierw „Nowe”, potem „Sprawdzone”. Niżej pozostałe aktywne oferty według filtrów.
- Jeden wiersz to kolor z wybraną ofertą i wszystkimi rozmiarami obok. Statystyki oferty są najważniejsze i widoczne bez klikania. Ocena 1–100 jest zawsze widoczna, a jej rozbicie na kryteria i niespełnione warunki po kliknięciu.
- W obu tabelach pod kolorem widać SKU wariantu zamiast kategorii. Przycisk kopiuje sam kod bez zmiany zaznaczenia i kosztu. Przy braku SKU lub w starszym zapisie widać „—” bez przycisku.
- Kolumna „Rozmiary koloru” poszerza się kosztem nazwy produktu zależnie od liczby i długości oznaczeń. Rozmiary podwójne (np. 35-36) pozostają oddzielone od sąsiednich. Gdy zabraknie miejsca, przewijają się tylko rozmiary z wartościami, a etykiety wierszy pozostają widoczne.
- Nad całą listą: pole „Minimum zamówień oferty” i „Pokaż najpierw” proponowane albo wybrane. Gdy filtr ukrywa wybrane oferty, widać ile.
- Pozostałe oferty: domyślnie od najnowszych, sortowanie także po ocenie i statystykach, oznaczenia „ma zamówienie” i „nowy, bez wyróżnień”.
- Przy nagłówku „Pozostałe oferty” jest przełącznik „Pokaż oferty niespełniające warunków”, po otwarciu strony wyłączony. Wtedy kolor musi mieć przynajmniej jeden wolny rozmiar spełniający jednocześnie §2.1 i minimum zamówień. Taki rozmiar reprezentuje kolor przy sortowaniu i domyślnym wyborze. Siatka nadal pokazuje wszystkie rozmiary. Niski wynik i oczekiwanie na sezon nie ukrywają koloru.
- Przełącznik nie ukrywa zaznaczonych kolorów i nie zmienia wyboru ani kosztu. Po odznaczeniu kolor znów podlega filtrowi. Włączenie przełącznika przywraca pozostałe kolory. Minimum zamówień nadal działa niezależnie w obu tabelach.
- Ocena to podpowiedź. Decyduje osoba, która dobiera oferty: może odznaczyć każdą propozycję i dodać każdą aktywną ofertę.
- Odznaczenie dotyczy tylko bieżącej sesji. Punktów nie edytuje się w panelu.
- Włączenie zaznaczonych po potwierdzeniu kosztu. W oknie potwierdzenia można usunąć pojedynczą ofertę.
- Włączanie to akcja w tle według [AGENTS.md](../../AGENTS.md) §6: można wyjść ze strony, wynik jest dla każdej oferty osobno.

Odświeżanie zapisuje opcjonalne pole `sku` koloru w `promotionSnapshots` z `offer.SKU` już odczytanego przez `getOffers`. Nie wymaga migracji ani kolejnego pobrania ofert. Kategoria pozostaje do punktacji i opisu akcji w tle.

## 4. Dane z API Allegro (sprawdzone 2026-12-11)

| Dane | Dostępne | Źródło i uwagi |
|---|---|---|
| Wizyty | tak | `stats.visitsCount` w `GET /sale/offers`: unikalni użytkownicy z 30 dni, aktualizacja raz na dobę |
| Ulubione | tak | `stats.watchersCount`: bieżąca liczba, nie z 30 dni |
| Sprzedane sztuki | tak | `stock.sold`: 30 dni. To sztuki, nie zamówienia |
| Zamówienia | tak | `GET /order/checkout-forms` z filtrem po `lineItems.boughtAt`, opłacone, anulowane i zwrócone. Liczymy zamówienia, nie sztuki. Wprost z Allegro, bo `createdAt` w naszej bazie to nie data zakupu |
| Trwające wyróżnienie | tak | `GET /sale/offers/promo-options`, do 5000 pozycji naraz |
| Czy oferta była kiedykolwiek wyróżniona | tak | ten sam zasób zwraca też dawne, z pustym pakietem, bez dat |
| Daty i koszty dawnych wyróżnień | prawdopodobnie | `GET /billing/billing-entries`, uprawnienie `allegro:api:billing:read` |
| Konwersja | do policzenia | zamówienia / wizyty, dla koloru |
| Oferty rekomendowane do wyróżnienia za 0 zł | **nie** | nie obsługujemy (§6) |
| Dodania do koszyka, CTR | **nie** | pomijamy |

Konwersja służy do porównań, nie jako wartość bezwzględna: wizyty sumowane po rozmiarach liczą tę samą osobę kilka razy. Przy małej liczbie wizyt jest przypadkowa, więc potrzebny jest próg minimalny.

## 5. Włączanie i wygaśnięcie po 10 dniach

1. Panel wysyła płatne `CHANGE` dla pakietu `BASE`, `emphasized10d`.
2. Po 90 sekundach odczytuje `GET /sale/offers/{offerId}/promo-options`. Dopiero aktywny `basePackage.id = emphasized10d` pozwala wyłączyć odnowienie. Pakiet oczekujący nie wystarcza.
3. Jeżeli wygaśnięcie nie jest już potwierdzone, panel wysyła `REMOVE_WITH_END_OF_CYCLE` i ponownie odczytuje stan. Ponawia wyłączenie tylko po błędzie żądania, jeśli odczyt nadal pokazuje aktywny pakiet z datą kolejnego cyklu.
4. Sukces wymaga aktywnego pakietu, ustawionego `validTo`, pustego `nextCycleDate` i braku oczekującego pakietu podstawowego. Aktywny pakiet bez potwierdzenia wygaśnięcia daje ostrzeżenie. Brak potwierdzenia aktywnego pakietu po przyjęciu `CHANGE` lub po wyłączeniu odnowienia wymaga sprawdzenia oferty i rozliczeń. Panel nie zapisuje wtedy sukcesu ani kosztu i nie ponawia automatycznie zakupu.

Gdy Allegro nie odpowie na pierwsze żądanie, przed powtórzeniem sprawdzamy `promo-options`: wyróżnienie mogło się włączyć mimo braku odpowiedzi.

**Koszt:** 5,90 zł brutto za 10 dni w kategoriach obuwia i dodatkowo 0,75 prowizji podstawowej od sprzedaży **wyróżnionej oferty**. Zakup innego rozmiaru z tego samego koloru to inna oferta, więc bez tej dopłaty.

## 6. Wyróżnienia włączane na Allegro

Promocji „Wyróżnij rekomendowane przez nas oferty za 0 zł” **nie obsługujemy w panelu**, bo listy tych ofert nie ma w API. Użytkownik dalej włącza je na Allegro.

Nie wymaga to od niego niczego w panelu: pobieranie danych widzi każde trwające wyróżnienie, więc taka oferta nie zostanie zaproponowana drugi raz, kolor straci punkty za trwające wyróżnienie, a sprzedaż w jego trakcie wejdzie do historii. Przed sesją trzeba odświeżyć dane, jeśli wyróżnienia włączono tego samego dnia. Na liście wyglądają jak każde trwające wyróżnienie, a źródło zapisujemy w historii. Tak samo widać wyróżnienia włączane przez samo Allegro w programie „Wyróżniamy dobre ceny”.

Codzienna kontrola z §5 obejmuje wszystkie trwające wyróżnienia i ostrzega o tych, które odnowią się płatnie.

## 7. Bez AI

Użytkownik zrezygnował z podpowiedzi AI 2026-12-11. Propozycje wybiera wyłącznie punktacja z §2: wynik jest powtarzalny, da się go wyjaśnić i nic nie kosztuje. Do AI wracamy tylko wtedy, gdy testy pokażą błędy, których nie naprawi zmiana punktów.

## 8. Plan realizacji

Start po etapie 4 refaktoru i po [F9](../F9-akcje-w-tle/spec.md). F7 nie zależy od F0 ani F1. Podział na agentów, kontrakty, nowe kolekcje i prompt startowy: [implementation.md](implementation.md).

| Etap | Wynik |
|---|---|
| 1. Sprawdzenie API na sandboxie, wspólne podstawy, zasady doboru | rozstrzygnięte niewiadome, oceny i propozycje z testami |
| 2. Dane, włączanie, ekran (równolegle) | działająca zakładka na sandboxie |
| 3. Scalenie, review, sprawdzenie, odbiór | wersja do wdrożenia |
| 4. Test na prawdziwych danych, po wdrożeniu | poprawione punkty i próg 45 |

Test na prawdziwych danych jest po wdrożeniu, bo agenci nie mają dostępu do produkcji. Samo otwarcie zakładki niczego nie włącza, więc przez pierwsze sesje użytkownik porównuje propozycje z własnym wyborem.

Wspólny moduł akcji w tle i zakładkę „Akcje w tle” daje F9. F7 dostarcza tylko swoją operację, sprawdzenie i teksty.

### Kryteria akceptacji

- [ ] Oferta niespełniająca §2.1 nigdy nie trafia do propozycji.
- [ ] Rozmiar z 3 zamówieniami wygrywa z takim samym bez zamówień.
- [ ] Maksima punktów sumują się do 100.
- [ ] Ocena każdej oferty daje się rozpisać na punkty za kryteria i jest powtarzalna.
- [ ] Dwa kolory jednego modelu nie dostają tego samego rozmiaru, jeśli jest inny spełniający zasady.
- [ ] Nowe są pierwsze i zajmują do 60% miejsc.
- [ ] Kolor bez wyróżnień jest nowy do siódmego dnia włącznie. Od ósmego obowiązuje próg 45 pkt.
- [ ] Każde wyróżnienie włączone z panelu ma potwierdzone wygaśnięcie albo widoczne ostrzeżenie.
- [ ] Nic nie jest włączane bez potwierdzenia. Podwójne kliknięcie nie wysyła dwóch żądań.
- [ ] Kolor bez sprzedaży w ostatnim wyróżnieniu wraca do propozycji dopiero po 7 dniach od jego końca, a ze sprzedażą od razu.
- [ ] Błąd pobierania z Allegro zostawia poprzednie dane. Niepełna lista nigdy nie jest pokazana jako aktualna.
- [ ] Zamknięcie strony nie przerywa włączania, a po powrocie widać postęp albo wynik.
- [ ] Nieudane włączenie jest powtarzane automatycznie, a powtórzenie nigdy nie nalicza drugiej opłaty.
- [ ] Oferta usunięta w potwierdzeniu nie jest włączana ani liczona w koszcie.
- [ ] Przed włączeniem serwer ponownie sprawdza stan i to, czy ta oferta nie jest już wyróżniona.

## 9. Makiety

Trzy pierwsze warianty (A, B, C) zaprojektowali osobni agenci według wspólnych zasad: [mockup-plan.md](mockup-plan.md). Z uwag użytkownika powstał **wariant D, zaakceptowany 2026-12-11**: [plan-d.md](plan-d.md), [makieta](mockup/wyroznienia-d.html). Dalsza praca tylko na nim.

Odrzucone: A (ten sam but powtarza się na dole po razie na każdy rozmiar), B (zostaje z niego górny pasek), C (zostaje z niego lista i potwierdzenie). Ekran „Akcje w tle” w makiecie D to szkic, jego wygląd ustalimy przy wspólnym module.

## 10. Do potwierdzenia

Brak otwartych pytań przed kodem. Decyzje techniczne do potwierdzenia przy starcie są w [implementation.md](implementation.md) §2.

## 11. Decyzje użytkownika

| Data | Decyzja |
|---|---|
| 2026-12-11 | Liczba zamówień konkretnej oferty i liczba par decydują o rozmiarze. Minimum 3 dostępne rozmiary, zwykle wymagany sąsiedni |
| 2026-12-11 | Kolory liczone osobno, w miarę możliwości w różnych rozmiarach |
| 2026-12-11 | Pakiet 10-dniowy, wyłączenie z końcem cyklu od razu po dodaniu |
| 2026-12-11 | Dobrze sprzedające się bez wyróżnienia: niżej niż te z udanym wyróżnieniem, wyżej niż niesprzedające się |
| 2026-12-11 | Nowe do 60%, nadmiar przechodzi na następny raz, żaden nie może zostać pominięty na stałe |
| 2026-12-11 | Sezon według arkusza popularności kategorii |
| 2026-12-11 | Bez dodań do koszyka. Promocja na oferty rekomendowane (0 zł) zostaje na Allegro, bez obsługi w panelu |
| 2026-12-11 | Ocena 1–100 z punktów za kryteria (zamiast priorytetów 1–5). Dwa warunki obowiązkowe poza oceną |
| 2026-12-11 | Trwające wyróżnienie w kolorze i sezon nie blokują, tylko zmieniają ocenę. Waga 4 |
| 2026-12-11 | Liczba par nie obniża punktów za zamówienia, jest osobnym kryterium |
| 2026-12-11 | Sezon bez progu tak/nie: przelicznik popularności na punkty |
| 2026-12-11 | Zamówienia ważniejsze niż liczba par, poza bardzo dużą dysproporcją. Brak jednego sąsiada dopuszczalny z niższym priorytetem |
| 2026-12-11 | Najpierw jeden kolor z każdego modelu, potem pozostałe |
| 2026-12-11 | Domyślnie 20 propozycji, niezależnie od darmowych wyróżnień |
| 2026-12-11 | Nowe, nigdy niewyróżnione mają osobne miejsca i idą pierwsze, zamiast punktów za bycie nowym |
| 2026-12-11 | Punktacja z §2.2 zatwierdzona jako startowa: wagi z formularza, sezon podniesiony z 3 na 4, jedno zamówienie oferty = 10 punktów |
| 2026-12-11 | Bez AI. Oferty wybiera tylko punktacja |
| 2026-12-11 | Punkty dopracujemy po testach na prawdziwych danych |
| 2026-12-11 | Statystyki oferty ważniejsze od punktacji i zawsze widoczne. Widoczna też ocena 1–100, jej rozbicie po kliknięciu. Bez krótkich powodów |
| 2026-12-11 | Propozycje u góry, pod nimi pozostałe oferty z sortowaniem, także po ocenie |
| 2026-12-11 | Bez widoku wyników wyróżnień (najwyżej w kolejnej zmianie) i bez edycji punktów w panelu |
| 2026-12-11 | Wariant D: pasek z B, lista i potwierdzenie z C, filtr i „Pokaż najpierw” nad całą listą ([plan-d.md](plan-d.md)) |
| 2026-12-11 | Wariant D zaakceptowany |
| 2026-12-11 | Reguła „najpierw jeden kolor z każdego modelu” liczona osobno dla nowych i sprawdzonych |
| 2026-12-11 | Włączanie w tle i automatyczne powtórzenie, jako zasada dla całej nowej wersji, z wyjątkami z AGENTS.md §6. Wygląd widoku „Akcje w tle” do ustalenia |
| 2026-12-11 | Moduł i zakładka akcji w tle to osobna funkcja F9, przed F7. Stan akcji w Redis, 2 automatyczne powtórki (razem 3 próby) |
| 2026-12-11 | Zamówienia anulowane i zwrócone liczą się jak pozostałe |
| 2026-12-11 | Marża na razie nie wpływa na ocenę |
| 2026-12-11 | Kategorie spoza arkusza dostają sezon z podobnej kategorii |
| 2026-12-11 | Różne rozmiary kolorów jednego modelu także między nowymi i sprawdzonymi, nawet gdy sprawdzony dostaje przez to słabszy rozmiar |
| 2026-12-11 | Kolor bez sprzedaży w trakcie wyróżnienia wraca do propozycji po 7 dniach, ze sprzedażą od razu |
| 2026-12-16 | Mapa kategorii spoza arkusza zatwierdzona. Trzewiki to tylko buty zimowe, więc mają sezon butów zimowych |
| 2026-12-16 | Postęp i wynik włączania pokazuje wspólny blok z F9, bez kosztu i bez „Ukryj”. Ostatni wynik wraca na stronę przez 24 godziny |
| 2026-12-16 | Konwersja to zamówienia / wizyty, nie sztuki |
| 2026-12-16 | Po przeładowaniu strony propozycje są znowu zaznaczone |
| 2026-12-16 | Ostrzeżenie o odnowieniu włączonym poza panelem ma link do Sales Center |
| 2026-12-18 | Filtr warunków obowiązkowych tylko w pozostałych ofertach, zaznaczone kolory pozostają widoczne |
| 2026-12-18 | Nowość trwa do 7 dni, bez pierwszeństwa po 14 dniach i ostrzeżenia po 30 dniach |
| 2026-12-18 | Nowe progi zapasu, sezonu, wizyt i ulubionych. Warunki sąsiedztwa zależą od dostępności. Drugie wyróżnienie wymaga odstępu, trzeciego nie proponujemy. [Przykłady i analiza](ocena/ustalenia-punktacji.md) |

## 12. Źródła

- [Dokumentacja API Allegro](https://developer.allegro.pl/documentation)
- [Poradnik: zarządzanie ofertami i promowaniem](https://developer.allegro.pl/tutorials/jak-zarzadzac-ofertami-7GzB2L37ase)
- [Opcje promowania i opłaty](https://help.allegro.com/sell/pl/d/opcje-promowania)
- Zgłoszenia allegro-api: [znaczenie statystyk #13118](https://github.com/allegro/allegro-api/issues/13118), [dawne wyróżnienia #11013](https://github.com/allegro/allegro-api/issues/11013), [brak innych statystyk #8752](https://github.com/allegro/allegro-api/issues/8752), [Centrum Zniżek poza API #9421](https://github.com/allegro/allegro-api/issues/9421), [program „Wyróżniamy dobre ceny” #11138](https://github.com/allegro/allegro-api/issues/11138)
