// Profile > Account: signing in, sync status, and choosing between two copies.
// Syncing itself is in ../sync.js.

import { ago } from "../github.js";
import { account, loadMethods, localSummary, summary } from "../sync.js";
import { $, esc, ic, toast } from "../ui.js";
import { DATA, recompute, setDraft, ui } from "../data.js";
import { renderSidebar } from "../shell.js";
import { render, route, VIEWS } from "../router.js";
import { renderPeek } from "../peek.js";

export const SYNC_LABEL = {
  loading: "Checking your account…",
  saving: "Saving…",
  synced: "Synced",
  offline: "Offline. Changes are kept here and sent later.",
  error: "Sync problem",
  choose: "Two different copies",
};

export function accountHtml() {
  const a = account,
    m = a.methods;
  if (a.phase === "off") return "";
  const err = a.error ? `<p class="rs-err" role="alert">${esc(a.error)}</p>` : "";
  if (a.phase === "signed-out") {
    loadMethods();
    const act =
      !m || m.loading
        ? `<span class="muted small">Checking sign-in…</span>`
        : m.failed
          ? `<span class="muted small">Could not reach sign-in.</span><button class="btn btn-sm" data-act="sign-in-retry">Try again</button>`
          : m.github
            ? `<button class="btn btn-primary" data-act="sign-in">${ic("github")}Sign in with GitHub</button>`
            : m.email
              ? `<button class="btn btn-primary" data-act="sign-in-email">Sign in by email</button>`
              : `<span class="muted small">Sign-in is not switched on yet.</span>`;
    return `<div class="row wrap"><div class="rs-lead"><h2>Use it on every device</h2><p class="muted">Signing in is optional. It keeps your profile, tracker, notes and proposals in step across devices. Your resume, GitHub token and Claude key always stay in this browser.</p></div>${act}</div>${err}`;
  }
  const count = (s) =>
    `${s.orgs} organization${s.orgs === 1 ? "" : "s"}, ${s.tasks} task${s.tasks === 1 ? "" : "s"}, ${s.ideas} idea${s.ideas === 1 ? "" : "s"}, ${s.proposals} proposal${s.proposals === 1 ? "" : "s"}`;
  const when = (t) => (t ? `changed ${ago(t)}` : "");
  const pick =
    a.phase !== "choose" || !a.remote
      ? ""
      : `<div class="rs-block"><p>This browser and your account hold different work. Choose which one to keep: the other is replaced.</p>
    <div class="sync-pick">
      <div class="card card-pad"><b>This browser</b><p class="muted small">${count(localSummary())}<br>${when(localSummary().at)}</p><button class="btn btn-sm" data-act="sync-choose" data-v="local">Keep this browser's</button></div>
      <div class="card card-pad"><b>Your account</b><p class="muted small">${a.remote.updated_at ? `${count(summary(a.remote.data))}<br>${when(a.remote.updated_at)}` : "Empty. Choose this to start fresh."}</p><button class="btn btn-sm" data-act="sync-choose" data-v="remote">Use the account's</button></div></div>
    <p class="xs faint">Not sure? <button class="link" data-act="backup">Back up this browser to a file</button> first.</p></div>`;
  return `<div class="row wrap"><div class="rs-lead"><h2>${esc(a.name || a.email || "Signed in")}</h2><p class="muted" role="status"><span class="sync-dot ${a.phase}"></span>${SYNC_LABEL[a.phase]}</p></div>
    ${a.phase === "error" || a.phase === "offline" ? `<button class="btn btn-sm" data-act="sync-now">${ic("refresh")}Try again</button>` : ""}<button class="btn btn-ghost btn-sm" data-act="history">Earlier copies</button><button class="btn btn-sm" data-act="sign-out">Sign out</button><button class="btn btn-ghost btn-sm" data-act="sync-delete">Delete synced copy</button></div>${err}${pick}`;
}

/** Redraw only the account parts, so typing elsewhere on the page is never interrupted. */
let lastPhase = account.phase;

export function syncChanged() {
  if (!DATA) return;
  if ($("#account")) $("#account").innerHTML = accountHtml();
  if ($("#sidebar") && VIEWS[route()]) renderSidebar(route());
  if (account.phase === "choose" && lastPhase !== "choose" && route() !== "profile")
    toast("Your account has a different copy. Open Profile to choose one.");
  lastPhase = account.phase;
}

export function syncReplaced() {
  setDraft(null);
  recompute();
  if (VIEWS[route()] || route() === "") render({ keepScroll: true });
  if (ui.peek) renderPeek();
}

export const signInFailed = (err) => {
  account.error = err.message || "Could not sign in.";
  syncChanged();
};
