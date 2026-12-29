// Typing, choosing from lists, ticking boxes, picking files and sending the chat form.

import { profileFromJSON } from "../scoring.js";
import {
  importWorkspace,
  iso,
  S,
  save,
  setStage,
  today,
  toggleProposalCheck,
  toggleTask,
  updateContact,
  updateProposal,
} from "../state.js";
import { setAiModel } from "../assistant.js";
import { $, esc, toast } from "../ui.js";
import { DATA, draft, recompute, setDraft, ui } from "../data.js";
import { refresh } from "../router.js";
import { dialog } from "../dialogs.js";
import { pal, renderPalette } from "../palette.js";
import { renderDiscoverBody } from "../pages/discover.js";
import { sendChat } from "../pages/assistant.js";
import { commitDraft } from "../pages/profile.js";
import { loadResume } from "../pages/resume.js";

document.addEventListener("change", (e) => {
  const t = e.target,
    c = t.dataset.change;
  if (t.dataset.task) {
    toggleTask(t.dataset.task);
    refresh();
  } else if (t.dataset.pcheck) {
    toggleProposalCheck(t.dataset.pcheck, t.dataset.k);
    refresh();
  } else if (c === "proposal-status") {
    updateProposal(t.dataset.id, { status: t.value });
    refresh();
  } else if (t.id === "resume-file" && t.files[0]) {
    const file = t.files[0];
    t.value = "";
    loadResume(file);
  } else if (t.id === "restore-file" && t.files[0]) {
    const file = t.files[0];
    file
      .text()
      .then((txt) => {
        let parsed;
        try {
          parsed = JSON.parse(txt);
        } catch {
          throw new Error("This file is not an OrgScout backup.");
        }
        if (!parsed || parsed.app !== "orgscout") throw new Error("This file is not an OrgScout backup.");
        dialog(
          `<h2>Restore this backup?</h2><p class="muted">It replaces everything in this browser with the backup from ${esc(String(parsed.exportedAt || "").slice(0, 10) || "an unknown date")}. This cannot be undone, so back up first if you want to keep what is here now.</p>
        <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Replace and restore</button></div>`,
          () => {
            try {
              const n = importWorkspace(parsed);
              recompute();
              setDraft(null);
              toast(`Restored: ${n.tracked} organizations, ${n.tasks} tasks`);
              refresh();
            } catch (err) {
              toast(err.message);
            }
          },
        );
      })
      .catch((err) => toast(err.message || "Could not read that file"));
    t.value = "";
  } else if (c === "cat" || c === "sort") {
    ui[c] = t.value;
    ui.limit = 50;
    renderDiscoverBody();
  } else if (c === "minYears") {
    ui.minYears = Number(t.value);
    ui.limit = 50;
    renderDiscoverBody();
  } else if (c === "stage") {
    setStage(t.dataset.slug, t.value);
    refresh();
  } else if (c === "tplOrg") {
    ui.tplOrg = t.value;
    refresh();
  } else if (c === "ai-model") {
    setAiModel(t.value);
    toast("Model changed for the next question");
  } else if (c === "contact-status") {
    updateContact(t.dataset.id, { status: t.value, ...(t.value !== "todo" ? { last: iso(today()) } : {}) });
    refresh();
  } else if (t.dataset.contactNote) updateContact(t.dataset.contactNote, { note: t.value });
  else if (t.id === "p-file" && t.files[0]) {
    t.files[0]
      .text()
      .then((txt) => {
        setDraft(profileFromJSON(JSON.parse(txt), DATA.aliases));
        commitDraft();
        toast("Profile imported");
      })
      .catch(() => toast("That file is not a valid profile.json"));
  }
});

document.addEventListener("input", (e) => {
  if (e.target.id === "pal-q") {
    pal.index = 0;
    renderPalette();
    return;
  }
  if (e.target.id === "p-name") {
    draft.name = e.target.value;
    S.profile = structuredClone(draft);
    save("profile");
  }
  const slug = e.target.dataset.note;
  if (slug !== undefined) {
    if (e.target.value.trim()) S.notes[slug] = e.target.value;
    else delete S.notes[slug];
    save("notes");
  }
});

document.addEventListener("submit", (e) => {
  if (e.target.id !== "chat-form") return;
  e.preventDefault();
  const box = $("#chat-input"),
    text = box.value;
  box.value = "";
  sendChat(text);
});
