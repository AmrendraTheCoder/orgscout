// Dragging a card to another column on the tracker board.

import { setStage } from "../state.js";
import { $$ } from "../ui.js";
import { refresh } from "../router.js";

// Board drag and drop
let dragSlug = null;

document.addEventListener("dragstart", (e) => {
  const c = e.target.closest?.(".kcard");
  if (c) {
    dragSlug = c.dataset.slug;
    c.classList.add("drag");
    e.dataTransfer.effectAllowed = "move";
  }
});

document.addEventListener("dragend", () => {
  dragSlug = null;
  $$(".kcard.drag").forEach((c) => c.classList.remove("drag"));
  $$(".col.over").forEach((c) => c.classList.remove("over"));
});

document.addEventListener("dragover", (e) => {
  const col = e.target.closest?.(".col");
  if (col && dragSlug) {
    e.preventDefault();
    $$(".col.over").forEach((c) => c !== col && c.classList.remove("over"));
    col.classList.add("over");
  }
});

document.addEventListener("drop", (e) => {
  const col = e.target.closest?.(".col");
  if (col && dragSlug) {
    e.preventDefault();
    setStage(dragSlug, col.dataset.stage);
    dragSlug = null;
    refresh();
  }
});
