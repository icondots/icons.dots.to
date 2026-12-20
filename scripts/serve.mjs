import handle from "../api/icon.js";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const types = {
  ".zip": "application/zip",
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".txt": "text/plain",
};
export function serve(port = 0) {
  return http
    .createServer(async (req, res) => {
      try {
        let file = new URL(req.url, "http://localhost").pathname;
        if (file.startsWith("/i/") || file === "/api/icon")
          return handle(req, res);
        if (file === "/") file = "/index.html";
        if (
          !/^\/(svg\/|v[0-9.]+\/)?[a-zA-Z0-9.-]+$/.test(file) ||
          !types[extname(file)]
        )
          throw Error();
        const data = await readFile("dist/site" + file);
        res.writeHead(200, { "Content-Type": types[extname(file)] });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end();
      }
    })
    .listen(port, "127.0.0.1");
}
if (import.meta.main) {
  serve(4173);
  console.log("http://127.0.0.1:4173");
}
