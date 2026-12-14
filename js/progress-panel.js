import { missionIds } from "./game.js";
import { el } from "./ui.js";
import { designText, disclosure } from "./design.js";
import { analyzeRisk } from "./risk.js";
import { progressTranslations, riskText } from "./progress-translations.js";

export function createProgressPanel(host, { load, restart, isBlocked }) {
  let lang = "bg",
    scenarios = [],
    attempts = [],
    history = [];
  let busy = false,
    confirming = false,
    historyError = false,
    message = "";
  const expanded = new Set();
  function button(text, action) {
    const node = el("button", text, "button");
    node.type = "button";
    node.disabled = busy;
    node.onclick = action;
    return node;
  }
  function render() {
    const t = progressTranslations[lang],
      d = designText[lang];
    const risk = analyzeRisk(scenarios, attempts);
    host.replaceChildren();
    host.className = "progress-panel";
    const dial = el("div", "", "risk-dial");
    dial.style.setProperty("--risk", (risk.score || 0) + "%");
    const inside = el("div", "", "risk-dial-inner");
    inside.append(
      el("strong", risk.score === null ? "—" : String(risk.score)),
      el("span", t.risk + " / 100"),
    );
    dial.append(inside);
    host.append(dial);
    const copy = el("div", "", "risk-copy");
    host.append(copy);
    copy.append(
      el("h2", t.title),
      el("p", t[risk.band] + " · " + t.coverage + " " + risk.answered + "/" + risk.total),
    );
    function fold(id, title, content) {
      const details = disclosure(title, content);
      details.open = expanded.has(id);
      details.ontoggle = () => {
        if (details.isConnected) {
          if (details.open) expanded.add(id);
          else expanded.delete(id);
        }
      };
      return details;
    }
    if (!risk.answered) copy.append(el("p", t.empty));
    else if (risk.recommendedIds.length) {
      const list = el("ul", "", "review-links");
      for (const id of risk.recommendedIds) {
        const item = el("li", "");
        const link = el("a", scenarios.find((s) => s.id === id).title[lang] + " ↗");
        link.href = "#mission/" + id;
        item.append(link);
        list.append(item);
      }
      copy.append(list);
    } else copy.append(el("p", t.good));
    copy.append(
      fold("risk", d.riskHow, el("p", riskText(risk,lang))),
    );
    const archive = el("div", "");
    if (historyError) archive.append(el("p", t.historyError, "error"), button(t.retry, refresh));
    else if (!history.length) archive.append(el("p", t.noHistory));
    else {
      const list = el("ol", "", "history-list");
      for (const run of history) {
        const date = new Date(run.completed_at).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB");
        list.append(
          el(
            "li",
            date +
              " — " +
              run.points +
              " " +
              t.points +
              ", " +
              run.correct_count +
              "/" +
              run.mission_count +
              " " +
              t.correct,
          ),
        );
      }
      archive.append(list, el("p", t.recent, "small"));
    }
    copy.append(
      fold("history", d.history + " · " + (historyError ? "!" : history.length), archive),
    );
    if (scenarios.length === missionIds.length && risk.answered === missionIds.length) {
      if (!confirming)
        copy.append(
          button(t.newRun, () => {
            confirming = true;
            render();
          }),
        );
      else {
        copy.append(
          el("p", t.warning),
          button(t.confirm, startAgain),
          button(t.cancel, () => {
            confirming = false;
            render();
          }),
        );
      }
    }
    const status = el("p", message ? t[message] : "");
    status.setAttribute("role", "status");
    copy.append(status);
  }
  async function refresh() {
    if (busy) return;
    busy = true;
    render();
    try {
      history = await load();
      historyError = false;
    } catch {
      historyError = true;
    } finally {
      busy = false;
      render();
    }
  }
  async function startAgain() {
    if (busy || isBlocked()) return;
    busy = true;
    message = "saving";
    render();
    // ID на последния опит: повторена заявка няма да нулира нова кампания.
    const last = [...attempts]
      .sort((a, b) => a.attempted_at.localeCompare(b.attempted_at) || a.id.localeCompare(b.id))
      .at(-1);
    try {
      await restart(last.id);
      message = "saved";
      location.hash = "home";
      location.reload();
    } catch {
      message = "saveError";
    } finally {
      busy = false;
      render();
    }
  }
  return {
    render(language, data) {
      lang = language;
      scenarios = data.scenarios;
      attempts = data.attempts;
      render();
    },
    refresh,
    isSaving: () => busy,
  };
}
