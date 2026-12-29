// Starts the app: load the data, draw the page, then switch on syncing.
// New here? ARCHITECTURE.md has a map of the files.

import { S, store } from "./state.js";
import { initSync } from "./sync.js";
import { $ } from "./ui.js";
import { DATA, recompute, setData, ui } from "./data.js";
import { refresh, render, route, VIEWS } from "./router.js";
import { closePeek } from "./peek.js";
import { renderDiscoverBody } from "./pages/discover.js";
import { syncChanged, syncReplaced } from "./pages/account.js";
import "./events/clicks.js";
import "./events/forms.js";
import "./events/keyboard.js";
import "./events/dragging.js";
import "./events/links.js";

(async function boot() {
  let data;
  try {
    const res = await fetch("/data/orgscout.json", { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(res.status);
    data = await res.json();
  } catch {
    $("#app").innerHTML =
      '<div class="boot" style="display:grid"><div style="text-align:center"><b>Could not load the organizations.</b><br>Check your connection and try again.<br><br><button class="btn" data-act="reload">Try again</button></div></div>';
    return;
  }
  for (const o of data.orgs) {
    o.recent = [];
    o.mentors = [];
    o.contacts = {};
  } // filled in by the details file
  setData(data);
  recompute();
  $("#dlg").addEventListener("close", () => $("#dlg").classList.remove("sheet"));
  store.set("tracked", S.tracked); // colours may have been filled in; not a change worth syncing
  // Old links used "#/page"; send them to the real address.
  const old = /^#\/([a-z]+)$/.exec(location.hash)?.[1];
  if (old && (old in VIEWS || old === "welcome")) history.replaceState(null, "", "/" + old);
  try {
    render();
  } catch (err) {
    console.error(err);
    $("#app").innerHTML =
      `<div class="boot" style="display:grid;gap:12px;text-align:center"><div><b>This page could not be drawn.</b><br>Try the home page. If it keeps happening, back up your data from Profile, then reload.</div>
      <a class="btn" href="/home" style="justify-self:center">Go to Home</a></div>`;
    return;
  }
  // Crossing the width where Discover shows details beside the list.
  matchMedia("(min-width: 1200px)").addEventListener("change", () => {
    closePeek();
    if (route() === "discover") renderDiscoverBody();
  });
  initSync({ changed: syncChanged, replaced: syncReplaced });
  // Recent projects, mentors and community links are only shown when an org is opened, so they load after first paint.
  fetch("/data/orgscout-details.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((details) => {
      if (!details) return;
      for (const o of DATA.orgs) Object.assign(o, details[o.slug]);
      DATA.detailsReady = true;
      if (ui.peek || route() === "outreach" || route() === "plan") refresh();
    })
    .catch(() => {});
})();
