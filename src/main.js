import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
import './styles/app.css';

import { html, icon, setHTML, esc, avatar } from './lib/ui.js';
import { DEMO } from './lib/supabase.js';
import { initAuth, subscribe, state } from './lib/store.js';
import { installFavHandler, syncFavButtons } from './components.js';
import { applyTheme } from './theme.js';
import { initPwa, bindInstallButton, maybeAutoInstallSheet } from './lib/pwa.js';
import { startSplash, hideSplash } from './splash.js';
import { initPushAsk } from './lib/push.js';
import { initUpdates } from './lib/update.js';

import { HomePage } from './pages/home.js';
import { TopPage } from './pages/top.js';
import { FavoritesPage } from './pages/favorites.js';
import { ProfilePage } from './pages/profile.js';
import { DetailPage } from './pages/detail.js';
import { CreatePage } from './pages/create.js';
import { AuthorPage } from './pages/author.js';
import { ComparePage } from './pages/compare.js';
import { VenuePage } from './pages/venue.js';
import { RatingsPage } from './pages/ratings.js';
import { ShelfPage } from './pages/shelf.js';

const routes = {
    '/': HomePage,
    '/top': TopPage,
    '/shelf': ShelfPage,
    '/favorites': FavoritesPage,
    '/profile': ProfilePage,
    '/create': CreatePage,
    '/author': AuthorPage,
    '/compare': ComparePage,
    '/venue': VenuePage,
    '/ratings': RatingsPage,
    '/mix': (el, p) => DetailPage(el, 'mix', p.get('id')),
    '/tobacco': (el, p) => DetailPage(el, 'tobacco', p.get('id')),
};

const NAV = [
    ['/', 'Главная', 'home'],
    ['/top', 'Топ', 'trophy'],
    ['/shelf', 'Полка', 'shelf'],
    ['/favorites', 'Избранное', 'heart'],
    ['/profile', 'Профиль', 'user'],
];

function parse() {
    const raw = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = raw.split('?');
    return { path: routes[path] ? path : '/', params: new URLSearchParams(qs || '') };
}

function avatarMini() {
    const u = state.user;
    if (!u) return html`<a class="btn btn--sm btn--accent" href="#/profile">Войти</a>`;
    return html`<a class="avatar-link" href="#/profile" title="${u.name}">${avatar(u, 'avatar--sm')}</a>`;
}

function shell() {
    const app = document.getElementById('app');
    setHTML(app, html`
      <header class="appbar">
        <div class="appbar__in">
          <a class="logo" href="#/"><img src="/icons/icon-192.png" alt=""><span>Hookah<b>Hub</b></span></a>
          <nav class="topnav">${NAV.map(([p, l]) => html`<a href="#${p}" data-nav="${p}">${l}</a>`)}</nav>
          <button class="icon-btn appbar__install" id="installBtn" type="button" aria-label="Установить приложение" title="Установить приложение" hidden>📲</button>
          <div class="appbar__user" id="userSlot"></div>
        </div>
      </header>
      ${DEMO ? html`<div class="demo-banner">Демо-режим: данные встроенные, Supabase не подключён</div>` : ''}
      <main id="view" class="view"></main>
      <nav class="tabbar">${NAV.map(([p, l, i]) => html`<a href="#${p}" data-nav="${p}">${icon(i)}<span>${l}</span></a>`)}</nav>
    `);
}

let cleanup = null;
let current = null;
function route() {
    const { path, params } = parse();
    const key = location.hash;
    if (key === current) return;
    current = key;

    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === path));
    document.body.dataset.route = path.slice(1) || 'home';

    try { cleanup?.(); } catch {}
    // свежий контейнер на каждую страницу — без «хвостов» обработчиков от прошлой
    const old = document.getElementById('view');
    const view = document.createElement('main');
    view.id = 'view'; view.className = 'view enter';
    old.replaceWith(view);
    window.scrollTo({ top: 0 });
    try {
        cleanup = routes[path](view, params) || null;
    } catch (e) {
        console.error(e);
        cleanup = null;
        view.innerHTML = '<div class="empty"><p>Не удалось загрузить страницу.</p><a class="btn btn--accent" href="#/" onclick="location.reload()">Обновить</a></div>';
    }
}

function paintUser() {
    const slot = document.getElementById('userSlot');
    if (slot) setHTML(slot, state.ready ? avatarMini() : '');
    syncFavButtons();
}

function protectMedia() {
    document.addEventListener('contextmenu', (e) => { if (e.target.closest('img, .cover')) e.preventDefault(); });
    document.addEventListener('dragstart', (e) => { if (e.target.closest('img')) e.preventDefault(); });
}

async function boot() {
    startSplash();
    initPwa();
    applyTheme();
    protectMedia();
    shell();
    bindInstallButton(document.getElementById('installBtn'));
    installFavHandler();
    subscribe(paintUser);
    // Если оболочку отдали по адресу /m/<id> или /t/<id> (старый service worker, офлайн) — переводим в хэш-маршрут,
    // иначе откроется главная вместо микса/табака.
    const sl = location.pathname.match(/^\/([mtuv])\/([^/]+)\/?$/);
    if (sl) history.replaceState(null, '', sl[1] === 'u' ? `/#/author?h=${sl[2]}` : sl[1] === 'v' ? `/#/venue?s=${sl[2]}` : `/#/${sl[1] === 'm' ? 'mix' : 'tobacco'}?id=${sl[2]}`);
    if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#/');
    window.addEventListener('hashchange', route);
    window.addEventListener('pageshow', () => { if (!document.getElementById('view')?.children.length) { current = null; route(); } });
    route();
    await initAuth().catch(() => {});
    // страховка: если к этому моменту страница осталась пустой (первый заход без аккаунта) — рисуем заново
    if (!document.getElementById('view')?.children.length) { current = null; route(); }
    hideSplash();
    setTimeout(maybeAutoInstallSheet, 2500);
    initPushAsk();
    // OAuth/PKCE возвращает ?code=… — после обмена чистим адрес
    if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + (location.hash || '#/profile'));
}

boot().catch((e) => {
    console.error(e);
    hideSplash();
    document.getElementById('app').innerHTML = `<div class="fatal">Что-то пошло не так: ${esc(e.message)}</div>`;
});

if (import.meta.env.PROD) window.addEventListener('load', initUpdates);
