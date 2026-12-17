/* «Повторить, но слаще»: сдвигает доли прошлого микса по заметкам из дневника.
   Шаг небольшой, чтобы микс остался узнаваемым. Переносим 10% от табака с самой слабой нужной осью к самому сильному; если все одинаковы — добавляем щепотку нового. */
import { character } from './looks.js';
import { capOf, isAccent } from './mixer.js';

// заметка → [ось «Характера», направление, как называется в заголовке]
export const ASK = { слаще: [0, 1, 'слаще'], кислее: [1, 1, 'кислее'], 'меньше холода': [2, -1, 'теплее'] };
export const canTweak = (notes) => (notes || []).filter((n) => ASK[n]);

const axis = (t, k) => (character([{ tags: t.tags || [], percent: 100 }]) || [0, 0, 0, 0])[k];
const val = (ing, k) => (character(ing) || [0, 0, 0, 0])[k];

/** ing: [{ id, tobacco, brand, percent, tags }], pool — табаки для добавки (сначала свои). Возвращает { ing, changes: [текст] } или null */
export function tweak(ing, notes, pool = []) {
    let out = ing.map((i) => ({ ...i, tags: i.tags || [] }));
    const was = new Map(ing.map((i) => [i.tobacco, i.percent]));
    const asks = canTweak(notes);
    for (const n of asks) {
        const [k, dir] = ASK[n], start = val(out, k);
        let moved = false;
        for (let step = 0; step < (asks.length > 1 ? 1 : 2) && Math.abs(val(out, k) - start) < 6; step++) {
            const s = out.map((i) => ({ i, v: axis(i, k) * dir })).sort((a, b) => b.v - a.v);
            const to = s.find(({ i }) => i.percent + 5 <= capOf({ tags: i.tags })), from = [...s].reverse().find(({ i }) => i !== to?.i && i.percent > 5);
            if (!to || !from || to.v - from.v < 12) break;
            const d = Math.min(10, from.i.percent - 5, capOf({ tags: to.i.tags }) - to.i.percent);
            if (d < 5) break;
            from.i.percent -= d; to.i.percent += d; moved = true;
            if (from.i.percent <= 5 && out.length > 2 && dir < 0) { to.i.percent += from.i.percent; out = out.filter((x) => x !== from.i); }
        }
        if (dir > 0 && !moved && out.length < 4) {
            const sour = out.some((i) => i.tags.includes('кислый')), heavy = (t) => (sour && t.tags.some((x) => ['десертный', 'сливочный', 'ореховый'].includes(x)) ? 40 : 0);
            const add = pool.filter((t) => t.tags?.length && !isAccent(t) && !out.some((i) => i.tobacco === t.name)).map((t, o) => ({ t, v: axis(t, k) - heavy(t) - o * .01 })).filter((x) => x.v > 45).sort((a, b) => b.v - a.v)[0];
            const big = out.reduce((a, b) => (b.percent > a.percent ? b : a));
            if (add && big.percent >= 30) { big.percent -= 10; out.push({ id: add.t.id, tobacco: add.t.name, brand: add.t.brand_name, tags: add.t.tags, percent: 10 }); }
        }
    }
    const changes = [...out.filter((i) => was.get(i.tobacco) !== i.percent).map((i) => (was.has(i.tobacco) ? `${i.tobacco}: ${was.get(i.tobacco)} → ${i.percent}%` : `Добавили ${i.tobacco}, ${i.percent}%`)),
        ...ing.filter((i) => !out.some((o) => o.tobacco === i.tobacco)).map((i) => `Убрали ${i.tobacco}`)];
    if (!changes.length) return null;
    const max = Math.max(...out.map((i) => i.percent));
    out.forEach((i) => { i.role = isAccent(i) ? 'accent' : i.percent === max ? 'base' : 'support'; });
    return { ing: out, changes };
}
