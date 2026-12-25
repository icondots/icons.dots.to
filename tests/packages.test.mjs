import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
const json = (path) => JSON.parse(readFileSync(path));
test("release manifests keep publication scoped to the library", () => {
  const root = json("package.json");
  const pkg = json("dist/library/package.json");
  assert(root.private && json("dist/mcp/package.json").private);
  assert(!pkg.private);
  assert.equal(pkg.publishConfig.access, "public");
  assert.equal(pkg.name, "dots-to-icons");
  assert.equal(pkg.version, root.version);
  const github = "https://github.com/icondots/";
  const source = github + "icons.dots.to";
  const php = json("dist/php/composer.json");
  const editor = json("dist/vscode/package.json");
  assert.equal(php.name, "marktopper/dots-icons");
  assert.equal(php.support.source, github + "dots-icons-php");
  assert.equal(php.support.issues, source + "/issues");
  assert.equal(pkg.repository.url, "git+" + source + ".git");
  assert.equal(editor.repository.url, source + ".git");
  for (const manifest of [pkg, editor])
    assert.equal(manifest.bugs.url, source + "/issues");
  for (const file of ["index.html", "developers.html", "studio.html"]) {
    const page = readFileSync("dist/site/" + file, "utf8");
    assert(page.includes(source + "/issues"), file);
  }
  assert.equal(json("dist/vscode/package.json").version, root.version);
  assert.equal(json("dist/extension/manifest.json").version, root.version);
  // Source manifests hold a placeholder, so a missed build step is visible.
  assert.equal(json("integrations/extension/manifest.json").version, "0.0.0");
  assert.equal(json("integrations/vscode/package.json").version, "0.0.0");
  // The hosted loader lives in a versioned folder. Snippets must follow it.
  for (const file of ["site/app.js", "site/studio.js", "site/developers.html"])
    for (const [, version] of readFileSync(file, "utf8").matchAll(
      /\/v(\d+\.\d+\.\d+)\/dots\.js/g,
    ))
      assert.equal(version, root.version, file);
  for (const folder of ["library", "php", "vscode", "figma"]) {
    for (const file of ["README.md", "LICENSE", "LICENSE-ARTWORK", "NOTICE.md"])
      assert(readFileSync("dist/" + folder + "/" + file).length > 100);
  }
});
test("Figma package inserts only known vectors and handles import failures", () => {
  const manifest = json("dist/figma/manifest.json");
  assert.equal(manifest.documentAccess, "dynamic-page");
  assert.deepEqual(manifest.networkAccess.allowedDomains, ["none"]);
  const messages = [];
  const figma = {
    showUI() {},
    ui: {},
    viewport: { center: { x: 50, y: 80 } },
    currentPage: { selection: [] },
    notify: (m) => messages.push(m),
    createNodeFromSvg: (svg) => {
      assert.match(svg, /^<svg/);
      assert(!svg.includes("currentColor"));
      return { width: 24, height: 24 };
    },
  };
  runInNewContext(readFileSync("dist/figma/code.js", "utf8"), {
    figma,
    __html__: "",
  });
  figma.ui.onmessage("unknown-icon");
  assert.equal(messages.length, 0);
  figma.ui.onmessage("search");
  const [node] = figma.currentPage.selection;
  assert.equal(node.name, "Dots / search");
  assert.equal(node.x, 38);
  assert.equal(node.y, 68);
  figma.createNodeFromSvg = () => {
    throw Error("import");
  };
  figma.ui.onmessage("bell");
  assert.match(messages.at(-1), /Could not import/);
  assert.equal(figma.currentPage.selection[0], node);
});
test("VS Code ignores stale selections", async () => {
  const selection = { isEqual: (s) => s === selection };
  let edits = 0,
    command;
  const activeTextEditor = {
    document: { version: 1 },
    selection,
    edit: async (f) => {
      f({
        replace(s, svg) {
          assert.equal(s, selection);
          assert.match(svg, /^<svg/);
          edits++;
        },
      });
      return true;
    },
  };
  const window = {
    activeTextEditor,
    showInformationMessage() {},
    showQuickPick: async (rows, settings) => {
      const row = rows.find((i) => i.label === "screen-reader");
      assert(settings.matchOnDescription);
      assert.match(row.description, /screen reader/);
      return row;
    },
  };
  const vscode = {
    window,
    commands: {
      registerCommand: (name, fn) => {
        assert.equal(name, "dots.insert");
        command = fn;
      },
    },
  };
  const context = {
    exports: {},
    require: (n) => (n === "vscode" ? vscode : json("dist/vscode/icons.json")),
  };
  runInNewContext(readFileSync("dist/vscode/extension.cjs", "utf8"), context);
  context.exports.activate({ subscriptions: [] });
  await command();
  assert.equal(edits, 1);
  window.showQuickPick = async (rows) => {
    activeTextEditor.document.version++;
    return rows[0];
  };
  await command();
  assert.equal(edits, 1);
});
