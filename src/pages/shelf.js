import { html, icon, setHTML, debounce, skeletonCards, toast } from '../lib/ui.js';
import { listAllTobaccos, listMixIngredients, getPublishedMixes } from '../lib/api.js';
import { shelfIds, toggleShelf, matchShelf, customTobaccos } from '../lib/shelf.js';
import { sortTop } from '../lib/rating.js';
import { card, rowItem, href } from '../components.js';

const FOUND_LIMIT = 30;
const MIX_LIMIT = 60;

export function ShelfPage(el) {
    setHTML(el, html`
      <section class="page-head">
        <p class="eyebrow">Что есть дома</p>
        <h1 class="display display--sm">Моя полка</h1>
      </section>
      <section class="shelf">
        <label class="search search--sm">${icon('search')}<input id="sq" type="search" placeholder="Добавить табак: название или бренд" autocomplete="off" enterkeyhint="search">
          <button type="button" class="search__x" id="sx" aria-label="Закрыть поиск" hidden>${icon('x')}</button></label>
        <div class="shelf__found" id="found" hidden></div>
        <div class="chips chips--wrap" id="mine"></div>
      </section>
      <div id="result"></div>
    `);
    const $ = (s) => el.querySelector(s);
    const input = $('#sq');
    let catalog = null, ingredients = null, pool = [], seq = 0, alive = true;

    const title = (t) => (t.brand_name ? `${t.brand_name} · ${t.name}` : t.name);
    const onShelfList = () => { const ids = shelfIds(); return catalog.filter((t) => ids.has(String(t.id))); };
    const failed = (what) => html`<div class="empty"><b>Не удалось загрузить ${what}</b><span>Проверьте соединение</span>
      <button type="button" class="btn" id="retry">Повторить</button></div>`;
    const skeleton = () => html`<div class="grid">${skeletonCards(3)}</div>`;

    function paintFound() {
        const box = $('#found');
        const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        $('#sx').hidden = !input.value;
        box.hidden = !words.length || !catalog;
        if (box.hidden) return;
        const ids = shelfIds();
        const found = catalog.filter((t) => {
            const s = `${t.brand_name} ${t.name}`.toLowerCase();
            return words.every((w) => s.includes(w));
        });
        setHTML(box, found.length ? html`
          ${found.slice(0, FOUND_LIMIT).map((t) => {
              const on = ids.has(String(t.id));
              return html`<button type="button" class="shelf__item ${on ? 'on' : ''}" data-add="${t.id}" aria-pressed="${on}">
                <span><b>${t.name}</b><small>${t.brand_name || 'свой табак'}</small></span><em>${on ? 'На полке ✓' : '+ На полку'}</em></button>`;
          })}
          ${found.length > FOUND_LIMIT ? html`<div class="muted small shelf__more">Показаны первые ${FOUND_LIMIT} — уточните запрос</div>` : ''}`
            : html`<div class="muted small shelf__more">Ничего не нашли</div>`);
    }

    function paintMine() {
        setHTML($('#mine'), onShelfList().map((t) => html`<button type="button" class="chip shelf__chip" data-remove="${t.id}" title="Убрать с полки" aria-label="Убрать с полки: ${title(t)}">${title(t)} ${icon('x')}</button>`));
    }

    async function paintResult() {
        const my = ++seq;
        const box = $('#result');
        const empty = () => setHTML(box, html`<div class="empty empty--wide"><img src="/icons/icon-192.png" alt="">
          <b>Полка пустая</b><span>Найдите табаки, которые есть дома, — покажем миксы, которые можно забить прямо сейчас</span></div>`);
        pool = [];
        if (!shelfIds().size) { empty(); return; }
        if (!box.querySelector('.block')) setHTML(box, skeleton());
        try {
            // состав не загрузился вместе с каталогом — догружаем и возвращаем на полку свои табаки
            if (!ingredients) {
                const rows = await listMixIngredients();
                if (!alive) return;
                if (!ingredients) {
                    ingredients = rows;
                    catalog = [...catalog, ...customTobaccos(rows)];
                    paintFound(); paintMine();
                }
                if (my !== seq) return;
            }
            const mine = onShelfList();
            if (!mine.length) { empty(); return; }
            const match = matchShelf(ingredients, mine);
            const partial = [...match.almost, ...match.more];
            const mixes = await getPublishedMixes([...match.ready, ...partial.map((x) => x.id)]);
            if (!alive || my !== seq) return;
            const byId = new Map(mixes.map((m) => [String(m.id), m]));
            const pick = (ids) => sortTop(ids.map((id) => byId.get(String(id))).filter(Boolean));
            const ready = pick(match.ready);
            const almost = pick(match.almost.map((x) => x.id));
            const missing = new Map(partial.map((x) => [String(x.id), x.missing]));
            const count = (m) => missing.get(String(m.id)).length;
            // сначала те, где не хватает меньше; внутри — по рейтингу
            const more = pick(match.more.map((x) => x.id)).sort((a, b) => count(a) - count(b));
            const section = (name, list) => (list.length ? html`<section class="block">
                <div class="shelf__head"><h2 class="h2">${name} <span class="muted">${list.length}</span></h2></div>
                <div class="shelf__almost">${list.slice(0, MIX_LIMIT).map((m) => html`<div>${rowItem(m)}
                  <p class="shelf__miss">Не хватает: <b>${missing.get(String(m.id)).join(', ')}</b></p></div>`)}</div>
              </section>` : '');
            // «Случайный микс» берёт из первой непустой группы
            const [from, list] = [['Можно забить', ready], ['Не хватает 1', almost], ['Не хватает 2 и больше', more]]
                .find(([, l]) => l.length) || ['', []];
            pool = list;
            setHTML(box, html`
              <button type="button" class="btn btn--accent btn--lg" id="lucky">🎲 Случайный микс</button>
              <p class="shelf__from">${pool.length ? `Выбираем из группы «${from}»: ${pool.length}` : 'Пока выбирать не из чего'}</p>
              <section class="block">
                <div class="shelf__head"><h2 class="h2">Можно забить <span class="muted">${ready.length}</span></h2></div>
                ${ready.length ? html`<div class="grid">${ready.slice(0, MIX_LIMIT).map(card)}</div>`
                    : html`<p class="muted">Пока ни одного микса целиком. Добавьте ещё табаков.</p>`}
              </section>
              ${section('Не хватает 1', almost)}
              ${section('Не хватает 2 и больше', more)}`);
        } catch (e) {
            console.error(e);
            if (alive && my === seq) setHTML(box, failed('миксы'));
        }
    }

    async function load() {
        setHTML($('#result'), skeleton());
        try {
            const [all, rows] = await Promise.all([listAllTobaccos(), listMixIngredients().catch(() => null)]);
            ingredients = rows;
            catalog = [...all, ...customTobaccos(rows || [])];
        } catch (e) {
            console.error(e);
            if (alive) setHTML($('#result'), failed('табаки'));
            return;
        }
        if (!alive) return;
        paintFound(); paintMine(); paintResult();
    }

    el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-add],[data-remove],#lucky,#retry,#sx');
        if (!b) return;
        if (b.id === 'sx') { e.preventDefault(); input.value = ''; paintFound(); return; }
        if (b.id === 'retry') { catalog ? paintResult() : load(); return; }
        if (b.id === 'lucky') {
            if (pool.length) location.hash = href(pool[Math.floor(Math.random() * pool.length)]);
            else toast('Пока не из чего выбрать — добавьте табаков');
            return;
        }
        const added = toggleShelf(b.dataset.add ?? b.dataset.remove);
        toast(added ? 'Добавили на полку' : 'Убрали с полки');
        paintFound(); paintMine(); paintResult();
    });
    input.addEventListener('input', debounce(paintFound, 150));

    load();
    return () => { alive = false; };
}
