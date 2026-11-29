// «Моя полка»: id табаков, которые есть дома. Хранится на устройстве, доступно и гостю.
const KEY = 'hh-shelf';

const read = () => {
    try {
        const v = JSON.parse(localStorage.getItem(KEY));
        return Array.isArray(v) ? v.map(String) : [];
    } catch { return []; }
};

export const shelfIds = () => new Set(read());
export const onShelf = (id) => read().includes(String(id));

/** Добавляет или убирает табак; возвращает true, если он теперь на полке */
export function toggleShelf(id) {
    const ids = shelfIds(), key = String(id);
    const added = !ids.delete(key);
    if (added) ids.add(key);
    try { localStorage.setItem(KEY, JSON.stringify([...ids])); }
    catch { return !added; }
    return added;
}

// «Свой табак» (без бренда) сравниваем по названию без учёта регистра и лишних пробелов
const customKey = (name) => `c:${String(name || '').trim().replace(/\s+/g, ' ').toLowerCase()}`;
const keyOf = (brand, name) => (brand ? `${brand}|${name}` : customKey(name));
const rowName = (r) => r.tobacco || r.custom_title || '—';

/** Свои табаки из миксов — в виде позиций, которые тоже можно поставить на полку */
export function customTobaccos(rows) {
    const out = new Map();
    for (const r of rows) {
        const name = rowName(r), id = customKey(name);
        if (!r.brand && name !== '—' && !out.has(id)) out.set(id, { id, name, brand_name: '' });
    }
    return [...out.values()];
}

/**
 * Подбор миксов по полке.
 * rows — ингредиенты всех миксов [{ mix_id, brand, tobacco, custom_title }], tobaccos — табаки с полки.
 * Пара «бренд + название» уникальна в каталоге. «Свой табак» совпадает по названию.
 * Миксы без единого табака с полки в выдачу не попадают.
 * Возвращает { ready: [mixId], almost: [{ id, missing: [названия] }], more: [то же, не хватает 2 и больше] }.
 */
export function matchShelf(rows, tobaccos) {
    const have = new Set(tobaccos.map((t) => keyOf(t.brand_name, t.name)));
    const mixes = new Map();
    for (const r of rows) {
        if (!mixes.has(r.mix_id)) mixes.set(r.mix_id, { found: 0, missing: new Map() });
        const m = mixes.get(r.mix_id);
        const name = rowName(r);
        if (have.has(keyOf(r.brand, name))) { m.found++; continue; }
        m.missing.set(keyOf(r.brand, name), r.brand ? `${r.brand} ${name}` : name);
    }
    const ready = [], almost = [], more = [];
    for (const [id, m] of mixes) {
        if (!m.found) continue;
        if (!m.missing.size) ready.push(id);
        else (m.missing.size === 1 ? almost : more).push({ id, missing: [...m.missing.values()] });
    }
    return { ready, almost, more };
}
