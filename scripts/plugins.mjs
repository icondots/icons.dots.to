import {
  cpSync,
  readFileSync as read,
  writeFileSync as write,
  readdirSync,
  rmSync,
} from "node:fs";
import { relative } from "node:path";
import { zipSync } from "fflate";
import { svg } from "../site/render.js";
export function plugins(icons, web, pkg) {
  const dataset = JSON.stringify(
    icons.map(({ id, tags }, i) => ({
      id,
      tags,
      svg: svg(icons[i], { uid: id }),
    })),
  );
  const solid = dataset
    .replaceAll("currentColor", "#20201e")
    .replaceAll("var(--dots-primary,#20201e)", "#20201e");
  for (const name of [
    "extension",
    "figma",
    "vscode",
    "php",
    "mcp",
    "library",
  ]) {
    const dest = "dist/" + name + "/";
    if (name !== "mcp" && name !== "library") {
      cpSync("integrations/" + name, dest, { recursive: true });
      for (const file of ["LICENSE", "LICENSE-ARTWORK", "NOTICE.md"])
        cpSync(file, dest + file);
    }
    if (name === "php") cpSync(pkg + "svg", dest + "svg", { recursive: true });
    if (name === "extension" || name === "vscode")
      write(dest + "icons.json", dataset);
    if (name === "extension" || name === "vscode") {
      const file =
        dest + (name === "vscode" ? "package.json" : "manifest.json");
      const manifest = JSON.parse(read(file));
      manifest.version = JSON.parse(read(pkg + "package.json")).version;
      write(file, JSON.stringify(manifest, null, 2));
    }
    if (name === "figma") {
      const id = process.env.DOTS_FIGMA_PLUGIN_ID;
      if (id) {
        if (!/^\d+$/.test(id))
          throw Error("Expected a Figma-assigned numeric plugin ID");
        const file = dest + "manifest.json";
        write(file, JSON.stringify({ ...JSON.parse(read(file)), id }, null, 2));
      }
      const load = (f) => read(dest + f, "utf8").replace("__DRAWINGS__", solid);
      write(dest + "code.js", load("code.js"));
      write(
        dest + "index.html",
        read("integrations/extension/index.html", "utf8").replace(
          '<script src="popup.js">',
          "<script>" + load("ui.js"),
        ),
      );
      rmSync(dest + "ui.js");
    }
    const files = {};
    for (const file of readdirSync(dest, {
      recursive: true,
      withFileTypes: true,
    })
      .filter((i) => i.isFile())
      .map((f) => f.parentPath + "/" + f.name)
      .sort()) {
      const key = relative(dest, file).replaceAll("\\", "/");
      files[key] = read(file);
    }
    write(
      web + name + ".zip",
      zipSync(files, { level: 3, mtime: new Date(2025, 0, 1) }),
    );
  }
}
