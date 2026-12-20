const input = document.querySelector("input"),
  grid = document.querySelector("main"),
  icons = __DRAWINGS__;
input.oninput = () => {
  grid.replaceChildren();
  const terms = input.value
    .toLowerCase()
    .split(/[\s-]+/)
    .filter(Boolean);
  const results = icons.filter((i) => {
    const words = [i.id, ...i.tags].join(" ");
    return terms.every((term) => words.includes(term));
  });
  const exact = results.findIndex((i) => i.id === terms.join("-"));
  if (exact > 0) results.unshift(...results.splice(exact, 1));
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
