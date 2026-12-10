# F1. Wspólne zasady makiet

Trzy warianty (A, B, C) tego samego przepływu. Każdy projektuje i buduje osobny agent. Przed budową sam sprawdza swój plan i rozstrzyga szczegóły. Tu jest tylko to, co wspólne i ustalone.

## 1. Ustalone zasady przepływu

Źródłem jest [spec.md](spec.md). Najważniejsze:

- Import, poprawianie grup i łączenie w modele odbywa się w **jednym wspólnym oknie dla wszystkich modeli**, aż osoba od zdjęć skończy pracę.
- Po zatwierdzeniu modele rozdzielają się na **osobne karty**. Można zatwierdzić tylko modele z kompletem danych.
- W karcie widać **jeden etap naraz**. Etapy: Zdjęcia, Dane podstawowe, Parametry, Tytuł, Opis, Wystawienie. Można je otwierać w dowolnej kolejności.
- Etapy 1–5 kończy ręczne „Gotowe”.
- Publikacja obejmuje cały model i trwa w tle.

## 2. Czym mają się różnić warianty

- Sposobem wybierania etapu w karcie. Każdy wariant ma inny.
- Nie tylko tym: także przebiegiem importu, przełączaniem modeli, listą wersji roboczych i pracą wewnątrz etapów.
- Liczy się przebieg pracy użytkownika. Wygląd może być prawie identyczny, a powtarzalne elementy wspólne.

## 3. Ekrany

Te same nazwy `data-screen` w każdym wariancie, żeby przełączenie A/B/C pokazywało ten sam moment pracy:

`Wystawianie`, `Import`, `Zdjęcia`, `Dane podstawowe`, `Parametry`, `Tytuł`, `Opis`, `Wystawienie`, `Wynik`, `Po wystawieniu`

`Po wystawieniu` jest identyczny we wszystkich wariantach i pochodzi ze wspólnego pliku.

## 4. Stany do pokazania

| Ekran | Stany |
|---|---|
| Wystawianie | pusty, przeciąganie plików, niedokończony import, lista, ktoś edytuje |
| Import | wgrywanie, błąd pliku, grupy do poprawy, brak danych, kod istnieje w wersji roboczej, w wystawionym modelu, ten sam kolor, stary produkt, zatwierdzenie całości i części |
| Zdjęcia | w obróbce, wycięte, błąd obróbki, podmienione ręcznie, etap gotowy, „Gotowe” cofnięte po dołączeniu koloru |
| Dane podstawowe | puste pola blokują „Gotowe”, dostępność wspólna, rozdzielona na kolory, rozmiar z 0, same zera |
| Parametry, Tytuł, Opis | wzorzec AI: brak, generowanie, propozycja, poprawka, zaakceptowane, błąd, limit |
| Wystawienie | braki z odnośnikami, gotowe, rozmiary bez oferty, kolor z samymi zerami, model z samymi zerami, odłożenie koloru |
| Wynik | w toku, sukces, częściowa porażka, ponawianie |
| Każdy etap | zapisywanie, zapisano, błąd zapisu, edytuje ktoś inny (tylko podgląd) |
| Karta z samym nowym kolorem | dane przejęte i zablokowane, ceny podpowiedziane |

Szczegóły działania AI należą do F2–F5. Tu wystarczy miejsce i stany.

## 5. Pliki

```text
mockup/
  f1.js, f1.css              wspólne: dane, zdjęcia, ikony, reguły, ekran „Po wystawieniu”
  wystawianie-<x>.html       wariant (x = a, b, c)
  wystawianie-<x>.js, .css   kod i style wariantu
plan-<x>.md                  plan wariantu i decyzje jego agenta
```

Plików wspólnych (`f1.*`, `shared/`) agent wariantu nie zmienia.

Dane i osoby są fikcyjne. Jeden import: 48 zdjęć, 8 kolorów, 4 modele: but damski w 3 kolorach z brakującym rozmiarem, dziecięcy w 2 kolorach z różnymi tytułami, męski w 2 kolorach (jeden z samymi zerami) i nowy kolor wystawionego modelu.
