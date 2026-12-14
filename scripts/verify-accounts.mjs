import {missionIds} from "../js/game.js";
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {writeFile,readFile} from 'node:fs/promises';
import {config} from '../js/config.js';
const base=config.url,key=config.publicKey;
const report=[];
async function api(path,token,body,method=body?'POST':'GET'){
 const r=await fetch(base+path,{method,headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
 return {ok:r.ok,status:r.status,data};
}
function check(name,ok){assert.ok(ok,name);report.push(name);console.log('PASS '+name);}
async function create(email,password){const r=await api('/auth/v1/signup',null,{email,password});assert.ok(r.ok&&r.data.access_token,'Signup requires enabled email autoconfirm: '+JSON.stringify(r.data));return r.data;}
const password=randomBytes(18).toString('base64url')+'!a1';
const stamp=Date.now();
const a=await create(`safenet.qa.${stamp}@example.com`,password);
const b=await create(`safenet.qa.other.${stamp}@example.com`,password);
const token=a.access_token,other=b.access_token;
const read=(path,t=token)=>api('/rest/v1/'+path,t);
const rpc=(name,body={},t=token)=>api('/rest/v1/rpc/'+name,t,body);
check('New account starts empty',(await read('attempts?select=*')).data.length===0);
check('Level 2 locked before 30 missions',!(await rpc('save_newsroom',{p_state:{decisions:{},checks:{},submitted:false},p_revision:0})).ok);
for(const id of missionIds){const r=await rpc('submit_answer',{p_choice_id:id*10+1});assert.ok(r.ok,JSON.stringify(r.data));}
check('30 attempts saved',(await read('attempts?select=*')).data.length===30);
check('Other account cannot see attempts',(await read('attempts?select=*',other)).data.length===0);
const state={decisions:{festival:'reject'},checks:{festival:['source']},submitted:false};
const saved=await rpc('save_newsroom',{p_state:state,p_revision:0});check('Newsroom save succeeds',saved.ok&&saved.data.revision===1);
check('Other account cannot see newsroom',(await read('newsroom_progress?select=*',other)).data.length===0);
check('Stale save rejected',!(await rpc('save_newsroom',{p_state:state,p_revision:0})).ok);
check('Invalid decisions rejected',!(await rpc('save_newsroom',{p_state:{...state,decisions:{festival:'hack'}},p_revision:1})).ok);
check('Direct insert denied',!(await api('/rest/v1/newsroom_progress',other,{user_id:a.user.id,state})).ok);
const relog=await api('/auth/v1/token?grant_type=password',null,{email:a.user.email,password});check('Password login restores same account',relog.ok&&relog.data.user.id===a.user.id);
check('Progress persists across login',(await read('newsroom_progress?select=*',relog.data.access_token)).data[0].state.decisions.festival==='reject');
await rpc('submit_answer',{p_choice_id:12},other);
check('Reset succeeds',(await rpc('reset_my_progress')).ok);
check('Reset clears own missions',(await read('attempts?select=*')).data.length===0);
check('Reset clears own newsroom',Object.keys((await read('newsroom_progress?select=*')).data[0].state.decisions).length===0);
check('Reset leaves other user intact',(await read('attempts?select=*',other)).data.length===1);
await rpc('reset_my_progress',{},other);
let credentials;
try{credentials=JSON.parse(await readFile('TEST_ACCOUNT.local.json','utf8'));}catch{
 credentials={email:'safenet.demo.'+stamp+'@example.com',password:randomBytes(18).toString('base64url')+'!a1'};
 const demo=await create(credentials.email,credentials.password);check('Demo account created empty',(await read('attempts?select=*',demo.access_token)).data.length===0);
 await writeFile('TEST_ACCOUNT.local.json',JSON.stringify(credentials,null,2));
 await writeFile('TEST_ACCOUNT.local.md',`# Тестов акаунт — само за локално ползване\n\nИмейл: ${credentials.email}\n\nПарола: ${credentials.password}\n\nСъздаден в Supabase. Начален прогрес: 0 мисии, 0 точки, празно ниво 2. Имейлът е демонстрационен и няма пощенска кутия. Не качвайте този файл в GitHub.\n`);
}
await writeFile('docs/evidence/account-tests.json',JSON.stringify({date:new Date().toISOString(),passed:report},null,2));
console.log('Credentials saved in TEST_ACCOUNT.local.md (not printed).');
