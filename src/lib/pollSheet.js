// Шторка «На компанию»: собрать 2–4 микса и получить ссылку для голосования
import { html, icon, setHTML, sheet, debounce, toast, shareLink } from './ui.js';
import { listMixes, createPoll, getPublishedMixes, myPolls } from './api.js';
import { state } from './store.js';
import { look, bowl } from './looks.js';

const MAX = 4;
export const pollUrl = (slug) => `${location.origin}/p/${slug}`;
export function sharePoll(slug, title) {
    shareLink({ title: title || 'Что забьём?', text: `${title ? `${title}. ` : ''}Что забьём? Отметь миксы, которые тебе по вкусу. Вход не нужен.`, url: pollUrl(slug) });
}

/** picked — миксы, уже выбранные на странице; offer — id предложенных (например, готовые с полки) */
export function openPoll(picked = [], offer = []) {
    if (!state.user) { toast('Войдите, чтобы создать голосование. Друзьям вход не нужен'); location.hash = '#/profile'; return; }
    const sel = new Map(picked.slice(0, MAX).map((m) => [String(m.id), m]));
    let seq = 0, items = [], busy = false;
    const s = sheet(html`<div class="picker pollnew"><h2 class="h2">Что предложим друзьям?</h2><p class="muted small">Выберите от 2 до 4 миксов. Друзья отметят те, что им по вкусу, вход не нужен.</p>
      <div class="pollsel" id="sel"></div>
      <label class="search search--sm">${icon('search')}<input id="pq" type="search" placeholder="Найти микс" autocomplete="off"></label>
      <div class="picker__list" id="pl"><div class="muted small">Загружаем…</div></div>
      <div class="pollnew__go"><input class="input" id="pt" maxlength="60" placeholder="Название, например «Пятница у Тимура»" autocomplete="off"><button type="button" class="btn btn--accent btn--lg" id="pgo"></button></div></div>`);
    const $ = (q) => s.body.querySelector(q);
    const paint = () => {
        setHTML($('#sel'), [...sel.values()].map((m) => html`<button type="button" class="pollchip" data-off="${m.id}" aria-label="Убрать: ${m.name}" ${look(m)}>${bowl('bowl--sm')}<span>${m.name}</span>${icon('x')}</button>`));
        $('#pgo').disabled = sel.size < 2 || busy;
        $('#pgo').textContent = busy ? 'Создаём…' : sel.size < 2 ? `Выберите ещё ${2 - sel.size}` : 'Получить ссылку';
        setHTML($('#pl'), items.length ? items.map((m) => html`<button type="button" class="pickrow ${sel.has(String(m.id)) ? 'on' : ''}" data-id="${m.id}" aria-pressed="${sel.has(String(m.id))}"><span class="pollbowl" ${look(m)}>${bowl('bowl--sm')}</span><span><b>${m.name}</b><small>${m.tags.slice(0, 3).join(', ')}</small></span><em>${icon(sel.has(String(m.id)) ? 'check' : 'plus')}</em></button>`) : html`<p class="muted small">Ничего не нашли</p>`);
    };
    const load = async () => {
        const my = ++seq, q = $('#pq').value.trim();
        try {
            const [own, rest] = await Promise.all([q || !offer.length ? [] : getPublishedMixes(offer.slice(0, 8)), listMixes({ q, sort: q ? 'popular' : 'top', limit: 24 })]);
            if (my !== seq) return;
            const seen = new Set(); items = [...own, ...rest].filter((m) => !seen.has(m.id) && seen.add(m.id));
            paint();
        } catch { setHTML($('#pl'), html`<p class="muted small">Не удалось загрузить</p>`); }
    };
    s.body.addEventListener('click', async (e) => {
        const off = e.target.closest('[data-off]'), b = e.target.closest('[data-id]');
        if (off) { sel.delete(off.dataset.off); paint(); }
        else if (b) {
            const id = b.dataset.id;
            if (sel.has(id)) sel.delete(id); else if (sel.size >= MAX) { toast('Хватит четырёх'); return; } else sel.set(id, items.find((m) => String(m.id) === id));
            paint();
        } else if (e.target.closest('#pgo') && sel.size > 1 && !busy) {
            busy = true; paint();
            const title = $('#pt').value.trim();
            try { const slug = await createPoll(title, [...sel.keys()]); s.close(); location.hash = `#/poll?s=${encodeURIComponent(slug)}`; setTimeout(() => sharePoll(slug, title), 450); }
            catch (er) { busy = false; paint(); toast(er.message || 'Не удалось создать', 'err'); }
        }
    });
    $('#pq').addEventListener('input', debounce(load, 200));
    paint(); load();
}
export { myPolls };
