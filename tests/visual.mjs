import { serve } from "../scripts/serve.mjs";
import { families } from "../site/design.js";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { once } from "node:events";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch(
  existsSync(chrome) ? { executablePath: chrome } : {},
);
const server = serve();
await once(server, "listening");
const host = "http://127.0.0.1:" + server.address().port;
mkdirSync("reports", { recursive: true });
try {
  const ctx = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  // Exercise the generated Figma panel without a Figma login or network.
  const offline = await browser.newContext({
    offline: true,
    viewport: { width: 320, height: 410 },
  });
  const panel = await offline.newPage();
  panel.setDefaultTimeout(5000);
  await panel.setContent(readFileSync("dist/figma/index.html", "utf8"));
  assert.equal(
    await panel.locator("main button svg").count(),
    JSON.parse(readFileSync("dist/site/icons.json")).length,
  );
  assert.equal(
    await panel.evaluate(() => document.documentElement.scrollWidth),
    320,
  );
  await panel.evaluate(() => {
    window.addEventListener("message", (e) => {
      if (e.data?.pluginMessage) window.insertedId = e.data.pluginMessage;
    });
  });
  await panel.fill("input", "no-result-for-this-phrase");
  assert.match(await panel.textContent("p"), /No results/);
  for (const q of ["SCREEN  reader", "screen-reader", "reader screen"]) {
    await panel.fill("input", q);
    assert.equal(
      await panel.locator("main button").first().getAttribute("aria-label"),
      "screen-reader",
    );
  }
  await panel.keyboard.press("Tab");
  await panel.keyboard.press("Enter");
  await panel.waitForFunction(() => window.insertedId === "screen-reader");
  await offline.close();
  const extension = await browser.newPage({
    viewport: { width: 312, height: 420 },
  });
  await extension.route("http://extension.test/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({ path: "dist/extension" + path });
  });
  await extension.goto("http://extension.test/index.html");
  await extension.waitForSelector("main button");
  for (const q of ["ARROW  right", "arrow-right", "right arrow "]) {
    await extension.fill("input", q);
    assert(
      await extension.locator('main button[aria-label="arrow-right"]').count(),
      q,
    );
  }
  await extension.fill("input", "no-result-for-this-phrase");
  assert.match(await extension.textContent("p"), /No results/);
  await extension.close();
  // Cutouts must survive pasting icons copied during separate visits.
  const copies = [];
  for (const id of ["mail", "clock"]) {
    const visit = await ctx.newPage();
    await visit.goto(host + "/?icon=" + id + "&family=Ink");
    await visit.waitForSelector("#art svg mask", { state: "attached" });
    await visit.click("#copy");
    await visit.getByText("Copied to clipboard").waitFor();
    copies.push(await visit.evaluate(() => navigator.clipboard.readText()));
    await visit.close();
  }
  assert.equal(
    new Set(copies.map((markup) => /<mask id="([^"]+)"/.exec(markup)[1])).size,
    2,
  );
  const p = await ctx.newPage(),
    errors = [];
  p.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(err);
  });
  p.setDefaultTimeout(7500);
  const sheets = [];
  const initialResources = new Set();
  p.on("request", (r) => {
    if (
      ["script", "stylesheet", "fetch", "document"].includes(r.resourceType())
    )
      initialResources.add(new URL(r.url()).pathname);
    if (r.url().includes("/drawing-")) sheets.push(r.url());
  });
  // A prior release cached at the bare script URL must never run here.
  await p.route("**/app.js", (route) => route.abort());
  await p.goto(host);
  await p.waitForSelector(".tile", { timeout: 4000 });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "reports/home.png" });
  assert.equal(sheets.length, 0);
  assert.deepEqual([...initialResources].sort(), [
    "/",
    "/app.js",
    "/explorer.json",
    "/style.css",
  ]);
  // A cached index or cached application may be older than the deployment.
  for (const oldApp of [false, true]) {
    const stale = await ctx.newPage();
    const outdated = JSON.parse(
      readFileSync("dist/site/explorer.json", "utf8"),
    );
    const revision = outdated.revision;
    outdated.revision = "old";
    const recovery = new Set();
    stale.on("request", (request) =>
      recovery.add(new URL(request.url()).pathname),
    );
    if (oldApp) {
      const bundle = readFileSync("dist/site/app.js", "utf8");
      await stale.route("**/app.js?v=*", (route) =>
        route.fulfill({
          contentType: "text/javascript",
          body: bundle.replace(revision, "old"),
        }),
      );
    } else
      await stale.route("**/explorer.json", (route) =>
        route.fulfill({ json: outdated }),
      );
    // Unversioned fallbacks can still be cached from an earlier release.
    await stale.route("**/motion.js", (route) =>
      route.fulfill({
        contentType: "text/javascript",
        body: "export const local = {}, presets = {};",
      }),
    );
    await stale.route("**/catalog.json", (route) =>
      route.fulfill({ json: { drawings: [], actions: {} } }),
    );
    await stale.goto(host + "/?icon=calendar-event&motion=EventStar");
    await stale.waitForSelector("#art svg .piece-mark", { timeout: 7500 });
    assert.equal(await stale.inputValue("#motion"), "EventStar");
    assert.equal(new URL(stale.url()).searchParams.get("motion"), "EventStar");
    assert(recovery.has("/recovery.json"));
    assert.equal(
      await stale.locator(".tile").count(),
      JSON.parse(readFileSync("dist/site/icons.json")).length,
    );
    await stale.close();
  }
  // A rollback may serve a revisionless index and only the older public files.
  const rollback = await ctx.newPage();
  const legacy = JSON.parse(readFileSync("dist/site/explorer.json", "utf8"));
  delete legacy.revision;
  await rollback.route("**/explorer.json", (route) =>
    route.fulfill({ json: legacy }),
  );
  await rollback.route("**/recovery.json", (route) =>
    route.fulfill({ status: 404 }),
  );
  const legacyIcons = JSON.parse(
    readFileSync("dist/site/icons.json", "utf8"),
  ).filter((i, index) => index < 128 || i.id === "screen-reader");
  await rollback.route("**/icons.json", (route) =>
    route.fulfill({ json: legacyIcons }),
  );
  await rollback.goto(host + "/?icon=screen-reader&motion=Narrate");
  await rollback.waitForSelector("#art svg .piece-line", { timeout: 7500 });
  assert.equal(await rollback.inputValue("#motion"), "Narrate");
  assert.equal(await rollback.locator(".tile").count(), legacyIcons.length);
  await rollback.close();
  const searchPage = await ctx.newPage();
  searchPage.setDefaultTimeout(7500);
  let queries = 0,
    releaseTerms;
  const pendingTerms = new Promise((resolve) => {
    releaseTerms = resolve;
  });
  await searchPage.route("**/synonyms-*.json", async (route) => {
    queries++;
    if (queries === 1)
      return route.fulfill({ status: 503, body: "Unavailable" });
    await pendingTerms;
    await route.continue();
  });
  await searchPage.goto(host + "/?icon=koala");
  await searchPage.waitForFunction(() =>
    document.querySelector("#meta").textContent.includes("eucalyptus"),
  );
  assert.equal(queries, 0);
  await searchPage.fill("#query", "photovoltaic");
  await searchPage.waitForSelector("#retry-terms");
  await searchPage.fill("#query", "solar-panel");
  await searchPage.locator(".tile").first().waitFor();
  assert.equal(queries, 1);
  assert.equal(
    await searchPage.locator(".tile span").first().textContent(),
    "Solar panel",
  );
  await searchPage.setViewportSize({ width: 900, height: 800 });
  await searchPage.click("#retry-terms");
  await searchPage.getByText("Searching…").waitFor();
  await searchPage.fill("#query", "eucalyptus");
  await searchPage.fill("#query", "photovoltaic");
  releaseTerms();
  await searchPage
    .getByRole("button", { name: "Solar panel", exact: true })
    .waitFor();
  assert.deepEqual(
    (await searchPage.locator(".tile span").allTextContents()).sort(),
    ["Solar panel", "Solar roof"],
  );
  assert.equal(await searchPage.isVisible("#partial"), false);
  await searchPage.fill("#query", "eucalyptus");
  await searchPage
    .locator("#gallery")
    .getByRole("button", { name: "Koala", exact: true })
    .waitFor();
  assert.equal(queries, 2);
  await searchPage.close();
  const slow = await ctx.newPage();
  await slow.setViewportSize({ width: 390, height: 820 });
  slow.setDefaultTimeout(9000);
  let held;
  await slow.route("**/synonyms-*.json", (route) => {
    held = route;
  });
  await slow.goto(host);
  assert.equal(await slow.evaluate(() => window.innerWidth), 390);
  await slow.waitForSelector(".tile");
  await slow.fill("#query", "snowflake");
  await slow.getByText("Searching…").waitFor();
  await slow.waitForSelector("#retry-terms");
  assert.equal(
    await slow.locator(".tile span").first().textContent(),
    "Snowflake",
  );
  await slow.fill("#query", "solar-panel");
  await held.continue();
  assert.equal(
    await slow.locator(".tile span").first().textContent(),
    "Solar panel",
  );
  assert.equal(await slow.isVisible("#search-progress"), false);
  await slow.close();
  const motionsPage = await ctx.newPage();
  motionsPage.setDefaultTimeout(7500);
  let downloads = 0;
  await motionsPage.route("**/effects-*.js*", (route) => {
    downloads++;
    if (downloads === 1)
      return route.fulfill({ status: 503, body: "Unavailable" });
    return route.continue();
  });
  await motionsPage.goto(host);
  await motionsPage.click("#filter");
  await motionsPage.selectOption("#effect", "Narrate");
  await motionsPage.waitForSelector(".tile svg");
  assert.equal(downloads, 0);
  await motionsPage.locator(".tile").first().click();
  await motionsPage
    .getByText("Could not load artwork. Select it to retry.")
    .waitFor();
  await motionsPage.locator(".tile").first().click();
  await motionsPage.waitForFunction(
    () => document.querySelector("#name").textContent === "Screen reader",
  );
  await motionsPage.selectOption("#motion", "Narrate");
  await motionsPage.waitForSelector("#art svg .piece-line");
  assert.equal(downloads, 2);
  assert(
    await motionsPage.evaluate(async () => {
      const { svg } = await import("/render.js");
      const i = (await (await fetch("/icons.json")).json()).find(
        (x) => x.id === "screen-reader",
      );
      const compare = document.createElement("div");
      compare.innerHTML = svg(i, {
        motion: "Narrate",
        color: "#fa521c",
        accent: "#266bef",
        label: i.name,
      });
      return (
        document.querySelector("#art svg").outerHTML ===
        compare.firstElementChild.outerHTML
      );
    }),
  );
  await motionsPage.close();
  const deferred = await ctx.newPage();
  let failed = false;
  await deferred.route("**/drawing-*.json", (route) => {
    if (failed) return route.continue();
    failed = true;
    return route.fulfill({ status: 503, body: "Unavailable" });
  });
  await deferred.goto(host);
  await deferred.fill("#query", "washing-machine");
  await deferred.waitForSelector(".tile i:text('Retry')");
  const retry = deferred.getByRole("button", {
    name: "Washing machine",
    exact: true,
  });
  assert.equal(await retry.getAttribute("aria-describedby"), "retry-preview");
  let resume;
  const paused = new Promise((resolve) => (resume = resolve));
  await deferred.route(
    "**/drawing-*.json",
    async (route) => {
      await paused;
      await route.continue();
    },
    { times: 1 },
  );
  const requested = deferred.waitForRequest("**/drawing-*.json");
  await retry.press("Enter");
  await requested;
  await deferred.keyboard.press("/");
  resume();
  await retry.locator("svg").waitFor();
  assert.equal(await retry.getAttribute("aria-describedby"), null);
  assert.equal(
    await deferred.evaluate(() => document.activeElement.id),
    "query",
  );
  assert.equal(await deferred.textContent("#name"), "Sun");
  await retry.click();
  await deferred.waitForFunction(
    () => document.querySelector("#name").textContent === "Washing machine",
  );
  await deferred.selectOption("#motion", "Wash");
  await deferred.waitForFunction(() => location.search.includes("motion=Wash"));
  const shared = deferred.url();
  failed = false;
  await deferred.reload();
  await deferred.waitForSelector("#unavailable[open]");
  assert.equal(deferred.url(), shared);
  await deferred.getByRole("button", { name: "Retry" }).click();
  await deferred.waitForSelector("#art svg .piece-mark");
  assert.equal(await deferred.inputValue("#motion"), "Wash");
  failed = false;
  await deferred.goto(host);
  const firstDeferred = deferred.locator('[data-icon-id="arrow-up-right"]');
  const sameSheet = deferred.locator('[data-icon-id="percent"]');
  await firstDeferred.scrollIntoViewIfNeeded();
  await firstDeferred.locator("i:text('Retry')").waitFor();
  await sameSheet.scrollIntoViewIfNeeded();
  await sameSheet.locator("svg").waitFor();
  await firstDeferred.scrollIntoViewIfNeeded();
  await firstDeferred.locator("svg").waitFor();
  assert.equal(await firstDeferred.getAttribute("aria-describedby"), null);
  await deferred.close();
  const audit = await new AxeBuilder({ page: p }).analyze();
  for (const x of audit.violations)
    console.log(x.id, x.nodes[0].target, x.nodes[0].failureSummary);
  assert.deepEqual(
    audit.violations.map((v) => v.id),
    [],
  );
  const tiles = p.locator(".tile");
  await tiles.first().focus();
  await p.keyboard.press("Enter");
  assert.equal(await p.evaluate(() => document.activeElement.id), "panel");
  await p.keyboard.press("Escape");
  assert(await tiles.first().evaluate((b) => b === document.activeElement));
  for (const [id, family, motion] of [
    ["menu", "Duet", "Close"],
    ["user-add", "Sketch", "Still"],
    ["user-add", "Sticker", "Still"],
  ]) {
    await p.fill("#query", id);
    await tiles.first().click();
    await p.selectOption("#family", family);
    await p.selectOption("#motion", motion);
    assert(await p.isVisible("#accent"), id + " " + family);
  }
  await p.click("#restore");
  await p.fill("#query", "loader");
  await tiles.first().click();
  await p.selectOption("#family", "Duet");
  assert(await p.isVisible("#accent"));
  await p.selectOption("#detail", "Micro");
  assert(!(await p.isVisible("#accent")));
  await p.selectOption("#detail", "Auto");
  await p.locator("#size").fill("1");
  assert(!(await p.isVisible("#accent")));
  await p.click("#restore");
  await p.fill("#query", "");
  await p.keyboard.press("Tab");
  await p.keyboard.press("/");
  await p.keyboard.type("magnifier");
  assert.deepEqual((await tiles.locator("span").allTextContents()).sort(), [
    "Search",
    "Smart search",
    "Zoom selection",
  ]);
  await p
    .locator("#gallery")
    .getByRole("button", { name: "Search", exact: true })
    .click();
  await p.click("#filter");
  await p.selectOption("#cat", "Time");
  assert.equal(await tiles.count(), 0);
  await p.click("#reset");
  await p.click("#filter");
  await p.click("#fav");
  await p.click('button[title="Favorites"]');
  assert.equal(await tiles.count(), 1);
  await p.click('button[title="All icons"]');
  assert.equal(
    await tiles.count(),
    JSON.parse(readFileSync("dist/site/icons.json")).length,
  );
  // Limit accessible-name computation to the matching buttons on slower runners.
  await p.fill("#query", "sun");
  await p
    .locator("#gallery")
    .getByRole("button", { name: "Sun", exact: true })
    .click();
  const styles = p.locator("#styles button");
  assert.deepEqual(await styles.allTextContents(), families);
  assert.equal(await p.locator("#allStyles").count(), 0);
  const activeStyle = p.locator('#styles [aria-pressed="true"]');
  for (const family of families) {
    await p.locator(`#styles button[title="${family}"]`).press("Enter");
    assert.equal(await activeStyle.textContent(), family);
    assert.equal(await p.inputValue("#family"), family);
    assert.equal(new URL(p.url()).searchParams.get("family"), family);
  }
  await p.selectOption("#family", "Duet");
  assert.equal(await activeStyle.textContent(), "Duet");
  await p.selectOption("#detail", "Detailed");
  await p.locator("#size").fill("6");
  await p.locator("#weight").fill("2");
  await p.click("#swatches button:nth-child(3)");
  await p.selectOption("#motion", "Spin");
  await p.click("#timing summary");
  await p.selectOption("#loops", "infinite");
  const running = () =>
    p
      .locator("#art")
      .evaluate((el) =>
        el.getAnimations({ subtree: true }).map((a) => a.playState),
      );
  assert.deepEqual(await running(), ["running"]);
  await p.click("#pause");
  assert.deepEqual(await running(), ["paused"]);
  await p.click("#play");
  await p.check("#reduce");
  assert.deepEqual(await running(), []);
  await p.uncheck("#reduce");
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert.deepEqual(await running(), []);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.click("#copy");
  await p.waitForSelector("#status:not(:empty)");
  const clip = () => p.evaluate(() => navigator.clipboard.readText());
  const markup = await clip();
  assert.match(markup, /width="64".*stroke-width="2".*dotsSpin.*#eb4385/);
  const download = p.waitForEvent("download");
  await p.click("#download");
  assert.equal(readFileSync(await (await download).path(), "utf8"), markup);
  await p.click("#share");
  await p.waitForFunction(
    async () => (await navigator.clipboard.readText()) === location.href,
  );
  await p.reload();
  assert.equal(await p.inputValue("#motion"), "Spin");
  await p.click("#code");
  for (const opt of [
    "React",
    "Vue",
    "TypeScript",
    "Image",
    "CSS mask",
    "Sprite",
  ]) {
    await p.selectOption("#format", opt);
    assert.match(await p.inputValue("textarea"), /sun/);
  }
  await p.keyboard.press("Escape");
  await p.click("#restore");
  for (const width of [1440, 1024, 801, 768, 428, 375, 320]) {
    await p.setViewportSize({ width, height: 844 });
    assert(
      await styles.evaluateAll((buttons) =>
        buttons.every(
          (b) => b.clientWidth > 0 && b.scrollWidth <= b.clientWidth,
        ),
      ),
      `Style labels must fit at ${width}px`,
    );
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width === 375) {
      await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({ path: "reports/mobile.png" });
      await tiles.first().click();
      await p.screenshot({ path: "reports/panel.png" });
      const shared = p.url();
      await p.keyboard.press("Escape");
      await p.reload();
      await p.waitForSelector(".tile");
      assert(!(await p.isVisible("#panel")));
      await p.goto(shared);
      await p.waitForSelector("#back");
      await p.click("#back");
    }
  }
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.click("#share");
  await p.waitForFunction(
    async () =>
      location.search.includes("icon=sun") &&
      (await navigator.clipboard.readText()) === location.href,
  );
  await p.click("#theme");
  await p.click("#styles button:nth-child(2)");
  await p.screenshot({ path: "reports/dark.png" });
  assert.deepEqual(
    (await new AxeBuilder({ page: p }).analyze()).violations.map((x) => x.id),
    [],
  );
  await p.click("#styles button:nth-child(1)");
  await p.selectOption("#motion", "Pulse");
  await p.selectOption("#trigger", "hover");
  await p.hover("#art svg");
  assert.deepEqual(await running(), ["running"]);
  await p.hover("#query");
  assert.deepEqual(await running(), []);
  if (!(await p.isVisible("#pause"))) await p.click("#timing summary");
  await p.click("#play");
  await p.waitForSelector("#art .dotsPulsehover", { state: "attached" });
  await p.hover("#art");
  assert.deepEqual(await running(), ["running"]);
  await p.hover("#query");
  await p.click("#pause");
  await p.hover("#art");
  assert.deepEqual(await running(), ["paused"]);
  await p.click("#pause");
  await p.focus("#art");
  await p.keyboard.press("Enter");
  assert.deepEqual(await running(), ["running"]);
  await p.selectOption("#trigger", "auto");
  await p.selectOption("#motion", "Still");
  assert.deepEqual(await running(), []);
  const accessibility = await p.locator("#panel").ariaSnapshot();
  assert(
    accessibility.includes('button "Copy SVG"') &&
      accessibility.includes('combobox "Detail"'),
  );
  const retina = await browser.newPage({ deviceScaleFactor: 2 });
  await retina.goto(host);
  await retina.waitForSelector(".tile");
  await retina.locator("#canvas").screenshot({ path: "reports/2x.png" });
  await retina.close();
  for (const path of [
    "sprite.svg",
    "mask.css",
    "svg/bell-ink.svg",
    "social.png",
    "mark.svg",
  ])
    assert((await p.request.get(host + "/" + path)).ok());
  // Isolate destructive contact sheet rendering from the library's responsive UI.
  await p.route("**/sheets.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><link rel="stylesheet" href="/style.css"><body></body>',
    }),
  );
  await p.goto(host + "/sheets.html");
  const data = await p.evaluate(async () => {
    const icons = await (await fetch("icons.json")).json();
    const { svg, families, sizes, motions } = await import("/render.js");
    let failures = [];
    for (const motion of ["Appear", "Draw"]) {
      for (const direction of ["reverse", "alternate"]) {
        const el = document.createElement("div");
        el.innerHTML = svg(icons[1], {
          motion,
          direction,
          loops: direction === "alternate" ? 2 : 1,
        });
        document.body.append(el);
        const [animation] = el.getAnimations({ subtree: true });
        animation.finish();
        const style = getComputedStyle(el.querySelector("g g"));
        if (style.opacity !== "1" || parseFloat(style.strokeDashoffset) !== 0)
          failures.push(motion + " " + direction + " hidden after playback");
        el.remove();
      }
    }
    const { local } = await import("/motion.js");
    // Guards and grips should stay attached to their blades at impact.
    const swords = icons.find((i) => i.id === "crossed-swords");
    for (const family of ["Line", "Duet", "Ink"]) {
      const holder = document.createElement("div");
      holder.innerHTML = svg(swords, { family, motion: "SwordClash" });
      document.body.append(holder);
      const paths = [...holder.querySelectorAll("path")];
      for (const path of paths) {
        const [animation] = path.getAnimations();
        if (!animation) throw Error(family + " has stationary sword geometry");
        animation.pause();
        animation.currentTime = animation.effect.getTiming().duration * 0.32;
      }
      const first = paths[0].getCTM();
      const keys = ["a", "b", "c", "d", "e", "f"];
      if (
        paths.some((path) => {
          const matrix = path.getCTM();
          return keys.some((k) => Math.abs(matrix[k] - first[k]) > 1e-6);
        })
      )
        failures.push(family + " sword paths separated");
      holder.remove();
    }
    // A turn that ends early can rewind to zero during the final frames.
    for (const id of [
      "cinnamon-roll",
      "lollipop",
      "spinner-orbit",
      "spinner-bars",
      "loading-blocks",
      "loading-ring",
      "die-twenty",
      "poker-chip",
      "game-disc",
      "portal",
    ]) {
      const [motion, part] = local[id];
      const holder = document.createElement("div");
      holder.innerHTML = svg(
        icons.find((i) => i.id === id),
        { motion, speed: 10000, ease: "linear" },
      );
      document.body.append(holder);
      const path = holder.querySelector(".piece-" + part);
      const [animation] = path.getAnimations();
      animation.pause();
      animation.effect.updateTiming({ fill: "both" });
      const duration = animation.effect.getTiming().duration;
      let previous = -Infinity;
      for (let step = 950; step <= 1000; step++) {
        animation.currentTime = (duration * step) / 1000;
        const { a, b } = path.getCTM();
        const angle = Math.atan2(b, a);
        if (angle < previous - 0.001 || Math.abs(angle) > Math.PI / 2) {
          failures.push(id + " rewound at " + step + "/1000");
          break;
        }
        previous = angle;
      }
      holder.remove();
    }
    // A transform can change while a symmetric icon looks stationary.
    // Compare the rendered stroke at Micro sizes before and during rotation.
    for (const id of ["vinyl-player", "desktop-tower"]) {
      const i = icons.find((icon) => icon.id === id);
      for (const size of [12, 16]) {
        const holder = document.createElement("div");
        holder.innerHTML = svg(i, { size, motion: local[id][0] });
        document.body.append(holder);
        const piece = holder.querySelector(".piece-mark");
        const [animation] = piece.getAnimations();
        animation.pause();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.lineWidth = parseFloat(getComputedStyle(piece).strokeWidth);
        ctx.lineCap = ctx.lineJoin = "round";
        function snapshot(f) {
          animation.currentTime = f * animation.effect.getTiming().duration;
          ctx.resetTransform();
          ctx.clearRect(0, 0, size, size);
          ctx.setTransform(piece.getCTM());
          ctx.stroke(new Path2D(piece.getAttribute("d")));
          return ctx.getImageData(0, 0, size, size).data;
        }
        const start = snapshot(0),
          peak = snapshot(animation.effect.getKeyframes()[1].computedOffset);
        const changed = start.reduce(
          (sum, v, index) => sum + Math.abs(v - peak[index]),
          0,
        );
        if (changed < 255) failures.push(id + " stationary at " + size + "px");
        holder.remove();
      }
    }
    for (const i of icons.filter((i) => local[i.id]?.[3])) {
      const [motion, part] = local[i.id];
      const holder = document.createElement("div");
      holder.innerHTML = svg(i, {
        family: "Line",
        motion,
        size: 24,
        weight: 2.25,
      });
      document.body.append(holder);
      const path = holder.querySelector(".piece-" + part);
      const [animation] = path.getAnimations();
      animation.pause();
      animation.effect.updateTiming({ fill: "both" });
      const states = new Set();
      const points = [];
      const length = path.getTotalLength();
      for (let j = 0; j <= 250; j++)
        points.push(path.getPointAtLength((j * length) / 250));
      const fractions = new Set([
        ...animation.effect.getKeyframes().map((k) => k.computedOffset),
        ...Array.from({ length: 21 }, (_, j) => j / 20),
      ]);
      for (const f of fractions) {
        animation.currentTime = f * animation.effect.getTiming().duration;
        const style = getComputedStyle(path);
        states.add(style.transform + style.opacity);
        const m = path.getCTM();
        if (+style.opacity < 0.01) continue;
        const rx = 1.125 * Math.hypot(m.a, m.c),
          ry = 1.125 * Math.hypot(m.b, m.d);
        if (
          points.some((p) => {
            const { x, y } = p.matrixTransform(m);
            return (
              x - rx < -0.01 ||
              y - ry < -0.01 ||
              x + rx > 24.01 ||
              y + ry > 24.01
            );
          })
        ) {
          failures.push(i.id + " clips at " + f);
          break;
        }
      }
      if (states.size < 2) failures.push(i.id + " missing motion");
      holder.remove();
    }
    const parser = new DOMParser();
    for (const i of icons)
      for (const family of families) {
        // Parse every option, amortizing DOMParser overhead across each family.
        const xml = motions(i, family)
          .map((motion) => svg(i, { motion, family }))
          .join("");
        const doc = parser.parseFromString(
          '<svg xmlns="http://www.w3.org/2000/svg">' + xml + "</svg>",
          "image/svg+xml",
        );
        if (doc.querySelector("parsererror")) failures.push(i.id + family);
      }
    document.body.innerHTML =
      '<section id="sheet" style="padding:10px;display:grid;grid-template-columns:repeat(10,1fr);gap:10px"></section>';
    let sheets = [];
    for (const family of families) {
      const sheet = document.querySelector("#sheet");
      sheet.innerHTML = icons
        .map(
          (i) =>
            '<div style="display:flex;align-items:center;gap:4px">' +
            [12, 16, 24, 40]
              .map((size) => svg(i, { family, size, accent: "#3882f6" }))
              .join("") +
            "</div>",
        )
        .join("");
      for (const el of sheet.querySelectorAll("svg")) {
        const { x, y, width, height } = el.getBBox();
        if (
          (!width && !height) ||
          x < 0 ||
          y < 0 ||
          x + width > 24 ||
          y + height > 24
        )
          failures.push(
            family +
              " " +
              x +
              " " +
              y +
              " " +
              width +
              " " +
              height +
              " " +
              el.outerHTML.slice(-70),
          );
      }
      sheets.push(sheet.innerHTML);
    }
    // Rotational bounds include the round pen. A point's radius is its maximum projection.
    for (const i of icons.filter((x) => motions(x, "Line").includes("Spin"))) {
      for (const family of families) {
        const holder = document.createElement("div");
        holder.innerHTML = svg(i, { family, weight: 2.25, detail: "Detailed" });
        document.body.append(holder);
        const pen =
          Number(holder.firstElementChild.getAttribute("stroke-width")) / 2;
        for (const path of holder.querySelectorAll("path")) {
          for (
            let offset = 0;
            offset <= path.getTotalLength();
            offset += 0.05
          ) {
            const pt = path.getPointAtLength(offset);
            if (Math.hypot(pt.x - 12, pt.y - 12) + pen > 12.01) {
              failures.push(i.id + " clips in " + family);
              break;
            }
          }
        }
        holder.remove();
      }
    }
    return { failures, sheets };
  });
  assert.deepEqual(data.failures, []);
  for (const [i, sheet] of data.sheets.entries()) {
    await p.evaluate(
      ({ sheet, i }) => {
        document.documentElement.classList.toggle("dark", i === 2);
        document.querySelector("#sheet").innerHTML = sheet;
      },
      { sheet, i },
    );
    await p
      .locator("#sheet")
      .screenshot({ path: "reports/sheet" + i + ".png" });
  }
  assert.deepEqual(errors, []);
  console.log(
    "Interaction, clipboard, downloads, responsive layouts, accessibility, motion, SVG parsing and contact sheets passed",
  );
} finally {
  await browser.close();
  server.close();
}
