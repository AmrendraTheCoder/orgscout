// Turn environment variables into web/config.js, the one file through which the
// site learns its settings. The site has no build step otherwise, so this is the
// only place environment variables enter it.
//
//   node tools/write-config.mjs          write web/config.js (Vercel runs this on deploy)
//
// Values come from the real environment first, then .env.local, then .env.
// Everything written here is shipped to every visitor's browser, so only values
// that are safe to publish belong in it. A Supabase secret key is refused.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);

/** Parse a .env file: KEY=value lines, # comments, optional quotes. */
export function parseEnvFile(text) {
  const out = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!m) continue;
    let value = m[2].trim();
    const quoted = /^(["'])(.*)\1$/.exec(value);
    if (quoted) value = quoted[2];
    else value = value.replace(/\s+#.*$/, "");
    out[m[1]] = value;
  }
  return out;
}

/** The environment, with .env.local and .env filling in what is not already set. */
export function readEnv(env = process.env) {
  const merged = {};
  for (const name of [".env", ".env.local"]) {
    const file = new URL(name, ROOT);
    if (existsSync(file)) Object.assign(merged, parseEnvFile(readFileSync(file, "utf8")));
  }
  return { ...merged, ...Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== "")) };
}

function jwtRole(token) {
  const part = token.split(".")[1];
  if (!part) return null;
  try { return JSON.parse(Buffer.from(part, "base64url").toString("utf8")).role || null; }
  catch { return null; }
}

/** Check the values and return the public config object. Throws a readable Error. */
export function buildConfig(env) {
  const url = (env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (env.SUPABASE_ANON_KEY || env.SUPABASE_PUBLISHABLE_KEY || "").trim();   // Supabase uses both names
  if (url && !/^https:\/\/[A-Za-z0-9.-]+$/.test(url)) {
    throw new Error("SUPABASE_URL must look like https://your-project.supabase.co, with no path.");
  }
  if (key.startsWith("sb_secret_") || jwtRole(key) === "service_role") {
    throw new Error("SUPABASE_ANON_KEY holds a secret (service role) key. That key bypasses every security rule and must never be published. Use the anon (publishable) key.");
  }
  if (Boolean(url) !== Boolean(key)) {
    throw new Error("Set both SUPABASE_URL and SUPABASE_ANON_KEY, or neither.");
  }
  return { supabaseUrl: url, supabaseAnonKey: key };
}

export function renderConfig(env) {
  const config = buildConfig(env);
  return `// Written by tools/write-config.mjs from environment variables. Do not edit by hand.
// Everything here is public: it is sent to every visitor's browser.
export const CONFIG = ${JSON.stringify(config, null, 2)};
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const out = new URL("web/config.js", ROOT);
    writeFileSync(out, renderConfig(readEnv()));
    const { supabaseUrl } = buildConfig(readEnv());
    // The browser would silently block a project the security policy does not name.
    if (supabaseUrl && !readFileSync(new URL("vercel.json", ROOT), "utf8").includes(supabaseUrl)) throw new Error(`Add ${supabaseUrl} to connect-src in vercel.json, or browsers will block sign-in.`);
    console.log(`Wrote web/config.js (Supabase: ${supabaseUrl ? "configured for " + new URL(supabaseUrl).host : "not configured"}).`);
  } catch (err) {
    console.error("Config error: " + err.message);
    process.exit(1);
  }
}
