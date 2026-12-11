# F9. Wariant D: synteza

Makieta: [mockup/akcje-d.html](mockup/akcje-d.html). Zasady wspólne: [mockup-plan.md](mockup-plan.md) §6. Zaakceptowany przez użytkownika 2026-12-11.

## 1. Skąd co pochodzi

| Część | Źródło |
|---|---|
| zakładka, wiersze spraw, karta modelu, okna, „Ułóż listę” | A, uzasadnienie w [plan-a.md](plan-a.md) |
| wskaźnik, podgląd, komunikaty | B, uzasadnienie w [plan-b.md](plan-b.md) |
| wspólny powód, numer przy „Wykonało się” | nowe, przyjęte przez użytkownika 2026-12-11 |

## 2. Co nowe względem A

- **Wspólny powód.** Elementy z tym samym powodem i tym samym miejscem poprawki to jeden wiersz z listą rozmiarów, przyciskiem „Popraw…” i „Ponów poprawione (N)”. Po ponowieniu wiersz zostaje i pokazuje wynik. Przy szukaniu elementy są osobno, żeby było widać ten szukany.
- **Numer przy „Wykonało się”.** Okno z jednym polem. Błędy: brak numeru, zły format, numer nieznany usłudze.
- **Komunikat tylko tam, gdzie nie widać wyniku.** Nie ma go w zakładce ani w karcie tego modelu. Kilka komunikatów układa się jeden nad drugim.
- **Podgląd nie zmienia kolejności, gdy jest otwarty**, więc pozycja nie ucieka spod kursora.

## 3. Decyzje agenta, przyjęte przez użytkownika

| Decyzja | Powód |
|---|---|
| Ten sam powód, ale różne miejsca poprawki (np. dwa zamówienia ze złym telefonem), zostaje w osobnych wierszach | jedna poprawka ich nie załatwi, a „Ponów poprawione” zachęcałoby do ponowienia niepoprawionych |
| „Ponów poprawione” działa też bez poprawki. Wtedy wraca „wynik ten sam” | panel nie wie na pewno, czy poprawka rozwiązuje problem. Błąd danych nic nie kosztuje |
| Akcja tylko z ostrzeżeniami ma w podglądzie nazwę „Wymaga uwagi” | wszystko się wykonało, więc „Nieudana” byłoby nieprawdą |
| Udany komunikat znika po 10 s, ale nie spod kursora | zawiera przycisk wyniku, więc musi dać czas na kliknięcie |

## 4. Słabe strony

- Przy 3 nieudanych akcjach „Trwające” są poniżej pierwszego ekranu przy 1280 × 800.
- „Ułóż listę” to dodatkowe pojęcie. Do kliknięcia w „Nieudanych” może stać akcja z napisem „Udana” albo „Trwa”.
- Przepisanie 24 cyfr jest uciążliwe. Wklejanie działa, także ze spacjami. InPost nie pozwala szukać przesyłki po numerze zamówienia, więc przy etykietach okno może się pojawiać.
- Wskaźnik zajmuje około 56 px lewego marginesu. Przy oknie węższym niż około 1100 px zacznie nachodzić na treść.

## 5. Nowe komponenty spoza src/components/ui

Pasek postępu, komunikat z przyciskiem (`sonner` to umie, `useToast` dziś nie), pas akcji, wiersz sprawy, wiersz wspólnego powodu, wskaźnik z podglądem.
