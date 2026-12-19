# Próba DevBucket: część 2 (adres publiczny)

Plan i decyzje D1–D6: wątki „plan migracji kama-obuwie” i „próba w kama-obuwie”. Ten plik znika razem z przełączeniem (etap 3).

## Stan

- Część 1 przeszła 2026-12-17 w trybie `local`: e2e 8/8 na własnej bazie, QStash, `rename`, `down`/`up`, `destroy` bez śladów. Szczyt pamięci stacka ok. 2,4 GiB, pierwszy `up` ok. 6 min (baza i indeksy).
- 2026-12-19: `main` scalony do gałęzi, adres ustawiony na `{name}-dev.kama-obuwie.pl`. Stack nie był uruchamiany w trybie `domain`.

## Warunki startu

1. F12 w `main`, jego stary stack zatrzymany przez właściciela albo wątek F12.
2. Zgoda właściciela na zmiany w Cloudflare: dwie trasy w tunelu DevBucketa, potem rekord DNS `*`. Robi to orkiestrator DevBucketa. Od zmiany DNS żaden stack starego skryptu nie ma adresu publicznego, zostaje mu `http://localhost:<APP_PORT>`.
3. Zgoda właściciela na zmiany w Firebase dev: baza `e2e-<stackId>` i wpis adresu w „Authorized domains” (dodanie i usunięcie).
4. Świeży `main` scalony do gałęzi, `TEST_SLOT` z wolnego zakresu, najwyżej dwa stacki kama naraz.

## Sprawdzenia, w tej kolejności

| # | Kto | Co | Wynik poprawny |
|---|---|---|---|
| 1 | agent | `devbucket setup`, `up`, `doctor` | stack zdrowy, adres `https://devbucket-proba-dev.kama-obuwie.pl`, adres jest na liście Firebase (`authorized-domains.ts list`), `(default)` bez zmian |
| 2 | agent | e2e z `TEST_SLOT`. Przed logowaniem właściciela, bo czyści bazę i sesje, a zostawia produkty do kroku 6 | 8/8 |
| 3 | agent | bez logowania: `GET /` i `POST /api/p24/status` ze śmieciową treścią; osobno `GET https://kama-obuwie.pl` | `/` przekierowuje do Access. Webhook daje 400 z aplikacji (w logu `P24 status: rejected`), nie stronę Access. Sklep produkcyjny bez logowania |
| 4 | właściciel | komputer: wejście na adres przez Access i logowanie Google w `/admin-auth/login` | okno Google bez `auth/unauthorized-domain`. Nowe konto w bazie próby ma rolę `UNVERIFIED`, więc brak dostępu do panelu jest tu poprawny. Agent nadaje wtedy `VERIFIED` w bazie próby i właściciel wchodzi ponownie |
| 5 | właściciel | telefon na danych komórkowych, nie w domowym Wi-Fi: sklep i logowanie Google | strona działa, klikanie reaguje (skrypty Next nie są blokowane) |
| 6 | właściciel płaci, agent sprawdza | zakup produktu testowego z płatnością w sandboxie P24 | w logu `POST /api/p24/status 200`, zamówienie opłacone w panelu próby, bez ręcznej zmiany |
| 7 | agent, potem właściciel | `devbucket rename --name proba2`, potem ponowne logowanie Google na nowym adresie | nowy adres jest w Firebase, starego nie ma, pozostałe wpisy bez zmian, stary adres daje 404, baza ta sama |
| 8 | agent | callback Allegro, część bezpieczna (niżej) | patrz niżej |
| 9 | agent | `devbucket down` i raport. `destroy` dopiero po zgodzie na pokazaną listę; wtedy także sprawdzenie, że adres zniknął z Firebase | brak kontenerów |

Odmowa hooka `destroy` dla cudzej bazy jest sprawdzona testem `tests/unit/scripts/devbucketDatabase.test.ts`: `(default)`, baza starego stacka, baza innego stacka DevBucket i pusta nazwa. Test nie uruchamia hooka i nie ma kluczy. Prawdziwego wywołania na cudzej bazie nie robimy.

## Callback Allegro

W Allegro zarejestrowany jest tylko `https://main-dev.kama-obuwie.pl/api/auth/allegro/callback?account=AL1`. Nazwę `main` dostaje wyłącznie główny checkout, a on nie ma `devbucket.json`, dopóki gałąź nie trafi do `main`. Dlatego pełnego łączenia konta **nie da się sprawdzić w tej próbie**.

- **Teraz (krok 8):** na adresie próby, w przeglądarce po przejściu Access, `GET /api/auth/allegro/callback` bez parametrów daje 400 `Brak code, state lub account`. Dowodzi to, że ścieżka przechodzi przez tunel i proxy. Nie rusza tokenu.
- **W etapie 3, na głównym checkoucie:** `devbucket setup` i `up`, logowanie, „Połącz Allegro”. Wynik poprawny: powrót do `/admin-panel`, a pobranie ofert działa.

Czym grozi sprawdzenie w etapie 3:

- **Token sandboxa jest wspólny.** Główny checkout używa bazy `(default)`, więc udane połączenie nadpisuje `allegroAuthData/tokens` dla wszystkich stacków na wspólnej bazie. Nieudane przed zapisem niczego nie zmienia. Nie wiemy, czy Allegro unieważnia wtedy stary token, dlatego robimy to, gdy nikt nie testuje Allegro.
- **`.env.local` głównego checkoutu zostanie nadpisany.** DevBucket robi kopię w `.devbucket/backup/`. `.env.dev` i `.env.tunnel` zostają.
- **Nie mieszać narzędzi.** Przed `setup` trzeba zatrzymać stary stack głównego checkoutu, a potem nie uruchamiać w nim `scripts/dev-stack.sh`: podmienia `COMPOSE_PROJECT_NAME` także w bloku DevBucketa.
- Do tego czasu, od zmiany DNS, `main-dev` nie odpowiada. Jeśli token sandboxa wygaśnie, nie będzie go jak połączyć ponownie.

## Znane ryzyka

- Lista „Authorized domains” jest czytana i zapisywana w całości, bez blokady. Dwa `up` albo `rename` w tej samej chwili mogą zgubić wpis. Naprawa: ponowne `up`.
- `rename` usuwa stary adres z Firebase, zanim kontenery wstaną. Gdy potem coś zawiedzie, stack wraca do starego adresu bez logowania Google, aż do następnego `up`.
- Powrót: rekord DNS `*` z powrotem na stary tunel. Stary skrypt, proxy i tunel zostają nietknięte do końca próby.
