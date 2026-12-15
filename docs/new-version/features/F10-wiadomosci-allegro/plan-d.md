# F10 – plan wariantu D

D łączy warianty A–C według wyboru użytkownika z 2026-12-14 (`mockup-plan.md` §7). Pliki: `mockup/obsluga-d.html`, `.css`, `.js`. Kod wyszedł z C; z A przyszło okno sprawy reklamacji. Dane z `f10.js` bez zmian, poprawki danych tylko w `obsluga-d.js` (niżej).

## Skąd co jest

| Część | Źródło | Uwagi użytkownika (dosłownie) | Co zrobiłem |
|---|---|---|---|
| Wiadomości i Dyskusje | C | „Popraw, przypomnij o tej sprawie, w sensie rozwijanie kalendarza. Tam ten kalendarz wychodzi poza popover wraz z przyciskiem »przypomnij«.” „Oznaczenie jako »nie wymaga odpowiedzi« powinno być odwracalne.” „Zamiast podziału na »do zrobienia« i »wszystkie z 30 dni« podzieliłbym na »w toku«, »zakończone« i »wszystkie«.” | Pole daty z C zastąpiła siatka miesiąca w popoverze (26rem) i w „Co dalej”, przycisk „Przypomnij {dzień}” pod siatką. Po „Nie wymaga odpowiedzi” jest „Cofnij” w wątku. Filtry „W toku / Zakończone / Wszystkie” (90 dni) |
| Reklamacje: kolejka | C | „ułożenie elementów z C, tak samo pasek po lewej stronie, ten z otwartymi i pozostałymi wątkami” | Bez zmian poza sortowaniem i filtrami |
| Reklamacje: okno sprawy | A | „główne okno czatu takie samo jak w A. Bez tego paska osi czasu i bez tego widżetu […], żeby odpowiedź była głównym elementem widoku, tak jak w A.” | Pasek Odesłanie → Decyzja → Zwrot wpłaty z A nad rozmową, pod nim odpowiedź. Oś czasu i karta „Decyzja” z C usunięte. „Dokończ” i „Zwróć wpłatę” siedzą w krokach paska |
| Okno „Uznaj reklamację”, zwrot wpłaty | C | „Okno uznaj reklamację z C. Tak samo, jak chodzi o zwrot wpłaty.” | Układ C, zasady z §7 pkt 4 |
| Wskaźnik | B | — (decyzja koordynatora po wyborze użytkownika) | Wygląd i zachowanie z B (plan-b.md): drugi kafel pod F9, ten sam kształt, liczba spraw i czerwone „!” z liczbą pilnych reklamacji, podgląd do 6 pozycji jako odnośniki do spraw, bez przycisków akcji, „Wszystkie” do zakładki pierwszej pozycji. Liczenie z D: częściowe porażki liczą się, przypomnienia na później nie, pilna reklamacja zawsze (K13) |
| „Co dalej”, Szablony, Zasady dla AI | C | — | Szablony: pkt 10 |

## Zmiany zasad (§7 pkt 1–10)

1. Kontekst: link `allegro.pl/oferta/{id}` pod zdjęciem oferty, marka, kod producenta, SKU. „Otwórz zamówienie w panelu” wyłączony, z dopiskiem „Zadziała później, gdy panel dostanie stronę zamówienia.”
2. „Wybierz wariant” pokazuje same nazwy. Wybór uruchamia generowanie (0,9 s), potem tekst i „Zmień wariant”. W oknie uznania przed wyborem rozwiązania jest pusty obszar „przygotujemy po wyborze”. Tekst edytowany ręcznie nie jest nadpisywany: po zmianie wyborów pojawia się „Przygotuj dla nowych wyborów”.
3. Forma: z treści (końcówki „-łam/-łabym”, „-łem/-łbym”), potem z imienia w zamówieniu z ostrzeżeniem, potem „Państwo”. ola_biega: „Pani” z treści, ostrzeżenie. mama_jasia: „Pan” z imienia w zamówieniu (konto „Paweł”), z ostrzeżeniem.
4. Okno uznania: nic nie zaznaczone w „Rozwiązaniu”, „Nie prosimy (domyślnie)”. „Prosimy” zaznacza darmowy zwrot, a gdy jest niedostępny, „Nasza etykieta” z przyciskiem „Dołącz etykietę” i plikiem pod tą opcją. Przycisk „Wyślij prośbę o odesłanie”, po wysłaniu przypomnienie 2 dni robocze przed terminem. Gdy wypada dziś lub wcześniej, czerwone ostrzeżenie w oknie, wysyłka działa.
5. Reklamacja bez decyzji: „Rozwiązane” wyłączone w „Co dalej” z powodem „Dostępne po decyzji: uznaj reklamację tutaj albo odrzuć ją w Allegro.”, w nagłówku go nie ma. Zawsze w „W toku”.
6. Częściowa porażka: zawsze w „W toku”, liczona we wskaźniku.
7. Sortowanie: „Data złożenia, od najnowszych” (domyślnie) i „Najbliższy termin”.
8. Pole `{…}` w tekście blokuje „Wyślij”, powód pod przyciskiem, aktualizuje się przy pisaniu. Usunięta wartość: ostrzeżenie w „Do sprawdzenia”.
9. Zwykła odpowiedź w reklamacji ma propozycję AI „bez szablonu” (teksty dopisane w `obsluga-d.js`, bo `f10.js` ich nie ma).
10. Szablony: kolumna „Od ostatniej zmiany wariantu” („X z Y bez zmian” albo „jeszcze nic nie wysłano”) z datą zmiany. Zapis zeruje licznik. Pola dozwolone = część wspólna zakładek, błąd odróżnia pole nieznane od pola spoza którejś zakładki.

## Decyzje użytkownika z 2026-12-14 (druga runda)

1. Przypomnienie na później: sprawa zostaje w „W toku”, na dole listy, wyszarzona, z datą przypomnienia. Nie liczy się w liczniku zakładki ani we wskaźniku. W dniu przypomnienia wraca na górę kolejki. Wyjątek (spec K13): reklamacja bez decyzji z terminem za 3 dni lub mniej zostaje czerwona, na górze „W toku”, we wskaźniku i w liczniku pilnych, nawet z przypomnieniem na później. Pokazują to dwie sprawy dopisane w `obsluga-d.js`: lena_m (Wiadomości, cz 17.12) i kuba_w (Reklamacje, po prośbie o odesłanie, śr 23.12).
2. Szablon D w oknie uznania: przycisk „Jak zwrot w 30 dni”, tylko gdy reklamację zgłoszono najwyżej 30 dni po doręczeniu. Zaznacza „Zwrot wpłaty”, „Prosimy o odesłanie” i darmowy zwrot (gdy niedostępny, „Nasza etykieta”), tekst z szablonu D. Domyślnie nic nie jest zaznaczone. Zmiana na inne rozwiązanie albo „Nie prosimy” wraca do szablonu C. Stan „okno: jak zwrot w 30 dni” (ewa_t). dominika_88 (zgłoszenie 19 dni po doręczeniu) też go ma.
3. Przypomnienie po terminie decyzji jest dozwolone. W kalendarzu pojawia się czerwone ostrzeżenie, że po terminie Allegro uzna reklamację automatycznie. Stan „przypomnienie po terminie decyzji”.
4. Weekendy w kalendarzu można wybrać i wyglądają jak pozostałe dni.

## Co ujednoliciłem

- Jeden nagłówek, filtry i liczniki we wszystkich zakładkach. Liczniki zakładek pokazują „W toku”.
- Jeden wzór przycisku zablokowanego: przycisk wyłączony z powodem pod spodem (`.powod`). Dotyczy „Wyślij”, „Rozwiązane” i okna uznania.
- Kalendarz jest ten sam w popoverze „Przypomnij” i w „Co dalej”: tydzień od poniedziałku, bez dni przeszłych.
- W oknie sprawy stan reklamacji pokazuje tylko pasek z A. „Zwróć wpłatę” ma ten sam tekst w kroku paska i w „Co dalej”.
- Fokus po otwarciu okna uznania idzie na tytuł, bo pierścień na pierwszej opcji wyglądał jak domyślny wybór.

## Sprzeczności i luki (do decyzji)

1. mama_jasia: brief błędnie podawał „Państwo”. Poprawione na „Pan” z imienia z ostrzeżeniem, zgodnie z regułą użytkownika.
2. Stan „rozwiązana bez decyzji z ostrzeżeniem” (brief §4) przeczy pkt 5. Spec §3.2 i K13 nadal opisują „Rozwiązane” dla takiej reklamacji. W D ten stan pokazuje najbliższy dozwolony przypadek: brak decyzji, przypomnienie ustawione po terminie, czerwony pasek. Nazwa stanu zostaje dla zgodności z A–C.
3. Spec §4 mówi o „Wszystkie z 30 dni”, a filtry obejmują 90 dni. W D jest „Wszystkie z 90 dni” i stan „wszystkie (90 dni)”, więc ta nazwa różni się od A–C.
4. „Zakończone” dla wiadomości i dyskusji nie jest zdefiniowane. Przyjąłem: rozwiązane, nie wymaga odpowiedzi, zakończone w Allegro.
5. Rozstrzygnięte: 30 dni liczone od doręczenia do zgłoszenia, a pilna reklamacja z przypomnieniem zostaje we wskaźniku (K13).
6. W `f10.js` r5 ma stan „rozwiązane” bez decyzji, co pkt 5 wyklucza. W D jest „do odpowiedzi”.
7. Każda prośba o odesłanie w r2 daje przypomnienie dziś (termin za 2 dni), więc trzy stany okna i wątku używają r2. Zwykłe przypomnienie w przyszłości po prośbie pokazuje kuba_w.
8. Otwarte: czy „Rozwiązane” po decyzji ma być też w nagłówku (teraz jest w obu miejscach).

## Nowe komponenty względem kitu

Calendar (shadcn, brak w `src/components/ui`), RadioGroup (jest w aplikacji, nie w kicie), pasek przebiegu reklamacji, panel „Do sprawdzenia”, wskaźnik, szkielet ładowania (statyczny), powód pod wyłączonym przyciskiem.

## Poprawka 2026-12-15: wspólny pasek AI z F0

Decyzja użytkownika. „Popraw promptem” i „Wygeneruj ponownie” pod polem oraz własne teksty generowania, błędu i limitu zastąpił pasek F0 (spec F0 §4) nad polem odpowiedzi, z przełącznikiem wersji. Ten sam pasek jest w oknie uznania. Błąd nie podaje przyczyny. Tekst zmieniony ręcznie czeka na „Wstaw propozycję”. Nowy stan: „druga wersja po poprawce”. Warianty A–C i `f10.js` bez zmian.
