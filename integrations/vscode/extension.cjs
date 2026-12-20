const vscode = require("vscode");
const drawings = require("./icons.json");
exports.activate = (context) => {
  context.subscriptions.push(
    vscode.commands.registerCommand("dots.insert", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) return;
      const item = await vscode.window.showQuickPick(
        drawings.map(({ id, tags }) => ({
          label: id,
          description: tags.join(" "),
        })),
        { matchOnDescription: true },
      );
      if (!item || editor !== vscode.window.activeTextEditor) return;
      const svg = drawings.find((i) => i.id === item.label).svg;
      await editor.edit((builder) => builder.replace(editor.selection, svg));
    }),
  );
};
