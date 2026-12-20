# Distribution checks

Build from a clean checkout of the intended release revision with Node 24, PHP 8.1+ and Composer 2. Run `npm ci`, `npm test`, `npm run consumer`, `php tests/php.php`, `node tests/php-consumer.mjs`, `npm run visual` and `npm run artifacts`. Install Playwright's Chromium if needed. CI attaches the distribution files after the checks pass. These are development artifacts until released by the owner.

## npm

The workspace and MCP adapter stay private. Inspect the tarball in dist/release, run `npm publish ./dist/library --ignore-scripts --dry-run` and confirm the registry, version and publisher with `npm whoami`. Publish the exact checked tarball only after release approval. Verify by installing the public version in a clean project and running the CLI search and component examples. The icon modules use direct subpath imports.

## Composer

The PHP archive is self-contained. Its composer.json, class files, views, notices and svg directory belong at the root of the public Composer distribution repository. Tag the reviewed contents with the matching version, submit the repository URL to Packagist under the authorized vendor and verify a clean versioned installation. The local Composer smoke test uses a mirrored path package and checks autoloading without a registry.

## VS Code

From the repository root, use a temporary profile with an isolated extensions directory. Run the extension development test in a separate window.

    code --user-data-dir "$PROFILE" --extensions-dir "$EXTENSIONS" --disable-extensions --skip-welcome --new-window --extensionDevelopmentPath="$PWD/dist/vscode" --extensionTestsPath="$PWD/tests/vscode.cjs" --wait

Point PROFILE and EXTENSIONS to fresh temporary directories first. The test opens an untitled document and selects an icon. Confirm the test output in the renderer log. Install the .vsix in the temporary profile and check `code --list-extensions --show-versions` using the same profile flags. The Marketplace publisher must own the marktopper identity. Upload the reviewed VSIX and confirm the listing and a fresh installation.

## Figma

Create or select the plugin in Figma Desktop using the owner account. Set DOTS_FIGMA_PLUGIN_ID to its assigned numeric ID before building. It is a public identifier. With no ID, the generated archive is a development template. Import the generated manifest, test search, keyboard navigation and inserting an editable icon on a new page. Check offline use, viewport positioning, undo and empty results. Submit the verified plugin from the owner account and track Community review separately.

No CI job publishes to registries or marketplaces. Keep credentials outside the repository.
