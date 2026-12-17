// Общие компоненты: карточки, бейдж рейтинга, сердечко, распределение оценок, чипсы вкусов, шапка страницы
import { html, raw, icon, cover, fmtScore, scoreTone, SCORES, votesText, toast } from './lib/ui.js';
import { state, isFav, toggleFav } from './lib/store.js';
import { hasRating, votesLeft } from './lib/rating.js';
import { look, coal, tasteDot } from './lib/looks.js';

export const href = (item) => `#/${item.type}?id=${encodeURIComponent(item.id)}`;
/** Страница табака по id или по «бренд + название»; у своего табака без бренда страницы нет */
export const tobHref = (brand, name, id) => (id && !String(id).startsWith('c:') ? `#/tobacco?id=${encodeURIComponent(id)}`
    : brand ? `#/tobacco?b=${encodeURIComponent(brand)}&n=${encodeURIComponent(name)}` : null);
/** Ссылка на всю строку (родителю нужен класс lnk); кнопки внутри остаются сверху */
export const stretch = (url, label) => (url ? html`<a class="stretch" href="${url}" aria-label="${label}"></a>` : '');

export function scoreBadge(item, cls = '') {
    if (!hasRating(item)) return html`<span class="score score--new ${cls}" title="${item.votes ? `Нужно ещё ${votesLeft(item)} оц. для рейтинга` : 'Ещё не оценивали'}">новый</span>`;
    return html`<span class="score score--${scoreTone(item.avg_score)} ${cls}" title="${votesText(item.votes)}">${coal(item.avg_score)}<b>${fmtScore(item.avg_score)}</b></span>`;
}

export function favButton(type, id, cls = '') {
    const on = isFav(type, id);
    return html`<button class="fav ${on ? 'on' : ''} ${cls}" data-fav="${type}:${id}" aria-pressed="${on}" aria-label="В избранное">${icon('heart')}</button>`;
}

/** Тег вкуса: с точкой цвета, у «ощущений» (сладкий, кислый) точки нет */
export const tag = (t, cls = '') => html`<span class="tag ${cls}">${tasteDot(t)}${t}</span>`;
export const tasteChip = (t, on, extra = '') => html`<button type="button" class="chip ${on ? 'on' : ''}" data-tag="${t}" aria-pressed="${on}" ${raw(extra)}>${tasteDot(t)}${t}</button>`;

/** Шапка внутренней страницы: назад, заголовок, действия справа */
export function pageBar(title, { sub = '', right = '' } = {}) {
    return html`<header class="pbar bar">
      <button type="button" class="rbtn" data-back aria-label="Назад">${icon('back')}</button>
      <div class="pbar__t"><b>${title}</b>${sub ? html`<small>${sub}</small>` : ''}</div>
      <div class="pbar__r">${right}</div></header>`;
}
export const goBack = (fallback = '#/') => (history.length > 1 ? history.back() : (location.hash = fallback));

export function card(item) {
    const sub = item.type === 'tobacco' ? item.brand_name : (item.tags || []).slice(0, 2).join(', ');
    return html`<a class="card" href="${href(item)}" ${look(item)}>
      ${cover(item)}
      ${favButton(item.type, item.id, 'card__fav')}
      <div class="card__body">
        <div class="card__title">${item.name}</div>
        ${sub ? html`<div class="card__sub">${sub}</div>` : ''}
        <div class="card__foot">${scoreBadge(item)}<span class="card__meta">${item.votes ? votesText(item.votes) : 'Ещё не оценивали'}</span></div>
      </div>
    </a>`;
}

export function rowItem(item, { rank, right, sub } = {}) {
    return html`<a class="row" href="${href(item)}">
      ${rank != null ? html`<span class="row__rank">${rank}</span>` : ''}
      ${cover(item, 'row__cover', 'bowl--sm')}
      <div class="row__main">
        <div class="row__title">${item.name}</div>
        <div class="row__sub">${sub ?? (item.type === 'tobacco' ? item.brand_name : (item.tags || []).slice(0, 3).join(', '))}</div>
        ${rank != null && item.votes ? html`<div class="row__meta">${votesText(item.votes)}</div>` : ''}
      </div>
      ${right ?? scoreBadge(item)}
    </a>`;
}

export function distribution(dist, votes) {
    const total = votes || Object.values(dist || {}).reduce((a, b) => a + b, 0);
    return html`<div class="dist">${SCORES.map(({ n, label }) => {
        const v = dist?.[n] || 0;
        const p = total ? Math.round((v / total) * 100) : 0;
        return html`<div class="dist__row"><span class="dist__label">${coal(n)} ${label}</span>
          <span class="dist__bar"><i style="width:${p}%"></i></span><span class="dist__val">${p}%</span></div>`;
    })}</div>`;
}

/** Пять углей от остывшего до раскалённого. attr — имя data-атрибута кнопок */
export const coalScale = (mine, attr = 'score') => html`<div class="coals ${mine ? 'coals--set' : ''}">${[...SCORES].reverse().map(({ n, label }) =>
    html`<button type="button" class="coals__b ${mine === n ? 'on' : ''}" ${raw(`data-${attr}="${n}"`)} aria-label="${label}" aria-pressed="${mine === n}">${coal(n)}</button>`)}</div>
  <div class="coals__l"><span>Не зашло</span><b>${mine ? SCORES.find((s) => s.n === mine).label : ''}</b><span>Отлично</span></div>`;

/* Всплеск сердечек + лёгкая вибрация */
function burst(btn) {
    try { navigator.vibrate?.(12); } catch {}
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = btn.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < 7; i++) {
        const h = document.createElement('span');
        const a = (Math.PI * 2 * i) / 7 + Math.random() * 0.6, d = 28 + Math.random() * 26;
        h.className = 'heartfly'; h.textContent = '♥';
        h.style.cssText = `left:${cx - 8}px;top:${cy - 8}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d - 18}px`;
        document.body.appendChild(h);
        setTimeout(() => h.remove(), 850);
    }
}
/* Глобально: клики по сердечкам и синхронизация их состояния */
export function installFavHandler() {
    document.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-fav]');
        if (!btn) return;
        e.preventDefault(); e.stopPropagation();
        if (!state.user) {
            toast('Войдите, чтобы сохранять в избранное');
            location.hash = '#/profile';
            return;
        }
        const [type, id] = btn.dataset.fav.split(':');
        btn.classList.add('pop');
        setTimeout(() => btn.classList.remove('pop'), 500);
        try {
            const on = await toggleFav(type, id);
            if (on) burst(btn);
            toast(on ? 'Добавлено в избранное' : 'Убрано из избранного');
        } catch {
            toast('Не удалось обновить избранное', 'err');
        }
    });
}

export function syncFavButtons(root = document) {
    root.querySelectorAll('[data-fav]').forEach((b) => {
        const [type, id] = b.dataset.fav.split(':');
        const on = isFav(type, id);
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', on);
    });
}
