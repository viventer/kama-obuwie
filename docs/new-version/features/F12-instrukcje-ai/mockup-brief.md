# F12. Brief makiety: Zasady AI

Źródło prawdy: [spec.md](spec.md) §3–§5. Ten plik mówi, co każdy wariant musi pokazać. Układu nie narzuca: tabele i listy w spec opisują treść, a nie wygląd.

## Cel i moment użycia

Właściciel albo pracownik (ADMIN, VERIFIED) widzi, że AI robi coś źle w tytułach, opisach, parametrach, zdjęciach albo odpowiedziach. Wchodzi na stronę, zmienia treść zasad i zapisuje. Albo kopiuje obszar do rozmowy z agentem, a potem wkleja wynik. Najczęściej w pierwszych tygodniach po starcie AI: kilka razy w tygodniu, jedna osoba naraz. Komputer, szerokość laptopa, motyw ciemny (domyślny) i jasny.

Najważniejsze: szybko trafić do właściwego pola, widzieć, co zmienione i niezapisane, wiedzieć, od kiedy działa, i móc to łatwo cofnąć.

## Ustalone reguły (nie do zmiany w makiecie)

- Menu: grupa „Ustawienia”, pozycja „Zasady AI”. Obok może być „Szablony odpowiedzi” (F10, nieaktywne w makiecie: tylko pozycja menu).
- Obszary: Parametry, Tytuły, Opisy, Zdjęcia, Odpowiedzi. Pola i etykiety z spec §4.2. Zdjęcia: „Miniaturka” i „Zdjęcie w użyciu”. Odpowiedzi: „Ton i sposób pisania” i „Informacje o firmie”.
- Pole tekstowe z licznikiem do 6000 znaków na pole, znacznik zmienionego pola.
- Zapis całego obszaru jednym „Zapisz”, z opcjonalnym „Co zmieniono?” (do 200 znaków). Komunikat po zapisie: „Zapisano wersję 5. Działa od następnego generowania.”
- „Odrzuć zmiany”, „Kopiuj dla agenta”, „Historia”.
- Reguły stałe pod obszarem, zwinięte, tylko do odczytu, dla każdego zadania obszaru, z miejscem zasad oznaczonym `‹zasady: …›` i dopiskiem „Zmiana przez agenta i wdrożenie”.
- Historia: lista wersji (numer, kto, kiedy, „Co zmieniono?”, zmienione pola), „Porównaj z obecną” (linie usunięte i dodane per pole), „Przywróć” z potwierdzeniem. Najstarsza pozycja „Wersja z kodu”.
- Bez AI na tej stronie: żadnych przycisków generowania, czatu ani próby.
- Teksty błędów i konfliktu z spec §5, dosłownie.

## Ekrany i stany (nazwy dosłownie w każdym wariancie)

| Ekran | Stany |
|---|---|
| **Obszar** | `zapisana wersja`, `wersja z kodu`, `niezapisane zmiany`, `za długie pole`, `zapisywanie`, `zapisano`, `konflikt`, `nowe pole z kodu` |
| **Historia** | `lista`, `porównanie`, `przywróć: potwierdzenie` |
| **Kopiuj dla agenta** | `skopiowano` (pokazuje też podgląd kopiowanego tekstu w notce makiety) |

Obszar pokazany domyślnie: **Tytuły** (stan `zapisana wersja`) i **Opisy** (dużo pól). Przełączanie obszarów działa kliknięciem. Zdjęcia i Odpowiedzi pokazane z oznaczeniem w notce makiety, że pojawią się po F5 i F10.

## Wspólne dane

- Tytuły: wersja 4, „zmienił Jan Kowalski, 17 grudnia, 14:02”, „Co zmieniono?”: „Mniej przymiotników, inne nazwy buta tylko gdy pasują”. Treść: obecne `TITLES_RULES` z kodu (gałąź `feature/F1-wystawianie`) z jedną dopisaną linią: „- Najwyżej dwa przymiotniki o wygodzie w jednym tytule (Wygodne, Lekkie, Miękkie).”
- Opisy: wersja 2 (Anna Nowak, 16 grudnia), pola z wartościami z kodu, pole „Wszystkie teksty” długie (ok. 3100 znaków z przykładami).
- Parametry: „Wersja z kodu (jeszcze nie zmieniana w panelu)”.
- Historia Tytułów: v4 (Jan Kowalski, 17.12 14:02, opis jak wyżej), v3 (Anna Nowak, 17.12 09:40, „Przywrócono wersję 1”), v2 (Jan Kowalski, 16.12 18:15, „Więcej słów o porze roku”), v1 (Jan Kowalski, 16.12 11:03, „Pierwsza zmiana w panelu: bez słowa Polskie”), Wersja z kodu.
- Konflikt: „Ktoś zapisał nowszą wersję (5, Anna Nowak, 14:10). Skopiuj swoje zmiany i otwórz obszar ponownie.”
- Za długie: „Pole „Wszystkie teksty” ma 6230 znaków, najwyżej 6000.”
- Reguły stałe: obecne `_FIXED` z kodu, dosłownie.
- Bez prawdziwych danych osób i firmy. „Informacje o firmie” w Odpowiedziach: wymyślone („Od 23 do 27 grudnia wysyłki nie wychodzą. Zamówienia z tych dni wysyłamy 28 grudnia.”).

## Co ma działać po kliknięciu

- przełączanie obszarów,
- pisanie w polu zmienia licznik i włącza znacznik „zmienione” i „Zapisz”,
- „Zapisz” → `zapisywanie` → `zapisano`,
- „Odrzuć zmiany” przywraca treść,
- „Historia” → lista → „Porównaj z obecną” → „Przywróć” → potwierdzenie,
- „Kopiuj dla agenta” → `skopiowano`,
- rozwijanie reguł stałych.

## Poza makietą

Strona „Szablony odpowiedzi” (F10), pasek AI F0, ekrany wystawiania, wersja mobilna.

## Nowe komponenty

Każdy element spoza `src/components/ui` (np. widok różnic linii) zgłoś jako nowość.
