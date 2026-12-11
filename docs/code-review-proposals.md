# Odłożone propozycje z przeglądu kodu (2026-12-11)

Ścieżki i nazwy pochodzą sprzed etapu 5 refaktoru: część kodu jest już prostsza albo w innym pliku.

**Właściciel odłożył całą listę (2026-12-11), nic nie jest zatwierdzone. Wprowadzaj tylko punkty, na które właściciel się zgodzi, i usuwaj je stąd po naprawie.** Prowadzący potwierdził w kodzie punkty 2, 3, 4, 5, 6, 7, 8, 10, 11, 12 i 13; resztę sprawdź przed zmianą. Znane wcześniej błędy są w `docs/NOTES.md`.

Tylko czytanie, repo bez zmian. Ścieżki są względem `src/`. Wnioski są z czytania kodu, nic nie było uruchamiane. Pominąłem wszystko, co jest już w `docs/NOTES.md`, także to, co doszło tam w trakcie przeglądu (anulowanie nie przywraca stanu, dwa zamówienia na ostatnią parę).

**Jeśli robić tylko kilka rzeczy:** 1, 2, 3, 4, 5, 6, 7, 8 i 11. Prawie wszystkie są małe i dotyczą zakupu albo codziennej pracy w panelu.

## Zamówienia i zakup

**1. Nieopłacone zamówienie na stałe blokuje buty i nie widać go w panelu.**
- Problem: stan schodzi już przy złożeniu zamówienia, także P24 przed wpłatą. Dotyczy to też Allegro, gdzie przy stanie 0 oferta jest kończona. Klient, który zamknie stronę płatności, zabiera parę ze sprzedaży. Panel nie ma strony nieopłaconych zamówień, a w kodzie nie ma automatycznego anulowania.
- Gdzie: `modules/checkout/server/buildOrder.ts:89`, `modules/orders/server/createOrder.ts:35`, `modules/offers/server/availability.ts:92-96`, `modules/orders/hooks/useOrderActions.ts:252`.
- Poprawka: lista nieopłaconych w panelu z akcją „Anuluj”, która oddaje stan. Automat po np. 24 h dopiero później. Robić razem z punktem „Anulowanie nie przywraca stanu” z NOTES, bo to ten sam mechanizm. Trzeba zabezpieczyć się przed podwójnym oddaniem (anulowanie i zwrot) oraz ponownie odjąć stan przy „Przenieś do realizacji”.
- **M, ryzyko średnie (stany, Allegro). Teraz.**

**2. Błąd Allegro zasłania też zamówienia ze sklepu.**
- Problem: „Nowe zamówienia” przy każdym otwarciu synchronizują Allegro, a po dowolnym błędzie przekierowują na stronę łączenia konta. Przy awarii Allegro nie widać wtedy żadnych nowych zamówień. Według NOTES ta strona przy zapisanym tokenie odsyła z powrotem do panelu, więc przy cofniętym dostępie nie ma wyjścia.
- Podobnie działają Zwroty, tam jednak dane pochodzą tylko z Allegro.
- Gdzie: `app/admin-panel/(sale)/orders/new/page.tsx:13-17`, `app/admin-panel/(sale)/returns/page.tsx:19-22`.
- Poprawka: pokazać zamówienia z bazy i ostrzeżenie „Nie udało się pobrać zamówień z Allegro”. W Zwrotach komunikat o błędzie zamiast przekierowania.
- **S, ryzyko małe. Teraz.**

**3. Gdy płatność się nie rozpocznie, klient zostaje z pustą kasą.**
- Problem: koszyk jest czyszczony przed startem P24. Po błędzie innym niż 409 klient widzi tylko znikający komunikat i pusty koszyk. Zamówienie istnieje, stan jest odjęty, a klient może zamówić drugi raz.
- Gdzie: `modules/checkout/components/CheckoutForms.tsx:179` i `212-225`.
- Poprawka: po błędzie przejść na `/order/details/{id}`, gdzie jest „Ponów płatność”.
- **S, ryzyko małe. Teraz.**

**4. „Zamawiam i płacę” bywa nieaktywne bez podania powodu.**
- Problem: drugi krok nie pokazuje, które pole jest złe. Przykłady:
  - kod „32700” po prostu blokuje przycisk,
  - imię, nazwisko i ulica muszą mieć co najmniej 3 znaki, więc „Bo” nie przejdzie,
  - telefon wklejony jako „+48 600…” jest ucinany do 9 znaków,
  - pola telefonu nie podpowiadają autouzupełniania ani klawiatury numerycznej.
- Gdzie: `modules/checkout/components/order/OrderSummary.tsx:40-76` i `107`, `modules/checkout/schemas.ts:21-51`, `modules/checkout/components/FirstStepForm.tsx:86`.
- Poprawka: przycisk zawsze aktywny, po kliknięciu pokazuje błędy i przechodzi do pierwszego złego pola. Minimum 2 znaki, usuwanie „+48” i spacji, `autoComplete` i `inputMode`.
- **S, ryzyko małe. Teraz.**

**5. Klient może zobaczyć inną cenę niż ta, którą zapłaci.**
- Problem: koszyk pamięta cenę z chwili dodania, a serwer liczy aktualną i nie porównuje kwot. Po zmianie ceny klient z wczorajszym koszykiem widzi starą kwotę, a P24 lub kurier pobiera nową. Dodatkowo „Do zapłaty” w koszyku pomija 9,99 zł dostawy.
- Gdzie: `modules/checkout/server/buildOrder.ts:42`, `modules/checkout/components/order/OrderSummary.tsx:24-35`, `modules/checkout/components/shopping-cart/ShoppingCartPage.tsx:125-150`.
- Poprawka: odświeżać ceny razem ze sprawdzaniem dostępności (dane już przychodzą), a serwer niech odmawia przy innej sumie z komunikatem „Cena się zmieniła”. Uwaga: wysyłane `totalToPay` jest liczone tylko raz, często przed wczytaniem koszyka, więc najpierw trzeba poprawić to pole.
- **S–M, ryzyko małe. Teraz.**

**6. Zmiany ceny i nowe produkty trafiają na listing z opóźnieniem do 24 h.**
- Problem: zapis oferty odświeża tylko stronę produktu. Listing pokazuje starą cenę do 24 h, a strona główna do najbliższej synchronizacji lub wdrożenia. Zmiana opisu, zdjęć i parametrów produktu nie odświeża nawet jego strony, a zmiana kategorii nie odświeża niczego.
- Gdzie: `modules/offers/server/store.ts:38-54`, `modules/catalog/server/service.ts:47-61` i `92-119`. Jedyne wywołanie odświeżenia listingów: `modules/offers/server/sync/syncOffers.ts:187`.
- Poprawka: wywołać istniejące `revalidateStorefrontListings` i `revalidateProductPage` w tych zapisach.
- **S, ryzyko małe. Teraz.**

**7. Klient dostaje stary numer przesyłki.**
- Problem: nowe numery są dopisywane na końcu, a e-mail i strona zamówienia biorą pierwszy. Po drugiej etykiecie klient śledzi niewłaściwą paczkę.
- Gdzie: `modules/orders/emailData.ts:31`, `modules/checkout/components/order/OrderDeliveryDetails.tsx:16`, zapis w `modules/shipping/server/service.ts:405`.
- Poprawka: brać ostatni numer albo pokazać wszystkie.
- **S, ryzyko małe. Teraz.**

**8. Kupujący z Allegro widzą „brak płatności” i „Ponów płatność”.**
- Problem: e-mail „wysłane” lub „anulowane” prowadzi do strony, która sekcję P24 pokazuje każdemu oprócz pobrania, więc osoba, która zapłaciła na Allegro, widzi czerwone „brak płatności”. Przycisk jest też przy anulowanym nieopłaconym zamówieniu i zawsze kończy się odmową. Link do śledzenia zawsze prowadzi do InPost, także przy innym przewoźniku, a bez numeru zawiera `number=null`.
- Gdzie: `app/(store)/order/details/[orderId]/page.tsx:42`, `modules/checkout/components/order/OrderTransactionDetails.tsx:94`, `modules/orders/emails/order/OrderStatusAndPayment.tsx:16-21`, `modules/checkout/components/order/OrderDeliveryDetails.tsx:31` i `54-57`.
- Poprawka: sekcja tylko dla `P24`, przycisk tylko dla `UNPAID`, link do śledzenia tylko dla InPost i tylko z numerem.
- **S, ryzyko małe. Teraz.**

**9. Błędna obietnica dostawy w e-mailu i na stronie zamówienia.**
- Problem: tekst „U Ciebie jutro” liczy się od daty zamówienia, więc trafia też do e-maila „wysłane” trzy dni później. To inny błąd niż znana niedziela (B24). Godzina zamówienia jest formatowana bez strefy czasowej, więc na serwerze w UTC będzie o 1–2 h za wczesna, a granica 13:00 przesunięta (strefa nie jest ustawiona nigdzie w repo).
- Gdzie: `modules/orders/emailData.ts:20`, `modules/checkout/components/order/OrderInfo.tsx:12` i `39`, `modules/orders/emails/order/OrderAdditionalInfo.tsx:22`, `modules/storefront/store.ts:178-209`.
- Poprawka: konkretna data zamiast „jutro”, strefa `Europe/Warsaw`, bez prognozy w e-mailu o wysyłce.
- **S, ryzyko małe. Razem z B24.**

**10. Da się zamówić pobranie do paczkomatu, choć sklep tego nie oferuje.**
- Problem: kurier → pobranie → zmiana na paczkomat tylko ukrywa opcję. Wybór zostaje, przycisk działa i serwer przyjmuje zamówienie.
- Gdzie: `modules/checkout/components/PaymentMethodSelector.tsx:19-23`, `modules/checkout/schemas.ts:69-80`.
- Poprawka: wyczyścić metodę po zmianie dostawy i odrzucić tę parę w schemacie.
- **S, ryzyko małe. Teraz.**

**11. „Dodaj nową przesyłkę” dla zamówienia ze sklepu otwiera stronę 404.**
- Problem: przycisk zawsze prowadzi do formularza Allegro, który odrzuca zamówienia bez `allegroId`. Drugiej paczki z tego okna nie da się zrobić.
- Gdzie: `modules/orders/components/ShipmentsDialogContent.tsx:20`, `app/admin-panel/(sale)/orders/allegro/create-label/[orderId]/page.tsx:29`.
- Poprawka: wybrać adres według kanału, tak jak w `ordersColumns.tsx:60-66`.
- **S, ryzyko małe. Teraz.**

**12. „Odrzuć” anuluje zamówienie od razu i wysyła klientowi e-mail.**
- Problem: to jedno kliknięcie w menu, bez pytania, a e-maila nie da się cofnąć.
- Gdzie: `modules/orders/hooks/useOrderActions.ts:115-120`.
- Poprawka: okno potwierdzenia (komponent już istnieje).
- **S, ryzyko małe. Teraz.**

**13. Przy anulowaniu opłaconego zamówienia P24 panel pisze „Brak wpłaty do zwrotu”.**
- Problem: sprawdzana jest tylko płatność Allegro, więc komunikat jest nieprawdziwy i można zapomnieć oddać pieniądze.
- Gdzie: `modules/orders/hooks/useOrderActions.ts:49-56`.
- Poprawka: przy zakończonej transakcji P24 napisać „Zwróć wpłatę w panelu P24”.
- **S, ryzyko małe. Teraz**, nie czekając na funkcję zwrotów.

**14. Na telefonie błąd wyboru paczkomatu zasłania cały ekran.**
- Problem: gdy token mapy się nie wczyta, nakładka pokazuje tylko błąd, bez przycisku zamknięcia. Zostaje odświeżenie strony.
- Gdzie: `modules/checkout/components/InPostSelector.tsx:162-186`.
- Poprawka: przycisk zamknięcia zawsze widoczny i „Spróbuj ponownie”.
- **S, ryzyko małe. Teraz.**

**15. Klient czeka na Google i Allegro, zanim zamówienie się potwierdzi.**
- Problem: po zapisie zamówienia serwer czeka kolejno na oba serwisy dla każdej pozycji, a limit wynosi 60 s na wywołanie. Gdy wolno odpowiadają, klient widzi błąd i ponawia, co tworzy drugie zamówienie, bo nic przed tym nie chroni.
- Gdzie: `modules/checkout/server/service.ts:36`, `modules/offers/server/availability.ts:45-51` i `71-89`, `integrations/gmc/client.ts:15`.
- Poprawka: krótki limit (ok. 5 s) dla tych dwóch kroków przy zamówieniu klienta oraz losowy klucz z koszyka, który nie pozwoli zapisać zamówienia dwa razy. Kolejkę dodać dopiero razem z zadaniami w tle. Krótszy limit oznacza, że stan na Allegro może się czasem nie zaktualizować, więc błąd musi być widoczny.
- **S–M, ryzyko średnie. Etap 5.**

**16. Metoda wybrana w sklepie nie ma wpływu na P24.**
- Problem: klient wybiera BLIK, a na stronie P24 wybiera jeszcze raz.
- Gdzie: `modules/checkout/schemas.ts:9`, `integrations/p24/client.ts:42-74`.
- Poprawka: zamienić trzy opcje na jedną „Płatność online (BLIK, przelew, karta)”. Przekazywanie metody do P24 to więcej kodu i niewielki zysk.
- **S, ryzyko małe. Etap 5.**

**17. Niedostępnej pozycji w koszyku nie da się poprawić.**
- Problem: przy 2 sztukach i stanie 1 nie można zmniejszyć liczby, trzeba usunąć i dodać od nowa. Jeśli rozmiar zniknął z oferty, koszyk nadal pokazuje go jako dostępny, a serwer odmawia bez wskazania pozycji.
- Gdzie: `modules/checkout/components/shopping-cart/ShoppingCartItem.tsx:118`, `modules/checkout/checkCartAvailability.ts:80`.
- Poprawka: zostawić edycję, brak rozmiaru traktować jak stan 0. Robić razem ze znanym błędem 404 oferty.
- **S, ryzyko małe. Teraz.**

**18. Oferta bez ceny sklepowej daje błąd dopiero przy zamówieniu.**
- Problem: sklep pokazuje wtedy cenę z Allegro, a zamówienie kończy się ogólnym błędem. Nie sprawdziłem, czy takie oferty istnieją.
- Gdzie: `modules/storefront/components/product/ProductPage.tsx:230-234`, `buildOrder.ts:38`.
- Poprawka: nie pokazywać w sklepie ofert bez ceny DTC.
- **S, ryzyko małe. Etap 5**, po sprawdzeniu danych.

## Synchronizacja

**19. Synchronizacja może cofnąć sprzedaż ze sklepu.**
- Problem: paczka 200 ofert używa stanów pobranych na początku i zapisuje całą ofertę z powrotem. Zakup w trakcie paczki zostaje nadpisany starym stanem, więc sklep może sprzedać but, którego nie ma.
- Gdzie: `modules/offers/server/sync/syncOffers.ts:133`, `syncSizes.ts:47` i `177`, `syncOffersHelpers.ts:46-63`.
- Poprawka: zapisywać tylko pole danego rozmiaru, a stan brać świeżo tuż przed zapisem.
- **M, ryzyko średnie. W osobnym wątku o synchronizacji.**

**20. Niepełna lista ofert z Allegro jest traktowana jako komplet.**
- Problem: gdy jedna strona listy się nie pobierze, reszta ofert jest pomijana, a synchronizacja kończy się jako udana.
- Gdzie: `modules/offers/server/sync/allegroListing.ts:24-30`.
- Poprawka: przerwać zadanie błędem.
- **S, ryzyko małe. W tym samym wątku.**

## Widoczność w Google i szybkość

**21. Strony produktów są słabo opisane dla Google.**
- Problem: każdy produkt ma tytuł „Informacje o produkcie”, listingi nie mają własnego, nie ma sitemap ani robots. Produkt „bez marki” nie ma na stronie nagłówka z nazwą, co widzi też klient.
- Gdzie: `app/(store)/product/[id]/page.tsx:22-26`, `modules/storefront/components/product/ProductPage.tsx:350`, brak `app/sitemap.ts` i `app/robots.ts`.
- Poprawka: tytuł i opis z marki, kategorii i koloru, prosta mapa strony, nagłówek zawsze.
- **S–M, ryzyko małe. Etap 5.** Biznesowo jeden z cenniejszych punktów przy małym ruchu.

**22. Sklep wysyła klientom kod Firestore, którego nie używa.**
- Problem: analityka ładuje razem z sobą bazę, logowanie i pliki. Na stronie głównej z ostatniego buildu to jeden plik 286 KB przed kompresją.
- Gdzie: `lib/firebase-client.ts:1-38`.
- Poprawka: osobny plik dla analityki, usunięcie `db` i `storage`.
- **S, ryzyko małe (sprawdzić logowanie do panelu). Etap 5.**

**23. Obrazy nie są zmniejszane.**
- Problem: miniatura 300 px pobiera oryginalny plik.
- Gdzie: `next.config.ts:9` (w katalogu głównym repo).
- Poprawka: najpierw sprawdzić rozmiary zdjęć. Jeśli są duże, zapisywać mniejszą miniaturę przy wgrywaniu. Włączenie optymalizacji w Next obciąża Cloud Run, gdzie pamięć już jest ryzykiem.
- **M, ryzyko średnie. Etap 5**, tylko jeśli pliki okażą się duże.

## Panel

**24. Chwilowy błąd sieci wylogowuje z panelu.**
- Problem: przy każdym błędzie odświeżenia tokenu sesja jest usuwana.
- Gdzie: `server/auth/actor.ts:94-97`.
- Poprawka: usuwać sesję tylko wtedy, gdy Firebase odrzuci token.
- **S, ryzyko małe (kod logowania, uruchomić testy auth). Etap 5.**

**25. Jedna błędna kategoria Allegro psuje całą listę kategorii.**
- Gdzie: `modules/catalog/server/queries.ts:114-121`, `modules/catalog/server/allegroCategories.ts:83-91`.
- Poprawka: przy błędzie pokazać „nie udało się pobrać” tylko w tym wierszu.
- **S, ryzyko małe. Etap 5.**

**26. Łączenie dwóch grup wariantów zostawia połączenia jednostronne.**
- Problem: dołączana jest tylko druga oferta, bez jej wcześniejszych powiązań.
- Gdzie: `modules/offers/server/edit-offer.ts:109-120`.
- Poprawka: połączyć obie listy.
- **S, ryzyko małe. Etap 5.**

**27. Usunięcie surowego zdjęcia może skasować równoległą zmianę produktu.**
- Problem: zapisywany jest cały produkt wczytany chwilę wcześniej.
- Gdzie: `modules/catalog/server/files.ts:46-54`.
- Poprawka: aktualizować tylko `rawPhotos`.
- **S, ryzyko małe. Etap 5.**

**28. Archiwa ZIP ze zdjęciami zajmują miejsce bez końca.**
- Problem: data usunięcia jest tylko opisem pliku i w kodzie nic go nie kasuje.
- Gdzie: `modules/catalog/server/files.ts:104-109`.
- Poprawka: reguła w Google Cloud „usuń `temp-downloads/` po 1 dniu”, bez kodu. Najpierw sprawdzić, czy już nie istnieje.
- **S, ryzyko małe. Etap 5.**

**29. Publiczny adres oferty oddaje ceny ze wszystkich kanałów i ID ofert Allegro.**
- Gdzie: `/api/offers/[id]` (`getPublicOffer`) i dane przekazywane do `ProductPage.tsx`.
- Poprawka: zwracać tylko cenę DTC, dostępność i pola używane przez koszyk.
- **S, ryzyko małe. Etap 5.**

## Porządki po refaktorze

**30. Porządki na etap 5 (S każdy, ryzyko małe):**
- Adres ngrok wpisany w 4 szablonach `modules/orders/emails/order/`. Bez zmiennej środowiskowej linki w mailach prowadziłyby donikąd.
- Zakomentowany kod w `CheckoutForms.tsx:152-166`, `AppSidebar` i `OrdersDataTable.tsx:144` oraz widoczne „Dodatkowe informacje (do implementacji)” w tabeli zamówień.
- Dwa komunikaty po jednej zmianie statusu (`useOrderActions.ts:99` i np. `155`).
- `view_cart` wysyłane ponownie przy każdej zmianie koszyka (`ShoppingCartPage.tsx:66-94`), co zawyża statystyki.
- Adresy `/api/sync/allegro-offers` i `/api/sync/gmc/availability` aplikacja raczej omija (uruchamia od razu worker). Przed usunięciem sprawdzić harmonogramy w Upstash.
- Kilka użyć `any`, m.in. `server/helpers.ts` i `InPostSelector.tsx:16`. Biome zgłasza 127 ostrzeżeń.

**31. Nie ruszać:** dzielenie dużych plików (ok. 400–470 linii), moduły importujące się niezgodnie ze schematem architektury i pojedyncze odczyty Firestore na stronie produktu (ukrywa je cache). Koszt bez efektu dla klienta. Poprawiać tylko przy okazji innych zmian.

## Podejrzenia, niepotwierdzone

- **Zamówienie Allegro anulowane przed pierwszym importem trafia do „Nowych” i zdejmuje stan w aplikacji.** Import nowego zamówienia kopiuje `fulfillment` i nie patrzy na status `CANCELLED` (`modules/orders/server/allegroOrders.ts:299`, aktualizacja w linii 334 patrzy). Potwierdzi to odpowiedź Allegro dla takiego zamówienia: jaki ma `fulfillment.status`.
- **Aplikacja może wystawiać na Allegro rozmiary ze stanem 0**, np. dopisane z tabeli rozmiarów (`updateSizeOffers`). Potwierdzi to próba na sandboxie.
- **Czas dostawy na stronie produktu może być nieaktualny**, bo zależy od godziny, a strona jest zapisana do 24 h. Potwierdzi to otwarcie tej samej strony przed 13:00 i po 13:00.

## Zakres

W całości przeczytałem: kod serwerowy zamówień, kasy, zwrotów, wysyłek, ofert, katalogu i autoryzacji (bez `legacyProduct.ts`, `sizingTableSyncHelpers.ts`, `returns/server/documents.ts` i `search/buildDocs.ts`), wszystkie trasy API, integracje oraz ekrany koszyka, kasy i zamówień. Pobieżnie albo wcale: formularze produktów i ofert, interfejs filtrów i wyszukiwarki, stronę główną, dashboard, strony informacyjne, skrypty i większość testów; knip nie był uruchamiany.

Nie znalazłem akcji ani trasy bez wymaganej kontroli dostępu. Potwierdzanie wpłat P24, ochrona przed podwójnym zwrotem Allegro i tworzenie przesyłek wyglądają poprawnie.
