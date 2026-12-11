# F7. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-11: spec, punktacja i makieta D zaakceptowane, kodu brak. Refaktor w trakcie etapu 4.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie i zasady doboru: [spec.md](spec.md),
2. wygląd, teksty i układ: [makieta D](mockup/wyroznienia-d.html) i [plan-d.md](plan-d.md),
3. akcje w tle: [AGENTS.md](../../AGENTS.md) §6. Jest nowsze niż `stage-3-architecture.md` §3.5 i §8, które odradzały postęp na element i ponowienia,
4. struktura kodu: `docs/refactor/stage-3-architecture.md`, `stage-4.md` i kod w `main`,
5. podział pracy: ten plik.

Warianty A, B i C są odrzucone, nie wzoruj się na nich. Ekran „Akcje w tle” z makiety D to szkic: **nie implementuj go** (§5, S2).

## 1. Warunki startu

Koordynator sprawdza je przed uruchomieniem pierwszego agenta. Niespełniony warunek 1 albo 2 = stop i informacja dla użytkownika.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Etap 4 refaktoru jest w `main`. Etapy 5 i 6 nie są potrzebne | `docs/refactor/LOG.md` w `main`, jest `src/integrations/allegro/client.ts` i nie ma `src/server-actions` |
| 2 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 3 | Nikt inny nie zmienia `modules/offers`, `integrations/allegro` ani menu panelu | `git worktree list`, świeże gałęzie |
| 4 | Czy wspólny moduł akcji w tle już istnieje (mogła go zbudować F1 albo F6) | `src/modules/background-actions`. Jeśli jest, S2 tylko uzupełnia braki |
| 5 | Czy agent ma token sandboxa Allegro | `scripts/dev-stack.sh allegro-token`. Brak nie blokuje, ale sprawdzenia z §5 A0 przechodzą wtedy na odbiór |

**Co można zrobić wcześniej, za osobną zgodą użytkownika:** A0 (sprawdzenie API) i A2 (zasady). Nie dotykają kodu, który zmienia refaktor. Skraca to późniejszą falę 0 tylko wtedy, gdy API zachowa się inaczej, niż zakłada spec.

## 2. Pytania na start

Zadaj je **raz, w jednej wiadomości**, pomijając te, na które odpowiada prompt. Potem pracuj bez przerywania aż do §7, chyba że zajdzie przypadek z §9.

| # | Pytanie | Rekomendacja |
|---|---|---|
| Q1 | Nowa zależność `@radix-ui/react-switch` dla przełącznika „Kilka rozmiarów” | Tak. Standardowy shadcn Switch, ta sama rodzina co obecne komponenty |
| Q2 | Zamówienia do statystyk pobierać wprost z Allegro zamiast z naszej bazy | Tak, patrz spec §4. Data zakupu jest tam dokładna, a kolekcji `orders` nie trzeba zmieniać |
| Q3 | Uprawnienie `allegro:api:billing:read` (historia dawnych wyróżnień) | Włącza właściciel w ustawieniach aplikacji Allegro, potem łączy konto ponownie. Brak nie blokuje wdrożenia, patrz §8 |

## 3. Warianty zrównoleglenia

| | A. Dwóch agentów | B. Pięciu agentów (rekomendowany) | C. Ośmiu agentów |
|---|---|---|---|
| Podział | serwer, ekran | dane, akcje w tle, włączanie, lista, okno i stan | osobny agent na każde źródło danych i komponent |
| Konflikty | małe | małe: każdy plik ma jednego właściciela | duże: wspólne typy listy i wspólny stan zaznaczenia |
| Orientacyjny czas pracy agentów | 8–12 h | **5–7 h** | 5–7 h |
| Koszt | najniższy | średni | najwyższy |
| Co ogranicza | pisanie serwera po kolei | falę 1 wyznacza najdłuższa część (dane albo lista) | testy i scalanie, nie pisanie |

**Dlaczego B:** więcej agentów nie przyspieszy, bo ciężkie testy i tak idą po kolei (mało pamięci), a wynik musi scalić jedna osoba. Czasy są szacunkiem, nie pomiarem, i nie obejmują odbioru przez użytkownika.

## 4. Przebieg

```
Fala 0   A0 sprawdzenie API    ┐
         A1 wspólne podstawy   ├  3 agentów równolegle
         A2 zasady doboru      ┘
Fala 1   S1 dane               ┐
         S2 akcje w tle        │
         S3 włączanie          ├  5 agentów równolegle
         U1 lista              │
         U2 okno i stan        ┘
Fala 2   scalenie                koordynator
         review R1, R2           2 agentów równolegle
         poprawki                autor każdej części
         sprawdzenie V1          1 agent
Fala 3   odbiór                  użytkownik
```

Fala 1 startuje, gdy skończy A1. Na A0 i A2 nie czeka: A2 ma ustalone sygnatury, a wynik A0 jest potrzebny tylko S1 i S3, które zaczynają od części niezależnych od API.

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator | Opus 5.5 | briefy, scalanie, pełne testy, rozmowa z użytkownikiem. Nie pisze kodu poza konfliktami i drobnymi poprawkami |
| A1, S2, S3, R1 | Opus 5.5 | kontrakty, powtarzanie żądań i pieniądze |
| A0, A2, S1, U1, U2, R2, V1 | Sonnet 5.5 | |

Podczas fali 1 pracuje pięciu agentów. Jeśli koordynator nie nadąża albo brakuje pamięci, pierwsi startują S1, S2 i U1, bo są najdłuższe.

**Gałęzie.** Główna: `feature/F7-wyroznienia` od aktualnego `main`. Agenci: `feature/F7-<część>`, np. `feature/F7-S1`, każdy w osobnym worktree. Fala 1 powstaje **z gałęzi głównej po scaleniu A1**. Agent na początku sprawdza, czy ma jej pliki. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny>`, w nowym worktree `npm ci --prefer-offline`.
- Każde `typecheck`, `build`, `check` i test int przez wspólną blokadę: `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady.
- Agenci uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki `test:int`. Pełne `npm run check`, build i E2E tylko koordynator.
- Działa **jeden** dev-stack z własną bazą (`up --own-db`), na gałęzi głównej, od początku fali 2.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi. Ścieżki `promotions/…` oznaczają `src/modules/promotions/…`, a `background-actions/…` `src/modules/background-actions/…`.

### Fala 0

**A0. Sprawdzenie API** (bez kodu aplikacji; wynik: `api-notes.md` w tym katalogu, z przykładowymi odpowiedziami bez tokenów i danych klientów)

Na sandboxie, najwyżej 3 własne oferty testowe:

1. `POST /sale/offers/{id}/promo-options-modification` z `CHANGE`, `BASE`, `emphasized10d`, zaraz potem `REMOVE_WITH_END_OF_CYCLE`, potem `GET …/promo-options`. Czy `validTo` jest ustawione, a `nextCycleDate` puste? Po jakim czasie?
2. Co zwraca drugie takie samo `CHANGE` na wyróżnionej ofercie: błąd, brak zmiany czy nowy cykl?
3. Czy `emphasized10d` jest w `GET /sale/offer-promotion-packages`?
4. Jak wygląda w `GET /sale/offers/promo-options` oferta kiedyś wyróżniona, a jak nigdy?
5. `GET /order/checkout-forms` z `lineItems.boughtAt.gte`: czy zwraca anulowane i jaki jest limit stronicowania?
6. `GET /billing/billing-types` i `billing-entries`: typ opłaty za wyróżnienie i zasięg historii. Bez uprawnienia: zapisać kod błędu.

Jeśli 1 albo 2 wyjdzie inaczej niż w spec §5, koordynator zatrzymuje S3 i pyta użytkownika. Reszta pracuje dalej.

**A1. Wspólne podstawy.** Najmniej, ile trzeba, żeby pięciu agentów nie czekało na siebie:

1. `promotions/schemas.ts`: kontrakty z §6 i wejście akcji włączania.
2. `promotions/fixtures.ts`: dane z `mockup/f7.js` w kształcie kontraktów, razem z wszystkimi stanami makiety. Tylko do testów i do pracy U1 i U2. Nie wchodzi do produkcji.
3. Puste, otypowane funkcje z błędem „niezaimplementowane”: `promotions/server/{service,queries}.ts`, `background-actions/server/{service,queries}.ts`, sygnatury zasad w `promotions/rules/index.ts`.
4. `actions.ts` obu modułów przez `createAction`, wpisy w `tests/int/auth-matrix/policy.ts`, uprawnienie `panel.access`.
5. Strona `src/app/admin-panel/offers/highlights/page.tsx` z `requirePageUser()`, link „Wyróżnienia” w menu panelu w grupie „Oferty”, wejścia workerów `src/app/api/jobs/{background-actions,promotions-refresh}/route.ts` z podpisem QStash.
6. Komponenty, których brakuje w `components/ui`: Badge, Switch (Q1), Alert. Pasek postępu jako zwykły element z `role="progressbar"`.

Koniec: `npm run check` przechodzi, R1 sprawdził kontrakty, scalone do gałęzi głównej. Późniejszą zmianę kontraktu robi koordynator i informuje wszystkich, których dotyczy.

**A2. Zasady doboru.** `promotions/rules/*` i testy unit: ocena z rozbiciem (spec §2.2), sezon (§2.3), warunki (§2.1), propozycje (§2.4, §2.5), wszystkie punkty i progi w `rules/config.ts`. Czyste funkcje bez I/O i bez `server-only`, bo rozbicie oceny liczy też przeglądarka. Punkt odniesienia: [ocena/ocena.mts](ocena/ocena.mts), nowy kod ma dać te same oceny dla tych samych danych. Popularność kategorii jako dane w kodzie z [CSV](ocena/popularnosc-kategorii.csv), a obok mapa naszych kategorii (`rootCategory` i nazwa) na wiersz arkusza. Kategorie bez przypisania i proponowane podobne trafiają do raportu, żeby użytkownik je potwierdził.

### Fala 1: serwer

| Agent | Zakres | Pliki |
|---|---|---|
| **S1. Dane** | Pobranie z Allegro ofert aktywnych, opcji promowania, zamówień i rozliczeń. Połączenie oferty Allegro z kolorem i rozmiarem. Zapis kompletu danych, odczyt dla strony, „Odśwież”, zadanie nocne, historia wyróżnień, wykrycie wyróżnień, które odnowią się płatnie | `integrations/allegro/promotions.ts`, `promotions/server/{snapshot,refresh,history,queries}.ts`, route `promotions-refresh`, testy |
| **S2. Akcje w tle** | Wspólny moduł według AGENTS.md §6 i kontraktu z §6 poniżej: utworzenie, wykonanie po jednym elemencie, automatyczne powtórzenie, ponowienie ręczne, odczyt postępu i nieudanych | `background-actions/**`, route `background-actions`, testy |
| **S3. Włączanie** | Operacja na jednej ofercie (niżej), sprawdzenie przed utworzeniem akcji, zapis do historii, ponowienie samego wyłączenia odnowienia | `promotions/server/{service,enable-highlight}.ts`, `integrations/allegro/promo-options.ts`, testy |

**S1, zasady:**
- Błąd dowolnej strony albo źródła = całe odświeżenie nieudane, zostaje poprzedni komplet. Nie używać `getAllAllegroOffers`: przy błędzie oddaje niepełną listę. Wyjątkiem są rozliczenia bez uprawnienia (§8).
- Nowy komplet widać dopiero po zapisaniu całości: części pod nowym identyfikatorem, na końcu przestawiony wskaźnik aktualnego. Dwa poprzednie można usunąć po sukcesie.
- Jedno odświeżenie naraz. Blokada w Redis wygasa sama po 10 minutach.
- Oferta łączy się z kolorem przez `allegroOffersIds.AL1` w dokumencie `offers`, a w drugiej kolejności przez sygnaturę z `external.id`. Niepołączonych nie zgadywać: policzyć i zalogować. Powyżej 2% aktywnych ofert obuwia zgłosić koordynatorowi.
- Z zamówień zapisać tylko identyfikator oferty, datę zakupu i liczbę zamówień. Żadnych danych kupujących w bazie ani w logach.
- Zakres zamówień: 100 dni, żeby policzyć sprzedaż w trakcie wyróżnień z ostatnich 90 dni.

**S2, zasady:**
- Jeden element = jedna wiadomość QStash. `flowControl` ogranicza równoległość w ramach typu akcji.
- Identyfikator akcji tworzy przeglądarka (`crypto.randomUUID()`), więc podwójne kliknięcie daje tę samą akcję. Ten sam element nie może być w dwóch niezakończonych akcjach tego samego typu.
- Element wykonuje się pod dzierżawą zapisaną w transakcji. Wiadomość dostarczona drugi raz nie wykonuje niczego, a przerwany element po wygaśnięciu dzierżawy zaczyna się od sprawdzenia, czy operacja już się wykonała.
- Moduł nie importuje funkcji, które go używają. Operacje rejestruje route workera.
- **Widoku „Akcje w tle” nie budować:** jego wygląd wymaga osobnej akceptacji. Gotowy ma być odczyt `listFailedItems`. Do czasu widoku nieudane są widoczne na stronie Wyróżnienia.

**S3, kolejność operacji dla jednej oferty.** To jedyne miejsce, które wydaje pieniądze:
1. Odczytaj opcje promowania oferty. Trwa **jakikolwiek** pakiet podstawowy, którego nie włączyła ta akcja: zakończ jako „już wyróżniona”, bez żądania `CHANGE`.
2. Zapisz w elemencie zamiar i czas, potem wyślij `CHANGE`.
3. Brak odpowiedzi albo błąd 5xx: sprawdź opcje promowania. Wyróżnienie jest: idź do 4. Nie ma go po ponownym sprawdzeniu: dopiero wtedy powtórz. Nie da się sprawdzić: „Wymaga sprawdzenia”, bez powtarzania.
4. Wyślij `REMOVE_WITH_END_OF_CYCLE`. Tę część można powtarzać bezpiecznie, do 5 razy.
5. Potwierdź: `validTo` ustawione, `nextCycleDate` puste. Inaczej wynik „włączone, odnowienie niepotwierdzone”.
6. Zapisz wyróżnienie w historii z potwierdzeniem albo bez.

Odmowa Allegro (4xx) nie jest powtarzana i pokazuje powód z `AllegroError`.

### Fala 1: ekran

| Agent | Zakres | Pliki |
|---|---|---|
| **U1. Lista** | Pasek, filtr „Minimum zamówień oferty”, „Pokaż najpierw”, propozycje i pozostałe oferty, wiersz koloru z rozmiarami, zaznaczanie pierwszą kolumną, „Kilka rozmiarów”, sortowanie, rozbicie oceny, stany ładowania, błędu, starych danych i braku propozycji | `promotions/components/list/*`, `promotions/components/use-selection.ts`, strona `highlights` |
| **U2. Okno i stan** | Potwierdzenie z kosztem i usuwaniem ofert, wysłanie, komunikat z postępem i wynikiem nad listą, „Szczegóły”, ponawianie, ostrzeżenie o płatnym odnowieniu | `promotions/components/action/*` |

- U1 i U2 łączą dwa propsy ustalone przez A1: wybrane oferty z funkcją usuwania oraz stan ofert w trwających akcjach.
- Strona jest serwerowa i daje gotowy komplet danych. Klienckie są lista i okno, bo zaznaczanie, filtr i sortowanie działają bez zapytań.
- Wybór żyje tylko w stanie strony. Nie zapisuje się po odświeżeniu.
- Pozostałe oferty rysować partiami po 50 kolorów, dociąganymi przy przewijaniu. Filtr, sortowanie i liczniki działają na całości. Bez nowej biblioteki do wirtualizacji.
- Postęp: odczyt co 2 s, tylko gdy trwa akcja i karta jest widoczna. Bez SWR.
- Teksty z makiety D dosłownie. Nazwy klas i kod makiety nie są wzorem.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/refactor/stage-3-architecture.md` §2–§4, właściwe sekcje `docs/NOTES.md`, `spec.md`, ten plik, a U1 i U2 także `plan-d.md` i makietę D z CSS i JS), swoje kryteria z §6, polecenia z §4, zakazy z §9, obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź, do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

A1 zapisuje je jako schematy Zod. Nazwy pól może doprecyzować, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `PromotionColour` | id dokumentu `offers`, model, nazwa, kolor, zdjęcie, kategoria, data dodania, czy nowy, zamówienia, wizyty i konwersja koloru, sezon, wyróżnienie (nigdy, zakończone z datą i sprzedażą, trwa z rozmiarem i końcem), rozmiary |
| `PromotionOffer` | id oferty Allegro, rozmiar, pary, zamówienia, wizyty, ulubione, czy wyróżniona teraz |
| `PromotionView` | kolory, identyfikatory propozycji (nowe, sprawdzone), data danych, ostrzeżenia. Ocenę i rozbicie liczą `rules`, nie są zapisywane |
| `scoreOffer(colour, size, date)` | ocena, punkty za kryteria, niespełnione warunki albo powód czekania |
| `pickProposals(colours, date)` | propozycje według spec §2.4 |
| `defineBackgroundAction` | `type`, schemat elementu, `perform(item)`, `verify(item)` → wykonane, niewykonane, nie wiadomo, rodzaj błędu: powtarzalny albo stały |
| Stan elementu | czeka, w toku, ponawianie, udany, nieudany, udany z ostrzeżeniem, wymaga sprawdzenia |
| `startBackgroundAction(actor, {id, type, items})`, `retryItems`, `getAction`, `listFailedItems` | wspólne dla wszystkich funkcji |

**Nowe kolekcje Firestore** (niczego w istniejących nie zmieniamy):

| Kolekcja | Zawartość |
|---|---|
| `promotionSnapshots` z częściami i dokument wskaźnika | komplet danych dla strony. Część ma mniej niż 1 MiB |
| `promotionHighlights` | oferta, kolor, rozmiar, start, koniec, potwierdzone wygaśnięcie, źródło (panel, Allegro, rozliczenia), koszt, akcja |
| `backgroundActions` z elementami | typ, kto, kiedy, stan i liczba prób każdego elementu, powód błędu |

**Kryteria ze spec §8 i kto za nie odpowiada** (każde ma test):

| Agent | Kryteria |
|---|---|
| A2 | warunki, kolejność i udział nowych, suma 100, rozpisanie oceny, reguła modelu osobno w grupach, różne rozmiary, powrót po 7 dniach |
| S1 | niepełne pobranie nie zastępuje danych, zamówienia z datą zakupu razem z anulowanymi i zwróconymi, wykrycie płatnego odnowienia |
| S2 | podwójne kliknięcie i podwójna wiadomość wykonują element raz, błąd jednego nie zatrzymuje reszty, brak odpowiedzi nie powoduje powtórzenia w ciemno |
| S3 | nigdy dwie opłaty, ponowne sprawdzenie na serwerze, każde wyróżnienie ma potwierdzone wygaśnięcie albo ostrzeżenie |
| U1, U2 | stany makiety D, oferta usunięta w potwierdzeniu nie jest wysyłana ani liczona, powrót na stronę pokazuje postęp. Bez testów komponentów, sprawdza je V1 i jeden test E2E pisany przez U2 |

## 7. Scalenie, review, odbiór

**Scalanie** po kolei: A2, S2, S1, S3, U1, U2. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check`. Nie może zostać żadne „niezaimplementowane”, a `fixtures.ts` nie może być importowane poza testami.

| | Zakres |
|---|---|
| R1 (serwer) | podwójna opłata, dwa równoczesne kliknięcia dwóch osób, przerwany worker w każdym kroku S3, powtórzona wiadomość, niepełne dane, podpis QStash, dane kupujących |
| R2 (zasady i ekran) | zgodność `rules` ze spec §2 i skryptem, zgodność z makietą D, teksty, klawiatura i etykiety, liczba dokumentów i rozmiar danych strony |

**V1, sprawdzenie w aplikacji** na dev-stacku z własną bazą, przy 1366 px i 1920 px, w obu motywach: każdy stan z przełącznika makiety D oprócz ekranu „Akcje w tle”, oraz na sandboxie Allegro: włączenie 2–3 ofert od kliknięcia do potwierdzonego wygaśnięcia, wyjście ze strony w trakcie i powrót, ręczne ponowienie. Sandbox ma mało ofert i zwykle zerowe statystyki, więc układ przy kilkuset kolorach V1 sprawdza na danych testowych we własnej bazie.

**Odbiór.** Koordynator przekazuje w jednej wiadomości: adres dev-stacka i krótką listę do przeklikania, tabelę kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), mapę kategorii do potwierdzenia, odstępstwa, drobne decyzje i ryzyka, listę z §8.

Scalenie do lokalnego `main` dopiero po akceptacji. Wtedy też aktualizacja `docs/NOTES.md`. **Wdrożenie na produkcję nie należy do tego zadania.**

## 8. Uruchomienie (robi użytkownik, osobna decyzja)

1. W aplikacji Allegro włączyć uprawnienie do rozliczeń i ponownie połączyć konto. Bez niego działa wszystko poza historią sprzed wdrożenia: efekt wcześniejszego wyróżnienia ma wtedy 0 punktów, a narasta dopiero z wyróżnień włączonych od tej pory. Czy kolor był kiedyś wyróżniony, wiadomo i tak. Gdy nie wiadomo, kiedy albo z jaką sprzedażą, przerwa 7 dni nie obowiązuje.
2. Harmonogram QStash dla nocnego odświeżenia.
3. Data startu kolejki nowych w `rules/config.ts` = dzień wdrożenia. Starsze, nigdy niewyróżnione kolory nie wchodzą do „Nowych”, tylko do „Sprawdzonych” bez punktów za efekt.
4. **Test na prawdziwych danych:** przez pierwsze 2–3 sesje użytkownik porównuje propozycje z własnym wyborem i zapisuje różnice. Samo otwarcie strony niczego nie włącza. Na tej podstawie jeden agent poprawia `rules/config.ts`. Wcześniej się nie da, bo agenci nie mają dostępu do produkcji.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne, produkcyjny Firebase, push i wdrożenie; operacje masowe na sandboxie Allegro (najwyżej 5 ofert naraz); wspólna baza dev do zapisu; zmiana istniejących kolekcji; zmiana asercji w istniejących testach albo `skip`; nowe zależności poza Q1; `any`; rozszerzanie zakresu. **Nie należą do F7:** widok „Akcje w tle”, edycja punktów, raport wyników wyróżnień, wyszukiwarka, inne pakiety promowania, AI.

**Koordynator pyta użytkownika, gdy:** API działa inaczej niż w spec §5, spec i makieta są sprzeczne, trzeba zmienić zasady doboru, przepływ albo dane poza §6, kryterium nie da się spełnić. Pozostali agenci pracują dalej, jeśli pytanie ich nie dotyczy. Decyzje trafiają do spec §11.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: odpowiedzi z §2, stan każdej części, gałąź, ostatni commit, otwarte pytania. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F7: zakładkę Wyróżnienia ofert na Allegro.

Jesteś koordynatorem. Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md oraz
docs/new-version/features/F7-wyroznienia/implementation.md i spec.md.

Pracuj dokładnie według implementation.md, wariant B: fala 0 (A0, A1, A2), potem pięciu
agentów równolegle (S1–S3, U1–U2), potem recenzenci i sprawdzenie w aplikacji. Jeśli
etap 4 refaktoru nie jest jeszcze w main (§1), zatrzymaj się i napisz, czego brakuje.

Zgadzam się na:
- uruchamianie agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F7-*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db),
- włączanie wyróżnień na sandboxie Allegro, najwyżej na 5 ofertach testowych.

Nie zgadzam się na push, wdrożenie ani scalenie do main bez mojej akceptacji.

Pytania z §2: przyjmij rekomendacje.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Odbiór” w §7.
```
