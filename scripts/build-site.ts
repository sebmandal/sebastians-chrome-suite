import { build } from "esbuild";
import { copyFile, readFile, writeFile } from "node:fs/promises";

// The two layouts share navigation, installation instructions and search.
const home = await readFile("site/index.html", "utf8");
function fragment(start: string, end: string) {
  const from = home.indexOf(start);
  const to = home.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error("Missing site fragment " + start);
  return home.slice(from, to + end.length);
}
const layout = await readFile("scripts/bliss/page.html", "utf8");
const page = layout
  .replace(
    "<!-- navigation -->",
    fragment("<header>", "</header>").replace(
      'src="mark.svg"',
      'src="../mark.svg"',
    ),
  )
  .replace(
    "<!-- download -->",
    fragment('<button class="primary" data-install>', "</button>"),
  )
  .replace(
    "<!-- dialogs -->",
    [
      fragment('<dialog id="install"', "</dialog>"),
      fragment('<dialog id="search"', "</dialog>"),
    ]
      .join("\n")
      .replace("sebastians-chrome-suite.zip", "../sebastians-chrome-suite.zip"),
  );

await writeFile("site/bliss/index.html", page);
await copyFile("node_modules/three/LICENSE", "site/bliss/three-LICENSE.txt");
await copyFile("node_modules/lenis/LICENSE", "site/lenis-LICENSE.txt");
await build({
  entryPoints: ["scripts/bliss/scene.js", "scripts/scroll.js"],
  bundle: true,
  format: "esm",
  minify: true,
  target: "chrome123",
  outdir: "site",
  outbase: "scripts",
});
