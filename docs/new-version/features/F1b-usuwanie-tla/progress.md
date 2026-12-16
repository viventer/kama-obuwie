# F1b: stan prac

Dla koordynatora i wątku, który przejmie pracę. Znika przy scaleniu.

| Część | Gałąź | TEST_SLOT | Stan |
|---|---|---|---|
| Warunki 1–4 | – | 0 | 1, 2 i 4 spełnione 2026-12-16 (projekt dev `kama-obuwie-ap`, płatności włączone). 3: `check` zielone na `b9698c9a` (251 unit, 159 int, build) |
| A1 | `feature/F1b-a1` | 0 | scalona 2026-12-16 (`37eaf50f`), review R1 bez uwag blokujących |
| U1 | `feature/F1b-u1` | 1 | scalona 2026-12-16. Usługa działa w dev, po pomiarze 4 vCPU i 8 GiB (pierwsze zdjęcie 44 s, kolejne 26–36 s) |
| P1 | `feature/F1b-p1` | 2 | fale 1 i 2 scalone. Pełne `check` zielone na `29c8bf94` (276 unit, 208 int, build) |
| R1 całości | – | 0 | na `29c8bf94`, uwagi 1–4 poprawione. Fala 2 K2 scalona (`941cf404`), stare dokumenty po nieudanej publikacji sprząta `preparePhotoChange` |
| V1 | `feature/F1b-v1` (tylko stack) | 1 | zrobione. Błędy ekranu poprawione i sprawdzone w przeglądarce na `729992d8`. Stack zatrzymany, baza `e2e-f1b-v1` została. Odbiór razem z całym wystawianiem, na stacku K2 |

Wdrożone w projekcie dev: usługa `cutout` (europe-west4), konta `cutout-run` i `cutout-build`, repozytorium obrazów `cutout`, zasobniki `kama-obuwie-ap_cloudbuild` i `kama-obuwie-ap-cutout-model`. Adres usługi jest w `.env.dev` głównego checkoutu.

## Ustalenia

- K2 (wątek `mcp:launch:5b50a728ed68e2a5979ba9e10ef0b0bcae92b5d07dcb32a5b5fa11e6711632c1`) scala do `feature/F1-wystawianie`. Pliki F1b w `drafts`: `server/cutout.ts`, `components/stages/photos/PhotoProcessing.tsx`.
- Zdjęcia z polem `ai` nigdy nie idą do obróbki.
- Region: sklep dev jest w `europe-west4`, zasobnik dev w `europe-central2`. Usługa dev staje w `europe-west4`, jak sklep (cennik ze spec §8). Przesył między regionami: ok. 5 MB na zdjęcie, grosze.
- `isPhotoInUse` nie decyduje w pierwszej próbie obróbki: świeżo wgrane zdjęcie nie jest jeszcze w żadnym kolorze ani grupie. Używana przy powtórce i w `settleCutout`. Zgłoszone K2.
- Wywołania `settleCutout` (`confirmReplacement`, zapis etapu Zdjęcia, `saveImport`) i `prepareReplacement` (`client/uploads.ts`) dopisuje F1b po scaleniu fali 1 K2.
- „Ponów” zdjęcia pominiętego po „Zatrzymaj”: odmowa ze wskazówką „Uruchom pominięte”, bo `addActionItems` pominiętych nie rusza (§6).

## Otwarte pytania

Brak.

## Do przekazania użytkownikowi

- Spec §7, QStash nie działa przy zlecaniu: silnik F9 zapisuje akcję, a wiadomość dosyła pilnowanie, więc zdjęcie ma „Usuwam tło”, a nie od razu „Ponów”. Poprawiamy opis, nie silnik.
- Kopia modelu jest w osobnym prywatnym zasobniku, a nie w folderze zasobnika aplikacji.
- Skrypt `cutout-setup.sh` bierze konto aplikacji jako drugi argument.
- 4 vCPU i 8 GiB zamiast 2 i 6 (§7 „Gdy pomiar wyjdzie źle”).
- „Ponów” zdjęcia pominiętego przez „Zatrzymaj” odsyła do „Akcji w tle”, a kafelek pisze „Brak odpowiedzi po 3 próbach.”, choć prób nie było. Stopka liczy takie zdjęcie jako „w obróbce”.
- Zdjęcie usunięte w pierwszej minucie i zaraz potem odrzucone przez usługę zostawia błąd w „Akcjach w tle”.
- Podmieniony plik ma zapis koloru 4:2:0 (ograniczenie przeglądarki), automat 4:4:4.
