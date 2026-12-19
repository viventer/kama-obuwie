/**
 * Renders every version of every return e-mail, with invented data, into one static HTML file for the owner to compare.
 * It opens without a server. Deleted together with the two unchosen versions (see `index.tsx`).
 *
 *   NEXT_PUBLIC_BASE_URL=https://kama-obuwie.pl node --import tsx src/modules/returns/emails/preview.tsx <output.html>
 *
 * The output stays outside the repository. The logo is inlined, so the file works offline.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { render } from "@react-email/components";
import { composeEmail } from "./index";
import type { EmailName, EmailProps, Version } from "./types";

const VERSIONS: Version[] = ["A", "B", "C"];

const TITLES: Record<EmailName, string> = {
  link: "1. Jednorazowy link",
  created: "2. Potwierdzenie zgłoszenia z kodem",
  createdWithoutCode: "3. Potwierdzenie zgłoszenia bez kodu",
  newCode: "4. Nowy kod nadania",
  held: "5. Zwrot wstrzymany",
  rejected: "6. Zwrot odrzucony (z pytaniem o paczkę)",
  refunded: "7. Wpłata zwrócona",
  refundedLower: "8. Wpłata zwrócona w niższej kwocie",
};

// A grey picture with a shoe-like shape: the mailbox of the owner needs no network for it.
const thumbnail = (color: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144"><rect width="144" height="144" fill="${color}"/><path d="M24 96c0-14 8-26 20-26 8 0 10 8 22 8 12 0 22 4 34 12 8 6 20 6 20 16v6H24z" fill="#1b1f22" opacity=".55"/></svg>`,
  )}`;

const base = {
  to: "klient@example.com",
  orderNumber: "K7MPX24",
  cashOnDelivery: false,
  items: [
    {
      name: "Sneakersy skórzane Aria",
      size: "38",
      thumbnail: thumbnail("#c9d3dd"),
      quantity: 1,
      value: 24900,
    },
    {
      name: "Botki ocieplane Norda",
      size: "40",
      thumbnail: thumbnail("#d8cfc4"),
      quantity: 2,
      value: 2 * 17900,
    },
  ],
};
const amounts = { products: 60700, delivery: 999, total: 61699 };
const code = { code: "5917024683", codeExpiresAt: "2026-12-29T22:59:00.000Z" };
// 12:05 UTC is 13:05 in Poland in December.
const statement = { submittedAt: "2026-12-15T12:05:00.000Z" };

const DATA: { [N in EmailName]: EmailProps[N] } = {
  link: {
    to: base.to,
    url: "https://kama-obuwie.pl/info/returns/form/link#przykladowy-token",
  },
  created: { ...base, ...amounts, ...code, ...statement },
  createdWithoutCode: { ...base, ...amounts, ...statement },
  newCode: { ...base, ...amounts, ...code, code: "8240175936" },
  held: {
    ...base,
    text: "W paczce znaleźliśmy sneakersy w rozmiarze 39, a w zgłoszeniu jest rozmiar 38.",
  },
  rejected: {
    ...base,
    message: "W paczce znaleźliśmy buty, które nie pochodzą z naszego sklepu.",
    askAboutParcel: true,
  },
  refunded: { ...base, ...amounts },
  refundedLower: {
    ...base,
    ...amounts,
    total: 52000,
    changeReason:
      "Buty mają ślady noszenia: starte podeszwy i zagięcia na czubkach.",
  },
};

const escapeHtml = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

async function main() {
  const output = process.argv[2] ?? join(tmpdir(), "f8-maile-podglad.html");
  const logo = `data:image/png;base64,${readFileSync(
    join(process.cwd(), "public/branding/logo-banner.png"),
  ).toString("base64")}`;

  const sections: string[] = [];
  for (const name of Object.keys(DATA) as EmailName[]) {
    const columns: string[] = [];
    for (const version of VERSIONS) {
      const { subject, react } = composeEmail(name, DATA[name], version);
      const html = (await render(react)).replaceAll(
        /src="[^"]*\/branding\/logo-banner\.png"/g,
        `src="${logo}"`,
      );
      columns.push(`<figure class="col" data-version="${version}">
  <figcaption><b>Wersja ${version}</b><span>Temat: ${escapeHtml(subject)}</span></figcaption>
  <iframe title="${escapeHtml(TITLES[name])}, wersja ${version}" srcdoc="${escapeHtml(html)}"></iframe>
</figure>`);
    }
    sections.push(
      `<section id="${name}"><h2>${escapeHtml(TITLES[name])}</h2><div class="cols">${columns.join("")}</div></section>`,
    );
  }

  const nav = (Object.keys(DATA) as EmailName[])
    .map((name) => `<a href="#${name}">${escapeHtml(TITLES[name])}</a>`)
    .join("");

  writeFileSync(output, PAGE(nav, sections.join("\n")));
  console.log(output);
}

const PAGE = (nav: string, body: string) => `<!doctype html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Maile zwrotów: wersje A, B i C</title>
<style>
  body { margin: 0; font: 16px/1.5 system-ui, sans-serif; color: #1b1f22; background: #f3f4f6; }
  header { position: sticky; top: 0; z-index: 2; padding: 12px 20px; background: #fff; border-bottom: 1px solid #d1d5db; }
  header h1 { margin: 0 0 4px; font-size: 18px; }
  header p { margin: 0 0 8px; color: #555e6b; font-size: 14px; }
  nav, .toggle { display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 14px; }
  nav a { color: #2e5e90; }
  .toggle { margin-top: 8px; align-items: center; }
  main { padding: 20px; }
  section { margin-bottom: 48px; scroll-margin-top: 120px; }
  section h2 { margin: 0 0 12px; font-size: 22px; }
  .cols { display: grid; grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr)); gap: 16px; align-items: start; }
  figure { margin: 0; }
  figcaption { display: grid; gap: 2px; margin-bottom: 8px; padding: 8px 12px; background: #fff; border: 1px solid #d1d5db; font-size: 14px; }
  figcaption b { font-size: 16px; }
  iframe { width: 100%; height: 1100px; border: 1px solid #d1d5db; background: #fff; }
  @media (max-width: 1100px) { .cols { grid-template-columns: minmax(0, 1fr); } }
</style></head><body>
<header>
  <h1>Maile zwrotów: wersje A, B i C</h1>
  <p>Dane są wymyślone. Do każdego maila wybierz jedną wersję.</p>
  <nav>${nav}</nav>
  <div class="toggle">Pokaż:
    <label><input type="checkbox" value="A" checked> A</label>
    <label><input type="checkbox" value="B" checked> B</label>
    <label><input type="checkbox" value="C" checked> C</label>
  </div>
</header>
<main>
${body}
</main>
<script>
  // Measured with the frame collapsed: its own height must not count as content.
  const fit = (frame) => {
    try {
      frame.style.height = "0";
      frame.style.height = frame.contentDocument.documentElement.scrollHeight + 4 + "px";
    } catch {}
  };
  const fitAll = () => document.querySelectorAll("iframe").forEach(fit);
  document.querySelectorAll("iframe").forEach((frame) => frame.addEventListener("load", () => fit(frame)));
  window.addEventListener("resize", fitAll);
  const boxes = [...document.querySelectorAll(".toggle input")];
  const apply = () => {
    const on = boxes.filter((box) => box.checked).map((box) => box.value);
    document.querySelectorAll(".col").forEach((col) => { col.hidden = !on.includes(col.dataset.version); });
    document.querySelectorAll(".cols").forEach((cols) => cols.style.setProperty("--n", Math.max(on.length, 1)));
    fitAll();
  };
  boxes.forEach((box) => box.addEventListener("change", apply));
</script>
</body></html>`;

main();
