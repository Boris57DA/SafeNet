// Новите номера започват от 10, за да запазим записаните отговори за 1–9.
export const newScenarios = [];
export const newChoices = [];

function mission(title, message, answers, correct, feedback) {
  const id = 10 + newScenarios.length;
  const difficulty = 1 + Math.floor(newScenarios.length / 7);
  const categories = [["Първи сигнал","First signal"],["Пробив в клуба","Club breach"],["Обратно в играта","Back in the game"]];
  const pair = ([bg, en]) => ({bg, en});
  newScenarios.push({
    id, category: pair(categories[difficulty-1]), title: pair(title),
    description: pair(["Как ще реагираш в тази ситуация?", "How would you respond in this situation?"]),
    sender: "SafeNet Club", message: pair(message), fake_link: "",
    difficulty_level: difficulty, minutes: 2, icon: "◇"
  });
  answers.forEach((text, index) => {
    const position = index + 1;
    newChoices.push({id: id * 10 + position, scenario_id: id, position,
      text: pair(text), is_correct: position === correct, feedback: pair(feedback)});
  });
}

mission(
  ["Снимката от тренировката","The team photo"],
  ["Печелите първата тренировка. На снимката се виждат телефоните на отбора на бяла дъска. Как я споделяш?","You win the practice round. The photo shows team phone numbers on a whiteboard. How do you share it?"],
  [["Скривам номерата и питам сниманите.","Hide the numbers and ask the people in the photo."], ["Качвам я за 24 часа.","Post it for 24 hours."], ["Слагам филтър върху лицата.","Filter the faces."]],
  1, ["Дори временна публикация може да се запази. Провери и фона на снимката.","Temporary posts can be saved. Check the background too."]
);

mission(
  ["Пряко от дома","Live from home"],
  ["Зрител иска да види гледката от прозореца ти на живо. Виждат се улицата и номерът на блока.","A viewer wants a live view from your window. Your street and building number are visible."],
  [["Показвам я за секунда.","Show it for a second."], ["Казвам само квартала и показвам гледката.","Only name the neighbourhood and show the view."], ["Оставям камерата към игровия екран.","Keep the camera on the game screen."]],
  3, ["Табели и ориентири могат да разкрият къде живееш.","Signs and landmarks can give away where you live."]
);

mission(
  ["Безплатни стикери","Free stickers"],
  ["Пакет със стикери за клуба иска достъп до контактите и микрофона. Какво избираш?","A club sticker pack requests your contacts and microphone. What do you choose?"],
  [["Разрешавам до утре.","Allow until tomorrow."], ["Отказвам ненужния достъп и търся друг пакет.","Deny unnecessary access and find another pack."], ["Давам само контактите.","Allow contacts only."]],
  2, ["Стикерите нямат нужда от адресната ти книга или микрофона.","Stickers need neither your address book nor your microphone."]
);

mission(
  ["Място в отбора","A place on the team"],
  ["Непознат треньор обещава място в отбора срещу снимка на ученическата ти карта.","An unknown coach offers a team spot in exchange for a photo of your student ID."],
  [["Проверявам при ръководителя на клуба, без да пращам карта.","Check with the club leader without sending the ID."], ["Пращам я с изчезващо съобщение.","Send it in a disappearing message."], ["Пращам само предната страна.","Send only the front."]],
  1, ["Потвърди кой организира подбора и какви данни наистина са нужни.","Confirm who runs recruitment and what information is necessary."]
);

mission(
  ["Чуждият компютър","Shared computer"],
  ["Тръгваш си от библиотеката. Пощата ти е отворена на общия компютър.","You are leaving the library. Your email is open on a shared computer."],
  [["Минимизирам прозореца.","Minimise the window."], ["Затварям само раздела.","Close just the tab."], ["Излизам от профила и проверявам дали не е запазена парола.","Sign out and check that no password was saved."]],
  3, ["Затварянето на раздел често оставя сесията активна.","Closing a tab can leave a session active."]
);

mission(
  ["Анкета за талисман","Mascot poll"],
  ["Анкета за талисман пита за любимия ти герой, рождената ти дата и домашния ти адрес.","A mascot poll asks for your favourite character, birthday and home address."],
  [["Попълвам всичко, за да се зачете гласът.","Fill in everything so the vote counts."], ["Спирам и питам организатора защо са нужни лични данни.","Stop and ask the organiser why personal details are needed."], ["Давам адреса на съотборник.","Use a teammate’s address."]],
  2, ["За избор на талисман не е необходим домашен адрес.","A mascot vote does not need your home address."]
);

mission(
  ["Покана за среща","Meet-up invitation"],
  ["Играч от чата иска да се срещнете насаме преди турнира и настоява да не казваш на никого.","A player in chat wants to meet you alone before the tournament and insists on secrecy."],
  [["Отивам за пет минути.","Go for five minutes."], ["Споделям местоположението си само с него.","Share my location only with them."], ["Отказвам и показвам разговора на доверен възрастен.","Decline and show a trusted adult the conversation."]],
  3, ["Искането за тайна е сериозен сигнал. Потърси подкрепа.","A request for secrecy is a serious warning sign. Get support."]
);

mission(
  ["Двама капитани","Two captains"],
  ["Два профила с една и съща снимка дават различни указания за мача. На кой вярваш?","Two accounts with the same photo give different match instructions. Who do you trust?"],
  [["На този с повече последователи.","The one with more followers."], ["Проверявам в официалния календар на клуба.","Check the official club calendar."], ["На този, който писа последен.","The last one to post."]],
  2, ["Снимките се копират. Независимият календар потвърждава часа на мача.","Photos can be copied. An independent calendar confirms the match time."]
);

mission(
  ["Отворена папка","Open folder"],
  ["Някой извън клуба редактира списъка с участници. Виждаш „Всеки с връзката може да редактира“. Ти си собственикът.","Someone outside the club edits the roster. It says anyone with the link can edit. You own the file."],
  [["Ограничавам достъпа до екипа и преглеждам историята.","Restrict access to the team and review version history."], ["Преименувам файла.","Rename the file."], ["Изтривам линка от чата.","Delete the link from chat."]],
  1, ["Промени правата върху самия файл. Старият линк може вече да е споделен.","Change permissions on the file itself. The old link may already be shared."]
);

mission(
  ["Гласът на капитана","The captain’s voice"],
  ["Гласово съобщение звучи като капитана и иска спешно да смениш банковата сметка за таксите.","A voice note sounds like the captain and demands an urgent change to the fee payment account."],
  [["Доверявам се на гласа.","Trust the voice."], ["Искам още един запис от същия чат.","Ask for another recording in the same chat."], ["Спирам плащанията и проверявам лично с ръководителя.","Pause payments and check in person with the supervisor."]],
  3, ["Глас може да се имитира. Провери финансовите промени по отделен канал.","Voices can be imitated. Verify payment changes through a separate channel."]
);

mission(
  ["Вход по време на час","Login during class"],
  ["Телефонът иска да одобриш вход в клуба. Ти не си започвал вход.","Your phone asks you to approve a club sign-in. You did not start one."],
  [["Одобрявам, за да спрат известията.","Approve to stop notifications."], ["Отказвам и преглеждам активността в официалното приложение.","Deny and review activity in the official app."], ["Давам телефона на съотборник да реши.","Let a teammate decide on my phone."]],
  2, ["Потвърждавай само вход, който ти си започнал.","Only approve a sign-in you started."]
);

mission(
  ["Смяна на роли","Role change"],
  ["Доброволец трябва да качи един плакат. Иска администраторски права за целия клуб.","A volunteer needs to upload one poster and asks for admin rights to the whole club."],
  [["Давам достъп само до папката за плакати.","Grant access only to the poster folder."], ["Правя го администратор за седмица.","Make them an admin for a week."], ["Давам общия профил на клуба.","Share the club account."]],
  1, ["Права за една папка са достатъчни за задачата.","One folder is enough for the task."]
);

mission(
  ["Чат на живо","Live chat"],
  ["По време на стрийм някой публикува личния номер на съотборник. Ти си модератор.","During a stream someone posts a teammate’s private number. You moderate the chat."],
  [["Повтарям номера, за да попитам чий е.","Repeat the number to ask whose it is."], ["Изчаквам чатът да го скрие.","Wait for the chat to scroll past it."], ["Скривам публикацията, докладвам и уведомявам съотборника насаме.","Hide and report the post and notify my teammate privately."]],
  3, ["Ограничи разпространението, без да цитираш личните данни.","Limit exposure without repeating personal information."]
);

mission(
  ["Подменени резултати","Altered scores"],
  ["Резултатите в общата таблица са променени. Не е ясно дали е грешка или измама.","Shared scores have changed. It is unclear whether this is an error or cheating."],
  [["Обвинявам последния редактор в чата.","Accuse the last editor in chat."], ["Сравнявам версиите с протокола заедно със съдията.","Compare versions against the match sheet with the referee."], ["Връщам резултатите по памет.","Restore scores from memory."]],
  2, ["Историята показва промяната, а протоколът потвърждава точните резултати.","History shows the change. The official sheet confirms the correct scores."]
);

mission(
  ["Резервният списък","Backup roster"],
  ["След инцидента откривате три копия на списъка с участници. Кое връщаш?","After the incident you find three copies of the team roster. Which do you restore?"],
  [["Последното проверено копие отпреди инцидента, първо в отделна папка.","The last verified pre-incident copy, in a separate folder first."], ["Най-новото, без проверка.","The newest one without checking."], ["Най-големия файл.","The largest file."]],
  1, ["Провери възстановеното копие, преди да замениш работния файл.","Check a restored copy before replacing the working file."]
);

mission(
  ["Забравеният достъп","Forgotten access"],
  ["Старата платформа за анкети още може да редактира клубните файлове. Вече не я използвате.","An old polling service can still edit club files. You no longer use it."],
  [["Изтривам отметката в браузъра.","Delete the browser bookmark."], ["Само сменям името на папката.","Only rename the folder."], ["Отнемам разрешението от настройките за свързани приложения.","Revoke its permission under connected apps."]],
  3, ["Външното приложение може да запази достъп, докато изрично не го отмениш.","An external app can retain access until you explicitly revoke it."]
);

mission(
  ["Заключена поща","Locked inbox"],
  ["След пробива не можеш да влезеш в пощата. В чат ти предлагат платено възстановяване.","After the breach you cannot access your inbox. Someone in chat offers paid recovery."],
  [["Плащам и изпращам стария си код.","Pay and send my old code."], ["Отварям официалното възстановяване и търся училищния администратор.","Use official recovery and contact the school administrator."], ["Публикувам резервните си кодове в групата.","Post my backup codes in the group."]],
  2, ["Само официалната процедура и упълномощената поддръжка трябва да обработват заявката.","Use official recovery and authorised support."]
);

mission(
  ["Втори шанс","Second chance"],
  ["Възстанови клубния профил. Същата парола е използвана и за пощата и облака.","You recovered the club account. The same password was used for email and cloud storage."],
  [["Задавам различна нова парола за всяка засегната услуга и включвам втори фактор.","Set a unique new password for each affected service and enable a second factor."], ["Сменям паролата само в клуба.","Change only the club password."], ["Добавям еднаква цифра към всички пароли.","Add the same digit to every password."]],
  1, ["Повторно използваната парола излага на риск повече от един профил.","A reused password puts several accounts at risk."]
);

mission(
  ["Следите от инцидента","Incident record"],
  ["Организаторът иска хронология. На снимките от чата има частни разговори на други участници.","The organiser asks for a timeline. Chat screenshots contain unrelated private conversations."],
  [["Качвам целия чат публично.","Post the entire chat publicly."], ["Изтривам всички следи.","Erase all records."], ["Запазвам оригиналите защитено и предавам само нужните данни на отговорника.","Secure the originals and share only relevant details with the person in charge."]],
  3, ["Часът и фактите помагат за проверката. Чуждите лични разговори остават поверителни.","Times and facts help the review. Unrelated conversations stay private."]
);

mission(
  ["Преди рестарта","Before the restart"],
  ["Администраторът потвърди, че сайтът е възстановен. Как проверявате дали публиката вижда само публичните резултати?","The administrator restored the site. How do you check that spectators only see public results?"],
  [["Проверявам само през администраторския профил.","Check only from the admin account."], ["Тествам като зрител и проверявам дали личните данни са скрити.","Test as a spectator and check that private data is hidden."], ["Разчитам на името на страницата.","Rely on the page title."]],
  2, ["Проверката с правилната роля показва реалния изглед за посетителя.","Testing with the correct role shows what a visitor actually sees."]
);

mission(
  ["Поправка в ефир","On-air correction"],
  ["Клубът е обявил грешен час за финала. Част от отборите вече са споделили публикацията.","The club announced the wrong final time. Several teams already shared the post."],
  [["Публикувам ясна поправка с потвърдения час и уведомявам отборите.","Post a clear correction with the verified time and notify teams."], ["Редактирам тихо стария пост.","Silently edit the old post."], ["Изтривам съобщението без обяснение.","Delete the announcement without explanation."]],
  1, ["Ясната поправка достига и до хората, които вече са прочели стария час.","A clear correction reaches people who already saw the old time."]
);

