# F9 „Akcje w tle”: raport weryfikatora V1

Data: 2026-12-14. Gałąź `feature/F9-akcje-w-tle`, sprawdzany commit `9b9992b3`. Stack `kama-obuwie-f9-akcje-w-tle`, aplikacja pod `http://localhost:21130` (tryb dev Next.js w Dockerze). Kod aplikacji nie był zmieniany.

## 1. Metoda

- Dwie sesje panelu: administrator testów E2E (`e2e-f9-akcje-w-tle-admin`, wyświetlany jako „E2E”) i druga osoba z rolą VERIFIED („Druga Osoba”, `e2e-f9-akcje-w-tle-v1second`). Druga sesja w osobnej, incognito karcie podglądu T3. Obie utworzone skryptem pomocniczym w `test-results/v1/` (poza gitem).
- Akcje uruchamiane skryptem `npm run background-actions-demo` w kontenerze aplikacji (`--author`, `--items`, `--slow-ms`, `--groups`). Rodzaje elementów operacji testowej: ok, warning, transient, data, shared, uncertain, number, slow, aborted. Poprawki danych przez `tests/e2e/support/background-actions.ts fix <klucz>`.
- Makieta D serwowana lokalnie (`python3 -m http.server` z `docs/new-version`), porównanie przy 1280 i 1440 px, motyw jasny i ciemny. Stan „Wystawianie modelu” z makiety porównany z ActionBlock z grupami (`--groups`).
- Odczyty (polling) liczone Playwrightem (licznik żądań `/api/background-actions`); ukryta karta symulowana nadpisaniem `document.visibilityState` w `addInitScript`, bo karta podglądu T3 i headless Playwright zawsze są „visible”.
- Stany błędu, wczytywania i pustej listy wymuszone przez `page.route` w Playwright (odpowiedź 500, opóźnienie, pusta lista).
- Liczby komend Redis z linii `[redis-commands]` w logu kontenera aplikacji.
- Sprawdzenie 5 (błąd pobierania zamówień Allegro): bez zmiany `.env.dev`. Do `/etc/hosts` w kontenerze aplikacji dopisany wpis `127.0.0.1 api.allegro.pl.allegrosandbox.pl # V1-TEMP` (kopia w `/tmp/hosts.v1bak`), po teście usunięty, sprawdzone `grep -c V1-TEMP /etc/hosts` = 0 i poprawne rozwiązywanie nazwy. Synchronizacja ofert nie była uruchamiana, ofert Allegro nie dotykałem.
- Dozwolone ingerencje w stack: jeden restart kontenera `app` (15:23:03, w trakcie akcji) i jeszcze jeden później (15:38:31), stop/start `qstash` (15:35:59 → 15:36:46). E2E nie uruchamiane.

## 2. Wyniki K1–K18

| K | Wynik | Uwagi |
|---|---|---|
| K1 | zaliczone | Akcja kończy się po zamknięciu karty i po restarcie aplikacji; wynik widoczny po powrocie. |
| K2 | zaliczone | Powody widoczne bez rozwijania. Wyjątek: tekst ostrzeżenia, B1. |
| K3 | zaliczone | „Wykonało się” na tym samym elemencie z dwóch sesji: 1 wywołanie usługi. Potrójne „Ponów”: 3 żądania, 1 zadanie. „Druga już to ponawia”. Przegrany nie widzi odmowy, B2. |
| K4 | zaliczone | Próby 15:18:58, 15:19:58, 15:24:59 (1 min, 5 min), potem błąd przejściowy z 3 próbami. Błędy danych bez ponawiania. |
| K5 | zaliczone | Niepewny wynik → sprawdzenie → „Do sprawdzenia”. |
| K6 | zaliczone | Restart aplikacji: koniec po ok. 7,5 min. Stop/start QStash: 6 zgubionych wiadomości, akcja skończona po ok. 40 min (§3.3). |
| K7 | zaliczone | Ponowienie bierze poprawione dane (shared-4/5 udane). Zachowanie ustawień etykiety nie sprawdzone osobno. |
| K8 | zaliczone | „Ponów nieudane (1)” pomija błędy danych i elementy do sprawdzenia. |
| K9 | zaliczone | Tekst okna zatrzymania zgodny z makietą, „Uruchom pominięte (6)” działa. Drobny błąd tekstu, B5. |
| K10 | nie sprawdzone | Retencja 7 dni nieobserwowalna w czasie testu. |
| K11 | zaliczone | Stany, „Tylko moje”, Rodzaj, wyszukiwanie działają razem; „Pokazano tylko pasujące: 1 z 9”; „Nic nie pasuje do filtrów” + „Wyczyść filtry”. |
| K12 | zaliczone | Wskaźnik w tym samym miejscu (8,64) na 8 stronach panelu; sklep `/` bez wskaźnika i bez odczytów; licznik w menu = liczba nieudanych we wskaźniku; toasty tylko dla moich akcji. |
| K13 | zaliczone z błędem | Wpis „System” pojawia się, „Ponów” po naprawie go usuwa. Licznik powtórzeń zawyżony, B3; „0 prób”, B4. |
| K14 | zaliczone | Ukryta karta: 0 odczytów przez 2 min, natychmiastowy odczyt po powrocie (symulacja). |
| K15 | zaliczone | Poprawione 2 z 4 elementów wspólnego powodu → „Ponów poprawione (4)” → wiersz „2 elementy testowe … ponowione o 15:24, wynik ten sam” i „Ponów poprawione (2)”. |
| K16 | zaliczone | Odrzucenia z `aria-invalid` i `role=alert`: pusty, zły format, nieznany numer, numer innego elementu. Przyjęty: „Oznaczone jako wykonane: E2E, 15:17. Numer 100012”. |
| K17 | zaliczone | Zatrzymana akcja z 2 błędami danych trafia do „Nieudane” po „Ułóż listę”, z „Uruchom pominięte (9)” i „Oznacz jako załatwione”. |
| K18 | NIE zaliczone | Zmiana danych w tle zamyka otwarte okno i gubi wpisany tekst, B2. |

## 3. Wyniki sprawdzeń

### 3.1 Stany makiety D a aplikacja

Porównane stany przełącznika makiety: lista z akcjami trwającymi, nieudanymi, zakończonymi, pusta, pusta „Nieudane”, błąd odczytu, wczytywanie, podgląd wskaźnika, toasty, okna „Wykonało się”, „Nie wykonało się, ponów”, „Zatrzymaj”, wpis systemowy, „Wystawianie modelu” (w aplikacji: ActionBlock z grupami).

Zgodne:

- Pusta lista: „Nic nie działa w tle. Akcje z ostatnich 7 dni pojawią się tutaj.” Pusta „Nieudane”: „Brak nieudanych akcji” + „Wyczyść filtry”.
- Błąd odczytu: „Nie udało się odczytać stanu akcji. Same akcje działają dalej.” + działające „Spróbuj ponownie”. Wskaźnik: „Akcje w tle, nie udało się odczytać stanu”. Przy załadowanych danych błąd jako pasek nad listą.
- Wczytywanie: „Wczytywanie akcji”.
- Okna: struktura i teksty jak w makiecie. „Wykonało się”: fokus w polu. „Nie wykonało się, ponów”: fokus na „Anuluj”, tekst „Zapiszemy, kto ponowił.”. „Zatrzymaj”: fokus na „Nie zatrzymuj”.
- Wskaźnik: nazwy dostępne jak w makiecie („Akcje w tle, nieudane: N, trwające: M”), fokus wraca na wskaźnik po zamknięciu podglądu.
- ActionBlock z grupami: kolory w podtytule („Kolor N, …”), w wierszu wspólnego powodu linie „Kolor 1: …” w kolejności grup, jak w makiecie.
- Motyw ciemny i szerokości 1280/1440: bez rozjazdów układu poza toastem (B6).

Odstępstwa od makiety D:

1. Toast zakończenia ma ok. 356 px szerokości, kolumna tekstu ok. 101 px, tytuł łamie się na 3 linie; w makiecie 464 px i jedna linia (B6).
2. Wpis systemowy pokazuje „0 prób”, makieta „3 próby” (B4).
3. Element „udany z ostrzeżeniem” nie pokazuje tekstu ostrzeżenia, tylko etykietę i przycisk (B1).
4. Wczytywanie i błąd pierwszego odczytu ukrywają filtry; makieta pokazuje je bez liczników.
5. Tytuł strony wizualnie „Akcje W Tle” (istniejący styl `capitalize` nagłówków panelu, tak samo „Nowe Zamówienia”); nazwa dostępna poprawna. Nie jest to błąd F9.
6. Brak miniatur, bo operacja testowa ich nie podaje; nie do oceny na danych testowych.

### 3.2 Wskaźnik, podgląd, menu, toasty

- Wskaźnik na: produktach, ofertach, synchronizacji ofert, raportach, zwrotach, tworzeniu produktów, zamówieniach i karcie „Akcje w tle”. Zawsze w tym samym miejscu.
- Podgląd: najwyżej 6 pozycji, najpierw nieudane, potem najnowsze. Kolejność zamrożona przy otwartym podglądzie (nowa nieudana akcja została na 4. miejscu, po ponownym otwarciu na 1.).
- Link w menu z liczbą nieudanych, równą liczbie we wskaźniku.
- Toasty: tylko moje akcje (akcja Drugiej Osoby nie dała toastu u administratora). Sukces: „gotowe, 3 elementy testowe” + „Pobierz 3 wyniki”; pod kursorem utrzymany 16,6 s, znika 5,2 s po zjechaniu kursora. Porażka zostaje, z „Zobacz nieudane”. Na karcie „Akcje w tle” brak toastu.
- Niejednoznaczne: przy kilku toastach sukcesu jeden pod kursorem i tak zniknął (prawdopodobnie przesunięcie stosu sonner). Nie liczę jako błąd bez powtórzenia.

### 3.3 Odporność (K1, dwie osoby, restart, QStash)

- K1: karta zamknięta w trakcie akcji, po powrocie akcja zakończona z wynikiem.
- Dwie osoby: K3 i K16 jak w tabeli. Rozjazd przy jednoczesnej decyzji opisany w B2.
- Restart kontenera `app` o 15:23:03 przy 5 elementach w toku. Elementy wisiały jako „w toku / próba 1” do ok. 15:30 (wygaśnięcie blokady 5 min + ponowne doręczenie przez QStash), druga próba udana 15:30:47. Akcja zakończona jako udana po ok. 7,5 min. Żadna akcja nie została w „trwa”.
- Stop QStash: akcja „QStash stop” (11 elementów: 8 wolnych po 20 s, 2 ok, 1 przejściowy) start ok. 15:35:53, `qstash` zatrzymany 15:35:59, uruchomiony 15:36:46. 5 elementów w toku zakończyło się, 6 oczekujących straciło wiadomości (QStash dev trzyma je w pamięci). Do 15:49:41 stan bez zmian: 5 udanych, 6 oczekujących. Odzysk o 16:15:00: sprawdzenie (watchdog) rozesłało ponownie 6 elementów, 5 udanych, element przejściowy zakończył się 16:16:01 błędem przejściowym po 3 próbach; akcja „nieudana”, koniec 16:16:01. Od zatrzymania QStash do końca ok. 40 min: łańcuch sprawdzeń zginął razem z wiadomościami, więc zadziałała siatka bezpieczeństwa przy odczycie (postęp starszy niż 20 min) plus 15 min opóźnienia sprawdzenia. Spełnia „żadna akcja nie zostaje w »trwa«”, ale użytkownik przez ok. 40 min widzi 6 elementów „czeka” bez ruchu. Uwaga: ostatnia próba elementu przejściowego przyszła 1 min po poprzedniej (log 16:15:00 → 16:16:01), a nie po 5 min jak w K4; możliwe, że próba sprzed zatrzymania liczy się, a odstęp brany jest z niewłaściwej pozycji `RETRY_DELAYS`. Nie badałem dalej.

### 3.4 Akcja na 100 elementów

- Skład: 95 ok, 5 błędów danych.
- Czas od startu do końca: 2,75 s (startedAt 1797258318656, finishedAt 1797258321403).
- Redis: 100 wiadomości workera, każda 2 komendy (`eval`), razem 200. Logowane są tylko trasy zadań QStash, odczyty panelu nie.
- Lista: rozwinięcie 100 nieudanych wierszy 209 ms (dev). Brak długich zadań (>50 ms) podczas przewijania i odczytów. Pozycja przewijania stabilna przez 12 s odczytów. Pomiar klatek rAF bez znaczenia, bo karta podglądu jest dławiona.

### 3.5 Odczyty (spec §5.4)

| Sytuacja | Oczekiwane | Zmierzone |
|---|---|---|
| Karta „Akcje w tle” otwarta, coś trwa | co 5 s | co 5–6 s, z `?items=1` |
| Inna strona panelu, trwa moja akcja | co 15 s | co 15 s (14:14:43, :58, 15:14, :29, :44, :59) |
| Nic mojego nie trwa | co 60 s | co 60 s (76→136 s, 246→307 s, …) |
| Nawigacja w panelu | odczyt od razu | odczyt od razu |
| Karta ukryta | 0 | 0 przez 2 min, odczyt od razu po powrocie (123,7 s) |
| Bez ruchu 10 min | stop | odczyty w 1,1 s (podwójny, dev), 16,0 s, potem co 60 s do 559 s; od 559 s do końca pomiaru (750 s) zero |
| Sklep | 0 | 0 |

W trybie dev pierwszy odczyt jest podwójny (StrictMode), jeden przerwany. W produkcji tego nie będzie.

### 3.6 Wymuszony błąd pobierania zamówień Allegro (K13)

- Po zablokowaniu hosta API sandboxa pojawił się wpis „System” z powodem „… brak odpowiedzi Allegro. 0 prób” (B4) i licznikiem powtórzeń.
- Jedno wywołanie z `Upstash-Retries: 2` dało liczniki 1 → 2 → 3 („3. raz z rzędu”) w jednym przebiegu (B3).
- Po przywróceniu `/etc/hosts` „Ponów” w panelu → udany przebieg → wpis znika od razu, lista przeskakuje.

### 3.7 Inne

- „Załatwione”: „Załatwiona ręcznie”, „załatwione: E2E, dziś, 15:30”; po rozwinięciu elementy dalej można ponowić.
- „Ułóż listę” pojawia się przy nowych akcjach, liczniki aktualizują się od razu.
- Wiersz wspólnego powodu: udane elementy znikają z grupy, liczba maleje. Zgodne ze spec, odnotowuję jako zachowanie.
- „Ponowi się samo” przy niepewnych elementach czekających na sprawdzenie: zaakceptowane przez koordynatora (sprawdzenie w następnej próbie).
- Akcja bez oczekujących elementów nie pokazuje „Zatrzymaj”: poprawnie.
- Podwójne/potrójne kliknięcie „Ponów” wysyła kilka żądań; serwer je deduplikuje. Kosmetyka, ale przycisk mógłby blokować się po pierwszym kliknięciu.
- Istniejące wcześniej, poza F9: baner zgód cookies sklepu w panelu w incognito; ostrzeżenie dev „Encountered a script tag…”.

## 4. Błędy

### B2 (średni, K18): zmiana w tle zamyka otwarte okno decyzji

Kroki:
1. Akcja z elementem `uncertain` (np. `--items uncertain:1`).
2. Administrator: „Wykonało się” na elemencie, wpisuje „1000”, nie zatwierdza.
3. Druga osoba: „Nie wykonało się, ponów” na tym samym elemencie.
4. Przy następnym odczycie u administratora okno znika, wpisany tekst przepada, fokus na `BODY`, brak komunikatu.

To samo przy wyścigu „Wykonało się” na elemencie `number`: przegrany nie widzi odmowy („X już załatwia ten element”), okno po prostu się zamyka. Spec §3 i K18 wymagają, żeby zmiana w tle nie zabierała pracy ani fokusu.

Gdzie: `src/modules/background-actions/components/list/CaseRows.tsx` i okna (`dialogs.tsx`). Okno jest dzieckiem wiersza zależnego od stanu elementu; zmiana stanu odmontowuje wiersz razem z oknem. Okno powinno żyć poza wierszem (stan otwartego okna trzymany po kluczu elementu) i po zmianie stanu pokazać komunikat zamiast zniknąć.

### B1 (średni): brak tekstu ostrzeżenia przy elemencie „udany z ostrzeżeniem”

Kroki: akcja z `--items warning:1`, otworzyć kartę „Akcje w tle”. Wiersz ma etykietę „Udane, ale zostało coś do zrobienia” i przycisk, bez treści ostrzeżenia („Wykonano, ale zostało coś do załatwienia”), choć API zwraca `warning.text`. Spec §3.4 wymaga pokazania skutku do załatwienia.

Gdzie: `src/modules/background-actions/components/list/CaseRows.tsx`, `reasonText()`: dla stanu ostrzeżenia zwraca `item.reason ?? ""`, `item.warning.text` nie jest używany.

### B3 (niski–średni): licznik powtórzeń zadania automatycznego liczy ponowienia QStash

Kroki: zablokować host API Allegro w kontenerze, wywołać pobieranie zamówień raz (jedna wiadomość, `retries: 2`). Wpis „System” pokazuje „3. raz z rzędu” po jednym przebiegu. Nocna awaria pokaże 3 zamiast 1; „Ponów” z panelu (`system-tasks.ts`, też `retries: 2`) tak samo.

Gdzie: `src/app/api/sync/allegro-orders/route.ts:14`, `const runId = randomUUID()` przy każdym wywołaniu. Identyfikator przebiegu powinien pochodzić z wiadomości (np. `Upstash-Message-Id`), żeby ponowienia jednej wiadomości liczyły się raz.

### B4 (niski): „0 prób” w powodzie wpisu systemowego

Kroki: jak B3. Powód kończy się „brak odpowiedzi Allegro. 0 prób”. Makieta: „3 próby”. Liczba prób nie jest przekazywana do wpisu (prawdopodobnie ta sama przyczyna co B3: każde wywołanie to nowy przebieg z zerem prób). Gdzie: zapis wpisu systemowego w `src/modules/background-actions/server/system-tasks.ts` i trasa zamówień.

### B5 (niski): „ponowione …, wynik ten sam” przy elemencie uruchomionym pierwszy raz

Kroki: akcja z kilkoma elementami `data` i `slow`, zatrzymać ją, po końcu „Uruchom pominięte”. Element, który wcześniej nie ruszył i skończył się błędem danych, ma „Do poprawy, ponowione o 15:28, wynik ten sam”. Nie był ponawiany, uruchomił się pierwszy raz. Gdzie: `reasonText()` w `CaseRows.tsx` i ustawianie `retriedAt` przy uruchomieniu pominiętych (`src/modules/background-actions/server/service.ts`).

### B6 (niski, wizualny): wąski toast zakończenia

Kroki: zakończyć własną akcję na innej stronie panelu przy 1280 lub 1440 px. Toast ok. 356 px, tekst ok. 101 px, tytuł w 3 liniach. Makieta: 464 px, jedna linia. Gdzie: `src/modules/background-actions/components/indicator/CompletionToast.tsx` (szerokość toastu / kolumny tekstu względem przycisków).

### B7 (niski, do potwierdzenia): skrócony odstęp ostatniej próby po odzysku

Kroki: akcja `--items slow:8,ok:2,transient:1 --slow-ms 20000`, zatrzymać `qstash` po kilku sekundach, uruchomić po ok. 1 min, czekać na sprawdzenie (ok. 40 min). Element przejściowy dostał próbę o 16:15:00 i ostatnią o 16:16:01 (odstęp 1 min zamiast 5 min). Gdzie: `src/server/background-actions/watchdog.ts` (ponowne wysłanie zaległych) i wybór opóźnienia z `RETRY_DELAYS` w `run-item.ts`. Jedna obserwacja, bez analizy przyczyny.

## 5. Nie sprawdzone

- K10: retencja 7 dni.
- Dokładne zakończenie akcji po godzinie bez postępu (STALL 60 min) nie było obserwowane.
- K7: zachowanie etykiety ustawień operacji po ponowieniu.
- Zamknięcie przeglądarki na dłużej niż blokada przy prawdziwej operacji (tylko operacja testowa).

## 6. Stan po testach

- `/etc/hosts` w kontenerze aplikacji przywrócony, `.env.dev` nietknięty, stack i `qstash` działają.
- W bazie testowej i Redis stacku zostały akcje demonstracyjne (część oznaczona jako załatwione), poprawione dane `shared-4-d736`, `shared-5-d736` i dokument użytkownika „Druga Osoba”.

## 7. Sprawdzenie poprawek (commit 430cf6e1)

Data: 2026-12-14, ok. 16:30–16:50. Ten sam stack i baza `e2e-f9-akcje-w-tle` (wcześniej wyczyszczone przez E2E). Sesja administratora z seeda E2E, druga sesja VERIFIED („Druga”, `e2e-f9-akcje-w-tle-v1second`) utworzona ponownie skryptem w `test-results/v1/`. Przeglądarka: Playwright headless, 1280 px (toast także 1440 px), motyw jasny i ciemny. Kod aplikacji nie zmieniany.

| Błąd | Wynik | Co sprawdzone |
|---|---|---|
| B2 / K18 | poprawione | Scenariusz A (jasny): administrator wpisuje „1000” w „Wykonało się” na `uncertain 1`, Druga klika „Nie wykonało się, ponów”. Okno zostaje, tekst „1000” i fokus w polu zostają, po następnym odczycie (55 s, bo nic nie trwało i odczyt był co 60 s) alert „Druga już to ponawia.”, „Zapisz” zablokowane, „Anuluj” zmienia się w „Zamknij”, Enter nic nie wysyła. Scenariusz B (ciemny): obie osoby wpisują 100002 na `number 2`, Druga zapisuje pierwsza, administrator od razu klika „Zapisz” → odmowa serwera w oknie pod polem: „Ten element nie czeka już na sprawdzenie. Odśwież listę.”; po odczycie (5 s) dodatkowo „To już załatwione: Druga, 16:45.”, „Zapisz” zablokowane, wpisany numer został. |
| B1 | poprawione | Element `warning 3` pokazuje „Wykonano, ale zostało coś do załatwienia” pod etykietą, z przyciskiem „Załatw”. |
| B3 | poprawione | Host API sandboxa zablokowany w `/etc/hosts` kontenera. Jedna wiadomość QStash z `Upstash-Retries: 2`: 3 doręczenia (16:33:00, 16:33:12, 16:35:25), licznik powtórzeń 1. Druga wiadomość: 3 doręczenia, „2. raz z rzędu”. |
| B4 | poprawione | Powód: „Błąd podczas pobierania zdarzeń z Allegro: brak odpowiedzi Allegro. 3 próby”. Po przywróceniu `/etc/hosts` „Ponów” (podwójne kliknięcie, 1 żądanie) → wpis znika po ok. 15 s. |
| B5 | poprawione | Akcja `slow:6,data:4`, zatrzymana od razu, „Uruchom pominięte (5)”: elementy `data` uruchomione pierwszy raz mają tylko „Do poprawy” i powód, bez „ponowione …, wynik ten sam”. |
| B6 | poprawione | Toast zakończenia 464 px przy 1280 (jasny) i 1440 (ciemny), tytuł i „gotowe, 2 elementy testowe” w jednej linii każdy, obok „Pobierz 2 wyniki”. |
| Drugie kliknięcie | poprawione | Podwójne kliknięcie „Zatrzymaj” w oknie, „Uruchom pominięte”, „Ponów” elementu i „Ponów” wpisu systemowego: po 1 żądaniu akcji serwera. |

Regresja (szybko, jasny i ciemny): sekcje „Nieudane”, „Trwające”, „Zakończone, ostatnie 7 dni” jak wcześniej; filtr „Nieudane” z „Wyczyść filtry”; wyszukiwanie zawęża listę, brak trafień daje „Nic nie pasuje do filtrów”; podgląd wskaźnika: najpierw nieudane, potem najnowsze, 6 pozycji, „Wszystkie akcje w tle”, Escape oddaje fokus wskaźnikowi; zwykłe ponowienie poprawionego `data 7` → „Udane … Ponowione o 16:47”, licznik nieudanych zmniejszony.

Zaktualizowane werdykty:

- K18: zaliczone. Zmiana w tle nie zamyka okna, nie zabiera tekstu ani fokusu; okno mówi, kto to zrobił, i blokuje zapis.
- K13: zaliczone. Licznik powtórzeń rośnie raz na przebieg (wiadomość QStash), powód podaje liczbę prób, „Ponów” po naprawie usuwa wpis.

Nowe drobne uwagi (bez wpływu na K):

- N1 (kosmetyka): w scenariuszu B pod polem zostaje odmowa serwera „… Odśwież listę.”, a pod nią alert „To już załatwione …”. Dwa komunikaty o tym samym, a rada „Odśwież listę” jest zbędna, bo lista odświeża się sama. Wystarczyłby alert.
- N2 (dostępność, drobne): po odmowie serwera fokus trafia na kontener okna, nie wraca do pola z `aria-invalid`. Mieści się w oknie, więc nie łamie K18.

B7 nie był sprawdzany ponownie (poza zakresem). `/etc/hosts` w kontenerze przywrócony (`grep -c V1-TEMP` = 0, nazwa rozwiązuje się na adresy sandboxa). Stack działa, nic nie restartowane. W bazie zostały akcje „B2 test”, „B5 …”, „Toast …” i poprawione dane `data-7-2004`.
