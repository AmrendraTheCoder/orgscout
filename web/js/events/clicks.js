// Every button in the app. Pages do not attach their own listeners: they mark elements with
// data-act="name", and the switch below looks the name up. To add a button, add data-act to its
// HTML and a case here.

import { emptyProfile } from "../scoring.js";
import {
  addProposal,
  cycleIdeaCheck,
  decided,
  exportWorkspace,
  fromIso,
  iso,
  MAX_PROPOSALS,
  removeContact,
  removeContrib,
  removeFeedback,
  removeIdea,
  removeProposal,
  removeTask,
  S,
  save,
  setDecision,
  today,
  toggleTask,
  toIcs,
  track,
  untrack,
} from "../state.js";
import { checkGithub, disconnectGithub } from "../github.js";
import { disconnectAI } from "../assistant.js";
import {
  choose,
  deleteSynced,
  loadHistory,
  loadMethods,
  restoreVersion,
  signInWithEmail,
  signInWithGithub,
  signOut,
  summary,
  syncNow,
} from "../sync.js";
import { $, download, esc, toast } from "../ui.js";
import { DATA, draft, events, fmt, milestones, orgName, setDraft, ui } from "../data.js";
import { progress } from "../parts.js";
import { openMore } from "../shell.js";
import { go, refresh } from "../router.js";
import { contactDialog, dialog, taskDialog } from "../dialogs.js";
import { closePeek, openPeek, renderPeek } from "../peek.js";
import { openPalette, paletteGo } from "../palette.js";
import { ideaDialog } from "../pages/ideas.js";
import { renderDiscoverBody } from "../pages/discover.js";
import { contribDialog } from "../pages/contributions.js";
import { feedbackDialog, linkDialog, proposalDialog } from "../pages/proposals.js";
import { fillGh, ghDialog } from "../pages/github.js";
import { aiDialog, chat, sendChat } from "../pages/assistant.js";
import { addToDraft, commitDraft } from "../pages/profile.js";
import { resumeFinds, resumeWithClaude } from "../pages/resume.js";
import { signInFailed, syncChanged } from "../pages/account.js";

document.addEventListener("click", (e) => {
  if (e.target.matches?.("dialog.sheet")) {
    e.target.close();
    return;
  }
  const t = e.target.closest("[data-act]");
  if (!t) return;
  // A form control inside a clickable row or card acts on its own.
  if (e.target.closest("select, input, textarea") && !t.matches("select, input, textarea")) return;
  const { act, slug, v, k, list, id } = t.dataset;
  switch (act) {
    // --- The side panel, dialogs and quick jump
    case "open":
      if (slug) openPeek(slug, t.dataset.tab || "overview");
      break;
    case "close":
      ui.dockOff = true;
      closePeek();
      break;
    case "dlg-close":
      t.closest("dialog").close();
      break;
    case "unclamp":
      t.classList.remove("clamp");
      break;
    case "peek-tab":
      ui.peekTab = v;
      $("#peek").classList.remove("still");
      renderPeek();
      break;
    case "palette":
      openPalette();
      break;
    case "pal-go":
      paletteGo(Number(t.dataset.i));
      break;
    // --- Following organizations
    case "track":
      track(slug, milestones());
      toast(`Tracking ${orgName(slug)}. Plan added to your calendar.`);
      refresh();
      break;
    case "untrack": {
      const p = progress(slug),
        stop = () => {
          untrack(slug);
          toast("Stopped tracking");
          refresh();
        };
      if (!p.done) {
        stop();
        break;
      }
      dialog(
        `<h2>Stop tracking ${esc(orgName(slug))}?</h2><p class="muted">Its plan is removed, including the ${p.done} step${p.done === 1 ? "" : "s"} you ticked. Contacts, notes, proposals and tasks you added yourself are kept.</p>
        <div class="actions"><button class="btn" type="button" data-act="dlg-close">Keep tracking</button><button class="btn btn-primary" value="ok">Stop tracking</button></div>`,
        stop,
      );
      break;
    }
    // --- Tabs, filters and the phone's More sheet
    case "view":
      ui[t.dataset.key] = v;
      refresh();
      break;
    case "quick":
      ui.quick = ui.quick.includes(v) ? ui.quick.filter((x) => x !== v) : [...ui.quick, v];
      ui.limit = 50;
      t.setAttribute("aria-pressed", String(ui.quick.includes(v)));
      renderDiscoverBody();
      break;
    case "more-sheet":
      openMore();
      break;
    // --- Game plan: target, backup or skip
    case "decide": {
      if (S.decisions[slug] === v) {
        setDecision(slug, null);
        refresh();
        break;
      } // pressing the chosen one again clears it
      if (v === "target" && decided("target").filter((x) => x !== slug).length >= MAX_PROPOSALS) {
        toast(
          `GSoC takes ${MAX_PROPOSALS} proposals, so ${MAX_PROPOSALS} targets is the limit. Move one to backup first.`,
        );
        break;
      }
      if (v !== "skip" && !S.tracked[slug]) track(slug, milestones());
      setDecision(slug, v);
      toast(v === "skip" ? `Skipping ${orgName(slug)}` : `${orgName(slug)} is a ${v}`);
      refresh();
      break;
    }
    case "more":
      ui.limit += 50;
      renderDiscoverBody();
      break;
    case "clear":
      ui.q = "";
      ui.cat = "";
      ui.minYears = 0;
      ui.quick = [];
      $("#q").value = "";
      refresh();
      break;
    // --- Calendar and tasks
    case "month":
      ui.month =
        v === "0"
          ? new Date(today().getFullYear(), today().getMonth(), 1)
          : new Date(ui.month.getFullYear(), ui.month.getMonth() + Number(v), 1);
      refresh();
      break;
    case "day":
      taskDialog({ date: t.dataset.date });
      break;
    case "new-task":
      taskDialog({ slug: slug || "" });
      break;
    case "task-toggle":
      toggleTask(id);
      refresh();
      break;
    case "task-del":
      removeTask(id);
      refresh();
      break;
    case "ics":
      download(
        `gsoc-${DATA.targetYear}.ics`,
        toIcs(
          events()
            .filter((x) => !x.task?.done)
            .map((x) => ({
              date: x.date,
              title: x.kind === "ms" ? `GSoC: ${x.title}` : x.title + (x.task.slug ? ` (${orgName(x.task.slug)})` : ""),
            })),
        ),
        "text/calendar",
      );
      toast("Calendar file downloaded");
      break;
    // --- People and messages
    case "new-contact":
      if (slug && !S.tracked[slug]) {
        track(slug, milestones());
        refresh();
      }
      contactDialog({ slug: slug || "" });
      break;
    case "add-mentor":
      if (!S.tracked[slug]) track(slug, milestones());
      contactDialog({ slug, name: t.dataset.name });
      break;
    case "contact-del":
      removeContact(id);
      refresh();
      break;
    case "copy":
      navigator.clipboard?.writeText($(`#tpl-${t.dataset.i}`).textContent).then(
        () => toast("Copied"),
        () => toast("Could not copy"),
      );
      break;
    // --- Contributions and proposals
    case "new-contrib":
      contribDialog();
      break;
    case "contrib-del":
      removeContrib(id);
      refresh();
      break;
    case "new-proposal":
      proposalDialog();
      break;
    case "new-idea":
      ideaDialog({ slug });
      break;
    case "idea-edit": {
      const idea = S.ideas.find((x) => x.id === id);
      if (idea) ideaDialog({ slug: idea.slug, idea });
      break;
    }
    case "idea-del":
      dialog(
        `<h2>Delete this idea?</h2><p class="muted">Its checks and note are removed. A proposal you started from it is kept.</p>
      <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Delete</button></div>`,
        () => {
          removeIdea(id);
          toast("Idea deleted");
          refresh();
        },
      );
      break;
    case "idea-check":
      cycleIdeaCheck(id, k);
      refresh();
      $(`[data-act="idea-check"][data-id="${id}"][data-k="${k}"]`)?.focus({ preventScroll: true });
      break;
    case "idea-propose": {
      const idea = S.ideas.find((x) => x.id === id);
      if (!idea) break;
      if (S.proposals.length >= MAX_PROPOSALS) {
        toast(`GSoC takes ${MAX_PROPOSALS} proposals and you already have ${S.proposals.length}. Delete one first.`);
        break;
      }
      if (!S.tracked[idea.slug]) track(idea.slug, milestones());
      addProposal({ title: idea.title, slug: idea.slug, size: idea.size });
      toast("Proposal created");
      go("/proposals");
      break;
    }
    case "proposal-del":
      dialog(
        `<h2>Delete this proposal?</h2><p class="muted">Its checklist and feedback notes are removed. Your draft document is not touched.</p>
      <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Delete</button></div>`,
        () => {
          removeProposal(id);
          toast("Proposal deleted");
          refresh();
        },
      );
      break;
    case "proposal-link":
      linkDialog(id);
      break;
    case "new-feedback":
      feedbackDialog(id);
      break;
    case "feedback-del":
      removeFeedback(id, t.dataset.fid);
      refresh();
      break;
    // --- Backup file
    case "backup":
      download(
        `orgscout-backup-${iso(today())}.json`,
        JSON.stringify(exportWorkspace(), null, 2) + "\n",
        "application/json",
      );
      toast("Backup downloaded");
      break;
    // --- Assistant
    case "ai-connect":
      aiDialog();
      break;
    case "ai-disconnect":
      chat.stream?.abort();
      disconnectAI();
      Object.assign(chat, { items: [], messages: [], busy: false, stream: null });
      ui.aiError = "";
      toast("Assistant disconnected. Key removed.");
      refresh();
      break;
    case "ai-new":
      if (!chat.busy) {
        chat.items = [];
        chat.messages = [];
        refresh();
      }
      break;
    case "ai-ask":
      sendChat(t.dataset.q);
      break;
    case "ai-stop":
      chat.stream?.abort();
      break;
    // --- GitHub connection
    case "gh-connect":
      ghDialog();
      break;
    case "gh-check":
      ui.ghError = "";
      checkGithub().then(
        () => {
          toast("Connection checked");
          refresh();
        },
        (err) => {
          ui.ghError = err.message;
          refresh();
        },
      );
      break;
    case "gh-disconnect":
      disconnectGithub();
      ui.ghError = "";
      toast("GitHub disconnected. Token removed.");
      refresh();
      break;
    case "gh-refresh":
      $(`[data-gh="${CSS.escape(slug)}"] [data-gh-time]`).textContent = "Refreshing…";
      fillGh(slug, true);
      break;
    // --- Profile
    case "p-add":
      addToDraft(list, k);
      commitDraft();
      break;
    case "p-del":
      if (list === "skills") delete draft.skills[k];
      else draft[list] = draft[list].filter((z) => z !== k);
      commitDraft();
      break;
    case "p-level":
      draft.skills[k] = (draft.skills[k] % 3) + 1;
      commitDraft();
      break;
    // --- Resume
    case "resume-add-all": {
      const f = resumeFinds();
      f.skills.forEach((t) => addToDraft("skills", t));
      f.interests.forEach((t) => addToDraft("interests", t));
      commitDraft();
      toast("Added to your profile");
      break;
    }
    case "sign-in":
      t.disabled = true;
      signInWithGithub().catch(signInFailed);
      break;
    case "sign-in-email":
      dialog(
        `<h2>Sign in by email</h2><p class="muted">We send you a link. Open it in this browser.</p>
      <div class="field"><label for="e-mail">Email</label><input class="input" id="e-mail" name="email" type="email" required autofocus autocomplete="email"></div>
      <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Send link</button></div>`,
        (f) => signInWithEmail(f.email.trim()).then(() => toast("Check your email for the link"), signInFailed),
      );
      break;
    case "sign-in-retry":
      loadMethods(true);
      syncChanged();
      break;
    case "sync-now":
      syncNow();
      break;
    case "sync-choose":
      choose(v);
      break;
    case "history":
      loadHistory().then((list) => {
        if (!list) {
          toast("Daily copies are not switched on for this site yet.");
          return;
        }
        if (!list.length) {
          toast("No earlier copies yet. One is kept each day you make changes.");
          return;
        }
        dialog(
          `<h2>Earlier copies</h2><p class="muted">Restoring one replaces your current work on every device. Your work from before today's first change stays in this list.</p>
        <div class="stack">${list
          .map((h, i) => {
            const c = summary(h.data);
            return `<label class="row"><input type="radio" name="i" value="${i}" ${i ? "" : "checked"}><span><b>Before changes on ${fmt(fromIso(h.saved_on), { weekday: "short", day: "numeric", month: "short" })}</b><br><span class="muted small">${c.orgs} organizations, ${c.tasks} tasks, ${c.proposals} proposals</span></span></label>`;
          })
          .join("")}</div>
        <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Restore</button></div>`,
          (f) => {
            try {
              restoreVersion(list[Number(f.i)]);
              toast("Earlier copy restored");
            } catch (err) {
              toast(err.message);
            }
          },
        );
      }, signInFailed);
      break;
    case "reload":
      location.reload();
      break;
    case "sign-out":
      signOut().then(
        ({ unsent }) =>
          toast(
            unsent ? "Signed out. Some changes are only in this browser." : "Signed out. This browser keeps its copy.",
          ),
        signInFailed,
      );
      break;
    case "sync-delete":
      dialog(
        `<h2>Delete the synced copy?</h2><p class="muted">Your work is removed from your account and you are signed out. This cannot be undone. The copy in this browser stays.</p>
      <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Delete and sign out</button></div>`,
        () => {
          deleteSynced().then(() => toast("Synced copy deleted"), signInFailed);
        },
      );
      break;
    case "resume-ai":
      resumeWithClaude();
      break;
    case "resume-item-del":
      S.resume.details[k].splice(Number(t.dataset.i), 1);
      save("resume");
      refresh();
      break;
    case "resume-del":
      dialog(
        `<h2>Remove your resume?</h2><p class="muted">Its text and the details taken from it are deleted from this browser. Skills you added stay in your profile.</p>
      <div class="actions"><button class="btn" type="button" data-act="dlg-close">Cancel</button><button class="btn btn-primary" value="ok">Remove</button></div>`,
        () => {
          S.resume = null;
          save("resume");
          toast("Resume removed");
          refresh();
        },
      );
      break;
    case "p-size":
      draft.project_size = v || null;
      commitDraft();
      break;
    case "p-reset":
      setDraft(emptyProfile());
      commitDraft();
      break;
    case "p-save":
      go("/home");
      break;
    case "p-export":
      download(
        "profile.json",
        JSON.stringify(
          {
            name: draft.name,
            skills: draft.skills,
            interests: draft.interests,
            avoid: draft.avoid,
            project_size: draft.project_size,
          },
          null,
          2,
        ) + "\n",
        "application/json",
      );
      break;
  }
});
