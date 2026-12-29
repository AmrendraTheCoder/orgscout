// The pop-up dialog, and the two forms opened from several pages.

import { addContact, addTask } from "./state.js";
import { $, esc, toast } from "./ui.js";
import { orgName, trackedSlugs } from "./data.js";
import { refresh } from "./router.js";

export function dialog(html, onSubmit) {
  const d = $("#dlg");
  d.innerHTML = `<form method="dialog">${html}</form>`;
  $("form", d).addEventListener("submit", (e) => {
    if (e.submitter?.value === "cancel") return;
    onSubmit(Object.fromEntries(new FormData(e.target)));
  });
  d.showModal();
}

export const orgOptions = (cur, none) =>
  `${none ? `<option value="">${none}</option>` : ""}${trackedSlugs()
    .map((s) => `<option value="${esc(s)}" ${s === cur ? "selected" : ""}>${esc(orgName(s))}</option>`)
    .join("")}`;

export function taskDialog({ date = "", slug = "" } = {}) {
  dialog(
    `<h2>New task</h2>
    <div class="field"><label for="f-title">What needs doing?</label><input class="input" id="f-title" name="title" required autofocus placeholder="Review the proposal template"></div>
    <div class="field"><label for="f-due">Due date</label><input class="input" id="f-due" type="date" name="due" value="${esc(date)}"></div>
    <div class="field"><label for="f-org">Organization</label><select class="select" id="f-org" name="slug">${orgOptions(slug, "None")}</select></div>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Add task</button></div>`,
    (f) => {
      addTask({ title: f.title.trim(), due: f.due || null, slug: f.slug || null });
      toast("Task added");
      refresh();
    },
  );
}

export function contactDialog({ slug = "", name = "" } = {}) {
  if (!trackedSlugs().length) {
    toast("Track an organization first");
    return;
  }
  dialog(
    `<h2>Add person</h2>
    <div class="field"><label for="c-name">Name</label><input class="input" id="c-name" name="name" required value="${esc(name)}" ${name ? "" : "autofocus"}></div>
    <div class="field"><label for="c-org">Organization</label><select class="select" id="c-org" name="slug" required>${orgOptions(slug || trackedSlugs()[0])}</select></div>
    <div class="field"><label for="c-role">Role</label><input class="input" id="c-role" name="role" placeholder="Mentor, maintainer, org admin" value="${name ? "Mentor" : ""}"></div>
    <div class="field"><label for="c-where">Where you talk</label><input class="input" id="c-where" name="where" placeholder="Zulip, Slack, mailing list, GitHub"></div>
    <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Add person</button></div>`,
    (f) => {
      addContact({ name: f.name.trim(), slug: f.slug, role: f.role.trim(), where: f.where.trim() });
      toast("Person added");
      refresh();
    },
  );
}
