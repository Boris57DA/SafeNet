-- Existing project: apply ONLY this migration after levels-3-4.sql.
begin;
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
commit;
