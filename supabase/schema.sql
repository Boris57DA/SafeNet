-- Complete schema for a NEW empty Supabase project. Then run seed.sql.
-- Existing Stage 3 project: run migrations/002-chapters.sql and seed.sql.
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
