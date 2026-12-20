const drawings = __DRAWINGS__;
figma.showUI(__html__, { width: 320, height: 410 });
figma.ui.onmessage = (id) => {
  const drawing = drawings.find((i) => i.id === id);
  if (!drawing) return;
  let node;
  try {
    node = figma.createNodeFromSvg(drawing.svg);
  } catch {
    figma.notify("Could not import " + id + " as SVG", { error: true });
    return;
  }
  node.name = "Dots / " + id;
  node.x = figma.viewport.center.x - node.width / 2;
  node.y = figma.viewport.center.y - node.height / 2;
  figma.currentPage.selection = [node];
  figma.notify("Inserted " + id);
};
