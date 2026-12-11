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

## Zadania w tle

- **Synchronizacja ofert i GMC może stanąć po awarii** (2026-12-11, z czytania kodu): worker zapisuje paczkę jako wykonaną przed publikacją następnej, a stan `running` blokuje nową synchronizację do 7 dni. Właściciel chce to naprawić w osobnym wątku po refaktorze. Projekt: `docs/refactor/stage-3-architecture.md` punkt 8.
- **Import zamówień Allegro może zgubić zamówienie** (2026-12-11, z czytania kodu): kursor zdarzeń (`allegro:lastEventId` w Redis) przesuwa się przed zapisem zamówień. Gdy pobranie lub zapis jednego się nie uda, zostaje tylko wpis `orders.importAllegroOrder` w logu i zamówienie nie wraca przy następnym uruchomieniu. Plik: `src/modules/orders/server/allegroOrders.ts`.

## Oferty Allegro i sklep

- **Synchronizacja zeruje stan ofert nieaktywnych** (2026-12-11, z czytania kodu i próby w sandboxie): oferta `INACTIVE` albo `ENDED` ze stanem powyżej 0 dostaje 0 w sklepie i na Allegro. Dotyczy też oferty, której publikacja jeszcze się nie skończyła. Do poprawy razem z synchronizacją, w osobnym wątku.
- **Panel nie wie o nieudanej aktywacji oferty** (2026-12-11): Allegro odpowiada 202 na zlecenie publikacji, a wyniku nikt potem nie odczytuje.
- **Edycja oferty nadpisuje ceny AL1 wszystkich rozmiarów** (2026-12-11, z czytania kodu), a `allegroIndividualPrices` zostaje ze starymi wartościami. Czeka na decyzję właściciela.
- **„Zmień dostępność” zapisuje całą mapę stanów** (2026-12-11): sprzedaż w trakcie edycji formularza zostanie cofnięta.
- **Treść oferty trafia na Allegro przed zapisem produktu** (2026-12-11): gdy zapis w Firestore padnie, sklep i Allegro się różnią.
- **Zmiana stanu przez zamówienie nie odświeża indeksu wyszukiwarki** (2026-12-11): indeks poprawia się przy następnej zmianie oferty lub produktu.
- **Dwie wersje `useShoppingCart`** (2026-12-11): `modules/checkout/hooks/useShoppingCart.ts` i `ShoppingCartProvider`. Przed zmianą koszyka sprawdź, której używa ekran.


## Środowisko i testy

- **Allegro cytuje token w treści błędu OAuth** (2026-12-11, sprawdzone w sandboxie): odmowa odświeżenia ma `error_description: "Invalid refresh token: <token>"`. Nie loguj i nie pokazuj `error_description` z Allegro, wystarczy pole `error`.
- **Równoległe odświeżenie tokenu Allegro** (2026-12-11): w emulatorze odczyt w transakcji nie wstrzymuje drugiej instancji, obie pytają Allegro, a druga po odmowie bierze token z Firestore. Na prawdziwym Firestore niesprawdzone. Miejsce: `refreshInTransaction` w `src/integrations/allegro/auth.ts`.
- **Zod 4, pułapki przy nowych schematach** (2026-12-11, sprawdzone porównaniem 3 vs 4): `z.record(enum, …)` wymaga wszystkich kluczy, dla map częściowych użyj `z.partialRecord`. `.default()` pod `.optional()` i `.partial()` dodaje pole przy parsowaniu, a `.default({})` na obiekcie nie stosuje domyślnych wartości jego pól (użyj `.prefault({})`). Szczegóły: komentarze w `src/modules/catalog/schemas.ts`.
- **Kategorie i kolory obuwia z Allegro wymagają połączonego konta AL1** (2026-12-11): `modules/catalog/server/allegro*.ts` wołają Allegro przez `allegroRequest` (token użytkownika), a nie jak dawniej tokenem aplikacji. Bez AL1 strona kategorii nie otworzy się, a formularz produktu pokaże „Błąd pobierania kolorów.”.
- **Maile z dev-stacka idą na adres Gmail wpisany w kodzie** (2026-12-11), jeśli nie ustawiono `EMAIL_NONPROD_RECIPIENT`. Plik: `src/integrations/resend/client.ts`.
- **Sandbox Allegro: aktywacja ofert wisi** (2026-12-11): wystawione oferty zostają `INACTIVE` („Previous status changes have not been finished yet”), choć żądanie jest przyjęte. Testy nie mogą czekać na `ACTIVE`.
- **Sandbox Allegro nie zna wartości `brak` dla „Kolor dodatkowy”** (2026-12-11), a aplikacja wysyła ją dla wariantów bez drugiego koloru. Na produkcji niesprawdzone. W sandboxie podaj drugi kolor.
