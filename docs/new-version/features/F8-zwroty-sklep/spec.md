# F8. Zwroty ze sklepu internetowego

Status: **zaakceptowany** (2026-12-11). Kod dopiero po zakończeniu refaktoryzacji.
Makieta **zaakceptowana** (2026-12-11): strona klienta w wariancie D (`mockup/klient-d.html`), panel w wariancie A (`mockup/panel-a.html`). Pozostałe warianty zostają tylko do porównania. Treść maili nie jest ostateczna, patrz §7.

## 1. Cel i problem

Klienci sklepu zgłaszają dziś zwroty w formularzu InPost, a my akceptujemy je w panelu Szybkich Zwrotów. Są z tym trzy problemy:

- zgłoszenia nie są powiązane z zamówieniami i trafiają się wśród nich pomyłki klientów innych sklepów,
- zwroty sklepowe i z Allegro obsługuje się w dwóch różnych miejscach,
- panel nie umie zwrócić wpłaty za buty zwrócone do sklepu.

**Po wdrożeniu:** klient zgłasza zwrot na kama-obuwie.pl do konkretnego zamówienia i od razu dostaje kod nadania. Zwrot widać w panelu w tej samej tabeli co zwroty z Allegro.

**Poza zakresem:** zwrot wpłaty z poziomu zamówienia i przy odrzucaniu zamówienia (zostaje ręcznie w panelu Przelewy24), oddawanie podwójnych wpłat, reklamacje, wymiany, zwroty zamówień z Allegro, zwroty nadane innym przewoźnikiem.

### Dlaczego nie formularz InPost

Udokumentowane API InPost nie pozwalają obsłużyć jego zgłoszeń w naszym panelu:

| API | Lista zgłoszeń | Numer zamówienia | Akceptacja i odrzucenie |
|---|---|---|---|
| [Nowe Returns API](https://developers.inpost-group.com/returns) | nie | nie | nie |
| [Starsze Returns REST API](https://dokumentacja-inpost.atlassian.net/wiki/spaces/PL/pages/1043791894/InPost+Returns+REST+API) | tak | nie | nie |

Nowe API służy do tworzenia zwrotów przez sklep, więc pasuje do własnego formularza.

## 2. User stories

- Jako klient podaję numer zamówienia i e-mail i od razu przechodzę dalej.
- Jako klient, który nie zna numeru, podaję e-mail, klikam link z wiadomości i wybieram zamówienie, które chcę zwrócić.
- Jako klient wybieram, które produkty i ile sztuk zwracam, i od razu dostaję kod nadania.
- Jako pracownik widzę zwroty ze sklepu i z Allegro w jednej tabeli i filtruję je po źródle.
- Jako pracownik po otrzymaniu paczki jednym przyciskiem zwracam wpłatę i przywracam stan magazynowy.
- Jako pracownik wstrzymuję albo odrzucam zwrot, gdy w paczce coś się nie zgadza.

## 3. Przepływ

### 3.1. Klient

1. Wchodzi na `/info/returns`. Formularz jest od razu na stronie.
2. Potwierdza, że zamówienie jest jego:
   - **numer zamówienia i e-mail (domyślnie):** jeśli oba się zgadzają, od razu widzi to zamówienie,
   - **„Nie mam numeru zamówienia”:** podaje sam e-mail i dostaje jednorazowy link ważny 30 minut, a po kliknięciu widzi swoje zamówienia.
3. Wybiera produkty, ilość i powód (lista w §3.6). Może dodać opis.
4. Przy zamówieniu za pobraniem podaje numer konta i właściciela.
5. Widzi podsumowanie i potwierdza zwrot.
6. Dostaje kod nadania na ekranie i mailem.

Po wpisaniu samego e-maila strona zawsze pokazuje ten sam komunikat: „Jeśli mamy zamówienia na ten adres, wysłaliśmy link”. Nikt nie sprawdzi w ten sposób, czy dana osoba u nas kupowała.

### 3.2. Kiedy kod nie jest wydawany od razu

| Sytuacja | Co się dzieje |
|---|---|
| Zamówienie nie wysłane albo anulowane | Formularz nie przyjmuje zwrotu i kieruje do kontaktu |
| Produkt już zgłoszony do zwrotu, zwrócony, odrzucony albo z wygasłym kodem | Nie można go wybrać drugi raz. Strona kieruje do kontaktu mailowego |
| Klient pomylił się w zgłoszeniu | Nie może go sam anulować ani poprawić. Strona z kodem kieruje do kontaktu mailowego |
| Ponad 60 dni od doręczenia (gdy nie znamy tej daty, od wysyłki) | Komunikat „Nie udało się utworzyć zwrotu” i „Napisz do nas”, bez kodu |
| Nie znaleziono zamówienia | Komunikat z kontaktem do sklepu, bez kodu |

**Zwrot po terminie** (31–60 dni od doręczenia) przyjmujemy jak każdy inny: kod od razu, bez ostrzeżeń i osobnych maili. Pracownik widzi w karcie zwrotu, ile dni minęło od terminu. Strona nadal podaje 30 dni jako termin zwrotu.

### 3.3. Pracownik

1. Otwiera „Zwroty”. Widzi jedną tabelę z filtrem źródła (Wszystkie, Allegro, Sklep) i statusu.
2. Gdy paczka dotrze, sprawdza buty i klika „Zatwierdź i zwróć wpłatę”. Jeśli coś się nie zgadza, wstrzymuje albo odrzuca zwrot (§3.5).
3. Widzi podpowiedziane produkty i kwotę. Może je zmienić. Stan magazynowy wraca domyślnie, ale przy uszkodzonych butach można to wyłączyć dla danego produktu.
4. System od razu przywraca stan magazynowy, zleca zwrot wpłaty i tworzy dokument zwrotu. Stan nie czeka na potwierdzenie P24 i nie cofa się, gdy P24 odmówi.

Przy pobraniu panel pokazuje numer konta. Pracownik robi przelew w banku i klika „Wpłata została zwrócona”.

### 3.4. Statusy

| Status | Skąd się bierze |
|---|---|
| Utworzony | InPost wydał kod |
| Nadany | śledzenie InPost: klient włożył paczkę do Paczkomatu |
| Dostarczony | śledzenie InPost: paczka dotarła do nas |
| Zwrot wpłaty w toku | zwrot zlecony w P24, bez potwierdzenia |
| Zakończony | wpłata zwrócona |
| Wstrzymany | paczka dotarła, ale pracownik musi coś wyjaśnić |
| Odrzucony | decyzja pracownika po sprawdzeniu paczki |
| Wygasł | kod nie został użyty w terminie |
| Wymaga sprawdzenia | InPost lub P24 nie odpowiedział i nie wiadomo, czy operacja się udała, albo P24 odmówił zwrotu |

Etapów między nadaniem a dostarczeniem nie pokazujemy.

**Odświeżanie:** automatycznie 3 razy dziennie (12:00, 14:00, 16:00) i przyciskiem „Odśwież statusy” nad tabelą. Sprawdzamy tylko zwroty, które jeszcze do nas nie dotarły i nie wygasły. Jedno zapytanie obejmuje 10 paczek, więc to kilka zapytań na raz.

Alternatywą są webhooki InPost, czyli powiadomienia wysyłane do nas od razu. Odrzucone na start: konfiguruje je ręcznie zespół InPost, wymagają publicznego, zabezpieczonego adresu, a kilka godzin opóźnienia nic tu nie zmienia.

Kody zdarzeń do sprawdzenia na środowisku testowym: nadanie to prawdopodobnie `FMD.1001` (a najpóźniej `FMD.1002`, odbiór przez kuriera), dostarczenie `EOL.1001` i pokrewne.

### 3.5. Wstrzymanie i odrzucenie po sprawdzeniu paczki

**Wstrzymaj zwrot:** gdy w paczce są inne buty, jest pusta albo coś wymaga wyjaśnienia z klientem. Pracownik wpisuje powód, klient dostaje mail. Zwrot zostaje w „Do zrobienia”, a pracownik później go zatwierdza albo odrzuca.

**Odrzuć zwrot:** powód jest wymagany, a klient widzi go w mailu. Mail prosi też klienta, żeby napisał lub zadzwonił i powiedział, co zrobić z paczką: odesłać do niego czy na inny adres. Tego pytania nie ma przy pustej paczce i przy zwrocie zgłoszonym do innego zamówienia, bo nie ma czego odsyłać. Odrzucenie nie zwraca wpłaty i nie zmienia stanu magazynowego.

| Powód | Uwagi |
|---|---|
| To nie są nasze buty | |
| Pusta albo niekompletna paczka | |
| Buty uszkodzone lub noszone | Pracownik może też zamiast tego obniżyć kwotę, patrz niżej |
| Zwrot zgłoszony do innego zamówienia | Mail informuje, że wpłata wróci z właściwego zamówienia |
| Inny powód | Opis obowiązkowy |

**Uszkodzone buty.** Pracownik ma obie możliwości: obniżenie kwoty i pełną odmowę. Pełna odmowa w ustawowym terminie 14 dni jest ryzykowna. Art. 34 ust. 4 mówi o odpowiedzialności klienta za zmniejszenie wartości towaru, a nie o utracie prawa do zwrotu. Bezpieczniejsze jest obniżenie kwoty z podaniem powodu. Przy zwrotach po 14 dniach, które przyjmujemy dobrowolnie, regulamin może wymagać butów nieużywanych i nieuszkodzonych. Dziś tego nie wymaga. Do sprawdzenia z prawnikiem.

**Zwrot zgłoszony do innego zamówienia.** Pracownik odrzuca zgłoszenie, wpłatę za właściwe zamówienie oddaje ręcznie w panelu Przelewy24, a stan magazynowy poprawia ręcznie. Panel o tym przypomina.

**Podwójna wpłata.** Suma zwrotów do jednego zamówienia nie może przekroczyć wpłaty. Gdy nie ma już czego oddać, panel pokazuje „Brak wpłaty do zwrotu”, jak dziś przy Allegro. Pilnuje tego serwer. Obecny warunek trzeba rozszerzyć: sprawdza tylko wpłaty Allegro i blokuje drugi zwrot także wtedy, gdy oddano tylko część. Zwrotów zrobionych ręcznie w panelu Przelewy24 nasz system nie zna, patrz §11.

### 3.6. Powody zwrotu podawane przez klienta

Za małe, Za duże, Wyglądają inaczej, niż się spodziewałem(-am), Nie podobają mi się, Zamówione do porównania, Zamówione przez pomyłkę, Przyszły inne buty, Uszkodzone lub z wadą, Dostawa trwała za długo, Inny powód, Nie chcę podawać.

Lista opiera się na powodach z API Allegro, więc oba źródła mogą mieć w tabeli te same nazwy. Przy wadzie formularz podpowiada też reklamację. Gdy klient wybrał „Przyszły inne buty”, panel ostrzega przy odrzucaniu, że pomyłka mogła być po naszej stronie.

### 3.7. Kontakt i nowy kod

Wszędzie, gdzie kierujemy klienta do kontaktu, na pierwszym miejscu jest e-mail. Telefon może być obok jako dodatkowy.

**„Wyślij nowy kod”** w panelu: gdy kod wygasł albo klient się pomylił i napisał do nas. System tworzy w InPost nowy zwrot, zapisuje nowy kod i wysyła go klientowi naszym mailem.

Według [specyfikacji API](https://developers.inpost-group.com/openapi/returns-v1.json) kodu nie da się przedłużyć ani anulować, można tylko utworzyć nowy zwrot. Numer zamówienia nie jest opisany jako unikalny. Drugi kod do tego samego zamówienia trzeba sprawdzić na środowisku testowym. Stary kod działa do swojej daty ważności, więc śledzimy oba numery paczek.

## 4. Kwota zwrotu i koszt dostawy

| Przypadek | Zwracamy |
|---|---|
| Całe zamówienie | cenę produktów i zapłaconą dostawę (9,99 zł) |
| Część zamówienia | tylko cenę zwracanych produktów |
| Reszta zamówienia po wcześniejszym częściowym zwrocie | cenę produktów i dostawę |

**Całość.** Ustawa o prawach konsumenta, [Dz.U. 2026 poz. 1244](https://api.sejm.gov.pl/eli/acts/DU/2026/1244/text.pdf):

> Art. 32. 1. Przedsiębiorca ma obowiązek niezwłocznie, nie później niż w terminie 14 dni od dnia otrzymania oświadczenia konsumenta o odstąpieniu od umowy, zwrócić konsumentowi wszystkie dokonane przez niego płatności, w tym koszty dostarczenia towaru.

> Art. 7. Konsument nie może zrzec się praw przyznanych mu w ustawie. Postanowienia umów mniej korzystne dla konsumenta niż postanowienia ustawy są nieważne, a w ich miejsce stosuje się przepisy ustawy.

Ustawa daje na odstąpienie 14 dni (art. 27). Dni 15–30 to dobrowolne wydłużenie w naszym regulaminie, który obiecuje w nich taki sam zwrot. Dla prostoty stosujemy jedną zasadę przez całe 30 dni.

**Część:** [UOKiK wyjaśnia](https://prawakonsumenta.uokik.gov.pl/pytania-i-odpowiedzi/odstapienie-od-umowy/), że przy stałej opłacie za dostawę sprzedawca nie musi nic z niej oddawać. U nas opłata jest stała.

Trzeci wiersz tabeli to ostrożna interpretacja, bo klient odstępuje wtedy ostatecznie od całej umowy. Do potwierdzenia z prawnikiem, jeśli kwota ma znaczenie. Dotyczy to tylko zamówień poniżej 55 zł, bo powyżej dostawa jest darmowa.

## 5. Stany

- **Pusty:** brak zwrotów, brak zamówień możliwych do zwrotu.
- **Ładowanie:** tworzenie kodu, zlecanie zwrotu wpłaty. Przycisk zablokowany.
- **Wygasły lub użyty link:** komunikat i przycisk „Wyślij nowy link”.
- **Błąd InPost:** zgłoszenie jest zapisane, klient widzi, że kod przyjdzie mailem, a pracownik ponawia z panelu.
- **Błąd Allegro:** zwroty ze sklepu nadal się wyświetlają, a nad tabelą jest ostrzeżenie. Dziś błąd Allegro przekierowuje całą stronę.
- **Częściowa porażka:** wpłata zwrócona, ale stan magazynowy lub dokument nie. Zwrot wpłaty nie jest powtarzany, a brakujący krok można ponowić osobno.

## 6. Dane

**Allegro bez zmian:** zwroty pobieramy na bieżąco z API (ostatnie 30 dni) i nie zapisujemy ich.

**Nowa kolekcja Firestore `returns`**, tylko dla zwrotów ze sklepu:

- `orderId`, `orderNumber`, dane kontaktowe klienta,
- `items[]`: ID pozycji zamówienia, ilość, powód,
- `description`, `status`, `createdAt`, historia zmian (kto, co, kiedy),
- `inpost`: ID przesyłki, kod, numer śledzenia, data ważności,
- `bankAccount`: tylko przy pobraniu,
- `refund`: kwota, status, identyfikatory żądania P24,
- `stockRestoredAt`, `refundDocument`.

**Zmiany w `orders`:**

- informacja o statusie zwrotu wpłaty P24 w istniejącym polu `refund`,
- data doręczenia,
- e-mail zapisany małymi literami do wyszukiwania. Starsze zamówienia trzeba uzupełnić jednorazowym skryptem.

**Redis:** skrót jednorazowego linku z czasem życia 30 minut, limity prób.

Wszystko walidowane przez Zod.

## 7. Wywołania zewnętrzne

| Usługa | Operacja | Uwagi |
|---|---|---|
| InPost Returns API | utworzenie zwrotu z kodem, odczyt zwrotu | OAuth, token ważny ok. 10 minut. Ważność kodu podajemy sami: 14 dni |
| InPost Tracking API | status paczek | do 10 numerów w zapytaniu |
| Przelewy24 | `POST /api/v1/transaction/refund` | kwota w groszach, potwierdzenie przez `urlStatus` |
| Resend | dwa nowe maile | patrz niżej |

**Maile:**

1. **Potwierdzenie zgłoszenia** z listą produktów i kodem. [Art. 30 ust. 4](https://lex-gpt.pl/akty/ustawa-o-prawach-konsumenta/art-30) wymaga potwierdzenia otrzymania oświadczenia złożonego na stronie.
2. **Wpłata zwrócona** z kwotą, po potwierdzeniu zwrotu przez P24 lub pracownika.

Dochodzą do tego maile: jednorazowy link, nowy kod, zwrot wstrzymany, zwrot odrzucony z powodem.

**Treść maili** w makiecie jest robocza, zatwierdzony jest tylko ich układ i zestaw. Przy wdrażaniu etapu 3 agent przygotowuje kilka wersji każdego maila (temat, nagłówek, treść), a użytkownik wybiera. Mają być uprzejme i ludzkie, nie „wprost”, ale od razu ma być jasne, że chodzi o zwrot.

**Ważność kodu:** w InPost ustala ją sklep w panelu („Zasady zwrotów”, „Wygaśnięcie kodu”), a przez API można podać własną datę, najwcześniej 7 dni od zgłoszenia. Bez niej InPost bierze ustawienie z konta. Podajemy 14 dni, bo tyle ustawa daje na odesłanie towaru (art. 34 ust. 1). Zapisujemy datę, którą odeśle InPost.

**Koszty:** zwrot opłaca sklep, jak dziś. [InPost podaje](https://szybkiezwroty.pl), że płaci się tylko za paczki nadane, a samo wygenerowanie kodu nic nie kosztuje. Cena przy API do potwierdzenia z opiekunem.

**Klucze InPost** (sprawdzone 2026-12-16). Potrzebne są `client_id` i `client_secret` z zakresami `api:returns:read`, `api:returns:write` i `api:tracking:read` oraz `organizationId`. Klucze są osobne dla środowiska testowego (`stage-api.inpost-group.com`) i produkcyjnego (`api.inpost-group.com`). Token ShipX ich nie zastępuje.

- **Droga:** napisać na integracja@inpost.pl z listą zakresów. InPost przysyła zaproszenie do `merchant.inpost-group.com` i tam generuje się klucze ([instrukcja wtyczki WooCommerce](https://developers.inpost-group.com/plugins/woocommerce), [uwierzytelnianie](https://developers.inpost-group.com/authentication)). Droga zapasowa to [formularz wsparcia](https://inpost.pl/formularz-wsparcie), powód „Udzielenie dostępu do API”.
- **„Tworzenie organizacji tymczasowo wyłączone”:** InPost nigdzie nie opisuje tego komunikatu, jego przyczyny ani terminu. [Status usług](https://developers.inpost-group.com/status) nie pokazuje awarii, ale portalu nie obejmuje. Najpewniej chodzi o stopniowe udostępnianie: samodzielna obsługa jest „w trakcie wdrażania” co najmniej od [stycznia 2026](https://web.archive.org/web/20260116100655/https://developers.inpost-group.com/authentication), a polscy klienci są w fazie [„Friends and Family”](https://developers.inpost-group.com/migration-guide). To wniosek, nie informacja od InPost.
- **`organizationId`:** w Polsce wtyczki wymagają „brand ID”, a nie zwykłego ID organizacji. Ze złym ID połączenie i odczyt działają, a tworzenie przesyłek jest odrzucane. Specyfikacja Returns API tego nie wyjaśnia, więc trzeba spytać InPost.
- **Umowa:** [Returns API](https://developers.inpost-group.com/returns) jest dla firm z aktywną umową logistyczną. Samo konto w Managerze Paczek może nie wystarczyć.
- **Niepotwierdzone, pytania do InPost:** czy nasza firma ma już organizację, czy środowisko testowe można dostać bez produkcyjnej, jaki jest termin i cena zwrotu przez API.
- **Proponowane zmienne:** `INPOST_GLOBAL_BASE_URL`, `INPOST_GLOBAL_CLIENT_ID`, `INPOST_GLOBAL_CLIENT_SECRET`, `INPOST_GLOBAL_ORGANIZATION_ID`. Testowe w `.env.dev`, produkcyjne tylko w Secret Managerze.

**Starsze API zwrotów** nadal nie są wybrane. InPost 2026-08-05 oznaczył oba jako stare i [zachęca do przejścia](https://dokumentacja-inpost.atlassian.net/wiki/spaces/PL/pages/2020704257) na nowe. Daty wyłączenia nie podał.

- [REST „Legacy”](https://dokumentacja-inpost.atlassian.net/wiki/spaces/PL/pages/1043791894): osobne klucze, testowe z integracja@inpost.pl, produkcyjne od opiekuna. Nie wymaga Merchant Portal. Zwraca kod i numer śledzenia. To pierwsza droga zapasowa, jeśli InPost jeszcze wydaje do niego dostęp.
- [XML](https://dokumentacja-inpost.atlassian.net/wiki/spaces/PL/pages/98795521) (po angielsku „Deprecated”): wysyła login i hasło Managera Paczek w każdym żądaniu, a numer śledzenia podaje dopiero raport po nadaniu. Wymaga włączonej usługi szybkich zwrotów. Ostateczność.

Zmiana API to decyzja użytkownika.

## 8. Bezpieczeństwo

- Po samym e-mailu nigdy nie pokazujemy zamówień. Potrzebny jest link z wiadomości albo numer zamówienia.
- Limity prób na adres IP i e-mail. Dziś publiczne endpointy ich nie mają (B5 w planie refaktoryzacji).
- Kwoty, pozycje i termin zawsze sprawdza serwer. Formularz przesyła tylko ID pozycji i ilość.
- Zwrot wpłaty mogą wykonać `ADMIN` i `VERIFIED`.
- Dwa kliknięcia albo dwie osoby naraz nie mogą zwrócić wpłaty dwa razy. Identyfikator żądania zapisujemy przed wywołaniem P24.
- Zamówienie jest oznaczane jako zwrócone dopiero po potwierdzeniu z P24. Obecny formularz Allegro zapisuje zwrot przed wywołaniem API.
- Dokumentacja InPost nie opisuje zabezpieczenia przed podwójnym utworzeniem zwrotu. Po braku odpowiedzi nie ponawiamy automatycznie, tylko ustawiamy „Wymaga sprawdzenia”.
- Numer konta widać tylko w panelu. Nie trafia do logów ani maili.

## 9. Etapy wdrożenia

| Etap | Zakres | Zależy od InPost |
|---|---|---|
| 1. Zwrot wpłaty P24 | Obsługa zwrotu w P24 dla zgłoszonych zwrotów: całość lub część, potwierdzenie z P24, przywrócenie stanu | nie |
| 2. Wspólna tabela | Jeden typ zwrotu dla obu źródeł, filtr źródła, kafelek zwrotów na pulpicie liczy oba | nie |
| 3. Formularz klienta | Potwierdzenie zamówienia, wybór produktów, zasady z §3.2, maile | nie |
| 4. InPost | Tworzenie kodu, statusy paczek, testy na środowisku testowym | **tak** |
| 5. Uruchomienie | Nowy link na `/info/returns`, zmiana regulaminu, ukrycie sklepu na szybkiezwroty.pl | **tak** |

Etap 1 to zaplecze bez własnego ekranu. Etap 3 nie trafia do klientów przed etapem 4.

**Przy uruchomieniu** zwroty zgłoszone wcześniej w formularzu InPost kończymy w jego panelu. Nie przenosimy ich.

### Zmiany w regulaminie i na stronie zwrotów

Nowy formularz nie jest sprzeczny z obecnym regulaminem. Opis z §7 regulaminu (formularz, kod na e-mail, Paczkomat) nadal się zgadza. Do zmiany:

| Miejsce | Zmiana | Pilność |
|---|---|---|
| §6 i §7 | Usunąć nazwę „Szybkie Zwroty” albo zostawić po potwierdzeniu z InPost, że usługa nadal tak się nazywa | przy uruchomieniu |
| §6, zwrot płatności | Dopisać, że przy zwrocie części zamówienia nie oddajemy dostawy. Dziś jest „wszystkie otrzymane płatności, w tym koszty dostawy” | przy uruchomieniu |
| §6 | Dopisać odpowiedzialność klienta za zmniejszenie wartości butów (art. 34 ust. 4), bo na tym opiera się obniżanie kwoty | przy uruchomieniu |
| §6 | Dodać wzór formularza odstąpienia. Art. 12 ust. 1 pkt 9 wymaga informacji o nim, a w kodzie strony i maili go nie ma | niezależnie od F8 |
| `/info/returns` | 30 dni na zgłoszenie i 14 dni na nadanie zamiast 30 dni na nadanie | przy uruchomieniu |

Przyjmowania zwrotów do 60 dni nie wpisujemy, bo to dobra wola sklepu. Teksty sprawdza prawnik.

### Moduły (struktura po refaktoryzacji)

- `src/modules/returns`: schematy, repozytorium, serwis, akcje, wspólny typ zwrotu,
- `src/modules/orders`: zwrot wpłaty,
- `src/integrations/inpost`, `src/integrations/p24`: nowe operacje,
- zadanie cykliczne QStash odświeżające statusy paczek,
- route tylko dla powiadomienia P24.

### Błędy do naprawy przy okazji

Znalezione podczas czytania kodu, niesprawdzone w działającej aplikacji:

1. **Prawdopodobne 404 przy zwrocie wpłaty Allegro.** Przyciski prowadzą do `/admin-panel/orders/send-refund/…`, a strona leży pod `/admin-panel/orders/allegro/send-refund/…`.
2. **Zły produkt przy częściowym zwrocie pobrania z Allegro.** `ReturnsDataTable.tsx` łączy zwracane pozycje z zamówieniem po kolejności, a nie po ID. Gdy klient zwraca tylko drugi produkt, system może przywrócić stan pierwszego.
3. **Angielskie kody powodów przy zwrotach z Allegro.** `reasonTranslations` w `lib/constants.ts` nie ma nowszych powodów, m.in. `TOO_SMALL`, `TOO_LARGE`, `NOT_AS_EXPECTED`, `ORDERED_FOR_COMPARISON` i `NOT_NEW`, więc tabela pokazuje surowy kod.

## 10. Kryteria akceptacji

- [ ] Po wpisaniu cudzego e-maila strona nie zdradza, czy istnieją zamówienia.
- [ ] Link działa raz i wygasa po 30 minutach.
- [ ] Zgodny numer i e-mail od razu otwierają zamówienie. Wielkość liter w e-mailu nie ma znaczenia.
- [ ] Nie da się zwrócić więcej sztuk, niż kupiono, ani tej samej sztuki dwa razy.
- [ ] Każdy zwrot dostaje kod bez udziału pracownika, także 31–60 dni od doręczenia.
- [ ] Po 60 dniach od doręczenia klient widzi błąd i kontakt mailowy, a serwer nie tworzy kodu. Zwrot zgłoszony wcześniej działa dalej.
- [ ] Mail o odrzuceniu pyta klienta, co zrobić z paczką.
- [ ] Przy pobraniu numer konta jest wymagany i sprawdzany.
- [ ] Tabela pokazuje zwroty z obu źródeł, a filtr działa jak w zamówieniach.
- [ ] Awaria Allegro nie ukrywa zwrotów ze sklepu.
- [ ] Zwrot całości obejmuje dostawę, a zwrot części nie.
- [ ] Dwa równoczesne zatwierdzenia dają jeden zwrot wpłaty i jedno przywrócenie stanu.
- [ ] Częściowy zwrot przywraca stan dokładnie zwróconego produktu i rozmiaru.
- [ ] Wyłączenie przywracania stanu dotyczy tylko wybranego produktu i nie zmienia kwoty zwrotu.
- [ ] Nieudany zwrot w P24 nie oznacza zamówienia jako zwróconego.
- [ ] Odmowa lub brak odpowiedzi P24 nie blokuje ani nie cofa przywrócenia stanu, a ponowienie wpłaty nie przywraca go drugi raz.
- [ ] Odrzucenie zwrotu wymaga powodu, wysyła go klientowi i nie zmienia stanu ani wpłaty.
- [ ] Wstrzymany zwrot można zatwierdzić albo odrzucić.
- [ ] Suma zwrotów do zamówienia nie przekracza wpłaty.
- [ ] „Wyślij nowy kod” działa przy wygasłym i nieużytym kodzie, a system śledzi obie paczki.
- [ ] Klient może zgłosić zwrot bez podania powodu.
- [ ] Użytkownik wybrał treść każdego maila z kilku wersji.

## 11. Ryzyka

- **Czas oczekiwania na klucze InPost.** Prośba wysłana 2026-12-16. Do odpowiedzi InPost całe wdrożenie czeka (§12).
- **Klienci nadal trafią do formularza InPost**, dopóki sklep jest widoczny na szybkiezwroty.pl i w aplikacji. W kodzie panelu InPost jest ustawienie „Pokaż na stronie głównej”. Nie sprawdzono, czy ukrywa też bezpośredni link i aplikację.
- **Śledzenie zwrotów przez Tracking API** trzeba sprawdzić na środowisku testowym.
- **Zwroty ręczne w panelu P24.** System ich nie widzi, więc może podpowiedzieć wpłatę, którą już oddano. Do sprawdzenia w piaskownicy, czy P24 odrzuca zwrot ponad wpłatę i czy API pokazuje wcześniejsze zwroty.
- **Środki na zwroty w P24:** do sprawdzenia, skąd P24 pobiera kwotę i co się dzieje przy zbyt niskim saldzie.
- **Statystyki sprzedaży:** częściowy zwrot prawdopodobnie nie zmniejsza dziś przychodu na pulpicie. Do sprawdzenia w etapie 1.
- **Funkcja „odstąp od umowy” na stronie:** dyrektywa UE 2023/2673 wymaga jej od 19 czerwca 2026. Nie potwierdzono, czy polskie przepisy już obowiązują. Formularz może spełnić ten wymóg, ale treść przycisku i dostępność trzeba sprawdzić z prawnikiem.

## 12. Decyzje i otwarte pytania

| Data | Decyzja | Zatwierdził |
|---|---|---|
| 2026-12-11 | Własny formularz i nowe Returns API | użytkownik |
| 2026-12-11 | Kod od razu, bez ręcznej akceptacji zgłoszeń | użytkownik |
| 2026-12-11 | Dostęp przez link z e-maila albo numer zamówienia i e-mail | użytkownik |
| 2026-12-11 | Klient wybiera zwracane produkty | użytkownik |
| 2026-12-11 | Wyjątki z §3.2 | użytkownik |
| 2026-12-11 | Zwroty do 60 dni przyjmujemy automatycznie, później „Napisz do nas”. Zastępuje wcześniejszą ręczną decyzję | użytkownik |
| 2026-12-11 | Gdy klient nie odpowiada po odrzuceniu, pracownik sam dzwoni lub pisze. System nie wysyła przypomnień | użytkownik |
| 2026-12-11 | Maile mają być uprzejme i ciepłe. Ostateczną treść użytkownik wybierze przy wdrażaniu z kilku wersji | użytkownik |
| 2026-12-11 | Po odrzuceniu klient mówi mailem lub telefonicznie, czy odesłać paczkę do niego, czy na inny adres | użytkownik |
| 2026-12-11 | Dostawę oddajemy tylko tam, gdzie wymaga tego prawo | użytkownik |
| 2026-12-11 | Jedna tabela z filtrem źródła | użytkownik |
| 2026-12-11 | Zwroty ze sklepu w Firestore, Allegro bez zmian | użytkownik |
| 2026-12-11 | Stan wraca po przyjęciu paczki i zatwierdzeniu | użytkownik |
| 2026-12-11 | Wpłaty za zgłoszone zwroty oddają `ADMIN` i `VERIFIED`, P24 z panelu | użytkownik |
| 2026-12-11 | Reklamacje i wymiany poza zakresem | użytkownik |
| 2026-12-11 | Mail „wpłata zwrócona” wysyłamy | użytkownik |
| 2026-12-11 | Numer konta wymagany przy pobraniu, usuwany 30 dni po zwrocie wpłaty | użytkownik |
| 2026-12-11 | Kod nadania ważny 14 dni | użytkownik |
| 2026-12-11 | Śledzimy tylko nadanie i dostarczenie paczki | użytkownik |
| 2026-12-11 | Stan wraca domyślnie, z możliwością wyłączenia przy uszkodzonych butach | użytkownik |
| 2026-12-11 | Statusy paczek o 12:00, 14:00 i 16:00 oraz przycisk „Odśwież statusy” | użytkownik |
| 2026-12-11 | Wstrzymanie i odrzucenie zwrotu z powodem po sprawdzeniu paczki | użytkownik |
| 2026-12-11 | Bez ponownego zgłaszania i anulowania przez klienta, kontakt mailowy | użytkownik |
| 2026-12-11 | Stan magazynowy nie zależy od wyniku zwrotu wpłaty | użytkownik |
| 2026-12-11 | Opcja „Nie chcę podawać” przy powodzie zwrotu | użytkownik |
| 2026-12-11 | Numer zamówienia i e-mail jako domyślna droga, link jako „Nie mam numeru zamówienia” | użytkownik |
| 2026-12-11 | Uszkodzone buty: do wyboru obniżenie kwoty albo pełna odmowa | użytkownik |
| 2026-12-11 | „Wyślij nowy kod” w panelu, kod przychodzi mailem | użytkownik |
| 2026-12-11 | Kontakt: najpierw e-mail, telefon jako dodatkowy | użytkownik |
| 2026-12-11 | Strona klienta: wariant D złożony z A, B i C, zaakceptowany | użytkownik |
| 2026-12-11 | Panel pracownika: wariant A | użytkownik |
| 2026-12-11 | Bez zwrotu wpłaty z zamówienia i przy jego odrzucaniu. Zastępuje wcześniejsze ustalenie | użytkownik |
| 2026-12-16 | Wdrożenie F8 nie rusza przed odpowiedzią InPost w sprawie dostępu do Returns API. Zastępuje start bez kluczy | użytkownik |
| 2026-12-19 | InPost access confirmed on stage. The build may start after the DevBucket migration. Deployment needs a separate approval | owner |
| 2026-12-19 | Button labels stay as in the mockup ("Zgłoś zwrot", "Potwierdzam zwrot"), knowing that Directive (EU) 2023/2673 may require clearer ones | owner |
| 2026-12-19 | F8 fixes the VAT on the refund confirmation (B-009), also for new Allegro documents. Documents already issued stay | owner |
| 2026-12-19 | A returned order was still sold: after a full return the order keeps its status and stays in the sales statistics. Allegro orders do not change | owner |
| 2026-12-19 | The account number is also deleted 30 days after a rejection or after the code expired | owner |
| 2026-12-19 | Extra fields in `returns` and `orders` beyond §6 (problem, hold, rejection, refund details, step times, list of store refunds in the order) | owner |
| 2026-12-19 | A return with an expired code can be approved, held or rejected after "Mam tę paczkę u siebie" is ticked. Not in the panel mockup | owner |
| 2026-12-19 | When nobody knows whether the stock was restored, the panel asks to check it by hand and "Sprawdzone" closes the step, with the name in the history. Not in the panel mockup | owner |

**Otwarte:** ostateczna treść maili (§7), wybierana przy wdrażaniu.
