# F8. Plan wariantu C

Makieta: [klient-c.html](mockup/klient-c.html), [panel-c.html](mockup/panel-c.html). Zasady wspólne: [mockup-plan.md](mockup-plan.md), [spec.md](spec.md).

## 1. Główna myśl

**Klient wybiera buty, a nie zamówienie. Pracownik zaczyna od paczki, a nie od statusu.**

- Klient myśli „oddaję te botki”, a nie „oddaję K7MPX24”. Po potwierdzeniu od razu widzi swoje buty pogrupowane w paczki. Osobnego kroku „wybierz zamówienie” nie ma.
- Pracownik trzyma w ręku karton z napisanym kodem. Wpisuje kod, naciska Enter i ma otwarty właściwy zwrot. Bez paczki widzi listę ułożoną według tego, co trzeba zrobić.
- Każdy zwrot wpłaty (zwrot ze sklepu, zamówienie, odrzucenie zamówienia) zatwierdza się w tym samym panelu bocznym.

## 2. Przebieg klienta

| Krok | Co robi | Kliknięcia | Pola |
|---|---|---|---|
| 1. `/info/returns` | Wpisuje e-mail. Formularz jest na stronie, a nie pod przyciskiem | 1 | e-mail |
| E-mail | Klika „Wybierz buty do zwrotu” | 1 | |
| 2. Co zwracasz? | Zaznacza buty i powód | 3 (buty, powód, „Dalej”) | |
| 3. Sprawdź i potwierdź | Sprawdza produkty i kwotę | 1 | |
| Wynik | Widzi kod narysowany na paczce i termin nadania | | |

**Droga główna: 3 strony, 6 kliknięć, 1 pole.** Jedyny produkt w jedynym zamówieniu jest już zaznaczony, więc kliknięć jest 5.

- **Z numerem zamówienia:** „Mam numer zamówienia” odsłania drugie pole w tym samym formularzu. E-mail się nie zmienia, nie ma zakładek ani wyboru sposobu. 6 kliknięć, 2 pola, bez czekania na pocztę.
- **Pobranie:** w kroku 2, pod butami, dochodzą 2 pola: numer konta i właściciel (wpisany z zamówienia, można zmienić).
- **Kilka sztuk tego samego:** dochodzi pytanie „Ile par zwracasz?”. Bez domyślnej odpowiedzi.

### Gdzie można się pomylić i co z tym robimy

| Pomyłka | Zabezpieczenie |
|---|---|
| Dwie pary, zwrócona jedna, bo tak było ustawione | Liczby nie podpowiadamy. Bez niej nie da się przejść dalej |
| Buty z dwóch zamówień w jednej paczce | Zaznaczenie w drugim zamówieniu nie działa po cichu. Pojawia się wyjaśnienie „osobna paczka i osobny kod” i przycisk zmiany |
| Literówka w numerze konta | Sprawdzamy sumę kontrolną i piszemy, ile cyfr brakuje. W podsumowaniu widać cały numer |
| Zły numer zamówienia | Komunikat nie mówi, co się nie zgadza. Obok jest „Wyślij mi link”, e-mail jest już wpisany |
| Zgubiony mail z kodem | Po ponownym wejściu zgłoszone zamówienie pokazuje kod |
| Wysłanie butów przed decyzją sklepu | „Nie wysyłaj jeszcze butów” to pierwsze zdanie strony i maila |
| Zwrot zamiast reklamacji | Powód „Uszkodzone” pokazuje link do reklamacji, bez blokowania zwrotu |

Przycisk „Dalej” zawsze działa. Gdy czegoś brakuje, przewija do tego miejsca i pisze, co uzupełnić. Wyszarzony przycisk nie mówi, co jest źle.

## 3. Przebieg pracownika

| Sytuacja | Kliknięcia |
|---|---|
| Paczka P24 | 2: „Zatwierdź”, „Zwróć 129,99 zł” |
| Paczka w ręku, szukanie po kodzie | kod + Enter + 1 |
| Pobranie | 2 i przelew w banku. Każde pole przelewu ma „Kopiuj” |
| Po terminie: akceptacja | 2: „Rozpatrz”, „Przyjmij i wyślij kod” |
| Po terminie: odrzucenie | 4: „Rozpatrz”, „Odrzuć”, powód, „Odrzuć i wyślij mail” |
| Zwrot wpłaty z zamówienia | 3: menu, „Zwróć wpłatę”, „Zwróć … zł” |
| Odrzucenie opłaconego zamówienia | 3: menu, „Odrzuć”, „Odrzuć i zwróć … zł” |

Zwykły zwrot nie ma dodatkowego okna „Czy na pewno?”. Kwota jest na przycisku, a panel boczny sam jest sprawdzeniem. Dodatkowa przeszkoda jest tylko przy rzeczach nietypowych: paczka nie ma statusu „Dostarczony”, kwota jest inna niż wyliczona, P24 nie odpowiedziało.

## 4. Ekrany

### Klient

- **Zwroty, Potwierdzenie zamówienia:** jedna strona `/info/returns`. Formularz, obok (na telefonie pod spodem) 3 kroki, niżej pytania i adres. Stany zmieniają tylko kartę formularza.
- **Wybór zamówienia, Produkty:** jedna strona „Co zwracasz?”. Karta na paczkę: data doręczenia, numer, termin, buty. Zaznaczone buty rozwijają się o liczbę par i powód. Na telefonie na dole jest pasek z kwotą i „Dalej”, na komputerze kolumna po prawej. Zamówienia, których nie można zwrócić, zostają na liście z powodem.
- **Podsumowanie:** co odsyłasz, ile dostaniesz, jak oddamy pieniądze, dokąd przyjdzie kod.
- **Kod nadania:** rysunek paczki z kodem, termin, 3 kroki, co dalej. Dwa inne stany zastępują rysunek jednym zdaniem, co robić.
- **E-maile:** 5 wiadomości w układzie obecnych maili. Każda ma jedną główną rzecz: przycisk, kod, powód albo kwotę.

**Powody:** Za małe, Za duże, Nie podoba mi się, Inne niż w opisie, Uszkodzone, Przyszły inne buty, Nie chcę podawać. Pierwsze dwa mówią sklepowi coś o rozmiarówce. Ostatni jest konieczny: ustawa i nasz regulamin pozwalają odstąpić „bez podania przyczyny”.

### Panel

- **Zwroty:** jedna tabela w trzech częściach: „Do zrobienia”, „Czekamy” (na paczkę albo na P24), „Zakończone”. Kolumny: zwrot (źródło, status, data), klient, produkty, kwota i płatność, działanie. W wierszu jest najwyżej jeden przycisk z nazwą czynności. Filtry źródła i statusu oraz szukanie działają razem. Statusy Allegro mają te same nazwy co statusy sklepu.
- **Panel boczny zwrotu:** buty, kwota, historia, na dole jeden główny przycisk.
  - Pojedyncza para: „Na stan” albo „Uszkodzone”. Kilka par: ile wraca na stan.
  - „Zmień kwotę” pokazuje różnicę i opcjonalny powód dla klienta, który trafia do maila.
- **Po kliknięciu: cztery kroki.** Wpłata, stan magazynowy, dokument, e-mail. Ta sama lista pokazuje „w toku”, sukces, odmowę, brak odpowiedzi i częściową porażkę. Ponowienie stoi przy kroku, który się nie udał, więc nie da się przy okazji powtórzyć wpłaty.
- Po sukcesie przycisk „Następny” otwiera kolejny zwrot do zrobienia.
- **Wpłata w zamówieniu:** tabela Zamówienia i ten sam panel boczny. Przy odrzucaniu wpłata jest domyślnie zwracana. „Odrzuć bez zwrotu wpłaty” jest mniejsze i osobno.

## 5. Odrzucone podejścia

| Podejście | Powód odrzucenia |
|---|---|
| Kreator: zamówienie, produkty, powód, konto, podsumowanie | 5 stron na 3 decyzje. Przy jednym zamówieniu pierwsza strona nic nie daje |
| Zakładki „Link” i „Numer zamówienia” | Klient wybiera sposób, zanim wie, czym się różnią. E-mail i tak jest w obu |
| Wszystko na jednej stronie, bez podsumowania | Jedno dotknięcie wysyła oświadczenie. Numer konta nie jest sprawdzony drugi raz |
| Jeden zwrot z kilku zamówień naraz | Kilka kodów na jednym ekranie to największe ryzyko złego kodu na paczce |
| Powód jako lista rozwijana | 2 dotknięcia zamiast 1, a odpowiedzi nie widać |
| Osobna strona zatwierdzania w panelu | Przejście tam i z powrotem przy każdej paczce |
| Rozwijany wiersz tabeli | Tabela ma własne przewijanie, więc formularz byłby widoczny w kawałku |
| Zakładki zamiast części tabeli | Ukrywają resztę. „Wymaga sprawdzenia” łatwo przeoczyć |
| Dodatkowe okno „Czy na pewno?” | Przy kilkunastu paczkach klika się je odruchowo, więc przed niczym nie chroni |

## 6. Co zmieniłem po krytyce własnego planu

- Liczba par miała domyślnie 1. Błąd wychodziłby dopiero przy wypłacie, dlatego klient musi wybrać.
- Inne zamówienia miały się zwijać po zaznaczeniu butów. Strona skakałaby pod palcem, dlatego tylko bledną.
- Kwota w pasku miała zastąpić podsumowanie. Przy pobraniu klient nie zobaczyłby już numeru konta, dlatego podsumowanie zostało.
- Stan magazynowy był polem wyboru obok zaznaczenia produktu. Dwa takie same pola o różnym znaczeniu łatwo pomylić, dlatego stan to przełącznik z nazwami.
- „Sprawdź ponownie” przy braku odpowiedzi P24 nie wystarcza, gdy P24 dalej milczy. Doszło ręczne rozstrzygnięcie: „Wpłata jest zwrócona” albo „Zwrotu nie ma w P24”.
- Po obejrzeniu zrzutów: dane do przelewu były pod krawędzią panelu bocznego na ekranie 768 px, choć przycisk potwierdzenia był już widoczny. Panel jest teraz ciaśniejszy.
- Po teście klikania: komunikat o numerze konta przesuwał stronę i kliknięcie „Dalej” trafiało obok. Błąd zajmuje teraz miejsce podpowiedzi „Wpisane cyfry: 12 z 26”. Warto to zachować przy implementacji.

## 7. Nowe komponenty spoza `components/ui`

- **Paczka z kodem** (`ParcelCode`), klient i mail w prostszej wersji.
- **Lista kroków zwrotu wpłaty** (`RefundSteps`), panel.
- **Pasek z kwotą na telefonie** (`ReturnBar`), przyklejony na dole.
- **Nagłówek części tabeli** (wiersz `TableRow` z nazwą i liczbą).
- **Ostrzeżenie w treści** (odpowiednik shadcn Alert, którego nie ma w `components/ui`).

Panel boczny to istniejący `Sheet`, szerszy niż domyślnie (36rem). Wybór powodu i liczby par to `ToggleGroup`. `Badge` nie jest używany: statusy wyglądają jak w obecnej tabeli.

## 8. Moje decyzje do potwierdzenia

1. Formularz jest od razu na `/info/returns`, bez przycisku „Zgłoś zwrot”, który go dopiero otwiera. To skrót względem spec §3.1.
2. Powód „Nie chcę podawać”.
3. Ponowne wejście pokazuje kod zgłoszonego zwrotu.
4. Opcjonalny powód zmiany kwoty w mailu „Wpłata zwrócona”.
5. Pracownik może zatwierdzić zwrot przed statusem „Dostarczony” po zaznaczeniu „Mam tę paczkę”. Statusy mają do kilku godzin opóźnienia, a w niedzielę i rano dłużej.
6. Statusy Allegro dostają wspólne nazwy („Wysłany” i „W transporcie” to „Nadany”).
7. Z tabeli znikają pola zaznaczania wierszy. Dziś nic nie robią.

## 9. Znane słabości

- **Długa strona wyboru.** Przy kilkunastu zamówieniach trzeba przewijać. Makieta zakłada 1–4.
- **Pole numeru zamówienia jest schowane.** Kto ma numer, klika raz więcej. To celowe, bo link ma być drogą główną.
- **Brak „Czy na pewno?”** opiera się na tym, że kwota na przycisku zostanie przeczytana.
- **Pobranie i dwie osoby.** Między przelewem w banku a kliknięciem w panelu druga osoba nie wie, że przelew już poszedł. Nie chroni przed tym żaden zapis w aplikacji.
- **Zwroty Allegro** nadal otwierają obecny formularz na osobnej stronie, więc w jednej tabeli są dwa sposoby pracy. Wynika to z ustalenia „Allegro bez zmian”.
- **Szukanie po kodzie** działa tylko, gdy kod na paczce jest czytelny. W innym razie zostaje nazwisko.
