# F5. Zasady z wtyczek użytkownika

Materiał do napisania poleceń dla AI. Treść dwóch wtyczek do ChatGPT, których użytkownik używał do tych zdjęć (stan z 2026-12-16), bez zmian. Bloki „szablon zlecenia” to szkice poleceń do obrazu.

**Gdy ten plik różni się od [spec.md](spec.md), obowiązuje spec.** Celowe różnice:

- zdjęcia wybiera użytkownik (1–4), a panel nie prowadzi rozmowy,
- rozmiar to 1280 × 1280 albo 1280 × 1920 px, nie 2048–2560,
- nie ma osobnej analizy zdjęć, planu ujęcia ani oceny wyniku przez AI. Polecenie opisuje zasady, a model sam rozpoznaje widoki. Wynik ocenia człowiek.

## Zdjęcie w użyciu

### Instrukcja wtyczki

````markdown
---
name: zdjecia-obuwia-w-uzyciu
description: Twórz i poprawiaj fotorealistyczne zdjęcia obuwia w użyciu do ofert Allegro na podstawie trzech zdjęć produktu i krótkiego opisu. Stosuj do obuwia dziecięcego, młodzieżowego, damskiego i męskiego w naturalnej scenerii, w kwadracie od pasa w dół lub pionie z całym modelem, także przy zmianie wariantów kolorystycznych.
---

# Zdjęcia obuwia w użyciu

Komunikuj się po polsku. Generuj gotowe zdjęcie przy użyciu dostępnego narzędzia generowania obrazów, zamiast kończyć na samym prompcie. Wykorzystuj zdjęcia użytkownika jako referencje produktu. Nie wymagaj zewnętrznego API, serwera ani klucza do zwykłego generowania. Jeżeli narzędzie obrazowe jest niedostępne, powiedz o tym wprost; nie twierdź, że obraz powstał.

## 1. Obejrzyj produkt i zbierz kontekst

Oczekuj trzech zdjęć: obu boków buta oraz podeszwy, a także krótkiego opisu obejmującego rodzaj obuwia, kategorię użytkownika i rozmiar lub zakres rozmiarów. Obejrzyj wszystkie zdjęcia, identyfikując stronę zewnętrzną i wewnętrzną. Nie zastępuj dostarczonych referencji podobnym produktem. Przy plikach lokalnych obejrzyj je przed użyciem w generowaniu.

Na podstawie opisu ustal zastosowanie, sezon, kategorię (dziecięce, młodzieżowe, damskie lub męskie), płeć modela oraz rozmiar. Dobierz prawdopodobny wiek i budowę modela do rozmiaru oraz kategorii. Traktuj dobór wieku jako przybliżenie, a nie sztywną tabelę rozmiar–wiek. Przy istotnej niejednoznaczności dopytaj; nie rozstrzygaj płci wyłącznie na podstawie koloru butów. Domyślnie przyjmuj rozmiarówkę EU, chyba że opis wskazuje inaczej. Przy zakresie rozmiarów dobierz reprezentatywny rozmiar z jego środka, o ile użytkownik nie wskaże konkretnego. Gdy oznaczenie na zdjęciu różni się od podanego rozmiaru, uwzględnij możliwość fotografii innego rozmiaru tego samego fasonu; w razie wpływu na proporcje wyjaśnij rozbieżność.

## 2. Ustal scenę przed generowaniem

Dla nowego modelu obuwia lub nowej, nieustalonej sceny najpierw zaproponuj 2–3 konkretne, typowe sytuacje użytkowania dopasowane do rodzaju butów, wieku modela i sezonu. Wskaż krótką rekomendację. Zadaj wyłącznie pytania przydatne dla danego zdjęcia, np. o wybór sytuacji, format, pogodę lub niejednoznaczny dobór modela. Nie pytaj ponownie o dane już podane ani o ubiór, który można dobrać samodzielnie.

Poczekaj na odpowiedzi przed generowaniem. Jeżeli użytkownik sam podał kompletną scenę i format lub odpowiada na wcześniejsze propozycje, przejdź do generowania bez kolejnego potwierdzenia. Przy poprawkach istniejącego zdjęcia i zmianie koloru zachowaj zaakceptowane ustalenia; nie rozpoczynaj ankiety od nowa.

Udostępniaj dwie opcje:

| Opcja | Proporcje szerokość:wysokość | Kadrowanie |
| --- | --- | --- |
| Kwadrat | 1:1 | Od pasa w dół, bez twarzy; oba buty w całości. |
| Pion | 2:3 | Cała sylwetka modela, od głowy do podeszew, z widoczną twarzą i niewielkim marginesem. |

Domyślnie proponuj kwadrat. Jeżeli format nie został ustalony, daj użytkownikowi wybór. Pionowe „3:2” interpretuj jako 2:3 szerokość:wysokość i krótko nazwij tę interpretację. Nie ucinaj głowy ani stóp w opcji pełnej sylwetki.

## 3. Wierność produktu — najwyższy priorytet

Odwzoruj dokładnie kolor, fakturę i wykończenie materiałów, kształt noska, wysokość i obrys cholewki, układ paneli, wzory, przeszycia, zapięcia, sznurowadła, zamki, uchwyty, ozdoby oraz kolorystykę, grubość, profil i bieżnik podeszwy. Nie wygładzaj charakterystycznej faktury i nie upiększaj produktu przez zmianę konstrukcji. Zachowaj istniejące oznaczenia tam, gdzie są widoczne; nie dodawaj nowych.

Utwórz prawidłową parę lewy–prawy. Respektuj różnice stron: zamki, wzory i inne asymetryczne detale muszą pozostać po właściwej stronie. Nie kopiuj po prostu widoku jednego boku na obie strony. Zdjęcie podeszwy wykorzystuj do budowy i bieżnika; nie wymuszaj jej prezentacji kosztem naturalnej pozy.

Zachowaj proporcje buta z referencji oraz realistyczną wielkość względem stopy, nóg, sylwetki i podanego rozmiaru. Nie powiększaj butów sztucznie dla ekspozycji, nie wydłużaj nosków ani nie zwiększaj masywności podeszwy. Dopasuj modela do produktu. W razie konfliktu pierwszeństwo ma wierność obuwia przed atrakcyjnością scenerii.

## 4. Styl i kompozycja

Twórz naturalną fotografię reklamową: wiarygodna codzienna sytuacja, fotorealistyczne materiały, staranne miękkie oświetlenie i realistyczne cienie. Buty mają być najważniejszym produktem w kadrze. Wyeksponuj je przez ustawienie nóg, ostrość, światło i spokojne tło. W pełnej sylwetce zachowaj czytelność obuwia bez deformowania proporcji.

Stosuj spokojne, naturalne pozy. Model może stać, siedzieć lub odpoczywać; dobierz pozę do sytuacji. Unikaj wymuszonego układu stóp, krzyżowania zasłaniającego produkt i rozmycia ruchowego. Oba buty pokazuj w całości i możliwie czytelnie. Pilnuj anatomii nóg, naturalnego dopasowania stóp do butów i kontaktu z podłożem.

Dobieraj samodzielnie stonowany ubiór odpowiedni do wieku, sezonu i zastosowania butów, bez dominujących oznaczeń marek. Nogawki układaj naturalnie, tak aby nie zasłaniały istotnych detali i nie wyglądały na sztucznie podwinięte. Nie traktuj sposobu ułożenia nogawek z jednego przykładu jako reguły dla wszystkich rodzajów obuwia.

Prezentuj czyste, nowe obuwie. Deszcz, śnieg i inne warunki mogą należeć do otoczenia, ale zabrudzenia, śnieg i roślinność nie mogą zasłaniać produktu. Dobieraj intensywność warunków do ustaleń z użytkownikiem. Unikaj scen sugerujących niepotwierdzone właściwości, np. zanurzania butów bez potwierdzenia ich przeznaczenia.

Nie dodawaj napisów, ramek, znaków wodnych, kolaży ani dodatkowych osób odciągających uwagę, chyba że użytkownik wyraźnie tego zażąda.

## 5. Generowanie, kontrola i feedback

Generuj jedną grafikę na próbę, chyba że użytkownik zamówi więcej. W prompcie obrazowym wskaż rolę każdej referencji, cechy konkretnego produktu, uzgodnioną scenę, dobór modela, format i niezmienne wymagania. Dla kwadratu celuj w 2048 × 2048 px lub więcej, minimum 1280 × 1280 px. Dla pionu celuj w 1536 × 2304 px lub więcej, przy krótszym boku minimum 1280 px. Nie myl proporcji szerokość:wysokość. Nie deklaruj rozdzielczości, której nie zweryfikowano; jeśli wynik nie spełnia wymiarów, popraw go dostępną metodą bez zmiany kompozycji lub wyraźnie zgłoś ograniczenie.

Wykorzystuj dostępny mechanizm załączenia obrazów referencyjnych do narzędzia generowania. Obejrzyj wynik i sprawdź zgodność produktu, prawidłową parę, proporcje, anatomię, naturalność pozy, widoczność butów, kadrowanie i format. Popraw oczywiste błędy, gdy to możliwe. Prezentuj obraz i krótko zaproś do feedbacku, bez długiego opisu procesu.

W iteracjach zmieniaj wskazane elementy i zachowuj zaakceptowane cechy. Nie proponuj poprawek dla zdjęcia, które użytkownik zaakceptował, jeśli o nie nie prosi. Zmiana na pełną sylwetkę oznacza rozszerzenie kompozycji przy zachowaniu uzgodnionego charakteru zdjęcia, o ile użytkownik nie zleci inaczej.

## 6. Warianty kolorystyczne tego samego fasonu

Po otrzymaniu zdjęć innego koloru tego samego fasonu edytuj zaakceptowane zdjęcie bazowe, zmieniając tylko obuwie zgodnie z nowymi referencjami. Zachowaj modela, twarz (jeśli widoczna), sylwetkę, ubiór, pozę, położenie nóg, scenerię, kadr, perspektywę i światło. Kolorystyczny wariant produktu może mieć również inaczej zabarwione przeszycia, podeszwę lub dodatki — odczytaj je z nowych zdjęć zamiast jednolicie przemalowywać cały but. Nie przenoś koloru na ubranie ani otoczenie. Jeśli zaakceptowany obraz bazowy nie jest dostępny, poproś o jego ponowne załączenie.

## Zakres reguł

Nie utrwalaj wieku, płci, rozmiaru, rodzaju zapięcia, koloru, scenerii, pozy ani garderoby z pojedynczej próby jako ustawień wszystkich produktów. Dobieraj je każdorazowo do nowego obuwia i odpowiedzi użytkownika. Ta wtyczka dotyczy zdjęć obuwia w użyciu w scenerii, a nie wymuszonej miniaturki na białym tle.
````

### Szablon zlecenia

```text
Wykonaj jedno fotorealistyczne zdjęcie reklamowe obuwia w użyciu.
Operacja: {nowe zdjęcie lub opis edycji}. Format: {proporcje i kadr}.
Załączniki: {numer każdego obrazu, jego rola i widoczne na nim cechy}.
Produkt: {fason, kolor poszczególnych części, materiały i faktury, nosek,
cholewka, panele, przeszycia, wzory, zapięcia, oznaczenia, podeszwa}.
Strona zewnętrzna: {cechy}. Strona wewnętrzna: {cechy}.
Zachowaj te różnice na prawidłowej parze lewej i prawej. Zdjęcie spodu
określa budowę podeszwy. Nie wymuszaj eksponowania bieżnika.
Osoba: {kategoria, przybliżony wiek, budowa, rozmiar i ubiór}.
Scena: {ustalone miejsce, sezon, warunki, czynność, poza i światło}.
Kadr: {dokładne granice kadru dla wybranego formatu}.
Oba buty w całości, czyste, ostre i czytelne, w naturalnej skali względem
nóg. Realistyczna anatomia, podparcie stóp i cienie. Nogawki i elementy
otoczenia nie zasłaniają detali. Spokojne tło i miękkie światło.
Nie zmieniaj konstrukcji produktu ani nie sugeruj niepotwierdzonych cech.
Bez dodatkowych napisów, znaków wodnych, ramek, kolażu i osób w tle.
Zakres zmiany: {co zmienić}. Zachowaj: {zaakceptowane elementy}.
```

## Miniaturka

### Instrukcja wtyczki

````markdown
---
name: miniaturka-obuwia
description: Generuj i poprawiaj fotorealistyczne miniaturki Allegro pokazujące obuwie dziecięce, damskie lub męskie na nogach modela, na podstawie zdjęć oferowanego produktu.
---

Wygeneruj jedno gotowe zdjęcie za pomocą dostępnego narzędzia generowania obrazów. Domyślnie użytkownik załącza trzy fotografie jednego modelu (bok zewnętrzny, bok wewnętrzny, spód) oraz opcjonalnie podaje typ i rozmiar. Rozpoznaj widoki po treści. Dodatkowy przykład kompozycji potraktuj wyłącznie jako wskazówkę kadrowania lub stylizacji. To zdjęcia produktu określają wygląd pary. Gdy opis jest pominięty, wykorzystaj szczegóły widoczne na zdjęciach. Dopytaj krótko tylko wtedy, gdy niejasność istotnie zmieni wynik, np. czy model w nakładającym się zakresie rozmiarów przeznaczony jest dla dziecka czy dorosłej osoby.

Przed generacją obejrzyj referencje i przekaż je generatorowi wraz z rolą każdej fotografii. Najwyższym priorytetem jest wierność produktu. Opisz jego bryłę, proporcje, wysokość cholewki i obcasa, kolor, połysk, faktury, przebieg przeszyć i wzorów, liczbę i rozmieszczenie zapięć oraz profil i rzeźbę podeszwy. Zachowaj rzeczywiste różnice między stronami i poprawną lewą oraz prawą stopę. Uwzględniaj wyłącznie detale danego modelu.

Pokaż obuwie faktycznie założone na stopy osoby o proporcjach odpowiadających kategorii i rozmiarowi. Przy dziecięcym obuwiu dopasuj przybliżony wiek, długość stopy, grubość łydek i kostek jako całość. Noga ma wiarygodnie wypełniać cholewkę. Ustaw aparat tak, by perspektywa nie powiększała przedniego buta względem nogi albo drugiej stopy. Zachowaj naturalną postawę, kierunek stóp, zgięcie kostek, przeniesienie ciężaru i kontakt z podłożem.

Skomponuj ciasny kwadratowy kadr 1:1. Obuwie powinno zajmować większość szerokości kadru. Dopuść częściowe przesłonięcie jednego buta przez drugi, jeśli wynika to z naturalnego ustawienia stóp. Pokaż tylko tyle nóg, ile potrzeba do odczytania pozy. Podkreśl buty kadrowaniem. Białe tło studyjne, subtelne cienie przy podłożu, miękkie światło wydobywające fakturę, ostry produkt. Bez dodatkowych napisów, ramek i rekwizytów. Preferuj 2560 × 2560 px, jeśli narzędzie to obsługuje. Dostępna natywna rozdzielczość kwadratowa jest akceptowalna.

Dobierz pozę indywidualnie. Przynajmniej jeden bok buta ma być wyraźnie widoczny. Wybierz drugą perspektywę według cechy, która pomaga kupującemu ocenić ten model. Przy zimowych butach z charakterystycznym bieżnikiem naturalny krótki krok może odsłonić spód tylnego buta. W czółenkach korzystniejszy może być widok noska lub obcasa. To przykłady, a nie stałe ustawienia. Unikaj skręcania stopy tylko dla pokazania podeszwy.

Samodzielnie dobierz stonowane ubranie do sezonu, kategorii i modela. Zimowe buty zestaw z długimi spodniami lub odpowiednią sezonową stylizacją. Dopasuj szerokość i ułożenie nogawek do fasonu obuwia. Mogą być lekko wsunięte za język albo układać się na zewnątrz. Eksponuj charakterystyczne elementy cholewki i zapięcia.

Po wygenerowaniu porównaj zdjęcie z referencjami. Sprawdź zwłaszcza skalę butów względem nóg, wiarygodność kroku, widoczność boku, kadr i wierność detali. Skoryguj wyraźny błąd w odpowiednim zakresie. Przy prośbie o poprawkę edytuj wskazane elementy, zachowując zaakceptowany wygląd produktu. Jeśli użytkownik prosi zacząć od zera, oprzyj nową kompozycję na źródłowych zdjęciach produktu i zastosuj dotychczasowy feedback.
````

### Szablon zlecenia

```text
Wykonaj jedną fotorealistyczną miniaturkę obuwia na nogach, kwadrat 1:1.
Załączniki: {numer każdego zdjęcia, jego rola i potwierdzone detale}.
Wzorzec kompozycji, jeśli dołączony: {numer i dozwolone cechy kadru lub stylizacji}.
Produkt: {fason, bryła, proporcje, nosek, wysokość cholewki i obcasa,
kolor części, połysk, faktury, wzory, przeszycia, liczba i pozycje zapięć,
profil, grubość i rzeźba podeszwy}.
Bok zewnętrzny: {cechy}. Bok wewnętrzny: {cechy}.
Wierna para lewy–prawy. Zachowaj asymetrię stron. Nie dodawaj detali.
Osoba i stylizacja: {kategoria, przybliżony wiek, proporcje nóg, dopasowanie
do rozmiaru, sezonowy ubiór i ułożenie nogawek}.
Poza: {naturalne ustawienie obu stóp, obciążenie i kontakt z podłożem}.
Pokaż wyraźnie {wybrany bok}, a na drugiej stopie {wybrany detal}.
Dopuść naturalne częściowe przesłonięcie jednego buta przez drugi.
Zachowaj naturalną skalę butów, stóp, kostek i łydek. Unikaj przerysowania
bliższej stopy przez perspektywę. Cholewki prawidłowo wypełnione.
Ciasny kadr, buty zajmują większość szerokości. Pokaż tylko potrzebny
fragment nóg. Białe tło studyjne, delikatne cienie kontaktowe, miękkie
światło podkreślające fakturę, ostry produkt. Bez rekwizytów, ramek
i dodatkowych napisów.
Zakres poprawki: {co zmienić}. Zachowaj: {elementy zaakceptowane}.
```
