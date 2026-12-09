# Baseline (Etap 0.4)

Stan zastany przed Etapem 1. Nic tu nie jest naprawiane, tylko zapisane.

- Data: 2026-12-09
- Commit: `f0e3879` (`main` z hotfixem auth i dev-stackiem)
- Node: 22.23.5 (`.nvmrc`). Na Node 26 `next build` kończy się błędem „Failed to collect page data” (TypeError przy odczycie `prototype`), także na `main` sprzed hotfixu.
- Env: `.env.local` = kopia `.env.dev` (projekt Firebase dev `kama-obuwie-ap`).

## Wyniki

| Krok | Komenda | Wynik |
|---|---|---|
| Typy | `npx tsc --noEmit` | 0 błędów (`strict: true`) |
| Lint | `npm run lint` (`next lint`) | 0 błędów, 4 ostrzeżenia `@next/next/no-html-link-for-pages` |
| Build | `npm run build` | sukces, 125 wpisów w tabeli tras |

Ostrzeżenia lintu (`<a>` zamiast `<Link>`):
- `app/(store)/info/about/page.tsx` (2×, link do `/info/returns/`)
- `app/(store)/info/contact/page.tsx` (link do `/`)
- `components/store/global/Header.tsx` (link do `/`)

## Błędy zalogowane w trakcie buildu (build mimo to przechodzi)

- `Error: Missing env var: GOOGLE_MERCHANT_CLIENT_EMAIL` przy prerenderze `app/admin-panel/offers/merchant-center/page`. W `.env.dev` brak konfiguracji GMC (konto testowe GMC jeszcze niepodpięte, Etap 0.3).
- `brak danych dla produktu o ID: …` (kilka ID) przy generowaniu stron produktów: oferty w bazie dev wskazują na nieistniejące produkty. Do sprawdzenia, czy to tylko stan danych dev, czy też błąd spójności przy usuwaniu produktu.

## Liczby odniesienia

- Wystąpienia `any` (`: any`, `as any`, `<any>`) w `app components helpers lib server-actions firebase hooks upstash`: **92**.
- Testy automatyczne: **0**.
