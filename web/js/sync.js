// Optional account: sign in with Supabase and keep the workspace in step across
// devices. The browser copy always comes first. Every change is saved locally at
// once and sent a moment later, so the app never waits for the network.
//
// One row per person (supabase/schema.sql). Each save names the version of the row
// this tab last saw, so a second device can never be overwritten without asking.
// Nothing is merged: when both copies changed, the person picks one.

import { CONFIG } from "../config.js";
import { S, store, onSave, exportWorkspace, importWorkspace, DATA_KEYS, lastChange } from "./state.js";

const SDK = "2.121.0";
const FORMAT = 1; // workspaces.version: the format of "data"
const DELAY = 2000; // changes within this time go up together
const META = "sync"; // { user, seen, dirty }: what this browser last agreed with the account

export const syncEnabled = !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
/** The resume holds a phone number and address, so it stays in the browser. */
export const SYNC_KEYS = DATA_KEYS.filter((k) => k !== "resume");

/** phase: off | signed-out | loading | synced | saving | choose | offline | error */
export const account = {
  phase: syncEnabled ? "signed-out" : "off",
  email: "",
  name: "",
  error: "",
  remote: null,
  methods: null,
};

let client = null,
  user = null,
  seen = null,
  dirty = false,
  changes = 0,
  timer = null,
  queue = Promise.resolve(),
  applying = false,
  foreign = false,
  notify = () => {},
  onReplace = () => {};

const set = (patch) => {
  Object.assign(account, patch);
  notify();
};
const remember = () => store.set(META, { user, seen, dirty });

// ---------------------------------------------------------------- the workspace as a document

const localDoc = () => {
  const { data } = exportWorkspace();
  return Object.fromEntries(SYNC_KEYS.map((k) => [k, data[k]]));
};
/** Same text for the same content, whatever order the database returns the keys in. */
export const stable = (v) =>
  Array.isArray(v)
    ? `[${v.map(stable).join(",")}]`
    : v && typeof v === "object"
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${stable(v[k])}`)
          .join(",")}}`
      : JSON.stringify(v ?? null);
const hasContent = (d) =>
  SYNC_KEYS.some((k) => {
    const v = d?.[k];
    return k === "profile"
      ? !!v && (Object.keys(v.skills || {}).length > 0 || (v.interests || []).length > 0 || !!v.name)
      : !!v && Object.keys(v).length > 0;
  });
export const summary = (d) => ({
  orgs: Object.keys(d?.tracked || {}).length,
  tasks: (d?.tasks || []).length,
  proposals: (d?.proposals || []).length,
  ideas: (d?.ideas || []).length,
});
export const localSummary = () => ({ ...summary(localDoc()), at: lastChange() });

function useRemote(row) {
  applying = true;
  try {
    importWorkspace({
      app: "orgscout",
      version: row.version,
      data: { ...row.data, resume: foreign ? null : S.resume },
    });
  } finally {
    applying = false;
  }
  seen = row.updated_at;
  dirty = false;
  foreign = false;
  remember();
  set({ phase: "synced", remote: null, error: "" });
  onReplace();
}

// ---------------------------------------------------------------- database

const table = () => client.from("workspaces");
function check(error) {
  if (!error) return;
  if (/fetch|network|load failed|timeout|timed out|aborted/i.test(error.message || "") && !error.code)
    throw Object.assign(new Error("offline"), { offline: true });
  if (error.code === "PGRST205" || error.code === "42P01")
    throw new Error("The account database is not set up yet: supabase/schema.sql has not been run.");
  if (error.code === "23514") throw new Error("This workspace is too large to sync.");
  throw new Error(error.message || "The account could not be reached.");
}
async function readRow() {
  const { data, error } = await table().select("data, version, updated_at").eq("user_id", user).maybeSingle();
  check(error);
  if (data && data.version > FORMAT)
    throw new Error("Your account was saved by a newer version of OrgScout. Reload this page.");
  return data;
}

/** The row this browser knew is gone: it was deleted on another device. Do not bring it back uninvited. */
async function wasDeleted() {
  store.del(META);
  dirty = false;
  await client.auth.signOut({ scope: "local" });
  stop();
  set({
    error:
      "Your synced copy was deleted on another device, so this browser was signed out. The copy here is untouched.",
  });
}

/** Compare the account with this browser and do the one safe thing, or ask. */
async function reconcile() {
  const who = user,
    row = await readRow();
  if (who !== user) return; // signed out while waiting
  if (!row && seen) return wasDeleted();
  // Someone else used this browser before. Never put their work into this account without asking.
  if (!row && foreign && hasContent(localDoc()))
    return set({ phase: "choose", remote: { data: {}, version: FORMAT, updated_at: null }, error: "" });
  if (!row) {
    if (hasContent(localDoc())) return push();
    dirty = false;
    remember();
    return set({ phase: "synced", remote: null, error: "" });
  }
  const local = localDoc();
  if (row.updated_at === seen) {
    if (dirty) return push();
    return set({ phase: "synced", remote: null, error: "" });
  }
  if (SYNC_KEYS.every((k) => stable(row.data?.[k]) === stable(local[k]))) {
    seen = row.updated_at;
    dirty = false;
    remember();
    return set({ phase: "synced", remote: null, error: "" });
  }
  // The account is newer, and nothing here would be lost by taking it.
  if ((seen && !dirty) || !hasContent(local)) return useRemote(row);
  set({ phase: "choose", remote: row, error: "" });
}
async function push() {
  const at = changes,
    who = user,
    data = localDoc();
  set({ phase: "saving", error: "" });
  const q = seen
    ? table().update({ data, version: FORMAT }).eq("user_id", user).eq("updated_at", seen)
    : table().insert({ user_id: user, data, version: FORMAT });
  const { data: rows, error } = await q.select("updated_at");
  if (who !== user) return;
  if (error?.code !== "23505") check(error);
  if (error || !rows?.length) {
    // another device saved first
    const row = await readRow();
    if (who !== user) return;
    if (!row) return wasDeleted();
    return set({ phase: "choose", remote: row, error: "" });
  }
  seen = rows[0].updated_at;
  dirty = changes !== at;
  remember();
  set({ phase: "synced", remote: null, error: "" });
  if (dirty) schedule();
}
/** One request at a time, in order: work asked for while another request runs waits its turn. Failures stay on screen and are retried later. */
function run(work) {
  return (queue = queue.then(async () => {
    if (!user) return;
    try {
      await work();
    } catch (err) {
      set(
        err.offline || navigator.onLine === false
          ? { phase: "offline", error: "" }
          : { phase: "error", error: err.message || "Sync failed." },
      );
    }
  }));
}
/** Send what is waiting, unless there is a question to answer first. */
const flush = () =>
  run(() => {
    if (dirty && account.phase !== "choose") return seen ? push() : reconcile();
  });
function schedule(wait = DELAY) {
  clearTimeout(timer);
  timer = setTimeout(flush, wait);
}

export const syncNow = () => run(reconcile);
/** Settle a "both changed" question. */
export function choose(side) {
  const row = account.remote;
  if (!row) return syncNow();
  set({ phase: "saving", remote: null, error: "" });
  return run(() => {
    if (side === "remote") return useRemote(row);
    seen = row.updated_at;
    dirty = true;
    foreign = false;
    remember();
    return push();
  });
}

/** Copies the database kept from earlier days, newest first. Null if this project is not set up to keep them. */
export async function loadHistory() {
  const { data, error } = await client
    .from("workspace_history")
    .select("saved_on, data, version")
    .eq("user_id", user)
    .order("saved_on", { ascending: false })
    .limit(14);
  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") return null;
    check(error);
  }
  return data.filter((h) => h.version <= FORMAT);
}
/** Bring back an earlier copy. It is an ordinary change, so it syncs, and today's copy joins the history. */
export function restoreVersion(h) {
  importWorkspace({ app: "orgscout", version: h.version, data: { ...h.data, resume: S.resume } });
  onReplace();
}

// ---------------------------------------------------------------- sign-in

const loadClient = async () =>
  (client ??= (await import(`../vendor/supabase.js?v=${SDK}`)).createClient(
    CONFIG.supabaseUrl,
    CONFIG.supabaseAnonKey,
    {
      auth: {
        flowType: "pkce",
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
        storageKey: "orgscout.auth",
      },
      // Never wait forever: a stalled save counts as offline and is sent again later.
      global: { fetch: (url, o = {}) => fetch(url, { ...o, signal: o.signal || AbortSignal.timeout(20000) }) },
    },
  ));
/** Which sign-in methods the project has switched on. */
export async function loadMethods(retry = false) {
  if (!syncEnabled || (account.methods && !(retry && account.methods.failed))) return;
  account.methods = { loading: true };
  try {
    const r = await fetch(`${CONFIG.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: CONFIG.supabaseAnonKey },
      signal: AbortSignal.timeout(10000),
    });
    const { external = {} } = await r.json();
    set({ methods: { github: !!external.github, email: !!external.email } });
  } catch {
    set({ methods: { failed: true } });
  } // stays failed until the person tries again, so it cannot loop
}
const returnTo = () => `${location.origin}/profile`;
export async function signInWithGithub() {
  const { error } = await (
    await loadClient()
  ).auth.signInWithOAuth({ provider: "github", options: { redirectTo: returnTo() } });
  if (error) throw error;
}
export async function signInWithEmail(email) {
  const { error } = await (await loadClient()).auth.signInWithOtp({ email, options: { emailRedirectTo: returnTo() } });
  if (error) throw error;
}
async function start(session) {
  if (!session || session.user.id === user) return;
  user = session.user.id;
  const m = store.get(META, null),
    known = m?.user === user;
  seen = known ? m.seen : null;
  dirty = known ? !!m.dirty : false;
  foreign = !!m?.user && !known;
  const u = session.user.user_metadata || {};
  set({ phase: "loading", email: session.user.email || "", name: u.user_name || u.name || "", error: "" });
  await run(reconcile);
}
function stop() {
  clearTimeout(timer);
  user = null;
  seen = null;
  dirty = false;
  set({ phase: "signed-out", email: "", name: "", remote: null, error: "" });
}
/** Send what is waiting, then sign out. The browser keeps its copy. */
export async function signOut() {
  clearTimeout(timer);
  if (seen) await flush();
  else await queue;
  const unsent = dirty;
  await client.auth.signOut({ scope: "local" });
  stop();
  return { unsent };
}
/** Delete the synced copy and sign out. Throws if it could not be deleted. */
export async function deleteSynced() {
  clearTimeout(timer);
  const { error } = await table().delete().eq("user_id", user);
  check(error);
  dirty = false;
  store.del(META);
  await client.auth.signOut({ scope: "local" });
  stop();
}

/** Start syncing. `changed` redraws the status, `replaced` redraws everything. Tests pass their own `testClient`. */
export async function initSync({ changed, replaced, testClient = null }) {
  if (!syncEnabled && !testClient) return;
  notify = changed;
  onReplace = replaced;
  onSave((k) => {
    if (applying || !SYNC_KEYS.includes(k)) return;
    // Changed while signed out: remember it, so the next sign-in cannot mistake this copy for an old one.
    if (!user) {
      const m = store.get(META, null);
      if (m && !m.dirty) store.set(META, { ...m, dirty: true });
      return;
    }
    changes++;
    if (!dirty) {
      dirty = true;
      remember();
    }
    schedule();
  });
  const back = new URLSearchParams(location.search),
    code = back.get("code"),
    failed = back.get("error_description");
  if (code || failed) history.replaceState(null, "", location.pathname);
  if (failed)
    return set({
      error: /exchange external code/i.test(failed)
        ? "GitHub refused the sign-in. The client secret saved in Supabase is probably wrong or out of date."
        : `Sign-in did not finish: ${failed.slice(0, 200)}`,
    });
  let signedIn = false;
  try {
    signedIn = !!localStorage.getItem("orgscout.auth");
  } catch {
    /* storage unavailable */
  }
  if (testClient) client = testClient;
  else if (!code && !signedIn) return; // nothing to load for visitors without an account
  try {
    await loadClient();
    if (code) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) throw new Error("That sign-in link has expired or was opened in another browser. Sign in again.");
    }
    client.auth.onAuthStateChange((event, session) => {
      // Supabase asks for no other calls inside this callback, so step out of it first.
      setTimeout(() => (session ? start(session) : event === "SIGNED_OUT" && user ? stop() : null), 0);
    });
  } catch (err) {
    set({ phase: "signed-out", error: err.message || "Could not sign in." });
  }
  addEventListener("online", () => run(reconcile));
  let last = 0;
  document.addEventListener("visibilitychange", () => {
    if (!user || account.phase === "choose") return;
    if (document.hidden) {
      clearTimeout(timer);
      flush();
    } else if (Date.now() - last > 30000) {
      last = Date.now();
      run(reconcile);
    } // pick up changes made on another device
  });
}
