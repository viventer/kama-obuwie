# F7. Wariant D: pasek z B, lista z C, włączanie w tle

**Zaakceptowany 2026-12-11.** Wygląd widoku „Akcje w tle” jest do ustalenia osobno, ekran w makiecie to tylko szkic.

Makieta: [mockup/wyroznienia-d.html](mockup/wyroznienia-d.html). Powstał z uwag użytkownika do A, B i C (2026-12-11).

## 1. Ustalone przez użytkownika

| Element | Rozwiązanie |
|---|---|
| Górny pasek | z B |
| Lista, statystyki, wybór rozmiaru | z C: wiersz to kolor |
| Zaznaczanie | także kliknięciem zdjęcia, nazwy i koloru |
| Już wyróżniony rozmiar | cała kolumna w zielonej ramce, tak jak wybrany w niebieskiej |
| „Kilka rozmiarów” | przełącznik (switch) pod rozmiarami |
| Potwierdzenie | z C, z usuwaniem pojedynczej oferty bez powrotu do listy |
| Filtr „Minimum zamówień oferty” | pole liczbowe nad całą listą, działa też na propozycje |
| „Pokaż najpierw” | proponowane albo wybrane |
| Włączanie | w tle, można wyjść ze strony ([zasady §6](../../AGENTS.md)) |

## 2. Drobne decyzje

| Decyzja | Dlaczego |
|---|---|
| W „najpierw wybrane” zaznaczenie nie przesuwa wiersza od razu. Po zmianie wyboru pojawia się „Ułóż ponownie” | Wiersz uciekałby spod kursora |
| Filtr może ukryć wybrane oferty, ale wtedy widać ile | Są w koszcie, więc nie mogą zniknąć po cichu |
| Kolor spełnia filtr, gdy spełnia go choć jeden dostępny rozmiar | Tak samo jak w C |
| Oferta usunięta w potwierdzeniu zostaje przekreślona z „Przywróć” | Cofnięcie pomyłki bez powrotu do listy. Po zamknięciu okna jest odznaczona |
| Wybór czyści się po wysłaniu | Tych samych ofert nie da się wysłać dwa razy, a w trakcie można wybierać następne |
| Oferta wysłana do włączenia ma zieloną przerywaną ramkę | Wiadomo, że jest zajęta, choć jeszcze nie wyróżniona |
| Stan akcji jest nad listą, a lista ofert z wynikami pod „Szczegóły” | Okno nie blokuje pracy |
| Sortowanie w nagłówkach dotyczy pozostałych ofert | Tak samo jak w C |

## 3. Słabe strony

- **Mało wierszy na ekranie.** Przełącznik pod rozmiarami podnosi zaznaczony wiersz do około 145 px, więc przy 1280 × 900 widać 4 propozycje. 20 propozycji to około 4 ekrany.
- Sortowanie ustawia kolory, nie pojedyncze oferty.
- Filtr od 1 zamówienia ukrywa większość nowych.

## 4. Nowe komponenty spoza `components/ui`

Switch (shadcn), Badge, pasek postępu, siatka rozmiarów, przyklejony pasek. Wspólny dla panelu: widok „Akcje w tle”.
