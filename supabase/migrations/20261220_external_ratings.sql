-- Внешние оценки: отдельно от оценок пользователей, источник клиентам не отдаётся.
-- Без своих оценок avg_score равен внешнему баллу, со своими — взвешенное среднее.
-- excellent..notgood остаются только своими. Повторный запуск безопасен.
create table if not exists public.tobacco_external_ratings (
  tobacco_id    uuid primary key references public.tobaccos(id) on delete cascade,
  rating        numeric(3,2) not null check (rating between 1 and 5),
  ratings_count int not null check (ratings_count > 0),
  reviews_count int,
  source_url    text,
  checked_at    date
);
alter table public.tobacco_external_ratings enable row level security;
revoke all on public.tobacco_external_ratings from anon, authenticated;

create or replace view public.tobaccos_api with (security_invoker = false) as
select t.id, t.name, t.image_url as cover_url, t.taste_tags as tags, b.name as brand_name, t.created_at,
       c.votes, s.excellent, s.good, s.ok, s.bad, s.notgood, c.avg_score,
       t.description, l.name as line_name,
       coalesce(s.votes, 0) as own_votes,
       coalesce(e.ratings_count, 0) as ext_votes,
       -- порядок «Лучшие»: взвешенный рейтинг, как в src/lib/rating.js
       case when c.votes >= 3 or e.tobacco_id is not null
            then (c.votes * c.avg_score + 5 * 3.8) / (c.votes + 5) end as sort_score
  from public.tobaccos t
  left join public.brands b on b.id = t.brand_id
  left join public.lines l on l.id = t.line_id
  left join public.tobacco_rating_stats s on s.tobacco_id = t.id
  left join public.tobacco_external_ratings e on e.tobacco_id = t.id
 cross join lateral (
   select coalesce(s.votes, 0) + coalesce(e.ratings_count, 0) as votes,
          round((coalesce(s.avg_score * s.votes, 0) + coalesce(e.rating * e.ratings_count, 0))
                / nullif(coalesce(s.votes, 0) + coalesce(e.ratings_count, 0), 0), 2) as avg_score
 ) c;
