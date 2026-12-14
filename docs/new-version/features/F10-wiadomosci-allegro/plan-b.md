# F10. Wariant B: kolejka spraw, sprawa na całą szerokość

## Główna myśl

Lista jest punktem startu, a praca to **kolejka**: otwierasz sprawę (z listy, wskaźnika albo „Zacznij od najpilniejszej”) i dostajesz ją na całą szerokość, w trzech kolumnach: **Rozmowa | Odpowiedź | Dane**. Odpowiedź i dane stoją obok siebie, a każda wartość wstawiona przez kod (kwota, data, rozmiar, stan) jest podświetlona w tekście i wypisana w „Dane” ze źródłem i znakiem „jest w tekście”, który zmienia się na żywo przy ręcznej edycji. Po wysłaniu pole odpowiedzi zamienia się w **„Domknięcie”**: lista tego, co zostało (zwrot wpłaty, Rozwiązane albo Przypomnij), i „Następna sprawa”. Sprawa nie ginie, bo dopóki czegoś nie wybierzesz, karta mówi wprost, że zostaje „Do odpowiedzi”.

## Przepływ i kroki (kliknięcia / pola do wypełnienia)

| Ścieżka | Kroki | Pola |
|---|---|---|
| Wiadomość E1 ze wskaźnika | wskaźnik → pozycja → Wyślij → Następna sprawa | 0 |
| Wiadomość z listy | wiersz → Wyślij → Następna sprawa | 0 |
| Pytania AI | wiersz → 2 odpowiedzi → Przygotuj odpowiedź → Wyślij | 2 |
| Dyskusja A1 | wiersz → Wyślij → Rozwiązane → Następna sprawa | 0 (notatka opcjonalna) |
| Dyskusja B (wybór) | wiersz → wariant → Wyślij → Rozwiązane | 0 |
| Reklamacja bez odesłania | wiersz → Uznaj reklamację → Uznaj i wyślij → Zwróć wpłatę → (istniejący formularz) → Rozwiązane | 0 |
| Reklamacja z odesłaniem | jw. + „Tak, prosimy o odesłanie” (+ sposób, gdy darmowy zwrot niedostępny) → Wyślij prośbę o odesłanie | 0–1 |

## Odrzucone sposoby pracy

1. **Skrzynka w trzech panelach (lista | wątek | kontekst).** Przy 1280 px lista zabiera ok. 300 px, a odpowiedź i kontekst muszą dzielić resztę albo kontekst chowa się w zakładki. Wtedy porównanie kwoty w tekście z kwotą zwrotu wymaga klikania, a to jest główne ryzyko (pomyłka w pieniądzach).
2. **Sama kolejka „następna sprawa” bez listy.** Najmniej kliknięć, ale reklamacje potrzebują listy z sortowaniem po terminie i filtrami (spec §3.3), a historia 30 dni i wyszukiwanie po loginie to lista z definicji.
3. **Skrzynka zbiorcza (wszystkie zakładki w jednej liście priorytetów).** Wygodna przy 10 sprawach, ale łamie ustalone zakładki z licznikami i własnymi adresami.
4. **Okno (sheet) z wątkiem nad listą.** 24–40 rem szerokości nie mieści rozmowy, odpowiedzi i danych obok siebie.

## Decyzje wariantu

- **Sprawa na pełną szerokość**, nagłówek „2 z 5 do zrobienia” z Poprzednia/Następna. Kolejność taka jak na liście (filtr i sortowanie zostają).
- **Lista „Do zrobienia” wiadomości i dyskusji od najstarszej**, jak podgląd wskaźnika. Reklamacje od daty złożenia (spec), przełącznik „Po terminie decyzji”.
- **Wartości z danych**: podświetlenie w polu odpowiedzi (lustro pod przezroczystym textarea) i lista „Wstawione z danych” w kolumnie Dane. Gdy po edycji wartości nie ma w tekście, obok „Wyślij” pojawia się ostrzeżenie z tą wartością. **Nie blokuje** wysyłki (spec nie przewiduje blokady ani potwierdzenia).
- **Wybór wariantu (B)**: karty wariantów z pełnym tekstem i warunkiem z danych przy każdej („wymaga zwrotu za rozmiar 26, w danych: jest, 119,99 zł z 6.12”). Człowiek wybiera, dane tylko podpowiadają.
- **Pytania AI** w kolumnie Odpowiedź zamiast pola, z przykładem w polu. „Napiszę sam” zawsze dostępne.
- **Generowanie**: pole od razu do pisania. Gdy ktoś zaczął pisać, gotowa propozycja nie nadpisuje tekstu, tylko pokazuje „Wstaw propozycję”.
- **Domknięcie** w miejscu pola odpowiedzi. Dyskusje i reklamacje: wspólna „Notatka do wątku” i przyciski „Rozwiązane” oraz „Przypomnij: jutro (wt 15.12) / za 2 dni robocze (śr 16.12) / data”. Jeden klik zapisuje. Wiadomości: „Wysłano, wątek rozwiązany” i opcjonalne „Przypomnij”.
- **Okno uznania w dwóch kolumnach**: wybory (rozwiązanie, „Czy prosimy o odesłanie?” Nie/Tak i sposób, kiedy decyzja) | wiadomość z szablonu C i ramka „Co wyślemy do Allegro” po ludzku. Przycisk mówi skutek: „Uznaj i wyślij” albo „Wyślij prośbę o odesłanie”.
- **Odesłanie dwustopniowe**: domyślnie „Nie prosimy”. Po „Tak” domyślnie darmowy zwrot Allegro, a gdy jest niedostępny (wyszarzony z powodem), trzeba wybrać sposób sam.
- **Rozwiązanie domyślnie z oczekiwania kupującego**, gdy pasuje („Zwrot pieniędzy” → zwrot wpłaty). Przy „Naprawa” nic nie jest zaznaczone. Do weta użytkownika (pieniądze).
- **Termin reklamacji**: na liście kolumna z datą, „za N dni” i paskiem 14 dni. W sprawie oś: złożona → odesłanie → decyzja → termin, z „dziś”. Czerwień zawsze z ikoną i tekstem.
- **„Do zrobienia” w reklamacjach** obejmuje też rozwiązaną bez decyzji z terminem za ≤ 3 dni, bo wskaźnik ją liczy (f10.js). Inaczej wskaźnik pokazuje coś, czego lista nie ma.
- **„Nierozwiązane”** = bez decyzji w Allegro i niezakończone, niezależnie od stanu u nas (interpretacja, do potwierdzenia).
- **Wskaźnik**: drugi kafel pod kaflem F9, ten sam kształt. Liczba spraw, a pod nią czerwone „!” z liczbą pilnych reklamacji. Podgląd: do 6 pozycji jako odnośniki do spraw, bez przycisków akcji, „Wszystkie” prowadzi do zakładki pierwszej pozycji.
- **Starsza dyskusja**: „Poproś o zakończenie” wysyła tekst z pola z typem `END_REQUEST`, po krótkim opisie w miejscu przycisków (nie okno).
- **Zwrot wpłaty**: „Zwróć wpłatę” otwiera zarys istniejącego formularza w oknie. Przy zamówieniu ze zwrotem: wyjaśnienie i przycisk do Sales Center (w makiecie symulowany). „Rozwiązane” przed zleceniem zwrotu jest możliwe, ale karta dopisuje „Zwrot wpłaty nadal niezlecony”.
- **Termin za blisko na odesłanie**: gdy przypomnienie „2 dni robocze przed terminem” wypadłoby dziś albo wcześniej (reklamacja z terminem 16.12), okno ostrzega i podsuwa „Uznaj od razu”.

## Nowe komponenty (poza src/components/ui)

Pole odpowiedzi z podświetleniem wartości; lista „Wstawione z danych”; siatka rozmiarów ze stanem; pasek terminu i oś reklamacji; karta „Domknięcie”; kafel i podgląd wskaźnika „Obsługa klienta” (wzór F9); Badge (już zgłoszony w kicie). RadioGroup i AlertDialog są w `src/components/ui`.

## Słabe strony

- W sprawie nie widać listy. Przegląd wymaga „← Lista” (1 klik); „Następna” to łagodzi.
- Trzy kolumny przy 1280 px są ciasne: rozmowa ok. 330 px, długie rozmowy przewijają się w kolumnie.
- Lustro pod textarea to ryzyko implementacji (czcionka, przewijanie, zawijanie). Zapas: podświetlenie tylko w „Dane”.
- Kontrola „jest w tekście” porównuje napisy: „189,99 zł” ≠ „189.99 zł”, więc może ostrzegać na wyrost.
- „Następna sprawa” po domknięciu to dodatkowy klik wobec automatycznego przejścia. Celowo: wynik zostaje widoczny.

## Luki i sprzeczności znalezione przy budowie

- Spec §3.6 nie mówi, co z „decyzją po otrzymaniu”, gdy do terminu zostały ≤ 2 dni robocze: przypomnienie wypada dziś.
- `w3` (mama_jasia) ma zamówienie z imieniem Paweł, a reguła §7 dałaby „Pan”, choć pisze matka. Imię z zamówienia nie musi być imieniem piszącego.
- `r1`/`r2` w f10.js mają propozycję z gotowym wariantem C („wybór w oknie”), choć wariant C wybiera człowiek w oknie. Wariant B pokazuje tylko szablon C, wybory są w oknie.
- Kit nie ma koloru ostrzeżenia (dodany w obsluga-b.css) ani ikon message-square, paperclip, calendar, file-text, inbox, arrow-left, sticky-note (w pliku HTML). `shared/mockup.js` nie ma API `window.mockup`, którego używa check.mjs: obsluga-b.js ma adapter.

## Sugestie spoza zasad

- „Wyślij i oznacz jako rozwiązane” (wybór przed wysłaniem): klik mniej w dyskusjach. Sprzeczne z „po wysłaniu pojawia się wybór”, więc nie wdrożone.
- Stany „Ładowanie” i „Allegro nie odpowiada przy otwarciu wątku” (spec §4) nie mają nazw w briefie. Warto je dodać do wszystkich wariantów.

## Krytyka planu wobec zasad (i poprawki)

- Pierwszy szkic przewidywał automatyczne przejście do następnej sprawy po „Wyślij” w wiadomościach. Ukrywało stan „po wysłaniu” i opcjonalne „Przypomnij”, więc zostaje karta wyniku z „Następna sprawa”.
- Szkic miał jedną grupę 4 sposobów odesłania. Nie da się w niej wyrazić „przy odesłaniu domyślnie darmowy zwrot”, więc odesłanie jest dwustopniowe.
- Szkic blokował wysyłkę przy brakującej wartości. To byłaby nowa reguła i potwierdzenie, więc tylko ostrzeżenie.
- Nazwy stanów z przecinkiem nie zmieszczą się w `data-states`: „propozycja gotowa” i „lista” są skrócone.
