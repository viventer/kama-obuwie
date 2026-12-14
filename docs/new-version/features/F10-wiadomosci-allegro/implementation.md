# F10. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-14: spec i makieta D zaakceptowane, kodu brak. F0 (fundament AI) i F9 (akcje w tle) nie są jeszcze zrobione, a F0 nie ma nawet spec. Ścieżki do ich kodu niżej są więc opisane rolą, nie nazwą pliku. Koordynator sprawdza je na starcie.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie: [spec.md](spec.md),
2. wygląd, teksty i układ: [makieta D](mockup/obsluga-d.html) z `obsluga-d.css`, `obsluga-d.js` i [plan-d.md](plan-d.md),
3. struktura kodu: `docs/architecture.md` i `docs/testing.md`, potem kod w `main` (w tym kod F0 i F9),
4. podział pracy: ten plik.

Warianty A, B i C są odrzucone, nie wzoruj się na ich plikach. Części, które z nich przeszły (okno sprawy reklamacji z A, wskaźnik z B), są już w D. Kod makiety pokazuje wygląd i teksty, nie jest wzorem kodu. Dane w `mockup/f10.js` są wymyślone.

## 1. Warunki startu

Niespełniony warunek 1–4 oznacza stop i informację dla użytkownika.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | F9 jest w lokalnym `main`: silnik `src/server/background-actions` z `reportTaskFailure`/`reportTaskSuccess` i wskaźnik „Akcje w tle” w layoucie panelu | `git branch --merged main` pokazuje `feature/F9-akcje-w-tle`, pliki istnieją |
| 2 | F0 jest w lokalnym `main`: serwis AI z limitami i budżetem, komponent i serwis „propozycja AI”, prompty wersjonowane | `git branch --merged main` pokazuje gałąź F0. Koordynator zapisuje w `tech-notes.md` dokładne nazwy funkcji F0, których użyje F10 |
| 3 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 4 | Aplikacja AL1 na **sandboxie** ma zakresy `allegro:api:messaging` i `allegro:api:disputes` | robi użytkownik, kroki niżej. Wynik w prompcie startowym |
| 5 | Klucz modelu AI działa na dev-stacku przez serwis F0 | A1 wywołuje F0 raz na stałym wejściu. Gdy nie działa: propozycje tylko z danych testowych, a koordynator pyta użytkownika o klucz |

**Kroki dla użytkownika (warunek 4):**
1. Zaloguj się na https://apps.developer.allegro.pl.allegrosandbox.pl i otwórz aplikację, której używa dev-stack (ta z `ALLEGRO_CLIENT_ID` w `.env.dev`).
2. W ustawieniach uprawnień zaznacz „Centrum wiadomości” (`allegro:api:messaging`) i „Dyskusje i reklamacje” (`allegro:api:disputes`), jeśli nie są zaznaczone. Zapisz.
3. Jeśli coś zmieniłeś, połącz konto sandboxowe w panelu dev ponownie, żeby nowy token miał te zakresy.
4. Wpisz wynik w prompcie: „zakresy były” albo „dodałem i połączyłem ponownie”.

**Panel nie otworzy się bez połączenia z Allegro.** Na stacku z własną bazą token daje `scripts/dev-stack.sh allegro-token`. Kopia jest ważna kilka godzin, więc przed V1 i odbiorem trzeba ją odnowić.

**Folder funkcji musi być w `main`.** Nowy wątek startuje w świeżym worktree, gdzie niezacommitowanych plików nie ma.

## 2. Pytania na start

Brak. Teksty szablonów i zasad ustala koordynator z użytkownikiem w fali 0 (§5, krok A1.9), bo ich nie da się napisać bez próbnych wiadomości. Nowe pytania tylko w przypadkach z §9.

Drobne decyzje ustalone tutaj: szablony i zasady żyją w module `customer-service` (jedyny użytkownik), a lista imion to plik w repozytorium, nie kolekcja.

## 3. Warianty zrównoleglenia

| | A. Jeden agent po kolei | B. Czterech agentów (rekomendowany) | C. Dwóch agentów |
|---|---|---|---|
| Podział | – | serwer, propozycje AI, strona, ustawienia ze wskaźnikiem | serwer z AI, ekrany |
| Konflikty | brak | małe: każdy plik ma jednego właściciela, kontrakty z fali 0 | małe |
| Czas pracy agentów | 16–20 h | **8–10 h** | 11–14 h |
| Koszt | najniższy | średni | niski |

**Dlaczego B:** propozycje AI (prompt, reguły wariantów, sprawdzanie wartości, zwracanie się) to osobna, ryzykowna część z własnymi testami. Oddzielona od pobierania i wysyłki nie blokuje ich i dostaje własny przegląd. Strona i ustawienia nie dzielą plików. Więcej agentów nie pomaga, bo ciężkie testy idą po kolei. Czasy to szacunek.

## 4. Przebieg

```
Fala 0   A1 podstawy i sandbox     1 agent, potem review kontraktu (R1)
Fala 1   S1 serwer              ┐
         AI1 propozycje         │  4 agentów równolegle
         U1 strona              │
         P1 ustawienia, wskaźnik┘
Fala 2   scalenie                  koordynator
         R1 serwer i AI, R2 ekran  2 recenzentów równolegle
         poprawki                  autor każdej części
         V1 sprawdzenie            1 agent, z sandboxem Allegro
Fala 3   odbiór                    użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, R1, R2, V1 | Opus 5.5 | koordynacja, review i weryfikacja ([wdrozenie.md](../../wdrozenie.md) §2) |
| A1 | Opus 5.5 | kontrakty fali 0, wyjątek z wdrozenie.md §2 |
| S1 | Opus 5.5 | decyzja w reklamacji wysłana do Allegro jest nieodwracalna, a podwójna decyzja albo zgubiona częściowa porażka oznacza uznanie reklamacji i pieniądze do oddania |
| AI1, U1, P1 | Sonnet 5.5 | kod; każdy tekst AI i tak sprawdza człowiek przed wysłaniem |

**Gałęzie.** Główna `feature/F10-wiadomosci-allegro` od aktualnego `main`, agenci `feature/F10-<część>`, każdy w osobnym worktree. Fala 1 powstaje z gałęzi głównej **po scaleniu A1**. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny, 0..15>`, w nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez wspólną blokadę: `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady.
- Agenci uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki int. Pełne `npm run check` i E2E tylko koordynator.
- Działa **jeden** dev-stack z własną bazą (`scripts/dev-stack.sh up --own-db`), na gałęzi głównej: w fali 0 dla A1, potem od fali 2. F10 dodaje kolekcje, więc wspólna baza dev odpada. Przed `up` sprawdź, co już działa (`docs/dev-stack.md`), i nie zatrzymuj cudzych stacków bez pytania.
- `TEST_SLOT` nie może się powtarzać między agentami ani z `DEV_SLOT` innych działających worktree.
- **Sandbox Allegro jest wspólny.** Wolno: czytać wątki i sprawy, pisać w wątkach i sprawach utworzonych do testów F10, uznawać reklamacje testowe. Nie wolno: operacji na ofertach, masowych operacji, synchronizacji ofert (zeruje stany, `docs/NOTES.md`).
- E2E czyści bazę `e2e-*` i Redis stacka. Uruchamiaj je przed przygotowaniem danych do V1 i odbioru, nie po.

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi.

Skróty: `modul/` = `src/modules/customer-service/`, `klient/` = `src/integrations/allegro/`.

Moduł stoi w kolejności zależności po `orders`, `shipping` i `returns` (czyta zamówienia, przesyłki, zwroty). Zwroty woła tylko przez `returns/server/service`. A1 dopisuje go do reguł Biome i do listy w `docs/architecture.md`.

### Fala 0: A1, podstawy

Najpierw sprawdź na sandboxie i zapisz w `tech-notes.md` w tym katalogu (spec §11):
- czy pytanie z „Zadaj pytanie” trafia do `/messaging/threads` i z jakimi polami,
- kolejność prośby o odesłanie i decyzji w reklamacji oraz to, co widzi kupujący,
- czy `text` jest wymagany przy `RETURN_ALLEGRO_FREE_RETURN`,
- gdzie widać nadanie i doręczenie paczki zwrotnej z reklamacji,
- jak założyć na sandboxie testowy wątek, dyskusję i reklamację (konto kupującego testowego, zamówienie). **Gdy się nie da, zapisz to:** K17 będzie wtedy „niesprawdzone” i koordynator powie o tym użytkownikowi, a nie obejdzie zaślepką.
- prawdziwe kształty odpowiedzi do schematów Zod, bez loginów i treści w zapisanych przykładach.

Potem:

1. `klient/messaging.ts`, `klient/issues.ts`: wszystkie wywołania ze spec §6, z nagłówkiem `beta.v1` i schematami Zod odpowiedzi. Odczyty działające, zapisy z sygnaturą i ciałem (S1 dopisuje tylko obsługę błędów, jeśli trzeba).
2. `modul/schemas.ts`: `CustomerThread`, szablony, zasady, `replyLog` (spec §5) i wejścia akcji.
3. `modul/types.ts`: modele widoku dla listy, wątku, panelu „Do sprawdzenia”, okna uznania i wskaźnika, bez kodu. Ekran importuje z niego tylko typy.
4. `modul/fixtures.ts`: dane z `mockup/f10.js` i początku `obsluga-d.js` w kształcie typów, dla każdego stanu z przełącznika makiety D. Nie wchodzą do produkcji.
5. Puste, otypowane funkcje z błędem „not implemented”: `modul/server/{sync,state,service,queries,summary,proposals,variant-rules,salutation,templates}.ts`. Kontrakt między S1 i AI1: `requestProposal(threadId, { actor })` i `chooseVariant`, `answerQuestions`, `regenerate`, `refine` w `proposals.ts`.
6. `modul/actions.ts` przez `createAction` (wysyłka, załączniki, stany, przypomnienie, notatka, uznanie, dokończenie, prośba o zakończenie, akcje propozycji, zapis szablonu i zasad). Wpisy w `tests/int/auth-matrix/policy.ts`.
7. Strony z `requirePageUser()`: `src/app/admin-panel/customer-service/[tab]/page.tsx` (adresy `messages`, `disputes`, `claims`), `src/app/admin-panel/settings/reply-templates/page.tsx`, `…/settings/reply-rules/page.tsx`. Route workera zadania pobierania przez `qstashPostHandler`.
8. `modul/data/names.ts`: imiona jednoznaczne z publicznej listy imion PESEL (dane.gov.pl), żeńskie i męskie osobno. Imię, które występuje w obu listach z udziałem powyżej 1%, wypada.
9. **Teksty z użytkownikiem.** Koordynator przygotowuje szkic szablonów A–F z wariantami i zasad (w tym zasadę wymiany, F) według spec §8, z tonem z makiety D, i pokazuje je użytkownikowi w jednym formularzu z 3–4 próbnymi wiadomościami. Zaakceptowane teksty trafiają do `modul/server/seed-templates.ts` (zapis do pustej bazy, wywoływany ręcznie). Fala 1 nie czeka na ten krok, czeka na niego V1.

Koniec: `npm run check` przechodzi, R1 sprawdził schematy i kontrakt, scalone. Późniejszą zmianę kontraktu robi koordynator i informuje wszystkich.

### Fala 1

| Agent | Zakres | Pliki |
|---|---|---|
| **S1. Serwer** | pobieranie co 15 min (7–21, `CRON_TZ=Europe/Warsaw`) jako zadanie automatyczne F9, stany i przejścia (spec §3.4), przypomnienia, „ktoś ma otwarty wątek”, podsumowanie wskaźnika w Redis, sprzątanie po 90 dniach, wysyłka z załącznikami, prośba o odesłanie, uznanie, „Dokończ”, prośba o zakończenie, „Zwróć wpłatę” (link do formularza z `returns` albo do Sales Center), `replyLog` | `modul/server/{sync,state,service,queries,summary}.ts`, route workera, `klient/{messaging,issues}.ts` (tylko poprawki), testy |
| **AI1. Propozycje** | wywołanie F0, wejście i schemat wyjścia (spec §7), reguły wyboru wariantu z danych, wstawianie pól przez kod, sprawdzanie wartości po generowaniu, zwracanie się, pytania, „wybór wariantu” bez generowania, prompt i jego testy | `modul/server/{proposals,variant-rules,salutation,templates}.ts`, `modul/prompts/*`, testy |
| **U1. Strona** | zakładki z licznikami, kolejka z filtrami, wyszukiwaniem i sortowaniem, wątek z rozmową na żywo, propozycja (wszystkie stany), panel „Do sprawdzenia”, dane oferty i zamówienia, przypomnienie z kalendarzem, „Nie wymaga odpowiedzi” z cofnięciem, „Co dalej”, okno „Uznaj reklamację” z „Jak zwrot w 30 dni”, pasek Odesłanie → Decyzja → Zwrot wpłaty, stany strony (spec §4) | `modul/components/page/*`, `modul/hooks/*`, strony `customer-service` |
| **P1. Ustawienia i wskaźnik** | strony szablonów (edytor z polami danych, warianty, statystyka) i zasad, sekcja „Ustawienia” w menu, pozycja „Obsługa klienta” w menu, kafel wskaźnika pod kaflem F9 z podglądem i stanem „Brak aktualnych danych” | `modul/components/settings/*`, `modul/components/indicator/*`, strony `settings`, `src/app/admin-panel/layout.tsx`, `src/components/admin/AppSidebar.tsx` |

**S1, zasady:**
1. **Nic nie wychodzi bez człowieka.** Funkcje wysyłki i decyzji przyjmują tylko `actor` z sesji. Zadanie pobierania ich nie importuje (K3, test).
2. **Bez dubli przy ponowieniu** (spec §4): przed ponowną wysyłką odczyt ostatnich wiadomości wątku, przed ponowną decyzją status reklamacji. Gdy wynik pierwszej próby jest nieznany, a nie da się go sprawdzić, nie powtarzaj: pokaż „Sprawdź w Allegro”.
3. **Uznanie z odesłaniem** wysyła tylko prośbę o odesłanie i ustawia przypomnienie na 2 dni robocze przed `decisionDueDate` (K10). Dni robocze bez świąt polskich. Częściowa porażka zapisuje się w `claimProgress`.
4. Częściowy zwrot sprawdzany na serwerze względem wartości pozycji (K12). „Darmowy zwrot Allegro” odrzucany, gdy `isFreeReturnAvailable` jest fałszywe (K11). „Rozwiązane” odrzucane dla reklamacji bez decyzji (K19). Tekst z `{pole}` odrzucany (K18).
5. Stan liczony z ostatniej wiadomości w Allegro, więc odpowiedź z Sales Center też zdejmuje wątek z listy.
6. Licznik wskaźnika i zakładek według spec §3.2 i §3.3: przypomnienia na później nie liczą się, pilna reklamacja (bez decyzji, termin ≤ 3 dni) zawsze się liczy, także z przypomnieniem.
7. Treści rozmów nie trafiają do Firestore, Redis ani logów. Do logów przez `logError`, bez obiektu błędu i bez loginu.
8. Awaria przebiegu przez `reportTaskFailure`, sukces przez `reportTaskSuccess`. Przebieg po awarii pobiera od ostatniego udanego.

**AI1, zasady:**
1. Każde wywołanie przez serwis F0. `templateId` i `variantId` jako enum z aktualnych szablonów. Gdy reguła z danych wybrała wariant, model dostaje tylko ten wariant.
2. Kwoty, daty, rozmiary i stany wstawia kod. Po generowaniu kod sprawdza, że każda wartość jest w tekście bez zmian i że nie ma innych kwot ani dat (K5).
3. W stanie „Wybór wariantu” żadnego wywołania modelu (K20). Jedno generowanie na raz.
4. Zwracanie się (spec §7): z treści, potem z imienia z `names.ts`, potem „Państwo”. Pierwsze dwa zawsze z ostrzeżeniem i źródłem. Rozpoznanie formy z treści to czysta funkcja z testem unit na kilkunastu zdaniach.
5. Rozmowa trafia do modelu jako dane, nie polecenia. Testy na stałych wejściach: jeden przypadek na wariant, pytanie bez szablonu, brak danych, próba wstrzyknięcia poleceń (K16). Testy nie wołają prawdziwego modelu: stałe odpowiedzi modelu sprawdzają kod wokół, a jeden test ręczny z prawdziwym modelem robi V1.

**U1, zasady:**
- Teksty, układ i zachowanie z makiety D dosłownie, także nazwy dla czytnika ekranu i fokus po akcjach. Kalendarz: `npx shadcn add calendar`, który dodaje zależność `react-day-picker` (zgoda użytkownika, spec §14). RadioGroup już jest w `src/components/ui`.
- Rozmowa pobierana przy otwarciu wątku, bez zapisu. Błąd Allegro: lista działa dalej, wątek pokazuje „Spróbuj ponownie”.
- „Ktoś inny w wątku” i „nowa wiadomość w międzyczasie” według makiety, bez blokady.
- Komponent propozycji z F0, rozszerzony tylko o to, czego F0 nie ma (pytania, wybór wariantu, panel „Do sprawdzenia”). Zmianę w komponencie F0 zgłasza koordynatorowi.

**P1, zasady:**
- Edytor szablonu podpowiada pola danych dla zakładki i nie zapisze tekstu z nieznanym polem (K15, walidacja także na serwerze).
- Wskaźnik czyta `customerService:summary` przez ten sam mechanizm odczytu co F9, bez własnego odpytywania. Plik wskaźnika F9 się nie zmienia.
- Statystyka per wariant z `replyLog`.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, właściwe sekcje `docs/NOTES.md`, `spec.md`, ten plik, `tech-notes.md`; U1 i P1 także makietę D z CSS i JS oraz `plan-d.md`), swoje kryteria z §6, polecenia z §4, zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kryteria i kto za nie odpowiada

Zgodnie z `docs/testing.md` testów jest mało: int dla stanów, wysyłki i uznania (Allegro przez lokalny serwer testowy tam, gdzie sandbox jest niedeterministyczny), unit dla reguł wariantów, sprawdzania wartości i zwracania się. Wygląd sprawdza V1, bez testów komponentów.

| Agent | Kryteria |
|---|---|
| A1 | K15 (schemat), kontrakt dla K3 |
| S1 | K1, K2, K3, K8, K9, K10, K11, K12, K13 (licznik), K14, K18, K19 |
| AI1 | K4, K5, K6, K7, K16, K20 |
| U1 | K11, K12, K18, K19, K20 (zachowanie ekranu), jeden test E2E: wiadomość z propozycją → Wyślij → następna sprawa |
| P1 | K13 (wskaźnik), K15 (edytor) |
| V1 | K17 na sandboxie |

## 7. Scalenie, review, odbiór

**Scalanie** po kolei: S1, AI1, P1, U1. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check` i E2E. Nie może zostać żadne „not implemented”, a `fixtures.ts` nie może być importowane poza testami.

| | Zakres |
|---|---|
| R1 (serwer i AI) | ścieżka do wysyłki bez sesji, podwójna wysyłka i podwójna decyzja przy zgubionej odpowiedzi, częściowa porażka uznania, przypomnienie w dniach roboczych, liczniki zgodne z listą, prompt: wstrzykiwanie poleceń, obietnice spoza zasad, wartości zmienione przez model, dane osobowe w Firestore, Redis i logach |
| R2 (ekran) | zgodność z makietą D i tekstami, klawiatura i fokus, stany strony ze spec §4, okno uznania przy każdej kombinacji wyborów, wpływ na inne strony panelu |

**V1, sprawdzenie w aplikacji** na dev-stacku z własną bazą, przy 1280 i 1440 px, w obu motywach:
- każdy stan z przełącznika makiety D, na danych z sandboxa, a gdzie się nie da, z `fixtures.ts` wczytanych do bazy `e2e-*`,
- na sandboxie (K17): odpowiedź w wątku z załącznikiem, prośba o odesłanie z darmowym zwrotem albo naszą etykietą, uznanie, prośba o zakończenie starszej dyskusji. Stan w panelu porównany z Allegro,
- jeden przebieg z prawdziwym modelem przez F0 dla każdego szablonu z zaakceptowanymi tekstami, z kosztem z dziennika F0,
- wymuszona awaria pobierania (chwilowo błędny adres API w kontenerze): wpis w „Akcjach w tle”, po udanym przebiegu znika.

**Odbiór.** Użytkownik loguje się przez Google. We własnej bazie jego konto powstaje bez uprawnień, więc koordynator prosi o zalogowanie się, a potem ustawia mu `role: "VERIFIED"` w bazie `e2e-*`. Przed odbiorem odnawia token Allegro.

Koordynator przekazuje w jednej wiadomości: adres dev-stacka, listę wątków testowych do przeklikania (wiadomość, dyskusja, reklamacja z odesłaniem i bez), tabelę kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), odstępstwa, drobne decyzje, ryzyka, koszt AI z V1 i listę z §8.

Scalenie do lokalnego `main` dopiero po akceptacji. W tym samym commicie: aktualizacja notatek w `docs/NOTES.md`, których dotyczy F10 („Jedno zamówienie, jeden zwrot wpłaty”). **Wdrożenie na produkcję nie należy do tego zadania.**

## 8. Uruchomienie (robi użytkownik, osobna decyzja)

1. W produkcyjnej aplikacji Allegro AL1 włączyć zakresy `allegro:api:messaging` i `allegro:api:disputes`, potem połączyć konto ponownie (kroki jak w §1, na https://apps.developer.allegro.pl).
2. W panelu Upstash sprawdzić, że plan QStash obejmuje dodatkowy harmonogram (ok. 57 wiadomości dziennie plus propozycje).
3. Wczytać zaakceptowane szablony i zasady do bazy produkcyjnej (`seed-templates.ts`), jednorazowo.
4. Nowych zmiennych środowiskowych nie ma, chyba że F0 je dodał.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne, produkcyjny Firebase, push i wdrożenie; automatyczna wysyłka czegokolwiek do kupującego; wiadomości i decyzje na koncie produkcyjnym Allegro; operacje na ofertach sandboxa i masowe operacje na sandboxie; zapis do wspólnej bazy dev; kopiowanie treści rozmów do bazy, Redis, logów i fixtures; prawdziwe loginy i dane kupujących w repozytorium; zmiana istniejących kolekcji Firestore i kluczy Redis; nowe zależności poza `react-day-picker` dla kalendarza; wywołania modelu poza serwisem F0; zmiana asercji w istniejących testach albo `skip`; `any`; rozszerzanie zakresu. **Nie należą do F10:** automatyczne odpowiedzi, zniesienie limitu jednego zwrotu na zamówienie, tworzenie etykiet zwrotnych w panelu, strona zamówienia (link zostaje nieaktywny), zmiany w F0 i F9 poza zgłoszonymi koordynatorowi.

**Koordynator pyta użytkownika, gdy:** spec i makieta są sprzeczne, API Allegro działa inaczej niż spec §6 i §13 (zwłaszcza punkty z §11 spec), F0 nie daje czegoś, czego F10 potrzebuje, koszt AI w V1 przekracza szacunek ze spec §6, kryterium nie da się spełnić. Pozostali agenci pracują dalej. Decyzje trafiają do spec §14.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: stan każdej części, gałąź, ostatni commit, odpowiedzi użytkownika, otwarte pytania. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F10: obsługa klienta Allegro (wiadomości, dyskusje, reklamacje z propozycjami AI).

Jesteś koordynatorem. Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md oraz
docs/new-version/features/F10-wiadomosci-allegro/implementation.md i spec.md.
Zaakceptowana makieta: mockup/obsluga-d.html w tym samym katalogu.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli któryś z 1–4 nie jest spełniony
(np. F0 albo F9 nie są jeszcze w main), zatrzymaj się i napisz, czego brakuje.
Zakresy Allegro na sandboxie (warunek 4): [zakresy były / dodałem i połączyłem ponownie]

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 (A1, z tekstami
szablonów do mojej akceptacji), czterech agentów równolegle (S1, AI1, U1, P1),
recenzenci i sprawdzenie w aplikacji.

Zgadzam się na:
- uruchamianie agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F10-*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro
  (scripts/dev-stack.sh allegro-token),
- na sandboxie Allegro: odczyt wątków i spraw, zakładanie testowych wątków, dyskusji
  i reklamacji, odpowiedzi, prośby o odesłanie i uznania w tych testowych sprawach,
- wywołania modelu AI przez serwis F0 w ramach jego budżetu dev.

Nie zgadzam się na push, wdrożenie ani scalenie do main bez mojej akceptacji.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Odbiór” w §7.
```
