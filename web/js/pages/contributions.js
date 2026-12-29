// Tracker > Contributions: pull requests per organization, from GitHub or logged by hand.

import { addContrib, daysBetween, fromIso, iso, orgColor, relDay, S, today } from "../state.js";
import { cachedGithub, ghUser, loadGithub, parseSource } from "../github.js";
import { esc, ic, safeUrl, tag, toast } from "../ui.js";
import { bySlug, orgName, trackedSlugs } from "../data.js";
import { orgTag } from "../parts.js";
import { refresh, route } from "../router.js";
import { dialog, orgOptions } from "../dialogs.js";
import { syncPullRequests } from "./github.js";

export const contribLoading = new Set();

/** Pull request counts per tracked org from the GitHub cache, plus what was logged by hand. */
export function contributionsHtml(tr) {
  const u = ghUser(),
    connected = u && !u.invalid,
    todayIso = iso(today());
  const rows = tr.map((slug) => {
    const src = parseSource(bySlug.get(slug).org.source);
    const gh = src ? cachedGithub(src)?.mine : null;
    const manual = S.contribs.filter((c) => c.slug === slug);
    const dates = [gh?.last?.slice(0, 10), ...manual.map((c) => c.date)].filter(Boolean).sort();
    const last = dates.at(-1) || null,
      quiet = last ? daysBetween(fromIso(last), today()) : null;
    // Load in the background the first time this org is shown while connected.
    if (connected && src && !cachedGithub(src) && !contribLoading.has(slug)) {
      contribLoading.add(slug);
      loadGithub(src).then(
        (d) => {
          syncPullRequests(slug, d);
          if (route() === "tracker") refresh();
        },
        () => {},
      );
    }
    return { slug, src, gh, manual, last, quiet };
  });
  const cell = (r, k) => (r.gh ? r.gh[k] : r.src && connected ? "…" : "–");
  const hint = (r) =>
    r.last === null
      ? tag("No contribution yet", "gray")
      : r.quiet > 21
        ? tag(`Quiet for ${r.quiet} days`, "orange")
        : tag("Active", "green");
  const recent = [
    ...rows.flatMap((r) =>
      (r.gh?.prs || []).map((p) => ({
        slug: r.slug,
        title: p.title,
        url: p.url,
        date: p.updated.slice(0, 10),
        kind: `pull request, ${p.state}`,
      })),
    ),
    ...S.contribs.filter((c) => bySlug.has(c.slug)).map((c) => ({ ...c, kind: "logged by hand", manual: true })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 15);
  return `${connected ? "" : `<div class="callout note" style="margin-bottom:var(--s-3)">${ic("info")}<span>Connect GitHub to count your pull requests and issues automatically. Until then, log contributions by hand.</span><span class="spacer"></span><a class="btn btn-sm" href="/github">Connect GitHub</a></div>`}
    <div class="tbl-wrap panel"><table class="tbl"><thead><tr><th>Organization</th><th class="t-num">Merged PRs</th><th class="t-num">Open PRs</th><th class="t-num hide-sm">Issues opened</th><th class="t-num hide-sm">Logged by hand</th><th class="hide-sm">Last contribution</th><th></th></tr></thead>
    <tbody>${rows
      .map(
        (r) => `<tr class="click" tabindex="0" data-act="open" data-slug="${esc(r.slug)}" data-tab="github">
      <td class="t-main"><span class="row"><span class="dot" style="background:var(--tag-${orgColor(r.slug)})"></span>${esc(orgName(r.slug))}</span></td>
      <td class="t-num">${cell(r, "merged")}</td><td class="t-num">${cell(r, "open")}</td><td class="t-num hide-sm">${cell(r, "issues")}</td>
      <td class="t-num hide-sm">${r.manual.length || "–"}</td><td class="hide-sm muted">${r.last ? relDay(r.last) : "–"}</td><td>${hint(r)}</td></tr>`,
      )
      .join("")}</tbody></table></div>
    <p class="xs faint" style="margin-top:var(--s-2)">Mentors weigh what you contributed before the deadline heavily. Google's FAQ calls prior interaction with the mentor the most critical factor in a proposal. ${tr.some((s) => !parseSource(bySlug.get(s).org.source)) ? "Organizations without a GitHub account can only be logged by hand." : ""}</p>
    ${
      recent.length
        ? `<section class="section"><div class="section-head"><h2>Recent contributions</h2></div><div class="agenda">${recent
            .map(
              (c) => `<div class="ag-row">
      <span class="when">${relDay(c.date)}</span><span class="truncate">${safeUrl(c.url) ? `<a class="link" href="${safeUrl(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a>` : esc(c.title)} <span class="faint">· ${esc(c.kind)}</span></span>
      <span class="row hide-sm">${orgTag(c.slug, "github")}${c.manual ? `<button class="btn-icon" data-act="contrib-del" data-id="${esc(c.id)}" aria-label="Remove">${ic("trash")}</button>` : ""}</span></div>`,
            )
            .join("")}</div></section>`
        : ""
    }`;
}

export function contribDialog() {
  if (!trackedSlugs().length) {
    toast("Track an organization first");
    return;
  }
  dialog(
    `<h2>Log a contribution</h2>
    <div class="field"><label for="k-title">What did you do?</label><input class="input" id="k-title" name="title" required autofocus placeholder="Fixed the date parser in the importer"></div>
    <div class="field"><label for="k-org">Organization</label><select class="select" id="k-org" name="slug" required>${orgOptions(trackedSlugs()[0])}</select></div>
    <div class="field"><label for="k-url">Link</label><input class="input" id="k-url" name="url" type="url" placeholder="https://"></div>
    <div class="field"><label for="k-date">Date</label><input class="input" id="k-date" name="date" type="date" required value="${iso(today())}"></div>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Log it</button></div>`,
    (f) => {
      addContrib({ title: f.title.trim(), slug: f.slug, url: f.url.trim(), date: f.date });
      toast("Contribution logged");
      refresh();
    },
  );
}
