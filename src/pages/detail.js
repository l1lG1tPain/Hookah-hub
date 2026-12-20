import { html, icon, setHTML, cover, fmtScore, votesText, SCORES, toast, shareLink, shareUrl, avatar, sheet, plural } from '../lib/ui.js';
import { getMix, getTobacco, mixesWithTobacco, getAuthor, deleteMix, attachImage, similarTobaccos } from '../lib/api.js';
import { photoField, bindPhoto } from '../lib/photo.js';
import { pickMix } from './compare.js';
import { openGrams } from '../lib/gramsSheet.js';
import { DEMO } from '../lib/supabase.js';
import { state, myScore, setRating, subscribe, refreshUser } from '../lib/store.js';
import { favButton, distribution, card, rowItem, tag, coalScale, tobHref, stretch } from '../components.js';
import { onShelf, toggleShelf, findOnShelf, ensureShelfInfo, gramsOf, setGrams, inShop, toggleShop, FULL, LOW } from '../lib/shelf.js';
import { look, bowl, jar, coal, stack, segments, tobaccoColor, character, CHARACTER, rememberIngredients } from '../lib/looks.js';
import { openPoll } from '../lib/pollSheet.js';
import { cheerFor, face, figure, crewById } from '../lib/crew.js';
import { hasRating, votesLeft } from '../lib/rating.js';

export function DetailPage(el, type, id) {
    let item = null;
    setHTML(el, html`<div class="detail detail--loading"><div class="skel detail__skel"></div><div class="skel skel--title"></div><div class="skel skel--line"></div></div>`);

    const back = () => (history.length > 1 ? history.back() : (location.hash = '#/'));

    function yourRating() {
        const mine = myScore(type, id);
        return html`<div class="rate">
          <h2 class="h2">${mine ? 'Ваша оценка' : 'Пробовали? Оцените углями'}</h2>
          ${coalScale(mine)}
          ${state.user ? '' : html`<p class="muted small">Чтобы оценка засчиталась, нужно войти</p>`}
        </div>`;
    }

    /* Блок «На полке» у табака: есть или нет, сколько граммов */
    function shelfBlock() {
        if (!onShelf(id)) {
            return html`<div class="onshelf onshelf--no"><span>${icon('jars')} Нет на вашей полке</span>
              <div class="onshelf__b"><button type="button" class="btn btn--accent" data-shelf>${icon('plus')} На полку</button>
              <button type="button" class="btn" data-shop>${icon('cart')} ${inShop(item.brand_name, item.name) ? 'В списке' : 'Купить'}</button></div></div>`;
        }
        const g = gramsOf(id);
        return html`<div class="onshelf"><span class="ok">${icon('check')} На вашей полке</span>
          ${g == null ? html`<p class="muted">Укажите, сколько осталось, и мы будем списывать граммы после каждой сессии.</p>`
            : html`<div class="onshelf__g"><b>${String(g).replace('.', ',')}<small>г</small></b><span>${g <= LOW ? 'кончается' : `хватит на ${Math.floor(g / 10)} ${plural(Math.floor(g / 10), 'чашу', 'чаши', 'чаш')} по 10 г`}</span></div>
              <div class="lvl"><i style="width:${Math.min(100, g / FULL * 100)}%;background:${tobaccoColor(item)}"></i></div>`}
          <div class="onshelf__b"><button type="button" class="btn" data-grams>${icon('edit')} ${g == null ? 'Указать граммы' : 'Уточнить граммы'}</button>
            <button type="button" class="btn" data-shelf>Кончился</button></div></div>`;
    }

    function meters(ing) {
        const c = character(ing);
        return c ? html`<section class="panel panel--glow"><h2 class="h2">Характер</h2>
            <div class="meters">${CHARACTER.map(([n, col], i) => html`<div class="meter"><span>${n}<b>${c[i]}</b></span>
              <div>${Array.from({ length: 10 }, (_, k) => html`<i style="${k < Math.round(c[i] / 10) ? `background:${col}` : ''}"></i>`)}</div></div>`)}</div>
            <p class="muted small">Считаем по вкусам табаков и их долям</p></section>` : '';
    }

    function composition(x) {
        const ing = x.ingredients;
        if (!ing?.length) return '';
        const have = ing.map((i) => findOnShelf(i.brand, i.tobacco));
        const missing = ing.filter((_, i) => !have[i]);
        const any = have.some(Boolean);
        return html`<section class="panel">
          <div class="sec__h"><h2 class="h2">Состав</h2>${any ? html`<span class="${missing.length ? 'muted' : 'ok'} small">${missing.length ? `не хватает ${missing.length}` : html`${icon('check')} всё есть дома`}</span>` : ''}</div>
          ${x.cover_url ? html`<div class="comp__bowl">${bowl('', segments(ing))}</div>` : ''}
          ${stack(segments(ing))}
          <ul class="ing">${ing.map((i, n) => {
              const g = have[n]?.grams;
              return html`<li class="lnk">${stretch(tobHref(i.brand, i.tobacco), i.tobacco)}${jar(tobaccoColor(i), have[n] ? (g == null ? 1 : g / FULL) : 0.015, 'jar--s')}
              <span class="ing__name"><b>${i.tobacco}</b><small>${[i.brand || 'свой табак', have[n] ? (g == null ? 'есть дома' : `есть ${String(g).replace('.', ',')} г`) : ''].filter(Boolean).join(' · ')}</small></span>
              <span class="ing__pct">${i.percent}<small>%</small></span></li>`;
          })}</ul>
          <div class="mixactions">
            <button type="button" class="btn" id="compare">${icon('swap')} Сравнить</button>
            <a class="btn" href="#/master?id=${encodeURIComponent(x.id)}">${icon('qr')} Кальянщику</a>
          </div>
          <button type="button" class="btn btn--block" id="askFriends">${icon('users')} Спросить друзей</button>
          ${any && missing.length ? html`<button type="button" class="btn btn--block" id="buyMissing">${icon('cart')} ${missing.length === 1 ? `${missing[0].tobacco} в список покупок` : 'Недостающее в список покупок'}</button>` : ''}
        </section>`;
    }

    function paint() {
        const x = item, mix = type === 'mix';
        setHTML(el, html`<article class="detail ${x.cover_url ? 'detail--photo' : ''}" ${look(x)}>
          <div class="detail__bar bar">
            <button type="button" class="rbtn" id="back" aria-label="Назад">${icon('back')}</button><span class="spacer"></span>
            <button type="button" class="rbtn" id="share" aria-label="Поделиться">${icon('share')}</button>${favButton(type, id, 'rbtn')}
          </div>
          <div class="detail__hero">
            ${x.cover_url ? '' : html`<img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">`}
            ${cover(x, 'detail__cover', 'bowl--lg', true)}
          </div>
          <div class="detail__cols">
            <div class="detail__main">
              <header class="detail__head">
                <h1>${x.name}</h1>
                ${mix ? '' : html`<p class="detail__brand">${[x.brand_name, x.line_name].filter(Boolean).join(', ')}</p>`}
                <button type="button" class="detail__score" data-jump>${hasRating(x) ? html`${coal(x.avg_score)}<b>${fmtScore(x.avg_score)}</b>` : ''}<span>${x.votes ? votesText(x.votes) : 'Пока без оценок'}</span></button>
                ${x.tags?.length ? html`<div class="tags">${x.tags.map((t) => tag(t))}</div>` : ''}
              </header>
              ${mix ? html`<a class="btn btn--accent btn--lg detail__go" href="#/cook?id=${encodeURIComponent(id)}">${icon('flame')} Забить этот микс</a>` : ''}
              ${mix ? composition(x) : html`<section class="panel shelf-slot">${shelfBlock()}</section>`}
              ${mix ? meters(x.ingredients) : ''}
              ${x.description ? html`<p class="prose">${x.description}</p>` : ''}
              ${mix && cheerFor(x) ? html`<p class="said">${face(cheerFor(x).crew)}<span><b>${cheerFor(x).crew.name}</b>${cheerFor(x).text}</span></p>` : ''}
              ${mix ? html`<div id="author" class="author-slot"></div>` : ''}
              <div id="related"></div>
            </div>
            <aside class="detail__side" id="rate-anchor">
              <section class="panel panel--ember" id="rate">${yourRating()}</section>
              ${x.votes ? html`<section class="panel scorebox">
                <div class="sec__h"><h2 class="h2">Как оценили</h2><span class="muted small">${hasRating(x) ? votesText(x.votes) : `для рейтинга нужно ещё ${votesLeft(x)}`}</span></div>
                ${(x.own_votes ?? x.votes) ? distribution(x.dist, x.own_votes ?? x.votes) : ''}</section>` : ''}
            </aside>
          </div>
        </article>`);

        el.querySelector('#back').onclick = back;
        el.querySelector('#compare')?.addEventListener('click', () => pickMix((other) => { location.hash = `#/compare?a=${encodeURIComponent(item.id)}&b=${encodeURIComponent(other)}`; }, item.id));
        el.querySelector('#askFriends')?.addEventListener('click', () => openPoll([item]));
        el.querySelector('#buyMissing')?.addEventListener('click', () => {
            item.ingredients.filter((i) => !findOnShelf(i.brand, i.tobacco) && !inShop(i.brand, i.tobacco)).forEach((i) => toggleShop(i.brand, i.tobacco));
            toast('Добавили в список покупок');
        });
        el.querySelector('#share').onclick = () => {
            const lines = [`${type === 'mix' ? 'Микс' : 'Табак'} «${x.name}»${hasRating(x) ? ` — ${fmtScore(x.avg_score)}/5` : ''}`];
            if (x.brand_name) lines.push(`${x.brand_name}${x.line_name ? ' · ' + x.line_name : ''}`);
            if (x.ingredients?.length) lines.push('', ...x.ingredients.map((i) => `▸ ${i.brand ? i.brand + ' ' : ''}${i.tobacco || i.custom_title} — ${i.percent}%`));
            if (hasRating(x)) lines.push('', `${votesText(x.votes)}${x.ext_votes ? '' : ' на Hookah Hub'}`);
            lines.push('', 'Забьём?');
            shareLink({ title: x.name, text: lines.join('\n'), url: shareUrl(type, id), item: x, type });
        };
        if (type === 'tobacco') loadRelated();
        if (type === 'mix') loadAuthor();
    }

    async function loadAuthor() {
        const box = el.querySelector('#author');
        if (!box) return;
        const a = item.author_id ? await getAuthor(item.author_id).catch(() => null) : null;
        const mine = state.user && item.author_id && state.user.id === item.author_id;
        setHTML(box, html`
          ${a ? html`<a class="author-chip" href="#/author?id=${a.id}">${avatar(a, 'avatar--xs')}<span>Автор: <b>${a.name}</b></span>${icon('chevron')}</a>`
              : html`<span class="author-chip author-chip--static">${avatar({ name: 'Hookah Hub' }, 'avatar--xs')}<span>Автор: <b>Hookah Hub</b></span></span>`}
          ${mine && !DEMO ? html`<button class="btn btn--sm btn--ghost" id="photoMix">${icon('plus')} Фото</button>` : ''}
          ${mine ? html`<a class="btn btn--sm btn--ghost" href="#/create?id=${encodeURIComponent(item.id)}">Изменить</a>` : ''}
          ${mine ? html`<button class="btn btn--sm btn--ghost danger" id="delMix">${icon('trash')} Удалить</button>` : ''}`);
        box.querySelector('#photoMix')?.addEventListener('click', changePhoto);
        box.querySelector('#delMix')?.addEventListener('click', confirmDelete);
    }

    function changePhoto() {
        const s = sheet(html`<div class="tform"><h2 class="h2">Фото микса</h2>${photoField('Выбрать фото')}
          <button class="btn btn--accent btn--lg" id="savePhoto" disabled>Сохранить</button></div>`);
        const ph = bindPhoto(s.body), btn = s.body.querySelector('#savePhoto');
        s.body.addEventListener('change', () => setTimeout(() => { btn.disabled = !ph.get(); }, 400));
        btn.onclick = async () => {
            btn.disabled = true; btn.textContent = 'Загружаем…';
            try { item.cover_url = await attachImage('mix', item.id, ph.get()); s.close(); toast('Фото обновлено'); paint(); }
            catch (e) { toast(e.message || 'Не удалось', 'err'); btn.disabled = false; btn.textContent = 'Сохранить'; }
        };
    }

    function confirmDelete() {
        const s = sheet(html`<div class="confirm">
            <h2 class="h2">Удалить микс?</h2>
            <p class="muted">«${item.name}» пропадёт из каталога вместе с оценками. Это нельзя отменить.</p>
            <div class="confirm__btns">
              <button class="btn btn--lg" data-close>Отмена</button>
              <button class="btn btn--lg btn--danger" id="yes">Удалить</button>
            </div></div>`);
        s.body.querySelector('#yes').onclick = async () => {
            try { await deleteMix(item.id); s.close(); toast('Микс удалён'); refreshUser(); location.hash = '#/profile'; }
            catch (e) { toast(e.message || 'Не удалось удалить', 'err'); }
        };
    }

    async function loadRelated() {
        const [mixes, alike] = await Promise.all([mixesWithTobacco(item.name, item.brand_name).catch(() => []), similarTobaccos(item).catch(() => [])]);
        const box = el.querySelector('#related');
        if (!box) return;
        setHTML(box, html`${mixes.length ? html`<section class="sec"><h2 class="h2">Миксы с этим табаком</h2><div class="hscroll">${mixes.slice(0, 10).map(card)}</div></section>` : ''}
          ${alike.length ? html`<section class="sec"><h2 class="h2">Чем заменить</h2><p class="muted small">Похожие по вкусу, если этот кончился</p>
            <div class="rows">${alike.map((t) => rowItem(t, { sub: `${t.brand_name}, ${t.tags.slice(0, 3).join(', ')}`, right: html`<b class="pctm">${t.match}%</b>` }))}</div></section>` : ''}`);
    }

    async function load() {
        try {
            item = type === 'mix' ? await getMix(id) : await getTobacco(id);
        } catch (e) { console.error(e); item = undefined; }
        if (!item) {
            setHTML(el, html`<div class="empty empty--crew empty--page">${figure(crewById('kozlina'))}
              <b>${item === null ? 'Не нашли такую позицию' : 'Не удалось загрузить'}</b>
              <a class="btn" href="#/">На главную</a></div>`);
            return;
        }
        document.title = `${item.name} — Hookah Hub`;
        if (item.ingredients) rememberIngredients(item.id, item.ingredients);
        await ensureShelfInfo().catch(() => {});
        paint();
    }

    el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-jump]')) { el.querySelector('#rate-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
        const slot = () => setHTML(el.querySelector('.shelf-slot'), shelfBlock());
        if (e.target.closest('[data-shelf]')) { toast(toggleShelf(id, item) ? 'Добавили на полку' : 'Убрали с полки'); slot(); return; }
        if (e.target.closest('[data-shop]')) { toast(toggleShop(item.brand_name, item.name) ? 'Добавили в список покупок' : 'Убрали из списка'); slot(); return; }
        if (e.target.closest('[data-grams]')) { openGrams(item, slot); return; }
        const b = e.target.closest('[data-score]');
        if (!b) return;
        if (!state.user) { toast('Войдите, чтобы оценить'); location.hash = '#/profile'; return; }
        const n = Number(b.dataset.score);
        try {
            await setRating(type, id, n);
            toast(`Оценка «${SCORES.find((s) => s.n === n).label}» сохранена`);
            const fresh = type === 'mix' ? await getMix(id) : await getTobacco(id);
            if (fresh) { item = fresh; paint(); }
        } catch {
            toast('Не удалось сохранить оценку', 'err');
        }
    });

    const unsub = subscribe(() => {
        const box = el.querySelector('#rate');
        if (box) setHTML(box, yourRating());
    });

    load();
    return () => { unsub(); document.title = 'Hookah Hub'; };
}
