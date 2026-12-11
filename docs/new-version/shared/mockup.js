// Narzędzia makiet (nie są częścią projektu UI). Ładuj w <head> bez defer, żeby motyw
// ustawił się przed pierwszym rysowaniem:  <script src="../../../shared/mockup.js"></script>
//
// Pasek na dole strony:
//   - "Makiety": lista wszystkich makiet (/),
//   - warianty A/B/C/D z <body data-variants="import-a.html,import-b.html">,
//   - ekrany z <section data-screen="Nazwa">: widać jeden naraz, wybrany jest w adresie (#nazwa)
//     i zostaje przy przejściu na inny wariant,
//   - motyw ciemny (domyślny, jak w aplikacji) albo jasny.
// W treści:
//   - <div data-states="Brak,Propozycja"><div data-when="Brak">…</div>…</div>: przełącznik stanów,
//   - .tabs, .toggle-group: klikalne jak w aplikacji,
//   - [data-open="id"] pokazuje element o tym id (dialog, sheet, popover), [data-close] zamyka
//     najbliższy otwarty, kliknięcie w tło .dialog-overlay / .sheet-overlay też zamyka.

(() => {
  const THEME_KEY = "kama-mockup-theme";
  const root = document.documentElement;

  function readTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch {
      return null;
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Brak dostępu do localStorage: motyw nie zostanie zapamiętany.
    }
  }

  function setTheme(theme) {
    root.classList.toggle("light", theme === "light");
  }

  setTheme(readTheme() === "light" ? "light" : "dark");

  // "Dane i parametry" -> "dane-i-parametry"
  function slug(text) {
    return text
      .toLowerCase()
      .replace(/ł/g, "l")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function el(tag, props = {}, text) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function group(label) {
    const box = el("div", { className: "mockup-toolbar-group" });
    if (label) box.append(el("span", { className: "mockup-toolbar-label" }, label));
    return box;
  }

  function divider() {
    return el("span", { className: "mockup-toolbar-divider" });
  }

  function setupScreens(bar) {
    const screens = [...document.querySelectorAll("[data-screen]")];
    if (screens.length === 0) return () => {};
    const ids = screens.map((s) => slug(s.dataset.screen));
    const box = group("Ekran");
    const buttons = screens.map((screen, i) => {
      const button = el("button", { type: "button" }, screen.dataset.screen);
      button.addEventListener("click", () => show(ids[i], true));
      box.append(button);
      return button;
    });

    function show(id, updateUrl) {
      const index = Math.max(ids.indexOf(id), 0);
      screens.forEach((s, i) => s.classList.toggle("mockup-active", i === index));
      buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(i === index)));
      if (updateUrl) history.replaceState(null, "", `#${ids[index]}`);
      document.dispatchEvent(new CustomEvent("mockup:screen"));
      window.scrollTo(0, 0);
    }

    const fromHash = () => decodeURIComponent(location.hash.slice(1));
    show(ids.includes(fromHash()) ? fromHash() : ids[0], false);
    window.addEventListener("hashchange", () => {
      if (ids.includes(fromHash())) show(fromHash(), false);
    });

    bar.append(divider(), box);
  }

  function setupVariants(bar) {
    const variants = (document.body.dataset.variants ?? "")
      .split(",")
      .map((f) => f.trim())
      .filter(Boolean);
    if (variants.length < 2) return;
    const current = location.pathname.split("/").pop();
    const box = group("Wariant");
    const links = variants.map((file, i) => {
      const link = el("a", { href: file }, String.fromCharCode(65 + i));
      link.title = file;
      if (file === current) link.setAttribute("aria-current", "page");
      box.append(link);
      return link;
    });
    // Wariant otwiera się na tym samym ekranie.
    const syncHash = () => links.forEach((l, i) => (l.href = variants[i] + location.hash));
    document.addEventListener("mockup:screen", syncHash);
    window.addEventListener("hashchange", syncHash);
    syncHash();
    bar.append(divider(), box);
  }

  function setupTheme(bar) {
    const button = el("button", { type: "button" });
    const label = () => {
      button.textContent = root.classList.contains("light") ? "Motyw: jasny" : "Motyw: ciemny";
    };
    button.addEventListener("click", () => {
      const next = root.classList.contains("light") ? "dark" : "light";
      setTheme(next);
      saveTheme(next);
      label();
    });
    label();
    bar.append(divider(), button);
  }

  function setupStates() {
    for (const container of document.querySelectorAll("[data-states]")) {
      const names = container.dataset.states.split(",").map((s) => s.trim()).filter(Boolean);
      const panels = [...container.querySelectorAll(":scope > [data-when]")];
      const box = el("div", { className: "mockup-states" });
      box.append(el("span", { className: "mockup-states-label" }, container.dataset.statesLabel ?? "Stan"));
      const buttons = names.map((name) => {
        const button = el("button", { type: "button" }, name);
        button.addEventListener("click", () => show(name));
        box.append(button);
        return button;
      });
      function show(name) {
        panels.forEach((p) => p.classList.toggle("mockup-active", p.dataset.when === name));
        buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === name)));
      }
      container.before(box);
      show(container.dataset.initial ?? names[0]);
    }
  }

  function setupTabs() {
    document.addEventListener("click", (event) => {
      const trigger = event.target.closest(".tabs-trigger[data-tab]");
      if (!trigger) return;
      const tabs = trigger.closest(".tabs");
      for (const node of tabs.querySelectorAll(":scope > .tabs-list > .tabs-trigger, :scope > .tabs-content")) {
        node.dataset.state = node.dataset.tab === trigger.dataset.tab ? "active" : "inactive";
      }
    });
  }

  function setupToggleGroups() {
    document.addEventListener("click", (event) => {
      const item = event.target.closest(".toggle-group > .toggle");
      if (!item) return;
      const groupEl = item.parentElement;
      const on = item.dataset.state === "on";
      if (!("multiple" in groupEl.dataset)) {
        for (const other of groupEl.children) other.dataset.state = "off";
      }
      item.dataset.state = on && "multiple" in groupEl.dataset ? "off" : "on";
    });
  }

  function setupOverlays() {
    document.addEventListener("click", (event) => {
      const opener = event.target.closest("[data-open]");
      if (opener) {
        document.getElementById(opener.dataset.open)?.removeAttribute("hidden");
        return;
      }
      const closer = event.target.closest("[data-close]");
      const overlay = event.target.classList?.contains("dialog-overlay") ||
        event.target.classList?.contains("sheet-overlay")
        ? event.target
        : null;
      const target = overlay ?? closer?.closest(".dialog-overlay, .sheet-overlay, .popover, [id]");
      if (closer || overlay) target?.setAttribute("hidden", "");
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      document.querySelectorAll(".dialog-overlay:not([hidden]), .sheet-overlay:not([hidden])")
        .forEach((node) => node.setAttribute("hidden", ""));
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const bar = el("nav", { className: "mockup-toolbar" });
    bar.setAttribute("aria-label", "Narzędzia makiety");
    bar.append(el("a", { href: "/" }, "Makiety"));
    setupVariants(bar);
    setupScreens(bar);
    setupTheme(bar);
    setupStates();
    setupTabs();
    setupToggleGroups();
    setupOverlays();
    document.body.append(bar);
  });
})();
