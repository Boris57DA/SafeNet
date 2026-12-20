// Учебен алгоритъм v1: по-трудните решения имат по-голяма тежест.
// Не е оценка на реалната киберсигурност на човека или устройството.
export function analyzeRisk(scenarios, attempts) {
  if (!Array.isArray(scenarios) || !Array.isArray(attempts)) {
    throw new TypeError("Expected arrays");
  }
  const ids = new Set();
  let answered = 0;
  let answeredWeight = 0;
  let wrongWeight = 0;
  const review = [];
  for (const mission of scenarios) {
    const id = mission.id;
    const weight = mission.difficulty_level;
    if (!Number.isInteger(id) || ids.has(id) || ![1, 2, 3].includes(weight)) {
      throw new TypeError("Invalid scenario");
    }
    ids.add(id);
    // find взема само първия валиден отговор за тази мисия.
    const answer = attempts.find((a) => a.scenario_id === id && typeof a.is_correct === "boolean");
    if (!answer) continue;
    answered++;
    answeredWeight += weight;
    if (!answer.is_correct || answer.misses > 0) {
      wrongWeight += weight;
      review.push({ id, weight });
    }
  }

  // Първо показваме най-трудните грешки. При равенство гледаме номера.
  review.sort((a, b) => b.weight - a.weight || a.id - b.id);
  let score = null;
  let band = "unknown";
  if (answeredWeight > 0) {
    score = Math.round((100 * wrongWeight) / answeredWeight);
    if (score < 30) band = "low";
    else if (score < 60) band = "medium";
    else band = "high";
  }
  return {
    score,
    band,
    answered,
    total: scenarios.length,
    provisional: answered < scenarios.length,
    answeredWeight,
    wrongWeight,
    recommendedIds: review.slice(0, 3).map((item) => item.id),
  };
}
