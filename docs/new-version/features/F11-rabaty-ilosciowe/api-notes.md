# F11. Jak działa API rabatów ilościowych Allegro

Sprawdzone na sandboxie 2026-12-15, konto AL1, 11 własnych ofert `[TEST F11]` w 2 kategoriach (dwunastą Allegro odrzuciło przy tworzeniu). Po testach rabaty usunięte, oferty zakończone. „Dokumentacja” to `swagger.yaml` i poradnik z developer.allegro.pl.

## Pytania z planu

| Pytanie | Wynik |
|---|---|
| Czy 15% na 2. przedmiot przechodzi | **tak**. 14% i ułamki: 412. Na 3. przedmiot minimum to 30%. Treść błędu mówi „większa niż 15”, ale 15 działa |
| Czy `GET` zachowuje kolejność ofert | **tak**, w szczegółach i na liście, także po zakończeniu i wznowieniu oferty. Kolejności na stronie Allegro nie sprawdzono |
| Czy oferta może być w dwóch rabatach | **nie**: 412 `MultipackAlreadyDefinedException` z listą zajętych ofert. Wyjątek: reguła 3 |
| Co robi zakończenie i wznowienie oferty | zakończona znika z rabatu, wznowiona sama wraca na swoje miejsce (reguły 5 i 6) |
| Ile trwa przerwa między `DELETE` a `POST` | **173–211 ms**, a pierwszy `POST` udał się 12 na 12 razy. Rabat miał 6 ofert, dla setek czas jest nieznany |

## Reguły, na których opiera się kod

1. **Rabatu nie da się zmienić.** `PUT` zwraca 422 `CannotChangeBenefitOfType`, `PATCH` 405. Zostaje `DELETE` i `POST`.
2. **Nie da się utworzyć nowego rabatu przed usunięciem starego ani sprawdzić listy „na sucho”.** Zajęte oferty Allegro zgłasza przed innymi błędami (nieistniejąca, zakończona), więc próbny `POST` nic nie mówi o reszcie.
3. **Dwa `POST` w tej samej chwili mogą utworzyć dwa rabaty na te same oferty** (2 z 3 prób). Allegro przed tym nie chroni, musi nasza blokada.
4. **`POST` przyjmuje tylko aktywne oferty.** Jedna zakończona odrzuca całość: 412 `InactiveOfferException`, bez informacji która.
5. **Zakończona oferta znika z `GET` rabatu** po 2–30 s, ale rabat ją pamięta: po wznowieniu wraca sama, na to samo miejsce. Na liście aktywnych ofert widać ją do 4 s wcześniej niż w rabacie.
6. **Rabat, w którym zostaje mniej niż 2 aktywne oferty, ma `status: SUSPENDED`**, także z pustą listą (`offers: []`, sprawdzone 2026-12-16). Dalej zajmuje swoje oferty. Po wznowieniu ofert wraca do `ACTIVE`.
7. **Rabat na jedną ofertę to osobny typ `MULTIPACK`**: nie ma go na liście `CROSS_MULTIPACK`, a blokuje naszą ofertę tak samo. Allegro wycofa ten typ 12.01.2027 ([zgłoszenie #14168](https://github.com/allegro/allegro-api/issues/14168)) i wyłączy filtr `MULTIPACK`.
8. Najwyżej 1000 ofert w rabacie (1001: 412 `InvalidCrossMultipackOffersCountException`). Oferty mogą być z różnych kategorii.
9. `DELETE` odpowiada 204, także powtórzony od razu. Nieistniejący rabat: 404.
10. Utworzony rabat od razu widać w `GET` i na liście. `POST` 90–200 ms, `DELETE` ok. 100 ms.
11. Lista rabatów: najwyżej 5000 na stronę, filtr `promotionType` jest wymagany. `percentage` wysyłamy jako liczbę, wraca jako tekst.

## Odmowy

| Status i kod | Kiedy | Czy podaje oferty |
|---|---|---|
| 412 `MultipackAlreadyDefinedException` | oferta jest w innym rabacie | tak, w treści |
| 412 `InactiveOfferException` | oferta nieaktywna | nie |
| 412 `CouldNotFindOffersInPromotionCreationRequestException`, 404 `OfferStoreServiceOffersNotFoundException` | oferta nie istnieje | tak, w treści |
| 412 `InvalidMultipackDiscountValueException`, `…FormatException` | zła wysokość | – |
| 412 `InvalidCrossMultipackOffersCountException` | ponad 1000 ofert | – |
| 400 `DuplicatedOffersInCriterionException` | powtórzona oferta | nie |

## Niesprawdzone

| Czego nie wiadomo | Co zakładamy | Kiedy się wyjaśni |
|---|---|---|
| Co robi `POST` z ofertą ze Strefy Okazji (dokumentacja: „nie dodasz”) | odrzuca całe żądanie, może bez wskazania oferty (spec §4.2) | pierwsza taka oferta na produkcji |
| Czy strona Allegro pokazuje oferty w naszej kolejności | tak | pierwszy rabat obejrzany na stronie oferty |
| Czas `POST` i `DELETE` przy setkach ofert | poniżej 15 s | pierwsze uruchomienie na produkcji |
| Ile jest aktywnych ofert, kategorii i ręcznych rabatów na produkcji | do kilku tysięcy ofert, najwyżej kilkadziesiąt kategorii | pierwsze otwarcie strony w panelu |
| Jak rabat łączy się z zestawami (F6), monetami i kampaniami | nic nie zakładamy | obserwacja po wdrożeniu F6 |

## Oferty testowe do ponownego użycia

Zakończone, ale wznawialne (`PATCH /sale/product-offers/<id>` z `publication.status: ACTIVE`, ok. 10 s): kategoria 19912 (sandały) `7782722546`, `7782722547`, `7782722548`, `7782722549`, `7782722550`, `7782722551`, kategoria 5547 (półbuty) `7782722552`, `7782722553`, `7782722554`, `7782722555`, `7782722557`. Po testach usuń rabaty i zakończ oferty.
