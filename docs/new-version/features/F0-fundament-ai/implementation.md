# F0. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-15: spec zaakceptowana, kodu brak, F9 jest w `main`. Makiety nie ma (spec D6). F0 wdraża się w etapie 2 ([wdrozenie.md](../../wdrozenie.md) §5, pozycja 2A), po F9 w `main`. Ścieżki niżej sprawdzono na `main` z F9.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie, dane i teksty: [spec.md](spec.md),
2. wygląd paska: pasek AI z makiety D F1 (`../F1-wystawianie/mockup/wystawianie-d.html`, w JS funkcja `aiBar`) z tekstami ze spec §4. Teksty spec zastępują teksty makiety F1 (spec P2),
3. struktura kodu: `docs/architecture.md`, `docs/testing.md`, potem kod w `main`, w tym F9 (`src/server/background-actions`, `src/modules/background-actions`) jako wzór podziału silnik / moduł,
4. podział pracy: ten plik.

## 1. Warunki startu

Niespełniony warunek 1–3 = stop i informacja dla użytkownika. Warunek 4 zatrzymuje dopiero V1.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | F9 jest w lokalnym `main`: wyjątek odczytu przez `GET` w `docs/architecture.md`, `tech-notes.md` F9 (Lua na lokalnym Redis, QStash lokalnie), wzór silnik / moduł | `git branch --merged main` pokazuje `feature/F9-akcje-w-tle`, istnieje `src/server/background-actions/` |
| 2 | `npm run check` przechodzi na czystym `main` | uruchomić |
| 3 | Nikt inny nie zmienia plików z §5 poza wspólnymi z §5 „Pliki wspólne” | `git worktree list`, gałęzie etapu 2: F7 (`feature/F7-*`) i F1 K1 (`feature/F1-*`) |
| 4 | Klucz `AI_GATEWAY_API_KEY` (dev, budżet 15 USD w Vercel, spec D1) jest w `.env.dev` głównego checkoutu | `grep -c '^AI_GATEWAY_API_KEY=.' /home/oskar/kama-obuwie/.env.dev` daje 1. Wartości nie wypisuj |

**Panel nie otworzy się bez połączenia z Allegro.** Na stacku z własną bazą daje je `scripts/dev-stack.sh allegro-token` (kopia tokenu na kilka godzin). Odnowić przed V1 i odbiorem.

## 2. Pytania na start

Brak. Wszystkie decyzje są w spec §10. Model zadania testowego wybiera A1: najtańszy model tekstowy z listy Gateway z obsługą `Output.object`, wpis w `tech-notes.md`. Nowe pytania tylko w przypadkach z §9.

## 3. Warianty zrównoleglenia

| | A. Jeden agent po kolei | B. Dwóch agentów (rekomendowany) | C. Trzech agentów |
|---|---|---|---|
| Podział | – | silnik (limity, zlecenie, worker, dziennik, zapis propozycji) i interfejs (pasek, hook, strona demonstracyjna) | osobno limity, propozycje i interfejs |
| Konflikty | brak | małe: styk to typy z fali 0 i `GET /api/ai/proposals` | duże: `requestProposal` i worker łączą limity z zapisem propozycji w jednej kolejności |
| Czas pracy agentów | 6–8 h | **4–6 h** | 4–6 h |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** silnik i pasek dzielą się czysto na kontrakcie. Rozdzielenie limitów od propozycji nie skraca pracy, bo ich kolejność w workerze to sedno poprawności. Czasy to szacunek.

## 4. Przebieg

```
Fala 0   A1 kontrakty i sprawdzenie Gateway   1 agent, potem review kontraktu (R1)
Fala 1   S1 silnik                         ┐  2 agentów równolegle
         U1 pasek i strona demonstracyjna   ┘
Fala 2   scalenie                          koordynator
         R1 serwer, R2 interfejs           2 recenzentów równolegle
         poprawki                          autor każdej części
         V1 sprawdzenie w aplikacji        1 agent
Fala 3   odbiór                            użytkownik
```

| Rola | Model | Dlaczego |
|---|---|---|
| Koordynator, A1, S1 | Opus 5.5 | wyjątek z [wdrozenie.md](../../wdrozenie.md) §2: rezerwacja i rozliczenie budżetu to pieniądze; błąd znaczy przekroczenie budżetu albo zablokowane AI dla wszystkich |
| U1 | Sonnet 5.5 | kod interfejsu |
| R1, R2, V1 | Opus 5.5 | review i weryfikacja ([wdrozenie.md](../../wdrozenie.md) §2) |

**Gałęzie.** Główna `feature/F0-fundament-ai` od aktualnego `main`, agenci `feature/F0-<część>` (`feature/F0-a1`, `feature/F0-s1`, `feature/F0-u1`), każdy w osobnym worktree. Fala 1 powstaje z gałęzi głównej **po scaleniu A1**. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock`, w nowym worktree `npm ci --prefer-offline`.
- `TEST_SLOT`: F0 ma zakres **4–5** ([wdrozenie.md](../../wdrozenie.md) §3). A1 i S1: 4, U1: 5. Koordynator po fali 1: 4.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady. Agenci uruchamiają `typecheck`, `lint`, `test:unit` i swoje pliki int. Pełne `npm run check` tylko koordynator.
- **Dev-stack:** F0 dostaje stack ostatni w etapie 2 (najwyżej dwa naraz na maszynie, sprawdź `docker ps`). Potrzebny tylko w V1: lokalny QStash sprawdził już F9 (`tech-notes.md` §2). `scripts/dev-stack.sh up --own-db` na gałęzi głównej. Klucz dev trafia do stacka z `.env.dev`; sprawdź w `docs/dev-stack.md`, jak skrypt przenosi zmienne, i dopisz `AI_GATEWAY_API_KEY`, jeśli trzeba (A1).
- **Płatne wywołania** tylko kluczem dev i tylko: A1 do zarejestrowania odpowiedzi Gateway (tekst i jeden obraz), V1 na zadaniu testowym. Razem najwyżej 1 USD (zgoda w prompcie §11). Testy int i unit nigdy nie łączą się z prawdziwym Gateway (`tests/support/env/guards.ts` dopisuje blokadę adresu `ai-gateway.vercel.sh`).

## 5. Zakres i własność plików

**Jeden plik ma jednego właściciela.** Kto potrzebuje zmiany w cudzym pliku, zgłasza ją koordynatorowi.

| Skrót | Katalog | Co zawiera | Kto importuje |
|---|---|---|---|
| `klient/` | `src/integrations/ai/` | AI SDK i AI Gateway: wywołanie tekstu i obrazu, koszt z odpowiedzi | tylko `silnik/` |
| `silnik/` | `src/server/ai/` | typy i `defineAiTask`, konfiguracja modeli i limitów, rezerwacje (Lua), `requestProposal`, `executeJob`, zapis propozycji, `markProposalAccepted`, dziennik, `untrusted`, `estimateCost`. Nie zna żadnej funkcji | moduły funkcji (F2–F5, F10) |
| `modul/` | `src/modules/ai/` | rejestr zadań, worker i odczyt stanu, pasek, hook, zadanie testowe, strona demonstracyjna | `src/app`; komponenty i hook także strony funkcji |

Funkcja definiuje zadanie w swoim module i zleca je przez `silnik/`. Rejestr w `modul/server/tasks.ts` importuje zadania funkcji, żeby worker znalazł zadanie po `id`. Dzięki temu nie ma cyklu (ten sam układ co F9).

### Fala 0: A1, kontrakty i sprawdzenie Gateway

Najpierw sprawdź i zapisz wynik w `tech-notes.md` w tym katalogu:
- wersje `ai` (AI SDK 7) i dostawcy Gateway; jak ustawić klucz i adres bazowy dla testów (`createGateway({ apiKey, baseURL })` albo zmienne),
- protokół Gateway na tyle, żeby `tests/drivers/fakeServices.ts` mógł go udawać: żądanie i odpowiedź dla `generateText` z `Output.object` oraz dla obrazu, gdzie jest `providerMetadata.gateway.cost` i `generationId`, jak wygląda 402 i 429. Zarejestruj po jednej prawdziwej odpowiedzi kluczem dev (centy),
- nazwy opcji: ZDR per zapytanie (`providerOptions.gateway.zeroDataRetention`), zakaz trenowania na danych (czy istnieje per zapytanie i czy jest darmowy), zapasowe modele (`models`),
- czy agregacja `sum` działa w emulatorze Firestore,
- jak przekazać obraz wejściowy ze Storage (adres podpisany czy bajty) i czy Gateway przyjmuje adres.

**Gdy udawanie protokołu Gateway w `fakeServices.ts` okazuje się niewykonalne**, zatrzymaj się i zapytaj użytkownika (§9): alternatywą jest model testowy AI SDK, czyli nowa atrapa poza wyjątkami z `docs/testing.md` §3.

Potem:

1. `silnik/types.ts`: typy z §6, bez kodu. Interfejs importuje z niego tylko typy (`import type`).
2. `silnik/schemas.ts`: `AiProposal`, `AiProposalVersion`, `AiUsage`, wejścia z spec §5 (Zod).
3. Puste, otypowane funkcje z błędem „not implemented”: `klient/client.ts`, `silnik/{task,models,limits,service,job,store,usage,untrusted}.ts`, `modul/server/{tasks,service,queries}.ts`.
4. Route'y: worker `POST src/app/api/jobs/ai-proposals/route.ts` przez `qstashPostHandler`, woła tylko `modul/server/service`; odczyt `GET src/app/api/ai/proposals/route.ts` przez `guardRoute`. Wpis `"POST /api/jobs/ai-proposals": "QSTASH"` w `tests/int/auth-matrix/policy.ts`. Odczyt wpisu nie wymaga. Wzór obu route'ów: `src/app/api/jobs/background-actions/route.ts` i `src/app/api/background-actions/route.ts`. Adres workera z `getInternalBaseUrl()` (`src/server/jobs/internalBaseUrl.ts`).
5. Grupa `ai` w `src/server/env.ts` (`AI_GATEWAY_API_KEY` wymagany, `AI_GATEWAY_BASE_URL` opcjonalny), wpisy w `apphosting.yaml` (sekret `AI_GATEWAY_API_KEY`) i `.env.dev.example`.
6. Reguła Biome `noRestrictedImports`: pakiet `ai` i dostawcy `@ai-sdk/*` tylko w `src/integrations/ai` i `src/server/ai` (K16). Reguły dla `src/modules/ai` i prywatnych plików silnika dopisz tak, jak F9 zrobił to w `biome.json` dla `background-actions`. `npm install ai` (i dostawca Gateway, jeśli osobny) w wersjach z tech-notes.
7. Udawany Gateway w `tests/drivers/fakeServices.ts`: odpowiedź tekstowa i obrazowa z kosztem, wynik niezgodny ze schematem, błąd 500, 402, opóźnienie (do testu limitu czasu), zapis ostatnich żądań (do testu ZDR i poprawki). Blokada prawdziwego adresu w `tests/support/env/guards.ts`.
8. Pusty `modul/components/AiProposalBar.tsx`, `modul/hooks/useAiProposal.ts` i strona demonstracyjna `src/app/admin-panel/dev/ai/page.tsx` z `requirePageUser()`, niedostępna na produkcji (warunek jak w rejestrze F9, `src/modules/background-actions/server/operations.ts`: `publicEnv.nodeEnv === "production"`).
9. `modul/fixtures.ts`: stany paska ze spec §4 w kształcie typów (brak, generowanie, poprawka, propozycja z 3 wersjami, zaakceptowane, błąd, limit osoby, limit firmy, budżet 80%). Nie wchodzi do produkcji.

A1 odpowiada za K16 (reguła Biome) i K19 w części macierzy uprawnień.

Koniec: `npm run check` przechodzi, R1 sprawdził typy, schematy i plan Lua, scalone. Późniejszą zmianę kontraktu robi koordynator i informuje obu agentów.

A1 dopisuje do `docs/architecture.md`: `src/server/ai` i `src/modules/ai` w układzie, zasadę „model tylko przez F0” i `GET /api/ai/proposals` w wyjątku odczytu, który dodał F9.

### Fala 1

| Agent | Zakres | Pliki | Kryteria (spec §8) |
|---|---|---|---|
| **S1. Silnik** | klient Gateway, rezerwacje i rozliczenie (Lua), odtworzenie liczników z dziennika, `requestProposal`, worker `executeJob` z limitem czasu i sprawdzeniem wyniku, zapis wersji i obrazów, `markProposalAccepted`, dziennik, `untrusted`, `estimateCost`, rejestr i zadanie testowe, `findSimilarProducts`, testy promptów (wzór i `prompts.lock.json`) | `klient/*`, `silnik/*`, `modul/server/*`, `modul/tasks/test-task.ts`, nowa funkcja w `src/modules/offers/server/queries.ts` (D18), `tests/fixtures/ai/*`, testy | K1–K15, K17, K18 |
| **U1. Pasek** | `AiProposalBar` we wszystkich stanach spec §4, `useAiProposal` (odczyt co 2 s tylko w trakcie generowania, przełącznik wersji, poprawka, ponowne generowanie, stan limitu), strona demonstracyjna z zadaniem testowym: jedno pole tekstowe z akceptacją i drugie z podglądem stanów z `fixtures.ts` | `modul/components/*`, `modul/hooks/*`, `modul/actions.ts` (akcje strony demonstracyjnej), `src/app/admin-panel/dev/ai/page.tsx` | K19 (strona), K20 |

**S1, zasady:**

1. **Kolejność w `requestProposal`:** autoryzacja → walidacja polecenia → rezerwacja (Lua: osoba albo „System”, firma) → transakcja Firestore: gdy `generating` trwa i nie minął jego termin, zwolnij rezerwację i zwróć trwające; inaczej zapisz `generating` → wejście do `ai:job:{jobId}` → wiadomość QStash (`retries: 3`, `deduplicationId: jobId`, w treści tylko `jobId`). Błąd wysyłki: zwolnij rezerwację, zdejmij `generating`, `AppError` z tekstem błędu ze spec §4.
2. **Worker** najpierw zajmuje zlecenie przez `GETDEL` na `ai:job:{jobId}` (spec D11). Błąd przed zajęciem: 500, QStash doręczy ponownie. Po zajęciu zawsze 200, bo ponowne doręczenie i tak nic nie znajdzie. Brak wejścia w Redis albo `jobId` inny niż w `generating`: odpowiedz 200 i nic nie rób, a w drugim przypadku zwolnij rezerwację. Wywołanie z `AbortSignal` na `timeoutMs`. Kolejność po wywołaniu: dziennik → rozliczenie rezerwacji → zapis wersji albo błędu w transakcji sprawdzającej `jobId` → `onResult`. Nieudany zapis dziennika nie zatrzymuje rozliczenia. Błąd `onResult` tylko w logu.
3. **Rezerwacja i rozliczenie** w jednym skrypcie Lua każde, kwoty w mikrodolarach (liczby całkowite). Rezerwacja po terminie liczy się w całości. Rozliczenie dopisuje do dnia i miesiąca z rezerwacji, nie z chwili rozliczenia (przełom miesiąca). Gdy brakuje któregokolwiek licznika, rozliczenie nie dodaje do żadnego, tylko zostawia w rezerwacjach wpis z prawdziwym kosztem: po utracie Redis koszt może policzyć się dwa razy, ale nie ginie. Rezerwacja jest idempotentna po `jobId`, a każdy błąd po niej (Firestore, Redis, wysyłka) ją zwalnia i wycofuje `generating`. Po odmowie z powodu limitu sprawdź `generating`: pole, które już się generuje, zwraca trwające `jobId`.
4. **Odtworzenie liczników:** gdy klucza nie ma, suma z `aiUsage` i zapis NX, zanim skrypt rezerwacji policzy limit. Test: usunięcie kluczy w trakcie miesiąca nie odblokowuje limitu (K5).
5. **Wynik:** schemat Zod zadania, potem `check`. Niezgodny wynik to `INVALID_OUTPUT` w dzienniku z kosztem, stan „błąd”, bez nowej wersji.
6. **Wersje:** najwyżej 10, przy jedenastej usuń najstarszą niezaakceptowaną razem z plikiem w Storage. Numeracja `n` nie wraca do 1.
7. **Testy promptów** (spec §7.2): pomocnik, którego użyją F2–F5 i F10: dla zadania i stałego wejścia buduje wiadomość i porównuje ze wzorem w `tests/fixtures/ai/<zadanie>.v<wersja>.txt`; `prompts.lock.json` z wersją i skrótem treści, test zatrzymuje się, gdy skrót się zmienił, a wersja nie. Zadanie testowe jest pierwszym przypadkiem.
8. **Dziennik i logi** bez treści promptów, odpowiedzi i polecenia „Co poprawić?”. Błędy przez `logError`, nigdy cały obiekt błędu.
9. **Czas polski** w kluczach dnia i miesiąca (`Europe/Warsaw`), testy z ustawionym czasem (wyjątek „czas” z `docs/testing.md`).

**U1, zasady:**
- Teksty dosłownie ze spec §4, w tym odmiana miesiąca w limicie firmy i kwota z przecinkiem („9,80 USD”).
- Wygląd paska jak `aiBar` w makiecie D F1: przyciski `btn-sm`, ikony `sparkles`, `loader-circle`, `wand-sparkles`, `refresh-cw`, `check`. Komponenty z `src/components/ui`. Kod makiety nie jest wzorem.
- Pasek nie rysuje treści propozycji ani przycisku akceptacji. Daje funkcji bieżącą wersję i jej numer (render prop albo `children`), żeby F2–F5 i F10 narysowały swoją treść.
- Jeden odczyt na stronę: hook zbiera klucze wszystkich pasków na stronie w jedno żądanie `GET /api/ai/proposals?keys=…`. Odczyt tylko, gdy któreś pole się generuje.
- Klawiatura: Enter w „Co poprawić?”, etykiety strzałek z spec §4.

### Pliki wspólne z innymi wątkami etapu 2

`src/server/env.ts`, `apphosting.yaml`, `.env.dev.example`, `package.json`, `package-lock.json`, `biome.json`, `tests/int/auth-matrix/policy.ts`, `tests/drivers/fakeServices.ts`, `docs/architecture.md`, `src/modules/catalog/server/queries.ts`. F7 i F1 K1 mogą je zmieniać równolegle. Zmienia je tylko A1 (oraz S1 w `catalog/server/queries.ts`: jedna nowa funkcja, bez zmian istniejących). Konflikty rozwiązuje gałąź scalana do `main` jako druga ([wdrozenie.md](../../wdrozenie.md) §5).

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres z tabel, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md` §2 i §4, `docs/architecture.md`, `docs/testing.md`, właściwe sekcje `docs/NOTES.md`, `spec.md`, ten plik, `tech-notes.md`; U1 także `aiBar` w `../F1-wystawianie/mockup/wystawianie-d.js` i `f1.css`), swoje kryteria z tabeli fali 1, polecenia z §4, zakazy z §9, `TEST_SLOT`, obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy pól A1 może doprecyzować, znaczenia nie zmienia. To jest też kontrakt dla F2–F5 i F10.

| Kontrakt | Zawartość |
|---|---|
| `defineAiTask(def)` | `id`, `feature`, `version`, `model` (klucz konfiguracji), `kind` (`text`/`image`), `zeroDataRetention`, `timeoutMs`, `maxOutputTokens`, `system`, `build(input) → { prompt, images? }`, `output` (Zod), `check?(output, input) → string \| null`, `onResult?(subjectKey, result)` |
| Konfiguracja modeli | wpis na klucz: `model`, `fallbacks`, ceny (`inputPerMTok`, `outputPerMTok` albo `perImage`). Limity: 50 USD/mies., osoba 5 USD i 200 wywołań/dzień, „System” 200 wywołań/dzień, próg 80% |
| `requestProposal(actor, task, subjectKey, input, { instruction?, basedOn? })` | `{ status: "GENERATING", jobId }` albo `{ status: "LIMIT", scope: "USER" \| "COMPANY", resetsAt }`. Aktor `system` (F10 w zadaniu F9) ma bezpiecznik zamiast limitu osoby. Wejście budowane po stronie serwera przez funkcję, nigdy z przeglądarki |
| `markProposalAccepted(actor, subjectKey, n, { edited })` | woła akcja akceptacji funkcji po zapisie wyniku u siebie |
| `getProposals(actor, subjectKeys)` (`modul/server/queries`) | stan pól dla strony funkcji renderowanej na serwerze, ten sam kształt co `GET` |
| `GET /api/ai/proposals?keys=` | `{ proposals: AiProposalView[], limits: { user, company, remainingUsd } }` (spec §5.4) |
| `AiProposalView` | `subjectKey`, stan (`NONE`, `GENERATING`, `FIXING`, `PROPOSAL`, `ACCEPTED`, `ERROR`), wersje (`n`, `output`, adres obrazu, `instruction`, autor, czas), zaakceptowana wersja z autorem i czasem, polecenie w toku |
| `useAiProposal({ subjectKey, initial, generate })` | stan, wersje, wybrana wersja, `select(n)`, `generate()`, `fix(text)`, `regenerate()`. `generate` to akcja funkcji |
| `AiProposalBar` | propsy: stan z hooka, tekst przycisku, opcjonalny koszt („ok. 0,08 USD”, F5), `children(version)` dla treści funkcji |
| `untrusted(label, text)`, `estimateCost(task, input)` | blok danych w prompcie; szacunek do rezerwacji i do wyświetlenia |
| `findSimilarProducts(actor, { categoryId, brand })` (`offers/server/queries`, spec D18) | do 5 produktów: tytuł i teksty opisu bez HTML (spec §7.2) |
| Pomocnik testów promptów | `expectPromptSnapshot(task, input)` i sprawdzenie `prompts.lock.json` (S1 zasada 7) |

Testy: zgodnie z `docs/testing.md` jest ich mało. Kilka testów int silnika, przypadki jednej reguły w jednej tabeli: limity i rezerwacje (K1–K6), propozycja od zlecenia do wyniku przez podpisaną wiadomość do workera (K7–K13), dziennik i ZDR na udawanym Gateway (K14, K17), podobne produkty (K18). Unit: szacunek kosztu, prompty (K15). K16 to reguła Biome. K19 macierz uprawnień. K20 sprawdza V1, bez testów komponentów.

## 7. Scalenie, review, odbiór

**Scalanie** po kolei: S1, U1. Po każdej części `typecheck` i `test:unit`, po ostatniej pełne `npm run check`. Nie może zostać żadne „not implemented”, a `fixtures.ts` nie może być importowane poza testami i stroną demonstracyjną.

| | Zakres |
|---|---|
| R1 (serwer) | przekroczenie budżetu: równoległe zlecenia, przełom dnia i miesiąca, rezerwacja po terminie, utrata Redis, worker przerwany w każdym kroku, spóźniona wiadomość, wiadomość doręczona dwa razy naraz, podwójne kliknięcie; wynik AI zapisany gdziekolwiek poza `aiProposals`; dane osobowe i treść promptów w logach i dzienniku; podpis QStash; import `ai` poza klientem i silnikiem; strona i zadanie testowe na produkcji |
| R2 (interfejs) | zgodność z `aiBar` makiety D F1 i tekstami spec §4, klawiatura, liczba odczytów (tylko w trakcie generowania, jeden na stronę), brak wpływu na sklep i inne strony panelu |

**V1, sprawdzenie w aplikacji** na dev-stacku z własną bazą, 1280 i 1440 px, oba motywy, na stronie demonstracyjnej:
- prawdziwe wywołanie zadania testowego kluczem dev: propozycja, poprawka, ponowne generowanie, przełącznik wersji, akceptacja; wpis w `aiUsage` z kosztem z Gateway,
- zamknięcie karty w trakcie generowania i powrót (K8), podwójne kliknięcie (K7),
- limit osoby i firmy: chwilowo obniżone limity w konfiguracji stacka albo wpisane liczniki w Redis stacka, oba komunikaty i odnowienie po zmianie dnia (ustawiony czas w Redis, nie w systemie),
- budżet 80%: dopisek z kwotą,
- błąd: chwilowo zły `AI_GATEWAY_BASE_URL` w kontenerze,
- autozapis innego pola na stronie działa w trakcie generowania (P1),
- każdy stan z `fixtures.ts`.
Koszt V1 najwyżej 1 USD razem z A1.

**Odbiór.** Użytkownik loguje się przez Google; w bazie `e2e-*` jego konto dostaje `role: "VERIFIED"` po pierwszym logowaniu (jak w F9). Koordynator przekazuje w jednej wiadomości: adres strony demonstracyjnej, listę do przeklikania (stany z §4 spec), tabelę kryteriów K1–K20 (spełnione, niespełnione, niesprawdzone i dlaczego), koszt wywołań z `aiUsage`, odstępstwa, drobne decyzje, ryzyka i listę z §8.

Scalenie do lokalnego `main` robi orkiestrator po akceptacji. W tym samym commicie: opis podłączania zadania AI w `docs/architecture.md` (dla F2–F5 i F10), status spec „wdrożona”. **Wdrożenie na produkcję nie należy do tego zadania.**

## 8. Uruchomienie (robi użytkownik, przed wdrożeniem na produkcję F2–F5 albo F10)

0. **Uwaga na pierwsze wdrożenie `main` z F0:** `AI_GATEWAY_API_KEY` jest wymagany do startu serwera, także gdy wdrażana jest inna funkcja (np. F7). Punkty 1 i 2 trzeba zrobić przed tym wdrożeniem.
1. **Klucz prod** w Vercel AI Gateway z budżetem 50 USD/mies. na kluczu; kredyty bez automatycznego doładowania albo z miesięcznym limitem doładowania 50 USD. Powiadomienia o budżecie w Vercel na e-mail właściciela.
2. Sekret `AI_GATEWAY_API_KEY` w Secret Manager i w `apphosting.yaml`. Backend `dev-testing` dostaje klucz dev w swoim `apphosting.yaml`, inaczej nie wystartuje.
3. **Zrobione na produkcji 2026-12-17** (cofnięcie: `--disable-ttl`). Polityki TTL Firestore: `aiProposals.expireAt` i `aiUsage.expireAt` (`gcloud firestore fields ttls update expireAt --collection-group=aiProposals --enable-ttl`, to samo dla `aiUsage`).
4. **Zrobione na produkcji 2026-12-17** (cofnięcie: `--clear-lifecycle`, zasobnik nie miał wcześniej reguł). Reguła cyklu życia Storage: usuwanie obiektów z przedrostkiem `ai-proposals/` po 40 dniach.
5. Do czasu F2–F5 i F10 AI w panelu nie jest nigdzie widoczne. Strona demonstracyjna nie istnieje na produkcji.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze produkcyjne, produkcyjny Firebase, push i wdrożenie; płatne wywołania poza kluczem dev i limitem 1 USD z §4; prawdziwy Gateway w testach; zapis do wspólnej bazy dev; zmiana istniejących kolekcji Firestore i kluczy Redis; nowe zależności poza `ai` i dostawcą Gateway; zmiana asercji w istniejących testach albo `skip`; `any`; rozszerzanie zakresu. **Nie należą do F0:** zadania i prompty F2–F5 i F10, wybór ich modeli, widok zużycia (`docs/NOTES.md`), zmiany w karcie modelu F1.

**Koordynator pyta użytkownika, gdy:** udawanie Gateway w testach jest niewykonalne (§5 fala 0); Gateway nie zwraca kosztu albo działa inaczej, niż zakłada spec §6; zadanie testowe kosztuje więcej niż zakłada §4; trzeba zmienić kontrakt z §6 w sposób widoczny dla F2–F5 albo F10; kryterium nie da się spełnić. Pozostali agenci pracują dalej. Decyzje trafiają do spec §10.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej: stan każdej części, gałąź, ostatni commit, wydany koszt AI, otwarte pytania. Aktualizuje go po każdym scaleniu. Nowy wątek zaczyna od tego pliku. Plik znika przy scaleniu do `main`.

## 11. Prompt

```text
Wdróż funkcję F0: fundament AI (serwis AI z limitami i budżetem, dziennik, propozycje z historią, pasek AI).

Jesteś koordynatorem. Przeczytaj główny AGENTS.md, docs/new-version/AGENTS.md,
docs/new-version/wdrozenie.md §1–§3 oraz implementation.md i spec.md
w docs/new-version/features/F0-fundament-ai/. Makiety nie ma: wzorem wyglądu paska jest
aiBar z makiety D F1, teksty ze spec §4.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli warunek 1–3 nie jest spełniony
(np. F9 nie jest jeszcze w main), zatrzymaj się i napisz, czego brakuje. Warunek 4
(klucz dev w .env.dev) zatrzymuje dopiero V1.

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 (A1), dwóch agentów
równolegle (S1, U1), recenzenci R1 i R2, sprawdzenie w aplikacji V1.

Zgadzam się na:
- agentów równolegle, każdy w osobnym worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F0-*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db) i kopię tokenu Allegro,
- płatne wywołania AI Gateway wyłącznie kluczem dev: A1 do zarejestrowania odpowiedzi
  i V1 na zadaniu testowym, razem najwyżej 1 USD.

Nie zgadzam się na push, PR, wdrożenie ani scalenie do main bez mojej akceptacji,
na operacje masowe na wspólnej bazie i sandboxie, ani na inne płatne wywołania AI.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Odbiór” w §7.
```
