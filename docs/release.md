# Preview 0.1.0

107 independent concepts, 321 standard static files, three visual families and 42 concepts with additional optical treatment. Optional SVG/CSS playback includes ten motion presets plus Still. No Lottie, native Laravel package or separate animation runtime. This is a local release candidate.

## Checks

1. Run npm ci and all README checks from a fresh checkout. CI builds twice and compares the generated tree. Examine the contact sheets for clipping, weight, recognizable silhouettes and small-size counters. Check keyboard navigation, the accessibility tree and screen reader behavior with actual assistive technology before a production release.
2. Confirm owner-approved licenses for artwork and code. Update notices, the explorer, package manifests and README. Review font notices and dependency licenses. Recheck that the package contains only the intended build files.
3. For a separately authorized deployment, use npm ci and npm run build on Node 24. Publish only dist/site at the origin root with correct SVG, CSS, JS and WOFF2 MIME types. Test the preview URL, direct query links, assets, clipboard on HTTPS and the request form. Verify the previous release can be restored.
4. Only with approval, configure icons.dots.to at the chosen hosting provider and use its verified DNS target. Confirm TLS, cache invalidation and production smoke checks. Keep package publication separate. Both package manifests are private until an owner-approved release.

Use site/social.png for GitHub's social preview. The website references the same artwork.
