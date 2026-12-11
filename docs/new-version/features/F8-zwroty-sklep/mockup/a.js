// F8, wariant A: dane i drobne narzędzia wspólne dla klient-a.html i panel-a.html.
// Ładuj w <head> po shared/mockup.js.

const A = (() => {
  // Ikony lucide, których nie ma w shared/icons.svg.
  const OWN_ICONS = {
    "copy": '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    "mail": '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    "shopping-cart": '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    "panel-left": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    "map-pin": '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    "banknote": '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    "circle-check": '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    "phone": '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    "undo": '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    "truck": '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    "house": '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    "credit-card": '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>',
    "box": '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    "ban": '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
    "package-check": '<path d="m16 16 2 2 4-4"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',
    "package-open": '<path d="M12 22v-9"/><path d="M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.655 1.655 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z"/><path d="M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13"/><path d="M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.636 1.636 0 0 0 1.63 0z"/>',
    "package-plus": '<path d="M16 16h6"/><path d="M19 13v6"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',
    "external-link": '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    "arrow-left": '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  };

  const SHOES = {
    sneaker: '<path d="M4 35V21c4 2 8 1 10-3l5-1 11 10c4 2 9 2 12 4 2 1 2 4 2 6H6c-1 0-2-1-2-2z"/><path d="M4 32h40M19 22l4-2M23 25l4-2"/>',
    boot: '<path d="M13 7h14v17c2 4 14 3 16 10v5H13z"/><path d="M13 35h30M13 13h14"/>',
    slipper: '<path d="M4 31c1-6 6-9 12-8 8-5 25 0 28 9 0 3-1 5-4 5H8c-3 0-4-2-4-6z"/><path d="M16 23c3 1 5 4 5 8"/>',
  };

  function ic(name, cls = "") {
    const own = OWN_ICONS[name];
    return own
      ? `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${own}</svg>`
      : `<svg class="icon ${cls}" aria-hidden="true"><use href="../../../shared/icons.svg#i-${name}"/></svg>`;
  }

  const thumb = (kind) =>
    `<span class="a-thumb"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${SHOES[kind]}</svg></span>`;

  const fmt = (n) => `${n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ")} zł`;
  const pairs = (n) => `${n} ${n === 1 ? "para" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? "pary" : "par"}`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const info = (kind, html) => {
    const icon = { info: "info", warn: "triangle-alert", error: "circle-alert", ok: "circle-check" }[kind];
    return `<div class="a-info ${kind === "info" ? "" : `a-info-${kind}`}"${kind === "error" ? ' role="alert"' : ""}>${ic(icon, "icon-lg")}<div class="grow">${html}</div></div>`;
  };

  // Polski numer konta: 26 cyfr i suma kontrolna.
  const digits = (v) => v.replace(/^\s*PL/i, "").replace(/\D/g, "").slice(0, 26);
  const groupAccount = (d) => (d.length <= 2 ? d : `${d.slice(0, 2)} ${d.slice(2).replace(/(.{4})(?=.)/g, "$1 ")}`);
  function accountOk(d) {
    if (d.length !== 26) return false;
    let rest = 0;
    for (const c of `${d.slice(2)}2521${d.slice(0, 2)}`) rest = (rest * 10 + Number(c)) % 97;
    return rest === 1;
  }

  const ORDERS = {
    K7MPX24: {
      name: "Katarzyna Nowicka", email: "katarzyna.nowicka@example.com", phone: "600 100 201",
      items: [
        { id: "k1", name: "Sneakersy damskie Lavora", kind: "sneaker", size: 38, price: 129.99, qty: 1 },
        { id: "k2", name: "Botki damskie Lavora", kind: "boot", size: 38, price: 179.99, qty: 1 },
      ],
      delivery: 0, pay: "P24", delivered: "04.12.2026", until: "03.01.2027",
    },
    B4TRW94: {
      name: "Katarzyna Nowicka", email: "katarzyna.nowicka@example.com", phone: "600 100 201",
      items: [{ id: "b1", name: "Kapcie domowe Befado", kind: "slipper", size: 38, price: 44.99, qty: 1 }],
      delivery: 9.99, pay: "P24", delivered: "27.11.2026", until: "27.12.2026",
    },
    H9DQS64: {
      name: "Tomasz Zieliński", email: "tomasz.zielinski@example.com", phone: "600 100 202",
      items: [{ id: "h1", name: "Trampki męskie Big Star", kind: "sneaker", size: 43, price: 89.99, qty: 2 }],
      delivery: 0, pay: "COD", delivered: "01.12.2026", until: "31.12.2026",
      account: "46999900000000123456789012",
    },
    R3VNC84: {
      name: "Anna Wójcik", email: "anna.wojcik@example.com", phone: "600 100 203",
      items: [{ id: "r1", name: "Półbuty dziecięce Kornecki", kind: "sneaker", size: 31, price: 119.99, qty: 1 }],
      delivery: 0, pay: "P24", delivered: "02.11.2026", until: "02.12.2026", late: true,
    },
    W6JYL44: {
      name: "Katarzyna Nowicka", email: "katarzyna.nowicka@example.com", phone: "600 100 201",
      items: [{ id: "w1", name: "Kozaki damskie Lavora", kind: "boot", size: 38, price: 249.99, qty: 1 }],
      delivery: 0, pay: "P24", unsent: true,
    },
  };

  // Przejście do ekranu i stanu makiety, żeby główną ścieżkę dało się przeklikać.
  function go(screen, state) {
    const tab = [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === screen);
    tab?.click();
    if (!state) return;
    const section = document.querySelector(`[data-screen="${screen}"]`);
    [...section.querySelectorAll(".mockup-states button")].find((b) => b.textContent === state)?.click();
  }
  const panel = (screen, state) => document.querySelector(`[data-screen="${screen}"] [data-when="${state}"]`);

  // Stan makiety wraca do początku, gdy recenzent kliknie go na pasku stanów
  // (kliknięcia z go() nie są „trusted”, więc nie kasują przebiegu).
  const stages = new Map();
  function stage(host, build) { stages.set(host, build); build(); }
  document.addEventListener("click", (e) => {
    const button = e.isTrusted && e.target.closest?.(".mockup-states button");
    if (button) stages.get(panel(button.closest("[data-screen]").dataset.screen, button.textContent))?.();
  });

  function copy(button, text) {
    navigator.clipboard?.writeText(text).catch(() => {});
    if (button.dataset.copied) return;
    const before = button.innerHTML;
    button.dataset.copied = "1";
    button.innerHTML = `${ic("check")} Skopiowano`;
    setTimeout(() => { button.innerHTML = before; delete button.dataset.copied; }, 1600);
  }

  return { ic, thumb, fmt, pairs, esc, info, digits, groupAccount, accountOk, ORDERS, go, panel, stage, copy };
})();
