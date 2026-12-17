# F5. Instrukcja wdrożenia dla grupy agentów

Dla koordynatora, czyli agenta w nowym wątku. Prompt startowy jest w §11.

Stan na 2026-12-16: spec zaakceptowana, kodu brak. F5 wdraża się w etapie 3 ([wdrozenie.md](../../wdrozenie.md) §5, pozycja 3F), z gałęzi `feature/F1-wystawianie` i do niej wraca, równolegle z F4. Ścieżki w `src/modules/drafts` powstają w F1 K2, więc przed startem sprawdź je w kodzie.

**Co obowiązuje, gdy dokumenty się różnią:**

1. zachowanie, dane i teksty: [spec.md](spec.md),
2. wygląd: etap „Zdjęcia” i okno zdjęcia w [makiecie D F1](../F1-wystawianie/mockup/wystawianie-d.html), poza różnicami ze spec §4,
3. treść poleceń dla AI: spec §3 i §7, potem [wzory-polecen.md](wzory-polecen.md),
4. struktura kodu: `docs/architecture.md` (sekcja „AI (F0)”), `docs/testing.md`, potem kod F2 albo F3 na gałęzi jako wzór,
5. podział pracy: ten plik.

## 1. Warunki startu

Niespełniony warunek 1–5 = stop i informacja dla użytkownika. Warunek 6 zatrzymuje tylko płatną próbę i V1 z prawdziwym modelem.

| # | Warunek | Jak sprawdzić |
|---|---|---|
| 1 | Etap Zdjęcia z F1 K2 działa bez AI na `feature/F1-wystawianie` | `stages/PhotosStage.tsx`, `progress-k2.md` |
| 2 | F1b jest scalone do tej gałęzi | `src/modules/drafts/server/cutout.ts` |
| 3 | F2 albo F3 jest scalone do tej gałęzi | `src/modules/ai/server/tasks.ts` |
| 4 | Koordynator K2 potwierdził punkty „F1 K2” ze spec §9 i powiedział, kto je robi | odpowiedź w wątku |
| 5 | `npm run check` przechodzi na czystej gałęzi bazowej, a kontrakt F12 jest ustalony (spełnione 2026-12-16, nie zmienia silnika F0) | uruchomić |
| 6 | Konto Vercel ma płatne kredyty, klucz dev działa z modelem obrazów | fala 0. Odmowa 403 `RestrictedModelsError` znaczy darmowe kredyty |

## 2. Pytania na start

| # | Pytanie | Rekomendacja |
|---|---|---|
| Q1 | Czy kupiłeś kredyty AI Gateway? | najmniejsza kwota, najlepiej ok. 10 USD, bez automatycznego doładowania. Zakup kończy darmowe 5 USD miesięcznie |

Bez kredytów praca idzie dalej na udawanym Gateway. Scalenie czeka na próbę.

## 3. Warianty zrównoleglenia

| | A. Jeden implementer | B. Silnik, potem serwer i ekran (rekomendowany) | C. Osobny agent na każdy rodzaj zdjęcia |
|---|---|---|---|
| Podział | jeden agent po kolei | fala 0: silnik i kontrakt. Potem S1 serwer i U1 ekran | miniaturka, w użyciu, to samo ujęcie |
| Konflikty | brak | małe: granicą jest `photoProposal.ts` i trzy akcje | duże: to samo okno, zlecenie i przyjęcie |
| Czas | najdłuższy | krótszy | nie krótszy, dochodzi scalanie |
| Koszt | najniższy | średni | najwyższy |

**Dlaczego B:** okno jest największą częścią i nie zależy od treści poleceń, a serwer da się sprawdzić testami bez ekranu. Silnik musi być pierwszy, bo korzystają z niego obie strony. To ocena, nie pomiar.

## 4. Przebieg

```
Fala 0   E1 zmiany silnika F0, próba, kontrakt      koordynator
Fala 1   S1 zadania i serwer                     ┐  2 agentów równolegle
         U1 kafelki i okno                       ┘
         scalenie S1, potem U1                      koordynator
Fala 2   R1 review                                  1 recenzent, poprawki: S1 i U1
         V1 sprawdzenie w aplikacji                 1 agent
Fala 3   scalenie do feature/F1-wystawianie         koordynator F1 K2
         odbiór razem z całym wystawianiem          użytkownik
```

| Rola | Model |
|---|---|
| Koordynator z E1, R1, V1 | Opus 5.5 |
| S1, U1 | Sonnet 5.5 |

E1 pisze Opus, bo błąd w limitach albo rezerwacji oznacza przekroczony budżet lub podwójną opłatę.

**Gałęzie.** Główna `feature/F5-zdjecia-ai` od `feature/F1-wystawianie`. Agenci na `feature/F5-zdjecia-ai-s1` i `-u1` od głównej po fali 0, każdy w osobnym worktree. Bez push i bez PR.

**Zasoby.**
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<od orkiestratora>`. Dwa numery, inne niż F4. W nowym worktree `npm ci --prefer-offline`.
- `typecheck`, `build`, `check` i testy int przez `flock /tmp/kama-heavy.lock <polecenie>`. Biome i testy unit bez blokady. Pełne `npm run check` uruchamia koordynator.
- **Dev-stack:** jeden na całe F5, dla U1 i V1. Gdy `docker ps` pokazuje dwa, nie uruchamiaj trzeciego: V1 robi się po scaleniu na stacku koordynatora K2, za jego zgodą.
- **Płatne wywołania:** tylko kluczem dev, razem najwyżej **1 USD**. Na wejściu wyłącznie narysowany obrazek, nigdy zdjęcie buta.

## 5. Zakres i własność plików

### Fala 0: koordynator

Wynik trafia do `tech-notes.md` w tym katalogu.

1. **Silnik** (spec §5 „Zmiany w silniku F0”) z testami int limitów: zdjęcie przy 34,95 USD odmawia, tekst przechodzi, dwa równoczesne zdjęcia mieszczą się pod progiem, odtworzenie licznika z dziennika działa z nowym progiem.
2. **Próba** (po Q1), 2 wywołania: kwadrat z 3 narysowanymi obrazkami i pion jako poprawka. Zapisz:

| Co sprawdzić | Gdy nie działa |
|---|---|
| `size` i `providerOptions.openai.quality` docierają: wymiary pliku i liczba tokenów | stop, pytanie do użytkownika: bez jakości nie da się przewidzieć kosztu |
| JPEG przez `outputFormat` | zostaje PNG, `thumbPath` i metadane dostosuj |
| prawdziwy koszt i tokeny, czas | `typicalPerImage` = koszt kwadratu z 3 zdjęciami, `perImage` = koszt pionu z 4 zdjęciami, wzorem i poprzednią wersją (6 obrazów), z zapasem 20% |
| `DigitalSourceType` w pliku (XMP) i C2PA | `src/lib/aiImageMetadata.ts` według §6 |

3. **Sprawdzenia w K2** (spec §9): pole `ai`, tworzenie zdjęcia, `isAiCoCreated`, „Cofnij” po zmianie `photoIds`, co dzieje się z dokumentem zdjęcia po usunięciu z koloru. Brak zgłoś koordynatorowi K2. Sam tych plików nie zmieniasz.
4. **Kontrakt:** `photoProposal.ts` ze schematami, puste funkcje i akcje z §6, wpisy w miejscach rejestracji, przykładowe stany dla U1. `npm run check` przechodzi.

### Fala 1

| Agent | Pliki | Kryteria (spec §8) |
|---|---|---|
| **S1** | `src/modules/drafts/photoProposal.ts` z testem unit, `src/modules/drafts/server/photoAi.ts` z testem int, `src/lib/aiImageMetadata.ts`, `tests/fixtures/ai/F5.*`, wpisy F5 w miejscach rejestracji | K2, K4–K8, K10, K12, K16 |
| **U1** | `src/modules/drafts/components/stages/photos-ai/*` i jego osadzenie w `PhotosStage.tsx` | K1, K5, K6, K9, K11 (ekran), K13, K15, K17 |

K3 i K14 należą do fali 0, K11 po stronie publikacji do K2.

**Zasady dla S1:**
- Ścieżki plików ustala serwer ze świeżo odczytanej wersji roboczej. Z przeglądarki przychodzą tylko identyfikatory i teksty.
- Przy `fix` dane pochodzą z `output` zapisanej wersji. Rodzaj zadania też: poprawka „tego samego ujęcia” zostaje tym zadaniem.
- Plik w `drafts/` bez `makePublic`.

**Zasady dla U1:**
- Przed generowaniem i po przyjęciu czeka na koniec autozapisu. Gdy zapis się nie uda, nie woła `confirmAiPhoto`.
- Zapis `photoIds` idzie przez `save` z propsów etapu, tą samą drogą co zmiana kolejności, żeby działało „Cofnij”.
- Dane okna trzyma jeden stan na kolor. Odpowiedź z serwera nie kasuje tego, co ktoś właśnie wpisuje.
- Podglądy używają istniejących komponentów okna zdjęcia. Nowych zależności nie ma.

### Podział plików z F4, F1b i K2

| Pliki | Właściciel |
|---|---|
| tabela fali 1, silnik F0 w zakresie ze spec §5 (`src/integrations/ai/client.ts`, `src/server/ai/*`, pasek, jego teksty, `activeLimit`, `fixtures.ts`), testy silnika | **F5** |
| `stages/DescriptionStage.tsx`, `stages/description/*`, `description*`, `tests/fixtures/ai/F4.*` | F4, zakazane dla F5 |
| `parameters*`, `titles*` | F2 i F3, zakazane |
| `cutout*`, `services/cutout`, `src/lib/photoFormat.ts` | F1b, zakazane |
| schemat wersji roboczej, `stages.ts`, hook autozapisu, strona karty, publikacja, `PhotosStage.tsx` poza miejscem na AI | F1 K2, zakazane |
| moduły `offers` i `catalog` | zakazane |

F4 korzysta z silnika bez zmian. Zmiany F5 nie mogą zmienić sygnatur zadań tekstowych ani tekstów paska dla nich.

**Miejsca rejestracji.** Każda funkcja dopisuje tylko swoje linie, cudzych nie przestawia.

| Plik | Dopisek F5 |
|---|---|
| `src/server/ai/models.ts` | wpisy `photos` i `photoScenes`, do tego typ obrazu ze spec §5 |
| `src/modules/ai/server/tasks.ts` | cztery zadania |
| `src/modules/drafts/server/service.ts` | eksport z `photoAi.ts` |
| `src/modules/drafts/actions.ts` | akcje z §6 |
| `tests/fixtures/ai/prompts.lock.json` | wpisy `F5.*`, tylko przez `UPDATE_PROMPTS=1` |

Konflikt rozwiązuje gałąź scalana jako druga: zostają wpisy obu. Dla `prompts.lock.json` weź wersję z gałęzi bazowej i uruchom swój test z `UPDATE_PROMPTS=1`.

### Brief dla każdego agenta

Agent nie zna rozmowy. Brief zawiera: cel i zakres, pliki dozwolone i zakazane, lekturę (główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, `spec.md`, ten plik, `tech-notes.md`, spec F0 §4 i §7, spec F1 §2 i §9; dla S1 także `wzory-polecen.md`; dla U1 funkcje `aiSlot` i `stagePhotos` oraz okno zdjęcia z `../F1-wystawianie/mockup/wystawianie-d.js`), kryteria, polecenia z §4, zakazy z §9 i obowiązek zgłoszenia sprzeczności zamiast zgadywania. Odpowiedź do 25 linii: gałąź i SHA, co zrobione, wyniki testów, odstępstwa, pytania.

## 6. Kontrakty

Nazwy może doprecyzować fala 0, znaczenia nie zmienia.

| Kontrakt | Zawartość |
|---|---|
| `photoSubjectKey(draftId, colorId, kind)`, `scenesSubjectKey(draftId)` | klucze ze spec §5. Korzysta z nich też strona karty |
| `aiPhotoId(subjectKey, { n, createdAt })` | stały identyfikator przyjętego zdjęcia. Liczy go ekran i serwer, więc `getProposalVersion` zwraca też `createdAt` |
| `placeAiPhoto(color, photos, photoId, kind)` | nowe `photoIds`: w miejscu poprzedniego zdjęcia tego rodzaju, inaczej miniaturka pierwsza, w użyciu ostatnie |
| `defaultShoeText(draft)` | „kategoria, EU od–do” albo pusty tekst |
| `generatePhoto(actor, { draftId, colorId, kind, request, fix? })` | `authorize` → wersja robocza, blokada osoby, tryb → zdjęcia i wzór → `requestProposal`. Zwraca jego wynik |
| `suggestScenes(actor, { draftId, colorId, photoIds, shoe })` | te same sprawdzenia, zadanie `F5.scenes` |
| `acceptAiPhoto(actor, { draftId, colorId, kind, n })` | kopiuje plik do `drafts/`, w razie potrzeby dopisuje metadane, tworzy `draftPhotos` usługą z K2. Zwraca `photoId`. Nie zmienia `photoIds`. Powtarzalne. Odmawia, gdy to zdjęcie jest już w innym kolorze |
| `confirmAiPhoto(actor, { draftId, colorId, kind, n })` | sprawdza, że zdjęcie jest w kolorze, i woła `markProposalAccepted` z `edited: false` |
| `ensureAiMetadata(bytes)` | zwraca JPEG z polem XMP `Iptc4xmpExt:DigitalSourceType` = `http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia`. Gdy już jest, nic nie zmienia. Nie dekoduje obrazu |

**Testy** (mało, `docs/testing.md`):
- unit: `placeAiPhoto` jedną tabelą, `ensureAiMetadata` na małym JPEG, wzory promptów z F0,
- int silnika: limity z fali 0 (K14), rozmiar i jakość w żądaniu do udawanego Gateway (K3),
- int F5: od `generatePhoto` przez podpisaną wiadomość do wersji z zapisanym `output`, bez zmiany wersji roboczej (K8). Odmowy: cudze zdjęcie, zdjęcie AI, brak blokady (K2, K16). Dwa razy `acceptAiPhoto` = jedno zdjęcie (K10). `fix` po usunięciu zdjęcia źródłowego (K7).

Bez testów komponentów i bez prawdziwego modelu w `npm run check`.

## 7. Scalenie, review, odbiór

**Scalanie fali 1:** S1, potem U1. Po każdej `typecheck` i `test:unit`, po U1 pełne `npm run check`.

**R1 sprawdza:** czy jakakolwiek ścieżka woła model bez kliknięcia albo dwa razy, zachowanie limitów przy równoczesnych zadaniach i po utracie licznika, teksty limitów dla F2–F4 bez zmian, przyjęcie przerwane po każdym kroku, „Cofnij” po zastąpieniu wersji, zdjęcie AI przeniesione do innego koloru, usunięty wzór „tego samego ujęcia”, usunięty kolor w trakcie, dwa okna i dwie osoby, żądanie wprost na serwer z cudzym `photoId`, publiczny dostęp do plików w `drafts/`, treść promptu w logach, pliki spoza §5, zgodność ze spec §4, klawiaturę.

**V1 w aplikacji**, 1280 i 1440 px, oba motywy, na udawanym Gateway:
- każdy stan ze spec §4. Limity przez wpisane liczniki w Redis stacka, błąd przez zły `AI_GATEWAY_BASE_URL`,
- miniaturka i zdjęcie w użyciu od okna do przyjęcia, poprawka, powrót do wersji, zastąpienie, „Cofnij”, drugi kolor z tym samym ujęciem, odświeżenie w trakcie,
- druga osoba na tym samym modelu, etap wykonany bez AI,
- wystawienie na sandboxie, jeśli K2 ma już publikację: w ofercie jest `aiCoCreatedContent`. Inaczej zostaje to w odbiorze K2.

**Jakości zdjęć w dev nie oceniamy** (decyzja użytkownika).

**Scalenie** do `feature/F1-wystawianie` robi koordynator K2, po zielonym `npm run check` i zamkniętym review. Kolejność F4 i F5 jest dowolna.

**Przekazanie** w jednej wiadomości: gałąź i SHA, co przeklikać, tabela K1–K17 (spełnione, niespełnione, niesprawdzone i dlaczego), zmierzony koszt i liczba zdjęć w budżecie, odstępstwa, drobne decyzje, ryzyka.

W commicie scalenia: status spec „wdrożona na gałęzi wystawiania”, w `docs/NOTES.md` zmierzony koszt i to, czego nie widać w kodzie.

## 8. Uruchomienie (robi użytkownik)

Oprócz listy F0 ([implementation.md](../F0-fundament-ai/implementation.md) §8):

1. **Kredyty** dla konta, z którego korzysta klucz produkcyjny. Budżet klucza 50 USD.
2. **Prywatność plików na zasobniku produkcyjnym.** Sprawdzone 2026-12-17: zasobnik nie ma ról dla `allUsers` ani `allAuthenticatedUsers`, listowanie blokują reguły z `storage.rules`, usuwanie `ai-proposals/` po 40 dniach działa. Reguła `get: if true` obejmuje też `drafts/` i `ai-proposals/`, więc plik o znanej ścieżce da się pobrać. Ścieżki zawierają losowe UUID, a aplikacja używa podpisanych linków; ewentualne zawężenie `get` to osobna decyzja właściciela. Pierwotna lista sprawdzeń: Przed włączeniem sprawdzić (agent tylko za osobną zgodą na odczyt produkcji):
   - plik z `ai-proposals/` i `drafts/` otwarty bez logowania przez `storage.googleapis.com` i `firebasestorage.googleapis.com` daje odmowę,
   - zasobnik nie ma ról dla `allUsers` i `allAuthenticatedUsers` ani domyślnego publicznego dostępu do nowych plików,
   - listy plików nie da się pobrać bez logowania,
   - działa usuwanie `ai-proposals/` po 40 dniach.
3. **Pierwsze zdjęcia:** 5 różnych butów, w tym dziecięce i z zamkiem po jednej stronie. Ok. 1–2 USD. Dopiero potem zwykła praca.
4. Przy pierwszej ofercie sprawdzić, że Allegro pokazuje oznaczenie AI na właściwych zdjęciach.

Zmiana modelu, jakości i progu 35 USD to zmiana w kodzie i wdrożenie.

## 9. Zakazy i kiedy zapytać

**Zakazy:** klucze i projekt produkcyjny, push, PR, wdrożenie, scalenie do `main`, operacje masowe na wspólnej bazie i sandboxie, wysyłanie zdjęć butów do modeli, płatne wywołania ponad 1 USD, zakup kredytów, nowe zależności, `any`, `skip`, zmiany w plikach F2, F3, F4, F1b i K2, rozszerzanie zakresu.

**Nie należą do F5:** zdjęcia AI w wystawionych produktach, generowanie dla wielu kolorów naraz, ocena wyniku przez AI, edycja poleceń (F12), wgrywanie gotowych zdjęć AI z zewnątrz, maska i ręczne malowanie.

**Koordynator pyta użytkownika, gdy:** zdjęcie kosztuje ponad 0,15 USD, rozmiar albo jakość nie przechodzą przez Gateway, model jest niedostępny, K2 nie ma czegoś, bez czego kryterium nie da się spełnić, spec i makieta D są sprzeczne poza różnicami ze spec §4. Pytania zbiera i zadaje razem. Decyzje trafiają do spec §10.

## 10. Po przerwaniu pracy

Koordynator prowadzi `progress.md` w tym katalogu na gałęzi głównej F5: odpowiedź na Q1, stan fal, gałęzie, ostatni commit, wydany koszt AI, otwarte pytania. Aktualizuje go po każdej fali. Nowy wątek zaczyna od tego pliku. Przed ponowieniem próby sprawdza w nim wydaną kwotę. Plik znika przy scaleniu, `tech-notes.md` zostaje.

## 11. Prompt

```text
Wdróż funkcję F5: zdjęcia z AI w etapie „Zdjęcia” nowego wystawiania.

Jesteś koordynatorem (poziom 2 w docs/new-version/wdrozenie.md §1). Pracujesz z gałęzi
feature/F1-wystawianie i do niej wracasz. Przeczytaj główny AGENTS.md,
docs/new-version/AGENTS.md, docs/new-version/wdrozenie.md §1–§3 oraz implementation.md, spec.md
i wzory-polecen.md w docs/new-version/features/F5-zdjecia-ai/. Osobnej makiety nie ma: wzorem
jest etap „Zdjęcia” z makiety D F1, a różnice opisuje spec §4.

Najpierw sprawdź warunki z §1 implementation.md. Jeśli warunek 1–5 nie jest spełniony,
zatrzymaj się i napisz, czego brakuje. Zadaj od razu pytanie Q1 z §2 i pracuj dalej.

Potem pracuj dokładnie według implementation.md, wariant B: fala 0 ze zmianami silnika, próbą
i kontraktem, dwóch implementerów (S1 serwer, U1 ekran), review (R1), sprawdzenie w aplikacji (V1).
Równolegle może pracować F4: trzymaj się podziału plików z §5.

Zgadzam się na:
- subagentów w osobnych worktree, z modelami z §4,
- lokalne commity i scalanie na gałęziach feature/F5-zdjecia-ai*,
- jeden dev-stack z własną bazą (scripts/dev-stack.sh up --own-db), tylko gdy na maszynie
  działa najwyżej jeden inny,
- płatne wywołania AI Gateway kluczem dev, razem najwyżej 1 USD, wyłącznie na narysowanych
  obrazkach.

Nie zgadzam się na wysyłanie zdjęć butów do modeli, zakup kredytów, push, PR, wdrożenie,
scalenie do main, odczyt produkcji ani operacje masowe na wspólnej bazie i sandboxie.

Istotnych decyzji spoza spec nie podejmuj sam. Pytania zbieraj i zadawaj razem.
Na koniec daj mi to, co opisuje „Przekazanie” w §7.
```
