# Architektura kodu

Obowiązuje dla każdej zmiany w `src/`. Gdy kod i ten plik się różnią, popraw to, co jest nieprawdziwe, w tym samym commicie.

## Układ

```
src/app/            # trasy: strony, layouty, route handlery. Bez logiki biznesowej
src/modules/<m>/    # catalog, offers, orders, checkout, shipping, returns, stats, storefront, background-actions
src/integrations/   # klienci zewnętrznych API: allegro, p24, inpost, gmc, resend. Nie znają modułów
src/server/         # wspólny kod serwera: sesja i uprawnienia, env, Firestore, Redis, createAction, błędy, silnik akcji w tle
src/components/     # ui (shadcn), części wspólne panelu i sklepu, providery
src/hooks, src/lib  # wspólne hooki i czyste funkcje, bez wiedzy o modułach
```

Przeglądarka rozmawia z serwerem trzema kanałami, szczegóły w sekcjach „Zapis” i „Odczyt”:

- **odczyt**: strona jest komponentem serwerowym, sprawdza dostęp i czyta przez `queries`, a formularz dostaje dane w propsach;
- **zapis**: server action z `createAction`, która woła serwis modułu;
- **route handler** w `src/app/api`: tylko gość w sklepie, webhook, OAuth i zadanie QStash. Też woła serwis.

Nie ma publicznego API REST. Każda akcja jest jednak publicznym endpointem POST, dlatego uprawnienia sprawdza serwis, a nie interfejs.

Moduł ma tylko te pliki, których potrzebuje:

| Plik | Rola |
|---|---|
| `schemas.ts` | schematy Zod i typy z nich |
| `actions.ts` | `"use server"`, same akcje przez `createAction` |
| `server/service.ts` | operacje modułu, wejście dla innych modułów |
| `server/queries.ts` | odczyty dla stron i innych modułów |
| `server/*` | reszta kodu serwera, prywatna dla modułu |
| `components/`, `hooks/` | interfejs |
| pozostałe `*.ts` | czyste funkcje, wspólne dla serwera i przeglądarki |

## Kto kogo importuje

`lib`, `server`, `integrations` → `catalog` → `offers` → `orders` → `checkout`, `shipping`, `returns`. Strzałka znaczy: następny może importować poprzednie. `storefront` czyta `catalog` i `offers`.

- Reguła dotyczy kodu serwera i schematów. Komponent może użyć akcji, schematów, hooków i komponentów innego modułu.
- Z cudzego `server/` wolno importować tylko `service` i `queries`. To samo dotyczy `src/app`.
- Wyjątek: `stats` czyta schematy i zapytania `orders` oraz `returns`, a moduły zamówień i zwrotów wołają serwis `stats`.
- Pilnuje tego Biome (`noRestrictedImports`, `noImportCycles`). Nie wyłączaj reguły, przenieś kod.

### Akcje w tle (F9)

Dwa miejsca, bo zależności idą w jedną stronę:

- `src/server/background-actions` to **silnik**: zapis w Redis (`store.ts`, jedyny kod, który dotyka kluczy `bg:*`), zlecanie, wykonanie elementu, pilnowanie, zgłaszanie awarii zadań automatycznych. Nie zna żadnej funkcji. Moduł zleca akcję przez `service.ts` i rzuca błędy z `errors.ts`, a typy bierze z `types.ts`. `store.ts`, `run-item.ts` i `watchdog.ts` są dostępne tylko dla modułu `background-actions`.
- `src/modules/background-actions` to **rejestr operacji** (`server/operations.ts` importuje operacje z `server/service.ts` funkcji), akcje panelu, odczyty, zakładka i wskaźnik. Jest na samej górze: importuje go tylko `src/app`, a jego komponenty także strony innych funkcji.

## Zapis: jedna czynność użytkownika = jedna akcja

Wzór: `src/modules/orders/actions.ts`, `server/service.ts`, `hooks/useOrderActions.ts`.

1. Komponent woła akcję przez `useRunAction`, które pokazuje błąd. `useSaveAction` pokazuje też ostrzeżenia.
2. `createAction(nazwa, schemat, run)` sprawdza sesję, potem kształt wejścia, i zamienia `AppError` na wynik. Akcja tylko woła serwis i odświeża widok.
3. Funkcja serwisu ma `actor` jako pierwszy argument i `authorize(actor, "panel.access")` w pierwszej linii. Kilka funkcji świadomie tego nie robi, bo woła je gość albo import zamówień. Mówi o tym ich komentarz i nie wolno eksportować ich z pliku `"use server"`.
4. Serwis czyta bieżący stan z bazy. Cen, kwot i uprawnień nie bierze z przeglądarki.
5. Kolejność: walidacja → zapis → skutki uboczne (Allegro, GMC, e-mail). Skutek, który się nie uda po zapisie, wraca w `warnings` jako gotowe polskie zdanie, a nie jako błąd. Przy pieniądzach i płatnych przesyłkach odwrotnie: najpierw rezerwacja, potem usługa, wzór w `returns/server/service.ts`.
6. Oczekiwana odmowa to `AppError` z polskim komunikatem dla użytkownika. Resztę loguje `logError`. Nie loguj całego obiektu błędu.

Route handler powstaje tylko dla: gościa w sklepie, webhooka, OAuth i zadania QStash. Panel używa akcji. Jedyny wyjątek to odczyt w punkcie niżej.

Błąd w route handlerze zamienia `toErrorResponse` (`src/server/api-response.ts`): ciało `{ message }`, status z kodu `AppError`, reszta to log i 500. Trasy zadań QStash tego nie robią: odpowiadają zawsze 500, żeby QStash ponowił zadanie.

## Odczyt

- Strona panelu woła `requirePageUser()` przed odczytem danych, potem `queries`. Layout nie wystarcza: renderuje się równolegle ze stroną.
- Dane dla formularza przychodzą w propsach z komponentu serwerowego, nie przez `fetch` w `useEffect`.
- Stare dokumenty w Firestore nie pasują do dzisiejszych schematów. Przy odczycie używaj `readDocument` i typów z opcjonalnymi polami (wzór: `StoredOrder`), bez `parse`, które odrzuci dokument. Przy zapisie waliduj.
- Po zmianie oferty lub produktu odśwież sklep funkcjami z `src/server/storefront-cache.ts`.
- Strony sklepu są statyczne (ISR, 24 godziny).
- **Wyjątek: stan akcji w tle** panel odpytuje przez `GET /api/background-actions` (z `guardRoute`), a nie akcją. Przeglądarka wysyła akcje serwera po kolei, więc odpytywanie, które się zawiesi, wstrzymałoby kliknięcia pracownika. Tylko odczyt: każda zmiana stanu to zwykła akcja przez `createAction` i `useRunAction`.

## Uprawnienia

Jedno uprawnienie `panel.access`, role VERIFIED i ADMIN mają takie same prawa. Tabela: `src/server/auth/permissions.ts`. Rola jest czytana z bazy przy każdym żądaniu. Nowy wpis dodawaj razem z kodem, który go sprawdza. `proxy.ts` tylko odsyła do logowania, nie jest zabezpieczeniem.

## Czego nie budujemy

Klas i repozytoriów nad Firestore, wspólnego klienta HTTP, kontekstu `ctx`, plików `index.ts` zbierających eksporty, zdarzeń między modułami, helperów i opcji „na zapas”. Plik dzielimy, gdy ma dwie odpowiedzialności, a nie dlatego, że jest długi.

## Konfiguracja

Zmienne serwera tylko przez `src/server/env.ts`, publiczne przez `src/lib/public-env.ts`. Brak wymaganej zmiennej zatrzymuje start na produkcji, więc nową dodaj też do `apphosting.yaml` i `.env.dev.example`.
