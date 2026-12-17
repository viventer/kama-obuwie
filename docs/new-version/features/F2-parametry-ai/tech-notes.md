# F2. Ustalenia techniczne (fala 0, 2026-12-16)

## Model

- **`openai/gpt-6-luna` i `anthropic/claude-haiku-5.5` na kluczu dev: 403** bez wywołania modelu, koszt 0. Tak odpowiada konto na darmowych kredytach (F0 tech-notes §2, F0 D15). Niesprawdzone do czasu zakupu kredytów: czy dostawcy przyjmują schemat z 25 polami i 900 wartościami, czy 6000 tokenów wystarcza razem z rozumowaniem, czas i koszt.
- OpenAI liczy do limitu 1000 także trzy wartości `status` w każdym polu i pięć cech. Dlatego pole kosztuje w limicie 900 tyle, ile ma wartości, plus 3. Limit jest jedną stałą.

## Parametry Allegro (sandbox, 54 kategorie obuwia, odczyt 2026-12-16)

| Kategoria | Parametry | Bez pomijanych | Wymagane | Pola / wartości dla AI |
|---|---|---|---|---|
| Damskie Sportowe 257903 | 23 | 16 | Płeć, Marka, Materiał zewnętrzny, Model | 11 / 156 |
| Damskie Botki 55202 | 28 | 21 | Marka, Materiał zewnętrzny, Wysokość obcasa/platformy, Zapięcie | 12 / 173 |
| Dziecięce Dla niemowląt 25954 | 16 | 9 | Marka | 5 / 39 |
| wszystkie 54 | – | 8–22 | – | 4–13 / 26–194 |

- Listy: Marka 2193 (dorośli) i 2820 (dzieci), Bohater / Bajka 301, potem najwyżej 33 wartości. Limit 900 nie zadziałał w żadnej kategorii.
- **`requiredIf` występuje**, zawsze zależnie od marki: „EAN (GTIN)” w 53 z 54 kategorii (347 marek, formularz pomija to pole) i „Model” w 257903 i 257929 (337 marek, i tak `required`). Typ w `catalog/schemas.ts` mówi `null`. `displayedIf`: tylko pomijany Odcień. `range`: nigdzie.
- „Rozmiar US”, „Rozmiar UK” i „Tęgość” nie są na liście pomijanych, więc są w formularzu. Do AI nie idą (`NOT_FOR_AI`, decyzja użytkownika 2026-12-16). Liczby w ostatniej kolumnie tabeli są sprzed tej zmiany.

## Zapis etapu

`save` z propsów etapu zwraca `Promise<boolean>`, a `flush` zapisuje od razu. Koordynator K2 nie musi nic zmieniać. W trybie poprawki `save` nic nie zapisuje, ale tam AI nie ma.

## Kontrakt

W `src/modules/drafts/parametersProposal.ts` i `server/parametersAi.ts`. Względem implementation.md §6 doszła jedna czysta funkcja: `finishedVersion`. Mówi, czy w wersji nic już nie czeka, i podaje `edited`. Pyta o to ekran (po zapisie) i serwer (przed `markProposalAccepted`).

- **Pusta wersja nie akceptuje się sama.** Warunkiem jest, żeby choć jedno pole, które wersja proponowała albo o które pytała, było wypełnione. Inaczej przy „AI nie rozpoznała niczego” pasek zgubiłby „Co poprawić?”.
- **Marka nie liczy się do `edited`**, bo proponuje ją kod, a nie model.
- **Akceptacja czyta parametry z Allegro** jeszcze raz (spec §6 wymienia tylko wejście do etapu i generowanie), raz na wersję. Bez tego serwer nie wie, które pola są wymagane.
- **`refresh()` z `next/cache` w akcji akceptacji nie ma**, jak w każdym autozapisie karty. Stan paska odświeża `refresh()` z `useAiProposal`.
- **Bez AI** (K18): model, który przejmuje parametry (`inheritsModel`), tryb poprawki (`only !== null`) i model po pierwszym „Wystaw” z blokadą (`disabled` i `draft.publication`). Zwykła cudza blokada (`disabled` bez `publication`): propozycje tylko do odczytu.
- **Kategoria wybrana po wczytaniu strony** nie ma wpisu w propsie `ai`, a `ai` może być `null`. Etap zaczyna wtedy od stanu „Brak” i woła `refresh()`.
- **Przeglądarka wysyła też `categoryId`**, tylko do porównania z zapisaną. Bez tego zmiana kategorii tuż po kliknięciu zlecałaby płatne generowanie dla innej kategorii.
- **Nieudana akceptacja nie pokazuje błędu**, bo wartości są już zapisane. Ponawia ją następny zapis etapu. Zmiana zrobiona przy oglądaniu starszej wersji nie odbiera oznaczenia nowszej.
- **Puste cechy to też pole dla AI**: gdy wszystkie parametry są wypełnione, a cech nie ma, „Generuj ponownie” woła model o same cechy.
- **Model zapasowy**: Anthropic może oddać wartość z inną wielkością liter (spec §2). Schemat ją wtedy odrzuca i pole pokazuje „Błąd”.
