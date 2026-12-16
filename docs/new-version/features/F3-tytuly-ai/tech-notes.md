# F3. Notatki techniczne

## Fala 0 (2026-12-16)

**Modele na kluczu dev.** `openai/gpt-6-luna`, `openai/gpt-6.2-sol`, `anthropic/claude-haiku-5.5` i `anthropic/claude-sonnet-5.5` zwracają 403: „Free tier users do not have access to this model”. Na darmowych kredytach nie działa żaden model F3. Próba polecenia na Lunie i Sol czeka na zakup kredytów.

**`ai-try`** sprawdzony na `mistral/mistral-nemo` (3 buty, 0,00014 USD): pokazuje pełną odpowiedź modelu, listę po regułach i koszt. Przy `NEXT_PUBLIC_NODE_ENV=production` odmawia. Jakości ten model nie pokazuje: zmyśla słowa.

**Zapis etapu (K2).** Kontrakt wystarcza, koordynatorowi K2 nie trzeba nic zgłaszać:
- `flush(): Promise<boolean>` zapisuje od razu i mówi, czy wszystko jest zapisane. `save(update)` zwraca obietnicę z wynikiem tego zapisu,
- stan propozycji: `ai.proposals[titleSubjectKey(...)]` i `ai.limits`. Klucza może brakować, gdy kolor dołączył po odczycie strony: to stan „Brak”. Po powrocie do etapu hook F0 sam czyta świeży stan.

**Ustalenia kontraktu:**
- reguły są w `titlesProposal.ts`, a wspólna reguła skóry ekologicznej dla F3 i F4 w `leather.ts` (`callsFakeLeatherReal`),
- cechy z wartością „nie” albo „brak” nie dają pokrycia: „Ocieplenie: brak” nie pozwala napisać „ocieplane”,
- każda wartość parametru wielokrotnego wyboru jest osobnym wpisem w `facts`, bo inaczej „skóra naturalna, skóra ekologiczna” uchodziłaby w całości za ekologiczną,
- tytuł wzorcowy nowego koloru wystawionego modelu: oferta pierwszego koloru. Odłożonego: wersja robocza modelu. Pozostałe: pierwszy inny kolor tej wersji roboczej z tytułem. Gdy źródła modelu nie ma, też ten ostatni.

## Próba Luny i Sol (2026-12-16)

Jedyna próba na właściwych modelach. 5 wystawionych butów z produkcji (kapcie, botki, trekkingowe, półbuty, drugi kolor czółenek), jednorazowy odczyt za zgodą właściciela. Modele uruchomił T3 jako subagentów, z tym samym poleceniem i danymi co w aplikacji, średnim rozumowaniem, jednym wywołaniem na wszystkie buty i bez zdjęć. Wynik ocenił `usableTitles`.

| Polecenie | Model | Dobre tytuły | Najmniej na but |
|---|---|---|---|
| 5 tytułów, „60–69, najlepiej 67–69” | Luna | 18 z 25 | 2 |
| to samo | Sol | 25 z 25 | 5 |
| 5 tytułów, „64–69, za krótki uzupełnij” | Luna | 8 z 25 | 0 |
| **8 tytułów, „60–69, najlepiej 67–69”** (wdrożone) | Luna | 37 z 40 | 7 |

- Wszystkie odrzucone tytuły odpadły przez długość. Luna nie liczy znaków: wyższe minimum przesuwa całość ponad 69. Nie podnosić go w poleceniu.
- Sol częściej używa materiału z danych („Filcowe”, „Skórzana Wkładka”) i rzadziej powtarza te same przymiotniki. Przejście: wpis `titles` w `src/server/ai/models.ts` na `openai/gpt-6.2-sol`, zapasowy `anthropic/claude-sonnet-5.5`, ceny 2 i 10 USD.
- Nasze tytuły mają często 70–72 znaki, więc pierwsza propozycja następnego koloru nie zawsze może powtórzyć wzór: AI ma limit 69.
- Po próbie do polecenia doszło „słowo, które nie jest kolorem”, bo Luna wstawiła rzadki kolor wbrew regule. Kod tego nie sprawdza.
- Kategorie mają nazwy bez „damskie”/„męskie” („kapcie”), więc do modelu idzie `getCategoryDisplayName`.

**Niesprawdzone:** Luna i Sol przez AI Gateway, ze zdjęciami, prawdziwy czas i koszt, czy 4000 tokenów wystarcza na 8 tytułów.
