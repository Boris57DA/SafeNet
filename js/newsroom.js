import { el } from "./ui.js";
import { burst } from "./motion.js";
import { hasAnswer, missionIds } from "./game.js";
import { designText, disclosure } from "./design.js";
import { createAdventure } from "./adventure.js";
import { loadNewsroom, adventureAction } from "./supabase-client.js";
import { news } from "./news-sources.js";
export { news };
export const allowed = ["publish", "hold", "reject"];
export function canEnterNewsroom(attempts) {
  return missionIds.every((id) => hasAnswer(attempts, id));
}
export function evaluateDesk(decisions) {
  return news.map((n) => ({ id: n.id, correct: decisions[n.id] === n.verdict }));
}
export function createNewsroom(host, storage = null) {
  const adventureHost = document.createElement("section");
  adventureHost.id = "adventure-levels";
  const adventure = createAdventure(adventureHost, {
    load: loadNewsroom,
    act: async (...args) => {
      const result = await adventureAction(...args);
      revision = result.revision;
      return result;
    },
    isBlocked: () => saving,
  });
  let saving = false,
    revision = 0,
    confirmed = { decisions: {}, checks: {}, submitted: false };
  let lang = "bg",
    key = "",
    state = { decisions: {}, checks: {}, submitted: false },
    active = news[0].id,
    notice = "";
  const tr = (bg, en) => (lang === "bg" ? bg : en),
    local = (p) => p[lang];
  const countChecks = () => Object.values(state.checks).reduce((sum, v) => sum + v.length, 0);
  const persist = async () => {
    const finishedShift = state.submitted && !confirmed.submitted;
    saving = true;
    notice = tr("Запазване…", "Saving…");
    render();
    try {
      if (storage) {
        const saved = await storage.save(state, revision);
        revision = saved.revision;
        state = saved.state;
      } else localStorage.setItem(key, JSON.stringify(state));
      confirmed = structuredClone(state);
      if (storage) await adventure.refresh();
      notice = "";
    } catch {
      state = structuredClone(confirmed);
      notice = tr(
        "Записът не е потвърден. Презареди страницата и опитай отново.",
        "Save not confirmed. Reload the page and try again.",
      );
    } finally {
      saving = false;
      render();
    }
    if (finishedShift && state.submitted && !host.hidden)
      burst(host.querySelector(".campaign"), true);
  };
  const button = (text, fn, disabled = false) => {
    const b = el("button", text, "button");
    b.type = "button";
    b.disabled = disabled || saving || adventure.isSaving();
    b.onclick = () => {
      if (!saving && !adventure.isSaving()) fn();
    };
    return b;
  };
  function assign(id, verdict) {
    if (
      saving ||
      adventure.isSaving() ||
      state.submitted ||
      !news.some((n) => n.id === id) ||
      !allowed.includes(verdict)
    )
      return;
    state.decisions[id] = verdict;
    persist();
  }
  function render() {
    host.replaceChildren();
    renderHeader();
    renderStories();
    renderDesks();
    renderResults();
    renderNextLevels();
  }

  function renderHeader() {
    const back = el("a", tr("Към кампанията", "Back to campaign"), "back-link");
    back.href = "#home";
    host.append(back);
    host.append(
      el("p", tr("НИВО 2 · РЕДАКТОР НА ИСТИНАТА", "LEVEL 2 · THE TRUTH EDITOR"), "eyebrow"),
      el("h1", tr("Ти управляваш редакцията.", "You run the newsroom.")),
    );
    host.append(
      el(
        "p",
        tr(
          "Сравняваш учебни версии с истински архивни публикации на NASA и ESA. Учебните заглавия не са цитати от тези организации.",
          "Compare training versions with real archived NASA and ESA releases. Training headlines are not quotations from those organisations.",
        ),
        "simulation-label",
      ),
    );
    host.append(
      disclosure(
        designText[lang].instructions,
        el(
          "p",
          tr(
            "Отвори новина и разследвай. Имаш 10 проверки за 6 публикации. Премести всяка към правилното бюро чрез влачене или бутон. Можеш да променяш решенията преди „Приключи смяната“.",
            "Open a story and investigate. You have 10 checks for 6 stories. Move each to a desk by dragging or using a button. You can change decisions before ending your shift.",
          ),
        ),
      ),
    );
    host.append(
      el(
        "p",
        `${tr("Проверки", "Checks")}: ${countChecks()}/10 · ${tr("Разпределени", "Assigned")}: ${Object.keys(state.decisions).length}/6`,
        "desk-stats",
      ),
    );
  }

  function renderStories() {
    const layout = el("div", "", "news-layout"),
      inbox = el("div", "", "news-inbox"),
      detail = el("article", "", "news-detail");
    news.forEach((n) => {
      const b = button(local(n.title), () => {
        active = n.id;
        render();
      });
      b.className = "news-card" + (active === n.id ? " active" : "");
      b.setAttribute("aria-pressed", String(active === n.id));
      b.draggable = !state.submitted;
      b.ondragstart = (e) => e.dataTransfer.setData("text/plain", n.id);
      b.append(
        el(
          "small",
          state.decisions[n.id]
            ? label(state.decisions[n.id])
            : tr("Входяща публикация", "Incoming story"),
        ),
      );
      inbox.append(b);
    });
    const item = news.find((n) => n.id === active);
    const space = el("div", "", "space-scene");
    space.setAttribute("aria-hidden", "true");
    space.append(el("span", "", "planet"), el("span", "", "flight-path"));
    detail.append(
      space,
      el("p", tr("SafeNet · Учебна версия", "SafeNet · Training version"), "eyebrow"),
      el("h2", local(item.title)),
      el("p", local(item.body)),
    );
    renderReference(detail, item);
    renderChecks(detail, item);
    const actions = el("div", "", "desk-actions");
    for (const verdict of allowed) {
      actions.append(button(label(verdict), () => assign(item.id, verdict), state.submitted));
    }
    detail.append(actions);
    layout.append(inbox, detail);
    host.append(layout);
  }

  function renderReference(detail, item) {
    const reference = el("aside", "", "real-source");
    reference.append(
      el("p", tr("ИСТИНСКА НОВИНА ЗА СРАВНЕНИЕ", "REAL NEWS FOR COMPARISON"), "eyebrow"),
      el("h3", local(item.reference.title)),
      el("p", `${item.reference.publisher} · ${item.reference.date}`, "small"),
      el("p", local(item.reference.summary)),
    );
    const original = el(
      "a",
      tr("Отвори оригиналната публикация ↗", "Open original publication ↗"),
      "source-link",
    );
    original.href = item.reference.url;
    original.target = "_blank";
    original.rel = "noopener noreferrer";
    reference.append(
      original,
      disclosure(
        designText[lang].sourceNote,
        el(
          "p",
          tr(
            "Кратко резюме на български/английски, не пълен цитат. Източникът е проверен на 23.11.2026. Архивните факти се оценяват към датата на публикацията.",
            "A short BG/EN summary, not a full quotation. Source checked on 23 November 2026. Assess archive facts at the publication date.",
          ),
          "small",
        ),
      ),
    );
    detail.append(reference);
  }

  function renderChecks(detail, item) {
    const tabs = el("div", "", "check-tools");
    for (const type of ["source", "date", "evidence"]) {
      const checked = (state.checks[item.id] || []).includes(type);
      const names = {
        source: tr("Източник", "Source"),
        date: tr("Дата", "Date"),
        evidence: tr("Доказателства", "Evidence"),
      };
      tabs.append(
        button(
          `${checked ? "✓ " : ""}${names[type]}`,
          () => {
            state.checks[item.id] ??= [];
            state.checks[item.id].push(type);
            persist();
          },
          checked || countChecks() >= 10 || state.submitted,
        ),
      );
    }
    detail.append(tabs);
    for (const type of state.checks[item.id] || [])
      detail.append(el("p", local(item.checks[type]), "evidence-note"));
    if (countChecks() >= 10 && !state.submitted)
      detail.append(
        el(
          "p",
          tr(
            "Бюджетът за проверки е изчерпан. Използвай събраните доказателства; несигурните новини могат да изчакат.",
            "Your check budget is exhausted. Use your evidence; uncertain stories can wait.",
          ),
        ),
      );
  }

  function renderDesks() {
    const desks = el("div", "", "news-desks");
    allowed.forEach((v) => {
      const tray = el("section", "", "news-tray");
      tray.dataset.verdict = v;
      tray.append(el("h3", label(v)));
      tray.ondragover = (e) => {
        e.preventDefault();
        tray.classList.add("drop-target");
      };
      tray.ondragleave = (e) => {
        if (!tray.contains(e.relatedTarget)) tray.classList.remove("drop-target");
      };
      tray.ondrop = (e) => {
        e.preventDefault();
        tray.classList.remove("drop-target");
        assign(e.dataTransfer.getData("text/plain"), v);
      };
      news
        .filter((n) => state.decisions[n.id] === v)
        .forEach((n) => tray.append(el("p", local(n.title))));
      desks.append(tray);
    });
    host.append(desks);
  }

  function renderResults() {
    if (!state.submitted)
      host.append(
        button(
          tr("Приключи смяната", "End shift"),
          () => {
            state.submitted = true;
            persist();
          },
          Object.keys(state.decisions).length !== news.length,
        ),
      );
    else {
      const results = evaluateDesk(state.decisions),
        correct = results.filter((r) => r.correct).length;
      const report = el("section", "", "campaign");
      report.setAttribute("role", "status");
      report.append(
        el(
          "h2",
          tr(
            `Смяната приключи: ${correct}/6 правилни решения`,
            `Shift complete: ${correct}/6 correct decisions`,
          ),
        ),
        el(
          "p",
          tr(
            "Точките от редакцията са отделни от кампанията: ",
            "Newsroom points are separate from the campaign: ",
          ) + `${correct * 100}/600`,
        ),
      );
      news.forEach((n) => {
        const details = disclosure(
          (state.decisions[n.id] === n.verdict ? "✓ " : "✕ ") + local(n.title),
          el(
            "p",
            tr("Подходящо бюро: ", "Correct desk: ") + label(n.verdict) + ". " + local(n.why),
          ),
        );
        report.append(details);
      });
      report.append(
        button(tr("Нова тренировъчна смяна", "New practice shift"), () => {
          state = { decisions: {}, checks: {}, submitted: false };
          persist();
        }),
      );
      host.append(report);
    }
  }

  function renderNextLevels() {
    if (state.submitted && storage) {
      const go = button(tr("Продължи към нива 3 и 4 ↓", "Continue to levels 3 and 4 ↓"), () => {
        location.hash = "newsroom/3";
      });
      host.prepend(go);
      host.append(adventureHost);
      adventure.render(lang);
    }
    host.append(
      el(
        "p",
        notice ||
          tr(
            "Прогресът на редакцията се пази в твоя акаунт в Supabase.",
            "Newsroom progress is saved to your Supabase account.",
          ),
        "small",
      ),
    );
  }
  function label(v) {
    return {
      publish: tr("Одобри за учебната емисия", "Approve for training feed"),
      hold: tr("Задръж за проверка", "Hold for verification"),
      reject: tr("Отхвърли", "Reject"),
    }[v];
  }
  return {
    isComplete: () => adventure.isComplete(),
    openLevel(value) {
      host.dataset.mode = value >= 3 && state.submitted ? "adventure" : "news";
      adventure.openLevel(value);
    },
    level: () => (state.submitted ? adventure.level() : 2),
    isSaving: () => saving || adventure.isSaving(),
    async setPlayer(id) {
      key = "safenet.newsroom.v2." + id;
      state = { decisions: {}, checks: {}, submitted: false };
      active = news[0].id;
      notice = "";
      revision = 0;
      if (storage) {
        const saved = await storage.load();
        state = saved.state;
        revision = saved.revision;
      } else {
        try {
          const saved = JSON.parse(localStorage.getItem(key));
          if (saved && saved.decisions && saved.checks) state = saved;
        } catch {}
      }
      if (storage) await adventure.refresh();
      confirmed = structuredClone(state);
    },
    render(language) {
      lang = language;
      render();
    },
  };
}
