# Etap 4: zasady dla agentów modułów

Wiążący projekt: `stage-3-architecture.md` (punkty 2, 3, 4, 6, 7; decyzje właściciela w punkcie 11 są ważniejsze). Wzorzec kodu: `src/modules/orders/{actions,change-status}.ts`, `server/service.ts`, `hooks/useOrderActions.ts`, `tests/int/orders/change-status.test.ts`.

Pliki są już w modułach (przeniósł je skrypt), ale logika jest stara: route'y, `axios`, `"use server"` w plikach `server/*`. Moduły pracują **równolegle**.

## Własność plików
Zmieniasz tylko swój wiersz, swoje testy i swoje wpisy w `tests/int/auth-matrix/policy.ts`. Do cudzego pliku wolno dotknąć wyłącznie linii importu albo wywołania, gdy usuwasz lub przenosisz coś swojego.

| Agent | Własność |
|---|---|
| `allegro` | `src/integrations/allegro`, `api/auth/*`, `api/allegro/status`, `src/components/admin/**`, `src/hooks`, `src/server/auth`, layout panelu |
| `catalog` | `modules/catalog` **bez** plików wymienionych przy `offers`; `api/(products)/*`, `api/allegro/{categories,description,sizing-tables,parameters}` |
| `offers` | `modules/offers`, `integrations/gmc`, `api/offers`, `api/allegro/{offers,shipping-rates,return-policies,warranties,implied-warranties,responsible-producers}`, `api/merchant-center`, `api/sync/{allegro-offers,gmc}`; z katalogu formularze, które zapisują też oferty: `create-products/CreateProductsPhotosForm`, `create-products/CreateProductsPostOfferDataTable`, `description/EditProductDescriptionForm`, `parameters/EditProductParametersForm`, `parameters/ResponsibleProducerSelector` |
| `orders` | `modules/orders`, `api/orders/[id]`, `api/allegro/orders/{status,events}`, `api/sync/allegro-orders`, strony zamówień w panelu |
| `checkout` | `modules/checkout`, `integrations/p24`, `api/orders/route.ts`, `api/p24` |
| `shipping` | `modules/shipping`, `integrations/inpost`, `api/inpost`, `api/allegro/shipment-management`, `api/orders/shipment-management` |
| `returns` | `modules/returns`, `api/allegro/{returns,orders/refunds}`, `api/orders/refund-document` |
| `stats-storefront` | `modules/stats`, `modules/storefront`, `src/components/store`, `api/store` |

Wspólne (`src/lib`, `src/server` poza `auth`, `biome.json`, `package.json`, `next.config.ts`): zmienia tylko prowadzący. Brakuje czegoś: zapisz w raporcie. Wolno dodać nowy mały plik w `src/server`, gdy bez niego nie da się iść dalej.

## Kto co udostępnia innym modułom
Nazwy są stałe. Właściciel dodaje je w **pierwszym** commicie.

| Plik | Funkcje (`actor` jako pierwszy argument) |
|---|---|
| `integrations/allegro/client.ts` | `allegroRequest`, `allegroRequestFile`, `AllegroError` (już jest; używaj zamiast `axios` i `handleAllegroApiError`) |
| `catalog/server/service.ts` | `createProduct`, `updateProduct`, `deleteProduct` |
| `catalog/server/queries.ts` | `getProduct`, `getSizingTable` |
| `offers/server/service.ts` | `updateOffer`, `changeAvailability` |
| `orders/server/service.ts` | `changeOrderStatus` (jest), `saveShipment(actor, orderId, shipment)`, `saveRefund(actor, orderId, refund)` |
| `orders/server/queries.ts` | `getOrder` |

Potrzebujesz funkcji, której jeszcze nie ma: sprawdź `git log refactor/stage-4` i zrób `git merge refactor/stage-4` w swojej gałęzi. Nadal brak: wołaj dzisiejszą funkcję z pliku prywatnego właściciela (np. `@/modules/orders/server/orders`) i wpisz to w raporcie. Nie czekaj i nie pisz własnej kopii.

## Jak
1. Kolejność, osobny commit na każdy krok: serwis i odczyty → akcje → UI → usunięcie route'ów. `"use server"` zostaje na końcu tylko w `actions.ts`.
2. **Jedna czynność użytkownika to jedna akcja.** Formularz, który dziś robi 2–4 zapytania po kolei, woła jedną akcję, a kolejność kroków ustala serwis. Skutki uboczne, które się nie udały po zapisie (Allegro, GMC, e-mail), wracają jako `warnings`.
3. Strony czytają dane przez `server/queries.ts`; `authorize` jest w zapytaniu, `requirePageUser()` zostaje na stronie. Formularz dostaje dane listowe (cenniki, polityki, kategorie) z RSC w propsach, nie przez `fetch` w `useEffect`.
4. **Zachowanie się nie zmienia**: teksty, adresy stron, kształt dokumentów w Firestore, żądania do Allegro, P24, InPost i GMC. Błąd znaleziony po drodze: popraw, jeśli to oczywista usterka na kilka linii, inaczej wpisz w raport. Reguły biznesowej nie zmieniasz bez decyzji właściciela.
5. Prosto: zwykłe funkcje, krótkie pliki, bez nowych warstw, klas i helperów „na zapas”. Bez `any` w zmienianym kodzie. Komentarze i tytuły testów po angielsku, krótkie, tylko gdy kod nie mówi sam. Bez nazw zadań i etapów w komentarzach.
6. Kierunek importów z punktu 2.2 dotyczy `server/**` i `schemas.ts`. Komponenty mogą importować `actions`, `schemas` i `components` innych modułów.
7. Route zostaje, dopóki ktoś go woła. Zostają na stałe route'y z punktu 7.
8. Biome: `npx biome check --write <swoje pliki>`. Reguły importów są chwilowo ostrzeżeniami; w swoim module zejdź do zera tam, gdzie zależy to od Ciebie.

## Testy
Mało, tylko to, co ważne dla pieniędzy, zamówień, stanów i uprawnień. Zwykle 1–4 testy int na moduł, najlepiej przez akcję lub route, z istniejącymi zamiennikami HTTP (`tests/drivers/p24Fake.ts` udaje też Allegro i e-mail). Bez testów komponentów i bez mockowania własnych modułów. Istniejące testy przenosisz na nowe wejście, nie osłabiasz ich.

## Bramka i maszyna
- `export PATH=$HOME/.nvm/versions/node/v22.23.5/bin:$PATH DOCKER_HOST=unix://$HOME/.docker/desktop/docker.sock TEST_SLOT=<Twój>`; w nowym worktree najpierw `npm ci --prefer-offline`.
- Pamięci jest mało. Każde `tsc`, `build`, `check` i test int uruchamiaj przez wspólną blokadę: `flock /tmp/kama-heavy.lock npm run check`. Biome i testy unit bez blokady. W trakcie pracy: `flock /tmp/kama-heavy.lock npx tsc --noEmit`; pełne `check` przed oddaniem.
- Nie uruchamiasz dev-stacku ani E2E (robi to prowadzący). Sandbox tylko własnej integracji. Żadnych operacji masowych na bazie dev ani w sandboksie. Kluczy nie wypisujesz.
- Commit na swojej gałęzi, bez push. Opis po angielsku, na końcu `Co-Authored-By: Claude <noreply@anthropic.com>`.
- Przed oddaniem: `git merge refactor/stage-4`, konflikty rozwiązane, `check` zielony.
- Wiedza przydatna później, której nie widać w kodzie: krótka notatka w `docs/NOTES.md`.

## Raport (po polsku, najwyżej 25 linii)
Gałąź i SHA, wynik `check`, usunięte route'y, zmiany zachowania widoczne dla użytkownika, wywołania cudzych plików prywatnych do podmiany, znalezione błędy, decyzje dla właściciela.
