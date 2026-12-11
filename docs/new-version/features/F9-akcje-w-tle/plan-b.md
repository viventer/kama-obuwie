# F9. Wariant B: lista i otwarta akcja obok siebie

Makieta: [mockup/akcje-b.html](mockup/akcje-b.html). Zasady wspólne: [mockup-plan.md](mockup-plan.md), [spec.md](spec.md).

## 1. Przebieg pracy

Po lewej jest lista wszystkich akcji, po prawej jedna otwarta. Lista odpowiada na pytanie „co się nie udało i dlaczego”: pod każdą nieudaną akcją są elementy z powodami, bez klikania. Prawa strona służy do załatwiania: pełny powód, co zrobić i przyciski.

1. Strona otwiera się z pierwszą nieudaną akcją po prawej. Pierwsza sprawa nie wymaga żadnego kliknięcia.
2. Klik w powód na liście otwiera akcję od razu na tym elemencie.
3. Po ponowieniu element zostaje na swoim miejscu: „w toku”, potem „gotowe”. Na liście akcja zmienia sekcję, ale to, na co pracownik patrzy, się nie rusza.
4. Gdy w akcji nic już nie zostało, pojawia się „Następna nieudana: …”.

## 2. Odrzucone układy

1. **Jedna kolumna rozwiniętych akcji (szkic ze spec).** Przyciski są bliżej, ale każde ponowienie przenosi akcję do innej sekcji i przesuwa stronę pod ręką. 100 nieudanych albo rozwinięte udane spychają resztę w dół.
2. **Podział według tego, co zrobić: Popraw, Sprawdź, Ponów.** Dobrze rozróżnia decyzje, ale rozrywa akcję na trzy miejsca, a ustalony wiersz to akcja.
3. **Nieudane szeroko po lewej, trwające i zakończone w wąskiej kolumnie.** Zero klikania, ale zakończona akcja nie ma gdzie pokazać elementów, a karta modelu potrzebowałaby drugiego projektu szczegółów.
4. **Wąska lista samych tytułów i szczegóły obok.** Najprostszy podział, ale powody widać tylko w otwartej akcji. Łamie główną zasadę.

## 3. Układ

- **Filtry** w jednym wierszu: stan, „Tylko moje”, rodzaj, szukanie. Liczby przy stanach uwzględniają pozostałe filtry.
- **Lista (ok. 38%)**: Nieudane, Trwające, Zakończone. Pod akcją do 5 elementów z powodem, potem „i jeszcze 95”. Ikona mówi, co zrobić: ołówek = popraw, lupa = sprawdź, strzałki = ponów. Na liście nie ma przycisków.
- **Otwarta akcja (ok. 62%)** zostaje na ekranie przy przewijaniu listy. U góry stale: nazwa, autor, wynik, przyciski całej akcji. Niżej: do załatwienia, trwające, pominięte, udane.
- **Karta modelu** używa dokładnie tej samej prawej strony, na pełną szerokość.
- **Wskaźnik** jest w lewym marginesie pod przyciskiem menu, w pionie: nieudane, pod nimi trwające.

## 4. Decyzje

| Decyzja | Uzasadnienie |
|---|---|
| Przyciski tylko po prawej | Jedno miejsce działania. Przycisk w liście byłby bez pełnego powodu i ostrzeżenia |
| Rodzaj sprawy to ikona i słowa: „Popraw dane”, „Wymaga sprawdzenia”, „Można ponowić” | Pracownik wie, co zrobić, zanim przeczyta powód. Nie zależy od koloru |
| Przy ostrzeżeniu stan akcji to „Wymaga uwagi”, choć jest w „Nieudanych” | Wszystkie oferty są włączone, więc „Nieudana, 8 z 8” byłoby sprzeczne |
| Najpierw poprawki i sprawdzenia, na końcu zwykłe ponowienia | Przy 100 nieudanych 2 oferty wymagające poprawki są na górze, a nie na 51. miejscu. Przy kolorach kolejność działa wewnątrz koloru |
| Pod „Ponów nieudane” stale widać, ile ponowi i co pominie | Pomijanie ma być zrozumiałe przed kliknięciem |
| „Ponów nieudane” znika, gdy nie ma czego ponowić, i zastępuje je zdanie dlaczego | Wyszarzony przycisk nie mówi, co zrobić |
| „Nie wykonało się, ponów” i „Zatrzymaj” otwierają okno | To jedyne dwie decyzje z kosztem. Okno ma też link do usługi |
| „Oznacz jako załatwione” bez okna | Spec wymaga jednego kliknięcia. Elementy dalej można ponowić, więc pomyłka nie jest groźna |
| Lista nie zmienia kolejności, gdy kursor albo fokus klawiatury jest nad nią | Koniec akcji w tle nie podstawi innego wiersza pod kursor |
| Wskaźnik w marginesie, a nie nad treścią | Margines panelu jest pusty na całej wysokości, więc niczego nie zasłania |
| Szukanie pokazuje znaleziony element pod akcją, także udany | Inaczej nie wiadomo, czemu akcja jest na liście |
| Bez komunikatu o końcu, gdy ta akcja jest właśnie otwarta | Wynik widać na ekranie. Ta sama zasada co w F1 |

| Przy akcji z jednym elementem nie ma „Ponów nieudane” | Dwa przyciski obok siebie robiłyby to samo |
| Zatrzymana akcja z błędem jest w „Zakończonych”, ale jej błędy widać na liście i można je ponowić | Dosłownie według spec §3.3. Ryzyko: po 7 dniach błąd zniknie. Do decyzji użytkownika |
| „Pobierz etykiety” nie liczy przesyłki potwierdzonej przez „Wykonało się” | Panel nie dostał jej pliku. Do decyzji użytkownika |

## 5. Krytyka planu i poprawki

- Druga nieudana akcja wymaga dodatkowego kliknięcia. **Poprawka:** klik w powód prowadzi wprost do elementu, a po skończeniu akcji jest „Następna nieudana”.
- Załatwiony element znikał i następny wskakiwał pod kursor. **Poprawka:** zostaje z wynikiem do zmiany akcji.
- Po kliknięciu „Ponów” przycisk znika razem z fokusem. **Poprawka:** fokus przechodzi na element.
- Filtr „Nieudane” i ponowienie usuwały akcję z listy razem ze szczegółami. **Poprawka:** otwarta akcja zostaje po prawej, dopóki pracownik nie zmieni filtra.
- Okno zatrzymania mogło zostać otwarte po końcu akcji. **Poprawka:** zmienia treść na „Akcja już się skończyła”.
- Długa akcja chowała przyciski. **Poprawka:** nagłówek otwartej akcji jest przyklejony.

## 6. Słabe strony

- Powody otwartej akcji widać dwa razy: krótko po lewej i w całości po prawej.
- Ponowienie w innej akcji to dwa kliknięcia zamiast jednego.
- Prawa strona ma własne przewijanie, więc przy długich akcjach są dwa paski przewijania.
- Poniżej ok. 1200 px obie kolumny robią się za ciasne.
- Wskaźnik pokazuje same liczby z ikonami. Znaczenie tłumaczy podpowiedź i podgląd, a nie stały tekst.

## 7. Nowe komponenty spoza `src/components/ui`

- pasek postępu,
- wskaźnik z podglądem (na Popover),
- otwarta akcja (wspólna dla zakładki i karty modelu),
- układ lista i szczegóły z przyklejoną prawą stroną.

## 8. Sugestie spoza zasad (niezbudowane)

- „Cofnij” po oznaczeniu jako załatwione.
- Adres z wybraną akcją, żeby można było wysłać link drugiej osobie.
- Informacja przy „Popraw”, że dane zmieniły się od ostatniej próby. Dziś pracownik musi pamiętać, czy już poprawił.
