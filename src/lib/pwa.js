/* Установка PWA: Android/desktop — нативный диалог, iOS — подсказка. */
import { html, raw, icon, sheet, toast } from './ui.js';

const KEY = 'hh-pwa-dismiss';
const WEEK = 7 * 864e5;

let deferred = null;
const subs = new Set();
const emit = () => subs.forEach((f) => f());

export const isStandalone = () =>
    matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches
    || navigator.standalone === true;

export function platform() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'desktop';
}
// в Telegram/Instagram и т.п. «На экран Домой» недоступно — нужен Safari
const inAppBrowser = () => /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Telegram|TikTok/i.test(navigator.userAgent);

export function initPwa() {
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit(); });
    window.addEventListener('appinstalled', () => { deferred = null; open?.close(); localStorage.removeItem(KEY); toast('Hookah Hub установлен 🦈'); emit(); });
    matchMedia('(display-mode: standalone)').addEventListener?.('change', emit);
}
export const subscribePwa = (fn) => { subs.add(fn); return () => subs.delete(fn); };

/** Что показать пользователю: null — ничего (уже установлено / не поддерживается) */
export function installMode() {
    if (isStandalone()) return null;
    if (deferred) return 'prompt';
    if (platform() === 'ios') return 'ios';
    return null;
}

export async function install() {
    if (deferred) {
        // событие одноразовое: после любого ответа забываем его, дальше — ручная инструкция
        const event = deferred;
        event.prompt();
        await event.userChoice.catch(() => {});
        if (deferred === event) deferred = null;
        emit();
        return;
    }
    installSheet();
}

const SHARE_SVG = raw(`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>`);
const ADD_SVG = raw(`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`);
const MENU_SVG = raw(`<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>`);

/* ---------- шит «Hookah Hub под рукой» (1.1) ----------
   Сам всплывает один раз и только на телефоне, на главной (maybeAutoInstallSheet);
   дальше — по кнопке 📲 в шапке, карточке установки в профиле и на главной. */
const SEEN = 'hh-install-sheet-seen';
let open = null;

export function installSheet() {
    if (open || isStandalone()) return;
    const kind = deferred ? 'prompt' : platform() === 'ios' ? 'ios' : 'manual';
    const steps = kind === 'ios' ? [
        [SHARE_SVG, html`Нажмите <b>«Поделиться»</b> внизу экрана Safari`],
        [ADD_SVG, html`Выберите <b>«На экран “Домой”»</b>`],
        [icon('flame'), html`Нажмите <b>«Добавить»</b> — и запускайте с главного экрана`],
    ] : kind === 'manual' ? [
        [MENU_SVG, html`Откройте меню браузера <b>⋮</b> в правом верхнем углу`],
        [ADD_SVG, html`Выберите <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b>`],
        [icon('flame'), html`Подтвердите — Hookah Hub появится среди приложений`],
    ] : [
        [icon('trophy'), html`Топ и новинки — в одно касание с экрана`],
        [icon('heart'), html`Избранное и оценки всегда под рукой`],
        [icon('flame'), html`Уведомления о «Миксе дня» и оценках ваших миксов`],
    ];
    try { localStorage.setItem(SEEN, '1'); } catch {}
    open = sheet(html`<div class="inst">
        <div class="inst__hero"><span class="inst__ring"></span><span class="inst__ring inst__ring--2"></span>
          <img class="inst__icon" src="/icons/hub.webp" alt="" draggable="false"></div>
        <span class="inst__over">Каталог миксов и табаков</span>
        <h2 class="inst__title">Hookah Hub<br>всегда под рукой</h2>
        <p class="inst__sub">${kind === 'ios' ? 'Добавьте Hookah Hub на экран «Домой» — откроется сразу, без браузера и адресной строки.'
            : kind === 'prompt' ? 'Установите Hookah Hub — одно касание, и каталог всегда рядом.'
            : 'Добавьте Hookah Hub на главный экран — откроется сразу, без браузера.'}</p>
        ${kind === 'ios' && inAppBrowser() ? html`<p class="iosguide__warn">Сейчас вы во встроенном браузере. Откройте ссылку в <b>Safari</b>, иначе кнопки установки не будет.</p>` : ''}
        <ol class="inst__steps">${steps.map(([ic, t], i) => html`<li><span class="inst__num">${i + 1}</span><span class="inst__txt">${t}</span><span class="inst__ic">${ic}</span></li>`)}</ol>
        <div class="inst__actions">
          ${kind === 'prompt'
            ? html`<button class="btn btn--accent btn--lg" data-inst-go>Установить</button><button class="btn btn--ghost btn--lg" data-close>Позже</button>`
            : html`<button class="btn btn--accent btn--lg" data-close>Понятно</button>`}
        </div>
      </div>`, { onClose: () => { open = null; } });
    open.el.querySelector('[data-inst-go]')?.addEventListener('click', () => { open?.close(); install(); });
}

/** Старое имя: подсказка для iPhone */
export const iosGuide = installSheet;

/** Один раз на телефоне, на главной, когда нет других окон */
export async function maybeAutoInstallSheet() {
    if (isStandalone()) return;
    const p = platform();
    if (p !== 'ios' && p !== 'android') return;
    try { if (localStorage.getItem(SEEN)) return; } catch { return; }
    if (p === 'android') for (let i = 0; i < 30 && !deferred; i++) await new Promise((r) => setTimeout(r, 100));
    if (document.body.dataset.route !== 'home' || document.querySelector('.sheet') || document.getElementById('splash')) return;
    installSheet();
}

/** Кнопка 📲 в шапке: видна, пока приложение не установлено */
export function bindInstallButton(btn) {
    if (!btn) return;
    const sync = () => { btn.hidden = isStandalone() || (!deferred && platform() === 'desktop'); };
    btn.addEventListener('click', () => installSheet());
    const off = subscribePwa(sync);
    sync();
    return off;
}

/* ---------- карточка установки (профиль и главная) ---------- */
export const dismissed = () => { try { return Date.now() - +localStorage.getItem(KEY) < WEEK; } catch { return false; } };
export const dismiss = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} };

export function installCard({ compact = false } = {}) {
    const mode = installMode();
    if (!mode) return '';
    return html`<section class="install ${compact ? 'install--compact' : 'panel'}" id="installCard">
        <img class="install__shark" src="/icons/shark.webp" alt="" draggable="false">
        <div class="install__text">
          <b>Установите Hookah Hub</b>
          <span>${mode === 'ios' ? 'Иконка на экране, запуск в один тап, как у обычного приложения' : 'Быстрый запуск с экрана, работает как приложение'}</span>
        </div>
        <button class="btn btn--accent ${compact ? 'btn--sm' : ''}" data-install>${mode === 'ios' ? 'Как установить' : 'Установить'}</button>
        ${compact ? html`<button class="icon-btn install__x" data-install-x aria-label="Скрыть">${icon('x')}</button>` : ''}
      </section>`;
}

/** Делегирование кликов; возвращает отписку. Вызывать один раз на страницу. */
export function bindInstall(root, onChange) {
    const click = (e) => {
        if (e.target.closest('[data-install]')) install();
        else if (e.target.closest('[data-install-x]')) { dismiss(); onChange?.(); }
    };
    root.addEventListener('click', click);
    const off = onChange ? subscribePwa(onChange) : () => {};
    return () => { root.removeEventListener('click', click); off(); };
}
