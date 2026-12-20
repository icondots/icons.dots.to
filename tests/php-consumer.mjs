import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const cwd = mkdtempSync(join(tmpdir(), "dots-php-"));
try {
  const name = "marktopper/dots-icons";
  const url = resolve("dist/php");
  execFileSync("composer", ["validate", "--strict", url + "/composer.json"], {
    cwd,
    stdio: "inherit",
  });
  writeFileSync(
    join(cwd, "composer.json"),
    JSON.stringify({
      repositories: [
        {
          type: "path",
          url,
          options: { symlink: false, versions: { [name]: "dev-test" } },
        },
        { "packagist.org": false },
      ],
      require: { [name]: "dev-test" },
    }),
  );
  execFileSync(
    "composer",
    [
      "install",
      "--no-scripts",
      "--no-plugins",
      "--no-interaction",
      "--no-progress",
    ],
    { cwd, stdio: "inherit" },
  );
  execFileSync(
    "php",
    [
      "-r",
      String.raw`require "vendor/autoload.php";
    $svg=\Dots\Icons\Icon::render("bell","Duet",32,"Updates");
    if (!str_contains($svg, 'width="32"') || !str_contains($svg, 'aria-label="Updates"')) exit(1);
    echo "Installed Composer package rendered a labeled Duet icon.\n";`,
    ],
    { cwd, stdio: "inherit" },
  );
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
