# Wspólny notatnik

Rzeczy, które będą ważne później, a których nie widać w kodzie. Dla wszystkich agentów i każdej pracy nad aplikacją: funkcji, poprawek, refaktoru i wdrożeń.

**Zasady**

- Przed zadaniem przeczytaj sekcje, które go dotyczą.
- Notatka ma najwyżej 4 linie: co, kiedy będzie ważne, gdzie są szczegóły. Z datą.
- Zapisuj tylko to, co ustalił właściciel albo co zostało sprawdzone. Przypuszczenie oznacz jako przypuszczenie.
- **Usuwaj notatkę, gdy przestaje być potrzebna**, w tym samym commicie, który załatwia sprawę. Nie przekreślaj i nie przenoś do archiwum, historia jest w gicie.
- Gdy notatka, z której korzystasz, jest nieaktualna, popraw ją albo usuń. Gdy nie masz pewności, zapytaj właściciela.
- Bez sekretów, dziennika prac, planów funkcji (`docs/new-version/`) i rzeczy widocznych w kodzie.
- Gdy plik przekroczy ok. 200 linii, najpierw usuń nieaktualne wpisy, dopiero potem myśl o podziale.

## Przed najbliższym wdrożeniem na produkcję

- **Hotfix uprawnień czeka na wdrożenie** (2026-12-09): produkcja nadal ma akcje i route'y admina bez autoryzacji, poprawka jest tylko na `main`. Szczegóły: `docs/refactor/PLAN.md` §8. Właściciel odkłada wdrożenie (2026-12-11), sklep ma mały ruch. Wdraża on albo na jego wyraźne polecenie.
- **Strony panelu wysyłają dane przed sprawdzeniem dostępu** (2026-12-11): poprawka jest w refaktorze i na lokalnej gałęzi `hotfix/auth` (`47dec5c`), niewdrożona. Na kodzie produkcyjnym uruchomionym lokalnie wyciek jest potwierdzony.
- **Mail o wpłacie do zwrotu** (2026-12-11, gotowy w refaktorze): idzie na kontakt@kama-obuwie.pl. Po wdrożeniu sprawdź pierwszą wiadomość: czy doszła i nie trafiła do spamu. Gdy wysyłka się nie uda, zostaje tylko log `P24 PAYMENT NOT APPLIED`.
- **Pole `order` w odpowiedzi `POST /api/orders`** (2026-12-11): jest tylko dla kart otwartych przed wdrożeniem refaktoru, bez niego stary klient nie przechodzi do płatności. Usuń je z `src/app/api/orders/route.ts` i testu `cod.test.ts` ok. tydzień po wdrożeniu.
- **Rola jest czytana z `users` przy każdym żądaniu** (2026-12-11, krok 3.3b): przed wdrożeniem sprawdź na produkcji, że konta używane w panelu mają w swoim dokumencie `role` ADMIN albo VERIFIED. Sesja nie ma już pola `role`, więc po cofnięciu wdrożenia do starej wersji osoby zalogowane w nowej muszą zalogować się ponownie.
- **Brak zmiennej zatrzymuje start** (2026-12-11, krok 3.3a): serwer z `NODE_ENV=production` kończy się kodem 1, gdy brakuje dowolnej wymaganej zmiennej (lista: `src/server/env.ts`), więc Cloud Run zostawia poprzednią rewizję. Każdy `apphosting.yaml` (też `dev-testing`) musi mieć wszystkie. `next dev` tylko loguje.
- **`FIREBASE_CLIENT_EMAIL`** (2026-12-11, B22): `apphosting.yaml` mapuje nową nazwę na ten sam sekret co `NEXT_PUBLIC_FIREBASE_CLIENT_EMAIL`. Po jednym wdrożeniu usuń starą nazwę z yaml, `FALLBACK_NAMES` w `src/server/env.ts` i zapasowe odczyty w skryptach dev-stacku i testów. Zmień nazwę też w `.env.dev`.
- **Logowanie przez Google do panelu** (2026-12-11): testy go nie obejmują, sprawdź ręcznie.
- **Next 16 na App Hosting działa na backendzie dev** (2026-12-11, sprawdzone: sklep, listing, produkt, wyszukiwarka, odmowa dostępu bez sesji), choć nie ma go na liście wspieranych wersji. Niesprawdzone tam: logowanie do panelu, zakup, synchronizacje, kilka instancji.
- **Backend dev App Hosting działa** (2026-12-11, sprawdzony): `kama-obuwie-dev` w projekcie `kama-obuwie-ap`, wdraża automatycznie tylko z gałęzi `dev-testing` (wypchnięta 2026-12-11). Sekrety Redis mają tam stare nazwy `UPSTASH_REDIS_REST_URL` i `UPSTASH_REDIS_REST_TOKEN`, a backend nie ma dostępu do `ALLEGRO_USER_AGENT`. Gałąź `dev-testing` obchodzi to w swoim `apphosting.yaml`.
- **Na `dev-testing` trafia sama aplikacja** (2026-12-11): bez `docs`, `tests`, `playwright.config.ts` i `vitest.config.ts`, z własnym `apphosting.yaml` tej gałęzi. Przed wypchnięciem sprawdź listę plików commita (skrypt z `set -e`). Commit `01516d2` wypchnął `docs` do publicznego repo, razem z opisem braku autoryzacji na produkcji; `97d1aea` usuwa je z gałęzi, ale nie z historii.
- **App Hosting bierze najnowszą wersję sekretu dopiero przy wdrożeniu** (2026-12-11): zmiana w Google Cloud nie działa od razu, a zły sekret wychodzi przy następnym wdrożeniu. Tak backend dev przez pół godziny używał Redisa sklepu. Baza dev to `verified-unicorn-73375`.
- **Repo na GitHubie jest publiczne** (2026-12-11): nie wypychaj `main`, dopóki produkcja nie ma poprawki uprawnień albo repo nie jest prywatne. Dokumenty refaktoru opisują niezałatane luki produkcji.
- **Pamięć Cloud Run** (2026-12-11, apphosting-adapters#690): strony ISR (`/product/[id]`, `/listing/[categoryId]`) zapisują się na dysku w pamięci i mogą ją z czasem zapełnić. Po wdrożeniu obserwuj pamięć. Obejście ze zgłoszenia: `experimental.isrFlushToDisk: false`.
- **Odmiana słów w wyszukiwarce działa tylko częściowo** (2026-12-11, sprawdzone na żywym sklepie i dev): `sandalami` znajduje 50 wariantów, `sandałach` i `butami` zero, bo na App Hosting brakuje paczki `multilingual-stemmer`. Poprawka jest w `next.config.ts`. Po wdrożeniu sprawdź te dwa słowa.
- **Zod 4 sprawdzony tylko na danych dev** (2026-12-11): na dev wszystkie dokumenty przyjęte przez Zod 3 przyjmuje też Zod 4 z tym samym wynikiem. Dev nie ma pełnej historii, więc przed wdrożeniem sparsuj schematami dokumenty z produkcji (tylko odczyt, za zgodą właściciela). Liczby `z.number().int()` powyżej 2^53 są teraz odrzucane.

## Płatności i zwroty

- **Klient może opłacić zamówienie dwa razy** (2026-12-11, sprawdzone w sandboxie): wystarczy, że otworzy dwie strony P24 przed pierwszą wpłatą. Druga wpłata ma `isRedundant: true`, strona zamówienia obiecuje zwrot, a sklep wysyła właścicielowi tylko maila. Ważne przy funkcji zwrotów. Miejsce w kodzie: `reportUnappliedPayment` w `src/modules/checkout/server/unappliedPayment.ts`.
- **Wpłata może przyjść po anulowaniu zamówienia** (2026-12-11): zwrot uruchamiany samym anulowaniem jej nie obejmie. Przechodzi przez to samo miejsce w kodzie.
- **Formularz zwrotu działa tylko dla zamówień z Allegro** (2026-12-11): za zamówienia ze sklepu odmawia. Do czasu nowej funkcji zwroty P24 robi się ręcznie w panelu P24.
- **Zwroty z panelu sprzed refaktoru mogły nie dojść** (2026-12-11, sprawdzone w sandboxie): Allegro odrzuca żądanie bez `commandId` i `order` (422), a stary formularz ich nie wysyłał i mimo błędu zapisywał zwrot w zamówieniu. `refund` w starym zamówieniu nie dowodzi, że pieniądze wyszły. Przed wdrożeniem porównać z listą zwrotów w Allegro (`GET /payments/refunds`).
- **Kolekcja `refundAttempts`** (2026-12-11): dokument o ID zamówienia oznacza zwrot w toku albo bez znanego wyniku (zgubiona odpowiedź Allegro). Znika po zapisaniu zwrotu. Nie usuwać ręcznie bez sprawdzenia zwrotu w Allegro: chroni przed drugim przelewem.
- **Zwroty P24 przez API to osobna funkcja w panelu** (decyzja właściciela, 2026-12-11): anulowanie opłaconego zamówienia ma automatycznie zwracać wpłatę.
- **P24 przestaje ponawiać powiadomienia po udanej weryfikacji** (2026-12-11, z dokumentacji P24): jeśli nasz zapis padnie, a klient nie wróci na stronę, zamówienie zostanie nieopłacone. Przydałoby się cykliczne sprawdzanie zamówień UNPAID w P24. Ważne przy zadaniach w tle.

## Błędy do naprawy (odłożone przez właściciela 2026-12-11)

Właściciel odłożył wszystkie te poprawki: **nikt ich nie wprowadza bez jego wyraźnej zgody**. Propozycje to rekomendacje prowadzącego refaktor, właściciel ich jeszcze nie zatwierdził. Opisy sprawdzone w kodzie 2026-12-11. Po naprawie usuń wpis. Numery B odsyłają do `docs/refactor/PLAN.md` §10.

### Zamówienia i koszyk

- **Import z Allegro może zgubić zamówienie.** `takeAllegroOrderEvents` w `src/modules/orders/server/allegroOrders.ts` przesuwa kursor (`allegro:lastEventId` w Redis) przed zapisem zamówień. Po błędzie zostaje tylko log `orders.importAllegroOrder` albo `orders.updateAllegroOrder`, a zamówienie (lub jego anulowanie) nie wraca. Propozycja: przesuwać kursor dopiero po zapisaniu całej paczki. Uwaga: blokada `allegro:orderImport:<id>` trwa 300 s i po błędzie zatrzyma też ponowienie, więc trzeba ją wtedy zwolnić.
- **Dwa zamówienia naraz mogą sprzedać tę samą ostatnią parę.** `buildOrder` (`src/modules/checkout/server/buildOrder.ts`) sprawdza stan przed zapisem, a `saveStock` (`src/modules/offers/server/availability.ts`) odejmuje później i przycina wynik do 0, bez odmowy. Propozycja: sprawdzać i odejmować w jednej transakcji z zapisem zamówienia. Najpierw ustal, co ma się stać z rozpoczętą płatnością P24.
- **Dwie pozycje tego samego rozmiaru są sprawdzane osobno** w `buildOrder`, więc razem mogą przekroczyć stan. Zwykły koszyk łączy takie pozycje, zostają dwie karty przeglądarki albo bezpośrednie wywołanie API, więc ryzyko jest małe. Propozycja: zsumować ilości po `offerId` i rozmiarze przed sprawdzeniem.
- **Anulowanie zamówienia nie przywraca stanu** (z czytania kodu): `changeOrderStatus` w `src/modules/orders/server/service.ts` i import anulowań z Allegro poprawiają tylko statystyki. Stan wraca wyłącznie przy zwrocie wpłaty (`finishRefund`). Ustal z właścicielem, czy tak ma być, i sprawdź, co z zapasem robi samo Allegro.
- **Jedna nieistniejąca oferta psuje cały koszyk.** `fetchOffersData` (`src/modules/checkout/checkCartAvailability.ts`) rzuca błąd, gdy `/api/offers/<id>` odda 404, więc koszyk nie sprawdza żadnej pozycji, a zamówienia nie da się złożyć. Aplikacja nie usuwa ofert, dzieje się to po ręcznym usunięciu z bazy. Propozycja: oznaczyć tę pozycję jako niedostępną i napisać klientowi, którą usunąć; inne błędy zostawić błędami.
- **Data dostawy może wypaść w niedzielę lub święto (B24).** `calculateShippingDays` w `src/modules/storefront/store.ts`: dla 24.12.2026 przed 13:00 sklep pokazuje „U Ciebie w niedzielę” (27.12). Osobny błąd: pętla źle przechodzi przez koniec miesiąca, dla 30.04.2025 po 13:00 wychodzi 3 maja, czyli święto. Oba wyniki potwierdzone uruchomieniem. Propozycja: iść dzień po dniu, pomijając niedziele i święta; najpierw zapytać, czy sobota jest dniem dostawy.
- **Dwie wersje `useShoppingCart`.** `CheckoutForms`, `DeliveryMethodSelector` i `OrderSummary` używają `src/modules/checkout/hooks/useShoppingCart.ts`, reszta sklepu `ShoppingCartProvider`. Każda trzyma własną kopię koszyka, łączy je tylko `localStorage`. Propozycja: zostawić provider. Po zmianie sprawdź zakup do końca: hook zapisuje pusty koszyk od razu, a provider dopiero w efekcie.

### Zwroty

- **VAT na potwierdzeniu zwrotu: nie zmieniaj wzoru bez potwierdzenia.** `refundDocumentHtml` w `src/modules/returns/server/documents.ts` liczy VAT jako 23% kwoty brutto: dla 123 zł brutto wychodzi VAT 28,29 zł i netto 94,71 zł. Przy kwocie brutto zwykle liczy się 23/123, czyli VAT 23,00 zł i netto 100,00 zł. Z dokumentu pochodzi „Zmniejszenie kwoty podatku PTU”.
  Właściciel napisał (2026-12-11): „Powinno być tak, jak jest, poprawnie”. Można to rozumieć jako „obecne wyliczenie jest poprawne” albo „ma być policzone poprawnie”. Zapytaj właściciela lub księgową; jeśli wzór był zły, trzeba też ustalić, co z wystawionymi dokumentami.
- **„Razem” w oświadczeniu o odstąpieniu pomija liczbę sztuk.** `returnFormHtml` w tym samym pliku sumuje `price.amount` bez mnożenia przez `quantity`, więc 2 pary po 100 zł dają „Razem 100,00 PLN”. Propozycja: mnożyć. Najpierw potwierdź w dokumentacji Allegro, że cena pozycji zwrotu jest za sztukę (lista zwrotów w panelu tak ją pokazuje).
- **Jedno zamówienie, jeden zwrot wpłaty.** Po częściowym zwrocie `getRefundMethod` (`src/modules/returns/refund-method.ts`) odmawia następnego, a kolejny robi się w panelu Allegro. Propozycja: zostawić. Zmiana wymaga listy zwrotów zamiast jednego pola `refund` i innego ID w `refundAttempts`.

### Oferty Allegro i Google

Ścieżki `server/…` są w `src/modules/offers`.

- **Panel pokazuje „Podłączono konto Allegro” po cofnięciu dostępu.** `getAllegroConnection` (`src/integrations/allegro/auth.ts`) patrzy tylko, czy w bazie jest `refreshToken`. Strona `/admin-auth/allegro-connect` odsyła wtedy do panelu, więc z panelu nie da się połączyć konta ponownie. Propozycja: link „Połącz ponownie” w `AppSidebar` i wejście na tę stronę mimo zapisanego tokenu.
- **Nowe oferty rozmiarów nie mają faktury VAT ani stawki 23%.** Pola `payments` i `taxSettings` (`SALE_TERMS`) dodaje tylko `postOffer`. `createSizeOffer` w `src/modules/offers/server/allegro/sizeOffers.ts`, który wystawia brakujący lub usunięty rozmiar, ich nie wysyła. Propozycja: dodać je w obu miejscach; ustal też, czy uzupełnić oferty już wystawione (operacja masowa, tylko za zgodą).
- **„Zmień dostępność” może cofnąć sprzedaż.** Formularz wysyła stany wszystkich rozmiarów z chwili otwarcia, a `setAvailability` (`src/modules/offers/server/edit-offer.ts`) zapisuje całą mapę i wysyła ją na Allegro. Sprzedaż z czasu edycji wraca na stan. Propozycja: wysyłać tylko zmienione rozmiary i zapisywać je pojedynczo w transakcji.
- **Edycja oferty nadpisuje osobne ceny rozmiarów.** `editOffer` wysyła cenę AL1 do wszystkich rozmiarów na Allegro, nawet gdy zmieniono tylko tytuł, a `allegroIndividualPrices` w bazie zostaje stare. Tak samo `createSizeOffer` wystawia rozmiar w cenie ogólnej. Propozycja: wysyłać cenę z `allegroIndividualPrices`, gdy istnieje. Ustal, czy zmiana ceny AL1 w tym formularzu ma je kasować.
- **Zmiana ceny nie trafia do Google Merchant Center.** `changePrices` nic tam nie wysyła, a `editOffer` tylko dostępność, więc Google ma cenę DTC z dnia dodania. Niezgodność ceny ze stroną może skończyć się odrzuceniem produktu (przypuszczenie). Propozycja: wysyłać nową cenę DTC jako ostrzegający krok po zapisie; trzeba dopisać ją w `src/integrations/gmc/client.ts` i raz wyrównać stare produkty.
- **Usunięcie produktu zostawia jego ofertę (B12).** `deleteProduct` w `src/modules/catalog/server/service.ts` kasuje tylko produkt. Panel pozwala usuwać jedynie produkty na etapie „nowe”, które zwykle nie mają oferty, więc ryzyko jest małe. Propozycja: odmówić, gdy istnieje oferta z tym `productId`.
- **Dziecięcy „Rozmiar (new)” zostaje w odtwarzanej ofercie (B23).** Dotyczy tylko starych produktów (`buildLegacyOffer` w `server/allegro/legacyOffer.ts`): `removeDynamicSizeAndInsoleParameters` usuwa samo „Rozmiar”, a kod dopisuje „Rozmiar” także butom dziecięcym. Nowe produkty wysyłają dla nich „Rozmiar (new)”. Najpierw sprawdź na sandboxie, co Allegro przyjmuje; test unit `allegroOffers.test.ts` przypina obecne zachowanie.
- **Synchronizacja zeruje stan ofert nieaktywnych.** `syncAl1SizesForSignature` w `server/sync/syncSizes.ts`: oferta `INACTIVE` albo `ENDED` ze stanem powyżej 0 dostaje 0 w sklepie i na Allegro, także gdy jej publikacja jeszcze trwa. Do poprawy w osobnym wątku o synchronizacji. Ustal, które statusy mają zerować stan.
- **Synchronizacja ofert i GMC może stanąć po awarii.** Worker zapisuje paczkę jako wykonaną przed publikacją następnej, a stan `running` blokuje nową synchronizację do 7 dni. Ten sam osobny wątek, projekt: `docs/refactor/stage-3-architecture.md` punkt 8. Podsumowanie w logu zawsze podaje 0 błędów, bo `errorCount` w `server/sync/syncOffers.ts` nigdy nie rośnie.
- **Panel nie wie o nieudanej aktywacji oferty.** Allegro odpowiada 202 na zlecenie publikacji, a wyniku nikt nie odczytuje (`server/allegro/offers.ts`), więc rozmiar może nie być w sprzedaży bez ostrzeżenia. Propozycja: sprawdzać status po chwili w zadaniu w tle i pokazać błąd (pasuje do widoku akcji w tle, F9).
- **Treść trafia na Allegro przed zapisem produktu.** Zdjęcia, opis i parametry (`src/modules/offers/server/product-content.ts`) idą najpierw do ofert, więc gdy zapis w Firestore padnie, sklep i Allegro się różnią. Propozycja: najpierw zapis, potem Allegro z ostrzeżeniami, jak w `edit-offer.ts`. Uwaga na `updatePublished`, które czyta stary produkt.
- **Wystawianie wielu wariantów to jedno długie żądanie.** `postOffer` (`server/post-offer.ts`) idzie wariant po wariancie, po 4 rozmiary naraz, a ID ofert zapisuje dopiero po całym wariancie. Przerwanie żądania gubi ID wystawionych ofert i ponowienie może je zdublować (z czytania kodu). Propozycja: zapisywać ID od razu, docelowo zadanie w tle. Limitu czasu na App Hosting nie sprawdzono.
- **Allegro może nie znać koloru `brak`.** Dla wariantu bez drugiego koloru aplikacja wysyła „Kolor dodatkowy: brak” (`addMissingAllegroParameters` w `src/modules/catalog/components/helpers/allegroParameters.ts`). Sandbox odrzuca tę wartość, produkcja niesprawdzona. W testach na sandboxie podaj drugi kolor. Propozycja: pomijać parametr, ale dopiero po sprawdzeniu słownika produkcyjnego.

### Mniejsze

- **Sprzedaż nie odświeża indeksu wyszukiwarki.** `saveStock` nie woła `invalidateSearchIndex`, więc wyniki mogą traktować wyprzedany but jako dostępny do następnej zmiany oferty lub produktu, najdłużej 24 godziny. Propozycja: unieważniać tylko, gdy stan schodzi do 0 albo wraca, żeby nie budować indeksu po każdym zamówieniu.
- **Cztery zwykłe funkcje w `src/modules/catalog/actions.ts`** (`getImageUrl`, `getImagesUrls`, `uploadImageToStorage`, `deleteImageFromStorage`) sprawdzają sesję, ale nie wejście, i rzucają błąd zamiast zwracać wynik. Propozycja: przenieść do `createAction` razem z formularzami, które je wołają. To porządki, nie błąd widoczny dla użytkownika.

## Środowisko i testy

- **Allegro cytuje token w treści błędu OAuth** (2026-12-11, sprawdzone w sandboxie): odmowa odświeżenia ma `error_description: "Invalid refresh token: <token>"`. Nie loguj i nie pokazuj `error_description` z Allegro, wystarczy pole `error`.
- **Równoległe odświeżenie tokenu Allegro** (2026-12-11): w emulatorze odczyt w transakcji nie wstrzymuje drugiej instancji, obie pytają Allegro, a druga po odmowie bierze token z Firestore. Na prawdziwym Firestore niesprawdzone. Miejsce: `refreshInTransaction` w `src/integrations/allegro/auth.ts`.
- **Zod 4, pułapki przy nowych schematach** (2026-12-11, sprawdzone porównaniem 3 vs 4): `z.record(enum, …)` wymaga wszystkich kluczy, dla map częściowych użyj `z.partialRecord`. `.default()` pod `.optional()` i `.partial()` dodaje pole przy parsowaniu, a `.default({})` na obiekcie nie stosuje domyślnych wartości jego pól (użyj `.prefault({})`). Szczegóły: komentarze w `src/modules/catalog/schemas.ts`.
- **Kategorie i kolory obuwia z Allegro wymagają połączonego konta AL1** (2026-12-11): `modules/catalog/server/allegro*.ts` wołają Allegro przez `allegroRequest` (token użytkownika), a nie jak dawniej tokenem aplikacji. Bez AL1 strona kategorii nie otworzy się, a formularz produktu pokaże „Błąd pobierania kolorów.”.
- **Maile z dev-stacka idą na adres Gmail wpisany w kodzie** (2026-12-11), jeśli nie ustawiono `EMAIL_NONPROD_RECIPIENT`. Plik: `src/integrations/resend/client.ts`.
- **Sandbox Allegro: aktywacja ofert wisi** (2026-12-11): wystawione oferty zostają `INACTIVE` („Previous status changes have not been finished yet”), choć żądanie jest przyjęte. Testy nie mogą czekać na `ACTIVE`.
