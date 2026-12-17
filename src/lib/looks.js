// Внешний вид каталога: у большинства миксов и табаков нет фото, поэтому картинкой служит сам состав.
//   микс  → чаша сверху (сектора = проценты), табак → банка (уровень = остаток), оценка → уголь.
// Рендеры нейтральные (public/looks), красим через CSS: см. styles/looks.css.
import { html, raw, esc } from './ui.js';
import { TASTE_COLOR } from './tastes.js';

/* ---------------- цвет табака ---------------- */
const EXACT = {"Pinkman": "#FF4F7B", "Pineapple Rings": "#FFC21F", "Cane Mint": "#45E0B0", "Bananapapa": "#FFE07A", "Milky Rice": "#F6E9D6", "Kalee Grapefruit": "#FF6A50", "Supernova": "#7FDFFF", "Lemon Pie": "#FFE95C", "Generis Raspberry": "#E8285F", "Falling Star": "#FF9A2B", "Tropic Juice": "#FF7340", "Lemon Shock": "#F2EF32", "Barberry Shock": "#D81E3E", "Kiwi Smoothie": "#93D53C", "Blackberry Lemonade": "#8A5BEA", "Glitch Ice Tea": "#FFA266", "Bounty Hunter": "#E9DCCB", "Brownie": "#8A4B2C", "Wild Forest": "#E23A4C", "Something Bear": "#6E4FD0", "Black Currant": "#5B3A9E", "Mango Lassi": "#FFB84D", "Space Lychee": "#FFC2D0", "Cherry Cola": "#B31F3D", "Haribon": "#7A4330", "Blueberry Yogurt": "#8E8CF0", "Peach Yogurt": "#FFBE94", "Melonade": "#FF5E62", "Melon Halls": "#6FE3C4", "Nordberry": "#E02F55", "Currant Shock": "#6B3FB5", "Astro Tea": "#CFE35A", "Green Tea": "#8FBF5A", "Tarragon": "#3FBF73", "Breaking Red": "#D42447", "Guava Rebel": "#FF8A7A", "Apple Strudel": "#D9A860", "Cinnamon": "#B5622E", "Mulled Wine": "#9C1F3F", "Cherry Juice": "#D6294A", "Malibu": "#FFB3C4", "Strawberry Jam": "#EE2F49", "Goal": "#D8F03A", "Real Passion Fruit": "#FFA81F", "Lemonblast": "#FFE636", "Pistachio Pie": "#B5D67A", "Cosmo Flower": "#C48CFF", "Rose Tea": "#FF9FC2", "Acot": "#FFB25C", "Cyber Kiwi": "#A6DB3F", "Cupper Grupper": "#A56BE0", "Ruby Grape": "#B42A6E", "Choco Mint": "#5FC9A0"};
// ноты в названии или описании: от частного к общему
const NOTES = [
    [/watermelon|арбуз/i, '#FF5E62'],
    [/melon|дын/i, '#CBEDA0'],
    [/raspberr|малин/i, '#E8285F'],
    [/strawberr|клубник|землян/i, '#EE2F49'],
    [/blueberr|черник|голубик/i, '#6E6CF0'],
    [/blackberr|ежевик/i, '#6E4FD0'],
    [/currant|смородин/i, '#6B3FB5'],
    [/cranberr|клюкв|брусник/i, '#E02F55'],
    [/elderberr|бузин/i, '#5B3A9E'],
    [/barberr|барбарис/i, '#D81E3E'],
    [/cherr|вишн|черешн/i, '#C4213F'],
    [/grapefruit|грейпфрут/i, '#FF6A50'],
    [/grape|виноград/i, '#8B3FC0'],
    [/berr|ягод/i, '#F24183'],
    [/orange|апельсин|мандарин|tangerine|mandarin/i, '#FF8A1F'],
    [/lemon|лимон/i, '#FFE636'],
    [/\blime|лайм/i, '#B9E22E'],
    [/pineapple|ананас/i, '#FFC21F'],
    [/mango|манго/i, '#FF9A2B'],
    [/passion|маракуй/i, '#FFA81F'],
    [/guava|гуав/i, '#FF8A7A'],
    [/lychee|личи/i, '#FFC2D0'],
    [/kiwi|киви/i, '#93D53C'],
    [/banana|банан/i, '#FFE07A'],
    [/coconut|кокос/i, '#E9DCCB'],
    [/papaya|папай/i, '#FF9160'],
    [/feijoa|фейхоа/i, '#8CC26B'],
    [/peach|персик|нектарин/i, '#FFA266'],
    [/apricot|абрикос/i, '#FFB25C'],
    [/plum|слив[аы]/i, '#7D3A8C'],
    [/pomegranate|гранат/i, '#D42447'],
    [/pear|груш/i, '#C9D94F'],
    [/apple|яблок/i, '#8AD93F'],
    [/\bfig|инжир/i, '#8A4A6B'],
    [/mint|мят|ментол|menthol/i, '#45E0B0'],
    [/\bice|\bcool|\bcold|frost|холод|лёд|ледян/i, '#7FDFFF'],
    [/pine|хвоя|ёлк/i, '#2F8F5B'],
    [/basil|базилик|tarragon|тархун|эстрагон/i, '#3FBF73'],
    [/cucumber|огур/i, '#7CCB6A'],
    [/cactus|кактус|алоэ|aloe/i, '#6FD08C'],
    [/jasmin|жасмин|lavender|лаванд|violet|фиалк/i, '#C48CFF'],
    [/\brose|\bроз[аы]/i, '#FF9FC2'],
    [/pistach|фисташ/i, '#B5D67A'],
    [/almond|миндал|hazelnut|фундук|орех|nut\b/i, '#A8703F'],
    [/chocol|шокол|brownie|брауни|какао|cacao/i, '#7A452C'],
    [/coffee|кофе|espresso|капуч/i, '#6B4226'],
    [/caramel|карамел|toffee|ирис/i, '#C9803A'],
    [/honey|мёд|мед\b/i, '#E5A21F'],
    [/cinnamon|кориц/i, '#B5622E'],
    [/cookie|печень|waffle|вафл|pie\b|пирог|strudel|штрудел|cake|cheesecake|чизкейк/i, '#D9A860'],
    [/yogurt|йогурт|cream|сливк|milk|молок|молоч|vanilla|ванил|морожен/i, '#F6E9D6'],
    [/cola|\bкола\b|root beer/i, '#7A3B2A'],
    [/energ|энергет/i, '#D8F03A'],
    [/green tea|зелёный чай/i, '#8FBF5A'],
    [/\btea|\bчай/i, '#B8862F'],
    [/rum\b|\bром\b|whisk|виски|коньяк|cognac/i, '#9A5A1E'],
    [/wine|вино\b|глинтвейн/i, '#8E1B3C'],
    [/spice|пряност|кардамон|cardamom|анис|anise|бадьян/i, '#A8461E'],
    [/bubble ?gum|жвачк|gum\b/i, '#FF86C0'],
    [/candy|конфет|леденц|мармелад/i, '#FF6FA0'],
    [/tobacco|табак/i, '#6B4A36'],
];
const FALLBACK = Object.values(TASTE_COLOR);
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

/** x: { name|tobacco, tags?, description? } → '#RRGGBB' */
export function tobaccoColor(x) {
    const name = x?.name ?? x?.tobacco ?? x?.custom_title ?? '';
    if (EXACT[name]) return EXACT[name];
    const byNote = (s) => NOTES.find(([re]) => re.test(s))?.[1];
    // описание: «Вкус: <ноты>. <характер бренда>» — берём только ноты
    const c = byNote(name) || (x?.description && byNote(String(x.description).split('.')[0]));
    if (c) return c;
    const tag = (x?.tags || []).find((t) => TASTE_COLOR[t]);
    return tag ? TASTE_COLOR[tag] : FALLBACK[hash(name) % FALLBACK.length];
}

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (a) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const near = (a, b) => rgb(a).reduce((s, v, i) => s + Math.abs(v - rgb(b)[i]), 0) < 36;

/** Состав → [[цвет, доля]]. Соседние одинаковые цвета разводим по светлоте, чтобы сектора читались */
export function segments(ingredients) {
    const out = [];
    for (const i of ingredients || []) {
        let c = tobaccoColor(i);
        if (out.length && near(out[out.length - 1][0], c)) c = hex(rgb(c).map((v) => (v * .72)));
        out.push([c, Math.max(Number(i.percent) || 0, 0.1)]);
    }
    return out;
}

/** Стопы conic-gradient: короткий переход между секторами, остальное делает карта прядей */
export function stops(segs) {
    const total = segs.reduce((s, [, p]) => s + p, 0) || 1;
    if (!segs.length) return '#6b5a72 0% 100%';
    const a = rgb(segs[segs.length - 1][0]), b = rgb(segs[0][0]);
    const mid = hex(a.map((v, i) => (v + b[i]) / 2));
    let at = 0;
    const mids = segs.map(([c, p]) => {
        const q = (p / total) * 100, k = Math.min(1.1, q * .3);
        const s = `${c} ${(at + k).toFixed(1)}% ${(at + q - k).toFixed(1)}%`;
        at += q;
        return s;
    });
    return [`${mid} 0%`, ...mids, `${mid} 100%`].join(',');
}

const lookVars = (segs) => `--s:${stops(segs)};--g1:${segs[0]?.[0] || '#A56BE0'};--g2:${(segs[1] || segs[0])?.[0] || '#FF4F86'}`;
const tagSegs = (tags) => {
    const cs = (tags || []).map((t) => TASTE_COLOR[t]).filter(Boolean).slice(0, 3);
    return cs.length ? cs.map((c, i) => [c, [50, 30, 20][i]]) : [['#8A6E96', 100]];
};

/* ---------------- состав миксов: кэш и догрузка ----------------
   Списки приходят без состава. Рисуем чашу по тегам, просим состав пачкой и перекрашиваем на месте. */
const known = new Map();
let queue = new Set(), timer = null, loader = null;
export const setLooksLoader = (fn) => { loader = fn; };
export function rememberIngredients(id, ingredients) { if (ingredients?.length) { known.set(String(id), ingredients); repaint(id); } }
export const knownIngredients = (id) => known.get(String(id));
function repaint(id) {
    const v = lookVars(segments(known.get(String(id))));
    document.querySelectorAll(`[data-look="${CSS.escape(String(id))}"]`).forEach((el) => { el.style.cssText = v; });
}
async function flush() {
    const ids = [...queue]; queue = new Set(); timer = null;
    if (!ids.length || !loader) return;
    try { for (const [id, ing] of await loader(ids)) rememberIngredients(id, ing); }
    catch (e) { console.warn('looks', e); }
}

/** Атрибуты с цветами для любого контейнера (карточка, строка, обложка) */
export function look(item) {
    if (item.type === 'tobacco') {
        const c = tobaccoColor(item);
        return raw(`style="--jar:${c};--g1:${c};--g2:${c}"`);
    }
    const id = String(item.id), ing = item.ingredients || known.get(id);
    if (!ing) { queue.add(id); timer ??= setTimeout(flush, 30); }
    return raw(`data-look="${esc(id)}" style="${lookVars(ing ? segments(ing) : tagSegs(item.tags))}"`);
}

/* ---------------- фигуры ---------------- */
/** Чаша. Цвета — из --s родителя либо из segs. Размер задаёт класс: --sm без переплетения, --lg крупный рендер */
export const bowl = (cls = '', segs = null) => html`<span class="bowl ${cls}" aria-hidden="true" ${segs ? raw(`style="${lookVars(segs)}"`) : ''}><i></i></span>`;
/** Банка: level 0..1 */
export const jar = (color, level = 1, cls = '', label = '') => html`<span class="jar ${cls}" aria-hidden="true" style="${color ? `--jar:${color};` : ''}--lvl:${Math.max(.015, Math.min(1, level)).toFixed(3)}"><i></i>${label}</span>`;
/** Этикетка: бренд и название. Кегль подбираем по самому длинному слову, чтобы название не рвалось */
export function jarLabel(t) {
    const words = String(t.name).split(/[\s-]+/), long = Math.max(...words.map((w) => w.length), 4), total = String(t.name).length;
    const fs = Math.min(11, 68 / (long * .74), total > 22 ? 7.4 : total > 14 ? 9 : 11);
    return html`<span class="jar__lbl" style="--fs:${fs.toFixed(2)}cqw"><small>${t.brand_name || 'свой табак'}</small><b>${t.name}</b></span>`;
}
/** Уголь 1 (остыл) … 5 (раскалён) */
export const coal = (n, cls = '') => html`<img class="coal ${cls}" src="/looks/coal${Math.max(1, Math.min(5, Math.round(n)))}.webp" alt="" draggable="false">`;
export const stack = (segs, cls = '') => html`<div class="stack ${cls}">${segs.map(([c, p]) => html`<i style="flex:${p};background:${c}"></i>`)}</div>`;
export const tasteDot = (t) => (TASTE_COLOR[t] ? html`<i class="dot" style="background:${TASTE_COLOR[t]}"></i>` : '');

/* ---------------- характер: оценка по вкусам табаков и долям ---------------- */
const SWEET = { сладкий: .9, десертный: .85, сливочный: .8, персиковый: .65, дынный: .65, ананасовый: .6, тропический: .6, ореховый: .6, кислосладкий: .55, фруктовый: .55, ягодный: .55, напиток: .5, яблочный: .5, алкогольный: .35, 'чай и кофе': .35, цитрус: .3, цветочный: .4, кислый: .15, мятный: .15, свежий: .15, травяной: .15, пряный: .3, табачный: .15 };
const SOUR = { терпкий: .4, кислый: .95, цитрус: .7, кислосладкий: .65, яблочный: .45, ананасовый: .4, ягодный: .35, тропический: .35, фруктовый: .25, персиковый: .2 };
const FRESH = { холодок: .95, мятный: .95, свежий: .85, дынный: .35, цитрус: .25, травяной: .3, яблочный: .2 };
const SPICE = { пряный: .95, табачный: .7, алкогольный: .5, травяной: .45, 'чай и кофе': .35, ореховый: .2 };
export const CHARACTER = [['Сладость', '#FFB3C4'], ['Кислота', '#F2EF32'], ['Свежесть', '#7FDFFF'], ['Пряность', '#E0603A']];
export function character(ingredients) {
    const total = (ingredients || []).reduce((s, i) => s + (Number(i.percent) || 0), 0);
    if (!total || !ingredients.some((i) => i.tags?.length)) return null;
    return [SWEET, SOUR, FRESH, SPICE].map((map) => Math.round(100 * ingredients.reduce((s, i) => {
        const v = (i.tags || []).map((t) => map[t] || 0);
        const avg = v.length ? (Math.max(...v) * 2 + v.reduce((a, b) => a + b, 0) / v.length) / 3 : 0;
        return s + avg * (Number(i.percent) || 0);
    }, 0) / total));
}
