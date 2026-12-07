begin;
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
commit;
