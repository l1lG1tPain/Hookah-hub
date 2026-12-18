// «Моя полка»: табаки, которые есть дома. Хранится на устройстве, доступно и гостю.
//   hh-shelf       — массив id (формат не менялся с 1.1)
//   hh-shelf-info  — { id: { n: название, b: бренд, t: теги, g: граммы | null } } — нужно без загрузки каталога
//   hh-shop        — список покупок [{ n, b, id? }]
import { changed } from './bus.js';
import { getItemsByIds, listMixIngredients } from './api.js';

const KEY = 'hh-shelf', INFO = 'hh-shelf-info', SHOP = 'hh-shop';
export const LOW = 20;          // «кончается», г
export const FULL = 100;        // полная банка на картинке, г

const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); changed(); return true; } catch { return false; } };
const read = () => { const v = get(KEY, []); return Array.isArray(v) ? v.map(String) : []; };

export const shelfIds = () => new Set(read());
export const onShelf = (id) => read().includes(String(id));

const customName = (id) => (String(id).startsWith('c:') ? String(id).slice(2) : '');
export function shelfItems() {
    const info = get(INFO, {});
    return read().map((id) => {
        const x = info[id] || {};
        return { id, name: x.n || customName(id) || '', brand_name: x.b || '', tags: x.t || [], grams: x.g ?? null };
    });
}
function saveInfo(id, patch) {
    const info = get(INFO, {});
    info[id] = { ...info[id], ...patch };
    set(INFO, info);
}
const infoOf = (t) => ({ n: t.name, b: t.brand_name || '', t: t.tags || [] });

/** Добавляет или убирает табак; возвращает true, если он теперь на полке. item — чтобы запомнить название и бренд */
export function toggleShelf(id, item = null, grams = undefined) {
    const ids = shelfIds(), key = String(id);
    const added = !ids.delete(key);
    if (added) ids.add(key);
    if (!set(KEY, [...ids])) return !added;
    if (added && item) saveInfo(key, { ...infoOf(item), ...(grams !== undefined ? { g: grams } : {}) });
    if (!added) { const info = get(INFO, {}); delete info[key]; set(INFO, info); }
    return added;
}
export function setGrams(id, g) { saveInfo(String(id), { g: g == null ? null : Math.max(0, Math.round(g * 2) / 2) }); }
export const gramsOf = (id) => get(INFO, {})[String(id)]?.g ?? null;

/** У полок из 1.1 есть только id — один раз догружаем названия */
export async function ensureShelfInfo() {
    const info = get(INFO, {});
    const lost = read().filter((id) => !info[id]?.n && !customName(id));
    if (lost.length) (await getItemsByIds('tobacco', lost)).forEach((t) => saveInfo(String(t.id), infoOf(t)));
    return shelfItems();
}

// «Свой табак» (без бренда) сравниваем по названию без учёта регистра и лишних пробелов
const customKey = (name) => `c:${String(name || '').trim().replace(/\s+/g, ' ').toLowerCase()}`;
export const keyOf = (brand, name) => (brand ? `${brand}|${name}` : customKey(name));
const rowName = (r) => r.tobacco || r.custom_title || '—';

/** Табак с полки по «бренд + название» (или undefined) */
export function findOnShelf(brand, name) {
    const k = keyOf(brand, name);
    return shelfItems().find((t) => t.name && keyOf(t.brand_name, t.name) === k);
}

/** Свои табаки из миксов — в виде позиций, которые тоже можно поставить на полку */
export function customTobaccos(rows) {
    const out = new Map();
    for (const r of rows) {
        const name = rowName(r), id = customKey(name);
        if (!r.brand && name !== '—' && !out.has(id)) out.set(id, { id, name, brand_name: '' });
    }
    return [...out.values()];
}

let rowsCache = null;
/** Состав всех миксов: один запрос на сессию; после создания и правки микса сбрасываем */
export const allIngredients = () => (rowsCache ??= listMixIngredients().catch((e) => { rowsCache = null; throw e; }));
export const resetIngredients = () => { rowsCache = null; };

/**
 * Подбор миксов по полке.
 * rows — ингредиенты всех миксов, tobaccos — табаки с полки.
 * Пара «бренд + название» уникальна в каталоге. «Свой табак» совпадает по названию.
 * Миксы без единого табака с полки в выдачу не попадают.
 * Возвращает { ready: [mixId], almost: [{ id, missing: [{ brand, name }] }], more: [то же, не хватает 2 и больше] }.
 */
export function matchShelf(rows, tobaccos) {
    const have = new Set(tobaccos.map((t) => keyOf(t.brand_name, t.name)));
    const mixes = new Map();
    for (const r of rows) {
        if (!mixes.has(r.mix_id)) mixes.set(r.mix_id, { found: 0, missing: new Map() });
        const m = mixes.get(r.mix_id);
        const name = rowName(r);
        if (have.has(keyOf(r.brand, name))) { m.found++; continue; }
        m.missing.set(keyOf(r.brand, name), { brand: r.brand || '', name });
    }
    const ready = [], almost = [], more = [];
    for (const [id, m] of mixes) {
        if (!m.found) continue;
        if (!m.missing.size) ready.push(id);
        else (m.missing.size === 1 ? almost : more).push({ id, missing: [...m.missing.values()] });
    }
    return { ready, almost, more };
}

/** Что докупить: табаки по числу миксов, которые откроет ОДНА покупка. [{ brand, name, mixes: [id] }] */
export function bestBuys(almost) {
    const by = new Map();
    for (const { id, missing: [x] } of almost) {
        const k = keyOf(x.brand, x.name);
        if (!by.has(k)) by.set(k, { ...x, mixes: [] });
        by.get(k).mixes.push(id);
    }
    return [...by.values()].sort((a, b) => b.mixes.length - a.mixes.length || a.name.localeCompare(b.name));
}

/* ---------------- список покупок ---------------- */
export const shopList = () => { const v = get(SHOP, []); return Array.isArray(v) ? v : []; };
export const inShop = (brand, name) => shopList().some((x) => keyOf(x.b, x.n) === keyOf(brand, name));
export function toggleShop(brand, name) {
    const k = keyOf(brand, name), list = shopList(), rest = list.filter((x) => keyOf(x.b, x.n) !== k);
    const added = rest.length === list.length;
    if (added) rest.push({ n: name, b: brand || '' });
    set(SHOP, rest);
    return added;
}
export function setShopGrams(brand, name, g) {
    const k = keyOf(brand, name), list = shopList(), x = list.find((y) => keyOf(y.b, y.n) === k);
    if (!x) return;
    if (g > 0) x.g = Math.min(2000, Math.round(g * 10) / 10); else delete x.g;
    set(SHOP, list);
}
export const clearShop = () => set(SHOP, []);
