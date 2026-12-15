# F6. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-15: spec i makieta A po testach na sandboxie, kodu brak. F9 jest w `main`, F7 i K1 (publikacja F1) w trakcie. Ścieżki sprawdzono w `main` z 2026-12-15. Jeśli F7 albo K1 coś przeniosły, obowiązuje nowe miejsce.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie: [spec.md](spec.md),
2. wygląd i teksty: [makieta A](mockup/zestawy-a.html). Pas akcji wygląda i działa jak `ActionBlock` w kodzie, makieta tylko go naśladuje,
3. zachowanie Allegro: [api-notes.md](api-notes.md). Dokumentacja API nie opisuje reguł 1–5, a to na nich stoi publikacja,
4. struktura kodu: `docs/architecture.md` i `docs/testing.md`, potem kod w `main`,
5. podział pracy: ten plik.

## 1. Warunki startu

Niespełniony warunek 1–3 = stop i informacja dla orkiestratora.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | F9 i F7 są w lokalnym `main`. Z F7 bierzemy ścisłe pobieranie aktywnych ofert, łączenie ich z modelami i wzór strony z pasem akcji | jest `src/modules/promotions`, a `git branch --merged main` pokazuje `feature/F7-wyroznienia` |
| 2 | `allegroRequest` (`src/integrations/allegro/client.ts`) przyjmuje `signal`. 2026-12-15 jeszcze nie przyjmował, a F9 tego wymaga: żądanie, które trwa po przerwaniu, może usunąć zestaw już po następnej próbie | przeczytać plik. Gdy K1 tego nie dodał, robi to A1 |
| 3 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 4 | Na gałęziach innych wątków nikt nie zmienia plików wspólnych z §5 | `git worktree list`, świeże gałęzie |

**Od użytkownika, przed V1:** token sandboxa AL1 na dev-stacku (`scripts/dev-stack.sh allegro-token`, ważny kilka godzin) i adres listy zestawów w panelu Allegro, do przycisku „Otwórz w Allegro”. Bez adresu przycisk otwiera stronę oferty.

Nowych kluczy, zależności i zmiennych nie ma.

## 2. Pytania na start

Brak. Decyzje są w spec §10. Nowe pytania tylko w przypadkach z §9.

## 3. Warianty zrównoleglenia

| | A. Jeden agent po kolei | B. Trzech agentów (rekomendowany) | C. Pięciu agentów |
|---|---|---|---|
| Podział | – | sprawdzanie z regułami, publikacja, ekrany | osobno reguły, sprawdzanie, publikacja, lista, sezony |
| Konflikty | brak | małe: każdy plik ma jednego właściciela | średnie: reguły i sprawdzanie zmieniają te same typy, a sezony to jedna tabela |
| Czas | najdłuższy | krótszy: trzy części idą naraz | jak B, bo ciężkie testy i tak idą po kolei |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** publikacja nieodwracalnie usuwa zestawy na Allegro, więc warto oddać ją osobnemu agentowi z mocniejszym modelem i osobnym review. Reszta to zwykły kod na ustalonym kontrakcie.

## 4. Przebieg

```
Fala 0   A1 podstawy               1 agent, potem review kontraktu (R1)
Fala 1   S1 sprawdzanie i reguły ┐
         S2 publikacja           ├  3 agentów równolegle
         U1 ekrany               ┘
Fala 2   scalenie                  koordynator
         R1 serwer, R2 ekran       2 recenzentów równolegle
         poprawki                  autor każdej części
         V1 sprawdzenie            1 agent
Fala 3   odbiór                    użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, R1, R2, V1 | Opus 5.5 | zasada z [wdrozenie.md](../../wdrozenie.md) §2 |
| A1 | Opus 5.5 | wyjątek z §2: kontrakty fali 0 |
| S2 | Opus 5.5 | wyjątek z §2: błąd usuwa na Allegro zestaw, którego nie da się przywrócić |
| S1, U1 | Sonnet 5.5 | |

**Gałęzie.** Główna `feature/F6-zestawy-obuwia` od aktualnego `main`, agenci `feature/F6-<część>`, każdy w osobnym worktree. Fala 1 powstaje z gałęzi głównej **po scaleniu A1**. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<przydzielony przez orkiestratora>`, w nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Agenci uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki int. Pełne `npm run check` i E2E tylko koordynator.
- Jeden dev-stack z własną bazą (`scripts/dev-stack.sh up --own-db`) na gałęzi głównej, od fali 2. Najwyżej dwa stacki na komputerze: przed `up` zapytaj orkiestratora.
- E2E czyści bazę `e2e-*` i Redis stacka. Uruchamiaj przed przygotowaniem danych do V1 i odbioru.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi.

Skrót `modul/` to `src/modules/bundles/`. Moduł importuje `catalog` i `offers` (tylko `server/service` i `server/queries`) oraz silnik F9. Nikt go nie importuje poza `src/app` i rejestrem operacji F9.

### Fala 0: A1, podstawy

1. `src/integrations/allegro/flexible-bundles.ts`: lista (wszystkie strony, filtr `offer.id`), szczegóły, utworzenie, ponowny zapis, usunięcie. Odpowiedzi przez Zod, `signal` w każdym wywołaniu. Odmowa 422 wraca jako typ z kodem i treścią Allegro, 404 przy usuwaniu to sukces. Nie zna pojęć „model” ani „propozycja”.
2. `signal` w `allegroRequest`, jeśli go nie ma (§1 pkt 2).
3. **Oferty z F7:** ścisłe pobieranie aktywnych ofert (`fetchActiveOffers`) rozszerzone o `category.id` i łączenie ofert z modelem, kolorem i rozmiarem. Łączenie leży w module `promotions`, a `bundles` nie może go importować. Przenieś wspólną część do `src/modules/offers/server/` z eksportem przez `service`, bez zmiany zachowania F7. Testy F7 muszą przejść bez zmian. Gdy przeniesienie zmieniałoby logikę F7, zatrzymaj się i zapytaj koordynatora.
4. `modul/schemas.ts` (kontrakty z §6), `modul/fixtures.ts` z danymi makiety dla wszystkich stanów, używane tylko w testach i przez U1 do czasu scalenia.
5. `modul/server/store.ts`: jedyne miejsce, które dotyka kluczy `bundles:*` (spec §5). Podmiana trzech kluczy naraz, zapis propozycji tylko przy zgodnej wersji i id sprawdzenia (jeden skrypt Lua), usunięcie opublikowanej.
6. Otypowane funkcje z błędem „not implemented” w `modul/server/{service,queries,check,publish}.ts`, akcje w `modul/actions.ts` przez `createAction`.
7. `seasons` w `CategorySchema` i `saveCategorySeasons` w `src/modules/catalog/server/service.ts`: jeden zapis wsadowy, tylko kategorie obuwia. Sprawdź, że zwykła edycja kategorii nie kasuje `seasons`.
8. Dwie operacje w rejestrze F9, puste strony z `requirePageUser()`, „Zestawy” w `AppSidebar.tsx`, nowy moduł w `biome.json`, `docs/architecture.md` i, jeśli trzeba, `tests/int/auth-matrix/policy.ts`.

Koniec: `npm run check` przechodzi, R1 sprawdził kontrakt, scalone. Późniejszą zmianę kontraktu robi koordynator i informuje wszystkich.

### Fala 1

| Agent | Zakres | Pliki |
|---|---|---|
| **S1. Sprawdzanie i reguły** | klasyfikacja, dobór, podział powyżej 30 ofert, niedziałające zestawy, operacja `bundle-check`, odczyty dla stron, zapis poprawek | `modul/rules/*`, `modul/server/{check,queries}.ts`, część `modul/server/service.ts` dotycząca sprawdzania i poprawek, testy |
| **S2. Publikacja** | operacja `bundle-publish` według spec §3.4, zlecenie akcji | `modul/server/publish.ts`, `modul/server/start-publish.ts`, testy |
| **U1. Ekrany** | lista, szczegóły, trzy okna, pasek niedziałających, pas akcji, tabela sezonów | `modul/components/*`, `modul/hooks/*`, obie strony |

`modul/server/service.ts` eksportuje funkcje S1 i S2. Właścicielem pliku jest S1, a S2 ma swój kod w osobnych plikach.

**S1, zasady:**
1. Reguły to czyste funkcje: dane wejściowe → propozycje. Bez Allegro, Redis i zegara (data w argumencie). Remis rozstrzyga stały klucz, żeby wynik dla tych samych danych był ten sam.
2. Szczegóły zestawów pobieraj po 10 naraz. 429 to `RetryableError`. Zestaw usunięty między listą a szczegółami (404) pomiń. Każdy inny brak kończy sprawdzanie błędem.
3. Najpierw wszystkie dane, potem dobór, na końcu jedna podmiana kluczy. Nieudane sprawdzenie nie rusza poprzednich propozycji w Redis, ale strona pokazuje błąd.
4. Całość musi się zmieścić w 4 min. Zapisz w logu liczbę zestawów i czas, bo skali produkcji nie znamy. Gdy pomiar na sandboxie wskazuje, że 2000 zestawów się nie zmieści, zgłoś to.
5. Oferta w dwóch naszych zestawach liczy się według tego, który się w niej wyświetla.

**S2, zasady:**
1. Kolejność i odmowy dosłownie ze spec §3.4. Żadnego `DELETE` przed przejściem wszystkich sprawdzeń z pkt 2.
2. Usuwaj tylko identyfikatory z propozycji, o których świeży odczyt mówi `createdBy: ALLEGRO`.
3. Propozycja jest czytana z Redis przy każdej próbie. Inne id sprawdzenia albo brak propozycji: `DataError` z linkiem do listy.
4. `NoEntryPointsException` po usunięciu: co 1 s, najwyżej 30 s, z przerwaniem przez `signal`. Potem `RetryableError`.
5. 5xx i brak odpowiedzi przy `POST` i `DELETE` to zwykły wyjątek: F9 zacznie następną próbę od `verify`. Nie rzucaj wtedy `RetryableError`, bo on znaczy „na pewno się nie wykonało”.
6. `verify`: zestawy z filtrem `offer.id` pierwszej oferty nowego modelu, potem szczegóły. Wykonane, gdy zestaw `USER` ma w slocie wejściowym dokładnie te oferty. Wyprzedane rozmiary pominięte przy publikacji nie mogą tego zepsuć: porównuj z ofertami, które wtedy wysłano (zapisz je w propozycji przed `POST`).
7. Każda porażka po usunięciu kończy się zdaniem, że model nie ma teraz żadnego zestawu. Następna próba rozpoznaje to po tym, że potwierdzonych zestawów już nie ma.
8. Sukces i `verify` „wykonane” usuwają zestaw z propozycji. Model dzielony zostaje z częścią, której jeszcze nie ma.
9. `OfferDetailsFetchException` brzmi jak błąd przejściowy („Spróbuj ponownie”), ale jest błędem danych. Treść dla użytkownika pisz samodzielnie: świeży odczyt mówi, która oferta jest nieaktywna.
10. Klucz elementu: klucz modelu i numer zestawu. `parallelism`: 3.

**U1, zasady:**
- Teksty i układ z makiety A dosłownie. Kod makiety nie jest wzorem.
- Pas akcji to gotowy `ActionBlock`. Wzór podłączenia, z pamiętaniem akcji zakończonej przy otwartej stronie: `HighlightStatus.tsx` w F7. Gdy da się z niego wydzielić wspólny komponent bez zmiany F7, zaproponuj to koordynatorowi, nie kopiuj w ciemno.
- „Popraw propozycję” prowadzi do `/admin-panel/offers/bundles?model=<klucz>`: właściwa zakładka, wiersz rozwinięty i przewinięty. Działa też z „Akcji w tle”.
- Zaznaczenie żyje w przeglądarce, a propozycje przychodzą w propsach ze strony. Po każdej akcji odświeżenie widoku, bez własnego odpytywania.
- Pełna obsługa z klawiatury, komunikaty dla czytnika jak w F9.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, sekcje Allegro w `docs/NOTES.md`, `spec.md`, `api-notes.md`, ten plik, a U1 także makietę), swoje kryteria z §6, polecenia z §4, zakazy z §9, obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy A1 może doprecyzować, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `Season` | `"wiosna" \| "lato" \| "jesień" \| "zima"` |
| `BundleModel` | klucz modelu, nazwa, kategoria (id, nazwa, główna), zdjęcie, kolory, oferty (id, rozmiar, kolor, stan), data wystawienia |
| `Candidate` | `BundleModel` i liczba zestawów, w których model jest |
| `Proposal` | klucz, wersja, czy poprawiana, zakładka (nowe, starsze, wymagają uwagi), nowy model, sloty (kategoria, 1–2 klucze modeli), automatyczne do usunięcia (id, z czym, inne modele), rozmiary z naszym zestawem, części (kolory, oferty wysłane, czy opublikowana) |
| `CheckSummary` | id, sezon, kto i kiedy, kategorie bez sezonu, liczba modeli bez kategorii, niedziałające zestawy (model, wyprzedane kategorie, id zestawu) |
| `startCheck(actor, { id, season })` | akcja F9 `bundle-check` z jednym elementem o stałym kluczu. Odmowa, gdy trwa inne sprawdzenie albo publikacja |
| `updateProposal(actor, { checkId, key, version, slots })` | serwer sprawdza, że modele są wśród kandydatów, a sloty spełniają spec §3.3. Odmowa w trakcie publikacji tego modelu. Zwraca nową propozycję |
| `startPublish(actor, { id, checkId, proposals: [{ key, version }] })` | akcja F9 `bundle-publish`, jeden element na nieopublikowaną część |
| `saveCategorySeasons(actor, seasonsById)` | w `catalog` |
| Operacja `bundle-check` | `label` „Propozycje zestawów”, `itemNoun` sprawdzenie, sprawdzenia, sprawdzeń |
| Operacja `bundle-publish` | `label` „Zestawy obuwia”, `itemNoun` zestaw, zestawy, zestawów; `resolveWarning` ponownie zapisuje utworzony zestaw; bez `repeatRisk` |

**Kryteria ze spec §8 i kto za nie odpowiada.** Testów jest mało (`docs/testing.md`): przypadki jednej reguły w jednej tabeli.

| Agent | Co testuje |
|---|---|
| A1 | int: zapis propozycji z niezgodną wersją i z dwóch kont naraz; edycja kategorii zachowuje sezony |
| S1 | unit: klasyfikacja (§3.1), dobór i podział (§3.3), niedziałające zestawy. Int: niepełna lista kończy się błędem i nie zastępuje propozycji |
| S2 | int z atrapą Allegro: każda odmowa z §3.4 pkt 2 bez ani jednego `DELETE`; udana zamiana z kilkoma odmowami po usunięciu; porażka po usunięciu i treść powodu; brak odpowiedzi na `POST`, a zestaw jednak powstał; ostrzeżenie o rozmiarach; „Ponów” po poprawce i po nowym sprawdzeniu |
| U1 | jeden E2E: poprawka propozycji, publikacja z jednym nieudanym, „Popraw propozycję” |

Atrapa Allegro (`tests/drivers/integrations/allegro.ts`) musi odtwarzać reguły 1–5 z `api-notes.md`, zwłaszcza opóźnienie po usunięciu. Atrapa, która zwalnia ofertę od razu, przepuści najważniejszy błąd.

## 7. Scalenie, review, odbiór

**Scalanie** po kolei: S1, S2, U1. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check` i E2E. Nie może zostać żadne „not implemented”, a `fixtures.ts` nie może być importowane poza testami.

| | Zakres |
|---|---|
| R1 (serwer) | każda droga do `DELETE`: co musi być prawdą i czy da się ją przejść bez potwierdzenia; worker przerwany po każdym kroku §3.4; usunięcie zestawu `USER`; dwie publikacje tego samego modelu z dwóch kont; nowe sprawdzenie między publikacją a ponowieniem; niepełna lista uznana za pełną; `signal` w każdym wywołaniu; brak zmian zachowania F7 po przeniesieniu kodu |
| R2 (ekran) | zgodność z makietą A, klawiatura i fokus, zmiana danych w tle, treść potwierdzenia równa temu, co serwer zrobi |

**V1, sprawdzenie w aplikacji** na dev-stacku z własną bazą, przy 1280 i 1440 px, w obu motywach:
- każdy stan z przełącznika makiety,
- **prawdziwa publikacja na sandboxie:** nowy model bez zestawu, zestaw z 3 kategorii, sprawdzenie `entryPoint` przez API, ponowna publikacja tego samego (odmowa), zestaw z wyprzedaną kategorią na pasku. Najpierw wznów 6 zakończonych ofert z projektu (7782722370, …371, …382, …383, …384, …515: kategorie 257084, 19912, 5547), w razie potrzeby dodaj nowe `[TEST F6]`, razem najwyżej 12. Przepis na ofertę, która się aktywuje: koniec `api-notes.md`. W bazie stacka potrzebne są modele połączone z tymi ofertami,
- zamknięcie karty w trakcie i powrót, dwie osoby naraz, restart kontenera w trakcie publikacji,
- po testach usunięte zestawy i zakończone oferty. Cudzych ofert nie zmieniaj.

**Czego V1 nie sprawdzi:** zastąpienia zestawu automatycznego. Na sandboxie ich nie ma, a zestawów `USER` aplikacja celowo nie usuwa. Pokrywają to testy z atrapą i pierwsza publikacja z §8. Napisz to w odbiorze wprost.

**Odbiór.** Koordynator przekazuje w jednej wiadomości: adres dev-stacka, listę do przeklikania, tabelę kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), odstępstwa, drobne decyzje, ryzyka i kroki z §8. Konto użytkownika we własnej bazie wymaga pierwszego logowania i `role: "VERIFIED"`, a token Allegro trzeba odnowić.

Scalenie do lokalnego `main` robi orkiestrator po akceptacji. **Wdrożenie na produkcję nie należy do tego zadania.**

## 8. Uruchomienie (robi użytkownik, osobna decyzja)

Pierwsze użycie jest jednocześnie pierwszym sprawdzeniem rzeczy, których sandbox nie pokazuje. Nie publikuj od razu wszystkich propozycji.

1. **Sezony.** Uzupełnij tabelę „Sezony kategorii”. Bez niej nie ma propozycji.
2. **Samo sprawdzanie.** „Przygotuj propozycje” niczego nie zmienia na Allegro. Porównaj z panelem Allegro 3 modele: bez zestawu, z Waszym i z automatycznym. Zanotuj czas.
3. **Jeden model bez żadnego zestawu.** Opublikuj i obejrzyj ofertę w dwóch rozmiarach, na komputerze i w aplikacji Allegro. To potwierdza, że zestaw naprawdę widać.
4. **Jeden model z zestawem automatycznym**, najlepiej mało ważny i taki, którego zestaw nie wyświetla się w innych modelach. Możliwe wyniki:

| Wynik | Co to znaczy | Co dalej |
|---|---|---|
| „Udane” | usuwanie automatycznych działa | krok 5 |
| „Nic nie zmieniliśmy”, Allegro odmówiło usunięcia | API nie pozwala usuwać automatycznych, model ma nadal stary zestaw | nie publikuj propozycji z oznaczeniem „Usunie automatyczny zestaw Allegro”. Osobna decyzja: usuwanie ręczne w panelu Allegro albo pomijanie tych modeli |
| Automatyczny usunięty, nasz nie powstał | nieznany powód odmowy | „Popraw propozycję” według treści. Gdy to nie pomaga, zestaw zrób ręcznie w panelu Allegro i zgłoś |

5. **Następnego dnia** uruchom sprawdzanie: czy przy modelu z kroku 4 nadal wyświetla się Wasz zestaw i czy Allegro nie odtworzyło automatycznych.
6. Dopiero potem publikuj resztę, najpierw po kilka.

**Wycofanie:** zestaw usuwa się w panelu Allegro. Automatycznego nie da się przywrócić.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne, produkcyjny Firebase i produkcyjne konto Allegro; push i wdrożenie; zmiana cudzych ofert i zestawów na sandboxie, operacje masowe i synchronizacja ofert; zapis do wspólnej bazy dev; nowe zależności; zmiana asercji w istniejących testach albo `skip`; `any`; rozszerzanie zakresu. **Nie należą do F6:** rabaty w zestawach, akcesoria, uzupełnianie i usuwanie istniejących zestawów, statystyki, automatyczna publikacja, naprawa synchronizacji ofert.

**Koordynator pyta użytkownika, gdy:** spec i makieta są sprzeczne; Allegro zachowuje się inaczej, niż opisuje `api-notes.md`; przeniesienie kodu F7 zmieniałoby jego działanie; sprawdzanie nie mieści się w 4 min; kryterium nie da się spełnić. Pozostali agenci pracują dalej. Decyzje trafiają do spec §10.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: stan każdej części, gałąź, ostatni commit, otwarte pytania, identyfikatory ofert i zestawów na sandboxie do sprzątnięcia. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F6: zestawy obuwia na Allegro.

Jesteś koordynatorem. Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md oraz
docs/new-version/features/F6-zestawy-obuwia/implementation.md, spec.md i api-notes.md.
Zaakceptowana makieta: mockup/zestawy-a.html w tym samym katalogu.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli któryś nie jest spełniony (np. F7 nie jest
jeszcze w main), zatrzymaj się i napisz, czego brakuje.

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 (A1), trzech agentów
równolegle (S1, S2, U1), recenzenci i sprawdzenie w aplikacji.

Zgadzam się na:
- uruchamianie agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F6-*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro
  (scripts/dev-stack.sh allegro-token),
- najwyżej 12 własnych ofert [TEST F6] na sandboxie Allegro, razem z wznowionymi z §7, i zestawy z nich.
  Po testach usuń zestawy i zakończ oferty. Cudzych nie zmieniaj.

Nie zgadzam się na push, wdrożenie, produkcyjne konto Allegro ani scalenie do main bez mojej
akceptacji.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Odbiór” w §7.
```
