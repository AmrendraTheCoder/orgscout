// Which page to show. The address decides: /tracker shows the tracker.
// Call go("/tracker") to move, and refresh() to redraw after changing something.

import { showCounts } from "./visit.js";
import { $ } from "./ui.js";
import { DATA, hasProfile, setDraft, trackedSlugs, ui } from "./data.js";
import { ensureShell, PAGE_NAMES, renderSidebar, renderTabbar } from "./shell.js";
import { closePeek, renderPeek } from "./peek.js";
import { viewLanding } from "./pages/landing.js";
import { viewHome } from "./pages/home.js";
import { viewPlan } from "./pages/plan.js";
import { renderDiscoverBody, viewDiscover } from "./pages/discover.js";
import { viewTracker } from "./pages/tracker.js";
import { viewProposals } from "./pages/proposals.js";
import { viewCalendar } from "./pages/calendar.js";
import { viewOutreach } from "./pages/outreach.js";
import { fillGh, viewGithub } from "./pages/github.js";
import { viewAssistant } from "./pages/assistant.js";
import { renderPreview, viewProfile } from "./pages/profile.js";

export const VIEWS = {
  home: viewHome,
  plan: viewPlan,
  discover: viewDiscover,
  tracker: viewTracker,
  calendar: viewCalendar,
  outreach: viewOutreach,
  github: viewGithub,
  assistant: viewAssistant,
  proposals: viewProposals,
  profile: viewProfile,
};

/** The current page, from the address: "/tracker" -> "tracker", "/" -> "". */
export const route = () => location.pathname.replace(/^\/+|\/+$/g, "").replace(/^index\.html$/, "");

/** Move to another page of the app without reloading. */
export function go(path) {
  history.pushState(null, "", path);
  closePeek();
  if ($("#dlg").open) $("#dlg").close();
  arrive();
}

/** Draw the page for the current address, cross-fading from the old one where the browser can. */
export function arrive() {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (document.startViewTransition && !calm && $("#view")) {
    // A transition that is cut short (a resize, a second click) rejects its promises; that is not an error.
    const vt = document.startViewTransition(() => render());
    vt.ready.catch(() => {});
    vt.finished.catch(() => {});
  } else render();
}

export function render({ keepScroll = false } = {}) {
  const r = route(),
    y = window.scrollY;
  if (r === "" && (hasProfile() || trackedSlugs().length)) {
    history.replaceState(null, "", "/home");
    return render();
  }
  document.title = VIEWS[r]
    ? `${PAGE_NAMES[r]} · OrgScout`
    : `OrgScout: find the right GSoC ${DATA.targetYear} organization for you`;
  if (!VIEWS[r]) {
    $("#app").innerHTML = viewLanding();
    showCounts();
    window.scrollTo(0, 0);
    return;
  }
  ensureShell();
  if (r !== "profile") setDraft(null);
  renderSidebar(r);
  renderTabbar(r);
  $("#crumb").textContent = PAGE_NAMES[r];
  if ($("#q").value !== ui.q) $("#q").value = ui.q;
  $("#view").classList.toggle("still", keepScroll); // a redraw in place skips entrance motion
  $("#view").innerHTML = VIEWS[r]();
  if (r === "discover") renderDiscoverBody();
  if (r === "profile") renderPreview();
  if (r === "github") trackedSlugs().forEach((s) => fillGh(s));
  window.scrollTo(0, keepScroll ? y : 0);
}

/** Redraw the current page and the open side panel after a change. */
export function refresh() {
  render({ keepScroll: true });
  if (ui.peek) {
    const top = $(".pk-body")?.scrollTop || 0;
    $("#peek").classList.add("still");
    renderPeek();
    const b = $(".pk-body");
    if (b) b.scrollTop = top;
  }
}
