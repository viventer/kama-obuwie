# F6. Nocny automat zestawów: plan implementacji

Status 2026-12-19: plan zaakceptowany przez użytkownika. Kodu nie ma.

## 1. Co wygrywa przy sprzeczności

1. Zachowanie: [spec.md](spec.md) automatu, dla reszty ekranu [spec.md F6](../spec.md).
2. Wygląd i teksty: zaakceptowana makieta [automat-a.html](../mockup/automat-a.html). Część automatu ma wyglądać jak zakładka „Rabaty ilościowe”, więc wzorem kodu są `src/modules/quantity-discounts/components/{SettingsBar,PageDialog,QuantityDiscountsScreen}.tsx`. Makieta nie jest wzorem kodu.
3. Struktura: `docs/architecture.md`, `docs/testing.md`, obecny kod `src/modules/bundles`.

Ten plan nie zmienia doboru butów, rozmiarów ani sezonów z F6. Mniejszy zakres niż w planie wolno zrobić tylko po pytaniu do użytkownika.

## 2. Warunki startu

| Warunek | Jak sprawdzić | Gdy brak |
|---|---|---|
| Pliki `automat/` i `mockup/automat-a.html` są w gałęzi startowej | `git ls-tree -r --name-only HEAD docs/new-version/features/F6-zestawy-obuwia` | stop, w nowym worktree ich nie będzie |
| Gałąź od aktualnego `main` | `git merge-base --is-ancestor main HEAD` | stop |
| Poprawka daty utworzenia oferty w `main` (stan 2026-12-19: niezacommitowana w gałęzi `t3/missing-set-suggestions`) | `git grep -n createdAt main -- src/modules/offers/server/publication/prepare.ts` daje wynik | można kodować, nie wolno włączyć: model wystawiony z panelu bez `createdAt` nie ma wieku i automat go pominie |
| Próba F6 §8 na produkcji: jeden model bez zestawu, jeden z zestawem Allegro, kontrola następnego dnia (punkt B6 listy spraw właściciela) | odpowiedź użytkownika | można kodować, nie wolno włączyć: usuwania zestawów ALLEGRO przez API nikt nie potwierdził, w sandboxie ich nie ma |
| Zgoda na stack z własną bazą i oferty `[TEST F6]` w sandboxie | prompt startowy | stop przed falą 3 |

## 3. Pytania na start

Brak. Rozstrzygnięcia są w tabeli decyzji w spec.md.

## 4. Podział

| | A: jeden agent | **B: kontrakty, potem serwer i ekran (zalecany)** | C: czterech agentów |
|---|---|---|---|
| Agenci | 1 × Opus | koordynator Opus, serwer Opus, ekran Sonnet, review Opus | kontrakty, sprawdzenie, publikacja, ekran |
| Konflikty plików | brak | brak, rozłączne pliki | duże: sprawdzenie i publikacja dzielą magazyn |
| Koszt | najmniejszy | średni | największy |
| Wada | długi kontekst, autor sam ocenia kod, który kasuje zestawy | jedno scalanie | więcej uzgadniania niż pracy |

## 5. Kontrakty i dane

**Firestore `bundleAutomation/AL1`** (tylko serwer, brak dokumentu = wyłączony): `enabled`, `updatedAt`, `updatedBy`, `lastRun?`:
`{ runId, trigger: "night" | "panel", startedAt, finishedAt: string | null, season, status: "running" | "done" | "partial" | "failed", created, removed, unpublishedModels, skipped: { edited, partial, categories, active }, skippedModels: { name, reason }[] (najwyżej 100), error: string | null }`. Nieznane liczby to `null`, nigdy 0.
- Przełącznik i `lastRun` zapisywać osobnymi polami, żeby jeden zapis nie cofał drugiego. Starszy przebieg nie nadpisuje nowszego (transakcja, porównanie `startedAt`).
- Liczby publikacji liczyć od nowa z migawki przebiegu po każdej części, nie zwiększać licznika. Ponowiona wiadomość QStash nie może policzyć zestawu dwa razy.

**Redis:**
- `bundles:run:<runId>`: migawka przebiegu w kształcie `StoredBundles`, ale tylko wybrane propozycje i potrzebni im kandydaci, z postępem części i usuniętymi id. TTL 35 dni: „Ponów” i przycisk ostrzeżenia w F9 muszą mieć z czego czytać.
- `bundles:automation:preview`: `{ runId, preparedAt, by }`, czeka na potwierdzenie. Nieważny po nowszym przebiegu, po jakiejkolwiek publikacji zestawów albo po zmianie dnia w Warszawie.
- `bundles:automation:lock`: `queued` albo `running` z właścicielem. Wzór `queueLock`, `claimLock`, `releaseLock` z `src/modules/quantity-discounts/server/store.ts`. Kodu nie importować między modułami, Biome tego zabrania.

Funkcje `src/modules/bundles/server/store.ts` (`readBundles`, `savePartProgress`, `markAutomaticBundleDeleted`) dostają miejsce odczytu: lista panelu albo `runId`. `PublishSettingsSchema` dostaje `runId: z.uuid().optional()`. Brak pola = publikacja z panelu, więc akcje sprzed wdrożenia działają dalej.

**Akcja F9:** ten sam typ `bundle-publish`, id `auto-<runId>`. Wspólny typ daje wspólne blokady części z publikacją ręczną, stałe id sprawia, że drugie wywołanie zwraca tę samą akcję. Autor: System w nocy, osoba przy „Uruchom teraz”.

**Operacje panelu** (`createAction`, uprawnienie `panel.access`): `setBundleAutomation(enabled)`, `startAutomationRun()`, `confirmAutomationRun(runId)`, `cancelAutomationRun(runId)`.

**Odczyt strony:** `getBundleAutomationView(actor)` → ustawienie, `lastRun`, stan (`idle | checking | ready | publishing | manual`), podgląd do potwierdzenia, postęp z liczników F9, problemy do sprawdzenia. Błąd odczytu ustawień i błąd odczytu F9 wracają osobno, nigdy jako puste dane.

## 6. Przebieg na serwerze

1. `POST /api/jobs/bundles` przez `qstashPostHandler`, wzór `src/app/api/jobs/quantity-discounts/route.ts`. Bez treści = noc, `{ runId }` = „Uruchom teraz”. Id nocy wyliczać z id wiadomości QStash, żeby ponowna dostawa kontynuowała ten sam przebieg. Wyłączony automat: 200 i żadnej zmiany.
2. Trwa publikacja albo sprawdzenie z panelu lub inny przebieg: odpowiedź 500 bez zgłoszenia, QStash ponawia. Zgłoszenie dopiero przy ostatniej dostawie.
3. Odczyt: wydzielić z `runCheck` w `server/check.ts` część, która czyta i liczy propozycje, bez `replaceBundles`. Korzystają z niej oba sprawdzenia. Niepełny odczyt = błąd, zero publikacji.
4. Załatwić stare problemy (§7), potem wybrać modele: `listOf` = `new` (do 30 dni, co najmniej 3 różne kategorie Allegro, bez pokrytych rozmiarów). Pominąć modele z poprawioną propozycją na liście panelu oraz z częścią zablokowaną w F9. Policzyć powody pominięcia.
5. Zapisać migawkę. Noc: od razu punkt 6. Panel: zapisać podgląd i czekać. Gdy nie ma nic do zrobienia, zapisać wynik bez okna.
6. Start publikacji: jeszcze raz przeczytać poprawki i blokady, wykluczyć nowe kolizje i zacząć `startBackgroundAction`. Zakres po potwierdzeniu może się tylko zmniejszyć. Konflikt blokady jednej części nie może zatrzymać pozostałych.
7. `perform` odmawia, gdy migawka ma ponad 24 h. `verify` działa dalej, bo tylko sprawdza, co już powstało. Reszta publikacji bez zmian: świeży odczyt, usuwanie tylko zestawów ALLEGRO dopuszczonych przez `isConfirmed`, zapis wysłanych ofert przed wysłaniem.
8. Po udanej części: zaktualizować `lastRun` i oznaczyć jako opublikowaną tę samą część na liście panelu, jeśli ma te same oferty i nie jest poprawiona.
9. Awaria całego przebiegu: `reportTaskFailure` z nowym wpisem `AUTOMATIC_TASKS.bundles` oraz `lastRun.error`. Udane sprawdzenie: `reportTaskSuccess`. „Ponów” w „Akcjach w tle” uruchamia podgląd, publikacja nadal wymaga potwierdzenia na stronie.
10. Serwer odmawia w trakcie przebiegu: przełącznika, `startCheck`, `startPublish`, drugiego „Uruchom teraz”. Poprawianie propozycji (`updateProposal`) zostaje dozwolone.

Sprawdzenie musi się zmieścić w jednym żądaniu. Czasu na produkcji nie znamy (log `[bundles.check] elapsedMs`). Na stacku zmierzyć i podać, ile ofert i zestawów było w próbie. Gdy zbliża się do 4 minut, zatrzymać się i zapytać, nie dokładać dzielenia na etapy na zapas.

## 7. Modele do sprawdzenia

- Źródło: nieudane i ostrzegawcze elementy niezałatwionych akcji `auto-*`, pogrupowane według modelu. Bez własnej kolejki i bez drugiego stanu załatwienia. Blok postępu publikacji ręcznej (`BundleStatus.tsx`) pomija akcje `auto-*`.
- Następny krok w wierszu: „jutro o 4:00”, „minęło 30 dni, przygotuj ręcznie” albo „automat jest wyłączony”. Liczyć z bieżącej daty i ustawienia, nie zapisywać.
- Niepewny wynik: element kończy jako `transient_error` i zwalnia blokadę, tak jak dziś w F6 (`publishOperation` nie ma `repeatRisk`). Następna noc sprawdza stan i albo zamyka problem, albo tworzy zestaw (decyzja użytkownika 2026-12-19).
- Załatwienie pojedynczego elementu: nowa mała funkcja w `src/server/background-actions/service.ts` na `claimDecision` i `saveItemResult`. `claimDecision` przyjmuje dziś tylko `needs_check` i `warning`, więc trzeba dopuścić stany błędu. Nie używać `resolveReplacedAction`, bo zamyka całą akcję z cudzymi błędami.
- Dowód załatwienia: po pełnym sprawdzeniu (ręcznym lub automatycznym) albo po udanej publikacji wszystkie aktywne oferty nieudanej części wyświetlają nasz zestaw. Porównywać oferty, nie numer części. Część bez żadnej aktywnej oferty nie jest dowodem i zostaje.
- Nowa nieudana próba tych samych ofert zastępuje starszy wpis, żeby jeden model nie mnożył zgłoszeń co noc.

## 8. Fale i pliki

**Fala 0, koordynator (Opus).** Schematy i typy, klucze i funkcje magazynu, sygnatury akcji i odczytu z danymi przykładowymi dla każdego stanu makiety, funkcja załatwiania elementu w F9. Pliki: `src/modules/bundles/{schemas,actions,fixtures}.ts`, `src/modules/bundles/server/{store,automation-store}.ts`, `src/server/background-actions/{service,store}.ts`. Po niej commit, od którego startują S1 i U1.

**Fala 1, równolegle:**

| Agent | Zakres | Pliki (jedyny właściciel) | Kryteria ze spec.md |
|---|---|---|---|
| S1, Opus | przebieg, publikacja, problemy, trasa, zadanie systemowe | `src/modules/bundles/server/*` poza magazynem (nowe: `automation.ts`, `issues.ts`), `src/app/api/jobs/bundles/route.ts` (nowy), `src/server/background-actions/system-tasks.ts`, `src/modules/background-actions/server/system-tasks.ts`, `tests/int/**`, `tests/drivers/**`, `tests/unit/modules/bundles/**` | 1–6, 7 po stronie danych |
| U1, Sonnet | pasek, komunikaty, okna, postęp | `src/modules/bundles/{components,hooks}/**` (nowe: `AutomationBar.tsx`, `AutomationNotices.tsx`, `AutomationDialogs.tsx`), `src/app/admin-panel/offers/bundles/page.tsx` | 2, 5, 7 po stronie ekranu |

`src/app` importuje z modułu tylko `server/service` i `server/queries`, więc S1 eksportuje przez nie nowe funkcje. U1 do scalenia pracuje na danych przykładowych.

**Fala 2.** Scalenie S1, potem U1. Review przez Opusa, który nie pisał kodu, w tej kolejności: usuwanie zestawów, podwójna publikacja, gubienie problemów, blokady, zgodność z makietą. Poprawki.

**Fala 3.** Sprawdzenie w działającej aplikacji: stack z własną bazą, sandbox, oferty `[TEST F6]`, wszystkie stany makiety w obu motywach i na 390 px. Stan „ładowanie ustawień” odpada, bo ustawienia renderuje serwer.

**Testy integracyjne (tylko te, na istniejących atrapach):**
1. Noc z wyłączonym automatem nic nie zmienia. Z włączonym publikuje nowy model, pomija poprawiony i częściowo pokryty.
2. Ta sama wiadomość dostarczona dwa razy daje jeden zestaw i te same liczby.
3. „Uruchom teraz” bez potwierdzenia nie pisze do Allegro. Nieaktualny podgląd jest odrzucany.
4. Poprawka między sprawdzeniem a publikacją wyklucza tylko ten model.
5. Z dwóch błędów zamyka się tylko ten, którego oferty mają nasz zestaw.
6. Zestaw USER nigdy nie jest usuwany przez automat.

Do tego wpis trasy w `tests/int/auth-matrix/policy.ts` i test jednostkowy wyboru modeli z dniem granicznym.

## 9. Brief agenta

Przeczytaj `AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, ten plik, spec.md i makietę. Zmieniaj tylko swoje pliki. Potrzebna zmiana w cudzym pliku: napisz do koordynatora. Kod, komentarze, logi i tytuły testów po angielsku, teksty panelu po polsku. Commituj na swojej gałęzi. Raport: co działa i czym to sprawdzono, czego nie sprawdzono, odstępstwa od spec i makiety.

Ograniczenia: Node 22 i Docker, osobny `TEST_SLOT` dla każdego agenta, ciężkie polecenia (`typecheck`, `check`, testy int, build) przez `flock /tmp/kama-heavy.lock`, jeden dev-stack na całą funkcję i najwyżej dwa na maszynie. Adres stacka: `scripts/dev-stack.sh info`.

## 10. Odbiór i uruchomienie

Użytkownik dostaje w jednej wiadomości: adres, co przeklikać, tabelę kryteriów (spełnione, niespełnione, niesprawdzone i dlaczego), odstępstwa, ryzyka. Sandbox nie ma zestawów ALLEGRO, więc ich usuwanie zostanie w tabeli jako niesprawdzone.

Po odbiorze i osobnej zgodzie na produkcję, w tej kolejności:
1. Wdrożenie. Automat jest wyłączony i niczego nie zmienia.
2. „Uruchom teraz” do okna potwierdzenia i „Anuluj”: pokazuje liczbę zestawów do utworzenia i usunięcia oraz pominięte modele. Z logu czas sprawdzenia.
3. Warunki z §2 (data utworzenia, próba F6 z zestawem Allegro i kontrola następnego dnia).
4. Pierwszy potwierdzony przebieg z panelu, następnego dnia kontrola na Allegro.
5. Harmonogram QStash `CRON_TZ=Europe/Warsaw 0 4 * * *` na `POST /api/jobs/bundles`, 3 ponowienia, po sprawdzeniu limitów planu. Potem włączenie przełącznika.

Wycofanie: wyłączyć przełącznik, w razie potrzeby usunąć harmonogram. Usuniętych zestawów Allegro nie da się odtworzyć.

## 11. Zakazy i kiedy pytać

Bez kluczy, danych i wdrożeń produkcyjnych. Bez push i bez scalania do `main` bez akceptacji użytkownika. Bez osłabiania testów, nowych zależności, historii przebiegów i zmian reguł F6. Bez masowych operacji w sandboxie i na wspólnej bazie dev.

Pytać, gdy: spec i makieta są sprzeczne, Allegro działa inaczej niż w `api-notes.md`, kryterium jest nie do spełnienia, zmiana w F9 wykracza poza jedną funkcję z §7.

## 12. Po przerwie

Koordynator prowadzi `automat/progress.md`: stan każdej części, gałąź, ostatni commit, odpowiedzi użytkownika, otwarte pytania. Nowy wątek zaczyna od tego pliku.

## 13. Prompt startowy

```text
Wdróż F6: nocny automat zestawów obuwia.

Jesteś koordynatorem. Przeczytaj AGENTS.md, docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md
oraz docs/new-version/features/F6-zestawy-obuwia/automat/implementation.md i spec.md.
Zaakceptowana makieta: docs/new-version/features/F6-zestawy-obuwia/mockup/automat-a.html.

Pracuj na gałęzi feature/F6-automat od aktualnego main, według implementation.md, podział B.
Gdy warunek z §2 oznaczony „stop” nie jest spełniony, zatrzymaj się i powiedz, czego brakuje.

Zgadzam się na: subagentów w osobnych worktree (S1 i review Opus, U1 Sonnet), lokalne commity i scalenia
na gałęziach roboczych, jeden dev-stack z własną bazą (--own-db), oferty [TEST F6] w sandboxie Allegro.
Nie zgadzam się na: push, wdrożenie, scalenie do main, odczyt i zmianę danych produkcyjnych.

Istotnych decyzji spoza specyfikacji nie podejmuj sam, zbierz pytania w jeden formularz.
Na koniec podaj to, co opisuje §10.
```
