// Game plan > Ideas: compare project ideas inside an organization on five checks.

import { addIdea, IDEA_CHECKS, S, updateIdea, updateProposal } from "../state.js";
import { cap, esc, ic, safeUrl, tag, toast } from "../ui.js";
import { bySlug, DATA, orgName } from "../data.js";
import { picks } from "../advice.js";
import { refresh } from "../router.js";
import { dialog } from "../dialogs.js";

/** What the five checks say about one idea. */
export function judgeIdea(i) {
  const no = IDEA_CHECKS.filter((c) => i.checks[c.k] === false),
    yes = IDEA_CHECKS.filter((c) => i.checks[c.k] === true).length;
  const left = IDEA_CHECKS.length - yes - no.length,
    blocked = no.find((c) => c.must);
  if (blocked) return { rank: -10 + yes, label: "Rule out", color: "gray", why: cap(blocked.no) };
  if (left)
    return {
      rank: yes - no.length,
      label: "Checking",
      color: "blue",
      why: `${left} check${left === 1 ? "" : "s"} left`,
    };
  if (no.length)
    return { rank: 10 + yes, label: "Possible", color: "yellow", why: cap(no.map((c) => c.no).join(", ")) };
  return { rank: 20, label: "Strong pick", color: "green", why: "Passes all five checks" };
}

const proposalFor = (i) => S.proposals.find((p) => p.slug === i.slug && p.title === i.title);

function ideaRow(i) {
  const j = judgeIdea(i),
    url = safeUrl(i.url),
    prop = proposalFor(i);
  return `<div class="idea"><div class="idea-top">
      <div class="idea-name"><b>${url ? `<a class="link" href="${url}" target="_blank" rel="noopener">${esc(i.title)}</a>` : esc(i.title)}</b>
        <span class="t-sub">${esc([i.size && `${cap(i.size)} project`, j.why].filter(Boolean).join(" · "))}</span>${i.note ? `<span class="t-sub idea-note">${esc(i.note)}</span>` : ""}</div>
      ${tag(j.label, j.color)}
      ${prop ? `<a class="btn btn-sm" href="/proposals">Open proposal</a>` : `<button class="btn btn-sm" data-act="idea-propose" data-id="${esc(i.id)}">Start proposal</button>`}
      <button class="btn btn-ghost btn-sm" data-act="idea-edit" data-id="${esc(i.id)}" aria-label="Edit ${esc(i.title)}">Edit</button>
      <button class="btn-icon" data-act="idea-del" data-id="${esc(i.id)}" aria-label="Delete ${esc(i.title)}">${ic("trash")}</button></div>
    <div class="idea-checks">${IDEA_CHECKS.map((c) => {
      const v = i.checks[c.k],
        st = v === undefined ? "not checked" : v ? "yes" : "no";
      return `<button class="ichk ${v === undefined ? "" : v ? "yes" : "no"}" data-act="idea-check" data-id="${esc(i.id)}" data-k="${c.k}" title="${c.q}" aria-label="${c.q} ${cap(st)}. Press to change.">${v === undefined ? `<i></i>` : ic(v ? "check" : "x")}${c.label}</button>`;
    }).join("")}</div></div>`;
}

const openPast = new Set(); // "Past projects" lists left open, so a redraw keeps them open

// "Past projects" lists left open, so a redraw keeps them open
document.addEventListener(
  "toggle",
  (e) => {
    const s = e.target.dataset?.past;
    if (s) openPast[e.target.open ? "add" : "delete"](s);
  },
  true,
);

export function planIdeas() {
  const chosen = [...picks("target"), ...picks("backup")];
  const slugs = [...new Set([...chosen, ...S.ideas.map((i) => i.slug)])].filter((s) => bySlug.has(s));
  if (!slugs.length)
    return `<div class="card empty"><h3>Choose a target first</h3>Then save the project ideas you are considering inside it and compare them here.<br><button class="btn btn-primary" data-act="view" data-key="plan" data-v="targets">Choose targets</button></div>`;
  return `<p class="muted plan-lead">A proposal is for one project idea, not for a whole organization. Save the ideas you are considering, then press each check to mark it yes or no. A no on Mentor, Skills or Active rules an idea out.</p>
    <dl class="idea-key">${IDEA_CHECKS.map((c) => `<div><dt>${c.label}</dt><dd>${c.q}</dd></div>`).join("")}</dl>
    ${DATA.targetAnnounced ? "" : `<div class="callout note">${ic("info")}<span>Accepted organizations are not announced yet, so an ideas page may still show an earlier year. Check again before you start a proposal.</span></div>`}
    ${slugs
      .map((slug) => {
        const o = bySlug.get(slug).org,
          page = safeUrl(o.ideas),
          kind = S.decisions[slug];
        const list = S.ideas.filter((i) => i.slug === slug).sort((a, b) => judgeIdea(b).rank - judgeIdea(a).rank);
        return `<section class="section"><div class="section-head idea-head"><h2><button data-act="open" data-slug="${esc(slug)}">${esc(o.name)}</button></h2>${kind === "target" ? tag("Target", "green") : kind === "backup" ? tag("Backup", "yellow") : ""}<span class="spacer"></span>
          ${page ? `<a class="btn btn-ghost btn-sm" href="${page}" target="_blank" rel="noopener">Ideas page${ic("ext")}</a>` : ""}<button class="btn btn-sm" data-act="new-idea" data-slug="${esc(slug)}">${ic("plus")}Add idea</button></div>
        ${list.length ? `<div class="card ideas">${list.map(ideaRow).join("")}</div>` : `<p class="muted">No ideas saved yet.</p>`}
        ${o.recent.length ? `<details class="idea-past" data-past="${esc(slug)}" ${openPast.has(slug) ? "open" : ""}><summary>Past projects here (${o.recent.length})</summary><ul>${o.recent.map((p) => `<li><span class="muted num">${esc(p.y)}</span> ${esc(p.t)}${p.s ? ` <span class="faint">${esc(p.s)}</span>` : ""}</li>`).join("")}</ul></details>` : ""}</section>`;
      })
      .join("")}`;
}

export function ideaDialog({ slug, idea = null }) {
  const size = (v, text) => `<option value="${v}" ${idea?.size === v ? "selected" : ""}>${text}</option>`;
  dialog(
    `<h2>${idea ? "Edit idea" : `Add an idea for ${esc(orgName(slug))}`}</h2>
    <div class="field"><label for="i-title">Project idea</label><input class="input" id="i-title" name="title" required maxlength="300" autofocus value="${esc(idea?.title || "")}" placeholder="The title from the organization's ideas page"></div>
    <div class="field"><label for="i-url">Link</label><input class="input" id="i-url" name="url" type="url" maxlength="500" value="${esc(idea?.url || "")}" placeholder="https:// (the idea or its repository)"></div>
    <div class="field"><label for="i-size">Project size</label><select class="select" id="i-size" name="size">${size("", "Not known")}${size("small", "Small, about 90 hours")}${size("medium", "Medium, about 175 hours")}${size("large", "Large, about 350 hours")}</select></div>
    <div class="field"><label for="i-note">Note</label><textarea class="textarea" id="i-note" name="note" maxlength="1000" placeholder="Mentor's name, what you would build, open questions">${esc(idea?.note || "")}</textarea></div>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">${idea ? "Save" : "Add idea"}</button></div>`,
    (f) => {
      const v = { title: f.title.trim(), url: f.url.trim(), size: f.size, note: f.note.trim() };
      if (!v.title) {
        toast("Give the idea a title");
        return;
      }
      if (idea) {
        const p = proposalFor(idea);
        if (p) updateProposal(p.id, { title: v.title });
        updateIdea(idea.id, v);
      } else addIdea({ slug, ...v });
      toast(idea ? "Idea saved" : "Idea added");
      refresh();
    },
  );
}
