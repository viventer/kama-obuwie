// Wspólne dla klient-b.html i panel-b.html: ikony spoza shared/, obrazki, formatowanie, stany makiety.
// Ikony lucide, których nie ma w shared/icons.svg.
const EXTRA = {
  "banknote": '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  "truck": '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  "mail": '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  "shopping-cart": '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  "circle-check": '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  "copy": '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  "store": '<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4"/><path d="M2 7h20"/><path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7"/>',
  "external-link": '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  "phone": '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  "panel-left": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
  "package-plus": '<path d="M16 16h6"/><path d="M19 13v6"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',
  "package-open": '<path d="M12 22v-9"/><path d="M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.655 1.655 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z"/><path d="M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13"/><path d="M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.636 1.636 0 0 0 1.63 0z"/>',
  "package-check": '<path d="m16 16 2 2 4-4"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',
  "ban": '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  "arrow-right": '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  "arrow-left": '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  "credit-card": '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>',
  "landmark": '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  "map-pin": '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  "mail-question": '<path d="M22 10.5V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h12.5"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/><path d="M18 15.28c.2-.4.5-.8.9-1a2.1 2.1 0 0 1 2.6.4c.3.4.5.8.5 1.3 0 1.3-2 2-2 2"/><path d="M20 22v.01"/>',
  "undo": '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
};
const ic = (name, cls = "") =>
  EXTRA[name]
    ? `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${EXTRA[name]}</svg>`
    : `<svg class="icon ${cls}" aria-hidden="true"><use href="../../../shared/icons.svg#i-${name}"/></svg>`;

// Rysunki zamiast zdjęć produktów (makieta).
const SOLE = '<path d="M8 47h48v4a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3z" fill="#d8d3ca"/>';
const SHOES = {
  sneakersy: `<path d="M8 47V30c4 3 9 3 13-1l4-5 12 10c5 4 19 3 19 13z" fill="#c9a7a0"/><path d="M27 27l-4 4m8 0l-4 4m8-1l-4 4" stroke="#fff" stroke-width="1.6"/>${SOLE}`,
  botki: `<path d="M12 47V12h19v18c3 6 23 4 25 17z" fill="#5b4334"/><path d="M31 14v15" stroke="#8a6a55" stroke-width="2"/>${SOLE}`,
  kozaki: `<path d="M14 47V5h18v27c3 5 22 4 24 15z" fill="#33302f"/><path d="M14 10h18" stroke="#6b6562" stroke-width="2"/>${SOLE}`,
  kapcie: `<path d="M8 47c0-5 8-6 14-8 5-9 15-12 25-9 7 3 9 10 9 17z" fill="#7d8fa8"/><path d="M22 39c7-3 13-2 18 8" stroke="#e8e2d6" stroke-width="2.4" fill="none"/>${SOLE}`,
  trampki: `<path d="M10 47V18h15l3 9 10 8c5 3 18 2 18 12z" fill="#2f4a6b"/><path d="M46 37c6 1 10 4 10 10H44z" fill="#f1eee8"/><path d="M28 27l-5 3m9 1l-5 3m9 1l-5 3" stroke="#fff" stroke-width="1.6"/>${SOLE}`,
  polbuty: `<path d="M8 47V28c5 3 10 3 15-1l14 8c6 3 19 2 19 12z" fill="#7a5230"/><path d="M24 31l9 5" stroke="#d9b98f" stroke-width="3"/>${SOLE}`,
};
const shoe = (kind) =>
  `<svg viewBox="0 0 64 64" class="shoe" aria-hidden="true">${SHOES[kind]}</svg>`;

const zl = (n) =>
  n.toLocaleString("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " zł";
const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// 1 para, 2 pary, 5 par
const pary = (n) => `${n} ${n === 1 ? "para" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? "pary" : "par"}`;

const alertBox = (kind, title, text = "", actions = "") => `
  <div class="alert alert-${kind}" role="${kind === "destructive" ? "alert" : "status"}">
    ${ic({ destructive: "circle-alert", warning: "triangle-alert", success: "circle-check", info: "info" }[kind])}
    <div class="stack gap-2 grow">
      <div class="stack" style="gap:.125rem">
        <p class="font-medium">${title}</p>
        ${text ? `<div class="alert-text">${text}</div>` : ""}
      </div>
      ${actions ? `<div class="row wrap">${actions}</div>` : ""}
    </div>
  </div>`;

// Numer konta: 26 cyfr i suma kontrolna (mod 97).
const accDigits = (v) => v.replace(/^\s*PL/i, "").replace(/\D/g, "");
const accFormat = (v) => {
  const d = accDigits(v).slice(0, 26);
  return [d.slice(0, 2), ...(d.slice(2).match(/.{1,4}/g) ?? [])].filter(Boolean).join(" ");
};
function accError(v) {
  const d = accDigits(v);
  if (!d) return "Wpisz numer konta.";
  if (d.length !== 26) return `Numer konta ma 26 cyfr. Tu jest ${d.length}.`;
  const rest = BigInt(d.slice(2) + "2521" + d.slice(0, 2)) % 97n;
  return rest === 1n ? "" : "W numerze konta jest pomyłka. Porównaj go jeszcze raz z numerem z banku.";
}

// sonner z aplikacji (hooks/useToast.ts)
function toast(text, variant = "default") {
  document.querySelector(".toast")?.remove();
  const node = document.createElement("div");
  node.className = `toast toast-${variant}`;
  node.setAttribute("role", "status");
  node.innerHTML = `${variant === "success" ? ic("circle-check") : variant === "error" ? ic("circle-alert") : ic("info")}<span>${text}</span>`;
  document.body.append(node);
  setTimeout(() => node.remove(), 4000);
}

function copyText(text, label) {
  navigator.clipboard?.writeText(text).catch(() => {});
  toast(`Skopiowano: ${label}`, "success");
}

// ---------- Tylko makieta: powiązanie przełącznika stanów z ekranem ----------
// <div data-states="a,b" data-mount="id"></div> rysuje shared/mockup.js, a tu reagujemy na wybór.
const slug = (t) =>
  t.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function bindStates(onState) {
  let internal = false;
  const active = () => document.querySelector("[data-screen].mockup-active");
  const holder = () => active()?.querySelector("[data-states]");
  const current = () => holder()?.previousElementSibling?.querySelector('[aria-pressed="true"]')?.textContent;
  document.addEventListener("click", (e) => {
    const button = e.target.closest(".mockup-states button");
    if (button) onState(active().dataset.screen, button.textContent);
  });
  // Pasek makiety: ekran w wybranym stanie. Przejście z przebiegu (go) zachowuje dane.
  document.addEventListener("mockup:screen", () => {
    if (!internal) onState(active().dataset.screen, current());
  });
  onState(active().dataset.screen, current());
  const mark = (name) =>
    holder()?.previousElementSibling?.querySelectorAll("button").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.textContent === name)));
  return {
    mark,
    go(screen, state) {
      internal = true;
      const bar = [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === screen);
      bar.click();
      internal = false;
      mark(state);
    },
  };
}
