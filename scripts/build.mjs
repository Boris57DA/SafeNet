// Публикуваме само нужните за сайта файлове, никога цялата работна папка.
import { mkdir, readdir, copyFile, rm } from "node:fs/promises";
import { resolve, join } from "node:path";
const root = resolve(import.meta.dirname, "..");
const output = join(root, "dist");
if (output !== resolve(root, "dist")) throw Error("Invalid output directory");
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await copyFile(join(root, "index.html"), join(output, "index.html"));
for (const [directory, extension] of [
  ["js", ".js"],
  ["css", ".css"],
]) {
  await mkdir(join(output, directory));
  for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(extension) && !entry.name.includes(".local.")) {
      await copyFile(join(root, directory, entry.name), join(output, directory, entry.name));
    }
  }
}
await mkdir(join(output, "assets"));
for (const name of [
  "mark.svg",
  "shield.svg",
  "lock.svg",
  "manrope-cyrillic.woff2",
  "manrope-latin.woff2",
  "Manrope-LICENSE.txt",
]) {
  await copyFile(join(root, "assets", name), join(output, "assets", name));
}
console.log("Built dist/ with game files, graphics and fonts.");
