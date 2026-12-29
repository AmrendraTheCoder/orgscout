// Calendar: GSoC dates and plan steps, by month or as a list.

import { addDays, fromIso, iso, orgColor, today } from "../state.js";
import { esc, ic, tag } from "../ui.js";
import { bySlug, DATA, events, fmt, orgName, ui } from "../data.js";
import { orgTag, pageIcon, tabs } from "../parts.js";

export function viewCalendar() {
  ui.month ??= new Date(today().getFullYear(), today().getMonth(), 1);
  const ev = events();
  const head = `<div class="page-head">${pageIcon("calendar")}<h1>Calendar</h1><p>GSoC ${DATA.targetYear} dates and your plan steps in one place. Export it to keep them in your own calendar.</p></div>
    <div class="page-tools">${tabs("cal", [
      ["month", "Month", "calendar"],
      ["agenda", "Agenda", "list"],
    ])}
      ${
        ui.cal === "month"
          ? `<span style="width:var(--s-3)"></span><button class="btn-icon" data-act="month" data-v="-1" aria-label="Previous month">${ic("left")}</button>
        <span class="cal-title">${fmt(ui.month, { month: "long", year: "numeric" })}</span>
        <button class="btn-icon" data-act="month" data-v="1" aria-label="Next month">${ic("right")}</button><button class="btn btn-sm" data-act="month" data-v="0">Today</button>`
          : ""
      }
      <span class="spacer"></span><button class="btn btn-sm" data-act="ics">${ic("download")}Export .ics</button></div>`;
  if (ui.cal === "agenda") {
    const from = iso(addDays(today(), -7));
    let month = "";
    return (
      head +
      `<div class="agenda">${ev
        .filter((e) => e.date >= from)
        .map((e) => {
          const d = fromIso(e.date),
            m = fmt(d, { month: "long", year: "numeric" });
          const sep = m !== month ? `<div class="ag-month">${m}</div>` : "";
          month = m;
          return (
            sep +
            `<div class="ag-row ${e.date < iso(today()) ? "past" : ""}"><span class="when">${fmt(d, { weekday: "short", day: "numeric", month: "short" })}</span>
        <span class="row" style="min-width:0">${e.kind === "task" ? `<input type="checkbox" class="check" data-task="${esc(e.task.id)}" ${e.task.done ? "checked" : ""} aria-label="Done: ${esc(e.title)}">` : tag("GSoC", "red")}
          <span class="truncate" ${e.task?.done ? 'style="text-decoration:line-through;color:var(--text-3)"' : ""}>${esc(e.title)}</span></span>
        <span class="hide-sm">${e.task?.slug && bySlug.has(e.task.slug) ? orgTag(e.task.slug) : ""}</span></div>`
          );
        })
        .join("")}</div>`
    );
  }
  const by = new Map();
  for (const e of ev) (by.get(e.date) || by.set(e.date, []).get(e.date)).push(e);
  const first = new Date(ui.month),
    start = addDays(first, -((first.getDay() + 6) % 7));
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = addDays(start, i),
      key = iso(d),
      list = by.get(key) || [];
    if (i === 35 && d.getMonth() !== first.getMonth()) break;
    cells.push(`<div class="cal-day ${d.getMonth() !== first.getMonth() ? "out" : ""} ${key === iso(today()) ? "today" : ""}" data-act="day" data-date="${key}" tabindex="0" role="button" aria-label="Add a task on ${fmt(d, { day: "numeric", month: "long" })}">
      <span class="d">${d.getDate()}</span>${list
        .slice(0, 3)
        .map((e) =>
          e.kind === "ms"
            ? `<span class="cal-ev ms" title="${esc(e.title)}">${esc(e.title)}</span>`
            : `<button class="cal-ev ${e.task.done ? "done" : ""}" ${e.task.slug && !e.task.done ? `style="background:var(--tag-${orgColor(e.task.slug)}-bg);color:var(--tag-${orgColor(e.task.slug)})"` : ""} data-act="${e.task.slug && bySlug.has(e.task.slug) ? "open" : "task-toggle"}" data-id="${esc(e.task.id)}" data-slug="${esc(e.task.slug || "")}" data-tab="plan" title="${esc(e.title)}${e.task.slug ? " · " + esc(orgName(e.task.slug)) : ""}">${e.task.slug && bySlug.has(e.task.slug) ? `<b>${esc(orgName(e.task.slug))}</b> ` : ""}${esc(e.title)}</button>`,
        )
        .join("")}
      ${list.length > 3 ? `<span class="xs muted" style="padding-left:5px">+${list.length - 3} more</span>` : ""}</div>`);
  }
  return (
    head +
    `<div class="cal-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => `<div class="cal-dow">${d}</div>`).join("")}${cells.join("")}</div>`
  );
}
