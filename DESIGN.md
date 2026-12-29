# OrgScout design system

The web app is a quiet workspace in the spirit of Notion: content first, hairline
borders, one accent colour, no decoration that does not carry information. All
styling comes from four files, loaded in this order.

| File | Holds |
|---|---|
| `web/css/tokens.css` | Every colour, size, space and radius, with the light theme's colours. |
| `web/css/dark.css` | The dark theme: the same colour names with dark values. |
| `web/css/components.css` | Base elements and reusable components. Uses tokens only. |
| `web/css/app.css` | Page layout and page-specific pieces, built from the two above. |

## Principles

1. **Content is the interface.** Tables, lists and plain text before cards and charts.
   A number with a thin meter beats a gauge.
2. **Colour means something.** Neutral surfaces, blue for actions. Tints identify
   things: a section, a stage, an organization, a score band. The table under
   Colour fixes what each tint means so it never has two jobs in one view.
3. **One typeface.** Inter at six sizes. Hierarchy comes from size and weight.
4. **Borders, not shadows.** Shadows are only for things that float: the side panel,
   dialogs and the toast.
5. **Same data, several views.** Table and gallery, board and table, month and agenda.
   The view tabs sit in the same place on every page.

## Type

Inter, with the system font as fallback. It stays legible at 12–14px, where most of
this interface lives, and its tabular figures keep scores and dates aligned.

| Token | Size | Use |
|---|---|---|
| `--t-xs` | 12px | Table headers, meta, tags |
| `--t-sm` | 13px | Secondary text, small buttons |
| `--t-md` | 14px | Body and controls (the default) |
| `--t-lg` | 16px | Lead text, empty-state titles |
| `--t-xl` | 20px | Section headings (`h2`), weight 600 |
| `--t-2xl` | 30px | Page titles (`h1`), weight 700, tracking −0.02em |

Weights: 400 body, 500 for emphasis and controls, 600 headings, 700 page titles.
Use `.num` (tabular figures) for any number that sits in a column.

## Colour

Warm neutrals with a single blue accent. Light is in `tokens.css` and dark in
`dark.css`. People choose Light, Dark or System (the default); `web/js/theme.js` runs in
the head of every page and switches `dark.css` on or off, so nothing flashes on load.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ink` / `--on-ink` | `#1f1e1c` / white | `#f1f0ec` / `#171716` | The main button. One per view |
| `--bg` | `#fbfbfa` | `#171716` | The page: one raised sheet on the darker frame |
| `--surface` | `#ffffff` | `#1f1f1e` | Anything raised off the page: cards, buttons, inputs, panels, dialogs |
| `--bg-subtle` | `#f0f0ed` | `#0d0d0d` | The frame behind the page, the sidebar, and anything set into the page |
| `--bg-hover` / `--bg-active` | 6% / 10% ink | 5.5% / 9% white | Hover and selected rows |
| `--text` | `#2b2a27` | `#e8e7e3` | Primary text |
| `--text-2` | `#6f6e69` | `#a3a29d` | Secondary text |
| `--text-3` | `#82817b` | `#7f7e79` | Placeholders, counts |
| `--border` / `--border-strong` | 11% / 20% ink | 9% / 18% white | Dividers / control outlines |
| `--accent` | `#2f6feb` | `#5b93f5` | Primary button, focus ring, checked box |
| `--danger` | `#d1453b` | `#ee6a5f` | Overdue dates, today marker |

Tags come in nine tints (`gray, brown, orange, yellow, green, blue, purple, pink,
red`), each a background and text pair. Colour is how the app tells things apart,
so each tint has one job per context:

| What | Colours |
|---|---|
| Sections (sidebar icon and page icon) | Home gray, Game plan orange, Discover blue, Tracker purple, Calendar red, Outreach green, GitHub brown, Assistant pink, Profile yellow |
| Tracker stages, in order | gray, blue, purple, orange, yellow, green. Board columns are tinted to match. |
| Tracked organizations | Each gets its own colour from blue, green, orange, purple, pink, yellow, brown, in the order tracked. It marks that org's sidebar dot, task tags, calendar entries and board card. |
| Fit score meter | green 70+ (strong), blue 50–69 (good), orange 35–49 (partial), gray below 35 (weak) |
| Match tags | blue: a skill of yours the org uses. purple: an interest it matches. red: tech you avoid. |
| GSoC deadlines | red, always. Organizations never use red. |
| Contact status | gray (to contact), blue (contacted), green (replied), orange (follow up) |

## Space and shape

Spacing is a 4px scale: `--s-1` 4, `--s-2` 8, `--s-3` 12, `--s-4` 16, `--s-5` 24,
`--s-6` 32, `--s-7` 48, `--s-8` 72. Radius: `--r-sm` 4 (tags, checkboxes),
`--r-md` 6 (buttons, inputs, rows), `--r-lg` 10 (cards, dialogs). The sidebar is
244px. App pages fill the rest of the window; long text is capped at about 64
characters a line.

## Motion

Motion explains a change. It never decorates. Three durations and one easing curve,
all in `tokens.css`:

| Token | Value | Use |
|---|---|---|
| `--dur-fast` | 120ms | Hover and press feedback |
| `--dur` | 200ms | Something appearing: a dialog, a tick, a tab underline |
| `--dur-slow` | 360ms | A page arriving, a meter filling |
| `--ease` | `cubic-bezier(.2, .7, .2, 1)` | Everything. Fast start, soft landing. |

| Where | What moves | Why |
|---|---|---|
| Changing page | The old page fades out; the new page's blocks rise 8px, 40ms apart | Shows you went somewhere, and in what order to read |
| Meters | Fill from the left | Draws the eye to the score once, on arrival |
| Buttons | Shrink to 96% while pressed | Confirms the press registered |
| Checkbox | The tick scales in | Confirms the step is done |
| Dialogs | Rise 8px and fade in; the backdrop fades | Shows it sits above the page |
| Side panel | Slides in from the right | Shows it can be dismissed back that way |
| Board and gallery cards | Lift 1px on hover | Shows they can be opened or dragged |
| Assistant | Three dots while Claude thinks; each message rises in | Shows it is working |

Two rules keep it calm. Entrance motion plays only when a page or panel arrives:
a redraw in place (ticking a box, adding a row) sets `.still`, which switches it off,
so nothing flickers. And everything is switched off under the system's "reduce
motion" setting.

## Components

| Component | Class | Notes |
|---|---|---|
| Button | `.btn` + `.btn-primary`, `.btn-ghost`, `.btn-sm`, `.btn-lg`, `.btn-icon` | One primary button per view. |
| Theme switch | `.theme-pick` | Light, Dark, System. In the sidebar, the phone's More sheet, the welcome page and every public page. |
| Organization tile | `.tile` | Initials where a logo would go. Gray until tracked, then the organization's colour. |
| Listing | `.jcard` | One organization in Discover's list. On screens 1200px and wider its details stay open beside the list. |
| Quick filter | `.chip-btn` | One tap on, one tap off. |
| Tag | `.tag` + `.tag-<colour>` | 20px high. Also used as a button to jump to an org. |
| Input, select, textarea | `.input`, `.select`, `.textarea`, `.select-inline` | 34px high. Inline selects sit in table cells. |
| Field | `.field` | Label, hint, control stacked. |
| Checkbox | `.check` | 16px. Used for every task. |
| View tabs | `.tabs` > `.tab.on` | Underlined when active. |
| Table | `.tbl` | 13px grey headers, hairline rows, `.t-num` for right-aligned numbers. |
| Card | `.card` (+ `.card-pad`) | Border only. |
| Callout | `.callout` | One line of guidance with one action. |
| Empty state | `.empty` | Title, one sentence, one button. |
| Meter | `.meter` (+ `.strong`, `.good`, `.partial`, `.weak`, `.wide`) | The fit score, in its band colour, and plan progress. |
| Dialog | `dialog.dialog` | Native `<dialog>`, for adding a task or a person. |
| Check list | `.checks` > `li.ok`, `.warn`, `.bad` | One line per check, with an icon. Used for the GitHub connection. |
| Quick jump | `dialog.palette` | Cmd/Ctrl+K. Pages and organizations, arrow keys and Enter. |
| Side panel | `.peek` | Organization details, opened over the page. |
| Toast | `.toast` | Confirms an action, two seconds. |
| Icon | `ic("name")` in `web/js/ui.js` | 16px, 1.6 stroke, inherits text colour. |

## Writing

Sentence case everywhere. Buttons say what they do ("Add person", "Export .ics").
Empty states say what will appear and how to make it appear. No exclamation marks.
