# Automatyczne rabaty ilościowe na Allegro

Status: **plan, 2026-12-10**. Wdrożenie dopiero po zakończeniu refaktoryzacji; ścieżki plików ustalić wtedy według nowej struktury.

## Cel

Co noc każda kategoria Allegro z aktywnymi ofertami ma mieć jeden rabat „−X% na N-ty przedmiot” obejmujący wszystkie jej aktywne oferty. Zastępuje to ręczne usuwanie i tworzenie rabatów po dodaniu nowych modeli.

## Decyzje

| Temat | Ustalenie |
|---|---|
| Wysokość | Domyślnie 15% na 2. przedmiot, wspólna dla wszystkich kategorii, zmieniana w konfiguracji |
| Kategoria | Kategoria Allegro (`category.id` oferty) |
| Nowa kategoria | Dostaje rabat automatycznie; jest lista wykluczeń |
| Limit 1000 ofert na rabat | Nie dotyczy nas. Bez podziału; przekroczenie = błąd w raporcie |
| Kolejność ofert | Przeplatamy modele. Jeśli API jej nie zachowuje, usuwamy samo przeplatanie |
| Kolory tego samego modelu | **Założenie, niepotwierdzone:** jeden model, kolory na przemian w kolejnych rundach |

## Algorytm

Zadanie porównuje stan docelowy z faktycznym. Nie śledzi „nowych produktów”, więc pominięta noc naprawia się sama.

1. Załóż blokadę w Redis, żeby dwa przebiegi nie działały równolegle.
2. Pobierz aktywne oferty (`GET /sale/offers?publication.status=ACTIVE`) i rabaty (`GET /sale/loyalty/promotions?promotionType=CROSS_MULTIPACK`). Błąd dowolnej strony albo liczba inna niż `totalCount` przerywa zadanie **przed jakąkolwiek zmianą**.
3. Pogrupuj oferty po kategorii i pomiń wykluczone.
4. Dla każdej kategorii wybierz akcję:

| Sytuacja | Akcja |
|---|---|
| Brak rabatu, co najmniej 2 aktywne oferty | Utwórz |
| Aktywna oferta nie jest w rabacie | Przebuduj |
| Zmieniono wysokość rabatu w konfiguracji | Przebuduj |
| Tylko zakończone oferty w rabacie są nadmiarowe | Nic nie rób |
| Mniej niż 2 aktywne oferty | Nic nie rób, wpisz do raportu |
| Kategoria wykluczona, a ma rabat zarządzany | Usuń rabat |
| Oferty są w rabacie spoza systemu | Nic nie rób, wpisz do raportu |

5. Przebudowa: zapisz kopię starego rabatu w Firestore → `DELETE` → `POST` z ponowieniami → `GET` i porównanie. Gdy `POST` trwale zawiedzie, odtwórz rabat z kopii; gdy i to się nie uda, wyślij alarm. Między `DELETE` a `POST` kategoria przez chwilę nie ma rabatu, tak jak przy ręcznej procedurze.
6. Błąd w jednej kategorii nie zatrzymuje pozostałych.
7. Zapisz raport; przy błędzie wyślij e-mail (Resend).

### Przeplatanie

- Model ustal z powiązania oferty z produktem w CRM. Gdy go brak: marka i kod producenta z `external.id`. Gdy i tego brak: oferta jest osobnym modelem.
- W każdej rundzie weź po jednej ofercie z każdego modelu, zmieniając kolor. Wewnątrz koloru zacznij od rozmiaru z największym stanem.
- Przeplataj całą listę, nie tylko pierwsze 10 ofert.
- Przy remisach sortuj po ID, żeby wynik był powtarzalny.

## Dane

- **Konfiguracja (Firestore):** `enabled`, `percentage`, `forEachQuantity`, `excludedCategoryIds`.
- **Rabaty zarządzane (Firestore):** kategoria → `promotionId`, data, kopia poprzedniej listy. System zmienia tylko rabaty z tej listy.
- **Przebiegi (Firestore):** data, akcje na kategorię, błędy.

Walidacja Zod: `forEachQuantity` od 2 do 5, `percentage` całkowite, maks. 100, minimum odpowiednio 15, 30, 40 i 50.

## Panel

Jedna strona, dostęp tylko dla roli `ADMIN`:

- konfiguracja i lista wykluczeń,
- podgląd zmian bez wykonywania,
- „Uruchom teraz”,
- wynik ostatnich przebiegów,
- jednorazowe przejęcie rabatów założonych ręcznie: system pokazuje rabaty, których oferty należą do jednej kategorii, a użytkownik je zatwierdza.

## Uruchamianie

- Harmonogram QStash, np. `CRON_TZ=Europe/Warsaw 0 3 * * *`, i worker z weryfikacją podpisu, jak przy synchronizacji zamówień.
- QStash może dostarczyć wiadomość dwa razy. Chroni przed tym blokada i porównanie stanów.
- Jeden worker na cały przebieg; dzielenie na partie dopiero, gdy pomiar pokaże potrzebę.

## Ryzyka

- **Nie używać obecnego `getAllAllegroOffers`.** Przy błędzie API zwraca niepełną listę jak poprawną. Naprawić ją lub napisać ścisły wariant.
- **Dokładnie 15%:** poradnik API i moderacja Allegro podają minimum 15%, a swagger „greater than 15”. Sprawdzić w teście.
- **Marża:** próg „na 2. przedmiot” działa już przy dwóch parach z tej samej kategorii. Przy równych cenach to 7,5% wartości pary.
- **Strefa Okazji:** takich ofert nie można dodać do rabatu. Nie wiadomo, czy API odrzuci wtedy całe żądanie; obsłużyć przez pominięcie wskazanej oferty i wpis w raporcie.
- **Zmiana z 12.01.2027:** Allegro wycofuje rabaty na jedną ofertę. Rabaty na wiele ofert zostają.

## Etapy

1. **Test API na sandboxie.** Sandbox jest dziś pusty: wystawić ok. 12 ofert (2 kategorie, 3 modele). Sprawdzić: 15%, kolejność w `GET` i na stronie, oferta w dwóch rabatach naraz, zakończenie i wznowienie oferty, czas między `DELETE` a możliwym `POST`.
2. **Logika:** grupowanie, przeplatanie i wybór akcji jako czyste funkcje z testami.
3. **Worker, konfiguracja, strona w panelu**, testy na sandboxie, w tym przerwane pobieranie i nieudany `POST`.
4. **Produkcja:** przejęcie obecnych rabatów, podgląd, ręczne uruchomienie, potem harmonogram.

### Kryteria odbioru

- Drugi przebieg bez zmian w ofertach nie wykonuje żadnego `POST` ani `DELETE`.
- Nowy model powoduje przebudowę tylko swojej kategorii.
- Błąd pobierania ofert nie zmienia żadnego rabatu.
- Nieudane tworzenie kończy się przywróceniem poprzedniego rabatu albo alarmem.
- Rabat spoza systemu nigdy nie jest zmieniany.

## Wycofanie

`enabled = false` zatrzymuje automat, a istniejące rabaty zostają. Przeplatanie jest osobną funkcją i można je usunąć bez zmiany reszty.

## Źródła

- [API: tworzenie promocji](https://developer.allegro.pl/documentation/#operation/createPromotionUsingPOST_1)
- [Poradnik: rabaty i promocje](https://developer.allegro.pl/tutorials/jak-zarzadzac-rabatami-promocjami-yPya2mj6zUP)
- [Minimalne wartości rabatów](https://spolecznosc.allegro.pl/t5/pocz%C4%85tkuj%C4%85cy-sprzedawcy/rabat-ilosciowy/td-p/910078)
- [Wycofanie rabatów na jedną ofertę](https://github.com/allegro/allegro-api/issues/14168)
