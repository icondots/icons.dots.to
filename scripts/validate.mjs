import parse from "svg-path-parser";
import assert from "node:assert/strict";
const start =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">';
export function readIcon(xml) {
  const lines = xml.trim().split(/\r?\n/);
  assert.equal(lines.shift(), start);
  assert.equal(lines.pop(), "</svg>");
  const icon = {};
  for (const row of lines) {
    const match =
      /^  <path data-part="(body|mark|inset|line|fine|etch|micro)" (?:opacity="0.8" |display="none" )?d="(M[0-9., aAzZqQhHvVlLcCsStTmM-]+)"\/>$/.exec(
        row,
      );
    assert(match && row.length < 1600, row);
    const [, part, d] = match;
    assert.equal(row.includes("display="), part === "micro");
    assert(!icon[part]);
    const commands = parse(d);
    assert(commands.length > 1 && commands.length < 100);
    assert(commands.some((c) => !["M", "Z"].includes(c.code.toUpperCase())));
    assert(
      commands.every((c) =>
        Object.values(c).every(
          (v) => typeof v !== "number" || Math.abs(v) <= 48,
        ),
      ),
    );
    if (part === "body") {
      // SVG implicitly fills open contours, but editable exports preserve them.
      assert(d.endsWith("Z"));
      for (const [index, command] of commands.entries()) {
        if (index && command.code.toUpperCase() === "M")
          assert.equal(commands[index - 1].code.toUpperCase(), "Z", d);
      }
    }
    icon[part] = d;
  }
  assert(icon.body || icon.line);
  assert(!icon.micro || icon.mark);
  assert(icon.body || !(icon.mark || icon.inset || icon.etch));
  return icon;
}
