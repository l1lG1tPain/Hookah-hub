import { html, icon, setHTML, toast, sheet, plural } from '../lib/ui.js';
import { listAllTobaccos, getPublishedMixes } from '../lib/api.js';
import { shelfIds, shelfItems, ensureShelfInfo, toggleShelf, setGrams, matchShelf, bestBuys, customTobaccos, allIngredients, keyOf, inShop, toggleShop, shopList, FULL, LOW } from '../lib/shelf.js';
import { sortTop } from '../lib/rating.js';
import { rowItem, href, tobHref, stretch } from '../components.js';
import { look, bowl, jar, jarLabel, tobaccoColor } from '../lib/looks.js';
import { openPoll } from '../lib/pollSheet.js';
import { state } from '../lib/store.js';
import { openPicker } from '../lib/pickSheet.js';
import { openGrams } from '../lib/gramsSheet.js';

const MIX_LIMIT = 60;
const num = (g) => String(g).replace('.', ',');

export function ShelfPage(el) {
    setHTML(el, html`
      <header class="chead bar"><div><h1>Моя полка</h1><p id="cnt"></p></div>
        <div class="chead__r"><a class="rbtn" href="#/shop" aria-label="Список покупок">${icon('cart')}<i class="rbtn__n" id="shopN" hidden></i></a>
        <button type="button" class="rbtn rbtn--on" id="add" aria-label="Добавить табак">${icon('plus')}</button></div></header>
      <div class="shelfpage"><div><section id="wall"></section><div id="buy"></div></div><div id="result"></div></div>`);
    const $ = (s) => el.querySelector(s);
    let catalog = null, rows = null, pool = [], seq = 0, alive = true;

    const jarBtn = (t) => html`<button type="button" class="sj" data-jar="${t.id}">
        ${jar(tobaccoColor(t), t.grams == null ? 1 : t.grams / FULL)}
        <b>${t.name || '…'}</b><small class="${t.grams != null && t.grams <= LOW ? 'low' : ''}">${t.grams == null ? 'граммы?' : `${num(t.grams)} г`}</small></button>`;

    function paintWall() {
        const items = shelfItems(), n = items.length;
        $('#cnt').textContent = n ? `${n} ${plural(n, 'банка', 'банки', 'банок')} дома` : 'Пока пусто';
        const s = shopList().length; $('#shopN').hidden = !s; $('#shopN').textContent = s;
        if (!n) {
            setHTML($('#wall'), html`<div class="wall wall--empty">${[1, 2].map(() => html`<div class="wall__row">${[.015, .015, .015, .015].map((l) => html`<span class="sj sj--ghost">${jar('#6b5a72', l)}</span>`)}</div>`)}
              <div class="wall__cta"><b>Что у вас дома?</b><span>Добавьте табаки, и мы покажем, какие миксы можно забить прямо сейчас</span>
              <button type="button" class="btn btn--accent btn--lg" data-add-open>${icon('plus')} Добавить табак</button></div></div>`);
            return;
        }
        const lines = [];
        for (let i = 0; i < n; i += 4) lines.push(items.slice(i, i + 4));
        setHTML($('#wall'), html`<div class="wall">${lines.map((l) => html`<div class="wall__row">${l.map(jarBtn)}</div>`)}<p>Нажмите на банку, чтобы записать остаток или убрать её</p></div>${state.ready && !state.user ? html`<p class="note">Полка живёт только на этом телефоне. <a href="#/profile"><u>Войдите</u></a>, чтобы не потерять.</p>` : ''}`);
    }

    /* Действия с банкой */
    function openJar(id) {
        const t = shelfItems().find((x) => x.id === id);
        if (!t) return;
        const s = sheet(html`<div class="jarsheet">${jar(tobaccoColor(t), t.grams == null ? 1 : t.grams / FULL, '', jarLabel(t))}
          <div><h2 class="h2">${t.name}</h2><p class="muted">${t.brand_name || 'свой табак'}${t.grams == null ? '' : `, осталось ${num(t.grams)} г`}</p></div>
          <button type="button" class="btn btn--accent btn--lg" data-a="g">${icon('edit')} Записать граммы</button>
          ${t.id.startsWith('c:') ? '' : html`<a class="btn btn--lg" href="#/tobacco?id=${encodeURIComponent(t.id)}" data-close>Открыть страницу табака</a>`}
          <button type="button" class="btn btn--lg" data-a="buy">${icon('cart')} Кончился, в список покупок</button>
          <button type="button" class="btn btn--lg btn--ghost" data-a="del">Убрать с полки</button></div>`);
        s.body.addEventListener('click', (e) => {
            const a = e.target.closest('[data-a]')?.dataset.a;
            if (!a) return;
            s.close();
            if (a === 'g') { openGrams(t, paintWall); return; }
            if (a === 'buy' && !inShop(t.brand_name, t.name)) toggleShop(t.brand_name, t.name);
            toggleShelf(id);
            toast(a === 'buy' ? 'Перенесли в список покупок' : 'Убрали с полки');
            refresh();
        });
    }

    /* Добавление: табак сразу встаёт на полку, граммы — чипсами */
    function openAdd() {
        let grams = null;
        openPicker({
            title: 'Что появилось?', done: 'на полке',
            load: async () => { await loadCatalog(); return catalog; },
            isOn: (t) => shelfIds().has(String(t.id)),
            extra: html`<div class="grams__q" id="gq"><span class="muted small">В банке</span>${[['', 'не знаю'], [25, '25 г'], [50, '50 г'], [100, '100 г'], [250, '250 г']].map(([g, l]) => html`<button type="button" class="chip ${g === '' ? 'on' : ''}" data-g="${g}">${l}</button>`)}</div>`,
            onExtra: (e, body) => {
                const g = e.target.closest('[data-g]');
                if (!g) return false;
                grams = g.dataset.g === '' ? null : Number(g.dataset.g);
                body.querySelectorAll('[data-g]').forEach((b) => b.classList.toggle('on', b === g));
                return true;
            },
            toggle: (t) => {
                const added = toggleShelf(t.id, t, grams);
                if (added && inShop(t.brand_name, t.name)) toggleShop(t.brand_name, t.name);
                toast(added ? `${t.name} на полке` : 'Убрали с полки');
                refresh();
            },
        });
    }

    async function loadCatalog() {
        if (catalog) return;
        const [all, ing] = await Promise.all([listAllTobaccos(), allIngredients().catch(() => [])]);
        catalog = [...all, ...customTobaccos(ing)];
    }

    async function paintResult() {
        const my = ++seq, box = $('#result');
        pool = [];
        if (!shelfIds().size) { box.innerHTML = ''; $('#buy').innerHTML = ''; return; }
        if (!box.children.length) setHTML(box, html`<div class="rows">${[1, 2, 3].map(() => html`<div class="row row--skel"><div class="skel"></div></div>`)}</div>`);
        try {
            rows = await allIngredients();
            const match = matchShelf(rows, shelfItems());
            const partial = [...match.almost, ...match.more];
            const mixes = await getPublishedMixes([...match.ready, ...partial.map((x) => x.id)]);
            if (!alive || my !== seq) return;
            const byId = new Map(mixes.map((m) => [String(m.id), m]));
            const pick = (ids) => sortTop(ids.map((id) => byId.get(String(id))).filter(Boolean));
            const missing = new Map(partial.map((x) => [String(x.id), x.missing]));
            const count = (m) => missing.get(String(m.id)).length;
            const ready = pick(match.ready), almost = pick(match.almost.map((x) => x.id));
            // сначала те, где не хватает меньше; внутри — по рейтингу
            const more = pick(match.more.map((x) => x.id)).sort((a, b) => count(a) - count(b));
            pool = ready.length ? ready : almost;

            const buy = bestBuys(match.almost).find((b) => b.mixes.some((id) => byId.has(String(id))));
            setHTML($('#buy'), buy ? html`<section class="buy"><div class="buy__h lnk">${stretch(tobHref(buy.brand, buy.name), buy.name)}${jar(tobaccoColor(buy), 1)}
                <div><small>Лучше всего докупить</small><h2>${buy.name}</h2><span>${buy.brand || 'свой табак'}</span></div>
                <div class="buy__n"><b>+${buy.mixes.length}</b><span>${plural(buy.mixes.length, 'микс откроется', 'микса откроются', 'миксов откроются')}</span></div></div>
              <ul>${buy.mixes.map((id) => byId.get(String(id))).filter(Boolean).slice(0, 3).map((m) => html`<li class="lnk" ${look(m)}>${stretch(href(m), m.name)}${bowl('bowl--sm')}${m.name}</li>`)}</ul>
              <div class="buy__b"><button type="button" class="btn" data-shop="${keyOf(buy.brand, buy.name)}" data-b="${buy.brand}" data-n="${buy.name}">${inShop(buy.brand, buy.name) ? html`${icon('check')} В списке` : html`${icon('plus')} В список`}</button>
                <button type="button" class="btn btn--light" data-bought data-b="${buy.brand}" data-n="${buy.name}">${icon('check')} Уже купил</button></div></section>` : '');

            const section = (name, list, sub) => (list.length ? html`<section class="sec"><div class="sec__h"><h2 class="h2">${name}</h2><span class="muted">${list.length}</span></div>
                <div class="rows">${list.slice(0, MIX_LIMIT).map((m) => rowItem(m, sub ? { sub: html`${missing.get(String(m.id)).map((x) => html`<span class="need" data-href="${tobHref(x.brand, x.name) ?? href(m)}"><i class="dot" style="background:${tobaccoColor(x)}"></i>${x.name}</span>`)}` } : {
                    right: html`<span class="go" data-cook="${m.id}" aria-label="Забить">${icon('flame')}</span>` }))}</div></section>` : '');
            setHTML(box, html`<div class="ready"><b>${ready.length}</b><h2>${plural(ready.length, 'микс', 'микса', 'миксов')} можно забить сейчас</h2></div>
              ${ready.length ? html`<div class="rows">${ready.slice(0, MIX_LIMIT).map((m) => rowItem(m, { right: html`<span class="go" data-cook="${m.id}">${icon('flame')}</span>` }))}</div>`
                : html`<p class="muted">Пока ни одного микса целиком. Посмотрите, чего не хватает, или добавьте ещё табаков.</p>`}
              ${pool.length > 1 ? html`<button type="button" class="btn btn--lg btn--ghost" id="lucky">${icon('dice')} ${ready.length ? 'Случайный из готовых' : 'Случайный, где не хватает одного'}</button>` : ''}
              ${ready.length > 1 ? html`<button type="button" class="btn btn--lg" id="friends">${icon('users')} Пусть выберут друзья</button>` : ''}
              ${section('Не хватает одного', almost, true)}
              ${section('Не хватает двух и больше', more, true)}`);
        } catch (e) {
            console.error(e);
            if (alive && my === seq) setHTML(box, html`<div class="empty"><b>Не удалось загрузить миксы</b><span>Проверьте соединение</span><button type="button" class="btn" id="retry">Повторить</button></div>`);
        }
    }
    const refresh = () => { paintWall(); paintResult(); };

    el.addEventListener('click', async (e) => {
        const cook = e.target.closest('[data-cook]');
        if (cook) { e.preventDefault(); location.hash = `#/cook?id=${encodeURIComponent(cook.dataset.cook)}`; return; }
        const b = e.target.closest('button');
        if (!b) return;
        if (b.id === 'add' || 'addOpen' in b.dataset) openAdd();
        else if (b.dataset.jar) openJar(b.dataset.jar);
        else if (b.id === 'retry') paintResult();
        else if (b.id === 'friends') openPoll(pool.slice(0, 3), pool.map((m) => m.id));
        else if (b.id === 'lucky') location.hash = href(pool[Math.floor(Math.random() * pool.length)]);
        else if ('shop' in b.dataset) { toast(toggleShop(b.dataset.b, b.dataset.n) ? 'Добавили в список покупок' : 'Убрали из списка'); refresh(); }
        else if ('bought' in b.dataset) {
            b.disabled = true;
            try {
                await loadCatalog();
                const t = catalog.find((x) => keyOf(x.brand_name, x.name) === keyOf(b.dataset.b, b.dataset.n));
                if (!t) throw new Error('нет в каталоге');
                if (!shelfIds().has(String(t.id))) toggleShelf(t.id, t);
                if (inShop(t.brand_name, t.name)) toggleShop(t.brand_name, t.name);
                toast(`${t.name} на полке`);
                refresh();
            } catch { toast('Не удалось добавить', 'err'); b.disabled = false; }
        }
    });

    paintWall();
    ensureShelfInfo().catch(() => {}).then(() => { if (alive) refresh(); });
    return () => { alive = false; };
}
