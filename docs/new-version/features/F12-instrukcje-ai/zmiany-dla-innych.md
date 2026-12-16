# F12. Zmiany w dokumentach innych funkcji

Dla orkiestratora, do wprowadzenia przy scaleniu F12. Potem ten plik można usunąć. Podstawa: [spec.md](spec.md). Kodu to nie zmienia.

Wszystko trzeba wprowadzić przed startem 3C–3F. Punkt o F5 po scaleniu `docs/F5-projekt`.

## `docs/new-version/AGENTS.md` §2

Zamiast „Prompty są w kodzie, wersjonowane, z testami na stałych danych wejściowych.”:

> - Prompty są w kodzie, wersjonowane, z testami na stałych danych wejściowych. Zasady stylu (`…_RULES`) są oddzielone od reguł stałych (`…_FIXED`). Zmiana zasad na zlecenie użytkownika: [F12](features/F12-instrukcje-ai/spec.md) §4.

Na końcu punktu o wspólnym serwisie AI:

> Jedyny wyjątek to skrypt próby `scripts/ai-try.ts`: lokalnie, tylko na kluczu dev (F12 §5).

## `plan.md`

§5, nowa funkcja po F11:

> ### F12. Zmiana zasad dla AI
>
> - **Story:** zlecam agentowi zmianę stylu tytułów, opisów albo innych tekstów AI, oglądam wyniki przed i po na 3 butach i decyduję o wdrożeniu.
> - **Implementacja:** zasady zostają w kodzie, bez ekranu w panelu. Osobny blok zasad w promptach F2–F5 i F10, jeden skrypt próby budowany w F3. Szczegóły: [F12](features/F12-instrukcje-ai/spec.md).

§9, dwa wiersze:

> | 2026-12-16 | F12: zasady dla AI zmienia agent w kodzie na zlecenie użytkownika, bez ekranu w panelu. Zasady i reguły stałe w osobnych blokach promptu | zmienia je tylko użytkownik | użytkownik |
> | 2026-12-16 | F0 D8 zmienione: skrypt próby na prawdziwym modelu, kluczem dev. Testy w `npm run check` nadal darmowe | porównanie przed i po przy zmianie zasad | użytkownik |

## `wdrozenie.md`

- §3 „Produkcja”, po pierwszym zdaniu: „Wyjątek: zmiana samych zasad AI działającej już funkcji według F12 §4, po „wdróż” użytkownika w tym wątku. Orkiestrator scala potem taką gałąź do `main`.”
- §5 etap 3, nowy punkt w „Jak to złożyć”: „Prompty F2–F5 mają układ z F12 §3. Skrypt `scripts/ai-try.ts` buduje 3D (F3) w fali 0, a 3E (F4) go używa.”
- §7, 2F: zrobione, `implementation.md` nie będzie.

## F0, `spec.md`

§7.2, na końcu punktu „Prompty w kodzie”: „Zasady stylu osobno od reguł stałych: F12 §3.”

§10, nowy wiersz:

> | 2026-12-16 | D21. Skrypt próby promptu na prawdziwym modelu (`scripts/ai-try.ts`, F12 §5), poza `npm run check`, tylko klucz dev. Zmienia D8 | użytkownik |

Kontrakt i kod F0 bez zmian.

## F2, `implementation.md`

- Zasady dla implementera i lista R1: „Prompt ma `PARAMETERS_RULES` i `PARAMETERS_FIXED` według F12 §3. Materiały jako pytanie, wartości z list i `VALUE` tylko dla cech widocznych są w `_FIXED`.”
- Przykłady dla próby w `tests/fixtures/ai/examples/F2.parameters.json` dopiero, gdy `ai-try` jest na gałęzi bazowej. F2 na skrypt nie czeka.

## F3, `implementation.md`

- §5 fala 0, krok 1 „Próba polecenia”: koordynator buduje najpierw `scripts/ai-try.ts` i wpis `ai-try` w `package.json` (F12 §5) i robi próbę nim. Trzy wymyślone buty zapisuje w `tests/fixtures/ai/examples/F3.titles.json`.
- §5, własność plików: `scripts/ai-try.ts`, wpis w `package.json` i `examples/F3.*` należą do F3.
- §5, zasady dla P1 i §7 lista R1: „Prompt ma `TITLES_RULES` i `TITLES_FIXED` według F12 §3.”
- §7 „Porównanie modeli”: przez `ai-try` z `--model` i `--photos`.
- Podział treści ze spec F3 §7: w `TITLES_RULES` wzór tytułu, inne nazwy buta i 10 przykładów. W `TITLES_FIXED` długość, zakazy z §5, cechy tylko z danych, marka, kolor i reguły tytułu wzorcowego.

## F4, `implementation.md`

- §5 fala 0, krok 1: próba przez `ai-try`, przykłady w `tests/fixtures/ai/examples/F4.*.json`.
- Zasady dla S1 i §7 lista R1: „Prompty mają układ z F12 §3. Ton, zwroty do unikania i przykłady wspólne dla tekstów są w jednym `DESCRIPTION_RULES`, a budowa i długość danego polecenia w jego własnych zasadach.”
- Przykładów opisów 4, nie 6, bo `_RULES` ma do ok. 6000 znaków. Mieści się to w spec F4 §7 („4–6”).

## F5 (spec zaakceptowana na `docs/F5-projekt`, `fb58e607`)

Zmian w zachowaniu nie ma. F5 trzyma już zasady w `system`, a dane w `build`.

- Spec §7, zamiast „Zasady są w stałym `system`, dane osobno w `build`, żeby F12 mogło przejąć same zasady.”: „Stały `system` ma układ z F12 §3: w `_FIXED` wierność buta, prawidłowa para, białe tło miniaturki, format i zakaz scen sugerujących niepotwierdzone cechy, w `_RULES` poza, ubranie, światło i nastrój. Dane są osobno w `build`.”
- `implementation.md` §1, warunek 5: kontrakt F12 jest ustalony i nie zmienia silnika F0.
- Próba przed i po nie dotyczy obrazów, tylko `F5.scenes`.

## F10, `spec.md` §7 i `implementation.md`

- Spec §7, punkt „Prompty w plikach zadań”: „Ton i sposób pisania w `…_RULES`, reguły stałe w `…_FIXED` (F12 §3). Informacje o firmie zostają w panelu, w „Zasadach dla AI” (§3.7).”
- Jeśli będzie próba przez `ai-try`, to tylko na wymyślonych rozmowach. Zadania F10 wymagają ZDR, więc bez kupionych kredytów mogą dostać odmowę.

## Dokumentacja kodu, razem z kodem F3

- `docs/architecture.md`, „Jak funkcja podłącza swoje pole”, krok 2: dopisać podział na `_RULES` i `_FIXED` oraz `ai-try`.
- `docs/testing.md`: jedno zdanie, że `ai-try` nie jest testem i nie należy do `npm run check`.
