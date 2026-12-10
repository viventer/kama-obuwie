# kama-obuwie: nowa wersja

Status: **zaakceptowany 2026-12-09**. Plan jest żywy: projekt UX może go mocno zmienić, ale każdą zmianę zatwierdza użytkownik (§9, [AGENTS.md](AGENTS.md) §1). Aktualny stan prac: [HANDOFF.md](HANDOFF.md).

## 1. Cele

1. **Krótszy czas wystawienia modelu** od zdjęć do opublikowanych ofert, przy tej samej lub lepszej jakości ofert.
2. **AI jako asystent w formularzu**, bez kopiowania między czatem a panelem. AI proponuje, człowiek zatwierdza.
3. **Wiele osób naraz**, każda przy swoim etapie, bez nadpisywania sobie pracy.
4. **Fundament pod kolejne automatyzacje Allegro** (wyróżnienia, zestawy wielowariantowe) bez przebudowy.

Bez zmian: sklep od strony klienta (jedyny wyjątek: strona produktu nie otwiera domyślnie koloru z samymi zerami). Panel działa na komputerze, nie musi działać na telefonie.

## 2. Zasady produktowe

- Każdy wynik AI to propozycja. Do zapisu lub publikacji trafia dopiero po akceptacji człowieka.
- Brak ogólnego czatu z AI. Tylko akcje przy polach: wygeneruj, popraw promptem, wygeneruj ponownie, zaakceptuj.
- Parametry: najpierw dane z Allegro. AI wybiera wartości tylko z list Allegro i nie tworzy własnych.
- AI ma limity per użytkownik (zapytania, tokeny) i globalny budżet **$50/miesiąc** z twardą blokadą.
- Usuwanie tła to zwykły algorytm, nie generatywne AI. Każde wycięte zdjęcie można podmienić ręcznie.

## 3. Pojęcia

```
Model (marka + kod producenta)     opis, parametry wspólne, kategoria, tabela rozmiarów
 └─ Wariant kolorystyczny          kolor, tytuł, zdjęcia (surowe → wycięte → ręczna podmiana → AI), produkt w katalogu Allegro
     └─ Oferta (rozmiar)           rozmiar, cena, stan, EAN
```

AI generuje opis raz na model (zmienna `kolor` w opisie), tytuł per wariant, zdjęcia per wariant. Skala: 20–30 modeli miesięcznie, każdy to kilkanaście do kilkudziesięciu ofert.

## 4. Sposób pracy

1. **Faza A: refaktor i projekt równolegle.** Refaktor kończy się według `docs/refactor/PLAN.md`. W tym czasie powstają specyfikacje (`features/<ID>/spec.md`) i makiety UX (HTML/CSS/JS, warianty A/B/C/D, podgląd na `http://localhost:4200`, zobacz [mockups.md](mockups.md)). Kod aplikacji nie jest ruszany.
2. **Faza B: implementacja** ze specyfikacji i wybranego wariantu makiety. Worktree per funkcja. Agenci implementują, testują i weryfikują się nawzajem według [AGENTS.md](AGENTS.md). Użytkownik akceptuje wynik.
3. **Wydania:** co poniedziałek trafia to, co zostało zamknięte i zweryfikowane w danym tygodniu.

## 5. Funkcje

### F1. Nowy proces wystawiania

**User stories:**
- Jako osoba od zdjęć wgrywam surowe zdjęcia całej sesji naraz. System dzieli je na grupy po czasie wykonania (EXIF). Poprawiam grupy (scal, podziel, przenieś zdjęcie) i łączę je w modele albo dołączam do istniejących modeli (nowy kolor).
- Jako osoba wystawiająca widzę listę wersji roboczych z informacją, czego brakuje w każdym etapie, i filtruję to, co czeka na mój etap.
- Jako osoba wystawiająca otwieram kilka modeli w kartach i przełączam się między nimi. Wewnątrz karty swobodnie przechodzę między etapami.
- Nie tracę pracy: każda zmiana zapisuje się automatycznie.
- Widzę, kto edytuje dany etap, i nie nadpisuję jego pracy.
- Po publikacji karta się zamyka, a model ma utworzone produkty w katalogu Allegro i oferty.

**Przepływ** (szczegóły: [spec F1](features/F1-wystawianie/spec.md)):
1. Import zdjęć przez przeciągnięcie lub wybór plików. Usuwanie tła startuje od razu.
2. Grupowanie po czasie wykonania (bez AI), na surowych zdjęciach.
3. Grupy (warianty kolorystyczne) łączone w modele: marka i kod producenta dla modelu, kolor dla grupy.
4. Utworzenie wersji roboczych.
5. Lista wersji roboczych.
6. Karta modelu z etapami: Zdjęcia, Dane podstawowe, Parametry, Tytuł, Opis, Wystawienie. Pierwsze pięć kończy przycisk „Gotowe”.
7. Publikacja wszystkich kolorów i kanałów naraz.

Tylko obuwie. Akcesoria poza tą wersją.

**Szkic implementacji:**
- Moduł wersji roboczych w `src/modules/*`, wersje robocze w Firestore.
- Każdy etap zapisuje tylko swoje pola. Autozapis z opóźnieniem.
- Blokada etapu w Redis z TTL. Otwarte karty zapamiętane per użytkownik.
- Zdjęcia w Storage.
- Publikacja:
  - walidacja,
  - produkt w katalogu Allegro per wariant,
  - oferty per rozmiar,
  - wszystko przez serwis z obsługą częściowej porażki.
- Migracja produktów z obecnych `creationStage`.

### F1b. Usuwanie tła

- **Story:** zdjęcia po imporcie same się wycinają. Złe wycięcie podmieniam własnym plikiem wyciętym ręcznie.
- **Implementacja:**
  - nowy kod w TS (obecny skrypt w Pythonie nie jest bazą) jako job w tle (QStash),
  - technika (model ONNX na otwartej licencji albo płatne API) do wyboru w spec po porównaniu na naszych zdjęciach,
  - wersje zdjęcia: surowe, wycięte automatycznie, podmienione.

### F0. Fundament AI (techniczny, bez osobnego ekranu)

- Vercel AI SDK i AI Gateway, modele w konfiguracji.
- Limity per użytkownik i globalny budżet miesięczny w Redis, dziennik użycia i kosztów w Firestore.
- Wspólny wzorzec „propozycja AI”: komponent i serwis o stanach brak, generowanie, propozycja, poprawka, zaakceptowane, błąd, limit, z historią wersji propozycji.
- Kontekst z podobnych ofert: zapytanie po kategorii i marce, bez wyszukiwania wektorowego.
- Prompty wersjonowane w kodzie.

### F2. Parametry z AI

- **Story:** po wpisaniu podstawowych danych AI uzupełnia parametry, pyta o brakujące wymagane i sugeruje opcjonalne.
- **Implementacja:**
  - parametry kategorii z API Allegro,
  - odpowiedź modelu walidowana schematem Zod budowanym z list wartości Allegro, więc wartość spoza listy jest niemożliwa,
  - pola tekstowe i liczbowe AI tylko proponuje na podstawie danych użytkownika.

### F3. Tytuły z AI

- **Story:** AI proponuje kilka tytułów i słowa kluczowe na podstawie podobnych ofert. Wybieram lub poprawiam.
- **Implementacja:** tytuł per wariant, kopiowany do pozostałych wariantów z podmianą nazwy koloru, limit długości tytułu Allegro walidowany w kodzie.

### F4. Opisy z AI

- **Story:** generuję cały opis albo pojedyncze sekcje, z gotowego polecenia (opis sprzedażowy, specyfikacja, zalety) albo z własnego. Opis mogę też zaimportować z innego modelu. Każdą sekcję akceptuję, poprawiam promptem lub generuję ponownie.
- **Implementacja:**
  - gotowe polecenia w kodzie, bez ekranu edycji i bez schematów opisu,
  - wynik w obecnej strukturze `DescriptionRow` ze zmienną `kolor`,
  - kontekst z opisów podobnych ofert.

### F5. Zdjęcia z AI

- **Story:** dla wariantu generuję zdjęcie w użyciu i opcjonalnie miniaturę. Domyślnie 0–2 zdjęcia AI na wariant, można wygenerować więcej. Porównuję wynik z oryginałem, poprawiam promptem i akceptuję.
- **Implementacja:** generowanie na podstawie wyciętych zdjęć wariantu, koszt widoczny przy akcji, zaakceptowane zdjęcie dołącza do zdjęć wariantu.

## 6. Kolejność i szacunki

Szacunki są orientacyjne. Wąskim gardłem jest czas użytkownika, nie agentów.

| Etap | Projekt: czas użytkownika | Implementacja: agenci | Implementacja: czas użytkownika |
|---|---|---|---|
| P0 infrastruktura makiet | 0,5 h | 1–2 h | — |
| F1 nowy proces wystawiania | 4–6 h | 12–18 h | 3–4 h |
| F1b usuwanie tła | 0,5 h | 3–5 h | 1 h |
| F0 fundament AI | 1 h | 4–6 h | 1 h |
| F2 parametry | 1–2 h | 4–6 h | 1–2 h |
| F3 tytuły | 0,5–1 h | 2–3 h | 0,5 h |
| F4 opisy | 1–2 h | 5–7 h | 1–2 h |
| F5 zdjęcia AI | 1 h | 4–6 h | 1–2 h |
| **Razem** | **~10–14 h** | **~35–53 h** | **~9–13 h** |

**Makiety:** P0, potem F1 (cały przepływ z miejscami na AI), potem szczegóły F2–F5.

**Implementacja:**
1. F1, F0 i F1b równolegle.
2. Potem F2, F3 i F4 równolegle.
3. Na końcu F5.

## 7. Później (poza tą wersją)

Zestawy wielowariantowe, wyróżnienia Allegro, pozostała automatyzacja Allegro.

## 8. Ryzyka i otwarte pytania

- Publikacja z tworzeniem produktu w katalogu Allegro to najmniej przewidywalna część (walidacja Allegro, parametry produktu i oferty).
- Usuwanie tła: jakość do porównania przed wyborem techniki, licencje bibliotek do sprawdzenia (np. AGPL).
- **Model do zdjęć AI nieustalony.** Dziś zdjęcia powstają w ChatGPT (domyślnie model „6.2 Sol”, w trudnych przypadkach „6.2 Astra”), ale nie wiadomo, który model obrazów jest pod spodem. W spec F5: wybór modelu dostępnego w AI Gateway, porównanie jakości z obecnymi zdjęciami, koszt na zdjęcie i weryfikacja, że mieści się w budżecie.
- Zgodność zdjęć AI z produktem: obowiązkowe porównanie z oryginałem przed akceptacją.

## 9. Zmiany planu

Każda zmiana zakresu, przepływu albo decyzji technicznej trafia tutaj po akceptacji użytkownika.

| Data | Zmiana | Powód | Zatwierdził |
|---|---|---|---|
| 2026-12-09 | Pierwsza wersja planu | — | użytkownik |
| 2026-12-10 | F1: usuwanie tła od razu po wgraniu, marka, kod i kolor przy łączeniu w modele, nowy układ etapów (osobne „Dane podstawowe”, ceny w „Wystawieniu”), ręczne „Gotowe”, tylko obuwie | Projekt przepływu F1 | użytkownik |
| 2026-12-10 | F1: stan 0 przy wystawianiu bez oferty na Allegro, tworzenie oferty po zwiększeniu stanu, poprawki trzech ekranów edycji i jeden wyjątek w sklepie (domyślny kolor) | Brak rozmiaru w dostawie nie może wymuszać fikcyjnego stanu | użytkownik |
| 2026-12-10 | F1, F4, F5: opis układany z gotowych rodzajów sekcji, specyfikacja jako zwykła sekcja (rozmiar, długość wkładki i kolor wpisane od razu, resztę uzupełnia AI), import opisu z innego modelu, zdjęcia AI tylko jako miniaturka i zdjęcie w użyciu | Wybór makiety D dla F1 | użytkownik |
| 2026-12-10 | F4: bez edytora schematów, gotowe polecenia AI w kodzie. F1: logika tworzenia i wystawiania ofert oraz kontrakty API zostają, przed implementacją przegląd luk i oddzielenie od interfejsu | Nowa wersja zmienia przepływ użytkownika, nie integrację | użytkownik |
