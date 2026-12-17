// Битва миксов: 8 миксов, 3 круга по 4 пары (швейцарская система: сильные встречаются с сильными). Итог — топ-5.
//   hh-battle — { id микса: { w: победы, n: бои, t: вкусы, at } }, учитывается в паспорте вкуса
import { changed } from './bus.js';

const KEY = 'hh-battle', MAX = 120;
export const battles = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export function saveBattle(list) {
    const all = battles(), at = new Date().toISOString();
    for (const { mix, pts } of list) { const x = all[mix.id] || { w: 0, n: 0 }; all[mix.id] = { w: x.w + pts, n: x.n + 3, t: mix.tags, name: mix.name, at }; }
    const keep = Object.entries(all).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, MAX);
    try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep))); changed(); } catch { /* память заполнена */ }
}
export const ROUNDS = 3, SIZE = 8, DUELS = ROUNDS * SIZE / 2;

export function makeBattle(mixes) {
    const p = mixes.slice(0, SIZE).map((mix, i) => ({ mix, pts: 0, beat: [], met: new Set(), i }));
    let queue = [], done = 0;
    const order = () => [...p].sort((a, b) => b.pts - a.pts || strength(b) - strength(a) || a.i - b.i);
    const strength = (x) => x.beat.reduce((s, y) => s + y.pts, 0);
    const pairUp = () => {
        const left = order(); queue = [];
        while (left.length) { const a = left.shift(), k = Math.max(0, left.findIndex((b) => !a.met.has(b.i))); queue.push([a, left.splice(k, 1)[0]]); }
    };
    pairUp();
    return {
        get pair() { return queue[0]; }, get done() { return done; },
        /** w: 0 или 1 — победитель, null — ничья */
        pick(w) {
            const [a, b] = queue.shift(); a.met.add(b.i); b.met.add(a.i); done++;
            if (w == null) { a.pts += .5; b.pts += .5; } else { const win = w ? b : a; win.pts++; win.beat.push(w ? a : b); }
            if (!queue.length && done < DUELS) pairUp();
        },
        get over() { return done >= DUELS; }, result: order,
    };
}
