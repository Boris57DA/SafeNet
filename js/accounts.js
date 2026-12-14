import { designText } from "./design.js";
import { authenticate, signOut, resetProgress } from "./supabase-client.js";
export function accountPanel(host, { isBusy }) {
  let lang = "bg",
    user = null,
    working = false,
    register = false;
  const tr = (bg, en) => (lang === "bg" ? bg : en);
  host.className = "account-panel";
  host.innerHTML = `<div class="account-intro">
    <button type="button" id="login-art" class="scene">
      <span class="orbit-trace" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="badge-float"><span class="badge-spin">
        <img class="shield-side" src="assets/shield.svg" alt="" draggable="false">
        <img class="shield-face" src="assets/shield.svg" alt="" draggable="false">
        <img class="shield-lock" src="assets/lock.svg" alt="" draggable="false">
      </span></span>
      <span class="platform" aria-hidden="true"></span>
    </button>
    <h1 id="login-title"></h1><p id="login-copy"></p>
  </div>
  <div class="account-content">
    <div class="login-tag"><span aria-hidden="true"></span>SafeNet ID</div>
    <h2 id="account-heading"></h2><p id="account-description"></p>
    <form id="account-form">
      <label><span data-account="email"></span>
        <span class="field"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="m3 7 9 6 9-6"/></svg>
        <input name="email" type="email" placeholder="name@example.com" autocomplete="email" required maxlength="254"></span>
      </label>
      <div><label for="password" data-account="password"></label>
        <div class="field"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 15v2"/></svg>
        <input id="password" name="password" type="password" placeholder="••••••••" autocomplete="current-password" required minlength="8" maxlength="128">
        <button type="button" id="reveal-password" aria-pressed="false">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3l18 18"/></svg>
        </button></div>
      </div>
      <label id="repeat-label" hidden><span data-account="repeat"></span><input name="repeat" type="password" autocomplete="new-password" required minlength="8" maxlength="128"></label>
      <button class="button primary" id="auth-submit" type="submit"></button>
      <div class="account-switch"><span id="switch-copy"></span> <button id="auth-switch" type="button"></button></div>
    </form>
 <details id="account-tools"><summary id="profile-label"></summary><div id="account-actions" class="desk-actions" hidden><button class="button" id="account-logout"></button><button class="button" id="account-reset"></button></div>
 <div id="reset-confirm" hidden><p id="reset-warning"></p><button class="button" id="reset-yes"></button> <button class="button" id="reset-no"></button></div>
 </details><p id="account-status" role="status" aria-live="polite"></p></div>`;
  const q = (id) => host.querySelector("#" + id),
    form = q("account-form");
  function render() {
    host.classList.toggle("signed-in", !!user);
    q("account-tools").hidden = !user;
    q("profile-label").textContent = designText[lang].profile;
    q("login-art").setAttribute("aria-label", tr("Завърти щита", "Spin the shield"));
    q("reveal-password").setAttribute("aria-label", tr("Показване на паролата", "Show password"));
    const [line, accent] = designText[lang].loginTitle.split("\n");
    const highlight = document.createElement("em");
    highlight.textContent = accent;
    q("login-title").replaceChildren(line, highlight);
    q("login-copy").textContent = designText[lang].loginCopy;

    q("account-heading").textContent = user
      ? tr("Твоят акаунт", "Your account")
      : register
        ? tr("Създай акаунт", "Create an account")
        : tr("Добре дошъл", "Welcome back");
    q("account-description").textContent = user
      ? user.email
      : register
        ? tr(
            "Започни първата си мисия с нов профил.",
            "Start your first mission with a new profile.",
          )
        : tr("Влез в профила си, за да продължиш.", "Sign in to continue your campaign.");
    form.hidden = !!user;
    q("account-actions").hidden = !user;
    const labels = {
      email: tr("Имейл", "Email"),
      password: register
        ? tr("Парола (поне 8 символа)", "Password (at least 8 characters)")
        : tr("Парола", "Password"),
      repeat: tr("Повтори паролата", "Repeat password"),
    };
    host
      .querySelectorAll("[data-account]")
      .forEach((e) => (e.textContent = labels[e.dataset.account]));
    q("repeat-label").hidden = !register;
    form.elements.repeat.required = register;
    form.elements.password.autocomplete = register ? "new-password" : "current-password";
    q("auth-submit").textContent = register ? tr("Регистрация", "Register") : tr("Вход", "Sign in");
    q("switch-copy").textContent = register
      ? tr("Имаш профил?", "Already registered?")
      : tr("Нямаш профил?", "New to SafeNet?");
    q("auth-switch").textContent = register
      ? tr("Влез", "Sign in")
      : tr("Създай акаунт", "Create account");
    q("account-logout").textContent = tr("Изход", "Sign out");
    q("account-reset").textContent = tr("Нулирай прогреса", "Reset progress");
    q("reset-warning").textContent = tr(
      "Това изтрива всички твои мисии, точки и редакторски решения. Акаунтът и архивираните кампании остават. Действието не може да се отмени.",
      "This deletes all your missions, points and newsroom decisions. Your account and archived campaigns remain. This cannot be undone.",
    );
    q("reset-yes").textContent = tr("Да, изтрий моя прогрес", "Yes, delete my progress");
    q("reset-no").textContent = tr("Отказ", "Cancel");
    host.querySelectorAll(".account-content button,input").forEach((e) => (e.disabled = working));
    form.elements.repeat.disabled = working || !register;
  }
  async function run(task) {
    if (working || isBusy()) {
      q("account-status").textContent = tr("Изчакай текущия запис.", "Wait for the current save.");
      return;
    }
    working = true;
    render();
    q("account-status").textContent = tr("Моля, изчакай…", "Please wait…");
    try {
      await task();
    } catch (e) {
      q("account-status").textContent = errorText(e, lang);
    } finally {
      working = false;
      render();
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (register && form.elements.password.value !== form.elements.repeat.value) {
      q("account-status").textContent = tr("Паролите не съвпадат.", "Passwords do not match.");
      return;
    }
    run(async () => {
      const result = await authenticate(
        form.elements.email.value.trim(),
        form.elements.password.value,
        register,
      );
      form.elements.password.value = "";
      form.elements.repeat.value = "";
      if (result.session) location.reload();
      else
        q("account-status").textContent = tr(
          "Провери имейла си за потвърждение или влез, ако вече имаш акаунт.",
          "Check your email for confirmation, or sign in if you already have an account.",
        );
    });
  };
  q("reveal-password").onclick = () => {
    const show = form.elements.password.type === "password";
    form.elements.password.type = show ? "text" : "password";
    q("reveal-password").setAttribute("aria-pressed", String(show));
  };
  q("auth-switch").onclick = () => {
    register = !register;
    form.elements.password.type = "password";
    q("reveal-password").setAttribute("aria-pressed", "false");
    q("account-status").textContent = "";
    render();
  };
  q("account-logout").onclick = () =>
    run(async () => {
      await signOut();
      location.hash = "home";
      location.reload();
    });
  q("account-reset").onclick = () => {
    q("reset-confirm").hidden = false;
  };
  q("reset-no").onclick = () => {
    q("reset-confirm").hidden = true;
  };
  q("reset-yes").onclick = () =>
    run(async () => {
      await resetProgress();
      location.hash = "home";
      location.reload();
    });
  return {
    setUser(value) {
      user = value;
      render();
    },
    render(language) {
      lang = language;
      render();
    },
    isBusy: () => working,
  };
}
export function errorText(error, lang = "bg") {
  const bg = lang === "bg";
  if (error.code === "invalid_credentials")
    return bg ? "Грешен имейл или парола." : "Incorrect email or password.";
  if (error.code === "user_already_exists")
    return bg
      ? "Този имейл вече има акаунт. Използвай „Вход“."
      : "This email already has an account. Sign in.";
  if (error.code === "email_not_confirmed")
    return bg ? "Потвърди имейла преди вход." : "Confirm your email before signing in.";
  if (error.status === 429)
    return bg
      ? "Твърде много опити. Изчакай и опитай отново."
      : "Too many attempts. Wait and retry.";
  return bg
    ? "Операцията не завърши. Провери връзката, имейла и паролата и опитай отново."
    : "Operation failed. Check your connection, email and password and try again.";
}
