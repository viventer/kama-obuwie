# F9. Wspólne zasady makiet

Trzy warianty (A, B, C) i synteza D (§6). Warianty A–C projektuje i buduje osobny agent: sam robi plan, sam rozstrzyga szczegóły i nie zna pozostałych wariantów. Tu i w [spec.md](spec.md) jest to, co ustalone z użytkownikiem. O reszcie decyduje agent wariantu.

## 1. Cel

Pracownik zleca akcję i zajmuje się czymś innym. Wraca tu z jednego z trzech powodów:

1. **coś się nie udało:** co, dlaczego i co ma teraz zrobić. To najważniejsze,
2. coś trwa: ile jeszcze i czy wszystko w porządku,
3. coś się skończyło: czy na pewno i gdzie jest wynik, np. etykiety do druku.

Pracownik widzi to wiele razy dziennie, zwykle przez kilka sekund. Każda chwila szukania przyczyny błędu to strata.

## 2. Ustalone zasady

Pełna lista: [spec.md](spec.md) §3 i §10. Nie wolno ich zmieniać, w szczególności:

- wiersz to akcja, a nieudane elementy z powodami widać bez klikania (do 5, reszta po rozwinięciu),
- kolejność: nieudane, trwające, zakończone; trwająca akcja z błędami jest tylko w trwających,
- filtry: Wszystkie, Nieudane, Trwające, Udane, „Tylko moje”, rodzaj, szukanie; działają razem,
- wszyscy widzą i ponawiają wszystkie akcje, przy akcji jest autor,
- „Ponów” przy elemencie i „Ponów nieudane” przy akcji; zbiorcze ponowienie pomija błędy danych i „Wymaga sprawdzenia”, a pracownik ma to rozumieć,
- „Wymaga sprawdzenia”: link do usługi, „Wykonało się”, „Nie wykonało się, ponów” z ostrzeżeniem,
- „Zatrzymaj” pomija tylko nierozpoczęte elementy, po potwierdzeniu,
- „Oznacz jako załatwione” zdejmuje akcję z nieudanych i niczego nie wykonuje,
- stały wskaźnik na każdej stronie panelu, po kliknięciu podgląd do 6 pozycji **bez** przycisków ponawiania, klik prowadzi do akcji w zakładce,
- komunikat o końcu tylko o moich akcjach,
- wystawianie: jedna akcja na model, kolory jako grupy; karta modelu pokazuje tę samą akcję z tymi samymi przyciskami.

**Układ szkicu w spec §3.3 nie jest projektem.** Obowiązuje treść i kolejność, nie wygląd. Szkiców „Akcje w tle” w makiecie F7 nie naśladuj.

**Nie ma:** AI, powiadomień e-mail, ustawień, statystyk, cofania wykonanych elementów, zaznaczania wielu akcji. Dobry pomysł spoza zasad zapisz w swoim planie jako sugestię.

## 3. Czym mają się różnić warianty

Sposobem czytania i załatwiania spraw, a nie ozdobami: jak ułożone są akcje i elementy, gdzie widać szczegóły, jak odróżnia się „napraw dane”, „ponów” i „sprawdź”, co dzieje się z wierszem po ponowieniu, gdzie jest i jak wygląda wskaźnik.

## 4. Ekrany i stany

Te same nazwy `data-screen` w każdym wariancie. Oznaczają momenty pracy, nie osobne strony.

| Ekran | Stany |
|---|---|
| `Akcje w tle` | pełna lista, tylko trwające, brak akcji, filtr bez wyników, ładowanie, błąd odczytu |
| `Nieudane` | różne powody, 100 nieudanych, udane z ostrzeżeniem, po ponowieniu, oznaczanie jako załatwione |
| `Wymaga sprawdzenia` | element, ostrzeżenie przed ponowieniem, po decyzji „Wykonało się” |
| `Trwające` | w toku z błędem, potwierdzenie zatrzymania, po zatrzymaniu |
| `Wystawianie modelu` | w toku, częściowo nieudane, udane |
| `Wskaźnik` | nic się nie dzieje, trwa, nieudane i trwa, rozwinięta lista, inna strona panelu |
| `Komunikat` | udana z wynikiem, z błędami |

- `Wystawianie modelu` to **karta modelu z F1, etap Publikacja**, a nie zakładka: pokaż prosty zarys strony i na niej tę samą akcję.
- `Wskaźnik` i `Komunikat` pokaż na zarysie innej strony panelu, np. Zamówienia. Wskaźnik ma być też widoczny na pozostałych ekranach.

**Działa naprawdę**, na danych z `f9.js`: filtry i szukanie, rozwijanie, ponawianie (element przechodzi przez „w toku” do wyniku, liczniki i sekcje się zmieniają), zatrzymanie, załatwienie, decyzja przy „Wymaga sprawdzenia”, podgląd pod wskaźnikiem. Trwająca akcja powoli postępuje. Zmiana danych w tle nie może przewijać strony, zabierać fokusu ani zamykać tego, co pracownik otworzył. Przejście do innego stanu w przełączniku zaczyna od czystych danych.

## 5. Pliki

```text
mockup/
  f9.js                   wspólne: dane, liczniki, zdjęcia (opis pól w nagłówku)
  akcje-<x>.html          wariant (x = a, b, c, d)
  akcje-<x>.js, .css      kod i style wariantu
plan-<x>.md               plan wariantu, decyzje, słabe strony i sugestie jego agenta
```

`data-variants="akcje-a.html,akcje-b.html,akcje-c.html,akcje-d.html"`. Plików wspólnych (`f9.js`, `shared/`, ten plik, `spec.md`) agent wariantu nie zmienia.

Szerokość laptopa (1280–1440 px), wygląd panelu z `shared/`, oba motywy. Pracownik zalogowany to „Ty”. Dziś jest 11.12.2026, 10:20.

## 6. Wariant D

Wybór użytkownika z 2026-12-11: widoki akcji i wystawiania z A, wskaźnik i komunikat z B. Wybrane części wyglądają i działają jak w źródle. Do tego:

1. wspólny powód: jeden wiersz i „Ponów poprawione (N)”,
2. zatrzymana akcja z błędami zostaje w „Nieudanych”,
3. „Wykonało się” wymaga numeru przesyłki albo oferty,
4. elementy akcji załatwionej ręcznie nadal można ponowić.

Nowe stany: `Nieudane` → wspólny powód; `Wymaga sprawdzenia` → podanie numeru, numer nieznany. Dane tylko dla D (wspólne błędy zdjęcia i ceny) są na początku `akcje-d.js`, żeby nie zmieniać wariantów A–C.
