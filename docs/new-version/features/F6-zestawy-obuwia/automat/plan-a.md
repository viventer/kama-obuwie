# Wariant A — automat nad ręcznymi propozycjami

19 grudnia 2026. [Makieta](../mockup/automat-a.html) zaakceptowana przez użytkownika tego dnia, według [planu makiety](mockup-brief.md).

- Zachowujemy [ręczny przepływ F6](../mockup/zestawy-a.html), w tym zmianę modeli, tabelę sezonów i publikację zaznaczonych zestawów. Sezon automatu pozostaje przy harmonogramie, żeby było jasne, że ręczny wybór go nie zmienia.
- Pasek, komunikaty, wynik i okna odwzorowują kod `src/modules/quantity-discounts/components`, bo użytkownik chce spójności z „Rabatami ilościowymi”. Różnice wynikają z funkcji: sezon zamiast procentu, rozwijana lista modeli z błędem (wzór `BrokenBundlesNotice`), sprawdzenie ofert przed oknem „Uruchomić teraz?”, potwierdzenie włączenia. Podczas przebiegu lista propozycji zostaje widoczna.
- Stały licznik modeli do sprawdzenia nad paskiem pozwala zauważyć wczorajszy problem mimo udanej nocy. Błędy ostatniego przebiegu otwierają listę. Dla wcześniejszych potrzeba jednego kliknięcia. Koszt tego wyboru to mniejsza widoczność starych przyczyn, korzyść to krótsza droga do ręcznej listy.
- „Uruchom teraz” i potwierdzenie wymagają dwóch kliknięć. Podgląd uwzględnia poprawki i podział modelu na zestawy. Anulowanie pozostawia poprzedni wynik.
- Przełączniki stanów symulują sytuacje do oceny. Przykładowe dane oraz czasy nie dowodzą działania usług. Bez osobnej strony historii, panelu bocznego i zmian wspólnego zestawu komponentów.
- Następny etap: [plan implementacji](implementation.md).
