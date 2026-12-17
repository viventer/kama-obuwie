# F1 K2: stan prac

Dla koordynatora i wątku, który przejmie pracę. Aktualizowany po każdym scaleniu, znika przy scaleniu do `main`.

## Stan

| Część | Gałąź | Stan |
|---|---|---|
| Warunki §1 K2 | – | spełnione 2026-12-16 na `bcbf2b2e`: typy, lint, 110 unit, 154 int, build. W nowym worktree najpierw `scripts/dev-stack.sh setup`, bez `.env.local` build pada |
| Fala 0: A1 | `feature/F1-wystawianie-a1` | scalona 2026-12-16 (`b047fc0a`), 17 uwag R1 poprawionych. Pełne `npm run check`: 251 unit, 159 int, build. W przeglądarce niesprawdzona, `useDraftCard.ts` nie ma testu |
| Fala 1: S1, I1, C1, C2 | `feature/F1-wystawianie-{s1,i1,c1,c2}` | scalona 2026-12-16, razem z `main` z F11 (`e67a5ca8`). Pełne `npm run check`: 265 unit, 189 int, build. W przeglądarce niesprawdzona |
| Fala 2: W1, P1 | `feature/F1-wystawianie-{w1,p1}` (`34b19425`, `20b02dd8`) | przejrzane i scalone 2026-12-16. Pełne `npm run check` na `8ec19b49`: 272 unit, 213 int, build. W przeglądarce niesprawdzone, oprócz części ekranów W1 na stałych danych |
| F1b | `feature/F1b-usuwanie-tla` (`ea152a1c`) | scalona 2026-12-16 (`30f211d4`). Pełne `npm run check` na `f87d5f57`: 277 unit, 231 int, build. Wątek `mcp:launch:a9a9a1769c73cacd073e98a91eb1a2740e3895e876d46a277522fce07851c95c`. Usługa działa w projekcie dev, baza `e2e-f1b-v1` została |
| F2 | `feature/F2-parametry-ai` (`1a269dc7`) | scalona 2026-12-16 (`6ae472e3`). Pełne `npm run check` na `6ae472e3`: 277 unit, 231 int, build. Decyzje właściciela zapadły (F2 `spec.md` §10), nic na niego nie czeka. K18 z F2 po W1 sprawdzone w kodzie (pasek ukryty, `generateParameters` odmawia), na ekranie sprawdzi V1. Wątek `mcp:launch:a9452652ad97aaac575a11fb030a304bda8bcb6bb7abe32b42743017e59d5404` |
| F3 | `feature/F3-tytuly-ai` (`72b24e8b`) | scalona 2026-12-16 (`c3e10315`). Pełne `npm run check` na `c1fa3a17`: 283 unit, 238 int, build. Decyzje właściciela: F3 `spec.md` §10, nic na niego nie czeka. Wątek `mcp:launch:9849665c139f7531619da7576b39b7cbb3dfe46b293e257d1c711528cd4112ea` |
| F4 | `feature/F4-opisy-ai` (`99aeae06`) | scalona 2026-12-16 (`a0dbd5a1`). Pełne `npm run check` na tym scaleniu: 290 unit, 242 int, build. Wątek `mcp:launch:dd3fa27e5dcba8352200f219ac3315503907f39f94271cdc34126141605db94d`. Poprawka Ctrl+Z w `QuillField.tsx` (zgoda użytkownika 2026-12-17) scalona `d420c5e0` z `d471d218`; F4 sprawdził ją w aplikacji, pełne `npm run check` na tym samym drzewie: 290 unit, 248 int, build |
| F5 | `feature/F5-zdjecia-ai` (`e05af639`) | scalona 2026-12-17 razem z `main` (storage.rules), HEAD `6c15d706`. Bez kredytów i bez próby z prawdziwym modelem (decyzja użytkownika), pierwsza próba na produkcji: F5 `tech-notes.md` §5. Pełne `npm run check`: 305 unit, 276 int, build. E2E 8 z 8. Zmiany F5 w plikach K2 przyjęte (`PhotosStage.tsx`, `ColorCard.tsx`, `proposalKeys.ts`); tekst ostrzeżenia o miniaturkach poprawiony według spec F5 §3. Review miejsc styku R3: 2 ważne i 2 drobne. Poprawione w `cfb7220a`: (zgłoszenie o podmienionym pliku do 30 MB okazało się fałszywe: `prepareReplacement` zapisuje go jako JPEG 1280 px, więc idzie do AI tak jak wycięcie; pierwsza poprawka, wysyłająca podgląd surowego zdjęcia, pokazywała modelowi stare ujęcie i jest cofnięta); przyjęcie nie zwraca zdjęcia innej wersji roboczej; kolor bez zdjęć mówi, co zrobić. Dostęp do plików `drafts/` i `ai-proposals/` po ścieżce: zgoda właściciela 2026-12-17 (F5 spec §10), tak samo koszt nieudanego wywołania i kafelek po usunięciu zdjęcia. Formularz pytań przed opisem (F4) po odbiorze wystawiania. V1 styków F5 na `066a4f43` (wątek F5): miniaturka i „Cofnij”, przeciąganie myszą i strzałkami obok kafelków AI, ostrzeżenie o miniaturkach, kolor bez zdjęć, „Gotowe” przy czekających propozycjach (K17), oba motywy 1280 px: działa |
| R1 (serwer) | przegląd kodu `a0dbd5a1` bez F5 | 4 ważne i 1 drobne, bez blokujących. S1–S4 poprawione, z testami: stan tylko zmienionych rozmiarów, stare formularze nie gubią nowego koloru, dwa nowe kolory naraz, „Ponów” w trakcie zapisu poprawki. S5 zostaje (niżej) |
| R2 (interfejs) | przegląd kodu `a0dbd5a1` bez F5 | 4 ważne i 5 drobnych, bez blokujących. U1–U9 poprawione, pełne `npm run check`: 290 unit, 247 int, build. W przeglądarce sprawdzone w V1 (niżej). Dwa ograniczenia zostają (niżej). Po F5: osobne review jego zmian i miejsc styku |
| V1 | `feature/F1-wystawianie` (`a913287c`) | zrobione 2026-12-16 bez F5, wyniki niżej. Pełne `npm run check` z kodem 0, E2E 7 z 7 |
| `main` | F6 i poprawki F9 z `main` (`a216eb72`) | scalone 2026-12-17 (`deb01b43`), konflikty z wpisami obu stron. Pełne `npm run check`: 295 unit, 267 int, build. E2E 8 z 8 |
| Odbiór | `feature/F1-wystawianie` na stosie `f1-wystawianie-dev` | **przyjęty przez właściciela 2026-12-17.** Poprawki z odbioru z gałęzi `feature/F1-wystawianie-fixes`, `feature/F1-form-heights` i `feature/F4-auto-texts`, scalone jako `merge(F1|F4): fixes from the acceptance: …`; decyzje w spec F1 §5, F4 i F0 (D23). Najważniejsze: kosz na surowym zdjęciu, „Bez marki”, ramki „Upuść tutaj”, „Anuluj” przy nieudanym zdjęciu AI, jedna wysokość 32 px i kolor karty dla list, tooltipów i dolnych pasków w panelu (`src/components/admin/ui`, reguła Biome), rogi 2 px (także we wspólnych komponentach sklepu, przyjęte), Parametry w dwóch kolumnach z nazwą nad polem, cena POS w Danych podstawowych i ceny sklepu i Allegro domyślnie z ceny zakupu × 2,73, bez podglądu oferty, opcjonalne parametry Allegro bez wartości nie są wysyłane („Kolor dodatkowy: brak”), Merchant Center bez ofert kończy się od razu błędem danych, pogrubiona zachęta i automatyczne teksty z pytaniami AI przed opisem, po „Wystaw” karta przechodzi do następnego otwartego modelu. Na koniec `main` (`9e99fdd7`). Pełne `npm run check`: 318 unit, 283 int, build. E2E 8 z 8 |

Orkiestrator: wątek `aac1dbe1-c378-43d6-9fb7-13f4588d7992`. Sloty: koordynator 10, agenci 11–13. Pytania do użytkownika: niżej.

## Potwierdzenie ustaleń

**F1b §6 „Od F1 K2”:** punkty 1–4 przyjęte bez zmian. Punkt 5 przyjęty ze zmianą wpisaną w tej tabeli: dokument usuniętego zdjęcia zostaje do końca wersji roboczej, więc o usunięciu decyduje `isPhotoInUse`.

Uzupełnienia F1b z 2026-12-16, przyjęte:
- Pierwsza próba obróbki idzie zawsze, gdy dokument zdjęcia istnieje, bo tuż po `confirmUploads` zdjęcie nie jest jeszcze w kolorze ani grupie. `isPhotoInUse` decyduje przy powtórce i przy zamykaniu błędu.
- Po fali 1 F1b sam dopisuje na swojej gałęzi wywołania `settleCutout` (w `confirmReplacement`, `saveDraftStage` etapu Zdjęcia i `saveImport`, po udanym zapisie, nigdy nie rzuca) oraz `prepareReplacement` w `replacePhoto`. S1 i I1 niczego nie dopisują.
- F1b dodaje `addActionItems` w `src/server/background-actions`. Przy scaleniu sprawdzić, że publikacja działa bez zmian.

**F5 §9:** wszystkie punkty „F1 K2” robi K2.

| Co | Kto |
|---|---|
| pole `ai` i usługa tworząca zdjęcie AI (powtarzalna po podanym id) | A1 sygnatura, S1 |
| `publishDraft`: `isAiCoCreated: true` dla zdjęcia z polem `ai`, plik kopiowany bez zmian | W1 |
| bez „Podmień plikiem”, „Gotowe” nie patrzy na propozycje, „Wgraj gotowe” | C1 |
| `getProposals` na stronie karty. Każda funkcja dopisuje swoje klucze do jednej listy | A1 |

**F4 §9:**

| Co | Ustalenie |
|---|---|
| identyfikatory | `draftId`, `colorId`, id zdjęcia i sekcji: tylko `A-Za-z0-9_-`, wymusza to schemat. Nie zmieniają się przy przestawianiu i „Cofnij” |
| `descriptionBasis` | zapisuje serwer: przy pierwszym niepustym tekście opisu i od nowa przy każdym „Gotowe” w Opisie (jak w makiecie D). Zmiana parametru po wygenerowaniu, ale przed przyjęciem pierwszego tekstu, nie da ostrzeżenia: F4 bierze wartości specyfikacji z chwili przyjęcia |
| wspólne funkcje | wiersze specyfikacji wpisane od razu i rozpoznanie nazwy koloru w tekście: czyste funkcje w `drafts`, powstają w A1 |
| sekcja dodana bez odświeżania | nie ma jej w odczycie strony, etap traktuje to jako stan „Brak” |

## Drobne decyzje koordynatora

- Pliki wersji roboczej leżą pod `drafts/{photoId}/…`, niezależnie od importu i modelu, więc przeniesienie zdjęcia nie rusza plików.
- Ostrzeżenie o cudzej specyfikacji pamięta nowe, opcjonalne pole sekcji opisu z nazwą modelu źródłowego.
- Gdy zaimportowane pole zawiera specyfikację, a model nie ma własnej gotowej, import nie dokłada pustej sekcji Specyfikacja, bo byłyby dwie.
- Wgrane zdjęcie AI dostaje format „pion”, gdy jest wyższe niż szersze, inaczej „kwadrat”.
- „Zmień” (marka, kod, kolory): kontrakt A1, usługa S1, okno C1.
- Blokada należy do osoby, ale zwalnia ją tylko okno, które ostatnio jej używało.
- Sprawdzenie dostępu do `ai-proposals/` przed produkcją (F5 §8) zostaje: decyzja o publicznym odczycie dotyczyła zdjęć wersji roboczych.
- `hooks/useDraftCard.ts` i pliki wspólne modułu (`schemas`, `action-schemas`, `types`, `stages`, `transitions`, `saveQueue`, `revision`) w fali 1 zmienia tylko koordynator.
- `drafts/server` zwraca produkt i wszystkie wersje robocze istniejącego modelu (`ExistingModel`).

## Publikacja po W1: co warto wiedzieć

- Wersja robocza po pierwszej ofercie zmienia się tylko przez `saveFix`, który idzie usługami edycji wystawionego modelu. Przed pierwszą ofertą produkt i oferty powstają od nowa z karty.
- Zmiana karty po „Wystaw”, które nic nie utworzyło, usuwa produkt i oferty (`forgetFailedPublication`), żeby „Ponów” w Akcjach w tle nie wystawiło starych danych.

Znane, zostawione (R1, S5): dwa okna tej samej osoby klikające „Wystaw” w odstępie sekund mogą zostawić w karcie numer akcji, która nie ruszyła. Karta nie pokaże wtedy późniejszych błędów, są w Akcjach w tle.

Powtórzenie poprawki stanu przerwanej w połowie ustawia zmieniony rozmiar drugi raz, więc cofa jego sprzedaż z tej przerwy (R1, tylko ślad w kodzie).

Znane, zostawione (R2): „Podgląd oferty” nie otwiera się w karcie tylko do odczytu. „Odrzuć zmianę” po publikacji, która nic nie utworzyła, nie cofa podmienionego zdjęcia, bo podmiana usunęła produkt i nie ma z czym porównać. W ofertach nic złego się nie dzieje, zdjęcie można cofnąć ręcznie.

Test „'Wznów publikację' makes only the missing offers” upadł raz 2026-12-16 (karta nie została zamknięta), a potem 10 przebiegów było zielonych, z poprawkami R1 i bez nich. Przyczyna nieznana. Gdy wróci, zacznij od `closeDraft`.

## Wczesne przejście ręcznej ścieżki, bez AI (2026-12-16, `8ec19b49` + `47426581`)

Dev-stack z własną bazą, sandbox Allegro, Chromium 1440 px, jasny motyw. E2E: 7 z 7 (na `8ec19b49`).

**Działa:** wgranie 8 zdjęć prosto do Storage i podział po czasie; łączenie kolorów; zatwierdzenie części importu; wszystkie etapy karty; nowa tabela rozmiarów z karty, także po odmowie Allegro (`ServiceTimeoutException`) i ponowieniu; podgląd oferty; „Wystaw” 2 kolorów ze stanem 0 w jednym rozmiarze (4 oferty, poprawne SKU, stan, opis, zdjęcia, VAT, tabela rozmiarów); publikacja bez ofert, a po niej zmiana opisu usuwa produkt i oferty, numery zostają; odrzucony tytuł jednego koloru: „Popraw”, „Odrzuć zmianę”, „Zapisz poprawkę”, „Ponów” bez drugiej oferty; import rozpoznaje model mimo innego zapisu kodu i blokuje zajęty kolor; nowy kolor wystawionego modelu (2 oferty, stare bez zmian, dane przejęte); lista ofert, strona w sklepie, ZIP surowych zdjęć.

**Poprawione (`47426581`):** po „Ponów” w karcie otwartej z listy było „Nie ma tej wersji roboczej” zamiast „Model wystawiony”; cena „199,9” zamiast „199,90”; import podawał nazwę modelu z karty, a nie prawdziwą; zlepione zdania w banerze poprawki.

**Uwaga do danych testowych:** w kategorii 5542 sandbox nie zna koloru dodatkowego „brak”, więc w imporcie trzeba wybrać kolor dodatkowy. „Dodaj do Merchant Center” jest domyślnie włączone, także dla nowego koloru, i wysyła wpisy na konto testowe Google: wyłącz je albo usuń wpisy po teście.

## Sprawdzenie w przeglądarce (V1, 2026-12-16)

Dev-stack z własną bazą, sandbox Allegro, Chromium 1440 px, bez F5 i bez płatnego AI.

**Działa:**
- Import: 200 zdjęć (154 MB, 65 s, bez usługi usuwania tła), podział po czasie, łączenie, przeciąganie plików i zdjęć, shift-klik, podgląd z klawiatury, „Cofnij”, pytanie przy odświeżeniu, zatwierdzenie części, rozpoznanie modelu i blokada zajętego koloru.
- Karta: usuwanie tła na prawdziwych zdjęciach, podmiana i przywrócenie, kolejność przeciąganiem, wolna sieć z wyjściem i powrotem, cudza blokada i „Odśwież”, ZIP, ciemny motyw, 1280 px.
- Publikacja: nowy model w 2 kolorach, dwa nowe kolory wystawionego modelu, odrzucony tytuł i poprawka, podmiana zdjęcia w poprawce (zapis, odrzucenie, F5), „Oznacz jako załatwione”, usunięcie wersji po nieudanym „Wystaw” (znika też oferta i zdjęcia w produkcie), zerwana odpowiedź i drugi klik bez drugiej oferty.
- Stare miejsca: „Ponów” na liście ofert, domyślny kolor w sklepie, oba ZIP, menu, licznik, zapis parametrów i opisu wystawionego modelu, koszyk na telefonie.

**Poprawione przy V1:** baner publikacji nie znikał na innym etapie; drugi klik po zerwanej odpowiedzi zostawiał starą kartę; „Oznacz jako załatwione” odświeżało kartę po kilkunastu sekundach; stary formularz parametrów wymagał cech, które w karcie są nieobowiązkowe; powiadomienia na telefonie zasłaniały koszyk i wyszukiwarkę sklepu; fokus po podglądzie w imporcie; tytuł nie zleci drugiego płatnego generowania, zanim doczyta stan.

**Niesprawdzone, do odbioru:** Firefox; prawdziwe propozycje AI (F2–F4) na ekranie; dwie osoby naprawdę naraz (cudzą blokadę ustawiono w Redisie); edycja akcesoriów (w bazie testowej ich nie ma); import opisu z prawdziwych, starych modeli; zdjęcie dodane w poprawce przy zajętej usłudze (429); „Wznów publikację” po „załatwione” z częścią ofert (tylko test int); aktywacja ofert (sandbox zostawia je `INACTIVE`, `docs/NOTES.md`).

**Zauważone poza F1, bez zmian:** ikona Akcji w tle (F9) zasłania pozycję „Akcje w tle” w otwartym menu; tabele list mają błąd hydratacji (`div` w `tr`).

Odstępstwa od makiety: na liście „Co dalej” wskazuje etap bez pierwszego braku, a import nie liczy gotowych modeli (wymagałyby dodatkowych odczytów). przy producencie nie ma podpisu „Podpowiedziany z ostatnio wystawionego modelu”.

## Pytania do właściciela, zebrane

1. „Cofnij” w imporcie: cofnięcie dodania plików usuwa całą dodaną sesję z importu i nie ma ponowienia. Tak jest w makiecie. Rekomendacja: dodawania plików nie cofać, usuwać je ręcznie. **Odpowiedź (2026-12-17): zostaje jak w makiecie.**
2. Allegro może odrzucić sam kolor (w słowniku kategorii nie ma wybranej wartości). „Popraw” prowadzi wtedy do Parametrów, gdzie koloru nie ma, a „Zmień” jest zablokowane od pierwszego „Wystaw”, także gdy nic nie powstało. Zostaje zmiana kategorii albo usunięcie wersji i praca od nowa. Rekomendacja: odblokować „Zmień”, dopóki nie powstała żadna oferta, i tam kierować „Popraw”. **Odpowiedź (2026-12-17): bez zmian, Allegro nie odrzuca koloru.**
3. F4: (zadane też w wątku F4, który prześle odpowiedź) po „Cofnij” w pustej sekcji pasek pokazuje „Zaakceptowano”, a tekst wraca tylko przez płatne „Generuj ponownie”. W F3 właściciel zgodził się na taki pasek, ale tam propozycje nadal widać i można je wybrać. Rekomendacja: po „Cofnij” pokazać propozycję znowu.
4. F4: (zadane też w wątku F4, który prześle odpowiedź) uwagi „Sprawdź” nie łapią słowa „kożuch”. Rekomendacja: dodać, bo to nazwa materiału.
5. Ikony paska edytora opisu są prawie niewidoczne w ciemnym motywie, także przy edycji wystawionego produktu. Rekomendacja: poprawić razem z Ctrl+Z, bo to ten sam plik. **Odpowiedź (2026-12-17): poprawić. Poprawione w `globals.css`, osobno od Ctrl+Z.**

## Do potwierdzenia przez właściciela

- Po pierwszym „Wystaw” nie da się też odłożyć koloru ani dołączyć koloru do tej wersji roboczej.
- Nowy kolor wystawionego modelu przejmuje z jego pierwszej oferty ceny oraz warunki dostawy, zwrotów, reklamacji i gwarancji.

- Po pierwszej ofercie nie można w karcie wybrać innej tabeli rozmiarów ani wyłączyć Merchant Center.
- Błąd parametru otwiera do poprawy kategorię i wszystkie parametry, nie jedno pole.
- Gdy oferta ma stan „Wymaga sprawdzenia”, nie można zmienić tytułu, ceny, warunków ani stanu tego koloru.
- Poprawka tytułu, ceny albo warunków od razu tworzy brakujące oferty koloru, a „Ponów” tylko je podłącza. Poprawka stanu tworzy je tylko dla zmienionych rozmiarów.
- W Akcjach w tle nie ma napisu „Poprawione, kliknij „Ponów””. Po zapisie poprawki karta mówi: „Teraz dokończ wystawianie”.
- „Model wystawiony” po odświeżeniu widać przez 7 dni, tak długo Akcje w tle trzymają akcję.
- F1b: gdy QStash nie przyjmie zlecenia, zdjęcie ma „Usuwam tło”, a nie od razu „Ponów” (inaczej niż spec §7), wiadomość dosyła silnik.
- F1b: zdjęcie pominięte przez „Zatrzymaj” kafelek opisuje „Brak odpowiedzi po 3 próbach”, choć prób nie było, a „Ponów” odsyła do Akcji w tle.
- F1b: zdjęcie usunięte w pierwszej minucie i zaraz potem odrzucone zostawia błąd w Akcjach w tle.
- F1b: usługa ma 4 vCPU i 8 GiB zamiast 2 i 6. Pierwsze zdjęcie 44 s, kolejne 26–36 s.
- „Zmień” pozwala tylko na osobny model, dołączenie do istniejącego idzie przez import.
- Zmiana marki, kodu albo koloru cofa „Gotowe” w Tytule.
- Słowo „krem” w tekście daje uwagę o kolorze „kremowy”.
- Próg 3 minut w grupowaniu zdjęć do dostrojenia przy odbiorze.

## Wspólny brief agentów

**Lektura przed kodem:** główny `AGENTS.md`, `docs/new-version/AGENTS.md`, `docs/architecture.md`, `docs/testing.md`, sekcje `docs/NOTES.md` o zadaniu, a w tym katalogu `spec.md`, `implementation.md` (§4–§7, §9, części K2), `tech-notes.md` i ten plik. Interfejs: także makieta D (`mockup/wystawianie-d.*`, `mockup/f1.*`) i `plan-d.md`. Potem komentarze kontraktu w `src/modules/drafts`, są wiążące.

**Gałąź i środowisko.** Własna gałąź `feature/F1-wystawianie-<symbol>` z commita, z którego powstał worktree. Najpierw `npm ci --prefer-offline` i `scripts/dev-stack.sh setup` (bez `.env.local` build pada). Każde polecenie:
`export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<własny>`.
`typecheck`, `build` i testy int przez `flock /tmp/kama-heavy.lock`. Na koniec: `typecheck`, `lint`, `test:unit` i własne pliki int. Pełne `check` i E2E robi koordynator. Dev-stacka nie uruchamiaj.

**Pliki.** Zmieniasz tylko swoje:

| Agent | Pliki |
|---|---|
| W1 | `drafts/server/{publish,fix}.ts`, `deleteDraft` w `drafts/server/drafts.ts` i `publicationRefusal.ts` (sprzątanie), `stages/PublishStage.tsx`, `stages/publish/*`, `drafts/components/result/*`, wpięcie wyniku i poprawki w `drafts/components/card/*`, `hooks/useDraftCard.ts` i `src/app/admin-panel/drafts/[id]`, rejestr `background-actions/server/operations.ts` (tylko `onFinished`), w `offers` adres „Popraw” i najmniejsze potrzebne dopiski w usługach, testy int |

Równolegle F1b zmienia `drafts/server/{cutout,uploads}.ts`, `stages/photos/PhotoProcessing.tsx` i dopisuje po jednej linii w `drafts.ts` i `imports.ts`, a F2 i F3 są właścicielami `ParametersStage`, `TitlesStage` i ich katalogów. W `actions.ts` i `service.ts` każdy tylko dopisuje swoje linie.

Pliki wspólne modułu (`schemas`, `action-schemas`, `types`, `actions`, `stages`, `transitions`, `description`, `colors`, `parameters`, `modelKey`, `saveQueue`, `revision`, `publicationState`, `fixtures`, `hooks/useDraftCard`, `stages/types`) zmienia koordynator, oprócz plików z tabeli. Gdy kontrakt ma lukę: rób resztę, a lukę i proponowaną zmianę opisz w odpowiedzi. Błąd, bez którego nie da się iść dalej, popraw najmniejszą zmianą w osobnym commicie i wymień go w odpowiedzi.

**Zasady.** Istniejących części używaj albo wydziel z nich wspólną część, nie kopiuj. Wydzielenie nie zmienia zachowania starych ekranów. Kod, komentarze i testy po angielsku, teksty dla użytkownika po polsku ze spec i makiety. Komponenty shadcn, dostępność z klawiatury, bez `any`, bez nowych zależności, bez warstw i opcji na zapas. Mało testów, tylko z `docs/testing.md`, bez testów komponentów.

**Zakazy:** wszystkie z `implementation.md` §9. W szczególności bez push i PR, bez `kama-obuwie-prod`, bez zapisu do wspólnej bazy dev, bez gołego `git stash`, bez zatrzymywania cudzych kontenerów, bez uruchamiania subagentów. Luki w bezpieczeństwie zgłoś w odpowiedzi, nie w plikach.

**Odpowiedź, po polsku, do 25 linii:** gałąź i SHA, co zrobione według kryteriów, wyniki poleceń z liczbami, czego nie sprawdzono, odstępstwa od spec lub makiety, luki kontraktu, pytania. Commity kończ `Co-Authored-By: Claude <noreply@anthropic.com>`.
