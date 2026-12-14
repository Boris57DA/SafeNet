import { el } from "./ui.js";
import { burst } from "./motion.js";
import { icon, disclosure, designText } from "./design.js";
export const packets = [
  [
    "school",
    "Училищна платформа · school.example · HTTPS · познат адрес",
    "School platform · school.example · HTTPS · known address",
    "allow",
  ],
  [
    "prize",
    "Награда · prize.invalid · иска парола и код за вход",
    "Prize · prize.invalid · requests password and login code",
    "block",
  ],
  [
    "update",
    "Обновяване · официален магазин · проверен издател",
    "Update · official app store · verified publisher",
    "allow",
  ],
  [
    "macro",
    "Прикачен файл · непознат подател · иска включване на макроси",
    "Attachment · unknown sender · asks to enable macros",
    "block",
  ],
  [
    "teacher",
    "Споделен документ · познат учител · очаквано задание",
    "Shared document · known teacher · expected assignment",
    "allow",
  ],
  [
    "remote",
    "Помощ за игра · непознат · иска отдалечен контрол",
    "Game help · stranger · requests remote control",
    "block",
  ],
];
export const recovery = [
  [
    "isolate",
    "Изолирай заразения компютър от мрежата",
    "Disconnect the infected computer from the network",
  ],
  [
    "report",
    "Уведоми учителя и запази информация за инцидента",
    "Notify the teacher and preserve incident details",
  ],
  [
    "revoke",
    "От чисто устройство прекрати чуждите сесии",
    "Use a clean device to revoke unknown sessions",
  ],
  [
    "secure",
    "Смени паролата и включи двуфакторна защита",
    "Change the password and enable two-factor protection",
  ],
  ["restore", "Възстанови проверено чисто резервно копие", "Restore a verified clean backup"],
  [
    "verify",
    "Провери системата и следи за нови сигнали",
    "Verify the system and monitor new alerts",
  ],
];
export const emptyAdventure = () => ({ packets: {}, steps: [] });
export function firewallComplete(s) {
  return packets.every(([id, , , answer]) => s.packets[id] === answer);
}
export function adventureComplete(s) {
  return firewallComplete(s) && recovery.every(([id], i) => s.steps[i] === id);
}
export function createAdventure(host, { load, act, isBlocked }) {
  let state = emptyAdventure(),
    revision = 0,
    lang = "bg",
    stage = 3,
    busy = false,
    message = "",
    activePacket = null;
  const tr = (bg, en) => (lang === "bg" ? bg : en);
  const button = (text, fn, disabled = false) => {
    const e = el("button", text, "button");
    e.type = "button";
    e.disabled = disabled || busy;
    e.onclick = fn;
    return e;
  };
  async function move(id, value) {
    if (busy || isBlocked()) return;
    busy = true;
    message = tr("Запазване…", "Saving…");
    render();
    let accepted = false;
    try {
      const result = await act(stage, id, value, revision);
      accepted = result.accepted;
      state = result.adventure;
      revision = result.revision;
      if (result.accepted && stage === 3) activePacket = null;
      message = result.accepted
        ? tr("Успешно действие. Запазено в акаунта.", "Successful action. Saved to your account.")
        : tr(
            "Опитай отново. Прочети следата и избери безопасното действие.",
            "Try again. Read the clue and choose the safe action.",
          );
    } catch {
      message = tr(
        "Записът не е потвърден. Презареди страницата, преди да продължиш.",
        "Save not confirmed. Reload before continuing.",
      );
    } finally {
      busy = false;
      render();
    }
    if (accepted && host.isConnected) {
      burst(host.querySelector(".campaign, .packet-progress, ol"), adventureComplete(state));
    }
  }
  function render() {
    host.replaceChildren();
    host.append(
      el(
        "p",
        tr(
          "БЕЗОПАСНА СИМУЛАЦИЯ · Няма реални мрежови действия",
          "SAFE SIMULATION · No real network actions",
        ),
        "eyebrow",
      ),
    );
    const tabs = el("div", "", "desk-actions");
    tabs.append(
      button(tr("Ниво 3: Защитна стена", "Level 3: Firewall"), () => {
        stage = 3;
        message = "";
        location.hash = "newsroom/3";
        render();
      }),
      button(
        tr("Ниво 4: Възстановяване", "Level 4: Recovery"),
        () => {
          stage = 4;
          message = "";
          location.hash = "newsroom/4";
          render();
        },
        !firewallComplete(state),
      ),
    );
    tabs.querySelectorAll("button").forEach((tab, i) => {
      tab.setAttribute("aria-pressed", String(stage === 3 + i));
    });
    host.append(tabs);
    if (stage === 3) renderFirewall();
    else renderRecovery();
    const status = el("p", message);
    status.setAttribute("role", "status");
    host.append(status);
  }

  function renderFirewall() {
    host.append(
      el("h2", tr("Пази училищната мрежа", "Guard the school network")),
      disclosure(
        designText[lang].instructions,
        el(
          "p",
          tr(
            "Сортирай шестте връзки. Разрешавай очакваните проверени услуги и блокирай опасните заявки. HTTPS сам по себе си не доказва, че сайтът е безопасен. Грешният ход не се зачита — можеш да опиташ пак.",
            "Sort six connections. Allow expected verified services and block dangerous requests. HTTPS alone does not prove a site is safe. Wrong moves do not count — try again.",
          ),
        ),
      ),
    );
    const current =
      packets.find((p) => p[0] === activePacket) ||
      packets.find(([id, , , answer]) => state.packets[id] !== answer) ||
      packets[0];
    const progress = el("div", "", "packet-progress");
    progress.setAttribute("role", "group");
    progress.setAttribute("aria-label", tr("Връзки за проверка", "Connections to check"));
    packets.forEach(([id, , , answer], i) => {
      const done = state.packets[id] === answer;
      const b = button((done ? "✓ " : "") + String(i + 1).padStart(2, "0"), () => {
        activePacket = id;
        render();
      });
      b.className = "packet-tab";
      b.setAttribute("aria-pressed", String(current[0] === id));
      progress.append(b);
    });
    host.append(progress);
    const [id, bg, en, answer] = current,
      done = state.packets[id] === answer,
      parts = tr(bg, en).split(" · ");
    const card = el("article", "", "packet-console");
    const visual = el("div", "", "packet-visual");
    visual.append(
      icon([0, 8, 3, 7, 2, 5][packets.indexOf(current)]),
      el("span", tr("ВХОДЯЩА ВРЪЗКА", "INCOMING CONNECTION"), "eyebrow"),
    );
    const content = el("div", "", "packet-content");
    content.append(el("h3", parts[0]));
    const clues = el("div", "", "packet-clues");
    parts.slice(1).forEach((part) => clues.append(el("span", part)));
    content.append(clues);
    content.append(
      el(
        "p",
        done
          ? tr("✓ Обработена правилно", "✓ Correctly handled")
          : tr(
              "Ти контролираш достъпа. Какъв е ходът ти?",
              "You control access. What is your move?",
            ),
        "small",
      ),
    );
    const actions = el("div", "", "desk-actions");
    for (const v of ["allow", "block"]) {
      const b = button(
        v === "allow" ? tr("✓ Пропусни", "✓ Allow") : tr("× Блокирай", "× Block"),
        () => move(id, v),
        done,
      );
      b.dataset.verdict = v;
      actions.append(b);
    }
    content.append(actions);
    card.append(visual, content);
    host.append(card);
    if (firewallComplete(state))
      host.append(
        button(
          tr("Всички връзки са защитени → Ниво 4", "All connections secured → Level 4"),
          () => {
            stage = 4;
            location.hash = "newsroom/4";
            render();
          },
        ),
      );
  }

  function renderRecovery() {
    host.append(
      el("h2", tr("Спаси дигиталния клуб", "Recover the digital club")),
      disclosure(
        designText[lang].instructions,
        el(
          "p",
          tr(
            "Компютърът на клуба е заразен и има чужда сесия. Подреди възстановяването чрез командите. За този сценарий: първо ограничи разпространението, уведоми учителя, защити достъпа от чисто устройство, после възстанови и провери.",
            "The club computer is infected and an unknown session is active. Build a recovery sequence with the commands. In this scenario: contain the spread, notify the teacher, secure access from a clean device, then restore and verify.",
          ),
        ),
      ),
    );
    const timeline = el("ol");
    state.steps.forEach((id) => {
      const r = recovery.find((r) => r[0] === id);
      timeline.append(el("li", r[lang === "bg" ? 1 : 2]));
    });
    host.append(
      timeline,
      el(
        "p",
        tr(`Изпълнени стъпки: ${state.steps.length}/6`, `Completed steps: ${state.steps.length}/6`),
      ),
    );
    const meter = el("div", "", "recovery-meter");
    meter.setAttribute("aria-hidden", "true");
    recovery.forEach((_, i) => meter.append(el("span", "", i < state.steps.length ? "lit" : "")));
    host.append(meter);
    const controls = el("div", "", "desk-actions recovery-actions");
    [4, 2, 5, 0, 3, 1].forEach((i) => {
      const [id, bg, en] = recovery[i];
      const done = state.steps.includes(id);
      const action = button(tr(bg, en), () => move(id, "run"), done);
      action.prepend(icon([6, 2, 1, 5, 0, 3][i]));
      action.classList.toggle("completed", done);
      controls.append(action);
    });
    host.append(controls);
    if (adventureComplete(state)) {
      const final = el("section", "", "campaign");
      final.append(
        icon(8, "trophy"),
        el("h2", tr("Всичките четири нива са завършени!", "All four levels complete!")),
        el(
          "p",
          tr(
            "Разпозна измамите, провери новините, защити мрежата и възстанови клуба. Прогресът ти е запазен. Върни се към картата за преговор или нов опит със запазен резултат.",
            "You recognised scams, checked the news, protected the network and recovered the club. Your progress is saved. Return to the map to review or start again while keeping your result.",
          ),
        ),
      );
      host.append(final);
    }
  }
  return {
    isComplete: () => adventureComplete(state),
    openLevel(value) {
      if (value === 3 || (value === 4 && firewallComplete(state))) stage = value;
    },
    level: () => (firewallComplete(state) ? 4 : 3),
    isSaving: () => busy,
    async refresh() {
      const data = await load();
      state = data.adventure || emptyAdventure();
      revision = data.revision;
    },
    render(language) {
      lang = language;
      render();
    },
  };
}
