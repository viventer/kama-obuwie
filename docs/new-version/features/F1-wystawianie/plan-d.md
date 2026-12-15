# F1. Wariant D

Status: makieta zbudowana (`mockup/wystawianie-d.html`), zaakceptowana przez użytkownika 2026-12-10. Poprawki z 2026-12-15 (niżej) czekają na akceptację.

Połączenie wariantów A, B i C według wskazówek użytkownika z 2026-12-10. Zachowanie opisuje [spec.md](spec.md).

| Ekran | Skąd | Co zmieniono |
|---|---|---|
| Wystawianie | A | bez zmian |
| Import | C | duży prostokąt to model, małe to kolory, wszystkie zdjęcia stale widoczne, pola koloru obok zdjęć jako listy z wyszukiwaniem, marka jako pole tekstowe |
| Karta modelu, przechodzenie między etapami i modelami | A | bez zmian |
| Zdjęcia | A | miejsce na zdjęcie AI z dwoma rodzajami, okno akceptacji zdjęcia AI, numery zdjęć, dodawanie, usuwanie i przenoszenie zdjęć między kolorami |
| Dane podstawowe | A | „Rozdziel na kolory” pod tabelą, wyszukiwanie tabeli rozmiarów, okno nowej tabeli |
| Parametry | B | kilka pytań AI naraz, odpowiedź jednym kliknięciem |
| Tytuł | B | zastąpiony 2026-12-15 (niżej) |
| Opis | A | sekcje z układem i zdjęciami (zdjęcie i tekst po połowie), wstawianie sekcji między innymi, polecenia AI wybierane z listy, rozmiarówka jak w obecnym kodzie, import z innego modelu |
| Wystawienie, Wynik | A | bez zmian |

## Poprawki z 2026-12-15

Wynikają z decyzji P7–P13, K15 i Q1–Q8 oraz z F9. Układ ekranów bez zmian, poza Wynikiem.

| Ekran | Co zmieniono |
|---|---|
| Wystawianie | usuwanie wersji roboczej i importu z potwierdzeniem, wskazówka o formatach plików |
| Import | błąd przy dwóch kolorach o tej samej nazwie, wyjaśnienie odmowy pliku (także HEIC) |
| Zdjęcia | „Pobierz surowe zdjęcia (ZIP)” |
| Parametry | karta „Pozostałe dane”: producent odpowiedzialny, cechy produktu (z propozycją AI), inne informacje |
| Tytuł | układ jak w dzisiejszym formularzu: pola wszystkich kolorów pod sobą, kopiowanie z pierwszego (dosłowne, z uwagą „Popraw kolor”), pod nimi lista tytułów Merchant Center z przełącznikiem, limit zależny od najdłuższego rozmiaru |
| Opis | bez układu z dwoma tekstami, zmienne tylko w specyfikacji |
| Wystawienie | brak tabeli na Allegro, zamiana producenta |
| Wynik | blok akcji z makiety F9 zamiast własnej tabeli, poprawka w etapie karty, zatrzymanie i wznowienie |

## Nowe komponenty

Prostokąt modelu z kolorami, pasek zaznaczenia, miejsce na zdjęcie AI, lista z wyszukiwaniem i przyciskiem dodawania (rozszerzenie `SingleSearchSelect`), pytania AI, wybór układu sekcji, wybór numeru zdjęcia dla wszystkich kolorów naraz, tryb poprawki etapu (działa tylko błędne pole). Blok akcji w Wyniku to gotowy `ActionBlock` z F9.

## Uproszczenia makiety

- „Wybierz pliki” wczytuje przykładową sesję, AI i publikacja są udawane.
- Teksty opisu to zwykłe pola. W aplikacji zostaje obecny edytor z formatowaniem.
- „Popraw” ma trzy przykłady (tytuł, tabela rozmiarów, parametr). Poprawki bez wskazanego pola (spec §2, krok 12) makieta nie pokazuje.
- „Model zmieniono w innym oknie” nie ma osobnego stanu.
- Listy producentów są przykładowe.
- Listy kolorów i odcieni są przykładowe, w aplikacji pochodzą z Allegro.
