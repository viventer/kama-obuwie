# F4. Notatki techniczne

## Fala 0 (2026-12-16)

**Modele na kluczu dev** nie działają (403, darmowe kredyty), jak w F2 i F3. Nie było ani jednego wywołania przez AI Gateway: czas, koszt, działanie ze zdjęciami i to, czy 4000 tokenów wystarcza razem z rozumowaniem, są **niezmierzone**.

**Sprawdzenia w K2:** nic nie trzeba zgłaszać.
- Identyfikator sekcji: `[A-Za-z0-9_-]`, do 64 znaków, stały przy przestawianiu i „Cofnij”. Import nadaje nowe, „Przywróć poprzedni” oddaje stare razem z propozycjami.
- Wiersze specyfikacji: `SPECIFICATION_START`. Kolor: `findOtherColorName(tekst, { color: "" }, kolory)`. Oddaje nazwę koloru, a nie słowo z tekstu, więc uwaga szuka słowa tą samą funkcją, słowo po słowie.
- `descriptionBasis` zapisuje serwer przy pierwszym tekście. `save` i `flush` działają jak w F3 (jego `tech-notes.md`).
- Sekcji dodanej bez odświeżania nie ma w `ai.proposals`: to stan „Brak”.
- Opis edytuje `SectionText` (Quill), a nie `TextEditor`. Przyjmuje nowy tekst z zewnątrz bez nowego `key` i zapisuje tylko zmianę zrobioną przez człowieka (`source === "user"`), więc samo wejście w pole niczego nie zapisuje.

**Ustalenia kontraktu** (`descriptionProposal.ts`, polecenia w `server/descriptionTasks.ts`):
- cecha z wartością „nie” albo „brak” i zaprzeczenie w poleceniu („usuń słowo ocieplane”) nie dają pokrycia, jak w F3,
- „futro” i „futerko” to w uwagach jedna cecha,
- wartość równa kodowi producenta nie idzie do modelu, także gdy stoi w innym parametrze,
- `6.5` z parametrów jest w tekście jako `6,5`,
- „Popraw obecny tekst” dostaje tekst bez znaczników. Wynik ma jeden nagłówek i akapity: drugi nagłówek, listy i pogrubienia wewnątrz akapitu nie wracają. Widać to przed „Zastąp tekst”.

## Przykładowe wersje

```json
{ "command": "sales", "request": "", "heading": "Kapcie męskie na domowe poranki", "blocks": [
  { "type": "PARAGRAPH", "lead": "", "text": "Filcowe kapcie na dni, kiedy w domu robi się chłodniej." },
  { "type": "PARAGRAPH", "lead": "", "text": "Wybierz ciepło od pierwszego kroku!" } ] }
{ "command": "advantages", "request": "", "heading": "Najważniejsze zalety", "blocks": [
  { "type": "ADVANTAGE", "lead": "Wsuwany fason", "text": "zakładasz je jednym ruchem." },
  { "type": "ADVANTAGE", "lead": "Antypoślizgowa podeszwa", "text": "pewny krok na płytkach." },
  { "type": "ADVANTAGE", "lead": "Lekka konstrukcja", "text": "nie ciąży na stopach." } ] }
{ "command": "own", "request": "Podeszwa z pianki EVA", "heading": "Lekka podeszwa", "blocks": [
  { "type": "PARAGRAPH", "lead": "", "text": "Podeszwa z pianki EVA jest lekka i szybko schnie." } ] }
{ "command": "rewrite", "request": "Krócej", "heading": "Botki do biura", "blocks": [
  { "type": "PARAGRAPH", "lead": "", "text": "Stabilny słupek i wygodny zamek." } ] }
{ "command": "specification", "rows": [ { "name": "Marka", "unit": null }, { "name": "Wysokość obcasa/platformy", "unit": "cm" } ] }
```

## Próba Sol i Luny (2026-12-16)

Modele uruchomił T3 jako subagentów na 3 wymyślonych butach (`tests/fixtures/ai/examples/F4.*.json`), z poleceniami aplikacji i wzorami z `wzory-opisow.md`, średnim rozumowaniem, bez zdjęć, kilka wejść w jednym wywołaniu. Wynik ocenił kod aplikacji (`check` i `descriptionWarnings`).

| Polecenie | Model | Wyniki | Odrzucone | Uwagi |
|---|---|---|---|---|
| opis sprzedażowy | Sol | 9 (2 razy przed poprawką polecenia, raz po niej) | 0 | 0 |
| zalety | Sol | 6 | 0 | 0 |
| własne polecenie | Sol | 4 | 0 | 0 |
| popraw obecny tekst | Sol | 4 | 0 | 0 |
| specyfikacja | Luna | 3 | 0 | 0 |

- Opis sprzedażowy: 327–358 znaków. Zalety: zawsze 4, najdłuższa 93 znaki. Specyfikacja: 4–7 parametrów, raz o jeden więcej niż prosi polecenie. Kod ucina dopiero po 8.
- But ze skóry ekologicznej ani razu nie był „skórzany”. Cech z podobnych opisów Sol nie przeniósł.
- **Uwag nie było wcale, więc próba nie mówi, jak często będą fałszywe.** Pokaże to dopiero praca na prawdziwych butach.
- Po pierwszej próbie do poleceń doszło: opis sprzedażowy wplata jedną albo dwie cechy z danych (Sol nie podawał żadnej), opis zalety zaczyna się małą literą, lista porad to zwykłe akapity (✅ trafia w sklepie do zalet), specyfikacja pomija wartości „brak” i „nie”.
- Po poprawce nie powtórzono próby zalet, więc mała litera jest sprawdzona tylko w „Popraw obecny tekst”. Luna dostała regułę o „brak” i raz pominęła „Ocieplenie: brak”, w jedynym bucie, który ją miał.
