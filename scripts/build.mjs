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
    if (["campaign-data.js", "demo-data.js", "new-missions.js"].includes(entry.name)) continue;
    if (entry.isFile() && entry.name.endsWith(extension) && !entry.name.includes(".local.")) {
      await copyFile(join(root, directory, entry.name), join(output, directory, entry.name));
    }
  }
}
await mkdir(join(output, "assets"));
for (const name of [
  "mark.svg",
  "manrope-cyrillic.woff2",
  "manrope-latin.woff2",
  "Manrope-LICENSE.txt",
]) {
  await copyFile(join(root, "assets", name), join(output, "assets", name));
}
await mkdir(join(output, "films"));
for (let i = 0; i < 33; i++) {
  for (const suffix of [".mp4", "-en.mp4"]) {
    const name = String(i).padStart(2, "0") + suffix;
    await copyFile(join(root, "films", name), join(output, "films", name));
  }
}
for (let i = 0; i < 33; i++) {
  if (i % 11 === 10) continue;
  for (const suffix of [".jpg", "-en.jpg"]) {
    const name = "frame-" + i + suffix;
    await copyFile(join(root, "films", name), join(output, "films", name));
  }
}
for (let i = 0; i < 3; i++) {
  const name = "cover-" + i + ".jpg";
  await copyFile(join(root, "films", name), join(output, "films", name));
}
console.log("Built Three Seconds Missing, 33 films in BG and EN.");
