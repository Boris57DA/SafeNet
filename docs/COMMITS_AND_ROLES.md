# Борис и Кристиан — задачи и commits

Това е предложено разпределение за преглед, изпълнение и проверка. Не твърди, че учениците вече са написали или тествали даден файл. Кодът е подготвен с ИИ. Всеки трябва да разбере частта си, да направи реалните проверки и да комитне през собствения си профил. Не сменяйте автора на commits, за да имитирате чужд принос.

## Разпределение по папки и файлове

| Борис | Кристиан |
| --- | --- |
| js/ (цялата папка) | css/ |
| supabase/ | tests/ |
| scripts/ | index.html |
| docs/ | PROJECT_PLAN.md |
| package.json, .gitignore | README.md, RESEARCH.md, TECH_STACK.md |
| ACCOUNTS.md, START_HERE.md, TARGET_AUDIENCE.md | |
| docs/stage1-originals/initial-er.png, „docs/stage1-originals/research-original.docx“ | |
| WEEK_1_REPORT.md, WEEK_2_REPORT.md (общи; всеки попълва своя раздел) | WEEK_1_REPORT.md, WEEK_2_REPORT.md (своя раздел) |

Не се качват: TEST_ACCOUNT.local.json, TEST_ACCOUNT.local.md и „supabase datdabase 2“.

## Борис — логика, преводи, акаунти и Supabase

- Преглежда js/app.js, game.js, demo-data.js, newsroom.js, adventure.js, accounts.js, translations.js и supabase-client.js; обяснява как изборът се записва и как се запазва прогресът.
- Отговаря за Supabase: SQL файловете в supabase/, публичните настройки в js/config.js и скриптовете в scripts/.
- Поддържа документацията в docs/ (ER диаграма, SUPABASE_SETUP, LEVEL_2, LEVELS_3_4 и др.).
- Описва собственото решение в личния раздел на WEEK_2_REPORT.

Предложен commit след реален преглед:

```sh
git add js supabase scripts package.json .gitignore
git commit -m "Add mission logic, translations and secured Supabase data model"
```

Втори commit за документацията:

```sh
git add docs ACCOUNTS.md START_HERE.md TARGET_AUDIENCE.md
git commit -m "Document database, accounts and levels"
```

## Кристиан — интерфейс, тестове и планиране

- Преглежда index.html и css/style.css; обяснява двата изгледа, семантичния HTML и media queries.
- Отговаря за тестовете: изпълнява npm test, проверява 1280/390 px, клавиатура, два отделни профила и грешни ходове в нива 3–4.
- Отговаря за планирането: поддържа PROJECT_PLAN.md актуален, плюс README.md, RESEARCH.md и TECH_STACK.md.
- Описва проверките и собственото решение в личния раздел на WEEK_2_REPORT.

Предложен commit след реален преглед:

```sh
git add index.html css tests
git commit -m "Add responsive screens and automated tests"
```

Втори commit за планирането:

```sh
git add PROJECT_PLAN.md README.md RESEARCH.md TECH_STACK.md
git commit -m "Update project plan and technology overview"
```

## Седмичните отчети

За WEEK_2_REPORT: първият добавя общата част и своя реален раздел, commit/push; вторият прави pull, попълва своя раздел и commit/push. Не променяйте едновременно едни и същи редове. За всеки раздел поставете реален commit hash/линк, не примерен.

Работете в съществуващото общо хранилище от Етап 1. Папката от Downloads е ZIP копие без .git; тя не е историята на проекта. Clone-нете общото хранилище и копирайте файловете в неговия корен. Не правете второ хранилище. Преди commit проверете `git diff --cached` и `git status`.
