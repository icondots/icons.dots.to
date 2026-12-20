import { expandCatalog } from "../site/catalog.js";
import {
  readFileSync as read,
  writeFileSync as write,
  cpSync as copy,
  mkdirSync as mkdir,
  readdirSync as ls,
  rmSync,
} from "node:fs";
import assert from "node:assert/strict";
import { readIcon } from "./validate.mjs";
import { createHash } from "node:crypto";
import { svg, families, details, motions, layered } from "../site/render.js";
import { plugins } from "./plugins.mjs";
import { distribute } from "./distribute.mjs";
const pkg = "dist/library/",
  web = "dist/site/";
rmSync("dist", { recursive: true, force: true });
copy("site", web, { recursive: true });
import { build, buildSync } from "esbuild";
import { local, presets, transitions, universal } from "../site/motion.js";
buildSync({
  stdin: {
    contents: "export {zipSync,strToU8,gzipSync} from 'fflate'",
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  outfile: web + "zip.js",
  minify: true,
  banner: { js: "/*! " + read("node_modules/fflate/LICENSE", "utf8") + " */" },
});
buildSync({
  entryPoints: ["site/vector.js"],
  bundle: true,
  format: "esm",
  outfile: web + "vector.js",
  minify: true,
  banner: { js: "/*! " + read("node_modules/svgpath/LICENSE", "utf8") + " */" },
});
for (const dir of ["react", "vue", "icons", "svg"])
  mkdir(pkg + dir, { recursive: true });
const json = (file) => JSON.parse(read(file, "utf8"));
const meta = json("catalog.json");
assert.equal(
  Object.keys(meta).length,
  read("catalog.json", "utf8").match(/^  "[a-z-]+":/gm).length,
);
assert.deepEqual(
  ls("artwork").sort(),
  Object.keys(meta)
    .map((id) => id + ".svg")
    .sort(),
);
const seen = new Set();
const drawings = Object.entries(meta).map(([id, [category, words]]) => {
  assert(
    /^[a-z]+(-[a-z]+)*$/.test(id) &&
      /^[A-Z][a-z]+$/.test(category) &&
      /^[a-z ]+$/.test(words),
  );
  const art = readIcon(read("artwork/" + id + ".svg", "utf8"));
  assert(!seen.has(JSON.stringify(art)), id);
  seen.add(JSON.stringify(art));
  return [id, category, words, art];
});
const compact = { drawings, actions: json("actions.json") };
const icons = expandCatalog(compact);
write(web + "catalog.json", JSON.stringify(compact));
// Keep the navigation glyphs and first screen inline. Subsequent sheets
// are content-addressed so a cached index cannot mix two revisions.
const initial = 128,
  sheetSize = 64;
const preview = drawings.slice(0, initial);
const sheets = [];
const terms = {};
for (let offset = initial; offset < drawings.length; offset += sheetSize) {
  const batch = drawings.slice(offset, offset + sheetSize);
  const data = JSON.stringify(
    Object.fromEntries(
      batch.map(([id, , words, art]) => [id, { ...art, words }]),
    ),
  );
  const file =
    "drawing-" +
    createHash("sha256").update(data).digest("hex").slice(0, 16) +
    ".json";
  const sheet = sheets.push(file) - 1;
  write(web + file, data);
  for (const [id, category, tags, art] of batch) {
    const flags =
      Number(details(art).includes("Micro")) +
      2 * Number(!!art.etch) +
      4 * Number(layered(art, { size: 24 })) +
      8 * Number(layered(art, { size: 12 }));
    terms[id] = tags;
    const row = [id, category, "", { sheet, flags }];
    // The catalog already carries the ID. Keep filter labels beside it so
    // the initial application bundle does not repeat every animated ID.
    if (local[id]) row.push(local[id][0], local[id][1]);
    preview.push(row);
  }
}
// Searching needs all synonyms. Opening a single drawing only needs its own sheet.
const tags = JSON.stringify(terms);
const synonyms =
  "synonyms-" +
  createHash("sha256").update(tags).digest("hex").slice(0, 16) +
  ".json";
write(web + synonyms, tags);
write(web + "icons.json", JSON.stringify(icons));

// Only the gallery needs a compact renderer. Studio, public modules and
// packages keep the complete synchronous implementation for offline use.
const shared = { ...presets };
const descriptors = { ...local };
const motionSheets = [];
for (let offset = initial; offset < drawings.length; offset += sheetSize) {
  const effects = {};
  const sheet = motionSheets.push(null) - 1;
  for (const [id] of drawings.slice(offset, offset + sheetSize)) {
    if (!local[id]) continue;
    effects[id] = local[id];
    delete shared[local[id][0]];
    delete descriptors[id];
  }
  if (!Object.keys(effects).length) continue;
  const source = "export default " + JSON.stringify(effects);
  const chunk =
    "effects-" +
    createHash("sha256").update(source).digest("hex").slice(0, 16) +
    ".js";
  write(web + chunk, source);
  motionSheets[sheet] = chunk;
}
// Cross-release caches must never pair an index with another build's
// animation modules. Only the compiled bundle supplies import paths.
const recovery = JSON.stringify({ ...compact, local, presets });
const revision = createHash("sha256")
  .update(recovery)
  .update(JSON.stringify([sheets, motionSheets]))
  .digest("hex")
  .slice(0, 16);
// Recover artwork and keyframes atomically when an old preview index is cached.
write(web + "recovery.json", recovery);
write(
  web + "explorer.json",
  JSON.stringify({
    drawings: preview,
    actions: compact.actions,
    sheets,
    synonyms,
    revision,
  }),
);
await build({
  entryPoints: ["site/app.js"],
  bundle: true,
  minify: true,
  format: "esm",
  outfile: web + "app.js",
  plugins: [
    {
      name: "explorer-motions",
      setup(builder) {
        builder.onLoad({ filter: /[/\\]site[/\\]motion\.js$/ }, () => {
          const data = {
            transitions,
            universal,
            motionIndex: { revision, files: motionSheets },
            local: descriptors,
            presets: shared,
          };
          return {
            contents: Object.entries(data)
              .map(
                ([k, v]) => "export const " + k + "=" + JSON.stringify(v) + ";",
              )
              .join("\n"),
          };
        });
      },
    },
  ],
});
// Fresh HTML must not reuse a pre-revision explorer from a browser cache.
const appHash = createHash("sha256")
  .update(read(web + "app.js"))
  .digest("hex")
  .slice(0, 16);
write(
  web + "index.html",
  read(web + "index.html", "utf8").replace(
    'src="/app.js"',
    'src="/app.js?v=' + appHash + '"',
  ),
);
for (const name of [
  "render.js",
  "design.js",
  "motion.js",
  "search.js",
  "icons.json",
])
  copy(web + name, pkg + name);
write(
  pkg + "package.json",
  JSON.stringify(
    {
      name: "dots-to-icons",
      version: json("package.json").version,
      description:
        "Original SVG icons with optional motion, React and Vue components, CSS masks and a CLI",
      homepage: "https://icons.dots.to",
      author: "Mark Topper Diderichsen",
      repository: {
        type: "git",
        url: "git+https://github.com/marktopper/icons.dots.to.git",
      },
      bugs: { url: "https://github.com/marktopper/icons.dots.to/issues" },
      keywords: [
        "icons",
        "svg",
        "animation",
        "typescript",
        "react",
        "vue",
        "sprite",
      ],
      publishConfig: {
        access: "public",
        registry: "https://registry.npmjs.org/",
      },
      type: "module",
      license: json("package.json").license,
      bin: { "dots-icons": "./cli.mjs" },
      sideEffects: false,
      peerDependencies: { react: ">=19", vue: ">=3.5" },
      peerDependenciesMeta: {
        react: { optional: true },
        vue: { optional: true },
      },
    },
    null,
    2,
  ),
);
write(
  pkg + "options.d.ts",
  `export interface Options {
family?: ${families.map((f) => "'" + f + "'").join("|")}
third?:string
paper?:string
tile?:'None'|'Circle'|'Square'|'Squircle'|'Diamond'
radius?:number
paint?:'Flat'|'Linear'|'Radial'
finish?:'Plain'|'Shadow'|'Glow'
pattern?:'Solid'|'Dashed'|'Dotted'
cap?:'Default'|'round'|'butt'|'square'
join?:'Default'|'round'|'bevel'|'miter'
alpha?:number
rotation?:number
padding?:number
mirror?:'None'|'Horizontal'|'Vertical'|'Both'
badge?:string
indicator?:'None'|'Online'|'Offline'|'Verified'|'Error'|'Disabled'|'Progress'
corner?:'NE'|'NW'|'SE'|'SW'
value?:number
detail?: 'Auto'|'Micro'|'Standard'|'Detailed'
size?:number
weight?:number
color?:string
accent?:string
motion?:${[...new Set(icons.flatMap((i) => motions(i, "Line")))].map((m) => "'" + m + "'").join("|")}
ease?:'ease-in'|'ease-out'|'ease-in-out'|'linear'
trigger?:'hover'|'press'|'auto'
speed?:number
delay?:number
loops?:number|'infinite'
direction?:'normal'|'reverse'|'alternate'
uid?:string
label?:string
}`,
);
let symbols = "";
for (const icon of icons) {
  const id = icon.id;
  const put = (dir, js, type) => {
    write(pkg + dir + "/" + id + ".js", js);
    write(
      pkg + dir + "/" + id + ".d.ts",
      "import type {Options} from '../options.js'\n" + type,
    );
  };
  put(
    "icons",
    `import {svg} from '../render.js'
const icon=${JSON.stringify(icon)}
export default (options)=>svg(icon,options)
`,
    "export default function render(options?:Options):string",
  );
  const base = "import render from '../icons/" + id + ".js'\n";
  put(
    "react",
    base +
      `import {createElement,useId} from 'react'
export default function Icon(props){
 const uid=useId()
 return createElement('span',{style:{display:'inline-flex'},dangerouslySetInnerHTML:{__html:render({...props,uid:props.uid??uid})}})
}`,
    "import type {FC} from 'react'\ndeclare const Icon: FC<Options>\nexport default Icon",
  );
  put(
    "vue",
    base +
      `import {h,useId} from 'vue'
export default {inheritAttrs:false,setup(_, {attrs}){
 const uid=useId()
 return ()=>h('span',{style:{display:'inline-flex'},innerHTML:render({...attrs,uid:attrs.uid??uid})})
}}`,
    "import type {DefineComponent} from 'vue'\ndeclare const Icon: DefineComponent<Options>\nexport default Icon",
  );
  for (const family of families) {
    const key = id + "-" + family.toLowerCase();
    const markup = svg(icon, { family, uid: key });
    write(pkg + "svg/" + key + ".svg", markup);
    symbols +=
      markup
        .replace(/^<svg .*?viewBox/, '<symbol id="' + key + '" viewBox')
        .replace(' aria-hidden="true"', "")
        .replace("</svg>", "</symbol>") + "\n";
  }
}
write(
  pkg + "sprite.svg",
  '<svg xmlns="http://www.w3.org/2000/svg">' + symbols + "</svg>",
);
for (const file of ["sprite.svg", "svg"])
  copy(pkg + file, web + file, { recursive: true });
for (const [font, out] of [
  ["@fontsource-variable/dm-sans", "dm-sans-latin-wght-normal"],
  ["@fontsource/ibm-plex-mono", "ibm-plex-mono-latin-400-normal"],
]) {
  const dir = "node_modules/" + font + "/";
  assert.equal(json(dir + "package.json").license, "OFL-1.1");
  copy(dir + "LICENSE", web + out + ".txt");
  copy(dir + "files/" + out + ".woff2", web + out + ".woff2");
}
copy("integrations/npm.md", pkg + "README.md");
for (const file of ["NOTICE.md", "LICENSE", "LICENSE-ARTWORK"])
  copy(file, pkg + file);
write(
  web + "mask.css",
  icons
    .map(
      (i) =>
        ".dots-" +
        i.id +
        "{display:inline-block;width:1em;height:1em;background:currentColor;mask:url(svg/" +
        i.id +
        "-line.svg) center/contain no-repeat}",
    )
    .join("\n"),
);
copy(web + "mask.css", pkg + "mask.css");
for (const file of ["LICENSE", "LICENSE-ARTWORK"])
  copy(file, web + file + ".txt");
distribute(icons, web, pkg, json("package.json").version);
plugins(icons, web, pkg);
console.log(
  icons.length +
    " icons, " +
    families.length +
    " families, " +
    icons.filter((i) => details(i).length > 2).length +
    " optical variants",
);
