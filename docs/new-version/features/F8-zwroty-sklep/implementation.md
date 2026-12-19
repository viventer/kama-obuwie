# F8. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-11: plan i makiety zaakceptowane, kodu brak. Refaktor w trakcie etapu 3.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie: [spec.md](spec.md),
2. wygląd i układ: makiety `mockup/klient-d.html` i `mockup/panel-a.html` oraz [mockup-plan.md](mockup-plan.md) §6 i §7,
3. struktura kodu: `docs/architecture.md` i kod w `main`, nie ścieżki ze spec §9,
4. podział pracy: ten plik.

`plan-b.md`, `plan-c.md` i makiety `klient-a`, `klient-b`, `klient-c`, `panel-b`, `panel-c` to odrzucone warianty. Nie wzoruj się na nich.

## 1. Warunki startu

Koordynator sprawdza je, zanim uruchomi pierwszego agenta. Niespełniony warunek 1, 2 albo 5 = stop i informacja dla użytkownika.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Etap 4 refaktoru jest w `main`, razem z modułami `returns`, `orders`, `checkout` i `shipping`. Etapy 5 i 6 nie są potrzebne | `docs/architecture.md` w `main`, katalogi `src/modules/*` i `src/integrations/*` |
| 2 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 3 | Dokumenty F8 są dostępne | jeśli nie ma ich w `main`, scalić gałąź `t3/inpost-returns-plan` do gałęzi F8 |
| 4 | Nikt inny nie zmienia `returns`, `orders` ani integracji P24 i InPost | `git worktree list`, świeże gałęzie |
| 5 | InPost odpowiedział w sprawie dostępu do Returns API, a użytkownik zgodził się na start (decyzja z 2026-12-16) | zapytać użytkownika. Jeśli dostęp jest potwierdzony, ale kluczy jeszcze nie ma, patrz §8 |

**Dlaczego nie wcześniej:** refaktor przenosi do modułów dokładnie te pliki, które zmienia F8. Praca równoległa oznaczałaby pisanie ich dwa razy.

## 2. Pytania na start

Zadaj je **raz, w jednej wiadomości**, pomijając te, na które użytkownik odpowiedział w prompcie. Potem pracuj bez przerywania aż do §7, chyba że zajdzie przypadek z §9.

| # | Pytanie | Rekomendacja |
|---|---|---|
| P1 | Limity prób. Spec §8 ich wymaga, a decyzja A9 z refaktoru mówi „bez limitu żądań” | Limity tylko w formularzu zwrotu. Bez nich ktoś może zasypać cudzą skrzynkę mailami z linkiem i zgadywać numery zamówień |
| P2 | Brak kluczy InPost. Decyzja A5 mówi, że bez wymaganego klucza aplikacja nie startuje | Grupa kluczy Returns API jest opcjonalna do uruchomienia. Bez niej formularz klienta jest niedostępny (404), a reszta działa |
| P3 | Zamówienie wysłane, ale jeszcze nieodebrane. Makieta go nie pokazuje | Pozwolić na zwrot. Spec §3.2 blokuje tylko niewysłane i anulowane |
| P4 | Termin nadania, gdy kod powstał później przez awarię InPost | 14 dni od kodu, jak w makiecie |

## 3. Warianty zrównoleglenia

| | A. Dwie grupy | B. Trzy grupy (rekomendowany) | C. Maksymalny |
|---|---|---|---|
| Agenci piszący kod naraz | 2: klient, panel | 7: serwer 3, klient 2, panel 2 | 10–11, osobny agent na każdy ekran i operację |
| Serwer | każda grupa pisze swój | osobna grupa | osobna grupa |
| Konflikty przy scalaniu | duże: obie grupy zmieniają ten sam serwis zwrotów | małe: każdy plik ma jednego właściciela | średnie: kilku agentów na jednej karcie i formularzu |
| Koszt | najniższy | średni | najwyższy, dużo powtórzonego czytania |
| Czas | najdłuższy | krótki | niewiele krótszy niż B |
| Główna wada | logika pieniędzy powstaje obok ekranów | wymaga dobrej fali 0 | o czasie i tak decyduje scalanie i review |

**Dlaczego B:** podział na klienta i panel nie wystarcza, bo obie strony korzystają z tych samych danych i operacji. Osobna grupa serwerowa usuwa ten konflikt. Wariant C nie skraca fali 0, scalania, review ani Twojego odbioru, a one zajmą większość czasu.

Refaktor ma limit 3–4 agentów piszących naraz. Siedmiu w B ma sens tylko dlatego, że pliki są rozdzielone z góry (§5). Jeśli koordynator nie nadąża ze scalaniem, zaczyna od serwera i po jednym agencie z klienta i panelu, a resztę uruchamia później.

## 4. Przebieg

```
Fala 0  wspólne podstawy             1 agent
Fala 1  serwer  Z1 Z2 Z3   ┐
        klient  K1 K2      ├         7 agentów równolegle
        panel   P1 P2      ┘
Fala 2  scalenie                     koordynator
        review  R1 R2 R3             3 agentów równolegle
        poprawki                     autor każdej części
        sprawdzenie V1 V2            2 agentów równolegle
Fala 3  wybór maili i odbiór         użytkownik
```

Jest jeden koordynator i nie ma kierowników grup. Grupa to wspólny zakres i wspólny recenzent. Dodatkowe piętro agentów tylko przekazywałoby wiadomości.

| Rola | Model | Uwagi |
|---|---|---|
| Koordynator | Opus 5.5 | pisze briefy, scala, uruchamia pełne testy, rozmawia z użytkownikiem. Nie pisze kodu poza konfliktami i drobnymi poprawkami po review |
| Fala 0, Z1, Z2, R1 | Opus 5.5 | dane, dostęp i pieniądze |
| Z3, K1, K2, P1, P2, R2, R3, V1, V2 | Sonnet 5.5 | |

**Gałęzie.** Główna: `feature/F8-zwroty-sklep` od aktualnego `main`. Agenci fali 1: `feature/F8-<część>`, np. `feature/F8-K1`, każdy w osobnym worktree utworzonym **z gałęzi głównej po fali 0**. Agent na początku sprawdza, czy ma pliki z fali 0. Bez push i bez PR.

**Zasoby.** Komputer nie uniesie siedmiu pełnych testów ani siedmiu stacków naraz.

- Agenci fali 1 uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki z `test:int`. Testy `int` po kolei, bo mają wspólną infrastrukturę.
- `npm run check`, build i E2E uruchamia tylko koordynator, po jednym naraz.
- Działa **jeden** dev-stack z własną bazą, na gałęzi głównej. Agenci fali 1 go nie używają. Wygląd sprawdzają V1 i V2, a K1 i P oddają ekrany do podglądu po scaleniu.
- Koordynator sprawdza wolną pamięć Dockera przed `up` (limit opisuje `docs/dev-stack.md`).

## 5. Zakres i własność plików

Ścieżki dopasuj do `main` po refaktorze. Zasada: **jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi.

### Fala 0: podstawy

Powstaje najmniej, ile trzeba, żeby siedmiu agentów mogło pracować bez czekania na siebie.

1. `src/modules/returns/schemas.ts`: zwrot ze sklepu (spec §6), statusy i dozwolone przejścia, powody klienta i powody odrzucenia, wspólny typ wiersza dla Allegro i sklepu, wejścia wszystkich operacji, walidacja numeru konta z sumą kontrolną.
2. Zmiany w `orders`: stan zwrotu wpłaty, data doręczenia, e-mail małymi literami. Ustalić i zapisać, skąd bierzemy datę doręczenia. Skrypt uzupełniający starsze zamówienia, domyślnie tylko podgląd.
3. Działające **odczyty** (`server/queries.ts`) i dane testowe wszystkich stanów z makiet. Dzięki temu ekrany od razu czytają prawdziwą bazę.
4. `server/service.ts` jako cienki plik publiczny, który eksportuje operacje z prywatnych plików: `access`, `submit`, `decision`, `refund`, `shipment`, `maintenance`. Operacje mają ostateczne typy, a w środku błąd „niezaimplementowane”.
5. `actions.ts` w całości, razem z wpisami w macierzy uprawnień. Zwykłe `createAction` wymaga logowania, więc formularz klienta potrzebuje osobnej, publicznej ścieżki: walidacja, limity (P1), bez danych w komunikatach błędów.
6. Typy danych maili i funkcje wysyłki z pustą implementacją.
7. Typy operacji w `integrations/p24` (zwrot) i `integrations/inpost` (zwroty, śledzenie), grupa kluczy w `env` zgodnie z P2, indeksy Firestore.
8. Wspólne komponenty: komunikat w treści (najpierw sprawdzić, czy shadcn Alert już jest) i lista kroków wyniku.
9. Adresy stron i puste strony w routingu, żeby nikt później nie zmieniał wspólnej nawigacji.

**Koniec fali 0:** `npm run check` przechodzi, recenzent R1 sprawdził kontrakty, commit na gałęzi głównej. Późniejsza zmiana kontraktu przechodzi przez koordynatora, który informuje wszystkich, których dotyczy.

**Done on 2026-12-19.** Differences from the list above: `eligibility.ts` and `refund-amount.ts` are in the module root and already work, because the reads and the browser need them too. Reads, rate limits, the guest session and changes of a return (`changeReturn`) also work. Firestore needs no new composite index: every query filters or sorts by one field. Test data: `tests/fixtures/returns.ts`, in a stack `npm run seed-returns`. The guest form is at `/info/returns/form` until the launch.

### Fala 1: serwer

| Agent | Zakres | Pliki |
|---|---|---|
| **Z1. Zgłoszenie i dostęp** | Numer i e-mail, jednorazowy link na 30 minut, limity, jednakowa odpowiedź dla nieznanego e-maila. Zasady z §3.2, 60 dni, ilości, blokada drugiego zgłoszenia. Zapis zwrotu i wywołanie utworzenia kodu. Link zużywa się dopiero po wejściu przeglądarki, nie przy pobraniu adresu przez skrzynkę pocztową | `src/modules/returns/server/{access,submit,session,form-guard,customer-view}.ts`, `src/modules/returns/eligibility.ts`, `src/app/api/returns/**`, `tests/int/returns/{access,submit}.test.ts` |
| **Z2. Pieniądze i decyzje** | Kwota według §4, zwrot w P24, potwierdzenie z P24, pobranie („Wpłata została zwrócona”), stan magazynowy, dokument zwrotu, wstrzymanie, odrzucenie, wyjście z „Wymaga sprawdzenia” | `src/modules/returns/server/{refund,decision,documents,pdf,order-lines}.ts`, `src/modules/returns/server/allegroReturns.ts` (only the document, for B-009; the rest of the old Allegro flow stays), `src/modules/returns/{refund-amount,result-steps}.ts`, `src/integrations/p24/{refund,client}.ts`, `src/app/api/p24/refund/route.ts`, `src/modules/orders/store-refund.ts`, `src/modules/orders/server/storeReturns.ts`, `src/modules/offers/server/availability.ts`, `tests/int/returns/{store-refund,decision}.test.ts` |
| **Z3. InPost i zadania cykliczne** | Utworzenie zwrotu z kodem, nowy kod, śledzenie po 10 numerów, obie paczki po nowym kodzie, wygasanie, „Odśwież statusy”, cron 12:00, 14:00 i 16:00 czasu polskiego, usuwanie numeru konta po 30 dniach | `src/modules/returns/server/{shipment,maintenance,refresh-state}.ts`, `src/integrations/inpost/{returns,tracking}.ts` and a new client beside them, `src/app/api/jobs/returns-refresh/route.ts`, `tests/int/returns/{shipment,maintenance}.test.ts` |

Z2 wpisuje identyfikator żądania do bazy **przed** wywołaniem P24. Z3 nie ponawia utworzenia kodu po braku odpowiedzi. `defineJob` wypadł z refaktoru, więc cron to zwykły route, jak obecne zadanie zamówień Allegro.

### Fala 1: strona klienta

| Agent | Zakres | Pliki |
|---|---|---|
| **K1. Formularz** | Wszystkie ekrany `klient-d.html` poza „Zwroty” i „E-maile”: potwierdzenie zamówienia, brak numeru, wybór zamówienia, produkty z podsumowaniem, kod nadania i wszystkie stany z przełącznika makiety | `src/app/(store)/info/returns/form/**`, `src/modules/returns/components/store/*` |
| **K2. Maile i treści** | Osiem maili: link, potwierdzenie z kodem, potwierdzenie bez kodu (awaria InPost), nowy kod, wstrzymanie, odrzucenie, wpłata zwrócona, wpłata zwrócona w niższej kwocie. Odrzucenie ma wersję bez pytania o paczkę (§3.5). **Trzy wersje treści każdego maila do wyboru.** Do tego ekran „Zwroty” i propozycja zmian regulaminu z §9 | `src/modules/returns/server/emails.ts`, `src/modules/returns/emails/*` (new), and on the separate branch `feature/F8-uruchomienie`: `src/app/(store)/info/{returns,regulations}/page.tsx` |

### Fala 1: panel administracyjny

| Agent | Zakres | Pliki |
|---|---|---|
| **P1. Lista** | Wspólna tabela, filtry źródła i statusu, „Do zrobienia”, „Odśwież statusy”, ostrzeżenie przy awarii Allegro, kafelek na pulpicie. Trzy zastane błędy z końca spec §9, najpierw potwierdzone testem albo w aplikacji | `src/modules/returns/components/panel/list/*`, `src/modules/returns/components/tables/*`, `src/modules/returns/server/rows.ts`, `src/modules/returns/{constants,return-tabs}.ts`, `src/modules/stats/**` (dashboard tile) |
| **P2. Karta zwrotu** | Szczegóły, zatwierdzenie z kwotą i stanem na parę, pobranie, błędy i ponawianie, historia, wstrzymanie, odrzucenie, nowy kod | `src/modules/returns/components/panel/card/*`, `src/modules/returns/components/ResultSteps.tsx` |

P1 and P2 share one thing: the open store return is in the address, `/admin-panel/returns?return=<id>`. P1 links to it, P2 closes the card by removing it.

**Frozen contract (wave 0), changed only through the coordinator:** `src/modules/returns/{schemas,status,bank-account,actions,refund-method}.ts`, `src/modules/returns/server/{service,queries,return-document,not-implemented,allegroRefunds,refund-attempt}.ts`, `src/modules/orders/schemas.ts`, `src/modules/orders/server/{queries,service,createOrder}.ts`, `src/modules/offers/server/service.ts`, `src/app/admin-panel/(sale)/returns/page.tsx`, `src/server/**`, `tests/fixtures/**`, `tests/drivers/**`, `tests/support/**`, `tests/int/auth-matrix/policy.ts`, `tests/int/returns/{store-returns,refund}.test.ts`, `tests/unit/modules/returns/store-returns.test.ts`, `scripts/**`, `package.json`. Every file has exactly one owner, and a file on no list belongs to nobody: ask the coordinator. What each operation does, guarantees and refuses is in the comment above it in `server/*.ts`.

**Test stand-ins, ready for everybody:** P24 refunds in `tests/drivers/fakeP24Refunds.ts` (`fake.p24Refunds`, a payment is an entry of `fake.sessions` with status 2; signed notifications: `refundNotification` and `postP24Refund` in `tests/drivers/p24.ts`), the InPost Returns and Tracking API in `tests/drivers/fakeInpostGlobal.ts` (`fake.inpostGlobal`, keys: `connectFakeInpostGlobal` in `tests/drivers/returns.ts`). Each has its own modes.

### Brief dla każdego agenta

Agent zaczyna bez wiedzy z rozmowy, więc brief zawiera:

- cel i zakres z tabel wyżej, pliki dozwolone i zakazane,
- co przeczytać: główny `AGENTS.md`, `docs/new-version/AGENTS.md`, właściwe sekcje `docs/NOTES.md`, `spec.md` w całości, ten plik, a agenci ekranów także swoją makietę z CSS i JS oraz `plan-d.md` albo `plan-a.md`,
- kryteria akceptacji ze spec §10, za które odpowiada, i test do każdego z nich,
- polecenia testów z §4,
- zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania,
- format odpowiedzi: gałąź i commit, co zrobione, wyniki testów, odstępstwa, pytania.

Makieta to wzór wyglądu i treści, a nie kodu. Ekrany budujemy z `components/ui` i istniejących komponentów sklepu i panelu. Teksty na ekranach bierzemy z makiety.

## 6. Scalenie, review i sprawdzenie

**Scalanie** po kolei: Z1, Z2, Z3, K2, K1, P1, P2. Po każdej części `typecheck` i `test:unit`, a po ostatniej pełne `npm run check`. Potem nie może zostać żadne „niezaimplementowane” poza §8.

**Review** (recenzent nie pisał kodu, który sprawdza):

| | Zakres |
|---|---|
| R1 | Serwer: podwójny zwrot, dwa równoczesne kliknięcia, suma zwrotów do wpłaty, częściowe porażki, podpis powiadomień, wyciek danych zamówień, numer konta w logach i mailach |
| R2 | Klient: zgodność z makietą D i spec §3, teksty, dostępność, telefon, brak danych w komunikatach błędów |
| R3 | Panel: zgodność z makietą A i spec §3.3–§3.5, uprawnienia, brak zmian w zwrotach Allegro poza zamierzonymi |

**Sprawdzenie w aplikacji** na jednym dev-stacku z własną bazą. V1 przechodzi klienta na 390 px i 1366 px, V2 panel na 1366 px i 1920 px. Porównują każdy stan z przełącznika makiety i odhaczają kryteria ze spec §10 z dowodem: test, zrzut ekranu albo zapis z bazy. Żeby nie psuć sobie danych, pracują na osobnych zamówieniach.

Strona „Zwroty” i regulamin są na gałęzi `feature/F8-uruchomienie`. V1 sprawdza je na końcu, po przełączeniu stacka na tę gałąź z dołączonym aktualnym kodem F8.

Obowiązkowo na prawdziwych sandboxach:

- zakup w P24, zwrot części, zwrot reszty z dostawą i próba zwrotu ponad wpłatę,
- dwa równoczesne zatwierdzenia tego samego zwrotu,
- pytania o P24 ze spec §11: saldo i zwroty zrobione ręcznie,
- z kluczami InPost: utworzenie kodu, drugi kod do tego samego zamówienia, kody zdarzeń śledzenia.

## 7. Odbiór

Koordynator przekazuje użytkownikowi w jednej wiadomości:

1. adres dev-stacka i krótką listę rzeczy do przeklikania, osobno dla klienta i panelu,
2. maile do wyboru, po trzy wersje, w podglądzie,
3. tabelę kryteriów ze spec §10: spełnione, niespełnione, niesprawdzone i dlaczego,
4. odstępstwa od makiet i spec, drobne decyzje, ryzyka,
5. listę do uruchomienia z §8.

Scalenie do lokalnego `main` dopiero po akceptacji. Po nim aktualizacja `docs/NOTES.md` i usunięcie notatek, które F8 dezaktualizuje.

**Wdrożenie na produkcję nie należy do tego zadania.**

## 8. Bez kluczy InPost

| Część | Bez kluczy |
|---|---|
| Z3, klient API | Powstaje według [specyfikacji API](https://developers.inpost-group.com/openapi/returns-v1.json), z testami na lokalnym serwerze. **Niesprawdzony z InPost** i tak opisany w podsumowaniu |
| K1, kod nadania | Gotowy, sprawdzony na danych testowych |
| Panel i zwroty P24 | Bez ograniczeń |
| Gałąź `feature/F8-uruchomienie` | Gotowa, nie scalana |

Po otrzymaniu kluczy wystarczy jeden agent: testy na środowisku testowym InPost i poprawki w Z3.

**Uruchomienie** (osobna decyzja użytkownika): klucze produkcyjne, harmonogram crona, skrypt uzupełniający zamówienia na produkcji, scalenie `feature/F8-uruchomienie` po sprawdzeniu tekstów przez prawnika, ukrycie sklepu na szybkiezwroty.pl, dokończenie starych zwrotów w panelu InPost.

## 9. Zakazy i kiedy zapytać

**Zakazy:**

- klucze produkcyjne, produkcyjny Firebase, push i wdrożenie,
- wspólna baza dev: F8 zmienia dane zamówień, więc tylko własna baza stacka,
- masowe operacje na sandboxach Allegro i P24,
- ręczna zmiana asercji w istniejących testach albo `skip`, żeby test przeszedł,
- nowe zależności, `any`, komponenty klienckie bez potrzeby,
- dane klientów i numery kont w logach,
- rozszerzanie zakresu. Zwrot wpłaty przy anulowaniu zamówienia, druga wpłata w P24, reklamacje i wymiany to **nie** F8. Z2 pisze zwrot w `integrations/p24` tak, żeby późniejsza funkcja mogła go użyć, ale nic ponadto.

**Koordynator pyta użytkownika, gdy:**

- spec i makieta są sprzeczne,
- trzeba zmienić przepływ, dane w Firestore poza spec §6, uprawnienia albo zasady pieniędzy,
- P24 lub InPost działa inaczej, niż zakłada spec,
- kryterium ze spec §10 nie da się spełnić.

Pozostali agenci pracują dalej, jeśli pytanie ich nie dotyczy. Decyzje użytkownika trafiają do spec §12.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: odpowiedzi z §2, stan każdej części, gałąź, ostatni commit, otwarte pytania. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F8: zwroty ze sklepu, stronę klienta i panel administracyjny.

Jesteś koordynatorem. Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md oraz
docs/new-version/features/F8-zwroty-sklep/implementation.md i spec.md. Jeśli nie masz
katalogu F8-zwroty-sklep, weź go z gałęzi t3/inpost-returns-plan.

Pracuj dokładnie według implementation.md, wariant B: fala 0, potem siedmiu agentów
równolegle (serwer Z1–Z3, klient K1–K2, panel P1–P2), potem recenzenci i sprawdzenie
w aplikacji. Jeśli refaktor nie jest jeszcze skończony (§1), zatrzymaj się i napisz,
czego brakuje.

Zgadzam się na:
- uruchamianie agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F8-*,
- jeden dev-stack z własną bazą (devbucket up),
- testowe zakupy i zwroty w sandboxie Przelewy24 oraz testowe zwroty InPost.

Nie zgadzam się na push, wdrożenie ani scalenie do main bez mojej akceptacji.

Pytania z §2: przyjmij rekomendacje.
Klucze InPost: sprawdź w .env.dev. Jeśli ich nie ma, pracuj według §8.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje §7.
```
