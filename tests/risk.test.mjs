import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeRisk } from '../js/risk.js';
import { progressTranslations } from '../js/progress-translations.js';
const scenarios = [1, 2, 3].map(id => ({ id, difficulty_level: id }));
test('example 1: a hard mistake gives risk 50 and mission 3 for review', () => {
  const result = analyzeRisk(scenarios, [true, true, false].map((is_correct, i) => ({ scenario_id: i + 1, is_correct })));
  assert.equal(result.score, 50); assert.equal(result.band, 'medium');
  assert.deepEqual(result.recommendedIds, [3]); assert.equal(result.provisional, false);
});
test('example 2: two easier mistakes also give risk 50; hardest first', () => {
  const result = analyzeRisk(scenarios, [false, false, true].map((is_correct, i) => ({ scenario_id: i + 1, is_correct })));
  assert.equal(result.score, 50); assert.deepEqual(result.recommendedIds, [2, 1]);
});
test('empty progress is unknown, not zero risk; partial result is provisional', () => {
  assert.equal(analyzeRisk(scenarios, []).score, null);
  const result = analyzeRisk(scenarios, [{ scenario_id: 1, is_correct: false }]);
  assert.equal(result.score, 100); assert.equal(result.provisional, true);
});
test('duplicates, unknown scenarios and invalid attempts do not inflate risk', () => {
  const result = analyzeRisk(scenarios, [{scenario_id: 1, is_correct: true}, {scenario_id: 1, is_correct: false}, {scenario_id: 99, is_correct: false}, {scenario_id: 2, is_correct: 'false'}]);
  assert.equal(result.score, 0); assert.equal(result.answered, 1);
});
test('recommendations are deterministic, capped at three and do not mutate inputs', () => {
  const input = [4, 3, 2, 1].map(id => ({id, difficulty_level: 2}));
  const attempts = input.map(s => ({scenario_id: s.id, is_correct: false}));
  const before = JSON.stringify({input, attempts});
  assert.deepEqual(analyzeRisk(input, attempts).recommendedIds, [1, 2, 3]);
  assert.equal(JSON.stringify({input, attempts}), before);
});
test('invalid scenario weights and duplicate ids are rejected', () => {
  assert.throws(() => analyzeRisk([{id: 1, difficulty_level: 0}], []));
  assert.throws(() => analyzeRisk([scenarios[0], scenarios[0]], []));
});
test('all progress messages exist in both languages', () => {
  assert.deepEqual(Object.keys(progressTranslations.bg).sort(), Object.keys(progressTranslations.en).sort());
  for (const language of Object.values(progressTranslations)) assert.ok(Object.values(language).every(value => value.length > 0));
});
test("correction keeps the first mistake once, independent of retry count",()=>{
 const solved=scenarios.map((m,i)=>({scenario_id:m.id,is_correct:true,misses:i===1?3:0}));
 const r=analyzeRisk(scenarios,solved);
 assert.deepEqual([r.score,r.band,r.answered,r.recommendedIds],[33,'medium',3,[2]]);
 assert.equal(analyzeRisk(scenarios,[]).band,"unknown");
});
