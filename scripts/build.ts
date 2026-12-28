import { build } from "esbuild";
import { mkdir, readFile, writeFile, copyFile, cp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { catalog } from "../src/catalog.ts";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const entries: Record<string, string> = {
  worker: "src/chrome/worker.ts",
  popup: "src/chrome/popup.ts",
};
for (const { id, bridge } of catalog) {
  if (!/^[a-z][a-z0-9-]*$/.test(id) || id in entries || id.endsWith("-bridge"))
    throw new Error("Invalid or duplicate module id: " + id);
  entries[id] = "src/modules/" + id + "/entry.ts";
  if (bridge) entries[id + "-bridge"] = "src/modules/" + id + "/bridge.ts";
}
const manifest = {
  manifest_version: 3,
  name: "Sebastian's Chrome Suite",
  version,
  minimum_chrome_version: "123",
  icons: Object.fromEntries(
    [16, 32, 48, 128].map((size) => [size, "icons/" + size + ".png"]),
  ),
  description:
    "Watch fullscreen videos in a resizable window without Chrome's navigation bar. Let sites handle Ctrl+K and Cmd+K.",
  permissions: ["scripting", "storage"],
  host_permissions: ["http://*/*", "https://*/*"],
  background: { service_worker: "worker.js" },
  action: { default_popup: "popup.html" },
};
await rm("dist", { recursive: true, force: true });
await mkdir("dist");
await build({
  entryPoints: entries,
  bundle: true,
  platform: "browser",
  target: "chrome123",
  format: "iife",
  outdir: "dist",
});
await copyFile("src/chrome/popup.html", "dist/popup.html");
await cp("src/chrome/icons", "dist/icons", { recursive: true });
await copyFile("LICENSE", "dist/LICENSE");
await copyFile("THIRD_PARTY_NOTICES.txt", "dist/THIRD_PARTY_NOTICES.txt");
await writeFile("dist/manifest.json", JSON.stringify(manifest, null, 2) + "\n");
console.log("Load unpacked from " + resolve("dist"));
