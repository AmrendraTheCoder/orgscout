// Keyboard shortcuts, and making rows and cards work with Enter and Space.

import { $ } from "../ui.js";
import { ui } from "../data.js";
import { closePeek } from "../peek.js";
import { openPalette, pal, paletteGo, renderPalette } from "../palette.js";
import { addToDraft, commitDraft } from "../pages/profile.js";

document.addEventListener("keydown", (e) => {
  const el = e.target;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    openPalette();
    return;
  }
  if ($("#pal").open) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = pal.items.length;
      if (n) {
        pal.index = (pal.index + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
        renderPalette();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      paletteGo(pal.index);
    }
    return;
  }
  if (e.key === "Escape" && ui.peek && !$("#dlg").open) {
    ui.dockOff = true;
    closePeek();
  }
  if (e.key === "Enter" && el.dataset.add) {
    e.preventDefault();
    const list = el.dataset.add;
    if (addToDraft(list, el.value)) {
      commitDraft();
      $(`[data-add="${list}"]`)?.focus();
    }
  }
  if (e.key === "Enter" && !e.shiftKey && el.id === "chat-input") {
    e.preventDefault();
    $("#chat-form").requestSubmit();
  }
  // Rows, cards and calendar days are not buttons, so give them the keyboard behaviour of one.
  if ((e.key === "Enter" || e.key === " ") && el.matches("[data-act][tabindex]:not(button):not(a)")) {
    e.preventDefault();
    el.click();
  }
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && $("#q")) {
    e.preventDefault();
    $("#q").focus();
  }
});
