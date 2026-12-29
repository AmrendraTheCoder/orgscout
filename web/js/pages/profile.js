// Profile: name, skills, interests and tech to avoid. Edits are saved as they are made.
// The resume card is in resume.js and the account card in account.js.

import { emptyProfile, normalize, rank } from "../scoring.js";
import { S, save } from "../state.js";
import { syncEnabled } from "../sync.js";
import { $, esc, fit, ic } from "../ui.js";
import { CTX, DATA, draft, recompute, setDraft, topTags } from "../data.js";
import { pageIcon, whyTags } from "../parts.js";
import { refresh } from "../router.js";
import { resumeHtml } from "./resume.js";
import { accountHtml } from "./account.js";

export function viewProfile() {
  if (!draft) setDraft(structuredClone(S.profile || emptyProfile()));
  const x = (list, k) =>
    `<button class="x" data-act="p-del" data-list="${list}" data-k="${esc(k)}" aria-label="Remove ${esc(k)}">${ic("x")}</button>`;
  const lv = (k, w) =>
    `<button class="lv" data-act="p-level" data-k="${esc(k)}" title="${["Familiar", "Comfortable", "Strong"][w - 1]}. Click to change." aria-label="${esc(k)}: level ${w} of 3">${[1, 2, 3].map((n) => `<i class="${n <= w ? "f" : ""}"></i>`).join("")}</button>`;
  const techS = topTags("tech")
    .filter((t) => !(t in draft.skills) && !draft.avoid.includes(t))
    .slice(0, 22);
  const topicS = topTags("topics")
    .filter((t) => t !== "other" && !draft.interests.includes(t))
    .slice(0, 18);
  const sugg = (list, items) =>
    `<div class="sugg">${items.map((t) => `<button data-act="p-add" data-list="${list}" data-k="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div>`;
  return `<div class="page-head">${pageIcon("profile")}<h1>Profile</h1><p>What you know and what you want to work on.</p></div>
    <div class="grid-2 profile"><div class="stack" style="gap:var(--s-5)">
      ${S.resume ? "" : resumeHtml()}
      <section class="card card-pad form-card" aria-label="About you">
      <div class="field"><label for="p-name">Name</label><input class="input" id="p-name" value="${esc(draft.name)}" placeholder="Your name" autocomplete="name" style="max-width:320px"></div>
      <div class="field"><span class="label">Skills</span><span class="hint">The bars set your level: familiar, comfortable or strong. Stronger skills count for more.</span>
        <div class="pills">${Object.entries(draft.skills)
          .map(([k, w]) => `<span class="pill">${esc(k)}${lv(k, w)}${x("skills", k)}</span>`)
          .join("")}</div>
        <input class="input" data-add="skills" placeholder="Add a skill and press Enter" list="dl-tech" aria-label="Add a skill">${sugg("skills", techS)}</div>
      <div class="field"><span class="label">Interests</span><span class="hint">Specific topics rank better than broad ones: “compilers” says more than “software”.</span>
        <div class="pills">${draft.interests.map((k) => `<span class="pill topic">${esc(k)}${x("interests", k)}</span>`).join("")}</div>
        <input class="input" data-add="interests" placeholder="Add a topic and press Enter" aria-label="Add an interest">${sugg("interests", topicS)}</div>
      <div class="field"><span class="label">Avoid</span><span class="hint">Tech you would rather not use. Organizations that list it score half.</span>
        <div class="pills">${draft.avoid.map((k) => `<span class="pill avoid">${esc(k)}${x("avoid", k)}</span>`).join("")}</div>
        <input class="input" data-add="avoid" placeholder="Add and press Enter" list="dl-tech" aria-label="Add tech to avoid"></div>
      <div class="field"><span class="label">Project size</span><span class="hint">Adds a note on organizations that mostly run this size. The score stays the same.</span>
        <div><div class="seg">${[
          ["", "Any"],
          ["small", "Small, 90 h"],
          ["medium", "Medium, 175 h"],
          ["large", "Large, 350 h"],
        ]
          .map(
            ([v, l]) =>
              `<button data-act="p-size" data-v="${v}" class="${(draft.project_size || "") === v ? "on" : ""}">${l}</button>`,
          )
          .join("")}</div></div></div>
      </section>
      ${S.resume ? resumeHtml() : ""}
      <div class="row wrap">
        <button class="btn btn-primary" data-act="p-save">Open my dashboard</button><span class="small muted">Saved automatically</span><span class="spacer"></span>
        <label class="btn btn-ghost btn-sm">Import<input type="file" accept="application/json,.json" id="p-file" hidden></label>
        <button class="btn btn-ghost btn-sm" data-act="p-export">Export</button><button class="btn btn-ghost btn-sm" data-act="p-reset">Clear</button></div>
      ${syncEnabled ? `<section class="card card-pad resume account" id="account" aria-label="Account">${accountHtml()}</section>` : ""}
      <div class="field"><span class="label">Your data</span>
        <span class="hint">Everything you create here is saved in this browser${syncEnabled ? ", and in your account if you sign in" : " only"}. Back it up to a file to keep it safe or move it to another device. The file holds your profile, resume, tracker, tasks, contacts, notes and proposals. It never holds API keys or tokens.</span>
        <div class="row wrap"><button class="btn btn-sm" data-act="backup">${ic("download")}Back up to a file</button>
          <label class="btn btn-sm">${ic("upload")}Restore from a file<input type="file" accept="application/json,.json" id="restore-file" hidden></label></div></div>
      <datalist id="dl-tech">${topTags("tech")
        .slice(0, 300)
        .map((t) => `<option value="${esc(t)}">`)
        .join("")}</datalist>
    </div>
    <aside><div class="sticky card card-pad"><div class="section-head"><h2>Preview</h2><span class="small muted">your ranking, live</span></div><div id="preview"></div>
      <p class="xs faint" style="margin-top:var(--s-3)">Import and export use the same profile.json as the OrgScout command line tool.</p></div></aside></div>`;
}

export function renderPreview() {
  const el = $("#preview");
  if (!el) return;
  el.innerHTML = `<table class="tbl"><tbody>${rank(CTX, draft)
    .slice(0, 7)
    .map(
      (s) =>
        `<tr><td><div class="t-main truncate" style="max-width:230px">${esc(s.org.name)}</div><div class="tags" style="margin-top:3px">${whyTags(s)}</div></td><td>${fit(s.total)}</td></tr>`,
    )
    .join("")}</tbody></table>`;
}

/** Profile edits are saved as they are made, so leaving the page never loses them. */
export function commitDraft() {
  S.profile = structuredClone(draft);
  save("profile");
  recompute();
  refresh();
}

export function addToDraft(list, value) {
  const toks = normalize(value, DATA.aliases);
  for (const t of toks) {
    if (list === "skills") draft.skills[t] ??= 2;
    else if (!draft[list].includes(t)) draft[list].push(t);
  }
  return toks.length > 0;
}
