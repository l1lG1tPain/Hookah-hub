/* «Миксы на пробе»: идеи персонажей, которые уже кто-то курил. Три удачные пробы — и микс уходит в каталог. */
import { html, icon, setHTML, plural } from '../lib/ui.js';
import { ideasPool } from '../lib/api.js';
import { pageBar, goBack } from '../components.js';
import { bowl, coal, stops, segments } from '../lib/looks.js';
import { crewById, face, madeBy, emptyCrew } from '../lib/crew.js';
import { ideas, addIdea, patchIdea } from '../lib/ideas.js';
import { NEED } from '../lib/ideaRate.js';

export function LabPage(el) {
    let pool = null, tab = 'all', alive = true;
    const row = (x, meta) => { const s = segments(x.ing), c = crewById(x.crew); return html`<button type="button" class="labrow" data-open="${x.id}" style="--g1:${s[0][0]};--g2:${(s[1] || s[0])[0]};--s:${stops(s)}">${bowl('bowl--sm')}
        <span><small>${face(c)}${madeBy(c)}</small><b>${x.name}</b><span>${x.ing.map((i) => `${i.tobacco} ${i.percent}%`).join(', ')}</span>${meta}</span></button>`; };
    const dots = (n) => html`<em class="tries">${Array.from({ length: NEED }, (_, i) => html`<i class="${i < n ? 'on' : ''}"></i>`)} ${n >= NEED ? 'ждёт оценок повыше' : `ещё ${NEED - n} ${plural(NEED - n, 'проба', 'пробы', 'проб')} до каталога`}</em>`;
    function paint() {
        const mine = ideas().filter((x) => !x.pool || x.score);
        setHTML(el, html`${pageBar('Миксы на пробе')}<div class="narrow">
          <div class="seg seg--wide" role="tablist"><button type="button" role="tab" data-tab="all" aria-selected="${tab === 'all'}">Пробуют все</button><button type="button" role="tab" data-tab="mine" aria-selected="${tab === 'mine'}">Мои идеи${mine.length ? html` <span class="count">${mine.length}</span>` : ''}</button></div>
          ${tab === 'all' ? html`<p class="note">Эти миксы придумали персонажи, и кто-то их уже покурил. Попробуйте и оцените: три пробы со средней от 4, и микс попадёт в каталог.</p>
            <div class="rows">${!pool ? [1, 2, 3].map(() => html`<div class="row row--skel"><div class="skel"></div></div>`) : pool.length ? pool.map((x) => row(x, html`${dots(x.votes)}${x.mine ? html`<span class="ok small">${icon('check')} вы пробовали</span>` : ''}`))
                : emptyCrew('zumer', 'Пока пусто', 'Станьте первым: придумайте микс, забейте и оцените', html`<a class="btn btn--accent" href="#/ask">Придумать микс</a>`)}</div>`
            : html`<div class="rows lab__mine">${mine.length ? mine.map((x) => row(x, html`<em class="tries">${x.pub ? html`<span class="ok">${icon('check')} в каталоге</span>` : x.score ? html`${coal(x.score)} вы пробовали` : 'ещё не пробовали'}</em>`)) : emptyCrew('akulka', 'Здесь будут ваши идеи', 'Ответьте на пару вопросов, и мы придумаем микс', html`<a class="btn btn--accent" href="#/ask">Придумать микс</a>`)}</div>`}</div>`);
    }
    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/ask'); return; }
        const t = e.target.closest('[data-tab]'), o = e.target.closest('[data-open]');
        if (t) { tab = t.dataset.tab; paint(); }
        else if (o) {
            const id = o.dataset.open;
            if (tab === 'mine') { location.hash = `#/idea?id=${encodeURIComponent(id)}`; return; }
            const x = pool.find((y) => String(y.id) === id), had = ideas().find((y) => y.sid === x.id), c = crewById(x.crew);
            if (had) patchIdea(had.id, { votes: x.votes, avg: x.avg });
            const i = had || addIdea({ sid: x.id, pool: true, crew: x.crew, name: x.name, quote: c.result[0], scheme: x.ing.map((g) => g.percent).join('/'), tags: x.tags, ing: x.ing, votes: x.votes, avg: x.avg, ...(x.mine ? { score: x.mine, sent: true } : {}) });
            location.hash = `#/idea?id=${encodeURIComponent(i.id)}`;
        }
    });
    paint();
    ideasPool().then((r) => { pool = r; if (alive) paint(); }).catch(() => { pool = []; if (alive) paint(); });
    return () => { alive = false; };
}
