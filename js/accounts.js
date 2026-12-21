import { renderPractice } from "./practice.js";
import { authenticate, changeAuth, rpc, signOut } from "./supabase-client.js";
import { captions } from "./story.js";
import { el } from "./ui.js";

const $ = (id) => document.getElementById(id);
const tr = (bg, en) => (document.documentElement.lang === "bg" ? bg : en);
const date = (s) =>
  new Date(s).toLocaleDateString(document.documentElement.lang === "bg" ? "bg-BG" : "en-GB", {
    dateStyle: "medium",
  });
const nameLabel = () => tr("Име", "Name");
const mailLabel = () => tr("Имейл", "Email");
const phoneLabel = () => tr("Телефон", "Phone");
const roles = {
  owner: ["Собственик", "Owner"],
  admin: ["Администратор", "Admin"],
  player: ["Играч", "Player"],
};
const verbs = {
  reset: ["Нулирай прогреса", "Reset progress"],
  delete: ["Изтрий акаунта", "Delete account"],
  promote: ["Направи администратор", "Grant admin access"],
  revoke: ["Отнеми правата", "Remove admin access"],
};
function errorText(err) {
  switch (err.code) {
    case "invalid_credentials":
      return tr("Грешен имейл или парола.", "Incorrect email or password.");
    case "email_not_confirmed":
      return tr("Потвърди имейла, за да влезеш.", "Confirm your email to sign in.");
    case "user_already_exists":
    case "email_exists":
      return tr("Този имейл вече се използва.", "Email already in use.");
    case "weak_password":
    case "same_password":
      return tr("Избери друга, по-силна парола.", "Use a different, stronger password.");
  }
  if (err.status === 429)
    return tr("Твърде много заявки. Опитай по-късно.", "Too many requests. Try later.");
  if (err.message === "Invalid profile")
    return tr("Провери името и телефона.", "Check your name and phone.");
  if (err.message === "Invalid activation")
    return tr("Невалиден ключ или вече има собственик.", "Invalid key or owner already assigned.");
  return tr(
    "Промяната не е потвърдена. Провери данните и връзката.",
    "Change not confirmed. Check your data and connection.",
  );
}

let register = false;
const form = $("login-form");
export function renderLogin() {
  const intro = captions[0][document.documentElement.lang + "Times"].at(-1);
  $("preview").textContent = tr("▶ Виж началото · " + intro + " сек.", "▶ Watch the opening · " + intro + " sec");
  $("season").textContent = tr(
    "Интерактивен сериал  /  3 епизода",
    "Interactive series  /  3 episodes",
  );
  $("series-title").textContent = tr("Липсват 3 секунди", "Three Seconds Missing");
  $("series-copy").textContent = tr(
    "„Купихме си финала.“ След пет секунди видео всички мислят, че Ники е измамник. Какво има в изрязаната част?",
    "“We bought the final.” Five seconds of video made Niki look like a cheat. What was cut out?",
  );
  $("login-title").textContent = register
    ? tr("Нов профил", "Join the crew")
    : tr("Добре дошъл", "Welcome back");
  $("login-intro").textContent = register
    ? tr(
        "Създай профил, за да запазиш всяка разгадана следа.",
        "Create an account to save every clue you uncover.",
      )
    : tr("Влез, за да продължиш историята си.", "Sign in to continue the story.");
  const labels = {
    name: nameLabel(),
    email: mailLabel(),
    password: register
      ? tr("Парола · поне 8 символа", "Password · 8 characters minimum")
      : tr("Парола", "Password"),
    repeat: tr("Повтори паролата", "Repeat password"),
  };
  document.querySelectorAll("[data-auth]").forEach((n) => (n.textContent = labels[n.dataset.auth]));
  $("name-row").hidden = $("repeat").hidden = !register;
  form.elements.display.disabled = form.elements.repeat.disabled = !register;
  form.elements.display.required = register;
  $("password").minLength = register ? 8 : 1;
  $("password").autocomplete = register ? "new-password" : "current-password";
  $("reveal").textContent =
    $("password").type === "password" ? tr("Покажи", "Show") : tr("Скрий", "Hide");
  $("submit-auth").textContent = register
    ? tr("Регистрация →", "Register →")
    : tr("Вход →", "Sign in →");
  $("auth-help").textContent = register
    ? tr("Имаш профил?", "Already registered?")
    : tr("Нямаш профил?", "New here?");
  $("switch-auth").textContent = register
    ? tr("Влез", "Sign in")
    : tr("Създай акаунт", "Create an account");
}
$("reveal").onclick = () => {
  $("password").type = $("password").type === "password" ? "text" : "password";
  renderLogin();
};
$("switch-auth").onclick = () => {
  register = !register;
  $("password").type = "password";
  $("auth-notice").textContent = "";
  renderLogin();
};
form.onsubmit = async (event) => {
  event.preventDefault();
  const { display, email, password, repeat } = form.elements;
  const notice = $("auth-notice");
  if (register && !display.value.trim()) {
    notice.textContent = tr("Попълни име.", "Enter a name.");
    return;
  }
  if (register && password.value !== repeat.value) {
    notice.textContent = tr("Паролите не съвпадат.", "Passwords don’t match.");
    return;
  }
  $("submit-auth").disabled = $("switch-auth").disabled = true;
  notice.textContent = tr("Свързване…", "Connecting…");
  try {
    const result = await authenticate(
      email.value.trim(),
      password.value,
      register,
      display.value.trim(),
    );
    password.value = repeat.value = "";
    if (!result.session) {
      notice.textContent = tr(
        "Провери пощата или влез, ако имаш акаунт.",
        "Check your mail, or sign in if registered.",
      );
      return;
    }
    sessionStorage.setItem("fm.arrival", register ? "join" : "return");
    location.replace(location.hash === "#admin" ? "#admin" : "#home");
    location.reload();
  } catch (e) {
    notice.textContent = errorText(e);
  } finally {
    $("submit-auth").disabled = $("switch-auth").disabled = false;
  }
};
export function arrival() {
  const type = sessionStorage.getItem("fm.arrival");
  if (!type) return;
  sessionStorage.removeItem("fm.arrival");
  const view = $("arrival");
  view.querySelector("strong").textContent =
    type === "join"
      ? tr("Добре дошъл в екипа!", "Welcome to the crew!")
      : tr("Отново в отбора", "Back on the team");
  view.hidden = false;
  setTimeout(() => {
    view.hidden = true;
  }, 1900);
}

function button(label, fn, cls = "") {
  const b = el("button", label, "button " + cls);
  b.type = "button";
  b.onclick = fn;
  return b;
}
function confirmAction(action, email) {
  const modal = $("confirm");
  $("confirm-title").textContent = tr(...verbs[action]) + "?";
  const note =
    action === "delete"
      ? tr(
          "Акаунтът и записите му ще бъдат изтрити завинаги.",
          "The account and its records will be permanently deleted.",
        )
      : action === "reset"
        ? tr(
            "Сезонът и допълнителните нива ще започнат отначало. Архивът остава.",
            "The season and bonus levels will restart. Archives are kept.",
          )
        : action === "promote"
          ? tr(
              "Ще има достъп до данните на всички играчи и ще може да нулира и изтрива обикновени акаунти.",
              "Can view player details, reset progress and delete player accounts.",
            )
          : tr("Достъпът до панела ще бъде отнет.", "Access to the panel will be revoked.");
  $("confirm-message").textContent = email + " — " + note;
  $("cancel").textContent = tr("Отказ", "Cancel");
  $("approve").textContent = tr(...verbs[action]);
  modal.returnValue = "cancel";
  modal.showModal();
  return new Promise((resolve) => {
    modal.onclose = () => resolve(modal.returnValue === "confirm");
  });
}
async function logout() {
  try {
    await signOut();
  } finally {
    location.replace("#home");
    location.reload();
  }
}
let working = false;
export const accountBusy = () => working;
async function task(node, status, run) {
  if (working) return;
  working = true;
  node.disabled = true;
  status.textContent = tr("Изчакай…", "Working…");
  try {
    status.textContent = (await run()) || tr("Готово.", "Done.");
  } catch (e) {
    status.textContent = errorText(e);
  } finally {
    working = false;
    node.disabled = false;
  }
}
function edit(title, fields, save) {
  const f = el("form", "", "panel");
  f.append(el("h3", title));
  for (const [name, text, type, value = "", required = true] of fields) {
    const label = el("label", text),
      field = el("input");
    field.name = name;
    field.value = value;
    field.type = type;
    field.required = required;
    field.maxLength = type === "tel" ? 22 : type === "text" ? 64 : 254;
    field.autocomplete = type === "password" ? "new-password" : type === "text" ? "name" : type;
    if (type === "password") field.minLength = 8;
    label.append(field);
    f.append(label);
  }
  const submit = el("button", tr("Запази", "Save"), "button primary");
  const status = el("p", "", "notice");
  status.setAttribute("role", "status");
  f.append(submit, status);
  f.onsubmit = (e) => {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(f));
    task(submit, status, async () => {
      const result = await save(values);
      f.querySelectorAll("input[type=password]").forEach((n) => (n.value = ""));
      return result;
    });
  };
  return f;
}
export function renderProfile(p, userId) {
  const host = $("profile-view");
  const bar = el("div", "", "section-title");
  bar.append(el("h1", tr("Моят профил", "My profile")), button(tr("Изход", "Sign out"), logout));
  const intro = el(
    "p",
    p.email + " · " + tr(...roles[p.role]) + " · " + date(p.created) + " · " + p.solved + "/30",
  );
  const grid = el("div", "", "profile-grid");
  const self = edit(
    tr("Данни за контакт", "Contact details"),
    [
      ["full_name", nameLabel(), "text", p.name],
      ["phone", phoneLabel() + tr(" (по желание)", " (optional)"), "tel", p.phone, false],
    ],
    async (v) => {
      await rpc("edit", { p_name: v.full_name.trim(), p_phone: v.phone.trim() });
      p.name = v.full_name.trim();
      p.phone = v.phone.trim();
    },
  );
  self.append(
    el(
      "p",
      tr("Видими само за теб и администраторите.", "Visible only to you and administrators."),
      "small",
    ),
  );
  grid.append(
    self,
    edit(tr("Нов имейл", "Change email"), [["email", mailLabel(), "email", p.email]], async (v) => {
      if (v.email.trim() === p.email) return tr("Адресът е същият.", "That is your current address.");
      const { user } = await changeAuth({ email: v.email.trim() });
      if (user.email !== p.email) {
        location.reload();
        return;
      }
      return tr(
        "Провери пощата си за потвърждение на промяната.",
        "Check your mail to confirm the change.",
      );
    }),
    edit(
      tr("Нова парола", "Change password"),
      [
        ["password", tr("Поне 8 символа", "8 characters minimum"), "password"],
        ["again", tr("Повтори паролата", "Repeat password"), "password"],
      ],
      async (v) => {
        if (v.password !== v.again) return tr("Паролите не съвпадат.", "Passwords don’t match.");
        await changeAuth({ password: v.password });
      },
    ),
  );
  const actions = el("div", "", "desk-actions"),
    status = el("p", "", "notice");
  status.setAttribute("role", "status");
  for (const action of ["reset", "delete"]) {
    const b = button(
      tr(...verbs[action]),
      async () => {
        if (!(await confirmAction(action, p.email))) return;
        await task(b, status, async () => {
          await rpc("manage", { p_target: userId, p_action: action });
          if (action === "delete") await logout();
          else location.reload();
        });
      },
      action === "delete" ? "danger" : "",
    );
    actions.append(b);
  }
  host.replaceChildren(bar, intro, grid, actions, status);
  if (p.role === "player") {
    const details = el("details", "", "disclosure");
    details.append(
      el("summary", tr("Активиране на собственик", "Owner activation")),
      edit(
        tr("Личен ключ", "Private key"),
        [["key", tr("Ключ за достъп", "Activation key"), "password"]],
        async (v) => {
          await rpc("claim", { p_key: v.key.trim() });
          location.replace("#admin");
          location.reload();
        },
      ),
    );
    host.append(details);
  }
}

export async function renderAdmin(p, userId) {
  const host = $("admin-view");
  if (p.role === "player") return;
  const title = el("h1", tr("Управление", "Management"));
  const status = el("p", tr("Зареждане…", "Loading…"), "notice");
  status.setAttribute("role", "status");
  const filter = el("input");
  filter.type = "search";
  filter.placeholder = tr("Потърси по име или имейл", "Search name or email");
  filter.setAttribute("aria-label", filter.placeholder);
  const list = el("div", "", "users");
  const top = el("div", "", "section-title");
  top.append(title, filter);
  const stats = el("div", "", "stats"),
    library = el("div"),
    users = el("section");
  const tabs = el("div", "", "desk-actions");
  const playersTab = button(tr("Играчи", "Players"), () => selectTab(false));
  const bankTab = button(tr("Въпроси", "Questions"), () => selectTab(true));
  function selectTab(bank) {
    host.dataset.tab = bank ? "questions" : "players";
    playersTab.classList.toggle("primary", !bank);
    bankTab.classList.toggle("primary", bank);
    users.hidden = filter.hidden = bank;
    library.hidden = !bank;
    if (bank && !library.childElementCount) renderPractice(library, true);
  }
  tabs.append(playersTab, bankTab);
  users.append(status, list);
  host.replaceChildren(top, tabs, stats, users, library);
  selectTab(host.dataset.tab === "questions");
  // Обнови ролите при връщане към раздела и изчисти списъка при отнет достъп.
  const reload = async () => {
    if (!host.hidden && host.contains(list)) {
      try {
        await refresh();
      } catch {
        people = [];
        stats.replaceChildren();
        library.replaceChildren();
        list.replaceChildren();
        status.textContent = tr("Достъпът е отказан или няма връзка.", "No access or connection.");
      }
    }
  };
  window.onfocus = reload;
  let people = [];
  async function refresh() {
    people = await rpc("players");
    const count = people.length,
      finished = people.filter((a) => a.watched === 33).length,
      solved = people.reduce((s, p) => s + p.solved, 0);
    stats.replaceChildren();
    for (const [num, label] of [
      [count, tr("Профили", "Accounts")],
      [finished, tr("Завършили сезона", "Season completions")],
      [Math.round((100 * solved) / (count * 30 || 1)) + "%", tr("Среден напредък", "Average progress")],
    ]) {
      const box = el("div");
      box.append(el("strong", String(num)), el("span", label));
      stats.append(box);
    }
    draw();
  }
  function draw() {
    list.replaceChildren();
    const term = filter.value.trim().toLowerCase();
    const results = people.filter((a) => (a.name + " " + a.email).toLowerCase().includes(term));
    status.textContent = results.length + " / " + people.length;
    for (const a of results) {
      const row = el("article", "", "person");
      const who = el("div");
      who.append(
        el("strong", a.name || tr("Без име", "No name")),
        el("p", a.email),
        el(
          "small",
          phoneLabel() + " " + (a.phone || "—") + " · " + tr("От ", "Since ") + date(a.created),
        ),
      );
      const progress = el("div");
      let stage = tr("Епизод ", "Episode ") + Math.min(3, 1 + Math.floor(a.watched / 11));
      if (a.solved === 30)
        stage =
          a.watched !== 33
            ? tr("Финална сцена", "Closing film")
            : !a.news
              ? tr("Редакция", "Newsroom")
              : a.packets < 6
                ? tr("Мрежа ", "Network ") + a.packets + "/6"
                : a.steps === 6
                  ? tr("Финал", "Complete")
                  : tr("Клуб ", "Club ") + a.steps + "/6";
      progress.append(
        el("small", tr(...roles[a.role])),
        el("p", stage + " · " + a.solved + "/30 · " + (a.points || 0) + " XP"),
      );
      const actions = el("div", "", "desk-actions");
      if (a.id !== userId && (p.role === "owner" || a.role === "player")) {
        const options = ["reset", "delete"];
        if (p.role === "owner") options.unshift(a.role === "admin" ? "revoke" : "promote");
        for (const action of options) {
          const b = button(
            tr(...verbs[action]),
            async () => {
              if (!(await confirmAction(action, a.email))) return;
              await task(b, status, async () => {
                await rpc("manage", { p_action: action, p_target: a.id });
                await refresh();
              });
            },
            action === "delete" ? "danger" : "",
          );
          actions.append(b);
        }
      }
      row.append(who, progress, actions);
      list.append(row);
    }
  }
  filter.oninput = draw;
  await reload();
}
