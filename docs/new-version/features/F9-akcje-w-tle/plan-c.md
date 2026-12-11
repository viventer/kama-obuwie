# F9. Wariant C: co zrobić, a nie co się stało

Makieta: [mockup/akcje-c.html](mockup/akcje-c.html). Zasady wspólne: [mockup-plan.md](mockup-plan.md), [spec.md](spec.md).

## 1. Przebieg pracy

Wiersz to akcja, a w jej środku są **sprawy**, nie elementy. Sprawa to wspólny powód z odpowiedzią na pytanie „co mam zrobić”: do poprawy, wymaga sprawdzenia, do ponowienia. Powód jest podany raz, pod nim elementy, których dotyczy.

1. Pracownik widzi liczby na wskaźniku po lewej stronie ekranu. Podgląd mówi, ile spraw jest jakiego rodzaju, więc już tam wiadomo, czy wystarczy jedno kliknięcie.
2. W zakładce czyta lewą kolumnę spraw z góry na dół. Niebieski przycisk to następny krok w danej sprawie.
3. Po kliknięciu sprawa zostaje w tym samym miejscu i pokazuje „Ponawianie”, a potem wynik. Nic nie ucieka spod kursora.
4. Załatwiona akcja przechodzi do właściwej sekcji dopiero, gdy kursor i fokus są poza listą.

## 2. Rozważone i odrzucone układy

1. **Lista akcji po lewej, szczegóły po prawej.** Dużo miejsca na szczegóły, ale powody widać tylko w jednej akcji naraz. Łamie zasadę „bez klikania”, a przy trzech nieudanych akcjach wymaga trzech przejść.
2. **Trzy kolumny w akcji: popraw, sprawdź, ponów.** Podział widać natychmiast, ale zwykle jedna lub dwie kolumny są puste, a powód i trzy przyciski nie mieszczą się w 350 px.
3. **Jedna kolejka spraw ze wszystkich akcji.** Najszybsza po awarii Allegro, ale miesza zlecenia różnych osób i łamie ustalenie „wiersz to akcja”.
4. **Element po elemencie (szkic ze spec §3.3).** Przy 98 ofertach powtarza 98 razy to samo zdanie, a potrzebny jest jeden przycisk. Różnicę między „popraw” a „ponów” trzeba wyczytać z przycisków.
5. **W wystawianiu najpierw powód, potem kolor.** Przy jednym błędzie całego modelu najkrótsze, ale kolor przestaje być grupą, a to jest ustalone.

Wybrany: **sprawy w akcji**. Przy wystawianiu kolor jest pierwszym poziomem, a sprawy są w nim.

## 3. Układ

- **Wskaźnik:** w lewym górnym rogu, pod przyciskiem menu, w pustym marginesie strony. Ikona i liczba nieudanych, niżej ikona i liczba trwających. Podgląd otwiera się w prawo.
- **Filtry:** jeden rząd: stan z liczbami, rodzaj, szukanie, „Tylko moje”.
- **Nieudana akcja:** nagłówek (nazwa, ile udanych, autor, czas, przyciski całej akcji), pod nim sprawy w stałych kolumnach: [kolor] | co zrobić | powód i elementy | przyciski.
- **Trwająca akcja:** to samo, z paskiem postępu i „Zatrzymaj”. Sprawy widać od razu.
- **Zakończone:** jeden niski wiersz na akcję, rozwija się do tych samych spraw i elementów.
- **Karta modelu:** ten sam blok, od razu rozwinięty: każdy kolor z rozmiarami.

## 4. Decyzje

| Decyzja | Uzasadnienie |
|---|---|
| Kolejność spraw: do poprawy, wymaga sprawdzenia, do ponowienia | Najpierw to, czego system i „Ponów nieudane” nie załatwią |
| Powód raz, elementy pod nim. Każdy powód widać zawsze, elementów razem do 5 | Awaria 98 ofert zajmuje 5 linii, a 2 oferty z innym powodem nie giną |
| „Ponów nieudane (98)” w nagłówku, a obok „Pominie 2 oferty do poprawy” | Zakres widać przed kliknięciem. Te same nazwy są w lewej kolumnie |
| Gdy do ponowienia jest jeden element, nie ma „Ponów nieudane” | Robiłby to samo co „Ponów” obok |
| Jeden niebieski przycisk na sprawę | Następny krok widać bez czytania. Przy „Wymaga sprawdzenia” jest to link do usługi, a nie ponowienie |
| Ryzyko powtórki widać od razu w wierszu, okno powtarza je po „Nie wykonało się, ponów” | Okno broni przed odruchem, wiersz mówi, po co w ogóle sprawdzać |
| Ponawiana sprawa nie zmienia miejsca | Skok listy pod kursorem to ryzyko kliknięcia płatnej akcji w sąsiednim wierszu |
| Liczby przy filtrach i na wskaźniku zmieniają się od razu, sekcja dopiero 3 s po wyniku i poza kursorem albo po zmianie filtra | Liczby mówią prawdę, a lista jest spokojna |
| Nieudane ponowienie zostawia ślad „Ponowione dziś, 10:20, wynik ten sam” | Bez tego wygląda, jakby przycisk nie zadziałał |
| Wskaźnik w lewym marginesie, nie po prawej | Po prawej zasłaniałby przyciski wierszy przy przewijaniu. W marginesie nigdy nie leży na treści |
| Szukanie pokazuje trafiony udany element pod nazwą akcji | Inaczej nie wiadomo, dlaczego akcja jest na liście |
| W „Załatwionych” po rozwinięciu nadal są przyciski | Pomyłkowe „Oznacz jako załatwione” nie odcina od ponowienia, bez nowej funkcji „Cofnij” |
| Zatrzymana akcja z nieudanym elementem jest w „Nieudanych” | W „Zakończonych” błąd zniknąłby ze wskaźnika. Zasady tego nie rozstrzygają |

## 5. Krytyka planu i poprawki

- Powód i element w osobnych liniach dawały 90 px na jedną sprawę i spychały „Trwające” bardzo nisko. **Poprawka:** gdy sprawa ma jeden element, powód, element i przyciski są w jednym wierszu (65 px).
- Pasek postępu pojawiał się przy ponowieniu i przesuwał wiersze o 14 px. **Poprawka:** leży na dolnej krawędzi nagłówka i nie zajmuje miejsca. Z tego samego powodu „wynik ten sam” i „Pominie…” nie dodają linii.
- Po udanym ponowieniu obok „Udane” zostawał napis „Do ponowienia”. **Poprawka:** sprawa zmienia się na wyszarzone „Załatwione”.
- „27 z 30 gotowe” po zatrzymaniu liczyło pominięte jako gotowe. **Poprawka:** pominięte są podane osobno.
- Trzy kolumny rozwiniętych ofert ucinały rozmiar. **Poprawka:** dwie kolumny.
- Całe odświeżanie strony co sekundę gubiłoby kliknięcie w trakcie. **Poprawka:** zmieniają się tylko różnice. W aplikacji zapewnia to React.

## 6. Słabe strony

- Trzy nieudane akcje zajmują ok. 750 px, więc przy 1280×800 „Trwające” są pod krawędzią ekranu. Zostają liczby w filtrach i na wskaźniku.
- Przez chwilę po ponowieniu filtr „Nieudane” pokazuje mniejszą liczbę, niż widać bloków. To cena za listę bez skoków.
- W wystawianiu ten sam powód w trzech kolorach pojawi się trzy razy, bo kolor jest pierwszym poziomem.
- Nowy błąd w trwającej akcji dodaje wiersz i przesuwa to, co niżej. Makieta tego nie pokazuje. W aplikacji warto wstrzymać go tak samo jak zmianę sekcji.
- Pionowy wskaźnik jest nietypowy i stoi daleko od prawego rogu, w którym ludzie szukają powiadomień. Poniżej ok. 1100 px margines jest za wąski.

## 7. Nowe komponenty spoza `src/components/ui`

Wskaźnik z podglądem (na `popover`), blok akcji ze sprawami, wiersz zakończonej akcji, pasek postępu (shadcn `progress`, do dodania), `badge` w menu. Okna to istniejący `alert-dialog`, komunikaty to używany już `sonner`.

## 8. Nierozstrzygnięte w zasadach

1. **Zatrzymana akcja z błędem:** przyjęto „Nieudane”. Spec §3.3 mówi, że „Zatrzymane” są w „Zakończonych”.
2. **Ponawiana akcja:** spec nie mówi, czy wraca do „Trwających”. Tu liczy się jako trwająca, ale na liście czeka na wynik w miejscu.
3. **„Wykonało się” przy etykiecie lub ofercie:** system nie zna numeru przesyłki ani oferty, więc nie ma jej w „Pobierz etykiety”, a oferta nie jest połączona z modelem.
4. **Etap karty modelu:** w zasadach „Publikacja”, w spec F1 „Wystawienie”. F1 ma też jedną cenę na model, a w danych za niska cena dotyczy tylko rozmiaru 39.

## 9. Sugestie spoza zasad (niezbudowane)

- „Ponów poprawione (15)” przy sprawie „Do poprawy”. Jeden błąd modelu odrzuca wszystkie rozmiary, a dziś po jednej poprawce trzeba kliknąć „Ponów” 15 razy, bo zbiorcze ponowienie pomija błędy danych. To najpoważniejsza luka.
- „Cofnij” zaraz po „Oznacz jako załatwione”.
