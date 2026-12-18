# kama-obuwie: nowa wersja

Status: **zaakceptowany 2026-12-09**. Plan jest żywy: projekt UX może go mocno zmienić, ale każdą zmianę zatwierdza użytkownik (§9, [AGENTS.md](AGENTS.md) §1). Kolejność wdrożenia, wątki i aktualny stan: [wdrozenie.md](wdrozenie.md).

## 1. Cele

1. **Krótszy czas wystawienia modelu** od zdjęć do opublikowanych ofert, przy tej samej lub lepszej jakości ofert.
2. **AI jako asystent w formularzu**, bez kopiowania między czatem a panelem. AI proponuje, człowiek zatwierdza.
3. **Wiele osób naraz**, każda przy swoim etapie, bez nadpisywania sobie pracy.
4. **Fundament pod kolejne automatyzacje Allegro** (wyróżnienia, zestawy wielowariantowe) bez przebudowy.

Bez zmian: sklep od strony klienta (jedyny wyjątek: strona produktu nie otwiera domyślnie koloru z samymi zerami). Panel działa na komputerze, nie musi działać na telefonie.

## 2. Zasady produktowe

- Każdy wynik AI to propozycja. Do zapisu lub publikacji trafia dopiero po akceptacji człowieka.
- Brak ogólnego czatu z AI. Tylko akcje przy polach: wygeneruj, popraw promptem, wygeneruj ponownie, zaakceptuj.
- Parametry: najpierw dane z Allegro. AI wybiera wartości tylko z list Allegro i nie tworzy własnych.
- AI ma limity per użytkownik (koszt i liczba wywołań dziennie: 5 USD, 200) i globalny budżet **$50/miesiąc** z twardą blokadą.
- Usuwanie tła to zwykły algorytm, nie generatywne AI. Każde wycięte zdjęcie można podmienić ręcznie.

## 3. Pojęcia

```
Model (marka + kod producenta)     opis, parametry wspólne, kategoria, tabela rozmiarów
 └─ Wariant kolorystyczny          kolor, tytuł, zdjęcia (surowe → wycięte → ręczna podmiana → AI), produkt w katalogu Allegro
     └─ Oferta (rozmiar)           rozmiar, cena, stan, EAN
```

AI generuje opis raz na model (zmienna `kolor` w opisie), tytuł per wariant, zdjęcia per wariant. Skala: 20–30 modeli miesięcznie, każdy to kilkanaście do kilkudziesięciu ofert.

## 4. Sposób pracy

1. **Faza A: refaktor i projekt równolegle.** Refaktor zakończony 2026-12-11 (etapy 1–5), wynik opisują `docs/architecture.md` i `docs/testing.md`. W tym czasie powstają specyfikacje (`features/<ID>/spec.md`) i makiety UX (HTML/CSS/JS, warianty A/B/C/D, podgląd na `http://localhost:4200`, zobacz [mockups.md](mockups.md)). Kod aplikacji nie jest ruszany.
2. **Faza B: implementacja** ze specyfikacji i wybranego wariantu makiety. Worktree per funkcja. Agenci implementują, testują i weryfikują się nawzajem według [AGENTS.md](AGENTS.md). Użytkownik akceptuje wynik.
3. **Wydania:** co poniedziałek trafia to, co zostało zamknięte i zweryfikowane w danym tygodniu.

## 5. Funkcje

### F1. Nowy proces wystawiania

**User stories:**
- Jako osoba od zdjęć wgrywam surowe zdjęcia całej sesji naraz. System dzieli je na grupy po czasie wykonania (EXIF) i wyglądzie (kolory zdjęcia). Poprawiam grupy (scal, podziel, przenieś zdjęcie) i łączę je w modele albo dołączam do istniejących modeli (nowy kolor).
- Jako osoba wystawiająca widzę listę wersji roboczych z informacją, czego brakuje w każdym etapie i co zrobić dalej.
- Jako osoba wystawiająca otwieram kilka modeli w kartach i przełączam się między nimi. Wewnątrz karty swobodnie przechodzę między etapami.
- Nie tracę pracy: każda zmiana zapisuje się automatycznie.
- Widzę, kto edytuje dany model, i nie nadpisuję jego pracy.
- Po publikacji karta się zamyka, a model ma utworzone produkty w katalogu Allegro i oferty.

**Przepływ** (szczegóły: [spec F1](features/F1-wystawianie/spec.md)):
1. Import zdjęć przez przeciągnięcie lub wybór plików. Usuwanie tła startuje od razu.
2. Grupowanie po czasie wykonania i wyglądzie (bez AI), na surowych zdjęciach.
3. Grupy (warianty kolorystyczne) łączone w modele: marka i kod producenta dla modelu, kolor dla grupy.
4. Utworzenie wersji roboczych.
5. Lista wersji roboczych.
6. Karta modelu z etapami: Zdjęcia, Dane podstawowe, Parametry, Tytuł, Opis, Wystawienie. Pierwsze pięć kończy przycisk „Gotowe”.
7. Publikacja wszystkich kolorów i kanałów naraz.

Tylko obuwie. Akcesoria poza tą wersją.

**Szkic implementacji:**
- Moduł wersji roboczych w `src/modules/*`, wersje robocze w Firestore.
- Każdy etap zapisuje tylko swoje pola. Autozapis z opóźnieniem.
- Blokada całego modelu w Redis z TTL. Otwarte karty zapamiętane w przeglądarce.
- Zdjęcia w Storage.
- Publikacja:
  - walidacja,
  - produkt w katalogu Allegro per wariant,
  - oferty per rozmiar,
  - wszystko jako jedna akcja w tle (F9), z ponawianiem i poprawką błędnego pola.
- Bez migracji produktów z obecnych `creationStage`: przy wdrożeniu nie będzie modeli w trakcie wystawiania. Stare ekrany tworzenia i wystawiania znikają, więc nowych akcesoriów nie da się wystawić w panelu do czasu osobnej funkcji.

### F1b. Usuwanie tła

- **Story:** zdjęcia po imporcie same się wycinają. Złe wycięcie podmieniam własnym plikiem wyciętym ręcznie.
- **Implementacja:**
  - skrypt właściciela ([obrobka.py](features/F1b-usuwanie-tla/skrypt-wlasciciela/obrobka.py) z ustawieniami) dopracowany i przepisany na TypeScript, jako akcja w tle F9,
  - program działa u nas, bez płatnych usług i bez generatywnego AI,
  - wycinanie modelem BEN3 na osobnej usłudze Cloud Run, wdrażanej automatycznie po pushu,
  - bez ponownego wycinania: złe zdjęcie podmienia się plikiem, „Przywróć” wraca do wycięcia automatycznego. Szczegóły: [F1b](features/F1b-usuwanie-tla/spec.md),
  - wersje zdjęcia: surowe, wycięte automatycznie, podmienione.

### F0. Fundament AI (techniczny, bez osobnego ekranu)

- Vercel AI SDK i AI Gateway, modele w konfiguracji.
- Limity per użytkownik i globalny budżet miesięczny w Redis, dziennik użycia i kosztów w Firestore.
- Wspólny wzorzec „propozycja AI”: komponent i serwis o stanach brak, generowanie, propozycja, poprawka, zaakceptowane, błąd, limit, z historią wersji propozycji.
- Kontekst z podobnych ofert: zapytanie po kategorii i marce, bez wyszukiwania wektorowego.
- Prompty wersjonowane w kodzie.
- Szczegóły: [F0](features/F0-fundament-ai/spec.md).

### F2. Parametry z AI

- **Story:** po wpisaniu podstawowych danych AI proponuje wartości z list Allegro, pyta o brakujące wymagane i sugeruje opcjonalne.
- **Implementacja:**
  - parametry kategorii z API Allegro,
  - odpowiedź modelu walidowana schematem Zod budowanym z list wartości Allegro, więc wartość spoza listy jest niemożliwa,
  - pola tekstowe i liczbowe nie idą do AI, materiały są zawsze pytaniem do człowieka,
  - kategorię wybiera człowiek,
  - bez osobnej makiety, wzorem jest ekran „Parametry” z makiety D F1. Szczegóły: [F2](features/F2-parametry-ai/spec.md).

### F3. Tytuły z AI

- **Story:** AI proponuje do trzech tytułów w stylu naszych podobnych ofert. Wybieram lub poprawiam.
- **Implementacja:** tytuł per wariant, kopiowanie między wariantami jest dosłowne (F1), a tytuł dopasowany do koloru proponuje AI. Długość 60–69 znaków i zakazane słowa sprawdza kod. Bez osobnej makiety. Szczegóły: [F3](features/F3-tytuly-ai/spec.md).

### F4. Opisy z AI

- **Story:** generuję cały opis albo pojedyncze sekcje, z gotowego polecenia (opis sprzedażowy, specyfikacja, zalety) albo z własnego. Opis mogę też zaimportować z innego modelu. Każdą sekcję akceptuję, poprawiam promptem lub generuję ponownie.
- **Implementacja:**
  - gotowe polecenia w kodzie, bez ekranu edycji i bez schematów opisu,
  - wynik w obecnej strukturze `DescriptionRow` ze zmienną `kolor`,
  - opisy podobnych modeli są tylko wzorem stylu,
  - w specyfikacji AI wybiera parametry, a nazwy i wartości wpisuje kod,
  - bez osobnej makiety. Szczegóły: [F4](features/F4-opisy-ai/spec.md).

### F5. Zdjęcia z AI

- **Story:** dla wariantu generuję zdjęcie w użyciu i opcjonalnie miniaturę. Domyślnie 0–2 zdjęcia AI na wariant, można wygenerować więcej. Porównuję wynik z oryginałem, poprawiam promptem i akceptuję.
- **Implementacja:** generowanie na podstawie wyciętych zdjęć wariantu, koszt widoczny przy akcji, zaakceptowane zdjęcie dołącza do zdjęć wariantu. Szczegóły: [F5](features/F5-zdjecia-ai/spec.md).

### F9. Akcje w tle

- **Story:** zlecam akcję na wielu elementach i robię coś innego. W jednej zakładce widzę, co trwa, co się udało, co nie i dlaczego, oraz ponawiam nieudane.
- **Implementacja:** wspólny moduł na QStash i Redis oraz zakładka. Korzystają z niego wystawianie, usuwanie tła, zestawy i wyróżnienia. Szczegóły: [F9](features/F9-akcje-w-tle/spec.md).

### F6. Zestawy obuwia

- **Story:** panel wykrywa nowe modele bez zestawu, układa propozycje zestawów elastycznych Allegro z innym obuwiem, a po akceptacji je publikuje.
- **Implementacja:** publikacja przez F9, bez AI. Szczegóły: [F6](features/F6-zestawy-obuwia/spec.md).

### F7. Wyróżnienia

- **Story:** zakładka dobiera punktacją oferty do wyróżnienia na Allegro i włącza je grupowo.
- **Implementacja:** bez AI, włączanie przez F9. Szczegóły: [F7](features/F7-wyroznienia/spec.md).

### F8. Zwroty ze sklepu

- **Story:** klient zgłasza zwrot własnym formularzem na kama-obuwie.pl i od razu dostaje kod InPost. Zwroty obsługuje się w panelu.
- **Implementacja:** InPost Returns API, zwrot wpłaty przez P24. Szczegóły: [F8](features/F8-zwroty-sklep/spec.md).

### F10. Obsługa klienta Allegro

- **Story:** widzę na każdej stronie panelu, że czeka wiadomość, dyskusja albo reklamacja z Allegro. W wątku mam gotową propozycję odpowiedzi z szablonu z danymi z aplikacji albo pytania od AI, wysyłam ją, oznaczam sprawę jako rozwiązaną albo ustawiam przypomnienie. Reklamację uznaję z panelu.
- **Implementacja:** pobieranie co 15 min (7–21) jako zadanie automatyczne F9, propozycje przez serwis F0, szablony w nowej sekcji „Ustawienia”. Nic nie wychodzi bez kliknięcia człowieka. Szczegóły: [F10](features/F10-wiadomosci-allegro/spec.md).

### F11. Rabaty ilościowe

- **Story:** co noc każda kategoria Allegro ma rabat „−15% na 2. przedmiot” na wszystkie aktywne oferty, bez ręcznego przebudowywania.
- **Implementacja:** zadanie automatyczne F9, bez AI. Szczegóły: [F11](features/F11-rabaty-ilosciowe/spec.md).

### F12. Zasady AI w panelu

- **Story:** w „Ustawienia › Zasady AI” zmieniam zasady stylu parametrów, tytułów, opisów, zdjęć i odpowiedzi do klientów, a zmiana działa od następnego generowania, bez wdrożenia. Widzę historię wersji, porównuję i przywracam. Treść mogę ustalić z agentem w rozmowie, kopiując obszar przyciskiem „Kopiuj dla agenta”.
- **Implementacja:** zasady (`_RULES`) w Firestore, reguły stałe (`_FIXED`) w kodzie. Silnik F0 czyta zasady przy każdym wywołaniu i zapisuje `rulesVersion`. Bez AI na tej stronie. Wchodzi zaraz po wystawianiu, osobnym wdrożeniem. Szczegóły: [F12](features/F12-instrukcje-ai/spec.md).

## 6. Kolejność i szacunki

Szacunki są orientacyjne. Wąskim gardłem jest czas użytkownika, nie agentów.

| Etap | Projekt: czas użytkownika | Implementacja: agenci | Implementacja: czas użytkownika |
|---|---|---|---|
| P0 infrastruktura makiet | 0,5 h | 1–2 h | — |
| F1 nowy proces wystawiania | 4–6 h | 12–18 h | 3–4 h |
| F9 akcje w tle | 1–2 h | 8–12 h | 2–3 h |
| F1b usuwanie tła | 0,5 h | 3–5 h | 1 h |
| F0 fundament AI | 1 h | 4–6 h | 1 h |
| F2 parametry | 1–2 h | 4–6 h | 1–2 h |
| F3 tytuły | 0,5–1 h | 2–3 h | 0,5 h |
| F4 opisy | 1–2 h | 5–7 h | 1–2 h |
| F5 zdjęcia AI | 1 h | 4–6 h | 1–2 h |
| **Razem** | **~11–16 h** | **~43–65 h** | **~11–16 h** |

**Kolejność** (szczegóły, wątki i stan: [wdrozenie.md](wdrozenie.md)):

| Etap | Kod | Projekt równolegle |
|---|---|---|
| 1 | F9 | F0, F1 (domknięcie), F1b, F2–F5, makieta F10 |
| 2 | F0, F7, F1 część 1 (publikacja na serwerze przez F9) | F6, F11 |
| 3 | F1 część 2 i F1b, potem F2–F5; równolegle F6 | – |
| 4 | F8, F10, F11 | – |

Szacunki w tabeli wyżej obejmują tylko funkcje z pierwszego planu.

## 7. Później (poza tą wersją)

Zestawy wielowariantowe i pozostała automatyzacja Allegro. Do tej wersji weszły później F6, F7, F8, F10 i F11 (§5, §9).

## 8. Ryzyka i otwarte pytania

- Publikacja z tworzeniem produktu w katalogu Allegro to najmniej przewidywalna część (walidacja Allegro, parametry produktu i oferty).
- Usuwanie tła: białe buty i zbliżenia (wkładka, metka, pudełko) niesprawdzone, pierwszy taki import trzeba obejrzeć zdjęcie po zdjęciu. Czas i pamięć na Cloud Run to szacunki, zmierzy je wdrożenie na dev.
- **Model do zdjęć AI:** na start model obrazów OpenAI z AI Gateway, bo dzisiejsze zdjęcia z ChatGPT też są od OpenAI. Wybrany `openai/gpt-image-2.6-sunburst`, zdjęcie kosztuje ok. 0,11 USD. Zdjęcia stają przy 35 z 50 USD miesięcznie, czyli po ok. 47–60 kolorach (szacunek). Jakość ocenia użytkownik na produkcji, model zmienia się w konfiguracji.
- **Miniatura AI na Allegro:** nie wiadomo, jak znak „AI” ma się do zakazu znaków wodnych. Ryzyko przyjęte przez użytkownika.
- **Obuwie dziecięce:** OpenAI może odmawiać zdjęć z dziećmi, wyjdzie to dopiero przy użyciu.
- Zgodność zdjęć AI z produktem: obowiązkowe porównanie z oryginałem przed akceptacją. Wierność buta sprawdza tylko człowiek, a różnica to zwroty „niezgodne z opisem”.

## 9. Zmiany planu

Każda zmiana zakresu, przepływu albo decyzji technicznej trafia tutaj po akceptacji użytkownika.

| Data | Zmiana | Powód | Zatwierdził |
|---|---|---|---|
| 2026-12-09 | Pierwsza wersja planu | — | użytkownik |
| 2026-12-10 | F1: usuwanie tła od razu po wgraniu, marka, kod i kolor przy łączeniu w modele, nowy układ etapów (osobne „Dane podstawowe”, ceny w „Wystawieniu”), ręczne „Gotowe”, tylko obuwie | Projekt przepływu F1 | użytkownik |
| 2026-12-10 | F1: stan 0 przy wystawianiu bez oferty na Allegro, tworzenie oferty po zwiększeniu stanu, poprawki trzech ekranów edycji i jeden wyjątek w sklepie (domyślny kolor) | Brak rozmiaru w dostawie nie może wymuszać fikcyjnego stanu | użytkownik |
| 2026-12-10 | F1, F4, F5: opis układany z gotowych rodzajów sekcji, specyfikacja jako zwykła sekcja (rozmiar, długość wkładki i kolor wpisane od razu, resztę uzupełnia AI), import opisu z innego modelu, zdjęcia AI tylko jako miniaturka i zdjęcie w użyciu | Wybór makiety D dla F1 | użytkownik |
| 2026-12-10 | F4: bez edytora schematów, gotowe polecenia AI w kodzie. F1: logika tworzenia i wystawiania ofert oraz kontrakty API zostają, przed implementacją przegląd luk i oddzielenie od interfejsu | Nowa wersja zmienia przepływ użytkownika, nie integrację | użytkownik |
| 2026-12-11 | F7 (wyróżnienia ofert na Allegro) wchodzi do nowej wersji | plan i makieta D zaakceptowane, bez AI, niezależne od F0 | użytkownik |
| 2026-12-11 | Akcje grupowe w tle jako zasada dla wszystkich funkcji ([AGENTS.md](AGENTS.md) §6) | pracownik nie czeka na stronie | użytkownik |
| 2026-12-11 | F9: zakładka „Akcje w tle” i wspólny moduł, przed F1 i F7. Publikacja w F1 korzysta z modułu zamiast własnego zadania | wystawianie najbardziej potrzebuje kontroli przebiegu | użytkownik |
| 2026-12-11 | F9: plan i makieta D zaakceptowane, gotowe do implementacji | – | użytkownik |
| 2026-12-14 | F10 (obsługa klienta Allegro: wiadomości, dyskusje, reklamacje z propozycjami AI) wchodzi do nowej wersji, po F0 i F9. Bez automatycznej wysyłki | spec zaakceptowana | użytkownik |
| 2026-12-14 | F6 (zestawy obuwia), F8 (zwroty ze sklepu) i F11 (rabaty ilościowe) w katalogu funkcji tej wersji | były planowane osobno | użytkownik |
| 2026-12-14 | Nowa kolejność w czterech etapach ([wdrozenie.md](wdrozenie.md)): F9; F0, F7 i publikacja F1; całe wystawianie z F2–F5 i F6; F8, F10, F11. Projekt kolejnego etapu powstaje w trakcie kodu poprzedniego | zrównoleglenie projektu i kodu | użytkownik |
| 2026-12-14 | Bez osobnego testu F1 przed funkcjami AI: wystawianie z F1b i F2–F5 odbierane razem | decyzja użytkownika, świadoma utraty punktu kontrolnego | użytkownik |
| 2026-12-14 | Orkiestracja: jeden wątek orkiestratora, wątek na funkcję, subagenci. Kod pisze Sonnet 5.5, resztę Opus 5.5 | – | użytkownik |
| 2026-12-14 | F0: spec gotowa do implementacji, bez makiety. Limit osoby w dolarach i wywołaniach, generowanie jako zlecenie QStash, historia wersji w `aiProposals`, ZDR tylko dla F10, bez widoku zużycia na start | projekt F0 | użytkownik |
| 2026-12-14 | F10: makieta D zaakceptowana, plan wdrożenia gotowy (`implementation.md`). Nowa zależność `react-day-picker` (kalendarz shadcn) | makieta i plan wdrożenia | użytkownik |
| 2026-12-15 | F9 wdrożone i odebrane, w `main` | – | użytkownik |
| 2026-12-15 | F2: spec gotowa do implementacji, bez osobnej makiety. Kategorię wybiera człowiek, materiały są zawsze pytaniem, liczby i teksty nie idą do AI. Tani model (`openai/gpt-6-luna`) do parametrów, mocniejszy (Sol) dopiero do opisów F4 | projekt F2 | użytkownik |
| 2026-12-15 | F3: spec gotowa do implementacji, bez osobnej makiety. Bez listy słów kluczowych, styl z naszych dotychczasowych tytułów, kolor nieobowiązkowy. Start z `openai/gpt-6-luna` i porównanie z `openai/gpt-6.2-sol` przy wdrożeniu | projekt F3 | użytkownik |
| 2026-12-16 | F0 wdrożone i odebrane, w `main` | – | użytkownik |
| 2026-12-16 | F7 wdrożone i odebrane, w `main` | – | użytkownik |
| 2026-12-16 | F1 K1 (publikacja) wdrożone i odebrane, w `main` | – | użytkownik |
| 2026-12-16 | F11 wdrożone i odebrane, w `main` | – | użytkownik |
| 2026-12-16 | F8: wdrożenie rusza dopiero po odpowiedzi InPost w sprawie Returns API | nie znamy ceny ani warunków, a bez kodów formularz i tak byłby wyłączony | użytkownik |
| 2026-12-16 | F1 K2: import opisu z wymieszaną specyfikacją przenosi całe pole z ostrzeżeniem, bez automatycznego wycinania. Ostrzeżenie nie blokuje „Gotowe” | propozycja wycinania odrzucona | użytkownik |
| 2026-12-16 | F1 K2: „Wgraj gotowe” dla zdjęć AI zrobionych poza panelem, z oznaczeniem AI i bez usuwania tła | bez tego trafiałyby na Allegro bez wymaganego oznaczenia | użytkownik |
| 2026-12-16 | F4: spec gotowa do implementacji, bez osobnej makiety. Teksty Sol (`openai/gpt-6.2-sol`), specyfikacja Luna. Cecha bez pokrycia w danych daje uwagę, a nie blokadę | projekt F4 | użytkownik |
| 2026-12-16 | F1b: spec i plan zaakceptowane. Usługa dev w projekcie Google dev, JPEG 95, podmiana z kadrem i kolorami, „Przywróć” zamiast „Wytnij ponownie”, lekkie wygładzenie krawędzi, automatyczne wdrażanie po pushu | projekt F1b | użytkownik |
| 2026-12-16 | F5: spec i plan gotowe do implementacji, bez osobnej makiety. Model `openai/gpt-image-2.6-sunburst`, zdjęcia stają przy 35 z 50 USD, zgoda na wysyłanie zdjęć butów do OpenAI | projekt F5 | użytkownik |
| 2026-12-16 | F12: zasady dla AI zmienia agent w kodzie na zlecenie użytkownika, bez ekranu w panelu. Zasady i reguły stałe w osobnych blokach promptu | zmienia je tylko użytkownik | użytkownik |
| 2026-12-16 | F0 D8 zmienione: skrypt próby na prawdziwym modelu, kluczem dev. Testy w `npm run check` nadal darmowe | porównanie przed i po przy zmianie zasad | użytkownik |
| 2026-12-16 | F3: tytuł ze „skórzane” odpada, gdy skóra w danych jest tylko ekologiczna | luka znaleziona przy F4 | użytkownik |
| 2026-12-16 | F11 wdrażane wcześniej, w etapie 2 | warunki spełnione, F6 czeka na K1 | użytkownik |
| 2026-12-16 | F1b: model BEN3 (licencja MIT i DINOv3 zaakceptowana) na osobnej usłudze Cloud Run. Tylko białe tło, bez wersji przezroczystej, bez reguły na podstawkę, obecna korekta kolorów zostaje. Białe buty oceniane na produkcji | próba F1b | użytkownik |
| 2026-12-17 | F12 zmienione: zasady AI w panelu („Ustawienia › Zasady AI”), reguły stałe w kodzie, historia wersji z przywracaniem, `rulesVersion` w `aiProposals` i `aiUsage`, bez AI na stronie, zmieniają ADMIN i VERIFIED. Wchodzi zaraz po wystawianiu. Zastępuje decyzję z 2026-12-16 („zasady w kodzie, zmienia agent”) i stronę F10 „Zasady dla AI” | zmiany przez agenta i wdrożenie będą odkładane | użytkownik |
| 2026-12-15 | F11: spec, makieta A i plan wdrożenia gotowe. Strona z jedną tabelą kategorii, dostęp VERIFIED i ADMIN, błędy tylko w „Akcjach w tle”, bez e-maila. Start po F7 | projekt F11 | użytkownik |
| 2026-12-15 | F6: spec gotowa do implementacji, makieta A bez ekranu „Wynik”. Automatyczny zestaw Allegro jest usuwany przed utworzeniem nowego | Allegro nie pozwala na odwrotną kolejność (test na sandboxie) | użytkownik |
| 2026-12-15 | F1: blokada całego modelu zamiast etapu, bez filtra „mój etap”, otwarte karty pamiętane w przeglądarce, publikacja jako akcja w tle F9, bez migracji `creationStage` i z usunięciem starych ekranów (akcesoria bez ścieżki wystawiania) | domknięcie projektu F1, decyzje P7–P13 | użytkownik |
| 2026-12-15 | F5: bez porównania modeli zdjęć przed wdrożeniem. Start z modelem obrazów OpenAI, jakość oceniana na produkcji, w dev bez testów jakości | porównanie w dev nie jest potrzebne, każde zdjęcie i tak zatwierdza człowiek | użytkownik |
| 2026-12-15 | F1b: bazą jest skrypt właściciela przepisany na TypeScript. Bez płatnych usług i bez generatywnego AI. Zastępuje porównanie technik i zapis, że skrypt nie jest bazą | skrypt wymaga tylko lekkiego dopracowania | użytkownik |
| 2026-12-15 | F1b: wycinanie lokalnym modelem (BiRefNet ze skryptu albo lepszy), nie klasycznym algorytmem | skrypt już z niego korzysta, resztę błędów poprawia ręczna podmiana zdjęcia | użytkownik |
| 2026-12-18 | F7. Nowe są wyłącznie kolory bez historii wyróżnień dodane w ostatnich 7 dniach kalendarzowych w Polsce | Starsze kolory bez wyróżnień zajmowały miejsca dla nowości | właściciel |
| 2026-12-18 | F7. Kolumna „Rozmiary koloru” rośnie kosztem nazwy produktu. Etykiety pozostają widoczne podczas przewijania | Podwójne rozmiary zlewały się z kolejnymi, a przewijanie chowało opisy | właściciel |
| 2026-12-18 | F7. Przełącznik „Pokaż oferty niespełniające warunków” domyślnie wyłączony | Łatwiejszy wybór z pozostałych ofert bez ukrywania płatnych zaznaczeń przez przełącznik | właściciel |
| 2026-12-18 | F7. W obu tabelach pod kolorem SKU wariantu z przyciskiem kopiowania. Odświeżanie zapisuje opcjonalne pole `sku` | Kopiowanie kodu bez zmiany zaznaczenia i dodatkowego pobierania ofert | właściciel |
| 2026-12-18 | F7. [Progi punktowe i warunki propozycji](features/F7-wyroznienia/spec.md#21-warunki-obowiązkowe-poza-oceną) przy zachowaniu 100 pkt i progu 45 | Uwzględnienie typowych zapasów i ruchu oraz ograniczenie kolejnych wyróżnień tego samego koloru | właściciel |
| 2026-12-18 | F7. Po płatnym włączeniu czekamy 90 s i sprawdzamy aktywację przed wyłączeniem odnowienia, a potem ponownie odczytujemy pakiet | W partii 14 ofert tylko 4 miały aktywny pakiet i opłatę. Przyczyna po stronie Allegro pozostaje niepotwierdzona | właściciel |
| 2026-12-18 | F3: the stage Tytuł first offers titles of similar offered models to copy, ranked by parameters without AI; AI titles stay as an extra button, with low reasoning | Copying a similar title is how titles are written; AI took 27 s and still needed edits | użytkownik |
