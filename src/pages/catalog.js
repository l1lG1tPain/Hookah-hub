import { figure, crewById } from '../lib/crew.js';
import { html, icon, setHTML, debounce, skeletonCards, sheet, toast, plural } from '../lib/ui.js';
import { listMixes, listTobaccos, listBrands } from '../lib/api.js';
import { state as store } from '../lib/store.js';
import { card, tasteChip } from '../components.js';
import { TASTES, TASTE_GROUPS } from '../lib/tastes.js';
import { openTobaccoSheet } from '../lib/tobaccoForm.js';
import { DEMO } from '../lib/supabase.js';

const SORTS = [['new', 'Новые'], ['top', 'Лучшие'], ['popular', 'Популярные']];
const PAGE = 60;

// фильтры переживают переходы между страницами
const f = { tab: 'mixes', q: '', sort: 'new', tags: new Set(), brands: new Set() };
let brandsCache = null;
// загруженное и место прокрутки: чтобы «назад» из карточки не отбрасывал в начало списка
let back = null;
const keyNow = () => JSON.stringify([f.tab, f.q.trim(), f.sort, [...f.tags], [...f.brands]]);

export function CatalogPage(el, params) {
    // ссылка с главной: #/catalog?tag=свежий — начинает с чистого фильтра
    const tagParam = params?.get('tag');
    if (tagParam && TASTES.includes(tagParam)) { f.tags = new Set([tagParam]); f.brands.clear(); f.q = ''; f.tab = 'mixes'; f.sort = 'top'; }
    if (['mixes', 'tobaccos'].includes(params?.get('tab'))) f.tab = params.get('tab');

    setHTML(el, html`
      <header class="chead bar"><h1>Каталог</h1>
        <a class="chead__top" href="#/top">${icon('trophy')} Топ</a></header>
      <div class="cbar">
        <label class="search">${icon('search')}
          <input id="q" type="search" placeholder="Микс, табак или бренд" value="${f.q}" autocomplete="off" enterkeyhint="search">
          <button type="button" class="search__x" id="qClear" aria-label="Очистить" ${f.q ? '' : 'hidden'}>${icon('x')}</button></label>
        <a class="rbtn rbtn--lg" id="plusBtn" href="#/create">${icon('plus')}</a>
      </div>
      <div class="seg seg--wide" role="tablist">
        <button role="tab" data-tab="mixes">Миксы</button><button role="tab" data-tab="tobaccos">Табаки</button></div>
      <div class="chips" id="chips"></div>
      <div class="chips" id="brands" hidden></div>
      <div class="cinfo"><span id="count"></span><div class="pills" id="sort">${SORTS.map(([k, l]) => html`<button type="button" data-sort="${k}">${l}</button>`)}</div></div>
      <div class="grid" id="list"></div>
      <div class="cmore" id="more" hidden><button type="button" class="btn" id="moreBtn">Показать ещё</button></div>`);

    const $ = (s) => el.querySelector(s);
    const list = $('#list');

    function paintControls() {
        el.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === f.tab));
        const plus = $('#plusBtn'), tob = f.tab === 'tobaccos' && !DEMO;
        plus.title = plus.ariaLabel = tob ? 'Добавить табак или бренд' : 'Создать свой микс';
        el.querySelectorAll('[data-sort]').forEach((b) => b.classList.toggle('on', b.dataset.sort === f.sort));
        const n = f.tags.size;
        // выбранные вкусы — первыми, чтобы их было видно без прокрутки
        const order = [...TASTES].sort((a, b) => f.tags.has(b) - f.tags.has(a));
        setHTML($('#chips'), html`<button type="button" class="chip chip--all" id="allTastes">${icon('filter')} Вкусы${n ? html` <b>${n}</b>` : ''}</button>${order.map((t) => tasteChip(t, f.tags.has(t)))}`);
        const br = $('#brands');
        br.hidden = f.tab !== 'tobaccos' || !brandsCache?.length;
        if (!br.hidden) setHTML(br, brandsCache.map((b) => html`<button type="button" class="chip chip--brand ${f.brands.has(b) ? 'on' : ''}" data-brand="${b}">${b}</button>`));
    }

    const find = (tags = [...f.tags], offset = 0, limit = PAGE) => {
        const o = { q: f.q.trim(), sort: f.sort, tags, brands: [...f.brands], offset, limit };
        return f.tab === 'mixes' ? listMixes(o) : listTobaccos(o);
    };
    const countText = (n) => (f.tab === 'mixes' ? `${n} ${plural(n, 'микс', 'микса', 'миксов')}` : `${n} ${plural(n, 'табак', 'табака', 'табаков')}`);

    let seq = 0, shown = [], total = 0, busy = false;
    const more = $('#more'), moreBtn = $('#moreBtn');
    const paintMore = () => {
        more.hidden = shown.length >= total;
        moreBtn.disabled = busy;
        moreBtn.textContent = busy ? 'Загружаем…' : 'Показать ещё';
    };
    const near = () => more.isConnected && !more.hidden && more.getBoundingClientRect().top < innerHeight + 800;

    async function loadMore() {
        if (busy || shown.length >= total || !more.isConnected) return;
        const my = seq;
        busy = true; paintMore();
        let ok = false;
        try {
            const items = await find([...f.tags], shown.length);
            if (my !== seq) return;
            const have = new Set(shown.map((x) => x.id)), fresh = items.filter((x) => !have.has(x.id));
            list.append(...setHTML(document.createElement('div'), fresh.map(card)).children);
            shown = shown.concat(fresh);
            total = fresh.length ? items.total : shown.length;
            ok = true;
        } catch (e) {
            console.error(e);
            toast('Не удалось догрузить, проверьте соединение', 'err');
        } finally {
            if (my === seq) { busy = false; paintMore(); }
        }
        if (ok && near()) loadMore();   // наблюдатель не повторяет сигнал, пока конец списка остаётся на экране
    }

    async function load() {
        const my = ++seq;
        busy = false; shown = []; total = 0; more.hidden = true;
        list.classList.add('loading');
        if (!list.children.length) setHTML(list, skeletonCards(6));
        try {
            const items = await find();
            if (my !== seq) return;
            shown = items; total = items.total;
            $('#count').textContent = items.length ? countText(total) : '';
            setHTML(list, items.length ? items.map(card) : html`
              <div class="empty empty--crew">${figure(crewById('kozlina'))}<b>Ничего не нашли</b>
              <span>Попробуйте убрать часть вкусов или изменить запрос</span>
              ${(f.tags.size || f.brands.size || f.q) ? html`<button type="button" class="btn" id="reset">Сбросить фильтры</button>` : ''}</div>`);
        } catch (e) {
            console.error(e);
            if (my === seq) setHTML(list, html`<div class="empty"><b>Не удалось загрузить</b><span>Проверьте соединение</span><button type="button" class="btn" id="retry">Повторить</button></div>`);
        } finally {
            if (my === seq) { list.classList.remove('loading'); paintMore(); }
        }
    }

    /* Все вкусы по группам; на кнопке сразу видно, сколько найдётся */
    function openFilter() {
        const sel = new Set(f.tags);
        const s = sheet(html`<div class="tfilter"><div class="tfilter__h"><h2 class="h2">Вкусы</h2><button type="button" class="btn btn--link" data-clear>Сбросить</button></div>
            <div id="tg"></div><button type="button" class="btn btn--accent btn--lg tfilter__go" data-apply>Показать</button></div>`);
        const go = s.body.querySelector('[data-apply]');
        let my = 0;
        const paint = async () => {
            setHTML(s.body.querySelector('#tg'), TASTE_GROUPS.map(([g, ts]) => html`<section><h3>${g}</h3><div class="chips chips--wrap">${ts.map((t) => tasteChip(t, sel.has(t)))}</div></section>`));
            const k = ++my; go.textContent = 'Считаем…';
            try {
                const n = (await find([...sel], 0, 1)).total;
                if (k === my) go.textContent = n ? `Показать ${countText(n)}` : 'Ничего не найдётся';
            } catch { if (k === my) go.textContent = 'Показать'; }
        };
        s.body.addEventListener('click', (e) => {
            const t = e.target.closest('[data-tag]');
            if (t) { sel.has(t.dataset.tag) ? sel.delete(t.dataset.tag) : sel.add(t.dataset.tag); paint(); }
            else if (e.target.closest('[data-clear]')) { sel.clear(); paint(); }
            else if (e.target.closest('[data-apply]')) { f.tags = sel; s.close(); paintControls(); load(); }
        });
        paint();
    }

    const needBrands = () => { if (f.tab === 'tobaccos' && !brandsCache) listBrands().then((b) => { brandsCache = b; paintControls(); }); };
    el.addEventListener('click', (e) => {
        if (e.target.closest('#allTastes')) { openFilter(); return; }
        const t = e.target.closest('[data-tab],[data-sort],[data-tag],[data-brand],#reset,#retry');
        if (!t) return;
        if (t.dataset.tab) {
            if (f.tab === t.dataset.tab) return;
            f.tab = t.dataset.tab; f.brands.clear(); list.innerHTML = ''; needBrands();
        } else if (t.dataset.sort) f.sort = t.dataset.sort;
        else if (t.dataset.tag) f.tags.has(t.dataset.tag) ? f.tags.delete(t.dataset.tag) : f.tags.add(t.dataset.tag);
        else if (t.dataset.brand) f.brands.has(t.dataset.brand) ? f.brands.delete(t.dataset.brand) : f.brands.add(t.dataset.brand);
        else if (t.id === 'reset') { f.tags.clear(); f.brands.clear(); f.q = ''; $('#q').value = ''; $('#qClear').hidden = true; }
        const x = t.dataset.tag || t.dataset.tab ? 0 : $('#chips').scrollLeft;
        paintControls();
        $('#chips').scrollLeft = x;
        load();
    });
    $('#plusBtn').addEventListener('click', (e) => {
        if (f.tab !== 'tobaccos' || DEMO) return;
        e.preventDefault();
        if (!store.user) { toast('Войдите, чтобы добавлять табаки'); location.hash = '#/profile'; return; }
        openTobaccoSheet({ onCreated: (t) => { location.hash = `#/tobacco?id=${encodeURIComponent(t.id)}`; } });
    });
    $('#q').addEventListener('input', debounce((e) => { f.q = e.target.value; $('#qClear').hidden = !f.q; load(); }, 280));
    $('#qClear').addEventListener('click', (e) => { e.preventDefault(); f.q = ''; $('#q').value = ''; $('#qClear').hidden = true; load(); $('#q').focus(); });

    // клик по карточке — запоминаем список; восстанавливаем один раз
    list.addEventListener('click', (e) => { if (e.target.closest('a[href]') && shown.length) back = { key: keyNow(), shown, total, y: scrollY }; });
    moreBtn.addEventListener('click', loadMore);
    new IntersectionObserver((es) => { if (es[0].isIntersecting && more.isConnected) loadMore(); }, { rootMargin: '800px 0px' }).observe(more);

    needBrands();
    paintControls();
    if (back?.key === keyNow()) {
        const { shown: s, total: t, y } = back;
        shown = s; total = t;
        $('#count').textContent = countText(total);
        setHTML(list, shown.map(card));
        paintMore();
        requestAnimationFrame(() => window.scrollTo({ top: y }));
    } else load();
    back = null;
    if (params?.get('focus')) setTimeout(() => $('#q')?.focus(), 80);
}
