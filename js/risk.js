// Учебен алгоритъм v1: по-трудните решения имат по-голяма тежест.
// Не е оценка на реалната киберсигурност на човека или устройството.
export function analyzeRisk(scenarios, attempts) {
  if (!Array.isArray(scenarios) || !Array.isArray(attempts)) {
    throw new TypeError('Expected arrays');
  }
  const known = new Map();
  for (const scenario of scenarios) {
    if (!Number.isInteger(scenario.id) || known.has(scenario.id) ||
        ![1, 2, 3].includes(scenario.difficulty_level)) {
      throw new TypeError('Invalid scenario');
    }
    known.set(scenario.id, scenario);
  }
  // Първият валиден опит е окончателен; повторенията не увеличават тежестта.
  const first = new Map();
  for (const attempt of attempts) {
    if (known.has(attempt.scenario_id) && typeof attempt.is_correct === 'boolean' &&
        !first.has(attempt.scenario_id)) first.set(attempt.scenario_id, attempt);
  }
  let answeredWeight = 0, wrongWeight = 0;
  const review = [];
  for (const [id, attempt] of first) {
    const weight = known.get(id).difficulty_level;
    answeredWeight += weight;
    if (!attempt.is_correct) {
      wrongWeight += weight;
      review.push({ id, weight });
    }
  }
  review.sort((a, b) => b.weight - a.weight || a.id - b.id);
  const score = answeredWeight ? Math.round(100 * wrongWeight / answeredWeight) : null;
  return {
    score,
    band: score === null ? 'unknown' : score < 30 ? 'low' : score < 60 ? 'medium' : 'high',
    answered: first.size,
    total: known.size,
    provisional: first.size < known.size,
    answeredWeight,
    wrongWeight,
    recommendedIds: review.slice(0, 3).map(item => item.id),
  };
}
