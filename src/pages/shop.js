import { html, icon, setHTML, toast, copyText, plural } from '../lib/ui.js';
import { listAllTobaccos } from '../lib/api.js';
import { shopList, toggleShop, setShopGrams, inShop, shelfItems, ensureShelfInfo, shelfIds, toggleShelf, matchShelf, bestBuys, allIngredients, customTobaccos, keyOf, LOW, FULL } from '../lib/shelf.js';
import { shopShareSheet, shopText } from '../lib/shopShare.js';
import { openPicker } from '../lib/pickSheet.js';
import { emptyCrew } from '../lib/crew.js';
import { pageBar, goBack, tobHref, stretch } from '../components.js';
import { jar, tobaccoColor } from '../lib/looks.js';

export function ShopPage(el) {
    let alive = true, rows = null;
    const asItem = (x) => ({ name: x.n, brand_name: x.b });

    function paint() {
        const list = shopList(), mine = shelfItems(), grams = Math.round(list.reduce((n, x) => n + (Number(x.g) || 0), 0) * 10) / 10;
        let now = 0, after = 0, gain = () => 0, tips = [];
        if (rows) {
            now = matchShelf(rows, mine).ready.length;
            after = matchShelf(rows, [...mine, ...list.map(asItem)]).ready.length;
            gain = (x) => after - matchShelf(rows, [...mine, ...list.filter((y) => y !== x).map(asItem)]).ready.length;
            tips = bestBuys(matchShelf(rows, [...mine, ...list.map(asItem)]).almost).filter((b) => !inShop(b.brand, b.name)).slice(0, 4);
        }
        const low = mine.filter((t) => t.grams != null && t.grams <= LOW && !inShop(t.brand_name, t.name));
        setHTML(el, html`${pageBar('Список покупок', { right: html`<button type="button" class="rbtn rbtn--on" data-pick aria-label="Добавить табак">${icon('plus')}</button>` })}
          <div class="narrow">
          ${list.length ? html`${after > now ? html`<div class="shopn"><b>${now}<i>${icon('chevron')}</i>${after}</b><span>столько миксов сможете забивать после этих покупок</span></div>` : ''}
            <div class="rows">${list.map((x) => { const g = gain(x); return html`<div class="buyrow lnk" style="--g1:${tobaccoColor({ name: x.n })}">${stretch(tobHref(x.b, x.n), x.n)}${jar(tobaccoColor({ name: x.n }), 1)}
              <span><b>${x.n}</b><small>${x.b || 'свой табак'}</small><label class="gin"><input type="number" inputmode="decimal" min="0" max="2000" step="5" placeholder="—" value="${x.g || ''}" data-g data-b="${x.b}" data-n="${x.n}" aria-label="Граммы: ${x.n}"><i>г</i></label>${g > 0 ? html`<em>откроет ${g} ${plural(g, 'микс', 'микса', 'миксов')}</em>` : ''}</span>
              <button type="button" class="rbtn rbtn--ok" data-got data-b="${x.b}" data-n="${x.n}" aria-label="Купил: ${x.n}">${icon('check')}</button>
              <button type="button" class="rowedit__x" data-del data-b="${x.b}" data-n="${x.n}" aria-label="Убрать: ${x.n}">${icon('x')}</button></div>`; })}</div>
            <button type="button" class="btn btn--lg btn--dash" data-pick>${icon('plus')} Добавить табак</button>
            <div class="shopn shopn--g" id="shopG" ${grams ? '' : 'hidden'}><b>${grams}<small>г</small></b><span>всего табака в списке</span></div>
            <div class="shopb"><button type="button" class="btn btn--accent btn--lg" data-show>${icon('share')} Показать или скачать картинку</button>
              <a class="btn btn--light btn--lg" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(location.origin)}&text=${encodeURIComponent(shopText(list).replace(/\n[^\n]*$/, ''))}">Отправить в Telegram</a>
              <button type="button" class="btn btn--lg" data-all>${icon('check')} Всё купил, на полку</button>
              <button type="button" class="btn btn--link" data-share>Скопировать список</button></div>`
            : emptyCrew('dev', 'Что берём в магазине?', 'Запишите любой табак, даже если его никогда не было дома. Посчитаю, сколько миксов он откроет.', html`<button type="button" class="btn btn--accent btn--lg" data-pick>${icon('plus')} Добавить табак</button>`)}
          ${low.length ? html`<section class="sec"><h2 class="h2">Кончаются</h2><div class="rows">${low.map((t) => html`<div class="buyrow lnk" style="--g1:${tobaccoColor(t)}">${stretch(tobHref(t.brand_name, t.name, t.id), t.name)}${jar(tobaccoColor(t), t.grams / FULL)}
              <span><b>${t.name}</b><small>${t.brand_name}</small><em class="low">осталось ${String(t.grams).replace('.', ',')} г</em></span>
              <button type="button" class="rbtn" data-del data-b="${t.brand_name}" data-n="${t.name}" aria-label="В список: ${t.name}">${icon('plus')}</button></div>`)}</div></section>` : ''}
          ${tips.length && mine.length ? html`<section class="sec"><h2 class="h2">Что ещё откроет миксы</h2><div class="rows">${tips.map((b) => html`<div class="buyrow lnk" style="--g1:${tobaccoColor(b)}">${stretch(tobHref(b.brand, b.name), b.name)}${jar(tobaccoColor(b), 1)}
              <span><b>${b.name}</b><small>${b.brand}</small></span><strong>+${b.mixes.length}</strong>
              <button type="button" class="rbtn" data-del data-b="${b.brand}" data-n="${b.name}" aria-label="В список: ${b.name}">${icon('plus')}</button></div>`)}</div></section>` : ''}</div>`);
    }
    const loadCatalog = async () => [...await listAllTobaccos(), ...customTobaccos(await allIngredients().catch(() => []))];
    /* Купленное переезжает на полку. Возвращает название того, что не нашли */
    async function bought(list) {
        const by = new Map((await loadCatalog()).map((t) => [keyOf(t.brand_name, t.name), t]));
        let lost = '';
        for (const x of list) {
            const k = keyOf(x.b, x.n), t = by.get(k) || (x.b ? null : { id: k, name: x.n, brand_name: '' });
            if (!t) { lost ||= x.n; continue; }
            if (!shelfIds().has(String(t.id))) toggleShelf(t.id, t, x.g || null);
            if (inShop(x.b, x.n)) toggleShop(x.b, x.n);
        }
        return lost;
    }

    /* граммы пишем без перерисовки: иначе тап по «Купил» сразу после ввода пропадёт */
    el.addEventListener('change', (e) => {
        const i = e.target.closest('input[data-g]');
        if (!i) return;
        setShopGrams(i.dataset.b, i.dataset.n, parseFloat(String(i.value).replace(',', '.')) || 0);
        const sum = Math.round(shopList().reduce((n, x) => n + (Number(x.g) || 0), 0) * 10) / 10, box = el.querySelector('#shopG');
        if (box) { box.hidden = !sum; box.querySelector('b').firstChild.textContent = sum; }
    });
    el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/shelf'); return; }
        const b = e.target.closest('button');
        if (!b) return;
        if ('show' in b.dataset) { shopShareSheet(shopList()); return; }
        if ('pick' in b.dataset) openPicker({
            title: 'Что купить?', done: 'в списке', load: loadCatalog,
            isOn: (t) => inShop(t.brand_name, t.name),
            toggle: (t) => { toast(toggleShop(t.brand_name, t.name) ? `${t.name} в списке` : 'Убрали из списка'); paint(); },
            custom: (n) => { if (!inShop('', n)) toggleShop('', n); toast(`${n} в списке`); paint(); },
        });
        else if ('got' in b.dataset) {
            b.disabled = true;
            try { toast(await bought([{ b: b.dataset.b, n: b.dataset.n }]) ? 'Не нашли в каталоге' : `${b.dataset.n} на полке`); } catch { toast('Не удалось загрузить каталог', 'err'); }
            paint();
        } else if ('del' in b.dataset) { toggleShop(b.dataset.b, b.dataset.n); paint(); }
        else if ('share' in b.dataset) toast(await copyText(shopText(shopList())) ? 'Список скопирован' : 'Не удалось скопировать');
        else if ('all' in b.dataset) {
            b.disabled = true;
            try {
                const lost = await bought(shopList());
                if (lost) { toast(`Не нашли в каталоге: ${lost}`); b.disabled = false; paint(); return; }
                toast('Всё на полке');
                location.hash = '#/shelf';
            } catch { toast('Не удалось загрузить каталог', 'err'); b.disabled = false; }
        }
    });
    paint();
    Promise.all([allIngredients(), ensureShelfInfo()]).then(([r]) => { rows = r; if (alive) paint(); }).catch(() => {});
    return () => { alive = false; };
}
