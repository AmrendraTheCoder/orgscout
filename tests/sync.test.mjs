// Runs the real supabase/schema.sql and web/js/sync.js against an in-memory Postgres (PGlite).
// Covers row security, history and every sync situation. Touches no real project.
//   npm install && npm test
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const ROOT = new URL("../", import.meta.url).href;
const db = new PGlite();
const A = "00000000-0000-0000-0000-00000000000a", B = "00000000-0000-0000-0000-00000000000b";
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.sub'',true),'''')::uuid';
 grant usage on schema auth to anon, authenticated; insert into auth.users values('${A}'),('${B}');
 alter default privileges in schema public grant all on tables to anon, authenticated;`);
const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
await db.exec(schema);
await db.exec(schema); // safe to run twice
const as = async (role, sub, sql, p = []) => db.transaction(async (t) => {
  await t.query("select set_config('request.jwt.sub',$1,true)", [sub || ""]);
  await t.exec(`set local role ${role}`);
  return (await t.query(sql, p)).rows;
});
const fails = async (f, re) => { let e = null; try { await f(); } catch (x) { e = x; } assert.ok(e, "should fail " + re); assert.match(e.message, re); };

// ---- row security
await as("authenticated", A, `insert into public.workspaces(user_id,data) values($1,'{"tracked":{"a":{}}}')`, [A]);
assert.equal((await as("authenticated", B, "select * from public.workspaces")).length, 0);
assert.equal((await as("authenticated", B, "update public.workspaces set data='{}' returning 1")).length, 0);
assert.equal((await as("authenticated", B, "delete from public.workspaces returning 1")).length, 0);
await fails(() => as("authenticated", B, "insert into public.workspaces(user_id,data) values($1,'{}')", [A]), /row-level|duplicate/);
await fails(() => as("authenticated", A, "update public.workspaces set user_id=$1", [B]), /row-level/);
await fails(() => as("anon", null, "select * from public.workspaces"), /permission denied/);
await fails(() => as("authenticated", A, "update public.workspaces set data='[]'"), /is_object/);
// history: written by the trigger alone, one copy a day, private, gone with the workspace
const hist = (who) => as("authenticated", who, "select saved_on, data from public.workspace_history order by saved_on desc");
await as("authenticated", A, `update public.workspaces set data='{"v":2}'`);
await as("authenticated", A, `update public.workspaces set data='{"v":3}'`);
assert.deepEqual((await hist(A)).map((h) => h.data), [{ tracked: { a: {} } }]);
assert.equal((await hist(B)).length, 0);
await fails(() => as("authenticated", A, "insert into public.workspace_history(user_id,saved_on,data,version) values($1,'2020-01-01','{}',1)", [A]), /permission denied/);
await fails(() => as("authenticated", A, "delete from public.workspace_history"), /permission denied/);
await fails(() => as("anon", null, "select * from public.workspace_history"), /permission denied/);
await fails(() => as("authenticated", A, "select private.keep_history()"), /permission denied/);
await db.query("insert into public.workspace_history(user_id,saved_on,data,version) values($1,current_date-20,'{}',1)", [A]);
await as("authenticated", A, `update public.workspaces set data='{"v":4}'`);
assert.equal((await hist(A)).length, 1);
await as("authenticated", A, "delete from public.workspaces");
assert.equal((await db.query("select 1 from public.workspace_history")).rows.length, 0);
// visitor count: anyone may add one or read the total, nobody may read or change the table
const visit = (first) => as("anon", null, "select public.count_visit($1) as n", [first]);
assert.equal((await visit(true))[0].n, 1); assert.equal((await visit(true))[0].n, 2); assert.equal((await visit(false))[0].n, 2);
assert.equal((await as("authenticated", A, "select public.visitor_total() as n"))[0].n, 2);
assert.equal((await visit(null))[0].n, 2);
assert.deepEqual((await db.query("select visitors, visits from private.visits")).rows, [{ visitors: 2, visits: 4 }]);
await fails(() => as("anon", null, "select * from private.visits"), /permission denied/);
await fails(() => as("authenticated", A, "update private.visits set visitors = 999"), /permission denied/);
console.log("row security, history and visitor count ok");

// ---- a Supabase-shaped client over that database
let uid = null, cb = () => {}, offline = false, calls = 0, hold = null;
const T = "to_json(updated_at)#>>'{}' as updated_at";
const q = (name) => {
  const s = { op: "select", f: [] };
  const run = async () => {
    calls++;
    if (hold) await hold;
    if (offline) return { data: null, error: { message: "TypeError: Failed to fetch" } };
    const p = [], w = () => s.f.map(([k, v]) => `${k}=$${p.push(v)}`).join(" and ");
    try {
      let rows;
      if (name === "workspace_history") rows = await as("authenticated", uid, `select saved_on::text, data, version from public.workspace_history where ${w()} order by saved_on desc`, p);
      else if (s.op === "select") rows = await as("authenticated", uid, `select data,version,${T} from public.workspaces where ${w()}`, p);
      else if (s.op === "insert") rows = await as("authenticated", uid, `insert into public.workspaces(user_id,data,version) values($1,$2,$3) returning ${T}`, [s.v.user_id, JSON.stringify(s.v.data), s.v.version]);
      else if (s.op === "update") { p.push(JSON.stringify(s.v.data), s.v.version); rows = await as("authenticated", uid, `update public.workspaces set data=$1,version=$2 where ${w()} returning ${T}`, p); }
      else rows = await as("authenticated", uid, `delete from public.workspaces where ${w()} returning 1`, p);
      return { data: s.one ? rows[0] || null : rows, error: null };
    } catch (e) { return { data: null, error: { code: e.code, message: e.message } }; }
  };
  const o = { select: () => o, order: () => o, limit: () => o, insert(v) { s.op = "insert"; s.v = v; return o; }, update(v) { s.op = "update"; s.v = v; return o; }, delete() { s.op = "delete"; return o; },
    eq(k, v) { s.f.push([k, v]); return o; }, maybeSingle() { s.one = true; return o; }, then: (a, b) => run().then(a, b) };
  return o;
};
const client = { from: q, auth: { onAuthStateChange(f) { cb = f; }, signOut: async () => { uid = null; cb("SIGNED_OUT", null); return {}; } } };
const mem = {}, on = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; }, removeItem: (k) => { delete mem[k]; } };
globalThis.location = { search: "", pathname: "/profile", origin: "http://x" };
globalThis.addEventListener = (e, f) => { on[e] = f; };
globalThis.document = { addEventListener: (e, f) => { on[e] = f; }, hidden: false };

const { S, addTask, removeTask, save } = await import(ROOT + "web/js/state.js");
const sy = await import(ROOT + "web/js/sync.js"), { account } = sy;
let replaced = 0;
await sy.initSync({ changed() {}, replaced() { replaced++; }, testClient: client });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, n) => { for (let i = 0; i < 120; i++) { if (f()) return; await wait(50); } assert.fail(`timeout at ${n}: phase=${account.phase} err=${account.error}`); };
const settled = () => account.phase === "synced" && !JSON.parse(mem["orgscout.sync"]).dirty;
const signIn = (id) => { uid = id; cb("SIGNED_IN", { user: { id, email: id.slice(-1) + "@x", user_metadata: {} } }); };
const row = async (id) => (await db.query("select data from public.workspaces where user_id=$1", [id])).rows[0]?.data;
const remote = async (id, fn) => { const d = await row(id); fn(d); await db.query("update public.workspaces set data=$2 where user_id=$1", [id, JSON.stringify(d)]); };
const titles = () => S.tasks.map((t) => t.title).join();

// 1 first sign-in uploads, without the resume
addTask({ title: "one" });
S.resume = { file: "r", at: null, text: "secret phone", details: null }; save("resume");
signIn(A); await until(() => account.phase === "synced", "1");
let d = await row(A);
assert.equal(d.tasks[0].title, "one"); assert.ok(!JSON.stringify(d).includes("secret"));
// 2 edits go up in one batch
calls = 0; addTask({ title: "two" }); addTask({ title: "three" }); await wait(300); assert.equal(calls, 0);
await until(settled, "2"); assert.equal(calls, 1); assert.equal((await row(A)).tasks.length, 3);
// 2b bring back the copy from before today's changes; the resume stays
const old = await sy.loadHistory(); assert.equal(old.length, 1); assert.equal(old[0].data.tasks.length, 1);
sy.restoreVersion(old[0]); assert.equal(S.tasks.length, 1); assert.equal(S.resume.text, "secret phone"); await until(settled, "2b"); assert.equal((await row(A)).tasks.length, 1);
addTask({ title: "two" }); addTask({ title: "three" }); await until(settled, "2c"); replaced = 0;
// 3 another device saved and nothing is pending here: taken quietly, resume kept
await remote(A, (x) => { x.tasks[0].title = "uno"; }); on.visibilitychange();
await until(() => titles().startsWith("uno"), "3"); assert.equal(S.resume.text, "secret phone"); assert.equal(replaced, 1);
// 4 both changed: asks and writes nothing, then keeps this browser's
await remote(A, (x) => { x.tasks[0].title = "REMOTE"; }); addTask({ title: "four" });
await until(() => account.phase === "choose", "4"); addTask({ title: "five" }); await wait(2300);
assert.equal(account.phase, "choose"); assert.equal((await row(A)).tasks[0].title, "REMOTE"); assert.equal((await row(A)).tasks.length, 3);
await sy.choose("local"); assert.equal(account.phase, "synced"); assert.equal((await row(A)).tasks.length, 5);
// 5 both changed, use the account's
await remote(A, (x) => { x.tasks = [{ ...x.tasks[0], title: "R2" }]; }); addTask({ title: "mine" });
await until(() => account.phase === "choose", "5"); await sy.choose("remote"); assert.equal(titles(), "R2"); assert.equal(account.phase, "synced");
// 5b acting while a save is still running: nothing is dropped and the card never sticks
let go; hold = new Promise((r) => { go = r; }); addTask({ title: "slow" }); await until(() => account.phase === "saving", "5b");
const later = sy.syncNow(); hold = null; go(); await later; await until(settled, "5b2"); assert.ok((await row(A)).tasks.some((t) => t.title === "slow"));
await remote(A, (x) => { x.tasks[0].title = "R3"; }); addTask({ title: "mine2" }); await until(() => account.phase === "choose", "5c");
hold = new Promise((r) => { go = r; }); const busyCheck = sy.syncNow(), picked = sy.choose("local"); assert.equal(account.phase, "saving"); hold = null; go(); await Promise.all([busyCheck, picked]);
if (account.phase === "choose") await sy.choose("local"); await until(settled, "5d"); assert.ok((await row(A)).tasks.some((t) => t.title === "mine2"));
for (const t of [...S.tasks].slice(1)) removeTask(t.id); await until(settled, "5e");
// 6 offline keeps the change, then sends it
offline = true; addTask({ title: "off" }); await until(() => account.phase === "offline", "6");
offline = false; on.online(); await until(settled, "6b"); assert.equal((await row(A)).tasks.length, 2);
// 7 an edit made during a save is sent too
let release; hold = new Promise((r) => { release = r; });
addTask({ title: "during1" }); await until(() => account.phase === "saving", "7"); addTask({ title: "during2" }); hold = null; release();
await until(settled, "7b"); assert.equal((await row(A)).tasks.length, 4);
// 8 edits made while signed out are not mistaken for old data
await sy.signOut(); assert.equal(account.phase, "signed-out"); addTask({ title: "away" });
await remote(A, (x) => { x.tasks[0].title = "moved"; }); signIn(A);
await until(() => account.phase === "choose", "8"); assert.ok(titles().includes("away")); await sy.choose("local"); await until(settled, "8b");
// 9 another person on this browser: asked, never uploaded; a fresh start clears the resume too
await sy.signOut(); signIn(B); await until(() => account.phase === "choose", "9"); assert.equal(await row(B), undefined);
await sy.choose("remote"); assert.equal(S.tasks.length, 0); assert.equal(S.resume, null); assert.equal((await row(A)).tasks.length, 5);
// 10 their work is separate
addTask({ title: "b" }); await until(settled, "10"); assert.equal((await row(B)).tasks.length, 1); assert.equal((await row(A)).tasks.length, 5);
// 11 removed on another device: signed out here, local copy kept, nothing sent again
await as("authenticated", B, "delete from public.workspaces"); addTask({ title: "b2" });
await until(() => account.phase === "signed-out", "11"); assert.match(account.error, /deleted on another/); assert.equal(await row(B), undefined); assert.equal(S.tasks.length, 2);
// 12 removed from here
signIn(B); await until(() => account.phase === "synced", "12"); await sy.deleteSynced(); assert.equal(await row(B), undefined); assert.equal(S.tasks.length, 2);
// 13 a hostile row cannot inject, and a newer format is refused
await db.query("insert into public.workspaces(user_id,data) values($1,$2)", [B, JSON.stringify({ tasks: [{ id: '"><img>', title: "x" }], tracked: { "<b>": {} } })]);
signIn(B); await until(() => account.phase === "choose", "13"); await sy.choose("remote");
assert.match(S.tasks[0].id, /^[a-z0-9]+$/); assert.deepEqual(S.tracked, {});
await db.query("update public.workspaces set version=9 where user_id=$1", [B]); await sy.syncNow(); assert.match(account.error, /newer version/);
// 14 a missing table is explained
await db.exec("alter table public.workspaces rename to moved"); await sy.syncNow(); assert.match(account.error, /schema.sql/);
console.log("sync ok");
process.exit(0);
