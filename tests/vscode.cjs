// Run via VS Code's isolated extension test host, see docs/distribution.md.
const assert = require("node:assert/strict");
const vscode = require("vscode");
exports.run = async function () {
  const ext = vscode.extensions.getExtension("marktopper.dots-icons");
  assert(ext, "Extension not discovered");
  await ext.activate();
  const doc = await vscode.workspace.openTextDocument({
    language: "html",
    content: "replace",
  });
  const editor = await vscode.window.showTextDocument(doc);
  editor.selection = new vscode.Selection(0, 0, 0, 7);
  const pending = vscode.commands.executeCommand("dots.insert");
  // The host queues QuickPick commands asynchronously.
  await new Promise((resolve) => setTimeout(resolve, 500));
  await vscode.commands.executeCommand(
    "workbench.action.acceptSelectedQuickOpenItem",
  );
  await Promise.race([
    pending,
    new Promise((_, reject) =>
      setTimeout(() => reject(Error("No selection")), 5000),
    ),
  ]);
  assert.match(doc.getText(), /^<svg .*<\/svg>$/);
  await vscode.commands.executeCommand(
    "workbench.action.revertAndCloseActiveEditor",
  );
  console.log("Dots Icons inserted an SVG into the VS Code test document.");
};
