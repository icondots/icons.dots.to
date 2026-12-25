import { serve } from "../scripts/serve.mjs";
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
  const p = await ctx.newPage(),
    errors = [];
  p.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(err);
  });
  p.setDefaultTimeout(7500);
  await p.goto(host + "/studio.html");
  await p.waitForSelector("#object svg");
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: "reports/studio.png" });
  // A horizontal stroke has a zero-height object bounding box. Verify painted pixels.
  await p.evaluate(async () => {
    const { svg } = await import("/render.js");
    const { raster } = await import("/export.js");
    const all = await (await fetch("/icons.json")).json();
    for (const minus of all.filter((i) => ["minus", "plus"].includes(i.id)))
      for (const options of [
        { family: "Glass" },
        { family: "Sketch" },
        { paint: "Linear" },
        { paint: "Radial" },
      ]) {
        const png = await raster(svg(minus, options), 48);
        const image = await createImageBitmap(png);
        const ctx = new OffscreenCanvas(48, 48).getContext("2d");
        ctx.drawImage(image, 0, 0);
        image.close();
        for (const [x, y] of minus.id === "plus"
          ? [
              [10, 24],
              [24, 10],
            ]
          : [[10, 24]]) {
          if (
            !ctx
              .getImageData(x - 3, y - 3, 6, 6)
              .data.some((n, k) => k % 4 === 3 && n > 100)
          )
            throw Error("Invisible stroke " + JSON.stringify(options));
        }
      }
  });
  const check = async () => {
    const report = await new AxeBuilder({ page: p }).analyze();
    assert.deepEqual(
      report.violations.map((v) => [
        v.id,
        v.nodes[0].target,
        v.nodes[0].failureSummary,
      ]),
      [],
    );
  };
  await check();
  const tab = (s) =>
    p.getByRole("button", { name: s, exact: true }).first().click();
  await p.focus('#picks button[title="Flower"]');
  await p.keyboard.press("Enter");
  assert.equal(await p.evaluate(() => document.activeElement.title), "Flower");
  await p.fill("#alpha", "10");
  await p.press("#alpha", "Tab");
  assert.equal(await p.textContent("#contrast"), "Check actual contrast");
  await p.fill("#alpha", "100");
  await p.press("#alpha", "Tab");
  await p.selectOption("#family", "Pop");
  await p.fill("#badge", "42");
  await p.press("#badge", "Tab");
  await p.click("#add");
  assert.equal(await p.locator("#stack .row").count(), 2);
  await p.selectOption("#ground", "Grid");
  await p.fill("#x", "5");
  await p.press("#x", "Tab");
  await p.click("#undo");
  // Clicking the canvas without dragging keeps redo available.
  await p.click("#board");
  assert.equal(await p.inputValue("#x"), "6");
  assert(await p.isEnabled("#redo"));
  await p.click("#redo");
  assert.equal(await p.inputValue("#x"), "5");
  const board = await p.locator("#board").boundingBox();
  const middle = [board.x + board.width / 2, board.y + board.height / 2];
  await p.mouse.move(...middle);
  await p.mouse.down();
  await p.mouse.move(middle[0] + 30, middle[1], { steps: 5 });
  await p.mouse.up();
  assert.equal(await p.inputValue("#x"), "9");
  await p.click("#undo");
  assert.equal(await p.inputValue("#x"), "5");
  // A one-pixel wobble does not snap a typed fraction or add a step.
  await p.fill("#x", "1.5");
  await p.press("#x", "Tab");
  await p.mouse.move(...middle);
  await p.mouse.down();
  await p.mouse.move(middle[0] + 1, middle[1]);
  await p.mouse.up();
  assert.equal(await p.inputValue("#x"), "1.5");
  await p.click("#undo");
  assert.equal(await p.inputValue("#x"), "5");
  await p.fill("#find", "no-result-for-this-phrase");
  assert.match(await p.textContent("#picks"), /No matching drawings/);
  await p.fill("#find", "");
  await p.click("#link");
  await p.waitForFunction(async () =>
    (await navigator.clipboard.readText()).includes("/studio.html#"),
  );
  const url = await p.evaluate(() => navigator.clipboard.readText());
  await p.goto(host + "/");
  await p.goto(url);
  await p.waitForSelector("#object svg");
  assert.equal(await p.locator("#object text").textContent(), "42");
  const goToShare = async (data) =>
    p.goto(host + "/studio.html#" + encodeURIComponent(JSON.stringify(data)));
  await goToShare({
    layers: [
      { id: "star", options: { motion: "Pulse", delay: 100, speed: 200 } },
      { id: "heart", options: { motion: "Fade", speed: 1000 } },
    ],
  });
  await p.waitForFunction(
    () => document.querySelector("#title").textContent === "Star",
  );
  await tab("Motion");
  await p.fill("#time", "50");
  assert.deepEqual(
    await p
      .locator("#object")
      .evaluate((el) =>
        el.getAnimations({ subtree: true }).map((a) => a.currentTime),
      ),
    [200, 200],
  );
  await p.click("#hold");
  await goToShare({
    layers: [
      {
        id: "bell",
        options: {
          trigger: "hover",
          motion: "Ring",
          speed: 150,
          loops: "infinite",
        },
      },
    ],
  });
  await p.waitForFunction(
    () => document.querySelector("#title").textContent === "Bell",
  );
  await tab("Motion");
  await p.click("#replay");
  await p.waitForSelector("#object svg.dots-replay", { state: "detached" });
  await p.hover("#object svg");
  await p.waitForFunction(
    () =>
      document.querySelector("#object").getAnimations({ subtree: true })
        .length > 0,
  );
  await p.hover("#hold");
  await p.waitForFunction(
    () =>
      document.querySelector("#object").getAnimations({ subtree: true })
        .length === 0,
  );
  await goToShare({ kit: [[{ id: "heart" }]] });
  await p.waitForSelector("#Kits:not([hidden])");
  assert.equal(await p.textContent("#title"), "Heart");
  await p.click("#keep");
  await p.waitForFunction(() => !location.hash);
  await p.reload();
  await p.waitForSelector("#Kits:not([hidden])");
  assert.equal(await p.locator("#members .row").count(), 2);
  assert.equal(await p.locator("#kit option").count(), 2);
  await tab("Export");
  await p.selectOption("#format", "HTML");
  await p.fill("#actionName", 'Send "now"');
  assert.match(
    await p.inputValue("#source"),
    /<button type="button" aria-label="Send &quot;now&quot;">/,
  );
  await p.selectOption("#format", "SVG");
  await p.goto(url);
  await p.waitForSelector("#object text");
  await tab("Motion");
  await p.selectOption("#motion", "Pulse");
  await p.selectOption("#loops", "infinite");
  await p.click("#hold");
  await tab("Design");
  assert.equal(
    await p
      .locator("#object")
      .evaluate((el) => el.getAnimations({ subtree: true })[0].playState),
    "paused",
  );
  await tab("Motion");
  await p.click("#hold");
  await p.selectOption("#loops", "1");
  await p.locator("#time").fill("48");
  await p.screenshot({ path: "reports/scrub.png" });
  await p.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await p
      .locator("#object")
      .evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  await p.screenshot({ path: "reports/reduced.png" });
  await tab("Kits");
  await p.selectOption("#pack", "Developer");
  await p.click("#keep");
  assert.equal(await p.locator("#members .row").count(), 11);
  const get = async (sel) => {
    const promise = p.waitForEvent("download");
    await p.click(sel);
    return readFileSync(await (await promise).path());
  };
  const { unzipSync } = await import("fflate");
  const kit = unzipSync(await get("#zip"));
  assert.equal(Object.keys(kit).length, 16);
  await tab("Play");
  assert.equal(await p.locator("#compare button").count(), 12);
  await tab("Match");
  await p.click("#match");
  await p.getByText("Sketch a shape or choose an image first").waitFor();
  assert.equal(await p.locator("#hits button").count(), 0);
  // Compare rendered samples against the complete index, including a
  // drawing at the end of the catalog, on cold and warm caches.
  const lastDrawing = Object.keys(
    JSON.parse(readFileSync("catalog.json", "utf8")),
  ).at(-1);
  for (const id of [
    "observatory",
    "screen-reader",
    "sun",
    "integral",
    lastDrawing,
  ]) {
    const name = await p.evaluate(async (id) => {
      const { svg } = await import("/render.js");
      const { raster } = await import("/export.js");
      const all = await (await fetch("/icons.json")).json();
      const icon = all.find((i) => i.id === id);
      const sample = await createImageBitmap(
        await raster(svg(icon, { size: 64, color: "#000000" }), 64),
      );
      document.querySelector("#wipe").click();
      document
        .querySelector("#sketch")
        .getContext("2d")
        .drawImage(sample, 0, 0, 192, 192);
      sample.close();
      return icon.name;
    }, id);
    await p.click("#match");
    await p.waitForSelector("#hits button");
    assert.equal(await p.locator("#hits button").count(), 14);
    assert.equal(
      await p.locator("#hits button").first().getAttribute("aria-label"),
      name,
    );
  }
  await tab("Export");
  for (const [format, magic] of [
    ["PNG", "89504e47"],
    ["ICO", "00000100"],
    ["WebP", "52494646"],
  ]) {
    await p.selectOption("#format", format);
    assert.equal((await get("#export")).subarray(0, 4).toString("hex"), magic);
  }
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await p.selectOption("#format", "APNG");
  const animation = await get("#export");
  assert(animation.includes("acTL") && animation.includes("fdAT"));
  await p.selectOption("#format", "PNG frames");
  const sequence = Object.values(unzipSync(await get("#export")));
  assert(
    sequence.length > 5 &&
      !Buffer.from(sequence[0]).equals(Buffer.from(sequence[5])),
  );
  await p.selectOption("#format", "Lottie");
  const lottie = JSON.parse(await get("#export"));
  assert(
    lottie.assets[0].p.startsWith("data:image/png;base64,") &&
      lottie.layers.length === sequence.length,
  );
  if (
    await p.evaluate(() =>
      globalThis.MediaRecorder?.isTypeSupported("video/webm"),
    )
  ) {
    await p.selectOption("#format", "WebM");
    const webm = await get("#export");
    assert.equal(webm.subarray(0, 4).toString("hex"), "1a45dfa3");
    assert(
      await p.evaluate(async (bytes) => {
        const video = document.createElement("video");
        video.src = URL.createObjectURL(
          new Blob([Uint8Array.from(bytes)], { type: "video/webm" }),
        );
        return new Promise((resolve) => {
          video.onloadeddata = () => resolve(video.videoWidth > 0);
          video.onerror = () => resolve(false);
        });
      }, Array.from(webm)),
    );
  }
  const reveal = await p.evaluate(async () => {
    const { sequence } = await import("/frames.js");
    const { svg } = await import("/render.js");
    const bell = (await (await fetch("/icons.json")).json()).find(
      (i) => i.id === "bell",
    );
    return Array.from(
      await sequence(
        svg(bell, { motion: "Reveal", delay: 5000, speed: 120 }),
        48,
        true,
      ),
    );
  });
  const samples = Object.values(unzipSync(Uint8Array.from(reveal)));
  assert(samples.length >= 6);
  const opacity = await p.evaluate(
    async (bytes) => {
      const im = await createImageBitmap(
        new Blob([Uint8Array.from(bytes)], { type: "image/png" }),
      );
      const ctx = new OffscreenCanvas(48, 48).getContext("2d");
      ctx.drawImage(im, 0, 0);
      im.close();
      return Math.max(
        ...ctx.getImageData(0, 0, 48, 48).data.filter((_, k) => k % 4 === 3),
      );
    },
    Array.from(samples.at(-1)),
  );
  assert.equal(opacity, 255);
  await p.evaluate(async () => {
    const { sequence } = await import("/frames.js");
    const { svg } = await import("/render.js");
    const bell = (await (await fetch("/icons.json")).json()).find(
      (i) => i.id === "bell",
    );
    const el = document.body.appendChild(document.createElement("div"));
    for (const motion of ["Wipe", "Sweep", "Curtain"]) {
      el.innerHTML = svg(bell, { motion, speed: 1000, ease: "linear" });
      const anim = el.getAnimations({ subtree: true })[0];
      anim.pause();
      anim.currentTime = 500;
      const value = getComputedStyle(anim.effect.target).clipPath;
      if (!value.includes(motion === "Curtain" ? "25%" : "50%"))
        throw Error(motion + value);
    }
    el.remove();
    const file = await sequence(
      svg(bell, { motion: "Reveal", direction: "reverse", speed: 200 }),
      48,
      "Lottie",
    );
    const data = JSON.parse(await file.text());
    const im = new Image();
    im.src = data.assets.at(-1).p;
    await im.decode();
    const ctx = new OffscreenCanvas(48, 48).getContext("2d");
    ctx.drawImage(im, 0, 0);
    if (ctx.getImageData(0, 0, 48, 48).data.some((v) => v !== 0))
      throw Error("Reverse Reveal must finish transparent");
  });
  await p.selectOption("#format", "JSON");
  const drawing = await get("#export");
  await tab("Kits");
  await p.setInputFiles("#importKit", {
    name: "drawing.json",
    mimeType: "application/json",
    buffer: drawing,
  });
  await p.waitForSelector("#stack .row");
  assert.equal(await p.locator("#stack .row").count(), 2);
  await tab("Export");
  assert.deepEqual(
    JSON.parse(await p.inputValue("#source")),
    JSON.parse(drawing),
  );
  const exports = [];
  for (const id of ["heart", "star"]) {
    await goToShare({ layers: [{ id, options: { family: "Glass" } }] });
    await p.waitForFunction(
      (id) => document.querySelector("#title").textContent.toLowerCase() === id,
      id,
    );
    await tab("Export");
    await p.selectOption("#format", "SVG");
    exports.push(await p.inputValue("#source"));
  }
  assert(
    await p.evaluate((items) => {
      const temp = document.createElement("div");
      temp.innerHTML = items.join("");
      const ids = [...temp.querySelectorAll("linearGradient")].map((e) => e.id);
      return (
        new Set(ids).size === 2 &&
        items.every((item, i) => item.includes("url(#" + ids[i] + ")"))
      );
    }, exports),
  );
  await tab("Gallery");
  await p.waitForSelector("#showcase button");
  assert.equal(await p.locator("#showcase button").count(), 12);
  await p.locator("#showcase button").first().click();
  assert.equal(await p.textContent("#title"), "Cloud");
  await p.click("#undo");
  await p.setViewportSize({ width: 375, height: 812 });
  for (const name of [
    "Design",
    "Layers",
    "Match",
    "Kits",
    "Gallery",
    "Motion",
    "Export",
    "Play",
  ]) {
    await tab(name);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " overflow",
    );
  }
  await p.screenshot({ path: "reports/studio-mobile.png" });
  const second = await ctx.newPage();
  await second.goto(host + "/studio.html");
  await second.waitForSelector("#object svg");
  await tab("Kits");
  await p.selectOption("#pack", "Arcade");
  await p.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("dots-kits")).at(-1).name === "Arcade",
  );
  await second.getByRole("button", { name: "Kits", exact: true }).click();
  await second.click("#keep");
  await second.waitForSelector("#storageWarning:not([hidden])");
  assert.equal(
    await second.evaluate(
      () => JSON.parse(localStorage.getItem("dots-kits")).at(-1).name,
    ),
    "Arcade",
  );
  await second.close();
  // An unreadable kit is preserved and never blamed on another tab.
  const damaged = await (await browser.newContext()).newPage();
  await damaged.goto(host + "/studio.html");
  const stored = JSON.stringify([{ name: "Old", items: [[{ id: "gone" }]] }]);
  await damaged.evaluate((v) => localStorage.setItem("dots-kits", v), stored);
  await damaged.reload();
  await damaged.getByRole("button", { name: "Kits", exact: true }).click();
  await damaged.click("#keep");
  await damaged.getByText("Some saved kits could not be read").waitFor();
  assert.equal(
    await damaged.evaluate(() => localStorage.getItem("dots-kits")),
    stored,
  );
  await damaged.context().close();
  await p.goto(host + "/developers.html");
  await p.waitForSelector('dots-icon[name="battery"] svg');
  await check();
  await p
    .locator('dots-icon[name="battery"]')
    .evaluate((el) => el.setAttribute("label", "Battery charge"));
  await p.waitForSelector(
    'dots-icon[name="battery"] svg[aria-label="Battery charge"]',
  );
  const battery = () =>
    p.locator('dots-icon[name="battery"] path').nth(1).getAttribute("d");
  const before = await battery();
  await p.fill("#level", "100");
  assert.notEqual(await battery(), before);
  await p.click("#player");
  await p.waitForSelector("dots-icon[data-rendered=pause] svg");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  // Layered icons must not replay the swap effect on every refresh.
  const swaps = await p.evaluate(async () => {
    const icon = document.createElement("dots-icon");
    const settle = async (test) => {
      while (!test()) await new Promise(requestAnimationFrame);
      return icon.shadowRoot.getAnimations().length;
    };
    const svg = () => icon.shadowRoot.querySelector("svg");
    icon.setAttribute("layers", '[{"id":"bell"}]');
    document.body.append(icon);
    await settle(svg);
    icon.setAttribute("label", "Alerts");
    const relabeled = await settle(() => svg()?.getAttribute("aria-label"));
    icon.setAttribute("layers", '[{"id":"heart"}]');
    icon.setAttribute("label", "Likes");
    const changed = await settle(
      () => svg()?.getAttribute("aria-label") === "Likes",
    );
    icon.remove();
    return [relabeled, changed];
  });
  assert.deepEqual(swaps, [0, 1]);
  await p.setViewportSize({ width: 1280, height: 840 });
  await p.screenshot({ path: "reports/developers.png" });
  await p.evaluate(() => {
    const b = document.createElement("button");
    b.id = "interactive";
    b.innerHTML = '<dots-icon name="bell"></dots-icon>Ring';
    b.style.cssText =
      "position:fixed;top:10px;left:10px;padding:40px;background:white;z-index:100";
    b.firstElementChild.setAttribute(
      "options",
      JSON.stringify({ motion: "Ring", trigger: "hover", loops: "infinite" }),
    );
    document.body.prepend(b);
  });
  await p.waitForSelector("#interactive svg");
  await p.hover("#interactive", { position: { x: 4, y: 4 } });
  const playing = () =>
    document.querySelector("#interactive dots-icon").shadowRoot.getAnimations()
      .length > 0;
  await p.waitForFunction(playing);
  await p.mouse.move(600, 300);
  await p.waitForFunction(
    () =>
      !document
        .querySelector("#interactive dots-icon")
        .shadowRoot.getAnimations().length,
  );
  await p.keyboard.press("Tab");
  await p.focus("#interactive");
  await p.waitForFunction(playing);
  assert.deepEqual(errors, []);
  console.log("Studio checks passed");
} finally {
  await browser.close();
  server.close();
}
