// Outreach: people to contact, how to approach them, and message templates.

import { CONTACT_STATUS, relDay, S } from "../state.js";
import { esc, ic } from "../ui.js";
import { bySlug, DATA, fmt, milestones, orgName, trackedSlugs, ui } from "../data.js";
import { orgTag, pageIcon, tabs } from "../parts.js";

const TEMPLATES = [
  [
    "Introduce yourself in the public channel",
    ({ me, org, year, skills }) =>
      `Hi everyone, I'm ${me}. I'd like to contribute to ${org} and hope to apply for GSoC ${year}.

My background: ${skills}.

I have read the contributor guide and built the project locally. I'd like to start with a small issue. Is #____ a good one to pick up, or is there another you would suggest?

Thanks!`,
  ],
  [
    "Ask a mentor about a project idea",
    ({ mentor, org, year }) =>
      `Hi ${mentor}, I've been contributing to ${org} (my recent pull request: ____).

I'm interested in the "____" idea for GSoC ${year}. I read the description and the related code in ____. Two questions before I draft a proposal:

1. ____
2. ____

Is there anything you would recommend I read or try first?`,
  ],
  [
    "Ask for feedback on a proposal draft",
    ({ mentor, deadline }) =>
      `Hi ${mentor}, here is my draft proposal for "____": <link>

I would value feedback on the timeline and on whether the scope is realistic. The deadline is ${deadline}, so comments by ____ would help me most.

Thank you for your time.`,
  ],
  [
    "Follow up once, after a week",
    ({ mentor }) =>
      `Hi ${mentor}, following up on my message from ____ about ____. No rush on your side. Since then I have ____.`,
  ],
];

const PLAYBOOK = [
  [
    "Read before you write",
    "Go through the contributor guide, the ideas page and the AI policy if there is one. Some organizations have rules about AI-written code and messages.",
  ],
  [
    "Show up in public",
    "Introduce yourself in the organization's chat or mailing list. Mentors answer public questions more readily than direct messages, and others learn from the answer.",
  ],
  [
    "Contribute first, ask second",
    "A small merged pull request is the best introduction. Pick a good first issue from the GitHub page and finish it.",
  ],
  [
    "Ask specific questions",
    "Say what you read and what you tried. “I get this error at step 3 after doing X” gets an answer. “How do I start?” usually does not.",
  ],
  [
    "Respect people's time",
    "Mentors are volunteers. Follow up once after a week, then move on to another channel or person.",
  ],
  [
    "Log every conversation",
    "Add each person here with a status and the date, so you know who is waiting on you and who you are waiting on.",
  ],
];

export function viewOutreach() {
  const tr = trackedSlugs();
  const head = `<div class="page-head">${pageIcon("outreach")}<h1>Outreach</h1><p>Who you are talking to at each organization, and how to approach mentors well.</p></div>
    <div class="page-tools">${tabs("outreach", [
      ["people", "People", "people"],
      ["playbook", "Playbook", "list"],
    ])}<span class="spacer"></span>
      ${ui.outreach === "people" ? `<button class="btn btn-sm" data-act="new-contact">${ic("plus")}Add person</button>` : ""}</div>`;
  if (ui.outreach === "playbook") {
    const slug = bySlug.has(ui.tplOrg) ? ui.tplOrg : tr[0] || "";
    const skills =
      Object.keys(S.profile?.skills || {})
        .slice(0, 4)
        .join(", ") || "[your main skills]";
    const dl = milestones().find((m) => /Proposal Deadline/i.test(m.label));
    const vars = {
      me: (S.profile?.name || "").trim() || "[your name]",
      org: slug ? orgName(slug) : "[organization]",
      year: DATA.targetYear,
      skills,
      mentor: "[mentor's name]",
      deadline: dl ? fmt(dl.date, { day: "numeric", month: "long" }) : "[deadline]",
    };
    return (
      head +
      `<div class="steps">${PLAYBOOK.map(([h, p]) => `<div class="step"><div><h3>${h}</h3><p>${p}</p></div></div>`).join("")}</div>
      <section class="section"><div class="section-head"><h2>Message templates</h2>
        ${tr.length ? `<select class="select" style="width:auto;height:28px;font-size:var(--t-sm)" data-change="tplOrg" aria-label="Organization">${tr.map((s) => `<option value="${esc(s)}" ${s === slug ? "selected" : ""}>${esc(orgName(s))}</option>`).join("")}</select>` : ""}</div>
        <div class="stack">${TEMPLATES.map(([title, fn], i) => `<div class="card template"><header><span>${title}</span><button class="btn btn-ghost btn-sm" data-act="copy" data-i="${i}">${ic("copy")}Copy</button></header><pre id="tpl-${i}">${esc(fn(vars))}</pre></div>`).join("")}</div></section>`
    );
  }
  const people = S.contacts.filter((c) => bySlug.has(c.slug));
  const known = new Set(people.map((c) => c.slug + "|" + c.name.toLowerCase()));
  const mentors = tr.flatMap((slug) =>
    bySlug
      .get(slug)
      .org.mentors.slice(0, 6)
      .filter((m) => !known.has(slug + "|" + m.n.toLowerCase()))
      .map((m) => ({ slug, ...m })),
  );
  return (
    head +
    (people.length
      ? `<div class="tbl-wrap panel"><table class="tbl"><thead><tr><th>Name</th><th>Organization</th><th class="hide-sm">Where</th><th>Status</th><th class="hide-sm">Last contact</th><th class="hide-md">Notes</th><th></th></tr></thead><tbody>${people
          .map(
            (c) => `<tr>
      <td><div class="t-main">${esc(c.name)}</div>${c.role ? `<div class="t-sub">${esc(c.role)}</div>` : ""}</td>
      <td>${orgTag(c.slug, "people")}</td>
      <td class="hide-sm muted">${esc(c.where || "–")}</td>
      <td><select class="select select-inline" data-change="contact-status" data-id="${esc(c.id)}" aria-label="Status">${CONTACT_STATUS.map((st) => `<option value="${esc(st.id)}" ${c.status === st.id ? "selected" : ""}>${st.label}</option>`).join("")}</select></td>
      <td class="hide-sm muted">${c.last ? relDay(c.last) : "–"}</td>
      <td class="hide-md"><input class="input" style="height:26px;border-color:transparent;background:none;padding:0 4px" value="${esc(c.note)}" placeholder="Add a note" data-contact-note="${esc(c.id)}" aria-label="Note"></td>
      <td><button class="btn-icon" data-act="contact-del" data-id="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">${ic("trash")}</button></td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>No one logged yet</h3>Add the mentors and maintainers you talk to, and keep track of who replied.<br><button class="btn btn-primary" data-act="new-contact">Add person</button></div>`) +
    (mentors.length
      ? `<section class="section"><div class="section-head"><h2>Recent mentors at your organizations</h2></div>
      <p class="small muted" style="margin-bottom:var(--s-3)">Names come from the public GSoC project archive. Start in the organization's public channel, then add people here once you are in touch.</p>
      <div class="tbl-wrap panel"><table class="tbl"><thead><tr><th>Mentor</th><th>Organization</th><th class="t-num">Projects</th><th class="t-num hide-sm">Last year</th><th></th></tr></thead><tbody>${mentors
        .map(
          (m) => `<tr>
        <td class="t-main">${esc(m.n)}</td><td class="muted">${esc(orgName(m.slug))}</td><td class="t-num muted">${m.c}</td><td class="t-num muted hide-sm">${m.y}</td>
        <td style="text-align:right"><button class="btn btn-sm" data-act="add-mentor" data-slug="${esc(m.slug)}" data-name="${esc(m.n)}">${ic("plus")}Add</button></td></tr>`,
        )
        .join("")}</tbody></table></div></section>`
      : tr.length
        ? ""
        : `<p class="small muted" style="margin-top:var(--s-4)">Track an organization to see who mentored its recent projects.</p>`)
  );
}
