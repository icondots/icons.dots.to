const input = document.querySelector("input"),
  grid = document.querySelector("main"),
  icons = __DRAWINGS__;
input.oninput = () => {
  grid.replaceChildren();
  for (const { id, tags, svg } of icons.filter((i) =>
    [i.id, ...i.tags].join(" ").includes(input.value.toLowerCase()),
  )) {
    const b = document.createElement("button");
    b.title = id;
    b.setAttribute("aria-label", id);
    b.innerHTML = svg;
    b.onclick = () => parent.postMessage({ pluginMessage: id }, "*");
    grid.append(b);
  }
};
input.oninput();
