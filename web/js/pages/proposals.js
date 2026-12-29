// Proposals: sections, status and mentor feedback for each one.

import {
  addFeedback,
  addProposal,
  iso,
  MAX_PROPOSALS,
  PROPOSAL_SECTIONS,
  PROPOSAL_STATUS,
  relDay,
  S,
  today,
  updateProposal,
} from "../state.js";
import { cap, esc, ic, safeUrl, tag, toast } from "../ui.js";
import { bySlug, fmt, inDays, milestones, trackedSlugs } from "../data.js";
import { orgTag, pageIcon } from "../parts.js";
import { refresh } from "../router.js";
import { dialog, orgOptions } from "../dialogs.js";

export function viewProposals() {
  const dl = milestones().find((m) => /Proposal Deadline/i.test(m.label)),
    opens = milestones().find((m) => /Contributor Proposals Open/i.test(m.label));
  const list = S.proposals.filter((p) => bySlug.has(p.slug));
  const head = `<div class="page-head">${pageIcon("proposals")}<h1>Proposals</h1><p>Each proposal you are writing: its sections, its status and what mentors said. GSoC accepts up to ${MAX_PROPOSALS} proposals from one person, and only one can be accepted.</p></div>
    <div class="page-tools"><span class="small muted">${dl ? `Proposal deadline ${fmt(dl.date, { day: "numeric", month: "long", year: "numeric" })} at ${dl.time}, ${dl.days >= 0 ? inDays(dl.days) : "passed"}. Google gives no extensions.` : ""}${opens && opens.days > 0 ? ` Submissions open ${inDays(opens.days)}.` : ""}</span>
      <span class="spacer"></span>${list.length < MAX_PROPOSALS ? `<button class="btn btn-sm" data-act="new-proposal">${ic("plus")}New proposal</button>` : ""}</div>`;
  if (!trackedSlugs().length)
    return (
      head.replace(/<button class="btn btn-sm" data-act="new-proposal">.*?<\/button>/, "") +
      `<div class="card empty"><h3>Pick an organization first</h3>A proposal belongs to an organization you track. Find two or three that fit, track them, then come back here.<br>
    <a class="btn btn-primary" href="/discover">Find organizations</a></div>`
    );
  if (!list.length)
    return (
      head +
      `<div class="card empty"><h3>No proposals yet</h3>Start one when you have picked a project idea with an organization you track. It gives you the section checklist from Google's contributor guide.<br>
    <button class="btn btn-primary" data-act="new-proposal">New proposal</button></div>`
    );
  return (
    head +
    `<div class="stack" style="gap:var(--s-4);max-width:920px">${list
      .map((p) => {
        const done = PROPOSAL_SECTIONS.filter(([k]) => p.checks[k]).length;
        return `<article class="card"><div class="gh-head">${orgTag(p.slug, "overview")}<h3 class="truncate">${esc(p.title)}</h3><span class="spacer"></span>
        ${safeUrl(p.link) ? `<a class="btn btn-ghost btn-sm" href="${safeUrl(p.link)}" target="_blank" rel="noopener">Open draft${ic("ext")}</a>` : `<button class="btn btn-ghost btn-sm" data-act="proposal-link" data-id="${esc(p.id)}">Add draft link</button>`}
        <button class="btn-icon" data-act="proposal-del" data-id="${esc(p.id)}" aria-label="Delete proposal">${ic("trash")}</button></div>
      <div class="gh-cols"><div><h4>Sections · ${done} of ${PROPOSAL_SECTIONS.length}</h4><span class="meter wide ${done === PROPOSAL_SECTIONS.length ? "strong" : "good"}" style="margin-bottom:var(--s-2)"><i style="width:${(done / PROPOSAL_SECTIONS.length) * 100}%"></i></span>
          <div class="tasks">${PROPOSAL_SECTIONS.map(([k, label]) => `<label class="task ${p.checks[k] ? "done" : ""}" style="grid-template-columns:16px minmax(0,1fr);cursor:pointer"><input type="checkbox" class="check" data-pcheck="${esc(p.id)}" data-k="${k}" ${p.checks[k] ? "checked" : ""}><span class="t-title">${label}</span></label>`).join("")}</div></div>
        <div><h4>Status</h4><div class="row" style="margin-bottom:var(--s-4)"><select class="select select-inline" data-change="proposal-status" data-id="${esc(p.id)}" aria-label="Status">${PROPOSAL_STATUS.map((x) => `<option value="${esc(x.id)}" ${p.status === x.id ? "selected" : ""}>${x.label}</option>`).join("")}</select>${p.size ? tag(`${cap(p.size)} project`, "gray") : ""}</div>
          <div class="section-head" style="margin-bottom:var(--s-1)"><h4 style="margin:0">Mentor feedback · ${p.feedback.length}</h4><button class="btn btn-ghost btn-sm" data-act="new-feedback" data-id="${esc(p.id)}">${ic("plus")}Add</button></div>
          ${
            p.feedback.length
              ? p.feedback
                  .map(
                    (
                      f,
                    ) => `<div class="gh-item" style="grid-template-columns:minmax(0,1fr) auto;display:grid;align-items:start"><span><span>${esc(f.note)}</span><span class="meta" style="display:block">${esc(f.from || "Mentor")} · ${relDay(f.date)}</span></span>
            <button class="btn-icon" data-act="feedback-del" data-id="${esc(p.id)}" data-fid="${esc(f.id)}" aria-label="Remove">${ic("x")}</button></div>`,
                  )
                  .join("")
              : `<p class="small muted">Nothing yet. Share the draft early: mentors can only help with what they have seen.</p>`
          }</div></div></article>`;
      })
      .join("")}</div>
  <p class="xs faint" style="margin-top:var(--s-4);max-width:920px">Check each organization's AI policy first. Google's FAQ says AI-written proposals may be rejected immediately. The <a class="link" href="/how-gsoc-works">guide</a> covers what mentors look for.</p>`
  );
}

export function proposalDialog() {
  if (!trackedSlugs().length) {
    toast("Track an organization first");
    return;
  }
  dialog(
    `<h2>New proposal</h2>
    <div class="field"><label for="r-title">Project idea</label><input class="input" id="r-title" name="title" required autofocus placeholder="The idea's title from the organization's ideas page"></div>
    <div class="field"><label for="r-org">Organization</label><select class="select" id="r-org" name="slug" required>${orgOptions(trackedSlugs()[0])}</select></div>
    <div class="field"><label for="r-size">Project size</label><select class="select" id="r-size" name="size"><option value="">Not decided</option><option value="small">Small, about 90 hours</option><option value="medium">Medium, about 175 hours</option><option value="large">Large, about 350 hours</option></select></div>
    <div class="field"><label for="r-link">Draft link</label><input class="input" id="r-link" name="link" type="url" placeholder="https:// (a shared document)"></div>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Create</button></div>`,
    (f) => {
      addProposal({ title: f.title.trim(), slug: f.slug, size: f.size, link: f.link.trim() });
      toast("Proposal created");
      refresh();
    },
  );
}

export function feedbackDialog(id) {
  dialog(
    `<h2>Add mentor feedback</h2>
    <div class="field"><label for="b-note">What did they say?</label><textarea class="textarea" id="b-note" name="note" required autofocus placeholder="Timeline is too tight in weeks 3 to 5; split the parser work"></textarea></div>
    <div class="field"><label for="b-from">From</label><input class="input" id="b-from" name="from" placeholder="Mentor's name"></div>
    <div class="field"><label for="b-date">Date</label><input class="input" id="b-date" name="date" type="date" required value="${iso(today())}"></div>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Add feedback</button></div>`,
    (f) => {
      addFeedback(id, { note: f.note.trim(), from: f.from.trim(), date: f.date });
      toast("Feedback added");
      refresh();
    },
  );
}

export function linkDialog(id) {
  dialog(
    `<h2>Draft link</h2><div class="field"><label for="l-link">Link to your draft</label><input class="input" id="l-link" name="link" type="url" required autofocus placeholder="https://"></div>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Save</button></div>`,
    (f) => {
      updateProposal(id, { link: f.link.trim() });
      refresh();
    },
  );
}
