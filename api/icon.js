import { readFileSync } from "node:fs";
import { join } from "node:path";
import { svg, normalize } from "../site/render.js";
let catalog;
export default function handle(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  );
  if (!["GET", "HEAD"].includes(req.method)) {
    res.statusCode = 405;
    res.setHeader("Allow", "GET, HEAD");
    res.end();
    return;
  }
  catalog ??= new Map(
    JSON.parse(
      readFileSync(join(process.cwd(), "dist/site/icons.json"), "utf8"),
    ).map((i) => [i.id, i]),
  );
  const url = new URL(req.url, "https://icons.dots.to");
  const params = Object.fromEntries(url.searchParams);
  const name =
    /^\/i\/([a-z-]+)\.svg$/.exec(url.pathname)?.[1] ??
    req.query?.icon ??
    params.icon;
  const icon = catalog.get(name);
  if (!icon) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Unknown icon");
    return;
  }
  const options = normalize(icon, params);
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
  res.end(
    req.method === "HEAD"
      ? undefined
      : svg(icon, { ...options, uid: icon.id, trigger: "auto" }),
  );
}
