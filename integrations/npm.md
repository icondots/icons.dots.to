# Dots Icons

[Explore the library](https://icons.dots.to) or [compose an animation](https://icons.dots.to/studio.html).

For a local installation, extract the library ZIP into dots-library and run `npm install ./dots-library`. Once the official npm listing is live, use `npm install dots-to-icons`. Import individual icons to keep unused artwork out of your module graph. Each renderer returns an SVG string. The package includes TypeScript declarations.

```js
import bell from 'dots-to-icons/icons/bell.js'

const svg = bell({
  size: 32, family: 'Duet', color: '#292663', accent: '#e96714',
  motion: 'Ring', trigger: 'hover', label: 'Notifications'
})
```

For React 19 use `import Bell from 'dots-to-icons/react/bell.js'`. For Vue 3.5 use `import Bell from 'dots-to-icons/vue/bell.js'`. Both components accept the same options. The framework packages are optional peers.

Use `label` on meaningful images. Decorative icons default to hidden from assistive technology. Label the button for icon-only controls. Supply a unique `uid` when repeating server-rendered SVGs with masks or effects. Motion honors reduced-motion preferences.

For static SVGs use paths like `dots-to-icons/svg/bell-line.svg`. The package also provides `sprite.svg`, `mask.css` and the command `npx dots-icons search bell`.

The software is MIT licensed. Original Dots icon artwork is CC0 1.0. See the included LICENSE, LICENSE-ARTWORK and NOTICE.md.

[Documentation](https://github.com/marktopper/icons.dots.to) · [Request an icon or report a bug](https://github.com/marktopper/icons.dots.to/issues)
