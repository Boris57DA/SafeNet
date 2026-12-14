import { designText, icon } from "./design.js";
import { setupMotion, burst } from "./motion.js";
import { accountPanel } from "./accounts.js";
import { createProgressPanel } from "./progress-panel.js";
import { translations } from "./translations.js";
import {
  loadCampaignHistory,
  restartCampaign,
  loadData,
  submitAnswer,
  isLive,
  getAccount,
  getClient,
  loadNewsroom,
  saveNewsroom,
} from "./supabase-client.js";
import { createNewsroom, canEnterNewsroom } from "./newsroom.js";
import { el } from "./ui.js";
import {
  chapterOf,
  chapters,
  missionIds,
  missionNumber,
  hasAnswer,
  summarize,
  nextMission,
  unlocked,
} from "./game.js";
const $ = (id) => document.getElementById(id);
const newsroomHost = $("newsroom-view");
const newsroom = createNewsroom(
  newsroomHost,
  isLive ? { load: loadNewsroom, save: saveNewsroom } : null,
);
// Езикът и данните са отделни: преводът не нулира опитите.
let lang = "bg",
  data = { scenarios: [], choices: [], attempts: [] },
  current = 1,
  busy = false,
  selected = null,
  errorKey = "",
  ready = false,
  saveError = false;
let account = null;
let chapter = 0;
const progress = createProgressPanel($("review-plan"), {
  load: loadCampaignHistory,
  restart: restartCampaign,
  isBlocked: () => busy || newsroom.isSaving() || accounts.isBusy(),
});
const accounts = accountPanel($("account"), {
  isBusy: () => busy || newsroom.isSaving() || progress.isSaving(),
});
const t = (key) => translations[lang][key];
const local = (value) => (typeof value === "object" ? value[lang] : value);
function currentChoices() {
  return data.choices.filter((choice) => choice.scenario_id === current);
}
function firstUnanswered() {
  return nextMission(data.scenarios, data.attempts) ?? data.scenarios[0]?.id ?? 1;
}
function connectionText() {
  if (errorKey === "failed") return t("failed");
  if (!account) return lang === "bg" ? "Влез, за да играеш" : "Sign in to play";
  if (!ready) return t("loading");
  return t(isLive ? "live" : "demo");
}
function activeAttempt() {
  return data.attempts.find((a) => a.scenario_id === current);
}
function showError(key) {
  errorKey = key;
  $("error").hidden = !key;
  $("error").textContent = key ? t(key) : "";
}
function render() {
  accounts.render(lang);
  document.querySelector("nav").hidden = !account;
  document.querySelector(".connection").hidden = !account;
  $("motion-toggle").title = lang === "bg" ? "Анимации" : "Animations";
  $("motion-toggle").setAttribute("aria-label", $("motion-toggle").title);
  progress.render(lang, data);
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((e) => (e.textContent = t(e.dataset.i18n)));
  document
    .querySelectorAll("[data-lang]")
    .forEach((e) => e.setAttribute("aria-pressed", String(e.dataset.lang === lang)));
  $("connection-label").textContent = connectionText();
  showError(errorKey);
  renderHome();
  renderMission();
  if (!newsroomHost.hidden) newsroom.render(lang);
}

function renderHome() {
  const total = missionIds.length;
  const stats = summarize(data.attempts, total);
  const percent = Math.round((100 * stats.completed) / total) + "%";
  const activeLevel = canEnterNewsroom(data.attempts) ? newsroom.level() : 1;
  $("points").textContent = stats.points;
  $("completed").textContent = `${stats.completed} / ${total}`;
  $("level").textContent = String(activeLevel).padStart(2, "0");
  const d = designText[lang];
  const finished = stats.completed === total;

  $("hero-start").textContent = finished
    ? d.review
    : stats.completed
      ? d.continue
      : t("start") + " →";
  $("hero-start").href = "#mission/" + firstUnanswered();
  $("hero-orbit-count").textContent = percent;
  $("hero-orbit-label").textContent =
    lang === "bg"
      ? `${stats.completed} от ${total} мисии`
      : `${stats.completed} of ${total} missions`;
  $("hero-orbit").style.setProperty("--completion", percent);
  $("map-hint").textContent = lang === "bg" ? "Към картата ↓" : "Level map ↓";
  renderMap(d, activeLevel);
  renderChapters(d, finished);
  renderCards(d);
}

function renderMap(d, activeLevel) {
  const campaign = $("campaign");
  campaign.replaceChildren();
  campaign.append(el("p", d.map, "eyebrow"));
  const map = el("div", "", "level-map");

  d.levelNames.forEach((name, i) => {
    const level = i + 1;
    const locked = level > activeLevel;
    let status = d.ready + " ↗";
    if (locked) status = "⌑ " + d.locked;
    else if (level < activeLevel || (level === 4 && newsroom.isComplete())) status = "✓ " + d.done;
    const link = el(
      "a",
      "",
      "level-node" + (locked ? " locked" : "") + (i + 1 === activeLevel ? " current" : ""),
    );
    if (!locked) link.href = i === 0 ? "#mission" : "#newsroom/" + (i + 1);
    else link.setAttribute("aria-disabled", "true");
    link.style.setProperty("--order", i);
    link.append(
      el("span", String(i + 1).padStart(2, "0"), "level-number"),
      icon([0, 2, 3, 8][i]),
      el("strong", name),
      el("small", d.levelHints[i]),
      el("span", status, "level-state"),
    );
    map.append(link);
  });
  campaign.append(map);
}

function renderChapters(d, finished) {
  const campaign = $("campaign");
  const section = el("div", "", "chapter-heading");
  section.append(
    el("h2", finished ? d.completeTitle : d.campaignTitle),
    el("p", d.chapterHint, "small"),
  );
  campaign.append(section);
  const tabs = el("div", "", "chapter-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", d.chapters);
  d.chapterNames.forEach((name, i) => {
    const count = data.attempts.filter((a) => chapterOf(a.scenario_id) === i).length;
    const b = el(
      "button",
      String(i + 1).padStart(2, "0") + "  " + name + "  · " + count + "/" + chapters[i].length,
      "chapter-tab",
    );
    b.type = "button";
    b.dataset.chapter = i;
    b.setAttribute("aria-pressed", String(chapter === i));
    b.onclick = () => {
      chapter = i;
      render();
      $("campaign")
        .querySelector('[data-chapter="' + i + '"]')
        .focus({ preventScroll: true });
    };
    tabs.append(b);
  });
  campaign.append(tabs);
}

function renderCards(d) {
  $("mission-cards").replaceChildren();
  for (const scenario of data.scenarios.filter((s) => chapterOf(s.id) === chapter)) {
    const attempt = data.attempts.find((a) => a.scenario_id === scenario.id);
    const locked = !attempt && !unlocked(scenario.id, data.scenarios, data.attempts);
    const card = el(
      "a",
      "",
      "mission-card" + (locked ? " locked" : "") + (attempt ? " completed" : ""),
    );
    if (!locked) card.href = "#mission/" + scenario.id;
    else card.setAttribute("aria-disabled", "true");
    const art = el("div", "", "mission-art");
    art.dataset.art = (missionNumber(scenario.id) - 1) % 3;
    card.style.setProperty("--order", $("mission-cards").childElementCount);
    art.append(
      el(
        "span",
        d.mission + " " + String(missionNumber(scenario.id)).padStart(2, "0"),
        "art-index",
      ),
      icon(scenario.id - 1),
      el("span", locked ? "⌑" : attempt ? "✓" : "↗", "art-status"),
    );
    const info = el("div", "", "mission-info");
    info.append(el("p", local(scenario.category), "eyebrow"), el("h3", local(scenario.title)));
    const action = el("div", "", "card-action");
    action.append(
      el("span", locked ? d.locked : attempt ? t("done") : scenario.minutes + " " + t("minutes")),
      el("strong", attempt ? "+" + attempt.points_earned + " XP" : "+100 XP"),
    );
    info.append(action);
    card.append(art, info);
    $("mission-cards").append(card);
  }
}

function renderMission() {
  const scenario = data.scenarios.find((s) => s.id === current);
  if (!scenario) return;
  const attempt = activeAttempt();

  const d = designText[lang];
  $("mission-step").textContent =
    d.mission +
    " " +
    String(missionNumber(current)).padStart(2, "0") +
    " / " +
    String(missionIds.length);
  $("mission-brief-title").textContent = d.brief;
  $("mission-brief-text").textContent = d.briefText;
  $("keyboard-hint").textContent = d.keyboard;
  $("mission-path").replaceChildren();
  data.scenarios
    .filter((s) => chapterOf(s.id) === chapterOf(current))
    .forEach((s) => {
      const link = el(
        "a",
        hasAnswer(data.attempts, s.id) ? "✓" : String(missionNumber(s.id)),
        "path-step",
      );
      link.setAttribute("aria-label", d.mission + " " + missionNumber(s.id));
      if (hasAnswer(data.attempts, s.id) || unlocked(s.id, data.scenarios, data.attempts))
        link.href = "#mission/" + s.id;
      else link.setAttribute("aria-disabled", "true");
      if (s.id === current) link.setAttribute("aria-current", "step");
      $("mission-path").append(link);
    });
  $("mission-category").textContent = local(scenario.category);
  $("mission-title").textContent = local(scenario.title);
  $("mission-description").textContent = local(scenario.description);
  $("sender").textContent = scenario.sender;
  document.querySelector(".avatar").replaceChildren(icon(scenario.id - 1));
  $("message").textContent = local(scenario.message);
  $("fake-link").textContent = scenario.fake_link;
  $("choices").classList.toggle("result-wrong", Boolean(attempt && !attempt.is_correct));
  $("choices").replaceChildren();
  renderChoices(attempt);
  renderResult(attempt);
}

function renderChoices(attempt) {
  const chosenId = attempt?.choice_id ?? selected;
  currentChoices().forEach((choice, index) => {
    const button = el("button", "", "choice");
    button.type = "button";
    button.classList.toggle("selected", choice.id === chosenId);
    button.setAttribute("aria-pressed", String(choice.id === chosenId));
    button.disabled = busy || Boolean(attempt);
    button.append(el("span", String(index + 1), "choice-letter"), el("span", local(choice.text)));
    button.addEventListener("click", () => answer(choice));
    $("choices").append(button);
  });
}

function completedChapter() {
  return chapters[chapterOf(current)].every((id) => hasAnswer(data.attempts, id));
}

function renderResult(attempt) {
  $("feedback").hidden = !attempt;
  if (attempt) {
    $("feedback").classList.toggle("wrong", !attempt.is_correct);
    $("feedback").replaceChildren(
      el(
        "strong",
        `${t(attempt.is_correct ? "correct" : "wrong")} +${attempt.points_earned} ${t("earned")}`,
      ),
      el("p", local(attempt.feedback)),
    );
    if (completedChapter()) {
      const last = chapterOf(current) === chapters.length - 1;
      $("feedback").append(el("p", t(last ? "nextLevel" : "nextChapter"), "unlock"));
    }
  }
  $("next").hidden = !attempt;
  $("next").textContent = t(
    nextMission(data.scenarios, data.attempts, current) ? "next" : "finish",
  );
  let status = "";
  if (busy) status = t("saving");
  else if (saveError) status = t("saveFailed");
  else if (attempt) status = t(isLive ? "saved" : "savedLocal");
  $("save-status").textContent = status;
}

async function answer(choice) {
  // Блокираме повторния клик, докато записът приключи.
  if (!account || busy || accounts.isBusy() || progress.isSaving() || activeAttempt()) return;
  busy = true;
  selected = choice.id;
  saveError = false;
  let saved = false;
  renderMission();
  try {
    const attempt = await submitAnswer(choice);
    data.attempts = data.attempts.filter((a) => a.scenario_id !== attempt.scenario_id);
    data.attempts.push(attempt);
    saved = true;
  } catch {
    saveError = true;
  } finally {
    busy = false;
    render();
  }
  if (saved && current === choice.scenario_id && !$("mission-view").hidden) {
    if ($("next").getBoundingClientRect?.().bottom > window.innerHeight) {
      $("next").scrollIntoView?.({ block: "nearest" });
    }
    const finishedChapter = completedChapter();
    if (finishedChapter || activeAttempt()?.is_correct) burst($("feedback"), finishedChapter);
  }
}
// Адресът след # определя кой екран да се покаже без презареждане.
function route(focus = true) {
  if (!account) {
    $("home-view").hidden = true;
    $("mission-view").hidden = true;
    newsroomHost.hidden = true;
    return;
  }
  if (location.hash === "#main") return;
  if (location.hash.startsWith("#newsroom")) {
    if (canEnterNewsroom(data.attempts)) {
      $("home-view").hidden = true;
      $("mission-view").hidden = true;
      newsroomHost.hidden = false;
      newsroom.openLevel(Number(location.hash.split("/")[1]) || 2);
      render();
      document.querySelectorAll("nav a").forEach((a) => a.removeAttribute("aria-current"));
      const heading =
        newsroomHost.dataset.mode === "adventure"
          ? newsroomHost.querySelector("#adventure-levels h2")
          : newsroomHost.querySelector("h1");
      heading.tabIndex = -1;
      if (focus) {
        heading.focus();
        window.scrollTo({ top: 0, behavior: "instant" });
      }
      return;
    }
    location.hash = "home";
  }
  newsroomHost.hidden = true;
  // Hash навигацията работи и на статичен GitHub Pages хостинг.
  const isMission = location.hash.startsWith("#mission");
  const id = Number(location.hash.split("/")[1]);
  const exists = data.scenarios.some((mission) => mission.id === id);
  current =
    exists && (hasAnswer(data.attempts, id) || unlocked(id, data.scenarios, data.attempts))
      ? id
      : firstUnanswered();
  chapter = chapterOf(current);
  selected = null;
  saveError = false;
  $("home-view").hidden = isMission;
  $("mission-view").hidden = !isMission;
  document.querySelectorAll("nav a").forEach((e) => {
    if (e.hash === (isMission ? "#mission" : "#home")) e.setAttribute("aria-current", "page");
    else e.removeAttribute("aria-current");
  });
  render();
  if (focus) {
    $(isMission ? "mission-title" : "home-title").focus({
      preventScroll: true,
    });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
}
document.querySelectorAll("[data-lang]").forEach((button) =>
  button.addEventListener("click", () => {
    lang = button.dataset.lang;
    render();
  }),
);
$("hero-orbit").addEventListener("click", () => {
  $("campaign").focus({ preventScroll: true });
  $("campaign").scrollIntoView({ block: "start" });
});
$("next").addEventListener("click", () => {
  const id = nextMission(data.scenarios, data.attempts, current);
  location.hash = id ? `mission/${id}` : "home";
});

window.addEventListener("keydown", (event) => {
  if (
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    $("mission-view").hidden ||
    event.target.closest("input,textarea,select,button,a,summary,[contenteditable]")
  )
    return;
  const index = Number(event.key) - 1;
  if (index >= 0 && index < 3) {
    const choice = currentChoices()[index];
    if (choice) {
      event.preventDefault();
      answer(choice);
    }
  }
});
window.addEventListener("hashchange", () => route());
setupMotion();
render();
$("home-view").hidden = true;
$("mission-view").hidden = true;
try {
  account = await getAccount();
  accounts.setUser(account);
  const db = await getClient();
  db.auth.onAuthStateChange((event, session) => {
    if (
      account &&
      (event === "SIGNED_OUT" || (event === "SIGNED_IN" && session?.user.id !== account.id))
    )
      location.reload();
  });
  if (account) {
    data = await loadData();
    chapter = chapterOf(firstUnanswered());
    await newsroom.setPlayer(account.id);
    ready = true;
    if (!data.scenarios.length) showError("empty");
    route(false);
    await progress.refresh();
  }
} catch {
  showError("failed");
  $("connection-label").textContent = t("failed");
}
