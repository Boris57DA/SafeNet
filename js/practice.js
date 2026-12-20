import { rpc } from "./supabase-client.js";
import { el } from "./ui.js";

const tr = (a, b) => (document.documentElement.lang === "bg" ? a : b);
const text = {
  bg: {
    title: "Тренировка",
    intro: "Кратки ситуации за упражнение. Те не променят точките в историята.",
    add: "Нов въпрос",
    list: "Банка с въпроси",
    edit: "Редактирай",
    remove: "Изтрий въпроса",
    cancel: "Отказ",
    save: "Запази",
    ok: "Запазено.",
    deleted: "Въпросът е изтрит.",
    changed: "Данните са променени или връзката прекъсна. Презареди и опитай отново.",
    problem: "Попълни и двата езика с различни отговори.",
    mission: "Мисия",
    level: "Трудност",
    answer: "Верен отговор",
    fields: ["Ситуация и въпрос", "Отговор 1", "Отговор 2"],
    correct: "Точно така!",
    wrong: "Опитай пак.",
    empty: "Няма допълнителни въпроси.",
    all: "Всички епизоди",
    search: "Търси въпрос",
    confirm: "Изтриване на въпроса?",
    names: ["Български", "Английски"],
  },
  en: {
    title: "Practice",
    intro: "Short challenges for practice. They don't affect your story score.",
    add: "New question",
    list: "Question bank",
    edit: "Edit",
    remove: "Delete question",
    cancel: "Cancel",
    save: "Save",
    ok: "Saved.",
    deleted: "Question deleted.",
    changed: "Data changed or connection lost. Reload and try again.",
    problem: "Fill in both languages and use distinct answers.",
    mission: "Mission",
    level: "Difficulty",
    answer: "Correct answer",
    fields: ["Scenario and question", "Answer 1", "Answer 2"],
    correct: "That's right!",
    wrong: "Try again.",
    empty: "No extra questions yet.",
    all: "All episodes",
    search: "Search questions",
    confirm: "Delete this question?",
    names: ["Bulgarian", "English"],
  },
};
const language = () => document.documentElement.lang;
function btn(title, action, style = "") {
  const b = el("button", title, "button " + style);
  b.type = "button";
  b.onclick = action;
  return b;
}
function picker(name, options, value) {
  const select = el("select");
  select.name = name;
  select.setAttribute("aria-label", name);
  options.forEach(([n, label]) => {
    const o = el("option", label);
    o.value = n;
    select.append(o);
  });
  select.value = value;
  return select;
}
const episode = (seq) => Math.ceil(seq / 10);
let draft = null;
let lastPick = new Map();
export function clearEditor() {
  draft = null;
}
export async function renderPractice(host, manage = false) {
  const lang = language(),
    t = text[lang];
  const panel = el("section", "", "practice");
  host.replaceChildren(panel);
  const header = el("div", "", "section-title");
  header.append(el("h2", manage ? t.list : t.title));
  const notice = el("p", "", "notice");
  notice.setAttribute("role", "status");
  const filters = el("div", "", "desk-actions"),
    cards = el("div", "", "practice-list"),
    editor = el("div");
  panel.append(header, el("p", t.intro, "muted"), filters, editor, notice, cards);
  const filter = picker(
    t.all,
    [[0, t.all], ...[1, 2, 3].map((i) => [i, tr("Епизод ", "Episode ") + i])],
    0,
  );
  filters.append(filter);
  const search = el("input");
  search.type = "search";
  search.placeholder = t.search;
  search.setAttribute("aria-label", t.search);
  if (manage) filters.append(search);
  let records = [];
  const refresh = async () => {
    try {
      records = await rpc("practice");
      draw();
    } catch {
      notice.textContent = t.changed;
    }
  };
  function draw() {
    cards.replaceChildren();
    const matches = records.filter(
      (r) =>
        (!Number(filter.value) || episode(r.seq) === Number(filter.value)) &&
        r.content[lang].question.toLowerCase().includes(search.value.trim().toLowerCase()),
    );
    if (!matches.length) cards.append(el("p", t.empty));
    for (const r of matches) {
      const f = r.content[lang],
        card = el("article", "", "panel");
      card.append(
        el("span", t.mission + " " + r.seq + "  /  " + t.level + " " + r.level, "eyebrow"),
        el("h3", f.question),
      );
      const actions = el("div", "", "desk-actions"),
        feedback = el("p", "", "notice");
      feedback.setAttribute("role", "status");
      if (manage) {
        card.append(el("p", t.answer + " · " + (r.answer === 1 ? f.a : f.b)));
        actions.append(
          btn(t.edit, () => edit(r)),
          btn(
            t.remove,
            async () => {
              const modal = document.getElementById("confirm");
              for (const [id, message] of [
                ["confirm-title", t.confirm],
                ["confirm-message", f.question],
                ["cancel", t.cancel],
                ["approve", t.remove],
              ])
                document.getElementById(id).textContent = message;
              modal.returnValue = "cancel";
              modal.showModal();
              const choice = await new Promise((resolve) => {
                modal.onclose = () => resolve(modal.returnValue);
              });
              if (choice === "confirm") await change("delete", r);
            },
            "danger",
          ),
        );
      } else {
        const id = r.id + "-" + r.revision;
        const show = () => {
          if (lastPick.has(id)) feedback.textContent = lastPick.get(id) ? t.correct : t.wrong;
        };
        show();
        [f.a, f.b].forEach((value, i) =>
          actions.append(
            btn(value, async () => {
              for (const b of actions.children) b.disabled = true;
              try {
                lastPick.set(
                  id,
                  await rpc("check", { p_id: r.id, p_revision: r.revision, p_value: i + 1 }),
                );
                show();
              } catch {
                feedback.textContent = t.changed;
              } finally {
                for (const b of actions.children) b.disabled = false;
              }
            }),
          ),
        );
      }
      card.append(actions, feedback);
      cards.append(card);
    }
  }
  async function change(action, r) {
    try {
      await rpc("question", {
        p_action: action,
        p_id: r.id || null,
        p_revision: r.revision || null,
        p_seq: r.seq,
        p_level: r.level,
        p_content: r.content,
        p_answer: r.answer,
      });
      notice.textContent = action === "delete" ? t.deleted : t.ok;
      draft = null;
      editor.replaceChildren();
      search.value = "";
      filter.value = 0;
      await refresh();
    } catch {
      notice.textContent = t.changed;
    }
  }
  function edit(source, focus = true) {
    draft = structuredClone(source || { seq: 1, level: 1, answer: 1, content: { bg: {}, en: {} } });
    const form = el("form", "", "panel"),
      row = el("div", "", "desk-actions");
    for (const [k, label, n] of [
      ["seq", t.mission, 30],
      ["level", t.level, 3],
      ["answer", t.answer, 2],
    ]) {
      const input = picker(
        label,
        Array.from({ length: n }, (_, i) => [i + 1, label + " " + (i + 1)]),
        draft[k],
      );
      input.onchange = () => (draft[k] = Number(input.value));
      row.append(input);
    }
    form.append(el("h3", source?.id ? t.edit : t.add), row);
    const fields = el("div", "", "parallel");
    for (const [n, l] of ["bg", "en"].entries()) {
      const col = el("div");
      col.append(el("strong", t.names[n]));
      ["question", "a", "b"].forEach((key, i) => {
        const label = el("label", t.fields[i]),
          input = el(i ? "input" : "textarea");
        input.required = true;
        input.minLength = 2;
        input.maxLength = 320;
        input.lang = l;
        input.value = draft.content[l][key] || "";
        input.oninput = () => (draft.content[l][key] = input.value.trim());
        label.append(input);
        col.append(label);
      });
      fields.append(col);
    }
    const action = el("div", "", "desk-actions"),
      save = el("button", t.save, "button primary");
    action.append(
      save,
      btn(t.cancel, () => {
        draft = null;
        editor.replaceChildren();
        notice.textContent = "";
      }),
    );
    form.append(fields, action);
    editor.replaceChildren(form);
    if (focus) form.scrollIntoView({ block: "center" });
    form.onsubmit = async (e) => {
      e.preventDefault();
      for (const c of Object.values(draft.content)) {
        if (
          [c.question, c.a, c.b].some((v) => !v || v.length < 2) ||
          c.a.toLowerCase() === c.b.toLowerCase()
        ) {
          notice.textContent = t.problem;
          return;
        }
      }
      save.disabled = true;
      await change(draft.id ? "edit" : "add", draft);
      save.disabled = false;
    };
  }
  search.oninput = filter.onchange = draw;
  if (manage) {
    header.append(btn(t.add, () => edit(null), "primary"));
    if (draft) edit(draft, false);
  }
  await refresh();
}
