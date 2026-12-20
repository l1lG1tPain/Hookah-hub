// Единый слой данных: каталог читается напрямую из Supabase (anon key),
// личные действия — через RPC с проверкой auth.uid() в базе.
import { supabase, DEMO } from './supabase.js';
import { demoMixes, demoTobaccos } from './demo.js';
import { sortTop } from './rating.js';
import { normVenueLinks } from './links.js';

/* ---------------- нормализация ---------------- */
const SCORE_KEYS = { 5: 'excellent', 4: 'good', 3: 'ok', 2: 'bad', 1: 'notgood' };

function distFrom(row) {
    if (!row) return null;
    const d = {};
    let any = false;
    for (const [n, k] of Object.entries(SCORE_KEYS)) {
        const v = row[k] ?? row[`score${n}`];
        if (v != null) any = true;
        d[n] = Number(v) || 0;
    }
    return any ? d : null;
}
function avgFromDist(d) {
    if (!d) return null;
    let s = 0, c = 0;
    for (const [n, v] of Object.entries(d)) { s += n * v; c += v; }
    return c ? s / c : null;
}

const normMix = (x) => ({
    type: 'mix',
    id: x.id,
    name: x.title ?? x.name,
    cover_url: x.image_url ?? x.cover_url ?? null,
    tags: x.taste_tags ?? x.tags ?? [],
    description: x.description || '',
    votes: Number(x.votes) || 0,
    avg_score: x.avg_score != null ? Number(x.avg_score) : null,
    created_at: x.created_at,
    author_id: x.author_id ?? null,
    dist: distFrom(x),
});

const normTobacco = (x) => ({
    type: 'tobacco',
    id: x.id,
    name: x.name,
    cover_url: x.cover_url ?? x.image_url ?? null,
    brand_name: x.brand_name || '',
    line_name: x.line_name || '',
    description: x.description || '',
    tags: x.tags ?? [],
    votes: Number(x.votes) || 0,
    avg_score: x.avg_score != null ? Number(x.avg_score) : null,
    created_at: x.created_at,
    dist: distFrom(x),
    own_votes: Number(x.own_votes ?? x.votes) || 0,
    ext_votes: Number(x.ext_votes) || 0,
});

/* ---------------- каталог ---------------- */
// «Лучшие» пересортировываются на клиенте, поэтому первые TOP_WINDOW берём одним окном, дальше — порядок базы
const TOP_WINDOW = 300;
const withTotal = (items, total) => Object.assign(items, { total });

/** Страница выборки [offset, offset+limit); .total — сколько всего подходит под фильтр */
async function fetchPage(r, norm, sort, offset, limit) {
    const windowed = sort === 'top' && offset < TOP_WINDOW;
    // id в конце: у залитых пачкой записей одинаковый created_at, без него страницы пересекаются
    r = r.order('id');
    const { data, error, count } = await (windowed ? r.range(0, Math.max(TOP_WINDOW, offset + limit) - 1) : r.range(offset, offset + limit - 1));
    if (error) throw error;
    const out = data.map(norm);
    return withTotal(windowed ? sortTop(out).slice(offset, offset + limit) : out, count ?? out.length);
}
const escLike = (s) => s.replace(/[,()]/g, ' ').replace(/[%_\\]/g, (m) => '\\' + m);

const demoUserMixes = () => { try { return JSON.parse(localStorage.getItem('hh-demo-mymixes')) || []; } catch { return []; } };
const demoAllMixes = () => [...demoUserMixes(), ...demoMixes];

export async function listMixes({ q = '', tags = [], sort = 'new', limit = 60, offset = 0, author = null } = {}) {
    if (DEMO) {
        let all = demoAllMixes().map(normMix);
        if (author) all = all.filter((m) => m.author_id === author);
        const found = demoFilter(all, { q, tags, sort });
        return withTotal(found.slice(offset, offset + limit), found.length);
    }
    let r = supabase.from('mixes_with_stats').select('*', { count: 'exact' }).eq('is_published', true);
    if (author) r = r.eq('author_id', author);
    if (q) r = r.ilike('title', `%${escLike(q)}%`);
    if (tags.length) r = r.contains('taste_tags', tags);
    r = sort === 'top'
        ? r.order('avg_score', { ascending: false, nullsFirst: false }).order('votes', { ascending: false })
        : sort === 'popular'
            ? r.order('votes', { ascending: false }).order('avg_score', { ascending: false, nullsFirst: false })
            : r.order('created_at', { ascending: false });
    return fetchPage(r, normMix, sort, offset, limit);
}

export async function listTobaccos({ q = '', tags = [], brands = [], sort = 'new', limit = 60, offset = 0 } = {}) {
    if (DEMO) {
        let items = demoTobaccos.map(normTobacco);
        if (brands.length) items = items.filter((x) => brands.includes(x.brand_name));
        const found = demoFilter(items, { q, tags, sort });
        return withTotal(found.slice(offset, offset + limit), found.length);
    }
    let r = supabase.from('tobaccos_api').select('*', { count: 'exact' });
    if (q) r = r.or(`name.ilike.%${escLike(q)}%,brand_name.ilike.%${escLike(q)}%`);
    if (brands.length) r = r.in('brand_name', brands);
    if (tags.length) r = r.contains('tags', tags);
    r = sort === 'top'
        ? r.order('sort_score', { ascending: false, nullsFirst: false }).order('votes', { ascending: false })
        : sort === 'popular'
            ? r.order('votes', { ascending: false })
            : r.order('created_at', { ascending: false });
    return fetchPage(r, normTobacco, sort, offset, limit);
}

export async function listBrands() {
    if (DEMO) return [...new Set(demoTobaccos.map((t) => t.brand_name))].sort();
    // бренды из справочника: перебор табаков упирался бы в лимит PostgREST (1000 строк)
    const { data, error } = await supabase.from('brands').select('name').order('name');
    if (error) return [];
    return [...new Set(data.map((x) => x.name).filter(Boolean))];
}

export async function getMix(id) {
    if (DEMO) {
        const m = demoAllMixes().find((x) => x.id === id);
        if (!m) return null;
        return { ...normMix(m), ingredients: await withTags(m.ingredients) };
    }
    const [{ data: m, error }, { data: ing }, { data: agg }] = await Promise.all([
        supabase.from('mixes_with_stats').select('*').eq('id', id).maybeSingle(),
        supabase.from('mix_ingredients_api').select('brand,tobacco,percent,pos,custom_title').eq('mix_id', id).order('pos'),
        supabase.rpc('hh_mix_distribution', { p_mix_id: id }),
    ]);
    if (error) throw error;
    if (!m || m.is_published === false) return null;
    const mix = normMix(m);
    mix.dist = distFrom(agg) || mix.dist;
    if (mix.dist && mix.avg_score == null) mix.avg_score = avgFromDist(mix.dist);
    mix.ingredients = await withTags((ing || []).map((r) => ({
        brand: r.brand, tobacco: r.tobacco ?? r.custom_title ?? '—', percent: Number(r.percent) || 0,
    })));
    return mix;
}

export async function getTobacco(id) {
    if (DEMO) {
        const t = demoTobaccos.find((x) => x.id === id);
        return t ? normTobacco(t) : null;
    }
    const { data, error } = await supabase.from('tobaccos_api').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    return data ? normTobacco(data) : null;
}

export async function getItemsByIds(type, ids) {
    if (!ids.length) return [];
    if (DEMO) {
        const src = type === 'mix' ? demoAllMixes().map(normMix) : demoTobaccos.map(normTobacco);
        return ids.map((id) => src.find((x) => x.id === id)).filter(Boolean);
    }
    const table = type === 'mix' ? 'mixes_with_stats' : 'tobaccos_api';
    const { data, error } = await supabase.from(table).select('*').in('id', ids);
    if (error) throw error;
    const norm = type === 'mix' ? normMix : normTobacco;
    const map = new Map(data.map((x) => [String(x.id), norm(x)]));
    return ids.map((id) => map.get(String(id))).filter(Boolean);
}

function demoFilter(items, { q, tags, sort }) {
    const ql = q.toLowerCase();
    let r = items.filter((x) =>
        (!ql || x.name.toLowerCase().includes(ql) || (x.brand_name || '').toLowerCase().includes(ql)) &&
        tags.every((t) => x.tags.includes(t)));
    if (sort === 'top') r = sortTop(r);
    else if (sort === 'popular') r.sort((a, b) => b.votes - a.votes);
    else r.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return r;
}

/* ---------------- личное (нужна авторизация) ---------------- */
const demoLS = {
    get: (k, d) => { try { return JSON.parse(localStorage.getItem('hh-demo-' + k)) ?? d; } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem('hh-demo-' + k, JSON.stringify(v)); } catch {} },
};

async function rpc(name, args) {
    const { data, error } = await supabase.rpc(name, args);
    if (error) throw error;
    return data;
}

export async function fetchMe() {
    if (DEMO) {
        const u = demoLS.get('user', null);
        if (!u) return null;
        return { ...u, favorites: demoLS.get('favs', []).length, ratings: Object.keys(demoLS.get('ratings', {})).length, mixes: demoUserMixes().length };
    }
    return rpc('hh_me');
}

export async function updateName(name) {
    if (DEMO) { demoLS.set('user', { ...demoLS.get('user', {}), name }); return; }
    return rpc('hh_update_name', { p_name: name });
}

export async function setProfile(handle, bio) {
    if (DEMO) { demoLS.set('user', { ...demoLS.get('user', {}), handle: handle || null, bio: bio || null }); return; }
    return rpc('hh_set_profile', { p_handle: handle, p_bio: bio });
}

export async function clearProfile() {
    if (DEMO) { demoLS.set('user', { ...demoLS.get('user', {}), handle: null, bio: null }); return; }
    return rpc('hh_clear_profile');
}

export async function getAuthorByHandle(handle) {
    if (DEMO) {
        const u = demoLS.get('user', null);
        return u && u.handle && u.handle.toLowerCase() === String(handle).toLowerCase() ? getAuthor(u.id).then((a) => ({ ...a, handle: u.handle, bio: u.bio })) : null;
    }
    const { data, error } = await supabase.rpc('hh_author_by_handle', { p_handle: handle });
    if (error) throw error;
    return data;
}

export async function myFavorites() {
    if (DEMO) return demoLS.get('favs', []);
    return (await rpc('hh_my_favorites')) || [];
}

export async function toggleFavorite(type, id) {
    if (DEMO) {
        const favs = demoLS.get('favs', []);
        const i = favs.findIndex((f) => f.item_type === type && f.item_id === id);
        if (i >= 0) favs.splice(i, 1); else favs.unshift({ item_type: type, item_id: id, created_at: new Date().toISOString() });
        demoLS.set('favs', favs);
        return i < 0;
    }
    return rpc('hh_toggle_favorite', { p_type: type, p_item_id: String(id) });
}

export async function rate(type, id, score) {
    if (DEMO) { const r = demoLS.get('ratings', {}); r[`${type}:${id}`] = score; demoLS.set('ratings', r); return; }
    return rpc('hh_rate', { p_type: type, p_item_id: String(id), p_score: score });
}

export async function myRatings() {
    if (DEMO) {
        return Object.entries(demoLS.get('ratings', {})).map(([k, score]) => {
            const [item_type, item_id] = k.split(':');
            return { item_type, item_id, score };
        });
    }
    return (await rpc('hh_my_ratings')) || [];
}

export const demoAuth = {
    signIn(provider) {
        demoLS.set('user', {
            id: '00000000-demo-0000-0000-00000000a1b2', short: '00a1b2', name: 'Гость Демо',
            avatar_url: null, provider, email: provider === 'email' ? 'demo@example.com' : null,
            created_at: new Date().toISOString(),
        });
    },
    signOut() { demoLS.set('user', null); },
};

/** Миксы, в составе которых есть этот табак */
export async function mixesWithTobacco(name, brand) {
    if (DEMO) {
        return demoMixes.filter((m) => m.ingredients.some((i) => i.tobacco === name && (!brand || i.brand === brand))).map(normMix);
    }
    let r = supabase.from('mix_ingredients_api').select('mix_id').eq('tobacco', name);
    if (brand) r = r.eq('brand', brand);
    const { data, error } = await r.limit(30);
    if (error || !data?.length) return [];
    const ids = [...new Set(data.map((x) => x.mix_id))];
    const { data: mx } = await supabase.from('mixes_with_stats').select('*').in('id', ids).eq('is_published', true);
    return (mx || []).map(normMix).sort((a, b) => (b.avg_score ?? 0) - (a.avg_score ?? 0));
}


/* ---------------- авторы и свои миксы ---------------- */
export async function getAuthor(id) {
    if (DEMO) {
        const u = demoLS.get('user', null);
        if (u && u.id === id) return { id, name: u.name, handle: u.handle || null, bio: u.bio || null, avatar_url: null, created_at: u.created_at, mixes: demoUserMixes().length };
        return { id, name: 'Hookah Hub', avatar_url: null, created_at: null, mixes: demoMixes.length };
    }
    const { data, error } = await supabase.rpc('hh_author', { p_id: id });
    if (error) throw error;
    return data;
}

export async function authorsByIds(ids) {
    const uniq = [...new Set(ids.filter(Boolean))];
    if (!uniq.length) return new Map();
    if (DEMO) return new Map(await Promise.all(uniq.map(async (id) => [id, await getAuthor(id)])));
    const { data } = await supabase.rpc('hh_authors', { p_ids: uniq });
    return new Map((data || []).map((a) => [a.id, a]));
}

/** Все табаки для выбора в конструкторе микса */
export async function listAllTobaccos() {
    if (DEMO) return demoTobaccos.map(normTobacco);
    // PostgREST отдаёт максимум 1000 строк за запрос — забираем постранично
    const PAGE = 1000, out = [];
    for (let from = 0; from < 20000; from += PAGE) {
        const { data, error } = await supabase.from('tobaccos_api').select('id,name,brand_name,tags,votes,avg_score')
            .order('brand_name').order('name').order('id').range(from, from + PAGE - 1);
        if (error) throw error;
        out.push(...data);
        if (data.length < PAGE) break;
    }
    return out.map((x) => ({ id: x.id, name: x.name, brand_name: x.brand_name || '', tags: x.tags || [], votes: Number(x.votes) || 0, avg_score: x.avg_score == null ? null : Number(x.avg_score) }));
}

/** Вкусы табаков по паре «бренд + название»: нужны для цвета чаши и «Характера» */
const tagCache = new Map();
export async function withTags(rows) {
    const k = (r) => `${r.brand}|${r.tobacco}`;
    const need = [...new Set(rows.filter((r) => r.brand && r.tobacco && !tagCache.has(k(r))).map((r) => r.tobacco))];
    if (need.length) {
        if (DEMO) demoTobaccos.forEach((t) => tagCache.set(`${t.brand_name}|${t.name}`, { tags: t.tags, description: t.description }));
        else {
            for (let i = 0; i < need.length; i += 60) {
                const { data, error } = await supabase.from('tobaccos_api').select('name,brand_name,tags,description').in('name', need.slice(i, i + 60));
                if (error) break; // цвет подберётся по названию
                data.forEach((t) => tagCache.set(`${t.brand_name}|${t.name}`, { tags: t.tags || [], description: t.description || '' }));
            }
        }
    }
    return rows.map((r) => ({ ...r, ...(tagCache.get(k(r)) || { tags: [] }) }));
}

/** Состав нескольких миксов сразу: Map(id → ингредиенты с вкусами). Для чаш в списках */
export async function ingredientsFor(ids) {
    let rows = [];
    if (DEMO) {
        const want = new Set(ids.map(String));
        rows = demoAllMixes().filter((m) => want.has(String(m.id))).flatMap((m) => m.ingredients.map((i) => ({ ...i, mix_id: m.id })));
    } else {
        for (let i = 0; i < ids.length; i += 60) {
            const { data, error } = await supabase.from('mix_ingredients_api').select('mix_id,brand,tobacco,custom_title,percent,pos')
                .in('mix_id', ids.slice(i, i + 60)).order('mix_id').order('pos');
            if (error) throw error;
            rows.push(...data);
        }
    }
    const out = new Map();
    for (const r of await withTags(rows)) {
        const id = String(r.mix_id);
        if (!out.has(id)) out.set(id, []);
        out.get(id).push({ brand: r.brand, tobacco: r.tobacco ?? r.custom_title ?? '—', percent: Number(r.percent) || 0, tags: r.tags, description: r.description });
    }
    return out;
}

/** Похожие табаки: общий вкус, без самого табака. [{...табак, match: 0..100}] */
export async function similarTobaccos(t, limit = 4) {
    const tags = t.tags || [];
    if (!tags.length) return [];
    let items;
    if (DEMO) items = demoTobaccos.map(normTobacco).filter((x) => x.tags.some((g) => tags.includes(g)));
    else {
        const { data, error } = await supabase.from('tobaccos_api').select('*').overlaps('tags', tags)
            .order('votes', { ascending: false }).limit(200);
        if (error) return [];
        items = data.map(normTobacco);
    }
    return items.filter((x) => String(x.id) !== String(t.id)).map((x) => {
        const common = x.tags.filter((g) => tags.includes(g)).length;
        return { ...x, match: Math.round((200 * common) / (x.tags.length + tags.length)) };
    }).sort((a, b) => b.match - a.match || (b.avg_score ?? 0) - (a.avg_score ?? 0)).slice(0, limit);
}

/** Ингредиенты всех миксов — для подбора по «Моей полке» */
export async function listMixIngredients() {
    if (DEMO) return demoAllMixes().flatMap((m) => m.ingredients.map((i) => ({ ...i, mix_id: m.id })));
    // постранично: PostgREST отдаёт максимум 1000 строк
    const PAGE = 1000, out = [];
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase.from('mix_ingredients_api').select('mix_id,brand,tobacco,custom_title,pos')
            .order('mix_id').order('pos').range(from, from + PAGE - 1);
        if (error) throw error;
        out.push(...data);
        if (data.length < PAGE) return out;
    }
}

/** Опубликованные миксы по списку id; порциями, чтобы не упереться в длину адреса */
export async function getPublishedMixes(ids) {
    if (DEMO) return getItemsByIds('mix', ids);
    const CHUNK = 100, parts = [];
    for (let i = 0; i < ids.length; i += CHUNK) parts.push(ids.slice(i, i + CHUNK));
    const res = await Promise.all(parts.map((p) => supabase.from('mixes_with_stats').select('*').in('id', p).eq('is_published', true)));
    return res.flatMap(({ data, error }) => { if (error) throw error; return data.map(normMix); });
}

const demoIngredients = (list) => list.map((i, pos) => {
    const t = demoTobaccos.find((x) => x.id === i.tobacco_id);
    return { brand: t?.brand_name || null, tobacco: t?.name || i.custom_title, percent: i.percent, pos };
});

/** ingredients: [{ tobacco_id?, custom_title?, percent }] */
export async function createMix({ title, description, tags, ingredients }) {
    if (DEMO) {
        const u = demoLS.get('user', {});
        const id = 'u' + Date.now().toString(36);
        const mix = {
            id, title, image_url: null, taste_tags: tags, description, is_published: true,
            created_at: new Date().toISOString(), author_id: u.id,
            ingredients: demoIngredients(ingredients),
            votes: 0, avg_score: null,
        };
        localStorage.setItem('hh-demo-mymixes', JSON.stringify([mix, ...demoUserMixes()]));
        return id;
    }
    return rpc('hh_create_mix', { p_title: title, p_description: description, p_tags: tags, p_ingredients: ingredients });
}

/** Правка своего микса: id, оценки, избранное и фото остаются */
export async function updateMix(id, { title, description, tags, ingredients }) {
    if (DEMO) {
        const uid = demoLS.get('user', {}).id;
        const mixes = demoUserMixes();
        const i = mixes.findIndex((m) => m.id === id && m.author_id === uid);
        if (i < 0) throw new Error('Это не ваш микс');
        mixes[i] = { ...mixes[i], title, description, taste_tags: tags, ingredients: demoIngredients(ingredients), updated_at: new Date().toISOString() };
        localStorage.setItem('hh-demo-mymixes', JSON.stringify(mixes));
        return;
    }
    return rpc('hh_update_mix', { p_id: id, p_title: title, p_description: description, p_tags: tags, p_ingredients: ingredients });
}

export async function deleteMix(id) {
    if (DEMO) { localStorage.setItem('hh-demo-mymixes', JSON.stringify(demoUserMixes().filter((m) => m.id !== id))); return; }
    return rpc('hh_delete_mix', { p_id: id });
}

/* ---------------- свои бренды и табаки, картинки ---------------- */
const demoOff = () => { throw new Error('В демо-режиме недоступно'); };

export async function listBrandsFull() {
    if (DEMO) return [...new Set(demoTobaccos.map((t) => t.brand_name))].sort().map((n) => ({ id: n, name: n }));
    const { data, error } = await supabase.from('brands').select('id,name').order('name');
    if (error) throw error;
    return data;
}
export const createBrand = (name) => (DEMO ? demoOff() : rpc('hh_create_brand', { p_name: name }));
export const createTobacco = ({ brandId, name, line, tags, description }) => (DEMO ? demoOff()
    : rpc('hh_create_tobacco', { p_brand_id: brandId, p_name: name, p_line: line || null, p_tags: tags || [], p_description: description || null }));
export const deleteTobacco = (id) => (DEMO ? demoOff() : rpc('hh_delete_tobacco', { p_id: id }));

/** Загружает уже сжатый файл в корзину user-images/<auth uid>/… и привязывает к миксу/табаку */
export async function attachImage(type, id, { blob, type: mime, ext }) {
    if (DEMO) demoOff();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Войдите, чтобы загружать фото');
    const path = `${session.user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('user-images').upload(path, blob, { contentType: mime, cacheControl: '31536000', upsert: false });
    if (error) throw new Error(/exceed|size|large/i.test(error.message) ? 'Фото слишком большое' : 'Не удалось загрузить фото');
    const { data } = supabase.storage.from('user-images').getPublicUrl(path);
    await rpc('hh_set_image', { p_type: type, p_id: id, p_url: data.publicUrl });
    return data.publicUrl;
}

/** Убрать свою аватарку (вернутся инициалы) */
export const clearAvatar = () => (DEMO ? demoOff() : rpc('hh_set_image', { p_type: 'avatar', p_id: null, p_url: null }));

/* ---------------- заведения (B2B) ---------------- */
const demoVenues = () => demoLS.get('venues', []);
const saveDemoVenues = (v) => demoLS.set('venues', v);
const venueMix = (x) => ({ ...normMix(x), note: x.note || '' });

export async function getVenue(slug) {
    const s = String(slug || '').toLowerCase();
    if (DEMO) {
        const v = demoVenues().find((x) => x.slug === s && !x.archived);
        if (!v) return null;
        const all = new Map((await listMixes({ limit: 300 })).map((m) => [m.id, m]));
        return { ...v, mixes: v.menu.map((e) => all.get(e.id) && { ...all.get(e.id), note: e.note }).filter(Boolean) };
    }
    const { data, error } = await supabase.rpc('hh_venue_by_slug', { p_slug: s });
    if (error) throw error;
    return data ? { ...data, mixes: (data.mixes || []).map(venueMix) } : null;
}

export async function myVenues() {
    if (DEMO) return demoVenues().filter((v) => !v.archived).map((v) => ({ ...v, role: 'owner', mixes: v.menu.length }));
    return (await rpc('hh_my_venues')) || [];
}

export async function createVenue({ slug, name, city, description, ...links }) {
    const l = normVenueLinks(links);
    if (DEMO) {
        const list = demoVenues(), s = slug.toLowerCase();
        if (list.some((v) => v.slug === s)) throw new Error('Этот адрес уже занят');
        const v = { id: crypto.randomUUID(), slug: s, name, city: city || null, description: description || null, logo_url: null, verified: false, menu: [], ...l };
        saveDemoVenues([...list, v]); return v;
    }
    return rpc('hh_venue_create', {
        p_slug: slug, p_name: name, p_city: city || null, p_description: description || null,
        p_instagram: l.instagram, p_website: l.website, p_facebook: l.facebook, p_telegram: l.telegram, p_address: l.address,
    });
}

export async function updateVenue(id, { slug, name, city, description, ...links }) {
    const l = normVenueLinks(links);
    if (DEMO) {
        saveDemoVenues(demoVenues().map((v) => (v.id === id ? { ...v, slug: slug.toLowerCase(), name, city: city || null, description: description || null, ...l } : v)));
        return;
    }
    return rpc('hh_venue_update', {
        p_id: id, p_slug: slug, p_name: name, p_city: city || null, p_description: description || null,
        p_instagram: l.instagram, p_website: l.website, p_facebook: l.facebook, p_telegram: l.telegram, p_address: l.address,
    });
}

export async function archiveVenue(id) {
    if (DEMO) { saveDemoVenues(demoVenues().map((v) => (v.id === id ? { ...v, archived: true } : v))); return; }
    return rpc('hh_venue_archive', { p_id: id, p_archived: true });
}

/** Меню: add/remove/reorder/note. В демо — localStorage. */
export async function venueAddMix(venueId, mixId, note = '') {
    if (DEMO) {
        const cur = demoVenues().find((v) => v.id === venueId);
        if (cur?.menu.some((e) => e.id === mixId)) throw new Error('Уже в меню');
        saveDemoVenues(demoVenues().map((v) => (v.id === venueId ? { ...v, menu: [...v.menu, { id: mixId, note }] } : v)));
        return;
    }
    return rpc('hh_venue_add_mix', { p_venue: venueId, p_mix: mixId, p_note: note || null });
}
export async function venueRemoveMix(venueId, mixId) {
    if (DEMO) { saveDemoVenues(demoVenues().map((v) => (v.id === venueId ? { ...v, menu: v.menu.filter((e) => e.id !== mixId) } : v))); return; }
    return rpc('hh_venue_remove_mix', { p_venue: venueId, p_mix: mixId });
}
export async function venueReorder(venueId, ids) {
    if (DEMO) {
        saveDemoVenues(demoVenues().map((v) => (v.id === venueId ? { ...v, menu: ids.map((id) => v.menu.find((e) => e.id === id)).filter(Boolean) } : v)));
        return;
    }
    return rpc('hh_venue_reorder', { p_venue: venueId, p_mix_ids: ids });
}

/** Команда заведения (только owner). В демо — localStorage. */
export async function venueStaff(venueId) {
    if (DEMO) return demoVenues().find((v) => v.id === venueId)?.staff || [];
    return (await rpc('hh_venue_staff', { p_venue: venueId })) || [];
}
export async function venueAddStaff(venueId, handle) {
    const h = String(handle || '').trim().replace(/^@/, '');
    if (DEMO) {
        if (!h) throw new Error('Пользователь не найден');
        const vs = demoVenues(); const v = vs.find((x) => x.id === venueId);
        const staff = v?.staff || [];
        if (staff.some((s) => s.handle === h.toLowerCase())) return;
        if (staff.length >= 10) throw new Error('Не больше 10 сотрудников');
        saveDemoVenues(vs.map((x) => (x.id === venueId ? { ...x, staff: [...staff, { user_id: `demo-${h}`, name: h, handle: h.toLowerCase(), avatar_url: null, added_at: new Date().toISOString() }] } : x)));
        return;
    }
    return rpc('hh_venue_add_staff', { p_venue: venueId, p_handle: h });
}
export async function venueRemoveStaff(venueId, userId) {
    if (DEMO) { saveDemoVenues(demoVenues().map((v) => (v.id === venueId ? { ...v, staff: (v.staff || []).filter((s) => s.user_id !== userId) } : v))); return; }
    return rpc('hh_venue_remove_staff', { p_venue: venueId, p_user: userId });
}

/** Логотип заведения: загрузка в user-images/<uid>/… и привязка */
export async function uploadVenueLogo(venueId, { blob, type: mime, ext }) {
    if (DEMO) {
        // В демо нет Storage: логотип хранится data-URL в localStorage (сжатый, ≤200 КБ)
        const url = await new Promise((ok, fail) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = fail; r.readAsDataURL(blob); });
        saveDemoVenues(demoVenues().map((v) => (v.id === venueId ? { ...v, logo_url: url } : v)));
        return url;
    }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('Войдите, чтобы загружать фото');
    const path = `${session.user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('user-images').upload(path, blob, { contentType: mime, cacheControl: '31536000', upsert: false });
    if (error) throw new Error('Не удалось загрузить логотип');
    const { data } = supabase.storage.from('user-images').getPublicUrl(path);
    await rpc('hh_venue_set_logo', { p_id: venueId, p_url: data.publicUrl });
    return data.publicUrl;
}

/* ---------------- пуш-подписки ---------------- */
export const pushSubscribe = (sub) => rpc('hh_push_subscribe', { p_endpoint: sub.endpoint, p_p256dh: sub.keys.p256dh, p_auth: sub.keys.auth, p_ua: navigator.userAgent });
export const pushStatus = (endpoint) => rpc('hh_push_status', { p_endpoint: endpoint });
export const pushPrefs = (endpoint, { ratings = null, daily = null, news = null }) => rpc('hh_push_prefs', { p_endpoint: endpoint, p_ratings: ratings, p_daily: daily, p_news: news });
export const pushUnsubscribe = (endpoint) => rpc('hh_push_unsubscribe', { p_endpoint: endpoint });

/* ---------------- «На компанию» и пробы миксов персонажей (миграция 20261218) ---------------- */
const normPoll = (p) => p && ({ ...p, options: (p.options || []).map((o) => ({ pos: o.pos, mix: { type: 'mix', id: o.id, name: o.title, tags: o.tags || [], cover_url: o.image_url || null, votes: 0, avg_score: null,
    ingredients: (o.ing || []).map((i) => ({ ...i, tobacco: i.tobacco || '—', percent: Number(i.percent) || 0, tags: i.tags || [] })) } })) });
const missing = (e) => { if (e?.code === 'PGRST202') throw new Error('Эта функция скоро появится'); throw e; };

export async function createPoll(title, mixIds) {
    if (DEMO) { const slug = Date.now().toString(36); demoLS.set('polls', [{ slug, title, mixes: mixIds, votes: [], closed: false, created_at: new Date().toISOString() }, ...demoLS.get('polls', [])].slice(0, 10)); return slug; }
    return rpc('hh_poll_create', { p_title: title || '', p_mixes: mixIds }).catch(missing);
}
export async function getPoll(slug, voter) {
    if (DEMO) {
        const p = demoLS.get('polls', []).find((x) => x.slug === slug);
        if (!p) return null;
        const all = demoAllMixes();
        return normPoll({ ...p, owner: true, host: demoLS.get('user', {})?.name || 'Вы', votes: p.votes.map((v) => ({ ...v, me: v.voter === voter })),
            options: p.mixes.map((id, i) => { const m = all.find((x) => x.id === id); return { pos: i + 1, id, title: m.title, tags: m.taste_tags, image_url: m.image_url, ing: m.ingredients.map((g) => ({ ...g, tags: demoTobaccos.find((t) => t.name === g.tobacco)?.tags })) }; }) });
    }
    return normPoll(await rpc('hh_poll_get', { p_slug: slug, p_voter: voter }).catch(missing));
}
export async function votePoll(slug, voter, name, picks) {
    if (DEMO) { const l = demoLS.get('polls', []), p = l.find((x) => x.slug === slug); p.votes = p.votes.filter((v) => v.voter !== voter); if (picks.length) p.votes.push({ voter, name: name || 'Гость', picks }); demoLS.set('polls', l); return; }
    return rpc('hh_poll_vote', { p_slug: slug, p_voter: voter, p_name: name, p_picks: picks }).catch(missing);
}
export async function closePoll(slug) {
    if (DEMO) { const l = demoLS.get('polls', []); l.find((x) => x.slug === slug).closed = true; demoLS.set('polls', l); return; }
    return rpc('hh_poll_close', { p_slug: slug });
}
export async function myPolls() {
    if (DEMO) return demoLS.get('polls', []).map((p) => ({ ...p, votes: p.votes.length, mixes: p.mixes.map((id) => demoAllMixes().find((m) => m.id === id)?.title) }));
    return (await rpc('hh_my_polls')) || [];
}
/** Идеи персонажей, которым не хватает проб: [{ id, crew, name, tags, votes, avg, mine, ing }] */
export async function ideasPool(limit = 40) {
    if (DEMO) {
        const pick = (names, ps) => names.map((n, i) => { const t = demoTobaccos.find((x) => x.name === n); return { id: t.id, tobacco: t.name, brand: t.brand_name, tags: t.tags, percent: ps[i], role: ['base', 'support', 'accent'][i] }; });
        return [{ id: 'p1', crew: 'vydra', name: 'Ледяной ручей', tags: ['чай и кофе', 'персиковый', 'холодок'], votes: 2, avg: 4.5, ing: pick(['Glitch Ice Tea', 'Peach Yogurt', 'Supernova'], [60, 30, 10]) },
            { id: 'p2', crew: 'kozlina', name: 'Хмельной обрыв', tags: ['алкогольный', 'ягодный', 'пряный'], votes: 1, avg: 4, ing: pick(['Mulled Wine', 'Black Currant', 'Cinnamon'], [60, 30, 10]) },
            { id: 'p3', crew: 'zumer', name: 'Дерзкий вайб', tags: ['кислосладкий', 'тропический'], votes: 1, avg: 5, ing: pick(['Guava Rebel', 'Lemonblast', 'Pinkman'], [50, 30, 20]) }];
    }
    const { data, error } = await supabase.rpc('hh_ideas_pool', { p_limit: limit });
    if (error) return [];
    return (data || []).filter((x) => x.ing?.length > 1).map((x) => ({ ...x, avg: Number(x.avg), tags: x.tags || [], ing: x.ing.map((i) => ({ ...i, tags: i.tags || [] })) }));
}
export async function rateIdea(x, score) {
    if (DEMO) return { id: x.sid || x.id, votes: (x.votes || 0) + 1, avg: score, mix_id: null };
    return rpc('hh_idea_rate', { p_crew: x.crew, p_name: x.name, p_ingredients: x.ing.map((i) => ({ tobacco_id: i.id, percent: i.percent, role: i.role })), p_score: score });
}
