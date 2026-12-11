# F8. Wspólne zasady makiet

Trzy warianty (A, B, C). Każdy projektuje i buduje osobny agent: sam robi plan, sam rozstrzyga szczegóły i nie zna pozostałych wariantów. Tu jest tylko to, co ustalone z użytkownikiem. Czego tu ani w [spec.md](spec.md) nie ma, o tym decyduje agent wariantu.

## 1. Ustalone zasady przepływu

Źródłem jest [spec.md](spec.md). Najważniejsze:

**Klient (sklep)**
- Potwierdza zamówienie na jeden z dwóch sposobów: link wysłany na e-mail albo numer zamówienia i e-mail. Link jest drogą główną.
- Po samym e-mailu strona nigdy nie zdradza, czy istnieją zamówienia. Komunikat jest zawsze ten sam.
- Link działa raz i wygasa po 30 minutach.
- Klient wybiera zwracane produkty, ilość i powód. Opis jest opcjonalny.
- Przy pobraniu numer konta i właściciel są wymagane.
- Zwrot w terminie dostaje kod od razu. Po 30 dniach od doręczenia czeka na decyzję sklepu.
- Kod jest ważny 14 dni. Wystarczy napisać go na paczce i nadać ją w dowolnym Paczkomacie. Nadanie jest bezpłatne.
- Nie można zwrócić zamówienia niewysłanego ani anulowanego, ani drugi raz tego samego produktu.

**Pracownik (panel)**
- Jedna tabela dla zwrotów ze sklepu i z Allegro, z filtrem źródła i statusu oraz wyszukiwaniem. Zwroty z Allegro zachowują obecne działania.
- Ręcznej decyzji wymagają tylko zgłoszenia po terminie: akceptacja albo odrzucenie z powodem.
- Śledzimy tylko dwa momenty: nadanie i dostarczenie do nas. Statusy odświeżają się o 12:00, 14:00 i 16:00 oraz przyciskiem „Odśwież statusy”.
- Po przyjęciu paczki pracownik zatwierdza zwrot wpłaty. Produkty i kwota są podpowiedziane i można je zmienić.
- Stan magazynowy wraca domyślnie. Przy uszkodzonych butach można to wyłączyć dla wybranego produktu. Nie zmienia to kwoty.
- P24 zwracamy z panelu, a zwrot jest zakończony dopiero po potwierdzeniu z P24. Przy pobraniu pracownik robi przelew w banku i potwierdza to w panelu.
- Koszt dostawy oddajemy przy zwrocie całego zamówienia, także gdy całość wraca w kilku zwrotach. Przy zwrocie części nie.
- Wpłatę P24 można zwrócić także z zamówienia i przy jego odrzucaniu.

## 2. Zakres i pliki

```text
mockup/
  klient-<x>.html    strona sklepu i wiadomości e-mail (x = a, b, c)
  panel-<x>.html     panel administracyjny
  <x>.css, <x>.js    wspólne dla obu plików wariantu, jeśli potrzebne
plan-<x>.md          plan wariantu i decyzje jego agenta
```

- **Klient:** przede wszystkim telefon (390 px), ale musi dobrze działać także na komputerze. To wyjątek od zasady „tylko komputer” z [mockups.md](../../mockups.md), która dotyczy panelu. Wygląd ma pasować do obecnego sklepu.
- **Panel:** szerokość laptopa, wygląd i układ pasujące do obecnych stron Zwroty i Zamówienia.
- Plików wspólnych (`shared/`, ten plik, `spec.md`) agent wariantu nie zmienia.

## 3. Ekrany

Te same nazwy `data-screen` w każdym wariancie, żeby przełączenie A/B/C pokazywało ten sam moment. **Nazwy oznaczają momenty, a nie osobne strony.** Wariant może połączyć kilka momentów na jednej stronie. Wtedy ekran pokazuje tę stronę w danym momencie.

- **Klient:** `Zwroty`, `Potwierdzenie zamówienia`, `Wybór zamówienia`, `Produkty`, `Podsumowanie`, `Kod nadania`, `E-maile`
- **Panel:** `Zwroty`, `Decyzja po terminie`, `Zatwierdzenie zwrotu`, `Wpłata w zamówieniu`

## 4. Stany do pokazania

| Ekran | Stany |
|---|---|
| Potwierdzenie zamówienia | formularz, link wysłany, błędny e-mail, numer i e-mail się nie zgadzają, link wygasł lub użyty, za dużo prób |
| Wybór zamówienia | kilka zamówień, jedno, żadnego do zwrotu, zamówienie niewysłane, w całości zwrócone, po terminie |
| Produkty | jeden produkt, kilka, kilka sztuk tego samego, część już zwrócona, pobranie z numerem konta, błędny numer konta |
| Podsumowanie | zwrot całości z dostawą, zwrot części, pobranie, wysyłanie |
| Kod nadania | kod wydany, czeka na decyzję, InPost nie odpowiada |
| E-maile | link, potwierdzenie z kodem, czeka na decyzję, odrzucenie, wpłata zwrócona |
| Zwroty (panel) | lista, pusta, ładowanie, błąd Allegro, odświeżanie statusów, wynik filtra bez trafień, „Wymaga sprawdzenia” |
| Decyzja po terminie | do decyzji, odrzucanie z powodem, po akceptacji |
| Zatwierdzenie zwrotu | P24 całość, P24 część, pobranie, uszkodzone buty, zmieniona kwota, paczka jeszcze nie dotarła, w toku, sukces, odmowa P24, brak odpowiedzi P24, wpłata zwrócona, ale stan nie wrócił |
| Wpłata w zamówieniu | zamówienie P24, odrzucanie opłaconego zamówienia, wpłata już zwrócona częściowo |

## 5. Dane

Fikcyjne, takie same w każdym wariancie. Dziś jest 11.12.2026.

| Zamówienie | Klient | Pozycje | Dostawa | Płatność | Sytuacja |
|---|---|---|---|---|---|
| `K7MPX24` | Katarzyna Nowicka | Sneakersy damskie Lavora, 38, 129,99 zł; Botki damskie Lavora, 38, 179,99 zł | 0,00 zł | P24 | doręczone 04.12, w terminie |
| `B4TRW94` | Katarzyna Nowicka | Kapcie domowe Befado, 38, 44,99 zł | 9,99 zł | P24 | doręczone 27.11, zwrot całości z dostawą |
| `H9DQS64` | Tomasz Zieliński | Trampki męskie Big Star, 43, 2 × 89,99 zł | 0,00 zł | pobranie | doręczone 01.12 |
| `R3VNC84` | Anna Wójcik | Półbuty dziecięce Kornecki, 31, 119,99 zł | 0,00 zł | P24 | doręczone 02.11, po terminie |
| `W6JYL44` | Katarzyna Nowicka | Kozaki damskie Lavora, 38, 249,99 zł | 0,00 zł | P24 | jeszcze niewysłane |

Nazwy produktów mają układ jak w sklepie: kategoria i marka, bez nazwy modelu. W panelu dodatkowo co najmniej trzy zwroty z Allegro w różnych statusach, w tym jeden za pobraniem. Adresy e-mail w domenie `example.com`, numery kont zmyślone.

## 6. Wariant D: strona klienta

Synteza A, B i C według wytycznych użytkownika z 2026-12-11. Dotyczy tylko klienta, panel bez zmian. Gdzie ta część różni się od §1, §3 i §4, obowiązuje ta część.

| Ekran | Źródło | Zmiany |
|---|---|---|
| Zwroty i potwierdzenie zamówienia | C | Domyślnie numer zamówienia i e-mail. Osobna opcja „Nie mam numeru zamówienia” wysyła link. |
| Wybór zamówienia, Produkty, Podsumowanie | A | Produkty i podsumowanie to jeden widok. |
| Kod nadania | B | |
| E-maile | B | Nagłówek i przycisk mają mówić wprost o zwrocie. W mailu z linkiem: nagłówek „Zgłoś zwrot”, przycisk „Wybierz zamówienie do zwrotu”. |

**Poprawki:**
- Kontakt: zawsze najpierw e-mail, telefon najwyżej jako dodatkowy.
- Powody zwrotu z [spec.md](spec.md) §3.6, razem z „Nie chcę podawać”.
- Klient nie może anulować, poprawić ani ponowić zgłoszenia. Przy kodzie, przy butach już zgłoszonych i przy wygasłym kodzie jest kontakt mailowy.
- Po 60 dniach od odbioru zwrotu nie da się zgłosić: komunikat i „Napisz do nas”.
- Nagłówki i treść maili są uprzejme, ale od razu wiadomo, że chodzi o zwrot. Ma to pierwszeństwo przed nagłówkiem „Zgłoś zwrot” z tabeli wyżej.
- Zwrot 31–60 dni od odbioru działa jak każdy inny. Bez stanów, ostrzeżeń i maili „po terminie”.
- Mail o odrzuceniu po sprawdzeniu paczki pyta, czy odesłać ją do klienta, czy na inny adres. Kontakt mailem lub telefonem.
- Nowe maile: nowy kod, zwrot wstrzymany, zwrot odrzucony po sprawdzeniu paczki, wpłata zwrócona w niższej kwocie, potwierdzenie zgłoszenia bez kodu przy awarii InPost.

## 7. Panel: wariant A zaakceptowany

Użytkownik wybrał panel A (2026-12-11). Gdzie ta część różni się od §1, §3 i §4, obowiązuje ta część.

- Bez ekranu `Decyzja po terminie` i statusu „Do decyzji”. W karcie jest tylko informacja, ile dni po terminie zgłoszono zwrot.
- Bez ekranu `Wpłata w zamówieniu`. Wpłatę oddajemy tylko za zgłoszone zwroty.
- Nowe ekrany: `Wstrzymanie i odrzucenie`, `Nowy kod`.
- Stan magazynowy wraca od razu, niezależnie od odpowiedzi P24.
