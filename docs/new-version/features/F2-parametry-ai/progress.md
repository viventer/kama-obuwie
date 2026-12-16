# F2: stan prac

Znika przy scaleniu. TEST_SLOT 6. Baza: `feature/F1-wystawianie` `83c18ce2`.

| Część | Gałąź | Stan |
|---|---|---|
| Warunki 1–4 | – | spełnione 2026-12-16, pełne `npm run check`: 265 unit, 189 int, build |
| Warunek 5 | – | **niespełniony**: 403 dla obu modeli, czeka na Q2 |
| Fala 0 | `feature/F2-parametry-ai` | kontrakt i `tech-notes.md` gotowe. Listy parametrów Allegro: V1 |
| P1 | `feature/F2-parametry-ai-p1` | scalona 2026-12-16 (`898158df`) |
| R1 | – | zrobione: 10 uwag, wszystkie poprawione przez koordynatora |
| V1 | – | aplikacja sprawdzona na udawanym Gateway, 2 błędy poprawione i sprawdzone ponownie. Stack zatrzymany, baza `e2e-f2-parametry-ai` zostaje na pomiar. **Pomiar trafności czeka na Q1 i Q2** |

Koszt AI: 0 USD z 1 USD.

Pytania do użytkownika:
- **Q1** folder ze zdjęciami 5 modeli i prawdziwymi parametrami: zadane 2026-12-16, bez odpowiedzi.
- **Q2** zakup płatnych kredytów AI Gateway przed V1: zadane 2026-12-16, bez odpowiedzi.
- **Q3** „Rozmiar US”, „Rozmiar UK” i „Tęgość”: rekomendacja, żeby nie szły do AI. Bez odpowiedzi.
- **Q4** `requiredIf` dla EAN: rekomendacja, żeby obsłużyć poza F2, przed odbiorem wystawiania. Bez odpowiedzi.
