# F10. Wariant C: kolejka spraw z kontrolą danych

Makieta: [mockup/obsluga-c.html](mockup/obsluga-c.html).

## Główna myśl

Strona to **kolejka**, nie skrzynka. Po wejściu pierwsza sprawa jest już otwarta, a po jej domknięciu jeden przycisk „Następna” otwiera kolejną. Wąski pas po lewej pokazuje, co jeszcze czeka (i ile), ale nie trzeba z niego wybierać. Obok pola odpowiedzi stoi panel **„Do sprawdzenia”**: każda wartość wstawiona przez kod (kwota, data, numer zwrotu, rozmiar, stan, forma „Pani/Państwo”) w osobnym wierszu, ze źródłem i znakiem, czy nadal jest w tekście. Pełny kontekst (oferta, zamówienie, zwroty) jest pod nim.

Przy kilku krótkich wizytach dziennie najdroższe jest szukanie, co dalej, i sprawdzanie danych w trzech miejscach. Kolejka usuwa pierwsze, panel drugie.

## Przepływ i liczba kroków

| Sprawa | Kliknięcia po wejściu | Pola |
|---|---|---|
| Wiadomość z gotową propozycją (E1) | Wyślij, Następna: **2** | 0 |
| Wiadomość z pytaniami AI | Przygotuj odpowiedź, Wyślij, Następna: **3** | 1–4 odpowiedzi |
| Dyskusja A1 | Wyślij, Rozwiązane, Następna: **3** | 0 (notatka opcjonalna) |
| Dyskusja z wyborem wariantu (B) | wariant, Wyślij, Rozwiązane/Przypomnij: **3** | 0 |
| Reklamacja bez odesłania | Uznaj reklamację, Uznaj, Zwróć wpłatę (+ potwierdzenie w formularzu zwrotu), Rozwiązane: **4** | 0 |
| Reklamacja z odesłaniem | Uznaj reklamację, Prosimy o odesłanie, Wyślij prośbę: **3** (przypomnienie ustawia się samo) | 0 |

Wejście: wskaźnik i pozycja z podglądu (2) albo menu „Obsługa klienta” (1, otwiera pierwszą sprawę).

## Odrzucone sposoby pracy

1. **Skrzynka trzykolumnowa (lista, rozmowa, kontekst) z wyborem z listy.** Każda sprawa to klik w liście i wzrokowe szukanie następnej. Kontekst w osobnej kolumnie bez powiązania z tekstem: kwotę trzeba znaleźć w treści i w kolumnie. Zostawiłem z niej tylko pas listy.
2. **Tabela spraw i osobna strona wątku.** Dobra przy setkach spraw, tu dodaje tam i z powrotem przy każdej z ~10 wiadomości. Tabela lepiej pokazuje terminy reklamacji, ale przy 5 reklamacjach wystarcza pasek terminu w wierszu.
3. **Jedna wspólna kolejka dla wszystkich zakładek** (jak podgląd wskaźnika). Najmniej kliknięć, ale łamie zasadę trzech zakładek z licznikami. Zapisane jako sugestia.
4. **Wymuszone „odhaczenie” każdej wartości przed wysłaniem.** Bezpieczne, ale dodaje kliknięcia przy 18 z 20 wysłanych bez zmian. Zamiast tego panel pokazuje zgodność sam.

## Moje decyzje

- **Kolejność w „Do zrobienia”:** wiadomości od najdłużej czekającej; dyskusje najpierw z terminem 24 h (najbliższy pierwszy), potem od najstarszej; reklamacje według zasady: od daty złożenia (najnowsza na górze), sortowanie po terminie do wyboru.
- **„Do zrobienia” w reklamacjach** zawiera też reklamację „Rozwiązane” z terminem za 3 dni lub mniej i bez decyzji, tak jak wskaźnik. Inaczej czerwone ostrzeżenie byłoby tylko we wskaźniku.
- **„Następna” zamiast automatycznego przejścia.** Po domknięciu widać, co się stało („Wysłano, rozwiązane”), i dopiero klik otwiera kolejną. Automatyczne przełączenie łatwo przeoczyć.
- **Domknięcie dyskusji i reklamacji w miejscu pola odpowiedzi:** po wysłaniu pole zamienia się w pasek „Co dalej z tą sprawą?” z notatką i przyciskami Rozwiązane / Przypomnij jutro / Przypomnij za 2 dni robocze / Inna data. Jeden klik. Sprawa opuszczona bez wyboru ma na liście dopisek „wysłano, bez oznaczenia”.
- **Panel „Do sprawdzenia” liczy zgodność na żywo:** gdy przy edycji zniknie z tekstu kwota albo data, wiersz pokazuje „brak w tekście”. Tylko ostrzeżenie, wysyłka działa (nic nie blokujemy ponad spec).
- **Pytania AI** w miejscu pola odpowiedzi, z przykładem w polu. Obok zawsze „Napisz bez AI”. Po odpowiedziach widać je zwinięte nad propozycją.
- **Wybór wariantu** jako lista kart z pierwszym zdaniem tekstu i powodem z danych; panel obok pokazuje zwrot, na którym opiera się wybór.
- **Reklamacje:** zamiast pola odpowiedzi karta „Decyzja” z osią czasu (złożono, dziś, termin, wysłane kroki) i streszczeniem propozycji („zwrot 249,99 zł, bez odesłania”). Zwykła wiadomość bez decyzji: „Odpowiedz bez decyzji”, pisana ręcznie.
- **Okno „Uznaj reklamację”** szerokie, w dwóch kolumnach: wybory po lewej, wiadomość i lista „Do Allegro pójdzie” po prawej (kolejne wywołania i to, że pieniądze nie wychodzą). Odesłanie w dwóch krokach: „Nie prosimy” / „Prosimy o odesłanie”, a dopiero potem sposób, więc „domyślnie darmowy zwrot” ma sens. Gdy darmowy zwrot jest niedostępny, domyślny jest „na własną rękę”. Zmiana wyborów podmienia tekst, chyba że był edytowany: wtedy „Wstaw tekst dla nowych wyborów”. Przycisk mówi, co się stanie: „Uznaj reklamację” albo „Wyślij prośbę o odesłanie”.
- **„Poproś o zakończenie”** przełącza to samo pole odpowiedzi w tryb prośby (gotowy tekst, przycisk „Wyślij prośbę o zakończenie”), bez osobnego okna.
- **Generowanie:** pole jest od razu do pisania. Gdy propozycja przyjdzie, a ktoś już pisze, nie nadpisuje tekstu, tylko pokazuje „Wstaw propozycję”.
- **Ustawienia:** szablony jako karty z tabelą wariantów i paskiem „bez zmian”, edycja wariantu w miejscu, pola danych jako przyciski wstawiające `{pole}`. Dozwolone pola: suma pól zakładek szablonu.

## Nowe komponenty (spoza src/components/ui)

Badge (już w kicie jako nowość), RadioGroup (wybór wariantu, odesłania; shadcn `radio-group`), pasek terminu reklamacji i oś czasu (własne), panel „Do sprawdzenia” (własny), wskaźnik „Obsługa klienta” z podglądem (Popover + własny przycisk jak w F9). Ikony do dopisania do `icons.svg`: message-square, paperclip, calendar, circle-help, file-text (w makiecie wbudowane w HTML).

## Słabe strony

- Trzy pasy na 1280 px: rozmowa i odpowiedź mają ok. 540 px. Długa rozmowa spycha pole odpowiedzi w dół, dlatego starsze wiadomości są zwinięte.
- Kolejka w reklamacjach jest słabsza: zasada „od daty złożenia” stawia na górze najnowszą, nie najpilniejszą. Pilną widać po czerwonym pasku.
- Samo otwarcie strony otwiera wątek, więc innym pokazuje się „Ty masz otwarty ten wątek”, nawet przy szybkim zerknięciu.
- Kontrola „w tekście” porównuje dosłownie: „189.99” zamiast „189,99 zł” da ostrzeżenie (to zamierzone), a odmieniony stan („dostępna”) też.

## Sugestie spoza zasad

- Wspólna kolejka „Wszystko do zrobienia” w kolejności podglądu wskaźnika, jako czwarta zakładka.
- Częściowa porażka uznania powinna dawać stan „Do odpowiedzi”, żeby sprawa nie wypadła z „Do zrobienia” (dziś `r5` jest „Rozwiązane”).
- Sortowanie reklamacji: termin to zawsze złożenie + 14 dni, więc oba sortowania dają tę samą kolejność (różnić się może tylko kierunek). Wystarczy jedno: po terminie, najbliższy na górze.

## Krytyka planu (przed budową) i poprawki

- Pierwsza wersja miała jedną kolejkę dla trzech zakładek: łamała zasadę zakładek z licznikami. Poprawione na kolejkę w każdej zakładce.
- „Następna” pojawiała się od razu po wysłaniu w dyskusji, co zachęcało do wyjścia bez wyboru. Teraz pojawia się dopiero po „Rozwiązane” albo „Przypomnij”.
- Odesłanie jako płaska lista 4 opcji gubiło „domyślnie darmowy zwrot przy odesłaniu”. Poprawione na dwa kroki.
- Dwie nazwy stanów z briefu mają przecinek, którego `data-states` nie obsługuje (dzieli po przecinku). W makiecie przecinek zastępuje podobny znak „‚” (U+201A), więc nazwa wygląda tak samo, ale w porównaniu wariantów nie będzie identyczna.
- Kit tego projektu nie ma `mockup:state`, `mockup.mark` ani `data-go`. Skrypt wariantu sam rysuje stany i obsługuje adres `#ekran/stan`.
