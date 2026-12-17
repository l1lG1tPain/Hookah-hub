/* Формула миксов: основа + поддержка + акцент = 100%.
   1. У каждого табака по вкусам есть роль и потолок доли: холод и мята — щепотка, ягоды — сколько угодно.
   2. Пропорции берём из проверенных схем (60/30/10, 70/30, 70/20/10, 40/40/20…).
   3. Перебираем сочетания и оцениваем: попадание в запрос, баланс четырёх осей «Характера»,
      сочетаемость вкусов (пары, которые уже встречаются в миксах каталога), не спорят ли акценты.
   Всё считается на устройстве. Это модель, а не гарантия: придуманный микс никто не пробовал. */
import { character } from './looks.js';
import { keyOf } from './shelf.js';

const BASE = new Set(['ягодный', 'фруктовый', 'персиковый', 'дынный', 'тропический', 'десертный', 'сливочный', 'ореховый', 'напиток', 'чай и кофе', 'алкогольный', 'табачный']);
const SUPPORT = new Set(['цитрус', 'яблочный', 'ананасовый', 'цветочный', 'сладкий', 'кислосладкий']);
const STRONG = new Set(['холодок', 'мятный', 'пряный', 'травяной']);
const SOFT = new Set(['свежий', 'кислый', 'терпкий', 'цветочный']);
const has = (t, set) => t.tags.some((x) => set.has(x));
const tagOn = (t, ...xs) => xs.some((x) => t.tags.includes(x));

/** Чистый акцент: яркий вкус без фруктовой, десертной или другой основы */
export const isAccent = (t) => !has(t, BASE) && !tagOn(t, 'цитрус', 'яблочный', 'ананасовый') && (has(t, STRONG) || tagOn(t, 'свежий'));
/** Сколько процентов табака ещё не перебивает остальные */
export function capOf(t) {
    if (!isAccent(t)) return has(t, STRONG) ? 60 : 100;
    return tagOn(t, 'холодок') ? 10 : tagOn(t, 'мятный') ? 15 : 20;
}
const fit = (t) => ({
    base: isAccent(t) ? 0 : has(t, BASE) ? (tagOn(t, 'холодок', 'мятный') ? .7 : 1) : .55,
    support: isAccent(t) ? .1 : has(t, SUPPORT) ? 1 : .8,
    accent: isAccent(t) ? 1 : has(t, STRONG) ? .8 : has(t, SOFT) ? .7 : tagOn(t, 'цитрус') ? .6 : .25,
});

const SCHEMES = { '70/30': [70, 30], '60/40': [60, 40], '80/20': [80, 20], '60/30/10': [60, 30, 10], '70/20/10': [70, 20, 10], '50/30/20': [50, 30, 20], '40/40/20': [40, 40, 20] };
// вкусы, которые чаще мешают друг другу
const CLASH = ['мятный|пряный', 'пряный|холодок', 'кислый|сливочный', 'кислый|табачный', 'сливочный|травяной', 'алкогольный|холодок', 'дынный|пряный', 'табачный|тропический'];
const pair = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const clashSet = new Set(CLASH.map((x) => pair(...x.split('|'))));

const AX = { sw: 0, so: 1, fr: 2, sp: 3 };
const CALM = { sw: 52, so: 40, fr: 18, sp: 8 };      // «ни приторно, ни резко»
const axes = (t) => character([{ tags: t.tags, percent: 100 }]) || [0, 0, 0, 0];

/** Какие вкусы уже сочетают: Map(пара → вес). scores — Map(id микса → средняя): хвалят — вес больше, ругают — меньше.
    tried — [{ ing: [{ tags }], score }]: пробы идей и свой дневник, неудачные тянут пару вниз */
export function learnPairs(rows, catalog, scores = new Map(), tried = []) {
    const by = new Map(catalog.map((t) => [keyOf(t.brand_name, t.name), t.tags])), mixes = new Map();
    for (const r of rows) {
        const tags = by.get(keyOf(r.brand, r.tobacco || r.custom_title));
        if (tags) { if (!mixes.has(r.mix_id)) mixes.set(r.mix_id, []); mixes.get(r.mix_id).push(tags); }
    }
    const out = new Map();
    const all = [...[...mixes].map(([id, list]) => { const s = scores.get(String(id)); return [list, s == null ? .8 : Math.max(.2, Math.min(2, s - 2.8))]; }), ...tried.filter((x) => x.score).map((x) => [x.ing.map((i) => i.tags || []), (x.score - 3) * .7])];
    for (const [list, w] of all) {
        const seen = new Set();
        list.forEach((a, i) => list.slice(i + 1).forEach((b) => a.forEach((x) => b.forEach((y) => { if (x !== y) seen.add(pair(x, y)); }))));
        seen.forEach((k) => out.set(k, (out.get(k) || 0) + w));
    }
    return out;
}
export const signature = (items) => items.map((t) => keyOf(t.brand_name ?? t.brand, t.name ?? t.tobacco)).sort().join('+');

/* want: { t: { вкус: вес }, a: { sw|so|fr|sp: 0..100 }, ban: [вкусы], bold: 0..2 } */
export function mergeWant(...list) {
    const out = { t: {}, a: {}, ban: [], bold: 0 };
    for (const w of list.filter(Boolean)) {
        for (const [k, v] of Object.entries(w.t || {})) out.t[k] = (out.t[k] || 0) + v;
        Object.assign(out.a, w.a);
        out.ban.push(...(w.ban || []));
        out.bold = Math.max(out.bold, w.bold || 0);
    }
    return out;
}

/**
 * Придумать микс. own — Set ключей табаков с полки, src: 'shelf' | 'plus' | 'any'.
 * Возвращает { scheme, items: [{ t, p, role }] } или null, если собрать не из чего.
 */
export function invent({ catalog, own = new Set(), src = 'any', want, crew, pairs = new Map(), avoid = new Set() }) {
    const isOwn = (t) => own.has(keyOf(t.brand_name, t.name));
    const w = mergeWant({ t: crew.bias.t, a: crew.bias.a, bold: crew.bold }, want);
    const target = { ...CALM, ...w.a }, ban = new Set(w.ban);
    const taste = (t) => { const v = t.tags.map((x) => w.t[x] || 0).sort((a, b) => b - a); return (v[0] || 0) + .4 * (v[1] || 0); };
    const pool = catalog.filter((t) => t.tags?.length && !t.tags.some((x) => ban.has(x)) && (src !== 'shelf' || isOwn(t)))
        .map((t) => ({ t, f: fit(t), s: taste(t), x: axes(t), cap: capOf(t), own: isOwn(t), r: t.votes >= 3 ? (t.avg_score - 3.5) * .3 * (crew.data || 1) : 0 }));
    if (pool.length < 2) return null;
    const top = (role, n) => {
        const k = role === 'accent' ? .5 : 1;
        const ranked = pool.filter((x) => x.f[role] > .2).map((x) => ({ x, v: x.f[role] * 2 + x.s * k + x.r + (src === 'plus' && x.own ? 1.2 : 0) + Math.random() * 1.1 })).sort((a, b) => b.v - a.v).map((y) => y.x);
        // в режиме «полка и одна покупка» своих табаков в отборе должно хватать
        return src === 'plus' ? [...new Set([...ranked.filter((x) => x.own).slice(0, n), ...ranked.slice(0, n)])] : ranked.slice(0, n);
    };
    const B = top('base', 22), S = top('support', 22), A = top('accent', 14);

    const score = (xs, ps, name) => {
        let v = 0;
        const c = [0, 0, 0, 0];
        xs.forEach((x, i) => { v += x.s * ps[i] / 100 * 3 + x.r * ps[i] / 100; x.x.forEach((a, j) => { c[j] += a * ps[i] / 100; }); });
        for (const [k, j] of Object.entries(AX)) v -= Math.abs(c[j] - target[k]) / 100 * (k in w.a ? 4 : 1.6);
        v += ((crew.schemes[name] || 0) - .5) * .8;
        v += xs[0].f.base + xs[1].f.support * .6 + (xs[2] ? xs[2].f.accent * .7 : 0);
        if (xs.filter((x) => isAccent(x.t)).length > 1) v -= 2;
        for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
            const a = xs[i].t, b = xs[j].t;
            let known = 0, n = 0;
            a.tags.forEach((p) => b.tags.forEach((q) => {
                if (p === q) return;
                const k = pair(p, q); n++;
                known += Math.max(-1, Math.min(1, (pairs.get(k) || 0) / 3));
                if (clashSet.has(k)) v -= 1.4 * (crew.clash ?? 1);
            }));
            if (n) v += known / n * .9 * (crew.data || 1) * (w.bold ? .3 : 1);
            // два табака об одном и том же — скучно: ягоды с ягодами, чай с чаем
            const same = a.tags.filter((p) => (BASE.has(p) || SUPPORT.has(p)) && b.tags.includes(p)).length;
            if (a.tags.some((p) => STRONG.has(p) && b.tags.includes(p))) v -= 2.5;   // две мяты или две пряности в одной чаше
            v -= same * .75 + (a.tags[0] === b.tags[0] ? .6 : 0);
            if (a.brand_name && a.brand_name === b.brand_name) v += .25;          // один бренд — похожая крепость и жаростойкость
        }
        return v;
    };
    const found = [];
    const consider = (xs, name) => {
        const ps = SCHEMES[name];
        if (new Set(xs.map((x) => x.t)).size !== xs.length || xs.some((x, i) => ps[i] > x.cap)) return;
        if (src === 'plus' && xs.filter((x) => !x.own).length > 1) return;
        found.push({ xs, name, v: score(xs, ps, name) });
    };
    const names = Object.keys(SCHEMES).filter((n) => n in crew.schemes || w.bold);
    const two = names.filter((n) => SCHEMES[n].length === 2), three = names.filter((n) => SCHEMES[n].length === 3);
    for (const b of B) for (const s of S) {
        for (const n of two) consider([b, s], n);
        if (b !== s) for (const a of A) for (const n of three) consider([b, s, a], n);
    }
    if (!found.length) return null;
    found.sort((a, b) => b.v - a.v);
    // из лучших берём случайный, но разных основ — чтобы «ещё вариант» правда был другим
    const fine = (f) => diagnose(f.xs.map((x, i) => ({ tags: x.t.tags, percent: SCHEMES[f.name][i] })))?.ok !== false;
    const best = [], bases = new Set();
    for (const f of [...found.filter((x, i) => i < 4000 && fine(x)), ...found.slice(0, 20)]) {
        if (avoid.has(signature(f.xs.map((x) => x.t)))) continue;
        if (bases.has(f.xs[0].t) && best.length) continue;
        if (best.length && f.v < best[0].v - 1.5) break;
        bases.add(f.xs[0].t); best.push(f);
        if (best.length === 4) break;
    }
    const pick = best[Math.floor(Math.random() * best.length)];
    if (!pick) return null;
    const ps = SCHEMES[pick.name];
    return { scheme: pick.name, items: pick.xs.map((x, i) => ({ t: x.t, p: ps[i], role: i === 0 || (i === 1 && pick.name === '40/40/20') ? 'base' : i === 1 && !isAccent(x.t) ? 'support' : 'accent' })) };
}

export const ROLE = { base: 'Основа', support: 'Поддержка', accent: 'Акцент' };
/** Зачем здесь этот табак — по сравнению с основой */
export function why(tags, role, baseTags) {
    const main = tags.find((t) => BASE.has(t) || SUPPORT.has(t)) || tags[0];
    const word = { цитрус: 'цитрусовый', напиток: 'лимонадный', 'чай и кофе': 'чайный', холодок: 'холодный' }[main] || main;
    if (role === 'base') return `${word} вкус`;
    const a = axes({ tags }), b = axes({ tags: baseTags }), min = [45, 45, 35, 25];
    const i = a.map((v, k) => (v >= min[k] ? v - b[k] : -99)).reduce((m, v, k, all) => (v > all[m] ? k : m), 0);
    return a[i] >= min[i] && a[i] - b[i] > 8 ? ['добавляет сладость', 'добавляет кислинку', 'освежает', 'добавляет глубину'][i] : `добавляет ${word} оттенок`;
}

/** Проверка любого состава [{ tags, percent }]: { ok, text } или null, если судить рано */
export function diagnose(ing) {
    const xs = ing.filter((i) => i.tags?.length && i.percent > 0), c = character(ing);
    if (!c || xs.length < 2) return null;
    const [sw, so, fr] = c, share = (f) => xs.filter(f).reduce((s, i) => s + i.percent, 0);
    const cold = share((i) => isAccent(i) && tagOn(i, 'холодок', 'мятный', 'свежий')), spice = share((i) => isAccent(i) && tagOn(i, 'пряный', 'травяной'));
    const bad = (text) => ({ ok: false, text });
    if (cold > 20 || fr > 74) return bad('Холода много, он перекроет остальные вкусы. Обычно хватает 10–15%.');
    if (spice > 20) return bad('Пряного многовато, оно легко забивает основу. Попробуйте до 20%.');
    if (xs.filter(isAccent).length > 1) return bad('Два ярких акцента спорят друг с другом. Оставьте один.');
    if (xs.length > 4) return bad('Вкусов много, могут слиться в кашу. Лучше всего читаются два или три табака.');
    if (so > 74 && sw < 42) return bad('Выйдет резко. Смягчите чем-нибудь сладким или десертным.');
    if (sw > 82 && so < 14 && fr < 10) return bad('Выйдет приторно. Добавьте 10–20% цитруса или чего-то свежего.');
    if (Math.max(...xs.map((i) => i.percent)) < 40) return bad('Нет главного вкуса. Дайте одному табаку хотя бы 40%.');
    return { ok: true, text: sw > so + 25 ? 'Баланс в порядке, с уклоном в сладкое.' : so > sw + 15 ? 'Баланс в порядке, с бодрой кислинкой.' : fr > 35 ? 'Баланс в порядке, свежесть чувствуется, но не давит.' : 'Баланс в порядке: сладкое и кислое уравновешены.' };
}

/* ---------------- название ---------------- */
// [мужской, женский] род
const ADJ = {
    холодок: ['Ледяной', 'Ледяная'], мятный: ['Мятный', 'Мятная'], свежий: ['Свежий', 'Свежая'], пряный: ['Пряный', 'Пряная'], травяной: ['Луговой', 'Луговая'],
    кислый: ['Кислый', 'Кислая'], терпкий: ['Терпкий', 'Терпкая'], цветочный: ['Цветочный', 'Цветочная'], цитрус: ['Цитрусовый', 'Цитрусовая'], ягодный: ['Ягодный', 'Ягодная'],
    тропический: ['Тропический', 'Тропическая'], персиковый: ['Персиковый', 'Персиковая'], дынный: ['Дынный', 'Дынная'], яблочный: ['Яблочный', 'Яблочная'], ананасовый: ['Ананасовый', 'Ананасовая'],
    десертный: ['Сладкий', 'Сладкая'], сливочный: ['Сливочный', 'Сливочная'], ореховый: ['Ореховый', 'Ореховая'], 'чай и кофе': ['Чайный', 'Чайная'], алкогольный: ['Хмельной', 'Хмельная'],
    табачный: ['Крепкий', 'Крепкая'], фруктовый: ['Фруктовый', 'Фруктовая'], напиток: ['Игристый', 'Игристая'], кислосладкий: ['Дерзкий', 'Дерзкая'], сладкий: ['Сладкий', 'Сладкая'],
};
export function nameFor(items, crew) {
    const [noun, g] = crew.nouns[Math.floor(Math.random() * crew.nouns.length)];
    const from = items[Math.random() < .5 ? items.length - 1 : 0].t.tags.filter((t) => ADJ[t]);
    return `${(ADJ[from[0]] || ADJ.кислосладкий)[g]} ${noun.toLowerCase()}`;
}
