import {
  mkdirSync,
  chmodSync,
  readFileSync,
  writeFileSync as write,
  copyFileSync as copy,
} from "node:fs";
import { buildSync } from "esbuild";
import { families, motions, details } from "../site/render.js";
import { packs } from "../site/composition.js";
export function distribute(icons, web, pkg, version) {
  copy(web + "composition.js", pkg + "composition.js");
  copy("tools/cli.mjs", pkg + "cli.mjs");
  chmodSync(pkg + "cli.mjs", 0o755);
  const mcp = "dist/mcp/";
  mkdirSync(mcp);
  for (const name of [
    "render.js",
    "design.js",
    "composition.js",
    "motion.js",
    "search.js",
    "icons.json",
    "NOTICE.md",
    "LICENSE",
    "LICENSE-ARTWORK",
  ])
    copy(pkg + name, mcp + name);
  copy("tools/mcp.mjs", mcp + "mcp.mjs");
  const deps = JSON.parse(readFileSync("package.json")).devDependencies;
  write(
    mcp + "package.json",
    JSON.stringify(
      {
        name: "dots-icons-mcp",
        type: "module",
        version,
        license: "MIT",
        private: true,
        dependencies: {
          "@modelcontextprotocol/sdk": deps["@modelcontextprotocol/sdk"],
          zod: deps.zod,
        },
      },
      null,
      2,
    ),
  );
  const folder = web + "v" + version + "/";
  mkdirSync(folder, { recursive: true });
  buildSync({
    entryPoints: ["site/element.js"],
    bundle: true,
    format: "esm",
    outfile: folder + "dots.js",
    minify: true,
  });
  for (const i of icons) write(folder + i.id + ".json", JSON.stringify(i));
  for (const names of Object.values(packs))
    for (const id of names.split(" "))
      if (!icons.some((i) => i.id === id))
        throw Error("Unknown pack icon " + id);
  const intro =
    "# Dots Icons\n\nOriginal drawings CC0 1.0, software MIT.\n\n- [Catalog](https://icons.dots.to/icons.json)\n- [Examples](https://icons.dots.to/developers.html)\n- [SVG endpoint](https://icons.dots.to/openapi.json)\n- [Full index](https://icons.dots.to/llms-full.txt)\n\nStyles: " +
    families.join(", ") +
    "\nImport a single icon as dots-to-icons/icons/{id}.js from the local package. Use /svg/{id}-{lowercase-family}.svg for static assets.\n";
  write(web + "llms.txt", intro);
  write(
    web + "llms-full.txt",
    intro +
      icons
        .map((i) =>
          [
            i.id,
            i.category,
            i.tags.join(" "),
            details(i).join("/"),
            motions(i, "Line").join("/"),
          ].join(" | "),
        )
        .join("\n"),
  );
  const parameters = Object.entries({
    icon: { type: "string", pattern: "^[a-z-]+$" },
    family: { type: "string", enum: families },
    color: { type: "string" },
    accent: { type: "string" },
    size: { type: "number", minimum: 12, maximum: 512 },
    motion: { type: "string" },
  }).map(([name, schema]) => ({
    name,
    in: name === "icon" ? "path" : "query",
    required: name === "icon",
    schema,
  }));
  write(
    web + "openapi.json",
    JSON.stringify(
      {
        openapi: "3.1.0",
        info: { title: "Dots Icons", version },
        servers: [{ url: "https://icons.dots.to" }],
        paths: {
          "/i/{icon}.svg": {
            get: {
              operationId: "renderIcon",
              parameters,
              responses: {
                200: {
                  description: "Rendered icon",
                  content: { "image/svg+xml": { schema: { type: "string" } } },
                },
                404: { description: "Unknown icon" },
              },
            },
          },
        },
      },
      null,
      2,
    ),
  );
}
