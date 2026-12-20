import { serve } from "../scripts/serve.mjs";
import { chromium } from "playwright";
import { once } from "node:events";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";
import { AxeBuilder } from "@axe-core/playwright";
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const browser = await chromium.launch(
  existsSync(chrome) ? { executablePath: chrome } : {},
);
const server = serve();
await once(server, "listening");
try {
  const ctx = await browser.newContext();
  // Replace only the OS picker. Both tabs use real isolated browser files.
  await ctx.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle("project", {
        create: true,
      });
  });
  const errors = [];
  const tab = async (icon) => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      "http://127.0.0.1:" + server.address().port + "/studio.html?icon=" + icon,
    );
    await p.getByRole("button", { name: "Kits", exact: true }).click();
    await p.click("#teamConnect");
    await p.waitForSelector("#teamShare:enabled");
    return p;
  };
  const a = await tab("bell");
  await a.click("#keep");
  await a.click("#teamShare");
  await a.waitForSelector("#teamMembers .row");
  const first = await a.inputValue("#teamChoose");
  await a.click("#teamMembers button:first-child");
  const b = await tab("heart");
  assert.equal(await b.inputValue("#teamChoose"), first);
  await b.click("#teamMembers button:nth-child(2)");
  await b.waitForFunction(() =>
    document.querySelector("#teamMembers").textContent.includes("Heart"),
  );
  await b.click("#teamAdd");
  await b.waitForSelector("#teamMembers .row:nth-child(2)");
  await a.bringToFront();
  await a.waitForSelector("#teamMembers .row:nth-child(2)");
  assert.match(await a.textContent("#teamMembers"), /Heart.*Heart/);
  const updated = await a.inputValue("#teamChoose");
  a.removeAllListeners("dialog");
  const dialog = a.waitForEvent("dialog");
  const click = a.click("#teamMembers .row:first-child button:nth-child(2)");
  const warning = await dialog;
  assert.match(warning.message(), /changed since you opened/);
  await warning.dismiss();
  await click;
  assert.equal(await a.inputValue("#teamChoose"), updated);
  a.on("dialog", (d) => d.accept());
  assert.equal(await a.locator("#members .row").count(), 1);
  await a.click("#teamCopy");
  assert.equal(await a.locator("#members .row").count(), 2);
  // Simulate an offline team member syncing a concurrent revision later.
  await a.evaluate(async (rev) => {
    const dir = await window.showDirectoryPicker();
    async function write(name, data) {
      const f = await dir.getFileHandle(name, { create: true });
      const w = await f.createWritable();
      await w.write(data);
      await w.close();
    }
    const name = () => "dots-" + crypto.randomUUID() + ".kit.json";
    const source = await (
      await dir.getFileHandle("dots-" + rev + ".kit.json")
    ).getFile();
    const branch = JSON.parse(await source.text());
    branch.parents = [rev];
    branch.name = "Parallel kit";
    await write(name(), JSON.stringify(branch));
    await write(name(), "{");
    await write("notes.json", "{}");
  }, first);
  await a.click("#teamAdd");
  await a.waitForFunction(() =>
    document.querySelector("#teamStatus").textContent.includes("changed"),
  );
  await a.click("#teamRefresh");
  await a.waitForSelector("#teamUse:visible");
  assert.equal(await a.locator("#teamChoose option").count(), 2);
  assert(await a.isDisabled("#teamAdd"));
  assert.match(await a.textContent("#teamStatus"), /Ignored 1/);
  await a.selectOption("#teamChoose", { index: 1 });
  await a.waitForSelector("#teamMembers .row:only-child");
  await a.click("#teamUse");
  await a.waitForSelector("#teamAdd:enabled");
  assert.equal(await a.locator("#teamChoose option").count(), 1);
  await a.click("#teamAdd");
  await a.waitForSelector("#teamMembers .row:nth-child(2)");
  await a.click("#teamMembers .row:last-child button:last-child");
  await a.waitForSelector("#teamMembers .row:only-child");
  await a.setViewportSize({ width: 360, height: 720 });
  assert(
    await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  const audit = await new AxeBuilder({ page: a })
    .include("#teamPanel")
    .analyze();
  assert.deepEqual(
    audit.violations
      .filter((v) => ["serious", "critical"].includes(v.impact))
      .map((v) => v.id),
    [],
  );
  assert(
    await a.evaluate(
      () =>
        document.querySelector("#teamMembers button") ===
          document.activeElement || document.activeElement.id === "teamChoose",
    ),
  );
  await a.click("#teamLeave");
  assert.equal(
    await a.evaluate(() => document.activeElement.id),
    "teamConnect",
  );
  assert(await a.isHidden("#teamArea"));
  await b.bringToFront();
  await b.click("#teamRefresh");
  await b.waitForSelector("#teamMembers .row:only-child");
  assert.match(await b.textContent("#teamMembers"), /Bell/);
  assert.equal(
    await b.evaluate(
      async () =>
        await (
          await (await window.showDirectoryPicker()).getFileHandle("notes.json")
        )
          .getFile()
          .then((f) => f.text()),
    ),
    "{}",
  );
  // Update a second kit between rendering the choices and selecting it.
  await b.click("#teamShare");
  await b.waitForSelector("#teamChoose:enabled");
  const secondId = await b.inputValue("#teamChoose");
  await a.click("#teamConnect");
  await a.waitForSelector("#teamChoose:enabled");
  const original = await a
    .locator("#teamChoose option")
    .evaluateAll(
      (items, other) => items.find((i) => i.value !== other).value,
      secondId,
    );
  await a.selectOption("#teamChoose", original);
  await a.waitForSelector("#teamChoose:enabled");
  await b.click("#teamAdd");
  await b.waitForSelector("#teamChoose:enabled");
  const latest = await b.inputValue("#teamChoose");
  assert.notEqual(latest, secondId);
  await a.selectOption("#teamChoose", secondId);
  await a.waitForSelector("#teamChoose:enabled");
  assert.equal(await a.inputValue("#teamChoose"), latest);
  await a.evaluate(async (rev) => {
    const folder = await window.showDirectoryPicker();
    const file = await folder.getFileHandle("dots-" + rev + ".kit.json");
    const stream = await file.createWritable();
    await stream.close();
  }, latest);
  await a.click("#teamRefresh");
  await a.waitForSelector("#teamChoose:enabled");
  assert.equal(await a.inputValue("#teamChoose"), "");
  assert(await a.isDisabled("#teamAdd"));
  await a.selectOption("#teamChoose", original);
  await a.waitForSelector("#teamAdd:enabled");
  assert.deepEqual(errors, []);
  console.log(
    "Team sync, parallel revisions, invalid files, resolution, local copies, mobile layout and disconnect passed",
  );
} finally {
  server.close();
  await browser.close();
}
