# Източници и лицензи на SafeNet Academy

## Предварително проучване

Използваме запазеното проучване в docs/stage1-originals/research-original.docx и обобщението RESEARCH.md. Трите примера са [Google Interland](https://beinternetawesome.withgoogle.com/en_us/interland), [PBS NOVA Cybersecurity Lab](https://www.pbs.org/wgbh/nova/labs/lab/cyber/) и [Kahoot!](https://kahoot.com/). От тях са разглеждани подходи към обучението. Героите, илюстрациите и нивата са изработени за SafeNet.

## Действителни източници в редакцията

Истинските публикации са отделени от измислените задачи в js/news-sources.js. Използваме кратки преразкази и връзки към оригиналните материали. Не прелицензираме чуждите сайтове и снимки.

- [NASA за промяната на орбитата при DART](https://www.nasa.gov/news-release/nasa-confirms-dart-mission-impact-changed-asteroids-motion-in-space/)
- [ESA за старта на Euclid](https://www.esa.int/Science_Exploration/Space_Science/Euclid/ESA_s_Euclid_lifts_off_on_quest_to_unravel_the_cosmic_mystery_of_dark_matter_and_dark_energy)
- [NASA за върнатата астероидна проба](https://www.nasa.gov/news-release/nasas-first-asteroid-sample-has-landed-now-secure-in-clean-room/)

## Технологии и ресурси

- [Supabase Auth](https://supabase.com/docs/guides/auth), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) и [публични API ключове](https://supabase.com/docs/guides/api/api-keys). [Supabase JS](https://github.com/supabase/supabase-js) 2.49.1 през esm.sh, MIT.
- [MDN за видео](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video), [JavaScript модули](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules) и [тестове с Node.js](https://nodejs.org/api/test.html).
- [PGlite](https://github.com/electric-sql/pglite) 0.6.3 за тестова среда. Кодът на проекта е под Apache 2.0, а PostgreSQL запазва своя лиценз.
- [Manrope](https://github.com/googlefonts/manrope) от @fontsource-variable/manrope. Локалните файлове за латиница и кирилица са под SIL Open Font License 1.1. Лицензът е в assets/Manrope-LICENSE.txt.
- Графичният знак е assets/mark.svg. В scripts/cinema.py са сцените, синтезът на звука и музиката. Използвани са [Pillow](https://python-pillow.org/), [NumPy](https://numpy.org/), [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) и [FFmpeg](https://ffmpeg.org/legal.html). На сайта се разпространяват готовите филми. Програмите за обработка не са включени в dist.
- Използвахме [OpenAI Codex](https://openai.com/codex/) за разработката и документацията, ReportLab за PDF, Artifact Tool за презентацията и qrcode за QR кода. Снимките са от приложението. Снимката на профила е с временна, вече премахната регистрация. Административните снимки са от изолирания преглед с измислени данни.

Собственият код на SafeNet Academy е под [GNU General Public License v3](https://www.gnu.org/licenses/gpl-3.0.html), копие в LICENSE. Този лиценз не отменя условията на библиотеките, шрифтовете и външните източници.


## Озвучаване на „Липсват 3 секунди“

Разказът и диалогът са написани за играта. Гласовете са синтезирани чрез Microsoft Edge и [edge-tts 7.4.2](https://github.com/rany2/edge-tts). На български разказвачът и Мира използват Kalina с различно темпо и височина, а Ники използва Borislav. На английски звучат Ava, Jenny и Guy. Изпращат се само художествените реплики при генериране. Видеата съдържат готов звук и играчите не се свързват с услугата за озвучаване.

За нов монтаж са нужни Python 3.12 с edge-tts, numpy, Pillow и imageio-ffmpeg, както и Node.js. От папката на проекта изпълнете `python scripts/voice.py PATH bg`, `python scripts/voice.py PATH en` и `python scripts/cinema.py PATH`. Изберете отделна работна папка за PATH. В нея остават временните записи. Репликите са в scripts/dialogue-bg.txt и scripts/dialogue-en.txt, а кадрите са описани в scripts/boards.txt. Генераторът изчислява началото на всеки субтитър от дължината на съответния запис и записва таблиците в js/story.js.
