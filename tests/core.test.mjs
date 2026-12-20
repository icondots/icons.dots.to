import { expandCatalog, explorer } from "../site/catalog.js";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import {
  svg,
  search,
  layered,
  sizes,
  families,
  details,
  motions,
} from "../site/render.js";
import { readIcon } from "../scripts/validate.mjs";
const read = (f) => readFileSync(f, "utf8");
const all = JSON.parse(read("dist/site/icons.json"));
test("optical layer capability follows selection fallback", () => {
  const loader = all.find((i) => i.id === "loader");
  assert.equal(layered(loader, { detail: "Detailed", size: 12 }), false);
  assert.equal(layered(loader, { detail: "Standard", size: 12 }), true);
});
test("canonical source grammar", () => {
  const src = read("artwork/heart.svg");
  for (const x of [
    "<script/>",
    '<image href="https://invalid"/>',
    "<title/>",
    '<path data-part="body" d="M1 1L0"/>',
    '<path id="test" d="M1 1"/>',
  ]) {
    assert.throws(() => readIcon(src.replace("</svg>", x + "\n</svg>")));
  }
  assert.throws(() => readIcon(src.replace(" d=", ' onclick="alert(1)" d=')));
  assert.throws(() => readIcon(src.replace("24", "14")));
  const output = svg(all[0], {
    label: '"><script>',
    color: "red;url(https://invalid)",
    motion: "Spin",
    speed: "alert(1)",
  });
  assert.doesNotMatch(output, /<script|url\(|alert\(/);
});
test("metadata, names, generated files and sizes", () => {
  assert.deepEqual(
    all.filter((i) => !i.action).map((i) => i.id),
    Object.keys(JSON.parse(read("catalog.json"))),
  );
  const sprite = read("dist/library/sprite.svg");
  for (const i of all) {
    assert.equal(search(all, i.id)[0], i);
    assert(search(all, i.tags[0]).includes(i));
    for (const family of families) {
      const key = i.id + "-" + family.toLowerCase();
      assert.equal(
        read("dist/library/svg/" + key + ".svg"),
        svg(i, { family, uid: key }),
      );
      assert(sprite.includes('id="' + key + '"'));
      for (const size of sizes) {
        const s = svg(i, { size, family });
        assert(s.includes('width="' + size + '"'));
        assert.doesNotMatch(s, /undefined|NaN/);
      }
      for (const detail of details(i).filter(
        (x) => !["Auto", "Standard"].includes(x),
      ))
        assert.notEqual(
          svg(i, { detail, family, uid: "x" }),
          svg(i, { family, uid: "x" }),
        );
      for (const motion of motions(i, family).slice(1))
        assert.match(
          svg(i, { family, motion }),
          /prefers-reduced-motion:no-preference/,
        );
    }
  }
});
test("compact catalog and original source counts", () => {
  const compact = JSON.parse(read("dist/site/catalog.json"));
  assert.deepEqual(expandCatalog(compact), all);
  const originals = all.filter((i) => !i.action);
  assert(originals.length >= 750);
  const names = new Set(
    originals.flatMap((i) => families.flatMap((f) => motions(i, f))),
  );
  names.delete("Still");
  assert(names.size >= 350);
  const byId = new Map(originals.map((i) => [i.id, i]));
  for (const row of all.filter((i) => i.action)) {
    assert(byId.has(row.base));
    assert.equal(row.id, row.base + "-" + row.action);
  }
});
test("deferred sheets preserve every drawing, action, detail and color filter", async () => {
  const index = JSON.parse(read("dist/site/explorer.json"));
  const seen = new Set();
  const { icons, ensure, byId } = explorer(index, async (path) => {
    assert(!seen.has(path));
    seen.add(path);
    return { ok: true, json: async () => JSON.parse(read("dist/site" + path)) };
  });
  for (const id of [...read("site/index.html").matchAll(/data-icon="([^"]+)"/g)]
    .map((m) => m[1])
    .concat("sun", "moon", "grid", "heart", "history"))
    assert.equal(byId(id).sheet, undefined);
  assert.equal(icons.length, all.length);
  for (const [k, i] of icons.entries()) {
    assert.deepEqual(details(i), details(all[k]));
    for (const size of [12, 24, 64])
      for (const detail of ["Auto", "Micro", "Standard", "Detailed"])
        assert.equal(
          layered(i, { size, detail }),
          layered(all[k], { size, detail }),
          i.id,
        );
  }
  assert.equal(seen.size, 0);
  await Promise.all(icons.map(ensure));
  assert.equal(seen.size, index.sheets.length);
  assert.deepEqual(icons, all);
});
test("client budget and per-icon isolation", () => {
  const bytes = [
    "index.html",
    "app.js",
    "render.js",
    "style.css",
    "catalog.js",
    "explorer.json",
    "design.js",
    "search.js",
    "motion.js",
  ].reduce((n, f) => n + gzipSync(read("dist/site/" + f)).length, 0);
  assert(bytes < 55000, bytes + " gzip bytes");
  assert(statSync("dist/library/icons/sun.js").size < 2000);
  assert(!read("dist/library/icons/sun.js").includes("icons.json"));
  console.log(bytes + " gzip bytes excluding fonts");
});
