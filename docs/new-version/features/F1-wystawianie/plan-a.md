# F1. Plan makiety: wariant A

Status: makieta zbudowana (`mockup/wystawianie-a.html`). Zmiany względem pierwszego planu są w §10.

## 1. Główna myśl

**Granice zamiast folderów, jedna kolumna zamiast dwóch pasków.**

- **Import to jedna taśma zdjęć w kolejności wykonania.** Podział po czasie myli się prawie zawsze na granicy grup, więc Anna poprawia granice. Między sąsiednimi zdjęciami możliwe są trzy rzeczy: nic (ten sam kolor), granica koloru, granica modelu. Poprawianie grup i łączenie w modele to ta sama czynność.
- **W karcie jest jedna lewa kolumna: otwarte modele i ich etapy.** Aktywny model jest rozwinięty (6 etapów z nazwą i brakami), pozostałe zwinięte do nazwy i 6 znaczników. Do dowolnego etapu dowolnego otwartego modelu prowadzi jedno kliknięcie. Nie ma górnych pasków, bo na laptopie brakuje wysokości.
- **Lista wersji roboczych używa tych samych znaczników** jako tabeli modele × etapy. Kliknięcie znacznika otwiera od razu ten etap.

## 2. Przebieg krok po kroku

### Anna: 48 zdjęć, 8 kolorów, 4 modele

| Krok | Czynność | Kliknięcia |
|---|---|---|
| 1 | Upuszcza zdjęcia na ekranie „Wystawianie”. Import otwiera się sam. Grupy widać od razu (czas jest w pliku), wgrywanie trwa w tle | 0 (1 przeciągnięcie) |
| 2 | g2: „Podziel” między zdjęciem 13 i 14. Druga część zostaje w tym samym modelu jako nowy kolor | 1 |
| 3 | g3 i g4: „To ten sam kolor” na granicy | 1 |
| 4 | Ostatnie zdjęcie g6: strzałka „Do następnej grupy” | 1 |
| 5 | Łączenie w modele: „Połącz w jeden model” na 3 granicach | 3 |
| 6 | 4 × marka i kod, 8 × kolor, 4 × kolor dodatkowy lub odcień. Pisanie i Tab, bez myszy | 0 |
| 7 | Lavora 15310 jest już wystawiona: „Dodaj jako nowy kolor” | 1 |
| 8 | „Zatwierdź 4 modele”, kontrola miniatur w oknie, „Zatwierdź” | 2 |

Razem 9 kliknięć i 20 krótkich pól.

### Marek: 4 modele

| Krok | Czynność | Kliknięcia |
|---|---|---|
| 1 | Na liście zaznacza 4 modele i „Otwórz zaznaczone” | 5 |
| 2 | Zdjęcia: przegląd wszystkich kolorów na jednym ekranie, „Gotowe” | 1 (+3 za każde złe wycięcie) |
| 3 | Dane podstawowe: 2 ceny, tabela rozmiarów, 6 liczb, „Gotowe” | 3 |
| 4 | Parametry: „Zaproponuj”, wpisanie wysokości platformy, „Zaakceptuj wszystkie”, „Gotowe” | 3 |
| 5 | Tytuł: „Zaproponuj”, wybór, „Kopiuj do pozostałych kolorów”, „Gotowe” | 4 |
| 6 | Opis: „Wygeneruj opis”, „Zaakceptuj wszystkie”, „Gotowe” | 3 |
| 7 | Wystawienie: ceny Allegro i sklepu, warunki podpowiedziane, „Wystaw 15 ofert” | 1 |

Około 15 kliknięć na model bez poprawek. „Gotowe” samo prowadzi dalej, więc przejście do kolejnego etapu nic nie kosztuje.

## 3. Ekrany

### Wystawianie
- U góry wąski pas na zdjęcia z przyciskiem „Wybierz pliki”. Upuścić można na całą stronę (podświetla się). Przy pustej liście pas jest duży i wyjaśnia pierwszy krok.
- Niedokończone importy nad tabelą: liczba zdjęć, modele gotowe i niekompletne, osoba, „Wróć do importu”.
- Tabela: zaznaczenie, miniatury kolorów, marka i kod, 6 znaczników etapów, „Co dalej” (pierwszy brak), kto edytuje. Kliknięcie wiersza otwiera pierwszy nieskończony etap. Trwająca lub nieudana publikacja też jest wierszem.

### Import
- Nagłówek: postęp wgrywania, „Cofnij”, „Dodaj zdjęcia”. Pod nim karty modeli jedna pod drugą w kolejności zdjęć.
- Karta modelu: wiersz z marką, kodem i stanem („Komplet” albo „Brakuje: …”). Niżej wiersze kolorów: po lewej zdjęcia (7 w rzędzie), po prawej kolor, kolor dodatkowy, odcień.
- Granica kolorów w karcie: „To ten sam kolor”, „Oddziel jako nowy model”. Granica kart: „Połącz w jeden model”, „To ten sam kolor”.
- Zdjęcie: klik zaznacza, Shift zaznacza zakres, lupa powiększa. Dla zaznaczonych dolny pasek: „Przenieś do…”, „Wydziel jako nowy kolor”, „Usuń”. Przeciąganie działa równolegle. Kolor przenosi się do niesąsiedniego modelu z menu wiersza.
- Istniejący model: propozycja pod kodem. Bez wyboru model jest niekompletny, więc nie da się jej przeoczyć.
- Dolny pasek: „Komplet: 3 z 4. Torven TR-77 zostanie w imporcie (brakuje koloru)” i „Zatwierdź 3 modele”. Okno pokazuje wszystkie zdjęcia każdego koloru w pomniejszeniu, model można odznaczyć.
- Po zatwierdzeniu całości: powrót na listę, nowe modele oznaczone „Nowy”. Po częściowym: import zostaje z resztą i linkiem do listy.

### Karta modelu (wspólna rama etapów)
- Lewa kolumna 264 px: rozwinięty aktywny model, zwinięte pozostałe, „Otwórz kolejny model”. Model zamyka się krzyżykiem, niczego nie tracąc.
- Przejście na inny model zostawia ten sam etap.
- Znaczniki różnią się kształtem, nie tylko kolorem: puste, w trakcie, gotowe, do sprawdzenia, przejęte (kłódka), AI pracuje.
- Nagłówek: model, etap, stan zapisu. Dolny pasek zawsze w tym samym miejscu: po lewej klikalne braki (przenoszą do pola), po prawej „Gotowe” i nazwa celu („Dalej: Parametry”).
- „Gotowe” oznacza etap i przechodzi do następnego niegotowego etapu tego samego modelu. Przez 6 sekund komunikat u góry pozwala to cofnąć. W gotowym etapie zamiast przycisku jest znacznik i „Dalej”. Opróżnienie wymaganego pola cofa „Gotowe” z komunikatem.

### Zdjęcia
- Kolory jeden pod drugim, zdjęcia po obróbce. Pierwsze zdjęcie jest miniaturą. Kolejność: przeciąganie albo strzałki, „Ustaw jako miniaturę” przenosi na początek.
- Klik otwiera podgląd: surowe obok wyciętego, „Podmień”, „Ponów obróbkę”, poprzednie i następne. „Dodaj zdjęcie AI” jest w nagłówku koloru.

### Dane podstawowe
- Cena zakupu, cena sugerowana, tabela rozmiarów. Niżej dostępność: rozmiary w kolumnach. Wspólna ma jeden wiersz z podpisem „Te same liczby dla każdego koloru” i sumą par, żeby nikt nie wpisał łącznej ilości. Strzałki i Enter przechodzą między polami.
- „Rozdziel na kolory” kopiuje liczby do osobnych wierszy. „Połącz” przy różnych liczbach pyta, z którego koloru je wziąć.
- Pod rozmiarem z 0 od razu „Bez oferty”. Podsumowanie na żywo: „Powstanie 15 ofert. Bez oferty: 38”.

### Parametry, Tytuł, Opis
- Parametry: kategoria, potem tabela: wartość, stan propozycji, „Akceptuj”. Najpierw wymagane, opcjonalne zwinięte. Pytanie AI stoi przy polu. Marka, kod i kolor w jednym zablokowanym wierszu. Ręczny wpis nie wymaga akceptacji.
- Tytuł: wszystkie kolory naraz, pole z licznikiem. Propozycje rozwijają się pod kolorem, klik wstawia. „Kopiuj do pozostałych kolorów” jest przy każdym kolorze, odmienia nazwę koloru i oznacza zmienione słowo. Gdy nazwy koloru nie ma w tytule albo wynik przekracza limit, pole to pokazuje. Całość cofa „Cofnij”.
- Opis: sekcje jedna pod drugą, edycja w miejscu, akcje przy sekcji i „Zaakceptuj wszystkie”. Podgląd zmiennych dla wybranego koloru i rozmiaru.

### Wystawienie
- Lewa strona: ceny dla kanałów, warunki. Prawa strona: braki z odnośnikami, tabela kolor × rozmiar (oferta albo bez oferty), ostrzeżenia, przycisk z liczbą ofert. Przy kolorze „Odłóż”, które tworzy osobną wersję roboczą. Ostatniego koloru nie da się odłożyć.
- Bez dodatkowego potwierdzenia: całe podsumowanie jest obok przycisku.

### Wynik i śledzenie publikacji
- Po kliknięciu w miejscu etapu pojawia się ta sama tabela kolor × rozmiar ze stanem każdej oferty oraz sklep i Merchant Center. Przycisk „Następny model” prowadzi dalej.
- Postęp widać też w lewej kolumnie i na liście. Po sukcesie model znika z kolumny i z listy, a komunikat ma odnośnik do wyniku. Jeśli ktoś właśnie patrzy na wynik, treść zostaje do wyjścia.
- Po częściowej porażce: lista błędów, pole wskazane w błędzie poprawia się na miejscu, „Ponów nieudane (2)”. Pozostałe dane modelu są wtedy tylko do podglądu.

### Po wystawieniu
Wspólny ekran `F1.renderAfterPublish`.

## 4. Gdzie są stany

| Ekran | W przepływie | Przełącznik w ramce makiety |
|---|---|---|
| Wystawianie | lista, import, przeciąganie, ktoś edytuje | pusty, przeciąganie |
| Import | wgrywanie, grupy do poprawy, braki, kod w wystawionym modelu, zatwierdzenie całości i części | błąd pliku, wersja robocza, ten sam kolor (robocza i wystawiony), stary produkt, kilka wyników, komplet danych |
| Zdjęcia | wycięte, podmienione, gotowe | w obróbce, błąd obróbki, cofnięte po dołączeniu koloru |
| Dane podstawowe | puste pola, wspólna, rozdzielona, 0 | same zera |
| Parametry, Tytuł, Opis | brak, generowanie, propozycja, poprawka, zaakceptowane | błąd, limit |
| Wystawienie | braki, gotowe, bez oferty, odłożenie, kolor z zerami (Torven) | model z samymi zerami, kolor czeka na wystawienie modelu |
| Wynik | w toku, częściowa porażka, ponawianie, sukces | każdy z nich od razu |
| Każdy etap | zapisywanie, zapisano | błąd zapisu, edytuje ktoś inny |
| Sam nowy kolor | Lavora 15310 | – |

## 5. Co poprawiłem po walidacji

1. Osobne kroki „grupy” i „modele” wypadły: oglądało się dwa razy te same 48 zdjęć.
2. Druga część podzielonej grupy zostaje w tym samym modelu. Wcześniej Anna musiała ją dołączyć osobno.
3. Błędne zdjęcie na brzegu wymagało podziału i scalenia. Dostało jedną strzałkę.
4. Kompletny formularz nie znaczy, że grupa jest dobra (g2 z dwoma kolorami da się wypełnić i zatwierdzić). Stąd okno z miniaturami, jedyne potwierdzenie w imporcie.
5. Górny pasek modeli i pasek etapów zabierały ok. 110 px wysokości. Zastąpiła je kolumna.
6. Wypełnianie jednego etapu po kolei dla wszystkich modeli kosztuje dodatkowe kliknięcie w kolumnie. Przełącznik celu „Gotowe” usunięty na polecenie koordynatora, to cecha innego wariantu.
7. Otwarcie 4 modeli blokowałoby je innym. Blokada obejmuje tylko model widoczny na ekranie.
8. Skrót „wpisz 0 w puste” odrzucony: podważa zasadę świadomego zera.

## 6. Decyzje i powody

- Granice po podziale czasowym to domyślnie granice modeli. Pominięcie widać, bo powstaje karta bez kodu. Dwa modele z tym samym kodem w jednym imporcie dostają propozycję połączenia.
- AI uruchamia się dopiero po kliknięciu, bo kosztuje i ma limit.
- „Gotowe” w Parametrach i Opisie wymaga zaakceptowania pól wymaganych. Niezaakceptowane opcjonalne propozycje nie są zapisywane, a ekran to mówi.
- Przy scalaniu kolorów zostają dane górnego. „Cofnij” przywraca poprzedni stan.

## 7. Słabe strony

- Taśma zakłada fotografowanie kolor po kolorze. Przy wymieszanej sesji lub złym zegarze aparatu zostaje zaznaczanie i „Przenieś do…”, wyraźnie wolniejsze.
- Ekran importu jest długi (około 1300 px przy 4 modelach, więcej przed połączeniem).
- Kolumna zabiera 264 px szerokości. Przy 1280 px na etap zostaje około 860 px.
- Przy ponad 6–7 otwartych modelach kolumna się przewija.
- „Podziel” między zdjęciami jest małym celem i nie wchodzi w kolejność Tab, żeby nie przerywać wpisywania danych.
- Kolumna etapów to rozwiązanie dość oczywiste, inny wariant może wybrać podobne.

## 8. Nowe komponenty

Taśma zdjęć z granicami, kolumna otwartych modeli, znacznik etapu, tabela dostępności, tabela kolor × rozmiar ze stanem ofert, Badge. Pozostałe są w `components/ui` (Command do wyboru marki i koloru) albo w zależnościach (`sonner`, `dnd-kit`).

## 9. Spec: ustalenia i otwarte sprawy

Ustalone wspólnie dla wszystkich wariantów:
- Kolor już wystawiony (ta sama trójka: kolor, dodatkowy, odcień) nie powstanie drugi raz, także jako osobny model.
- Dołączenie koloru cofa „Gotowe” w Zdjęciach i Tytule. W Danych podstawowych jest ostrzeżenie o przejętych liczbach par z przyciskiem „Zgadzają się”.
- Po częściowej porażce da się poprawić tylko pole wskazane w błędzie.
- Nowy kolor wystawionego modelu ma podpowiedziane, edytowalne ceny zakupu i sugerowaną.

Nadal otwarte:
1. Przy dostępności rozdzielonej na kolory dołączony kolor ma puste pola, więc „Gotowe” cofa się też w Danych podstawowych.
2. Pomyłka w grupach zauważona po zatwierdzeniu: nie da się przenieść zdjęcia do innego koloru ani modelu.
3. Wygaśnięcie blokady: makieta przyjmuje zamknięcie modelu albo 10 minut bez zmian.
4. Dołączenie koloru do wersji roboczej, którą ktoś właśnie edytuje. Makieta na to pozwala.
5. Błąd „Długość wkładki” dotyczy jednej oferty, a ta długość jest wspólna dla rozmiaru. Makieta poprawia tylko tę ofertę.

## 10. Zmiany z budowy

- „Gotowe” prowadzi zawsze w obrębie modelu (patrz §5 p. 6).
- Komunikat „gotowe, Cofnij” jest nad treścią. Jako pasek w treści przesuwał pola pod kursorem, gdy znikał.
- Dolny pasek stoi w tym samym miejscu także przy krótkich etapach.
- Dwuklik w „Gotowe” nie kończy dwóch etapów (pół sekundy przerwy).
- „Dodaj zdjęcie AI” jako kafelek dokładało cały wiersz, więc przeszło do nagłówka koloru.
- Gdy AI zawodzi dla całego opisu, widać jeden komunikat zamiast czterech.
- Okno zatwierdzania pokazuje wszystkie zdjęcia koloru, a nie jedną miniaturę. Jedna nie ujawniłaby drugiego koloru w grupie.
- „Następny model” pomija kolor, który czeka na wystawienie modelu.
- Wejście na ekran z paska makiety ładuje gotowy moment pracy i zastępuje stan. Przejścia w prototypie i „Wstecz” stan zachowują.
- Uproszczenia: marka i kolor to zwykłe listy zamiast wyszukiwania, „Wybierz pliki” od razu wgrywa 48 przykładowych zdjęć, „Podmień plikiem” nie otwiera okna wyboru.
