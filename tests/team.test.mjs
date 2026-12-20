import test from "node:test";
import assert from "node:assert/strict";
import { folderStore } from "../site/team.js";
test("simultaneous revisions past the write limit remain readable", async () => {
  const collection = crypto.randomUUID();
  const file = (parents) => {
    const raw = JSON.stringify({
      schema: 1,
      collection,
      parents,
      name: "Team",
      items: [],
    });
    return {
      kind: "file",
      name: "dots-" + crypto.randomUUID() + ".kit.json",
      async getFile() {
        return { size: raw.length, lastModified: 1, text: async () => raw };
      },
    };
  };
  const files = [];
  let previous = [];
  for (let i = 0; i < 4999; i++) {
    const f = file(previous);
    files.push(f);
    previous = [f.name.slice(5, -9)];
  }
  files.push(file(previous), file(previous));
  files.getFileHandle = async (name) => files.find((f) => f.name === name);
  const store = folderStore(files, (x) => x);
  const { heads } = await store.scan();
  assert.equal(heads.length, 2);
  assert.equal((await store.load(heads[0])).name, "Team");
  await assert.rejects(
    store.save({ name: "New", items: [] }),
    /folder is full/,
  );
});
test("incomplete or cyclic revisions cannot hide a valid kit", async () => {
  const collection = crypto.randomUUID();
  const [base, a, b, unavailable] = Array.from({ length: 4 }, () =>
    crypto.randomUUID(),
  );
  const file = (rev, parents) => ({
    name: "dots-" + rev + ".kit.json",
    kind: "file",
    async getFile() {
      return {
        text: async () =>
          JSON.stringify({
            collection,
            parents,
            schema: 1,
            name: "Team",
            items: [],
          }),
      };
    },
  });
  const result = await folderStore(
    [
      file(base, []),
      file(a, [base, b]),
      file(b, [a]),
      file(crypto.randomUUID(), [base, unavailable]),
    ],
    (x) => x,
  ).scan();
  assert.deepEqual(
    result.heads.map((h) => h.rev),
    [base],
  );
  assert.equal(result.ignored, 3);
});
test("customized layers survive a team round trip", async () => {
  const { engine } = await import("../site/composition.js");
  const { readFileSync } = await import("node:fs");
  const { normalizeLayers, render } = engine(
    JSON.parse(readFileSync("dist/site/icons.json")),
  );
  const original = [
    {
      id: "bell",
      options: { size: 64, family: "Duet", accent: "#2390ae", motion: "Ring" },
    },
    {
      id: "heart",
      x: 4,
      y: 3,
      scale: 0.4,
      options: { color: "#302a45", rotation: 20 },
    },
  ];
  const collection = crypto.randomUUID();
  const name = "dots-" + crypto.randomUUID() + ".kit.json";
  const text = async () =>
    JSON.stringify({
      name: "Custom",
      collection,
      schema: 1,
      items: [original],
      parents: [],
    });
  const file = {
    kind: "file",
    name,
    async getFile() {
      return { size: 501, lastModified: 1, text };
    },
  };
  const store = folderStore(
    { values: () => [file], getFileHandle: async () => file },
    (items) => items.map(normalizeLayers),
  );
  const { heads } = await store.scan();
  const { items } = await store.load(heads[0]);
  assert.deepEqual(items, [normalizeLayers(original)]);
  assert.equal(
    render(items[0], { uid: "demo" }),
    render(original, { uid: "demo" }),
  );
});
