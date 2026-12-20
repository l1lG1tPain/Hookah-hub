# Hookah Hub — архитектура

> **Для агентов: прочитайте этот файл перед любой задачей.** Он описывает всё приложение,
> чтобы не исследовать код с нуля. После изменений, которые меняют описанное здесь
> (маршруты, таблицы, RPC, env, потоки входа, правила дизайна), **обновите этот файл**
> и синхронизируйте его копию в claude.ai Project «Hookah hub» (doc `claude/ARCHITECTURE.md`).
> Порядок обновления — в разделе [«Как поддерживать этот файл»](#как-поддерживать-этот-файл).

_Последнее обновление: 2026-12-18 (2.0.1: каталог догружается по 60 (`limit`/`offset` и `total` у `listTobaccos`/`listMixes`), возврат на место списка; ранее 2.0.0: синхронизация полки и дневника, голосования `/p/<код>`, пробы идей и авторы-персонажи, битва миксов, итоги месяца, «повторить, но слаще»; новая иконка `hub-*`, `party.webp`; персонажи, формула миксов, пошаговый подбор и страница идеи, прячущаяся шапка, новые иконки навигации и лоадер, этикетка на банке, добавление в список покупок; редизайн «Вкус = цвет» — чаши, банки и угли вместо обложек-букв, боковое меню на десктопе, каталог `#/catalog`, полка с граммами, список покупок, «Забить» страницей с дневником, «Акула советует», паспорт вкуса, экран кальянщику, новые вкусы; ранее 2026-11-30, 1.1.1: предложение включить уведомления в установленном приложении; правка своего микса, `hh_update_mix`; «Моя полка», `#/shelf`; ранее 1.1.0: новые иконки, палитра «Neon Lounge» + Old dark/light, шит установки, Akulka Projects и «О приложении», Топ «Новые/Рейтинг», SW network-first для страницы; ранее 2026-11-07: личная страница `/u/<ник>` и стильный QR; ранее: ключ перевыпущен, пуши настроены; ранее: пуши, загрузка фото, свои табаки и бренды, новый подсчёт оценок, ссылки /m/ и /t/ с превью, «Забить», сравнение, подборки; ранее: Google-вход, PWA-установка, лоадер)._

---

## 1. Что это

**Hookah Hub** — «IMDb для кальяна»: каталог кальянных **миксов** и **табаков** с оценками сообщества.

Что умеет пользователь:
- смотреть каталог миксов и табаков: поиск, фильтры по вкусу и бренду, сортировка;
- открывать «Топ» со взвешенным рейтингом (как IMDb Top);
- открывать карточку микса: состав с процентами, распределение оценок, автор;
- открывать карточку табака: бренд · линейка, описание, оценки и «Миксы с этим табаком»;
- ставить оценку по шкале из 5 ступеней и добавлять в избранное (нужен вход);
- **создавать свои миксы**: они подписаны автором, у автора есть своя страница;
- входить через Telegram-бота, Google или код на почту;
- менять имя и тему (тёмная, светлая, авто);
- **установить приложение**: на Android/desktop кнопка «Установить» (нативный диалог), на iOS подсказка «Поделиться → На экран Домой»; карточка видна в профиле и (с крестиком на 7 дней) на главной, пока приложение не установлено;
- делиться миксом/табаком: Telegram, WhatsApp, ссылка, текст, **картинка-карточка** (canvas, с QR);
- **добавлять свои табаки и бренды** (шторка «Добавить табак»: бренд из списка или новый) и **загружать фото** к своим миксам и табакам (сжатие на устройстве до ≤200 КБ);
- включать **пуш-уведомления** (оценки моих миксов, «Микс дня», новинки каталога);
- нажать **«Забить»** на миксе: граммовка по размеру чаши и таймеры (угли, прогрев, сессия);
- **сравнить два микса** (`#/compare`); на главной горизонтальные **подборки**.

Продакшн: `https://hookahhub.netlify.app`. Репозиторий: `github.com/l1lG1tPain/Hookah-hub` (публичный).
Язык интерфейса: русский. Основная аудитория: мобильные пользователи; приложение ставится как PWA.

---

## 2. Стек и хостинг (всё бесплатно, своего сервера нет)

| Слой | Технология | Где |
|---|---|---|
| Фронтенд | Vanilla JS (ES-модули, без фреймворка), Vite 5, PWA (workbox) | Netlify (static) |
| БД, авторизация, файлы | Supabase (Postgres + Auth + Storage), проект `oounhljncukihkoseufq` | Supabase Free |
| Серверный код | Netlify Functions: вход через Telegram (3), share-превью `/m/` `/t/`, 3 расписанные рассылки пушей | Netlify Functions |
| Шрифты | `@fontsource-variable/unbounded` (заголовки), `@fontsource-variable/manrope` (текст) | в бандле |
| Прочее | `qrcode-generator` (QR для входа через Telegram на десктопе) | в бандле |

**Главный принцип: «почти без бэкенда».** Браузер ходит прямо в Supabase с anon-ключом:
- **каталог** читается через SQL-представления;
- **личные действия** идут через RPC-функции `hh_*` (`SECURITY DEFINER`), которые сами проверяют `auth.uid()`;
- **приватные таблицы** закрыты RLS без политик, поэтому из браузера их не прочитать и не изменить.

Netlify-функции нужны только там, где требуется секрет: service-role ключ и токен бота.

```
Браузер ──(anon key)──► Supabase REST/RPC ──► views: mixes_with_stats, tobaccos_api, mix_ingredients_api
   │                                       └► rpc:  hh_me, hh_rate, hh_toggle_favorite, hh_create_mix, …
   │
   ├─► Supabase Auth (Google OAuth / email OTP, PKCE)
   │
   └─► /api/auth-start, /api/auth-wait ──(service role)──► login_states, users, auth.admin
                                   ▲
Telegram ──► /api/tg-webhook ──────┘  (бот подтверждает вход)
```

---

## 3. Структура репозитория

```
index.html                 оболочка; inline-скрипт ставит тему до загрузки (без мигания)
package.json               скрипты: dev, dev:demo, build (vite + build-sw), netlify:dev
build-sw.mjs               генерирует dist/sw.js (workbox): precache оболочки, навигации NetworkFirst (фоллбэк — precache index.html), кэш картинок
netlify.toml               publish=dist, functions=netlify/functions, /api/* → functions, заголовки кэша,
                           SECRETS_SCAN_OMIT_KEYS для публичных значений Supabase (см. раздел 9)
.env.example               список переменных окружения
README.md                  запуск и первичная настройка (для людей)
ARCHITECTURE.md            этот файл (для агентов и людей)
CLAUDE.md                  короткая инструкция агентам: читать/обновлять ARCHITECTURE.md

public/
  push-sw.js               обработчик push/notificationclick; подключён в sw.js через importScripts
  og-hub.jpg               1200×630, превью сайта и ссылок без своей картинки (index.html и share.js); og.png — прежнее. Меняя, давайте новое имя: мессенджеры кэшируют по адресу
  privacy.html, terms.html страницы для Google OAuth (Branding)
  icons/icon-*.png, maskable-*.png   логотип: акула с кальяном (icon-192 — и аватар «Hookah Hub»)
  icons/shark.webp         акула в худи (прозрачный фон): лоадер, карточка установки, картинка шаринга
  manifest.webmanifest

src/
  main.js                  точка входа: шрифты, CSS, оболочка (шапка + нижняя навигация), hash-роутер,
                           initAuth, защита медиа (contextmenu/drag), регистрация SW
  splash.js                лоадер: ротация фраз, минимум 1,6 с, скрывается после initAuth
  theme.js                 getTheme/setTheme/applyTheme; localStorage 'hh-theme' (по умолчанию 'dark')
  components.js            card, rowItem, scoreBadge, favButton, distribution,
                           installFavHandler (глобальные клики по ♥), syncFavButtons; pageBar/goBack, tag/tasteChip,
                           coalScale (оценка углями 1–5)
  lib/
    supabase.js            createClient (flowType 'pkce', storageKey 'hh-auth'); флаг DEMO
    api.js                 ВЕСЬ доступ к данным: каталог, RPC, авторы, создание/удаление миксов;
                           нормализация строк БД → объекты фронта; демо-ветки
    store.js               состояние: user, favs (Set 'mix:<id>'), ratings (Map → 1..5); подписки;
                           вход (Google/email/Telegram), выход; оптимистичные toggleFav/setRating
    ui.js                  html`` (автоэкранирование), raw, setHTML, toNode, icon(), brandIcon,
                           SCORES, fmtScore, plural, votesText, cover() (фото, а без него чаша/банка),
                           toast, sheet (шторка/модалка), avatar() (как в Telegram), shareLink, copyText
    pwa.js                 установка PWA: beforeinstallprompt, iOS-инструкция, installCard/bindInstall,
                           dismiss в localStorage 'hh-pwa-dismiss' (7 дней)
    phrases.js             LOADING (15 фраз лоадера) и makeGreeting() — приветствия по времени суток, {n} = имя
    sharecard.js           makeShareCard(): PNG 1080×1440 через canvas (подгружается лениво), makeProfileCard() — визитка автора
    qr.js                  drawQr()/makeQrCanvas(): стильный QR (круглые точки, глаза цвета углей, логотип, ECC H)
    profileShare.js        шторка «QR и ссылка» личной страницы (превью визитки, поделиться, скачать)
    rating.js              MIN_VOTES=3, hasRating, rankItems/sortTop: взвешенный рейтинг (см. «Оценки»)
    photo.js               compressImage (canvas → WebP/JPEG ≤1024px, ≤200 КБ), photoField/bindPhoto
    tobaccoForm.js         openTobaccoSheet(): бренд + табак + фото; createBrand → createTobacco → attachImage
    push.js                Web Push на клиенте: pushMode/pushState/enablePush/disablePush/setPrefs
    looks.js               «вкус = цвет»: tobaccoColor, segments, look(), bowl(), jar(), coal(), stack(), character()
    shelf.js               полка, граммы, список покупок, matchShelf, bestBuys (localStorage)
    journal.js             дневник сессий (localStorage)
    crew.js                персонажи: реплики, почерк миксов, emptyCrew(), cheerFor(), onScore()
    questions.js           пул вопросов подбора и makeQuiz() — новый набор без повторов прошлого
    mixer.js               формула: роли, потолки долей, схемы, invent(), diagnose(), why(), nameFor()
    compose.js             формула + название + запись идеи; ideas.js — хранилище идей (hh-ideas), loadMix(id)
    sync.js                полка, покупки, дневник, идеи, битвы ↔ user_state: трёхстороннее слияние; bus.js — сигнал «локальные данные изменились»
    ideaRate.js            scoreIdea(): проба идеи → hh_idea_rate; sendPending() досылает пробы, сделанные до входа
    pollSheet.js           openPoll(): собрать голосование; sharePoll()
    battle.js              makeBattle(): 8 миксов, 3 круга, hh-battle
    tweak.js               tweak(): «повторить, но слаще / кислее / теплее»
    recap.js, story.js     итоги месяца и kindred() (персонаж по вкусу); картинки 1080×1920 через canvas
    pickSheet.js           openPicker(): шторка выбора табака для полки и списка покупок
    gramsSheet.js          openGrams(): шторка «сколько осталось в банке»
    tastes.js              TASTE_GROUPS, TASTES и TASTE_COLOR — единый список вкусов и их цветов
    demo.js                встроенные демо-данные
  pages/
    home.js                «/»: приветствие, «Микс дня», «С вашей полки», акула, «Под настроение», лучшие и новые
    catalog.js             «/catalog»: поиск, вкладки Миксы/Табаки, вкусы (чипсы + шторка), бренды, сортировка
    cook.js                «/cook»: граммы → угли → прогрев → сессия → оценка, списание с полки, запись в дневник
    ask.js                 «/ask»: персонаж задаёт 3–4 вопроса по одному на экран (центральная кнопка таббара) → «/idea»
    idea.js                «/idea»: придуманный микс — роли, баланс, «Забить на пробу», «Другой вариант», «Создать такой микс»
    shop.js                «/shop»: список покупок и сколько миксов он откроет
    lab.js                 «/lab»: «Миксы на пробе» — чужие идеи без каталога и мои идеи
    poll.js                «/poll»: голосование «На компанию», обновляется раз в 4 с, пока экран открыт
    battle.js, month.js    «/battle»: битва миксов; «/month»: итоги месяца
    journal.js             «/journal»: дневник сессий по месяцам
    passport.js            «/passport»: вкус пользователя чашей, собирается из его оценок
    master.js              «/master»: состав крупно на лаймовом фоне, показать кальянщику
    top.js                 «/top»: «Новые» (по умолчанию, 50 свежих) / «Рейтинг» (Bayesian, m=5, топ-50); миксы и табаки
    detail.js              «/mix?id=», «/tobacco?id=»: hero (у табака: «Табак · Бренд · Линейка»), автор,
                           состав, описание (у миксов и табаков), блок оценки, шаринг,
                           удаление своего микса, похожие миксы для табака
    shelf.js               «/shelf»: табаки дома → «Можно забить» (+ «Случайный микс»), «Не хватает 1», «Не хватает 2 и больше»; свои табаки из миксов тоже ставятся на полку
    favorites.js           «/favorites»
    profile.js             «/profile»: вход (гость) или профиль: статистика, мои миксы, мои оценки, тема, выход
    create.js              «/create»: конструктор микса + шторка выбора табака
    compare.js             «/compare?a=&b=»: два микса рядом; pickMix() — шторка выбора
    author.js              «/author?id=» или «?h=<ник>»: публичная страница автора, его миксы, кнопка «QR и ссылка»
  styles/app.css           токены тем и базовые компоненты
  styles/looks.css         вид 2.0, подключается после app.css: чаши, банки, карточки, навигация, страницы

netlify/functions/
  share.js                 /p/<код>, /m/<id>, /t/<id>, /u/<ник> (редиректы в netlify.toml): HTML с Open Graph для превью в мессенджерах
                           + мгновенный переход на `/#/mix?id=…` / `/#/tobacco?id=…`; данные берёт REST-запросом с anon-ключом
  push-ratings.js          расписание */15 мин: авторам «ваш микс оценили»
  push-daily.js            расписание 0 14 * * * (19:00 Ташкент): «Микс дня»
  push-news.js             расписание 0 15 * * 5: «Новое в каталоге», если за неделю добавились табаки
  _lib/push.js             init() (VAPID + service role), send() (удаляет подписки с 404/410)
  auth-start.js            POST: создаёт login_states(state), возвращает deep-link на бота
  auth-wait.js             GET ?state=: при status='ok' создаёт/находит auth-пользователя,
                           возвращает одноразовый token_hash (magiclink) → фронт делает verifyOtp
  tg-webhook.js            вебхук бота: /start login_<state> → upsert users по tg_id, аватар в Storage,
                           login_states.status='ok'

supabase/
  migrations/20261218_sync_polls_crew.sql user_state, polls*, crew*, hh_state_*, hh_poll_*, hh_idea_rate, hh_ideas_pool. ⚠️ Применяет пользователь; без неё фронт тихо отключает эти функции
  migrations/20261217_taste_tags.sql      новые вкусы у табаков и миксов каталога (бэкап в hh_admin). ⚠️ В прод ещё не применялась
  migrations/20261106_supabase_auth.sql   Supabase Auth, RPC hh_*, RLS, админ-схема hh_admin
  migrations/20261106_user_mixes.sql      свои миксы, автор, hh_create_mix/hh_delete_mix
  migrations/20261130_mix_update.sql      правка своего микса, hh_update_mix
  migrations/20261108_push_uploads_tobaccos.sql  push_subscriptions + hh_push_*, корзина Storage `user-images`
                                          (300 КБ, webp/jpeg/png, ≤40 файлов на пользователя), hh_set_image,
                                          hh_create_brand, hh_create_tobacco, hh_delete_tobacco, brands/tobaccos.created_by.
                                          Применить в SQL Editor (потребует подтвердить окно из-за DELETE внутри функции)
  seed/20261106_catalog.sql               каталог: Darkside 35, Black Burn 33, MustHave 38 + 26 миксов
  seed/20261106_catalog_expansion.sql     расширение: +8 брендов, 24 линейки, +1089 табаков, +40 миксов
                                          (применён в прод 2026-11-06; идемпотентный).
                                          ⚠️ В папке пользователя и в git этого файла НЕТ: его применила
                                          другая сессия прямо в базе. Данные в БД есть; файл передан
                                          пользователю в чате — положить в репозиторий.
  seed/20261107_tobacco_descriptions.sql  колонка tobaccos.description + описания у всех табаков,
                                          tobaccos_api (+description, line_name), DarkSide Sabotage/Shot,
                                          +84 табака (применён в прод 2026-11-07; идемпотентный).
                                          ⚠️ Тоже пока только в чате — положить в репозиторий.
```

`_old/` — локальный бэкап прежней версии (в `.gitignore`), не используется.

---

## 4. Маршрутизация (hash-роутер в `src/main.js`)

| Hash | Страница | Доступ |
|---|---|---|
| `#/` | HomePage | все |
| `#/top` | TopPage | все |
| `#/catalog` | CatalogPage | все |
| `#/shelf`, `#/shop` | ShelfPage, ShopPage | все, вход не нужен |
| `#/ask` | AskPage («Что забьём») | все |
| `#/idea?id=i-…` | IdeaPage | все, идеи хранятся на устройстве |
| `#/lab` | LabPage | все; проба засчитывается после входа |
| `#/poll?s=<код>` | PollPage (публичная ссылка `/p/<код>` → share.js) | все, вход не нужен; создать и закрыть — после входа |
| `#/battle`, `#/month?m=2026-12` | BattlePage, MonthPage | все, на устройстве |
| `#/create?idea=i-…` | CreatePage, заполненная по идее | вход нужен для публикации |
| `#/cook?id=<mix>` | CookPage | все; оценка микса уходит на сервер только после входа |
| `#/journal` | JournalPage | все, хранится на устройстве |
| `#/passport` | PassportPage | гость → призыв войти |
| `#/master?id=<mix>` | MasterPage | все |
| `#/favorites` | FavoritesPage | гость видит призыв войти |
| `#/profile` | ProfilePage | гость → экран входа |
| `#/create` | CreatePage | гость → призыв войти |
| `#/create?id=<uuid>` | CreatePage, правка | только автор микса; фото меняется на странице микса |
| `#/author?id=<users.id>` или `#/author?h=<ник>` | AuthorPage | все (публичная ссылка `/u/<ник>` → share.js → `?h=`) |
| `#/venue?s=<slug>` | VenuePage | все (публичная ссылка `/v/<slug>` → share.js → `?s=`; управление в профиле, `src/lib/venueManage.js`) |
| `#/compare?a=<mix>&b=<mix>` | ComparePage | все |
| `#/mix?id=<uuid>` | DetailPage('mix') | все; оценка требует входа |
| `#/tobacco?id=<uuid>` | DetailPage('tobacco') | все |

Контракт страницы: `PageFn(containerEl, URLSearchParams) → cleanup?`.
**На каждый переход роутер создаёт новый `<main id="view">`** (`replaceWith`), поэтому обработчики
прошлой страницы не накапливаются. Страница может вернуть функцию очистки, обычно отписку `subscribe(...)`.
До 999px навигация — нижний таббар (скрыт на `cook`, `ask`, `create`, `master`), от 1000px — боковое меню.
У внутренних страниц своя верхняя строка `pageBar()`; «назад» — `goBack(fallback)`.

---

## 5. Данные (Supabase, схема `public`)

### Таблицы

| Таблица | Ключевые колонки | Примечание |
|---|---|---|
| `users` | `id uuid PK`, `tg_id bigint unique null`, `name text not null`, `avatar_url`, `handle text` (уникальный по lower), `bio text`, `auth_id uuid unique → auth.users`, `email`, `provider`, `name_changed`, `created_at`, `last_seen_at` | профиль; RLS вкл., политик нет |
| `brands` | `id uuid`, `name unique` | RLS + публичный SELECT. 17 брендов: `DarkSide`, `MustHave`, `Black Burn`, `BURN`, `Element`, `Tangiers`, `Fumari`, `Al Fakher`, `Serbetli`, `Adalya`, `Daily Hookah`, `Spectrum`, `Bonche`, `Satyr`, `Chabacco`, `Afzal`, `Nakhla`. Фронт берёт список брендов отсюда (`listBrands`) |
| `lines` | `id`, `brand_id`, `name`, unique (brand_id,name) | 27 линеек: DarkSide Core/Base/Shake/Xperience/Sabotage/Shot, Element Water/Earth/Air, Tangiers Noir, Black Burn HiT, Serbetli Hard Line, Spectrum Classic/Hard Line/Mix/Kitchen, Daily Hookah Formula/Starline, Satyr Aroma/Brilliant/Old School, Chabacco Medium/Emotions/Mix, Nakhla Classic/Mizo. У DarkSide линейка проставлена всем 187 позициям (Core 78, Shot 33, Xperience 30, Sabotage 22, Shake 16, Base 8). Фронт показывает линейку на странице табака (в eyebrow «Табак · Бренд · Линейка»); фильтра по линейкам нет |
| `tobaccos` | `id uuid`, `brand_id`, `line_id`, `name`, `taste_tags text[]`, `image_url`, `description text`, `created_at` | RLS + публичный SELECT. **unique (brand_id, name)**. 1291 позиция. Названия английские, как на банках (у Daily Hookah и DarkSide Shot — русские). У Element один вкус выходит в нескольких линейках, поэтому линейка входит в название: `Raspberry (Water)`, `Raspberry (Earth)`. `description` заполнен у всех: «Вкус: <ноты>. <характер линейки/бренда>»; у ~204 вкусов с неизвестным составом — «Авторский вкус бренда. …» |
| `mixes` | `id uuid`, `author_id → users.id`, `title`, `description`, `taste_tags text[]`, `image_url`, `is_published`, `created_at`, `updated_at` | RLS + публичный SELECT; unique (author_id,title) |
| `mix_ingredients` | `mix_id → mixes`, `tobacco_id → tobaccos null`, `custom_title`, `percent numeric`, `pos int` | PK (mix_id,pos), unique (mix_id,tobacco_id). Без tobacco_id используется custom_title («свой табак») |
| `mix_ratings` | `mix_id`, `user_id`, `score score_enum`, `updated_at` | PK (mix_id,user_id); RLS, политик нет |
| `tobacco_ratings` | `tobacco_id`, `user_id`, `score score_enum`, `updated_at` | unique (tobacco_id,user_id); RLS |
| `favorites` | `user_id`, `item_type text ('mix'/'tobacco')`, `item_id uuid`, `created_at` | RLS |
| `login_states` | `state text PK`, `status ('new','ok','consumed','expired')`, `user_id`, `tg_id`, `created_at` | вход через Telegram; TTL 10 мин |
| `push_subscriptions` | `user_id`, `endpoint` unique, `p256dh`, `auth`, `notify_ratings/daily/news`, `last_rating_check`, `user_agent` | RLS без политик; доступ через `hh_push_*` и service role в функциях |
| `venues` | `id`, `slug` (уникальный по lower), `name`, `logo_url`, `description`, `city`, `owner_id → users`, `verified`, `verified_at`, `archived_at`, `created_at`, `updated_at` | заведения (миграция `20261111_venues.sql`); RLS без политик; удаление мягкое (`archived_at`). `verified` ставит админ в SQL Editor: `update public.venues set verified = true, verified_at = now() where lower(slug) = '…'` |
| `venue_members` | PK (`venue_id`, `user_id`), `role owner/staff`, `added_by`, `removed_at` | команда; сейчас пишется только `staff` (управление — шторка «Команда» в профиле, только owner) |
| `venue_mixes` | PK (`venue_id`, `mix_id`), `pos`, `note`, `added_by`, `removed_at` | меню; `mix_id` с `on delete cascade` (иначе `hh_delete_mix` падает) |
| `user_state` | PK (`user_id`, `key` shelf/shop/journal/ideas/battle), `data jsonb` — массив `[id, значение]`, `rev` | RLS без политик; запись с проверкой версии |
| `polls`, `poll_options`, `poll_votes` | `slug`, `owner_id`, `closes_at` (3 дня); до 4 миксов; `voter` — ключ устройства гостя, `picks int[]` | `voter` наружу не отдаётся; до 40 голосов |
| `crew` | `id` (akulka, zumer, kozlina, vydra, dev) → `user_id` | персонажи — авторы в `users` с `provider = 'crew'` |
| `crew_ideas`, `crew_idea_ratings` | `sig` (состав), `ingredients jsonb`, `mix_id` после публикации, `hidden` | три пробы разных людей со средней ≥ 4 публикуют микс от имени персонажа |
| `sessions` | устаревшая (старые токены x-session) | не используется, закрыта RLS |

`score_enum` = `excellent | good | ok | bad | notgood` ↔ на фронте **5..1**
(`hh_score_int` / `hh_score_label`). Подписи в UI: 💯 Отлично, 🔥 Хорошо, 😎 Пойдёт, 🙂 Так себе, 😐 Не зашло.

**Вкусовые теги** (`taste_tags` у табаков и миксов; список и цвета — `src/lib/tastes.js`): ягодный, фруктовый, персиковый,
дынный, цитрус, тропический, ананасовый, яблочный; десертный, сливочный, ореховый; напиток, чай и кофе, алкогольный;
пряный, табачный; свежий, мятный, травяной, цветочный; ощущения без своего цвета: сладкий, кислый, кислосладкий, терпкий, холодок.
«терпкий» включает горький. Новые теги проставляет `20261217_taste_tags.sql`; без миграции всё работает, но фильтры по ним пустые.
Новый вкус: добавить в `TASTE_GROUPS` и, если он даёт цвет, в `TASTE_COLOR` (не ближе ~10 ΔE к соседям). Длина тега 2–20.

### Представления (читает браузер, `security_invoker = false`, grant anon)
- `mixes_with_stats`: mixes + `votes, excellent..notgood, avg_score` (из `mix_rating_stats`).
- `tobaccos_api`: `id, name, cover_url, tags, brand_name, created_at, votes, excellent..notgood, avg_score, description, line_name`.
  `description` и `line_name` добавлены 2026-11-07; фронт читает их через `select('*')` и выводит с коммита `0c3ce5d`
  (нормализация в `api.js`, eyebrow и блок «Описание» в `detail.js`).
- `mix_ingredients_api`: `mix_id, pos, percent, brand, tobacco, custom_title`.
- Внешние оценки (миграция `20261220_external_ratings`): таблица `tobacco_external_ratings` (RLS, без доступа клиентам); `tobaccos_api.votes/avg_score` = свои + внешние (без своих оценок балл равен внешнему; источник клиентам не отдаётся и в UI не называется), добавлены `own_votes, ext_votes, sort_score`; заливка — `supabase/seed/20261220_import.py`.
- `mix_rating_stats`, `tobacco_rating_stats`, `mixes_api`: служебные и старые.
- `venues_api`: `id, slug, name, logo_url, city, verified, mixes_count` — незаархивированные заведения.

**Лимит PostgREST:** один запрос отдаёт максимум 1000 строк. Всё, что может превысить этот объём
(например, полный список табаков), грузится постранично через `.range()` (см. `listAllTobaccos`).

### RPC-функции (`SECURITY DEFINER`, `search_path = public`)

| Функция | Кому | Что делает |
|---|---|---|
| `hh_uid()` | внутр. | `auth.uid()` → `users.id` (создаёт или привязывает профиль), обновляет `last_seen_at`; без входа: ошибка `unauthorized` |
| `hh_link_profile(auth_id)` | внутр. | привязка auth-пользователя к `users`: по `tg_id` из метаданных или создаёт новую строку |
| `hh_me()` | authenticated | профиль + счётчики `favorites, ratings, mixes`, `short` (последние 6 символов id) |
| `hh_update_name(text)` | authenticated | 2–40 символов |
| `hh_my_favorites()` | authenticated | `(item_type, item_id, created_at)` |
| `hh_toggle_favorite(type, id)` | authenticated | возвращает `true`, если добавлено |
| `hh_rate(type, id, 1..5)` | authenticated | upsert оценки микса или табака |
| `hh_my_ratings()` | authenticated | `(item_type, item_id, score 1..5)` |
| `hh_mix_distribution(mix_id)` | anon | `{excellent..notgood}` |
| `hh_author(id)` | anon | `{id, name, handle, bio, avatar_url, created_at, mixes}` — только безопасные поля |
| `hh_author_by_handle(handle)` | anon | то же по нику (для `/u/<ник>`) |
| `hh_set_profile(handle, bio)` | auth | ник 3–20 `[a-z0-9_]`, зарезервированные слова запрещены, занят → ошибка; bio ≤160 |
| `hh_authors(uuid[])` | anon | имена и аватары пачкой |
| `hh_create_mix(title, description, tags[], ingredients jsonb)` | authenticated | проверки: название 2–60, 1–6 строк, сумма = 100, % > 0, табак существует, до 10 миксов в сутки. `ingredients: [{tobacco_id, percent} \| {custom_title, percent}]`. Публикует сразу |
| `hh_update_mix(id, title, description, tags[], ingredients jsonb)` | authenticated | только свой микс; проверки как в create (без суточного лимита); состав заменяется целиком, оценки и избранное остаются |
| `hh_delete_mix(id)` | authenticated | только свой микс; удаляет состав, оценки и избранное |
| `hh_create_brand(name)` | authenticated | 2–40 символов; дубль (без регистра/знаков) возвращает существующий; до 5 новых в сутки |
| `hh_create_tobacco(brand_id, name, line, tags[], description)` | authenticated | 2–60 символов; дубль в бренде возвращает существующий; линейка создаётся при необходимости; до 20 в сутки; `created_by` = автор |
| `hh_delete_tobacco(id)` | authenticated | только свой и пока нет ингредиентов/оценок |
| `hh_set_image(type, id, url)` | authenticated | `url` обязан быть из `user-images/<auth.uid()>/…`; микс — автор, табак — `created_by` |
| `hh_push_subscribe/status/prefs/unsubscribe` | authenticated | подписки Web Push текущего устройства и их настройки |
| `hh_venue_create(slug, name, city, description)` | authenticated | адрес 3–30 `[a-z0-9_-]` (без `-`/`_` по краям), зарезервированные запрещены; до 3 активных заведений и 1 создание в сутки |
| `hh_venue_update(id, slug, name, city, description)` | owner | смена адреса/названия снимает `verified` |
| `hh_venue_set_logo(id, url)` | owner/staff | `url` только из `user-images/<auth.uid()>/…` |
| `hh_venue_archive(id, archived)` | owner | мягкое удаление |
| `hh_venue_add_mix / remove_mix / reorder / set_note` | owner/staff | меню до 100 миксов, заметка ≤140; remove = `removed_at` |
| `hh_venue_add_staff(venue, handle)` / `hh_venue_remove_staff(venue, user)` | owner | до 10 сотрудников |
| `hh_venue_staff(venue)` | owner | список активных staff: user_id, name, handle, avatar_url, added_at (volatile — hh_uid пишет last_seen_at) |
| `hh_my_venues()` | authenticated | заведения, где я owner или staff, с `role` и числом миксов |
| `hh_venue_by_slug(slug)` | anon | публичная страница: поля заведения + `mixes[]` со статистикой оценок (без `owner_id`) |
| `hh_venue_role`, `hh_venue_check` | внутр. | execute отозван у всех ролей |
| `hh_state_get()` / `hh_state_put(key, data, rev)` | authenticated | личные данные; при устаревшем `rev` вернёт `ok:false` и свежие данные |
| `hh_poll_create(title, mixes[])` / `hh_poll_close(slug)` / `hh_my_polls()` | authenticated | до 20 голосований в сутки |
| `hh_poll_get(slug, voter)` / `hh_poll_vote(slug, voter, name, picks[])` | anon | экран голосования; пустой `picks` забирает голос |
| `hh_idea_rate(crew, name, ingredients, score)` | authenticated | проба идеи. Имя сверяется со словарём (`ADJ` в mixer.js × `nouns` в crew.js): **добавили слово — обновите функцию миграцией** |
| `hh_ideas_pool(limit)` | anon | идеи, которым не хватает проб |
| `mix_rating_aggregate(uuid)` | старая | не используется фронтом |

Триггер `hh_on_auth_user_created` на `auth.users` при регистрации вызывает `hh_link_profile`.
Ошибки в нём глушатся, профиль создаётся лениво при первом вызове RPC.

### Админка
Схема `hh_admin` недоступна из API, смотреть через SQL Editor:
- `select * from hh_admin.users order by last_seen_at desc nulls last;`: кто пользуется, способ входа, активность.
- `select * from hh_admin.daily_signups;`
- Supabase → Authentication → Users: все аккаунты и последний вход.

Служебный автор каталога: пользователь с именем **`Hookah Hub`** (бывшие `Seeder`/`Demo`).
В `users` таких строк две (`ea8c18a6-…` и `63fb2801-…`); миксы каталога принадлежат той, у которой их больше
(seed выбирает автора запросом, а не по id). На фронте у него аватар-логотип.

---

## 6. Авторизация

Все способы входа ведут к **обычной сессии Supabase Auth**. Её хранит supabase-js
(`localStorage['hh-auth']`) и обновляет сам. Профиль приложения — строка в `public.users`,
связанная через `users.auth_id`.

| Способ | Поток |
|---|---|
| **Google** | `signInWithOAuth({provider:'google', redirectTo: origin/#/profile})` → PKCE `?code=` → `detectSessionInUrl` → `main.js` чистит URL. Нужен провайдер Google в Supabase (Client ID/Secret из Google Cloud). Callback: `https://oounhljncukihkoseufq.supabase.co/auth/v1/callback` |
| **Почта (код)** | `signInWithOtp({email, shouldCreateUser:true})` → письмо с 6-значным кодом и кнопкой → `verifyOtp({email, token, type:'email'})`. Шаблоны «Magic link» и «Confirm sign up» на русском, с `{{ .Token }}`. Встроенный SMTP Supabase — несколько писем в час; для продакшна нужен свой SMTP (например, Resend) |
| **Telegram** | фронт `POST /api/auth-start` → `{state, httpsLink, tgLink}`; на мобильном открывается бот, на десктопе показывается QR. Пользователь жмёт Start, `tg-webhook` ставит `login_states.status='ok'` и upsert `users` по `tg_id` (имя из приложения не перетирается). Фронт каждые 1,5 с опрашивает `GET /api/auth-wait?state=`. Функция создаёт auth-пользователя `tg<ID>@telegram.hookahhub.app` (`email_confirm`, metadata `tg_id`), вызывает `generateLink('magiclink')` и возвращает `token_hash`. Фронт делает `verifyOtp({token_hash, type:'magiclink'})` |

Supabase → URL Configuration: Site URL `https://hookahhub.netlify.app`;
Redirect URLs: `https://hookahhub.netlify.app/**`, `http://localhost:8888/**`, `http://localhost:5173/**`.

Старые пользователи из Telegram (до миграции) привязываются автоматически по `tg_id` при первом входе.
Их оценки и избранное сохраняются.

---

## 7. Фронтенд: ключевые механики

- **Шаблоны:** только `html\`...\`` из `ui.js`. Подстановки экранируются автоматически.
  Сырой HTML вставляется только через `raw()`. Не используйте `innerHTML` с пользовательскими данными.
- **Состояние:** `store.state` и `subscribe(fn)`. Сердечки синхронизируются глобально (`installFavHandler` + `syncFavButtons`).
  Оценки и избранное меняются оптимистично, при ошибке откатываются.
- **Нормализация** (`api.js`): микс → `{type:'mix', id, name, cover_url, tags, description, votes, avg_score, created_at, author_id, dist}`;
  табак → `{type:'tobacco', id, name, cover_url, brand_name, line_name, description, tags, votes, avg_score, dist}`;
  `dist = {5..1: count}`.
- **Обложки (`cover()`):** фото пользователя всегда важнее. Нет фото или оно не загрузилось (`installCoverFallback`) —
  микс рисуется чашей (сегменты = доли табаков), табак — банкой. Цвет табака (`tobaccoColor`): первый тег из `TASTE_COLOR`,
  уточнённый по описанию; нет тегов — нейтральный. Составы для списков догружает `ingredientsFor(ids)` через `setLooksLoader`,
  `look()` ставит `data-look` и дорисовывает чашу, когда состав пришёл. На странице микса с фото чаша стоит в блоке «Состав».
- **Чаша в CSS:** нейтральный рендер `public/looks/bowl*.webp` × `conic-gradient(var(--s))` (multiply); второй градиент под маской
  `strands*.webp` переплетает пряди на стыке. `.bowl--sm` без переплетения. Банка: `--jar` цвет, `--lvl` остаток 0…1, `jarLabel()` — этикетка с брендом и названием (страница табака без фото, шторка банки).
- **Персонажи (`crew.js`):** Акулка, Зумер-кулка, Козлина, Выдра, Акулка за компом. `public/crew/<id>.webp` — вырезанная фигура 600px,
  `<id>-face.webp` — аватарка. Где живут: лоадер (случайный, выбирает inline-скрипт в `index.html`), карточка на главной, подбор, идеи,
  пустые экраны, реплика на странице микса, реакция на оценку. Список id продублирован в `index.html`.
- **Формула миксов (`mixer.js`):** основа + поддержка + акцент = 100%, схемы 70/30, 60/40, 80/20, 60/30/10, 70/20/10, 50/30/20, 40/40/20.
  Роль табака — по вкусам; потолки: холодок 10%, мята 15%, другие чистые акценты 20%. Оценка сочетания: попадание в ответы, расстояние до целевых осей
  «Характера», пары вкусов, уже встречающиеся в каталоге (`learnPairs`), конфликтующие пары (`CLASH`), повтор вкуса, один бренд. Всё, что бракует `diagnose()`,
  не предлагается; та же `diagnose()` даёт подсказки в конструкторе. Почерк персонажа — `schemes`, `bias`, `clash`, `data`. Это модель, не гарантия вкуса, и интерфейс об этом говорит.
- **Идеи (`hh-ideas`):** id начинается с `i-`, поэтому `cook`, `master` и дневник берут микс через `loadMix(id)`. В рейтинг и каталог идея не попадает;
  после пробы человек создаёт по ней свой микс, `mix` в записи хранит id созданного.
- **Синхронизация (`sync.js`):** хранилища по-прежнему пишут в localStorage и зовут `changed()`. Через 1,5 с, при возврате на экран и после входа `syncNow()`
  сливает три версии по элементам: база прошлой синхронизации (отпечатки в `hh-sync`), устройство, сервер. Правка важнее удаления; из двух правок — своя; при первом входе — серверная.
  Вошёл другой человек — чужую полку ему не подмешиваем. Новое хранилище: добавить в `STORES` и в `check` таблицы `user_state`.
- **Формула учится:** `mixerData()` отдаёт средние оценки миксов, пробы идей и свой дневник; удачные пары вкусов получают больше веса, неудачные меньше.
- **Шапка `.bar`:** одна на всех экранах (`pageBar`, `.chead`, `.hhead`, `.detail__bar`), sticky; `initBar()` в `main.js` ставит на body `bar-solid` и `bar-off`
  (спрятана при движении вниз, возвращается после ~10px вверх).
- **Дневник и «Забить»:** текущая сессия в `hh-cook` (переживает перезагрузку), записи в `hh-journal`. После оценки
  граммы списываются с банок, у которых остаток указан.
- **Паспорт вкуса:** вкусы миксов и табаков с оценкой 4–5, взвешенные по долям. **Характер микса** (сладость, кислота, свежесть, пряность) —
  `character()` по тегам и долям; крепости в данных нет, поэтому её не показываем.
- **Аватары (как в Telegram):** если есть `avatar_url`, показывается фото, иначе градиент из 7 цветов
  по хешу **имени** и инициалы (до 2 букв). Цвет меняется вместе с именем. У `Hookah Hub` — логотип.
- **Оценка:** кнопки идут **слева направо от худшей к лучшей** (угли: от погасшего к раскалённому).
  Распределение оценок выводится сверху вниз от лучшей к худшей.
- **Оценки (`lib/rating.js`, как у IMDb):** средняя показывается только при `votes ≥ 3` (`MIN_VOTES`), иначе бейдж «new» и подсказка «нужно ещё N». Топ и сортировка «Лучшие» используют `WR = v/(v+m)·R + m/(v+m)·C`, `m = 5`, C — средняя по загруженной выборке; для «Лучших» берётся 300 строк по сырой средней и переупорядочивается на клиенте. Позиции с <3 голосами в Топ не попадают.
- **«Микс дня»:** детерминированно по номеру дня из топ-10 миксов с голосами.
- **Каталог:** фильтры хранятся в памяти модуля и переживают переходы; до 60 карточек на запрос, сортировка и фильтры на сервере.
- **«Моя полка» (`lib/shelf.js`):** id табаков в `localStorage` (`hh-shelf`), граммы и названия — `hh-shelf-info`, список покупок — `hh-shop`; на сервер не уходят. Меньше 20 г — «кончается». `bestBuys()` — какой один табак откроет больше всего миксов; кнопка «На полку» на странице табака и поиск на `#/shelf`. `matchShelf()` сверяет ингредиенты с полкой по паре «бренд + название» (пара уникальна, tobacco id не нужен); «свой табак» (без бренда) сверяется по названию без учёта регистра и лишних пробелов; микс без единого табака с полки не показывается. Ингредиенты грузятся постранично, миксы — порциями по 100 id; в каждом списке до 60 карточек.
- **Поделиться:** `shareLink()`: превью, Telegram, WhatsApp, «Картинкой», ссылка, текст, системное меню. Ссылки делятся
  как `shareUrl(type,id)` = `/m/<id>` или `/t/<id>` (функция `share.js` отдаёт OG-превью и редиректит в хэш-маршрут): так превью
  работает в мессенджерах, а ссылка не зависит от `#`. Картинка (`sharecard.js`) содержит QR на эту же ссылку: в самой картинке ссылки
  кликабельными быть не могут, поэтому к ней же передаётся текст со ссылкой. Копирование через `copyText` с фоллбеком на `execCommand`.
- **Ссылки в PWA:** в манифесте `handle_links: preferred` и `launch_handler: navigate-existing`; на Android установленный PWA
  перехватывает ссылки своего домена, на iOS Apple этого не позволяет (ссылки открываются в Safari).
- **Фото:** `compressImage` ужимает на устройстве (макс. сторона 1024 px, ≤200 КБ, WebP, на Safari без WebP — JPEG), грузит в
  `user-images/<auth.uid()>/<uuid>.webp`, затем `hh_set_image`. Лимиты дублируются на уровне корзины (300 КБ, mime) и политик.
- **Пуши:** `push.js` подписывает по нажатию кнопки в профиле или в окне «Включить уведомления?» (`initPushAsk`: один раз, в установленном приложении, после входа, на главной); на iOS только из установленного PWA. Рассылают три расписанные
  Netlify-функции; нужны env `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- **Защита контента:** `user-select: none` на body (кроме input/textarea), картинки с `pointer-events:none`,
  `draggable=false`, без контекстного меню.
- **Конструктор микса:** 1–6 строк, проценты кнопками ±5 или вручную, «Поровну», полоска состава,
  до 4 вкусов из `TASTES`. Выбор табака — шторка с поиском по `listAllTobaccos()` или «свой табак» (custom_title).
  `listAllTobaccos()` грузит все 1291 табак **постранично по 1000** и кэширует в модуле;
  в шторке без запроса показываются первые 80, поиск идёт по всему списку.
- **Демо-режим:** `npm run dev:demo` или отсутствие `VITE_SUPABASE_*`. Данные из `demo.js`,
  вход мгновенный, своё хранится в `localStorage` (`hh-demo-*`). Сверху показывается баннер.
  У демо-табаков нет `description` и `line_name`: блок описания и линейка просто не показываются.

---

### Лоадер, PWA и шаринг
- **Лоадер (`#splash` в `index.html`)**: статичная разметка и inline-CSS, видна до загрузки бандла: случайный персонаж, дым, «Hookah Hub», фраза из `LOADING` и пять углей, которые разгораются по очереди. `splash.js` крутит фразы и убирает лоадер после `initAuth()` (но не раньше 1,6 с).
- **Приветствие** на главной: `makeGreeting()` выбирает одну фразу из пула по времени суток (ночь/утро/день/вечер) на загрузку страницы; имя подставляется вместо `{n}`, без имени хвост убирается.
- **Шит установки (1.1)**: `installSheet()` в `pwa.js` — prompt (Android/desktop), iOS-шаги или ручные шаги через меню браузера. Сам всплывает один раз на телефоне на главной (`maybeAutoInstallSheet`, ключ `hh-install-sheet-seen`), дальше — кнопка 📲 в шапке (`bindInstallButton`) и карточка установки.
- **Akulka Projects и «О приложении»** (`lib/akulka.js`) — внизу профиля (и гостя, и пользователя); иконки `public/icons/akulka/<id>-192.webp` (зеркало `data/products.js` сайта Akulka Projects: все продукты, кроме самого хаба; значок пуша в статус-баре — `public/icons/notify-badge.png`, белый плавник), версий продуктов нет, версия приложения — из `package.json`.
- **Установка PWA**: `initPwa()` ловит `beforeinstallprompt`/`appinstalled`; `installMode()` → `'prompt'` (Android/desktop), `'ios'` или `null` (уже установлено/не поддерживается). Установленное определяется по `display-mode: standalone` и `navigator.standalone`.
- **Шаринг**: `shareLink({title,text,url,item,type})` — превью, Telegram, WhatsApp, «Картинкой» (Web Share с файлом, иначе скачивание), ссылка, текст, «Ещё…».
- Исправлено: при открытии сайта без hash (`/`) главная не рендерилась (`current` теперь `null` на старте).

---

## 8. Дизайн-система (`src/styles/app.css` + `looks.css`)

- **2.0 «Вкус = цвет»** (темы dark/light): фон — почти чёрная слива, цвет дают чаши и банки. Лайм `--lime` (+ `--lime-ink`, текст `--lime-text`) —
  главное действие и «есть дома»; малина `--accent` — бренд и активная вкладка; янтарь `--hi`/`--amber` — рейтинг и угли; белая кнопка `.btn--light` — второе действие.
- Карточка: непрозрачный градиент `--card1 → --card2` и два свечения `--g1`, `--g2` из цветов содержимого, сила `--ga`, `--gb`. Это не стекло: `backdrop-filter` и `blur()` не используем.
- Рендеры в `public/looks` (чаши, банка, угли, дым, акула) — цветонейтральные, красятся CSS. Меняя картинку, давайте новое имя (кэш SW).
- Ниже — то, что осталось с «Ember Lounge» (Old dark / Old light) и общие правила.

- Тёплый угольный фон и акцент цвета тлеющего угля; поверхности матовые, **без стекла и blur** — это требование заказчика.
- Токены: `--bg, --bg-2, --surface, --surface-2, --surface-3, --line, --line-2, --text, --text-2, --muted, --accent (#ff7a3d), --accent-2 (#ffb547), --accent-soft`;
  цвета состава `--c1..--c6`; радиусы `--r-sm/--r/--r-lg/--r-xl`; `--ease`.
- Темы: `html[data-theme=dark|light|old-dark|old-light]`, выбор в `hh-theme` (`auto` → dark/light). С 1.1 dark/light — «Neon Lounge» из цветов иконки (бордово-малиновый акцент `#d6336a` по худи акулы, фиолет `#b45cff`, лайм `--lime`; карточки шаринга красятся `--card-*` и `--c1…c6`, у Old — значения по умолчанию в `sharecard.js`), прежний «Ember Lounge» доступен как Old dark / Old light. По умолчанию тёмная. Лоадер в `index.html` красится литералами по `data-theme`; `theme-color` ставит `applyTheme()`.
- Иконки навигации — `n-*` в `ui.js`: `.f` силуэт (у активного заливается), `.d` деталь поверх, `.s` штрих.
- Иконка приложения (2.0): `public/icons/hub-192/512.png`, `hub-maskable-*`, `hub-apple.png`, `hub-32.png` и `favicon.ico` (только морда, чтобы читалось мелко), `hub.webp` — для интерфейса. Файлы `icon-*`, `maskable-*`, `apple-touch-icon`, `favicon-32` — прежняя иконка, не используются. Картинки SW отдаёт SWR, поэтому замена — всегда под новым именем.
- `looks/party.webp` — большая картинка с акулой на тёмном: «О приложении» и один из вариантов лоадера в тёмных темах.
- Шрифты: заголовки `Unbounded` (`.display`, `.h2`, названия карточек, цифры рейтинга), текст `Manrope`.
- Адаптив: сетка карточек от 2 колонок; от 1000px боковое меню вместо таббара и две колонки на странице микса, полки и конструктора.
- Компоненты: `.card`, `.row`, `.seg`, `.pills`, `.chip`, `.tool-btn`, `.btn(--accent|--tg|--light|--ghost|--danger)`,
  `.panel`, `.sheet`, `.toast`, `.avatar(--xs|--sm|--xl)`, `.empty`, `.skel`.

---

## 9. Окружение, запуск и деплой

| Переменная | Где | Зачем |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | фронт (бандл) | клиент Supabase |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE` | Netlify Functions | admin-доступ (вход через Telegram). **Секрет** |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` (`hookah_akulka_bot`) | Netlify Functions | бот |
| `VITE_VAPID_PUBLIC_KEY` | фронт + функции | публичный ключ Web Push (`npx web-push generate-vapid-keys`) |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Netlify Functions | приватный ключ (**секрет**) и `mailto:` для VAPID |
| `SITE_URL` | Netlify Functions | необязательно; по умолчанию `https://hookahhub.netlify.app` |
| `TG_WEBHOOK_SECRET` | Netlify Functions | необязательно; проверка `x-telegram-bot-api-secret-token` |

```bash
npm install
npm run dev:demo      # без базы
npm run dev           # Vite :5173, Supabase из .env (Telegram-вход не работает: нет функций)
npm run netlify:dev   # :8888 — фронт + функции (полный локальный стенд)
npm run build         # dist/ + sw.js
```

**Деплой:** push в `main` на GitHub → Netlify собирает `npm run build` и публикует `dist/` и функции.
Статус и логи — Netlify → hookahhub → Deploys.

**Сканер секретов Netlify.** Netlify ищет значения env-переменных в готовой сборке. URL и anon-ключ Supabase
публичны и обязаны быть в бандле, поэтому они исключены через `SECRETS_SCAN_OMIT_KEYS` в `netlify.toml`.
Без этого деплой падает с «Secrets scanning found secrets in build» (так упал первый деплой коммита `fc97899`).
**Никогда не добавляйте в это исключение `SUPABASE_SERVICE_ROLE` или `TELEGRAM_BOT_TOKEN`**: если сканер
нашёл их в `dist`, это настоящая утечка.

---

## 10. Работа с базой (важно для агентов)

- Схему меняем **только SQL-файлами** в `supabase/migrations/` (идемпотентно: `if not exists`,
  `create or replace`, DO-блоки с проверками). Файл добавляется в репозиторий и применяется в Supabase SQL Editor.
- Перед изменениями **сначала прочитайте реальную схему** read-only запросом (`pg_class`/`pg_attribute`/`pg_proc`).
- Если среда агента не достаёт до Supabase (allowlist), проверяйте SQL на локальном Postgres с мок-схемой
  по разделу 5 (роли `anon`/`authenticated`, схема `auth` с `auth.users` и `auth.uid()`). Прогоняйте миграцию
  дважды, чтобы проверить идемпотентность.
- В SQL Editor Supabase:
  - на `drop`/`delete` (даже внутри тела функции) и на создание таблиц без RLS (включая temp)
    появляется окно «Potential issue detected». **Его подтверждает пользователь сам**,
    агентам подтверждать изменения в рабочей базе нельзя.
  - Temp-таблицы с `on commit drop` работают, но после них редактор пишет ошибку `relation "_t" does not exist`
    на служебном шаге, при этом данные записываются. Всегда проверяйте результат отдельным SELECT.
    Лучше избегать temp-таблиц и использовать `VALUES`/CTE.
  - Результаты в гриде виртуализированы (видно ~13 строк): агрегируйте вывод в одну строку (`string_agg`/`json_agg`).
  - Агент в браузере: вставлять SQL через `monaco.editor.getEditors()[0].setValue(sql)` (не через `getModels()[0]` —
    редактор может откатить текст к сохранённому сниппету), затем кнопка Run; результат читать из
    `[role="gridcell"]`. Большой SQL передавать gzip+base64 и распаковывать `DecompressionStream`, сверяя контрольную сумму.
- Новые таблицы с данными пользователей: включайте RLS и давайте доступ только через `hh_*` RPC с `hh_uid()`.
- Новые представления для каталога: `security_invoker = false` + `grant select … to anon, authenticated`.
  При пересоздании `tobaccos_api` новые колонки добавляйте **в конец** (`create or replace view` не даёт менять порядок).

---

## 11. Безопасность и известные проблемы

- `SUPABASE_SERVICE_ROLE` утёк в публичную историю git (коммит `8fd4e9d`); **перевыпущен 2026-11-07**, новый ключ в Netlify и `.env`. Старый недействителен.
- Закрыто: старые функции принимали `x-tg-id` (можно было действовать от имени любого пользователя);
  `users`/`sessions` раньше читались anon-ключом. Теперь RLS.
- **Состояние git и деплоя (2026-11-07):** исправление сканера секретов и пагинация каталога (`cc10365`)
  и вывод описания/линейки табака (`0c3ce5d`) запушены в `main`; Netlify пересобирает сайт.
  Статус деплоя после этого пуша стоит проверить в Netlify → Deploys.
- Микс «Citrus Punch» в базе встречается дважды (дубль был до миграций). Удалять по решению владельца.
- Есть пользовательский микс с оскорбительным названием (автор с именем «.»). Модерации нет; удалять по решению владельца.
- Бренд «Everest» запрошен заказчиком, но такой кальянный табак не нашёлся. Ждём уточнения.
- Google-вход **работает** (включён 2026-11-07). Google Cloud: проект «Hookah Hub», приложение In production, Web-клиент с origin `https://hookahhub.netlify.app` и redirect `https://oounhljncukihkoseufq.supabase.co/auth/v1/callback`; Client ID/Secret вставлены в Supabase → Authentication → Sign In / Providers → Google. Страницы `/privacy.html` и `/terms.html` указаны в Branding. Логотип в Branding не загружать: он запускает проверку бренда, которая требует подтверждения сайта в Search Console (netlify.app-поддомен без своего домена это усложняет).
- Пуши реализованы (2026-11-08). Миграция `20261108_…` применена и проверена (таблица `push_subscriptions` с RLS, корзина `user-images` 300 КБ с политиками insert/delete, функции `hh_*`); VAPID-ключи добавлены в Netlify 2026-11-07. Ручная проверка подписки на проде ещё не выполнена. `main.js` показывает сообщение об ошибке с кнопкой «Обновить», если страница упала при отрисовке (защита от пустого экрана). На iOS работают только в установленном PWA (16.4+). Расписание Netlify-функций включается после деплоя.
- Свои табаки/бренды публикуются сразу, без модерации (лимиты: 5 брендов и 20 табаков в сутки на человека). Удалять спам — SQL в Supabase.
- Supabase Free засыпает после 7 дней без запросов.
- У большинства табаков и миксов нет фото (`image_url` пуст), рисуются чаши и банки.
- Файлы `.idea/*` и `netlify/functions/auth-start.js` в рабочей копии отличаются от git только переводами строк
  (CRLF/LF); коммитить их не нужно. **Не используйте `git commit -a`**: он затянет этот шум в коммит.
- Запись файлов агентом в папку пользователя (`device_commit_files`) может подставить **старую версию**,
  если тот же `stagedPath` уже использовался раньше. Для каждой записи берите **новый промежуточный путь**
  (например, `/mnt/user-data/outputs/<задача>-vN/…`) и **после записи сверяйте md5** с проверенной версией.
- Из облачной среды агента `git push` невозможен (нет учётных данных GitHub): коммитить можно, пушит пользователь.
  Полная сборка там тоже не идёт: `node_modules` в папке пользователя собраны под Windows.
- Массовый сбор данных с htreviews.org (их API `/postData`) запрещён политикой агента — не пытаться;
  источники для каталога: магазины, обзоры, поиск.

---

## 12. Чеклист типовых задач

- **Новая страница:** `src/pages/<name>.js` (`export function XPage(el, params)`), маршрут в `routes` в `main.js`,
  при необходимости пункт в `NAV`, стили в `app.css`, этот файл (раздел 4).
- **Новое поле в карточке:** колонка или представление в БД (миграция) → нормализация в `api.js` → `components.js`/страница.
- **Новое личное действие:** RPC `hh_*` в новой миграции (`hh_uid()`, revoke anon, grant authenticated) →
  функция в `api.js` (+ демо-ветка) → при необходимости `store.js`.
- **Новый вкусовой тег:** `src/lib/tastes.js`.
- **Пополнение каталога:** seed-SQL в `supabase/seed/` по образцу `20261106_catalog_expansion.sql`:
  `insert … select from (values …)` + `where not exists` по brand + нормализованному имени
  (`regexp_replace(lower(name),'[^a-zа-яё0-9]','','g')`), `on conflict do nothing`, без DELETE/DROP/temp.
  Названия вкусов брать из реальных источников (каталоги магазинов), не выдумывать; бренды писать как в `brands`.
  Новым табакам сразу заполнять `line_id` и `description` (формат — раздел 5).
  **Файл seed обязательно сохраняйте в репозиторий**, а не только применяйте в базе.
- **Большие выборки:** всё, что может превысить 1000 строк, грузите постранично (`.range()`).
- **Проверка UI:** `npx vite build --mode demo && npx vite preview --mode demo` и скриншоты 390×844 и 1440×900.

---

## Как поддерживать этот файл

1. Изменили маршруты, таблицы, RPC, env, потоки входа или правила дизайна → правьте соответствующий раздел здесь.
2. Обновите дату в шапке.
3. Синхронизируйте с claude.ai Project «Hookah hub»: `Projects.project_write(path: "claude/ARCHITECTURE.md", local_path: <файл>)` — именно этот путь, чтобы заменить документ, а не создать новый.
   **Перед записью сделайте `project_read`**: документ могла обновить другая сессия; объединяйте правки, а не затирайте их.
   Пишите только при реальных изменениях: каждая запись сбрасывает кэш промптов проекта.
4. Держите копию в репозитории (`ARCHITECTURE.md`) и в проекте одинаковыми.
5. Мелкие правки (текст, стили одного компонента) этот файл не требуют.
