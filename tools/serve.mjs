// Tiny static server for local preview: node tools/serve.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { readEnv, renderConfig } from "./write-config.mjs";

const root = fileURLToPath(new URL("../web/", import.meta.url));
const port = Number(process.argv[2]) || 4173;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml; charset=utf-8", ".md": "text/markdown; charset=utf-8" };

// The same security headers as production, so a policy that breaks a page breaks it here first.
const headers = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8")).headers[0].headers;

createServer(async (req, res) => {
  for (const h of headers) res.setHeader(h.key, h.value);
  let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  // App pages are all served by index.html, as vercel.json does in production.
  if (/^\/(home|plan|discover|tracker|proposals|calendar|outreach|github|assistant|profile|welcome)\/?$/.test(path)) path = "/index.html";
  if (path.endsWith("/")) path += "index.html";
  // Locally, config.js comes straight from .env, so the committed file is never touched.
  if (path === "/config.js") {
    try { res.writeHead(200, { "Content-Type": types[".js"], "Cache-Control": "no-store" }); res.end(renderConfig(readEnv())); }
    catch (err) { res.writeHead(500, { "Content-Type": "text/plain" }); res.end("Config error: " + err.message); }
    return;
  }
  try {
    // Clean URLs, as on Vercel: /orgs -> orgs/index.html, /orgs/x -> orgs/x.html
    let body;
    for (const candidate of extname(path) ? [path] : [path + ".html", path + "/index.html"]) {
      try { body = await readFile(join(root, candidate)); path = candidate; break; } catch { /* try next */ }
    }
    if (!body) throw new Error("not found");
    res.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream", "Cache-Control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
}).listen(port, () => console.log(`OrgScout preview on http://localhost:${port}`));
