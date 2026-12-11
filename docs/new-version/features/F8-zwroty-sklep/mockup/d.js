// F8, wariant D: dane, pomocnicze funkcje i obsługa stanów makiety. Samodzielne, nie korzysta z a.js, b.js ani c.js.
// Ładuj w <head> po shared/mockup.js.

const D = (() => {
  // Ikony lucide, których nie ma w shared/icons.svg.
  const OWN_ICONS = {
    "copy": '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    "mail": '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
    "shopping-cart": '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    "undo": '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  };
  const ic = (name, cls = "") =>
    OWN_ICONS[name]
      ? `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${OWN_ICONS[name]}</svg>`
      : `<svg class="icon ${cls}" aria-hidden="true"><use href="../../../shared/icons.svg#i-${name}"/></svg>`;

  // Uproszczone rysunki zamiast zdjęć produktów.
  const SHOES = {
    sneaker: '<path d="M4 35V21c4 2 8 1 10-3l5-1 11 10c4 2 9 2 12 4 2 1 2 4 2 6H6c-1 0-2-1-2-2z"/><path d="M4 32h40M19 22l4-2M23 25l4-2"/>',
    boot: '<path d="M13 7h14v17c2 4 14 3 16 10v5H13z"/><path d="M13 35h30M13 13h14"/>',
    slipper: '<path d="M4 31c1-6 6-9 12-8 8-5 25 0 28 9 0 3-1 5-4 5H8c-3 0-4-2-4-6z"/><path d="M16 23c3 1 5 4 5 8"/>',
  };
  const thumb = (art) =>
    `<span class="d-thumb"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${SHOES[art]}</svg></span>`;

  const zl = (n) => `${n.toFixed(2).replace(".", ",")} zł`;
  const pairs = (n) => `${n}\u00a0${n === 1 ? "para" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? "pary" : "par"}`;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const box = (kind, title, text = "", action = "") =>
    `<div class="d-alert d-alert-${kind}" role="${kind === "error" ? "alert" : "status"}">${ic({ info: "info", warn: "triangle-alert", error: "circle-alert" }[kind], "icon-lg")}
      <div class="grow stack gap-1"><p class="font-medium">${title}</p>${text ? `<p>${text}</p>` : ""}${action ? `<div style="margin-top: 0.5rem;">${action}</div>` : ""}</div></div>`;

  // Polski numer konta: 26 cyfr i suma kontrolna.
  const digits = (v) => v.replace(/^\s*PL/i, "").replace(/\D/g, "").slice(0, 26);
  const groupAccount = (d) => (d.length <= 2 ? d : `${d.slice(0, 2)} ${d.slice(2).replace(/(.{4})(?=.)/g, "$1 ")}`);
  const accountOk = (d) =>
    d.length === 26 && [...`${d.slice(2)}2521${d.slice(0, 2)}`].reduce((rest, c) => (rest * 10 + Number(c)) % 97, 0) === 1;

  // Dane z mockup-plan.md §5. Dziś jest 11.12.2026.
  const kate = { name: "Katarzyna Nowicka", email: "katarzyna.nowicka@example.com" };
  const ORDERS = {
    K7MPX24: { ...kate, delivery: 0, pay: "P24", delivered: "04.12.2026", until: "03.01.2027", items: [
      { id: "k1", name: "Sneakersy damskie Lavora", art: "sneaker", size: 38, price: 129.99, qty: 1 },
      { id: "k2", name: "Botki damskie Lavora", art: "boot", size: 38, price: 179.99, qty: 1 }] },
    B4TRW94: { ...kate, delivery: 9.99, pay: "P24", delivered: "27.11.2026", until: "27.12.2026", items: [
      { id: "b1", name: "Kapcie domowe Befado", art: "slipper", size: 38, price: 44.99, qty: 1 }] },
    W6JYL44: { ...kate, delivery: 0, pay: "P24", unsent: true, items: [
      { id: "w1", name: "Kozaki damskie Lavora", art: "boot", size: 38, price: 249.99, qty: 1 }] },
    H9DQS64: { name: "Tomasz Zieliński", email: "tomasz.zielinski@example.com", delivery: 0, pay: "COD", delivered: "01.12.2026", until: "31.12.2026", items: [
      { id: "h1", name: "Trampki męskie Big Star", art: "sneaker", size: 43, price: 89.99, qty: 2 }] },
    R3VNC84: { name: "Anna Wójcik", email: "anna.wojcik@example.com", delivery: 0, pay: "P24", delivered: "02.11.2026", until: "02.12.2026", late: true, items: [
      { id: "r1", name: "Półbuty dziecięce Kornecki", art: "sneaker", size: 31, price: 119.99, qty: 1 }] },
    V5NDK74: { name: "Ewa Maj", email: "ewa.maj@example.com", delivery: 0, pay: "P24", delivered: "28.09.2026", until: "28.10.2026", over: true, items: [
      { id: "v1", name: "Botki damskie Filippo", art: "boot", size: 39, price: 159.99, qty: 1 }] },
  };

  // ---------- Tylko makieta: ekrany i stany ----------
  // Kliknięcie na pasku ładuje gotową sytuację. go() z przebiegu zachowuje dane klienta.
  let screens, internal = false;
  const active = () => document.querySelector("[data-screen].mockup-active");
  const stateButtons = () => [...active().querySelectorAll(".mockup-states button")];
  function render(focus) {
    const screen = active();
    screen.querySelector(".d-view").innerHTML = screens[screen.dataset.screen].view();
    document.querySelectorAll("[data-chrome]").forEach((n) => (n.hidden = screen.dataset.screen === "E-maile"));
    if (focus) screen.querySelector(`[data-f="${focus}"]`)?.focus({ preventScroll: true });
  }
  function load() {
    const name = active().dataset.screen;
    const state = stateButtons().find((b) => b.getAttribute("aria-pressed") === "true")?.textContent ?? "";
    screens[name].states[state]();
    render();
    screens[name].after?.();
  }
  function go(screen, state, focus) {
    internal = true;
    if (active().dataset.screen !== screen)
      [...document.querySelectorAll(".mockup-toolbar button")].find((b) => b.textContent === screen).click();
    if (state) stateButtons().find((b) => b.textContent === state).click();
    internal = false;
    render(focus);
    if (!focus) window.scrollTo(0, 0);
  }
  function start(config) {
    screens = config;
    document.addEventListener("mockup:screen", () => internal || load());
    document.addEventListener("click", (e) => { if (!internal && e.target.closest(".mockup-states button")) load(); });
    load();
  }

  return { ic, thumb, zl, pairs, esc, box, digits, groupAccount, accountOk, ORDERS, render, go, start };
})();
