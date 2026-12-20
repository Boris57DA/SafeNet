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
