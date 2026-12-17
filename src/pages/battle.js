/* Битва миксов: два рядом, тапаешь лучший, 12 пар → личный топ-5 */
import { html, icon, setHTML } from '../lib/ui.js';
import { listMixes } from '../lib/api.js';
import { pageBar, goBack, href } from '../components.js';
import { look, bowl, coal, knownIngredients } from '../lib/looks.js';
import { makeBattle, saveBattle, battles, DUELS } from '../lib/battle.js';
import { openPoll } from '../lib/pollSheet.js';
import { CREW, any, emptyCrew, face } from '../lib/crew.js';

/** Кегль, при котором самое длинное слово влезает в строку */
const wordFit = (s, max, w) => `${Math.min(max, w / (Math.max(...s.split(/[\s-]+/).map((x) => x.length)) * .87)).toFixed(1)}px`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function BattlePage(el) {
    let g = null, alive = true, lock = false, host = any(CREW);
    const art = (m) => (m.cover_url ? html`<img class="bt__img" src="${m.cover_url}" alt="" draggable="false">` : bowl('bowl--lg'));
    const side = ({ mix: m }, k) => html`<button type="button" class="bt" data-w="${k}" ${look(m)}>${art(m)}<b style="font-size:${wordFit(m.name, 24, 166)}">${m.name}</b><small>${knownIngredients(m.id)?.map((x) => x.tobacco).join(', ') || m.tags.slice(0, 3).join(', ')}</small></button>`;

    function paint() {
        if (g.over) return finish();
        const [a, b] = g.pair, heat = Math.min(5, 1 + Math.floor(g.done / DUELS * 5));
        setHTML(el, html`<div class="battle">${pageBar('Битва миксов', { right: html`<span class="battle__n">${g.done + 1}<small>/${DUELS}</small></span>` })}
          <div class="battle__p"><i style="width:${g.done / DUELS * 100}%"></i><span style="left:${g.done / DUELS * 100}%">${coal(heat)}</span></div>
          <div class="battle__two">${side(a, 0)}${side(b, 1)}<i class="vs">или</i></div>
          <button type="button" class="btn btn--link battle__skip" data-w="x">Не могу выбрать</button></div>`);
    }
    function finish() {
        const r = g.result(), top = r.slice(0, 5);
        if (!g.saved) { g.saved = true; saveBattle(r); }
        setHTML(el, html`<div class="battle">${pageBar('Ваш топ-5')}<div class="narrow">
          <a class="btop" href="${href(top[0].mix)}" ${look(top[0].mix)}>${art(top[0].mix)}<span><small>Победитель</small><b style="font-size:${wordFit(top[0].mix.name, 27, 190)}">${top[0].mix.name}</b></span></a>
          <div class="rows">${top.slice(1).map(({ mix: m }, i) => html`<a class="row" href="${href(m)}" ${look(m)}><span class="row__rank">${i + 2}</span><span class="row__cover cover cover--look">${bowl('bowl--sm')}</span><div class="row__main"><div class="row__title">${m.name}</div><div class="row__sub">${m.tags.slice(0, 3).join(', ')}</div></div></a>`)}</div>
          <p class="said">${face(host)}<span><b>${host.name}</b>${any(['Записал победителей в паспорт вкуса.', 'Теперь я знаю, чем тебя удивить.', 'Отличный набор. Забивай по списку.'])}</span></p>
          <a class="btn btn--accent btn--lg" href="#/cook?id=${encodeURIComponent(top[0].mix.id)}">${icon('flame')} Забить победителя</a>
          <div class="idea__btns"><button type="button" class="btn btn--lg" data-poll>${icon('users')} Спросить друзей</button><button type="button" class="btn btn--lg" data-new>Ещё битва</button></div>
          <a class="btn btn--link" href="#/passport">Посмотреть паспорт вкуса</a></div></div>`);
    }
    async function start() {
        host = any(CREW);
        setHTML(el, html`${pageBar('Битва миксов')}<div class="skel detail__skel"></div>`);
        try {
            const seen = battles(), all = await listMixes({ sort: 'top', limit: 120 });
            if (!alive) return;
            // сначала те, что ещё не дрались; немного случайности, чтобы пары не повторялись
            const pool = all.map((m) => ({ m, v: (seen[m.id]?.n || 0) / 3 + Math.random() * 1.4 })).sort((a, b) => a.v - b.v).map((x) => x.m);
            if (pool.length < 8) { setHTML(el, html`${pageBar('Битва миксов')}${emptyCrew('kozlina', 'Маловато бойцов', 'Нужно хотя бы восемь миксов')}`); return; }
            g = makeBattle(pool); paint();
        } catch { if (alive) setHTML(el, html`${pageBar('Битва миксов')}${emptyCrew('dev', 'Не удалось загрузить миксы', 'Проверьте соединение', html`<button type="button" class="btn" data-new>Повторить</button>`)}`); }
    }
    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/'); return; }
        const b = e.target.closest('button');
        if (!b || lock) return;
        if ('new' in b.dataset) start();
        else if ('poll' in b.dataset) openPoll(g.result().slice(0, 4).map((x) => x.mix));
        else if (b.dataset.w != null) {
            const w = b.dataset.w === 'x' ? null : +b.dataset.w;
            try { navigator.vibrate?.(10); } catch { /* нет вибро */ }
            const next = () => { lock = false; g.pick(w); paint(); el.querySelector('.battle__two')?.classList.add('in'); };
            if (calm()) return next();
            lock = true;
            el.querySelectorAll('.bt').forEach((x, i) => x.classList.add(w == null ? 'draw' : i === w ? 'win' : 'lose'));
            setTimeout(next, 330);
        }
    });
    start();
    return () => { alive = false; };
}
