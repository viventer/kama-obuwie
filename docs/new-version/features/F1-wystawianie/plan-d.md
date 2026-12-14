# F1. Wariant D

Status: makieta zbudowana (`mockup/wystawianie-d.html`), zaakceptowana przez użytkownika 2026-12-10.

Połączenie wariantów A, B i C według wskazówek użytkownika z 2026-12-10. Zachowanie opisuje [spec.md](spec.md).

| Ekran | Skąd | Co zmieniono |
|---|---|---|
| Wystawianie | A | bez zmian |
| Import | C | duży prostokąt to model, małe to kolory, wszystkie zdjęcia stale widoczne, pola koloru obok zdjęć jako listy z wyszukiwaniem, marka jako pole tekstowe |
| Karta modelu, przechodzenie między etapami i modelami | A | bez zmian |
| Zdjęcia | A | miejsce na zdjęcie AI z dwoma rodzajami, okno akceptacji zdjęcia AI, numery zdjęć, dodawanie, usuwanie i przenoszenie zdjęć między kolorami |
| Dane podstawowe | A | „Rozdziel na kolory” pod tabelą, wyszukiwanie tabeli rozmiarów, okno nowej tabeli |
| Parametry | B | kilka pytań AI naraz, odpowiedź jednym kliknięciem |
| Tytuł | B | bez zmian |
| Opis | A | sekcje z układem i zdjęciami (zdjęcie i tekst po połowie), wstawianie sekcji między innymi, polecenia AI wybierane z listy, rozmiarówka jak w obecnym kodzie, import z innego modelu |
| Wystawienie, Wynik | A | bez zmian |

## Nowe komponenty

Prostokąt modelu z kolorami, pasek zaznaczenia, miejsce na zdjęcie AI, lista z wyszukiwaniem i przyciskiem dodawania (rozszerzenie `SingleSearchSelect`), pytania AI, wybór układu sekcji, wybór numeru zdjęcia dla wszystkich kolorów naraz.

## Uproszczenia makiety

- „Wybierz pliki” wczytuje przykładową sesję, AI i publikacja są udawane.
- Teksty opisu to zwykłe pola. W aplikacji zostaje obecny edytor z formatowaniem.
- Listy kolorów i odcieni są przykładowe, w aplikacji pochodzą z Allegro.
