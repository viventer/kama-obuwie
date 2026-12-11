/* Wariant C: wspólne dane, ikony i pomocnicze funkcje dla klient-c.html i panel-c.html.
   Ładuj po shared/mockup.js. Wszystko siedzi w jednym obiekcie C. */

const C = (() => {
  // Ikony lucide, których nie ma w shared/icons.svg (te same co w aplikacji).
  const LOCAL_ICONS = {
    "shopping-basket": '<path d="m15 11-1 9"/><path d="m19 11-4-7"/><path d="M2 11h20"/><path d="m3.5 11 1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4"/><path d="M4.5 15.5h15"/><path d="m5 11 4-7"/><path d="m9 11 1 9"/>',
    "truck": '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    "panel-left": '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>',
    "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    "copy": '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    "mail": '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    "phone": '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
    "house": '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    "credit-card": '<rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/>',
    "banknote": '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
    "warehouse": '<path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/>',
    "file-text": '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    "mail-question": '<path d="M22 10.5V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h12.5"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/><path d="M18 15.28c.2-.4.5-.8.9-1a2.1 2.1 0 0 1 2.6.4c.3.4.5.8.5 1.3 0 1.3-2 2-2 2"/><path d="M20 22v.01"/>',
    "package-check": '<path d="m16 16 2 2 4-4"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',
    "package-open": '<path d="M12 22v-9"/><path d="M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.655 1.655 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z"/><path d="M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13"/><path d="M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.636 1.636 0 0 0 1.63 0z"/>',
    "package-plus": '<path d="M16 16h6"/><path d="M19 13v6"/><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"/><path d="m7.5 4.27 9 5.15"/><polyline points="3.29 7 12 12 20.71 7"/><line x1="12" x2="12" y1="22" y2="12"/>',
    "ban": '<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>',
  };

  // Uproszczone rysunki zamiast zdjęć produktów.
  const SHOES = {
    sneaker: '<path d="M8 38c4 3 9 2 12-3l5-8c4 5 10 8 18 10 8 2 13 4 13 9v4H8z"/><path d="M8 46h48M27 30l5-3M32 33l5-3M37 36l4-3"/>',
    boot: '<path d="M18 10h18v22c6 4 18 4 18 12v6H18z"/><path d="M18 45h36M36 14h-6M36 20h-6M36 26h-6"/>',
    slipper: '<path d="M8 44c0-14 12-18 24-14 12 3 24 6 24 14v4H8z"/><path d="M8 44h48M14 34c4 4 10 4 14-4"/>',
    trampek: '<path d="M14 14h14l4 14c6 6 22 5 22 14v6H14z"/><path d="M14 43h40M24 18l6-1M25 23l6-1M28 29l6-3M33 33l5-4"/><circle cx="20" cy="27" r="3"/>',
    loafer: '<path d="M8 30c6 2 12 0 16-4 8 8 32 6 32 18v4H8z"/><path d="M8 43h48M24 26c2 6 8 8 14 7"/>',
  };

  const icon = (name, cls = "") =>
    name in LOCAL_ICONS
      ? `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${LOCAL_ICONS[name]}</svg>`
      : `<svg class="icon ${cls}" aria-hidden="true"><use href="../../../shared/icons.svg#i-${name}"/></svg>`;

  const shoe = (art, cls = "") =>
    `<span class="c-photo ${cls}"><svg viewBox="0 0 64 60" aria-hidden="true">${SHOES[art]}</svg></span>`;

  const zl = (n) => `${n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d),)/g, " ")} zł`;
  const par = (n) => (n === 1 ? "1 para" : n < 5 ? `${n} pary` : `${n} par`);
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const alert = (kind, title, body = "", actions = "") => `
    <div class="c-alert c-alert-${kind}" role="${kind === "error" ? "alert" : "status"}">
      ${icon(kind === "info" ? "info" : kind === "ok" ? "check" : "triangle-alert", "icon-lg")}
      <div class="grow">
        <p class="font-medium">${title}</p>
        ${body ? `<p class="text-sm">${body}</p>` : ""}
        ${actions ? `<div class="row wrap" style="margin-top: 0.75rem;">${actions}</div>` : ""}
      </div>
    </div>`;

  // Numer konta: cyfry (opcjonalnie z PL) i suma kontrolna IBAN.
  function checkIban(value) {
    const digits = value.replace(/^\s*PL/i, "").replace(/[\s-]/g, "");
    if (!digits) return "Wpisz numer konta.";
    if (/\D/.test(digits)) return "Numer konta może mieć tylko cyfry.";
    if (digits.length !== 26) return `Numer konta ma 26 cyfr. Tu jest ${digits.length}.`;
    const rest = [...(digits.slice(2) + "2521" + digits.slice(0, 2))].reduce((r, d) => (r * 10 + +d) % 97, 0);
    return rest === 1 ? "" : "Błędny numer. Porównaj go z kontem w banku.";
  }
  const groupIban = (v) => v.replace(/\s/g, "").replace(/^(\d{2})/, "$1 ").replace(/(\d{4})(?=\d)/g, "$1 ").trim();

  // Dane z mockup-plan.md §5. Dziś jest 11.12.2026.
  const ORDERS = {
    K7MPX24: {
      nr: "K7MPX24", client: "Katarzyna Nowicka", email: "katarzyna.nowicka@example.com", phone: "600 100 201",
      created: "01.12.2026", delivered: "4 grudnia", until: "3 stycznia 2027", pay: "P24", delivery: 0,
      items: [
        { id: "k1", name: "Sneakersy damskie Lavora", size: 38, price: 129.99, qty: 1, art: "sneaker" },
        { id: "k2", name: "Botki damskie Lavora", size: 38, price: 179.99, qty: 1, art: "boot" },
      ],
    },
    B4TRW94: {
      nr: "B4TRW94", client: "Katarzyna Nowicka", email: "katarzyna.nowicka@example.com", phone: "600 100 201",
      created: "24.11.2026", delivered: "27 listopada", until: "27 grudnia 2026", pay: "P24", delivery: 9.99,
      items: [{ id: "b1", name: "Kapcie domowe Befado", size: 38, price: 44.99, qty: 1, art: "slipper" }],
    },
    H9DQS64: {
      nr: "H9DQS64", client: "Tomasz Zieliński", email: "tomasz.zielinski@example.com", phone: "600 100 202",
      created: "27.11.2026", delivered: "1 grudnia", until: "31 grudnia 2026", pay: "COD", delivery: 0,
      items: [{ id: "h1", name: "Trampki męskie Big Star", size: 43, price: 89.99, qty: 2, art: "trampek" }],
    },
    R3VNC84: {
      nr: "R3VNC84", client: "Anna Wójcik", email: "anna.wojcik@example.com", phone: "600 100 203",
      created: "29.10.2026", delivered: "2 listopada", until: "2 grudnia 2026", late: true, pay: "P24", delivery: 0,
      items: [{ id: "r1", name: "Półbuty dziecięce Kornecki", size: 31, price: 119.99, qty: 1, art: "loafer" }],
    },
    W6JYL44: {
      nr: "W6JYL44", client: "Katarzyna Nowicka", email: "katarzyna.nowicka@example.com", phone: "600 100 201",
      created: "10.12.2026", unsent: true, pay: "P24", delivery: 0,
      items: [{ id: "w1", name: "Kozaki damskie Lavora", size: 38, price: 249.99, qty: 1, art: "boot" }],
    },
  };

  const IBAN = "46 9999 0000 0000 1234 5678 9012"; // zmyślony, z poprawną sumą kontrolną
  const CODE = "482 103 5719";

  /* ---------- Ekrany i stany ----------
     C.start({ "Nazwa ekranu": { view: fn, states: { Stan: fn } } })
     Ekran to <section data-screen> z pustym <div class="c-view">. Stan ustawia dane i rysuje widok od nowa.
     go() przechodzi dalej w głównej ścieżce, zachowując to, co już wybrano. */
  let config = {};
  let keep = false;
  const current = () => document.querySelector("[data-screen].mockup-active");
  const view = () => current().querySelector(".c-view");

  function mark(state) {
    const box = current().querySelector(".mockup-states");
    box?.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === state)));
  }
  function render() {
    const name = current().dataset.screen;
    // Po przerysowaniu oddajemy fokus temu samemu przyciskowi (obsługa klawiaturą).
    const focused = document.activeElement?.closest?.(".c-view [data-act]");
    const key = focused && JSON.stringify(focused.dataset);
    // Ekrany dzielą te same widoki, więc ukryte czyścimy: id pól muszą być niepowtarzalne.
    document.querySelectorAll(".c-view").forEach((node) => node.replaceChildren());
    view().innerHTML = config[name].view();
    if (key) {
      [...view().querySelectorAll("[data-act]")]
        .find((node) => JSON.stringify(node.dataset) === key)
        ?.focus({ preventScroll: true });
    }
    config[name].after?.();
  }
  function setState(state) {
    mark(state);
    config[current().dataset.screen].states[state]();
    render();
  }
  function onScreen() {
    if (!config[current().dataset.screen]) return;
    if (keep) {
      keep = false;
      render();
      return;
    }
    setState(Object.keys(config[current().dataset.screen].states)[0]);
  }
  function go(screenSlug, state) {
    const next = `#${screenSlug}`;
    const done = () => mark(state);
    if (location.hash === next) {
      render();
      done();
      window.scrollTo(0, 0);
      return;
    }
    keep = true;
    document.addEventListener("mockup:screen", done, { once: true });
    location.hash = next;
  }

  function toast(text, kind = "ok") {
    document.querySelector(".c-toast")?.remove();
    const node = document.createElement("div");
    node.className = `c-toast c-toast-${kind}`;
    node.setAttribute("role", "status");
    node.textContent = text;
    document.body.append(node);
    setTimeout(() => node.remove(), 4000);
  }

  function start(screens, actions) {
    config = screens;
    document.addEventListener("DOMContentLoaded", () => {
      document.addEventListener("mockup:screen", onScreen);
      document.addEventListener("click", (event) => {
        const stateButton = event.target.closest(".mockup-states button");
        if (stateButton) {
          setState(stateButton.textContent);
          return;
        }
        const target = event.target.closest("[data-act]");
        if (!target) return;
        if (target.tagName === "A") event.preventDefault();
        actions[target.dataset.act]?.(target.dataset, target, event);
      });
      document.addEventListener("submit", (event) => {
        event.preventDefault();
        actions[event.target.dataset.submit]?.(event.target.dataset, event.target, event);
      });
      onScreen();
    });
  }

  return {
    icon, shoe, zl, par, esc, alert, checkIban, groupIban, start, go, render, setState, mark, toast,
    ORDERS, IBAN, CODE,
  };
})();
