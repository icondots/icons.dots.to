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
import { local, transitions } from "../site/motion.js";
import { svg, search, motions, families } from "../site/render.js";
const icons = JSON.parse(readFileSync("dist/site/icons.json"));
test("drawing motions cannot shadow shared, reserved or transition names", () => {
  const special = new Set([
    "Still",
    "Close",
    "Shake",
    "Spin",
    "Bounce",
    "Turn",
  ]);
  for (const family of families)
    for (const name of motions({ id: "fixture" }, family)) special.add(name);
  for (const [name] of [
    ...Object.values(transitions),
    ...Object.values(local),
  ]) {
    assert(!special.has(name), name);
    special.add(name);
  }
  assert(motions({ id: "fixture" }, "Line").includes("Iris"));
});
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
test("fixed inset geometry cuts through Ink and remains separate in Line", () => {
  const examples = icons.filter((i) => i.inset);
  assert(examples.length >= 10);
  for (const i of examples) {
    const ink = svg(i, { family: "Ink" });
    assert(ink.split("</mask>")[0].includes(i.inset));
    assert(!ink.split("</mask>")[1].includes(i.inset));
    const line = svg(i, { family: "Line", motion: local[i.id][0] });
    assert(line.includes('<path d="' + i.inset + '"/>'));
  }
});
test("articulated parts carry markings while stationary details stay fixed", () => {
  for (const id of [
    "kettle",
    "watering-can",
    "speedboat",
    "magic-hat",
    "toaster",
    "screen-reader",
  ]) {
    const icon = icons.find((i) => i.id === id);
    for (const family of ["Line", "Duet", "Ink"]) {
      const markup = svg(icon, { family, motion: local[id][0] });
      const stationary = markup
        .split("<path ")
        .find((p) => p.startsWith('d="' + icon.fine + '"'));
      assert(
        stationary && !stationary.split("/>")[0].includes("piece-line"),
        id,
      );
      if (family === "Duet") assert(stationary.includes("--dots-secondary"));
      assert(
        !svg(icon, { family, motion: local[id][0], size: 12 }).includes(
          icon.fine,
        ),
      );
    }
  }
  const car = icons.find((i) => i.id === "cable-car");
  for (const family of ["Line", "Duet", "Ink"]) {
    const markup = svg(car, { family, motion: "Glide" });
    assert.equal(
      markup.match(/class="piece-body"/g).length,
      family === "Ink" ? 1 : 2,
    );
    assert(!/<mask[^]*piece-body[^]*<\/mask>/.test(markup));
  }
});
test("Duet preserves secondary strokes during motion", () => {
  for (const [id, motion] of [
    ["loading-dots", "Gather"],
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
test("Gather moves the three dots while the Duet baseline stays put", () => {
  const icon = icons.find((i) => i.id === "loading-dots");
  for (const size of [12, 24, 48]) {
    const markup = svg(icon, { motion: "Gather", family: "Duet", size });
    const lines = markup
      .split("<path ")
      .filter((p) => p.split("/>")[0].includes('class="piece-line"'));
    assert.equal(lines.length, 2);
    assert(!lines[0].startsWith('d="' + icon.fine + '"'));
    assert(lines[1].split("/>")[0].includes("--dots-secondary"));
    assert.equal(markup.includes(icon.fine), size > 16);
    if (size > 16) {
      const base = markup
        .split("<path ")
        .find((p) => p.startsWith('d="' + icon.fine + '"'))
        .split("/>")[0];
      assert(base.includes("--dots-secondary") && !base.includes("piece-line"));
    }
  }
});
test("page folds stay fixed when the glyph inside a file moves", () => {
  for (const id of ["file-code", "file-audio"]) {
    const icon = icons.find((i) => i.id === id);
    for (const family of ["Line", "Duet"])
      for (const size of [12, 24, 48]) {
        const markup = svg(icon, { family, size, motion: local[id][0] });
        const paths = markup.split("<path ").map((p) => p.split("/>")[0]);
        const mark = paths.find((p) => p.includes('class="piece-mark"'));
        assert(mark.includes(size === 12 ? icon.micro : icon.mark));
        assert(!mark.includes(icon.etch));
        const fold = paths.find((p) => p.includes(icon.etch));
        assert.equal(!!fold, size === 48);
        if (fold && family === "Duet")
          assert(fold.includes("--dots-secondary"));
      }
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
    const missing = await fetch(host + "/i/missing.svg");
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get("content-type"), /^text\/plain/);
    const post = await fetch(host + "/i/bell.svg", { method: "POST" });
    assert.equal(post.status, 405);
    assert.equal(post.headers.get("allow"), "GET, HEAD");
    assert.match(
      await (await fetch(host + "/i/bell.svg?size=&weight=")).text(),
      /width="24".*stroke-width="1.75"/,
    );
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
    cli("add", "bell", "--out=assets/icons", "--label=a=b=c");
    assert.match(
      readFileSync(join(cwd, "assets/icons/bell.svg"), "utf8"),
      /aria-label="a=b=c"/,
    );
    const fails = (pattern, ...args) =>
      assert.throws(
        () => cli(...args),
        (e) => pattern.test(e.stderr),
      );
    fails(/already exists/, "add", "heart", "--out=assets/icons");
    writeFileSync(join(cwd, "empty.json"), "{}");
    fails(/Add an icons array/, "build", "empty.json", "--out=none");
    writeFileSync(join(cwd, "null.json"), "null");
    fails(/Add an icons array/, "build", "null.json", "--out=none");
    writeFileSync(
      join(cwd, "logout.tsx"),
      "import {LogIn, LogOut} from 'lucide-react'",
    );
    assert.match(
      cli("migrate", "logout.tsx"),
      /react\/login\.js';\nimport LogOut from .*\/logout\.js/,
    );
    const maskIds = [24, 64].map((size) => {
      const out = "mail-" + size;
      cli("add", "mail", "--family=Ink", "--size=" + size, "--out=" + out);
      return /<mask id="([^"]+)"/.exec(
        readFileSync(join(cwd, out, "mail.svg"), "utf8"),
      )[1];
    });
    assert.notEqual(maskIds[0], maskIds[1]);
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
    assert.equal(
      client.getServerVersion().version,
      JSON.parse(readFileSync("package.json")).version,
    );
    assert.equal((await client.listTools()).tools.length, 6);
    const call = async (name, args) =>
      (await client.callTool({ name, arguments: args })).content[0].text;
    assert.match(
      await call("render_icon", { id: "bell", options: { label: "Alert" } }),
      /aria-label="Alert"/,
    );
    // Separate requests, or server processes, may end up on the same page.
    const masks = [];
    for (const [name, args] of [
      ["render_icon", { id: "mail", options: { family: "Ink" } }],
      ["render_icon", { id: "clock", options: { family: "Ink" } }],
      [
        "compose_icons",
        { layers: [{ id: "mail", options: { family: "Ink" } }] },
      ],
    ])
      masks.push(
        /<mask id="(ddots[a-f0-9]{20})"/.exec(await call(name, args))[1],
      );
    assert.equal(new Set(masks).size, 3);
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
