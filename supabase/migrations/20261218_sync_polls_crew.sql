-- =============================================================================
-- Hookah Hub 1.4 — полка в аккаунте, «На компанию», пробы миксов от персонажей
-- Идемпотентно: можно запускать повторно. Запуск: SQL Editor → вставить целиком → Run.
--
-- Что создаёт:
--   1. user_state            — полка, список покупок, дневник, идеи и битвы миксов (документ на ключ).
--   2. polls, poll_options, poll_votes — голосования по ссылке /p/<код>, голос без входа.
--   3. crew, crew_ideas, crew_idea_ratings — придуманные миксы и их пробы. Три разных человека
--      со средней от 4,0 — и микс сам публикуется в каталоге от имени персонажа.
-- Существующие таблицы, миксы и оценки не меняются; добавляются пять авторов-персонажей в users.
-- Все новые таблицы: RLS без политик, доступ только через RPC hh_*.
-- При запуске редактор может показать «Potential issue detected» из-за delete внутри функций — это ожидаемо.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Личные данные, которые раньше жили только на устройстве
-- ---------------------------------------------------------------------------
create table if not exists public.user_state (
  user_id    uuid not null references public.users(id) on delete cascade,
  key        text not null check (key in ('shelf', 'shop', 'journal', 'ideas', 'battle')),
  data       jsonb not null,
  rev        int not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.user_state enable row level security;
revoke all on public.user_state from anon, authenticated;

-- { "shelf": { "rev": 3, "data": [[id, значение], …] }, … }
create or replace function public.hh_state_get()
returns json language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := public.hh_uid();
  return (select coalesce(json_object_agg(s.key, json_build_object('rev', s.rev, 'data', s.data)), '{}'::json)
            from public.user_state s where s.user_id = v_uid);
end $$;

-- Запись с проверкой версии: p_rev — версия, от которой отталкивался клиент (0 — записи ещё не было).
-- Если с другого устройства уже записали новее, вернёт ok = false и свежие данные: клиент сольёт и повторит.
create or replace function public.hh_state_put(p_key text, p_data jsonb, p_rev int)
returns json language plpgsql security definer set search_path = public as $$
declare v_uid uuid; s public.user_state%rowtype;
begin
  v_uid := public.hh_uid();
  if p_key is null or p_key not in ('shelf', 'shop', 'journal', 'ideas', 'battle') then raise exception 'Неизвестный раздел'; end if;
  if jsonb_typeof(p_data) is distinct from 'array' then raise exception 'Неверный формат'; end if;
  if length(p_data::text) > 400000 then raise exception 'Слишком много данных'; end if;
  if coalesce(p_rev, 0) = 0 then
    insert into public.user_state (user_id, key, data) values (v_uid, p_key, p_data)
      on conflict (user_id, key) do nothing returning * into s;
  else
    update public.user_state set data = p_data, rev = rev + 1, updated_at = now()
     where user_id = v_uid and key = p_key and rev = p_rev returning * into s;
  end if;
  if s.user_id is not null then return json_build_object('ok', true, 'rev', s.rev); end if;
  select * into s from public.user_state where user_id = v_uid and key = p_key;
  return json_build_object('ok', false, 'rev', coalesce(s.rev, 0), 'data', coalesce(s.data, '[]'::jsonb));
end $$;

-- ---------------------------------------------------------------------------
-- 2. «На компанию»: голосование по ссылке
-- ---------------------------------------------------------------------------
create table if not exists public.polls (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null unique,
  owner_id   uuid not null references public.users(id) on delete cascade,
  title      text,
  created_at timestamptz not null default now(),
  closes_at  timestamptz not null default now() + interval '3 days',
  closed_at  timestamptz
);
create index if not exists polls_owner_idx on public.polls (owner_id, created_at desc);

create table if not exists public.poll_options (
  poll_id uuid not null references public.polls(id) on delete cascade,
  pos     int  not null check (pos between 1 and 4),
  mix_id  uuid not null references public.mixes(id) on delete cascade,
  primary key (poll_id, pos),
  unique (poll_id, mix_id)
);
create index if not exists poll_options_mix_idx on public.poll_options (mix_id);

-- voter — случайный ключ устройства гостя. Наружу не отдаётся: по нему можно было бы переголосовать за другого.
create table if not exists public.poll_votes (
  poll_id    uuid not null references public.polls(id) on delete cascade,
  voter      text not null,
  name       text not null,
  picks      int[] not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (poll_id, voter)
);
alter table public.polls        enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes   enable row level security;
revoke all on public.polls, public.poll_options, public.poll_votes from anon, authenticated;

create or replace function public.hh_poll_create(p_title text, p_mixes uuid[])
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_id uuid; v_slug text; v_n int;
begin
  v_uid := public.hh_uid();
  p_title := nullif(btrim(coalesce(p_title, '')), '');
  if length(p_title) > 60 then raise exception 'Название: до 60 символов'; end if;
  select count(distinct m) into v_n from unnest(p_mixes) m;
  if v_n is null or v_n < 2 or v_n > 4 or v_n <> cardinality(p_mixes) then raise exception 'Выберите от 2 до 4 разных миксов'; end if;
  if (select count(*) from public.mixes where id = any(p_mixes) and is_published) <> v_n then raise exception 'Микс не найден'; end if;
  perform pg_advisory_xact_lock(hashtext('poll' || v_uid::text));
  if (select count(*) from public.polls where owner_id = v_uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Не больше 20 голосований в сутки';
  end if;
  v_slug := substr(md5(gen_random_uuid()::text), 1, 10);
  insert into public.polls (slug, owner_id, title) values (v_slug, v_uid, p_title) returning id into v_id;
  insert into public.poll_options (poll_id, pos, mix_id) select v_id, o.n, o.m from unnest(p_mixes) with ordinality as o(m, n);
  return v_slug;
end $$;

-- Всё для экрана голосования одним запросом. p_voter — ключ устройства, чтобы отметить «мой» голос.
create or replace function public.hh_poll_get(p_slug text, p_voter text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'slug', p.slug, 'title', p.title, 'created_at', p.created_at,
    'closed', p.closed_at is not null or p.closes_at < now(),
    'owner', coalesce(u.auth_id = auth.uid(), false),
    'host', u.name,
    'options', (select json_agg(json_build_object(
        'pos', o.pos, 'id', m.id, 'title', m.title, 'tags', m.taste_tags, 'image_url', m.image_url,
        'ing', (select json_agg(json_build_object('tobacco', coalesce(t.name, i.custom_title), 'brand', b.name, 'percent', i.percent,
                                                  'tags', coalesce(t.taste_tags, '{}')) order by i.pos)
                  from public.mix_ingredients i left join public.tobaccos t on t.id = i.tobacco_id left join public.brands b on b.id = t.brand_id
                 where i.mix_id = m.id)) order by o.pos)
      from public.poll_options o join public.mixes m on m.id = o.mix_id where o.poll_id = p.id),
    'votes', (select coalesce(json_agg(json_build_object('name', v.name, 'picks', v.picks, 'me', v.voter = p_voter) order by v.created_at), '[]'::json)
                from public.poll_votes v where v.poll_id = p.id)
  ) from public.polls p join public.users u on u.id = p.owner_id where p.slug = p_slug
$$;

-- Голос гостя: можно отметить несколько миксов («эти меня устроят»). Пустой список — забрать голос.
create or replace function public.hh_poll_vote(p_slug text, p_voter text, p_name text, p_picks int[])
returns void language plpgsql security definer set search_path = public as $$
declare p public.polls%rowtype; v_picks int[];
begin
  if p_voter is null or p_voter !~ '^[A-Za-z0-9-]{16,64}$' then raise exception 'Обновите страницу'; end if;
  select * into p from public.polls where slug = p_slug for update;
  if not found then raise exception 'Голосование не найдено'; end if;
  if p.closed_at is not null or p.closes_at < now() then raise exception 'Голосование закрыто'; end if;
  p_name := left(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'), 20);
  if p_name = '' then p_name := 'Гость'; end if;
  select array_agg(o.pos order by o.pos) into v_picks from public.poll_options o where o.poll_id = p.id and o.pos = any(coalesce(p_picks, '{}'));
  if v_picks is null then delete from public.poll_votes where poll_id = p.id and voter = p_voter; return; end if;
  if not exists (select 1 from public.poll_votes where poll_id = p.id and voter = p_voter)
     and (select count(*) from public.poll_votes where poll_id = p.id) >= 40 then raise exception 'Компания уже собралась: 40 голосов'; end if;
  insert into public.poll_votes (poll_id, voter, name, picks) values (p.id, p_voter, p_name, v_picks)
    on conflict (poll_id, voter) do update set name = excluded.name, picks = excluded.picks, updated_at = now();
end $$;

create or replace function public.hh_poll_close(p_slug text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := public.hh_uid();
  update public.polls set closed_at = coalesce(closed_at, now()) where slug = p_slug and owner_id = v_uid;
  if not found then raise exception 'Закрыть может только автор'; end if;
end $$;

create or replace function public.hh_my_polls()
returns json language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  v_uid := public.hh_uid();
  return (select coalesce(json_agg(x), '[]'::json) from (
    select p.slug, p.title, p.created_at, p.closed_at is not null or p.closes_at < now() as closed,
           (select count(*) from public.poll_votes v where v.poll_id = p.id) as votes,
           (select json_agg(m.title order by o.pos) from public.poll_options o join public.mixes m on m.id = o.mix_id where o.poll_id = p.id) as mixes
      from public.polls p where p.owner_id = v_uid order by p.created_at desc limit 10) x);
end $$;

-- ---------------------------------------------------------------------------
-- 3. Миксы персонажей
-- ---------------------------------------------------------------------------
-- Персонаж — обычный автор в users (без входа), поэтому у него работает страница автора
create table if not exists public.crew (
  id      text primary key,
  user_id uuid not null unique references public.users(id)
);
alter table public.crew enable row level security;
revoke all on public.crew from anon, authenticated;

do $$
declare c record; v_id uuid;
begin
  for c in select * from (values
    ('akulka',  'Акулка',           'akulka',       'Любит классику и баланс. Придумывает миксы в Hookah Hub.'),
    ('zumer',   'Зумер-кулка',      'zumerkulka',   'Топит за кислое и яркое. Придумывает миксы в Hookah Hub.'),
    ('kozlina', 'Козлина',          'kozlina',      'Спорит со всеми и мешает странное. Придумывает миксы в Hookah Hub.'),
    ('vydra',   'Выдра',            'vydra',        'За свежесть, чай и лёгкость. Придумывает миксы в Hookah Hub.'),
    ('dev',     'Акулка за компом', 'akulka_coder', 'Считает миксы по оценкам каталога. Придумывает миксы в Hookah Hub.')
  ) as x(id, name, handle, bio) loop
    if exists (select 1 from public.crew where id = c.id) then continue; end if;
    insert into public.users (name, avatar_url, provider, bio, handle)
    values (c.name, 'https://hookahhub.netlify.app/crew/' || c.id || '-face.webp', 'crew', c.bio,
            case when exists (select 1 from public.users where lower(handle) = c.handle) then null else c.handle end)
    returning id into v_id;
    insert into public.crew (id, user_id) values (c.id, v_id);
  end loop;
end $$;

create table if not exists public.crew_ideas (
  id          uuid primary key default gen_random_uuid(),
  sig         text not null unique,                 -- «табак:доля+…»: одинаковые составы складываются
  crew        text not null references public.crew(id),
  name        text not null,
  ingredients jsonb not null,                       -- [{ tobacco_id, percent, role }]
  tags        text[] not null default '{}',
  created_by  uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  mix_id      uuid references public.mixes(id) on delete set null,
  hidden      boolean not null default false        -- спрятать вручную: update public.crew_ideas set hidden = true where id = '…'
);
create index if not exists crew_ideas_pool_idx on public.crew_ideas (created_at desc) where mix_id is null and not hidden;
create index if not exists crew_ideas_mix_idx on public.crew_ideas (mix_id) where mix_id is not null;

create table if not exists public.crew_idea_ratings (
  idea_id    uuid not null references public.crew_ideas(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  score      int not null check (score between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
alter table public.crew_ideas        enable row level security;
alter table public.crew_idea_ratings enable row level security;
revoke all on public.crew_ideas, public.crew_idea_ratings from anon, authenticated;

-- «Я попробовал»: оценка придуманного микса. Первая проба заводит идею, третья удачная публикует микс.
-- Имя проверяем по словарю персонажей: свободный текст под их именем не пройдёт.
create or replace function public.hh_idea_rate(p_crew text, p_name text, p_ingredients jsonb, p_score int)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid; v_sig text; v_n int; v_sum int; v_tags text[]; v_votes int; v_avg numeric; v_title text; v_k int := 1;
  i public.crew_ideas%rowtype; r record; v_score public.mix_ratings.score%type;
begin
  v_uid := public.hh_uid();
  if p_score is null or p_score not between 1 and 5 then raise exception 'Оценка от 1 до 5'; end if;
  if not exists (select 1 from public.crew where id = p_crew) then raise exception 'Неизвестный персонаж'; end if;
  if jsonb_typeof(p_ingredients) is distinct from 'array' then raise exception 'Нет состава'; end if;

  select count(*), sum((x->>'percent')::int), string_agg((x->>'tobacco_id') || ':' || (x->>'percent')::int, '+' order by x->>'tobacco_id')
    into v_n, v_sum, v_sig from jsonb_array_elements(p_ingredients) x;
  if v_n not between 2 and 4 or v_sum is distinct from 100 then raise exception 'Неверный состав'; end if;
  if exists (select 1 from jsonb_array_elements(p_ingredients) x where (x->>'percent')::int < 5) then raise exception 'Неверный состав'; end if;
  if (select count(distinct t.id) from public.tobaccos t join jsonb_array_elements(p_ingredients) x on t.id = (x->>'tobacco_id')::uuid) <> v_n then
    raise exception 'Табак не найден';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_sig));
  select * into i from public.crew_ideas where sig = v_sig;
  if not found then
    if coalesce(p_name, '') !~ '^(Ледяной|Ледяная|Мятный|Мятная|Свежий|Свежая|Пряный|Пряная|Луговой|Луговая|Кислый|Кислая|Терпкий|Терпкая|Цветочный|Цветочная|Цитрусовый|Цитрусовая|Ягодный|Ягодная|Тропический|Тропическая|Персиковый|Персиковая|Дынный|Дынная|Яблочный|Яблочная|Ананасовый|Ананасовая|Сладкий|Сладкая|Сливочный|Сливочная|Ореховый|Ореховая|Чайный|Чайная|Хмельной|Хмельная|Крепкий|Крепкая|Фруктовый|Фруктовая|Игристый|Игристая|Дерзкий|Дерзкая) (риф|волна|прибой|бухта|плавник|глубина|вайб|краш|движ|флекс|туса|рофл|бунт|упрямец|тропа|рог|выходка|обрыв|ручей|заводь|речка|родник|роса|туман|билд|релиз|патч|алгоритм|версия|бета)$' then raise exception 'Неверное название'; end if;
    if (select count(*) from public.crew_ideas where created_by = v_uid and created_at > now() - interval '1 day') >= 30 then
      raise exception 'На сегодня хватит проб';
    end if;
    select array_agg(z.tag) into v_tags from (
      select g.tag from jsonb_array_elements(p_ingredients) x join public.tobaccos t on t.id = (x->>'tobacco_id')::uuid
        cross join lateral unnest(t.taste_tags) as g(tag) group by g.tag order by sum((x->>'percent')::int) desc, g.tag limit 4) z;
    insert into public.crew_ideas (sig, crew, name, ingredients, tags, created_by)
    values (v_sig, p_crew, p_name,
            (select jsonb_agg(jsonb_build_object('tobacco_id', x.v->>'tobacco_id', 'percent', (x.v->>'percent')::int,
                     'role', case when x.v->>'role' in ('base', 'support', 'accent') then x.v->>'role' else 'support' end) order by x.n)
               from jsonb_array_elements(p_ingredients) with ordinality as x(v, n)),
            coalesce(v_tags, '{}'), v_uid)
    returning * into i;
  end if;

  insert into public.crew_idea_ratings (idea_id, user_id, score) values (i.id, v_uid, p_score)
    on conflict (idea_id, user_id) do update set score = excluded.score, updated_at = now();
  select count(*), avg(score) into v_votes, v_avg from public.crew_idea_ratings where idea_id = i.id;

  if i.mix_id is null and not i.hidden and v_votes >= 3 and v_avg >= 4 then
    v_title := i.name;
    while exists (select 1 from public.mixes m join public.crew c on c.user_id = m.author_id where c.id = i.crew and m.title = v_title) loop
      v_k := v_k + 1; v_title := i.name || ' ' || v_k;
    end loop;
    insert into public.mixes (id, author_id, title, description, taste_tags, is_published, created_at)
    select gen_random_uuid(), c.user_id, v_title, 'Микс придумал персонаж Hookah Hub, а в каталог его пустили те, кто попробовал и оценил.', i.tags, true, now()
      from public.crew c where c.id = i.crew
    returning id into i.mix_id;
    insert into public.mix_ingredients (mix_id, tobacco_id, percent, pos)
    select i.mix_id, (x.v->>'tobacco_id')::uuid, (x.v->>'percent')::numeric, x.n from jsonb_array_elements(i.ingredients) with ordinality as x(v, n);
    for r in select user_id, score from public.crew_idea_ratings where idea_id = i.id loop
      v_score := public.hh_score_label(r.score);
      insert into public.mix_ratings (mix_id, user_id, score) values (i.mix_id, r.user_id, v_score)
        on conflict (mix_id, user_id) do update set score = excluded.score;
    end loop;
    update public.crew_ideas set mix_id = i.mix_id where id = i.id;
  elsif i.mix_id is not null then
    v_score := public.hh_score_label(p_score);
    insert into public.mix_ratings (mix_id, user_id, score) values (i.mix_id, v_uid, v_score)
      on conflict (mix_id, user_id) do update set score = excluded.score;
  end if;
  return json_build_object('id', i.id, 'votes', v_votes, 'avg', round(v_avg, 2), 'mix_id', i.mix_id);
end $$;

-- Что сейчас пробуют: идеи, которым не хватает проб. Явно неудачные (две пробы и средняя ниже 3) не показываем.
create or replace function public.hh_ideas_pool(p_limit int)
returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x), '[]'::json) from (
    select i.id, i.crew, i.name, i.tags, i.created_at, s.votes, round(s.avg, 2) as avg,
           (select r.score from public.crew_idea_ratings r join public.users u on u.id = r.user_id where r.idea_id = i.id and u.auth_id = auth.uid()) as mine,
           (select json_agg(json_build_object('id', t.id, 'tobacco', t.name, 'brand', b.name, 'tags', t.taste_tags,
                                              'percent', (g.v->>'percent')::int, 'role', g.v->>'role') order by g.n)
              from jsonb_array_elements(i.ingredients) with ordinality as g(v, n)
              join public.tobaccos t on t.id = (g.v->>'tobacco_id')::uuid left join public.brands b on b.id = t.brand_id) as ing
      from public.crew_ideas i
      join lateral (select count(*) as votes, avg(score) as avg from public.crew_idea_ratings where idea_id = i.id) s on true
     where i.mix_id is null and not i.hidden and s.votes > 0 and not (s.votes >= 2 and s.avg < 3)
     order by s.votes desc, i.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100)) x
$$;

-- ---------------------------------------------------------------------------
-- Права: личное — только после входа; смотреть голосование и голосовать может гость
-- ---------------------------------------------------------------------------
revoke all on function public.hh_state_get(), public.hh_state_put(text, jsonb, int), public.hh_poll_create(text, uuid[]), public.hh_poll_close(text),
  public.hh_my_polls(), public.hh_idea_rate(text, text, jsonb, int), public.hh_poll_get(text, text), public.hh_poll_vote(text, text, text, int[]),
  public.hh_ideas_pool(int) from public, anon;
grant execute on function public.hh_state_get(), public.hh_state_put(text, jsonb, int), public.hh_poll_create(text, uuid[]), public.hh_poll_close(text),
  public.hh_my_polls(), public.hh_idea_rate(text, text, jsonb, int) to authenticated;
grant execute on function public.hh_poll_get(text, text), public.hh_poll_vote(text, text, text, int[]), public.hh_ideas_pool(int) to anon, authenticated;

-- PostgREST сразу увидит новые функции
notify pgrst, 'reload schema';

-- Проверка: должно вернуться 5 персонажей и 9 функций
select (select count(*) from public.crew) as crew,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname in ('hh_state_get','hh_state_put','hh_poll_create','hh_poll_get','hh_poll_vote','hh_poll_close','hh_my_polls','hh_idea_rate','hh_ideas_pool')) as functions;
