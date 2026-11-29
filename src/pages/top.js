import { html, setHTML } from '../lib/ui.js';
import { listMixes, listTobaccos } from '../lib/api.js';
import { rowItem } from '../components.js';
import { rankItems, MIN_VOTES } from '../lib/rating.js';

let tab = 'mixes';
let order = 'new'; // 'new' — все позиции от новых к старым, 'rating' — взвешенный рейтинг

const LEAD = {
    new: 'Всё свежее в каталоге: новые миксы и табаки от сообщества, с оценками и без.',
    rating: `Учитываем и среднюю оценку, и число голосов — так случайные «пятёрки» не перебивают проверенную классику. В рейтинг попадают позиции с ${MIN_VOTES}+ оценками.`,
};

export function TopPage(el) {
    setHTML(el, html`
      <section class="page-head">
        <p class="eyebrow">Рейтинг сообщества</p>
        <h1 class="display display--sm">Топ <em>Hookah Hub</em></h1>
        <p class="lead" id="lead"></p>
        <div class="top-ctrl">
          <div class="seg" role="tablist" aria-label="Что показать">
            <button role="tab" data-tab="mixes">Миксы</button>
            <button role="tab" data-tab="tobaccos">Табаки</button>
          </div>
          <div class="seg seg--sm" role="tablist" aria-label="Порядок">
            <button role="tab" data-order="new">Новые</button>
            <button role="tab" data-order="rating">Рейтинг</button>
          </div>
        </div>
      </section>
      <div class="rows" id="list"></div>
    `);
    const list = el.querySelector('#list');
    let seq = 0;

    async function load() {
        const my = ++seq;
        el.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
        el.querySelectorAll('[data-order]').forEach((b) => b.setAttribute('aria-selected', b.dataset.order === order));
        el.querySelector('#lead').textContent = LEAD[order];
        list.classList.toggle('rows--top', order === 'rating');
        setHTML(list, Array.from({ length: 6 }, () => html`<div class="row row--skel"><div class="skel"></div></div>`));
        try {
            const get = tab === 'mixes' ? listMixes : listTobaccos;
            let items;
            if (order === 'new') items = await get({ sort: 'new', limit: 50 });
            else items = rankItems(await get({ sort: 'popular', limit: 100 })).slice(0, 50);
            if (my !== seq) return; // пользователь уже переключил вкладку
            setHTML(list, items.length ? items.map((x, i) => rowItem(x, order === 'rating' ? { rank: i + 1 } : {}))
                : html`<div class="empty"><b>Пока пусто</b><span>${order === 'rating' ? 'Оценок ещё недостаточно для рейтинга' : 'Здесь появятся новинки'}</span></div>`);
        } catch {
            if (my === seq) setHTML(list, html`<div class="empty"><b>Не удалось загрузить</b></div>`);
        }
    }

    el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b && b.dataset.tab !== tab) { tab = b.dataset.tab; load(); return; }
        const o = e.target.closest('[data-order]');
        if (o && o.dataset.order !== order) { order = o.dataset.order; load(); }
    });
    load();
}
