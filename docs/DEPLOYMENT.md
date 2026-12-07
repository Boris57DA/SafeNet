# Публикуване на SafeNet

Сайтът е публикуван: https://safenet-academy-bk.netlify.app/ чрез Netlify Drop. За обновяване генерирайте нов dist и го качете в същия проект.

## Подготовка

1. stage3.sql вече е приложена в текущата база. За нова база следвайте SUPABASE_SETUP.md.
2. Изпълнете `npm test` и `npm run build`.
3. Качете кода в същото GitHub хранилище от Етап 2. Не качвайте частните файлове, .env, пароли, dist или node_modules. При ръчно качване през сайта .gitignore не е достатъчна защита.
4. Изберете една платформа и свържете правилното хранилище.

## Netlify

Import from Git → правилното хранилище. netlify.toml задава Build Command `npm run build`, Publish Directory `dist`, Node 22. При ръчно публикуване качвайте само готовата dist папка; Git импортът е предпочитан за проследими обновления.

## Проверка

Запишете конкретния адрес в README и WEEK_3_REPORT. Отворете го в частен прозорец. Влезте с отделно предаден демонстрационен акаунт, изпълнете TEST_GUIDE_STAGE3.md и заснемете 4–6 кадъра. Проверете директно отваряне на /#mission/1, презареждане, BG/EN и реалния запис. Адресът към административното табло не е адрес на играта.

Проверени източници: [Vercel build configuration](https://vercel.com/docs/builds/configure-a-build), [Netlify file configuration](https://docs.netlify.com/build/configure-builds/file-based-configuration/).

