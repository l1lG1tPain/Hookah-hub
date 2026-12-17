import '@fontsource-variable/unbounded';
import '@fontsource-variable/manrope';
import './styles/app.css';
import './styles/looks.css';

import { html, raw, icon, setHTML, esc, avatar, installCoverFallback } from './lib/ui.js';
import { setLooksLoader } from './lib/looks.js';
import { ingredientsFor, listAllTobaccos } from './lib/api.js';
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
import { CatalogPage } from './pages/catalog.js';
import { ShopPage } from './pages/shop.js';
import { CookPage } from './pages/cook.js';
import { AskPage } from './pages/ask.js';
import { LabPage } from './pages/lab.js';
import { PollPage } from './pages/poll.js';
import { BattlePage } from './pages/battle.js';
import { MonthPage } from './pages/month.js';
import { initSync } from './lib/sync.js';
import { sendPending } from './lib/ideaRate.js';
import { IdeaPage } from './pages/idea.js';
import { MasterPage } from './pages/master.js';
import { JournalPage } from './pages/journal.js';
import { PassportPage } from './pages/passport.js';

const routes = {
    '/': HomePage,
    '/top': TopPage,
    '/catalog': CatalogPage,
    '/shelf': ShelfPage,
    '/shop': ShopPage,
    '/cook': CookPage,
    '/ask': AskPage,
    '/idea': IdeaPage,
    '/lab': LabPage,
    '/poll': PollPage,
    '/battle': BattlePage,
    '/month': MonthPage,
    '/master': MasterPage,
    '/journal': JournalPage,
    '/passport': PassportPage,
    '/favorites': FavoritesPage,
    '/profile': ProfilePage,
    '/create': CreatePage,
    '/author': AuthorPage,
    '/compare': ComparePage,
    '/venue': VenuePage,
    '/ratings': RatingsPage,
    '/mix': (el, p) => DetailPage(el, 'mix', p.get('id')),
    '/tobacco': (el, p) => (p.get('id') ? DetailPage(el, 'tobacco', p.get('id')) : tobaccoByName(p)),
};

// ссылка на табак из состава: там известны только бренд и название
function tobaccoByName(p) {
    let alive = true;
    listAllTobaccos().then((all) => {
        const t = all.find((x) => x.name === p.get('n') && (x.brand_name || '') === p.get('b'));
        if (alive) location.replace(t ? `#/tobacco?id=${encodeURIComponent(t.id)}` : '#/catalog');
    }).catch(() => { if (alive) location.replace('#/catalog'); });
    return () => { alive = false; };
}

// переход там, где вложить настоящую ссылку нельзя (внутри другой ссылки или кнопки)
document.addEventListener('click', (e) => {
    const x = e.target.closest('[data-href]');
    if (!x) return;
    e.preventDefault();
    e.stopPropagation();
    location.hash = x.dataset.href;
}, true);
// без зума: iOS не слушает user-scalable=no
document.addEventListener('gesturestart', (e) => e.preventDefault());

// нижняя панель телефона; середина — «Что забьём»
const NAV = [
    ['/', 'Главная', 'n-home'],
    ['/catalog', 'Каталог', 'n-catalog'],
    ['/ask', 'Что забьём', 'n-fire'],
    ['/shelf', 'Полка', 'n-shelf'],
    ['/profile', 'Профиль', 'n-user'],
];
// боковое меню на широком экране
const SIDE = [
    ['/', 'Главная', 'n-home'], ['/catalog', 'Каталог', 'n-catalog'], ['/top', 'Топ', 'n-top'], ['/shelf', 'Моя полка', 'n-shelf'],
    ['/journal', 'Дневник', 'n-book'], ['/favorites', 'Избранное', 'n-heart'], ['/profile', 'Профиль', 'n-user'],
];
// какой пункт подсвечивать на вложенных страницах
const PARENT = { '/idea': '/ask', '/lab': '/ask', '/poll': '/', '/battle': '/', '/month': '/profile', '/top': '/catalog', '/mix': '/catalog', '/tobacco': '/catalog', '/compare': '/catalog', '/create': '/catalog', '/shop': '/shelf',
    '/favorites': '/profile', '/ratings': '/profile', '/journal': '/profile', '/passport': '/profile', '/author': '/profile', '/venue': '/profile' };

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
          <a class="logo" href="#/"><img src="/icons/hub.webp" alt=""><span>Hookah<b>Hub</b></span></a>
          <nav class="topnav" aria-label="Разделы">${SIDE.map(([p, l, i]) => html`<a href="#${p}" data-nav="${p}">${icon(i)} ${l}</a>`)}
            <a class="btn btn--accent btn--lg" href="#/ask">${icon('n-fire')} Что забьём</a><a class="btn btn--lg btn--ghost" href="#/create">${icon('plus')} Новый микс</a></nav>
          <button class="icon-btn appbar__install" id="installBtn" type="button" aria-label="Установить приложение" title="Установить приложение" hidden>${icon('phone')} <span>Установить</span></button>
          <div class="appbar__user" id="userSlot"></div>
        </div>
      </header>
      ${DEMO ? html`<div class="demo-banner">Демо-режим: данные встроенные, Supabase не подключён</div>` : ''}
      <main id="view" class="view"></main>
      <nav class="tabbar" aria-label="Разделы">${NAV.map(([p, l, i]) => html`<a href="#${p}" data-nav="${p}" class="${p === '/ask' ? 'tabbar__go' : ''}" ${p === '/ask' ? raw('aria-label="Что забьём"') : ''}>${icon(i)}<span>${l}</span></a>`)}</nav>
    `);
}

/* Шапка (.bar) уезжает при скролле вниз и возвращается, стоит чуть потянуть вверх */
function initBar() {
    let last = 0, acc = 0;
    const b = document.body.classList;
    window.addEventListener('scroll', () => {
        const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight)), d = y - last;
        last = y;
        b.toggle('bar-solid', y > 12);
        if (y < 90) { b.remove('bar-off'); acc = 0; return; }
        acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;       // копим путь в одну сторону, чтобы не дёргалось
        if (acc > 24) b.add('bar-off'); else if (acc < -10) b.remove('bar-off');
    }, { passive: true });
}

let cleanup = null;
let current = null;
function route() {
    const { path, params } = parse();
    const key = location.hash;
    if (key === current) return;
    current = key;

    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === path || (!!a.closest('.tabbar') && a.dataset.nav === PARENT[path])));
    document.body.dataset.route = path.slice(1) || 'home';

    try { cleanup?.(); } catch {}
    // свежий контейнер на каждую страницу — без «хвостов» обработчиков от прошлой
    const old = document.getElementById('view');
    const view = document.createElement('main');
    view.id = 'view'; view.className = 'view enter';
    old.replaceWith(view);
    window.scrollTo({ top: 0 });
    document.body.classList.remove('bar-off', 'bar-solid');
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
    installCoverFallback();
    setLooksLoader(ingredientsFor);
    shell();
    bindInstallButton(document.getElementById('installBtn'));
    installFavHandler();
    initBar();
    subscribe(paintUser);
    // Если оболочку отдали по адресу /m/<id> или /t/<id> (старый service worker, офлайн) — переводим в хэш-маршрут,
    // иначе откроется главная вместо микса/табака.
    const sl = location.pathname.match(/^\/([mtuvp])\/([^/]+)\/?$/);
    if (sl) history.replaceState(null, '', sl[1] === 'u' ? `/#/author?h=${sl[2]}` : sl[1] === 'v' ? `/#/venue?s=${sl[2]}` : sl[1] === 'p' ? `/#/poll?s=${sl[2]}` : `/#/${sl[1] === 'm' ? 'mix' : 'tobacco'}?id=${sl[2]}`);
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
    initSync(sendPending);
    // данные приехали с другого устройства — перерисуем страницу, которая их показывает
    window.addEventListener('hh-synced', (e) => {
        const shows = { '/': ['shelf', 'shop'], '/shelf': ['shelf', 'shop'], '/shop': ['shelf', 'shop'], '/journal': ['journal'], '/lab': ['ideas'], '/month': ['journal'] }[parse().path];
        if (shows?.some((k) => e.detail.includes(k)) && !document.querySelector('.sheet')) { const y = scrollY; current = null; route(); window.scrollTo({ top: y }); }
    });
    // OAuth/PKCE возвращает ?code=… — после обмена чистим адрес
    if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + (location.hash || '#/profile'));
}

boot().catch((e) => {
    console.error(e);
    hideSplash();
    document.getElementById('app').innerHTML = `<div class="fatal">Что-то пошло не так: ${esc(e.message)}</div>`;
});

if (import.meta.env.PROD) window.addEventListener('load', initUpdates);
