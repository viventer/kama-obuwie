# F1b. Usuwanie tła

Status: **wdrożona na gałęzi wystawiania** (2026-12-16), czeka na odbiór. Pomiary: [tech-notes.md](tech-notes.md).
Makieta: osobnej nie ma. Ekrany są w [makiecie D z F1](../F1-wystawianie/mockup/wystawianie-d.html#zdjecia) (etap Zdjęcia i okno zdjęcia). Różnice względem niej są w §4 i mają pierwszeństwo.
Podział prac: [implementation.md](implementation.md). Próba modeli i decyzje z 2026-12-16: [proba.md](proba.md). Wdrożenie z gałęzi `feature/F1-wystawianie` (etap 3, pozycja 3B).

F1b stoi na [F1](../F1-wystawianie/spec.md) (zdjęcia, import, karta) i [F9](../F9-akcje-w-tle/spec.md) (akcje w tle). Tu jest tylko to, co F1b dodaje.

## 1. Cel i zakres

Dziś tło usuwa się skryptem na komputerze właściciela, a gotowe pliki wgrywa się ręcznie. F1b robi to samo po wgraniu surowych zdjęć: wycina buty, poprawia kolory, kadruje i kładzie na białym tle.

**User stories**
- Wgrywam zdjęcia z sesji i od razu grupuję je w modele. Tło usuwa się w tym czasie samo.
- W karcie modelu widzę wycięte zdjęcia obok surowych. Złe podmieniam własnym plikiem.
- Gdy wycinanie się nie uda, widzę powód i mogę ponowić albo podmienić zdjęcie.

**Poza zakresem** (decyzje użytkownika): tło inne niż białe, wersja przezroczysta, czyszczenie koloru krawędzi, reguła na podstawkę, ręczny retusz w panelu, płatne usługi zewnętrzne, generatywne AI. F1b nie korzysta z serwisu AI (F0) ani z jego budżetu, bo niczego nie generuje.

## 2. Rozpoznanie (2026-12-16)

| Fakt | Skąd |
|---|---|
| BEN3 na 33 zdjęciach: 32 dobre, 1 do poprawy. Na 8 kolejnych: 8 dobrych. Szczyt pamięci 3,5 GB, 14–18 s na 2 rdzeniach | próba |
| Prawdziwych białych butów nikt nie sprawdził | próba, decyzja: ocena na produkcji |
| Ten sam plik i ten sam model dają zawsze ten sam obraz | kod próby: nie ma w nim losowości |
| Lekkie wygładzenie maski usuwa ząbki na krawędzi i nie rozmywa futerka | sprawdzone na 8 zdjęciach z maskami z próby |
| Gotowe zdjęcie: PNG średnio 1,2 MB, JPEG 95 (4:4:4) średnio 0,4 MB. W JPEG 95 tło zostaje 255/255/255 w całej ramce 40 px | zmierzone na tych 8 zdjęciach |
| Więcej niż 4 GiB pamięci wymaga co najmniej 2 vCPU | [docs](https://docs.cloud.google.com/run/docs/configuring/services/memory-limits) |
| Przekroczenie pamięci kończy żądanie kodem 500 (inna strona: także 503), czasu kodem 504 | [docs](https://docs.cloud.google.com/run/docs/container-contract), [docs](https://docs.cloud.google.com/run/docs/troubleshooting) |
| Bez wolnego serwera żądanie czeka i kończy się kodem 429. Długość czekania strony dokumentacji podają różnie | [docs](https://docs.cloud.google.com/run/docs/about-instance-autoscaling), [docs](https://docs.cloud.google.com/run/docs/configuring/max-instances-limits) |
| Serwer ma 4 min na start. Czas startu jest płatny | [docs](https://docs.cloud.google.com/run/docs/container-contract), [cennik](https://cloud.google.com/run/pricing) |
| Wywołanie z konta serwisowego: rola `run.invoker` i token z adresem usługi. Działa też spoza Google Cloud, więc i z dev-stacka | [docs](https://docs.cloud.google.com/run/docs/authenticating/service-to-service) |
| Wyzwalacz Cloud Build może działać tylko po zmianie wskazanych plików na wskazanej gałęzi. Połączenie z GitHubem robi się raz, w przeglądarce | [docs](https://docs.cloud.google.com/build/docs/automating-builds/create-manage-triggers), [docs](https://docs.cloud.google.com/build/docs/automating-builds/github/connect-repo-github) |
| Plik `ben3.onnx` w wersji `65375e59…` jest na Hugging Face bez logowania, z tą samą sumą SHA-256 co w próbie | sprawdzone |
| Akcji w tle F9 nie da się dziś dołożyć elementów po utworzeniu | kod `store.ts`, skrypt `CREATE` |
| Czas zdjęcia, zimny start i pamięć na prawdziwym Cloud Run | **nieznane**, mierzy je wdrożenie na projekcie dev |

## 3. Przepływ

1. **Wgranie.** Po wgraniu każdego zdjęcia (import albo „Dodaj zdjęcia” w karcie) startuje jego obróbka. Można zamknąć kartę przeglądarki.
2. **Obróbka.** Pracownik grupuje surowe zdjęcia. Wyników nie musi czekać, zatwierdzenie importu też nie.
3. **Karta modelu.** Gotowe zdjęcia są wycięte, pozostałe mają „Usuwam tło”. Obraz pojawia się sam, bez odświeżania strony. „Gotowe” w etapie Zdjęcia czeka na wszystkie zdjęcia (F1).
4. **Sprawdzenie.** Kliknięcie zdjęcia pokazuje surowe i wycięte obok siebie.
5. **Złe wycięcie.** „Podmień plikiem”. Potem „Przywróć automatyczne wycięcie” cofa podmianę.
6. **Błąd.** „Ponów” na zdjęciu albo „Podmień plikiem”.

**Czas (szacunek, nie pomiar):** pierwsze zdjęcie po ok. 1 min, bo serwer musi wystartować, następne ok. 30 s. Pięć zdjęć naraz, więc 50 zdjęć po ok. 5–6 min.

### Co dzieje się ze zdjęciem

1. Obrót według EXIF, kolory do sRGB.
2. Maska z BEN3 na obrazie 1024 × 1024. Model daje trzy maski i ocenę każdej, bierzemy najlepszą.
3. Lekkie wygładzenie maski (Gauss, σ = 1 piksel maski), potem krzywa ze skryptu właściciela: `(maska − 16) / 224`, obcięta do zakresu 0–1.
4. Kadr do buta, dłuższy bok 1180 px.
5. Kolory jak w skrypcie: jasność 10, kontrast 10, nasycenie 5.
6. Białe płótno 1280 × 1280, margines 50 px, but na środku. JPEG, jakość 95, bez zmniejszania rozdzielczości koloru (4:4:4).

### Podmiana plikiem

Przygotowanie odbywa się w przeglądarce, więc działa też podczas awarii usługi. Wynik to zawsze JPEG 1280 × 1280 na białym tle.

| Plik | Co się dzieje |
|---|---|
| z przezroczystym tłem (choć jeden piksel) | kadr do buta, margines 50 px, te same kolory co w automacie |
| bez przezroczystości | całe zdjęcie mieści się w kwadracie, bez przycinania, marginesu i zmiany kolorów. Resztę wypełnia biel |
| całkiem przezroczysty, uszkodzony, innego typu niż JPEG, PNG, WebP albo ponad 30 MB | odmowa z powodem, dotychczasowe zdjęcie zostaje |

Kto poprawił kolory ręcznie, powinien zapisać plik na białym tle: plik przezroczysty dostanie korektę jeszcze raz. Okno mówi o tym jednym zdaniem (§4).

### Zasady

- **Ręczny plik zawsze wygrywa.** Wynik obróbki, który przyjdzie po podmianie, zapisuje się jako wersja do przywrócenia, ale nie zastępuje podmienionego zdjęcia.
- **Surowe zdjęcie nigdy się nie zmienia.** Podmiana też go nie dotyka, ZIP z surowymi ma oryginał.
- **Złe wycięcie to nie błąd.** System nie ocenia jakości, robi to człowiek.
- **Usunięte zdjęcie** kończy swoją obróbkę bez błędu.
- **Blokada modelu.** „Ponów”, „Podmień” i „Przywróć” w karcie ma tylko osoba, która edytuje model. „Ponów” w „Akcjach w tle” ma każdy, jak w F9.

## 4. Stany i ekran

### Różnice względem makiety D

| Miejsce | Makieta D | F1b |
|---|---|---|
| Okno zdjęcia, „Wytnij ponownie” | zawsze | **nie ma go.** Powtórka dałaby ten sam obraz. Zamiast niego, zależnie od stanu: „Ponów” albo „Przywróć automatyczne wycięcie” |
| Błąd na zdjęciu | „Nie udało się wyciąć” | także powód w oknie zdjęcia |
| „Podmień plikiem” | sam przycisk | pod nim tekst: „JPEG, PNG albo WebP. Zdjęcie trafi na białe tło. Plik przezroczysty dostanie też korektę kolorów.” |

### Stany zdjęcia

| Stan | Kafelek | Okno zdjęcia |
|---|---|---|
| Obróbka (także czekanie na powtórkę) | „Usuwam tło” na surowym podglądzie | „Usuwam tło”, „Podmień plikiem” |
| Wycięte | wycięte zdjęcie | surowe i wycięte, „Podmień plikiem” |
| Błąd | „Nie udało się wyciąć”, „Ponów” | powód, „Ponów”, „Podmień plikiem” |
| Podmieniam | „Wgrywam plik” | przyciski nieaktywne |
| Podmienione | „Podmienione” | „Podmień plikiem”, a gdy jest wynik automatu: „Przywróć automatyczne wycięcie” |
| Model zablokowany przez inną osobę | jak wyżej, bez przycisków | przyciski nieaktywne |

**Import** pokazuje surowe zdjęcia i postęp akcji w stałym wskaźniku F9. Błąd obróbki nie zatrzymuje zatwierdzenia, naprawia się go w karcie.

**„Akcje w tle”:** rodzaj „Usuwanie tła”, jeden wiersz na import: „Usuwanie tła: import 16.12, 14:05”. Zdjęcia dochodzą do niego w miarę wgrywania. Zdjęcia dodane później w karcie mają wiersz „Usuwanie tła: Lavora TR-90”. Na stronie importu i karty modelu nie ma komunikatu o końcu akcji, bo wynik widać na miejscu.

**Częściowa porażka:** każde zdjęcie ma własny wynik. Podmiana albo usunięcie nieudanego zdjęcia zamyka jego błąd także w „Akcjach w tle”.

**Teksty błędów**

| Powód | Tekst | Powtarza się sam |
|---|---|---|
| nie wykryto buta | „Nie udało się znaleźć buta na zdjęciu.” | nie |
| pliku nie da się odczytać | „Nie da się odczytać pliku zdjęcia.” | nie |
| ponad 60 mln pikseli | „Zdjęcie jest za duże: najwyżej 60 megapikseli.” | nie |
| usługa przeciążona | „Usługa usuwania tła jest zajęta.” | tak, po 1 i 5 min |
| awaria, brak pamięci, przekroczony czas | „Brak odpowiedzi po 3 próbach.” | tak, po 1 i 5 min |

Przy błędzie bez powtarzania „Akcje w tle” mają link „Otwórz zdjęcie” do karty modelu albo importu.

## 5. Dane

Nowych kolekcji i pól nie ma. F1b korzysta z `draftPhotos` z [F1 §9](../F1-wystawianie/spec.md).

| Gdzie | Co | Kiedy znika |
|---|---|---|
| Firestore `draftPhotos/{id}.versions` | wersja `cutout` o stałym id `cutout`, wersja `replaced` z nowym id przy każdej podmianie | z wersją roboczą |
| `draftPhotos/{id}.versionId` | wersja używana. Automat ustawia ją tylko wtedy, gdy nikt nie podmienił zdjęcia | jw. |
| `draftPhotos/{id}.state`, `failure` | `processing` po wgraniu, `ready` po wyniku albo podmianie, `failed` z powodem przy błędzie danych | jw. |
| Storage `drafts/{photoId}/versions/cutout.jpg` | wynik automatu, zawsze ta sama ścieżka | jw. |
| Redis `bg:*` | akcja F9 o id `cutout-{importId}` albo `cutout-{draftId}`, element = zdjęcie | według F9 |

**Skąd ekran wie o błędzie po trzech próbach.** F9 nie powiadamia funkcji, że element przepadł, np. gdy padł serwer aplikacji. Dlatego pokazywany stan liczy jedna funkcja z dokumentu i listy aktywnych elementów F9 (`getActiveItems`):

| Używana wersja lub stan | Aktywny element F9 | Pokazany stan |
|---|---|---|
| `ready` | dowolnie | gotowe |
| `processing` albo `failed` | tak | obróbka |
| `failed` | nie | błąd z powodem |
| `processing` | nie | błąd „Brak odpowiedzi po 3 próbach.” |

„Gotowe” i publikacja wymagają `ready` w dokumencie, więc nie zależą od Redis.

## 6. Usługa wycinania

Osobna usługa Cloud Run `cutout`. Zna tylko zdjęcie, nie zna modeli, ofert ani bazy.

```ts
// POST /cutout. Adresy to podpisane linki Storage ważne 15 min: odczyt surowego i zapis wyniku.
type CutoutRequest = { source: string; target: string };
// 200: plik jest zapisany pod target
type CutoutDone = { status: "done" };
// 422: wynik nigdy nie będzie inny
type CutoutRejected = { status: "rejected"; reason: "no_subject" | "unreadable" | "too_large" };
```

| Ustawienie | Wartość | Dlaczego |
|---|---|---|
| Zasoby | 4 vCPU, 8 GiB, przyspieszony start | przy 2 vCPU pierwsze zdjęcie trwało 75–78 s, ponad próg 60 s. Szczyt pamięci 3,6 GB |
| Równoległość | jedno zdjęcie na serwer, 0–5 serwerów | drugie zdjęcie nie zmieści się w pamięci. Przy 0 nic nie kosztuje |
| Limit czasu | 180 s | krócej niż 4 min elementu F9 |
| Region | ten sam co sklep i Storage | bez opłat za przesył między regionami |
| Pamięć procesu | `MALLOC_ARENA_MAX=2`, `MALLOC_TRIM_THRESHOLD_=100000`, zwalnianie tensorów | bez tego proces padał na drugim zdjęciu przy 4 GB (próba) |
| Gotowość | nasłuch dopiero po wczytaniu modelu | Google nie skieruje zdjęć do serwera, który nie może ich obrobić |

**Uprawnienia.** Usługę wywołuje tylko konto serwisowe aplikacji (`run.invoker`), bez dostępu publicznego. Konto, na którym działa usługa, nie ma żadnych ról. Przyjmuje wyłącznie adresy `https://storage.googleapis.com/`. Podpisane linki nie trafiają do logów.

**Kod** leży w `services/cutout/`, uruchamia go Node 22 bez kroku budowania. Dwie biblioteki: `onnxruntime-node` i `sharp`, we własnym `package.json`, więc nie obciążają sklepu. Kadr i kolory są w jednym pliku wspólnym z przeglądarką (`src/lib/photoFormat.ts`).

**Model** jest wbudowany w obraz kontenera. Budowanie pobiera go z Hugging Face w przypiętej wersji i przerywa się, gdy suma SHA-256 się nie zgadza. Działająca usługa nie zależy od Hugging Face. Kopia zapasowa leży w prywatnym folderze Storage na wypadek usunięcia modelu przez autorów.

**Wdrażanie.** Konfigurację robi się raz na projekt jednym skryptem. Potem na produkcji usługa wdraża się sama po pushu na `production`, ale tylko gdy zmieniły się jej pliki. Obraz buduje się w chmurze. Aplikacja i usługa wdrażają się niezależnie, więc zmiana kontraktu musi działać ze starą i nową drugą stroną.

## 7. Awarie

| Sytuacja | Co widzi system | Co robi |
|---|---|---|
| Zimny start | dłuższa odpowiedź | czeka, do 4 min na próbę |
| Brak wolnego serwera | 429 | na pewno niewykonane: powtórka po 1 i 5 min |
| Brak pamięci, awaria | 500, 502, 503, zerwane połączenie | nie wiadomo: przed powtórką sprawdza, czy plik wyniku istnieje |
| Przekroczony czas | 504 albo przerwanie po 4 min | jak wyżej. Spóźniony zapis trafia pod tę samą ścieżkę z tym samym obrazem |
| Odmowa dostępu | 401, 403 | błąd konfiguracji: powtórki, potem „Nie udało się wyciąć”, wpis w logu |
| Usługa nie działa dłużej | wszystkie zdjęcia z błędem | „Podmień plikiem” działa, a po naprawie „Ponów nieudane” w „Akcjach w tle” |
| Redis albo QStash nie działa przy zlecaniu | zdjęcie jest wgrane | wgranie się udaje. Redis: zdjęcie ma błąd i „Ponów”. QStash: akcja jest zapisana i rusza po sprawdzeniu przez F9, do tego czasu „Usuwam tło”, zwykle do ok. godziny |
| Brak adresu usługi w konfiguracji | – | dev: zdjęcie od razu gotowe jako surowe. Produkcja: nowa wersja aplikacji nie startuje, zostaje poprzednia |

Powtórka jest bezpieczna: kosztuje ułamek centa i niczego nie dubluje, więc stanu „Wymaga sprawdzenia” tu nie ma.

## 8. Koszt i limity

Szacunek dla 900 zdjęć miesięcznie (30 modeli × 3 kolory × 10), region europe-west4, bez darmowego limitu:

| Składnik (szacunek sprzed pomiaru, 2 vCPU) | Miesięcznie |
|---|---|
| Obróbka: 900 × 30 s × (2 vCPU + 6 GiB) | ok. 1,70 USD |
| Zimne starty: 30 sesji × 5 serwerów × 20 s | ok. 0,35 USD |
| Obraz usługi w rejestrze, ok. 1 GB na wersję, trzymane 3 | do 0,30 USD |
| Kopia modelu i wyniki w Storage | grosze |
| **Razem** | **do ok. 2,50 USD**, w Warszawie ok. 40% więcej (niepotwierdzone) |

Po pomiarze, przy 4 vCPU i 8 GiB: ok. 3,50 USD miesięcznie (wyliczone z czasu pracy, nie z rachunku).

- Osobnego limitu w aplikacji nie ma. Górę wyznacza 5 serwerów: ok. 2,15 USD za godzinę ciągłej pracy wszystkich.
- Projekt dev: ta sama usługa, od 0 serwerów, kilkadziesiąt zdjęć testowych, grosze.

## 9. Środowisko dev

Usługa dev działa w projekcie Google dev i jest wspólna dla wszystkich dev-stacków. Nie zajmuje pamięci komputera. Zdjęcia testowe trafiają do naszego Storage w projekcie dev, jak każde zdjęcie wgrane na dev-stacku.

- Stack bez `CUTOUT_SERVICE_URL` działa jak przed F1b: zdjęcia są od razu gotowe jako surowe.
- Modelu nie uruchamia się lokalnie, nawet na chwilę. Wyjątek wymaga zgody użytkownika: 3,5 GB obok stacków może znów ubić Dockera.
- Testy automatyczne używają udawanej usługi.

## 10. Kryteria akceptacji

**Obróbka**
- [ ] K1. Każde wgrane zdjęcie, w imporcie i w karcie, idzie do obróbki od razu, bez kliknięcia i bez otwartej przeglądarki.
- [ ] K2. Wynik to JPEG 1280 × 1280, białe tło 255/255/255, but na środku, margines 50 px, kolory 10/10/5.
- [ ] K3. Dla 8 zdjęć wzorcowych wynik usługi nie różni się widocznie od wariantu B wybranego przez użytkownika.
- [ ] K4. Zdjęcie obrócone w EXIF i zdjęcie z innym profilem kolorów wychodzą poprawnie.
- [ ] K5. Jeden import daje jeden wiersz w „Akcjach w tle”, także gdy zdjęcia wgrywają się kilka minut albo ktoś dołoży kolejne.

**Karta**
- [ ] K6. Wycięte zdjęcie pojawia się w otwartej karcie bez odświeżania i nie kasuje niezapisanych zmian.
- [ ] K7. „Podmień plikiem” daje wynik według tabeli z §3, także gdy usługa nie działa.
- [ ] K8. Wynik obróbki, który przyjdzie po podmianie, nie zastępuje podmienionego zdjęcia.
- [ ] K9. „Przywróć automatyczne wycięcie” jest tylko wtedy, gdy zdjęcie podmieniono, a wynik automatu istnieje.
- [ ] K10. Osoba, która nie edytuje modelu, nie może ponowić, podmienić ani przywrócić, także żądaniem wprost na serwer.

**Awarie**
- [ ] K11. Brak pamięci, przekroczony czas i 429 powtarzają się same po 1 i 5 min. Plik bez buta i uszkodzony mają błąd od razu.
- [ ] K12. Przerwanie w dowolnym momencie nie zostawia zdjęcia w „Usuwam tło” na zawsze.
- [ ] K13. „Ponów” na kafelku i w „Akcjach w tle” uruchamia to samo zdjęcie raz.
- [ ] K14. Podmiana albo usunięcie nieudanego zdjęcia zamyka jego błąd w „Akcjach w tle”.

**Usługa i uprawnienia**
- [ ] K15. Żądanie bez tokenu i z tokenem innego konta dostaje odmowę. Usługa odrzuca adresy spoza Storage.
- [ ] K16. Na projekcie dev zmierzono: pierwsze zdjęcie po przerwie, następne zdjęcia, szczyt pamięci, 30 zdjęć naraz bez błędu końcowego.
- [ ] K17. Wersja usługi, która nie startuje, nie przejmuje ruchu.
- [ ] K18. Brak `CUTOUT_SERVICE_URL` zatrzymuje start na produkcji, a w dev daje gotowe zdjęcia surowe.

## 11. Decyzje

| Data | Decyzja | Zatwierdził |
|---|---|---|
| 2026-12-16 | BEN3, osobna usługa Cloud Run, tylko białe tło, obecna korekta kolorów, bez reguły na podstawkę, białe buty oceniane na produkcji ([proba.md](proba.md)) | użytkownik |
| 2026-12-16 | Dev korzysta z usługi w projekcie Google dev, a nie z lokalnego kontenera | użytkownik |
| 2026-12-16 | „Podmień plikiem”: białe tło i kadr 1280 px, a plik przezroczysty dostaje też korektę kolorów | użytkownik |
| 2026-12-16 | Bez „Wytnij ponownie”. Po podmianie „Przywróć automatyczne wycięcie”, po błędzie „Ponów”. Odstępstwo od makiety D | użytkownik |
| 2026-12-16 | Wynik jako JPEG 95 zamiast PNG | użytkownik |
| 2026-12-16 | Lekkie wygładzenie krawędzi (wariant B). Zamyka „do sprawdzenia” z próby | użytkownik |
| 2026-12-16 | Na produkcji usługa wdraża się sama po pushu. Ręczna jest tylko jednorazowa konfiguracja. Zastępuje propozycję ręcznego polecenia przy każdej zmianie | użytkownik |
| 2026-12-16 | Domyślne bez uwag: kod w `services/cutout`, model w obrazie z kopią w Storage, 2 vCPU i 6 GiB, do 5 serwerów, linki na 15 min zamiast dostępu do Storage, powtórki po 1 i 5 min, jeden wiersz na import z małą rozbudową F9, pierwszeństwo ręcznego pliku, zachowanie bez adresu usługi, brak limitu w aplikacji | użytkownik |
| 2026-12-16 | P1. Plik bez przezroczystości mieści się cały, bez przycinania i marginesu | użytkownik |
| 2026-12-16 | P2. Limit 60 megapikseli na zdjęcie | użytkownik |
| 2026-12-16 | P3. Kod aplikacji w module `drafts` i `src/integrations/cutout`, a nie we własnym module. Osobny moduł i `drafts` importowałyby się nawzajem, a tego zabrania architektura | użytkownik |
| 2026-12-16 | Spec i plan wdrożenia zaakceptowane | użytkownik |

## 12. Ryzyka

- **Białe buty.** Model może wyciąć ich jasne części. Pierwszy import białych butów na produkcji trzeba obejrzeć zdjęcie po zdjęciu.
- **Zdjęcia inne niż cały but.** Zbliżeń wkładki, metki albo pudełka nikt nie sprawdzał. Model może zostawić przypadkowy kształt. Naprawia to „Podmień plikiem”.
- **Cloud Run bez pomiaru.** Czas i zimny start to szacunki. Gdy zdjęcie trwa ponad 60 s, zwiększa się moc serwera (4 vCPU, 8 GiB): obróbka powinna być krótsza, a koszt podobny.
- **Młody model.** BEN3 ma ok. 2 tygodnie. Wersja jest przypięta, a planem awaryjnym pozostaje BiRefNet lite.
- **Dwa niezależne wdrożenia.** Jeden push może wdrożyć usługę wcześniej lub później niż aplikację. Dlatego kontrakt zmienia się tylko zgodnie wstecz.
- **Zmiana silnika F9.** Dokładanie elementów dotyka kodu, od którego zależy publikacja ofert. Pisze ją Opus, z testem równoległości i osobnym review.
