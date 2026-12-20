import { readFileSync, writeFileSync } from "node:fs";
const path = (name) => new URL("../supabase/" + name, import.meta.url);
const read = (name) => readFileSync(path(name), "utf8").replaceAll("\r", "").trimEnd();
const marker = "-- RADIO 17 SCHEMA";
const old = read("schema.sql").split(marker)[0].trimEnd();
const parts = ["migrations/003-radio.sql", "radio-seed.sql", "migrations/004-practice.sql"];
writeFileSync(
  path("schema.sql"),
  [old, marker, ...parts.map((name) => "-- SOURCE: " + name + "\n" + read(name))].join("\n\n") + "\n",
);
