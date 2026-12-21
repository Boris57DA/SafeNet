import { withStory } from "../js/feed.js";
import { scenarios, choices } from "../js/demo-data.js";
import { writeFileSync } from "node:fs";
const sql = (x) => "'" + JSON.stringify(x).replaceAll("'", "''") + "'";
const rows = scenarios.map((mission, i) => {
  mission = withStory(mission);
  const answers = choices.filter((c) => c.scenario_id === mission.id);
  if (answers.length !== 3 || answers.filter((x) => x.is_correct).length !== 1) throw Error(mission.id);
  return "(" + (i + 1) + "," + sql(mission) + "," + sql(answers) + ")";
});
writeFileSync(
  new URL("../supabase/radio-seed.sql", import.meta.url),
  "insert into radio.catalog(seq,scenario,options) values\n" +
    rows.join(",\n") +
    "\non conflict(seq) do update set scenario=excluded.scenario,options=excluded.options;\n",
);
