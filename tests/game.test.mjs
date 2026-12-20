import test from "node:test";
import assert from "node:assert/strict";
import {
  chapters,
  missionIds,
  chapterOf,
  summarize,
  nextMission,
  gradeDemo,
  unlocked,
} from "../js/game.js";
import { scenarios, choices } from "../js/demo-data.js";
import { translations } from "../js/translations.js";
test("three chapters of ten unlock only after the previous answers", () => {
  assert.deepEqual(
    chapters.map((c) => c.length),
    [10, 10, 10],
  );
  assert.equal(new Set(missionIds).size, 30);
  assert.deepEqual(
    scenarios.map((s) => s.id),
    missionIds,
  );
  assert.equal(choices.length, 90);
  assert.equal(new Set(choices.map((c) => c.id)).size, 90);
  for (const s of scenarios) assert.equal(chapterOf(s.id) + 1, s.difficulty_level);
  const done = (n) => missionIds.slice(0, n).map((scenario_id) => ({ scenario_id, is_correct: true }));
  for (const n of [10, 20]) {
    assert.equal(unlocked(missionIds[n], scenarios, done(n - 1)), false);
    assert.equal(unlocked(missionIds[n], scenarios, done(n)), true);
    assert.equal(nextMission(scenarios, done(n)), missionIds[n]);
  }
  assert.equal(nextMission(scenarios, done(29)), 9);
  assert.equal(
    nextMission(
      scenarios,
      Array.from({ length: 9 }, (_, i) => ({ scenario_id: i + 1, is_correct: true })),
    ),
    10,
  );
});
test("all missions have three choices and exactly one correct answer", () => {
  for (const s of scenarios) {
    const rows = choices.filter((c) => c.scenario_id === s.id);
    assert.equal(rows.length, 3);
    assert.equal(rows.filter((c) => c.is_correct).length, 1);
  }
});
test("correct and incorrect answers earn expected points", () => {
  assert.equal(gradeDemo(choices[0]).points_earned, 0);
  assert.equal(gradeDemo(choices[1]).points_earned, 100);
});
test("progress and next mission skip already completed scenarios", () => {
  const attempts = [gradeDemo(choices[1])];
  assert.deepEqual(summarize(attempts, 3), {
    points: 100,
    completed: 1,
    level: 1,
  });
  assert.equal(nextMission(scenarios, attempts, 1), 2);
  assert.equal(
    nextMission(
      scenarios,
      scenarios.map((s) => ({ scenario_id: s.id, is_correct: true })),
      1,
    ),
    null,
  );
});
test("both languages contain the same UI keys and all scenario translations", () => {
  assert.deepEqual(Object.keys(translations.bg).sort(), Object.keys(translations.en).sort());
  for (const s of scenarios)
    for (const key of ["title", "description", "category", "message"])
      for (const lang of ["bg", "en"]) assert.ok(s[key][lang]);
  for (const c of choices)
    for (const lang of ["bg", "en"]) {
      assert.ok(c.text[lang]);
      assert.ok(c.feedback[lang]);
    }
});
test("a mistake never completes a mission or opens the next episode", () => {
  const wrong = gradeDemo(choices[0]);
  assert.equal(nextMission(scenarios, [wrong]), 1);
  assert.equal(summarize([wrong], 30).completed, 0);
  assert.equal(unlocked(2, scenarios, [wrong]), false);
  const done = missionIds.slice(0, 20).map((scenario_id) => ({ scenario_id, is_correct: true }));
  done[3].is_correct = false;
  assert.equal(unlocked(4, scenarios, done), false);
  assert.equal(unlocked(7, scenarios, done), false);
});
