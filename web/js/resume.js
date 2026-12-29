// Resume upload: read a file in the browser, find skills in it, and turn it
// into LaTeX. Nothing here sends the file anywhere.
//
//   file -> readResume -> plain text -> findTerms          (skills to suggest)
//                                    -> structure -> toLatex (local)
//   Claude can produce the same structure instead (convertResume in
//   assistant.js), so there is one LaTeX template and one place that escapes.

const PDFJS = "6.5.438";
const MAX_FILE = 5 * 1024 * 1024, MAX_XML = 10 * 1024 * 1024, MAX_PAGES = 10;
export const MAX_TEXT = 40000;

// ---------------------------------------------------------------- reading files

/** The resume's text, one line per visual line. Bullets start with "• " and a wide gap becomes a tab. */
export async function readResume(file) {
  if (file.size > MAX_FILE) throw new Error("That file is over 5 MB. Export a smaller copy and try again.");
  const ext = (/\.([a-z0-9]+)$/i.exec(file.name)?.[1] || "").toLowerCase();
  let text;
  if (ext === "pdf") text = await readPdf(await file.arrayBuffer());
  else if (ext === "docx") text = await readDocx(await file.arrayBuffer());
  else if (["txt", "md", "tex"].includes(ext)) text = await file.text();
  else throw new Error("Use a PDF, Word (.docx), LaTeX (.tex) or text file.");
  text = ext === "tex" ? text.slice(0, MAX_TEXT) : tidy(text);
  if (text.replace(/\s/g, "").length < 40) {
    throw new Error(ext === "pdf" ? "No text found in that PDF. It is probably a scan or an image, so export it again from the original document." : "That file has almost no text in it.");
  }
  return { text, isTex: ext === "tex" };
}

const BULLET = /^\s*(?:[•◦▪▫■□●○‣⁃∙·➢➤►✓✔\uf0b7\uf0a7\u25aa]|[-*–—](?=\s))\s*/;
const tidy = (s) => s.normalize("NFKC").replace(/\r\n?/g, "\n").replace(/[\u200b-\u200f\u00ad\ufeff]/g, "").split("\n")
  .map((l) => l.replace(BULLET, "• ").replace(/ *\t[ \t]*/g, "\t").replace(/ {2,}/g, " ").trim())
  .join("\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_TEXT);

let pdfjs;
async function readPdf(buf) {
  pdfjs ??= import(`../vendor/pdf.js?v=${PDFJS}`).then((m) => {
    m.GlobalWorkerOptions.workerSrc = new URL(`../vendor/pdf.worker.js?v=${PDFJS}`, import.meta.url).href;
    return m;
  });
  let lib;
  try { lib = await pdfjs; } catch { pdfjs = null; throw new Error("Could not load the PDF reader. Check your connection and try again."); }
  const task = lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false });
  try {
    const doc = await task.promise;
    const out = [], links = new Set();
    for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
      const page = await doc.getPage(n);
      out.push(...pdfLines((await page.getTextContent()).items));
      for (const a of await page.getAnnotations()) if (/^https?:\/\//i.test(a.url || "")) links.add(a.url);
    }
    return withLinks(out.join("\n"), links);
  } catch (err) {
    if (err?.name === "PasswordException") throw new Error("That PDF has a password. Save a copy without one and try again.");
    if (err?.name === "InvalidPDFException") throw new Error("That file is not a readable PDF.");
    throw err;
  } finally { task.destroy(); }
}
/** Group text runs into lines, in the order the PDF draws them, which keeps columns apart. */
function pdfLines(items) {
  const lines = [];
  let cur = null;
  for (const it of items) {
    if (!it.str) continue;
    const x = it.transform[4], y = it.transform[5], h = it.height || Math.abs(it.transform[3]) || 10;
    if (!it.str.trim()) { if (cur) cur.space = true; continue; }
    if (cur && Math.abs(y - cur.y) < h * 0.5 && x >= cur.end - h) {
      const gap = x - cur.end;
      cur.text += (gap > h * 1.8 ? "\t" : gap > h * 0.15 || cur.space ? " " : "") + it.str;
      if (cur.textX === null) cur.textX = x;
    } else {
      cur = { x, y, h, text: it.str, textX: null };
      lines.push(cur);
    }
    cur.end = x + it.width; cur.space = false;
  }
  // A line indented to a bullet's text, just below it, is the bullet wrapping.
  const out = [];
  let bullet = null, lastY = 0;
  for (const l of lines) {
    if (BULLET.test(l.text)) { bullet = l; out.push(l.text); }
    else if (bullet && l.x > bullet.x + 2 && l.x <= (bullet.textX ?? bullet.x + 3 * l.h) + l.h && lastY - l.y > 0 && lastY - l.y < l.h * 2.2) out[out.length - 1] = joinWrap(out.at(-1), l.text);
    else { bullet = null; out.push(l.text); }
    lastY = l.y;
  }
  return out;
}
const joinWrap = (a, b) => (/[a-z]-$/.test(a) && /^[a-z]/.test(b) ? a.slice(0, -1) + b : `${a} ${b}`);
/** Links are often hidden behind a word such as "GitHub". Put the ones the text does not show under the name. */
function withLinks(text, links) {
  const bare = (u) => u.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "").toLowerCase();
  const seen = text.toLowerCase();
  const extra = [...links].filter((u) => /(github|gitlab|linkedin)\.com\/(in\/)?[^/]+\/?$/i.test(u) && !seen.includes(bare(u))).slice(0, 4);
  if (!extra.length) return text;
  const at = text.indexOf("\n");
  return at < 0 ? text : text.slice(0, at) + "\n" + extra.join(" | ") + text.slice(at);
}

/** A .docx is a zip. Find one file through the central directory and inflate it. */
async function unzip(buf, name) {
  const v = new DataView(buf), bytes = new Uint8Array(buf);
  let end = buf.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("bad zip");
  let p = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nameLen = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    if (new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen)) === name) {
      const start = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), data = bytes.subarray(start, start + size);
      if (method === 0) return new TextDecoder().decode(data);
      const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const parts = []; let total = 0;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        if ((total += value.length) > MAX_XML) { reader.cancel(); throw new Error("too big"); }
        parts.push(value);
      }
      return new Blob(parts).text();
    }
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return null;
}
async function readDocx(buf) {
  let xml, rels;
  try { xml = await unzip(buf, "word/document.xml"); rels = await unzip(buf, "word/_rels/document.xml.rels"); } catch { xml = null; }
  if (!xml) throw new Error("That file is not a readable Word document. Old .doc files need saving as .docx or PDF first.");
  const parse = (s) => new DOMParser().parseFromString(s, "application/xml");
  const out = [...parse(xml).getElementsByTagName("w:p")].map((p) => {
    let line = p.getElementsByTagName("w:numPr").length ? "• " : "";
    for (const n of p.getElementsByTagName("*")) {
      if (n.closest && n.parentElement.closest("p") !== p && n.nodeName === "w:t") continue;   // text box paragraphs come round on their own
      if (n.nodeName === "w:t") line += n.textContent;
      else if (n.nodeName === "w:tab" && n.parentNode.nodeName === "w:r") line += "\t";
      else if (n.nodeName === "w:br" || n.nodeName === "w:cr") line += "\n";
    }
    return line;
  });
  const links = new Set(rels ? [...parse(rels).getElementsByTagName("Relationship")].map((r) => r.getAttribute("Target") || "").filter((u) => /^https?:\/\//i.test(u)) : []);
  return withLinks(out.join("\n").trimStart(), links);
}

/** Rough plain text of a LaTeX file, for finding skills. */
export const texToText = (s) => s.replace(/(^|[^\\])%.*$/gm, "$1").replace(/^[\s\S]*?\\begin\{document\}/, "").replace(/\\\\/g, "\n")
  .replace(/\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?/g, "\n").replace(/\\item\b/g, "\n• ").replace(/\\([#&%$_{}])/g, "$1")
  .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, " ").replace(/[{}~]/g, " ");

// ---------------------------------------------------------------- skills

// Names that are also everyday words or letters. They count only when they stand alone in a list, as in "C, Go, R".
const EVERYDAY = new Set(["go", "make", "assembly", "swift", "ring", "crystal", "dart", "rust", "ruby", "julia", "scheme", "processing", "less", "spring", "express", "flask", "bash", "shell", "elm", "nim", "git", "gradle", "ant", "chapel", "racket", "beam", "spark", "pandas"]);
// Too broad to say anything about a person.
const VAGUE = new Set(["other", "web", "data", "library", "libraries", "science", "programming", "cloud", "mobile", "desktop", "video", "audio", "games", "education", "os", "api", "apis", "tools", "software", "development", "open source", "community", "language", "languages", "research", "design", "testing", "documentation", "platform", "infrastructure", "github", "social", "health", "media", "applications", "framework", "end user applications", "web development", "backend", "frontend", "server", "database", "databases", "ui", "kernel", "drivers", "network", "performance"]);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Terms from `vocab` that appear in the text, in order of appearance.
 * `aliases` maps spellings to canonical names ("golang" -> "go"). Runs on the
 * terms organizations use, so every suggestion can change the ranking.
 */
export function findTerms(text, vocab, aliases) {
  const known = new Set(vocab), hay = text.toLowerCase(), found = new Map();
  const spellings = [...known].map((t) => [t, t]).concat(Object.entries(aliases).filter(([, t]) => known.has(t)));
  for (const [spelling, term] of spellings) {
    if (VAGUE.has(term) || VAGUE.has(spelling)) continue;
    const strict = spelling.length <= 2 || EVERYDAY.has(spelling);
    const re = strict ? new RegExp(`(?:^|[,;:|/•(\\t\\n])[ ]*${reEsc(spelling)}[ ]*(?=$|[,;|/)\\t\\n.])`)
      : new RegExp(`(?<![a-z0-9+#.])${reEsc(spelling)}(?![a-z0-9+#])`);
    let at = hay.search(re);
    // "a parser in Rust": capitalised after a word that introduces a tool.
    if (at < 0 && EVERYDAY.has(spelling)) at = text.search(new RegExp(`\\b(?:in|with|using|and)\\s+${reEsc(spelling[0].toUpperCase() + spelling.slice(1))}(?![A-Za-z])`));
    if (at >= 0 && !(found.get(term) <= at)) found.set(term, at);
  }
  return [...found].sort((a, b) => a[1] - b[1]).map(([t]) => t);
}

// ---------------------------------------------------------------- structure

const HEADINGS = /^(?:(?:work|professional|relevant|research|teaching|volunteer(?:ing)?|leadership|industry)?\s*experiences?|education|academics?|academic background|(?:technical|key|core|soft)?\s*skills(?: (?:and|&) .{3,30})?|(?:personal|academic|selected|key|side)?\s*projects?|open[- ]source(?: contributions?)?|contributions?|publications?|certifications?(?: (?:and|&) .{3,30})?|courses?|(?:relevant )?coursework|achievements?|awards?(?: (?:and|&) .{3,30})?|honou?rs(?: (?:and|&) .{3,30})?|summary|professional summary|profile|objective|about(?: me)?|languages|interests|hobbies|extra[- ]?curriculars?(?: activities)?|activities|positions? of responsibility|leadership|volunteering|internships?|employment(?: history)?|work history|references|technologies)$/i;
const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const WHEN = `(?:${MONTH}[ ,']*)?(?:\\d{1,2}[/.-])?(?:19|20)\\d{2}`;
const DATE = new RegExp(`[(\\t ,|]*((?:${WHEN}|${MONTH})\\s*(?:-|–|—|to)\\s*(?:${WHEN}|present|current|now|ongoing|today)|${MONTH}[ ,']*(?:19|20)\\d{2}|(?:19|20)\\d{2}|(?:expected|since)\\s+${WHEN})\\)?\\s*$`, "i");
const isHeading = (l) => {
  const t = l.replace(/[:\s]+$/, "").trim();
  if (HEADINGS.test(t)) return true;
  return t.length >= 5 && t.length <= 40 && /^[A-Z][A-Z &/-]+$/.test(t) && t.split(/\s+/).length <= 4;
};

/** Best guess at a resume's parts: { name, contact: [], sections: [{ title, entries: [{ title, detail, date, bullets: [] }] }] }. Loses no text. */
export function structure(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const first = lines.findIndex((l, i) => i > 0 && isHeading(l));
  const top = first < 0 ? lines.slice(0, 1) : lines.slice(0, first);
  const out = { name: (top[0] || "").replace(/\t/g, " "), contact: [], sections: [] };
  const intro = [];
  for (const l of top.slice(1)) {
    if (/@|https?:|\.(?:com|io|dev|in|org|net|me)\b|\+?\d[\d ()-]{7,}|[|\t•]/.test(l) || l.length < 45) out.contact.push(...l.split(/\s*[|•\t]\s*/).filter(Boolean));
    else intro.push(l);
  }
  // "GitHub" on its own was the label of a link that is now listed in full.
  out.contact = out.contact.filter((c) => !(/^(github|gitlab|linkedin)$/i.test(c) && out.contact.some((o) => o.toLowerCase().includes(`${c.toLowerCase()}.com/`))));
  if (intro.length) out.sections.push({ title: "Summary", entries: [{ title: "", detail: intro.join(" "), date: "", bullets: [] }] });
  let sec = null, entry = null;
  for (const l of first < 0 ? lines.slice(1) : lines.slice(first)) {
    if (isHeading(l) && !(l === top[0])) {
      const t = l.replace(/[:\s]+$/, "").trim();
      sec = { title: /[a-z]/.test(t) ? t : t.toLowerCase().replace(/(^|[ /-])([a-z])/g, (m) => m.toUpperCase()).replace(/ (And|Of) /g, (m) => m.toLowerCase()), entries: [] };
      out.sections.push(sec); entry = null; continue;
    }
    if (!sec) { sec = { title: "Details", entries: [] }; out.sections.push(sec); }
    if (l.startsWith("• ")) {
      if (!entry) { entry = { title: "", detail: "", date: "", bullets: [] }; sec.entries.push(entry); }
      entry.bullets.push(l.slice(2).replace(/\t/g, " ")); continue;
    }
    const prose = /skill|technolog|summary|profile|objective|about|language|interest|coursework|hobb/i.test(sec.title);
    const m = prose ? null : DATE.exec(l), title = m ? l.slice(0, m.index) : l, clean = (s) => s.replace(/\t/g, prose ? " " : ", ").trim();
    if (prose) sec.entries.push(entry = /^[^:]{2,40}:\s*\S/.test(l) || !entry || !entry.detail ? { title: "", detail: clean(l), date: "", bullets: [] } : (sec.entries.pop(), { ...entry, detail: `${entry.detail} ${clean(l)}` }));
    else if (entry && !entry.bullets.length && !entry.detail && entry.title && !(m && entry.date && title.trim())) {
      entry.detail = clean(title); if (m) entry.date ||= m[1];
    } else if (entry && m && !title.trim() && !entry.date) entry.date = m[1];
    else sec.entries.push(entry = { title: clean(title), detail: "", date: m ? m[1] : "", bullets: [] });
  }
  return out;
}

// ---------------------------------------------------------------- LaTeX

const TEX = { "\\": "\\textbackslash{}", "{": "\\{", "}": "\\}", $: "\\$", "&": "\\&", "#": "\\#", _: "\\_", "%": "\\%", "~": "\\textasciitilde{}", "^": "\\textasciicircum{}",
  "<": "\\textless{}", ">": "\\textgreater{}", "|": "\\textbar{}", "–": "--", "—": "---", "‘": "`", "’": "'", "“": "``", "”": "''", '"': "\\textquotedbl{}", "…": "\\ldots{}", "•": "\\textbullet{}", "\u00a0": "~",
  "→": "$\\rightarrow$", "←": "$\\leftarrow$", "×": "$\\times$", "≥": "$\\geq$", "≤": "$\\leq$", "≈": "$\\approx$", "°": "\\textdegree{}", "−": "$-$", "₹": "Rs.\\ ", "€": "\\texteuro{}" };
/** Text made safe to put in a LaTeX document: nothing in it can act as a command. */
export const texEsc = (s) => String(s ?? "").replace(/[\p{Extended_Pictographic}\p{Co}\p{Cc}\ufe0f\u200d]/gu, (c) => (/[©®™\t\n]/.test(c) ? (/\s/.test(c) ? " " : c) : ""))
  .replace(/[\\{}$&#_%~^<>|–—‘’“”"…•\u00a0→←×≥≤≈°−₹€]/g, (c) => TEX[c]).trim();
/** Letters the default LaTeX fonts cannot print, for a warning. */
export const oddLetters = (tex) => [...new Set(tex.match(/[^\x00-\u017f\u2010-\u2026\u20ac\u2122]/gu) || [])].slice(0, 12);

const linkTo = (s) => {
  const t = s.trim();
  if (/^[^\s@/]+@[^\s@/]+\.[a-z]{2,}$/i.test(t)) return `mailto:${t}`;
  if (/^https?:\/\/\S+$/i.test(t)) return t;
  return /^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/\S*)?$/i.test(t) && /\/|\.(?:com|io|dev|org|net|me|in)$/i.test(t) ? `https://${t}` : "";
};
const contactTex = (s) => {
  const url = linkTo(s), shown = texEsc(s.trim().replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""));
  return url ? `\\href{${encodeURI(url).replace(/%25([0-9a-f]{2})/gi, "%$1").replace(/[\\{}]/g, "").replace(/[%#&]/g, "\\$&")}}{${shown}}` : shown;
};

/** One resume template for both the local reading and Claude's. Works with pdfLaTeX, XeLaTeX and LuaLaTeX. */
export function toLatex(r) {
  const label = (d) => { const m = /^([^:]{2,40}):\s*(\S[\s\S]*)$/.exec(d); return m && !/^https?$/i.test(m[1]) ? `\\textbf{${texEsc(m[1])}:} ${texEsc(m[2])}` : texEsc(d); };
  const list = (b) => (b.length ? `\\begin{itemize}\n${b.map((x) => `  \\item {${texEsc(x)}}`).join("\n")}\n\\end{itemize}\n` : "");
  const entry = (e) => {
    const bullets = (e.bullets || []).filter((b) => b.trim());
    if (!e.title) return `${e.detail ? `${label(e.detail)}${e.date ? ` \\hfill ${texEsc(e.date)}` : ""}\\par\n` : ""}${list(bullets)}`;
    return `\\entry{${texEsc(e.title)}}{${texEsc(e.date)}}{${texEsc(e.detail)}}\n${list(bullets)}`;
  };
  return `% Resume made with OrgScout. Edit freely: this is a complete LaTeX document.
\\documentclass[11pt,a4paper]{article}
\\usepackage{iftex}
\\ifPDFTeX
  \\usepackage[utf8]{inputenc}
  \\usepackage[T1]{fontenc}
  \\usepackage{lmodern}
\\else
  \\usepackage{fontspec}
\\fi
\\usepackage{textcomp}
\\usepackage[margin=0.75in]{geometry}
\\usepackage{enumitem}
\\usepackage{titlesec}
\\usepackage[hidelinks]{hyperref}
\\pagestyle{empty}
\\setlength{\\parindent}{0pt}
\\setlength{\\parskip}{2pt}
\\setlist[itemize]{leftmargin=1.2em,itemsep=1pt,topsep=2pt,parsep=0pt}
\\titleformat{\\section}{\\large\\bfseries}{}{0pt}{}[\\titlerule]
\\titlespacing*{\\section}{0pt}{10pt}{5pt}
% \\entry{title}{date}{detail line}
\\newcommand{\\entry}[3]{\\par\\addvspace{4pt}\\textbf{#1}\\hfill #2\\par
  \\if\\relax\\detokenize{#3}\\relax\\else\\textit{#3}\\par\\fi}

\\begin{document}
\\begin{center}
  {\\LARGE\\bfseries ${texEsc(r.name) || "Your name"}}${(r.contact || []).length ? `\\\\[4pt]\n  ${r.contact.map(contactTex).filter(Boolean).join(" \\quad ")}` : ""}
\\end{center}

${(r.sections || []).filter((s) => (s.entries || []).length).map((s) => `\\section*{${texEsc(s.title)}}\n${s.entries.map(entry).join("")}`).join("\n")}
\\end{document}
`;
}
