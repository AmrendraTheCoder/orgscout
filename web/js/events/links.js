// Links inside the app change the page without reloading. Also the browser's back button.

import { arrive, go, VIEWS } from "../router.js";
import { closePeek } from "../peek.js";

// In-app links change the address and redraw, without a page load. Other links behave normally.
document.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (
    !a ||
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey ||
    a.target === "_blank"
  )
    return;
  const url = new URL(a.href, location.href);
  const page = url.pathname.replace(/^\/+|\/+$/g, "");
  if (url.origin !== location.origin || !(page in VIEWS || page === "welcome")) return;
  e.preventDefault();
  if (url.pathname !== location.pathname) go(url.pathname);
});

window.addEventListener("popstate", () => {
  closePeek();
  arrive();
});
