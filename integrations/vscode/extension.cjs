const vscode = require("vscode");
const drawings = require("./icons.json");
exports.activate = (context) => {
  context.subscriptions.push(
    vscode.commands.registerCommand("dots.insert", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showInformationMessage(
          "Open an editable document to insert an SVG.",
        );
        return;
      }
      const version = editor.document.version;
      const selection = editor.selection;
      const item = await vscode.window.showQuickPick(
        drawings.map(({ id, tags }) => ({
          label: id,
          description: (id.includes("-")
            ? [id.replaceAll("-", " "), ...tags]
            : tags
          ).join(" "),
        })),
        {
          matchOnDescription: true,
          placeHolder: "Find a Dots icon by name or keyword",
        },
      );
      if (!item) return;
      if (
        editor !== vscode.window.activeTextEditor ||
        editor.document.version !== version ||
        !editor.selection.isEqual(selection)
      ) {
        vscode.window.showInformationMessage(
          "The editor changed. Run Insert SVG again at the new selection.",
        );
        return;
      }
      const svg = drawings.find((i) => i.id === item.label).svg;
      if (!(await editor.edit((builder) => builder.replace(selection, svg))))
        vscode.window.showErrorMessage("Could not insert SVG in this editor.");
    }),
  );
};
