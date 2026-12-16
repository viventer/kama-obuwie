# Usługa `cutout`

Usuwa tło z jednego zdjęcia (spec F1b): `POST /cutout` z `{ source, target }`, czyli podpisanymi adresami Storage
(odczyt surowego, zapis JPEG z nagłówkiem `Content-Type: image/jpeg`). Odpowiada `200 {status:"done"}` albo
`422 {status:"rejected", reason}`; `400` to złe żądanie, `502` błąd Storage, `500` reszta. Nie zna bazy ani ofert.
Cloud Run: 2 vCPU, 6 GiB, jedno zdjęcie naraz, 0–5 serwerów, limit 180 s. Wywołuje ją tylko konto aplikacji.

## Konfiguracja i wdrożenie

`scripts/cutout-setup.sh <dev|prod> <konto-aplikacji>`, można powtarzać. Po zmianie kodu na dev uruchom go jeszcze
raz; na produkcji wdraża się sama po pushu na `production` (`cloudbuild.yaml`, Cloud Build).

## Jak sprawdzić

- Typy: `npm ci --prefix services/cutout` i `npm run typecheck --prefix services/cutout` (nie wchodzi do `check`).
- Logi: Cloud Run → `cutout` → Logs. Wpis na zdjęcie ma czasy kroków w ms, rozmiar i `peakMemoryMb`
  (najwyższy od startu serwera, nie tylko dla tego zdjęcia). Adresów plików w logach nie ma.
- Modelu nie uruchamiaj lokalnie: potrzebuje 3,5 GB pamięci.

## Cofnięcie wersji

Konsola → Cloud Run → `cutout` → Revisions → skieruj ruch na poprzednią. Uwaga: po ręcznym skierowaniu ruchu
następne wdrożenie go nie przejmie, dopóki nie wybierzesz „latest” (`gcloud run services update-traffic cutout
--to-latest --project <projekt> --region <region>`). Wersja, która nie startuje, sama nie przejmuje ruchu.

## Zmiana modelu

W `Dockerfile` zmień `MODEL_URL` (adres z przypiętą wersją) i `MODEL_SHA256`, a w skrypcie konfiguracji te same
dwie wartości dla kopii zapasowej. Sprawdź wynik na zdjęciach wzorcowych: inny model to zwykle inne wejście i wyjście
(`server.ts`, `segment`). Gdy autorzy usuną model, jako `MODEL_URL` podaj podpisany link do kopii w Storage:
`gs://<projekt>-cutout-model/`. To osobny, prywatny zasobnik, bo reguły Storage aplikacji mogą dawać odczyt każdemu.

## Licencje

Model [BEN3](https://huggingface.co/PramaLLC/BEN3): MIT z częścią na [licencji DINOv3](https://github.com/facebookresearch/dinov3/blob/main/LICENSE.md)
(Meta): wolno komercyjnie, nie wolno do celów wojskowych; przy przekazywaniu modelu trzeba dołączyć licencję.
onnxruntime-node: MIT. sharp: Apache-2.0 (libvips: LGPL-3.0-or-later).
