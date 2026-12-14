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
- `cjson` zapisuje pustą tablicę Lua jako `{}`. Skrypty nie przepisują więc ustawień akcji (pole `@action` idzie do odpowiedzi bez dekodowania), a puste listy w wyniku ponowienia TS zamienia na `[]`. Nie zapisuj w podsumowaniu ani elemencie pustych tablic.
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
- Zajęcie zapisuje `claimId`. Wynik zapisuje tylko worker z tym samym `claimId`, więc spóźniony worker po przejęciu albo po ręcznym ponowieniu niczego nie nadpisze. Decyzje ludzi („Wykonało się”, przycisk ostrzeżenia) zapisuje się z warunkiem na stan elementu.
- Przejęcie elementu `running` po terminie zwiększa liczbę prób i ustawia `verifyFirst`, bo wynik poprzedniej próby jest nieznany.
- Blokada jest zdejmowana, gdy element opuszcza stany `waiting`, `running`, `retrying`. „Wymaga sprawdzenia” nie blokuje więc nowej akcji na tym samym elemencie (spec: „element w innej **trwającej** akcji blokuje nową”).
- Zadanie automatyczne to akcja `system:<klucz>` z jednym elementem `task`. Licznik powtórzeń rośnie raz na `runId`.
- Odczyt stanu w panelu idzie przez `GET /api/background-actions` (wyjątek w `docs/architecture.md`). Wyszukiwanie elementów to akcja `searchItems`, która czyta przez `queries`.
