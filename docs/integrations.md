# Using the development builds

Run npm ci and npm run build. Start the local server with npm start. All archives are generated under dist/site. The public website uses root paths. Keep the loader and its sibling JSON files together when self-hosting. The versioned loader is a preview and older versions require retaining their directories on upgrades.

## Team collections

In Studio, open **Kits** and connect a dedicated folder on a shared drive or a locally synced folder. Give teammates read and write access through the storage provider. Each participant connects the same folder and grants access in their browser. This needs HTTPS or localhost and a browser with the File System Access directory picker. Reconnect after reloading the page. Other browsers can still exchange kit JSON.

Choose **Share a copy of the local kit** to create a team collection. Local kits, favorites and drafts remain separate. Use the team controls to add the active drawing, replace or remove a member, or copy a team version back to local kits. Studio checks for incoming changes every six seconds while Kits is visible. The drive handles transport, permissions, availability and backups. Studio has no hosted team service.

Each edit writes a new JSON revision. Anyone with folder access may see the entire history, including names, labels and removed drawings. Use a dedicated folder with trusted collaborators. Keep revision files intact. If two people save independently, compare the branches, copy both to local kits as needed, then select **Keep this version** on the desired branch. Add missing drawings back from your local copies. Earlier files remain on disk. A stale write pauses sync so you can refresh and retry. Each revision holds up to 128 drawings and 2 MB. Start a new folder before reaching 5,000 revision files.

## Web and design

- The explorer can copy SVG, framework code, an image URL or a Web Component. Studio adds positioning, badges, tiling, gradient paint, mirroring, rotation, local history and project kits. The JSON export contains layer data. A kit is an array of those arrays.
- Use the Layers tab to change stacking order, drag the active layer or type coordinates. Bounds show the export viewport. Content moved outside the viewport is intentionally cropped.
- The SVG export includes CSS motion. Static SVG and regular PNG, ICO and WebP use the resting drawing. APNG and PNG frames sample a single automatic cycle including delay, capped at 72 frames. Reduced motion disables timeline capture. WebM records in real time on white where MediaRecorder supports it. Keep the tab visible until the file downloads. Studio offers two Lottie JSON downloads. Keep drawing JSON for round trips to Studio. Verify output in the intended viewer. Duplicate inline compositions need unique IDs.

### Lottie exports

Choose a motion in Studio, open Export and select **Vector Lottie**. Each icon becomes a named shape layer. Paths, cubic handles, stroke widths, solid colors and transforms remain editable. The file samples one cycle including delays on a 60 fps timeline, with interpolated keyframes between samples. Playback uses the exported dimensions. The file contains no images and requires no network resources. Tests play representative exports in lottie-web and compare the first, middle and last frames with the browser rendering.

For text badges, Ink cutout masks, gradients, filters, shadows, glow or clip effects, use **Lottie with PNG frames**. This option preserves those effects as embedded images. Studio reports unsupported vector features instead of silently flattening your drawing. Both formats respect reduced motion when capturing an animation.
- The Web Component example in developers.html supports size, color, family, motion, options JSON or layers JSON. The alternate attribute selects the second icon for an active element. Clock supports live local time. Signal, volume and battery accept value from 0 to 100. Provide text for important state. External images using /i/{id}.svg play automatically and accept normalized options. URL-encode hex colors.
- Search combines tags, a small multilingual synonym list, spelling tolerance and curated topic mappings. Matching an image compares a 16 by 16 luminance mask against standalone drawings. This can miss outlines on dark backgrounds.

## Local tools

- Run node dist/library/cli.mjs for help. Search by phrase, inspect packs, generate an initial dots.json, add icons, build a Studio kit, print a sprite, or inspect compressed sizes. Use --family=Ink, --pack=Arcade, --motion=Pulse and --out=folder. Choose an unused directory for every export.
- The migrate command prints a proposal for simple named React imports from Lucide, Heroicons, Tabler, Phosphor and react-icons. It does a text match and leaves unsupported lists unchanged. Check every change, especially comments, props, nested imports and aliases. It never writes the source.
- MCP uses stdio. Launch node with the absolute path to dist/mcp/mcp.mjs. The root npm install supplies its dependencies. Install the separate archive's dependencies when using it outside the repository. Tools expose search, styles, motions, SVG, layered compositions, packs and imports. No external service is required at runtime.
- The standalone PHP adapter reads the generated static assets. Install the [Packagist release](https://packagist.org/packages/marktopper/dots-icons) with `composer require marktopper/dots-icons`. The [PHP repository](https://github.com/icondots/dots-icons-php) publishes the files generated in dist/php. Its discoverable service provider registers x-dots::icon. Livewire may supply the name via Blade binding. Only use trusted template code.
- For VS Code, launch the extracted vscode folder in an extension development host. For Chromium, use Load unpacked on the extension folder. For Figma, create a local plugin, retain the assigned plugin ID and use the built manifest settings, code.js and index.html. These prototypes operate offline on the Line set. Test the real host before distributing.

## Distribution

The root and MCP manifests stay private. The generated library is ready for npm packaging and has no confirmed registry listing. Publishing to registries, stores and plugin marketplaces is separate. Static assets, examples and integration archives are served directly from the site. Keep both license files with redistributions of the combined toolkit.
