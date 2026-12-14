import {missionIds} from "../js/game.js";
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {config} from '../js/config.js';
import {packets,recovery,adventureComplete} from '../js/adventure.js';
import {news} from '../js/news-sources.js';
const credentials={email:`levels.qa.${Date.now()}@example.com`,password:randomBytes(20).toString('hex')};let token;const checks=[];
async function call(path,body){const r=await fetch(config.url+path,{method:body?'POST':'GET',headers:{apikey:config.publicKey,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {ok:r.ok,data:await r.json()};}
const signup=await call('/auth/v1/signup',credentials);assert.ok(signup.ok&&signup.data.access_token);token=signup.data.access_token;await writeFile('LEVELS_QA.local.json',JSON.stringify(credentials));
const rpc=(name,body)=>call('/rest/v1/rpc/'+name,body);
function check(name,ok){assert.ok(ok,name);checks.push(name);console.log('PASS '+name);}
check('Level 3 locked before newsroom',!(await rpc('adventure_action',{p_level:3,p_id:'school',p_value:'allow',p_revision:0})).ok);
for(const i of missionIds)assert.ok((await rpc('submit_answer',{p_choice_id:i*10+1})).ok);
const state={decisions:Object.fromEntries(news.map(n=>[n.id,n.verdict])),checks:{},submitted:true};
const saved=await rpc('save_newsroom',{p_state:state,p_revision:0});assert.ok(saved.ok);let revision=saved.data.revision;
const act=(level,id,value,rev=revision)=>rpc('adventure_action',{p_level:level,p_id:id,p_value:value,p_revision:rev});
check('Level 4 locked before firewall',!(await act(4,'isolate','run')).ok);
let r=await act(3,'school','block');check('Wrong firewall move does not advance',r.ok&&!r.data.accepted&&!r.data.adventure.packets.school);revision=r.data.revision;
check('Stale version rejected',!(await act(3,'school','allow',0)).ok);
for(const [id,,,value] of packets){r=await act(3,id,value);assert.ok(r.ok,JSON.stringify(r.data));revision=r.data.revision;}
check('Six firewall connections saved',Object.keys(r.data.adventure.packets).length===6);
r=await act(4,'restore','run');check('Wrong recovery order does not advance',r.ok&&!r.data.accepted&&r.data.adventure.steps.length===0);revision=r.data.revision;
for(const [id] of recovery){r=await act(4,id,'run');assert.ok(r.ok);revision=r.data.revision;}
check('Final unlocked only after all actions',adventureComplete(r.data.adventure));
const read=await call('/rest/v1/newsroom_progress?select=adventure,revision');check('Final persisted in database',adventureComplete(read.data[0].adventure));
const reset=await fetch(config.url+'/rest/v1/rpc/reset_my_progress',{method:'POST',headers:{apikey:config.publicKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});check('Reset succeeds',reset.ok);
const cleared=await call('/rest/v1/newsroom_progress?select=adventure,revision');check('Reset clears both new levels',Object.keys(cleared.data[0].adventure.packets).length===0&&cleared.data[0].adventure.steps.length===0);
// Prepare this dedicated QA identity for a browser check without touching the demo account.
for(const i of missionIds)await rpc('submit_answer',{p_choice_id:i*10+1});
assert.ok((await rpc('save_newsroom',{p_state:state,p_revision:cleared.data[0].revision})).ok);
await writeFile('docs/evidence/levels-tests.json',JSON.stringify({date:new Date().toISOString(),checks},null,2));
