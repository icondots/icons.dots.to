import { expandCatalog, explorer, registerEffects } from "../site/catalog.js";
import test from "node:test";
import assert from "node:assert/strict";
import { local, presets } from "../site/motion.js";
import { readFileSync, statSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import {
  svg,
  search,
  layered,
  sizes,
  families,
  details,
  motions,
  normalize,
} from "../site/render.js";
import { readIcon } from "../scripts/validate.mjs";
const read = (f) => readFileSync(f, "utf8");
const all = JSON.parse(read("dist/site/icons.json"));
test("optical layer capability follows selection fallback", () => {
  const loader = all.find((i) => i.id === "loader");
  assert.equal(layered(loader, { detail: "Detailed", size: 12 }), false);
  assert.equal(layered(loader, { detail: "Standard", size: 12 }), true);
});
test("swipe gestures retain their direction arrow in Micro", () => {
  for (const id of ["swipe-left", "swipe-right"]) {
    const gesture = all.find((i) => i.id === id);
    assert(gesture.body);
    for (const size of [12, 16])
      for (const family of ["Line", "Duet", "Ink"]) {
        const output = svg(gesture, { size, family, motion: local[id][0] });
        assert(output.includes(gesture.body));
        assert(output.includes(gesture.line));
      }
  }
});
test("blank and null options use defaults while numeric text still applies", () => {
  const bell = all.find((i) => i.id === "bell");
  const defaults = normalize(bell);
  const keys = ["size", "weight", "alpha", "speed", "delay", "loops", "radius"];
  for (const blank of ["", " ", null, undefined, [], true])
    assert.deepEqual(
      normalize(bell, Object.fromEntries(keys.map((k) => [k, blank]))),
      defaults,
      JSON.stringify(blank),
    );
  const typed = normalize(bell, { size: "48", alpha: "0", badge: 0 });
  assert.equal(typed.size, 48);
  assert.equal(typed.alpha, 10);
  assert.equal(typed.badge, "0");
  assert.equal(normalize(bell, { size: 9999 }).size, 512);
});
test("search distinguishes unreadable text from an empty query", () => {
  for (const q of ["", "  ", "icons", "the icons"])
    assert.equal(search(all, q).length, all.length, q);
  for (const q of ["日本", "поиск", "!!!", "🔔", "日本 icon"])
    assert.equal(search(all, q).length, 0, q);
  assert.equal(search(all, "Schloß")[0].id, "lock");
});
test("canonical source grammar", () => {
  const src = read("artwork/heart.svg");
  const compound = read("artwork/crystal.svg");
  assert.doesNotThrow(() => readIcon(compound));
  assert.throws(() => readIcon(compound.replace("ZM", "M")));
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
  // Index the symbols once. Scanning the whole sprite per key is quadratic.
  const sprite = read("dist/library/sprite.svg");
  const symbols = new Set(
    [...sprite.matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]),
  );
  assert.equal(symbols.size, all.length * families.length);
  for (const i of all) {
    assert.equal(search(all, i.id)[0], i);
    assert(search(all, i.tags[0]).includes(i));
    for (const family of families) {
      const key = i.id + "-" + family.toLowerCase();
      assert.equal(
        read("dist/library/svg/" + key + ".svg"),
        svg(i, { family, uid: key }),
      );
      assert(symbols.has(key), key);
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
  assert(originals.length >= 2500);
  const names = new Set(
    originals.flatMap((i) => families.flatMap((f) => motions(i, f))),
  );
  names.delete("Still");
  assert(names.size >= 1000);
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
test("search loads all synonyms once and recovers from incomplete metadata", async () => {
  const index = JSON.parse(read("dist/site/explorer.json"));
  const file = "/" + index.synonyms;
  const terms = JSON.parse(read("dist/site" + file));
  let attempts = 0;
  const { icons, byId, ensureTerms, ensure } = explorer(index, async (path) => {
    if (path !== file)
      return {
        ok: true,
        json: async () => JSON.parse(read("dist/site" + path)),
      };
    attempts++;
    return {
      ok: true,
      json: async () => (attempts === 1 ? { ...terms, koala: "" } : terms),
    };
  });
  assert.equal(attempts, 0);
  assert.deepEqual(byId("koala").tags, []);
  await assert.rejects(ensureTerms(), /Incomplete/);
  assert.deepEqual(byId("washing-machine").tags, []);
  await ensure(byId("koala"));
  assert(byId("koala").tags.includes("eucalyptus"));
  const first = ensureTerms();
  assert.equal(first, ensureTerms());
  await first;
  assert.equal(ensureTerms(), undefined);
  assert.equal(attempts, 2);
  for (const [k, i] of icons.entries()) {
    assert.equal(i.keywords, all[k].keywords);
    assert.deepEqual(i.tags, all[k].tags);
  }
  assert.equal(search(icons, "eucalyptus")[0].id, "koala");
});
test("deferred effects match all canonical keyframes and pivots", async () => {
  const bundle = read("dist/site/app.js");
  const index = JSON.parse(read("dist/site/explorer.json"));
  const files = Array(index.sheets.length).fill(null);
  const deferred = new Set(
    index.drawings
      .filter(([id, , , art]) => art.sheet !== undefined && local[id])
      .map(([id]) => id),
  );
  for (const file of readdirSync("dist/site").filter((f) =>
    /^effects-[a-f0-9]+\.js$/.test(f),
  )) {
    assert(bundle.includes(file), file);
    const { default: effects } = await import("../dist/site/" + file);
    assert(Object.keys(effects).length <= 64);
    for (const [id, motion] of Object.entries(effects)) {
      assert(deferred.delete(id), id);
      assert.deepEqual(motion, local[id], id);
      const [, , , { sheet }] = index.drawings.find((row) => row[0] === id);
      if (files[sheet]) assert.equal(files[sheet], file);
      files[sheet] = file;
    }
  }
  assert.equal(deferred.size, 0);
  assert(bundle.includes(index.revision));
  const recovery = JSON.parse(read("dist/site/recovery.json"));
  assert.deepEqual(
    expandCatalog(recovery),
    JSON.parse(read("dist/site/icons.json")),
  );
  assert.deepEqual(recovery.local, local);
  assert.deepEqual(recovery.presets, presets);
  // Preserve sheet order and empty slots so every deep link loads its own effects.
  assert(bundle.includes(JSON.stringify(files)), "compiled motion sheet order");
  const descriptors = {};
  assert.throws(
    () => registerEffects(index, { revision: "stale", files }, descriptors),
    /Stale/,
  );
  assert.deepEqual(descriptors, {});
  registerEffects(index, { revision: index.revision, files }, descriptors);
  for (const [id, , , art] of index.drawings) {
    if (art.sheet === undefined || !local[id]) assert(!descriptors[id], id);
    else
      assert.deepEqual(
        descriptors[id],
        [...local[id].slice(0, 2), null, null, files[art.sheet]],
        id,
      );
  }
  assert(!bundle.includes(local["screen-reader"][2]));
});
test("client budget and per-icon isolation", () => {
  const bytes = ["index.html", "app.js", "style.css", "explorer.json"].reduce(
    (n, f) => n + gzipSync(read("dist/site/" + f)).length,
    0,
  );
  assert(bytes < 55000, bytes + " gzip bytes");
  assert(statSync("dist/library/icons/sun.js").size < 2000);
  assert(!read("dist/library/icons/sun.js").includes("icons.json"));
  console.log(bytes + " gzip bytes excluding fonts");
});
