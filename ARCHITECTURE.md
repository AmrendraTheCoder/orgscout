# OrgScout system design

How OrgScout is put together, why it is fast, how it holds up with many users, and
how Supabase fits in. Written to be read by someone new to this.

## Finding your way around the code

Start with `web/js/app.js`: it loads the data, draws the page and switches on syncing.
Each file begins with a line saying what it is for.

| Folder or file | What is in it |
|---|---|
| `web/js/pages/` | One file per page, with the same name as the page. Profile's resume and account cards, and the Ideas and Contributions tabs, have their own files |
| `web/js/events/` | What happens on a click, a key press, typing or dragging |
| `web/js/router.js` | Picks the page from the address, and draws it |
| `web/js/shell.js` | The sidebar, top bar and phone tab bar |
| `web/js/data.js` | The loaded organizations, their scores, and what the person is looking at |
| `web/js/parts.js` | Small pieces of HTML used on several pages |
| `web/js/season.js`, `advice.js` | The six phases of the year, and advice about one organization |
| `web/js/peek.js`, `dialogs.js`, `palette.js` | The side panel, pop-ups, and quick jump |
| `web/js/state.js` | Everything a person creates, and saving it in the browser |
| `web/js/sync.js`, `github.js`, `assistant.js`, `resume.js`, `scoring.js` | Talking to Supabase, GitHub and Claude, reading resumes, and the fit score. None of these draw anything |
| `orgscout/` | Python: fetches the GSoC archive, scores, and writes the public pages |

**How a click works.** The Track button is `<button data-act="track" data-slug="zulip">`.
`events/clicks.js` hears the click, finds `case "track"`, calls `track()` in `state.js`,
which saves it, and then calls `refresh()`, which draws the page again.

**To add a button:** give it a `data-act` name in the page's file, and add a case with that
name in `events/clicks.js`.

**To add a page:** make `web/js/pages/yours.js` with a function that returns HTML, then add it
to `VIEWS` in `router.js`, `NAV` and `PAGE_NAMES` in `shell.js`, `SECTION` and `ICON` in
`parts.js`, the preload list in `web/index.html`, and the page list in `vercel.json` and
`tools/serve.mjs`.

**Two rules.** Put `esc()` around any text that came from a person or an organization before
it goes into HTML. And change shared values through their setter in `data.js`.

Code style is Prettier with `.prettierrc`. Run `npm test` before you commit.

## The short version

OrgScout has three parts, and only one of them ever needs a server.

| Part | What it is | Where it lives | Cost as users grow |
|---|---|---|---|
| The site | HTML, CSS and JavaScript files | Vercel's CDN | None. Files are copied to servers worldwide. |
| The GSoC data | Two JSON files built from Google's public archive | The same CDN | None. Every visitor gets the same files. |
| Your workspace | Profile, tracker, tasks, contacts, notes, proposals | Your browser today. Supabase once you connect it. | One small database row per person. |

```
 Google's GSoC API ──(orgscout fetch, export, site)──▶ static files ──▶ Vercel CDN
                                                                           │
                                                                           ▼
   GitHub API ◀── your token ──┐                                      your browser
   Claude API ◀── your key  ───┼───────────────────────────────────  (ranks, draws,
   Supabase   ◀── your login ──┘   only your own workspace row         stores your data)
```

Ranking happens in the browser. There is no OrgScout server that could slow down
or go offline, and no usage bill that grows with traffic.

## Why it is fast

Measured on the current build.

| What | Before | Now | How |
|---|---|---|---|
| Data needed before the first screen | 449 KB | 304 KB | Recent projects, mentors and links moved to a second file that loads in the background. |
| When the data starts downloading | After 3 round trips (page, then script, then its imports) | With the page | `preload` for the data, `modulepreload` for every script. |
| Font | Blocked the first paint | Does not block | The stylesheet loads without blocking; text shows in the system font for a moment. |
| Assistant code (448 KB) | Not loaded unless used | Same, and cached for a year | Loaded on first use, with a version in its address. |
| Repeat visits to the data | Re-checked every time | Served from the browser's cache for 5 minutes, then refreshed in the background | `Cache-Control` in `vercel.json`. |

Rules to keep it fast:

1. Nothing on the first screen may wait for a file that screen does not need.
2. Third-party code loads only when its feature is used.
3. A new feature that needs data adds it to the details file, not the first file,
   unless ranking depends on it.

Scoring all 312 organizations takes a few milliseconds, so it runs on every profile
edit with no server call.

## How it scales

| Users | What changes |
|---|---|
| 100 | Nothing. |
| 10,000 | Nothing for the site. With Supabase: 10,000 small rows. |
| 1,000,000 | Still nothing for the site: a CDN serves the same files to everyone. With Supabase, the workspace table is about 20 to 50 GB, which needs a paid plan but no redesign. |

What limits each person is outside OrgScout: GitHub allows 60 requests an hour
without a token and 5,000 with one, and the assistant uses the visitor's own Claude
key. Both limits are per person, so one heavy user cannot slow anyone else down.

## Tradeoffs

| Choice | What it buys | What it costs | Revisit when |
|---|---|---|---|
| Static files, no server | Speed, zero running cost, nothing to keep alive | Features that need shared state need Supabase | You want accounts or anything shared between users |
| GSoC data as files, not database rows | One cached download, instant ranking, works offline once loaded | Data is as fresh as the last export | You need live data more often than weekly |
| No build step, plain JavaScript modules | Anyone can read and change it; deploy is copying files | No minification or TypeScript checks | The JavaScript passes about 300 KB or more people contribute |
| Workspace in the browser | Private by default, instant, no sign-up | Tied to one browser; backup is manual | Now: this is what Supabase solves |
| Visitors bring their own GitHub token and Claude key | No bill for you, no secrets on a server | An extra step for the visitor | You decide to pay for a shared assistant |
| No service worker | A new deploy shows up immediately | No offline first load | The app is stable and offline use matters |
| Views are HTML strings redrawn on change | Small and simple | A whole page redraws on each change | A page holds thousands of rows |

## Supabase

### What goes in and what stays out

| Goes into Supabase | Stays out |
|---|---|
| Each person's workspace: the keys in `DATA_KEYS` except the resume (profile, tracked, tasks, contacts, notes, proposals, contribs, decisions, ideas) | The GSoC dataset. It is the same for everyone and faster from the CDN. |
| Sign-in | GitHub tokens and Claude keys. These stay in the browser and are never synced. |
| | The resume, caches and the assistant's chat. |

### One row per person

`supabase/schema.sql` creates one table, `workspaces`, with one row per user holding
the whole workspace as JSON.

Why one JSON document and not a table each for tasks, contacts and so on:

- A workspace is small (10 to 50 KB). Loading it is one request; saving it is one request.
- The app already keeps it as one object, so backup, restore and sync are the same code.
- The security rule is one line: you can only touch the row with your own user id.

What it gives up: you cannot ask the database questions across users, such as "how
many people track this organization". If you want that later, add a small table for
that one fact. Do not split the whole workspace for it.

### Security

Row Level Security is on, with four policies that all say the same thing: the row's
`user_id` must equal the signed-in user. The public key that ships in the browser
(the "anon" key) can therefore only ever read or write the signed-in person's own
row. Never put the `service_role` key in the site.

### How sync works

`web/js/sync.js` does all of it. The Supabase client is loaded only for people who
sign in.

1. **Signed out:** everything works without an account.
2. **Sign in:** if the account is empty, this browser's workspace is uploaded. If the
   browser is empty, the account's is loaded. If both have different work, the person
   chooses one. Nothing is merged.
3. **While signed in:** every change is saved in the browser at once, then sent about
   two seconds later in one request. Offline changes are sent when the connection is back.
4. **Two devices:** each save names the `updated_at` it last saw. If the row has changed
   since, nothing is written. With no local changes the newer copy is taken; otherwise
   the person chooses.
5. **Shared browser:** if someone else signed in here before, their work is never put
   into the new account without asking.

The resume is left out (`SYNC_KEYS`), because it holds a phone number and address.
Anything else added to `DATA_KEYS` in `state.js` is synced with no further work.

### Sign-in method

Use **GitHub sign-in**. Contributors already have a GitHub account, and it avoids
passwords. Email magic links are a reasonable second option.

### Setting up a project

1. Open the SQL editor, paste `supabase/schema.sql`, run it. Running it twice is safe.
2. Under Authentication > URL Configuration, set the site URL to the live address and
   add `<live address>/profile` and `http://localhost:4173/profile` as redirect URLs.
3. Create a GitHub OAuth app with the callback
   `https://<project>.supabase.co/auth/v1/callback`, then turn on the GitHub provider
   under Authentication and paste the app's client ID and secret there.
4. Put the project URL and publishable key in `.env`, and add both to Vercel.

The Profile page offers GitHub when it is switched on, and an email link otherwise.
Supabase's built-in email is for testing only, so use GitHub for real visitors.

### When the site outgrows this

There is no server to scale: pages come from Vercel's CDN and each person's browser does
the work. So there is no job queue, load balancer or Redis, and adding them now would be
cost without benefit. Revisit when something must run without a visitor present, such as
email reminders, or when Supabase's usage page shows the free limits getting close.

## Keeping the data fresh

Today: `orgscout fetch`, `export`, `site`, then deploy, run by hand. The important
date is 18 February 2027, when the organizations are announced.

Better: connect the GitHub repository to Vercel so every push deploys, then add a
scheduled GitHub Action that runs the three commands weekly and commits the result.
No one has to remember.

## What can be built next

Ordered by value for the effort.

| # | What | Needs | Size |
|---|---|---|---|
| 1 | Accounts and sync across devices | Supabase (the plan above) | Medium |
| 2 | Automatic weekly data refresh and deploy on push | Vercel connected to GitHub, one Action | Small |
| 3 | Follow-up reminders: a task appears when a contact has not replied in a week | Nothing | Small |
| 4 | Ideas-page watch: flag when a tracked org posts its new ideas | A step in the weekly job | Small |
| 5 | Share a read-only shortlist by link | Supabase | Small |
| 6 | "People tracking this org" counts | Supabase, one extra table | Small |
| 7 | Email or push reminders before deadlines | Supabase scheduled function, an email service | Medium |
| 8 | GitHub sign-in doubling as the GitHub connection, so no token is pasted | Supabase GitHub provider | Small once 1 is done |
| 9 | Offline support | A service worker | Medium |
| 10 | Mentor view: an org sees who is interested | Supabase, roles, careful privacy design | Large |

Not worth building: an "odds of acceptance" figure. Google does not publish how many
proposals each organization receives, so the number would be invented.
