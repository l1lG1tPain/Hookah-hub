// Шторка выбора табака из каталога: одна для полки и списка покупок. Не закрывается после выбора — можно отметить несколько.
import { html, icon, setHTML, debounce, sheet } from './ui.js';
import { jar, tobaccoColor } from './looks.js';

const LIMIT = 30;
/** load() → каталог; isOn(t), toggle(t); done — подпись у отмеченных; extra — блок под поиском; custom(name) — «записать как есть» */
export function openPicker({ title, load, isOn, toggle, done, extra = '', onExtra, custom }) {
    const s = sheet(html`<div class="picker"><h2 class="h2">${title}</h2>
      <label class="search search--sm">${icon('search')}<input id="sq" type="search" placeholder="Название или бренд" autocomplete="off" enterkeyhint="search"></label>
      ${extra}<div class="picker__list" id="found"><div class="muted small">Загружаем каталог…</div></div></div>`);
    const input = s.body.querySelector('#sq'), box = s.body.querySelector('#found');
    let catalog = null;
    const paint = async () => {
        try { catalog ??= await load(); } catch { setHTML(box, html`<div class="empty"><b>Не удалось загрузить табаки</b><span>Проверьте соединение</span></div>`); return; }
        const q = input.value.trim(), words = q.toLowerCase().split(/\s+/).filter(Boolean);
        const found = catalog.filter((t) => { const x = `${t.brand_name} ${t.name}`.toLowerCase(); return words.every((w) => x.includes(w)); });
        setHTML(box, html`${found.slice(0, LIMIT).map((t) => {
            const on = isOn(t);
            return html`<button type="button" class="pickrow ${on ? 'on' : ''}" data-add="${t.id}" aria-pressed="${on}">${jar(tobaccoColor(t), 1, 'jar--s')}
              <span><b>${t.name}</b><small>${t.brand_name || 'свой табак'}</small></span><em>${on ? html`${icon('check')} ${done}` : icon('plus')}</em></button>`;
        })}${found.length > LIMIT ? html`<p class="muted small">Показаны первые ${LIMIT}, уточните запрос</p>` : ''}
          ${found.length ? '' : html`<p class="muted small">Ничего не нашли</p>`}
          ${custom && q.length > 1 && found.length < 4 ? html`<button type="button" class="picker__custom" data-custom>${icon('plus')} Записать «${q}» как есть</button>` : ''}`);
    };
    s.body.addEventListener('click', (e) => {
        if (onExtra?.(e, s.body)) return;
        if (e.target.closest('[data-custom]')) { custom(input.value.trim().slice(0, 60)); input.value = ''; paint(); return; }
        const b = e.target.closest('[data-add]');
        if (b) { toggle(catalog.find((x) => String(x.id) === b.dataset.add)); paint(); }
    });
    input.addEventListener('input', debounce(paint, 150));
    paint();
    setTimeout(() => input.focus(), 80);
}
