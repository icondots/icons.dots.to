# Studio preview 0.2.0

This update adds 2,236 original drawings. The catalog now has 2,500 standalone drawings and 259 composed actions, giving 2,759 addressable entries and 33,108 static SVGs across twelve treatments. 376 standalone designs have extra optical geometry. The renderer exposes 1,000 named motions across the catalog, plus Still. The studio supports original SVG, raster exports, local kits and editable compositions.

The explorer loads names, filter metadata and the first 128 drawings together. The first search fetches the complete synonym index once. Each drawing sheet includes its own tags so a direct link does not require the synonym index. If the index fails to load, the explorer still searches names, categories and available tags and offers a retry. It fetches additional artwork in groups of up to 64 as needed. The index includes motion names for immediate filtering. If the index revision and application differ, the explorer bypasses the browser cache to retrieve the current full catalog and matching motion library together. The explorer loads additional keyframes on selection or when opening a shared link. The complete `/catalog.json` and `/icons.json` remain available for Studio and external clients.

## Scope and next milestones

The drawing count excludes composed actions, styles and sizes. The animation count includes 936 drawing-specific effects, 13 transitions and 51 shared motions. Studio supports synchronized team collections through a shared folder in compatible browsers. Your storage provider handles access and file synchronization. The [PHP package](https://packagist.org/packages/marktopper/dots-icons) is available on Packagist. The npm and editor listings and native Figma verification remain pending. Studio Gallery includes curated examples. Requests, gallery submissions and voting use GitHub issues. WebM uses a white background. Studio exports editable vector Lottie for compatible artwork and offers embedded PNG frames for browser effects. Avoid publishing unverifiable counts or promising registry availability.

## Checks

1. Run npm ci and all README checks from a fresh checkout. CI builds twice and compares the generated tree. Examine the contact sheets for clipping, weight, recognizable silhouettes and small-size counters. Check keyboard navigation, the accessibility tree and screen reader behavior with actual assistive technology before a production release.
2. Verify MIT for software, CC0 for original icon designs, and separate notices for the site fonts. Check the packed archives before distribution.
3. For a separately authorized deployment, use npm ci and npm run build on Node 24. Use dist/site as the static output alongside the api/icon.js function and vercel.json rewrite. Verify /i/bell.svg?family=Duet and CORS from another origin. A plain file host can serve the static library without the image API. Test the preview URL, direct query links, assets, clipboard on HTTPS and the request form. Verify the previous release can be restored.
4. Only with approval, configure icons.dots.to at the chosen hosting provider and use its verified DNS target. Confirm TLS, cache invalidation and production smoke checks. Keep package publication separate. The root and MCP manifests stay private. Only the generated dist/library directory can be published to npm. See [distribution checks](distribution.md).

Use site/social.png for GitHub's social preview. The website references the same artwork.
