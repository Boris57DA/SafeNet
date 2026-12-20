-- New Supabase project only. This file includes Radio 17, its 30 missions and practice bank.
-- Keep the existing Stage 3 tables. For an upgrade see docs/SUPABASE_SETUP.md.
-- Generated from versioned SQL files; do not run on an existing database.
begin;

-- SOURCE: migrations/001-stage2.sql
-- Run once in a NEW Supabase project, before seed.sql.

create table public.scenarios (
  id integer primary key,
  category jsonb not null,
  title jsonb not null,
  description jsonb not null,
  sender text not null,
  message jsonb not null,
  fake_link text not null default '',
  difficulty_level smallint not null default 1 check (difficulty_level between 1 and 3),
  minutes smallint not null check (minutes > 0),
  icon text not null,
  created_at timestamptz not null default now()
);
create table public.choices (
  id integer primary key,
  scenario_id integer not null references public.scenarios(id) on delete cascade,
  position smallint not null check (position > 0),
  text jsonb not null,
  is_correct boolean not null,
  feedback jsonb not null,
  unique (scenario_id,position),
  unique (id,scenario_id)
);
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  scenario_id integer not null references public.scenarios(id),
  choice_id integer not null,
  is_correct boolean not null,
  points_earned integer not null check (points_earned in (0,100)),
  feedback jsonb not null,
  attempted_at timestamptz not null default now(),
  foreign key (choice_id,scenario_id) references public.choices(id,scenario_id),
  unique (user_id,scenario_id)
);
alter table public.scenarios enable row level security;
alter table public.choices enable row level security;
alter table public.attempts enable row level security;

-- Explicit grants: answers/feedback cannot be read before submission.
revoke all on public.scenarios,public.choices,public.attempts from anon,authenticated;
grant select on public.scenarios to authenticated;
grant select (id,scenario_id,position,text) on public.choices to authenticated;
grant select on public.attempts to authenticated;
create policy "Read training scenarios" on public.scenarios for select to authenticated using (true);
create policy "Read choice labels" on public.choices for select to authenticated using (true);
create policy "Read own attempts" on public.attempts for select to authenticated using ((select auth.uid())=user_id);

-- No direct client INSERT/UPDATE: identity, grading and points are server controlled.
create function public.submit_answer(p_choice_id integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_choice public.choices%rowtype; v_attempt public.attempts%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  select * into v_choice from public.choices where id=p_choice_id;
  if not found then raise exception 'Unknown choice'; end if;
  insert into public.attempts(user_id,scenario_id,choice_id,is_correct,points_earned,feedback)
  values(v_user,v_choice.scenario_id,v_choice.id,v_choice.is_correct,case when v_choice.is_correct then 100 else 0 end,v_choice.feedback)
  on conflict (user_id,scenario_id) do nothing;
  select * into v_attempt from public.attempts where user_id=v_user and scenario_id=v_choice.scenario_id;
  return to_jsonb(v_attempt);
end;
$$;
revoke all on function public.submit_answer(integer) from public,anon;
grant execute on function public.submit_answer(integer) to authenticated;


-- SOURCE: accounts.sql
-- Apply after schema.sql and seed.sql. Safe to re-run; existing progress is preserved.

create table if not exists public.newsroom_progress (
 user_id uuid primary key references auth.users(id) on delete cascade,
 state jsonb not null default '{"decisions":{},"checks":{},"submitted":false}',
 revision integer not null default 1,
 updated_at timestamptz not null default now()
);
alter table public.newsroom_progress enable row level security;
revoke all on public.newsroom_progress from anon,authenticated;
grant select on public.newsroom_progress to authenticated;
drop policy if exists "Own newsroom" on public.newsroom_progress;
create policy "Own newsroom" on public.newsroom_progress for select to authenticated using ((select auth.uid())=user_id);
create or replace function public.save_newsroom(p_state jsonb,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r integer; k text; v jsonb; total integer:=0;
 ids text[]:=array['festival','library','bus','poll','garden','audio'];
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from auth.users where id=u for update;
 if (select count(*) from public.attempts where user_id=u and scenario_id between 1 and 9)<>9 then raise exception 'Complete the campaign first'; end if;
 if p_state is null or jsonb_typeof(p_state)<>'object' or
 jsonb_typeof(p_state->'decisions') is distinct from 'object' or
 jsonb_typeof(p_state->'checks') is distinct from 'object' or
 jsonb_typeof(p_state->'submitted') is distinct from 'boolean' or octet_length(p_state::text)>5000
 then raise exception 'Invalid progress'; end if;
 for k,v in select * from jsonb_each(p_state->'decisions') loop
 if not(k=any(ids)) or v#>>'{}' not in ('publish','hold','reject') or jsonb_typeof(v)<>'string' then raise exception 'Invalid decision'; end if;
 end loop;
 for k,v in select * from jsonb_each(p_state->'checks') loop
 if not(k=any(ids)) or jsonb_typeof(v)<>'array' then raise exception 'Invalid checks'; end if;
 if exists(select 1 from jsonb_array_elements_text(v) x where x not in ('source','date','evidence')) or
 (select count(distinct x) from jsonb_array_elements_text(v) x)<>jsonb_array_length(v) then raise exception 'Invalid check'; end if;
 total:=total+jsonb_array_length(v);
 end loop;
 if total>10 then raise exception 'Check budget exceeded'; end if;
 if (p_state->>'submitted')::boolean and (select count(*) from jsonb_object_keys(p_state->'decisions'))<>6 then raise exception 'Assign all stories'; end if;
 select revision into r from public.newsroom_progress where user_id=u;
 r:=coalesce(r,0);
 if p_revision is distinct from r then raise exception 'Progress changed in another window. Reload.'; end if;
 insert into public.newsroom_progress(user_id,state,revision) values(u,jsonb_build_object('decisions',p_state->'decisions','checks',p_state->'checks','submitted',p_state->'submitted'),r+1)
 on conflict(user_id) do update set state=excluded.state,revision=excluded.revision,updated_at=now();
 return (select jsonb_build_object('state',state,'revision',revision) from public.newsroom_progress where user_id=u);
end; $$;
create or replace function public.reset_my_progress()
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from auth.users where id=u for update;
 delete from public.attempts where user_id=u;
 insert into public.newsroom_progress(user_id) values(u)
 on conflict(user_id) do update set state=excluded.state,revision=public.newsroom_progress.revision+1,updated_at=now();
end; $$;
revoke all on function public.save_newsroom(jsonb,integer),public.reset_my_progress() from public,anon;
grant execute on function public.save_newsroom(jsonb,integer),public.reset_my_progress() to authenticated;

create or replace function public.submit_answer(p_choice_id integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_choice public.choices%rowtype; v_attempt public.attempts%rowtype;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
  perform 1 from auth.users where id=v_user for update;
  select * into v_choice from public.choices where id=p_choice_id;
  if not found then raise exception 'Unknown choice'; end if;
  insert into public.attempts(user_id,scenario_id,choice_id,is_correct,points_earned,feedback)
  values(v_user,v_choice.scenario_id,v_choice.id,v_choice.is_correct,case when v_choice.is_correct then 100 else 0 end,v_choice.feedback)
  on conflict (user_id,scenario_id) do nothing;
  select * into v_attempt from public.attempts where user_id=v_user and scenario_id=v_choice.scenario_id;
  return to_jsonb(v_attempt);
end;
$$;


-- SOURCE: levels-3-4.sql

alter table public.newsroom_progress add column if not exists adventure jsonb not null default '{"packets":{},"steps":[]}';
create or replace function public.adventure_action(p_level integer,p_id text,p_value text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); row public.newsroom_progress%rowtype; a jsonb; expected text; accepted boolean:=false;
 ids text[]:=array['school','prize','update','macro','teacher','remote'];
 answers text[]:=array['allow','block','allow','block','allow','block'];
 steps text[]:=array['isolate','report','revoke','secure','restore','verify']; i integer;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from auth.users where id=u for update;
 select * into row from public.newsroom_progress where user_id=u;
 if not found or row.state->>'submitted' is distinct from 'true' then raise exception 'Complete level 2 first'; end if;
 if p_revision is distinct from row.revision then raise exception 'Progress changed. Reload.'; end if;
 a:=row.adventure;
 if p_level=3 then
 i:=array_position(ids,p_id);
 if i is null or p_value not in ('allow','block') or p_value is null then raise exception 'Invalid move'; end if;
 accepted:=p_value=answers[i];
 if accepted then a:=jsonb_set(a,array['packets',p_id],to_jsonb(p_value)); end if;
 elsif p_level=4 then
 for i in 1..6 loop
 if a->'packets'->>ids[i] is distinct from answers[i] then raise exception 'Complete level 3 first'; end if;
 end loop;
 if not(p_id=any(steps)) or p_id is null or p_value is distinct from 'run' then raise exception 'Invalid command'; end if;
 expected:=steps[jsonb_array_length(a->'steps')+1];
 accepted:=coalesce(p_id=expected,false);
 if accepted then a:=jsonb_set(a,'{steps}',(a->'steps')||to_jsonb(p_id));end if;
 else raise exception 'Unknown level';end if;
 update public.newsroom_progress set adventure=a,revision=revision+1,updated_at=now() where user_id=u;
 return jsonb_build_object('adventure',a,'revision',row.revision+1,'accepted',accepted);
end;$$;
revoke all on function public.adventure_action(integer,text,text,integer) from public,anon;
grant execute on function public.adventure_action(integer,text,text,integer) to authenticated;
create or replace function public.reset_my_progress()
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from auth.users where id=u for update;
 delete from public.attempts where user_id=u;
 insert into public.newsroom_progress(user_id) values(u)
 on conflict(user_id) do update set state=excluded.state,adventure=excluded.adventure,revision=public.newsroom_progress.revision+1,updated_at=now();
end;$$;


-- SOURCE: stage3.sql
-- Existing project: apply ONLY this migration after levels-3-4.sql.

create table if not exists public.campaign_runs (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 last_attempt_id uuid not null,
 completed_at timestamptz not null default now(),
 mission_count integer not null check (mission_count = 9),
 correct_count integer not null check (correct_count between 0 and 9),
 points integer not null check (points = correct_count * 100),
 answers jsonb not null,
 other_levels jsonb not null,
 unique(user_id,last_attempt_id)
);
alter table public.campaign_runs enable row level security;
revoke all on public.campaign_runs from anon,authenticated;
grant select on public.campaign_runs to authenticated;
drop policy if exists "Read own campaigns" on public.campaign_runs;
create policy "Read own campaigns" on public.campaign_runs for select to authenticated
 using ((select auth.uid())=user_id);

create or replace function public.restart_campaign(p_last_attempt_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); last_id uuid; run_id uuid; n integer;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then
   raise exception 'Registered account required';
 end if;
 -- All game writes lock the same user, so restart cannot race with an answer.
 perform 1 from auth.users where id=u for update;
 -- Retrying a successful request is harmless, even after the next game starts.
 select id into run_id from public.campaign_runs where user_id=u and last_attempt_id=p_last_attempt_id;
 if found then return run_id; end if;
 select count(*) into n from public.attempts where user_id=u and scenario_id between 1 and 9;
 if n<>9 then raise exception 'Complete all nine missions first'; end if;
 select id into last_id from public.attempts where user_id=u order by attempted_at desc,id desc limit 1;
 if p_last_attempt_id is null or p_last_attempt_id is distinct from last_id then
   raise exception 'Progress changed. Reload.';
 end if;
 insert into public.campaign_runs(user_id,last_attempt_id,mission_count,correct_count,points,answers,other_levels)
 select u,last_id,9,count(*) filter(where a.is_correct),sum(a.points_earned),
   jsonb_agg(to_jsonb(a) order by a.scenario_id),
   coalesce((select jsonb_build_object('state',state,'adventure',adventure) from public.newsroom_progress where user_id=u),'{}'::jsonb)
 from public.attempts a where a.user_id=u and a.scenario_id between 1 and 9
 returning id into run_id;
 delete from public.attempts where user_id=u;
 insert into public.newsroom_progress(user_id) values(u)
 on conflict(user_id) do update set state=excluded.state,adventure=excluded.adventure,
   revision=public.newsroom_progress.revision+1,updated_at=now();
 return run_id;
end; $$;
revoke all on function public.restart_campaign(uuid) from public,anon;
grant execute on function public.restart_campaign(uuid) to authenticated;

-- Keep chapter locks on the server too, including direct API requests.
create or replace function public.submit_answer(p_choice_id integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c public.choices%rowtype; a public.attempts%rowtype;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then
   raise exception 'Registered account required';
 end if;
 perform 1 from auth.users where id=u for update;
 select * into c from public.choices where id=p_choice_id;
 if not found then raise exception 'Unknown choice'; end if;
 select * into a from public.attempts where user_id=u and scenario_id=c.scenario_id;
 if found then return to_jsonb(a); end if;
 if exists(select 1 from public.scenarios s
   where (s.id-1)/3 < (c.scenario_id-1)/3 and not exists
   (select 1 from public.attempts t where t.user_id=u and t.scenario_id=s.id)) then
   raise exception 'Complete the previous chapter first';
 end if;
 insert into public.attempts(user_id,scenario_id,choice_id,is_correct,points_earned,feedback)
 values(u,c.scenario_id,c.id,c.is_correct,case when c.is_correct then 100 else 0 end,c.feedback)
 returning * into a;
 return to_jsonb(a);
end; $$;


-- SOURCE: migrations/002-chapters.sql
-- Upgrade Stage 3. Keep the nine original IDs, answers and archived runs.

alter table public.campaign_runs
  drop constraint if exists campaign_runs_mission_count_check,
  drop constraint if exists campaign_runs_correct_count_check,
  add constraint campaign_runs_mission_count_check check (mission_count in (9,30)),
  add constraint campaign_runs_correct_count_check check (correct_count between 0 and mission_count);

create or replace function public.restart_campaign(p_last_attempt_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); last_id uuid; run_id uuid; n integer;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then
   raise exception 'Registered account required';
 end if;
 -- All game writes lock the same user, so restart cannot race with an answer.
 perform 1 from auth.users where id=u for update;
 -- Retrying a successful request is harmless, even after the next game starts.
 select id into run_id from public.campaign_runs where user_id=u and last_attempt_id=p_last_attempt_id;
 if found then return run_id; end if;
 select count(*) into n from public.attempts where user_id=u and scenario_id between 1 and 30;
 if n<>30 then raise exception 'Complete all 30 missions first'; end if;
 select id into last_id from public.attempts where user_id=u order by attempted_at desc,id desc limit 1;
 if p_last_attempt_id is null or p_last_attempt_id is distinct from last_id then
   raise exception 'Progress changed. Reload.';
 end if;
 insert into public.campaign_runs(user_id,last_attempt_id,mission_count,correct_count,points,answers,other_levels)
 select u,last_id,30,count(*) filter(where a.is_correct),sum(a.points_earned),
   jsonb_agg(to_jsonb(a) order by a.scenario_id),
   coalesce((select jsonb_build_object('state',state,'adventure',adventure) from public.newsroom_progress where user_id=u),'{}'::jsonb)
 from public.attempts a where a.user_id=u and a.scenario_id between 1 and 30
 returning id into run_id;
 delete from public.attempts where user_id=u;
 insert into public.newsroom_progress(user_id) values(u)
 on conflict(user_id) do update set state=excluded.state,adventure=excluded.adventure,
   revision=public.newsroom_progress.revision+1,updated_at=now();
 return run_id;
end; $$;
revoke all on function public.restart_campaign(uuid) from public,anon;
grant execute on function public.restart_campaign(uuid) to authenticated;

-- Keep chapter locks on the server too, including direct API requests.
create or replace function public.submit_answer(p_choice_id integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c public.choices%rowtype; a public.attempts%rowtype;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then
   raise exception 'Registered account required';
 end if;
 perform 1 from auth.users where id=u for update;
 select * into c from public.choices where id=p_choice_id;
 if not found then raise exception 'Unknown choice'; end if;
 select * into a from public.attempts where user_id=u and scenario_id=c.scenario_id;
 if found then return to_jsonb(a); end if;
 if exists(select 1 from public.scenarios s
   where s.difficulty_level < (select difficulty_level from public.scenarios where id=c.scenario_id) and not exists
   (select 1 from public.attempts t where t.user_id=u and t.scenario_id=s.id)) then
   raise exception 'Complete the previous chapter first';
 end if;
 insert into public.attempts(user_id,scenario_id,choice_id,is_correct,points_earned,feedback)
 values(u,c.scenario_id,c.id,c.is_correct,case when c.is_correct then 100 else 0 end,c.feedback)
 returning * into a;
 return to_jsonb(a);
end; $$;
create or replace function public.save_newsroom(p_state jsonb,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r integer; k text; v jsonb; total integer:=0;
 ids text[]:=array['festival','library','bus','poll','garden','audio'];
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from auth.users where id=u for update;
 if (select count(*) from public.attempts where user_id=u and scenario_id between 1 and 30)<>30 then raise exception 'Complete the campaign first'; end if;
 if p_state is null or jsonb_typeof(p_state)<>'object' or
 jsonb_typeof(p_state->'decisions') is distinct from 'object' or
 jsonb_typeof(p_state->'checks') is distinct from 'object' or
 jsonb_typeof(p_state->'submitted') is distinct from 'boolean' or octet_length(p_state::text)>5000
 then raise exception 'Invalid progress'; end if;
 for k,v in select * from jsonb_each(p_state->'decisions') loop
 if not(k=any(ids)) or v#>>'{}' not in ('publish','hold','reject') or jsonb_typeof(v)<>'string' then raise exception 'Invalid decision'; end if;
 end loop;
 for k,v in select * from jsonb_each(p_state->'checks') loop
 if not(k=any(ids)) or jsonb_typeof(v)<>'array' then raise exception 'Invalid checks'; end if;
 if exists(select 1 from jsonb_array_elements_text(v) x where x not in ('source','date','evidence')) or
 (select count(distinct x) from jsonb_array_elements_text(v) x)<>jsonb_array_length(v) then raise exception 'Invalid check'; end if;
 total:=total+jsonb_array_length(v);
 end loop;
 if total>10 then raise exception 'Check budget exceeded'; end if;
 if (p_state->>'submitted')::boolean and (select count(*) from jsonb_object_keys(p_state->'decisions'))<>6 then raise exception 'Assign all stories'; end if;
 select revision into r from public.newsroom_progress where user_id=u;
 r:=coalesce(r,0);
 if p_revision is distinct from r then raise exception 'Progress changed in another window. Reload.'; end if;
 insert into public.newsroom_progress(user_id,state,revision) values(u,jsonb_build_object('decisions',p_state->'decisions','checks',p_state->'checks','submitted',p_state->'submitted'),r+1)
 on conflict(user_id) do update set state=excluded.state,revision=excluded.revision,updated_at=now();
 return (select jsonb_build_object('state',state,'revision',revision) from public.newsroom_progress where user_id=u);
end; $$;
create or replace function public.adventure_action(p_level integer,p_id text,p_value text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); row public.newsroom_progress%rowtype; a jsonb; expected text; accepted boolean:=false;
 ids text[]:=array['school','prize','update','macro','teacher','remote'];
 answers text[]:=array['allow','block','allow','block','allow','block'];
 steps text[]:=array['isolate','report','revoke','secure','restore','verify']; i integer;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from auth.users where id=u for update;
 if (select count(*) from public.attempts where user_id=u and scenario_id between 1 and 30)<>30 then raise exception 'Complete the campaign first'; end if;
 select * into row from public.newsroom_progress where user_id=u;
 if not found or row.state->>'submitted' is distinct from 'true' then raise exception 'Complete level 2 first'; end if;
 if p_revision is distinct from row.revision then raise exception 'Progress changed. Reload.'; end if;
 a:=row.adventure;
 if p_level=3 then
 i:=array_position(ids,p_id);
 if i is null or p_value not in ('allow','block') or p_value is null then raise exception 'Invalid move'; end if;
 accepted:=p_value=answers[i];
 if accepted then a:=jsonb_set(a,array['packets',p_id],to_jsonb(p_value)); end if;
 elsif p_level=4 then
 for i in 1..6 loop
 if a->'packets'->>ids[i] is distinct from answers[i] then raise exception 'Complete level 3 first'; end if;
 end loop;
 if not(p_id=any(steps)) or p_id is null or p_value is distinct from 'run' then raise exception 'Invalid command'; end if;
 expected:=steps[jsonb_array_length(a->'steps')+1];
 accepted:=coalesce(p_id=expected,false);
 if accepted then a:=jsonb_set(a,'{steps}',(a->'steps')||to_jsonb(p_id));end if;
 else raise exception 'Unknown level';end if;
 update public.newsroom_progress set adventure=a,revision=revision+1,updated_at=now() where user_id=u;
 return jsonb_build_object('adventure',a,'revision',row.revision+1,'accepted',accepted);
end;$$;


commit;

-- RADIO 17 SCHEMA

-- SOURCE: migrations/003-radio.sql
-- Radio 17 is isolated from the published game. No changes to previous answers or grants.
begin;
create schema if not exists radio;
revoke all on schema radio from public, anon, authenticated;
create table radio.catalog(
 seq int primary key check(seq between 1 and 30),
 scenario jsonb not null, options jsonb not null check(jsonb_array_length(options)=3)
);
create table radio.players(
 user_id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '' check(char_length(full_name)<=64),
 phone text not null default '' check(char_length(phone)<=22),
 staff boolean not null default false,
 run_id uuid not null default gen_random_uuid(),
 answers jsonb not null default '[]',
 solved int not null default 0 check(solved between 0 and 30),
 watched int not null default 0 check(watched between 0 and 33),
 started_at timestamptz,
 state jsonb not null default '{"decisions":{},"checks":{},"submitted":false}',
 adventure jsonb not null default '{"packets":{},"steps":[]}',
 revision integer not null default 0,updated_at timestamptz default now(),
 check(jsonb_array_length(answers) between solved and solved+1),
 check(watched<=least(33,solved+solved/10+1))
);
create table radio.archives(
 id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,
 completed_at timestamptz default now(), answers jsonb, state jsonb, adventure jsonb
);
create index on radio.archives(user_id,completed_at);
-- One initial owner. Reclaiming a deleted account requires the same email AND the offline key.
create table radio.owner(
 singleton boolean primary key default true check(singleton),
 user_id uuid unique references auth.users(id) on delete set null,
 bound_email text, key_digest text not null
);
revoke all on all tables in schema radio from public,anon,authenticated;
alter table radio.catalog enable row level security;
alter table radio.players enable row level security;
alter table radio.archives enable row level security;
alter table radio.owner enable row level security;

create function radio.actor() returns uuid language plpgsql set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists(select 1 from auth.users where id=u and not is_anonymous and deleted_at is null and email_confirmed_at is not null)
 then raise exception 'Login required'; end if;
 return u;
end;$$;
create function radio.role_of(u uuid) returns text language sql set search_path='' as $$
 select case when exists(select from radio.owner where user_id=u) then 'owner'
 when exists(select from radio.players where user_id=u and staff) then 'admin' else 'player' end
$$;

create function public.fm_profile() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor();
begin
 insert into radio.players(user_id,full_name) select u,left(btrim(coalesce(raw_user_meta_data->>'full_name','')),64)
 from auth.users where id=u on conflict do nothing;
 return (select jsonb_build_object('name',p.full_name,'phone',p.phone,'role',radio.role_of(u),
 'email',a.email,'created',a.created_at,'solved',p.solved,'watched',p.watched,'run',p.run_id,'attempts',p.answers,
 'state',p.state,'revision',p.revision,'adventure',p.adventure)
 from radio.players p join auth.users a on p.user_id=a.id where p.user_id=u);
end;$$;
create function public.fm_catalog() returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform radio.actor();
 return (select jsonb_agg(jsonb_build_object('scenario',scenario,'options',
 (select jsonb_agg(opt-'is_correct'-'feedback') from jsonb_array_elements(options) opt)) order by seq) from radio.catalog);
end;$$;
create function public.fm_edit(p_name text,p_phone text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor();
begin
 if length(trim(p_name)) not between 1 and 64 or (p_phone<>'' and (p_phone!~'^\+?[0-9 ()-]{6,21}$' or length(regexp_replace(p_phone,'[^0-9]','','g')) not between 6 and 15)) then raise exception 'Invalid profile'; end if;
 update radio.players set full_name=trim(p_name),phone=p_phone where user_id=u;
 if not found then raise exception 'Reload'; end if;
end;$$;
create function public.fm_screen(p_run uuid,p_clip int,p_finish boolean) returns int language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); r radio.players; seconds int;
begin
 select * into strict r from radio.players where user_id=u and run_id=p_run for update;
 if p_clip is distinct from r.watched or r.watched>=least(33,r.solved+r.solved/10+1) then raise exception 'Film locked'; end if;
 if not p_finish then
  update radio.players set started_at=coalesce(started_at,clock_timestamp()) where user_id=u;
  return r.watched;
 end if;
 seconds:=case when p_clip%11 in(0,10) then 24 else 20 end;
 if r.started_at is null or clock_timestamp()-r.started_at < make_interval(secs=>seconds-0.25)
 then raise exception 'Film in progress'; end if;
 update radio.players set watched=watched+1,started_at=null,updated_at=now() where user_id=u;
 return r.watched+1;
end;$$;
create function public.fm_answer(p_run uuid,p_choice_id int) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); r radio.players; c jsonb; a jsonb; ok boolean; misses int;
begin
 select * into strict r from radio.players where user_id=u and run_id=p_run for update;
 if r.solved>=30 or r.watched<>r.solved+r.solved/10+1 then raise exception 'Watch the scene first';end if;
 select opt into c from radio.catalog m cross join lateral jsonb_array_elements(m.options) opt
 where seq=r.solved+1 and (opt->>'id')::int=p_choice_id;
 if not found then raise exception 'Mission locked';end if;
 ok:=(c->>'is_correct')::boolean;
 misses:=coalesce((r.answers->r.solved->>'misses')::int,0)+case when ok then 0 else 1 end;
 a:=jsonb_build_object('id',gen_random_uuid(),'scenario_id',c->'scenario_id','choice_id',p_choice_id,'is_correct',ok,
 'misses',misses,'points_earned',case when misses=0 then 100 else 0 end,'feedback',c->'feedback','attempted_at',clock_timestamp());
 update radio.players set answers=jsonb_set(answers,array[solved::text],a),solved=solved+ok::int,updated_at=now() where user_id=u;
 return a;
end;$$;

create function radio.clear_game(u uuid) returns void language plpgsql set search_path='' as $$
begin
 update radio.players set answers=default,solved=0,watched=0,started_at=null,run_id=default,state=default,adventure=default,
 revision=revision+1,updated_at=now() where user_id=u;
end;$$;
create function public.fm_restart(p_last_attempt_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor();r radio.players;
begin
 select * into strict r from radio.players where user_id=u for update;
 if r.watched<>33 or p_last_attempt_id is distinct from (r.answers->29->>'id')::uuid then raise exception 'Finish first';end if;
 insert into radio.archives(user_id,answers,state,adventure) values (u,r.answers,r.state,r.adventure);
 perform radio.clear_game(u);
end;$$;
create function public.fm_history() returns jsonb language sql security definer set search_path='' as $$
 select coalesce(jsonb_agg(row_to_json(h)),'[]') from (
 select id,completed_at,correct_count,correct_count*100 points,30 mission_count from radio.archives a
 cross join lateral (select count(*) correct_count from jsonb_array_elements(a.answers) x where x->>'misses'='0') c
 where user_id=radio.actor()
 union all select id,completed_at,correct_count,points,mission_count from public.campaign_runs where user_id=radio.actor()
 order by completed_at desc limit 20) h
$$;

create function public.fm_claim(p_key text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); mail text;
begin
 select lower(email) into strict mail from auth.users where id=u for update;
 update radio.owner set user_id=u,bound_email=mail where user_id is null and (bound_email is null or bound_email=mail)
 and key_digest=encode(sha256(convert_to(p_key,'UTF8')),'hex');
 if not found then raise exception 'Invalid activation'; end if;
end;$$;
create function public.fm_players() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor();
begin
 if radio.role_of(u)='player' then raise exception 'Not authorised';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',coalesce(p.full_name,''),
 'email',a.email,'phone',coalesce(p.phone,''),'created',a.created_at,'role',radio.role_of(a.id),
 'solved',coalesce(p.solved,0),'watched',coalesce(p.watched,0),
 'news',coalesce(p.state->>'submitted','false')='true',
 'packets',(select count(*) from jsonb_object_keys(p.adventure->'packets')),
 'steps',coalesce(jsonb_array_length(p.adventure->'steps'),0)) order by a.created_at desc),'[]')
 from auth.users a left join radio.players p on a.id=p.user_id where a.deleted_at is null and not a.is_anonymous);
end;$$;
create function public.fm_manage(p_target uuid,p_action text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); actor_role text;target_role text;
begin
 -- Serialize role checks with role changes and account removals.
 perform 1 from radio.owner for update;
 perform 1 from auth.users where id=p_target and not is_anonymous and deleted_at is null for update;
 if not found then raise exception 'Missing account';end if;
 actor_role:=radio.role_of(u);target_role:=radio.role_of(p_target);
 if p_target<>u and actor_role<>'owner' and not(actor_role='admin' and target_role='player' and p_action in('reset','delete'))
 then raise exception 'Not authorised';end if;
 if p_action='reset' then perform radio.clear_game(p_target);
 elsif p_action='delete' then
   if target_role='owner' then
    if u<>p_target then raise exception 'Protected owner';end if;
    update radio.owner set bound_email=(select lower(email) from auth.users where id=u) where user_id=u;
   end if;
   delete from auth.users where id=p_target;
 elsif p_action in ('promote','revoke') and actor_role='owner' and u<>p_target and target_role<>'owner' then
   insert into radio.players(user_id,staff) values(p_target,p_action='promote')
   on conflict(user_id) do update set staff=excluded.staff;
 else raise exception 'Not authorised';end if;
end;$$;
create or replace function public.fm_news(p_state jsonb,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); r integer; k text; v jsonb; total integer:=0;
 ids text[]:=array['festival','library','bus','poll','garden','audio'];
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from radio.players where user_id=u and watched=33 for update;
 if not found then raise exception 'Complete the campaign first'; end if;
 if p_state is null or jsonb_typeof(p_state)<>'object' or
 jsonb_typeof(p_state->'decisions') is distinct from 'object' or
 jsonb_typeof(p_state->'checks') is distinct from 'object' or
 jsonb_typeof(p_state->'submitted') is distinct from 'boolean' or octet_length(p_state::text)>5000
 then raise exception 'Invalid progress'; end if;
 for k,v in select * from jsonb_each(p_state->'decisions') loop
 if not(k=any(ids)) or v#>>'{}' not in ('publish','hold','reject') or jsonb_typeof(v)<>'string' then raise exception 'Invalid decision'; end if;
 end loop;
 for k,v in select * from jsonb_each(p_state->'checks') loop
 if not(k=any(ids)) or jsonb_typeof(v)<>'array' then raise exception 'Invalid checks'; end if;
 if exists(select 1 from jsonb_array_elements_text(v) x where x not in ('source','date','evidence')) or
 (select count(distinct x) from jsonb_array_elements_text(v) x)<>jsonb_array_length(v) then raise exception 'Invalid check'; end if;
 total:=total+jsonb_array_length(v);
 end loop;
 if total>10 then raise exception 'Check budget exceeded'; end if;
 if (p_state->>'submitted')::boolean and (select count(*) from jsonb_object_keys(p_state->'decisions'))<>6 then raise exception 'Assign all stories'; end if;
 select revision into r from radio.players where user_id=u;
 r:=coalesce(r,0);
 if p_revision is distinct from r then raise exception 'Progress changed in another window. Reload.'; end if;
 insert into radio.players(user_id,state,revision) values(u,jsonb_build_object('decisions',p_state->'decisions','checks',p_state->'checks','submitted',p_state->'submitted'),r+1)
 on conflict(user_id) do update set state=excluded.state,revision=excluded.revision,updated_at=now();
 return (select jsonb_build_object('state',state,'revision',revision) from radio.players where user_id=u);
end; $$;
create or replace function public.fm_move(p_level integer,p_id text,p_value text,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); row radio.players%rowtype; a jsonb; expected text; accepted boolean:=false;
 ids text[]:=array['school','prize','update','macro','teacher','remote'];
 answers text[]:=array['allow','block','allow','block','allow','block'];
 steps text[]:=array['isolate','report','revoke','secure','restore','verify']; i integer;
begin
 if u is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,true) then raise exception 'Registered account required'; end if;
 perform 1 from radio.players where user_id=u and watched=33 for update;
 if not found then raise exception 'Complete the campaign first'; end if;
 select * into row from radio.players where user_id=u;
 if not found or row.state->>'submitted' is distinct from 'true' then raise exception 'Complete level 2 first'; end if;
 if p_revision is distinct from row.revision then raise exception 'Progress changed. Reload.'; end if;
 a:=row.adventure;
 if p_level=3 then
 i:=array_position(ids,p_id);
 if i is null or p_value not in ('allow','block') or p_value is null then raise exception 'Invalid move'; end if;
 accepted:=p_value=answers[i];
 if accepted then a:=jsonb_set(a,array['packets',p_id],to_jsonb(p_value)); end if;
 elsif p_level=4 then
 for i in 1..6 loop
 if a->'packets'->>ids[i] is distinct from answers[i] then raise exception 'Complete level 3 first'; end if;
 end loop;
 if not(p_id=any(steps)) or p_id is null or p_value is distinct from 'run' then raise exception 'Invalid command'; end if;
 expected:=steps[jsonb_array_length(a->'steps')+1];
 accepted:=coalesce(p_id=expected,false);
 if accepted then a:=jsonb_set(a,'{steps}',(a->'steps')||to_jsonb(p_id));end if;
 else raise exception 'Unknown level';end if;
 update radio.players set adventure=a,revision=revision+1,updated_at=now() where user_id=u;
 return jsonb_build_object('adventure',a,'revision',row.revision+1,'accepted',accepted);
end;$$;

revoke all on all functions in schema radio from public,anon,authenticated;
revoke all on function public.fm_profile(),public.fm_catalog(),public.fm_edit(text,text),public.fm_screen(uuid,int,boolean),public.fm_answer(uuid,int),public.fm_restart(uuid),public.fm_history(),public.fm_claim(text),public.fm_players(),public.fm_manage(uuid,text),public.fm_news(jsonb,int),public.fm_move(integer,text,text,integer) from public,anon;
grant execute on function public.fm_profile(),public.fm_catalog(),public.fm_edit(text,text),public.fm_screen(uuid,int,boolean),public.fm_answer(uuid,int),public.fm_restart(uuid),public.fm_history(),public.fm_claim(text),public.fm_players(),public.fm_manage(uuid,text),public.fm_news(jsonb,int),public.fm_move(integer,text,text,integer) to authenticated;
commit;

-- SOURCE: radio-seed.sql
insert into radio.catalog(seq,scenario,options) values
(1,'{"id":1,"category":{"bg":"ФИШИНГ","en":"PHISHING"},"title":{"bg":"Награда с уловка","en":"A prize with a catch"},"description":{"bg":"Съобщение обещава безплатни предмети за любимата ти игра. Ще разпознаеш ли измамата?","en":"A message promises free items for your favourite game. Can you spot the scam?"},"sender":"17 · Rewards","message":{"bg":"Поздравления! Радио 17 те избра за 5000 монети за играта. Остават 10 минути. Влез през линка и потвърди паролата си, за да обявим името ти в ефир.","en":"Congratulations! Radio 17 picked you for 5,000 game coins. Ten minutes left. Sign in through this link and confirm your password to go on air."},"fake_link":"https://game-rewards.invalid/17","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":11,"scenario_id":1,"position":1,"text":{"bg":"Отварям линка и въвеждам паролата си.","en":"Open the link and enter my password."},"is_correct":false,"feedback":{"bg":"Фалшивите награди могат да откраднат паролата ти. Спешният срок и непознатият адрес са предупредителни сигнали. Провери офертата през официалното приложение.","en":"Fake prizes can steal your password. Urgency and an unfamiliar address are warning signs. Check the offer in the official app."}},{"id":12,"scenario_id":1,"position":2,"text":{"bg":"Проверявам през официалното приложение и докладвам съобщението.","en":"Check the official app and report the message."},"is_correct":true,"feedback":{"bg":"Точно така! Отвори официалното приложение самостоятелно, без подозрителния линк. Не споделяй парола и докладвай измамата.","en":"Exactly! Open the official app yourself without using the suspicious link. Do not share your password and report the scam."}},{"id":13,"scenario_id":1,"position":3,"text":{"bg":"Препращам линка на приятел да го изпробва.","en":"Forward the link to a friend to try it."},"is_correct":false,"feedback":{"bg":"Така излагаш и приятеля си на риск. Не разпространявай подозрителни линкове. Провери източника и предупреди приятелите си.","en":"This puts your friend at risk too. Do not spread suspicious links. Check the source and warn your friends."}}]'),
(2,'{"id":2,"category":{"bg":"ЗАЩИТА НА АКАУНТА","en":"ACCOUNT SECURITY"},"title":{"bg":"Кодът е само за теб","en":"That code is yours"},"description":{"bg":"Някой се представя за поддръжка и иска твоя код за вход. Как ще защитиш акаунта си?","en":"Someone claims to be support and asks for your login code. How will you protect your account?"},"sender":"Support · #4821","message":{"bg":"Получихме сигнала ти за наградата. Изпрати шестте цифри от SMS-а тук в чата. Ако не ги получим сега, ще спрем предаването.","en":"We got your report about the prize. Send us the six digits from your text message here in chat. Otherwise we''ll stop your broadcast."},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"⌘"}','[{"id":21,"scenario_id":2,"position":1,"text":{"bg":"Изпращам кода, защото е от поддръжката.","en":"Send the code because they work for support."},"is_correct":false,"feedback":{"bg":"Всеки може да се представи за поддръжка. Кодът може да позволи на измамника да влезе в акаунта ти. Не го споделяй.","en":"Anyone can pretend to be support. The code may let the scammer access your account. Never share it."}},{"id":22,"scenario_id":2,"position":2,"text":{"bg":"Питам дали ще ми даде награда срещу кода.","en":"Ask for a reward in exchange for the code."},"is_correct":false,"feedback":{"bg":"Кодовете за вход не се разменят за награди. Прекрати разговора и потърси официалната поддръжка през приложението.","en":"Login codes should never be traded for rewards. End the conversation and contact official support through the app."}},{"id":23,"scenario_id":2,"position":3,"text":{"bg":"Не споделям кода и проверявам през официалната поддръжка.","en":"Keep the code private and check with official support."},"is_correct":true,"feedback":{"bg":"Правилно! Кодът за вход е личен. Отвори настройките за сигурност и провери активните сесии, ако не си поискал този код.","en":"Correct! Your login code is private. Open your security settings and check active sessions if you did not request the code."}}]'),
(3,'{"id":3,"category":{"bg":"ОБЩУВАНЕ ОНЛАЙН","en":"ONLINE COMMUNICATION"},"title":{"bg":"Не си сам в чата","en":"You are not alone"},"description":{"bg":"В групов чат се появяват обиди към твой съученик. Избери действие, което наистина помага.","en":"A classmate is being insulted in a group chat. Choose an action that actually helps."},"sender":"17 · Chat","message":{"bg":"Вижте как изглежда Ники със слушалките! Хайде, пращайте снимката във всяка група. Да видим утре дали пак ще се появи.","en":"Look at Niki in those headphones! Send the picture to every group. Let''s see if he even shows up tomorrow."},"fake_link":"","difficulty_level":1,"minutes":3,"icon":"☏"}','[{"id":31,"scenario_id":3,"position":1,"text":{"bg":"Не препращам снимката, подкрепям съученика и търся доверен възрастен.","en":"Do not forward the photo, support my classmate and tell a trusted adult."},"is_correct":true,"feedback":{"bg":"Добър избор. Не разпространявай обидното съдържание. Запази доказателство, ако е безопасно, докладвай и потърси помощ от учител или родител.","en":"Good choice. Do not spread hurtful content. Keep evidence if it is safe, report it and ask a teacher or parent for help."}},{"id":32,"scenario_id":3,"position":2,"text":{"bg":"Препращам снимката, защото всички го правят.","en":"Forward the photo because everyone else does."},"is_correct":false,"feedback":{"bg":"Препращането увеличава вредата. Подкрепи съученика, докладвай съдържанието и потърси доверен възрастен.","en":"Forwarding increases the harm. Support your classmate, report the content and tell a trusted adult."}},{"id":33,"scenario_id":3,"position":3,"text":{"bg":"Започвам да обиждам нападателите.","en":"Start insulting the attackers."},"is_correct":false,"feedback":{"bg":"Отговорът с обиди може да задълбочи конфликта. Подкрепи пострадалия спокойно и потърси помощ, вместо да ескалираш.","en":"Insults can make the conflict worse. Calmly support the person being targeted and ask for help instead of escalating."}}]'),
(4,'{"id":10,"category":{"bg":"Първи сигнал","en":"First signal"},"title":{"bg":"Снимката от тренировката","en":"The team photo"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Mira","message":{"bg":"Това е целият кадър. Зад Ники се чете списъкът с телефоните на отбора. Искам да покажа тренировката, но никого не съм питала. Какво да променя?","en":"Here’s the full shot. You can read the team''s phone numbers behind Niki. I''d like to share our practice, but I haven''t asked anyone. What should I change?"},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":101,"scenario_id":10,"position":1,"text":{"bg":"Скривам номерата и питам сниманите.","en":"Hide the numbers and ask the people in the photo."},"is_correct":true,"feedback":{"bg":"Дори временна публикация може да се запази. Провери и фона на снимката.","en":"Temporary posts can be saved. Check the background too."}},{"id":102,"scenario_id":10,"position":2,"text":{"bg":"Качвам я за 24 часа.","en":"Post it for 24 hours."},"is_correct":false,"feedback":{"bg":"Дори временна публикация може да се запази. Провери и фона на снимката.","en":"Temporary posts can be saved. Check the background too."}},{"id":103,"scenario_id":10,"position":3,"text":{"bg":"Слагам филтър върху лицата.","en":"Filter the faces."},"is_correct":false,"feedback":{"bg":"Дори временна публикация може да се запази. Провери и фона на снимката.","en":"Temporary posts can be saved. Check the background too."}}]'),
(5,'{"id":11,"category":{"bg":"Първи сигнал","en":"First signal"},"title":{"bg":"Пряко от дома","en":"Live from home"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · Live","message":{"bg":"Страхотна игра! Обърни камерата към прозореца, да видим улицата ти. Ще позная от кой блок предаваш само за пет секунди!","en":"Great game! Turn the camera to the window so we can see your street. I bet I can guess your building in five seconds!"},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":111,"scenario_id":11,"position":1,"text":{"bg":"Показвам я за секунда.","en":"Show it for a second."},"is_correct":false,"feedback":{"bg":"Табели и ориентири могат да разкрият къде живееш.","en":"Signs and landmarks can give away where you live."}},{"id":112,"scenario_id":11,"position":2,"text":{"bg":"Казвам само квартала и показвам гледката.","en":"Only name the neighbourhood and show the view."},"is_correct":false,"feedback":{"bg":"Табели и ориентири могат да разкрият къде живееш.","en":"Signs and landmarks can give away where you live."}},{"id":113,"scenario_id":11,"position":3,"text":{"bg":"Оставям камерата към игровия екран.","en":"Keep the camera on the game screen."},"is_correct":true,"feedback":{"bg":"Табели и ориентири могат да разкрият къде живееш.","en":"Signs and landmarks can give away where you live."}}]'),
(6,'{"id":12,"category":{"bg":"Първи сигнал","en":"First signal"},"title":{"bg":"Безплатни стикери","en":"Free stickers"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Owl Club","message":{"bg":"Нов пакет със стикери за отбора. За да използваш совата на Радио 17, разреши постоянен достъп до микрофона и контактите.","en":"New sticker pack for the team! Let the Radio 17 owl access your microphone and contacts at all times to use it."},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":121,"scenario_id":12,"position":1,"text":{"bg":"Разрешавам до утре.","en":"Allow until tomorrow."},"is_correct":false,"feedback":{"bg":"Стикерите нямат нужда от адресната ти книга или микрофона.","en":"Stickers need neither your address book nor your microphone."}},{"id":122,"scenario_id":12,"position":2,"text":{"bg":"Отказвам ненужния достъп и търся друг пакет.","en":"Deny unnecessary access and find another pack."},"is_correct":true,"feedback":{"bg":"Стикерите нямат нужда от адресната ти книга или микрофона.","en":"Stickers need neither your address book nor your microphone."}},{"id":123,"scenario_id":12,"position":3,"text":{"bg":"Давам само контактите.","en":"Allow contacts only."},"is_correct":false,"feedback":{"bg":"Стикерите нямат нужда от адресната ти книга или микрофона.","en":"Stickers need neither your address book nor your microphone."}}]'),
(7,'{"id":13,"category":{"bg":"Първи сигнал","en":"First signal"},"title":{"bg":"Място в отбора","en":"A place on the team"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Coach · 17","message":{"bg":"Само едно място остана в стария ни отбор. Снимай ученическата си карта от двете страни и я прати тук. Ще те запиша преди финала.","en":"Just one place left on our old team. Send me photos of both sides of your student card here. I''ll put you on the list before the final."},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":131,"scenario_id":13,"position":1,"text":{"bg":"Проверявам при ръководителя на клуба, без да пращам карта.","en":"Check with the club leader without sending the ID."},"is_correct":true,"feedback":{"bg":"Потвърди кой организира подбора и какви данни наистина са нужни.","en":"Confirm who runs recruitment and what information is necessary."}},{"id":132,"scenario_id":13,"position":2,"text":{"bg":"Пращам я с изчезващо съобщение.","en":"Send it in a disappearing message."},"is_correct":false,"feedback":{"bg":"Потвърди кой организира подбора и какви данни наистина са нужни.","en":"Confirm who runs recruitment and what information is necessary."}},{"id":133,"scenario_id":13,"position":3,"text":{"bg":"Пращам само предната страна.","en":"Send only the front."},"is_correct":false,"feedback":{"bg":"Потвърди кой организира подбора и какви данни наистина са нужни.","en":"Confirm who runs recruitment and what information is necessary."}}]'),
(8,'{"id":14,"category":{"bg":"Първи сигнал","en":"First signal"},"title":{"bg":"Чуждият компютър","en":"Shared computer"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Library · PC 04","message":{"bg":"Звънецът за затваряне бие. На общия компютър е отворена пощата ти с оригиналния запис. Браузърът предлага да запомни паролата. На вратата вече чака друг играч.","en":"Closing bell. Your inbox with the original recording is open on a shared computer. The browser offers to save your password. Another player is waiting."},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":141,"scenario_id":14,"position":1,"text":{"bg":"Минимизирам прозореца.","en":"Minimise the window."},"is_correct":false,"feedback":{"bg":"Затварянето на раздел често оставя сесията активна.","en":"Closing a tab can leave a session active."}},{"id":142,"scenario_id":14,"position":2,"text":{"bg":"Затварям само раздела.","en":"Close just the tab."},"is_correct":false,"feedback":{"bg":"Затварянето на раздел често оставя сесията активна.","en":"Closing a tab can leave a session active."}},{"id":143,"scenario_id":14,"position":3,"text":{"bg":"Излизам от профила и проверявам дали не е запазена парола.","en":"Sign out and check that no password was saved."},"is_correct":true,"feedback":{"bg":"Затварянето на раздел често оставя сесията активна.","en":"Closing a tab can leave a session active."}}]'),
(9,'{"id":15,"category":{"bg":"Първи сигнал","en":"First signal"},"title":{"bg":"Анкета за талисман","en":"Mascot poll"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Owl · Vote","message":{"bg":"Върнете совата като талисман на Радио 17! За един глас попълнете трите си имена, рождената си дата и точния домашен адрес.","en":"Bring back the Radio 17 owl! To cast a vote, enter your full name, birth date and exact home address."},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":151,"scenario_id":15,"position":1,"text":{"bg":"Попълвам всичко, за да се зачете гласът.","en":"Fill in everything so the vote counts."},"is_correct":false,"feedback":{"bg":"За избор на талисман не е необходим домашен адрес.","en":"A mascot vote does not need your home address."}},{"id":152,"scenario_id":15,"position":2,"text":{"bg":"Спирам и питам организатора защо са нужни лични данни.","en":"Stop and ask the organiser why personal details are needed."},"is_correct":true,"feedback":{"bg":"За избор на талисман не е необходим домашен адрес.","en":"A mascot vote does not need your home address."}},{"id":153,"scenario_id":15,"position":3,"text":{"bg":"Давам адреса на съотборник.","en":"Use a teammate’s address."},"is_correct":false,"feedback":{"bg":"За избор на талисман не е необходим домашен адрес.","en":"A mascot vote does not need your home address."}}]'),
(10,'{"id":16,"category":{"bg":"Първи сигнал","en":"First signal"},"title":{"bg":"Покана за среща","en":"Meet-up invitation"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · DM","message":{"bg":"Знам кой е взел записа на совата. Чакам те след залез зад последната спирка. Ела сам, без Мира и без учителя. Изтрий чата.","en":"I know who took the owl recording. Meet me behind the last stop after sunset. Come alone, without Mira or your teacher. Delete the chat."},"fake_link":"","difficulty_level":1,"minutes":2,"icon":"◇"}','[{"id":161,"scenario_id":16,"position":1,"text":{"bg":"Отивам за пет минути.","en":"Go for five minutes."},"is_correct":false,"feedback":{"bg":"Искането за тайна е сериозен сигнал. Потърси подкрепа.","en":"A request for secrecy is a serious warning sign. Get support."}},{"id":162,"scenario_id":16,"position":2,"text":{"bg":"Споделям местоположението си само с него.","en":"Share my location only with them."},"is_correct":false,"feedback":{"bg":"Искането за тайна е сериозен сигнал. Потърси подкрепа.","en":"A request for secrecy is a serious warning sign. Get support."}},{"id":163,"scenario_id":16,"position":3,"text":{"bg":"Отказвам и показвам разговора на доверен възрастен.","en":"Decline and show a trusted adult the conversation."},"is_correct":true,"feedback":{"bg":"Искането за тайна е сериозен сигнал. Потърси подкрепа.","en":"A request for secrecy is a serious warning sign. Get support."}}]'),
(11,'{"id":4,"category":{"bg":"ПРОБИВ В КЛУБА","en":"CLUB BREACH"},"title":{"bg":"Приятел или измамник?","en":"Friend or impostor?"},"description":{"bg":"Разследвай следващата следа и защити училищния клуб.","en":"Investigate the next clue and protect the school club."},"sender":"Niki","message":{"bg":"Загубих достъп до студиото. Купи ми ваучер и прати кода тук, ще ти върна парите утре. Недей да ми звъниш.","en":"I''m locked out of the studio. Buy me a gift card and send the code here. I’ll pay you back tomorrow. Don''t call me."},"fake_link":"","difficulty_level":2,"minutes":3,"icon":"◇"}','[{"id":41,"scenario_id":4,"position":1,"text":{"bg":"Пращам кода веднага.","en":"Send the code immediately."},"is_correct":false,"feedback":{"bg":"Провери по независим канал. Профилната снимка и познатото име не доказват кой пише.","en":"Verify through a separate channel. A familiar name and photo do not prove who is typing."}},{"id":42,"scenario_id":4,"position":2,"text":{"bg":"Обаждам се на познатия му номер.","en":"Call their known phone number."},"is_correct":true,"feedback":{"bg":"Провери по независим канал. Профилната снимка и познатото име не доказват кой пише.","en":"Verify through a separate channel. A familiar name and photo do not prove who is typing."}},{"id":43,"scenario_id":4,"position":3,"text":{"bg":"Искам снимка на профила му.","en":"Ask for their profile picture."},"is_correct":false,"feedback":{"bg":"Провери по независим канал. Профилната снимка и познатото име не доказват кой пише.","en":"Verify through a separate channel. A familiar name and photo do not prove who is typing."}}]'),
(12,'{"id":5,"category":{"bg":"ПРОБИВ В КЛУБА","en":"CLUB BREACH"},"title":{"bg":"Тайният турнир","en":"The secret tournament"},"description":{"bg":"Разследвай следващата следа и защити училищния клуб.","en":"Investigate the next clue and protect the school club."},"sender":"17 · Tournament","message":{"bg":"За утрешния мач всички трябва да стартират Final17.exe. Антивирусната може да реагира. Просто я изключете за минута.","en":"Everyone must run Final17.exe for tomorrow’s match. Your antivirus might complain. Just turn it off for a minute."},"fake_link":"","difficulty_level":2,"minutes":3,"icon":"◇"}','[{"id":51,"scenario_id":5,"position":1,"text":{"bg":"Изключвам защитата временно.","en":"Disable protection temporarily."},"is_correct":false,"feedback":{"bg":"Искането да изключиш защитата е сигнал за риск. Използвай само потвърдени източници и не разпространявай файла.","en":"Being asked to disable protection is a warning sign. Use verified sources and do not spread the file."}},{"id":52,"scenario_id":5,"position":2,"text":{"bg":"Пращам файла на съучениците.","en":"Forward the file to classmates."},"is_correct":false,"feedback":{"bg":"Искането да изключиш защитата е сигнал за риск. Използвай само потвърдени източници и не разпространявай файла.","en":"Being asked to disable protection is a warning sign. Use verified sources and do not spread the file."}},{"id":53,"scenario_id":5,"position":3,"text":{"bg":"Не стартирам файла и проверявам при организатора.","en":"Do not run it; check with the organiser."},"is_correct":true,"feedback":{"bg":"Искането да изключиш защитата е сигнал за риск. Използвай само потвърдени източници и не разпространявай файла.","en":"Being asked to disable protection is a warning sign. Use verified sources and do not spread the file."}}]'),
(13,'{"id":6,"category":{"bg":"ПРОБИВ В КЛУБА","en":"CLUB BREACH"},"title":{"bg":"Ключът към клуба","en":"The club password"},"description":{"bg":"Разследвай следващата следа и защити училищния клуб.","en":"Investigate the next clue and protect the school club."},"sender":"Mira","message":{"bg":"Отварям резервен канал, докато си върнем стария. В него ще са всички записи и списъкът на отборите. Как да защитя входа?","en":"I''m setting up a backup channel while we recover the old one. It''ll hold all our recordings and team lists. How should I secure the login?"},"fake_link":"","difficulty_level":2,"minutes":3,"icon":"◇"}','[{"id":61,"scenario_id":6,"position":1,"text":{"bg":"Уникална дълга парола и двуфакторна защита.","en":"A unique long password and two-factor authentication."},"is_correct":true,"feedback":{"bg":"Уникалната парола ограничава щетите при пробив в друг сайт. Вторият фактор добавя допълнителна проверка.","en":"A unique password limits damage from another website’s breach. A second factor adds another check."}},{"id":62,"scenario_id":6,"position":2,"text":{"bg":"Една парола за всички сайтове.","en":"One password for every site."},"is_correct":false,"feedback":{"bg":"Уникалната парола ограничава щетите при пробив в друг сайт. Вторият фактор добавя допълнителна проверка.","en":"A unique password limits damage from another website’s breach. A second factor adds another check."}},{"id":63,"scenario_id":6,"position":3,"text":{"bg":"Името на училището и годината.","en":"The school name and current year."},"is_correct":false,"feedback":{"bg":"Уникалната парола ограничава щетите при пробив в друг сайт. Вторият фактор добавя допълнителна проверка.","en":"A unique password limits damage from another website’s breach. A second factor adds another check."}}]'),
(14,'{"id":17,"category":{"bg":"Пробив в клуба","en":"Club breach"},"title":{"bg":"Двама капитани","en":"Two captains"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Mira · Mira_17","message":{"bg":"Два профила с една и съща снимка. Единият пише „Финал в 18:00“, другият настоява „Преместиха го за 17:00“. Остават десет секунди до обявяването.","en":"Two profiles, the same photo. One says the final is at 6 pm. The other insists it moved to 5 pm. Ten seconds until we announce it."},"fake_link":"","difficulty_level":2,"minutes":2,"icon":"◇"}','[{"id":171,"scenario_id":17,"position":1,"text":{"bg":"На този с повече последователи.","en":"The one with more followers."},"is_correct":false,"feedback":{"bg":"Снимките се копират. Независимият календар потвърждава часа на мача.","en":"Photos can be copied. An independent calendar confirms the match time."}},{"id":172,"scenario_id":17,"position":2,"text":{"bg":"Проверявам в официалния календар на клуба.","en":"Check the official club calendar."},"is_correct":true,"feedback":{"bg":"Снимките се копират. Независимият календар потвърждава часа на мача.","en":"Photos can be copied. An independent calendar confirms the match time."}},{"id":173,"scenario_id":17,"position":3,"text":{"bg":"На този, който писа последен.","en":"The last one to post."},"is_correct":false,"feedback":{"bg":"Снимките се копират. Независимият календар потвърждава часа на мача.","en":"Photos can be copied. An independent calendar confirms the match time."}}]'),
(15,'{"id":18,"category":{"bg":"Пробив в клуба","en":"Club breach"},"title":{"bg":"Отворена папка","en":"Open folder"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · Drive","message":{"bg":"Маршрутите са в папка с настройка „Всеки с връзката може да редактира“. Непознати местят имената на играчите между спирките. Трябва да спрем промените и да разберем кога са започнали.","en":"The route folder is set to ‘Anyone with the link can edit’. Strangers are moving players between stops. We need to stop the edits and find out when they began."},"fake_link":"","difficulty_level":2,"minutes":2,"icon":"◇"}','[{"id":181,"scenario_id":18,"position":1,"text":{"bg":"Ограничавам достъпа до екипа и преглеждам историята.","en":"Restrict access to the team and review version history."},"is_correct":true,"feedback":{"bg":"Промени правата върху самия файл. Старият линк може вече да е споделен.","en":"Change permissions on the file itself. The old link may already be shared."}},{"id":182,"scenario_id":18,"position":2,"text":{"bg":"Преименувам файла.","en":"Rename the file."},"is_correct":false,"feedback":{"bg":"Промени правата върху самия файл. Старият линк може вече да е споделен.","en":"Change permissions on the file itself. The old link may already be shared."}},{"id":183,"scenario_id":18,"position":3,"text":{"bg":"Изтривам линка от чата.","en":"Delete the link from chat."},"is_correct":false,"feedback":{"bg":"Промени правата върху самия файл. Старият линк може вече да е споделен.","en":"Change permissions on the file itself. The old link may already be shared."}}]'),
(16,'{"id":19,"category":{"bg":"Пробив в клуба","en":"Club breach"},"title":{"bg":"Гласът на капитана","en":"The captain’s voice"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Mira · 00:08","message":{"bg":"Чуваш гласа на Мира в кратък запис. „Преведете таксите за турнира по новата сметка още тази вечер. Ръководителят знае. Няма нужда да му се обаждате.“","en":"It sounds exactly like Mira. ‘Send the tournament fees to this new bank account tonight. The club leader knows. No need to call.’"},"fake_link":"","difficulty_level":2,"minutes":2,"icon":"◇"}','[{"id":191,"scenario_id":19,"position":1,"text":{"bg":"Доверявам се на гласа.","en":"Trust the voice."},"is_correct":false,"feedback":{"bg":"Глас може да се имитира. Провери финансовите промени по отделен канал.","en":"Voices can be imitated. Verify payment changes through a separate channel."}},{"id":192,"scenario_id":19,"position":2,"text":{"bg":"Искам още един запис от същия чат.","en":"Ask for another recording in the same chat."},"is_correct":false,"feedback":{"bg":"Глас може да се имитира. Провери финансовите промени по отделен канал.","en":"Voices can be imitated. Verify payment changes through a separate channel."}},{"id":193,"scenario_id":19,"position":3,"text":{"bg":"Спирам плащанията и проверявам лично с ръководителя.","en":"Pause payments and check in person with the supervisor."},"is_correct":true,"feedback":{"bg":"Глас може да се имитира. Провери финансовите промени по отделен канал.","en":"Voices can be imitated. Verify payment changes through a separate channel."}}]'),
(17,'{"id":20,"category":{"bg":"Пробив в клуба","en":"Club breach"},"title":{"bg":"Вход по време на час","en":"Login during class"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · Auth","message":{"bg":"Нов опит за влизане в резервния канал. На телефона ти се появява „Разрешаваш ли?“. В момента никой от вас не влиза в профила.","en":"New sign-in attempt on the backup channel. A prompt on your phone asks ‘Allow sign-in?’ Nobody on the team is signing in."},"fake_link":"","difficulty_level":2,"minutes":2,"icon":"◇"}','[{"id":201,"scenario_id":20,"position":1,"text":{"bg":"Одобрявам, за да спрат известията.","en":"Approve to stop notifications."},"is_correct":false,"feedback":{"bg":"Потвърждавай само вход, който ти си започнал.","en":"Only approve a sign-in you started."}},{"id":202,"scenario_id":20,"position":2,"text":{"bg":"Отказвам и преглеждам активността в официалното приложение.","en":"Deny and review activity in the official app."},"is_correct":true,"feedback":{"bg":"Потвърждавай само вход, който ти си започнал.","en":"Only approve a sign-in you started."}},{"id":203,"scenario_id":20,"position":3,"text":{"bg":"Давам телефона на съотборник да реши.","en":"Let a teammate decide on my phone."},"is_correct":false,"feedback":{"bg":"Потвърждавай само вход, който ти си започнал.","en":"Only approve a sign-in you started."}}]'),
(18,'{"id":21,"category":{"bg":"Пробив в клуба","en":"Club breach"},"title":{"bg":"Смяна на роли","en":"Role change"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · Design","message":{"bg":"Трябва да кача новия плакат от таблета. Направи ме администратор на целия клуб за малко. Обещавам да не пипам записите и списъците!","en":"I need to upload the new poster from the tablet. Make me an admin of the entire club for a moment. I won''t touch the recordings or lists!"},"fake_link":"","difficulty_level":2,"minutes":2,"icon":"◇"}','[{"id":211,"scenario_id":21,"position":1,"text":{"bg":"Давам достъп само до папката за плакати.","en":"Grant access only to the poster folder."},"is_correct":true,"feedback":{"bg":"Права за една папка са достатъчни за задачата.","en":"One folder is enough for the task."}},{"id":212,"scenario_id":21,"position":2,"text":{"bg":"Правя го администратор за седмица.","en":"Make them an admin for a week."},"is_correct":false,"feedback":{"bg":"Права за една папка са достатъчни за задачата.","en":"One folder is enough for the task."}},{"id":213,"scenario_id":21,"position":3,"text":{"bg":"Давам общия профил на клуба.","en":"Share the club account."},"is_correct":false,"feedback":{"bg":"Права за една папка са достатъчни за задачата.","en":"One folder is enough for the task."}}]'),
(19,'{"id":22,"category":{"bg":"Пробив в клуба","en":"Club breach"},"title":{"bg":"Чат на живо","en":"Live chat"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · Live","message":{"bg":"Докато Ники чете съставите, зрител публикува личния му телефон в чата и приканва всички да звънят едновременно. Ти модерираш ефира.","en":"While Niki reads the lineup, a viewer posts his private number in chat and urges everyone to call at once. You''re moderating the broadcast."},"fake_link":"","difficulty_level":2,"minutes":2,"icon":"◇"}','[{"id":221,"scenario_id":22,"position":1,"text":{"bg":"Повтарям номера, за да попитам чий е.","en":"Repeat the number to ask whose it is."},"is_correct":false,"feedback":{"bg":"Ограничи разпространението, без да цитираш личните данни.","en":"Limit exposure without repeating personal information."}},{"id":222,"scenario_id":22,"position":2,"text":{"bg":"Изчаквам чатът да го скрие.","en":"Wait for the chat to scroll past it."},"is_correct":false,"feedback":{"bg":"Ограничи разпространението, без да цитираш личните данни.","en":"Limit exposure without repeating personal information."}},{"id":223,"scenario_id":22,"position":3,"text":{"bg":"Скривам публикацията, докладвам и уведомявам съотборника насаме.","en":"Hide and report the post and notify my teammate privately."},"is_correct":true,"feedback":{"bg":"Ограничи разпространението, без да цитираш личните данни.","en":"Limit exposure without repeating personal information."}}]'),
(20,'{"id":23,"category":{"bg":"Пробив в клуба","en":"Club breach"},"title":{"bg":"Подменени резултати","en":"Altered scores"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Mira","message":{"bg":"На таблото пише 0:0, а подписаният протокол показва 3:2. В историята виждам четири различни редакции. Кой резултат да излъчим?","en":"The board says 0–0. The signed match sheet says 3–2. I see four different edits in the history. Which score can we broadcast?"},"fake_link":"","difficulty_level":2,"minutes":2,"icon":"◇"}','[{"id":231,"scenario_id":23,"position":1,"text":{"bg":"Обвинявам последния редактор в чата.","en":"Accuse the last editor in chat."},"is_correct":false,"feedback":{"bg":"Историята показва промяната, а протоколът потвърждава точните резултати.","en":"History shows the change. The official sheet confirms the correct scores."}},{"id":232,"scenario_id":23,"position":2,"text":{"bg":"Сравнявам версиите с протокола заедно със съдията.","en":"Compare versions against the match sheet with the referee."},"is_correct":true,"feedback":{"bg":"Историята показва промяната, а протоколът потвърждава точните резултати.","en":"History shows the change. The official sheet confirms the correct scores."}},{"id":233,"scenario_id":23,"position":3,"text":{"bg":"Връщам резултатите по памет.","en":"Restore scores from memory."},"is_correct":false,"feedback":{"bg":"Историята показва промяната, а протоколът потвърждава точните резултати.","en":"History shows the change. The official sheet confirms the correct scores."}}]'),
(21,'{"id":7,"category":{"bg":"ОПЕРАЦИЯ ВЪЗСТАНОВЯВАНЕ","en":"RECOVERY OPERATION"},"title":{"bg":"QR капан","en":"The QR trap"},"description":{"bg":"Разследвай следващата следа и защити училищния клуб.","en":"Investigate the next clue and protect the school club."},"sender":"17 · Line 17","message":{"bg":"Върху оригиналния QR код за разписанието има стикер. Страницата прилича на клубната и иска имейл и парола за достъп до часа на финала.","en":"A sticker covers the timetable QR code. The page looks like the club site and asks for your email and password to show the final time."},"fake_link":"","difficulty_level":3,"minutes":3,"icon":"◇"}','[{"id":71,"scenario_id":7,"position":1,"text":{"bg":"Влизам, щом плакатът е в училище.","en":"Sign in because the poster is at school."},"is_correct":false,"feedback":{"bg":"QR кодът е просто начин да отвориш адрес. Стикерите могат да се подменят; мястото на плаката не гарантира безопасност.","en":"A QR code simply opens an address. Stickers can be replaced; the poster’s location does not guarantee safety."}},{"id":72,"scenario_id":7,"position":2,"text":{"bg":"Проверявам адреса с организатора, без да въвеждам данни.","en":"Check the address with the organiser without entering data."},"is_correct":true,"feedback":{"bg":"QR кодът е просто начин да отвориш адрес. Стикерите могат да се подменят; мястото на плаката не гарантира безопасност.","en":"A QR code simply opens an address. Stickers can be replaced; the poster’s location does not guarantee safety."}},{"id":73,"scenario_id":7,"position":3,"text":{"bg":"Пробвам с паролата на приятел.","en":"Try a friend’s password."},"is_correct":false,"feedback":{"bg":"QR кодът е просто начин да отвориш адрес. Стикерите могат да се подменят; мястото на плаката не гарантира безопасност.","en":"A QR code simply opens an address. Stickers can be replaced; the poster’s location does not guarantee safety."}}]'),
(22,'{"id":8,"category":{"bg":"ОПЕРАЦИЯ ВЪЗСТАНОВЯВАНЕ","en":"RECOVERY OPERATION"},"title":{"bg":"Непознато влизане","en":"Unknown login"},"description":{"bg":"Разследвай следващата следа и защити училищния клуб.","en":"Investigate the next clue and protect the school club."},"sender":"17 · Auth","message":{"bg":"Приложението отчита влизане от чужд компютър през нощта. Не си бил в студиото. Сесията още е активна и има достъп до таблото.","en":"The app reports a login from an unfamiliar computer overnight. You weren''t in the studio. The session is still active and can edit the scoreboard."},"fake_link":"","difficulty_level":3,"minutes":3,"icon":"◇"}','[{"id":81,"scenario_id":8,"position":1,"text":{"bg":"Изчаквам да изчезне.","en":"Wait for it to disappear."},"is_correct":false,"feedback":{"bg":"Действай през официалното приложение. Прекрати чуждите сесии, смени компрометираните пароли и потърси доверен възрастен.","en":"Use the official app. End unknown sessions, change compromised passwords and ask a trusted adult for help."}},{"id":82,"scenario_id":8,"position":2,"text":{"bg":"Изтривам само съобщението.","en":"Only delete the message."},"is_correct":false,"feedback":{"bg":"Действай през официалното приложение. Прекрати чуждите сесии, смени компрометираните пароли и потърси доверен възрастен.","en":"Use the official app. End unknown sessions, change compromised passwords and ask a trusted adult for help."}},{"id":83,"scenario_id":8,"position":3,"text":{"bg":"Сменям паролата през официалния сайт, прекратявам чуждите сесии и търся помощ.","en":"Change the password on the official site, end unknown sessions and ask for help."},"is_correct":true,"feedback":{"bg":"Действай през официалното приложение. Прекрати чуждите сесии, смени компрометираните пароли и потърси доверен възрастен.","en":"Use the official app. End unknown sessions, change compromised passwords and ask a trusted adult for help."}}]'),
(23,'{"id":24,"category":{"bg":"Обратно в играта","en":"Back in the game"},"title":{"bg":"Резервният списък","en":"Backup roster"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Mira","message":{"bg":"Имаме проверен архив от 16:00 преди инцидента, файл от полунощ и ново копие от неизвестен подател. Трябва да върнем точния състав, без да загубим оригинала.","en":"We have a verified pre-incident backup from 4 pm, a midnight file and a new copy from an unknown sender. Restore the lineup without losing the original."},"fake_link":"","difficulty_level":3,"minutes":2,"icon":"◇"}','[{"id":241,"scenario_id":24,"position":1,"text":{"bg":"Последното проверено копие отпреди инцидента, първо в отделна папка.","en":"The last verified pre-incident copy, in a separate folder first."},"is_correct":true,"feedback":{"bg":"Провери възстановеното копие, преди да замениш работния файл.","en":"Check a restored copy before replacing the working file."}},{"id":242,"scenario_id":24,"position":2,"text":{"bg":"Най-новото, без проверка.","en":"The newest one without checking."},"is_correct":false,"feedback":{"bg":"Провери възстановеното копие, преди да замениш работния файл.","en":"Check a restored copy before replacing the working file."}},{"id":243,"scenario_id":24,"position":3,"text":{"bg":"Най-големия файл.","en":"The largest file."},"is_correct":false,"feedback":{"bg":"Провери възстановеното копие, преди да замениш работния файл.","en":"Check a restored copy before replacing the working file."}}]'),
(24,'{"id":25,"category":{"bg":"Обратно в играта","en":"Back in the game"},"title":{"bg":"Забравеният достъп","en":"Forgotten access"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Niki","message":{"bg":"Виж какво намерих. Старата анкета за совата още може да редактира файлове в клуба. Вече не я ползваме, а списъкът пак се променя.","en":"Look what I found. The old owl poll can still edit club files. We stopped using it, but the list keeps changing."},"fake_link":"","difficulty_level":3,"minutes":2,"icon":"◇"}','[{"id":251,"scenario_id":25,"position":1,"text":{"bg":"Изтривам отметката в браузъра.","en":"Delete the browser bookmark."},"is_correct":false,"feedback":{"bg":"Външното приложение може да запази достъп, докато изрично не го отмениш.","en":"An external app can retain access until you explicitly revoke it."}},{"id":252,"scenario_id":25,"position":2,"text":{"bg":"Само сменям името на папката.","en":"Only rename the folder."},"is_correct":false,"feedback":{"bg":"Външното приложение може да запази достъп, докато изрично не го отмениш.","en":"An external app can retain access until you explicitly revoke it."}},{"id":253,"scenario_id":25,"position":3,"text":{"bg":"Отнемам разрешението от настройките за свързани приложения.","en":"Revoke its permission under connected apps."},"is_correct":true,"feedback":{"bg":"Външното приложение може да запази достъп, докато изрично не го отмениш.","en":"An external app can retain access until you explicitly revoke it."}}]'),
(25,'{"id":26,"category":{"bg":"Обратно в играта","en":"Back in the game"},"title":{"bg":"Заключена поща","en":"Locked inbox"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · Recovery","message":{"bg":"Пощата ви е заключена? Срещу малка такса ще я отворя веднага. Пратете ми кода за възстановяване на лично и не занимавайте училището.","en":"Mailbox locked? I’ll open it right now for a small fee. Send me your recovery code in private. No need to involve the school."},"fake_link":"","difficulty_level":3,"minutes":2,"icon":"◇"}','[{"id":261,"scenario_id":26,"position":1,"text":{"bg":"Плащам и изпращам стария си код.","en":"Pay and send my old code."},"is_correct":false,"feedback":{"bg":"Само официалната процедура и упълномощената поддръжка трябва да обработват заявката.","en":"Use official recovery and authorised support."}},{"id":262,"scenario_id":26,"position":2,"text":{"bg":"Отварям официалното възстановяване и търся училищния администратор.","en":"Use official recovery and contact the school administrator."},"is_correct":true,"feedback":{"bg":"Само официалната процедура и упълномощената поддръжка трябва да обработват заявката.","en":"Use official recovery and authorised support."}},{"id":263,"scenario_id":26,"position":3,"text":{"bg":"Публикувам резервните си кодове в групата.","en":"Post my backup codes in the group."},"is_correct":false,"feedback":{"bg":"Само официалната процедура и упълномощената поддръжка трябва да обработват заявката.","en":"Use official recovery and authorised support."}}]'),
(26,'{"id":27,"category":{"bg":"Обратно в играта","en":"Back in the game"},"title":{"bg":"Втори шанс","en":"Second chance"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Mira","message":{"bg":"Използвах една и съща парола за пощата, облака и канала. Тя вече е известна на някой друг. Как да прекъснем достъпа и на трите места?","en":"I used the same password for email, the cloud and our channel. Someone else knows it now. How can we secure all three?"},"fake_link":"","difficulty_level":3,"minutes":2,"icon":"◇"}','[{"id":271,"scenario_id":27,"position":1,"text":{"bg":"Задавам различна нова парола за всяка засегната услуга и включвам втори фактор.","en":"Set a unique new password for each affected service and enable a second factor."},"is_correct":true,"feedback":{"bg":"Повторно използваната парола излага на риск повече от един профил.","en":"A reused password puts several accounts at risk."}},{"id":272,"scenario_id":27,"position":2,"text":{"bg":"Сменям паролата само в клуба.","en":"Change only the club password."},"is_correct":false,"feedback":{"bg":"Повторно използваната парола излага на риск повече от един профил.","en":"A reused password puts several accounts at risk."}},{"id":273,"scenario_id":27,"position":3,"text":{"bg":"Добавям еднаква цифра към всички пароли.","en":"Add the same digit to every password."},"is_correct":false,"feedback":{"bg":"Повторно използваната парола излага на риск повече от един профил.","en":"A reused password puts several accounts at risk."}}]'),
(27,'{"id":28,"category":{"bg":"Обратно в играта","en":"Back in the game"},"title":{"bg":"Следите от инцидента","en":"Incident record"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Niki","message":{"bg":"В записа се чува точният момент на подмяната. След това играчите диктуват телефони и адреси. Съдията поиска доказателство преди да подпише.","en":"You can hear exactly when the score was changed. Then players read out phone numbers and addresses. The referee needs proof before signing."},"fake_link":"","difficulty_level":3,"minutes":2,"icon":"◇"}','[{"id":281,"scenario_id":28,"position":1,"text":{"bg":"Качвам целия чат публично.","en":"Post the entire chat publicly."},"is_correct":false,"feedback":{"bg":"Часът и фактите помагат за проверката. Чуждите лични разговори остават поверителни.","en":"Times and facts help the review. Unrelated conversations stay private."}},{"id":282,"scenario_id":28,"position":2,"text":{"bg":"Изтривам всички следи.","en":"Erase all records."},"is_correct":false,"feedback":{"bg":"Часът и фактите помагат за проверката. Чуждите лични разговори остават поверителни.","en":"Times and facts help the review. Unrelated conversations stay private."}},{"id":283,"scenario_id":28,"position":3,"text":{"bg":"Запазвам оригиналите защитено и предавам само нужните данни на отговорника.","en":"Secure the originals and share only relevant details with the person in charge."},"is_correct":true,"feedback":{"bg":"Часът и фактите помагат за проверката. Чуждите лични разговори остават поверителни.","en":"Times and facts help the review. Unrelated conversations stay private."}}]'),
(28,'{"id":29,"category":{"bg":"Обратно в играта","en":"Back in the game"},"title":{"bg":"Преди рестарта","en":"Before the restart"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"17 · Studio","message":{"bg":"Пултът показва резултатите вляво и контактите на играчите вдясно. Остават две минути до прякото предаване. Как да се уверим какво ще видят зрителите?","en":"The console shows the score on the left and player contacts on the right. Two minutes until we go live. How do we check what the audience will see?"},"fake_link":"","difficulty_level":3,"minutes":2,"icon":"◇"}','[{"id":291,"scenario_id":29,"position":1,"text":{"bg":"Проверявам само през администраторския профил.","en":"Check only from the admin account."},"is_correct":false,"feedback":{"bg":"Проверката с правилната роля показва реалния изглед за посетителя.","en":"Testing with the correct role shows what a visitor actually sees."}},{"id":292,"scenario_id":29,"position":2,"text":{"bg":"Тествам като зрител и проверявам дали личните данни са скрити.","en":"Test as a spectator and check that private data is hidden."},"is_correct":true,"feedback":{"bg":"Проверката с правилната роля показва реалния изглед за посетителя.","en":"Testing with the correct role shows what a visitor actually sees."}},{"id":293,"scenario_id":29,"position":3,"text":{"bg":"Разчитам на името на страницата.","en":"Rely on the page title."},"is_correct":false,"feedback":{"bg":"Проверката с правилната роля показва реалния изглед за посетителя.","en":"Testing with the correct role shows what a visitor actually sees."}}]'),
(29,'{"id":30,"category":{"bg":"Обратно в играта","en":"Back in the game"},"title":{"bg":"Поправка в ефир","en":"On-air correction"},"description":{"bg":"Как ще реагираш в тази ситуация?","en":"How would you respond in this situation?"},"sender":"Mira","message":{"bg":"Два отбора чакат на спирката заради вчерашния ни пост за 17:00. Съдията потвърди 18:00. Как да поправим грешката навреме?","en":"Two teams are waiting at the stop because our post said 5 pm. The referee confirmed 6 pm. How do we correct the mistake in time?"},"fake_link":"","difficulty_level":3,"minutes":2,"icon":"◇"}','[{"id":301,"scenario_id":30,"position":1,"text":{"bg":"Публикувам ясна поправка с потвърдения час и уведомявам отборите.","en":"Post a clear correction with the verified time and notify teams."},"is_correct":true,"feedback":{"bg":"Ясната поправка достига и до хората, които вече са прочели стария час.","en":"A clear correction reaches people who already saw the old time."}},{"id":302,"scenario_id":30,"position":2,"text":{"bg":"Редактирам тихо стария пост.","en":"Silently edit the old post."},"is_correct":false,"feedback":{"bg":"Ясната поправка достига и до хората, които вече са прочели стария час.","en":"A clear correction reaches people who already saw the old time."}},{"id":303,"scenario_id":30,"position":3,"text":{"bg":"Изтривам съобщението без обяснение.","en":"Delete the announcement without explanation."},"is_correct":false,"feedback":{"bg":"Ясната поправка достига и до хората, които вече са прочели стария час.","en":"A clear correction reaches people who already saw the old time."}}]'),
(30,'{"id":9,"category":{"bg":"ФИНАЛНА МИСИЯ","en":"FINAL MISSION"},"title":{"bg":"Спаси училищния турнир","en":"Save the school tournament"},"description":{"bg":"Разследвай следващата следа и защити училищния клуб.","en":"Investigate the next clue and protect the school club."},"sender":"Niki","message":{"bg":"Фалшивият профил праща на всички „Гледай финала тук“ с онзи линк за пароли. Микрофонът е твой. Как ще предупредиш хората, без да помогнеш на измамника?","en":"The fake account is sending everyone ‘Watch the final here’ with that password-stealing link. The microphone is yours. How do you warn people without helping the scammer?"},"fake_link":"","difficulty_level":3,"minutes":3,"icon":"★"}','[{"id":91,"scenario_id":9,"position":1,"text":{"bg":"Предупреждавам без активния линк, докладвам профила и уведомявам организатора.","en":"Warn others without the active link, report the account and tell the organiser."},"is_correct":true,"feedback":{"bg":"Защитата е екипна работа. Предупреди ясно, без да споделяш пароли или опасни връзки. Организаторът може да потвърди официалните канали.","en":"Safety is teamwork. Warn clearly without sharing passwords or dangerous links. The organiser can confirm official channels."}},{"id":92,"scenario_id":9,"position":2,"text":{"bg":"Публикувам паролата на пострадалия като доказателство.","en":"Publish the victim’s password as evidence."},"is_correct":false,"feedback":{"bg":"Защитата е екипна работа. Предупреди ясно, без да споделяш пароли или опасни връзки. Организаторът може да потвърди официалните канали.","en":"Safety is teamwork. Warn clearly without sharing passwords or dangerous links. The organiser can confirm official channels."}},{"id":93,"scenario_id":9,"position":3,"text":{"bg":"Препращам опасния линк на всички за проверка.","en":"Forward the dangerous link for everyone to test."},"is_correct":false,"feedback":{"bg":"Защитата е екипна работа. Предупреди ясно, без да споделяш пароли или опасни връзки. Организаторът може да потвърди официалните канали.","en":"Safety is teamwork. Warn clearly without sharing passwords or dangerous links. The organiser can confirm official channels."}}]')
on conflict(seq) do update set scenario=excluded.scenario,options=excluded.options;

-- SOURCE: migrations/004-practice.sql
-- Additional practice questions and a restricted training group.
begin;
create function radio.limited(u uuid) returns boolean language sql set search_path='' as $$
 select exists(select 1 from auth.users where id=u and raw_app_meta_data->>'origin'='radio17_fixture')
$$;
revoke all on function radio.limited(uuid) from public,anon,authenticated;
create or replace function public.fm_players() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor();
begin
 if radio.role_of(u)='player' then raise exception 'Not authorised';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'name',coalesce(p.full_name,''),
 'email',a.email,'phone',coalesce(p.phone,''),'created',a.created_at,'role',radio.role_of(a.id),
 'solved',coalesce(p.solved,0),'watched',coalesce(p.watched,0),
  'points',(select coalesce(sum((a1->>'points_earned')::int),0) from jsonb_array_elements(p.answers) a1),
 'news',coalesce(p.state->>'submitted','false')='true',
 'packets',(select count(*) from jsonb_object_keys(p.adventure->'packets')),
 'steps',coalesce(jsonb_array_length(p.adventure->'steps'),0)) order by a.created_at desc),'[]')
 from auth.users a left join radio.players p on a.id=p.user_id where a.deleted_at is null and not a.is_anonymous
 and (not radio.limited(u) or radio.limited(a.id)));
end;$$;
create or replace function public.fm_manage(p_target uuid,p_action text) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); actor_role text;target_role text;
begin
 -- Serialize role checks with role changes and account removals.
 perform 1 from radio.owner for update;
 perform 1 from auth.users where id=p_target and not is_anonymous and deleted_at is null for update;
 if not found then raise exception 'Missing account';end if;
 actor_role:=radio.role_of(u);target_role:=radio.role_of(p_target);
 if radio.limited(u) and not radio.limited(p_target) then raise exception 'Not authorised';end if;
 if p_target<>u and actor_role<>'owner' and not(actor_role='admin' and target_role='player' and p_action in('reset','delete'))
 then raise exception 'Not authorised';end if;
 if p_action='reset' then perform radio.clear_game(p_target);
 elsif p_action='delete' then
   if target_role='owner' then
    if u<>p_target then raise exception 'Protected owner';end if;
    update radio.owner set bound_email=(select lower(email) from auth.users where id=u) where user_id=u;
   end if;
   delete from auth.users where id=p_target;
 elsif p_action in ('promote','revoke') and actor_role='owner' and u<>p_target and target_role<>'owner' then
   insert into radio.players(user_id,staff) values(p_target,p_action='promote')
   on conflict(user_id) do update set staff=excluded.staff;
 else raise exception 'Not authorised';end if;
end;$$;

create table radio.practice(
 id uuid primary key default gen_random_uuid(),
 seq integer not null references radio.catalog(seq),
 author uuid references auth.users(id) on delete set null,
 level int not null check(level between 1 and 3),
 content jsonb not null, answer int not null check(answer in (1,2)),
 revision integer not null default 1,
 changed_at timestamptz not null default now()
);
create index on radio.practice(seq);
create index on radio.practice(author);
alter table radio.practice enable row level security;
revoke all on radio.practice from public,anon,authenticated;
create function public.fm_practice() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); staff boolean:=radio.role_of(u)<>'player';
begin
 return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'seq',seq,'level',level,
 'content',content,'answer',case when staff then answer end,'revision',revision) order by seq,changed_at),'[]') from radio.practice);
end;$$;
create function public.fm_check(p_id uuid,p_value int,p_revision int) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor();ok boolean;
begin
 if p_value is null or p_value not in(1,2) then raise exception 'Invalid answer';end if;
 select p_value=answer into strict ok from radio.practice where id=p_id and revision=p_revision;
 return ok;
end;$$;
create function public.fm_question(p_action text,p_id uuid,p_revision int,p_seq int,p_level int,p_content jsonb,p_answer int)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=radio.actor(); lang text; field text; result uuid;
begin
 perform 1 from radio.owner for update;
 if radio.role_of(u)='player' then raise exception 'Not authorised';end if;
 if p_action='delete' then
   delete from radio.practice where id=p_id and revision=p_revision returning id into result;
   if result is null then raise exception 'Reload';end if;
   return result;
 end if;
 if p_action is null or p_action not in ('add','edit') or p_content is null or jsonb_typeof(p_content)<>'object'
 or octet_length(p_content::text)>6500 or (p_content-'bg'-'en')<>'{}'::jsonb then raise exception 'Invalid question';end if;
 foreach lang in array array['bg','en'] loop
  if jsonb_typeof(p_content->lang) is distinct from 'object' or ((p_content->lang)-'question'-'a'-'b')<>'{}'::jsonb
  or lower(trim(p_content->lang->>'a'))=lower(trim(p_content->lang->>'b')) then raise exception 'Invalid question';end if;
  foreach field in array array['question','a','b'] loop
   if jsonb_typeof(p_content->lang->field) is distinct from 'string' or
   length(trim(p_content->lang->>field)) not between 2 and 320 then raise exception 'Invalid question';end if;
  end loop;
 end loop;
 if p_action='add' then
  insert into radio.practice(seq,author,level,content,answer) values(p_seq,u,p_level,p_content,p_answer) returning id into result;
 else
  update radio.practice set seq=p_seq,level=p_level,content=p_content,answer=p_answer,revision=revision+1,changed_at=now()
  where id=p_id and revision=p_revision returning id into result;
  if result is null then raise exception 'Reload';end if;
 end if;
 return result;
end;$$;
revoke all on function public.fm_practice(),public.fm_check(uuid,int,int),public.fm_question(text,uuid,int,int,int,jsonb,int) from public,anon;
grant execute on function public.fm_practice(),public.fm_check(uuid,int,int),public.fm_question(text,uuid,int,int,int,jsonb,int) to authenticated;
insert into radio.practice(seq,level,content,answer) values
(1,1,'{"bg":{"question":"Слушател ти изпраща линк за награда. Къде проверяваш дали тя съществува?","a":"В официалното приложение на играта.","b":"На страницата от съобщението."},"en":{"question":"A listener shares a prize link. Where do you check that the offer exists?","a":"In the official game app.","b":"On the page in the message."}}',1),
(16,2,'{"bg":{"question":"В гласов запис Мира иска спешно пари. Как проверяваш дали е тя?","a":"Пускам същия запис по-силно.","b":"Обаждам ѝ се на познатия номер."},"en":{"question":"A voice recording of Mira asks for money. How do you verify it?","a":"I play the recording louder.","b":"I call her on a known number."}}',2),
(27,3,'{"bg":{"question":"Запис съдържа лични адреси и доказателство за измама. Какво да изпратиш на съдията?","a":"Само нужния откъс по защитен канал.","b":"Целия запис в общия чат."},"en":{"question":"A recording contains home addresses and evidence of cheating. What should the referee receive?","a":"Just the relevant clip via a secure channel.","b":"The entire recording in public chat."}}',1);
commit;
