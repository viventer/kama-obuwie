# F10. Plan wariantu A: „Kolejka z kontrolą danych”

## Główna myśl

Strona nie zaczyna się od listy do przeglądania, tylko od **pierwszej sprawy z kolejki**, już otwartej. Kolejka jest ułożona według pilności (jak podgląd we wskaźniku), a każda sprawa kończy się w tym samym miejscu, w którym się ją zaczęła: pod polem odpowiedzi pojawia się „co dalej” i przycisk „Następna sprawa”. Propozycję sprawdza się bez szukania wzrokiem: pod tekstem są **wartości z danych** (kwota, data, rozmiar, stan) ze źródłem i znacznikiem „jest w tekście”, a te same wartości są podświetlone w kolumnie kontekstu. Historia (30 dni, wyszukiwanie, reklamacje z sortowaniem) to osobny tryb: tabela.

Układ: kolejka (16 rem) | wątek z polem odpowiedzi | kontekst (oferta, zamówienie, zwroty wpłat, notatka). Wskaźnik i menu w lewym górnym rogu, pod wskaźnikiem F9 (F9 D bez zmian).

## Przepływ i liczba kroków (od wejścia ze wskaźnika)

| Sprawa | Kliknięcia | Pola |
|---|---|---|
| Wiadomość z gotową propozycją | wskaźnik → pozycja (2), „Wyślij” (1), „Następna sprawa” (1) | 0 |
| Pytania AI | 2 pola, „Przygotuj odpowiedź” (1), „Wyślij” (1) | 2 |
| Dyskusja A1 | „Wyślij” (1), „Rozwiązane” albo „Jutro” (1), „Następna” (1) | notatka opcjonalna |
| Dyskusja B (wybór wariantu) | wariant (1), „Wyślij” (1), zamknięcie (1) | 0 |
| Reklamacja bez odesłania | „Uznaj reklamację…” (1), „Uznaj reklamację” w oknie (1), „Zwróć wpłatę” (1, dalej istniejący formularz), „Rozwiązane” (1) | 0 |
| Reklamacja z odesłaniem | jw. + „Prosimy o odesłanie” (1); domyślnie darmowy zwrot Allegro i decyzja po otrzymaniu | 0 |

## Odrzucone sposoby pracy

1. **Lista i osobna strona wątku.** Przy 10 krótkich sprawach to ciągłe „wróć do listy”, a po powrocie trzeba znów znaleźć następną. Kontekst znika przy każdym przejściu.
2. **Sama kolejka „następna sprawa” bez listy** (tryb skupienia). Najszybsza, ale chowa przegląd: nie widać, że za 2 dni mija termin reklamacji, której kolejka jeszcze nie podała. Łamie cel 1 „niczego nie przegapić”.
3. **Skrzynka mailowa z pustym wątkiem na start** (wybierz sprawę). Jeden klik więcej na każdą wizytę i lista po dacie zamiast po pilności.
4. **Kontekst w zakładkach nad wątkiem** (Oferta | Zamówienie | Zwroty). Oszczędza szerokość, ale porównanie kwoty w tekście ze zwrotem wymaga kliknięcia. Cel 2 mówi „jednym spojrzeniem”.

## Moje decyzje

- **Dwa tryby listy z jednego przełącznika filtrów.** „Do zrobienia” = kolejka i otwarta sprawa. „Wszystkie z 30 dni”, „Nierozwiązane”, „Zakończone” i wyszukiwanie = tabela na pełną szerokość. Klik w wiersz otwiera sprawę z tą samą listą po lewej. Reklamacje mają w tabeli kolumny „Złożono” i „Termin decyzji”.
- **Kolejność kolejki** jak we wskaźniku (spec §3.2): reklamacje bliskie terminu, dyskusje bez pierwszej odpowiedzi, reszta od najdłużej czekającej. Reklamacje w tabeli: domyślnie od daty złożenia, najnowsze na górze (patrz „Sprzeczności”).
- **„Co dalej” zamiast pola odpowiedzi po wysłaniu.** W dyskusjach i reklamacjach: „Rozwiązane”, „Jutro”, „Za 2 dni robocze”, „Wybierz datę”, nad nimi „Notatka do wątku”. Jedno kliknięcie zamyka. „Zostaw do odpowiedzi” i każde przejście gdzie indziej zostawia stan bez zmian (spec). W wiadomościach wysyłka od razu daje „Rozwiązane”, a „Przypomnij” jest obok, opcjonalnie.
- **Wartości z danych pod tekstem, sprawdzane na żywo.** Gdy po ręcznej edycji kwoty nie ma w tekście, znacznik zmienia się na „brak w tekście” (ostrzeżenie, nie blokada). To pokazanie reguły K5 przy edycji człowieka.
- **Przebieg reklamacji** nad rozmową: Odesłanie → Decyzja → Zwrot wpłaty, z terminem decyzji. Ten sam pasek pokazuje „Dokończ” przy częściowej porażce, „Zwróć wpłatę” po uznaniu i link do Sales Center, gdy zamówienie ma już zwrot. Zapomniany zwrot wpłaty widać jako pusty krok.
- **Okno uznania w dwóch kolumnach:** po lewej wybory (rozwiązanie, odesłanie dwustopniowo: „Nie prosimy” / „Prosimy o odesłanie” → sposób, kiedy decyzja), po prawej wiadomość i „Co wyślemy do Allegro” (1 albo 2 wywołania, data przypomnienia, „pieniądze nie wychodzą”). Przycisk mówi, co zrobi: „Uznaj reklamację” albo „Poproś o odesłanie”.
- **Gdy przypomnienie „2 dni robocze przed terminem” wypada dziś lub wcześniej**, okno podpowiada „Uznaj od razu” (reklamacja z terminem za 2 dni).
- **Konflikt i błąd wysyłki w miejscu przycisku „Wyślij”**, nie w oknie: nowa wiadomość kupującego pojawia się w rozmowie podświetlona, a pod tekstem „Wyślij mimo to” i „Wróć”.
- **„Poproś o zakończenie”** w starszej dyskusji to przełącznik przy „Wyślij”: wiadomość idzie z typem `END_REQUEST`.
- **Wybór wariantu (B)**: karty wariantów z warunkiem z danych przy każdej („zwrot 119,99 zł z 6.12 jest w zamówieniu”), pełny tekst po wybraniu.
- **Sprawa po naszej odpowiedzi bez oznaczenia** (dyskusja, reklamacja) od razu pokazuje „co dalej” zamiast pustego pola, z „Napisz kolejną wiadomość”.
- **Pole odpowiedzi ma stałą wysokość** (w aplikacji Textarea rośnie z treścią): inaczej przy 800 px „Wyślij” ucieka pod krawędź.
- **Wskaźnik** pod wskaźnikiem F9 w tym samym rogu: liczba spraw i osobno czerwona liczba pilnych reklamacji (ikona, nie tylko kolor), przy braku danych ikona chmury. Podgląd jak w F9 D, pozycje prowadzą do sprawy.

## Nowe komponenty (poza src/components/ui)

Badge (już zgłoszony w kicie), komunikat w treści (Alert z shadcn, brak w aplikacji), kolejka spraw, pasek wartości z danych, pasek przebiegu reklamacji, wskaźnik „Obsługa klienta” z podglądem, pasek „co dalej”. RadioGroup jest w aplikacji, ale nie w kicie: odwzorowany w `obsluga-a.css`. Ikony spoza `icons.svg` (message-square-text, paperclip, calendar) wstawione w makiecie lokalnie: do dopisania do kitu.

## Słabe strony

- Trzy kolumny przy 1280 px zostawiają wątkowi ok. 560 px; długi tekst propozycji przewija się w polu.
- Automatyczne otwarcie pierwszej sprawy może zaskoczyć, gdy wchodzi się tylko popatrzeć. Łagodzi to podgląd we wskaźniku.
- Dwa tryby (kolejka i tabela) to jedna rzecz więcej do zrozumienia.
- Znacznik „jest w tekście” sprawdza dokładny zapis; „189,99 zł” zamienione na „189,99 złotych” da fałszywe ostrzeżenie.
- Częściowa porażka uznania (r5, stan „Rozwiązane”) nie trafia do „Do zrobienia”: widać ją dopiero w „Nierozwiązane” albo przy terminie ≤ 3 dni.

## Samokrytyka planu przed budową (i poprawki)

- Pierwsza wersja wymuszała wybór „Rozwiązane/Przypomnij” przed „Następna sprawa”. Spec mówi, że wybór jest nieobowiązkowy: poprawione, przejście gdzie indziej zostawia „Do odpowiedzi”.
- Pierwsza wersja miała płaską listę 4 sposobów odesłania. Brief mówi o domyślnym „Nie prosimy” i osobno „przy odesłaniu domyślnie darmowy zwrot”: poprawione na dwa poziomy.
- Stany spoza tabeli briefu (ładowanie, „Allegro nie odpowiada przy otwarciu wątku”) nie mają własnej nazwy w przełączniku, więc ich nie dodaję (zgłoszone jako luka).

## Sprzeczności i luki w briefie

- Nazwy stanów z przecinkiem („propozycja gotowa (E1: rozmiar dostępny, Pani z zamówienia)”, „lista (sortowanie, filtry)”) rozbija `data-states` na przecinkach. Używam „propozycja gotowa” i „lista”.
- `decisionDueDate` = złożenie + 14 dni, więc sortowanie po terminie to to samo co po dacie złożenia rosnąco. Różnica jest tylko przy „najnowsze na górze”.
- „Nierozwiązane” nie ma definicji. Przyjmuję: otwarte w Allegro (nie „Zakończone”), także oznaczone u nas jako rozwiązane.
- Dane nie mają reklamacji „rozwiązanej bez decyzji” z terminem ≤ 3 dni: w tym stanie oznaczam r2 jako „Rozwiązane” po wiadomości.
- Spec nie mówi, czy częściowa porażka uznania liczy się do „Do zrobienia” i wskaźnika. Moim zdaniem powinna (`claimProgress` niepełny = do zrobienia); dziś zgodnie ze spec tego nie robię.
- Reklamacja z terminem za 2 dni i odesłaniem: domyślne „decyzja po otrzymaniu” daje przypomnienie na dziś. Zostawiam domyślne ze spec i ostrzegam w oknie.
- Kit nie ma ikon wiadomości, spinacza i kalendarza ani RadioGroup; makieta ma je lokalnie.

## Sugestie spoza zasad

- Licznik „poprawiono” per wariant mógłby po kilku tygodniach podpowiadać, który tekst szablonu poprawić (dziś tylko liczby w Ustawieniach).
- Skrót klawiszowy „Wyślij i następna” dla wiadomości z propozycją „z danych”.

## Tylko makieta

`?stan=<nazwa>` wybiera stan przy otwarciu, `?motyw=jasny` motyw, `?szybko=1` skraca „wysyłanie” i „generowanie” (do sprawdzania ścieżek). Kit nie ma `mockup.go`/`mockup.mark`, więc przejście zakładką w treści nie zmienia podświetlenia stanu na pasku.
