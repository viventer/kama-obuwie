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
