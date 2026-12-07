-- Apply after schema.sql and seed.sql. Safe to re-run; existing progress is preserved.
begin;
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
commit;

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

commit;
