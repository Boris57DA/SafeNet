// Публикуваме само нужните за сайта файлове, никога цялата работна папка.
import {mkdir, readdir, copyFile, rm} from 'node:fs/promises';
import {resolve, join} from 'node:path';
const root = resolve(import.meta.dirname, '..');
const output = join(root, 'dist');
if (output !== resolve(root, 'dist')) throw Error('Invalid output directory');
await rm(output, {recursive:true, force:true});
await mkdir(output, {recursive:true});
await copyFile(join(root, 'index.html'), join(output, 'index.html'));
for (const [directory, extension] of [['js', '.js'], ['css', '.css']]) {
  await mkdir(join(output, directory));
  for (const entry of await readdir(join(root, directory), {withFileTypes:true})) {
    if (entry.isFile() && entry.name.endsWith(extension) && !entry.name.includes('.local.')) {
      await copyFile(join(root, directory, entry.name), join(output, directory, entry.name));
    }
  }
}
console.log('Built dist/: index.html, js/*.js, css/*.css only.');
