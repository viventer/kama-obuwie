# F3: stan prac

Dla koordynatora i wątku, który przejmie pracę. Znika przy scaleniu.

| Część | Gałąź | Stan |
|---|---|---|
| Warunki §1 | – | 1–4 spełnione na `83c18ce2` (pełne `check` uruchomił K2 na tym commicie). 5 niespełniony: 403 na Lunie i Sol |
| Fala 0 | `feature/F3-tytuly-ai` | `ai-try`, polecenie, reguły, kontrakt gotowe. Próba na Lunie i Sol czeka na kredyty |
| Fala 1: P1 | `feature/F3-tytuly-ai-p1` | scalona (`9e8b8096`), zadanie przeniesione do `server/titlesTask.ts` |
| Fala 2: R1 | – | zrobiona, uwagi 1–7 i 9–12 poprawione. 8 do K2. Decyzje użytkownika: niżej |
| Fala 2: V1 | – | aplikacja sprawdzona 2026-12-16 na modelu `mistral-nemo`: K1–K16 spełnione, K17 częściowo (prawdziwej publikacji jeszcze nie ma w F1). Stack zatrzymany, baza `e2e-f3-tytuly-ai` z wersjami `v1-*` została. Czeka: próba polecenia i porównanie na Lunie i Sol (Q1, Q2) |

Koszt AI: ok. 0,001 USD z 1 USD.

## Otwarte pytania do użytkownika

- **Q1**: 5 butów do porównania (zadane 2026-12-16). Rekomendacja: zestaw F2, z osobną zgodą.
- **Q2**: zakup kredytów AI Gateway, ok. 10 USD (zadane 2026-12-16).
- **Q3**: druga poprawka („krócej” po „dopisz wodoodporne”) traci pokrycie cechy i daje płatny „Błąd”. Rekomendacja: liczyć też polecenie poprawianej wersji.
- **Q4**: polecenie „dodaj markę” albo rzadki kolor wbrew regule. Rekomendacja: polecenie człowieka wygrywa.
- **Q5**: słowa spoza tabeli spec §5 („wodoszczelne”, „nieprzemakalne”, „nubuk”, „bestseller”, „super cena”). Rekomendacja: dopisać.
- **Q6**: po „Cofnij” pasek nadal pokazuje „Zaakceptowano”. Rekomendacja: zostawić.

- **Q7**: powiadomienie z „Cofnij” zasłania „Gotowe” na każdym etapie karty (wspólny `Toaster` w `src/app/layout.tsx`). Rekomendacja: powiadomienia na górze, pośrodku, jak w makiecie D. Zmiana należy do K2.

## Przed oddaniem F3 (prośba K2 z 2026-12-16)

1. Dołączyć aktualne `feature/F1-wystawianie` (fala 2, kod `8ec19b49`).
2. Sprawdzić resztę K17: poprawka na naprawdę wystawionym modelu nie ma paska AI.
3. Podać koordynatorowi K2 SHA, wyniki poleceń i listę tego, czego nie sprawdzono.

## Do koordynatora K2

- Q7, gdy użytkownik się zgodzi.
- Do sprawdzenia po W1: poprawka po publikacji nie ma paska AI (K17) na prawdziwie wystawionym modelu.
- Generowanie odnawia blokadę bez `windowId`, bo propsy etapu go nie mają. Gdy blokada wygasła i po generowaniu nic nie zapisano, wyjście z karty jej nie zwalnia i inni czekają do 10 minut.

## Odstępstwa

- Zaprzeczenie w poleceniu („usuń słowo skórzane”) nie daje pokrycia cechy, choć spec §5 mówi tylko o obecności rdzenia.

- Reguły (`usableTitles`) napisał koordynator w fali 0, a nie P1, bo bez nich próba nie pokaże, ile tytułów przechodzi. Testy napisał P1.
- `ai-try` ma dodatkowo `--examples <plik>`: dane prawdziwych butów do porównania nie mogą trafić do publicznego repozytorium.
