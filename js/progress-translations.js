export function riskText(risk, lang) {
  const t = progressTranslations[lang];
  if (!risk.answered) return t.explain;
  const formula = lang === "bg"
    ? "Трудност на сгрешените мисии ÷ трудност на всички решени мисии"
    : "Weight of mistakes ÷ weight of all answered missions";
  const calculation = `${risk.wrongWeight} ÷ ${risk.answeredWeight} × 100 ≈ ${risk.score}%`;
  return [formula + " × 100.", calculation + ".", t.explain, risk.provisional ? t.provisional : ""].join(" ");
}

export const progressTranslations = {
  bg: {
    title: 'Твоят план за преговор', risk: 'Учебен риск',
    low: 'нисък', medium: 'среден', high: 'висок', unknown: 'няма отговори',
    explain: 'Грешка в трудна мисия тежи повече. Това е учебна обратна връзка, а не реална оценка на сигурността ти.',
    provisional: 'Предварителна оценка — завърши всички мисии за пълен резултат.',
    empty: 'Изиграй първата мисия, за да получиш обратна връзка.',
    good: 'Нямаш грешки в отговорените мисии. Продължи да проверяваш източниците!',
    review: 'Преговори първо тези мисии:', history: 'История на кампаниите',
    noHistory: 'Още няма архивирани кампании. Текущият ти прогрес се пази отделно.',
    historyError: 'Историята не се зареди. Провери връзката и опитай отново.',
    retry: 'Опитай отново', newRun: 'Нов опит със запазване на резултата',
    warning: 'Ще запазим резултата от деветте мисии и текущото състояние на останалите нива в историята. След това всички нива започват отначало. Акаунтът и историята остават.',
    confirm: 'Запази и започни отначало', cancel: 'Отказ', saving: 'Запазваме резултата…',
    saved: 'Резултатът е архивиран. Новият опит е готов.',
    saveError: 'Не успяхме да започнем нов опит. Прогресът остава. Опитай отново; при промяна от друг прозорец презареди страницата.',
    correct: 'правилни', points: 'точки', coverage: 'Отговорени',
    locked: 'Нов опит е достъпен след деветте мисии. Можеш първо да продължиш до общия финал на ниво 4.',
    recent: 'Показани са последните 20 кампании.',
  },
  en: {
    title: 'Your review plan', risk: 'Training risk',
    low: 'low', medium: 'medium', high: 'high', unknown: 'no answers yet',
    explain: 'A mistake in a harder mission carries more weight. This is learning feedback, not a real security assessment.',
    provisional: 'Provisional assessment — complete every mission for a full result.',
    empty: 'Play your first mission to get feedback.',
    good: 'No mistakes in your answered missions. Keep checking your sources!',
    review: 'Review these missions first:', history: 'Campaign history',
    noHistory: 'No archived campaigns yet. Your current progress is saved separately.',
    historyError: 'Could not load history. Check your connection and retry.',
    retry: 'Retry', newRun: 'New attempt and keep the result',
    warning: 'We will archive the nine mission results and the current state of the other levels. All levels then start again. Your account and history remain.',
    confirm: 'Save and start again', cancel: 'Cancel', saving: 'Saving your result…',
    saved: 'Result archived. Your new attempt is ready.',
    saveError: 'Could not start a new attempt. Your progress is kept. Retry; reload if another window changed it.',
    correct: 'correct', points: 'points', coverage: 'Answered',
    locked: 'A new attempt is available after nine missions. You can continue to the final ending in level 4 first.',
    recent: 'Showing the latest 20 campaigns.',
  },
};
