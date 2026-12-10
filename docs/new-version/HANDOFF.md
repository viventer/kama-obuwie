# Stan prac: nowa wersja

Stan na 2026-12-10. Aktualizuj ten plik na koniec każdej sesji. Stan zastępuj, nie dopisuj historii.

## Gdzie jesteśmy

Trwa projektowanie funkcji **F1: nowy proces wystawiania**. Nie powstał żaden kod aplikacji.

| Co | Stan |
|---|---|
| Plan nowej wersji | zaakceptowany ([plan.md](plan.md)) |
| F1: przepływ i makieta D | zaakceptowane 2026-12-10 |
| F1: [spec](features/F1-wystawianie/spec.md) | kompletna, **do akceptacji**: §6 (pytania P7–P13), szkic techniczny w §3 i dane w §9 |
| F1: przegląd obecnej logiki wystawiania | niezaczęty. Jest wstępna lista 12 luk z czytania kodu (spec §7) |
| F0, F1b, F2–F5 | tylko opis w planie. Brak spec. Miejsca na AI są już w makiecie D |
| Refaktor | etap 1 z 0–6 (testy obecnego kodu), gałąź `refactor/stage-1`. Sprawdź aktualny stan w `docs/refactor/PLAN.md` na tej gałęzi |

## Dokąd zmierzamy

Osoba od zdjęć wrzuca całą sesję i łączy ją w modele. Osoba wystawiająca uzupełnia model w jednej karcie z etapami i wystawia wszystkie kolory naraz. AI podpowiada przy polach, człowiek zatwierdza. Logika ofert i kontrakty z Allegro zostają obecne, ale oddzielone od interfejsu.

## Następne kroki

1. **Kiedy zacząć kod?** Użytkownik chce przejść do implementacji, a [AGENTS.md](AGENTS.md) §4 i plan pozwalają na nią dopiero po refaktorze. Zapytaj, zanim powstanie kod:
   - A. Czekać na koniec refaktoru. Najbezpieczniej, najpóźniej.
   - B. **Rekomendacja:** teraz przegląd i testy obecnej publikacji, a jej wydzielenie na serwer (spec §13, krok 1) wykonać w ramach refaktoru, gdy dojdzie do etapu ofert. Reszta F1 po refaktorze. Wymaga dopisania do planu refaktoru, bo ten z założenia nie zmienia zachowania.
   - C. Cała F1 teraz, obok refaktoru. Odradzane: oba kierunki zmieniają te same pliki, a kod trzeba by potem przenosić.
2. **Odpowiedzi na P7–P13** (spec §6). P7 (producent odpowiedzialny) i P8 (cechy) wymagają dopisania pól do makiety D.
3. **Przegląd logiki wystawiania** (zakres w spec §7). Nie zależy od kroków 1 i 2, można zacząć od niego. Bez zmian w kodzie. Wynik zapisz w `features/F1-wystawianie/przeglad-logiki.md`.
4. Decyzje użytkownika o lukach i danych (spec §9), poprawki spec, wtedy status „gotowa do implementacji”.
5. Spec i makiety pozostałych funkcji. F0 i F1b najpierw, bo mają iść równolegle z F1.
6. Implementacja według spec §13.

## Co czytać

1. Główny `AGENTS.md` i [AGENTS.md](AGENTS.md): zasady. Istotne decyzje podejmuje użytkownik.
2. [spec F1](features/F1-wystawianie/spec.md): całość. Decyzje i ich powody są w §5, nie otwieraj ich ponownie bez nowych faktów.
3. Makieta D: `http://localhost:4200/t3~offer-creation-ux-flow/features/F1-wystawianie/mockup/wystawianie-d.html`. Przełącznik „Stan” na górze pokazuje wszystkie sytuacje.

Tylko w razie potrzeby: [plan-d.md](features/F1-wystawianie/plan-d.md) (pochodzenie ekranów, nowe komponenty), [mockup-plan.md](features/F1-wystawianie/mockup-plan.md), `plan-a/b/c.md` (odrzucone warianty), [mockups.md](mockups.md) (jak działa podgląd).

## Praktyczne

- Gałąź `t3/offer-creation-ux-flow`, od `main` (2195a67). Wątek w nowym worktree musi wychodzić z tej gałęzi albo z `main` po scaleniu, inaczej nie zobaczy tych plików.
- Segment `t3~offer-creation-ux-flow` w linku do makiety to nazwa gałęzi. W innym worktree link będzie inny.
- Podgląd makiet działa jako usługa `kama-mockups` z głównego checkoutu. Po restarcie komputera trzeba go uruchomić ([mockups.md](mockups.md)).
- Makieta D to `wystawianie-d.{html,css,js}`, edytowana bezpośrednio. Używa też wspólnych `f1.js` i `f1.css`, z których korzystają warianty A, B i C.
- Makieta zmyśla wyniki AI, usuwania tła i Allegro. Nie jest dowodem, że coś działa.
- Stack deweloperski jest wyłączony. Zapytaj przed uruchomieniem. Oferty testowe tylko na sandboxie, bez operacji masowych.
- Commit tylko na prośbę użytkownika.
