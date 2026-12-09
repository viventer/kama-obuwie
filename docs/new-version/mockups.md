# Makiety UX nowej wersji

Makieta pokazuje UX: przepływ, ekrany, stany i teksty. Wygląd jest drugorzędny, ale makieta używa tokenów i komponentów panelu, żeby implementacja była 1:1. Odpowiednik Figmy: użytkownik przed implementacją sprawdza, czy to jest to, co ma na myśli.

> Infrastruktura (serwer podglądu, `shared/`) powstaje w etapie P0 z [plan.md](plan.md). Do tego czasu ścieżki poniżej opisują stan docelowy.

## Przepływ pracy

1. **Plan makiety:** cel, ekrany, stany, teksty interfejsu. Czekasz na akceptację użytkownika.
2. **Makieta:** budujesz ją i wysyłasz link do podglądu.
3. **Warianty:** na prośbę użytkownika robisz warianty A, B, C, D. Różnią się tym, o co prosił (układ albo cokolwiek innego), a reszta zostaje identyczna.
4. **Wybór:** użytkownik wybiera wariant. Wybrany zapisujesz w `spec.md`. Odrzucone zostają do porównania, oznaczone w `spec.md` jako odrzucone. Dalsza praca tylko na wybranym.
5. **Commit** tylko na prośbę użytkownika.

## Podgląd

Jeden serwer dla wszystkich worktree: **http://localhost:4200**

- `/` to lista branchy, które mają makiety. `/<branch>/<ścieżka>` serwuje plik z danego worktree, czytany na żywo (wystarczy odświeżyć). Praca w toku jest widoczna przed merge.
- Działa jako usługa użytkownika `kama-mockups`. Sprawdzenie: `systemctl --user is-active kama-mockups`. Gdy nie działa: `systemd-run --user --unit=kama-mockups --collect python3 <główny katalog repo>/scripts/mockups.py`.
- Nie uruchamiaj drugiego serwera i nie zmieniaj portu (4100 zajmuje inny projekt).

## Pliki

```text
docs/new-version/
  shared/
    tokens.css     kopia tokenów z app/globals.css, nie edytować ręcznie kolorów
    base.css       klasy 1:1 z components/ui (button, card, tabs, dialog, sheet, table…)
    mockup.js      pasek: warianty, ekrany, motyw
    icons.svg      ikony lucide
  features/<ID>-<nazwa>/mockup/
    <przepływ>-a.html, <przepływ>-b.html …
```

Szablon pliku:

```html
<body data-variants="import-a.html,import-b.html">
  <section data-screen="Wgrywanie">…</section>
  <section data-screen="Grupowanie">…</section>
</body>
```

- Tylko HTML, CSS i trochę JS do przełączania ekranów i stanów. Bez builda i frameworków.
- Dane fikcyjne, ale realistyczne: prawdziwe nazwy kategorii i parametrów Allegro, polskie teksty interfejsu.
- Każda akcja AI pokazana we wszystkich stanach wzorca „propozycja AI” z F0 (brak, generowanie, propozycja, poprawka, zaakceptowane, błąd, limit).
- Komponent spoza `components/ui` to nowość: zgłoś ją użytkownikowi.
- Panel działa tylko na komputerze. Makiety projektujesz na szerokość laptopa, bez wersji mobilnej.

## Przed oddaniem

- makieta widoczna na :4200 i bez błędów w konsoli,
- sprawdzona w ciemnym (domyślnym) i jasnym motywie,
- link wysłany użytkownikowi, a nowe komponenty i odstępstwa wymienione.
