import { renderPractice, clearEditor } from "./practice.js";
import { designText, icon } from "./design.js";
import { episodes, captions } from "./story.js";
import { setupMotion, burst, playFilm } from "./motion.js";
import { renderLogin, renderProfile, renderAdmin, accountBusy, arrival } from "./accounts.js";
import { createProgressPanel } from "./progress-panel.js";
import { translations } from "./translations.js";
import {
  loadCampaignHistory,
  restartCampaign,
  loadData,
  submitAnswer,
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
  shuffled,
  clipsRequired,
} from "./game.js";
const $ = (id) => document.getElementById(id);
let lang = sessionStorage.getItem("radio.lang") === "en" ? "en" : "bg";
let profile,
  account,
  data,
  current,
  chapter = 0,
  order = [],
  retry = false,
  busy = false,
  playing = false,
  saveError = false;
const t = (k) => translations[lang][k],
  tr = (bg, en) => (lang === "bg" ? bg : en);
const local = (v) => (typeof v === "object" ? v[lang] : v);
const newsroomHost = $("newsroom-view");
const newsroom = createNewsroom(newsroomHost, { load: loadNewsroom, save: saveNewsroom });
const progress = createProgressPanel($("review-plan"), {
  load: loadCampaignHistory,
  restart: restartCampaign,
  isBlocked: () => busy || playing || newsroom.isSaving() || accountBusy(),
});
const activeAttempt = () => data.attempts.find((a) => a.scenario_id === current);
const solved = () => data.attempts.filter((a) => a.is_correct).length;
const first = () => nextMission(data.scenarios, data.attempts) ?? missionIds.at(-1);
const finished = () => profile.watched === 33 && canEnterNewsroom(data.attempts);
const openChapter = (i) => i === 0 || profile.watched >= 11 * i;
const cover = (i) => "url('films/cover-" + i + ".jpg')";
function showError(msg) {
  $("error").hidden = false;
  $("error").replaceChildren(el("span", msg));
  const b = el("button", tr("Зареди отново", "Reload"), "button");
  b.onclick = () => location.reload();
  $("error").append(b);
}
function chrome() {
  document.documentElement.lang = lang;
  document.title = "SafeNet Academy · " + tr("Липсват 3 секунди", "Three Seconds Missing");
  document
    .querySelectorAll("[data-lang]")
    .forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === lang));
  document.querySelectorAll("[data-i18n]").forEach((n) => (n.textContent = t(n.dataset.i18n)));
  $("profile-link").textContent = tr("Профил", "Profile");
  $("admin-link").textContent = tr("Управление", "Manage");
  $("admin-link").hidden = !profile || profile.role === "player";
  document.querySelector("nav").hidden = !profile;
  $("account").hidden = !!account;
  if (!account) renderLogin();
}
function renderHome() {
  const d = designText[lang],
    n = solved(),
    ep = Math.min(2, Math.floor(profile.watched / 11));
  const episode = episodes[ep],
    stats = summarize(data.attempts, 30);
  const finalScene = profile.watched % 11 === 10 && n === (ep + 1) * 10;
  $("home-kicker").textContent =
    tr("Липсват 3 секунди · Епизод ", "Three Seconds Missing · Episode ") + (ep + 1);
  $("home-title").textContent = episode[lang];
  $("home-place").textContent = episode.time + "    /    " + tr(...episode.place);
  $("art").style.backgroundImage = cover(ep);
  $("now-label").textContent = finished()
    ? tr("След финала", "After the final")
    : tr("Твоят ход", "Your move");
  $("points").textContent = stats.points + " XP";
  $("current-title").textContent = finished()
    ? d.levelNames[newsroom.level() - 1]
    : finalScene
      ? tr("Финал на епизода", "Episode finale")
      : local(data.scenarios[n].title);
  $("synopsis").textContent = finished()
    ? tr(
        "Отборът е отново заедно. Провери новините и помогни на клуба да се възстанови.",
        "The team is back together. Verify the news and help the club recover.",
      )
    : tr(
        ...[
          [
            "Ники уж признава, че сте купили финала. Открий оригиналния клип, преди целият клас да му повярва.",
            "Niki seems to admit you bought the final. Find the original before the whole class believes it.",
          ],
          [
            "Два профила имат снимката на Мира. Разбери на кого можеш да вярваш и кой има достъп до клипа.",
            "Two accounts have Mira’s picture. Find out who to trust and who can access the video.",
          ],
          [
            "Касова бележка за три лева променя всичко. Върни липсващите секунди, преди Ники да напусне отбора.",
            "A tiny receipt changes everything. Recover the missing seconds before Niki quits the team.",
          ],
        ][ep],
      );
  $("completed").textContent = n + tr(" от 30 мисии", " of 30 missions");
  $("progress").value = n;
  $("percent").textContent = Math.round((100 * n) / 30) + "%";
  $("hero-start").textContent = finished()
    ? tr("Към клуба →", "Visit the club →")
    : n === 0 && profile.watched === 0
      ? tr("Започни историята ▶", "Start the story ▶")
      : finalScene
        ? tr("Гледай финала ▶", "Play ending ▶")
        : tr("Продължи →", "Continue →");
  $("hero-start").href = finished() ? "#newsroom/" + newsroom.level() : "#mission";
  $("episodes-title").textContent = tr("Епизоди", "Episodes");
  $("episodes").replaceChildren();
  episodes.forEach((s, i) => {
    const b = el("button", "", "episode tilt");
    b.disabled = !openChapter(i);
    b.setAttribute("aria-pressed", String(chapter === i));
    const img = el("span", "", "episode-picture");
    img.style.backgroundImage = cover(i);
    const total = chapters[i].filter((id) => hasAnswer(data.attempts, id)).length;
    b.append(
      img,
      el("span", "0" + (i + 1) + "  /  " + s.time, "eyebrow"),
      el("strong", s[lang]),
      el(
        "small",
        b.disabled
          ? tr("Завърши епизод ", "Complete episode ") + i
          : total + "/10 " + (openChapter(i + 1) ? "✓" : ""),
      ),
    );
    b.onclick = () => {
      chapter = i;
      renderHome();
      $("mission-cards").scrollIntoView({ block: "nearest" });
    };
    $("episodes").append(b);
  });
  $("mission-cards").replaceChildren();
  for (const s of data.scenarios.filter((s) => chapterOf(s.id) === chapter)) {
    const item = el("a", "", "mission-card");
    const done = hasAnswer(data.attempts, s.id);
    if (unlocked(s.id, data.scenarios, data.attempts)) item.href = "#mission/" + s.id;
    else item.setAttribute("aria-disabled", "true");
    item.append(
      el("small", String(missionNumber(s.id)).padStart(2, "0")),
      el("span", local(s.title)),
      el("strong", done ? "✓" : item.href ? "→" : "–"),
    );
    $("mission-cards").append(item);
  }
  // Избор само от завършените сцени в избрания епизод.
  const list = $("past-scenes");
  const start = chapter * 11;
  list.replaceChildren();
  for (let i = start; i < Math.min(start + 11, profile.watched); i++) {
    const title = i === start ? tr("Начало", "Opening") : local(data.scenarios[chapter * 10 + i - start - 1].title);
    list.add(new Option(String(i - start + 1).padStart(2, "0") + " · " + title, String(i)));
  }
  $("archive").hidden = !list.length;
  list.selectedIndex = list.length - 1;
  $("archive-name").textContent = tr("Гледани сцени", "Watched scenes");
  $("watch-again").textContent = tr("↻ Гледай пак", "↻ Replay");
  const map = $("campaign");
  map.replaceChildren(el("h2", tr("След финала", "After the final")));
  const levels = el("div", "", "level-map");
  for (let i = 1; i <= 3; i++) {
    const btn = el("a", "", "level-node tilt");
    const can = finished() && i < newsroom.level();
    if (can) btn.href = "#newsroom/" + (i + 1);
    else btn.setAttribute("aria-disabled", "true");
    btn.append(
      icon([0, 2, 3, 8][i]),
      el("strong", d.levelNames[i]),
      el(
        "small",
        can ? d.levelHints[i] : i === 1 ? tr("След трите епизода", "Finish all episodes") : d.locked,
      ),
    );
    levels.append(btn);
  }
  map.append(levels);
  $("review-plan").dataset.finished = String(finished());
  progress.render(lang, data);
  renderPractice($("training"));
}
function renderMission() {
  const s = data.scenarios.find((s) => s.id === current),
    attempt = retry ? null : activeAttempt(),
    ep = chapterOf(current);
  const d = designText[lang];
  $("mission-step").textContent =
    episodes[ep][lang] + "  /  " + d.mission + " " + missionNumber(current) + " / 30";
  $("mission-path").replaceChildren();
  chapters[ep].forEach((id, i) => {
    const a = el("a", hasAnswer(data.attempts, id) ? "✓" : String(i + 1), "path-step");
    a.setAttribute("aria-label", d.mission + " " + missionNumber(id));
    if (unlocked(id, data.scenarios, data.attempts)) a.href = "#mission/" + id;
    else a.setAttribute("aria-disabled", "true");
    if (id === current) a.setAttribute("aria-current", "step");
    $("mission-path").append(a);
  });
  const sceneId = missionNumber(current) - 1 + ep;
  const suffix = lang === "en" ? "-en" : "";
  $("still").style.backgroundImage = "url('films/frame-" + sceneId + suffix + ".jpg')";
  $("repeat-scene").textContent = tr("↻ Виж сцената пак", "↻ Replay scene");
  $("mission-category").textContent =
    tr("Публикация № ", "Post ") + String(missionNumber(current)).padStart(2, "0");
  $("mission-title").textContent = local(s.title);
  $("mission-description").textContent = captions[sceneId][lang][4];
  $("sender").textContent = s.sender;
  $("message").textContent = local(s.message);
  $("fake-link").textContent = s.fake_link;
  $("choices").replaceChildren();
  order.forEach((choice, i) => {
    const b = el("button", "", "choice");
    b.disabled = !!attempt || busy;
    if (attempt?.choice_id === choice.id) b.classList.add(attempt.is_correct ? "right" : "wrong");
    b.append(el("span", String(i + 1)), el("span", local(choice.text)));
    b.onclick = () => answer(choice);
    $("choices").append(b);
  });
  $("keyboard-hint").textContent = attempt ? "" : d.keyboard;
  const feedback = $("feedback");
  feedback.hidden = !attempt;
  if (attempt) {
    feedback.classList.toggle("wrong", !attempt.is_correct);
    feedback.replaceChildren(
      el(
        "strong",
        attempt.is_correct
          ? t("correct") + " +" + attempt.points_earned + " XP"
          : tr("Грешен отговор", "Incorrect answer"),
      ),
      el("p", local(attempt.feedback)),
    );
  }
  $("next").hidden = !attempt || busy;
  $("next").textContent = attempt?.is_correct
    ? finished()
      ? t("finish")
      : t("next")
    : tr("Опитай пак ↻", "Try again ↻");
  $("save-status").textContent = saveError
    ? t("saveFailed")
    : busy
      ? t("saving")
      : attempt
        ? t("saved")
        : "";
}
async function answer(choice) {
  if (!choice || playing || busy || (!retry && activeAttempt()) || $("mission-view").hidden) return;
  busy = true;
  saveError = false;
  $("error").hidden = true;
  renderMission();
  let attempt;
  try {
    attempt = await submitAnswer(profile.run, choice);
    data.attempts = data.attempts.filter((a) => a.scenario_id !== current);
    data.attempts.push(attempt);
    profile.attempts = data.attempts;
    profile.solved = solved();
    retry = false;
  } catch {
    saveError = true;
    showError(
      tr(
        "Отговорът не е потвърден. Провери връзката или презареди, ако играеш в друг прозорец.",
        "Answer not confirmed. Check your connection or reload if you played in another tab.",
      ),
    );
  }
  busy = false;
  renderMission();
  if (!attempt) return;
  $("feedback").scrollIntoView({ block: "nearest" });
  if (attempt.is_correct) {
    burst($("feedback"), solved() % 10 === 0);
    $("next").hidden = true;
    await runScene();
  } else $("next").scrollIntoView({ block: "nearest" });
}
// Повторението не извиква fm_screen, не подава отговор и не пренарежда бутоните.
async function replayScene(id) {
  if (playing || busy || accountBusy()) return;
  const before = location.hash;
  playing = true;
  try {
    await playFilm(profile, lang, id);
  } catch {
    showError(tr("Не успяхме да пуснем сцената. Провери връзката.", "Cannot play the scene. Check your connection."));
  } finally {
    playing = false;
    if (location.hash !== before) route();
  }
}
$("preview").onclick = () => replayScene(0);
$("watch-again").onclick = () => replayScene(Number($("past-scenes").value));
$("repeat-scene").onclick = () => replayScene(missionNumber(current) - 1 + chapterOf(current));

async function runScene() {
  if (playing) return;
  playing = true;
  try {
    await playFilm(profile, lang);
    const last = profile.watched % 11 === 0;
    history.replaceState(null, "", last ? "#home" : "#mission/" + first());
    playing = false;
    route();
  } catch {
    playing = false;
    history.replaceState(null, "", "#home");
    route();
    showError(
      tr(
        "Сцената не завърши. Натисни „Продължи“, за да я пуснеш отново.",
        "The film did not finish. Continue to replay it.",
      ),
    );
  }
}
function route() {
  if (!profile || playing || busy) return;
  $("error").hidden = true;
  const [name, part] = location.hash.slice(1).split("/");
  let page = ["home", "profile", "admin", "mission", "newsroom"].includes(name) ? name : "home";
  if (page === "admin" && profile.role === "player") page = "profile";
  if (page === "newsroom" && !finished()) page = "home";
  if (name !== page) history.replaceState(null, "", "#" + page);
  for (const view of ["home", "mission", "newsroom", "profile", "admin"])
    $(view + "-view").hidden = view !== page;
  document.querySelectorAll("nav a").forEach((a) => {
    if (a.hash === "#" + page) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  if (page === "home") {
    chapter = Math.min(2, Math.floor(profile.watched / 11));
    renderHome();
  }
  if (page !== "admin") {
    clearEditor();
    window.onfocus = null;
    $("admin-view").replaceChildren();
  }
  if (page !== "profile") $("profile-view").replaceChildren();
  if (page === "profile") renderProfile(profile, account.id);
  if (page === "admin") renderAdmin(profile, account.id);
  if (page === "newsroom") {
    const level = Math.min(newsroom.level(), Math.max(2, Number(part) || 2));
    newsroom.openLevel(level);
    newsroom.render(lang);
  }
  if (page === "mission") {
    const requested = Number(part);
    const pending = profile.watched < clipsRequired(solved());
    const replay = hasAnswer(data.attempts, requested);
    if (pending && (!replay || profile.watched % 11 !== 0)) {
      $("mission-view").hidden = true;
      runScene();
      return;
    }
    current = replay ? requested : first();
    chapter = chapterOf(current);
    history.replaceState(null, "", "#mission/" + current);
    retry = saveError = false;
    order = data.choices.filter((c) => c.scenario_id === current);
    renderMission();
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}
$("next").onclick = () => {
  if (!activeAttempt()?.is_correct) {
    order = shuffled(order);
    retry = true;
    renderMission();
    $("choices").firstElementChild.focus({ preventScroll: true });
    $("choices").scrollIntoView({ block: "center" });
  } else location.hash = finished() ? "home" : "mission";
};
document.querySelectorAll("[data-lang]").forEach(
  (b) =>
    (b.onclick = () => {
      if (busy || playing || accountBusy()) return;
      lang = b.dataset.lang;
      sessionStorage.setItem("radio.lang", lang);
      chrome();
      if (!profile) return;
      if (!$("mission-view").hidden) renderMission();
      else if (!$("home-view").hidden) renderHome();
      else if (!newsroomHost.hidden) newsroom.render(lang);
      else {
        const fields = [...$("profile-view").querySelectorAll("input")].map((f) => f.value);
        route();
        $("profile-view")
          .querySelectorAll("input")
          .forEach((f, i) => (f.value = fields[i] || ""));
      }
    }),
);
window.addEventListener("keydown", (event) => {
  if (
    playing ||
    event.repeat ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    $("mission-view").hidden ||
    event.target.closest("input,textarea,select,summary,[contenteditable]")
  )
    return;
  if (["1", "2", "3"].includes(event.key)) answer(order[Number(event.key) - 1]);
});
window.addEventListener("hashchange", () => route());
setupMotion();
try {
  account = await getAccount();
  if (account) {
    data = await loadData();
    profile = data.profile;
    await newsroom.setPlayer(account.id);
    const db = await getClient();
    db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (event === "SIGNED_IN" && session?.user.id !== account.id))
        location.reload();
    });
  }
  chrome();
  route();
  if (profile) {
    arrival();
    progress.refresh();
  }
} catch {
  showError(t("failed"));
} finally {
  $("loading").hidden = true;
}
