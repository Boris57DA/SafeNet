export const designText = {
  bg: {
    chapterNames:['Първи сигнали','Пробив в клуба','Обратно в играта'],
    levelNames:['Разпознай капана','Провери фактите','Защити мрежата','Възстанови клуба'],
    levelHints:['9 решения · 3 глави','6 новини · 10 проверки','6 връзки · ти решаваш','6 стъпки · един финал'],
    locked:'Заключено',ready:'Влез в нивото',done:'Завършено',map:'ТВОЯТА ОПЕРАЦИЯ',
    chapters:'Избери глава',chapterHint:'Три решения отключват следващата глава.',
    mission:'МИСИЯ',brief:'Как се играе?',briefText:'Прочети съобщението. Избери безопасното действие и виж защо. Първият отговор носи точки. Грешките са част от обучението.',
    keyboard:'Можеш да избираш и с клавишите 1, 2, 3.',
    profile:'Моят профил',loginEyebrow:'НЕ ПРОСТО УРОК. ТВОЯТА МИСИЯ.',
    loginTitle:'Интернет е игра\nс реални последствия.',
    loginCopy:'Разкрий измамата. Провери историята. Спаси клуба. Ти избираш следващия ход.',
    loginChips:['04 интерактивни нива','BG / EN','Прогрес в облака'],
    route:'Карта на операцията',continue:'Продължи мисията →',review:'Преговори мисиите →',
    completeTitle:'Първа операция: изпълнена.',campaignTitle:'Всяко решение има значение.',
    all:'Всички мисии',riskHow:'Как се изчислява?',history:'Предишни операции',
    instructions:'Инструкции и правила',sourceNote:'За този източник',report:'Разгледай решенията',
  },
  en: {
    chapterNames:['First signals','Club breach','Back in the game'],
    levelNames:['Spot the trap','Check the facts','Guard the network','Recover the club'],
    levelHints:['9 decisions · 3 chapters','6 stories · 10 checks','6 connections · your call','6 steps · one finale'],
    locked:'Locked',ready:'Enter level',done:'Completed',map:'YOUR OPERATION',
    chapters:'Choose a chapter',chapterHint:'Three decisions unlock the next chapter.',
    mission:'MISSION',brief:'How to play',briefText:'Read the message. Choose a safe action and discover why. Your first answer earns points. Mistakes are part of learning.',
    keyboard:'You can also choose with keys 1, 2, 3.',
    profile:'My profile',loginEyebrow:'NOT JUST A LESSON. YOUR MISSION.',
    loginTitle:'The internet is a game\nwith real consequences.',
    loginCopy:'Uncover the scam. Check the story. Save the club. You choose the next move.',
    loginChips:['04 interactive levels','BG / EN','Cloud progress'],
    route:'Operation map',continue:'Continue your mission →',review:'Review your missions →',
    completeTitle:'First operation: complete.',campaignTitle:'Every decision matters.',
    all:'All missions',riskHow:'How is this calculated?',history:'Previous operations',
    instructions:'Instructions and rules',sourceNote:'About this source',report:'Review your decisions',
  },
};

const paths = [
  '<path d="M32 6 52 14v16c0 12-9 22-20 28C21 52 12 42 12 30V14Z"/><path d="m23 31 6 6 13-15"/>',
  '<circle cx="23" cy="25" r="13"/><path d="m33 35 21 21m-7-7 6-6m-13-1 6-6"/><circle cx="20" cy="22" r="2"/>',
  '<path d="M10 12h44v32H29L16 54V44h-6Z"/><path d="M21 25h22M21 33h14"/>',
  '<path d="M7 23V9h14m22 0h14v14M7 41v14h14m22 0h14V41M5 32h54"/><circle cx="32" cy="32" r="14"/>',
  '<path d="M14 56V8m0 4c12-12 24 12 36 0v24c-12 12-24-12-36 0"/>',
  '<rect x="12" y="27" width="40" height="30" rx="6"/><path d="M21 27V17a11 11 0 0 1 22 0v10m-11 13v7"/>',
  '<path d="M8 8h18v18H8Zm30 0h18v18H38ZM8 38h18v18H8Zm30 0h8v8h10v10H38Zm18 0v-4"/>',
  '<path d="m32 7 27 48H5Z"/><path d="M32 23v14m0 8v1"/>',
  '<path d="M20 8h24v17a12 12 0 0 1-24 0Zm0 6H9v7c0 8 7 13 14 13m21-20h11v7c0 8-7 13-14 13M32 37v15m-12 5h24"/>',
];
export function icon(index, className='') {
  const span=document.createElement('span');span.className='vector-icon '+className;
  span.setAttribute('aria-hidden','true');
  // Only fixed, project-owned SVG paths; no external or user HTML.
  span.innerHTML='<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths[index%paths.length]+'</svg>';
  return span;
}
export function disclosure(title, content, className='') {
  const details=document.createElement('details');details.className='disclosure '+className;
  const summary=document.createElement('summary');summary.textContent=title;
  details.append(summary,content);return details;
}
