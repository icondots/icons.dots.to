#!/usr/bin/env node
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  copyFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { engine, packs } from "./composition.js";
import { families, search, motions } from "./render.js";
const file = (name) => new URL(name, import.meta.url);
const icons = JSON.parse(read(file("icons.json")));
const { catalog, render, normalizeLayers } = engine(icons);
const [command, ...args] = process.argv.slice(2);
const flags = Object.fromEntries(
  args
    .filter((x) => x.startsWith("--"))
    .map((x) => /^--([^=]*)(?:=(.*))?$/s.exec(x).slice(1)),
);
const names = args.filter((x) => !x.startsWith("--"));
const aliases = {
  house: "home",
  settings2: "sliders",
  gear: "settings",
  bellring: "bell",
  trash2: "trash",
  pencil: "edit",
  trashcan: "trash",
  magnifyingglass: "search",
  xmark: "close",
  x: "close",
  circlecheck: "verified",
  refreshcw: "sync",
  users: "team",
  mailopen: "mail",
  shoppingcart: "cart",
  messagerectangle: "chat",
  messagecircle: "chat",
  circleuser: "user",
  filetext: "file",
  heartfilled: "heart",
};
function suggest(name) {
  const key = name
    .replace(/^(Icon|Fa|Lu|Md|Hi|Fi)(?=[A-Z])/, "")
    .replace(/Icon$/, "")
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .toLowerCase();
  const flat = key.replaceAll("-", "");
  const id = catalog.has(key)
    ? key
    : Object.hasOwn(aliases, flat)
      ? aliases[flat]
      : flat;
  return catalog.has(id) ? id : null;
}
function main() {
  if (command === "search")
    return console.log(
      search(icons, names.join(" "))
        .slice(0, 40)
        .map((i) => i.id + " · " + i.category)
        .join("\n"),
    );
  if (command === "packs") return console.log(JSON.stringify(packs, null, 2));
  if (command === "migrate") {
    const text = read(names[0], "utf8");
    const pattern =
      /import\s*\{([^{}]+)\}\s*from\s*['"](?:lucide-react|@heroicons\/react\/[\w/]+|@tabler\/icons-react|@phosphor-icons\/react|react-icons\/[a-z0-9]+)['"];?/g;
    let count = 0;
    const source = text.replace(pattern, (line, items) => {
      const rows = items
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.split(/\s+as\s+/));
      if (
        !rows.length ||
        !rows.every(([a, b = a]) => suggest(a) && /^\w+$/.test(b))
      )
        return line;
      count += rows.length;
      return rows
        .map(
          ([a, b = a]) =>
            "import " +
            b +
            " from 'dots-to-icons/react/" +
            suggest(a) +
            ".js';",
        )
        .join("\n");
    });
    console.error(
      count +
        " candidates. Check unsupported imports, component props, and visual differences manually.",
    );
    return process.stdout.write(source);
  }
  if (command === "init")
    return write(
      "dots.json",
      JSON.stringify(
        {
          icons: ["heart", "bell", "search"],
          options: { family: "Duet", size: 24 },
        },
        null,
        2,
      ),
      { flag: "wx" },
    );
  if (!["add", "build", "stats", "sprite"].includes(command))
    return console.log(
      "dots-icons search QUERY | packs | init | add NAME... [--family=Line --out=dots] | build [dots.json or kit.json] | sprite NAME... | stats | migrate component.tsx",
    );
  const config =
    command === "build"
      ? JSON.parse(read(names[0] || "dots.json"))
      : { icons: names };
  const ids = flags.pack
    ? Object.hasOwn(packs, flags.pack)
      ? packs[flags.pack].split(" ")
      : []
    : config?.icons;
  const options = { ...config?.options, ...flags };
  if (options.family && !families.includes(options.family))
    throw Error("Unknown family");
  if (command === "stats" && !ids?.length)
    return console.log(
      icons.length +
        " icons · " +
        families.length +
        " styles · " +
        icons.filter((i) => !i.action).length +
        " standalone",
    );
  if (!Array.isArray(config) && !Array.isArray(ids))
    throw Error("Add an icons array or choose a pack");
  const kit = Array.isArray(config)
    ? config.length && !Array.isArray(config[0])
      ? [config]
      : config
    : ids.map((id) => [{ id, options }]);
  if (!kit.length || kit.length > icons.length)
    throw Error("Choose a valid kit or pack");
  if (!Array.isArray(config) && new Set(ids).size !== ids.length)
    throw Error("Choose unique icon names");
  const items = kit.map((item, k) => {
    const layers = normalizeLayers(item);
    const { id } = layers[0],
      key = Array.isArray(config) ? id + "-" + (k + 1) : id;
    // Exports of one icon with different options can share a page.
    const uid =
      key +
      "-" +
      createHash("sha256")
        .update(JSON.stringify(layers))
        .digest("hex")
        .slice(0, 8);
    const svg = render(item, { uid, still: command === "sprite" });
    return { key, svg };
  });
  if (command === "sprite")
    return console.log(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
        items
          .map(
            ({ key, svg }) =>
              '<symbol id="' +
              key +
              '" viewBox="0 0 24 24">' +
              svg.replace(
                /width="[^"]+" height="[^"]+"/,
                'width="24" height="24"',
              ) +
              "</symbol>",
          )
          .join("") +
        "</svg>",
    );
  if (command === "stats")
    return console.log(
      items
        .map(
          ({ key, svg }) =>
            key +
            " " +
            gzipSync(svg).length +
            " B gzip · " +
            motions(catalog.get(key), options.family || "Line").length +
            " modes",
        )
        .join("\n"),
    );
  const dir = flags.out || "dots";
  // Create parents, but still refuse to write into an existing export.
  mkdirSync(dirname(dir), { recursive: true });
  mkdirSync(dir);
  for (const { key, svg } of items)
    write(join(dir, key + ".svg"), svg, { flag: "wx" });
  for (const name of ["LICENSE", "LICENSE-ARTWORK", "NOTICE.md"])
    copyFileSync(file(name), join(dir, name));
  console.log(items.length + " icons written to " + dir);
}
try {
  main();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
