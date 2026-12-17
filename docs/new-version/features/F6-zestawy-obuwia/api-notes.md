# F6. Jak działa API zestawów elastycznych Allegro

Sprawdzone na sandboxie 2026-12-15, konto AL1, 12 własnych ofert `[TEST F6]` w 3 kategoriach. Po testach zestawy usunięte, oferty zakończone. „Dokumentacja” to `swagger.yaml` z developer.allegro.pl, „zgłoszenie” to odpowiedź pracownika Allegro na GitHubie.

## Pytania ze spec §6

| Pytanie | Wynik | Co wiadomo |
|---|---|---|
| Czy `entryPoint: true` na slocie obejmuje wszystkie rozmiary w slocie | **potwierdzone** | każda oferta slotu dostaje `entryPoint: true`, o ile nie wyświetla się w niej inny zestaw. Stąd różnice w obrębie slotu w przykładzie z dokumentacji |
| Czy nasz zestaw powstanie, gdy w ofertach wyświetla się już inny | **nie** | gdy inny wyświetla się we **wszystkich** ofertach wejściowych: 422 `NoEntryPointsException`. Gdy w części: 201, ale zajęte oferty mają `entryPoint: false` |
| Limity | **potwierdzone**, poza jednym | 2–6 slotów, do 30 ofert w slocie, oferta raz w zestawie. Jedna oferta była składnikiem 4 zestawów naraz, więcej nie dało się sprawdzić 12 ofertami |

## Reguły, na których opiera się kod

1. **Oferta wyświetla najwyżej jeden zestaw i wygrywa starszy** (test i [zgłoszenie #13543](https://github.com/allegro/allegro-api/issues/13543)). Bycie składnikiem innych zestawów niczego nie blokuje.
2. **Po usunięciu starszego zestawu młodszy nie przejmuje oferty sam.** Po 20 s `entryPoint` nadal był `false`. Przelicza to dopiero `PUT` z tą samą treścią (z identyfikatorami slotów).
3. **Usunięcie zwalnia ofertę z opóźnieniem** 0,4–1 s (8 prób). `POST` od razu po `DELETE` zawsze dostał odmowę albo `entryPoint: false`.
4. **Regułę 1 Allegro sprawdza przed większością błędów danych.** Próbny `POST` przed usunięciem nie powie więc, czy zestaw jest poprawny. Dane trzeba sprawdzić samemu.
5. **Powtórzony `POST` nie zrobi duplikatu**, bo oferty są już zajęte (`NoEntryPointsException`). **Dwa identyczne `POST` w tej samej chwili utworzyły dwa zestawy** (3 na 3 próby) i oba pokazały `entryPoint: true`. Chroni przed tym tylko blokada elementu w F9.
6. Wyprzedana oferta zostaje w zestawie z `available: false` i powodami `STOCK_NOT_SUFFICIENT`, `NOT_AVAILABLE_TO_PURCHASE`. Po wznowieniu sama wraca do `available: true`. **`entryPoint` się przy tym nie zmienia**, także gdy wyprzedał się cały slot, więc sam `entryPoint: true` nie dowodzi, że zestaw da się kupić.
7. Dwa sloty z tej samej kategorii Allegro są dozwolone. Jedna kategoria na slot jest wymagana.
8. Lista z `offer.id` znajduje ofertę także wtedy, gdy nie jest reprezentantem slotu. Nowy zestaw widać na niej od razu.
9. Usunięcie nieistniejącego: 404. Utworzenie 100–225 ms, odczyt szczegółów ok. 50 ms, oferty (`/sale/product-offers/{id}`) ok. 170 ms.
10. `GET /sale/offers` przyjmuje wiele `offer.id` i zwraca kategorię, stan i status, ale **nie zwraca produktu z katalogu**. Produkt jest tylko w `/sale/product-offers/{id}`.

## Odmowy (422)

| Kod | Kiedy |
|---|---|
| `NoEntryPointsException` | inny zestaw wyświetla się we wszystkich ofertach wejściowych |
| `OffersInSlotFromDifferentCategoriesException` | różne kategorie w slocie |
| `OffersRelatedToOneProductException` | dwie oferty tego samego produktu z katalogu, także w różnych slotach. Treść podaje identyfikatory ofert |
| `OfferDetailsFetchException` | oferta nieaktywna albo nieistniejąca. Treść brzmi jak błąd przejściowy („Spróbuj ponownie”), ale to błąd danych. Nie mówi, która oferta |
| `VALIDATION_ERROR` | liczba slotów, ofert, brak wejścia, powtórzona oferta |

Z dokumentacji, niesprawdzone: odmowa dla ofert B2B, dla dorosłych oraz mieszania ofert One Fulfillment z pozostałymi.

## Niesprawdzone

Na sandboxie nie powstają zestawy automatyczne (`createdBy: ALLEGRO`), a strona oferty odrzuca automat (403).

| Czego nie wiadomo | Co zakładamy | Kiedy się wyjaśni |
|---|---|---|
| Czy API usuwa zestaw automatyczny | tak: dokumentacja `DELETE` nie robi wyjątku | pierwsze sprawdzenie na produkcji |
| Czy Allegro odtworzy usunięty automatyczny | w ofertach z naszym zestawem nie zaszkodzi (reguła 1) | następnego dnia |
| Czy `entryPoint: true` znaczy, że klient widzi zestaw | tak, według opisu pola | pierwszy zestaw obejrzany na stronie oferty |
| Ile zestawów jest na koncie produkcyjnym, więc ile trwa sprawdzanie | nic; „388” w makiecie to liczba przykładowa | liczba z listy zestawów na produkcji |
| Limit zestawów, w których oferta jest składnikiem | powyżej 4 | `verify` i treść odmowy na produkcji |
| Czy Allegro samo usuwa nasze zestawy | nie | następny dzień po pierwszej publikacji na produkcji (implementation.md §8 pkt 5) |

Na sandboxie zestaw `e0f13500-…` utworzony 2026-12-16 o 17:24 rano 2026-12-17 już nie istniał (`BundleNotFoundException`). Panel go nie usuwał, oferty były aktywne i niezmienione od 17:23. Przyczyna nieznana: ręczne usunięcie, skrypt innego wątku na wspólnym sandboxie albo sam sandbox. Panel pokazuje stan z ostatniego sprawdzenia, więc zniknięty zestaw wyjdzie dopiero przy kolejnym „Przygotuj propozycje”.

Plan pierwszego sprawdzenia: [implementation.md](implementation.md) §8.

## Sandbox: kiedy oferta się aktywuje

Aktywowały się w ok. 10 s wszystkie oferty z produktem katalogowym `LISTED` (6 na 6), a żadna z nowym produktem `PROPOSED` (0 na 6, czekaliśmy ok. 10 min). Zawieszonego szkicu nie ratuje ponowny `PATCH` ani podmiana produktu: trzeba go usunąć i utworzyć ofertę od nowa. Gotowe produkty z kompletem parametrów: `GET /sale/products?category.id=19912&phrase=sandały` (sandały męskie) i `5547` (półbuty).
