// Small shared UI helpers: escaping, icons, tags, the fit meter.

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? esc(u) : "");
export const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const PATHS = {
  home: "M2.5 7.5 8 3l5.5 4.5V13H2.5zM6.5 13V9.5h3V13",
  discover: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.6 10.6 14 14",
  tracker: "M2.5 3h3v10h-3zM6.5 3h3v6h-3zM10.5 3h3v8h-3z",
  calendar: "M2.5 4h11v9.5h-11zM2.5 7h11M5.5 2.5v3M10.5 2.5v3",
  people: "M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM1.5 13.5c.5-2.5 2.2-3.5 4.5-3.5s4 1 4.5 3.5M11 7.5a2 2 0 1 0 0-4M12 10.2c1.4.4 2.2 1.4 2.5 3.3",
  github: "M5 5.5v5M5 5.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM5 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM11 6.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM11 6.5c0 2.5-2 3.2-6 3.7",
  user: "M8 8a2.750 2.750 0 1 0 0-5.5A2.750 2.750 0 0 0 8 8zM2.5 14c.6-2.8 2.7-4 5.5-4s4.9 1.2 5.5 4",
  chat: "M2.5 3.5h11v7.5H7.5l-3 2.5V11h-2z",
  doc: "M4 2.5h5.5L12 5v8.5H4zM9.5 2.5V5H12M6 8h4M6 10.5h4",
  plan: "M4.5 2.5v11M4.5 6h4a2.5 2.5 0 0 1 2.5 2.5V10M4.5 12.5h3M11 10v.01M7.5 12.5v.01",
  more: "M3.5 8h.01M8 8h.01M12.500 8h.01",
  book: "M8 4.5A1.5 1.5 0 0 0 6.5 3H3v8.5h3.5A1.5 1.5 0 0 1 8 13M8 4.5A1.5 1.5 0 0 1 9.5 3H13v8.5H9.5A1.5 1.5 0 0 0 8 13M8 4.5V13",
  upload: "M8 10.5v-8M4.5 5.5 8 2l3.5 3.5M3 13.5h10",
  send: "M2.5 8h10M8.5 4l4 4-4 4",
  stop: "M4.5 4.5h7v7h-7z",
  plus: "M8 3v10M3 8h10",
  x: "M4 4l8 8M12 4l-8 8",
  check: "M3 8.5 6.5 12 13 4.5",
  ext: "M6.5 3H3v10h10V9.5M9.5 3H13v3.5M13 3 7.5 8.5",
  left: "M10 3 5 8l5 5",
  right: "M6 3l5 5-5 5",
  table: "M2.5 3h11v10h-11zM2.5 6.5h11M2.5 10h11M6.5 3v10",
  grid: "M2.5 2.5H7V7H2.5zM9 2.5h4.5V7H9zM2.5 9H7v4.5H2.5zM9 9h4.5v4.5H9z",
  list: "M5.5 4h8M5.5 8h8M5.5 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01",
  copy: "M5.5 5.5h8v8h-8zM3 10.5h-.5v-8h8V3",
  refresh: "M13 8a5 5 0 1 1-1.5-3.5M13 2.5V5h-2.5",
  download: "M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10",
  bookmark: "M4 2.5h8V14l-4-3-4 3z",
  info: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 7.5V11M8 5h.01",
  trash: "M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.5 9h6l.5-9",
  expand: "M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9",
};
export const ic = (name) => `<svg class="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

export const tag = (text, color = "gray") => `<span class="tag tag-${color}">${esc(text)}</span>`;

/** Fit bands, used wherever a score is shown: 70+ strong, 50-69 good, 35-49 partial, below 35 weak. */
export const fitBand = (n) => (n >= 70 ? "strong" : n >= 50 ? "good" : n >= 35 ? "partial" : "weak");
export function fit(score) {
  const n = Math.round(score);
  return `<span class="fit" title="Fit ${n} of 100: ${fitBand(n)}"><span class="n">${n}</span><span class="meter ${fitBand(n)}"><i style="width:${n}%"></i></span></span>`;
}

export function toast(msg) {
  const t = $("#toast");
  t.textContent = msg; t.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2000);
}

export function download(name, text, type) {
  const a = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click(); URL.revokeObjectURL(a.href);
}
