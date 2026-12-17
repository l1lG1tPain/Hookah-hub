/* Профиль: блок «Akulka Projects» (другие приложения студии) и «О приложении». */
import { html, icon } from './ui.js';
import { version } from '../../package.json';

// Зеркало каталога сайта (data/products.js): названия, подписи, цвета и иконки 192px оттуда.
// Версий у продуктов нет специально — чтобы блок не устаревал.
const SITE = 'https://akulkaprojects.pages.dev';
const page = (id) => `${SITE}/p/${id}/`;
const PRODUCTS = [
    { id: 'budgetit', name: 'Budgetit', color: '#f43f5e', url: 'https://budgetit.app/', text: 'Бюджет с акулкой-помощницей' },
    { id: 'trackit', name: 'Trackit', color: '#a855f7', url: 'https://l1lg1tpain.github.io/TrackIt/', text: 'Счёт в настольных играх' },
    { id: 'migry', name: 'Migry', color: '#818cf8', url: 'https://migry-bice.vercel.app/', text: 'Дневник мигрени' },
    { id: 'teatimer', name: 'TeaTimer', color: '#d6a54a', url: 'https://teatimer-livid.vercel.app/', text: 'Таймер гунфу-ча' },
    { id: 'achieveit', name: 'AchieveIt', color: '#ff4d64', url: 'https://achieveit.pages.dev/', text: 'Планер, где дела дают уровни' },
    { id: 'calmcheck', name: 'CalmCheck', color: '#5eead4', url: 'https://calm-check-nine.vercel.app/', text: 'Спокойная проверка дома' },
    { id: 'ludomania', name: 'Ludomania', color: '#f59e0b', url: 'https://t.me/LUdomania_app_bot', text: 'Кликер с автоматами призов' },
    { id: 'akulkin', name: 'Akulkin', color: '#22d3ee', url: 'https://akulkin.project-xype.workers.dev/', text: 'Вырасти свою акулку', status: 'Бета' },
    { id: 'wifix', name: 'WiFix', color: '#38bdf8', url: page('wifix'), text: 'Анализатор эфира Wi-Fi', status: 'Бета' },
    { id: 'akulka-control', name: 'AkulkaControl', color: '#7457ff', url: page('akulka-control'), text: 'Пульт для сессий AI-агентов', status: 'Скоро' },
    { id: 'omarchykulka', name: 'OmarchyKulka', color: '#740cf6', url: page('omarchykulka'), text: 'Тема Omarchy с акулкой и Кэт', status: 'Скоро' },
];

export function akulkaBlock() {
    return html`<section class="block akulka">
        <a class="ak-head" href="${SITE}/" target="_blank" rel="noopener noreferrer">
          <img class="ak-fin" src="/icons/akulka/fin.webp" alt="" draggable="false">
          <div><b>Akulka Projects</b><span>Другие приложения того же разработчика</span></div>
          <i>Все</i>
        </a>
        <div class="ak-list">
          ${PRODUCTS.map((p) => html`<a class="ak-item" style="--c: ${p.color}" href="${p.url}" target="_blank" rel="noopener noreferrer">
              <img src="/icons/akulka/${p.id}-192.webp" alt="" width="96" height="96" loading="lazy" draggable="false">
              ${p.status ? html`<em>${p.status}</em>` : ''}
              <b>${p.name}</b>
              <span>${p.text}</span>
            </a>`)}
        </div>
      </section>`;
}

export function aboutBlock() {
    return html`<section class="panel about">
        <img class="about__art" src="/looks/party.webp" alt="" loading="lazy" decoding="async" draggable="false">
        <div class="about__head">
          <img src="/icons/hub.webp" alt="" draggable="false">
          <div><b>Hookah Hub</b><span>«IMDb для кальяна» · версия ${version}</span></div>
        </div>
        <p>Каталог кальянных миксов и табаков с честным рейтингом сообщества. Смотрите, что курят другие, ставьте оценки и собирайте свои миксы.</p>
        <ul class="about__list">
          <li>${icon('trophy')}<span><b>Топ и новинки.</b> Рейтинг учитывает и оценку, и число голосов, а вкладка «Новые» показывает всё свежее.</span></li>
          <li>${icon('plus')}<span><b>Свои миксы.</b> Состав в процентах, вкусы, фото и ссылка с превью для друзей.</span></li>
          <li>${icon('jars')}<span><b>Моя полка.</b> Хранится в аккаунте: сколько граммов осталось, что можно забить и какой один табак докупить, чтобы открыть больше миксов.</span></li>
          <li>${icon('flame')}<span><b>«Забить».</b> Граммовка под чашу, таймеры и дневник сессий.</span></li>
          <li>${icon('dice')}<span><b>«Что забьём».</b> Пара вопросов от Акулки и друзей, и они придумают микс: из всего каталога или только с вашей полки.</span></li>
          <li>${icon('users')}<span><b>На компанию.</b> Отправьте друзьям ссылку с миксами, они проголосуют без входа.</span></li>
          <li>${icon('flask')}<span><b>Миксы на пробе.</b> Идеи персонажей: три удачные пробы, и микс попадает в каталог.</span></li>
          <li>${icon('star')}<span><b>Уведомления.</b> Оценки ваших миксов, «Микс дня» и новинки — по желанию.</span></li>
          <li>${icon('phone')}<span><b>Как приложение.</b> Ставится на экран телефона, открывается без браузера.</span></li>
        </ul>
        <p class="muted small">Без рекламы. Вход нужен только для оценок, избранного и своих миксов — контакты не публикуются.</p>
      </section>`;
}
