# F9. Wariant A: lista spraw

Makieta: [mockup/akcje-a.html](mockup/akcje-a.html). Zasady wspólne: [mockup-plan.md](mockup-plan.md).

## 1. Przebieg pracy

Pracownik widzi wskaźnik z liczbą nieudanych, otwiera podgląd i wybiera akcję. Trafia na listę, w której każdy nieudany element to jeden wiersz czytany od lewej do prawej: **co**, **co się stało**, **co zrobić**. Przy prawej krawędzi zawsze jest ponowienie, a po jego lewej stronie to, co trzeba zrobić wcześniej: „Popraw…” albo link do usługi i „Wykonało się”. Po kliknięciu wiersz zostaje na miejscu i sam pokazuje wynik, więc można od razu przejść do następnego.

## 2. Rozważone i odrzucone

1. **Lista i szczegóły obok** (akcje po lewej, elementy wybranej po prawej). Nieudane elementy widać tylko w jednej akcji naraz, a reguła mówi: od razu i bez klikania. Przy 1280 px powód miałby około 300 px.
2. **Trzy kosze według potrzebnego kroku** (popraw, ponów, sprawdź), niezależnie od akcji. Najszybsze do załatwiania, ale jedna akcja rozpada się na trzy miejsca, ginie „Ponów nieudane” i wynik akcji. Łamie też zasadę „wiersz to akcja”.
3. **Jedna sprawa naraz** z przyciskiem „Następna”. Dobre przy 100 sprawach, złe przy trzech: nie widać całości ani tego, co pilne.
4. **Grupowanie po powodzie** („98 × Allegro nie odpowiedziało”). Zwięzłe, ale ukrywa, których ofert dotyczy, i kłóci się z zasadą „do 5 elementów widać od razu”. Z tego pomysłu został podział pod przyciskiem „Ponów nieudane”.
5. **Dwie kolumny** (nieudane szeroko, reszta z boku). Trzy przyciski przy „Wymaga sprawdzenia” nie mieszczą się w jednej linii, a kolejność sekcji przestaje być oczywista.

## 3. Układ

1. **Nagłówek i filtry** w jednym rzędzie. Liczby przy filtrach uwzględniają pozostałe filtry, więc zgadzają się z tym, co widać.
2. **Trzy sekcje.** Akcja to pas z czterema stałymi kolumnami: ikona, tytuł z autorem i czasem, wynik, przyciski. Układ jest ten sam w każdej sekcji i w karcie modelu.
3. **Pod pasem nieudane elementy**: element ze zdjęciem i kolorem, rodzaj sprawy i powód, przyciski do prawej.
4. **Udane i czekające** rozwija się z wyniku akcji („udane 10 z 12”), bez osobnego wiersza.
5. **Wskaźnik** w lewym marginesie, pod przyciskiem menu, przyklejony do okna. Podgląd otwiera się obok.

## 4. Decyzje

| Decyzja | Uzasadnienie |
|---|---|
| Trzy rodzaje spraw mają własną ikonę, nazwę („Do poprawy”, „Do ponowienia”, „Wymaga sprawdzenia”) i inny pierwszy przycisk | Wybór kroku bez czytania całego powodu i bez polegania na kolorze |
| Wyróżniony jest tylko jeden przycisk w wierszu: ten, od którego trzeba zacząć | Przy błędzie danych samo „Ponów” skończy się tak samo, więc wyróżnione jest „Popraw…” |
| Kolejność w akcji: do poprawy, do sprawdzenia, ostrzeżenia, do ponowienia. W wystawianiu według kolorów | Przy 100 nieudanych wśród pierwszych 5 są te, których nie załatwi „Ponów nieudane” |
| Pod „Ponów nieudane (98)” stoi: „Pominie: 2 do poprawy”. Gdy nie ma czego ponowić zbiorczo, zamiast przycisku jest „Do załatwienia osobno: …” | Pracownik wie przed kliknięciem, co mu zostanie |
| **Lista się nie przestawia podczas pracy.** Liczby zmieniają się od razu, a akcja zostaje w swoim miejscu z nowym stanem. Przechodzi do właściwej sekcji po „Ułóż listę”, zmianie filtra albo ponownym wejściu | Ponowienie jednego elementu zmienia stan całej akcji na „trwa”. Gdyby od razu przeskoczyła, pracownik zgubiłby jej pozostałe sprawy i mógłby kliknąć w inną |
| Wyjątek: po „Ponów nieudane” w dużej akcji jej pierwsze 5 wierszy znowu pokazuje to, co się nie udało | Inaczej 4 pozostałe błędy ginęłyby wśród 94 udanych wierszy |
| Przycisk „Ułóż listę” ma stałe miejsce obok tytułu strony | Jego pojawienie się niczego nie przesuwa |
| „Nie wykonało się, ponów” otwiera okno z ostrzeżeniem i linkiem do usługi | Jedyne miejsce, w którym kliknięcie może kosztować |
| „Oznacz jako załatwione” bez potwierdzenia. Akcja zwija się do jednego pasa i zostaje na miejscu | Spec §7: jedno kliknięcie. Niczego nie wykonuje, a „Ponów” jest nadal dostępne po rozwinięciu. Gdyby pas zniknął, pod kursorem byłoby „Oznacz jako załatwione” następnej akcji |
| Wskaźnik w lewym marginesie, pionowo | Nie zasłania treści ani przycisków przy prawej krawędzi. Jest obok menu, w którym jest ten sam link |
| Szukanie po elemencie pokazuje w akcji tylko pasujące elementy, także udane | Na pytanie „czy zamówienie K7MPX24 ma etykietę” odpowiedź widać od razu |
| Zatrzymana akcja z błędem zostaje w „Nieudanych” | Inaczej zatrzymanie ukryłoby błąd |

## 5. Krytyka planu i poprawki przed budową

- Nagłówek koloru nad każdym nieudanym rozmiarem podwajał wysokość. **Poprawka:** kolor i zdjęcie są w wierszu, pełny podział na kolory po rozwinięciu.
- „Pokaż udane” jako osobny wiersz pod każdą akcją zajmował około 40 px × 10. **Poprawka:** rozwija się z wyniku.
- Osobne „Pokaż pozostałe” na końcu 100 wierszy zmuszało do przewijania. **Poprawka:** przycisk stoi po piątym wierszu i tam zostaje.
- Załatwiony element znikał i przesuwał następny pod kursor. **Poprawka:** zostaje jako „Udane”.
- Poziomy wskaźnik w prawym górnym rogu zasłaniał przyciski akcji po przewinięciu. **Poprawka:** lewy margines.
- Po przejrzeniu zrzutów: tytuł samego modelu nie mówił, co się działo. **Poprawka:** „Wystawianie: …”, „Usuwanie tła: …”.
- Kolumna wyniku zaczynała się w każdej akcji gdzie indziej. **Poprawka:** stała szerokość przycisków.

## 6. Słabe strony

- Przy 3 nieudanych akcjach sekcja „Trwające” jest poniżej pierwszego ekranu przy 1280 × 800. Ratuje to wskaźnik i filtr.
- „Ułóż listę” to dodatkowe pojęcie. Dopóki pracownik go nie użyje, w „Nieudanych” może stać akcja z napisem „Udana” albo „Trwa”.
- Nowy błąd w trwającej akcji dodaje wiersz i odsuwa to, co pod nią. Przewinięcie się nie zmienia, ale treść niżej tak.
- Wskaźnik to same ikony i liczby. Nazwa jest dopiero w dymku i w podglądzie.
- Wskaźnik potrzebuje około 54 px lewego marginesu. Przy oknie węższym niż około 1100 px zacznie nachodzić na treść.
- Wiersz „Wymaga sprawdzenia” ma trzy przyciski i przy 1280 px wypełnia całą szerokość. Dłuższy powód zawinie się do kolejnych linii.
- „Wykonało się” nie ma cofnięcia ani potwierdzenia.

## 7. Nowe komponenty spoza src/components/ui

- Pasek postępu (w `ui` nie ma Progress).
- Komunikat z przyciskiem: `sonner` to umie, ale `useToast` przyjmuje dziś tylko tekst i zawsze znika po czasie.
- Pas akcji, wiersz elementu i wskaźnik jako komponenty modułu. Badge nie jest potrzebny.

## 8. Sugestie spoza zasad (niezbudowane)

- „Cofnij” przez kilka sekund po „Oznacz jako załatwione” i „Wykonało się”.
- Gdy odczyt nie uda się przy otwartej liście, zostawić ostatni znany stan z godziną zamiast samego błędu.
- Ponowienie wszystkich spraw z tym samym powodem, gdyby zdarzało się wiele naraz błędów „Wymaga sprawdzenia”.

## 9. Niejasności w zasadach i przyjęte rozwiązanie

- Zatrzymana akcja z błędem: spec umieszcza „Zatrzymane” w „Zakończonych”, a błędy w „Nieudanych”. Przyjęte: „Nieudane”, z przyciskiem „Uruchom pominięte”.
- Przyciski w akcji załatwionej ręcznie: spec milczy. Przyjęte: po rozwinięciu działają.
- „Ponów nieudane” w szkicu spec §3.3 stoi przy etykietach, choć żadna sprawa się do tego nie kwalifikuje. Przyjęte: bez przycisku, z wyjaśnieniem.
- Komunikat o końcu pojawia się też w zakładce, także po własnym ponowieniu, bo spec nie robi wyjątku.
- Etap z publikacją nazywa się w F1 „Wystawienie”, a w zasadach makiety „Publikacja”. Przyjęte: etap „Wystawienie”, część „Publikacja”.
