import {missionIds} from "../js/game.js";
// Real Supabase checks. Creates two disposable synthetic QA accounts.
// Requires the stage3.sql migration; uses only the public key.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {config} from '../js/config.js';
const checks=[];
async function api(path,token,body,method=body?'POST':'GET') {
  const response=await fetch(config.url+path,{method,headers:{apikey:config.publicKey,
    ...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})});
  return {ok:response.ok,status:response.status,data:await response.json()};
}
function check(name,condition) {assert.ok(condition,name);checks.push({name,passed:true});console.log('PASS '+name);}
const password=randomBytes(20).toString('base64url')+'!a1',stamp=Date.now();
const email=`safenet.stage3.${stamp}@example.com`;
const a=await api('/auth/v1/signup',null,{email,password});
assert.ok(a.ok&&a.data.access_token,'QA signup unavailable');
const b=await api('/auth/v1/signup',null,{email:`safenet.stage3.other.${stamp}@example.com`,password});
assert.ok(b.ok&&b.data.access_token,'Second QA signup unavailable');
const token=a.data.access_token,other=b.data.access_token;
const read=(table,t=token)=>api('/rest/v1/'+table,t);
const rpc=(name,body={},t=token)=>api('/rest/v1/rpc/'+name,t,body);
try {
  const schema=await read('campaign_runs?select=id');
  check('Stage 3 migration available',schema.ok);
  check('New account starts empty',(await read('attempts?select=*')).data.length===0&&schema.data.length===0);
  check('Chapter 2 cannot be skipped',!(await rpc('submit_answer',{p_choice_id:41})).ok);
  check('Invalid answer rejected',!(await rpc('submit_answer',{p_choice_id:-1})).ok);
  check('Incomplete campaign cannot restart',!(await rpc('restart_campaign',{p_last_attempt_id:null})).ok);
  const first=await rpc('submit_answer',{p_choice_id:11});
  const duplicate=await rpc('submit_answer',{p_choice_id:12});
  check('Repeated click does not change result',first.ok&&duplicate.data.id===first.data.id);
  for(const id of missionIds.slice(1)) assert.ok((await rpc('submit_answer',{p_choice_id:id*10+1})).ok);
  const attempts=(await read('attempts?select=*&order=attempted_at.asc,id.asc')).data;
  check('30 results persist',attempts.length===30);
  const last=attempts.at(-1).id;
  const archive=await rpc('restart_campaign',{p_last_attempt_id:last});
  check('New attempt archives results',archive.ok);
  const history=await read('campaign_runs?select=*');
  check('Archive contains server score and 30 answers',history.data.length===1&&history.data[0].answers.length===30&&history.data[0].points===attempts.reduce((sum,a)=>sum+a.points_earned,0));
  check('Current campaign starts empty',(await read('attempts?select=*')).data.length===0);
  await rpc('submit_answer',{p_choice_id:12});
  const retry=await rpc('restart_campaign',{p_last_attempt_id:last});
  check('Repeated restart preserves new progress',retry.ok&&retry.data===archive.data&&(await read('attempts?select=*')).data.length===1);
  check('Other user cannot read history',(await read('campaign_runs?select=*',other)).data.length===0);
  check('Other user cannot replay archive token',!(await rpc('restart_campaign',{p_last_attempt_id:last},other)).ok);
  check('Direct archive insert denied',!(await api('/rest/v1/campaign_runs',token,{user_id:a.data.user.id})).ok);
  check('Direct archive update denied',!(await api('/rest/v1/campaign_runs?id=eq.'+archive.data,token,{points:900},'PATCH')).ok);
  const login=await api('/auth/v1/token?grant_type=password',null,{email,password});
  check('History survives new login',login.ok&&(await read('campaign_runs?select=*',login.data.access_token)).data.length===1);
  const output=process.env.SAFENET_PRIVATE_DIR;
  if(output){await mkdir(output,{recursive:true});await writeFile(output+'/STAGE3_QA.local.json',JSON.stringify({email,password},null,2));}
} finally {
  await mkdir('docs/stage3',{recursive:true});
  await writeFile('docs/stage3/live-tests.json',JSON.stringify({date:new Date().toISOString(),checks},null,2));
}
