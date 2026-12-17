import { html, setHTML, cover, fmtScore } from '../lib/ui.js';
import { listMixes, listTobaccos } from '../lib/api.js';
import { rowItem, pageBar, goBack, href } from '../components.js';
import { look, coal } from '../lib/looks.js';
import { rankItems, MIN_VOTES } from '../lib/rating.js';

let tab = 'mixes';
let order = 'new'; // 'new' — все позиции от новых к старым, 'rating' — взвешенный рейтинг

const LEAD = {
    new: 'Всё свежее в каталоге: новые миксы и табаки от сообщества, с оценками и без.',
    rating: `Учитываем и среднюю оценку, и число голосов. В рейтинг попадают позиции, у которых от ${MIN_VOTES} оценок.`,
};

const podium = (items) => html`<section class="podium" aria-label="Первая тройка">${[[items[1], 2], [items[0], 1], [items[2], 3]].map(([x, n]) => html`
    <a class="podium__i podium__i--${n}" href="${href(x)}" ${look(x)}>${cover(x, 'podium__c')}
      <b>${x.name}</b><span class="podium__s">${coal(x.avg_score)}${fmtScore(x.avg_score)}</span><i>${n}</i></a>`)}</section>`;

export function TopPage(el, params) {
    if (['new', 'rating'].includes(params?.get('order'))) order = params.get('order');
    setHTML(el, html`
      ${pageBar('Топ сообщества')}
      <div class="top-ctrl">
        <div class="seg seg--wide" role="tablist" aria-label="Что показать"><button role="tab" data-tab="mixes">Миксы</button><button role="tab" data-tab="tobaccos">Табаки</button></div>
        <div class="pills" role="tablist" aria-label="Порядок"><button role="tab" data-order="new">Новые</button><button role="tab" data-order="rating">Рейтинг</button></div>
      </div>
      <div id="pod"></div>
      <div class="rows" id="list"></div>
      <p class="note" id="lead"></p>`);
    const list = el.querySelector('#list'), pod = el.querySelector('#pod');
    let seq = 0;

    async function load() {
        const my = ++seq;
        el.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
        el.querySelectorAll('[data-order]').forEach((b) => { b.setAttribute('aria-selected', b.dataset.order === order); b.classList.toggle('on', b.dataset.order === order); });
        el.querySelector('#lead').textContent = LEAD[order];
        pod.innerHTML = '';
        setHTML(list, Array.from({ length: 6 }, () => html`<div class="row row--skel"><div class="skel"></div></div>`));
        try {
            const get = tab === 'mixes' ? listMixes : listTobaccos;
            let items;
            if (order === 'new') items = await get({ sort: 'new', limit: 50 });
            else items = rankItems(await get({ sort: 'popular', limit: 100 })).slice(0, 50);
            if (my !== seq) return; // пользователь уже переключил вкладку
            const pods = order === 'rating' && items.length >= 3;
            if (pods) setHTML(pod, podium(items));
            setHTML(list, items.length ? items.slice(pods ? 3 : 0).map((x, i) => rowItem(x, order === 'rating' ? { rank: i + (pods ? 4 : 1) } : {}))
                : html`<div class="empty"><b>Пока пусто</b><span>${order === 'rating' ? 'Оценок ещё недостаточно для рейтинга' : 'Здесь появятся новинки'}</span></div>`);
        } catch {
            if (my === seq) setHTML(list, html`<div class="empty"><b>Не удалось загрузить</b></div>`);
        }
    }

    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/catalog'); return; }
        const b = e.target.closest('[data-tab]');
        if (b && b.dataset.tab !== tab) { tab = b.dataset.tab; load(); return; }
        const o = e.target.closest('[data-order]');
        if (o && o.dataset.order !== order) { order = o.dataset.order; load(); }
    });
    load();
}
