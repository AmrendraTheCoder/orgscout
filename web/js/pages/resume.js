// Profile > Resume: upload one, and show what was found in it.
// Reading the file is in ../resume.js.

import { emptyProfile } from "../scoring.js";
import { fromIso, iso, S, save, today } from "../state.js";
import { ghUser } from "../github.js";
import { findTerms, githubUser, readResume, structure, toDetails } from "../resume.js";
import { aiKey, readResumeWithClaude } from "../assistant.js";
import { esc, ic, safeUrl, toast } from "../ui.js";
import { DATA, draft, fmt, recompute, setDraft, topTags, ui } from "../data.js";
import { go, refresh, route } from "../router.js";
import { dialog } from "../dialogs.js";
import { addToDraft } from "./profile.js";

/** Skills and interests named in the resume that are not in the profile yet. */
let resumeVocab = null;

export function resumeFinds() {
  if (!S.resume) return { skills: [], interests: [] };
  const topics = topTags("topics"),
    topicCount = {};
  resumeVocab ??= {
    tech: [...new Set(DATA.orgs.flatMap((o) => o.tech))],
    topics: (() => {
      for (const o of DATA.orgs) for (const t of o.topics) topicCount[t] = (topicCount[t] || 0) + 1;
      return topics.filter((t) => topicCount[t] >= 3);
    })(),
  };
  const text = S.resume.text;
  const skills = findTerms(text, resumeVocab.tech, DATA.aliases);
  const interests = findTerms(text, resumeVocab.topics, DATA.aliases).filter((t) => !skills.includes(t));
  return {
    skills: skills.filter((t) => !(t in draft.skills) && !draft.avoid.includes(t)),
    interests: interests.filter((t) => !draft.interests.includes(t)),
  };
}

export function resumeHtml() {
  const r = S.resume,
    pick = (text, cls = "btn-sm") =>
      `<label class="btn ${cls}">${ic("upload")}${text}<input type="file" accept=".pdf,.docx,.txt,.md" id="resume-file" hidden></label>`;
  if (!r)
    return `<section class="card card-pad resume"><div class="row wrap"><div class="rs-lead"><h2>Start from your resume</h2><p class="muted">Upload it and OrgScout fills in your skills, education, experience and projects. It is read in your browser and not sent anywhere.</p></div>
    ${pick(ui.resumeBusy ? "Reading…" : "Upload resume", "btn-primary")}</div>
    ${ui.resumeError ? `<p class="rs-err" role="alert">${esc(ui.resumeError)}</p>` : `<p class="xs faint">PDF, Word (.docx) or text, up to 5 MB</p>`}</section>`;
  r.details ??= toDetails(structure(r.text));
  const d = r.details,
    f = resumeFinds(),
    any = f.skills.length + f.interests.length,
    gh = githubUser(d.links);
  const chips = (list, items, label) =>
    items.length
      ? `<div class="rs-found"><span class="small muted">${label}</span><div class="sugg">${items.map((t) => `<button data-act="p-add" data-list="${list}" data-k="${esc(t)}">+ ${esc(t)}</button>`).join("")}</div></div>`
      : "";
  const group = (key, label) =>
    d[key].length
      ? `<div class="rs-block"><h3>${label}</h3><ol class="tl">${d[key]
          .map(
            (
              e,
              i,
            ) => `<li><div class="tl-head"><b>${esc(e.title)}</b>${e.date ? `<span class="tl-date">${esc(e.date)}</span>` : ""}
      <button class="btn-icon tl-del" data-act="resume-item-del" data-k="${key}" data-i="${i}" aria-label="Remove ${esc(e.title)}">${ic("x")}</button></div>
    ${e.detail ? `<p class="muted">${esc(e.detail)}</p>` : ""}${e.points.length ? `<ul>${e.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}</li>`,
          )
          .join("")}</ol></div>`
      : "";
  const contact = [
    d.email && `<span>${esc(d.email)}</span>`,
    ...d.links.map(
      (l) =>
        `<a class="link" href="${safeUrl(l)}" target="_blank" rel="noopener">${esc(l.replace(/^https:\/\/(www\.)?/, ""))}</a>`,
    ),
  ].filter(Boolean);
  const empty = !d.education.length && !d.work.length && !d.projects.length;
  return `<section class="card card-pad resume"><div class="row wrap"><div class="rs-lead"><h2>${esc(d.name || "From your resume")}</h2><p class="rs-contact">${contact.join("") || `<span class="muted">${esc(r.file)}</span>`}</p></div>
      ${pick(ui.resumeBusy ? "Reading…" : "Replace")}<button class="btn-icon" data-act="resume-del" aria-label="Remove resume">${ic("trash")}</button></div>
    ${ui.resumeError ? `<p class="rs-err" role="alert">${esc(ui.resumeError)}</p>` : ""}
    ${
      any
        ? `<div class="rs-block"><div class="row wrap"><h3>Also mentioned</h3><span class="spacer"></span><button class="btn btn-sm" data-act="resume-add-all">Add all ${any}</button></div>
      ${chips("skills", f.skills, "Skills")}${chips("interests", f.interests, "Interests")}</div>`
        : ""
    }
    ${group("work", "Experience")}${group("projects", "Projects")}${group("education", "Education")}
    ${empty ? `<p class="muted">No education, experience or projects could be picked out. The layout may be unusual, and Claude can usually read those.</p>` : ""}
    <div class="row wrap rs-foot"><span class="xs faint">From ${esc(r.file)}${r.at ? `, ${fmt(fromIso(r.at))}` : ""}. Kept in this browser only.${d.other.length ? ` Not shown: ${esc(d.other.join(", "))}.` : ""}${gh && !ghUser() ? ` <a class="link" href="/github">Connect GitHub</a> to count ${esc(gh)}'s pull requests.` : ""}</span><span class="spacer"></span>
      <button class="btn btn-ghost btn-sm" data-act="resume-ai" ${ui.resumeAi ? "disabled" : ""}>${ui.resumeAi ? "Reading…" : "Something wrong? Read it with Claude"}</button></div></section>`;
}

export async function loadResume(file) {
  ui.resumeBusy = true;
  ui.resumeError = "";
  refresh();
  try {
    const text = await readResume(file),
      details = toDetails(structure(text)),
      first = !S.resume;
    S.resume = { file: file.name.slice(0, 120), at: iso(today()), text, details };
    save("resume");
    if (!draft) setDraft(structuredClone(S.profile || emptyProfile()));
    // Fill in what is empty. Skills already chosen are never changed.
    if (!draft.name.trim() && /^[\p{L}\p{M} .'-]{3,60}$/u.test(details.name)) draft.name = details.name;
    const f = resumeFinds(),
      fill = !Object.keys(draft.skills).length;
    if (fill) f.skills.forEach((t) => addToDraft("skills", t));
    S.profile = structuredClone(draft);
    save("profile");
    recompute();
    toast(
      fill && f.skills.length
        ? `Added ${f.skills.length} skills from your resume`
        : first
          ? "Resume read"
          : "Resume replaced",
    );
  } catch (err) {
    ui.resumeError = err.message || "Could not read that file.";
  }
  ui.resumeBusy = false;
  if (route() === "profile") refresh();
}

export function resumeWithClaude() {
  if (!aiKey()) {
    toast("Connect your Anthropic key on the Assistant page first");
    go("/assistant");
    return;
  }
  dialog(
    `<h2>Read it with Claude?</h2><p class="muted">Your resume's text, including contact details, is sent to Anthropic with your own key, and the request is charged to your account. The details shown here are replaced with what Claude finds.</p>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Send and read</button></div>`,
    async () => {
      const from = S.resume;
      ui.resumeAi = true;
      ui.resumeError = "";
      refresh();
      try {
        const details = toDetails(await readResumeWithClaude(from.text));
        if (S.resume === from) {
          S.resume = { ...from, details };
          save("resume");
          toast("Details updated");
        } // unless it was replaced meanwhile
      } catch (err) {
        ui.resumeError = err.message;
      }
      ui.resumeAi = false;
      if (route() === "profile") refresh();
    },
  );
}
