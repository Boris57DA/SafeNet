import {designText,icon} from './design.js';
import {accountPanel} from './accounts.js';
import {createProgressPanel} from './progress-panel.js';
import {loadCampaignHistory, restartCampaign} from './supabase-client.js';
import { translations } from "./translations.js";
import { loadData, submitAnswer, isLive, getPlayerId, getAccount, getClient, loadNewsroom, saveNewsroom } from "./supabase-client.js";
import {createNewsroom,canEnterNewsroom} from './newsroom.js';
import { summarize, nextMission, unlocked } from "./game.js";
const $ = (id) => document.getElementById(id);
const newsroomHost=document.createElement('section');
newsroomHost.id='newsroom-view'; newsroomHost.hidden=true;
$('main').append(newsroomHost);
const newsroom=createNewsroom(newsroomHost, isLive ? {load:loadNewsroom,save:saveNewsroom} : null);
// Езикът и данните са отделни: преводът не нулира опитите.
let lang = "bg",
  data = { scenarios: [], choices: [], attempts: [] },
  current = 1,
  busy = false,
  selected = null,
  errorKey = "",
  ready = false,
  saveError = false;
let account=null;
let chapter=0;
const accountHost=document.createElement('section');accountHost.id='account';$('error').after(accountHost);
const progressHost=document.createElement('section');progressHost.id='review-plan';$('mission-cards').after(progressHost);
const progress=createProgressPanel(progressHost,{load:loadCampaignHistory,restart:restartCampaign,isBlocked:()=>busy||newsroom.isSaving()||accounts.isBusy()});
const accounts=accountPanel(accountHost,{isBusy:()=>busy||newsroom.isSaving()||progress.isSaving()});
const t = (key) => translations[lang][key];
const local = (value) => (typeof value === "object" ? value[lang] : value);
function node(tag, text, className) {
  const e = document.createElement(tag);
  e.textContent = text; // Данните се показват като текст, не се изпълняват като HTML.
  if (className) e.className = className;
  return e;
}
function activeAttempt() {
  return data.attempts.find((a) => a.scenario_id === current);
}
function showError(key) {
  errorKey = key;
  $("error").hidden = !key;
  $("error").textContent = key ? t(key) : "";
}
function render() {
  accounts.render(lang);
  progress.render(lang,data);
  document.documentElement.lang = lang;
  document
    .querySelectorAll("[data-i18n]")
    .forEach((e) => (e.textContent = t(e.dataset.i18n)));
  document
    .querySelectorAll("[data-lang]")
    .forEach((e) =>
      e.setAttribute("aria-pressed", String(e.dataset.lang === lang)),
    );
  $("connection-label").textContent = !account && !errorKey ? (lang==='bg'?'Влез, за да играеш':'Sign in to play') : errorKey === "failed"
    ? t("failed")
    : ready ? t(isLive ? "live" : "demo") : t("loading");
  showError(errorKey);
  const stats = summarize(data.attempts, data.scenarios.length);
  $("points").textContent = stats.points;
  $("completed").textContent = `${stats.completed} / ${data.scenarios.length}`;
  $("level").textContent = canEnterNewsroom(data.attempts)?String(newsroom.level()).padStart(2,'0'):'01';

  const d=designText[lang];
  const finished=data.scenarios.length>0&&stats.completed===data.scenarios.length;
  const next=nextMission(data.scenarios,data.attempts,0);
  $('hero-start').textContent=finished?d.review:d.continue;
  $('hero-start').href=finished?'#mission/1':'#mission/'+(next||1);
  $('hero-orbit-count').textContent=String(stats.completed).padStart(2,'0');
  $('hero-orbit-total').textContent='/ '+String(data.scenarios.length||9).padStart(2,'0');
  $('hero-orbit-label').textContent=t('completed');
  $('hero-orbit').style.setProperty('--completion',(stats.completed/(data.scenarios.length||9)*100)+'%');
  let campaign=$('campaign');
  if(!campaign){campaign=node('section','','campaign-map');campaign.id='campaign';$('mission-cards').before(campaign);}
  campaign.replaceChildren();
  campaign.append(node('p',d.map,'eyebrow'));
  const map=node('div','','level-map');
  const activeLevel=canEnterNewsroom(data.attempts)?newsroom.level():1;
  d.levelNames.forEach((name,i)=>{
    const locked=i+1>activeLevel;
    const link=node('a','','level-node'+(locked?' locked':'')+(i+1===activeLevel?' current':''));
    if(!locked)link.href=i===0?'#mission':'#newsroom/'+(i+1);else link.setAttribute('aria-disabled','true');
    link.append(node('span',String(i+1).padStart(2,'0'),'level-number'),icon([0,2,3,8][i]),node('strong',name),node('small',d.levelHints[i]),node('span',locked?'⌑ '+d.locked:(i+1<activeLevel||(i===3&&newsroom.isComplete()))?'✓ '+d.done:d.ready+' ↗','level-state'));
    map.append(link);
  });
  campaign.append(map);
  const section=node('div','','chapter-heading');
  section.append(node('h2',finished?d.completeTitle:d.campaignTitle),node('p',d.chapterHint,'small'));campaign.append(section);
  const tabs=node('div','','chapter-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',d.chapters);
  d.chapterNames.forEach((name,i)=>{
    const count=data.attempts.filter(a=>Math.floor((a.scenario_id-1)/3)===i).length;
    const b=node('button',String(i+1).padStart(2,'0')+'  '+name+'  · '+count+'/3','chapter-tab');
    b.type='button';b.dataset.chapter=i;b.setAttribute('aria-pressed',String(chapter===i));
    b.onclick=()=>{chapter=i;render();$('campaign').querySelector('[data-chapter="'+i+'"]').focus({preventScroll:true});};
    tabs.append(b);
  });campaign.append(tabs);
  $('mission-cards').replaceChildren();
  for(const scenario of data.scenarios.filter(s=>Math.floor((s.id-1)/3)===chapter)){
    const attempt=data.attempts.find(a=>a.scenario_id===scenario.id);
    const locked=!unlocked(scenario.id,data.scenarios,data.attempts);
    const card=node('a','','mission-card'+(locked?' locked':'')+(attempt?' completed':''));
    if(!locked)card.href='#mission/'+scenario.id;else card.setAttribute('aria-disabled','true');
    const art=node('div','','mission-art');art.dataset.art=(scenario.id-1)%3;
    art.append(node('span',d.mission+' '+String(scenario.id).padStart(2,'0'),'art-index'),icon(scenario.id-1),node('span',locked?'⌑':attempt?'✓':'↗','art-status'));
    const info=node('div','','mission-info');
    info.append(node('p',local(scenario.category),'eyebrow'),node('h3',local(scenario.title)));
    const action=node('div','','card-action');
    action.append(node('span',locked?d.locked:attempt?t('done'):scenario.minutes+' '+t('minutes')),node('strong',attempt?'+'+attempt.points_earned+' XP':'+100 XP'));
    info.append(action);card.append(art,info);$('mission-cards').append(card);
  }
  renderMission();
  if(!newsroomHost.hidden)newsroom.render(lang);
}
function renderMission() {
  const scenario = data.scenarios.find((s) => s.id === current);
  if (!scenario) return;
  const attempt = activeAttempt();

  const d=designText[lang];
  $('mission-step').textContent=d.mission+' '+String(current).padStart(2,'0')+' / '+String(data.scenarios.length).padStart(2,'0');
  $('mission-brief-title').textContent=d.brief;
  $('mission-brief-text').textContent=d.briefText;
  $('keyboard-hint').textContent=d.keyboard;
  $('mission-path').replaceChildren();
  data.scenarios.forEach(s=>{
    const link=node('a',data.attempts.some(a=>a.scenario_id===s.id)?'✓':String(s.id),'path-step');
    link.setAttribute('aria-label',d.mission+' '+s.id);
    if(unlocked(s.id,data.scenarios,data.attempts))link.href='#mission/'+s.id;else link.setAttribute('aria-disabled','true');
    if(s.id===current)link.setAttribute('aria-current','step');$('mission-path').append(link);
  });
  $('mission-category').textContent=local(scenario.category);
  $("mission-title").textContent = local(scenario.title);
  $("mission-description").textContent = local(scenario.description);
  $("sender").textContent = scenario.sender;
  $("message").textContent = local(scenario.message);
  $("fake-link").textContent = scenario.fake_link;
  $("choices").classList.toggle("result-wrong",Boolean(attempt&&!attempt.is_correct));
  $("choices").replaceChildren();
  data.choices
    .filter((c) => c.scenario_id === current)
    .forEach((choice, index) => {
      const button = node("button", "", "choice");
      button.type = "button";
      button.classList.toggle(
        "selected",
        choice.id === (attempt?.choice_id ?? selected),
      );
      button.setAttribute(
        "aria-pressed",
        String(choice.id === (attempt?.choice_id ?? selected)),
      );
      button.disabled = busy || Boolean(attempt);
      button.append(
        node("span", String(index + 1), "choice-letter"),
        node("span", local(choice.text)),
      );
      button.addEventListener("click", () => answer(choice));
      $("choices").append(button);
    });
  $("feedback").hidden = !attempt;
  if (attempt) {
    $("feedback").classList.toggle("wrong", !attempt.is_correct);
    $("feedback").replaceChildren(
      node(
        "strong",
        `${t(attempt.is_correct ? "correct" : "wrong")} +${attempt.points_earned} ${t("earned")}`,
      ),
      node("p", local(attempt.feedback)),
    );
  }
  $("next").hidden = !attempt;
  $("next").textContent = t(
    nextMission(data.scenarios, data.attempts, current) ? "next" : "finish",
  );
  $("save-status").textContent = busy
    ? t("saving")
    : saveError
      ? t("saveFailed")
      : attempt
        ? t(isLive ? "saved" : "savedLocal")
        : "";
}
async function answer(choice) {
  // Блокираме повторния клик, докато записът приключи.
  if (!account || busy || accounts.isBusy() || progress.isSaving() || activeAttempt()) return;
  busy = true;
  selected = choice.id;
  saveError = false;
  renderMission();
  try {
    const attempt = await submitAnswer(choice);
    data.attempts = data.attempts.filter(
      (a) => a.scenario_id !== attempt.scenario_id,
    );
    data.attempts.push(attempt);
  } catch {
    saveError = true;
  } finally {
    busy = false;
    render();
  }
}
function route(focus = true) {
  if(!account){$("home-view").hidden=true;$("mission-view").hidden=true;newsroomHost.hidden=true;return;}
  if (location.hash === "#main") return;
  if(location.hash.startsWith('#newsroom')){
    if(canEnterNewsroom(data.attempts)){
      $('home-view').hidden=true;$('mission-view').hidden=true;newsroomHost.hidden=false;
      newsroom.openLevel(Number(location.hash.split('/')[1])||2);
      render();
      document.querySelectorAll('nav a').forEach(a=>a.removeAttribute('aria-current'));
      const heading=newsroomHost.dataset.mode==='adventure'?newsroomHost.querySelector('#adventure-levels h2'):newsroomHost.querySelector('h1');heading.tabIndex=-1;
      if(focus){heading.focus();window.scrollTo({top:0,behavior:"instant"});}return;
    }
    location.hash='home';
  }
  newsroomHost.hidden=true;
  // Hash навигацията работи и на статичен GitHub Pages хостинг.
  const isMission = location.hash.startsWith("#mission");
  const id = Number(location.hash.split("/")[1]);
  current = data.scenarios.some((s) => s.id === id)
    ? id
    : (nextMission(data.scenarios, data.attempts, 0) ??
      data.scenarios[0]?.id ??
      1);
  if(!unlocked(current,data.scenarios,data.attempts)) current=nextMission(data.scenarios,data.attempts,0)??1;
  selected = null;
  saveError = false;
  $("home-view").hidden = isMission;
  $("mission-view").hidden = !isMission;
  document.querySelectorAll("nav a").forEach((e) => {
    if (e.hash === (isMission ? "#mission" : "#home"))
      e.setAttribute("aria-current", "page");
    else e.removeAttribute("aria-current");
  });
  render();
  if (focus) {
    $(isMission ? "mission-title" : "home-title").focus({
      preventScroll: true,
    });
    window.scrollTo({top:0,behavior:"instant"});
  }
}
document.querySelectorAll("[data-lang]").forEach((button) =>
  button.addEventListener("click", () => {
    lang = button.dataset.lang;
    render();
  }),
);
$("next").addEventListener("click", () => {
  const id = nextMission(data.scenarios, data.attempts, current);
  location.hash = id ? `mission/${id}` : "home";
});

window.addEventListener('keydown',event=>{
  if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||$('mission-view').hidden||event.target.closest('input,textarea,select,button,a,summary,[contenteditable]'))return;
  const index=Number(event.key)-1;
  if(index>=0&&index<3){const choice=data.choices.filter(c=>c.scenario_id===current)[index];if(choice){event.preventDefault();answer(choice);}}
});
window.addEventListener("hashchange", () => route());
render();
$('home-view').hidden=true;$('mission-view').hidden=true;
try {
  account=await getAccount();accounts.setUser(account);
  const db=await getClient();
  db.auth.onAuthStateChange((event,session)=>{
    if(account&&(event==='SIGNED_OUT'||(event==='SIGNED_IN'&&session?.user.id!==account.id)))location.reload();
  });
  if(!account){$('connection-label').textContent=lang==='bg'?'Влез, за да играеш':'Sign in to play';}
  else {
  data = await loadData();
  chapter=Math.floor(((nextMission(data.scenarios,data.attempts,0)||1)-1)/3);
  await newsroom.setPlayer(await getPlayerId());
  ready = true;
  if (!data.scenarios.length) showError("empty");
  route(false);
  await progress.refresh();
  }
} catch {
  showError("failed");
  $("connection-label").textContent = t("failed");
}
