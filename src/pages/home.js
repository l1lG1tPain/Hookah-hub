import { html, icon, setHTML, cover, fmtScore, votesText, plural } from '../lib/ui.js';
import { listMixes, getMix, getPublishedMixes } from '../lib/api.js';
import { state as store, subscribe } from '../lib/store.js';
import { card, rowItem, href, favButton, tobHref } from '../components.js';
import { hasRating } from '../lib/rating.js';
import { look, bowl, coal, stack, segments } from '../lib/looks.js';
import { TASTE_COLOR } from '../lib/tastes.js';
import { allIngredients, ensureShelfInfo, matchShelf, bestBuys, shelfIds, findOnShelf } from '../lib/shelf.js';
import { CREW, any, figure } from '../lib/crew.js';
import { openPoll } from '../lib/pollSheet.js';
import { makeGreeting } from '../lib/phrases.js';
import { installCard, installMode, dismissed, bindInstall, bindInstallButton } from '../lib/pwa.js';
import { avatar } from '../lib/ui.js';

const C = TASTE_COLOR;
const MOODS = [
    ['Свежо', 'свежий', [[C['свежий'], 60], [C['мятный'], 40]]],
    ['Кисло', 'кислый', [['#F2EF32', 55], ['#D8F03A', 45]]],
    ['Десерт', 'десертный', [[C['десертный'], 50], [C['сливочный'], 50]]],
    ['Ягоды', 'ягодный', [[C['ягодный'], 50], ['#8A5BEA', 50]]],
    ['Тропики', 'тропический', [['#FF9A2B', 55], ['#FFC21F', 45]]],
    ['Пряно', 'пряный', [['#E0603A', 60], [C['пряный'], 40]]],
];
let pickCache = null;

export function HomePage(el) {
    const greet = makeGreeting(), host = any(CREW);
    setHTML(el, html`
      <header class="hhead bar">
        <div><p class="hhead__g" id="greet">${greet(store.user?.name)}</p><h1>Что забьём сегодня?</h1></div>
        <div class="hhead__r">
          <button class="rbtn" id="homeInstall" type="button" aria-label="Установить приложение" hidden>${icon('phone')}</button>
          <a class="rbtn" href="#/catalog?focus=1" aria-label="Поиск">${icon('search')}</a>
          <a class="hhead__me" href="#/profile" aria-label="Профиль" id="meSlot"></a>
        </div>
      </header>
      <div id="installSlot"></div>
      <div class="home">
        <div class="home__main">
          <div id="pick"><div class="pickcard skel"></div></div>
        </div>
        <div class="home__side">
          <div id="shelfStrip"></div>
          <a class="sharkcard" href="#/ask" style="--g1:${host.color}">${figure(host)}<b>Не знаете, что хотите?</b><span>${host.name} придумает микс за пару вопросов</span><em>«${any(host.cheer)}»</em></a>
        </div>
      </div>
      <div class="play"><a href="#/battle" style="--g1:#FF4F86;--g2:#FFB547">${icon('swords')}<b>Битва миксов</b><span>12 пар, и готов ваш топ-5</span></a>
        <button type="button" id="company" style="--g1:#45E0B0;--g2:#7FDFFF">${icon('users')}<b>На компанию</b><span>Друзья проголосуют по ссылке</span></button>
        <a href="#/lab" style="--g1:#C8F04B;--g2:#A56BE0">${icon('flask')}<b>Миксы на пробе</b><span>Попробуйте раньше всех</span></a></div>
      <section class="sec"><h2 class="h2">Под настроение</h2>
        <div class="hscroll moods">${MOODS.map(([n, t, s]) => html`<a class="mood" href="#/catalog?tag=${encodeURIComponent(t)}">${bowl('bowl--sm', s)}<span>${n}</span></a>`)}</div></section>
      <section class="sec" id="best" hidden></section>
      <section class="sec" id="fresh" hidden></section>
    `);
    const $ = (s) => el.querySelector(s);
    $('#company').onclick = () => openPoll();
    let alive = true;

    async function loadPick() {
        pickCache ??= (await listMixes({ sort: 'top', limit: 10 })).filter(hasRating);
        if (!pickCache.length) { $('#pick').innerHTML = ''; return; }
        const base = pickCache[Math.floor(Date.now() / 864e5) % pickCache.length];
        const m = await getMix(base.id).catch(() => null) || base;
        if (!alive) return;
        const ing = m.ingredients || [];
        const home = ing.length && ing.every((i) => findOnShelf(i.brand, i.tobacco));
        setHTML($('#pick'), html`<article class="pickcard" ${look(m)}>
            <img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">
            <a class="pickcard__art" href="${href(m)}" tabindex="-1" aria-hidden="true">${cover(m, '', 'bowl--lg')}</a>
            <div class="pickcard__top"><span class="tag">Микс дня</span></div>
            <div class="pickcard__score">${coal(m.avg_score)}<b>${fmtScore(m.avg_score)}</b><small>${votesText(m.votes)}</small></div>
            <div class="pickcard__body">
              <h2><a href="${href(m)}">${m.name}</a></h2>
              ${ing.length ? stack(segments(ing)) : ''}
              <p>${ing.map((i, k) => { const u = tobHref(i.brand, i.tobacco); return html`${k ? ', ' : ''}${u ? html`<a class="tlink" href="${u}">${i.tobacco}</a>` : i.tobacco}`; })}${home ? '. Всё есть на вашей полке.' : ''}</p>
              <div class="pickcard__btns"><a class="btn btn--accent btn--lg" href="#/cook?id=${encodeURIComponent(m.id)}">${icon('flame')} Забить</a>${favButton('mix', m.id, 'fav--lg')}</div>
            </div></article>`);
    }

    async function loadShelf() {
        const box = $('#shelfStrip');
        if (!shelfIds().size) {
            setHTML(box, html`<a class="strip" href="#/shelf"><span class="strip__h">${icon('jars')} Моя полка</span>
              <b class="strip__t">Отметьте табаки, которые есть дома</b><span class="strip__s">Покажем, что можно забить прямо сейчас</span></a>`);
            return;
        }
        const [mine, rows] = await Promise.all([ensureShelfInfo(), allIngredients()]);
        const { ready, almost } = matchShelf(rows, mine);
        const top = bestBuys(almost)[0];
        const mixes = await getPublishedMixes(ready.slice(0, 4));
        if (!alive) return;
        const n = ready.length;
        setHTML(box, html`<a class="strip" href="#/shelf"><span class="strip__h">${icon('jars')} С вашей полки</span>
          <span class="strip__row"><span class="strip__n"><b>${n}</b><span>${plural(n, 'микс', 'микса', 'миксов')} можно<br>забить сейчас</span></span>
          <span class="strip__b">${mixes.map((m) => html`<span ${look(m)}>${bowl('bowl--sm')}</span>`)}</span></span>
          ${top ? html`<span class="strip__f">Докупите ${top.name}, и ${plural(top.mixes.length, 'откроется', 'откроются', 'откроются')} ещё ${top.mixes.length} ${icon('chevron')}</span>` : ''}</a>`);
    }

    async function loadLists() {
        const [best, fresh] = await Promise.all([listMixes({ sort: 'top', limit: 12 }), listMixes({ sort: 'new', limit: 6 })]);
        if (!alive) return;
        const put = (id, tpl, on) => { const b = $(id); b.hidden = !on; if (on) setHTML(b, tpl); };
        put('#best', html`<div class="sec__h"><h2 class="h2">Лучшие у сообщества</h2><a href="#/top?order=rating">Весь топ</a></div><div class="hscroll">${best.map(card)}</div>`, best.length);
        put('#fresh', html`<div class="sec__h"><h2 class="h2">Новые миксы</h2><a href="#/catalog">Все</a></div><div class="rows rows--2">${fresh.map((m) => rowItem(m))}</div>`, fresh.length);
    }

    loadPick().catch((e) => { console.warn(e); $('#pick').innerHTML = ''; });
    loadShelf().catch((e) => console.warn(e));
    loadLists().catch((e) => {
        console.error(e);
        if (alive) { $('#fresh').hidden = false; setHTML($('#fresh'), html`<div class="empty"><b>Не удалось загрузить</b><span>Проверьте соединение</span></div>`); }
    });

    const offBtn = bindInstallButton($('#homeInstall'));
    const paintInstall = () => setHTML($('#installSlot'), installMode() && !dismissed() ? installCard({ compact: true }) : '');
    paintInstall();
    const offInstall = bindInstall(el, paintInstall);
    const me = () => {
        $('#greet').textContent = greet(store.user?.name);
        setHTML($('#meSlot'), store.user ? avatar(store.user, 'avatar--nav') : html`<img src="/icons/hub.webp" alt="" draggable="false">`);
    };
    me();
    const off = subscribe(me);
    return () => { alive = false; off(); offInstall(); offBtn?.(); };
}
