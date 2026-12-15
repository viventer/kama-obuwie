# F10. Brief makiety: Obsługa klienta Allegro

Brief dla każdego wariantu. Każdy wariant robi osobny agent: sam rozstrzyga szczegóły i nie zna pozostałych wariantów. Tu i w [spec.md](spec.md) jest to, co ustalone z użytkownikiem. O reszcie decyduje agent wariantu.

## 1. Cel i moment użycia

Administrator widzi we wskaźniku, że coś czeka, wchodzi, odpowiada i wraca do innej pracy. Dziennie to do 10 wiadomości i pojedyncze dyskusje i reklamacje. Zwykle przychodzi kilka razy dziennie na kilka minut.

Najważniejsze, w tej kolejności:
1. **niczego nie przegapić:** co czeka, co jest pilne (termin reklamacji, pierwsza odpowiedź w dyskusji), co wraca z przypomnienia;
2. **odpowiedzieć szybko i bez pomyłki:** propozycja z danymi gotowa przy otwarciu, a obok dane, z których powstała (oferta, zamówienie, zwroty wpłat), żeby ją sprawdzić jednym spojrzeniem;
3. **domknąć sprawę:** rozwiązane albo przypomnienie z notatką, a w reklamacji uznanie i zwrot wpłaty.

## 2. Ustalone zasady

Pełna lista: [spec.md](spec.md) §3, §4, §7, §8 i §14. Nie wolno ich zmieniać, w szczególności:

- **nic nie wychodzi bez kliknięcia człowieka**, nie ma automatycznej wysyłki ani potwierdzeń;
- propozycja AI: wygeneruj ponownie, popraw promptem, edytuj ręcznie, wyślij. **Bez czatu z AI**;
- **gdy AI czegoś nie wie, zamiast tekstu są pytania z polami**, a propozycja powstaje po odpowiedziach;
- przy propozycji widać szablon i wariant oraz **skąd wybór**: „z danych: …” albo „wybierz wariant”. Wartości z danych (kwota, data, rozmiar, stan) są w tekście i w kontekście, łatwe do porównania;
- zakładki Wiadomości, Dyskusje, Reklamacje w jednej pozycji menu „Obsługa klienta”, każda z licznikiem;
- stany u nas i przejścia według spec §3.4. W dyskusjach i reklamacjach po wysłaniu pojawia się wybór „Rozwiązane” albo „Przypomnij” (jutro, za 2 dni robocze, data) z „Notatką do wątku”. Wyjście bez wyboru zostawia „Do odpowiedzi”;
- wiadomości: „Nie wymaga odpowiedzi”, opcjonalne „Przypomnij”;
- reklamacje: lista domyślnie od daty złożenia, sortowanie po terminie decyzji, filtry „Nierozwiązane” i „Zakończone”. Termin decyzji widoczny, a 3 dni przed nim czerwony, także w stanie „Rozwiązane” bez decyzji;
- okno „Uznaj reklamację” według spec §3.6: rozwiązanie (nic nie jest zaznaczone) × odesłanie (domyślnie „Nie prosimy o odesłanie”; przy odesłaniu domyślnie „Darmowy zwrot Allegro”, a gdy niedostępny, „Nasza etykieta”), wiadomość z szablonu C generowana po wyborach. Przy odesłaniu decyzja zawsze po otrzymaniu butów, z automatycznym przypomnieniem;
- „Zwróć wpłatę” otwiera istniejący formularz zwrotu (pokaż tylko jego zarys). Przy zamówieniu, które ma już zwrot, zamiast tego link do Sales Center z wyjaśnieniem;
- wskaźnik „Obsługa klienta” obok wskaźnika „Akcje w tle” z F9 (ten zostaje jak w [makiecie F9 D](../F9-akcje-w-tle/mockup/akcje-d.html)). Podgląd do 6 wątków bez przycisków akcji, pilne na górze;
- „Ustawienia” to nowa sekcja menu: „Szablony odpowiedzi” (warianty, pola danych, reguła wyboru, autor i data, statystyka) i „Zasady dla AI”;
- zwracanie się w przykładowych tekstach: „Dzień dobry”. „Pan”/„Pani” z formy w treści wiadomości albo z imienia w zamówieniu, zawsze z ostrzeżeniem w „Do sprawdzenia”, inaczej „Państwo” (spec §7).

**Szkice i listy w spec to treść, nie układ.** Układ listy, wątku, kontekstu i okien wymyśla wariant.

**Nie ma:** czatu z AI, automatycznej wysyłki, odrzucania reklamacji w panelu, ocen Allegro, wiadomości ze sklepu, wersji na telefon. Dobry pomysł spoza zasad zapisz w planie wariantu jako sugestię.

## 3. Czym mają się różnić warianty

Sposobem pracy, nie ozdobami:
- jak lista i wątek dzielą ekran (np. skrzynka z podglądem, lista z osobną stroną wątku, kolejka „następna sprawa”);
- gdzie jest kontekst (oferta, zamówienie, zwroty) i jak łatwo porównać go z propozycją;
- jak wyglądają pytania AI i wybór wariantu;
- jak po wysłaniu wybiera się „Rozwiązane” albo „Przypomnij”;
- jak zbudowane jest okno uznania reklamacji;
- jak reklamacje pokazują termin (lista czy tabela, oś czasu).

## 4. Ekrany i stany

Te same nazwy `data-screen` i stanów w każdym wariancie. Oznaczają momenty pracy, nie osobne strony.

| Ekran | Stany |
|---|---|
| `Wiadomości` | propozycja gotowa (E1: rozmiar dostępny, Pani z zamówienia), generowanie, pytania AI, pytania wypełnione → propozycja, bez szablonu, błąd AI, limit AI, nic do zrobienia, wszystkie z 30 dni, ktoś inny w wątku, nowa wiadomość w międzyczasie, błąd wysyłki, po wysłaniu, brak uprawnień Allegro |
| `Dyskusje` | brak zwrotu: wariant z danych (A1), wybór wariantu przez człowieka (B), po wysłaniu: wybór Rozwiązane/Przypomnij, przypomnienie z notatką na dziś, starsza dyskusja z „Poproś o zakończenie”, zakończona w Allegro |
| `Reklamacje` | lista (sortowanie, filtry), termin za 2 dni, wątek z wadą, okno uznania bez odesłania, okno z odesłaniem (darmowy zwrot dostępny), darmowy zwrot niedostępny, po uznaniu: „Zwróć wpłatę”, zamówienie ma już zwrot (Sales Center), częściowa porażka „Dokończ”, rozwiązana bez decyzji z ostrzeżeniem |
| `Wskaźnik` | nic nie czeka, kilka spraw, pilna reklamacja, rozwinięty podgląd, brak aktualnych danych z Allegro |
| `Szablony odpowiedzi` | lista szablonów ze statystyką, edycja wariantu, nieznane pole danych, zmiana zapisana |
| `Zasady dla AI` | lista zasad, edycja |

- `Wskaźnik` pokaż na zarysie innej strony panelu (np. Zamówienia), obok wskaźnika F9. Wskaźnik ma być widoczny także na pozostałych ekranach.
- Formularz zwrotu wpłaty to tylko zarys z wpisanym zamówieniem i kwotą.

**Działa naprawdę**, na danych z `f10.js`:
- przełączanie zakładek, filtrów i sortowania, wyszukiwanie po loginie i numerze zamówienia;
- otwieranie wątków;
- wypełnienie pytań AI daje propozycję;
- edycja propozycji, wybór wariantu, wysłanie (wątek przechodzi przez „wysyłanie” do nowego stanu, liczniki się zmieniają);
- wybór „Rozwiązane” albo „Przypomnij” z notatką;
- okno uznania z zależnościami pól (częściowy zwrot pokazuje kwotę, odesłanie zmienia tekst i „kiedy decyzja”);
- rozwijanie wskaźnika;
- edycja wariantu szablonu z walidacją pól.

„Popraw promptem” i „Wygeneruj ponownie” podmieniają tekst na przygotowany drugi wariant po krótkim „generowaniu”. Przejście do innego stanu w przełączniku zaczyna od czystych danych.

## 5. Dane

Wspólne dla wariantów, w `mockup/f10.js` (opis pól w nagłówku). Dziś jest poniedziałek 14.12.2026, 10:20, a zalogowany administrator to „Ty”. Druga osoba: „Anna”.

- **Wiadomości (6):**
  - `ola_biega` o Sneakersach damskich skórzanych białych, czy jest 38 (z zamówieniem, imię Aleksandra → „Pani”, rozmiar dostępny, E1);
  - `tomek.k88` przed zakupem, czy jest 44 w Trzewikach męskich (stan 0, E2, bez zaimka);
  - `mama_jasia` o wymianie kozaków dziecięcych 29 na 30 (F);
  - `kasia_zak` z pytaniem o termin dostawy z hurtowni (pytania AI: „Kiedy będzie dostępny rozmiar 41?”);
  - `user_7731` z „Dziękuję, dotarło” (nie wymaga odpowiedzi);
  - `pmajewski` z pytaniem o fakturę na firmę (bez szablonu, z zasady).
- **Dyskusje (4):**
  - `NO_REFUND` z pełnym zwrotem 189,99 zł z 3.12 (A1);
  - `NO_PRODUCT_IN_THE_SHIPMENT`, zamówienie na 26 i 27, zwrot za 26 częściowy 119,99 zł (B1 albo B2 do wyboru);
  - starsza dyskusja z `/sale/issues` „Nie otrzymałem przedmiotu” (z „Poproś o zakończenie”);
  - jedna zakończona w Allegro.
- **Reklamacje (5):**
  - rozklejona podeszwa, złożona 8.12, termin 22.12, Smart, darmowy zwrot dostępny;
  - pęknięty zamek, termin 16.12 (za 2 dni), bez Smart;
  - wada zgłoszona 5 dni po zakupie, nieużywane (szablon D);
  - uznana ze zwrotem, zamówienie ma już zwrot za brakujący rozmiar;
  - zakończona.
- **Szablony A–F** z wariantami ze spec §8, ze statystykami, np. „E1: 18 z 20 bez zmian”.
- **Zasady (4):** wymiana, czas wysyłki, faktura, zwroty w 30 dni.

Teksty kupujących są realistyczne, z literówkami, jeden długi z emocjami. Treści propozycji są robocze (ton ustalimy później), ale poprawne i zgodne z zasadami zwracania się. Żadnych prawdziwych danych klientów.

## 6. Pliki i warunki

```text
mockup/
  f10.js                  wspólne dane (agent wariantu nie zmienia)
  obsluga-<x>.html        wariant (x = a, b, c, d)
  obsluga-<x>.js, .css    kod i style wariantu
plan-<x>.md               plan wariantu, decyzje, słabe strony, sugestie
```

`data-variants="obsluga-a.html,obsluga-b.html,obsluga-c.html"`. Kit z `docs/new-version/shared/` (tokeny i klasy 1:1 z panelu), zasady z [mockups.md](../../mockups.md). Szerokość laptopa (1280–1440 px), oba motywy, bez błędów w konsoli. Komponent spoza `src/components/ui` wymień w planie wariantu jako nowość.

## 7. Wariant D

D łączy gotowe warianty według wyboru użytkownika z 2026-12-14. To nie nowy projekt: wybrane ekrany wyglądają i działają jak w źródle, z niżej wymienionymi zmianami, a całość jest spójna (jeden nagłówek, jeden styl, jeden zestaw komponentów i tekstów, jeden stan danych przez cały przepływ). Pliki: `mockup/obsluga-d.html`, `.css`, `.js`, plan w `plan-d.md`. `data-variants="obsluga-a.html,obsluga-b.html,obsluga-c.html,obsluga-d.html"` (warianty A–C zostają bez zmian).

**Wybór części** (słowa użytkownika w cudzysłowie):

| Część | Źródło | Zmiany |
|---|---|---|
| Wiadomości i Dyskusje: układ, kolejka, sprawa, panel „Do sprawdzenia”, dane | C | „Popraw, przypomnij o tej sprawie, w sensie rozwijanie kalendarza. Tam ten kalendarz wychodzi poza popover wraz z przyciskiem »przypomnij«.” „Oznaczenie jako »nie wymaga odpowiedzi« powinno być odwracalne.” „Zamiast podziału na »do zrobienia« i »wszystkie z 30 dni« podzieliłbym na »w toku«, »zakończone« i »wszystkie«.” |
| Reklamacje: kolejka po lewej | C | „ułożenie elementów z C, tak samo pasek po lewej stronie, ten z otwartymi i pozostałymi wątkami” |
| Reklamacje: okno sprawy | A | „główne okno czatu takie samo jak w A. Bez tego paska osi czasu i bez tego widżetu […], żeby odpowiedź była głównym elementem widoku, tak jak w A.” Pasek przebiegu Odesłanie → Decyzja → Zwrot wpłaty z A zostaje; oś czasu i karta „Decyzja” z C odpadają |
| Okno „Uznaj reklamację” i zwrot wpłaty | C | „Okno uznaj reklamację z C. Tak samo, jak chodzi o zwrot wpłaty.” |
| Wskaźnik, „Co dalej” po wysłaniu, Szablony odpowiedzi, Zasady dla AI | C | — |

**Zmiany zasad** (spec §3.3–3.6, §7, §14):
1. Kontekst: przy zamówieniu link do zamówienia w panelu (nieaktywny, z dopiskiem, że zadziała później), przy ofercie link `allegro.pl/oferta/{id}` oraz od razu marka, kod producenta i SKU (`F10.OFERTY`).
2. „AI ma generować odpowiedzi dopiero po wyborze wariantu”: stan „Wybór wariantu” pokazuje same nazwy wariantów, po wyborze krótkie „generowanie” i tekst (teksty są w `warianty[].tekst`). W oknie uznania wiadomość powstaje po wybraniu rozwiązania i odesłania.
3. Zwracanie się: forma z treści („kupiłam”) albo z imienia w zamówieniu, zawsze z ostrzeżeniem w „Do sprawdzenia” i źródłem; bez tego „Państwo”. Pokaż przypadek `mama_jasia` (konto „Paweł”, treść bez formy: „Pan” z imienia, z ostrzeżeniem, że pisać może ktoś inny) i `ola_biega` („kupiłam”, z treści: „Pani”, z ostrzeżeniem).
4. Okno uznania: w „Rozwiązaniu” nic nie jest zaznaczone. Odesłanie: „Nie prosimy” domyślnie; „Prosimy” → domyślnie darmowy zwrot Allegro, a gdy niedostępny, „Nasza etykieta” (z polem na plik etykiety). Przy odesłaniu nie ma „Uznaj od razu”: przycisk „Wyślij prośbę o odesłanie”, decyzja po otrzymaniu butów, przypomnienie 2 dni robocze przed terminem. Gdy przypomnienie wypada dziś lub wcześniej (r2), tylko ostrzeżenie.
5. Reklamacji bez decyzji nie da się oznaczyć „Rozwiązane” (przycisk nieaktywny z powodem). Reklamacja bez decyzji zawsze jest w „W toku”.
6. Częściowa porażka („Dokończ”) zawsze w „W toku” i we wskaźniku.
7. Sortowanie reklamacji: data złożenia od najnowszych (domyślnie) albo „Najbliższy termin”.
8. Niewypełnione pole `{…}` w tekście blokuje „Wyślij” z powodem. Wartość usunięta przy edycji to tylko ostrzeżenie w „Do sprawdzenia”.
9. Zwykła odpowiedź w reklamacji też ma propozycję AI.
10. Szablony: statystyka „od ostatniej zmiany” z datą; pola dozwolone = wspólne dla wszystkich zakładek szablonu.

**Nowe stany:** `Wiadomości` → „ładowanie”, „Allegro nie odpowiada”, „nie wymaga odpowiedzi: cofnij”; `Reklamacje` → „okno z odesłaniem (nasza etykieta)”, „przypomnienie wypada dziś”, „rozwiązane niedostępne bez decyzji”.

**Nazwy stanów z przecinkiem:** `data-states` dzieli po przecinku. W D zapisz je bez przecinka, np. „propozycja gotowa (E1: rozmiar dostępny; Pani z treści)”, „lista (sortowanie i filtry)”.
