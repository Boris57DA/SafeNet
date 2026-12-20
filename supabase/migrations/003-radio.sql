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
