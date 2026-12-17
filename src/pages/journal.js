import { html, icon, setHTML, plural, sheet, toast } from '../lib/ui.js';
import { journal, removeSession } from '../lib/journal.js';
import { listAllTobaccos } from '../lib/api.js';
import { state } from '../lib/store.js';
import { syncInfo } from '../lib/sync.js';
import { shelfItems, keyOf } from '../lib/shelf.js';
import { tweak, canTweak, ASK } from '../lib/tweak.js';
import { isIdea, addIdea } from '../lib/ideas.js';
import { emptyCrew } from '../lib/crew.js';
import { pageBar, goBack } from '../components.js';
import { bowl, coal, segments } from '../lib/looks.js';

const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const monthKey = (d) => d.getFullYear() * 12 + d.getMonth();
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function JournalPage(el) {
    function paint() {
        const list = journal();
        if (!list.length) {
            setHTML(el, html`${pageBar('Дневник')}${emptyCrew('vydra', 'Здесь будут ваши сессии', 'Забейте любой микс, а в конце поставьте оценку. Дневник запомнит, что понравилось и что поменять.', html`<a class="btn btn--accent" href="#/ask">Подобрать микс</a>`)}`);
            return;
        }
        const times = list.map((x) => +new Date(x.at)).sort((a, b) => a - b);
        const gap = times.length > 1 ? Math.round((times.at(-1) - times[0]) / 864e5 / (times.length - 1)) : null;
        const now = monthKey(new Date());
        const months = [3, 2, 1, 0].map((k) => list.filter((x) => monthKey(new Date(x.at)) === now - k).length), max = Math.max(1, ...months);
        const groups = new Map();
        list.forEach((x) => { const k = monthKey(new Date(x.at)); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
        setHTML(el, html`${pageBar('Дневник')}<div class="narrow">
          <a class="jstat" href="#/month"><div><span>${gap == null ? 'Записано' : 'Между чашами в среднем'}</span><b>${gap == null ? list.length : gap || '<1'}<small>${gap == null ? plural(list.length, 'сессия', 'сессии', 'сессий') : plural(gap || 1, 'день', 'дня', 'дней')}</small></b></div>
            <div class="jstat__b" role="img" aria-label="Сессий за четыре месяца: ${months.join(', ')}">${months.map((n, i) => html`<i style="height:${8 + 52 * n / max}px" class="${i === 3 ? 'on' : ''}"></i>`)}</div><em>Итоги месяца ${icon('chevron')}</em></a>
          ${[...groups].map(([, xs]) => html`<section class="sec"><h2 class="h2">${cap(new Date(xs[0].at).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', ''))}</h2>
            <div class="rows">${xs.map((x) => { const can = canTweak(x.notes); const d = new Date(x.at), s = segments(x.ing); return html`<article class="jrow" style="--g1:${s[0]?.[0] || '#A56BE0'};--g2:${(s[1] || s[0])?.[0] || '#A56BE0'}">
              <span class="jrow__d"><b>${d.getDate()}</b><small>${WD[d.getDay()]}</small></span>
              <a href="#/${isIdea(x.mix) ? 'idea' : 'mix'}?id=${encodeURIComponent(x.mix)}"><b>${x.name}</b><small>${x.min ? `${x.min} мин` : ''}</small>${x.notes?.length ? html`<span>${cap(x.notes.join(', '))}</span>` : ''}</a>
              ${x.score ? coal(x.score) : ''}${bowl('bowl--sm', s)}<button type="button" data-del="${x.id}" aria-label="Удалить запись">${icon('x')}</button>${can.length && x.ing?.length > 1 ? html`<button type="button" class="jrow__again" data-again="${x.id}">${icon('flame')} Повторить, но ${can.map((n) => ASK[n][2]).join(' и ')}</button>` : ''}</article>`; })}</div></section>`)}
          <p class="note">${syncInfo.status === 'off' ? (state.user ? 'Дневник хранится на этом устройстве.' : html`Дневник хранится только на этом устройстве. <a href="#/profile"><u>Войдите</u></a>, чтобы не потерять.`) : 'Дневник сохраняется в вашем аккаунте.'}</p></div>`);
    }
    /* «Повторить, но слаще»: сдвигаем доли и открываем как идею */
    async function repeat(id, btn) {
        const x = journal().find((j) => j.id === id);
        btn.disabled = true;
        try {
            const cat = await listAllTobaccos(), own = new Set(shelfItems().map((t) => keyOf(t.brand_name, t.name)));
            const find = (i) => cat.find((t) => t.name === i.tobacco && (!i.brand || t.brand_name === i.brand));
            const ing = x.ing.map((i) => { const t = find(i); return { id: t?.id ?? null, tobacco: i.tobacco, brand: t?.brand_name ?? i.brand ?? '', percent: i.percent, tags: t?.tags || i.tags || [] }; });
            const pool = [...cat.filter((t) => own.has(keyOf(t.brand_name, t.name))), ...cat.filter((t) => t.votes >= 3).sort((a, b) => b.avg_score - a.avg_score).slice(0, 60)];
            const r = tweak(ing, x.notes, pool);
            if (!r) { toast('Долями тут не поможешь: оба табака похожи. Попробуйте другой микс'); btn.disabled = false; return; }
            const w = new Map(); r.ing.forEach((i) => i.tags.forEach((t) => w.set(t, (w.get(t) || 0) + i.percent)));
            const n = addIdea({ crew: 'dev', base: x.mix, changes: r.changes, name: `${x.name.replace(/, (слаще|кислее|теплее)( и \S+)?$/, '')}, ${canTweak(x.notes).map((k) => ASK[k][2]).join(' и ')}`, quote: 'Сдвинула доли по твоей заметке. Сравни с прошлым разом.', tags: [...w].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => t), ing: r.ing });
            location.hash = `#/idea?id=${encodeURIComponent(n.id)}`;
        } catch (e) { console.error(e); toast('Не удалось загрузить каталог', 'err'); btn.disabled = false; }
    }
    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/profile'); return; }
        const again = e.target.closest('[data-again]');
        if (again) { repeat(again.dataset.again, again); return; }
        const b = e.target.closest('[data-del]');
        if (!b) return;
        const s = sheet(html`<div class="confirm"><h2 class="h2">Удалить запись?</h2><p class="muted">Вернуть её не получится.</p><div class="confirm__btns"><button type="button" class="btn btn--lg" data-close>Отмена</button><button type="button" class="btn btn--lg btn--danger" id="yes">Удалить</button></div></div>`);
        s.body.querySelector('#yes').onclick = () => { removeSession(b.dataset.del); s.close(); toast('Запись удалена'); paint(); };
    });
    paint();
}
