import { designText, icon } from "./design.js";
import { authenticate, signOut, resetProgress } from "./supabase-client.js";
export function accountPanel(host, { isBusy }) {
  let lang = "bg",
    user = null,
    working = false,
    register = false;
  const tr = (bg, en) => (lang === "bg" ? bg : en);
  host.className = "account-panel";
  host.innerHTML = `<div class="account-intro"><p id="login-eyebrow" class="eyebrow"></p><h1 id="login-title"></h1><p id="login-copy"></p><div id="login-art" aria-hidden="true"></div><div id="login-chips"></div></div><div class="account-content"><h2 id="account-heading"></h2><p id="account-description"></p>
 <form id="account-form"><label><span data-account="email"></span><input name="email" type="email" autocomplete="email" required maxlength="254"></label>
 <label><span data-account="password"></span><input name="password" type="password" autocomplete="current-password" required minlength="8" maxlength="128"></label>
 <label id="repeat-label" hidden><span data-account="repeat"></span><input name="repeat" type="password" autocomplete="new-password" minlength="8" maxlength="128"></label>
 <div class="desk-actions"><button class="button primary" id="auth-submit" type="submit"></button><button class="button" id="auth-switch" type="button"></button></div></form>
 <details id="account-tools"><summary id="profile-label"></summary><div id="account-actions" class="desk-actions" hidden><button class="button" id="account-logout"></button><button class="button" id="account-reset"></button></div>
 <div id="reset-confirm" hidden><p id="reset-warning"></p><button class="button" id="reset-yes"></button> <button class="button" id="reset-no"></button></div>
 </details><p id="account-status" role="status" aria-live="polite"></p></div>`;
  const q = (id) => host.querySelector("#" + id),
    form = q("account-form");
  function render() {
    host.classList.toggle("signed-in", !!user);
    q("account-tools").hidden = !user;
    q("profile-label").textContent = designText[lang].profile;
    q("login-eyebrow").textContent = designText[lang].loginEyebrow;
    q("login-title").textContent = designText[lang].loginTitle;
    q("login-copy").textContent = designText[lang].loginCopy;
    q("login-chips").replaceChildren(
      ...designText[lang].loginChips.map((text) => {
        const s = document.createElement("span");
        s.textContent = text;
        return s;
      }),
    );
    if (!q("login-art").children.length) q("login-art").append(icon(0));

    q("account-heading").textContent = user
      ? tr("Твоят акаунт", "Your account")
      : register
        ? tr("Създай акаунт", "Create an account")
        : tr("Влез в SafeNet", "Sign in to SafeNet");
    q("account-description").textContent = user
      ? user.email
      : tr(
          "Всеки нов акаунт започва с 0 точки. Прогресът се запазва онлайн.",
          "Every new account starts at 0 points. Progress is saved online.",
        );
    form.hidden = !!user;
    q("account-actions").hidden = !user;
    const labels = {
      email: tr("Имейл", "Email"),
      password: tr("Парола (поне 8 символа)", "Password (at least 8 characters)"),
      repeat: tr("Повтори паролата", "Repeat password"),
    };
    host
      .querySelectorAll("[data-account]")
      .forEach((e) => (e.textContent = labels[e.dataset.account]));
    q("repeat-label").hidden = !register;
    form.elements.repeat.required = register;
    form.elements.password.autocomplete = register ? "new-password" : "current-password";
    q("auth-submit").textContent = register ? tr("Регистрация", "Register") : tr("Вход", "Sign in");
    q("auth-switch").textContent = register
      ? tr("Вече имам акаунт", "I have an account")
      : tr("Създай нов акаунт", "Create new account");
    q("account-logout").textContent = tr("Изход", "Sign out");
    q("account-reset").textContent = tr("Нулирай прогреса", "Reset progress");
    q("reset-warning").textContent = tr(
      "Това изтрива всички твои мисии, точки и редакторски решения. Акаунтът и архивираните кампании остават. Действието не може да се отмени.",
      "This deletes all your missions, points and newsroom decisions. Your account and archived campaigns remain. This cannot be undone.",
    );
    q("reset-yes").textContent = tr("Да, изтрий моя прогрес", "Yes, delete my progress");
    q("reset-no").textContent = tr("Отказ", "Cancel");
    host.querySelectorAll("button,input").forEach((e) => (e.disabled = working));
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
  q("auth-switch").onclick = () => {
    register = !register;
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
