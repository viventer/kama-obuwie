# Zasady dla agentów: nowa wersja

Czytaj przed każdą pracą nad nową wersją. Kolejność wdrożenia, wątki i aktualny stan: [wdrozenie.md](wdrozenie.md). Plan i katalog funkcji: [plan.md](plan.md). Makiety: [mockups.md](mockups.md). Architektura kodu: [docs/architecture.md](../architecture.md). Testy: [docs/testing.md](../testing.md).

## 1. Decyzje należą do użytkownika

Agent nie podejmuje istotnych decyzji sam. Istotna decyzja to każda, która:

- zmienia przepływ użytkownika, zakres funkcji albo odchodzi od `spec.md` lub zaakceptowanej makiety,
- zmienia kształt dokumentów w Firestore, kluczy w Redis albo plików w Storage,
- dodaje zależność, usługę zewnętrzną albo koszt (API, model AI, infrastruktura),
- dotyczy publikacji na Allegro, pieniędzy, uprawnień albo bezpieczeństwa,
- usuwa albo zmienia istniejące zachowanie aplikacji.

W takim przypadku agent przerywa pracę i pyta: opisuje problem, podaje 2–3 opcje z kosztami i ryzykami oraz rekomendację. Drobne decyzje (nazwy, podział plików, szczegóły stylu zgodne z makietą) agent podejmuje sam i wymienia je w podsumowaniu.

Plany mogą się mocno zmieniać, zwłaszcza w trakcie projektowania UX. Agent proponuje zmianę planu lub spec jako konkretną różnicę. Wprowadza ją dopiero po akceptacji i zapisuje w `plan.md` §9.

## 2. AI w aplikacji

- Każdy wynik AI to propozycja. Zapis i publikacja wyłącznie po akceptacji człowieka. Żadna ścieżka w kodzie nie zapisuje ani nie publikuje wyniku AI bez tej akceptacji.
- Tylko akcje przy polach: generuj, popraw promptem, generuj ponownie, akceptuj. Bez czatu.
- Każde wywołanie przechodzi przez wspólny serwis AI z F0: limity per użytkownik, globalny budżet, dziennik użycia. Bezpośrednie wywołania modelu poza tym serwisem są zabronione. Jedyny wyjątek to skrypt próby `scripts/ai-try.ts`: lokalnie, tylko na kluczu dev (F12 §7.4).
- Parametry Allegro: AI wybiera tylko z list Allegro. Wymusza to schemat Zod zbudowany z enumów, a nie prompt.
- Reguły stałe promptów (`…_FIXED`) są w kodzie, wersjonowane, z testami na stałych danych wejściowych. Zasady stylu są oddzielone od reguł stałych. Po wdrożeniu [F12](features/F12-instrukcje-ai/spec.md) zasady stylu zmienia się w panelu („Ustawienia › Zasady AI”), a w kodzie zostają tylko ich wartości początkowe (`…_DEFAULT_RULES`). Do tego czasu zmienia je agent w `…_RULES` z podbiciem wersji.

## 3. Faza projektu (makiety i spec)

- Nie zmieniasz kodu aplikacji. Pracujesz tylko w `docs/new-version/`.
- Najpierw plan makiety (cel, ekrany, stany, teksty), akceptacja użytkownika, dopiero potem HTML. Szczegóły w [mockups.md](mockups.md).
- Każda funkcja ma `features/<ID>-<nazwa>/spec.md` (kopia [features/_template/spec.md](features/_template/spec.md)) i `mockup/`.
- Po każdej zmianie makiety podajesz link do podglądu.

### Spec gotowa do implementacji (Definition of Ready)

- user stories i przepływ zgodne z wybranym wariantem makiety,
- stany: pusty, ładowanie, błąd, brak uprawnień lub limitu, częściowa porażka,
- dane: co gdzie jest zapisywane (Firestore, Redis, Storage) i kontrakty Zod,
- wywołania zewnętrzne (endpointy Allegro, model AI) i ich koszty,
- kryteria akceptacji w formie, którą da się zamienić na testy,
- brak otwartych pytań, a każda decyzja potwierdzona przez użytkownika.

## 4. Faza implementacji

- Start dopiero po zakończeniu refaktoru i przy spec spełniającej DoR.
- Worktree i branch `feature/<ID>-<nazwa>` per funkcja. Merge lokalny do `main` po akceptacji użytkownika. Bez push bez zgody.
- Architektura: `docs/architecture.md`. Server Actions, Zod, zero `any`, komponenty serwerowe domyślnie, shadcn tam, gdzie się da.
- Implementujesz to, co jest w spec i wybranym wariancie makiety. Rozbieżność to pytanie (§1), nie decyzja.

### Role

- **implementer** pisze kod i testy,
- **reviewer** (osobny agent) przegląda diff względem spec, makiety i tych zasad,
- **verifier** uruchamia testy i aplikację, a kryteria akceptacji sprawdza w przeglądarce.

### Definition of Done

- każde kryterium akceptacji ma test (unit, int albo e2e), wszystkie testy zielone,
- `tsc`, lint i build bez błędów, cała siatka testów zielona (brak regresji),
- akcje grupowe działają według §6,
- integracje Allegro testowane tylko na sandboxie, nigdy na koncie produkcyjnym,
- review bez otwartych uwag, a verifier potwierdził działanie w aplikacji,
- podsumowanie dla użytkownika: co zrobione, drobne decyzje, odstępstwa, ryzyka.

## 5. Kiedy przerwać i zapytać

- istotna decyzja (§1),
- sprzeczność między spec a makietą,
- test, którego nie da się przejść bez zmiany zakresu,
- brak dostępu albo klucza,
- koszt wyższy niż zakłada spec.

## 6. Akcje grupowe w tle

Dotyczy każdej akcji użytkownika na wielu elementach, która wywołuje usługę zewnętrzną albo trwa dłużej niż kilka sekund, np. włączanie wyróżnień, publikacja ofert, zmiana cen. Obowiązuje w makiecie, spec i kodzie.

**Dla użytkownika:**
- Akcja działa na serwerze. Można wyjść ze strony, zamknąć kartę i robić coś innego. Nie ma komunikatu „Nie zamykaj tej strony” ani okna blokującego pracę.
- Strona, z której akcja wyszła, pokazuje postęp, a po powrocie postęp albo wynik. Elementy w trakcie są oznaczone i nie da się ich wysłać drugi raz.
- Generowanie tekstów i zdjęć przez AI to nie akcja w tle: jego stan zostaje przy polu.
- Wynik jest dla każdego elementu osobno. Błąd jednego nie zatrzymuje pozostałych.
- Akcje ze wszystkich funkcji są we wspólnej zakładce „Akcje w tle”: nieudane, trwające i zakończone z ostatnich 7 dni, z powodem, autorem i „Ponów” albo linkiem do poprawy. Na każdej stronie panelu widać stały wskaźnik z liczbą nieudanych i trwających. Strona funkcji i zakładka pokazują tę samą akcję.

**Powtarzanie:**
- Błąd przejściowy system powtarza sam dwa razy: po 1 min i po 5 min. Dopiero potem pokazuje element jako nieudany.
- **Brak odpowiedzi to nie porażka.** Przed powtórzeniem system sprawdza w usłudze, czy operacja się jednak nie wykonała. Gdy nie da się tego sprawdzić, a powtórka grozi drugą opłatą, zwrotem pieniędzy albo duplikatem, nie powtarza i oznacza „Wymaga sprawdzenia”.
- Błędu danych (np. odrzucona cena) system nie powtarza, bo wynik będzie ten sam. Od razu pokazuje powód i miejsce poprawy.

**W kodzie:** jeden wspólny mechanizm na QStash i Redis, [F9](features/F9-akcje-w-tle/spec.md): silnik w `src/server/background-actions` (kolejka, powtarzanie, stan elementów), zakładka „Akcje w tle” i rejestr operacji w `src/modules/background-actions`. Powstaje przed F1 i F7. Funkcja dostarcza tylko operację na jednym elemencie, sprawdzenie, czy już się wykonała, i teksty. Własna kolejka, pętla w przeglądarce albo osobny widok błędów w funkcji są zabronione.

Odstępstwo wymaga zgody użytkownika i wpisu w spec. Wzór zachowania: ekrany „Włączanie” i „Wynik” w makiecie F7, wariant D. Zakładkę „Akcje w tle” opisuje F9, ekran w makiecie F7 to nieaktualny szkic.
