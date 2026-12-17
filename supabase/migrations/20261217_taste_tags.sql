-- =============================================================================
-- Hookah Hub 1.2 — новые вкусы: персиковый, дынный, сливочный, ореховый, чай и кофе, алкогольный, терпкий, холодок
-- Идемпотентно: повторный запуск ничего не меняет. Запуск: SQL Editor → вставить → Run.
--
-- Что делает:
--   1. Сохраняет прежние теги в hh_admin.taste_tags_backup_20261217 (один раз, для отката).
--   2. Размечает табаки по названию и нотам из описания («Вкус: <ноты>. …», берём только ноты).
--   3. Обновляет миксы каталога (автор «Hookah Hub») по их табакам. Миксы пользователей не трогает.
--
-- Общий тег уступает точному: «фруктовый» → «персиковый»/«дынный», «напиток» → «чай и кофе»/«алкогольный».
-- Откат — в конце файла.
-- =============================================================================

create schema if not exists hh_admin;
create table if not exists hh_admin.taste_tags_backup_20261217 (
  kind text not null, id uuid not null, tags text[], saved_at timestamptz not null default now(),
  primary key (kind, id)
);
alter table hh_admin.taste_tags_backup_20261217 enable row level security;
insert into hh_admin.taste_tags_backup_20261217 (kind, id, tags)
  select 'tobacco', id, taste_tags from public.tobaccos
  union all
  select 'mix', id, taste_tags from public.mixes
on conflict do nothing;

-- Правила: регулярка → тег. txt — название и ноты в нижнем регистре.
create or replace function hh_admin.taste_tags_for(p_name text, p_descr text, p_tags text[])
returns text[] language sql immutable as $$
  with x as (
    select lower(coalesce(p_name, '') || ' ; ' || split_part(coalesce(p_descr, ''), '.', 1)) as txt,
           coalesce(p_tags, '{}') as old
  ),
  hit as (
    select r.ord, r.tag from x, (values
      (1, 'персиковый',  '(персик|абрикос|нектарин|\mслив[аыу]\M|\mсливой\M|чернослив|peach|apricot|nectarine|\mplums?\M)'),
      (2, 'дынный',      '(арбуз|\mдын|melon)'),
      (3, 'сливочный',   '(сливк|сливоч|йогурт|молок|молоч|морожен|пломбир|ванил|\mкрем(а|ом|ы|овый|-?брюле)?\M|ласси|yogh?urt|\mcream|\mmilk|vanilla|ice ?cream|\mlassi\M)'),
      (4, 'ореховый',    '(орех|миндал|фундук|фисташ|арахис|кокос|\mnuts?\M|almond|hazelnut|pistach|peanut|walnut|coconut)'),
      (5, 'чай и кофе',  '(\mча[йяею]\M|\mчаем\M|\mчайн|кофе|капучин|\mлатте\M|эспрессо|каркаде|\mteas?\M|coffee|espresso|cappuccino|\mlatte\M|matcha|матча)'),
      (6, 'алкогольный', '(\mром(а|ом)?\M|виски|коньяк|\mвин(о|а|ом)\M|глинтвейн|шампан|лик[её]р|\mджин(а|ом)?\M|текил|\mпив(о|а|ом)\M|мохито|мартини|апероль|\mrum\M|whisk|cognac|\mwine\M|champagne|\mgin\M|tequila|mojito|martini|aperol)'),
      (7, 'терпкий',     '(терпк|горьк|вяжущ|гранат|грейпфрут|хурм|кофе|эспрессо|ч[её]рный чай|т[её]мн(ый|ого|ым) шоколад|pomegranate|grapefruit|persimmon|coffee|espresso|black tea|dark choc|bitter)'),
      (8, 'холодок',     '(\mл[её]д\M|\mледян|\mльд|холод|охлажд|ментол|menthol|\mice\M|\miced\M|\micy\M|frost|frozen|\mcool)')
    ) as r(ord, tag, re) where x.txt ~ r.re
  ),
  merged as (
    -- сначала точные вкусы, потом прежние теги, в конце ощущения
    select tag, min(p) as p from (
      select tag, ord as p from hit where ord <= 6
      union all
      select t, 10 + n from x, unnest(x.old) with ordinality as o(t, n)
        where not (t = 'фруктовый' and exists (select 1 from hit where tag in ('персиковый', 'дынный')))
          and not (t = 'напиток'   and exists (select 1 from hit where tag in ('чай и кофе', 'алкогольный')))
      union all
      select tag, 30 + ord from hit where ord > 6
    ) q group by tag
  )
  select coalesce(array_agg(tag order by p), '{}') from (select tag, p from merged order by p limit 5) z
$$;

update public.tobaccos t set taste_tags = n.tags
  from (select id, hh_admin.taste_tags_for(name, description, taste_tags) as tags from public.tobaccos) n
 where n.id = t.id and n.tags is distinct from coalesce(t.taste_tags, '{}')
   -- порядок тегов не важен: сравниваем состав, чтобы повторный запуск был пустым
   and not (n.tags <@ coalesce(t.taste_tags, '{}') and coalesce(t.taste_tags, '{}') <@ n.tags);

-- Миксы каталога: новый тег получает микс, где табаков с этим тегом от 25%
with share as (
  select mi.mix_id, g.tag, sum(mi.percent) as pct
    from public.mix_ingredients mi
    join public.tobaccos t on t.id = mi.tobacco_id
    cross join lateral unnest(t.taste_tags) as g(tag)
   where g.tag in ('персиковый', 'дынный', 'сливочный', 'ореховый', 'чай и кофе', 'алкогольный', 'терпкий', 'холодок')
   group by 1, 2 having sum(mi.percent) >= 25
), add as (
  select mix_id, array_agg(tag order by pct desc, tag) as tags from share group by 1
), calc as (
  select m.id, (select array_agg(tag order by p) from (
      select tag, min(p) as p from (
        select a1.tag, a1.n + case when a1.tag in ('терпкий', 'холодок') then 30 else 0 end as p from unnest(a.tags) with ordinality as a1(tag, n)
        union all
        select o.t, 10 + o.n from unnest(coalesce(m.taste_tags, '{}')) with ordinality as o(t, n)
         where not (o.t = 'фруктовый' and a.tags && array['персиковый', 'дынный'])
           and not (o.t = 'напиток' and a.tags && array['чай и кофе', 'алкогольный'])
      ) q group by tag order by min(p) limit 5) z) as tags
    from public.mixes m join add a on a.mix_id = m.id
   where m.author_id in (select id from public.users where name = 'Hookah Hub')
)
update public.mixes m set taste_tags = c.tags
  from calc c
 where c.id = m.id and c.tags is not null
   and not (c.tags <@ coalesce(m.taste_tags, '{}') and coalesce(m.taste_tags, '{}') <@ c.tags);

-- Проверка: сколько табаков получил каждый новый тег
select g.tag, count(*) as tobaccos
  from public.tobaccos t cross join lateral unnest(t.taste_tags) as g(tag)
 where g.tag in ('персиковый', 'дынный', 'сливочный', 'ореховый', 'чай и кофе', 'алкогольный', 'терпкий', 'холодок')
 group by 1 order by 2 desc;

-- Откат (выполнить отдельно, если разметка не понравится):
--   update public.tobaccos t set taste_tags = b.tags from hh_admin.taste_tags_backup_20261217 b where b.kind = 'tobacco' and b.id = t.id;
--   update public.mixes    m set taste_tags = b.tags from hh_admin.taste_tags_backup_20261217 b where b.kind = 'mix'     and b.id = m.id;
