// Собирает идею целиком: формула → название → запись на устройстве. Общий код для подбора и «Другой вариант».
import { invent, learnPairs, nameFor, signature } from './mixer.js';
import { shelfItems, keyOf } from './shelf.js';
import { ideas, addIdea } from './ideas.js';
import { any } from './crew.js';
import { journal } from './journal.js';
import { listAllTobaccos, listMixes, ideasPool } from './api.js';
import { allIngredients } from './shelf.js';

/** Всё, что нужно формуле: каталог, составы, оценки миксов и пробы идей */
export async function mixerData() {
    const [catalog, rows, top, pool] = await Promise.all([listAllTobaccos(), allIngredients().catch(() => []), listMixes({ sort: 'top', limit: 300 }).catch(() => []), ideasPool().catch(() => [])]);
    return { catalog, rows, pool, scores: new Map(top.filter((m) => m.votes >= 3).map((m) => [String(m.id), m.avg_score])) };
}

export function compose({ catalog, rows, crew, want, src, scores, pool = [] }) {
    const own = new Set(shelfItems().filter((t) => t.name && t.grams !== 0).map((t) => keyOf(t.brand_name, t.name)));
    // не повторяем свои идеи и миксы, которые уже есть в каталоге
    const avoid = new Set(ideas().map((x) => signature(x.ing))), by = new Map();
    for (const r of rows) { if (!by.has(r.mix_id)) by.set(r.mix_id, []); by.get(r.mix_id).push({ brand: r.brand, tobacco: r.tobacco || r.custom_title }); }
    by.forEach((x) => avoid.add(signature(x)));
    const pairs = learnPairs(rows, catalog, scores, [...journal().filter((x) => x.ing?.length > 1), ...pool.map((x) => ({ ing: x.ing, score: x.avg }))]);
    const run = (s) => invent({ catalog, own, src: s, want, crew, pairs, avoid });
    // на полке не из чего — честно расширяем поиск
    const order = src === 'shelf' ? ['shelf', 'plus', 'any'] : src === 'plus' ? ['plus', 'any'] : ['any'];
    let r = null, used = src;
    for (const s of order) { r = run(s); if (r) { used = s; break; } }
    if (!r) return null;
    const w = new Map();
    r.items.forEach((x) => x.t.tags.forEach((t) => w.set(t, (w.get(t) || 0) + x.p)));
    return addIdea({
        crew: crew.id, name: nameFor(r.items, crew), quote: any(crew.result), scheme: r.scheme, want, src, used,
        tags: [...w].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => t),
        ing: r.items.map((x) => ({ id: x.t.id, tobacco: x.t.name, brand: x.t.brand_name, percent: x.p, role: x.role, tags: x.t.tags })),
    });
}
