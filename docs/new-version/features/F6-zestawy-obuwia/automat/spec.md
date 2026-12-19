# F6. Nocne tworzenie zestawów obuwia

Status 2026-12-19 — specyfikacja, makieta i [plan implementacji](implementation.md) zaakceptowane. Kodu jeszcze nie ma. Obowiązuje dotychczasowa [specyfikacja F6](../spec.md), w tym publikacja po akceptacji. Ten dokument opisuje proponowaną zmianę.

## Cel i przebieg

Ograniczyć ręczną pracę przy nowych dostawach. Po włączeniu automatu jeden podpisany harmonogram QStash dla AL1 rozpoczyna codzienne sprawdzenie. Przy wyłączonym harmonogramie nocne wywołanie nic nie zmienia. Przed pierwszym zapisem na Allegro policzyć kandydatów według przyczyn pominięcia, osobno pokazać liczbę zestawów Allegro do usunięcia i liczbę starszych modeli pominiętych. Bez tych liczb nie znamy skuteczności automatu ani skali pierwszego przebiegu.

1. Pobrać aktualny stan, użyć reguł F6 i sezonu według daty w Warszawie. Nie publikować z niepełnego odczytu. Oddzielić wynik sprawdzenia od zastępowania listy w panelu.
2. Wybrać modele zgodnie z ustalonym zakresem. Zachować ręczną obsługę „Wymagają uwagi”, w tym częściowo pokrytych rozmiarów. Nie zmieniać zestawów sprzedawcy.
3. Tuż przed zapisem ponownie zweryfikować oferty i wyświetlane zestawy. Zmiana sytuacji nie może rozszerzyć uprawnień automatu. Wspólna blokada z ręczną publikacją i weryfikacja wyniku po utracie odpowiedzi są konieczne również przy ponownym dostarczeniu zadania.
4. Pokazać liczbę utworzonych zestawów, pominięte modele według powodu i błędy z przejściem do poprawy. Rozróżnić brak pracy od nieudanego odczytu.

## Fakty i ograniczenia

- Kod F6 w src/modules/bundles — server/check.ts zastępuje wynik sprawdzenia, server/service.ts chroni poprawki, server/start-publish.ts sprawdza panel.access, wersje i dzieli publikację na części. Propozycje w Redis wygasają po 24 h. Osobny odczyt nocny nie przedłuża ich ważności. Reguła z rules/classify.ts dotyczy miejsca wyświetlania zestawu.
- [Próby Allegro z 15 grudnia](../api-notes.md) — równoczesne utworzenia mogą dać duplikat. Usuwanie zestawów tworzonych przez Allegro pozostaje niepotwierdzone. [Procedura weryfikacji](../implementation.md#8-uruchomienie-robi-użytkownik-osobna-decyzja) wymaga osobnej zgody na produkcję.
- [Rabaty F11](../../F11-rabaty-ilosciowe/spec.md) — wzorzec harmonogramu i zgłaszania awarii. Plan rabatów przewiduje 03:00. Nie sprawdzano konfiguracji konta.
- Koszt pełnego sprawdzenia obejmuje stronicowanie ofert i zestawów oraz odczyt szczegółów każdego zestawu, także gdy nic nie powstanie. Dodatkowo odczyty przed publikacją, zapisy i wiadomości kolejki. Aktualne limity, taryfa i wolumen do weryfikacji przed wdrożeniem.

## Decyzje i następny krok

[Makieta A](../mockup/automat-a.html) zaakceptowana. Następny krok — wdrożenie według [planu implementacji](implementation.md), prompt startowy w §13.

## Decyzje użytkownika z 2026-12-18

| Obszar | Ustalenie |
|---|---|
| Zastępowanie | Przy tworzeniu własnego zestawu automat może usuwać kolidujące zestawy utworzone przez Allegro, także wyświetlane w innych modelach. Nie oznacza to osobnego czyszczenia konta ani zgody na operacje produkcyjne w tym wątku. |
| Wiek | Automat obsługuje tylko modele z ostatnich 30 dni. Zastępuje propozycję objęcia także starszych modeli. |
| Poprawki | Pominąć modele z ręcznie poprawioną propozycją. Pozostałe obsłużyć normalnie. |
| Czas ochrony | Do wygaśnięcia listy (24 h od sprawdzenia) lub jej zastąpienia w panelu. Edycja nie przesuwa terminu. |
| Częściowe pokrycie | Jeśli część rozmiarów ma już nasz zestaw, cały model pozostaje do ręcznej decyzji. |
| Niepowodzenie po usunięciu | Zgłosić błąd. Kolejnej nocy sprawdzić model od nowa, nadal stosując limit 30 dni i pozostałe wykluczenia. Bez trwałej blokady. |
| Uruchamianie | Co noc o 04:00 czasu polskiego oraz przyciskiem „Uruchom teraz”. |
| Sezon | Z kalendarza, również przy uruchomieniu automatu przyciskiem. |
| Wyniki | Ostatni wynik i wszystkie nierozwiązane błędy modeli na ekranie zestawów. |
| Dane | Ustawienia i ostatnie podsumowanie razem w Firestore dla AL1. Błędy modeli w „Akcjach w tle” (F9). |
| Dostęp | Włączać i wyłączać automat może każdy z dostępem do panelu, jak przy rabatach. |
| Akceptacja specyfikacji | 2026-12-18 użytkownik zaakceptował specyfikację jako podstawę makiety. |
| Wygląd automatu | 2026-12-19: elementy wspólne z zakładką „Rabaty ilościowe” (pasek ustawień, komunikaty, wynik, okna) wyglądają tak samo. |
| Makieta | 2026-12-18 użytkownik zaakceptował plan makiety i wybrał jeden wariant z rozwijaną listą błędów. |
| Akceptacja makiety | 2026-12-19 użytkownik zaakceptował makietę A po dopasowaniu do „Rabatów ilościowych”. |
| Niepewny wynik | 2026-12-19: automat nie blokuje modelu. Następnej nocy sprawdza, czy zestaw jest, i zamyka problem albo tworzy zestaw. Zastępuje wcześniejszą blokadę „Wymaga sprawdzenia”. |
| Plan implementacji | 2026-12-19 użytkownik zaakceptował plan z podziałem B. Nie obejmuje to wdrożenia na produkcję. |

## Przypadki brzegowe i proponowane szczegóły

- Jak w zakładce „Nowe” (rules/models.ts i rules/pick.ts), wiek modelu głównego liczymy od najwcześniejszej znanej daty utworzenia oferty, z uwzględnieniem wcześniejszych ofert produktu. Dzień sprzed 30 dni w Warszawie wchodzi do zakresu. 18 grudnia granicą jest 18 listopada. Brak daty wyklucza model. Dodanie koloru nie odmładza znanego modelu. Produkty dobierane do zestawu nadal mogą być starsze.
- Usunięcie wspólnego zestawu Allegro może pozbawić go także starszy lub poprawiony model. Nie tworzyć dla niego zastępstwa poza ustalonym zakresem. Sprawdzić ponownie stan przed publikacją ręcznej propozycji. W obrębie przebiegu nie usuwać tego samego zestawu dwa razy.
- Odmowa usunięcia blokuje tworzenie dla zależnej części. Po utracie odpowiedzi najpierw odczytać stan. Po usunięciu bez skutecznego zastąpienia pokazać osobny powód. Nie zakładać, że jutro model nadal spełni warunek wieku.
- Przed startem publikacji sprawdzić, czy od początku przebiegu nie pojawiła się poprawka. Nie dopuścić do równoczesnej publikacji z panelu i automatu.

## Wynik w panelu

- Ostatnia próba (czas, nocna lub ręczna, wynik) i liczby utworzonych zestawów, usuniętych zestawów Allegro oraz modeli z błędem. Osobno „Brak nowych modeli”, „Wszystkie pominięte” z powodami i „Nie udało się sprawdzić”. Nie podawać zera jako wyniku niepełnego sprawdzenia. Rozróżnić modele i zestawy, bo model może mieć kilka części.
- Niezależnie od daty ostatniego przebiegu pokazać otwarte błędy publikacji według modelu, z nazwą, przyczyną, stanem po usunięciu i informacją o możliwości kolejnej próby. Np. po upływie 30 dni zostaje obsługa ręczna. Po wygaśnięciu propozycji umożliwić ponowne sprawdzenie zamiast prowadzić do nieistniejącego wiersza.
- F9 §3.6 i src/server/background-actions/store.ts — sukces zadania systemowego usuwa jego pojedynczy wpis. Używać go do awarii całego sprawdzenia. Dla błędów publikacji wykorzystać elementy akcji F9. Kolejny sukces innego modelu nie zamyka błędu. Nie mnożyć otwartych zgłoszeń tej samej części. Po potwierdzonym sukcesie tej części lub ręcznym załatwieniu zdjąć zgłoszenie. Oddzielić zwykłe pominięcia od błędów.
- Numer części może po zmianie kolorów dotyczyć innych ofert. Potwierdzać rozwiązanie po modelu i pokryciu konkretnych ofert wejściowych. Sam numer części nie wystarcza. Przy braku dowodu zachować zgłoszenie.

## Proponowany przebieg w panelu

- Oferty → Zestawy. Nad ręcznym przygotowaniem propozycji pasek „Automat”, stan przełącznika, „Co noc o 4:00”, bieżący sezon, „Uruchom teraz”, postęp lub ostatni wynik. Bez osobnej strony historii. Przy braku ustawień automat wyłączony, wynik „Jeszcze nie uruchamiano”. Błąd odczytu ustawień blokuje uruchamianie, daje „Spróbuj ponownie” i nie udaje wyłączenia.
- Włączenie po potwierdzeniu zakresu i skutków usuwania. Pierwszy start o najbliższej 04:00. Wyłączenie zatrzymuje przyszłe noce, nie cofa publikacji. Trwający przebieg kończy pracę, a przełącznik jest w tym czasie zablokowany jak w rabatach (decyzja agenta, do weta). Ręczne „Przygotuj propozycje”, wybór sezonu i zatwierdzanie wskazanych pozycji pozostają dostępne na dotychczasowych zasadach poza konfliktem publikacji.
- „Uruchom teraz” działa także przy wyłączonym harmonogramie. Najpierw sprawdzenie w tle bez zmian na Allegro. Po powrocie do panelu można potwierdzić liczbę zestawów do utworzenia i usunięcia, zobaczyć wpływ na inne modele albo anulować. Bez kandydatów tylko wynik. Potwierdzenie dotyczy konkretnego sprawdzenia. Po zmianie zakresu nie dodawać publikacji ani usunięć bez nowego potwierdzenia. Nieaktualny podgląd po innym przebiegu lub zmianie dnia wymaga ponownego sprawdzenia. Oczekiwanie na decyzję nie blokuje nocy. Anulowanie nie nadpisuje ostatniego wyniku.
- Podczas pracy widoczny etap i postęp publikacji po częściach. Można zamknąć kartę. Powtórne kliknięcie, dwie osoby i ponowne dostarczenie tej samej wiadomości nie uruchamiają drugiego przebiegu. Przy kolizji z trwającą pracą ręczną nocna akcja ponawia próbę zgodnie z F9, potem zgłasza konflikt. Nie nadpisuje ręcznych propozycji. Po sukcesie oznaczyć opublikowane pozycje również na otwartej liście, bez kasowania cudzych poprawek.
- Na stronie pokazać te same nierozwiązane elementy F9 co w „Akcjach w tle”, pogrupowane po modelu, bez osobnej kolejki, historii ani odrębnego stanu załatwienia. Po wygaśnięciu listy odnośnik do sprawdzenia nie może sam skasować nowszych poprawek. Po przekroczeniu wieku lub częściowym sukcesie wyjaśnić potrzebę ręcznej obsługi.

## Dane, granice i bezpieczeństwo

- Proponowany dokument Firestore `bundleAutomation/AL1`, tylko serwer. `enabled` (boolean), `updatedAt`, `updatedBy` dla ustawienia, opcjonalne `lastRun` (dokładny kształt w [planie §5](implementation.md)) z liczbami oraz nazwami i powodami pominiętych modeli do okna „Modele pominięte”. Nieznane liczby pozostają puste. Bez list ofert i błędów publikacji w dokumencie. Zapis wyniku nie może cofnąć zmiany przełącznika ani zastąpić nowszego wyniku starszym.
- W Redis osobny tymczasowy wynik sprawdzenia automatu pod id przebiegu. Stan publikacji i błędy w F9. Przy wysłaniu zachować w elemencie F9 dane potrzebne do weryfikacji po wygaśnięciu listy (model, oferty wejściowe i wysłane, czas, usunięcia). Otwarty błąd nie wygasa z listą propozycji. Obecne resolveReplacedAction zamyka całą akcję. Nie używać do zamknięcia pojedynczego modelu, gdy pozostałe są nadal nieudane.
- Dostęp z panelu przez panel.access, walidacja Zod, autor ręcznej akcji z sesji. Noc tylko po sprawdzeniu podpisu QStash, autor systemowy, stałe konto AL1. Jeden harmonogram `CRON_TZ=Europe/Warsaw 0 4 * * *`. Brak podpisu lub uprawnień wyklucza zmianę. Bez nowych usług i zależności.
- Jak w [F6 §6](../spec.md) pobrać oferty i zestawy ze szczegółami, sprawdzić produkty i dostępność, usuwać wyłącznie kolidujące ALLEGRO, tworzyć i weryfikować zestaw, w razie potrzeby ponownie zapisać go metodą PUT. Zachować dobór F6, minimum 3 kategorie, cel 5. Bez rabatów, przebudowy istniejących zestawów sprzedawcy i usuwania zestawów na zapas.
- Zgodnie z [F9](../../F9-akcje-w-tle/spec.md) błędy przejściowe ponowić po 1 i 5 min, błędy danych od razu zgłosić. Przy nieznanym wyniku zapisu najpierw sprawdzić stan. Jeśli nie da się rozstrzygnąć, zgłosić problem bez blokowania modelu. Następna noc sprawdza stan i zamyka problem albo tworzy zestaw, nadal w limicie 30 dni. Wygaśnięcie propozycji nie dowodzi braku publikacji.

## Kryteria odbioru

1. Bez dokumentu ustawień noc niczego nie publikuje. Użytkownik bez dostępu i żądanie bez podpisu nie uruchamiają zadania. Włączenie nie publikuje natychmiast.
2. Przycisk z wyłączonym harmonogramem pokazuje zakres. Anulowanie nie zapisuje na Allegro. Zmiana sezonu ręcznego nie wpływa na automat. Dzień graniczny, brak daty, starszy model i zmiana sezonu działają według F6.
3. Poprawka podczas sprawdzania wyklucza model. Inne modele przechodzą. Wygaśnięcie listy kończy ochronę. Częściowe pokrycie rozmiarów i za mało kategorii wykluczają publikację.
4. Wspólny zestaw ALLEGRO usunięty raz, USER nigdy. Odmowa usunięcia, awaria po usunięciu i niepewny wynik utworzenia mają różne komunikaty. Niepełny odczyt wyklucza publikację.
5. Przy równoczesnym kliknięciu, ponowieniu dostawy, zamknięciu karty i powrocie postęp oraz liczby dotyczą jednego przebiegu. Brak podwójnego utworzenia. Po starcie nocnym nie ma zależności od otwartej przeglądarki.
6. Z dwóch nieudanych modeli jeden naprawiony następnej nocy znika z otwartych błędów. Drugi po przekroczeniu 30 dni pozostaje widoczny mimo sukcesu przebiegu. Zmiana podziału na części nie zamyka błędu innego rozmiaru.
7. Brak pracy, same pominięcia, częściowy sukces, awaria odczytu i niedostępność wyników F9 są rozróżnialne. W razie braku danych nie pokazywać komunikatu „Brak błędów”.

## Przed uruchomieniem

Sprawdzić limity i koszt na aktualnym planie QStash, uprawnienia API i czas pełnego odczytu. Przetestować na izolowanej bazie po zgodzie. Uruchomienie produkcyjne osobno, według procedury F6 z jednym modelem przed włączeniem harmonogramu. Wyłączenie nie odtwarza usuniętych zestawów. W tym etapie nie konfigurowano usług.

## Odbiór makiety — 19 grudnia 2026

Pierwszy uproszczony podgląd zastąpiony rozszerzeniem ekranu F6. [Uzasadnienie wariantu A](plan-a.md). Makieta zaakceptowana przez użytkownika 19 grudnia. Tego dnia część automatu przerobiona na wygląd zakładki „Rabaty ilościowe”, sprawdzone wszystkie stany w obu motywach. Test lokalny skryptem ux-plan z tymczasowym adapterem stanów do wspólnego paska projektu. Dodatkowy test przeklikał ręczną zmianę, anulowanie, publikację, powrót i otwarcie starszego modelu na obu szerokościach. Bez zmian w aplikacji.
