#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync } from "node:fs";
import {
  search,
  details,
  motions,
  families,
  normalize,
  svg,
  exportId,
} from "./render.js";
import { engine, packs } from "./composition.js";
const icons = JSON.parse(
  readFileSync(new URL("./icons.json", import.meta.url)),
);
const { version } = JSON.parse(
  readFileSync(new URL("./package.json", import.meta.url)),
);
const { render, catalog } = engine(icons);
const server = new McpServer({ name: "dots-icons", version });
const id = z
  .string()
  .regex(/^[a-z-]+$/)
  .max(64);
const options = z
  .record(z.string(), z.union([z.string().max(48), z.number()]))
  .optional();
function tool(name, description, inputSchema, fn) {
  server.registerTool(
    name,
    {
      description,
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => {
      const value = fn(args);
      return {
        content: [
          {
            type: "text",
            text: typeof value === "string" ? value : JSON.stringify(value),
          },
        ],
      };
    },
  );
}
function icon(name) {
  if (!catalog.has(name)) throw Error("Unknown icon");
  return catalog.get(name);
}
tool(
  "search_icons",
  "Find relevant icons by name or meaning",
  { query: z.string().max(160) },
  ({ query }) =>
    search(icons, query)
      .slice(0, 20)
      .map(({ id, category, tags }) => ({ id, category, tags })),
);
tool(
  "inspect_icon",
  "List style, optical and animation choices",
  { id },
  ({ id }) => ({
    details: details(icon(id)),
    styles: Object.fromEntries(families.map((f) => [f, motions(icon(id), f)])),
  }),
);
tool(
  "render_icon",
  "Get an SVG string using normalized display options",
  { id, options },
  ({ id, options }) =>
    svg(icon(id), {
      ...normalize(icon(id), options),
      label: options?.label,
      uid: exportId(),
    }),
);
tool(
  "compose_icons",
  "Combine up to twelve drawings into inline SVG",
  {
    label: z.string().max(200).optional(),
    layers: z
      .array(
        z.object({
          id,
          options,
          x: z.number().optional(),
          y: z.number().optional(),
          scale: z.number().optional(),
        }),
      )
      .min(1)
      .max(12),
  },
  ({ layers, label }) => render(layers, { label, uid: exportId() }),
);
tool(
  "starter_packs",
  "Get curated icon sets for product workflows",
  {},
  () => packs,
);
tool(
  "component_import",
  "Return per-icon import for the local package",
  { id, target: z.enum(["react", "vue", "icons"]) },
  ({ id, target }) =>
    "import Icon from 'dots-to-icons/" + target + "/" + icon(id).id + ".js'",
);
await server.connect(new StdioServerTransport());
