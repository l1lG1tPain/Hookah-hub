-- =============================================================================
-- Hookah Hub — редактирование своего микса
-- Идемпотентно. Запуск: SQL Editor → вставить → Run.
-- =============================================================================

-- Правка своего микса: меняются название, описание, вкусы и состав.
-- Оценки, избранное, фото, ссылка и дата создания не трогаются.
-- p_ingredients: как в hh_create_mix
create or replace function public.hh_update_mix(p_id uuid, p_title text, p_description text, p_tags text[], p_ingredients jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid;
  v_sum  numeric;
  v_n    int;
  e      record;
begin
  v_uid := public.hh_uid();
  -- блокируем строку, чтобы две одновременные правки не смешали состав
  perform 1 from public.mixes where id = p_id and author_id = v_uid for update;
  if not found then raise exception 'Это не ваш микс'; end if;

  p_title := btrim(coalesce(p_title, ''));
  p_description := nullif(btrim(coalesce(p_description, '')), '');

  if length(p_title) < 2 or length(p_title) > 60 then raise exception 'Название: от 2 до 60 символов'; end if;
  if p_description is not null and length(p_description) > 1000 then raise exception 'Описание слишком длинное'; end if;
  if jsonb_typeof(p_ingredients) is distinct from 'array' then raise exception 'Нет состава'; end if;

  v_n := jsonb_array_length(p_ingredients);
  if v_n < 1 or v_n > 6 then raise exception 'В миксе от 1 до 6 табаков'; end if;

  select sum((x->>'percent')::numeric) into v_sum from jsonb_array_elements(p_ingredients) x;
  if v_sum is distinct from 100 then raise exception 'Сумма процентов должна быть 100'; end if;

  update public.mixes set
    title = p_title,
    description = p_description,
    taste_tags = (select coalesce(array_agg(distinct t), '{}') from unnest(coalesce(p_tags, '{}')) t where length(t) between 2 and 20),
    updated_at = now()
  where id = p_id;

  -- состав заменяется целиком; ошибка ниже откатывает всю правку
  delete from public.mix_ingredients where mix_id = p_id;

  for e in select x.val, x.ord from jsonb_array_elements(p_ingredients) with ordinality as x(val, ord) loop
    if coalesce((e.val->>'percent')::numeric, 0) <= 0 then raise exception 'Процент должен быть больше нуля'; end if;
    if e.val ? 'tobacco_id' and nullif(e.val->>'tobacco_id', '') is not null then
      if not exists (select 1 from public.tobaccos where id = (e.val->>'tobacco_id')::uuid) then
        raise exception 'Табак не найден';
      end if;
      insert into public.mix_ingredients (mix_id, tobacco_id, percent, pos)
      values (p_id, (e.val->>'tobacco_id')::uuid, (e.val->>'percent')::numeric, e.ord);
    else
      if length(btrim(coalesce(e.val->>'custom_title', ''))) < 2 then raise exception 'Укажите название табака'; end if;
      insert into public.mix_ingredients (mix_id, custom_title, percent, pos)
      values (p_id, left(btrim(e.val->>'custom_title'), 60), (e.val->>'percent')::numeric, e.ord);
    end if;
  end loop;
end $$;

revoke all on function public.hh_update_mix(uuid, text, text, text[], jsonb) from public, anon;
grant execute on function public.hh_update_mix(uuid, text, text, text[], jsonb) to authenticated;
