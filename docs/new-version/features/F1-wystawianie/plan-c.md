# F1. Plan wariantu C: praca hurtem

Status: zbudowany, [makieta](mockup/wystawianie-c.html). Zmiany względem planu są w §10.

## 1. Główna myśl

Jedna zasada w całym procesie: **zaznacz zakres, potem wykonaj jedną akcję**.

- **Stół (Anna).** Cała sesja leży na jednym ekranie jako karty grup. Zaznacza się dowolne karty albo zdjęcia i scala, wydziela lub łączy w model. Kolejność fotografowania nie ma znaczenia.
- **Siatka (Marek).** Wiersze to modele, kolumny to etapy. Marek bierze całą kolumnę i robi ten sam etap dla kolejnych modeli. Na ekranie jest zawsze jeden etap jednego modelu.
- **Zakres w etapie.** Jedna akcja działa na wiele kolorów, pól, rozmiarów albo sekcji tego modelu. Nigdy na kilka modeli.

## 2. Przebieg i liczba kliknięć

### Anna (48 zdjęć, 8 kolorów, 4 modele)

| Krok | Przeciąganie | Samo klikanie |
|---|---|---|
| g2: wydzielenie zdjęć 14–19 | 3 (pierwsze, Shift i ostatnie, „Wydziel grupę”) | 3 |
| g3 i g4: jeden kolor | 1 (karta na kartę, pole „Ten sam kolor”) | 3 (dwie karty, „Scal w jeden kolor”) |
| zdjęcie 38 z g6 do g7 | 1 | 3 (zdjęcie, „Przenieś do…”, karta g7) |
| 4 modele z 8 grup | 5 (4 przeciągnięcia, „Utwórz model” dla zielonego) | 12 (8 zaznaczeń, 4 razy „Połącz w model”) |
| Lavora 15310 już wystawiony: „Dodaj jako nowy kolor” | 1 | 1 |
| „Zatwierdź”, potwierdzenie | 2 | 2 |
| **Razem** | **13** | **24** |

Do tego pisanie: 4 marki, 4 kody, 8 kolorów, z przejściem klawiszem Tab.

### Marek (4 modele)

| Czynność | Kliknięcia |
|---|---|
| Start: nagłówek kolumny „Zdjęcia” otwiera wszystkie modele, w których brakuje tego etapu | 1 |
| Dowolny etap dowolnego otwartego modelu | 1 |
| „Gotowe” i ten sam etap następnego modelu | 1 |
| Stany wspólne dla kolorów | 0 (pisanie, Tab) |
| Same zera w czarnym (Torven) | 2 i wpisanie 0 („Rozdziel na kolory”, nagłówek wiersza) |
| Parametry | 5 i jedna liczba (generuj, 3 wymagane pojedynczo, opcjonalne razem) |
| Tytuły w 3 kolorach | 2 (generuj, wybierz) |
| Różne tytuły w 2 kolorach | 6 |
| Opis | 2 (generuj, akceptuj na końcu tekstu) |
| Wystawienie | 1 i ceny, potem „Następny model” |

„Gotowe” klika 18 razy: 3 modele po 5 etapów i nowy kolor 3 etapy.

## 3. Ekrany

**Wystawianie.** Pasek na zdjęcia (duży tylko przy pustej liście, pliki można upuścić na całe okno), niedokończone importy, siatka wersji roboczych.
- Komórka pokazuje stan i pierwszy brak, np. „brak: stan 44”. Klik otwiera ten etap tego modelu.
- Nagłówek kolumny ma przycisk z liczbą, np. „Parametry: zrób 3”. Otwiera kolejkę modeli bez tego etapu. Pomija modele edytowane przez innych i mówi o tym.
- Pola wyboru i „Otwórz zaznaczone” pozwalają ułożyć własną kolejkę.
- Na górze błędy i trwające publikacje, potem od najstarszych. Na dole zwinięte „Ostatnio wystawione”.

**Import: stół.** Dwie strefy w jednym oknie, przewijane razem:
- **„Do ułożenia”**: karty grup, każda ze wszystkimi zdjęciami. Wielkość zdjęć: małe, średnie (domyślnie, trzy karty w rzędzie), duże. Najechanie powiększa zdjęcie, spacja otwiera je na cały ekran ze strzałkami. Pusta strefa oznacza, że układanie jest skończone.
- **„Modele”**: ramki, dwie w rzędzie. Nagłówek to marka i kod, w środku wiersz na kolor: okładka, liczba zdjęć, kolor, kolor dodatkowy, odcień. Klik w okładkę rozwija zdjęcia do poprawy.
- Klik w zdjęcie dodaje je do zaznaczenia, Shift zaznacza zakres. Klik w nagłówek karty zaznacza grupę. Zaznacza się albo zdjęcia, albo grupy.
- Dolny pasek pokazuje akcje dla zaznaczenia. Zdjęcia: „Wydziel grupę”, „Przenieś do…”, „Odrzuć”, „Powiększ”. Grupy: „Scal w jeden kolor”, „Połącz w model”, „Każda jako osobny model”, „Dodaj do: Lavora 14452…”.
- Karta upuszczona na kartę pokazuje dwa pola: „Ten sam kolor” i „Ten sam model”. Wiersz koloru można przenieść do innej ramki albo z powrotem na stół.
- Nowa ramka ustawia kursor w marce. Dalej prowadzi Tab: kod i kolory.
- U góry: liczby, postęp wgrywania i obróbki, zapis, „Cofnij”, „Dodaj zdjęcia”, „Zatwierdź”. Układać można w trakcie wgrywania, bo czas odczytujemy z plików od razu. Zdjęcia bez daty tworzą osobną kartę. Odrzucone można przywrócić.
- Propozycja przy istniejącym kodzie pojawia się pod kodem. Brak decyzji blokuje tylko ten model. Kolor już wystawiony: zmień kolor albo odłóż grupę na stół, bez możliwości osobnego modelu. Ta sama trójka koloru w dwóch wierszach: „Scal”.
- „Zatwierdź” otwiera listę ramek z okładkami wszystkich kolorów, marką i kodem: co powstanie, co zostaje i dlaczego. Model można odznaczyć.

**Karta modelu (wspólne).**
- U góry siatka otwartych modeli. Aktywny wiersz jest wyższy: okładki kolorów, marka i duży kod, „2 z 4 w kolejce”, podpisane etapy. Tylko on zostaje przyklejony. Pozostałe są niskie, z ikonami, aktywna kolumna jest podświetlona. Klik w komórkę zmienia model lub etap.
- Przyklejony dół: zapis, lista braków z odnośnikami do pól, „Gotowe”.

**„Gotowe”.** Główny przycisk „Gotowe: Lavora 14452”, pod nim „Potem: Mikado K-208, Dane podstawowe”. Obok zwykły przycisk „Gotowe, zostań przy modelu” prowadzi do następnego etapu tego modelu.
- Modele gotowe, zablokowane i edytowane przez innych są pomijane. Po ostatnim modelu w kolumnie cel to pierwszy model w następnej niegotowej kolumnie. Przy jednym otwartym modelu przycisk prowadzi do jego następnego etapu.
- Po zmianie modelu: komunikat „Lavora 14452 gotowe. Wróć”. Drugie kliknięcie podwójnego kliknięcia jest ignorowane, przycisk nie ma blokady czasowej. Skrót Ctrl+Enter nie powtarza się przy przytrzymaniu.
- Gotowy etap ma „Dalej”. Opróżnienie wymaganego pola cofa „Gotowe”.

**Zdjęcia.** Jeden arkusz: wiersze to kolory, kolumny to pozycje zdjęć, pierwsza to miniatura.
- Przełącznik „Wycięte / Surowe” zmienia cały arkusz, więc porównanie nie wymaga otwierania zdjęć.
- Zaznaczenie w wielu kolorach: „Ponów obróbkę (3)”, „Usuń”, „Przesuń w lewo / w prawo”, „Ustaw jako miniaturę” (po jednym na kolor).
- „Ułóż pozostałe kolory tak samo” przenosi kolejność ujęć. Zdjęcia bez odpowiednika zostają na końcu.
- „Wgraj poprawione” przyjmuje wiele plików i dopasowuje je po nazwie. Niedopasowane wskazuje się ręcznie.
- „Dodaj zdjęcie AI” przy kolorze. Wymagane: co najmniej jedno zdjęcie w kolorze, nic w obróbce ani z błędem.

**Dane podstawowe.** Ceny i tabela rozmiarów, pod nimi tabela kolory × rozmiary. Domyślnie każdy rozmiar to jedna wysoka komórka obejmująca wszystkie kolory, czyli jedna liczba wspólna.
- „Rozdziel na kolory” dzieli całą tabelę, mała ikona w komórce tylko jeden rozmiar. Liczby się kopiują. „Połącz” przy różnych liczbach pyta, którą zostawić.
- Nagłówek wiersza albo kolumny zaznacza komórki, wpisana liczba trafia do wszystkich. Pod tabelą: „Zmieniono 6 pól. Cofnij”. Zero nadal trzeba wpisać, nie ma przycisku wypełniającego puste pola.
- Komórka pokazuje „oferta”, „bez oferty” albo „wpisz liczbę”. Na końcu wiersza suma par i ofert koloru.
- Kolor dołączony: ostrzeżenie „Stany koloru szary są przejęte, sprawdź je” z przyciskami „Sprawdzone” i „Rozdziel na kolory”.

**Parametry.** Obok zdjęcia dwie części:
- **Wymagane**: każdą propozycję zatwierdza się osobno. Enter akceptuje i przechodzi do następnej. Pytania, na które AI nie zna odpowiedzi, są na górze.
- **Opcjonalne**: lista z polami wyboru i „Akceptuj zaznaczone (3)”.
- Kilka zaznaczonych pól można poprawić jednym poleceniem. Wynik jest znów propozycją. Znane dane są w jednej zablokowanej linii.

**Tytuł.** Jeden edytor i lista kolorów z pełnymi tytułami. Zaznaczenie na liście mówi, dla których kolorów się pisze, na początku wszystkie.
- Nazwa koloru jest w edytorze znacznikiem, a na liście od razu widać odmienione tytuły i długość każdego.
- Klik w jeden kolor przełącza edytor na niego. Wtedy działa też „Kopiuj do pozostałych kolorów”.
- Gdy zaznaczone kolory mają różne tytuły, edytor pokazuje je i prosi o wybór wzoru. Nic nie nadpisuje po samym zaznaczeniu.
- Propozycje AI dotyczą zaznaczonych kolorów. Nieznana odmiana koloru: „Sprawdź odmianę”.

**Opis.** Cały opis jako jeden tekst, jak zobaczy go klient, z wyborem koloru i rozmiaru. Sekcje edytuje się w miejscu. Zaznaczone sekcje poprawia się jednym poleceniem, np. „krócej”. „Akceptuj 4 sekcje” jest na końcu tekstu, nie na górze.

**Wystawienie.** Jedna tabela „Co powstanie”, wiersz na kanał: cena, liczba ofert lub produktów, pominięcia, warunki.
- Pod tabelą karty kolorów z rozmiarami z ofertą i bez oferty oraz „Odłóż kolor”. Zaznaczyć można kilka, ale jeden musi zostać. Nad tabelą braki z odnośnikami.
- Dostawa, zwroty, reklamacje i gwarancja są takie jak w ostatnio wystawionym modelu. Cen Allegro i sklepu nie podpowiadamy (wyjątek: nowy kolor).
- Przycisk: „Wystaw Lavora 14452: 15 ofert”. Nie ma wystawiania kilku modeli naraz. Ekran sam nie przechodzi dalej, pokazuje postęp i „Następny model: Mikado K-208”.

**Wynik i śledzenie publikacji.** Wiersz na kolor z rozmiarami: czeka, gotowe, pominięty, błąd.
- Błędy są zebrane według przyczyny: „Długość wkładki, 1 oferta” z polem do poprawy i „Popraw i ponów”. Ta sama przyczyna w wielu ofertach to jedna poprawka. Błędy chwilowe mają tylko „Ponów”.
- Komórka „Wystawienie” w siatce pokazuje „8 z 15” albo „2 błędy”, w karcie i na liście.
- Po pełnym sukcesie wiersz znika, komunikat „Lavora 14452 wystawiony, 15 ofert” ma link do ofert.

## 4. Gdzie widać stany

- **Wystawianie:** przełącznik Lista, Pusty, Przeciąganie. Niedokończony import i edytująca osoba są na liście.
- **Import:** przełącznik Grupy do poprawy, Wgrywanie, Błąd pliku, Ułożone z brakami, Komplet. Osobny przełącznik istniejącego kodu: wersja robocza, wystawiony, ten sam kolor w obu, stary produkt. Działa też wpisanie kodu. Zatwierdzenie całości i części w oknie.
- **Zdjęcia:** w obróbce, wycięte, błąd i podmienione na kafelkach. Przełącznik W trakcie, Gotowe, Cofnięte po dołączeniu koloru.
- **Dane podstawowe:** przełącznik Puste, Wspólna, Rozdzielona, Same zera, Kolor dołączony.
- **Parametry, Tytuł, Opis:** przełącznik siedmiu stanów AI, te same po kliknięciach.
- **Wystawienie:** przełącznik Braki, Gotowe, Kolor z samymi zerami, Model z samymi zerami. Odłożenie działa przyciskiem.
- **Wynik:** przełącznik W toku, Częściowa porażka, Ponawianie, Sukces.
- **Każdy etap:** przełącznik zapisu i „Edytuje ktoś inny”.
- **Nowy kolor:** wiersz Lavora 15310. Parametry i Opis z kłódką, do podglądu, pomijane w kolejce.

## 5. Co poprawiła walidacja

1. Karta upuszczona na kartę była niejednoznaczna (kolor czy model), stąd dwa pola upuszczenia.
2. Pola kolorów na kartach „Do ułożenia” wypychały drugi rząd poza ekran. Pojawiają się dopiero w modelu.
3. W modelu wystarcza okładka. Z pełnymi zdjęciami 4 modele zajmowały ponad dwa ekrany.
4. Przejście po „Wystaw” stawiało przycisk następnego modelu w tym samym miejscu. Podwójne kliknięcie mogło wystawić dwa modele, więc ekran zostaje.
5. Jedno „Akceptuj wszystkie” w Parametrach było zbyt łatwe. Wymagane zatwierdza się pojedynczo, koszt to 3 naciśnięcia Enter.
6. Dwa różne tytuły mogły zostać nadpisane po zaznaczeniu obu kolorów. Edytor wymaga teraz wyboru wzoru.
7. Cztery otwarte modele nie mogą być zablokowane naraz. Blokada dotyczy modelu widocznego na ekranie.
8. Błąd zapisu widać też w wierszu siatki, bo może dotyczyć poprzedniego modelu. Blokuje jego „Gotowe”.

## 6. Decyzje i powody

- Kolejność domyślna to kolumna, bo stany i ceny przepisuje się z jednej dostawy, a zdjęcia i teksty ocenia się szybciej seriami.
- AI uruchamia użytkownik, osobno dla modelu. Nie ma generowania dla całej kolejki: koszt rośnie, a zasady przewidują akcje tylko przy polach. Wynik może jednak powstawać w tle, gdy Marek robi następny model. Komórka pokazuje „AI pracuje”, potem „do sprawdzenia”.
- Scalanie grup: wygrywają dane grupy z wypełnionym kolorem, przy remisie większej. Zawsze jest „Cofnij”.
- Kolor odłożony ma w siatce „czeka na model” i odblokowuje się po pełnym sukcesie modelu.
- Wspólne ustalenia ze wszystkich wariantów: wystawiony kolor (identyczna trójka) nie powstaje drugi raz, dołączenie koloru cofa Zdjęcia i Tytuł, a w Danych podstawowych ostrzega. Po częściowej porażce poprawia się tylko wskazane pole. Ceny zakupu i sugerowana nowego koloru są podpowiedziane i edytowalne.

## 7. Słabe strony

- Przy sesji po kolei stół wymaga więcej działań niż taśma: 13 zamiast ok. 9. Zyskuje przy kolorach przemieszanych.
- Przy średnich zdjęciach (ok. 80–95 px) 8 grup nie mieści się na jednym ekranie laptopa. Widać ok. 6, resztę po przewinięciu.
- Praca kolumną częściej zmienia model. Łagodzą to okładki, kod w przycisku i „Wróć”, ale ryzyko pomyłki zostaje większe niż przy pracy modelami.
- Zaznaczanie zakresu trzeba poznać. Przy modelu w jednym kolorze nic nie daje.
- Przy więcej niż pięciu otwartych modelach nadmiar wierszy siatki jest zwijany.

## 8. Uwagi do spec

Cena w Merchant Center to cena sklepu, tak działa obecny kod. Warto dopisać to do spec. Innych nowych sprzeczności nie znalazłem.

## 9. Nowe komponenty

Siatka modeli i etapów, stół z kartami grup i ramkami modeli, pasek akcji zaznaczenia, arkusz zdjęć, tabela dostępności z łączonymi komórkami, edytor tytułu ze znacznikiem koloru, przyklejony dół karty. Do tego Badge (już zgłoszony w `mockups.md`). Brak ikon nożyczek, łączenia i strzałek góra/dół, zastępuje je tekst.

## 10. Zmiany z budowy

- Zdjęcia na stole są większe, z wyborem wielkości i powiększeniem.
- Doszło pole „Upuść tu zdjęcia, żeby powstała nowa grupa”. Przy pełnym stole nie było wolnego miejsca na upuszczenie.
- Doszło „Pomiń na razie” obok nieaktywnego „Gotowe”. Bez tego zdjęcie w obróbce zatrzymywało całą kolejkę.
- W trakcie wystawiania i po częściowej porażce etapy modelu otwierają się tylko do podglądu, z linkiem do wyniku.
- Po sukcesie na otwartym ekranie wyniku karta znika z siatki, a w jej miejscu jest potwierdzenie z przyciskiem następnego modelu. Samo przejście do innego modelu byłoby zaskoczeniem.
- „Następny model” na ekranie wyniku jest u góry, obok postępu.
- Nazwa koloru w edytorze tytułu to zwykły tekst `[kolor]`, nie kolorowy znacznik. Podmienione słowo jest podświetlone na liście.
- Kod „153 10” pasujący do wystawionego modelu przyjmuje w nowej wersji roboczej zapis z tego modelu (15310).
- Siatka po dołączeniu koloru pokazuje „gotowe, sprawdź stany”, żeby ostrzeżenie było widać bez otwierania etapu.

Uproszczenia prototypu: „Wybierz pliki” od razu wczytuje przykładową sesję, „Dodaj zdjęcia” i „Wgraj poprawione” nie otwierają wyboru plików, listy to natywne `<select>` zamiast Select z shadcn, a wgrywanie, obróbka, AI i publikacja są udawane.
