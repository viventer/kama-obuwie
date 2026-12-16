# F3: stan prac

Dla koordynatora K2. Znika przy scaleniu.

F3 jest gotowe do scalenia do `feature/F1-wystawianie`. Fala 2 F1 i F2 są dołączone. Decyzje na Q1–Q7 z 2026-12-16: spec §10. Wynik próby modeli: tech-notes.md.

## Do koordynatora K2

- **Powiadomienia na górę, pośrodku** (Q7, zgoda użytkownika 2026-12-16): „Cofnij” zasłania dziś „Gotowe” na każdym etapie. Wspólny `Toaster` w `src/app/layout.tsx`.
- **K17:** otwórz poprawkę na naprawdę wystawionym modelu i sprawdź, że w Tytule nie ma paska AI. F3 nie może tworzyć ofert. Tryb `?fix=` sprawdzony w przeglądarce, odmowa serwera (`requireNotPublished`) w kodzie.
- Generowanie odnawia blokadę bez `windowId`, bo propsy etapu go nie mają. Gdy blokada wygasła i po generowaniu nic nie zapisano, wyjście z karty jej nie zwalnia i inni czekają do 10 minut.
- W `next dev` polecenie z „Co poprawić?” trafia do logu kontenera jako argument akcji. Wyłącza to `logging.serverFunctions: false`.

## Odstępstwa

- Zaprzeczenie w poleceniu („usuń słowo skórzane”) nie daje pokrycia cechy, choć pierwotna spec §5 mówiła tylko o obecności rdzenia.
- Reguły (`usableTitles`) napisał koordynator w fali 0, a nie P1.
- `ai-try` ma dodatkowo `--examples <plik>`: dane prawdziwych butów nie mogą trafić do publicznego repozytorium.
- F3 dopisał do silnika F0 `getProposalInstructions` (`src/server/ai/service.ts`), bo kolejna poprawka potrzebuje wcześniejszych poleceń.
