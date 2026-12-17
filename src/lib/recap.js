// Итоги месяца по дневнику
import { journal } from './journal.js';
import { TASTE_COLOR } from './tastes.js';
import { CREW, crewById } from './crew.js';

export const keyOfMonth = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const monthName = (k, y = true) => new Date(`${k}-15T12:00`).toLocaleDateString('ru-RU', { month: 'long', ...(y ? { year: 'numeric' } : {}) }).replace(' г.', '');
export const months = () => [...new Set(journal().map((x) => keyOfMonth(new Date(x.at))))].sort();
const top = (m) => [...m].sort((a, b) => b[1] - a[1])[0];
const add = (m, k, v) => m.set(k, (m.get(k) || 0) + v);

/** Кто из персонажей ближе по вкусу. parts — [[вкус, доля %]] */
export function kindred(parts) {
    const s = CREW.map((c) => [c, (parts || []).reduce((a, [t, v]) => a + v * (c.bias.t[t] || 0), 0)]).sort((a, b) => b[1] - a[1])[0];
    return s[1] > 9 ? s[0] : crewById('akulka');
}
export function recap(key) {
    const list = journal().filter((x) => keyOfMonth(new Date(x.at)) === key);
    if (!list.length) return null;
    const tob = new Map(), taste = new Map(), wd = new Map(); let min = 0, g = 0;
    for (const x of list) {
        min += x.min || 0; g += x.g || 20; add(wd, new Date(x.at).getDay(), 1);
        for (const i of x.ing || []) { add(tob, i.tobacco, (x.g || 20) * i.percent / 100); for (const t of i.tags || []) if (TASTE_COLOR[t]) add(taste, t, i.percent); }
    }
    const sum = [...taste.values()].reduce((a, b) => a + b, 0), parts = [...taste].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, v]) => [t, Math.round(v / sum * 100)]);
    const rated = list.filter((x) => x.score).sort((a, b) => b.score - a.score || String(b.at).localeCompare(String(a.at)));
    return { key, n: list.length, min, g: Math.round(g), tob: top(tob), parts, best: rated[0] || null, avg: rated.length ? rated.reduce((s, x) => s + x.score, 0) / rated.length : null,
        day: ['воскресенье', 'понедельник', 'вторник', 'среду', 'четверг', 'пятницу', 'субботу'][top(wd)[0]], uniq: new Set(list.map((x) => x.mix)).size };
}
