# F9. Ustalenia techniczne (A1, 2026-12-14)

Sprawdzone na platformie przed pisaniem silnika (implementation.md §5, fala 0). Wnioski obowiązują S1, U1 i P1.

## 1. Redis: skrypty Lua przez REST

| Sprawdzenie | `tests/infra` (SRH, Redis 7.4) | dev-stack (`redis-http`, czyli SRH, Redis 7.4) |
|---|---|---|
| `redis.eval` z 3 kluczami, `HSET`/`HGET`/`HSETNX`/`HLEN`, `cjson` | działa | działa |
| `evalsha` po `scriptLoad`, `createScript` | działa | działa |
| `redis.error_reply("X")` | `UpstashError: Command failed: ERR X` | to samo |
| `return nil`, tablica z `false` | `null`, `false` → `null` | to samo |

Sprawdzone skryptem `@upstash/redis` 1.35 na kluczach `f9check:*`, usuniętych po teście. Chmury Upstash nie sprawdzano (zakaz kluczy produkcyjnych). Upstash obsługuje `EVAL`, a skrypty F9 deklarują w `KEYS` każdy klucz, którego dotykają.

**Pułapki, które obsługuje już `store.ts`:**

- Klient sam parsuje JSON w odpowiedziach, także w wartościach `HGETALL`. Skrypt zwraca `cjson.encode(...)`, a TS dostaje obiekt. Wartość, która wygląda jak liczba (np. identyfikator akcji z samych cyfr), wraca jako liczba, dlatego `readLocks` robi `String(...)`.
- `cjson` zapisuje pustą tablicę Lua jako `{}`. Skrypty nie przepisują więc ustawień akcji (pole `@action` idzie do odpowiedzi bez dekodowania), puste listy w wyniku ponowienia TS zamienia na `[]`, a `CREATE` usuwa puste tablice z akcji i elementów (np. `groups: []`). Nie dopisuj pustych tablic w innych skryptach.
- `cjson` koduje liczby z dokładnością 14 cyfr. Czas w milisekundach ma 13, więc się mieści. Większych liczb nie zapisuj.
- Odmowy skrypty zwracają jako `{ status: ... }`, a nie `error_reply`, bo komunikat błędu przychodzi z doklejonym `ERR`.
- Czas (`now`) podaje wywołujący, a nie `TIME` w Redis. Dzięki temu testy sterują czasem bez mocków.

## 2. QStash: `flowControl`, `delay` i `batchJSON` razem

Lokalny `qstash dev` (obraz `public.ecr.aws/upstash/qstash:latest` z dev-stacka), SDK `@upstash/qstash` 2.8.4. Jedno żądanie `batchJSON` z 8 wiadomościami do odbiornika na hoście, który trzyma każde żądanie 3 s:

| Wiadomości | Wynik |
|---|---|
| 4 × `delay: 5`, `flowControl: { key, parallelism: 1 }`, `retries: 0` | pierwsza po 5,25 s, kolejne co ok. 3,5 s, nigdy dwie naraz |
| 4 × `delay: 5` bez `flowControl` | wszystkie 4 naraz po 5,25 s |

- `messages.get` pokazuje `notBefore` = utworzenie + 5 s, `flowControlKey` i `parallelism: 1`. QStash przyjmuje więc wszystkie trzy opcje razem w jednym żądaniu, a limit równoległości działa po upływie opóźnienia.
- **Kolejność w ramach klucza nie jest zachowana** (dotarły 1, 0, 3, 2). Silnik nie może na niej polegać.
- Chmury QStash nie sprawdzano. Dokumentacja nie mówi wprost, że te opcje się łączą, więc na produkcji zależy od tego tylko szybkość, nie poprawność: przed podwójnym wykonaniem chroni zajęcie elementu w Redis (`claimItem`).

## 3. Decyzje A1 w kontrakcie

- Elementy mają `index` (kolejność z chwili zlecenia), bo hash w Redis jej nie trzyma.
- Ustawienia akcji są w `bg:items:<id>` w polu `@action`, zgodnie ze spec §5.3. Klucz elementu nie może zaczynać się od `@`.
- Zajęcie zapisuje `claimId`. Wynik zapisuje tylko worker z tym samym `claimId`, więc spóźniony worker po przejęciu albo po ręcznym ponowieniu niczego nie nadpisze. Decyzje ludzi („Wykonało się”, przycisk ostrzeżenia) najpierw zajmują element na 5 min (`claimedBy`), potem wołają usługę i zapisują wynik z tym samym `claimId`. Druga osoba w tym czasie dostaje odmowę.
- Przejęcie elementu `running` po terminie zwiększa liczbę prób i ustawia `verifyFirst`, bo wynik poprzedniej próby jest nieznany.
- Blokada jest zdejmowana, gdy element opuszcza stany `waiting`, `running`, `retrying` i `needs_check`. Element „wymaga sprawdzenia” blokuje więc nową akcję na tym samym elemencie, choć jego akcja już nie trwa: wynik jest nieznany, a druga akcja mogłaby np. nadać drugą przesyłkę. „Wykonało się” zdejmuje blokadę, „Nie wykonało się, ponów” przejmuje ją ponowieniem, „Zatrzymaj” jej nie rusza. Usunięcie akcji po 7 dniach zdejmuje jej blokady. Skutek uboczny do decyzji właściciela: „Oznacz jako załatwione” zostawia blokadę elementów do sprawdzenia aż do usunięcia akcji (7 dni).
- Zadanie automatyczne to akcja `system:<klucz>` z jednym elementem `task`. Licznik powtórzeń rośnie raz na `runId`. „Ponów” takiej akcji idzie tylko przez `getSystemTask(key).rerun`, nigdy przez `retryItems` (store odmawia typu `system`).
- Odczyt stanu w panelu idzie przez `GET /api/background-actions` (wyjątek w `docs/architecture.md`). Wyszukiwanie elementów to akcja `searchItems`, która czyta przez `queries`.
- `CREATE` sam ustawia liczniki, `total`, stan `running`, `startedAt` i `progressAt`, a elementom stan `waiting`, `attempts = 0` i `index`. Wywołujący podaje tylko `NewAction` i `NewItem[]`.
- `finishedAt` ustawia się przy każdej zmianie stanu akcji na inny niż `running`, więc 7 dni retencji liczy się od ostatniej zmiany (np. nieudana sprzed 8 dni, ostrzeżenie załatwione dziś: zostaje jeszcze 7 dni).
- Decyzje ludzi („Wykonało się”, przycisk ostrzeżenia) zapisują `confirmedBy` i `confirmedAt` elementu. Ponowienie i wynik workera je czyszczą.
- `retryItems` przyjmuje `keys: string[] | "all"`. Pusta tablica nie ponawia niczego.
- `ResultButton` to `{ verb, noun: [1, 2–4, 5+], href }`. Panel składa napis z liczby udanych elementów, np. „Pobierz 3 etykiety”.

## 4. Uwagi dla S1 (z przeglądu R1)

- Watchdog zamyka wiszący element przez `saveItemResult(..., { claimId: <stary claimId> })`, a nie przez warunek na stan `running`. Inaczej nadpisze próbę, którą w międzyczasie przejął inny worker.
- Przejęcie po terminie zwiększa `attempts`, więc może dać 4. S1 musi to ograniczyć do 3 (np. przejęcie przy `attempts >= 3` kończy element bez kolejnej próby).
- „1 h bez postępu” musi brać pod uwagę postęp wszystkich akcji tego samego typu (wspólna kolejka `flowControl`), a nie tylko tej akcji. Akcja czekająca w kolejce za inną nie jest zawieszona.
- `markActionResolved` wywołane drugi raz zwraca `invalid_state`. Serwis traktuje to jako sukces, gdy akcja jest już `resolved`.

## 5. Poprawki po weryfikacji V1 (S1, 2026-12-14)

- Przebieg zadania automatycznego to jedna wiadomość QStash. Pobieranie zamówień bierze `runId` z nagłówka `Upstash-Message-Id`, który QStash zostawia ten sam przy swoich ponowieniach (bez nagłówka, lokalnie bez QStash: losowy). Tak samo „Ponów” z panelu: to nowa wiadomość do tej samej trasy, więc +1. Oferty i GMC biorą `runId` z `jobId` zapisanego przez trasę kolejki przy paczce 0, wspólnego dla wszystkich paczek i ich ponowień (sprawdzone, bez zmian).
- Liczba prób we wpisie „System” to numer doręczenia wiadomości, która zawiodła: `Upstash-Retried` + 1. Przy `retries: 2` ostatnia porażka nocy daje „3 próby” jak w makiecie D; pierwszy wpis nowego przebiegu zaczyna znów od 1.
- „Uruchom pominięte” nie ustawia `retriedAt` ani `retriedBy`, i czyści stare: to pierwsze uruchomienie, nie ponowienie przez osobę. Identyfikator deduplikacji następnej próby to `attempt:<claimId>` (wcześniej zależał od `retriedAt` i liczby prób, więc po zerowaniu prób bez nowego `retriedAt` QStash odrzuciłby wiadomość jako duplikat).
- Element `retrying` nie daje się zająć przed `nextAttemptAt` (zapas 5 s na różnicę zegarów); `claimItem` zwraca wtedy `early`, a wiadomość kończy się bez skutku. Odstęp 1 i 5 min liczy się od numeru próby (`RETRY_DELAYS_MS[attempts - 1]`, to było dobrze), ale każda zapasowa wiadomość (ponowienie doręczenia przez QStash, ponowne wysłanie po utracie wiadomości) zajmowała element od razu i skracała czekanie. Tak powstał odstęp 1 min zamiast 5 min w V1 §3.3. Właściwa wiadomość próby i tak przychodzi, a gdyby zginęła, watchdog wyśle ją 2 min po terminie.
- Najgorszy przypadek po utracie wszystkich wiadomości QStash (V1 §3.3, ok. 40 min) jest zgodny ze spec i zostaje: łańcuch sprawdzeń ginie razem z wiadomościami, siatka bezpieczeństwa przy odczycie panelu wysyła sprawdzenie dopiero po 20 min bez postępu (15 min odstępu sprawdzeń + 5 min zapasu), a sprawdzenie przychodzi w następnym kwadransie, co najmniej 5 min później (do ok. 20 min). Razem do ok. 40 min, w tym czasie elementy stoją jako „czeka”. Bez otwartego panelu odzysk czeka na pierwszy odczyt.
