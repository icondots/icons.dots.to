# Dots Icons

![Dots Icons](site/social.png)

107 original drawings across 14 categories. Explore Line, Ink and Duet, try motion and export inline SVG. The explorer is designed for icons.dots.to. This repository is a preview. [Licensing is pending](NOTICE.md).

## Local preview

Use Node 24.2+ and npm. Run these commands from the repository root.

    npm ci
    npm test
    npm start

Open http://127.0.0.1:4173 and press / to search. Press Enter on a drawing to reach the inspector and Escape to return. Select a drawing, change the controls, and copy SVG or download the file. The link button preserves the configuration. Favorites and history stay in local storage.

## Files and packages

The build reads artwork/ and catalog.json. It writes the static explorer to dist/site and a local, dependency-free ESM core with optional framework adapters to dist/library. Run npm pack ./dist/library in the project root and install the resulting local .tgz in a consumer with npm install /path/to/archive.tgz. No registry install is available.

Import each icon directly. Only the selected drawing and shared renderer enter the module graph.

    import draw from 'dots-to-icons/icons/bell.js'
    const markup = draw({family:'Duet', color:'#292663', accent:'#e96714',
      size:32, motion:'Shake', trigger:'hover', label:'Notifications'})

The same call works in TypeScript. For React 19 and Vue 3.5, use the matching component and camelCase options.

    import Bell from 'dots-to-icons/react/bell.js'
    export default function Alerts() {
      return <button aria-label="Notifications"><Bell family="Ink" size={20}/></button>
    }

    <script setup>
    import Bell from 'dots-to-icons/vue/bell.js'
    </script>
    <template><Bell label="Notifications" family="Line" :size="20" /></template>

Copy the svg directory, mask.css and sprite.svg from dist/library to the public root of a static app or a Blade project. Use a same-origin sprite. External images use their own colors. Masks use the Line silhouette. These files use standard detail and static artwork.

    <img alt="" src="/svg/bell-ink.svg" width="20" height="20">
    <svg aria-hidden="true" width="24" height="24"><use href="/sprite.svg#bell-line"/></svg>
    <link rel="stylesheet" href="/mask.css">
    <span aria-hidden="true" class="dots-bell"></span>

## Rendering options

- family accepts Line, Ink or Duet. size sets width and height in px from 12 to 512. weight adjusts Line and Duet between 1 and 2.25 grid units. Ink fixes its weight.
- detail accepts Auto, Micro, Standard or Detailed. Unsupported options fall back to Auto. See [drawing rules](CONTRIBUTING.md).
- color inherits currentColor by default. accent defaults to #ff602c. Both accept six-digit hex or currentColor. Inline CSS can override --dots-primary and --dots-secondary. Set both equal for one hue. Extra color slots are ignored. Duet uses a translucent fill and solid accent marks where applicable. Open single-path symbols keep their primary stroke.
- motion defaults to Still. All drawings support Appear, Fade, Pulse and Tint. Line also supports Draw. Some icons support Spin, Turn, Bounce or Shake. Menu has a Close transition via CSS path interpolation in compatible browsers. Unavailable movement falls back to Still.
- trigger accepts auto, hover or press. Use inline SVG inside a native button for pointer, touch and keyboard feedback. Replay in the explorer forces automatic playback. An exported SVG has its own CSS. An image element cannot receive these internal interactive triggers. Sites that disallow inline styles should use the static assets.
- speed is duration in ms (120–10000), delay is 0–5000 ms, loops is 1–20 total iterations or infinite. direction accepts normal, reverse or alternate. ease accepts linear, ease-in, ease-out or ease-in-out. Prefer a single iteration. Motion runs only with no system preference for reduced motion. The explorer suspends offscreen or hidden playback. Consumers should remove inactive icons or pause animations via getAnimations({subtree:true}). No player required.
- Decorative by default. Supply label for a meaningful image. Name an icon-only control on the button and keep its icon decorative. Never convey state only through color or movement. Provide text for loading and errors. Test contrast against the real background. Use the actual navigation direction for arrows. Localize metaphors like mailboxes, payment and gestures before use.
- uid namespaces Ink masks. The adapters supply per-instance IDs. Assign stable unique IDs for repeated server-rendered SVGs and multiple roots. Rename mask IDs and references when pasting identical inline markup twice.

## Verification and release

    npm test
    npm run consumer
    npx playwright install chromium
    npm run visual

Visual checks use local Chrome on macOS when installed. Inspect reports/ for all-category contact sheets and screenshots. Regenerate the social image with node scripts/social.mjs after building. See [release checklist](docs/release.md), [design references](docs/research.md) and [contribution rules](CONTRIBUTING.md).
