/* «Итоги месяца»: сколько чаш, любимый табак, лучший микс. Картинка для сторис. */
import { html, icon, setHTML, plural, toast } from '../lib/ui.js';
import { pageBar, goBack } from '../components.js';
import { bowl, jar, coal, segments, tobaccoColor } from '../lib/looks.js';
import { TASTE_COLOR } from '../lib/tastes.js';
import { recap, months, monthName, keyOfMonth, kindred } from '../lib/recap.js';
import { isIdea } from '../lib/ideas.js';
import { emptyCrew, figure, any } from '../lib/crew.js';
import { shareStory } from '../lib/story.js';

const hours = (m) => (m < 90 ? `${m} ${plural(m, 'минута', 'минуты', 'минут')}` : `${Math.round(m / 60)} ${plural(Math.round(m / 60), 'час', 'часа', 'часов')}`);
const num = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export function MonthPage(el, params) {
    const all = months(), key = params.get('m') || all.at(-1) || keyOfMonth(new Date()), r = recap(key);
    if (!r) { setHTML(el, html`${pageBar('Итоги месяца')}${emptyCrew('vydra', 'В этом месяце записей нет', 'Забейте микс и сохраните его в дневник', html`<a class="btn btn--accent" href="#/ask">Подобрать микс</a>`)}`); el.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) goBack('#/journal'); }); return; }
    const at = all.indexOf(key), prev = all[at - 1], next = all[at + 1], was = prev && recap(prev);
    const segs = r.parts.length ? r.parts.map(([t, v]) => [TASTE_COLOR[t], v]) : [['#8A6E96', 100]], who = kindred(r.parts);
    const d = was ? r.n - was.n : 0;
    const link = (x) => `#/${isIdea(x.mix) ? 'idea' : 'mix'}?id=${encodeURIComponent(x.mix)}`;
    const say = any(r.n >= 12 ? ['Мощный месяц. Дай углям отдохнуть денёк.', 'Кто-то был в ударе.'] : r.uniq >= 4 ? ['Любишь разное, уважаю.', 'Ни одного скучного вечера.'] : ['Спокойно, со вкусом.', 'Немного, зато по делу.']);
    setHTML(el, html`<div class="month" style="--g1:${segs[0][0]};--g2:${(segs[1] || segs[0])[0]}">${pageBar('Итоги месяца', { right: html`<button type="button" class="rbtn" data-share aria-label="Картинка для сторис">${icon('share')}</button>` })}
      <div class="month__nav">${prev ? html`<a class="rbtn" href="#/month?m=${prev}" aria-label="${monthName(prev)}">${icon('back')}</a>` : html`<span></span>`}<h1>${cap(monthName(key))}</h1>${next ? html`<a class="rbtn" href="#/month?m=${next}" aria-label="${monthName(next)}">${icon('chevron')}</a>` : html`<span></span>`}</div>
      <div class="month__hero"><img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">${bowl('bowl--lg', segs)}${figure(who)}</div>
      <div class="month__n"><b>${r.n}</b><span>${plural(r.n, 'чаша', 'чаши', 'чаш')}, ${hours(r.min)} в дыму${was ? html`<small>${d > 0 ? `на ${d} больше, чем в прошлый раз` : d < 0 ? `на ${-d} меньше, чем в прошлый раз` : 'столько же, сколько в прошлый раз'}</small>` : ''}</span></div>
      <p class="bubble bubble--q">${say}</p>
      <div class="month__two">
        ${r.tob ? html`<div class="tile">${jar(tobaccoColor({ name: r.tob[0] }), 1, 'jar--s')}<span>Любимый табак<b>${r.tob[0]}</b><small>${num(r.tob[1])} г за месяц</small></span></div>` : ''}
        ${r.best ? html`<a class="tile" href="${link(r.best)}">${bowl('bowl--sm', segments(r.best.ing || []))}<span>Самый удачный микс<b>${r.best.name}</b><small class="mscore">${coal(r.best.score)} ${['', 'не зашло', 'так себе', 'пойдёт', 'хорошо', 'отлично'][r.best.score]}</small></span></a>` : ''}
      </div>
      ${r.parts.length ? html`<section class="panel bars"><h2 class="h2">Чем дымили</h2>${r.parts.map(([t, v]) => html`<div><span>${t}</span><i><b style="width:${v / r.parts[0][1] * 100}%;background:${TASTE_COLOR[t]}"></b></i><strong>${v}%</strong></div>`)}</section>` : ''}
      <p class="note">Чаще всего забивали в ${r.day}. Разных миксов: ${r.uniq}. Табака ушло около ${r.g} г.</p>
      <button type="button" class="btn btn--accent btn--lg" data-share>${icon('share')} Картинка для сторис</button></div>`);
    el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/journal'); return; }
        const b = e.target.closest('[data-share]');
        if (!b || b.disabled) return;
        b.disabled = true;
        try {
            await shareStory({ segs, crew: who.id, kicker: 'Мой кальянный месяц', title: [cap(monthName(key, false)), r.parts[0] ? `${r.parts[0][0]}` : 'в дыму'],
                stats: [[r.n, plural(r.n, 'чаша', 'чаши', 'чаш')], [hours(r.min).split(' ')[0], hours(r.min).split(' ')[1]], [r.uniq, plural(r.uniq, 'микс', 'микса', 'миксов')]], foot: 'hookahhub.netlify.app' }, `hookah-hub-${key}`);
        } catch { toast('Не удалось собрать картинку', 'err'); }
        b.disabled = false;
    });
}
