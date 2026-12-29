// GitHub: the connection card, and live issues and repositories per organization.
// The requests themselves are in ../github.js.

import { orgColor, S, save, toggleTask } from "../state.js";
import { ago, connectGithub, ghUser, loadGithub, parseSource } from "../github.js";
import { $, $$, esc, ic, safeUrl, tag, toast } from "../ui.js";
import { bySlug, orgName, trackedSlugs, ui } from "../data.js";
import { pageIcon } from "../parts.js";
import { refresh } from "../router.js";
import { dialog } from "../dialogs.js";

export function ghBlock(slug) {
  const o = bySlug.get(slug).org,
    src = parseSource(o.source);
  return `<div class="card gh-card" data-gh="${esc(slug)}"><div class="gh-head"><span class="dot" style="background:var(--tag-${orgColor(slug)})"></span><h3 class="truncate">${esc(o.name)}</h3>
      ${src ? `<a class="small muted link" href="https://github.com/${esc(src.owner)}${src.repo ? "/" + esc(src.repo) : ""}" target="_blank" rel="noopener">${esc(src.owner)}${src.repo ? "/" + esc(src.repo) : ""}</a>` : ""}
      <span class="spacer"></span><span class="xs faint" data-gh-time></span>
      ${src ? `<button class="btn-icon" data-act="gh-refresh" data-slug="${esc(slug)}" aria-label="Refresh">${ic("refresh")}</button>` : ""}</div>
    <div data-gh-body>${
      src
        ? `<div class="gh-cols"><div><div class="skeleton" style="width:60%"></div><div class="skeleton" style="width:85%;margin-top:10px"></div><div class="skeleton" style="width:70%;margin-top:10px"></div></div>
      <div><div class="skeleton" style="width:50%"></div><div class="skeleton" style="width:80%;margin-top:10px"></div></div></div>`
        : `<p class="muted" style="padding:var(--s-4)">This organization does not list a GitHub account.${safeUrl(o.source) ? ` <a class="link" href="${safeUrl(o.source)}" target="_blank" rel="noopener">Open its source code</a>` : ""}</p>`
    }</div></div>`;
}

export async function fillGh(slug, force = false) {
  const src = parseSource(bySlug.get(slug).org.source);
  if (!src) return;
  const find = () => $$(`[data-gh="${CSS.escape(slug)}"]`);
  try {
    const d = await loadGithub(src, { force });
    for (const el of find()) {
      $("[data-gh-time]", el).textContent = "Updated " + ago(d.fetchedAt);
      $("[data-gh-body]", el).innerHTML =
        `<div class="gh-cols ${d.mine ? "three" : ""}"><div><h4>Good first issues</h4>${
          d.issues
            .map(
              (i) => `<div class="gh-item">
          <a href="${safeUrl(i.url)}" target="_blank" rel="noopener">${esc(i.title)}</a><span class="meta">${esc(i.repo)} · updated ${ago(i.updated)} · ${i.comments} comment${i.comments === 1 ? "" : "s"}</span></div>`,
            )
            .join("") ||
          `<p class="small muted">No open issues labelled “good first issue”. Ask in the community chat where newcomers should start.</p>`
        }</div>
        <div><h4>${src.repo ? "Repository" : "Recently active repositories"}</h4>${
          d.repos
            .map(
              (r) => `<div class="gh-item">
          <a href="${safeUrl(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a><span class="meta">${[r.lang, `pushed ${ago(r.pushed)}`, `${r.stars.toLocaleString("en-US")} star${r.stars === 1 ? "" : "s"}`, `${r.issues} open issue${r.issues === 1 ? "" : "s"}`].filter(Boolean).map(esc).join(" · ")}</span></div>`,
            )
            .join("") || `<p class="small muted">No public repositories found.</p>`
        }</div>
        ${
          d.mine
            ? `<div><h4>Your pull requests${d.mine.total ? ` · ${d.mine.total}` : ""}</h4>${
                d.mine.prs
                  .map(
                    (pr) => `<div class="gh-item">
          <a href="${safeUrl(pr.url)}" target="_blank" rel="noopener">${esc(pr.title)}</a><span class="meta">${tag(pr.state, { merged: "purple", open: "green" }[pr.state] || "red")} ${esc(pr.repo)} · updated ${ago(pr.updated)}</span></div>`,
                  )
                  .join("") || `<p class="small muted">None here yet. Pick a good first issue to get started.</p>`
              }</div>`
            : ""
        }</div>`;
    }
    syncPullRequests(slug, d);
  } catch (err) {
    for (const el of find())
      $("[data-gh-body]", el).innerHTML =
        `<p class="muted" style="padding:var(--s-4)">${esc(err.message || "Could not reach GitHub.")}</p>`;
  }
}

/** A pull request of yours in a tracked org ticks the "first pull request" step, once. */
export function syncPullRequests(slug, d) {
  const tr = S.tracked[slug];
  if (!tr || tr.prSynced || !d.mine?.total) return;
  tr.prSynced = true;
  save("tracked");
  const step = S.tasks.find((t) => t.slug === slug && t.kind === "plan" && t.stage === "contributing" && !t.done);
  if (!step) return;
  toggleTask(step.id);
  toast(`Found your pull request in ${orgName(slug)}. Step ticked.`);
  refresh();
}

function ghConnection() {
  const u = ghUser();
  const li = (cls, icon, html) => `<li class="${cls}">${ic(icon)}<span>${html}</span></li>`;
  if (!u) {
    return `<div class="card card-pad" style="margin-bottom:var(--s-4)"><div class="row wrap" style="gap:var(--s-4)">
        <div style="flex:1;min-width:240px"><h3>Connect GitHub</h3><p class="small muted" style="margin-top:2px">Raises GitHub's limit from 60 to 5,000 requests an hour, shows your own pull requests in each organization, and ticks the “first pull request” step when it finds one. OrgScout only reads.</p></div>
        <button class="btn btn-primary" data-act="gh-connect">Connect GitHub</button></div>
      ${ui.ghError ? `<ul class="checks" style="margin-top:var(--s-3)">${li("bad", "x", esc(ui.ghError))}</ul>` : ""}</div>`;
  }
  const access =
    u.kind === "classic"
      ? u.writes.length
        ? li(
            "warn",
            "info",
            `This token can change things on your account (${u.writes.map(esc).join(", ")}). OrgScout only reads, so a token with no scopes is safer. Replace it when you can.`,
          )
        : li(
            "ok",
            "check",
            `Read-only access${u.scopes.length ? ` (${u.scopes.map(esc).join(", ")})` : ": public data only"}.`,
          )
      : li(
          "",
          "info",
          `${u.kind === "fine-grained" ? "Fine-grained token." : "Token accepted."} GitHub does not tell apps which permissions it has, so review them in your GitHub token settings. Read-only access to public repositories is all OrgScout needs.`,
        );
  return `<div class="card" style="margin-bottom:var(--s-4)"><div class="gh-head"><h3>GitHub connection</h3><span class="spacer"></span>
      <span class="xs faint hide-sm">Checked ${ago(u.checkedAt)}</span><button class="btn btn-sm" data-act="gh-check">${ic("refresh")}Check again</button>
      <button class="btn btn-ghost btn-sm" data-act="gh-disconnect">Disconnect</button></div>
    <div style="padding:var(--s-3) var(--s-4) var(--s-4)"><ul class="checks">
      ${
        u.invalid
          ? li(
              "bad",
              "x",
              "GitHub no longer accepts this token. It may have expired or been revoked. Disconnect and connect again with a new one.",
            )
          : li("ok", "check", `Signed in as <b>@${esc(u.login)}</b>${u.name ? ` (${esc(u.name)})` : ""}.`)
      }
      ${u.invalid ? "" : access}
      ${u.invalid || u.limit === null ? "" : li(u.remaining < 50 ? "warn" : "ok", u.remaining < 50 ? "info" : "check", `${u.remaining.toLocaleString("en-US")} of ${u.limit.toLocaleString("en-US")} requests left this hour.`)}
      ${li("", "info", "The token is stored in this browser only and is sent only to api.github.com. Disconnect to remove it.")}
      ${ui.ghError ? li("bad", "x", esc(ui.ghError)) : ""}</ul></div></div>`;
}

export function ghDialog() {
  dialog(
    `<h2>Connect GitHub</h2>
    <p class="small muted">Create a personal access token on GitHub and paste it here. OrgScout only reads public data, so the token needs no scopes or extra permissions.</p>
    <ol class="small muted" style="margin:0;padding-left:18px;display:grid;gap:2px">
      <li><a class="link" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Open GitHub's new token page</a> and sign in.</li>
      <li>Give it any name. Under “Repository access” choose “Public repositories”. Change nothing else.</li>
      <li>Press “Generate token”, copy the text that starts with <code>github_pat_</code>, and paste it below.</li></ol>
    <p class="small muted">This is optional. Without it the GitHub page still works, with a lower hourly limit.</p>
    <div class="field"><label for="g-token">Personal access token</label><input class="input" id="g-token" name="token" type="password" required autocomplete="off" spellcheck="false" autofocus></div>
    <p class="xs faint">Stored in this browser only and sent only to api.github.com. OrgScout checks it with GitHub before saving.</p>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Check and connect</button></div>`,
    (f) => {
      ui.ghError = "";
      toast("Checking with GitHub…");
      connectGithub(f.token).then(
        (u) => {
          toast(`Connected as @${u.login}`);
          refresh();
        },
        (err) => {
          ui.ghError = err.message;
          toast("Could not connect");
          refresh();
        },
      );
    },
  );
}

export function viewGithub() {
  const tr = trackedSlugs(),
    u = ghUser();
  return `<div class="page-head">${pageIcon("github")}<h1>GitHub</h1><p>Live from GitHub for the organizations you track: issues suited to a first contribution, where the work is happening, and your own pull requests once you connect.</p></div>
    ${ghConnection()}
    ${
      tr.length
        ? tr.map(ghBlock).join("") +
          `<p class="xs faint">Results are kept for 30 minutes. ${u && !u.invalid ? "" : "Without a connection GitHub limits visitors to 60 requests an hour."}</p>`
        : `<div class="card empty"><h3>Nothing to watch yet</h3>Track an organization to see its good first issues and active repositories here.<br><a class="btn btn-primary" href="/discover">Find organizations</a></div>`
    }`;
}
