import { execFileSync } from "node:child_process";
import { readFileSync, copyFileSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";

const release = resolve("dist/release");
const version = JSON.parse(readFileSync("dist/library/package.json")).version;
const ext = JSON.parse(readFileSync("dist/vscode/package.json"));
assert.equal(version, ext.version);
const vsix = resolve(release, ext.name + "-" + version + ".vsix");
rmSync(release, { recursive: true, force: true });
mkdirSync(release);
execFileSync(
  "npm",
  [
    "pack",
    "./dist/library",
    "--silent",
    "--ignore-scripts",
    "--pack-destination",
    release,
  ],
  { stdio: "inherit" },
);
execFileSync(
  process.execPath,
  [
    resolve("node_modules/@vscode/vsce/vsce"),
    "package",
    "--no-dependencies",
    "--out",
    vsix,
  ],
  { cwd: "dist/vscode", stdio: "inherit" },
);
const packaged = unzipSync(readFileSync(vsix));
assert.deepEqual(
  Buffer.from(packaged["extension/icons.json"]),
  readFileSync("dist/vscode/icons.json"),
);
for (const name of ["php", "figma"])
  copyFileSync(
    "dist/site/" + name + ".zip",
    resolve(release, "dots-icons-" + name + "-" + version + ".zip"),
  );
console.log(
  "Distribution files prepared locally. No upload or publication performed.",
);
