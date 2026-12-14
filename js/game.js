// Главите започват от 0, а номерата на мисиите започват от 1.
export function chapterOf(id) {
  return Math.floor((id - 1) / 3);
}

export function hasAnswer(attempts, id) {
  return attempts.some((attempt) => attempt.scenario_id === id);
}

export function summarize(attempts, total) {
  let points = 0;
  const completed = new Set();
  for (const attempt of attempts) {
    points += attempt.points_earned;
    completed.add(attempt.scenario_id);
  }
  return {
    points,
    completed: Math.min(completed.size, total),
    level: 1 + Math.floor(points / 200),
  };
}

export function nextMission(scenarios, attempts, current) {
  for (const mission of scenarios) {
    if (mission.id !== current && !hasAnswer(attempts, mission.id)) return mission.id;
  }
  return null;
}

// Нужен е отговор на всяка предишна глава, дори да е грешен.
export function unlocked(id, scenarios, attempts) {
  const chapter = chapterOf(id);
  for (const mission of scenarios) {
    if (chapterOf(mission.id) < chapter && !hasAnswer(attempts, mission.id)) return false;
  }
  return true;
}

export function gradeDemo(choice) {
  return {
    scenario_id: choice.scenario_id,
    choice_id: choice.id,
    is_correct: choice.is_correct,
    points_earned: choice.is_correct ? 100 : 0,
    feedback: choice.feedback,
    attempted_at: new Date().toISOString(),
  };
}
