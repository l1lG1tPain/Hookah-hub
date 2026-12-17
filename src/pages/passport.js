/* «Паспорт вкуса»: чаша из вкусов, которым вы поставили 4–5 */
import { figure, crewById } from '../lib/crew.js';
import { battles } from '../lib/battle.js';
import { kindred } from '../lib/recap.js';
import { shareStory } from '../lib/story.js';
import { html, icon, setHTML, plural, toast } from '../lib/ui.js';
import { getItemsByIds, listMixes } from '../lib/api.js';
import { state, subscribe } from '../lib/store.js';
import { pageBar, goBack, rowItem, href } from '../components.js';
import { bowl, jar, tobaccoColor, look } from '../lib/looks.js';
import { TASTE_COLOR } from '../lib/tastes.js';

const MIN = 3;
export async function tasteProfile() {
    const liked = [...state.ratings.entries()].filter(([, s]) => s >= 4).map(([k, score]) => { const i = k.indexOf(':'); return { type: k.slice(0, i), id: k.slice(i + 1), score }; });
    // победители битв тоже говорят о вкусе: вес меньше, чем у оценки
    const won = Object.values(battles()).filter((x) => x.n && x.w / x.n > .5);
    if (liked.length < MIN && won.length < 3) return { liked: liked.length, parts: null };
    const [mixes, tobs] = await Promise.all(['mix', 'tobacco'].map((t) => getItemsByIds(t, liked.filter((x) => x.type === t).map((x) => x.id))));
    const w = new Map(), feel = { сладкий: 0, кислый: 0 };
    for (const x of [...mixes, ...tobs]) {
        const k = (state.ratings.get(`${x.type}:${x.id}`) || 4) - 3;
        for (const t of x.tags) {
            if (TASTE_COLOR[t]) w.set(t, (w.get(t) || 0) + k);
            if (t === 'сладкий' || t === 'десертный') feel.сладкий += k;
            if (['кислый', 'кислосладкий', 'цитрус'].includes(t)) feel.кислый += k;
        }
    }
    for (const x of won) for (const t of x.t || []) { if (TASTE_COLOR[t]) w.set(t, (w.get(t) || 0) + (x.w / x.n - .4)); if (t === 'сладкий' || t === 'десертный') feel.сладкий += .4; if (['кислый', 'кислосладкий', 'цитрус'].includes(t)) feel.кислый += .4; }
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 6), sum = top.reduce((s, [, v]) => s + v, 0);
    const byScore = (l) => [...l].sort((a, b) => state.ratings.get(`${b.type}:${b.id}`) - state.ratings.get(`${a.type}:${a.id}`))[0];
    return { liked: liked.length, won: won.length, parts: sum ? top.map(([t, v]) => [t, Math.round(v / sum * 100)]) : null, feel: feel.кислый > feel.сладкий ? 'с кислинкой' : feel.сладкий ? 'и сладкий' : '', mix: byScore(mixes), tob: byScore(tobs) };
}

export function PassportPage(el) {
    let alive = true;
    const msg = (b, s, btn) => setHTML(el, html`${pageBar('Паспорт вкуса')}<div class="empty empty--crew">${figure(crewById('dev'))}<b>${b}</b><span>${s}</span>${btn}</div>`);
    async function paint() {
        if (!state.ready) { setHTML(el, html`${pageBar('Паспорт вкуса')}<div class="skel detail__skel"></div>`); return; }
        if (!state.user && Object.values(battles()).filter((x) => x.w / x.n > .5).length < 3) { msg('Паспорт собирается из ваших оценок', 'Войдите и оцените несколько миксов или сыграйте в битву, это минута', html`<a class="btn btn--accent" href="#/battle">Сыграть в битву миксов</a><a class="btn btn--ghost" href="#/profile">Войти</a>`); return; }
        const p = await tasteProfile().catch(() => null);
        if (!alive) return;
        if (!p) { msg('Не удалось загрузить', 'Проверьте соединение', ''); return; }
        if (!p.parts) { const n = Math.max(1, MIN - p.liked); msg('Ещё чуть-чуть', `Поставьте «Хорошо» или «Отлично» ещё ${n} ${plural(n, 'миксу или табаку', 'миксам или табакам', 'миксам или табакам')}, и мы соберём чашу вашего вкуса`, html`<a class="btn btn--accent" href="#/battle">Сыграть в битву миксов</a><a class="btn btn--ghost" href="#/top?order=rating">Открыть топ</a>`); return; }
        const who = kindred(p.parts);
        const segs = p.parts.map(([t, v]) => [TASTE_COLOR[t], v]), max = p.parts[0][1];
        const best = p.parts.slice(0, 2).reduce((s, [, v]) => s + v, 0); // совпали два главных вкуса — почти 100%
        const next = (await listMixes({ sort: 'top', limit: 200 }).catch(() => [])).filter((m) => !state.ratings.has(`mix:${m.id}`))
            .map((m) => ({ m, s: Math.min(99, Math.round(100 * p.parts.reduce((s, [t, v]) => s + (m.tags.includes(t) ? v : 0), 0) / best)) })).filter((x) => x.s >= 45).sort((x, y) => y.s - x.s).slice(0, 4);
        if (!alive) return;
        setHTML(el, html`<div class="pass" style="--g1:${segs[0][0]};--g2:${(segs[1] || segs[0])[0]}"><img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">${pageBar('Паспорт вкуса')}
          <div class="pass__bowl">${bowl('bowl--lg', segs)}</div><h1>${p.parts[0][0]}${p.feel ? html`<br>${p.feel}` : ''}</h1>
          <p>Так выглядела бы чаша из всего, что вам понравилось: ${[p.liked ? `${p.liked} ${plural(p.liked, 'оценка', 'оценки', 'оценок')} от «Хорошо»` : '', p.won ? `${p.won} ${plural(p.won, 'победитель битв', 'победителя битв', 'победителей битв')}` : ''].filter(Boolean).join(', ')}</p>
          <div class="kin">${figure(who)}<span><small>По вкусу вы как</small><b>${who.name}</b><em>${who.about}</em></span></div>
          <button type="button" class="btn btn--accent btn--lg" data-story>${icon('share')} Картинка для сторис</button>
          <section class="panel bars">${p.parts.map(([t, v]) => html`<div><span>${t}</span><i><b style="width:${v / max * 100}%;background:${TASTE_COLOR[t]}"></b></i><strong>${v}%</strong></div>`)}</section>
          <div class="pass__two">${p.tob ? html`<a class="tile" href="${href(p.tob)}">${jar(tobaccoColor(p.tob), 1, 'jar--s')}<span>Любимый табак<b>${p.tob.name}</b></span></a>` : ''}${p.mix ? html`<a class="tile" href="${href(p.mix)}" ${look(p.mix)}>${bowl('bowl--sm')}<span>Любимый микс<b>${p.mix.name}</b></span></a>` : ''}</div>
          ${next.length ? html`<section class="sec"><h2 class="h2">Попробуйте ещё</h2><div class="rows">${next.map(({ m, s }) => rowItem(m, { right: html`<b class="pctm">${s}%</b>` }))}</div></section>` : ''}</div>`);
    }
    el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/profile'); return; }
        const b = e.target.closest('[data-story]');
        if (!b || b.disabled) return;
        b.disabled = true;
        try {
            const p = await tasteProfile(), who = kindred(p.parts);
            await shareStory({ segs: p.parts.map(([t, v]) => [TASTE_COLOR[t], v]), crew: who.id, kicker: 'Мой вкус', title: [`Я ${p.parts[0][0]}`, p.feel].filter(Boolean),
                stats: [...p.parts.slice(0, 2).map(([t, v]) => [`${v}%`, t]), [who.short || who.name, 'мой персонаж']], foot: state.user?.handle ? `hookahhub.netlify.app/u/${state.user.handle}` : 'hookahhub.netlify.app' }, 'hookah-hub-vkus');
        } catch (er) { console.error(er); toast('Не удалось собрать картинку', 'err'); }
        b.disabled = false;
    });
    paint();
    const off = subscribe(() => { if (!el.querySelector('.pass')) paint(); });
    return () => { alive = false; off(); };
}
