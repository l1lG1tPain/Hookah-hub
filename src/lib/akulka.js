/* Профиль: блок «Akulka Projects» (другие приложения студии) и «О приложении». */
import { html } from './ui.js';
import { version } from '../../package.json';

// Версий у продуктов нет специально — чтобы блок не устаревал. Иконки 128px webp из icons-pack.
const PRODUCTS = [
    { id: 'budgetit', name: 'Budgetit', url: 'https://budgetit.app/', text: 'Бюджет с акулкой-помощницей' },
    { id: 'trackit', name: 'TrackIt', url: 'https://l1lg1tpain.github.io/TrackIt/', text: 'Счёт в настольных и карточных играх' },
    { id: 'migry', name: 'Мигри', url: 'https://migry-bice.vercel.app/', text: 'Дневник мигрени' },
    { id: 'calmcheck', name: 'CalmCheck', url: 'https://calm-check-nine.vercel.app/', text: 'Спокойные проверки без навязчивых сомнений' },
    { id: 'teatimer', name: 'TeaTimer', url: 'https://teatimer-livid.vercel.app/', text: 'Таймер гунфу-ча' },
    { id: 'akulkin', name: 'Akulkin', url: 'https://akulkin.project-xype.workers.dev/', text: 'Вырасти свою акулку' },
    { id: 'ludomania', name: 'Ludomania', url: 'https://t.me/LUdomania_app_bot', text: 'Кликер с автоматами призов · Telegram' },
];

export function akulkaBlock() {
    return html`<section class="block akulka">
        <div class="ak-head panel">
          <img class="ak-fin" src="/icons/akulka/fin.webp" alt="" draggable="false">
          <div><b>Akulka Projects</b><span>Инди-студия маленьких полезных приложений</span></div>
        </div>
        <div class="ak-badges"><span>Без рекламы</span><span>Работают в браузере</span><span>Ставятся как приложение</span></div>
        <div class="ak-list">
          ${PRODUCTS.map((p) => html`<a class="ak-item" href="${p.url}" target="_blank" rel="noopener noreferrer">
              <img src="/icons/akulka/${p.id}.webp" alt="" loading="lazy" draggable="false">
              <b>${p.name}</b>
              <span>${p.text}</span>
              <i>Открыть</i>
            </a>`)}
        </div>
      </section>`;
}

export function aboutBlock() {
    return html`<section class="panel about">
        <div class="about__head">
          <img src="/icons/icon-192.png" alt="" draggable="false">
          <div><b>Hookah Hub</b><span>«IMDb для кальяна» · версия ${version}</span></div>
        </div>
        <p>Каталог кальянных миксов и табаков с честным рейтингом сообщества. Смотрите, что курят другие, ставьте оценки и собирайте свои миксы.</p>
        <ul class="about__list">
          <li><span>🏆</span><span><b>Топ и новинки.</b> Рейтинг учитывает и оценку, и число голосов, а вкладка «Новые» показывает всё свежее.</span></li>
          <li><span>🧪</span><span><b>Свои миксы.</b> Состав в процентах, вкусы, фото и ссылка с превью для друзей.</span></li>
          <li><span>📦</span><span><b>Моя полка.</b> Отметьте табаки, что есть дома, — покажем, какие миксы можно забить и чего не хватает.</span></li>
          <li><span>⏱️</span><span><b>«Забить».</b> Граммовка под чашу и таймеры прогрева.</span></li>
          <li><span>🔔</span><span><b>Уведомления.</b> Оценки ваших миксов, «Микс дня» и новинки — по желанию.</span></li>
          <li><span>📲</span><span><b>Как приложение.</b> Ставится на экран телефона, открывается без браузера.</span></li>
        </ul>
        <p class="muted small">Без рекламы. Вход нужен только для оценок, избранного и своих миксов — контакты не публикуются.</p>
      </section>`;
}
