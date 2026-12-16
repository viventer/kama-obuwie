# F1b: stan prac

Dla koordynatora i wątku, który przejmie pracę. Znika przy scaleniu.

| Część | Gałąź | TEST_SLOT | Stan |
|---|---|---|---|
| Warunki 1–4 | – | 0 | 1, 2 i 4 spełnione 2026-12-16 (projekt dev `kama-obuwie-ap`, płatności włączone). 3: `check` zielone na `b9698c9a` (251 unit, 159 int, build) |
| A1 | `feature/F1b-a1` | 0 | scalona 2026-12-16 (`37eaf50f`), review R1 bez uwag blokujących |
| U1 | `feature/F1b-u1` | 1 | w toku |
| P1 | `feature/F1b-p1` | 2 | w toku (fala 1). Fala 1 K2 dołączona 2026-12-16 (`83c18ce2`), więc ekran może iść zaraz po niej |
| R1, V1 | – | – | czekają |

Wdrożone w projekcie dev: nic.

## Ustalenia

- K2 (wątek `mcp:launch:5b50a728ed68e2a5979ba9e10ef0b0bcae92b5d07dcb32a5b5fa11e6711632c1`) scala do `feature/F1-wystawianie`. Pliki F1b w `drafts`: `server/cutout.ts`, `components/stages/photos/PhotoProcessing.tsx`.
- Zdjęcia z polem `ai` nigdy nie idą do obróbki.
- Region: sklep dev jest w `europe-west4`, zasobnik dev w `europe-central2`. Usługa dev staje w `europe-west4`, jak sklep (cennik ze spec §8). Przesył między regionami: ok. 5 MB na zdjęcie, grosze.
- `isPhotoInUse` nie decyduje w pierwszej próbie obróbki: świeżo wgrane zdjęcie nie jest jeszcze w żadnym kolorze ani grupie. Używana przy powtórce i w `settleCutout`. Zgłoszone K2.
- Wywołania `settleCutout` (`confirmReplacement`, zapis etapu Zdjęcia, `saveImport`) i `prepareReplacement` (`client/uploads.ts`) dopisuje F1b po scaleniu fali 1 K2.
- „Ponów” zdjęcia pominiętego po „Zatrzymaj”: odmowa ze wskazówką „Uruchom pominięte”, bo `addActionItems` pominiętych nie rusza (§6).

## Otwarte pytania

Brak.
