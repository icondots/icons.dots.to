const input = document.querySelector("input"),
  grid = document.querySelector("main"),
  icons = __DRAWINGS__;
input.oninput = () => {
  grid.replaceChildren();
  const results = icons.filter((i) =>
    [i.id, ...i.tags].join(" ").includes(input.value.trim().toLowerCase()),
  );
  document.querySelector("p").textContent = results.length
    ? results.length + " icons · select to insert"
    : "No results. Try a shorter search.";
  for (const { id, svg } of results) {
    const b = document.createElement("button");
    b.title = id;
    b.setAttribute("aria-label", id);
    b.innerHTML = svg;
    b.onclick = () => parent.postMessage({ pluginMessage: id }, "*");
    grid.append(b);
  }
};
input.oninput();
