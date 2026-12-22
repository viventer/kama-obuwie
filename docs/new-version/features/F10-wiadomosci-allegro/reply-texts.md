# F10 reply texts (step A1.9)

Draft of the coordinator, 2026-12-19, **not accepted yet**. After acceptance the templates go to `seed-templates.ts` and the tone to the initial value of `tone`. Copy is Polish on purpose. `{field}` is filled in by code.

Owner, 2026-12-19:

- Exchange for another size: return and a new purchase, no direct exchange.
- Request to send the claimed shoes back: promise only the decision after the inspection, no amount and no acceptance (replaces the text of mockup D). So one variant, C2, serves every solution chosen in the window.
- Tone and the remaining texts: the owner wants them based on real conversations. Consent for one read of production Allegro: the last 100 message threads plus discussions and claims, read only, personal data masked by a script before analysis, files outside the repository and deleted afterwards. Blocked 2026-12-19: the production app lacks the messaging and disputes scopes. The owner will add them, reconnect the account and say so in the thread. Until then this draft is used.
- A3 and B1 say that the size was sold out, but data only shows a partial refund. With another reason for the refund the text is false, only a person can catch it.

## Tone (`replies.tone`)

- Zaczynaj od „Dzień dobry,”, bez imienia. Kończ „Pozdrawiamy” i w nowej linii „Kama Obuwie”.
- Pisz krótko: 2–5 zdań. Najpierw odpowiedź na pytanie, potem szczegóły i co dalej.
- Pisz spokojnie i po ludzku, w liczbie mnogiej („sprawdziliśmy”, „zwrócimy”). Bez emotikonów, wykrzykników i zwrotów urzędowych („uprzejmie informujemy”, „niniejszym”).
- Przepraszaj raz i tylko wtedy, gdy kupujący ma kłopot. Nie tłumacz się i nie spieraj.
- Gdy kupujący jest zdenerwowany, odnieś się do jego sprawy jednym zdaniem, zanim podasz szczegóły.
- Nie obiecuj niczego, czego nie ma w szablonie ani w informacjach o firmie.

## Company facts (`replies.company`, typed in by the owner in the panel)

- Wymiana: nie wymieniamy bezpośrednio. Kupujący zwraca buty przez formularz zwrotu Allegro i kupuje nowy rozmiar. Nie rezerwujemy rozmiarów.
- Zwroty: 30 dni od otrzymania, przez formularz zwrotu Allegro. Wpłatę oddajemy zwykle w ciągu 24 godzin od otrzymania paczki.
- Wysyłka: zamówienia opłacone do 13:00 w dni robocze wysyłamy tego samego dnia.
- Reklamacja: koszt odesłania pokrywa sklep.

## Templates

Every text starts with „Dzień dobry,” and ends with „Pozdrawiamy / Kama Obuwie”.

| Variant | Text |
|---|---|
| A1 zwrot był | przepraszamy za kłopot. Zwrot w kwocie {kwota_zwrotu} zleciliśmy {data_zwrotu} przez Allegro. Pieniądze wracają tą samą drogą, którą opłacono zamówienie, więc na koncie mogą pojawić się po kilku dniach roboczych. Jeśli nadal ich nie widać, prosimy o wiadomość, sprawdzimy to z Allegro. |
| A2 zwrotu nie było | przepraszamy, zwrot rzeczywiście nie został zlecony. Zrobimy to jeszcze dziś: {kwota_do_zwrotu} wróci tą samą drogą, którą opłacono zamówienie. |
| A3 zwrot częściowy | przepraszamy za zamieszanie. Rozmiaru {rozmiar} zabrakło w magazynie, dlatego {data_zwrotu} zwróciliśmy za niego {kwota_zwrotu}. Wysłaliśmy o tym SMS, ale widocznie nie dotarł. Pozostała część zamówienia jest bez zmian. |
| B1 rozmiar niedostępny, zwrot był | przepraszamy za zamieszanie. Rozmiaru {rozmiar} zabrakło w magazynie, dlatego nie ma go w paczce, a {data_zwrotu} zwróciliśmy za niego {kwota_zwrotu}. Wysłaliśmy o tym SMS, ale widocznie nie dotarł. |
| B2 nasz błąd | przepraszamy, to nasza pomyłka przy pakowaniu. Za brakujący rozmiar {rozmiar} zwrócimy {kwota_do_zwrotu} jeszcze dziś. |
| C1 zwrot, bez odsyłania | przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy całą kwotę: {kwota_zwrotu}. Butów nie trzeba odsyłać. |
| C2 prośba o odesłanie (każde rozwiązanie) | przepraszamy za wadę butów. {sposob_odeslania} Po otrzymaniu butów sprawdzimy je i przekażemy decyzję. |
| C3 wymiana, bez odsyłania | przepraszamy za wadę butów. Uznajemy reklamację i wyślemy nową parę w rozmiarze {rozmiar}. Wadliwej pary nie trzeba odsyłać. |
| C5 częściowy zwrot, bez odsyłania | przepraszamy za wadę butów. Uznajemy reklamację i zwrócimy część kwoty: {kwota_czesciowa}. Buty zostają u Państwa. |
| C7 buty dotarły: zwrot | buty do nas dotarły, dziękujemy. Uznajemy reklamację i zwrócimy całą kwotę: {kwota_zwrotu}. |
| C8 buty dotarły: wymiana | buty do nas dotarły, dziękujemy. Uznajemy reklamację i wyślemy nową parę w rozmiarze {rozmiar}. |
| C9 buty dotarły: częściowy zwrot | buty do nas dotarły, dziękujemy. Uznajemy reklamację i zwrócimy część kwoty: {kwota_czesciowa}. |
| D1 jak zwrot w 30 dni | przepraszamy za wadę butów. Najprościej będzie potraktować to jak zwrot w ciągu 30 dni. {sposob_odeslania} Po otrzymaniu butów zwrócimy całą kwotę: {kwota_zwrotu}. |
| E1 rozmiar dostępny | dziękujemy za wiadomość. Rozmiar {rozmiar} jest teraz dostępny i można go zamówić bezpośrednio w ofercie. |
| E2 rozmiar niedostępny | dziękujemy za wiadomość. Rozmiaru {rozmiar} niestety teraz nie mamy. |
| F1 wymiana, rozmiar dostępny | nie wymieniamy butów bezpośrednio, ale można to zrobić przez zwrot i nowy zakup. Rozmiar {rozmiar_docelowy} jest teraz dostępny w ofercie. Obecną parę prosimy zwrócić przez formularz zwrotu Allegro w ciągu 30 dni od otrzymania, a wpłatę oddamy po otrzymaniu paczki. |
| F2 wymiana, rozmiar niedostępny | rozmiaru {rozmiar_docelowy} niestety teraz nie mamy, więc nie możemy zaproponować wymiany. Buty można zwrócić przez formularz zwrotu Allegro w ciągu 30 dni od otrzymania, a wpłatę oddamy po otrzymaniu paczki. |

`{sposob_odeslania}` is a full sentence chosen by code:

- free Allegro return: „Prosimy o odesłanie butów darmową przesyłką Allegro, etykietę można wygenerować w szczegółach reklamacji.”
- our label: „Prosimy o odesłanie butów z etykietą, którą dołączamy do tej wiadomości. Przesyłka jest na nasz koszt.”
- own way: „Prosimy o odesłanie butów na adres: {name}, {line1}, {line2}, {postal code} {city}.”, with `returnsAddress` of `src/lib/constants.ts` put in by code; the model never writes an address
