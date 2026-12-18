/* Шторка «Список покупок»: картинка (показать / поделиться / скачать), сообщение для Telegram */
import { html, icon, sheet, toast, copyText, plural } from './ui.js';

const gr = (g) => String(g).replace('.', ',');
const sorted = (list) => [...list].sort((a, b) => (!a.b - !b.b) || (a.b || '').localeCompare(b.b || '', 'ru') || a.n.localeCompare(b.n, 'ru'));

/** Сообщение: позиции сгруппированы по брендам, граммы и итог */
export function shopText(list, url = location.origin) {
    const items = sorted(list), total = items.reduce((s, x) => s + (Number(x.g) || 0), 0);
    const by = new Map();
    for (const x of items) { const k = x.b || 'Свои табаки'; if (!by.has(k)) by.set(k, []); by.get(k).push(x); }
    const lines = [`🛒 Еду в магазин за табаком`, `${items.length} ${plural(items.length, 'позиция', 'позиции', 'позиций')}${total ? ` · ${gr(total)} г` : ''}`, ''];
    for (const [b, xs] of by) { lines.push(`🔸 ${b}`); for (const x of xs) lines.push(`   ▫️ ${x.n}${x.g ? ` — ${gr(x.g)} г` : ''}`); lines.push(''); }
    lines.push(`Собрано в Hookah Hub 🦈`, url);
    return lines.join('\n');
}

export function shopShareSheet(list) {
    const items = sorted(list), url = location.origin, text = shopText(items, url);
    let blob = null, objUrl = '';
    const s = sheet(html`<div class="pshare">
        <h2 class="h2">Показать продавцу</h2>
        <div class="pshare__card pshare__card--tall"><div class="skel"></div></div>
        <div class="pshare__btns">
          <button class="btn btn--accent btn--lg" id="shShare">${icon('share')} ${navigator.share ? 'Поделиться картинкой' : 'Скачать картинку'}</button>
          <a class="btn btn--ghost" target="_blank" rel="noopener" href="https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text.replace(/\n[^\n]*$/, ''))}">Telegram</a>
          <button class="btn btn--ghost" id="shCopy">${icon('copy')} Текст</button>
          ${navigator.share ? html`<button class="btn btn--ghost" id="shSave">Скачать</button>` : ''}
        </div>
      </div>`, { onClose: () => { if (objUrl) URL.revokeObjectURL(objUrl); } });
    const $ = (q) => s.body.querySelector(q);
    (async () => {
        try {
            const { makeShopCard } = await import('./sharecard.js');
            blob = await makeShopCard(items, url); objUrl = URL.createObjectURL(blob);
            $('.pshare__card').innerHTML = '';
            $('.pshare__card').append(Object.assign(new Image(), { src: objUrl, alt: 'Список покупок', draggable: false }));
        } catch { $('.pshare__card').textContent = 'Не удалось собрать картинку'; }
    })();
    const download = () => { Object.assign(document.createElement('a'), { href: objUrl, download: 'hookah-hub-shopping-list.png' }).click(); toast('Картинка сохранена'); };
    $('#shSave')?.addEventListener('click', () => blob && download());
    $('#shCopy').onclick = async () => toast(await copyText(text) ? 'Текст скопирован' : 'Не удалось скопировать');
    $('#shShare').onclick = async () => {
        if (!blob) return;
        const file = new File([blob], 'hookah-hub-shopping-list.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [file] })) {
            try { await navigator.share({ files: [file], title: 'Список покупок', text }); }
            catch (e) { if (e?.name !== 'AbortError') toast('Не удалось поделиться', 'err'); }
        } else download();
    };
}
