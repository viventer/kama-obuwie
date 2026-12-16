# F1b: pomiary i ustalenia techniczne

Usługa `cutout` w projekcie Google dev, region europe-west4, 2026-12-16.

## Czas i pamięć

| Próba | 2 vCPU, 6 GiB | 4 vCPU, 8 GiB (obecne) |
|---|---|---|
| Pierwsze zdjęcie po przerwie | 75–78 s | 44–58 s |
| Kolejne zdjęcia | 35–45 s | zwykle 20–26 s |
| Pierwsze zdjęcie na dostawionym serwerze | – | 36–52 s |
| Szczyt pamięci | 3,5 GB | 3,6 GB |

- **30 zdjęć po 23 min bezczynności, po 5 naraz** (tyle wysyła F9): ostatnie po 3 min 13 s, zero odmów 429, zero błędów. Wywołane wprost na usłudze, bez aplikacji.
- **30 zdjęć przez aplikację** (import, usługa bezczynna ok. 8 min): wgranie 15 s, pierwszy wynik po 21 s, ostatni po 2 min 38 s od startu akcji, zero powtórek. Średnio 22 s na zdjęcie, najdłużej 46 s.
- **59,9 Mpx, trzy razy z rzędu:** 21–30 s, pamięć bez wzrostu. Maskę i tak liczymy na 1024 px, a dekodowanie trwa krótko.
- Start serwera z wczytaniem modelu: 4–10 s. Pierwsza maska na nowym serwerze trwa ok. 35 s, następne ok. 20 s.
- Budowanie i wdrożenie: 3 min, z pamięcią warstw 1,5 min.

## Koszt

Czas serwerów w próbie 30 zdjęć: ok. 910 s × (4 vCPU + 8 GiB) ≈ 0,11 USD według stawek ze spec §8. Dla 900 zdjęć miesięcznie ok. 3,20 USD, z obrazami w rejestrze ok. 3,50 USD, bez darmowego limitu. To wyliczenie z czasu, a nie kwota z rachunku. Spec zakładała do 2,50 USD przy 2 vCPU.

## Jakość

8 zdjęć wzorcowych i `wzor_b`: średnia różnica 0,47–0,65 na 255, największa 11–15, w całości od zapisu JPEG. Na oko brak różnic. Tło w ramce 40 px u góry dokładnie 255.

## Awarie usługi

| Próba | Wynik |
|---|---|
| Wersja, która nie startuje | wdrożenie kończy się błędem, ruch zostaje na poprzedniej, zdjęcia dalej się obrabiają (K17) |
| 3 GiB pamięci | drugie zdjęcie na tym samym serwerze: 503 po 18 s, następne trafia na nowy serwer i się udaje |
| Bez tokenu, token innego konta | 403, zły token 401 (K15) |
| Adres spoza Storage | 400 |

`gcloud run deploy` nie kasuje ręcznie ustawionego `--command` ani `--args`: po takiej próbie trzeba je wyczyścić (`--command="" --args=""`), następne wdrożenie samo tego nie zrobi.

## Inne

- `google.auth.JWT` do tokenu tożsamości musi być bez `scopes`, inaczej Google odmawia.
- Świeżo nadana rola `run.invoker` działa po ok. minucie.
- Emulator Storage nie przyjmuje PUT na podpisany adres (501), więc udawana usługa w testach int zapisuje plik inną drogą.
