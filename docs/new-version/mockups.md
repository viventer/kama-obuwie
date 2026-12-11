# Makiety UX nowej wersji

Makieta pokazuje UX: przepływ, ekrany, stany i teksty. Wygląd jest drugorzędny, ale makieta używa tokenów i komponentów panelu, żeby implementacja była 1:1. Odpowiednik Figmy: użytkownik przed implementacją sprawdza, czy to jest to, co ma na myśli.

> Infrastruktura (serwer podglądu, `shared/`) powstała w etapie P0 z [plan.md](plan.md). Działającą demonstrację wszystkiego, co opisuje ten plik, ma `features/_demo/mockup/`.

## Przepływ pracy

1. **Plan makiety:** cel, ekrany, stany, teksty interfejsu. Czekasz na akceptację użytkownika.
2. **Makieta:** budujesz ją i wysyłasz link do podglądu.
3. **Warianty:** na prośbę użytkownika robisz warianty A, B, C, D. Różnią się tym, o co prosił (układ albo cokolwiek innego), a reszta zostaje identyczna.
4. **Wybór:** użytkownik wybiera wariant. Wybrany zapisujesz w `spec.md`. Odrzucone zostają do porównania, oznaczone w `spec.md` jako odrzucone. Dalsza praca tylko na wybranym.
5. **Commit** tylko na prośbę użytkownika.

## Podgląd

Jeden serwer dla wszystkich worktree: **http://localhost:4200**

- `/` to lista branchy, które mają makiety (pliki HTML w `features/*/mockup/`, bez `features/_template/`). `/<branch>/<ścieżka>` serwuje plik z `docs/new-version/` danego worktree, czytany na żywo (wystarczy odświeżyć). Praca w toku jest widoczna przed merge.
- W adresie jest nazwa brancha z `/` zamienionym na `~`, np. `/feature~F1-wystawianie/features/F1-wystawianie/mockup/import-a.html`. Worktree bez brancha (detached) ma nazwę `@<folder>`.
- Działa jako usługa użytkownika `kama-mockups`. Sprawdzenie: `systemctl --user is-active kama-mockups`. Gdy nie działa: `systemd-run --user --unit=kama-mockups --collect python3 <główny katalog repo>/scripts/mockups.py`.
- Nie uruchamiaj drugiego serwera i nie zmieniaj portu (4100 zajmuje inny projekt).

## Pliki

```text
docs/new-version/
  shared/
    tokens.css     kopia tokenów z src/app/globals.css, nie edytować ręcznie kolorów
    base.css       klasy 1:1 z src/components/ui (button, card, tabs, dialog, sheet, table…)
    mockup.js      pasek (warianty, ekrany, motyw) i przełączniki w treści (stany, zakładki, dialogi)
    icons.svg      ikony lucide
  features/<ID>-<nazwa>/mockup/
    <przepływ>-a.html, <przepływ>-b.html …
```

Szablon pliku (`features/<ID>-<nazwa>/mockup/import-a.html`):

```html
<!doctype html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <title>F1 Import: wariant A</title>
  <link rel="stylesheet" href="../../../shared/tokens.css">
  <link rel="stylesheet" href="../../../shared/base.css">
  <script src="../../../shared/mockup.js"></script>  <!-- w head, bez defer: motyw bez mignięcia -->
</head>
<body data-variants="import-a.html,import-b.html">
<main class="panel-main">
  <section data-screen="Wgrywanie">…</section>
  <section data-screen="Grupowanie">…</section>
</main>
</body>
</html>
```

- `data-variants`: pliki wariantów, pasek pokazuje je jako A, B, C, D. Wariant otwiera się na tym samym ekranie.
- `data-screen`: widać jeden ekran naraz, wybrany jest w adresie (`#grupowanie`), więc link prowadzi do konkretnego ekranu.
- Stany w ekranie: `<div data-states="Brak,Generowanie,Propozycja"><div data-when="Brak">…</div>…</div>`. Nad blokiem pojawia się przerywana ramka z przełącznikiem (tylko w makiecie).
- Klasy komponentów w `base.css` mają nazwy z shadcn: `Button variant="important" size="sm"` to `.btn.btn-important.btn-sm`, `Card` to `.card` z `.card-header`, `.card-content`, `.card-footer` itd. Opis znaczników jest w komentarzach `base.css`.
- `.tabs` i `.toggle-group` są klikalne. `data-open="<id>"` otwiera dialog, sheet albo popover o tym id, `data-close` go zamyka.
- Ikony: `<svg class="icon"><use href="../../../shared/icons.svg#i-sparkles"/></svg>`. Brakującą ikonę dopisz do `icons.svg` z `node_modules/lucide-react` (ta sama wersja co aplikacja).
- Klasy `mockup-*` (pasek, przełącznik stanów, `.mockup-note` na adnotacje) nie są częścią projektu i nie trafiają do implementacji.

- Tylko HTML, CSS i trochę JS do przełączania ekranów i stanów. Bez builda i frameworków.
- Dane fikcyjne, ale realistyczne: prawdziwe nazwy kategorii i parametrów Allegro, polskie teksty interfejsu.
- Każda akcja AI pokazana we wszystkich stanach wzorca „propozycja AI” z F0 (brak, generowanie, propozycja, poprawka, zaakceptowane, błąd, limit).
- Komponent spoza `src/components/ui` to nowość: zgłoś ją użytkownikowi. Dotyczy to już `.badge`: w `src/components/ui` nie ma Badge.
- Panel działa tylko na komputerze. Makiety projektujesz na szerokość laptopa, bez wersji mobilnej.

## Przed oddaniem

- makieta widoczna na :4200 i bez błędów w konsoli,
- sprawdzona w ciemnym (domyślnym) i jasnym motywie,
- link wysłany użytkownikowi, a nowe komponenty i odstępstwa wymienione.
