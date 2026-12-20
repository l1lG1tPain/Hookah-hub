-- Закрытие дыр в правах доступа. Данные не меняет, можно запускать повторно.
-- Каталог читается через *_api / *_with_stats, запись идёт через hh_* (security definer),
-- поэтому прямые права на запись ролям anon и authenticated не нужны.
begin;

-- 1. Составы миксов: таблица была открыта на чтение и запись. Политик нет намеренно:
--    чтение через mix_ingredients_api, запись через hh_create_mix / hh_update_mix.
alter table public.mix_ingredients enable row level security;

-- 2. Запись напрямую запрещена во все таблицы и представления public.
--    Главное здесь venues_api: оно обновляемое и работает с правами владельца, то есть мимо RLS.
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public from anon, authenticated;

-- То же для будущих таблиц и представлений, которые создаёт postgres
alter default privileges for role postgres in schema public
  revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;

-- 3. Приватные таблицы не видны и на чтение (раньше их закрывал только RLS)
revoke select on
  public.users, public.sessions, public.login_states, public.favorites,
  public.mix_ratings, public.tobacco_ratings, public.mix_ingredients,
  public.venues, public.venue_members, public.venue_mixes
  from anon, authenticated;

-- 4. Привязка профиля. raw_user_meta_data задаёт сам пользователь при регистрации,
--    поэтому tg_id оттуда больше не берём: по нему можно было забрать чужой профиль.
--    Telegram-аккаунты привязывает только функция auth-wait (service role) после подтверждения в боте.
create or replace function public.hh_link_profile(p_auth_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  a    auth.users%rowtype;
  meta jsonb;
  v_id public.users.id%type;
begin
  select id into v_id from public.users where auth_id = p_auth_id;
  if v_id is not null then return v_id; end if;

  select * into a from auth.users where id = p_auth_id;
  if not found then return null; end if;

  -- Служебный адрес Telegram-входа: профиль уже создан ботом, второй не заводим
  if lower(a.email) like '%@telegram.hookahhub.app' then
    raise exception 'telegram profile is not linked' using errcode = '28000';
  end if;

  meta := coalesce(a.raw_user_meta_data, '{}'::jsonb);

  insert into public.users (auth_id, name, avatar_url, email, provider)
  values (
    p_auth_id,
    coalesce(nullif(meta->>'full_name',''), nullif(meta->>'name',''), split_part(a.email, '@', 1), 'Гость'),
    coalesce(meta->>'avatar_url', meta->>'picture'),
    a.email,
    coalesce(a.raw_app_meta_data->>'provider', 'email')
  )
  on conflict (auth_id) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from public.users where auth_id = p_auth_id;
  end if;
  return v_id;
end $$;

revoke all on function public.hh_link_profile(uuid) from public, anon, authenticated;

commit;

-- Проверка: rls = true, оба счётчика = 0
select
  (select relrowsecurity from pg_class where oid = 'public.mix_ingredients'::regclass) as rls,
  (select count(*) from pg_class c, unnest(array['anon','authenticated']) r, unnest(array['insert','update','delete']) p
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','v','m','p')
      and has_table_privilege(r, c.oid, p)) as write_grants,
  (select count(*) from unnest(array['users','sessions','login_states','favorites','mix_ratings','tobacco_ratings',
                                     'mix_ingredients','venues','venue_members','venue_mixes']) t,
                        unnest(array['anon','authenticated']) r
    where has_table_privilege(r, 'public.' || t, 'select')) as private_read_grants;
