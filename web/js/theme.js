// Light, Dark or System. A plain script in the <head> of every page, so the right colours are there
// before anything is drawn. Buttons marked data-theme-set="light" (or dark, system) change it.
// The choice belongs to this browser and is not synced.
(function () {
  const KEY = "orgscout-site.theme"; // not "orgscout.": that prefix is the person's workspace
  const root = document.documentElement;
  const known = (v) => (v === "light" || v === "dark" ? v : "system");
  const read = () => {
    try {
      return known(localStorage.getItem(KEY));
    } catch {
      return "system";
    }
  };
  function apply(theme) {
    root.dataset.theme = theme;
    // dark.css and the browser bar colours carry data-scheme. Their media decides which ones count.
    for (const el of document.querySelectorAll("[data-scheme]"))
      el.media =
        theme === "system"
          ? `(prefers-color-scheme: ${el.dataset.scheme})`
          : theme === el.dataset.scheme
            ? "all"
            : "not all";
    for (const b of document.querySelectorAll("[data-theme-set]"))
      b.setAttribute("aria-pressed", String(b.dataset.themeSet === theme));
  }
  apply(read());
  document.addEventListener("DOMContentLoaded", () => apply(read()));
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-theme-set]");
    if (!b) return;
    const theme = known(b.dataset.themeSet);
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
    root.setAttribute("data-theme-now", ""); // switch at once: no half-faded buttons
    apply(theme);
    setTimeout(() => root.removeAttribute("data-theme-now"), 60);
  });
  // Changed in another tab.
  addEventListener("storage", (e) => {
    if (e.key === KEY) apply(read());
  });
})();
