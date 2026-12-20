import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { unzipSync } from "fflate";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { serve } from "../scripts/serve.mjs";
import { once } from "node:events";
import { local } from "../site/motion.js";
import { svg, search } from "../site/render.js";
const icons = JSON.parse(readFileSync("dist/site/icons.json"));
test("named motions target real geometry, search rankings", () => {
  for (const [id, [motion, role]] of Object.entries(local)) {
    const art = icons.find((i) => i.id === id);
    assert(
      svg(art, { motion }).includes('class="piece-' + role + '"'),
      id + " " + motion,
    );
  }
  for (const [q, expected] of [
    ["serach", "search"],
    ["corazón", "heart"],
    ["hjem", "home"],
  ])
    assert.equal(search(icons, q)[0].id, expected);
});
test("Duet preserves secondary strokes during motion", () => {
  for (const [id, motion] of [
    ["upload", "Send"],
    ["download", "Receive"],
    ["signal", "Connect"],
    ["plus", "Subtract"],
    ["menu", "Close"],
    ["arrow-left", "PointEast"],
  ]) {
    const i = icons.find((i) => i.id === id);
    const strokes = (m) =>
      svg(i, { family: "Duet", motion: m }).match(
        /stroke="var\(--dots-secondary/g,
      )?.length || 0;
    assert(strokes(motion) >= strokes("Still") && strokes(motion) > 0, id);
  }
});
test("custom image API", async () => {
  const server = serve();
  try {
    await once(server, "listening");
    const host = "http://127.0.0.1:" + server.address().port;
    const res = await fetch(
      host +
        "/i/bell.svg?family=Duet&size=72&color=%23ff00ff&label=%3Cscript%3E&motion=Ring",
    );
    assert.equal(res.status, 200);
    const xml = await res.text();
    assert.match(xml, /width="72".*dotsRing.*ff00ff/);
    assert(!xml.includes("script"));
    assert.equal((await fetch(host + "/i/missing.svg")).status, 404);
    assert.equal((await fetch(host + "/api/icon?icon=bell")).status, 200);
  } finally {
    server.close();
  }
});
test("CLI searches, renders, builds kits and proposes import changes", () => {
  const cwd = mkdtempSync(join(tmpdir(), "dots-cli-"));
  const cli = (...args) =>
    execFileSync(process.execPath, [resolve("dist/library/cli.mjs"), ...args], {
      cwd,
      encoding: "utf8",
    });
  try {
    assert.match(cli("search", "billing"), /receipt/);
    cli("init");
    cli("build");
    assert.match(
      readFileSync(join(cwd, "dots/heart.svg"), "utf8"),
      /fill-opacity/,
    );
    cli(
      "add",
      "bell",
      "--out=alerts",
      "--motion=Ring",
      "--label=Notifications",
    );
    assert.match(
      readFileSync(join(cwd, "alerts/bell.svg"), "utf8"),
      /aria-label="Notifications"/,
    );
    assert.match(
      readFileSync(join(cwd, "alerts/bell.svg"), "utf8"),
      /dotsRing/,
    );
    assert.match(cli("sprite", "sun", "bell"), /symbol id="bell"/);
    writeFileSync(
      join(cwd, "source.tsx"),
      "import {Bell, House as Logo} from 'lucide-react';const test = Logo;",
    );
    assert.match(
      cli("migrate", "source.tsx"),
      /import Logo from 'dots-to-icons\/react\/home.js';const test/,
    );
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
test("offline packages contain relative paths, notices and usable entry points", () => {
  for (const [name, entry] of Object.entries({
    library: "icons/heart.js",
    php: "svg/bell-line.svg",
    extension: "manifest.json",
    vscode: "extension.cjs",
    figma: "code.js",
    mcp: "mcp.mjs",
  })) {
    const files = unzipSync(readFileSync("dist/site/" + name + ".zip"));
    assert(files[entry] && files.LICENSE && files["LICENSE-ARTWORK"]);
    assert(
      Object.keys(files).every((k) => !k.startsWith("/") && !k.includes("..")),
    );
    if (name === "figma")
      assert(!new TextDecoder().decode(files[entry]).includes("__DRAWINGS__"));
  }
});
test("MCP protocol over stdio", async () => {
  const client = new Client({ name: "dots-check", version: "1" });
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [resolve("dist/mcp/mcp.mjs")],
      }),
    );
    assert.equal((await client.listTools()).tools.length, 6);
    const call = async (name, args) =>
      (await client.callTool({ name, arguments: args })).content[0].text;
    assert.match(
      await call("render_icon", { id: "bell", options: { label: "Alert" } }),
      /aria-label="Alert"/,
    );
    const multi = await call("compose_icons", {
      layers: [{ id: "bell" }, { id: "star" }],
      label: 'Read "next"',
    });
    assert.match(multi, /role="img" aria-label="Read &quot;next&quot;"/);
    assert.equal(multi.match(/aria-hidden="true"/g).length, 2);
    assert.match(await call("search_icons", { query: "search" }), /search/);
    assert.match(
      await call("render_icon", { id: "bell", options: { motion: "Ring" } }),
      /dotsRing/,
    );
    assert.match(
      await call("compose_icons", {
        layers: [{ id: "home" }, { id: "star", scale: 0.4 }],
      }),
      /scale\(0.4\)/,
    );
  } finally {
    await client.close();
  }
});
