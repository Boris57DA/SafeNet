import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'../supabase');
const sources=['migrations/001-stage2.sql','accounts.sql','levels-3-4.sql','stage3.sql','migrations/002-chapters.sql'];
let sql='-- Complete schema for a NEW empty Supabase project. Then run seed.sql.\n-- Existing Stage 3 project: run migrations/002-chapters.sql and seed.sql.\n-- Generated from versioned SQL files; do not run on an existing database.\nbegin;\n';
for(const file of sources){
  const source=(await readFile(resolve(root,file),'utf8')).replace(/^\s*(begin|commit);\s*$/gmi,'');
  sql+='\n-- SOURCE: '+file+'\n'+source+'\n';
}
await writeFile(resolve(root,'schema.sql'),sql+'\ncommit;\n');
console.log('Full schema generated; no database was changed.');
