# F1b: próba usuwania tła

Stan na 2026-12-16. Badanie na bazie skryptu właściciela (`skrypt-wlasciciela/`), na 33 zdjęciach z `/media/oskar/nvmecommon/obrobka v2/wejscie`. Zdjęcia nie opuściły komputera, koszt 0 zł. Decyzje użytkownika są na końcu i mają pierwszeństwo przed rekomendacjami w tekście.

**Najkrócej:** model BEN3 poprawia 6 z 7 nieudanych zdjęć, całość działa w TypeScripcie, a koszt to najwyżej kilka dolarów miesięcznie. Nie sprawdziliśmy białych butów, bo nie ma ich w zestawie.

## Wnioski

1. Obecny skrypt daje 26 dobrych zdjęć, 5 do poprawy i 2 złe (z 33).
2. Najlepszy sprawdzony model to BEN3: 32 dobre, 1 do poprawy, 0 złych. Działa lokalnie, bez opłat.
3. BEN3 ma około dwóch tygodni, więc nikt go długo nie sprawdzał. Zawiera też część na licencji DINOv3 firmy Meta. Nie zabrania ona użycia komercyjnego, ale nie jest to czyste MIT.
4. Obecny model (BiRefNet lite) to dobry plan awaryjny: czyste MIT i 2,5–3 razy szybszy, ale 7 zdjęć z uwagami zostaje.
5. Tanie poprawki obecnego modelu nie naprawiają żadnego z 7 zdjęć. Czyszczenie krawędzi pomaga tylko na ciemnym tle.
6. Podstawki nie warto usuwać regułą w kodzie, bo reguła niszczy też czarne podeszwy i białe buty. Lepiej ustawiać ją tak, żeby nie było jej widać.
7. Cały proces działa w Node i daje praktycznie ten sam wynik co Python (zgodność masek co najmniej 99,89%).
8. Żaden model nie zmieści się na obecnym serwerze sklepu (512 MB). BEN3 potrzebuje 3,5 GB, obecny model 2,5 GB.
9. Najrozsądniej uruchomić to jako osobną usługę Cloud Run, która działa tylko podczas obróbki. Szacunek: do 2 USD miesięcznie za obliczenia, prawdopodobnie 0 w darmowym limicie. Jedno zdjęcie: około 30 s.
10. Wada „wycina jasne części buta” jest słabo sprawdzona: w zestawie nie ma ani jednego białego buta. Użytkownik zdecydował, że oceni to na produkcji.

## 1. Punkt wyjścia: obecny skrypt

W zestawie są 4 modele butów: brązowe zamszowe (01–09), jasnoszare kapcie (10–17), ciemnoszare kapcie (18–25) i brązowe skórzane (26–33). Numer to kolejność pliku: 01 = `IMG20261208084103`, 33 = `IMG20261208090024`. Ocena jest moja, wzrokowa: na białym i kontrastowym tle oraz w zbliżeniach.

| Wada | Złe | Do poprawy |
|---|---|---|
| 1. Wycięta jasna część buta | 11 (brak paska szarego filcu nad podeszwą) | 07 (wycięta jasna naklejka na podeszwie) |
| 2. Została podstawka | 04 | 29 (pod obcasem) |
| 3. Tło wokół odstających elementów | – | 28 (przy futerku i zamku; ślady także w 29 i 31) |
| Cień (spoza listy wad) | – | 01 (w bieżniku), 30 (pod obcasem) |
| **Razem** | **2** | **5** |

Pozostałe 26 zdjęć jest dobrych. Na wszystkich jest cienka jasna obwódka, widoczna tylko na ciemnym tle.

Odtworzyłem wynik skryptu, więc porównania dotyczą tego, co właściciel ma dzisiaj. W 04, 29 i 33 różnica jest niezauważalna, w 01, 11 i 19 kadr jest minimalnie przesunięty.

## 2. Tanie poprawki przy tym samym modelu

| Poprawka | Wynik | Ocena |
|---|---|---|
| Czyszczenie koloru krawędzi i węższe przejście | usuwa jasną obwódkę na ciemnym tle, na białym niewidoczne | zbędne, używamy białego tła |
| Usuwanie oderwanych plamek | nie było żadnej na 33 zdjęciach | bez efektu |
| Wypełnianie dziur | wypełniło jedną dziurę (5 pikseli); naklejka w 07 ma kolor tła, więc reguła ją pomija | bez efektu |
| Drugie przejście na przyciętym bucie | w 11 odzyskało 981 z około 59 000 brakujących pikseli | nie warto, czas ×2 |
| Wyższa rozdzielczość (wariant 2K) | gorzej, patrz niżej | nie warto |

**Podstawka.** Sprawdziłem regułę „gładkie, szare, podobne do tła, przy krawędzi”. Trafia w podstawkę w 04 i 29, ale usuwa też 6–28% czarnej podeszwy w 27, do 14% buta w 30 i do 16% butów sztucznie wybielonych. Nie nadaje się do użycia. Pewniejsze jest zdjęcie bez widocznej podstawki: mniejsza albo wsunięta 1–2 cm głębiej. Kolorową dałoby się wyciąć po kolorze, ale może zabarwić podeszwę (niesprawdzone).

## 3. Inne modele lokalne

| Model | Wynik na 33 zdjęciach | Licencja wag |
|---|---|---|
| BiRefNet lite (obecny) | 26 dobrych, 5 do poprawy, 2 złe | [MIT](https://huggingface.co/ZhengPeng7/BiRefNet_lite) |
| **BEN3** | **32 dobre, 1 do poprawy, 0 złych** | [MIT + DINOv3](https://huggingface.co/PramaLLC/BEN3) |
| BiRefNet dynamic, 1024 px | naprawia 11, ale dodaje cień w 07, 27 i 31, podstawki zostają; nie lepszy | [MIT](https://huggingface.co/ZhengPeng7/BiRefNet_dynamic) |
| BiRefNet lite 2K, 1536 px | gorszy: zostawia ramę namiotu w 06, 23 i 32, zjada filc w 11 i 19 | [MIT](https://huggingface.co/ZhengPeng7/BiRefNet_lite-2K) |

- **BEN3 naprawia** 01, 07, 11, 28, 29 i 30. W 04 zostaje mały kawałek podstawki, w 29 jej ślad widać tylko w zbliżeniu.
- **Wada BEN3:** drobne ząbki na krawędzi, widoczne po powiększeniu (np. 01, 12, 24). Może pomóc lekkie wygładzenie maski (niesprawdzone).
- **Licencja BEN3:** autorzy podają MIT z zastrzeżeniem licencji składników. Składnikiem jest DINOv3. Jego [licencja](https://github.com/facebookresearch/dinov3/blob/main/LICENSE.md) jest bezpłatna i nie zabrania użycia komercyjnego. Zabrania m.in. zastosowań wojskowych i inżynierii wstecznej, a przy przekazywaniu modelu innym wymaga dołączenia umowy. U nas model działałby tylko na serwerze. To moje odczytanie, nie porada prawna.
- **Odrzucone przez licencję:** BRIA RMBG 1.4, 2.0 i 3.0 (bez użycia komercyjnego). Pełny BEN3 Fusion jest płatny.

**Białe buty, próba zastępcza.** Wybieliłem cyfrowo buty na 8 zdjęciach. Wszystkie modele zachowały całe buty. Ubytek: BiRefNet lite do 0,03%, BEN3 0,33–0,57% (równo węższa krawędź, bez brakujących części). To łatwiejsze niż prawdziwe białe buty na białym tle, bo oryginalny kontur został. Nie zastępuje testu.

## 4. TypeScript w Node

Działa. Cały proces jest w jednym pliku TypeScript: obrót, kolory, maska, kadr, korekta kolorów, białe tło (oraz wersja przezroczysta, tylko na potrzeby próby).

| Porównanie na 33 zdjęciach | Zgodność masek, najgorsza | Średnia |
|---|---|---|
| BiRefNet lite: Node i oryginalny rembg | 99,89% | 99,96% |
| BiRefNet lite: Node i Python, ten sam plik modelu | 99,93% | 99,97% |
| BEN3: Node i Python | 99,97% | 99,98% |

| Biblioteka | Wersja | Licencja |
|---|---|---|
| onnxruntime-node | 1.31.1 | MIT |
| sharp | 0.35.6 | Apache-2.0 (zawiera libvips 1.3.5, LGPL-3.0-or-later) |
| Node | 22.23.5 | MIT |

Po stronie Pythona (tylko do porównania): rembg 2.0.92, onnxruntime 1.32.0, pillow 13.0.0, numpy 2.5.5.

**Plik modelu ma znaczenie.** Plik BiRefNet lite z rembg zużywa do 6,7 GB pamięci i 8–9 s na 4 wątkach. Te same oficjalne wagi we własnym eksporcie zużywają 1,6–2,3 GB i 3,3 s, a maska jest praktycznie identyczna (średnia różnica 0,00005). Przy wyborze tego modelu bierzemy własny eksport.

Nie sprawdzałem uruchomienia wewnątrz Next.js. `onnxruntime-node` trzeba by tam dodać do `serverExternalPackages`.

## 5. Serwer, czas i koszt

Pomiar na i5-12400F z ograniczeniem rdzeni, całe zdjęcie w Node:

| Model | 1 rdzeń | 2 rdzenie | Szczyt pamięci | Plik |
|---|---|---|---|---|
| BiRefNet lite | 9–11 s | 5–7 s | 2,5 GB | 181 MB |
| BEN3 | 24–31 s | 14–18 s | 3,5 GB | 432 MB |
| BiRefNet dynamic | – | 16–17 s | 4,8 GB | 929 MB |
| BiRefNet lite 2K | – | 13 s | ponad 4 GB | – |

- **BEN3 wymaga ustawień pamięci:** `MALLOC_ARENA_MAX=2`, `MALLOC_TRIM_THRESHOLD_=100000` i zwalniania tensorów po każdym zdjęciu. Bez nich proces padł na drugim zdjęciu przy limicie 4 GB. Z nimi przeszedł 6 zdjęć z rzędu.
- **Na Cloud Run (szacunek, nie pomiar):** rdzeń około 2 razy wolniejszy, czyli około 30 s na zdjęcie dla BEN3 i 12 s dla BiRefNet lite przy 2 vCPU. Limit jednego elementu F9 to 4 minuty, więc zapas jest duży.
- **Zimny start (szacunek):** 10–30 s. Samo wczytanie modelu trwa 1,1–1,4 s, gdy plik jest już w pamięci dysku.

**Obecny serwer sklepu.** W `apphosting.yaml` nie ma `runConfig`, więc obowiązują [wartości domyślne](https://firebase.google.com/docs/app-hosting/configure): 1 vCPU, 512 MB, do 80 żądań na instancję, minimum 0 instancji. [Cloud Run pozwala](https://docs.cloud.google.com/run/docs/configuring/services/memory-limits) na 4 GiB przy 1 vCPU i 8 GiB przy 2 vCPU. Przekroczenie pamięci zabija instancję razem z trwającymi żądaniami.

| | Większy serwer sklepu | Osobna usługa Cloud Run |
|---|---|---|
| Koszt | stawka około 2,5 razy wyższa (0,23 zamiast 0,09 USD/h) za cały ruch sklepu; przy pracy 24/7 166 zamiast 66 USD/mies. | tylko czas obróbki |
| Ryzyko dla klientów | obróbka zabiera procesor sklepowi, brak pamięci wyłącza instancję sklepu | brak |
| Utrzymanie | jedno wdrożenie | drugie wdrożenie i uprawnienia |

**Koszt osobnej usługi.** Założenie: 30 modeli × 3 kolory × 5–10 zdjęć, czyli 450–900 zdjęć miesięcznie. Dla 900 zdjęć, według [cennika](https://cloud.google.com/run/pricing) dla tańszych regionów:

| Model | Serwer | Cena bez darmowego limitu |
|---|---|---|
| BEN3 | 2 vCPU, 6 GiB, 30 s | około 1,70 USD |
| BiRefNet lite | 2 vCPU, 4 GiB, 12 s | około 0,63 USD |

Oba mieszczą się w miesięcznym darmowym limicie (180 000 vCPU-s i 360 000 GiB-s), ale ten limit jest wspólny ze sklepem. Dochodzą grosze za zimne starty i przechowywanie obrazu. Regionu sklepu nie sprawdzałem, bo produkcja wymaga osobnej zgody; w droższym regionie (np. Warszawa) stawka jest wyższa o około 40% (niepotwierdzone).

**Gdzie trzymać model.** W obrazie kontenera, pobierany przy budowaniu z przypiętej wersji i sprawdzany sumą SHA-256, najlepiej z własnej kopii w Storage. Nie w gicie, bo repozytorium jest publiczne. Pobieranie przy starcie odpada: dysk Cloud Run jest w pamięci, więc model liczyłby się podwójnie.

**Proponowany układ:** akcja w tle F9 w aplikacji wywołuje usługę dla jednego zdjęcia i podaje ścieżki w Storage. Usługa ma 2 vCPU, 6 GiB, jedno zdjęcie naraz, minimum 0 instancji, niskie maksimum i dostęp tylko dla konta aplikacji.

## 6. Tablica porównawcza

Pliki są tylko na tym komputerze, poza repozytorium:

- `/home/oskar/.cache/kama-f1b/tablica/index.html`: 33 zdjęcia w 4 wersjach (surowe, obecne, obecny model z czystą krawędzią, BEN3 z czystą krawędzią). Przyciski zmieniają tło na białe, ciemne lub kontrastowe i pokazują tylko zdjęcia z uwagami. Pod tabelą są zbliżenia.
- `/home/oskar/.cache/kama-f1b/tablica/skrot.jpg`: 7 najważniejszych zdjęć na jednym obrazku.
- `/home/oskar/.cache/kama-f1b/wyniki/`: gotowe pliki w pełnym rozmiarze, także przezroczyste (`NN_cut.png`).
- `/home/oskar/.cache/kama-f1b/node/cutout.mts`: proces w TypeScripcie. To kod próbny, nie do wklejenia do aplikacji.

Katalog zajmuje 5,1 GB. Można go usunąć po decyzjach, ale przy wyborze BiRefNet lite trzeba najpierw zachować własny eksport modelu.

## Decyzje użytkownika (2026-12-16)

1. **Model:** BEN3. Licencja (MIT i DINOv3) zaakceptowana.
2. **Białe buty:** bez osobnego testu, ocena na produkcji. Złe zdjęcie podmienia się ręcznie.
3. **Serwer:** osobna usługa Cloud Run.
4. **Podstawka:** bez reguły w kodzie, wpadki poprawia się ręcznie.
5. **Kolory:** obecna korekta zostaje (jasność 10, kontrast 10, nasycenie 5).
6. **Tło:** tylko białe, zdjęć na ciemnym tle nie robimy.

Wynika z tego:

- **Wersji przezroczystej nie zapisujemy.** Rekomendacja wycofana: zajmowałaby drugie tyle miejsca (około 1,1 MB na zdjęcie obok 1,1 MB wersji białej), a nie ma zastosowania. W razie potrzeby można ją odtworzyć z surowego zdjęcia.
- **Czyszczenia krawędzi nie wdrażamy.** Na białym tle nie widać różnicy.
- **Do sprawdzenia przy implementacji:** lekkie wygładzenie maski BEN3. Drobne ząbki widać w dwukrotnym powiększeniu także na białym tle.

## Dodatkowa próba (2026-12-16)

W folderze `wejscie` są teraz inne zdjęcia: 8 sztuk ciemnoszarych kapci z jasnym futerkiem. BEN3 bez czyszczenia krawędzi: 8 dobrych z 8. Futerko jest całe, rama namiotu i plastikowy element w tle zniknęły. Podgląd: `/home/oskar/.cache/kama-f1b/sheets/nowe.jpg`. Pierwotnych 33 surowych zdjęć nie ma już w `wejscie`, więc tamtej próby nie da się powtórzyć bez ich przywrócenia.

## Czego nie sprawdzono

- Prawdziwych białych butów ani butów spoza tych 4 modeli.
- Czasu i zimnego startu na prawdziwym Cloud Run.
- BiRefNet dynamic w 1536 px i lite 2K w 2048 px: przygotowanie modelu przekroczyło 7 GB pamięci.
- Modelu withoutBG (około 1,5 GB, Apache i DINOv3).

## Wersje modeli

| Model | Wersja na Hugging Face | SHA-256 użytego pliku |
|---|---|---|
| BEN3 | `65375e59851e9ce58ca5033bfa44f4ff75aa00d5` | `a8aee342cb7742e95cf1a3251201608e0978701c6ddc39598ca1b6fce7ccd4f3` |
| BiRefNet lite, własny eksport | `aa62cd87eafb9cc43056d08ef3615a14628b831d` | `e9065c0c7aa43ddd357e280cd5d146abdbb0c6d0c9e930f6824f7a603f7eca01` |
| BiRefNet lite z rembg | – | `5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333` |
| BiRefNet dynamic | `280306042f57b7a33854319da62fd86aaa89ec4c` | – |
| BiRefNet lite 2K | `3f789d2ba403e2ee59ce08ee9250d4c1c590b418` | – |
