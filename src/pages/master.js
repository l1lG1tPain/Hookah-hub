/* Карточка кальянщику: рецепт крупно, читается в тёмном зале */
import { html, icon, setHTML } from '../lib/ui.js';
import { loadMix } from '../lib/ideas.js';
import { goBack, tobHref, stretch } from '../components.js';
import { bowl, segments } from '../lib/looks.js';

export function MasterPage(el, params) {
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    el.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) goBack(); });
    (async () => {
        const m = await loadMix(params.get('id')).catch(() => null);
        if (!m) { setHTML(el, html`<div class="empty empty--page"><b>Не нашли микс</b><a class="btn" href="#/catalog">В каталог</a></div>`); return; }
        setHTML(el, html`<div class="master"><header><span>Для кальянщика</span><button type="button" data-back aria-label="Закрыть">${icon('x')}</button></header>
          ${bowl('', segments(m.ingredients))}<h1>${m.name}</h1>
          <ul>${m.ingredients.map((i) => html`<li class="lnk">${stretch(tobHref(i.brand, i.tobacco), i.tobacco)}<span><b>${i.tobacco}</b><small>${i.brand || 'свой табак'}</small></span><strong>${i.percent}%</strong></li>`)}</ul>
          <p>Прибавьте яркость, чтобы прочитать в тёмном зале</p></div>`);
    })();
    return () => { lock?.release?.().catch(() => {}); };
}
