/* Микс, который придумал персонаж: состав с ролями, баланс, попробовать → оценить → создать как свой. */
import { html, icon, setHTML, toast, plural } from '../lib/ui.js';
import { listMixes } from '../lib/api.js';
import { state } from '../lib/store.js';
import { scoreIdea, canSend, NEED } from '../lib/ideaRate.js';
import { pageBar, goBack, rowItem, tag, coalScale, tobHref, stretch } from '../components.js';
import { look, bowl, jar, stack, segments, tobaccoColor, character, CHARACTER } from '../lib/looks.js';
import { ensureShelfInfo, findOnShelf, inShop, toggleShop, shelfIds, FULL } from '../lib/shelf.js';
import { crewById, face, figure, madeBy, emptyCrew } from '../lib/crew.js';
import { ROLE, why, diagnose } from '../lib/mixer.js';
import { compose, mixerData } from '../lib/compose.js';
import { getIdea, asMix } from '../lib/ideas.js';

export function IdeaPage(el, params) {
    const x = getIdea(params.get('id'));
    let alive = true;
    el.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) goBack('#/ask'); });
    if (!x) { setHTML(el, html`${pageBar('Идея')}${emptyCrew('akulka', 'Эта идея уже выветрилась', 'Идеи хранятся только на том устройстве, где их придумали', html`<a class="btn btn--accent" href="#/ask">Придумать новую</a>`)}`); return; }
    x.want ??= { t: Object.fromEntries(x.tags.map((t) => [t, 1])), a: {}, ban: [] };   // чужие и доработанные идеи пришли без ответов
    const crew = crewById(x.crew), base = x.ing[0], c = character(x.ing), d = diagnose(x.ing);

    /* Сколько людей уже попробовали и чего не хватает до каталога */
    function tries() {
        if (x.base) return '';
        const n = x.votes || 0;
        if (x.pub) return html`<section class="panel panel--lime idea__after"><b>Микс в каталоге</b><p>Его попробовали и похвалили. Автор: ${crew.name}.</p><a class="btn btn--light btn--lg" href="#/mix?id=${encodeURIComponent(x.pub)}">Открыть в каталоге</a></section>`;
        if (x.score && !state.user && canSend(x)) return html`<p class="note">Войдите, и ваша проба засчитается: после трёх удачных микс попадёт в каталог. <a href="#/profile"><u>Войти</u></a></p>`;
        if (!n || (x.score && !x.sent)) return '';
        return html`<p class="tries tries--big">${Array.from({ length: NEED }, (_, i) => html`<i class="${i < n ? 'on' : ''}"></i>`)} <span>${n >= NEED ? 'Проб хватает, но для каталога нужна средняя от 4' : `${n} ${plural(n, 'проба', 'пробы', 'проб')} из ${NEED}. Ещё ${NEED - n}, и микс попадёт в каталог`}</span></p>`;
    }

    function paint() {
        const have = x.ing.map((i) => findOnShelf(i.brand, i.tobacco)), shelf = shelfIds().size > 0;
        const miss = x.ing.filter((_, k) => !have[k]), listed = miss.length && miss.every((i) => inShop(i.brand, i.tobacco));
        const liked = x.score >= 4;
        setHTML(el, html`<div class="idea" ${look(asMix(x))}>${pageBar(x.base ? 'Доработка' : 'Идея на пробу', { right: html`<a class="rbtn" href="#/master?id=${encodeURIComponent(x.id)}" aria-label="Показать кальянщику">${icon('eye')}</a>` })}
          <div class="idea__cols"><div class="idea__art"><img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">${figure(crew)}${bowl('bowl--lg')}</div>
          <div class="idea__main">
            <header class="idea__head"><span class="made">${face(crew)}${x.base ? `Поправила ${crew.name}` : madeBy(crew)}</span><h1>${x.name}</h1><div class="tags">${x.tags.map((t) => tag(t))}</div></header>
            ${x.changes?.length ? html`<section class="panel"><h2 class="h2">Что изменили</h2><ul class="diff">${x.changes.map((c) => html`<li>${c}</li>`)}</ul></section>` : ''}
            ${tries()}
            ${x.score ? html`<section class="panel ${liked ? 'panel--lime' : ''} idea__after"><b>${x.mix ? 'Это уже ваш микс' : liked ? 'Зашло? Он может стать вашим' : 'Бывает. Попробуем другое сочетание'}</b>
                <p>${x.mix ? 'Он опубликован под вашим именем.' : liked ? 'Подправьте доли, дайте своё название и опубликуйте. Автором будете вы.' : 'Поменяйте одну долю на 5–10% или попросите другой вариант.'}</p>
                ${x.mix ? html`<a class="btn btn--light btn--lg" href="#/mix?id=${encodeURIComponent(x.mix)}">Открыть микс</a>` : html`<a class="btn ${liked ? 'btn--accent' : ''} btn--lg" href="#/create?idea=${encodeURIComponent(x.id)}">${icon('plus')} Создать такой микс</a>`}</section>`
                : html`<p class="bubble bubble--q">${x.quote}</p>`}
            ${x.score ? '' : html`<a class="btn btn--accent btn--lg" href="#/cook?id=${encodeURIComponent(x.id)}">${icon('flame')} ${x.base ? 'Забить' : 'Забить на пробу'}</a>`}
            <section class="panel"><div class="sec__h"><h2 class="h2">Состав</h2><span class="muted small">${(x.scheme || x.ing.map((i) => i.percent).join('/')).replace(/\//g, ' / ')}</span></div>
              ${stack(segments(x.ing))}
              <ul class="ing">${x.ing.map((i, k) => html`<li class="lnk">${stretch(tobHref(i.brand, i.tobacco, i.id), i.tobacco)}${jar(tobaccoColor(i), have[k] ? (have[k].grams == null ? 1 : have[k].grams / FULL) : shelf ? .015 : 1, 'jar--s')}
                <span class="ing__name"><b>${i.tobacco}</b><small>${i.brand}${have[k] ? ', есть дома' : ''}</small><em>${ROLE[i.role]}: ${why(i.tags, i.role, base.tags)}</em></span><span class="ing__pct">${i.percent}<small>%</small></span></li>`)}</ul>
              ${x.used !== x.src ? html`<p class="note">Только с вашей полки не сложилось, поэтому взяли ещё табак из каталога.</p>` : ''}
              ${miss.length ? html`<button type="button" class="btn btn--block" data-buy ${listed ? 'disabled' : ''}>${listed ? html`${icon('check')} В списке покупок` : html`${icon('cart')} ${miss.length === 1 ? `${miss[0].tobacco} в список покупок` : shelf ? `Недостающее в список покупок` : 'Всё в список покупок'}`}</button>` : ''}</section>
            ${c ? html`<section class="panel panel--glow"><h2 class="h2">Баланс</h2><div class="mini">${CHARACTER.map(([n, col], i) => html`<div><i><b style="width:${c[i]}%;background:${col}"></b></i><span>${n}</span></div>`)}</div>
              ${d ? html`<p class="diag ${d.ok ? 'ok' : 'low'}">${icon(d.ok ? 'check' : 'filter')} <span>${d.text}</span></p>` : ''}</section>` : ''}
            <section class="panel panel--ember rate"><h2 class="h2">${x.score ? 'Ваша оценка' : 'Уже попробовали?'}</h2>${coalScale(x.score || 0, 'try')}</section>
            <div class="idea__btns">${x.base || x.pool ? html`<a class="btn btn--lg" href="#/ask">${icon('dice')} Придумать другой</a>` : html`<button type="button" class="btn btn--lg" data-more>${icon('dice')} Другой вариант</button>`}${x.score || x.mix ? '' : html`<a class="btn btn--lg btn--ghost" href="#/create?idea=${encodeURIComponent(x.id)}">${icon('edit')} Создать микс</a>`}</div>
            <p class="note">Это не микс из каталога: состав посчитан по вкусам и долям, это не гарантия.</p>
          </div></div>
          <section class="sec" id="sure" hidden></section></div>`);
    }

    el.addEventListener('click', async (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.try) { const first = !x.score; Object.assign(x, await scoreIdea(x.id, +b.dataset.try)); if (!alive) return; paint(); sure(); toast(x.pub ? 'Микс ушёл в каталог' : first && x.sent ? 'Проба засчитана' : 'Оценка сохранена'); }
        else if ('buy' in b.dataset) { x.ing.filter((i) => !findOnShelf(i.brand, i.tobacco) && !inShop(i.brand, i.tobacco)).forEach((i) => toggleShop(i.brand, i.tobacco)); toast('Добавили в список покупок'); paint(); sure(); }
        else if ('more' in b.dataset) {
            b.disabled = true;
            el.querySelector('.idea__art .bowl')?.classList.add('spin');
            try {
                const [known] = await Promise.all([mixerData(), new Promise((r) => setTimeout(r, 500))]);
                const n = compose({ ...known, crew, want: x.want, src: x.src });
                if (!alive) return;
                if (n) location.replace(`#/idea?id=${encodeURIComponent(n.id)}`); else { toast('Варианты кончились, ответьте на вопросы заново'); b.disabled = false; }
            } catch { toast('Нет связи', 'err'); b.disabled = false; }
        }
    });

    let safe = null;
    /* Похожее из каталога — для тех, кто не хочет экспериментов */
    async function sure() {
        safe ??= (await listMixes({ sort: 'top', limit: 300 })).map((m) => {
            const w = m.tags.map((t) => x.want.t[t] || 0).sort((a, b) => b - a);
            return { m, s: m.tags.some((t) => x.want.ban.includes(t)) ? -1 : (w[0] || 0) + .6 * (w[1] || 0) + (m.avg_score || 3) * .15 };
        }).filter((y) => y.s > .8).sort((a, b) => b.s - a.s).slice(0, 3).map((y) => y.m);
        const box = el.querySelector('#sure');
        if (!alive || !safe.length || !box) return;
        box.hidden = false;
        setHTML(box, html`<h2 class="h2">Проверенное в том же духе</h2><div class="rows rows--2">${safe.map((m) => rowItem(m))}</div>`);
    }
    paint();
    sure().catch(() => {});
    ensureShelfInfo().then(() => { if (alive) { paint(); sure().catch(() => {}); } }).catch(() => {});
    return () => { alive = false; };
}
