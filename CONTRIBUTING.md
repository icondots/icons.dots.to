# Drawing for Dots

By contributing, you agree to dedicate your own original icon designs under CC0 1.0 and license your code under MIT. Keep logos and third-party material separate.

Request an icon with its use case and search terms. For additions, draw new geometry. Keep a single readable SVG in artwork/ and add its lowercase kebab-case ID to catalog.json with a category and space-separated synonyms. Never rename an exported ID in place. Retain the former path as a re-export and search alias, test both names and document any deprecation before removing it in a major release.

## Grid

All families share a 24×24 viewBox. Center at 12,12. Aim for a 19-unit optical box and a two-unit centerline inset. Round forms can overshoot flat neighbors by half a unit. Favor open counters, 1.5-unit rectangle radii and at least three units between parallel strokes. Use round joins and caps for the canonical file. Sharp sets square caps and miter joins with a miter limit of 2.

- Line uses a 1.75-unit pen, open interiors and sparse marks. Keep the primary contour readable at 16 px.
- Ink closes the silhouette with a 1.5-unit boundary and subtracts interior marks with a 1.65-unit mask. Pure line symbols use a 2.7-unit pen. Leave enough negative space between cuts.
- Duet uses Line geometry plus a 32% secondary wash. Use the accent for interior marks and outside strokes. With multiple open subpaths, reserve the first for the main gesture, followed by accent strokes.

- Soft increases stroke weight. Sharp preserves angles. Pop uses 70% fill and a third accent. Glass uses a gradient pen and light wash.
- Depth offsets the silhouette. Sticker adds an outer stroke. Isometric projects the drawing and offsets a second layer. Sketch uses a subtle displacement filter. Blueprint adds fine construction guides. Check margins with these effects active.
- Use actions.json for composed actions. Keep standalone counts separate. Add custom animation mappings only for visible path roles. Verify reduced motion and that the endpoint is usable.

Start from calendar.svg. Keep the header and path grammar exact. Use body for closed surfaces, mark for internal cuts, line for exterior strokes, fine for optional lines hidden in Micro and etch for interior marks added in Detailed. A hidden micro path replaces mark at small sizes. Use one path per role, absolute M to begin each subpath and Z to close bodies. Auto chooses Micro through 16 px and Detailed from 48 px. Use distinct geometry only where it improves recognition.

Run all README checks, inspect each sheet, compare neighbors at 12, 16, 24 and 40 px, inspect high-DPI and both themes, and include comparison images in your PR. Check exported icons on a transparent ground. Never edit generated output. Include only artwork you have rights to contribute.
