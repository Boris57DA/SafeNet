// Номерата в базата остават същите, за да запазим старите отговори.
export const chapters = [
  [1, 2, 3, 10, 11, 12, 13, 14, 15, 16],
  [4, 5, 6, 17, 18, 19, 20, 21, 22, 23],
  [7, 8, 24, 25, 26, 27, 28, 29, 30, 9],
];
export const missionIds = chapters.flat();
export function missionNumber(id) {
  return missionIds.indexOf(id) + 1;
}
export function chapterOf(id) {
  return chapters.findIndex((chapter) => chapter.includes(id));
}

export function hasAnswer(attempts, id) {
  return attempts.some((attempt) => attempt.scenario_id === id && attempt.is_correct === true);
}

export function summarize(attempts, total) {
  let points = 0;
  const completed = new Set();
  for (const attempt of attempts) {
    points += attempt.points_earned;
    if (attempt.is_correct) completed.add(attempt.scenario_id);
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

// Историята е линейна, включително между епизодите.
export function unlocked(id, scenarios, attempts) {
  const index = missionIds.indexOf(id);
  return (
    index >= 0 &&
    scenarios.some((s) => s.id === id) &&
    missionIds.slice(0, index).every((n) => hasAnswer(attempts, n))
  );
}
export function clipsRequired(solved) {
  return Math.min(33, solved + Math.floor(solved / 10) + 1);
}
export function shuffled(rows) {
  const copy = [...rows];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  if (copy.length > 1 && copy.every((item, i) => item === rows[i])) copy.push(copy.shift());
  return copy;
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
