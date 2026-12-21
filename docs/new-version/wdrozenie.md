# Wdrożenie nowej wersji: etapy, wątki i stan

Kolejność zaakceptowana przez użytkownika 2026-12-14. Ten plik jest jedyną pamięcią orkiestratora: wątek orkiestratora można w każdej chwili zamknąć i otworzyć nowy z promptem z §8, a on odtworzy stan z §7.

Katalog funkcji: [plan.md](plan.md) §5. Zasady pracy agentów: [AGENTS.md](AGENTS.md).

## 1. Wątki

Trzy poziomy. Użytkownik rozmawia z poziomem 1 i 2, nigdy nie musi uruchamiać poziomu 3.

| Poziom | Kto | Model | Gdzie pracuje | Co robi | Czego nie robi |
|---|---|---|---|---|---|
| 1 | **Orkiestrator**, jeden wątek na całe wdrożenie | Opus 5.5 | główny checkout (`main`) | pilnuje kolejności i warunków startu, uruchamia wątki poziomu 2 z gotowym promptem, zbiera „co czeka na użytkownika”, scala do `main` po akceptacji, prowadzi §7 | nie pisze kodu ani spec, nie odpowiada za użytkownika na pytania wątków |
| 2 | **Wątek funkcji**: koordynator wdrożenia, projektant albo badacz | Opus 5.5 | własny worktree i gałąź | koordynator: dzieli pracę według `implementation.md`, uruchamia subagentów, scala ich gałęzie, przygotowuje odbiór. Projektant: prowadzi projekt z użytkownikiem (formularze z pytaniami). Badacz: sprawdza coś bez użytkownika i zapisuje wynik | nie scala do `main` |
| 3 | **Subagenci** koordynatora | kod: Sonnet 5.5, reszta: Opus 5.5 (§2) | własny worktree | jedna część z `implementation.md` | nie rozmawiają z użytkownikiem |

**Dlaczego jeden orkiestrator, a nie jeden wątek na wszystko.** Wątek, który sam projektuje i koduje kilka funkcji, po kilku dniach traci szczegóły przy streszczaniu kontekstu, a pytania z różnych funkcji mieszają się w jednej rozmowie. Tu każda funkcja ma swój wątek z pełnym kontekstem, a orkiestrator trzyma tylko stan w tym pliku. Gdy jego rozmowa robi się długa, zaczynasz nowy wątek tym samym promptem.

**Jak orkiestrator uruchamia wątki.** `t3_thread_launch` z `modelSelection` Opus 5.5, `workspaceStrategy: worktree` od lokalnego `main` (`startFromOrigin: false`, bo `main` nie jest wypychany) i gałęzią z §3. Wątek dostaje prompt z §6 i ma tytuł `<ID> · <rodzaj>`, np. `F9 · wdrożenie`. Link do każdego nowego wątku orkiestrator wpisuje do §7 i podaje użytkownikowi.

**Jak koordynator uruchamia subagentów.** `delegate_task` z `isolation: worktree` i `target.model` według §2, jeden subagent na część z `implementation.md`. Subagent dostaje brief według „Brief dla każdego agenta” z `implementation.md` danej funkcji.

**Gdzie padają pytania.** W wątku, który ich potrzebuje, formularzem. Orkiestrator na „Status” pokazuje, które wątki czekają na odpowiedź, z linkami.

## 2. Modele

| Praca | Model |
|---|---|
| pisanie kodu i testów | Sonnet 5.5 |
| orkiestracja, koordynacja, projekt, spec, badania, review, weryfikacja w aplikacji | Opus 5.5 |

Wyjątek, który zostaje z zaakceptowanych `implementation.md`: kod, w którym błąd oznacza podwójną opłatę albo utratę danych, pisze Opus. To części oznaczone tam jako Opus: kontrakty fali 0 (A1) w każdej funkcji, silnik F9 (S1) i włączanie wyróżnień w F7 (S3). Nowe `implementation.md` oznaczają takie części tak samo i uzasadniają je jednym zdaniem.

## 3. Wspólne zasady

**Gałęzie.** Wdrożenie: `feature/<ID>-<nazwa>`, subagenci `feature/<ID>-<część>`. Projekt i badania: `docs/<ID>-<nazwa>`. Bez push i bez PR. Do `main` scala tylko orkiestrator, po akceptacji użytkownika, po jednej gałęzi naraz, a po każdym scaleniu `npm run check` na `main`. Gałąź, która nie jest aktualna względem `main`, najpierw scala `main` do siebie (robi to jej wątek).

**Zasoby maszyny.**
- Docker ma limit ok. 12 GB, a komputer 31 GB bez swapu. 2026-12-15 system ubił Dockera z braku pamięci, gdy obok dwóch stacków działał skrypt `obrobka.py` (13 GB). Przed ciężkim poleceniem sprawdź `free -m`. **At most two worktree stacks at once next to `main`** (owner, 2026-12-19), E2E in only one at a time, under `flock /tmp/kama-heavy.lock`. Before `devbucket up` the coordinator checks `devbucket status --all` and asks the orchestrator when two worktree stacks are already running. Since 2026-12-19 stacks run on DevBucket (`docs/dev-stack.md`).
- Ciężkie polecenia (`typecheck`, `build`, `check`, testy int) przez `flock /tmp/kama-heavy.lock`.
- `TEST_SLOT` is required and different for every agent. Orkiestrator przydziela koordynatorom zakresy: F9 0–3, F0 4–5, F7 6–9, F1 10–13, pozostałe 14–15 (zakresy zwalniają się po scaleniu funkcji).

**Wspólny sandbox Allegro.**
- Każdy wątek tworzy tylko własne oferty testowe z przedrostkiem `[TEST <ID>]` w tytule i kończy je po testach.
- Bez operacji masowych i bez synchronizacji ofert (`docs/NOTES.md`).
- Testy, które zmieniają stan cudzych ofert, są zabronione.

**Odbiór przez użytkownika.** Najwyżej dwie funkcje naraz czekają na odbiór. Koordynator, który kończy jako trzeci, czeka z przygotowaniem stacku do odbioru.

**Reguły właściciela** (wpisywane do każdego briefu): mało testów i jak najmniej atrap; kod, komentarze i tytuły testów po angielsku, dokumenty i odpowiedzi po polsku; bez GitHub Actions; Node 22; istotne decyzje należą do użytkownika ([AGENTS.md](AGENTS.md) §1).

**Produkcja.** Wdrożenie na produkcję nie należy do żadnego wątku. Wyjątek do wdrożenia F12 (3H): zmiana samych zasad AI działającej już funkcji według poprzedniej spec F12 §4 (`git show ec04a8de:docs/new-version/features/F12-instrukcje-ai/spec.md`), po „wdróż” użytkownika w tym wątku. Po wdrożeniu F12 zasady stylu zmienia się w panelu, a wyjątek trzeba usunąć. Orkiestrator scala potem taką gałąź do `main`. Orkiestrator na polecenie „Produkcja” przygotowuje listę: co weszło do `main` od ostatniego wdrożenia, nowe klucze i zmienne, uprawnienia Allegro, skrypty danych, harmonogramy QStash. Dopiero po wyraźnym „tak” scala `main` do `production` commitem scalającym: `production` ma własne commity scalające, więc fast-forward się nie uda. Przedtem sprawdza, że drzewo po scaleniu jest identyczne z `main`. Bez `--force`.

## 4. Krótkie polecenia do orkiestratora

| Polecenie | Co się dzieje |
|---|---|
| `Dalej` | orkiestrator czyta §7 i wątki, uruchamia wszystko, czego warunki startu są spełnione, i pokazuje status |
| `Status` | tabela: trwa, czeka na Ciebie (z linkami), zablokowane i dlaczego, następne do uruchomienia |
| `Akceptuję <ID>` | scalenie gałęzi do `main`, `npm run check`, aktualizacja §7 i `plan.md`, zwolnienie stacku i slotów, uruchomienie tego, co czekało na tę funkcję |
| `Poprawki <ID>: …` | orkiestrator przekazuje treść do wątku funkcji (`t3_thread_send`) |
| `Wstrzymaj <ID>` / `Wznów <ID>` | przerwanie albo wznowienie wątku, wpis w §7 |
| `Produkcja` | lista z §3 „Produkcja” i pytanie o zgodę |

Etapy nie są sztywną granicą: pozycja startuje, gdy spełni swój warunek z §5. Kolejność etapów mówi, czego pilnować najpierw.

## 5. Etapy

### Etap 0: porządki (zrobione w wątku planowania 2026-12-14)

- Do gałęzi z tym planem scalone dokumenty F1 (`t3/offer-creation-ux-flow`), F6 (`t3/allegro-automated-shoe-sets`) i rabatów (`t3/automate-allegro-discounts`). `HANDOFF.md` z F1 usunięty, jego „następne kroki” są w etapie 1.
- Worktree `t3/allegro-ai-support-ux` ze starym szkicem F10 usunięty.
- **Zostaje:**
  - dokumenty F10 są niezacommitowane w worktree `t3/allegro-ai-messaging-ux`. Commit robi wątek F10 (1L), zanim pójdzie dalej. Wpis F10 w `plan.md` jest już w tym planie: przy scaleniu zostaje wersja z `main`.

### Etap 1: F9 w kodzie, projekt wszystkiego, co potrzebne do F0–F5 i F10

| # | Wątek | Rodzaj | Start | Wynik |
|---|---|---|---|---|
| 1A | F9 · wdrożenie | koordynator | od razu | F9 gotowe do odbioru według `F9/implementation.md` |
| 1B | F1 · przegląd logiki | badacz, bez użytkownika | od razu | `features/F1-wystawianie/przeglad-logiki.md` według spec F1 §7, na kodzie po refaktorze (`src/modules/offers`, `src/integrations/allegro`). Ścieżki ze spec są sprzed refaktoru |
| 1C | F1b · próba skryptu | badacz | od razu, zdjęcia są wskazane | `features/F1b-usuwanie-tla/proba.md`: skrypt właściciela na naszych zdjęciach, co poprawić, wykonalność w TypeScript, czas i pamięć na zdjęcie, licencje. Bez płatnych usług |
| 1D | F5 · porównanie modeli zdjęć | – | **odwołane przez użytkownika 2026-12-15** | F5 zaczyna z modelem obrazów OpenAI, jakość ocenia użytkownik na produkcji i w razie potrzeby zmienia model ([plan.md](plan.md) §9) |
| 1E | F0 · projekt | projektant | od razu, **pierwszy w kolejce użytkownika** | spec F0 (DoR) i `implementation.md` |
| 1F | F1 · domknięcie projektu | projektant | po 1B | spec F1 (DoR): P7–P13, wynik przeglądu, zmiany z F9 spec §11, aktualne ścieżki, pola P7 i P8 w makiecie D. `implementation.md` z dwoma częściami: **K1** publikacja na serwerze przez F9 (spec F1 §13 krok 1) i **K2** reszta (kroki 2–6) |
| 1G | F1b · projekt | projektant | po 1C i 1F | spec F1b (DoR) i `implementation.md` |
| 1H | F2 · projekt | projektant | po 1E i 1F | spec F2, `implementation.md` |
| 1I | F3 · projekt | projektant | po 1H | spec F3, `implementation.md` |
| 1J | F4 · projekt | projektant | po 1I | spec F4, `implementation.md` |
| 1K | F5 · projekt | projektant | po 1J | spec F5, `implementation.md`. Model obrazów OpenAI z AI Gateway (rodzina `openai/gpt-image-*`), zmieniany w konfiguracji bez zmian w kodzie funkcji. Spec ustala konkretny model, rozmiar i jakość tak, żeby obraz kosztował najwyżej ok. 0,10 USD. W dev bez oceny jakości zdjęć |
| 1L | F10 · makieta | istniejący wątek F10 | od razu (najpierw commit dokumentów) | makieta zaakceptowana, spec DoR, `implementation.md` |

**Równolegle:** 1A, 1B i 1C pracują bez użytkownika obok siebie. Wąskim gardłem jest użytkownik, dlatego wątki projektowe idą w kolejności 1E → 1F → 1G → 1H → 1I → 1J → 1K → 1L, a **najwyżej dwa naraz czekają na odpowiedzi**. Gdy jeden czeka na pracę agenta (np. budowę makiety), orkiestrator może uruchomić następny.

**F2–F5 jako osobne wątki**, bo każda ma inną makietę pól i inne prompty. Zależą od F0 (komponent „propozycja AI”, limity) i od danych wersji roboczej z F1, stąd start po 1E i 1F.

**Wyjście z etapu:** F9 w `main` po odbiorze. Spec F0, F1, F1b, F2–F5 i F10 ze statusem „gotowa do implementacji” i z `implementation.md` z promptem w §11, scalone do `main`.

### Etap 2: F0, F7 i publikacja F1 w kodzie, projekt F6 i F11

| # | Wątek | Rodzaj | Start | Wynik |
|---|---|---|---|---|
| 2A | F0 · wdrożenie | koordynator | F9 w `main`, spec F0 gotowa | serwis AI, limity, dziennik, komponent propozycji |
| 2B | F7 · wdrożenie | koordynator | F9 w `main` | F7 według `F7/implementation.md`. Odpowiedzi na Q1–Q3 z jego §2 orkiestrator zbiera od użytkownika przy starcie |
| 2C | F1 · K1 publikacja | koordynator | F9 w `main`, spec F1 gotowa | publikacja modelu na serwerze jako akcja F9, jedna oferta na element, identyfikator zapisany od razu. Obecny formularz wystawiania korzysta już z nowej publikacji |
| 2D | F6 · domknięcie projektu | projektant | od razu w etapie 2 | testy na sandboxie ze spec F6 §6, dostosowanie do [AGENTS.md](AGENTS.md) §6 (bez własnego ekranu „Wynik”), `implementation.md` |
| 2E | F11 · projekt rabatów | projektant | od razu w etapie 2 | spec w `features/F11-rabaty-ilosciowe/` z dawnego planu rabatów (usunięty), nocne zadanie jako zadanie automatyczne F9, test na sandboxie (etap 1 planu), `implementation.md` |
| 2F | F12 · projekt instrukcji AI | projektant | od razu (dodane 2026-12-16 na polecenie użytkownika) | decyzja, czy zasady dla AI zmienia się w panelu czy w kodzie, potem spec. Minimalny kontrakt w F0 ustalony przed startem 3C–3F |

**Kolizje i jak je rozwiązać:**
- **F7 i K1** dotykają ofert. Właścicielem `src/modules/offers` i istniejących plików `src/integrations/allegro` jest K1. F7 dodaje tylko nowe pliki (`integrations/allegro/promotions.ts`, `promo-options.ts`, moduł `promotions`). Odczyt, którego F7 potrzebuje z modułu ofert, zamawia przez orkiestratora u K1. Warunek 3 z `F7/implementation.md` §1 jest przez to złagodzony: orkiestrator mówi o tym koordynatorowi F7 w prompcie.
- Wspólne drobne pliki: menu panelu (`AppSidebar.tsx`), `tests/int/auth-matrix/policy.ts`, `src/server/env.ts`, `package.json`, `components/ui`. Konflikty rozwiązuje gałąź scalana jako druga.
- Trzy wdrożenia naraz, ale dwa dev-stacki: F0 nie ma własnego ekranu i większość sprawdzi testami, więc dostaje stack ostatni.
- Sandbox: F7 (do 3 ofert), K1 (publikacja testowych modeli), F6 i F11 (ok. 12 ofert). Każdy na swoich ofertach (§3).

**Wyjście z etapu:** F0, F7 i K1 w `main` po odbiorze. Spec F6 i F11 gotowe.

### Etap 3: wystawianie (F1 K2, F1b, F2–F5) i F6

| # | Wątek | Rodzaj | Start | Wynik |
|---|---|---|---|---|
| 3A | F1 · K2 wystawianie | koordynator, **właściciel całego wystawiania** | K1 w `main` | wersje robocze, import, lista, karta modelu, wystawienie z wynikiem, nowy kolor, stan 0. Gałąź `feature/F1-wystawianie` |
| 3B | F1b · wdrożenie | koordynator | po fali 0 w 3A i potwierdzeniu ustaleń z F1b `implementation.md` §6 przez koordynatora 3A; ekran po fali 1. Trzy `TEST_SLOT` | usuwanie tła w tle, wersje zdjęcia, podmiana |
| 3C | F2 · wdrożenie | koordynator | po fali z kartą modelu w 3A, F0 w `main` | parametry z AI |
| 3D | F3 · wdrożenie | koordynator | jak 3C | tytuły z AI |
| 3E | F4 · wdrożenie | koordynator | po scaleniu 3D (skrypt `ai-try`) | opisy z AI |
| 3F | F5 · wdrożenie | koordynator | po scaleniu 3B oraz 3C albo 3D, płatne kredyty AI Gateway (kupuje użytkownik, ok. 10 USD). Dwa `TEST_SLOT`, inne niż 3E. Tylko F5 zmienia silnik F0 | zdjęcia z AI |
| 3G | F6 · wdrożenie | koordynator | spec F6 gotowa, F7 w `main` | zestawy obuwia, publikacja przez F9 |

**Jak to złożyć.**
- 3B–3F wychodzą z gałęzi `feature/F1-wystawianie`, nie z `main`, i do niej są scalane przez koordynatora 3A. 3A jest jedynym właścicielem karty modelu. F2–F5 są właścicielami tylko swoich etapów karty (komponent etapu, akcje AI, prompty) i miejsca na AI, które daje K2.
- Do `main` trafia całe wystawianie naraz, po jednym odbiorze przez użytkownika (zrezygnowano z osobnego testu F1 bez AI, plan.md §9).
- F2 i F3 mają wspólnych pięć plików, w których każda tylko dopisuje swoje linie: `src/server/ai/models.ts`, `src/modules/ai/server/tasks.ts`, `src/modules/drafts/server/service.ts`, `src/modules/drafts/actions.ts`, `tests/fixtures/ai/prompts.lock.json`. Konflikt rozwiązuje gałąź scalana jako druga, `TEST_SLOT` osobne.
- Prompty F2–F5 mają układ z F12 §3. Skrypt `scripts/ai-try.ts` buduje 3D (F3) w fali 0, a 3E (F4) go używa, więc 3E czeka na 3D.
- **Najwyżej dwie funkcje AI naraz** (3C i 3D, potem 3E i 3F). Więcej obciąża odbiór i dev-stack bez zysku na czasie.
- 3G (F6) idzie obok, we własnym module, z `main`. Dev-stack: jeden dla wystawiania, drugi dla F6.

**Wyjście z etapu:** wystawianie i F6 w `main` po odbiorze, decyzja o produkcji.

### Etap 4: F8, F10 i F11

| # | Wątek | Rodzaj | Start | Uwagi |
|---|---|---|---|---|
| 4A | F8 · wdrożenie | koordynator | po odpowiedzi InPost i zgodzie użytkownika | według `F8/implementation.md` |
| 3H | F12 · wdrożenie | koordynator | wystawianie razem z F5 w `main` (F12 `implementation.md` §1). Dwa `TEST_SLOT`. U1 pisze Grok 4.7 przez `delegate_task` (dostawca `cursor`), wybór użytkownika. Do `production` dopiero po wystawianiu, osobnym wdrożeniem | strona zasad AI, zasady stylu w Firestore `aiRules`, przepięcie zadań F2–F5, `rulesVersion` w silniku F0 |
| 4B | F10 · wdrożenie | koordynator | F0, F9 i F12 w `main` | wymaga zakresów `allegro:api:messaging` i `allegro:api:disputes` (F10 spec §11) |
| 4C | F11 · wdrożenie | koordynator | F9 i F7 w `main` | przejęcie obecnych rabatów na produkcji to osobna decyzja |

**Kolizje:** F8 zmienia moduł `returns`, a F10 tylko otwiera istniejący formularz zwrotu wpłaty, więc F10 nie zmienia `returns`. F11 nie używa `getAllAllegroOffers` (plan F11, „Ryzyka”), może użyć ścisłego pobierania ofert z F7. Trzy wdrożenia, dwa stacki, dwa odbiory naraz: kolejność odbioru F11 → F10, a F8 po odpowiedzi InPost.

**F8 czeka na InPost** (decyzja użytkownika 2026-12-16). Prośba o dostęp wysłana 2026-12-16. Bez odpowiedzi do 2026-12-23: ponowić przez formularz wsparcia i opiekuna handlowego. W połowie stycznia 2027 użytkownik wybiera drogę zastępczą. Inne funkcje na F8 nie czekają.

## 6. Prompty dla wątków

Orkiestrator wypełnia `<…>` i dokleja **stopkę**.

**Koordynator wdrożenia** (gdy funkcja ma gotowy prompt w `implementation.md` §11, używa go i dokleja stopkę):

```text
Wdróż <ID> <nazwa>. Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1).
Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3
oraz spec.md i implementation.md w docs/new-version/features/<katalog>/.
Pracuj według implementation.md: warunki startu, pytania na start (zadaj je raz, razem),
fale, review, sprawdzenie w aplikacji, odbiór.
```

**Projektant:**

```text
Dokończ projekt <ID> <nazwa> do statusu „gotowa do implementacji”.
Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md (§1 i §3), docs/new-version/plan.md,
docs/new-version/wdrozenie.md §1–§3 i wszystko w docs/new-version/features/<katalog>/.
Użyj skilla ux-plan. Pytania zadawaj formularzem, małe decyzje zbierz w jedną listę domyślnych.
Do zrobienia: <lista z §5 dla tej pozycji>.
Wynik: spec spełniająca Definition of Ready, zaakceptowana makieta (jeśli funkcja ma ekran)
i implementation.md w układzie jak features/F9-akcje-w-tle/implementation.md: warunki startu,
pytania na start, warianty zrównoleglenia z rekomendacją, fale, własność plików, kontrakty,
scalenie i odbiór, prompt w §11. Modele według wdrozenie.md §2.
Kodu aplikacji nie zmieniasz. Commit na swojej gałęzi, do main scala orkiestrator.
```

**Badacz:**

```text
Zbadaj <temat> dla <ID>. Bez rozmowy o decyzjach: zbierz fakty i zapisz je w <plik>.
Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md i <dokumenty>.
Kodu aplikacji nie zmieniasz. Płatne wywołania tylko w limicie: <kwota>. Gdy go zabraknie, przerwij i zapytaj.
Na końcu: wnioski w 10 punktach, pytania do użytkownika z rekomendacją, commit na swojej gałęzi.
```

**Stopka** (do każdego promptu):

```text
Kontekst wdrożenia (wdrozenie.md): etap <N>, gałąź <gałąź>, TEST_SLOT <zakres>.
Równolegle pracują: <wątki i ich pliki>. Pliki, których nie zmieniasz: <lista z §5>.
Zgadzam się na: subagentów w osobnych worktree (kod Sonnet 5.5, reszta Opus 5.5, wyjątki z §2),
lokalne commity i scalanie na swoich gałęziach, jeden dev-stack z własną bazą (najwyżej dwa naraz oprócz `main`
na maszynie, sprawdź devbucket status --all), testowe oferty na sandboxie Allegro według wdrozenie.md §3.
Nie zgadzam się na: push, PR, scalenie do main, wdrożenie, operacje masowe na wspólnej bazie
i sandboxie. Mało testów, jak najmniej atrap. Kod po angielsku, odpowiedzi po polsku.
Istotne decyzje spoza spec należą do mnie: zbieraj pytania i zadawaj je razem.
Na koniec: co zrobione, jak to sprawdzić, odstępstwa, drobne decyzje, ryzyka.
```

## 7. Stan

Aktualizuje orkiestrator po każdej zmianie. Kolumna „Wątek” zawiera link.

| # | Pozycja | Stan | Wątek | Gałąź | Czeka na |
|---|---|---|---|---|---|
| 0 | porządki | zrobione, w `main` | wątek planowania | – | – |
| 1A | F9 · wdrożenie | zrobione, odebrane i w `main` 2026-12-15 (`2d9bb264`, `npm run check` zielone). Stack zatrzymany, sloty 0–3 wolne. Przed produkcją: F9 `implementation.md` §8 (Eviction w Upstash) | [F9 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:621a09ac48876e57c30bd2309fbb20dd538c110c08f8f2add8992903fa683323) | scalone | – |
| 1B | F1 · przegląd logiki | zrobione, w `main` 2026-12-15 | [F1 · przegląd logiki](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:05f8c310700ccfea2d8376229a5a32a0e165bf2ca47156c12f074634f9745eb5) | scalone | – |
| 1C | F1b · próba skryptu | zrobione, w `main` 2026-12-16 (`b88045e3`) z decyzjami użytkownika: BEN3, osobna usługa Cloud Run | [F1b · próba skryptu](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:fe47ecb9912d9f411a65126fed5a53596f2eaec74c9600f59c2d5c3d46439023) | scalone | – |
| 1D | F5 · porównanie modeli zdjęć | odwołane 2026-12-15, zastępuje je ocena na produkcji | – | – | – |
| 1E | F0 · projekt | zrobione, w `main` 2026-12-15 razem z decyzjami D11 i D12 | [F0 · projekt](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:cbc5f1ec59f0d822f43f0c19702dc9814492de6953d44a7300a2dc24b64faf77) | scalone | – |
| 1F | F1 · domknięcie projektu | zrobione, w `main` 2026-12-15 (`f4753ce4`). Spec i makieta D zaakceptowane, plan w dwóch częściach: K1 i K2 | [F1 · domknięcie projektu](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:7a22c1ed22914fc4bf719ad835deefbcf1fc6116804035c01e35413b5a943db9) | scalone | – |
| 1G | F1b · projekt | zrobione, w `main` 2026-12-16 (`99be102f`). Przed pushem na produkcję: jednorazowa konfiguracja z F1b `implementation.md` §8, inaczej nowa wersja nie wystartuje | [F1b · projekt](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:6b88e00ca33f10a3375d47b7b7bd59e35c903d17a3a3ae8c2d8d4c51074a65e3) | scalone | – |
| 1H | F2 · projekt | zrobione, w `main` 2026-12-15 (`e4682260`). Wdrożenie po fali 1 z K2 i z F0 w `main` | [F2 · projekt](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:14358e562b621101bae6ba6f130cbdb926b6639c5f8e2c56ab84293ed6d94291) | scalone | – |
| 1I | F3 · projekt | zrobione, w `main` 2026-12-16 (`a4f17f99`) | [F3 · projekt](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:a21f2c5d4ba0c14f75bee4ac401bd02b011108c05726adbbaac4712075397d01) | scalone | – |
| 1J | F4 · projekt | zrobione, w `main` 2026-12-16 (`1127c732`). Przy 3E dwa `TEST_SLOT`, inne niż F5 | [F4 · projekt](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:35081cacfb9e129844db82bba6a80039d070ad50b674932129a84916d1a4bc83) | scalone | – |
| 1K | F5 · projekt | zrobione, w `main` 2026-12-16 (`34a7b710`). Przed produkcją: prywatność plików `ai-proposals/` i `drafts/` w Storage (F5 `implementation.md` §8) | [F5 · projekt](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:647a7f696f0a1d2593fe9a03c6896806ca39307695f7b44d883e7e7e3579af80) | scalone | – |
| 1L | F10 · makieta | zrobione, w `main` 2026-12-15 razem z dostosowaniem do F0. Przy starcie 4B: cztery `TEST_SLOT` i płatne kredyty AI (ZDR na darmowych raczej niedostępne, F0 D15) | [Automatyzacja odpowiedzi Allegro](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/d1c56dde-4515-4b95-8bd0-5e5e9b26e513) | scalone | – |
| 2A | F0 · wdrożenie | zrobione, odebrane i w `main` 2026-12-16 (`e1032a2d`, `npm run check` zielone). TEST_SLOT 4–5 wolne. Stack zatrzymany, baza `e2e-f0-fundament-ai` została. Przed produkcją: klucz AI Gateway i reszta z `implementation.md` §8. Przed F5: sprawdzić obrazy na prawdziwym modelu | [F0 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:d6afcdadb25e8ce4d85ba1a477c56b8eeb22e9fb05709dd33cf9630d86e699bb) | scalone | – |
| 2B | F7 · wdrożenie | zrobione, odebrane i w `main` 2026-12-16 (`8746ef64`, `npm run check` zielone). Stack zatrzymany, TEST_SLOT 6–9 zwolnione. Przed produkcją: kroki w `docs/NOTES.md`, w tym cena wyróżnienia (panel 5,90 zł, sandbox 19,00 zł) | [F7 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:59e05043d97cbd799f85961a1b7305ff7ad178de209b8f89b3b45e05ff568d5f) | scalone | – |
| 2C | F1 · K1 publikacja | zrobione, odebrane i w `main` 2026-12-16 (`bcbf2b2e`, kod identyczny ze sprawdzonym `66d9781e`, `npm run check` zielone). Stack zatrzymany, baza `e2e-f1-publikacja` została. Wdrażać, gdy nikt nie wystawia | [F1 · K1 publikacja](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:c53248af15cf4883682bb767ad80ab2d80e0906a1899bb958b0b9ff660c03247) | scalone | – |
| 2D | F6 · domknięcie projektu | zrobione, w `main` 2026-12-15 (`59f226ec`), slot 14 wolny. Wdrożenie (3G) po F7 | [F6 · domknięcie projektu](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:7d20988b056b3c13d368deeb0e135cc6b06f461e8d1ab02ffc7e9cdc41590c15) | scalone | – |
| 2E | F11 · projekt | zrobione, w `main` 2026-12-15 (`c9512127`), slot 13 wolny. Wdrożenie (4C) po F7 | [F11 · projekt](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:31b2b07d4a5e5aa0142a7f30e7c4bdb1ac74bfe4c98a80d805ecdceadd18fcfa) | scalone | – |
| 2F | F12 · projekt: instrukcje AI | zrobione, w `main` 2026-12-16 (`ec04a8de`). Zasady zostają w kodzie, wdrożenia osobnego nie ma | [F12 · projekt: instrukcje AI](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:b803a6b3ca763977b893480c195b76787737c845130f0b5e01d7afa4b91588af) | scalone | – |
| 2G | F12 · zasady AI w panelu (projekt) | zrobione, w `main` 2026-12-17 (`64c73dc2`). Decyzje: opcja C (styl w Firestore `aiRules/{obszar}`, `_FIXED` w kodzie), bez AI i próby na stronie (przycisk „Kopiuj dla agenta”), zmieniają ADMIN i VERIFIED, szablony F10 na osobnej stronie, wdrożenie zaraz po wystawianiu | [F12 · zasady AI w panelu (projekt)](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:0f5612cc0005585d3d44972eafed05fcbf85c60b88af19ee19963e8e6b9875a9) | scalone | – |
| 3A | F1 · K2 wystawianie | zrobione, odebrane przez użytkownika i w `main` 2026-12-17 (gałąź `c6796df4`, kod sprawdzony na `9e99fdd7`: pełne `check` 318 unit, 283 int, build, E2E 8/8). Razem z F1b i F2–F5. W gałęzi także wspólne kontrolki panelu 32 px (`src/components/admin/ui`, reguła Biome `biome-plugins/panel-form-controls.grit`: panel nie importuje button/input/select/toggle-group/popover/dropdown-menu/tooltip z `@/components/ui`; gałęzie scalane później muszą przestawić importy) i rogi 2 px we wspólnych `src/components/ui` (zmieniają sklep, przyjęte). `AI_TEXT_MODEL` tylko w dev. Stan prac i lista „Do potwierdzenia”: `git show c6796df4:docs/new-version/features/F1-wystawianie/progress-k2.md`. Oferty z odbioru i 7 [TEST F1] zostają na sandboxie (decyzja użytkownika). Worktree poprawek do sprzątnięcia | [F1 · K2 wystawianie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:5b50a728ed68e2a5979ba9e10ef0b0bcae92b5d07dcb32a5b5fa11e6711632c1) | scalone | – |
| 3B | F1b · wdrożenie | zrobione, w `main` 2026-12-17 razem z wystawianiem (3A). scalone do `feature/F1-wystawianie` 2026-12-16 (`30f211d4`), odbiór razem z całym wystawianiem. Przed produkcją wystawiania: najpierw usługa usuwania tła i sekret `CUTOUT_SERVICE_URL`, potem sklep; część `prod` skryptu `cutout-setup.sh` nie była uruchamiana | [F1b · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:a9a9a1769c73cacd073e98a91eb1a2740e3895e876d46a277522fce07851c95c) | scalone | – |
| 3C | F2 · wdrożenie | zrobione, w `main` 2026-12-17 razem z wystawianiem (3A). scalone do `feature/F1-wystawianie` 2026-12-16 (`6ae472e3`, `npm run check` zielone). Decyzje użytkownika: rozmiar US, UK i tęgość bez AI, `requiredIf` dla EAN bez obsługi, bez pomiaru trafności i zakupu kredytów na niego, jakość i koszt sprawdzane po wdrożeniu. Żaden prawdziwy model nie dostał jeszcze zapytania F2. Przed uruchomieniem konieczne płatne kredyty na koncie klucza produkcyjnego | [F2 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:a9452652ad97aaac575a11fb030a304bda8bcb6bb7abe32b42743017e59d5404) | scalone | – |
| 3D | F3 · wdrożenie | zrobione, w `main` 2026-12-17 razem z wystawianiem (3A). scalone do `feature/F1-wystawianie` 2026-12-16 (`c3e10315`, `npm run check` zielone). Luna z 8 zamówionymi tytułami; użytkownik ocenia ją na produkcji, plan B to Sol (jeden wpis). Próba tylko na subagentach, bez zdjęć. Przed uruchomieniem płatne kredyty na koncie klucza produkcyjnego | [F3 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:9849665c139f7531619da7576b39b7cbb3dfe46b293e257d1c711528cd4112ea) | scalone | – |
| 3E | F4 · wdrożenie | zrobione, w `main` 2026-12-17 razem z wystawianiem (3A). kod gotowy (`99aeae06`, `npm run check` zielone, review i V1 na udawanym Gateway zrobione), scalony do `feature/F1-wystawianie` 2026-12-16 (`a0dbd5a1`). Niesprawdzone: prawdziwy model, zdjęcia, koszt, jakość na prawdziwych butach. Cztery pytania do użytkownika w wątku, w tym Ctrl+Z w `QuillField.tsx` (poza F4), nie wstrzymują scalenia. TEST_SLOT 6 i 7 do zwolnienia po scaleniu | [F4 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:dd3fa27e5dcba8352200f219ac3315503907f39f94271cdc34126141605db94d) | scalone | – |
| 3F | F5 · wdrożenie | zrobione, w `main` 2026-12-17 razem z wystawianiem (3A). scalone do `feature/F1-wystawianie` 2026-12-17 (`e05af639`), bez próby na prawdziwym modelu (decyzja użytkownika), pierwsza próba na produkcji (F5 `tech-notes.md` §5). Przy publikacji zdjęć AI obowiązkowo `isAiCoCreated: true` (F5 `spec.md` §9) | podwątek [F1 · K2 wystawianie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:5b50a728ed68e2a5979ba9e10ef0b0bcae92b5d07dcb32a5b5fa11e6711632c1) | scalone | – |
| 3G | F6 · wdrożenie | zrobione, w `main` 2026-12-17 po odbiorze użytkownika (gałąź `50f05a0e`), z poprawkami F9: krawędź pasów akcji i wskaźnik przy otwartym menu. `npm run check` (117 unit, 184 int, build), E2E 8/8. Oferty [TEST F6] zakończone, stack zatrzymany, baza `e2e-f6-zestawy-obuwia` została. Usuwania automatycznego zestawu Allegro nie sprawdzono na żywo: na produkcji pierwsza publikacja na jednym modelu i kontrola następnego dnia (zestaw z sandboxa zniknął bez przyczyny). Brakuje adresu listy zestawów w panelu Allegro. K2 dołącza `main` do wystawiania (konflikty w kilku plikach) | [F6 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:c644726a0728a84475d240c495caac8ba166c70ebf244c3b417f1982b6c838b6) | scalone | – |
| 4A | F8 · wdrożenie | in progress since 2026-12-19. 2026-12-21: all seven parts merged on the branch, three code reviews done. The fixes after the reviews wait for the owner's „tak” in the thread (with a repeated refund after a clear refusal of Przelewy24). Open for the owner: what to do when the confirmation e-mail fails, which e-mail version. Then a trial in the running application with a test refund. VAT (B-009) is fixed in F8. Before the deploy: production keys and the return address in the production portal. TEST_SLOT 0–5, one DevBucket stack | [F8 · wdrożenie: zwroty ze sklepu](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:580dd877c3a27be2e67ce9b587e5273d343f5dc6b32b12ab80f00deb033767fc) | `feature/F8-zwroty-sklep` (from `main`) | owner: start of the fixes |
| 4A-B | Check of five bugs (B-001, B-002, B-008, B-033, B-037) | check done 2026-12-19 (`c2cdc8e6`, descriptions and the owner's decisions merged to local `main`): all five are real in the code, none reproduced. B-001 (with B-053) postponed by the owner to the rework of order handling: the owner does not handle orders in the panel yet and the production logs show one failed import in 30 days (`83d5d8b6`). B-037 (with U-002): the owner chose a simpler plan in the thread. The cart and the checkout download current prices on entry, show the price change next to the product and count delivery in the cart total, without stopping the order. Ready on `fix/cart-price-change` (`b7ffeed2`), full `check` and the purchase E2E green, diff read by the orchestrator. Trial purchase in a browser done 2026-12-19 (COD, P24 sandbox, two customers and the last pair, desktop and phone), it covers the stock fix too; not checked: the automatic return from P24 to the thank-you page. Stack stopped. Waits for the owner's consent to merge. TEST_SLOT 10–11. Accepted for now: B-033, the B-002 window between the store and Allegro. B-004 and B-008 stay as they are. B-002 in the store, B-003 and B-058: fixed on `fix/stock-oversell` (`5e3c4a74`), full `check` green, diff read by the orchestrator, merged to local `main` 2026-12-19 with the owner's consent, not deployed. The Allegro part was tried on one sandbox offer (3 → 2 active, 2 → 0 ended, the next store sale did not activate it). Not tried in a browser. F8 has to drop `eventType` in `allegroReturns.ts` after the merge. Production order import runs every 15 minutes since 2026-12-19 (owner's consent in the thread) | [Sprawdzenie 5 błędów](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:36e2f293627e36e192d9f9723883727a10415fd83c1d5326bb00cc2ab1cdd85e) | `chore/bugs-check` (from `main`) | – |
| 4A-F6 | F6 · nightly bundle automation | waves 0–3 done 2026-12-19 (`ae142466`): full cycle checked on the sandbox. Waits for the owner's acceptance; stack ready 2026-12-21, full `check` green (326 unit, 316 int, build). Not checked: deleting automatic Allegro bundles (none on the sandbox) and the 4:00 schedule. Stays switched off until `createdAt` is on production and the trial with an automatic Allegro bundle is confirmed. After the acceptance end the `[TEST F6]` offers. TEST_SLOT 6–9 | [F6 · nocny automat zestawów obuwia](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:b1bf73a6e663e509727b7d521cbc9d1d373114c6c3316ad6e94274ccbc9a8541) | `feature/F6-automat` (from `main`) | owner: acceptance |
| Q | Review of unreviewed code and refactoring | after all remaining features (owner, 2026-12-19) | – | – | – |
| 3H | F12 · wdrożenie | done, accepted by the owner and in local `main` 2026-12-19 (branch `534340a5`: full `check` 323 unit, 305 int, build; independent review, no blockers). **Not in production**, separate deploy on a separate decision. No real model has received a request with rules from the panel yet, first trial on production. The exception in §3 goes away after that deploy. After the first save of an area in the panel, changes of `*_DEFAULT_RULES` in code no longer affect that area. The F12 thread asks the owner about cleanup | [F12 · wdrożenie: zasady AI w panelu](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:d0895b4b9c795e8e12ab879e3fa16d4bef11de4c54940285eb3d8fa2c0fabcec) | scalone | owner: deploy |
| 4B | F10 · wdrożenie | in progress since 2026-12-19. 2026-12-21: wave 0 reviewed and merged on the branch, wave 1 (four agents) running without a stack. A stack slot after wave 1, when the acceptance of the bundle automation ends. Owner's decisions: exchange only as a return and a new purchase; free model without ZDR on dev with invented conversations only, production cannot switch ZDR off; the amount in the refund form after F8 is merged. No „Zasady dla AI” page: the replies area is in F12. TEST_SLOT 12–15 | [F10 · wdrożenie: obsługa klienta Allegro](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:bbbe3b20a75c6efff0dc680a1d99e2ba0ebb7e0a5aa02e31ea6bd77af2a9df51) | `feature/F10-wiadomosci-allegro` (from `main`) | owner: Allegro production scopes (messaging, disputes), test cases on the sandbox |
| 4A-0 | F8 · konfiguracja zwrotów InPost | done: InPost replied (owner, 2026-12-19), continued in 4A | [F8 · konfiguracja zwrotów InPost](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:330f184b1ad47051eed7db8aeaed1b835d57ea1aa79157a69569339a9b142c3f) | scalone | – |
| 4C | F11 · wdrożenie | zrobione, odebrane i w `main` 2026-12-16 (`42bd1592`, `npm run check` zielone). Stack zatrzymany, TEST_SLOT 6–7 wolne, baza `e2e-f11-rabaty-ilosciowe` została. Produkcja: automat startuje wyłączony, kroki w F11 `implementation.md` §8, pierwsze uruchomienie w dzień i pod nadzorem, przejęcie obecnych rabatów to osobna decyzja | [F11 · wdrożenie](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:168438d968506fd182ff4077dbb352880f277545c04f34d277eaec37381a4fd0) | scalone | – |
| P1 | Pierwsze wdrożenie na produkcję | **wdrożone 2026-12-17 ok. 15:56** (`6b052cb7`, push fast-forward na `production` i `main` w GitHubie po „Wdrażaj” i skanie commitów): F9, F0, F7, K1, F11, F6, S1, S3 i wystawianie (F1 K2, F1b, F2–F5). Rewizja `kama-obuwie-backend-build-2026-12-17-002` ma 100% ruchu, start bez ostrzeżeń, sklep i panel odpowiadają 200. Usługa `cutout` bez przebudowy (kod bez zmian od `e79c5810`), bez logowania 403. Punkt wycofania: `9853abb2`. Dalej: lista B w `sprawy-wlasciciela.md` (pierwsze 15 minut, import i pierwszy model, pierwsze AI na kilku butach z kontrolą zdjęć F5, F7 „Odśwież” i harmonogram, F11 kroki §8, F6 na jednym modelu). Nie wystawiać rozmiarów połówkowych do poprawki `parseExternalId` (P3). **Production since 2026-12-18: `55f8c7eb`** (rollback `cc2530aa`): brand and code in basic data, similar titles, photo grouping, season scenes, F7 scoring and 90 s activation, F11 order. Deployed from other threads. **Next deploy (2026-12-19: the owner sees no need to deploy now; goes with a later deploy, on the owner's order):** the stock fix, F12 and the offer `createdAt` fix, both in local `main` since 2026-12-19. The combined code passed the full `check` (324 unit, 305 int, build) and E2E 8/8 on the DevBucket branch; only documents changed later. Commit scan clean 2026-12-19, push is a fast-forward. After the deploy fill in `createdAt` for offers listed since 2026-12-18 (production write, separate consent). | [Przygotowanie wdrożenia 17 grudnia](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:0b44d370929b5ddb5814f4c696296641f7275c936b3180913d58c730328ed5ed) | scalone | użytkownik: lista B |
| P2 | Sprawdzenie przed wdrożeniem 17 grudnia | sprawdzenie `60f18617` zielone 2026-12-17: `check` 318 unit, 283 int, build; E2E 8/8; próba na sandboxie (sklep do P24, usuwanie tła, wystawienie, stan i cena, „Odśwież” wyróżnień) działa, oferta usunięta, stack zatrzymany. Indeksy Firestore bez zmian, migracji brak, nowe sekrety tylko `AI_GATEWAY_API_KEY` i `CUTOUT_SERVICE_URL`. Ponowne łączenie Allegro niepotrzebne (uprawnienie billing jest od dawna, użytkownik). Notatki w `main` (`849967d3`). Inna sesja scaliła do `main` poprawkę dashboardu z produkcji (`9853abb2`, scalenie `37b66569`, zmienia import zamówień Allegro). Punkt wycofania produkcji: `9853abb2`. Powtórka na `849967d3` zielona: `check` 318 unit, 284 int, build; E2E 8/8; scalenie poprawki dashboardu bez strat | [Sprawdzenie przed wdrożeniem 17 grudnia (P2)](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:af44a6868474d9b0d5301389c9e7156de9827cf810c07518ad2a32684917d93e) | `chore/predeploy-check-2026-12-17` (z `main` `60f18617`) | – |
| P3 | Przegląd blokujących błędów przed wdrożeniem | zrobione 2026-12-17 na `751a3d39`: sześć obszarów, błędów blokujących brak. Nieblokujące, po wdrożeniu: cena AL1 wysyłana do wszystkich rozmiarów w `edit-offer.ts` `buildSaleTerms` (teraz woła ją też poprawka tytułu K2), wyścig dodania koloru z `deleteUnusedPhotos`, `parseExternalId` nie przyjmuje rozmiarów typu 40.5 (stan sklepu nie spada po zamówieniu Allegro), `products/raw-photos/` pobieralne po ścieżce, brak `runConfig` (sprawdzić limit czasu żądania przy F5 i akcjach w tle), stare oferty bez id AL1 pokażą „Ponów”. Nieprzejrzane: `services/cutout`, silnik F9 linia po linii, wnętrze F11 i odświeżanie F7, część F6, prompty F2–F5, identyfikatory modeli w Gateway | [Przegląd blokujących błędów przed wdrożeniem (P3)](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:47dda0e75029dad47d3d790b31f16836a1c5b733161cf1456616c75cf335b5e4) | `chore/predeploy-review-2026-12-17` (z `main`) | – |
| S2 | Sprawy właściciela przed wdrożeniem | list A done 2026-12-17. Lists B and C: `git show chore/sprawy-wlasciciela:docs/new-version/sprawy-wlasciciela.md`. 2026-12-19: `promotions-refresh` schedule added in production QStash with the owner's consent. The `quantity-discounts` schedule was missing too and was added the same day with the owner's consent (3:00 Polish time), so before 2026-12-20 the discounts changed only after „Uruchom teraz”. Check both first nights on 2026-12-20. Owner: a bundle published on production still existed the next day (not said whether it replaced an automatic Allegro bundle). | [Sprawy właściciela przed wdrożeniem](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:b776120abebb28479a6af86e24b340c26ff24abc9ef264504fe4ac79c23e8725) | `chore/sprawy-wlasciciela` (z `main`) | owner: list B |
| S3 | Storage: etykiety i dostęp do plików | zrobione, w `main` 2026-12-17 (`5fe110df`, `npm run check` zielone): nowe etykiety mają losowe nazwy (wchodzi z najbliższym wdrożeniem), `storage.rules` pozwala pobierać tylko `products/**`, wgrane w dev i na produkcji za zgodą użytkownika (identyfikatory do wycofania w wątku). Zasobnik dev zostaje bez zmian (decyzja użytkownika 2026-12-17) | [Storage: etykiety i dostęp do plików](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:4f4f1c28fb318f8dafd344aee9806217996905b3554eb7b00a1ada47af9ebcdd) | scalone | – |
| S1 | Reguły Storage w repozytorium | zrobione, w `main` 2026-12-17 (`35930014`): `storage.rules`, wpis w `firebase.json`, emulator testów czyta reguły (obraz kopiuje plik). `npm run check` zielone. Od teraz `firebase deploy` bez `--only` wgrywa też reguły Storage | [Reguły Storage w repozytorium](t3-thread://v2/57d24181-5261-46b6-bf91-e1913e330e1a/mcp:launch:124a865db0ef35176100ec74817bc9e25be985fa7fdaff89a51672b399779815) | scalone | – |

**`npm run check` na `main`** orkiestrator uruchamia w osobnym worktree `~/.t3/worktrees/kama-obuwie/orchestrator-main-check` (`git checkout --detach main`, `TEST_SLOT=15`). W głównym checkoucie lint pada, bo w `.claude/worktrees/` leży obcy worktree z własnym `biome.json` (`chore/prod-data-check`). Worktree usunęło sprzątanie 2026-12-15, trzeba go odtworzyć przed następnym użyciem (`devbucket setup`, also runs `npm ci`).

## 8. Prompt orkiestratora

Wątek w głównym checkoucie, Opus 5.5. Wklejasz raz, potem wystarczają polecenia z §4.

```text
Jesteś orkiestratorem wdrożenia nowej wersji kama-obuwie (poziom 1).
Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md, docs/new-version/plan.md
i całe docs/new-version/wdrozenie.md. Ten plik to Twoja jedyna pamięć: stan trzymasz w §7
i aktualizujesz go commitem na main po każdej zmianie.

Pracujesz według wdrozenie.md: uruchamiasz wątki z §5, gdy spełnią warunek startu,
z promptami z §6 (t3_thread_launch, Opus 5.5, worktree od lokalnego main), pilnujesz
zasad z §3 i kolizji z §5, scalasz do main po mojej akceptacji. Sam nie piszesz kodu ani spec.
Gdy wątek pyta o coś, co należy do mnie, nie odpowiadasz za mnie: podajesz mi link.

Odczytaj stan z §7 i z wątków, popraw §7, jeśli się nie zgadza, i wykonaj „Dalej”.
Dalej słuchasz poleceń z §4.
```
