# F5. Zdjęcia z AI

Status: **gotowa do implementacji (DoR)**. Zaakceptowana przez użytkownika 2026-12-16, otwartych pytań nie ma.
Makieta: osobnej nie ma (§10). Wzór wyglądu: etap „Zdjęcia” z [makiety D z F1](../F1-wystawianie/mockup/wystawianie-d.html). Różnice względem niej są w §4 i mają pierwszeństwo.
Podział prac: [implementation.md](implementation.md). Zasady do poleceń dla AI: [wzory-polecen.md](wzory-polecen.md). Wdrożenie z gałęzi `feature/F1-wystawianie` (etap 3, pozycja 3F), po scaleniu F1b oraz F2 albo F3, równolegle z F4.

F5 stoi na [F0](../F0-fundament-ai/spec.md) (wywołanie modelu, limity, wersje, pasek), [F1](../F1-wystawianie/spec.md) (wersja robocza, etap Zdjęcia) i [F1b](../F1b-usuwanie-tla/spec.md) (zdjęcia na białym tle). Tu jest tylko to, co F5 dodaje.

## 1. Cel i problem

Zdjęcia butów na nogach użytkownik robi dziś w ChatGPT, dwiema własnymi wtyczkami: przenosi tam zdjęcia, odpowiada na pytania, pobiera wynik i wgrywa go do panelu. F5 robi to w etapie Zdjęcia i samo oznacza wynik jako AI.

Są dwa rodzaje: **miniaturka** (buty na nogach, białe tło) i **zdjęcie w użyciu** (buty na nogach w codziennej scenie). Każde zatwierdza człowiek.

**Czego F5 nie robi:** nie wybiera za użytkownika zdjęć źródłowych, nie ocenia wyniku, nie tworzy zdjęć dla wielu kolorów naraz, nie działa na wystawionych produktach, nie ma ekranu edycji poleceń (F12).

## 2. Rozpoznanie (2026-12-16)

### W kodzie

- **Oznaczanie AI już działa na końcu drogi.** `EditedPhotoSchema` ma `isAiCoCreated`, oferta wysyła na Allegro `aiCoCreatedContent.images`, a sklep pokazuje plakietkę. Dziś zaznacza się to ręcznie. Brakuje tylko przeniesienia znacznika z wersji roboczej (§9).
- Do Google Merchant Center idzie miniaturka i do 10 następnych zdjęć.
- **Silnik F0 nie wysyła rozmiaru ani jakości obrazu**, a dla wersji obrazu zapisuje `output: null`. Po odświeżeniu strony nie wiadomo więc, z jakich zdjęć i danych powstała. F5 to uzupełnia (§5).
- F0 ma jeden miesięczny limit firmy. Osobnego progu dla zdjęć nie ma.
- Teksty limitu w pasku F0 kończą się na „możesz wpisać treść ręcznie”, co przy zdjęciu nie ma sensu.
- „Podmień plikiem” (F1b) kładzie każdy plik na białe tło 1280 × 1280. Zdjęcia w użyciu zrobionego poza panelem nie da się więc wgrać ze sceną.

### Na zewnątrz

| Fakt | Źródło |
|---|---|
| Gateway ma 5 modeli obrazów OpenAI, od `gpt-image-2` do `gpt-image-2.6-sunburst`. Wszystkie spełniają zakaz trenowania na danych, żaden nie ma zerowego przechowywania | docs: ai-gateway.vercel.sh/v1/models |
| Sunburst jest do edycji, w której liczy się dokładność, Flare jest szybszy. Cena ta sama: wyjście 30 USD za 1 mln tokenów | docs: OpenAI |
| Rozmiary własne: boki podzielne przez 16, do 3840 px, proporcje do 1:3. 1280 × 1280 i 1280 × 1920 są dozwolone. Do 16 zdjęć na wejściu | docs: OpenAI |
| Obraz 1280 × 1280 w wysokiej jakości to ok. 2100 tokenów, ok. 0,063 USD | **założenie**, wyliczone z tabel stron trzecich. Mierzy fala 0 |
| OpenAI nie trenuje na danych z API. Zapisy do wykrywania nadużyć trzyma do 30 dni | docs: developers.openai.com/api/docs/guides/your-data |
| Darmowe kredyty Vercel nie obejmują modeli obrazów (403). Zakup kredytów kończy darmowe 5 USD miesięcznie | sprawdzone w F0, [docs](https://vercel.com/docs/ai-gateway/pricing) |
| Allegro wymaga od 2026-08-02 oznaczania zdjęć z AI, także prawdziwego produktu z wirtualnym modelem. Oznaczenie podaje się przy pierwszym dodaniu pliku i nie da się go zmienić | docs: [FAQ](https://help.allegro.com/pl/sell/a/oznaczanie-zdjec-wygenerowanych-lub-zmodyfikowanych-za-pomoca-ai-najczesciej-zadawane-pytania-lLPlveB2RhE), [API](https://developer.allegro.pl/news/oznaczanie-zdjec-ai-ai-act-wdrozylismy-obsluge-pola-images-w-aicocreatedcontent-oraz-zmiany-w-post-sale-images-m0DRDBALPC0) |
| Allegro nakłada na takie zdjęcie znak „AI”, a zasady miniatur zakazują znaków wodnych. Jak to się łączy, Allegro nie wyjaśnia | docs: [zasady zdjęć](https://help.allegro.com/sell/pl/d/zasady-dla-zdjec) |
| Zdjęcie z widoczną twarzą Allegro ukrywa w Katalogu. W galerii oferty jest dozwolone | jak wyżej |
| Google wymaga w pliku metadanych `DigitalSourceType: TrainedAlgorithmicMedia` i zakazuje ich usuwania | docs: [Merchant Center](https://support.google.com/merchants/answer/14743464) |
| Czy pliki z gpt-image mają te metadane, czy rozmiar, jakość i format JPEG przechodzą przez Gateway | nieznane, sprawdza fala 0 |
| Wierność butów na wygenerowanym zdjęciu | nieznana. Ocenia użytkownik na produkcji, bez prób w dev (decyzja) |

## 3. Przepływ

### User stories

- Jako osoba wystawiająca zaznaczam zdjęcia obu boków i podeszwy, klikam „Generuj” i pracuję dalej w innym etapie.
- Porównuję wynik z prawdziwymi zdjęciami, piszę „pokaż podeszwę lewego buta” i przyjmuję poprawkę.
- Przy zdjęciu w użyciu biorę jedną z podpowiedzianych scen albo opisuję własną.
- Dla drugiego koloru dostaję to samo zdjęcie z podmienionymi butami.
- Widzę cenę przed kliknięciem.

### Kroki

1. **Otwarcie okna.** Po ostatnim zdjęciu koloru jest „Dodaj z AI” z przyciskami „Miniaturka” i „Zdjęcie w użyciu”. Przycisk otwiera okno. Samo otwarcie niczego nie generuje.
2. **Dane w oknie:**

| Pole | Miniaturka | W użyciu | Zasady |
|---|---|---|---|
| Zdjęcia buta, 1–4 | tak | tak | Nic nie jest zaznaczone z góry. Podpowiedź: „Najlepiej oba boki i podeszwa.” Wybór z jednego rodzaju przechodzi na drugi w tym samym kolorze. Zdjęć AI nie ma na liście |
| Opis buta, do 200 znaków | tak | tak | Np. „śniegowce damskie EU 36–41”. Wspólny dla modelu. Wypełniony wstępnie z kategorii i rozmiarów, gdy są już znane. Z niego AI dobiera osobę. Wymagany |
| To samo ujęcie co w kolorze … | – | gdy inny kolor ma przyjęte zdjęcie w użyciu | Domyślnie włączone. Chowa scenę i format |
| Scena, do 500 znaków | – | tak | Zwykłe pole. „Zaproponuj sceny” daje 2–3 propozycje, jedna z dopiskiem „Polecana”. Kliknięta wpisuje się w pole i można ją zmienić. Wymagana |
| Format | zawsze kwadrat | kwadrat albo pion | Kwadrat: od pasa w dół, bez twarzy (domyślny). Pion 2:3: cała sylwetka z twarzą, z uwagą „Allegro ukrywa zdjęcia z twarzą w Katalogu.” |

3. **Generowanie** trwa zwykle poniżej minuty, najwyżej 3 minuty. Okno można zamknąć. Na końcu zdjęć koloru jest kafelek „Tworzę: miniaturka”.
4. **Wynik** to kafelek „Do akceptacji”. Okno pokazuje obok siebie wybrane zdjęcia buta i propozycję, oba w powiększeniu, z tekstem „Sprawdź, czy kolor, podeszwa i szczegóły buta są takie same jak na oryginale.”
5. **Poprawka:** „Co poprawić?” zmienia wskazany element, resztę zachowuje. „Generuj ponownie” robi nowe zdjęcie od zera z danych w oknie. Poprzednie wersje zostają pod przełącznikiem.
6. **Przyjęcie:** „Akceptuj i ustaw jako pierwsze” (miniaturka) albo „Akceptuj” (w użyciu, na koniec). Powiadomienie ma „Cofnij”.

### Zasady

- **Wierność buta jest ważniejsza od sceny.** Kształt, kolor, faktura, zapięcia i podeszwa jak na zdjęciach, prawidłowa para lewy i prawy, różnice między bokami zachowane.
- **Miniaturka:** białe tło, delikatny cień, bez rekwizytów. Ciasny kadr, buty na większości szerokości, przynajmniej jeden bok dobrze widoczny. Pozę dobiera AI.
- **W użyciu:** buty czyste, naturalne ułożenie nóg eksponujące buty, żadnych scen sugerujących niepotwierdzone cechy (np. stanie w wodzie).
- **Oba:** naturalna poza, stonowane ubranie do sezonu, bez napisów, ramek i znaków wodnych.
- **Najwyżej jedno zdjęcie AI każdego rodzaju na kolor.** Przyjęcie innej wersji zastępuje poprzednią w tym samym miejscu.
- **Oznaczenie AI jest automatyczne** i nie da się go wyłączyć. Zdjęcie AI nie ma „Podmień plikiem”, bo inny plik miałby to samo, nieprawdziwe oznaczenie.
- **Usuwanie i kolejność.** Przyjęte zdjęcie AI usuwa się, przestawia i przenosi do innego koloru tak samo jak każde inne, z „Cofnij” (F1). Usunięcie nie kasuje propozycji: zdjęcie można przyjąć znowu bez płacenia.
- **Przycisk zależy od karty, nie od historii.** Jeśli pokazanej wersji nie ma wśród zdjęć koloru (bo ktoś ją usunął albo cofnął przyjęcie), można ją przyjąć znowu.
- **Propozycja nie blokuje „Gotowe”** i nie trafia do oferty. Przy „Gotowe” jest „Niezaakceptowane zdjęcia AI (1) nie trafią do oferty.”
- **To samo ujęcie** używa przyjętego zdjęcia z innego koloru jako wzoru i zmienia tylko buty. Przy kilku wzorach bierze pierwszy kolor z karty. Działa tylko między kolorami tej samej wersji roboczej: nowy kolor wystawionego modelu nie widzi zdjęć z produktu.
- **Numery zdjęć.** Miniaturka na pierwszym miejscu przesuwa numery używane w opisie. Gdy opis już używa zdjęć, działa przypomnienie z F1. Gdy miniaturkę AI ma tylko część kolorów: „Miniaturkę ma 1 z 3 kolorów. Te same numery w opisie będą pokazywać różne ujęcia.”
- **Gdzie działa:** w nowym modelu i w nowym kolorze wystawionego modelu. Nie ma go w poprawce po publikacji ani w edycji wystawionego produktu.
- **Blokada.** Generować i przyjmować może tylko osoba, która edytuje model. Inni widzą przyjęte zdjęcia, bez propozycji.

## 4. Stany i ekran

### Różnice względem makiety D

| Miejsce | Makieta D | F5 |
|---|---|---|
| „Miniaturka”, „Zdjęcie w użyciu” | od razu tworzą zdjęcie | otwierają okno z danymi i ceną |
| Okno | „Oryginał / Propozycja” | do tego wybór zdjęć, opis buta, scena, format, to samo ujęcie |
| Cena | brak | „ok. 0,11 USD” przy „Generuj” i „Generuj ponownie”. „Popraw” kosztuje podobnie i stoi obok |
| Wersje, błąd, limit | brak | jak w pasku F0 |
| „Odrzuć” | jest | nie ma. Propozycja zostaje małym kafelkiem i znika sama po 30 dniach |
| Niezaakceptowana propozycja | blokuje „Gotowe” | nie blokuje |
| Zdjęcie AI | jak inne | bez „Podmień plikiem”. Usuwanie, kolejność i przenoszenie bez zmian |

Okno: po lewej zdjęcia buta do zaznaczenia, po prawej propozycja, pod nimi pola i pasek F0. Na 1280 px wszystko oprócz pól mieści się bez przewijania.

### Stany

| Stan | Kafelek | Okno |
|---|---|---|
| Brak | „Dodaj z AI” | puste miejsce na propozycję, „Generuj, ok. 0,11 USD” |
| Brak gotowych zdjęć w kolorze | przyciski nieaktywne, „Poczekaj, aż tło zniknie z co najmniej jednego zdjęcia.” | – |
| Brakuje danych | – | „Generuj” nieaktywne, obok brak: „Zaznacz zdjęcia buta.”, „Wpisz, jakie to buty.”, „Opisz scenę.” |
| Generowanie, poprawka | „Tworzę: miniaturka” | poprzednia wersja wyszarzona, pola nieaktywne |
| Propozycja | „Do akceptacji”, podgląd | porównanie, przycisk akceptacji, „Co poprawić?”, „Generuj ponownie” |
| Przyjęte | zwykłe zdjęcie ze znacznikiem „AI”. Kliknięcie otwiera to samo okno | „Zaakceptowano 14:02, Anna”, „Generuj ponownie” |
| Błąd | „Nie udało się” i „Anuluj”. „Anuluj” zamyka błąd: wraca poprzedni stan, bez wersji „Dodaj z AI” | „Nie udało się wygenerować zdjęcia. Spróbuj ponownie.” Dane w oknie zostają do „Anuluj” |
| Limit zdjęć (35 USD) | przyciski otwierają okno | „Budżet na zdjęcia AI jest wykorzystany. Odnowi się 1 stycznia. Teksty AI działają dalej.” |
| Limit firmy (50 USD) | jak wyżej | „Miesięczny budżet AI jest wykorzystany. Odnowi się 1 stycznia.” |
| Limit osoby | jak wyżej | „Twój dzienny limit AI jest wykorzystany. Odnowi się o północy.” |
| Od 80% budżetu zdjęć (28 USD) | – | „Budżet na zdjęcia AI na grudzień: zostało 6,80 USD.” |
| Cudza blokada, poprawka po publikacji | bez „Dodaj z AI” i propozycji | zwykłe okno zdjęcia |

**Sceny** mają pod polem własny pasek AI z F0 (wersje, „Co poprawić?”, „Generuj ponownie”, błąd i limit), a propozycje to pola jednokrotnego wyboru. Nie zatrzymują generowania.

- Przy limicie wcześniejsze wersje nadal da się przyjąć.
- Po odświeżeniu strony okno odtwarza dane z pokazanej wersji. Dane wpisane, ale jeszcze niewysłane, przepadają. Po błędzie pierwszej próby także.
- Usunięcie zdjęcia użytego do wersji nie usuwa wersji. „Popraw” odmawia wtedy: „Usunięto zdjęcie, z którego powstała ta wersja. Zaznacz zdjęcia i wygeneruj od nowa.”
- Usunięcie koloru w trakcie: wynik nie ma gdzie się pokazać, koszt jest w dzienniku.
- Klawiatura: zdjęcia to pola wyboru z nazwą „Zdjęcie 3”, sceny i format to pola jednokrotnego wyboru. Po przyjęciu okno się zamyka, a fokus wraca na kafelek. Koniec generowania ogłasza pasek F0.

**Częściowa porażka:** miniaturka i zdjęcie w użyciu to osobne wywołania, każde z własnym stanem. Gdy przyjęcie utworzy plik, ale zapis etapu się nie uda, zdjęcia nie ma w kolorze, a przycisk działa ponownie bez drugiego pliku.

**Akcje grupowe:** brak. Generowanie zostaje przy zdjęciu ([AGENTS.md](../../AGENTS.md) §6).

## 5. Dane

Nowych kolekcji i kluczy Redis nie ma.

| Gdzie | Co |
|---|---|
| Firestore `aiProposals/draft_{draftId}_photo_{colorId}_{thumb\|use}` | wersje zdjęcia (F0). W `output` dane, z których powstało |
| Firestore `aiProposals/draft_{draftId}_scenes` | propozycje scen, wspólne dla kolorów |
| Storage `ai-proposals/…` | obrazy propozycji (F0), prywatne, znikają po 40 dniach |
| Firestore `draftPhotos/{id}` | przyjęte zdjęcie, z nowym polem `ai`. Bez `rawPath` |
| Storage `drafts/…` | plik przyjętego zdjęcia, do usunięcia razem z wersją roboczą |
| Firestore `productDrafts` | `colors[].photoIds`, zapisane autozapisem etapu |

```ts
const PhotoKind = z.enum(["thumb", "use"]);
const PhotoFormat = z.enum(["square", "portrait"]);       // 1280 × 1280, 1280 × 1920

// Z przeglądarki. Przy `fix` serwer bierze dane z zapisanej wersji, a nie stąd.
const PhotoRequest = z.object({
  photoIds: z.array(z.string()).min(1).max(4),
  shoe: z.string().trim().min(1).max(200),
  scene: z.string().trim().max(500),                      // "" przy miniaturce i tym samym ujęciu
  format: PhotoFormat,                                    // miniaturka zawsze "square"
  basePhotoId: z.string().nullable(),                     // to samo ujęcie: przyjęte zdjęcie innego koloru
});
// Zapisane w `output` wersji: PhotoRequest. Ekran odtwarza z niego okno.

// Wejście zlecenia, budowane na serwerze.
type PhotoInput = { request: PhotoRequest; images: string[]; baseImage: string | null };

const ScenesAnswer = z.object({
  scenes: z.array(z.string()).min(2).max(3),
  recommended: z.number().int(),                          // pozycja na liście, sprawdza `check`
});

// Nowe pole DraftPhoto (F1 K2). Jego obecność znaczy: zdjęcie z AI.
ai: z.object({ kind: PhotoKind, format: PhotoFormat }).optional(),
```

- **Identyfikator przyjętego zdjęcia** powstaje z klucza propozycji, numeru i czasu utworzenia wersji. Ten sam klik dwa razy daje to samo zdjęcie. Sam numer nie wystarcza, bo po 30 dniach liczy się od nowa.
- **Pliki wejściowe:** używana wersja wybranego zdjęcia (po F1b: JPEG 1280 × 1280). Gdy używane jest surowe zdjęcie, idzie jego podgląd 1024 px, bo surowe może mieć 30 MB.
- **Plik wynikowy:** JPEG. Przy przyjęciu kopiowany bez zmiany obrazu. Gdy nie ma metadanych wymaganych przez Google, kod je dopisuje, bez ponownej kompresji. `thumbPath` wskazuje ten sam plik.
- **Przyjęcie** po kolei: plik i `draftPhotos` → zapis `photoIds` zwykłym autozapisem → `markProposalAccepted`. Każdy krok można powtórzyć. Gdy ostatni się nie uda, zdjęcie jest w karcie, a ekran pokazuje je jako przyjęte.

### Zmiany w silniku F0

| Co | Dlaczego |
|---|---|
| model obrazu ma w konfiguracji `quality` i dwie ceny: `perImage` (najwyższa, do rezerwacji) i `typicalPerImage` (przy przycisku) | model i jakość zmienia się w jednym miejscu |
| zadanie obrazu ma `size(input)` i `record(input)`. Wynik `record` trafia do `output` wersji | format i odtworzenie okna |
| rozszerzenie pliku według typu obrazu | JPEG zamiast PNG |
| `AI_LIMITS.imagesMonthUsd: 35`. Zadanie obrazu odmawia, gdy **całe** wydatki AI z rezerwacjami przekroczyłyby 35 USD. Nowy powód `IMAGES` i pola w `AiLimits` | próg bez drugiego licznika |
| pasek zna odmianę dla zdjęć i jej teksty z §4 | obecne mówią o wpisywaniu treści |

Zadania tekstowe działają bez zmian.

## 6. Wywołania zewnętrzne i koszty

| Wywołanie | Model | Koszt |
|---|---|---|
| zdjęcie, poprawka, to samo ujęcie | `openai/gpt-image-2.6-sunburst`, wysoka jakość, bez zapasowego | ok. 0,11 USD (kwadrat, 3 zdjęcia), pion ok. 0,13 USD |
| sceny | `openai/gpt-6-luna`, zapasowy `anthropic/claude-haiku-5.5` | poniżej 0,01 USD |

To szacunki. Fala 0 mierzy prawdziwy koszt i wpisuje go do konfiguracji.

**Budżet** 50 USD miesięcznie na całe AI, zdjęcia stają przy 35 USD łącznych wydatków. Po odjęciu tekstów zostaje **ok. 190–240 zdjęć miesięcznie razem z poprawkami**. Przy dwóch zdjęciach na kolor i dwóch próbach na zdjęcie to ok. 47–60 kolorów. Przy 30 modelach miesięcznie po 2 kolory budżet wystarcza więc na styk. Dzienny limit osoby 5 USD to ok. 45 zdjęć.

**Bez modelu zapasowego i bez ponowień:** zapasowy byłby u tego samego dostawcy, a każda próba jest płatna. Jeden klik to jedna opłata, także gdy wynik jest zły.

**Zdjęcia opuszczają firmę:** wybrane zdjęcia, także niewystawionych butów, idą przez Vercel do OpenAI. Danych osób nie ma.

## 7. AI

| Zadanie | Klucz modelu | Limit czasu |
|---|---|---|
| `F5.thumbnail` | `photos` | 3 min |
| `F5.inUse` | `photos` | 3 min |
| `F5.sameShot` | `photos` | 3 min |
| `F5.scenes` | `photoScenes` | 60 s, 2000 tokenów |

- Polecenia powstają z [wzory-polecen.md](wzory-polecen.md) i zasad z §3. Stały `system` ma układ z [F12](../F12-instrukcje-ai/spec.md) §3: w `_FIXED` wierność buta, prawidłowa para, białe tło miniaturki, format i zakaz scen sugerujących niepotwierdzone cechy, w `_RULES` poza, ubranie, światło i nastrój. Dane są osobno w `build`. Po F12 zasady są w panelu: obszar „Zdjęcia”, pole „Miniaturka” dla `F5.thumbnail` i „Zdjęcie w użyciu” dla `F5.inUse`, `F5.sameShot` i `F5.scenes` (F12 §4.2). Przepina je koordynator F12.
- Polecenie mówi, który obraz jest czym: najpierw wzór ujęcia (gdy jest), potem zdjęcia buta, na końcu poprzednia wersja (dodaje ją F0). Nie mówi, który bok jest który: AI rozpoznaje to samo.
- Przy poprawce zdjęcia buta idą jeszcze raz, żeby but nie oddalał się od oryginału z każdą poprawką.
- Opis buta i scena to polecenie użytkownika. Dane z katalogu idą przez `untrusted`.
- `F5.scenes` dostaje opis buta, podglądy wybranych zdjęć i dzisiejszą datę (Europe/Warsaw). Każda scena to jedno zdanie do 200 znaków z miejscem i pozą. Porę roku AI ustala najpierw z buta, a but na kilka pór pokazuje w porze dzisiejszej albo najbliższej nadchodzącej. Gdy pasują dwie pory (np. koniec października), sceny je mieszają, a polecana jest w lepiej pasującej. Każda scena nazywa swoją porę wprost. Pora z polecenia poprawki wygrywa.
- `zeroDataRetention: false`. Testy promptów według F0 §7.2.

## 8. Kryteria akceptacji

**Generowanie**
- [ ] K1. Otwarcie okna nie woła modelu. „Generuj” i „Generuj ponownie” mają cenę.
- [ ] K2. Do modelu idą tylko zaznaczone zdjęcia (1–4) tego koloru, gotowe i nie z AI. Serwer odrzuca inne, także przy żądaniu wprost.
- [ ] K3. Rozmiar i jakość docierają do Gateway: kwadrat 1280 × 1280, pion 1280 × 1920. Zmiana modelu lub jakości to zmiana samej konfiguracji.
- [ ] K4. Podwójne kliknięcie daje jedno wywołanie.
- [ ] K5. „Zaproponuj sceny” daje 2–3 sceny z jedną poleconą, a kliknięta wpisuje się w pole. Błąd scen nie zatrzymuje generowania.
- [ ] K6. „To samo ujęcie” wysyła przyjęte zdjęcie innego koloru jako pierwszy obraz i używa jego formatu. Nie pojawia się przy miniaturce ani bez wzoru.
- [ ] K7. „Popraw” używa danych pokazanej wersji, także gdy w oknie zmieniono już pola. Po usunięciu użytego zdjęcia odmawia tekstem z §4 bez wywołania modelu.

**Przyjęcie**
- [ ] K8. Samo generowanie nie zmienia `productDrafts` ani `draftPhotos`. Propozycja nie trafia do oferty i nie blokuje „Gotowe”.
- [ ] K9. Miniaturka trafia na pierwsze miejsce, zdjęcie w użyciu na koniec. Inna wersja zastępuje poprzednią w jej miejscu. „Cofnij” przywraca poprzedni stan.
- [ ] K10. Powtórzone przyjęcie, także po nieudanym zapisie etapu, nie tworzy drugiego zdjęcia.
- [ ] K11. Przyjęte zdjęcie ma znacznik AI, który po wystawieniu jest w `isAiCoCreated` i w żądaniu do Allegro. Zdjęcie AI nie ma „Podmień plikiem”, ale da się je usunąć i cofnąć usunięcie.
- [ ] K12. Plik przyjętego zdjęcia ma metadane `TrainedAlgorithmicMedia`.
- [ ] K13. Po odświeżeniu widać te same wersje, a okno ma ich zdjęcia, opis, scenę i format.

**Limity i dostęp**
- [ ] K14. Zdjęcie odmawia, gdy łączne wydatki AI przekroczyłyby 35 USD. Zadanie tekstowe działa wtedy dalej, aż do 50 USD. Dwa równoczesne zdjęcia nie przekraczają progu razem.
- [ ] K15. Każdy stan limitu ma tekst z §4, a wcześniejsze wersje da się przyjąć.
- [ ] K16. Osoba, która nie edytuje modelu, nie może generować ani przyjąć, także wprost na serwer. Poprawka po publikacji nie ma F5.
- [ ] K17. Etap Zdjęcia da się skończyć bez AI i podczas jego awarii.

## 9. Zarys implementacji

| Miejsce | Co |
|---|---|
| `src/integrations/ai/client.ts`, `src/server/ai/*`, `src/modules/ai` (pasek, teksty) | zmiany silnika z §5 |
| `src/modules/drafts/photoProposal.ts` | schematy, klucze, identyfikator zdjęcia, miejsce zdjęcia w kolorze |
| `src/modules/drafts/server/photoAi.ts` | zadania, zlecenie, przyjęcie |
| `src/lib/aiImageMetadata.ts` | odczyt i dopisanie metadanych, tylko jeśli fala 0 wykaże brak |
| `src/modules/drafts/components/stages/photos-ai/` | kafelki i okno, osadzone w miejscu na AI w `PhotosStage.tsx` |

**Czego F5 potrzebuje od innych:**

| Od kogo | Co |
|---|---|
| F1 K2 | pole `ai` w `DraftPhoto` i usługa, która tworzy zdjęcie AI (§5). Dziś jest tylko dodanie wersji do istniejącego |
| F1 K2 | `publishDraft` ustawia `isAiCoCreated: true` dla zdjęcia z polem `ai` i kopiuje plik bez przetwarzania |
| F1 K2 | zdjęcie z polem `ai` nie ma „Podmień plikiem”, a „Gotowe” nie patrzy na propozycje |
| F1 K2 | strona karty czyta `getProposals` dla kluczy z §5. `colorId` i `draftId` ze znaków `A-Za-z0-9_-` |
| F1 K2 | w miejscu na AI jest już „Wgraj gotowe” dla zdjęć zrobionych poza panelem (F1 §2, decyzja z 2026-12-16). Tworzy zdjęcie z tym samym polem `ai`. F5 dokłada swoje przyciski obok i go nie usuwa |
| F1b | pomija zdjęcia AI. Jest już w jego planie |
| F12 | nie zmienia pól `AiImageTask` z §5 bez uzgodnienia |

## 10. Decyzje i otwarte pytania

| Data | Decyzja | Zatwierdził |
|---|---|---|
| 2026-12-16 | Start z modelem obrazów OpenAI przez AI Gateway, zmienianym w konfiguracji. Bez porównania modeli i bez prób jakości w dev, jakość ocenia użytkownik na produkcji | użytkownik |
| 2026-12-16 | Wybrane zdjęcia, także niewystawionych butów, idą przy każdym „Generuj” przez Vercel do OpenAI (bez trenowania, do 30 dni w zapisach nadużyć) | użytkownik |
| 2026-12-16 | Budżet 50 USD na całe AI, zdjęcia stają przy 35 USD łącznie. Potwierdzone po wzroście kosztu do ok. 0,11 USD za zdjęcie. Zastępuje wcześniejsze „najwyżej ok. 0,10 USD” | użytkownik |
| 2026-12-16 | Miniaturka AI zostaje mimo niejasnych zasad Allegro o znaku wodnym: użytkownik ma już takie oferty | użytkownik |
| 2026-12-16 | Najpierw okno z danymi i ceną, generowanie dopiero po „Generuj” | użytkownik |
| 2026-12-16 | Zdjęcia źródłowe wybiera użytkownik, 1–4, nic nie jest zaznaczone z góry | użytkownik |
| 2026-12-16 | Zasady obu rodzajów z wtyczek: miniaturka na nogach i białym tle, sceny z rekomendacją, dwa formaty, to samo ujęcie dla kolejnego koloru | użytkownik |
| 2026-12-16 | 1280 px i wysoka jakość, AI nie ocenia wyniku, bez modelu piszącego polecenie | użytkownik |
| 2026-12-16 | Jedno zdjęcie każdego rodzaju na kolor, zastępowanie z „Cofnij”, bez „Odrzuć”, propozycja nie blokuje „Gotowe”, oznaczenie AI zawsze, bez osobnej makiety | użytkownik |
| 2026-12-16 | Płatne kredyty kupuje użytkownik przy starcie wdrożenia | użytkownik |
| 2026-12-16 | Model `openai/gpt-image-2.6-sunburst`, bez zapasowego | użytkownik |
| 2026-12-16 | Zdjęcie AI bez „Podmień plikiem”, usuwane jak każde inne. Nieprzyjętej propozycji nie da się usunąć, znika po 30 dniach | użytkownik |
| 2026-12-16 | „To samo ujęcie” tylko między kolorami jednej wersji roboczej | użytkownik |
| 2026-12-16 | Pion ok. 0,13 USD, a przy przycisku jedna cena „ok. 0,11 USD” | użytkownik |
| 2026-12-16 | Treść obu wtyczek w publicznym repozytorium (`wzory-polecen.md`) | użytkownik |
| 2026-12-17 | Kredytów AI Gateway nie ma: warunek 6 z `implementation.md` §1 zostaje niespełniony. Praca, testy i V1 na udawanym Gateway, bez płatnej próby z fali 0 i bez żadnego wywołania prawdziwego modelu obrazów. Zastępuje decyzję o zakupie kredytów przy starcie | użytkownik |
| 2026-12-17 | Scalenie do `feature/F1-wystawianie` bez próby z prawdziwym modelem. Pierwszą prawdziwą próbę robi użytkownik na produkcji po wdrożeniu. Rozmiar, jakość, format i koszt ustawione według dokumentacji i cennika z zapasem 20%, niepotwierdzone wartości opisuje `tech-notes.md` §5. Kod działa także, gdy model zwróci PNG albo inny rozmiar | użytkownik |
| 2026-12-17 | Odczyt plików `ai-proposals/` i `drafts/` po samej ścieżce był przyjęty, ale tego samego dnia reguły Storage zawężono do `products/`, więc pliki F5 są dostępne tylko podpisanymi linkami | użytkownik |
| 2026-12-17 | Nieudane wywołanie zdjęcia kosztuje w liczniku całą rezerwację (0,20 USD), jak w F0 | użytkownik |
| 2026-12-17 | Po usunięciu przyjętego zdjęcia AI wersja wraca jako „Do akceptacji” na 30 dni, do ponownego przyjęcia bez płacenia | użytkownik |
| 2026-12-17 | Kafelek „Nie udało się” ma „Anuluj”: błąd znika, wraca poprzedni stan (bez wersji „Dodaj z AI”). Silnik F0 dostaje wspólną funkcję zamknięcia błędu | użytkownik (odbiór) |
| 2026-12-18 | Sceny: pasek AI z poprawką jak przy innych propozycjach, data w poleceniu, pora roku z buta, a dla butów na kilka pór obecna albo nadchodząca. Z przykładu scen usunięty „jesienny” spacer. Przy dwóch pasujących porach sceny je mieszają | użytkownik |
| 2026-12-18 | Każde zdjęcie: kadr nie przycina żadnego buta, ale jeden but albo noga może częściowo zasłaniać drugi. Bez wymogu pełnej widoczności i bez zakazu skrzyżowań nóg. Sceny nic nie mówią o widoczności butów. Zdjęcie w użyciu: naturalne ułożenie nóg eksponujące buty | użytkownik |

Otwartych pytań nie ma. Niewiadome techniczne rozstrzyga fala 0.

### Ryzyka

| Ryzyko | Co z tym robimy |
|---|---|
| **But na zdjęciu różni się od prawdziwego.** Skutek to zwroty i reklamacje „niezgodne z opisem” | porównanie obok siebie i przyjęcie przez człowieka. Automatycznej kontroli nie ma |
| Allegro uzna znak „AI” na miniaturce za znak wodny. Ostrzeżenie za miniaturkę blokuje status Super Sprzedawcy | zaakceptowane przez użytkownika. Zmiana kolejności zdjęć naprawia ofertę |
| Koszt jest wyższy od szacunku | fala 0 mierzy. Powyżej 0,15 USD pytanie do użytkownika |
| OpenAI odmawia zdjęć z dziećmi (obuwie dziecięce) | nieznane, wyjdzie przy użyciu. Użytkownik widzi błąd, odmowa przed generowaniem zwykle nic nie kosztuje |
| Dopisanie metadanych unieważni podpis C2PA w pliku | tylko gdy brakuje pola wymaganego przez Google |
| Model zostanie wyłączony | zmiana konfiguracji i ponowny pomiar |
