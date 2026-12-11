# F8. Plan wariantu D: strona klienta

Makieta: [klient-d.html](mockup/klient-d.html), [podgląd](http://localhost:4200/t3~inpost-returns-plan/features/F8-zwroty-sklep/mockup/klient-d.html). Zasady: [mockup-plan.md](mockup-plan.md) §6, [spec.md](spec.md).
D to złożenie wybranych ekranów z A, B i C. Dotyczy tylko klienta, panel bez zmian.

## 1. Co skąd i co zmienione

| Ekran | Źródło | Zmiany i powód |
|---|---|---|
| Zwroty, Potwierdzenie zamówienia | C: formularz od razu na stronie | Domyślnie numer i e-mail. „Nie mam numeru zamówienia” to osobny przycisk pod formularzem, a nie drobny link. Kto nie zna numeru, musi go zauważyć |
| Wybór zamówienia | A: karty zamówień | Jest tylko w drodze z linkiem. Kontakt mailowy zamiast telefonu |
| Produkty i Podsumowanie | A: jeden widok, powód się zwija, kwota liczy się na bieżąco | 11 powodów jako lista (§3). Blokada butów już zgłoszonych, zwróconych, odrzuconych i z wygasłym kodem |
| Kod nadania | B: kod na rysunku paczki, trzy czynności | Przy pomyłce kontakt mailowy. |
| E-maile | B: układ obecnych maili sklepu | Temat i nagłówek zaczynają się od zwrotu i mówią, co się stało. Pięć nowych maili z wytycznych i jeden dodany (§4) |

**Ujednolicone**, bo źródła się różniły: nagłówek i stopka sklepu z A, rysunki butów z A, jeden wygląd komunikatów, przycisków, numerowanych kroków i podsumowania kwoty. Odmiana słów: wszędzie „odebrane”, „e-mail”, „kod nadania”, „oddamy”.

## 2. Przebieg

**Z numerem zamówienia:** Zwroty → Produkty z podsumowaniem → Kod nadania.
**Bez numeru:** Zwroty → „Nie mam numeru zamówienia” → e-mail → Wybór zamówienia → Produkty z podsumowaniem → Kod nadania.

| Sytuacja | Kliknięcia | Pola |
|---|---|---|
| Numer, jedna para w zamówieniu | 3: Pokaż zamówienie, powód, Potwierdzam zwrot | 2 |
| Numer, jedna z dwóch różnych par | 4: dochodzi zaznaczenie butów | 2 |
| Numer, pobranie, dwie takie same pary | 4: dochodzi liczba par | 3 (numer konta; właściciel jest wpisany z zamówienia) |
| Link, jedno zamówienie, jedna para | 5: Nie mam numeru, Wyślij link, przycisk w mailu, powód, Potwierdzam zwrot | 1 |
| Link, kilka zamówień, jedna z dwóch par | 7: dochodzi wybór zamówienia i butów | 1 |

W A droga z numerem miała 5–6 kliknięć, w C 6.

## 3. Własne decyzje

| Temat | Decyzja i powód |
|---|---|
| **11 powodów** | Lista jednej odpowiedzi (RadioGroup) zamiast przycisków. Przyciski w dwóch kolumnach łamały „Wyglądają inaczej, niż się spodziewałem(-am)” na trzy linie i miały różne wysokości, więc trudno je było przejrzeć. Lista rozwijana (Select) jest krótsza, ale kosztuje jedno dotknięcie więcej przy każdych butach. Lista znika zaraz po wyborze, tak jak w A, więc długość przeszkadza tylko przez chwilę. Na komputerze ma dwie kolumny |
| „Nie chcę podawać” | Taki sam wiersz jak pozostałe, na końcu. Po wyborze: „Powód: nie podano” |
| Numer daje dostęp do jednego zamówienia | Bez linku „Inne zamówienia”, bo numer i e-mail potwierdzają tylko to zamówienie. W A ten link był |
| Jedno zamówienie do zwrotu po linku | Otwiera się od razu, jak w A. Jeśli są inne zamówienia, np. niewysłane, zostaje link „Inne zamówienia” |
| Zamówienie po 60 dniach | Komunikat widać od razu po otwarciu zamówienia, a nie dopiero po wypełnieniu formularza |
| Zamówienie 31–60 dni | Działa jak każde inne, bez ostrzeżeń. Na karcie zamówienia nie ma terminu zwrotu |
| Pierwszy zwrot z kilku zamówień | Na stronie z kodem jest link do pozostałych zamówień. Link z maila działa raz, więc bez tego klient musiałby zaczynać od nowa |
| Ponowne pokazanie kodu | Ta sama droga co zgłoszenie. Dodane pytanie „Nie mam już kodu nadania” |
| Dodatkowe stany | Nie mam numeru, część już zgłoszona, w całości zgłoszone, kod wygasł, zwrot odrzucony |

## 4. E-maile

| Wiadomość | Nagłówek |
|---|---|
| link | Pomożemy Ci ze zwrotem |
| potwierdzenie z kodem | Dziękujemy, mamy Twoje zgłoszenie zwrotu |
| potwierdzenie bez kodu | Dziękujemy, mamy Twoje zgłoszenie zwrotu |
| nowy kod | Mamy dla Ciebie nowy kod do zwrotu |
| zwrot wstrzymany | Prosimy o pomoc w sprawie Twojego zwrotu |
| odrzucony po sprawdzeniu paczki | Niestety nie możemy przyjąć tego zwrotu |
| wpłata zwrócona | Pieniądze za zwrot są już w drodze |
| wpłata zwrócona w niższej kwocie | Pieniądze za zwrot są już w drodze |

Kod wydany później z powodu awarii InPost to ten sam mail co „nowy kod”, z nagłówkiem „Mamy już kod do Twojego zwrotu” i bez zdania o poprzednim kodzie.

## 5. Co wyszło ze sprawdzenia planu przed budową

1. **Wygasły link** nie pamięta adresu. Formularz prosi o e-mail od nowa, pole jest puste.
2. **Brak zgodności numeru i e-maila** podświetla oba pola. Podświetlenie jednego zdradzałoby, które jest złe.
3. **Pominięcie wyboru zamówienia** mogło ukryć kod do wcześniej zgłoszonego zwrotu. Stąd link „Inne zamówienia”.
4. **Wygasły kod w danych z planu:** z zamówień tylko `R3VNC84` jest dość stare, żeby 14-dniowy kod zdążył wygasnąć. Dlatego ten stan używa tego zamówienia (zgłoszone 10.11, kod do 24.11).
5. **Dostawa przy drugiej części zwrotu:** oddajemy ją, gdy reszta wróciła wcześniej. Buty odrzucone albo z wygasłym kodem nie liczą się jako zwrócone.
6. **Zwijanie po wyborze powodu:** przy prawdziwym RadioGroup strzałki klawiatury od razu zmieniają odpowiedź. Zwijać trzeba dopiero po kliknięciu, spacji albo Enterze.

## 6. Nowe komponenty spoza `components/ui`

- **Komunikat w treści** (odpowiednik shadcn Alert).
- **Paczka z kodem**, z B.
- **Numerowane kroki** i **karta zamówienia**: zwykły układ z Button i Card.

Z `components/ui`: Button, Card, Input, Label, Textarea, Checkbox, RadioGroup, Accordion (pytania na stronie Zwroty), Separator.

## 7. Znane słabości

- Przy kilku różnych parach podsumowanie na telefonie jest daleko. W sklepie to rzadkość.
- Lista 11 powodów zajmuje na telefonie ponad pół ekranu, dopóki klient czegoś nie wybierze.
- Klient z pomyłką czeka na odpowiedź mailową. To świadoma decyzja, ale przyniesie trochę dodatkowych wiadomości.
- Przyklejony nagłówek sklepu zabiera na telefonie ok. 140 px. Taki jest w aplikacji.
- Makieta nie ma zamówienia anulowanego ani wysłanego, ale jeszcze nieodebranego.

## 8. Luki do rozstrzygnięcia

| Temat | Problem | Co pokazuje makieta |
|---|---|---|
| Termin nadania po awarii InPost | 14 dni od zgłoszenia czy od kodu | Od otrzymania kodu |
| Zamówienie wysłane, ale nieodebrane | spec blokuje tylko niewysłane, a termin liczymy od odebrania | Nie pokazano |
