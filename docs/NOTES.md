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

- **Hotfix uprawnień czeka na wdrożenie** (2026-12-09): produkcja nadal ma akcje i route'y admina bez autoryzacji, poprawka jest tylko na `main`. Szczegóły: `docs/refactor/PLAN.md` §8.
- **Strony panelu wysyłają dane przed sprawdzeniem dostępu** (2026-12-11): poprawka `90b21c8` jest tylko w refaktorze, `hotfix/auth` jej nie ma. Na produkcji jest ten sam wzorzec kodu (nie testowano na żywo).
- **Nadpłaty P24** (2026-12-11): musi działać automatyczny zwrot albo mail do właściciela o wpłacie do zwrotu. Adres maila poda właściciel. Szczegóły: „Płatności i zwroty” niżej.
- **Sekrety** (2026-12-11): bez `P24_CRC` webhook P24 odpowiada 503, a bez `QSTASH_CURRENT_SIGNING_KEY` i `QSTASH_NEXT_SIGNING_KEY` synchronizacje są odrzucane. Sprawdź, czy są ustawione na produkcji.
- **Logowanie przez Google do panelu** (2026-12-11): testy go nie obejmują, sprawdź ręcznie.
- **Próbne wdrożenie na backend dev** (2026-12-09): dev-stack nie sprawdza Cloud Run, sekretów ani wielu instancji.
- **Firebase App Hosting nie ma Next 16 na liście wspieranych wersji** (2026-12-11, 15.5 też na niej nie ma). Build przez adapter 14.0.22 przechodzi lokalnie, prawdziwego wdrożenia nie było. Sprawdź najpierw na backendzie dev.
- **Backend dev App Hosting działa** (2026-12-11, sprawdzony): `kama-obuwie-dev` w projekcie `kama-obuwie-ap`, wdraża automatycznie tylko z gałęzi `dev-testing` (wypchnięta 2026-12-11). Sekrety Redis mają tam stare nazwy `UPSTASH_REDIS_REST_URL` i `UPSTASH_REDIS_REST_TOKEN`, a backend nie ma dostępu do `ALLEGRO_USER_AGENT`. Gałąź `dev-testing` obchodzi to w swoim `apphosting.yaml`.
- **Repo na GitHubie jest publiczne** (2026-12-11): nie wypychaj `main`, dopóki produkcja nie ma poprawki uprawnień albo repo nie jest prywatne. Dokumenty refaktoru opisują niezałatane luki produkcji.
- **Pamięć Cloud Run** (2026-12-11, apphosting-adapters#690): strony ISR (`/product/[id]`, `/listing/[categoryId]`) zapisują się na dysku w pamięci i mogą ją z czasem zapełnić. Po wdrożeniu obserwuj pamięć. Obejście ze zgłoszenia: `experimental.isrFlushToDisk: false`.
- **Odmiana słów w wyszukiwarce** (2026-12-11): paczka z adaptera może nie zawierać `multilingual-stemmer`, a wyszukiwarka wtedy po cichu działa gorzej. Po wdrożeniu `?q=sandalami` ma dać wyniki, a w logu nie może być `multilingual-stemmer failed to load`.
- **Zod 4 sprawdzony tylko na danych dev** (2026-12-11): na dev wszystkie dokumenty przyjęte przez Zod 3 przyjmuje też Zod 4 z tym samym wynikiem. Dev nie ma pełnej historii, więc przed wdrożeniem sparsuj schematami dokumenty z produkcji (tylko odczyt, za zgodą właściciela). Liczby `z.number().int()` powyżej 2^53 są teraz odrzucane.

## Płatności i zwroty

- **Klient może opłacić zamówienie dwa razy** (2026-12-11, sprawdzone w sandboxie): wystarczy, że otworzy dwie strony P24 przed pierwszą wpłatą. Druga wpłata ma `isRedundant: true`, strona zamówienia obiecuje zwrot, ale nikt go nie zleca. Ważne przy funkcji zwrotów. Miejsce w kodzie: `reportUnappliedPayment` w `server-actions/p24Internal.ts`.
- **Wpłata może przyjść po anulowaniu zamówienia** (2026-12-11): zwrot uruchamiany samym anulowaniem jej nie obejmie. Przechodzi przez to samo miejsce w kodzie.
- **Formularz zwrotu nie zwraca pieniędzy za zamówienia ze sklepu** (2026-12-11): pokazuje „Wpłata została zwrócona.”, ale zleca zwrot tylko w Allegro. Do czasu nowej funkcji zwroty P24 robi się ręcznie w panelu P24. Plik: `components/adminPanel/orders/forms/SendRefundForm.tsx`.
- **Zwroty P24 przez API to osobna funkcja w panelu** (decyzja właściciela, 2026-12-11): anulowanie opłaconego zamówienia ma automatycznie zwracać wpłatę.
- **P24 przestaje ponawiać powiadomienia po udanej weryfikacji** (2026-12-11, z dokumentacji P24): jeśli nasz zapis padnie, a klient nie wróci na stronę, zamówienie zostanie nieopłacone. Przydałoby się cykliczne sprawdzanie zamówień UNPAID w P24. Ważne przy zadaniach w tle.

## Zadania w tle

- **Synchronizacja ofert i GMC może stanąć po awarii** (2026-12-11, z czytania kodu): worker zapisuje paczkę jako wykonaną przed publikacją następnej, a stan `running` blokuje nową synchronizację do 7 dni. Właściciel chce to naprawić w osobnym wątku po refaktorze. Projekt: `docs/refactor/stage-3-architecture.md` punkt 8.

## Środowisko i testy

- **Zod 4, pułapki przy nowych schematach** (2026-12-11, sprawdzone porównaniem 3 vs 4): `z.record(enum, …)` wymaga wszystkich kluczy, dla map częściowych użyj `z.partialRecord`. `.default()` pod `.optional()` i `.partial()` dodaje pole przy parsowaniu, a `.default({})` na obiekcie nie stosuje domyślnych wartości jego pól (użyj `.prefault({})`). Szczegóły: komentarze w `firebase/schemas/productsSchemas.ts`.
- **Maile z dev-stacka idą na adres Gmail wpisany w kodzie** (2026-12-11), jeśli nie ustawiono `EMAIL_NONPROD_RECIPIENT`. Plik: `server-actions/emails/orderEmails.ts`.
- **Sandbox InPost odrzuca nowe przesyłki** (2026-12-11, `debt_collection`): najpewniej skończyły się środki na koncie testowym. Doładowuje je właściciel w panelu sandboxa. Do tego czasu test InPost nie przechodzi.
