import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const cwd = mkdtempSync(join(tmpdir(), "dots-test-"));
const deps = JSON.parse(readFileSync("package.json")).devDependencies;
const run = (bin, ...args) =>
  execFileSync(bin, args, { cwd, stdio: "inherit" });
try {
  const archive = execFileSync(
    "npm",
    [
      "pack",
      "./dist/library",
      "--silent",
      "--ignore-scripts",
      "--pack-destination",
      cwd,
    ],
    { encoding: "utf8" },
  ).trim();
  writeFileSync(
    join(cwd, "package.json"),
    JSON.stringify({ name: "sample", private: true, type: "module" }),
  );
  run(
    "npm",
    "install",
    "--prefer-offline",
    "--no-fund",
    "--no-audit",
    "--ignore-scripts",
    "./" + archive,
    ...["react", "react-dom", "vue", "@types/react", "typescript"].map(
      (n) => n + "@" + deps[n],
    ),
  );
  writeFileSync(
    join(cwd, "sample.tsx"),
    `
import draw from 'dots-to-icons/icons/camera.js'
import Icon from 'dots-to-icons/react/camera.js'
import VueIcon from 'dots-to-icons/vue/camera.js'
import {h} from 'vue'
export const markup=draw({motion:'Pulse',family:'Ink'})
export const jsx=<Icon label="Photo" family="Ink" size={16}/>
export const vue=h(VueIcon,{family:'Duet',label:'Snap'})
`,
  );
  run(
    "./node_modules/.bin/tsc",
    "--module",
    "NodeNext",
    "--target",
    "ES2022",
    "--strict",
    "--jsx",
    "react-jsx",
    "sample.tsx",
  );
  writeFileSync(
    join(cwd, "check.mjs"),
    `
import {renderToStaticMarkup} from 'react-dom/server'
import {renderToString} from 'vue/server-renderer'
import {jsx,vue,markup} from './sample.js'
import assert from 'node:assert/strict'
assert.match(markup,/dotsPulse/)
assert.match(renderToStaticMarkup(jsx),/width="16".*aria-label="Photo".*mask=/)
assert.match(await renderToString(vue),/aria-label="Snap".*fill-opacity/)
console.log("Packed JS, TS, React and Vue passed")
`,
  );
  run("node", "check.mjs");
  const search = execFileSync(
    "node",
    ["./node_modules/dots-to-icons/cli.mjs", "search", "bell"],
    { cwd, encoding: "utf8" },
  );
  if (!search.includes("bell")) throw Error("CLI search failed");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
