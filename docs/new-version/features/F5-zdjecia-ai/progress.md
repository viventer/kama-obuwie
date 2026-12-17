# F5: stan prac

Prowadzi koordynator F5 (implementation.md §10). Znika przy scaleniu.

## Odpowiedź na Q1 i zmiany planu (2026-12-17)

Kredytów nie ma i nie będzie na dev. Cała praca, testy i V1 na udawanym Gateway. Płatnej próby nie ma, prawdziwego modelu obrazów nie wołamy ani razu. Scalenie do `feature/F1-wystawianie` bez próby. Pierwsza prawdziwa próba na produkcji po wdrożeniu, robi ją użytkownik. Jakości zdjęć na dev nie oceniamy. Wpisane do spec §10.

**Wydany koszt AI:** 0 USD.

## Fale

| Fala | Gałąź | Stan |
|---|---|---|
| warunki §1 | `feature/F5-zdjecia-ai` od `0184ad5e` | 1–4 spełnione w kodzie. 5: pełne `npm run check` na `0343904b` (z falą 0): 291 unit, 251 int, build, kod 0. 6 niespełniony celowo |
| 0: silnik | `feature/F5-zdjecia-ai` | zrobione: rozmiar, jakość, `record`, rozszerzenie pliku, próg 35 USD, teksty paska. Testy int AI 26/26 |
| 0: kontrakt | `feature/F5-zdjecia-ai` | `photoProposal.ts`, `photoTasks.ts`, `photoAi.ts` (puste), `aiImageMetadata.ts` (puste), akcje, rejestr zadań, klucze w `proposalKeys.ts` |
| 1: S1, U1 | `feature/F5-zdjecia-ai-s1`, `-u1` | scalone do `feature/F5-zdjecia-ai`; poprawka: but i scena jako zwykły tekst, baza „to samo ujęcie” wysyłana jako podgląd. Pełne `npm run check`: 298 unit, 257 int, build, kod 0 |
| 2: R1 | `feature/F5-zdjecia-ai` | przegląd zrobiony, poprawki w `bfdf91e0` (przeniesione i usunięte zdjęcia AI, `generateOff`, znak w istniejącym pakiecie XMP). Dwie sprawy w plikach K2 zgłoszone K2 |
| 2: V1 | stos `f5-zdjecia-ai` z własną bazą, udawany Gateway | zrobione 2026-12-17, wyniki niżej |

TEST_SLOT: 11 (koordynator, S1), 12 (U1).

## V1 (udawany Gateway, 2026-12-17)

Sprawdzone w aplikacji: otwarcie okna bez wywołania modelu, cena „ok. 0,11 USD”, teksty braków; miniaturka od okna do akceptacji (pierwsza pozycja, znaczek AI, „Cofnij”, alert K2 o numerach); zdjęcie w użyciu ze scenami, pion 2:3, poprawka (poprzednia wersja jako ostatni obraz), powrót do wersji 1 i akceptacja; „Cofnij” bez potwierdzenia; to samo ujęcie w drugim kolorze (baza jako obraz 1, format z bazy); PNG od modelu (plik `ai.png`, `iTXt` z poprawnym CRC); JPEG ze znakiem `trainedAlgorithmicMedia`; błąd Gateway i „Spróbuj ponownie”; notka budżetu od 28 USD, odmowa zdjęć przy 34,90 USD bez wywołania modelu, sceny (tekst) dalej działają, odmowa firmowa przy 50 USD; odtworzenie licznika z dziennika; druga osoba w trybie „Tylko podgląd”; odświeżenie w trakcie generowania; 1280 i 1440 px, oba motywy.

Poprawione w V1: podwójny rodzaj zdjęcia w `aria-label` kafelka „Tworzę”.

Zostawione (opis w odpowiedzi do K2): nieudane wywołanie bez odpowiedzi kosztuje całą rezerwację 0,20 USD (zasada F0); w świeżo otwartym oknie pasek pokazuje limity z chwili wczytania strony, serwer i tak odmawia; po przekroczeniu 50 USD w otwartym oknie pasek zdjęć zostaje przy tekście o budżecie zdjęć.

## Otwarte pytania

Zbierane w odpowiedzi do K2.
