import { scenarios, choices } from "./demo-data.js";
import { gradeDemo } from "./game.js";
import { analyzeRisk } from "./risk.js";
import { progressTranslations, riskText } from "./progress-translations.js";
import { el } from "./ui.js";

// По една мисия от всяка глава. Примерните отговори остават само тук.
const missions = scenarios.filter(mission => [1, 4, 7].includes(mission.id));
const attempts = [];
let current = 0;

export function openTrial(lang) {
  const dialog = document.getElementById("trial");
  const body = document.getElementById("trial-body");
  const tr = (bg, en) => lang === "bg" ? bg : en;
  const t = progressTranslations[lang];

  function show(index) {
    current = index;
    const mission = missions[index];
    const answer = attempts[index];
    const risk = analyzeRisk(missions, attempts);
    const heading = el("h2", mission.title[lang]);
    heading.id = "trial-title";
    heading.tabIndex = -1;
    body.replaceChildren(
      el("p", tr("Без запис в профила", "Practice only") + " · " + (index + 1) + "/3", "eyebrow"),
      heading,
      el("p", mission.message[lang]),
    );
    const buttons = el("div", "", "choices");
    for (const choice of choices.filter(c => c.scenario_id === mission.id)) {
      const button = el("button", choice.text[lang], "choice");
      button.setAttribute("aria-pressed", String(answer?.choice_id === choice.id));
      button.classList.toggle("selected", answer?.choice_id === choice.id);
      button.onclick = () => {
        attempts[index] = gradeDemo(choice);
        show(index);
      };
      buttons.append(button);
    }
    body.append(buttons);
    if (answer) {
      const result = el("div", "", answer.is_correct ? "feedback" : "feedback wrong");
      result.setAttribute("role", "status");
      result.append(
        el("strong", answer.is_correct ? tr("Вярно", "Correct") : tr("Грешка", "Incorrect")),
        el("p", answer.feedback[lang]),
        el("strong", t.risk + " · " + risk.score + "% · " + t[risk.band]),
        el("p", riskText(risk, lang)),
      );
      if (risk.recommendedIds.length) {
        const titles = risk.recommendedIds.map(id => missions.find(m => m.id === id).title[lang]);
        result.append(el("p", t.review + " " + titles.join(" · ")));
      }
      body.append(result);
      const last = index === missions.length - 1;
      const next = el("button", last ? tr("Играй отново", "Play again") : tr("Следваща мисия →", "Next mission →"), "button primary");
      next.onclick = () => {
        if (last) attempts.length = 0;
        show(last ? 0 : index + 1);
        heading.focus();
        dialog.scrollTop = 0;
      };
      body.append(next);
      buttons.querySelector(".selected").focus({preventScroll:true});
    }
  }
  show(current);
  dialog.showModal();
}
