/* «На компанию»: голосование по ссылке /p/<код>. Гость отмечает всё, что ему подходит; чаша делится по голосам. */
import { html, icon, setHTML, plural, toast } from '../lib/ui.js';
import { getPoll, votePoll, closePoll } from '../lib/api.js';
import { pageBar, goBack, href } from '../components.js';
import { bowl, stops, segments, rememberIngredients } from '../lib/looks.js';
import { sharePoll } from '../lib/pollSheet.js';
import { emptyCrew, figure, crewById, any, CREW } from '../lib/crew.js';
import { state } from '../lib/store.js';

const ls = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } } };
/** Ключ устройства: по нему можно изменить свой голос, другим он не виден */
function voterKey() { let k = ls.get('hh-voter'); if (!k) { k = crypto.randomUUID?.() || Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(''); ls.set('hh-voter', k); } return k; }
const HUES = ['#FF7FA6', '#C8F04B', '#7FDFFF', '#FFB547', '#C48CFF', '#45E0B0'];
const PALETTE = ['#F24183', '#FFC21F', '#45E0B0', '#8A5BEA'];

export function PollPage(el, params) {
    const slug = params.get('s') || '', voter = voterKey(), host = any(CREW);
    let p = null, picks = null, editing = false, timer = null, alive = true, busy = false, snap = '';

    const count = (o) => p.votes.filter((v) => v.picks.includes(o.pos)).length;
    const mine = () => p.votes.find((v) => v.me);
    function colors() {
        // у каждого микса свой цвет; если главные цвета совпали, берём второй табак
        const used = [];
        return p.options.map((o, i) => { const c = segments(o.mix.ingredients).map(([x]) => x).find((x) => !used.includes(x)) || PALETTE[i]; used.push(c); return c; });
    }

    function paint() {
        // автор мог удалить микс из голосования
        if (p.options.length < 2) {
            setHTML(el, html`<div class="empty empty--page"><b>Голосование недоступно</b><span>Один из миксов удалён</span><a class="btn" href="#/">На главную</a></div>`);
            return;
        }
        const me = mine(), n = p.votes.length, cs = colors(), open = !p.closed && (!me || editing);
        picks ??= new Set(me?.picks || []);
        const ranked = [...p.options].sort((a, b) => count(b) - count(a) || a.pos - b.pos), top = ranked[0], best = count(top), tie = n && count(ranked[1]) === best;
        const name = el.querySelector('#vn')?.value ?? (me?.name || ls.get('hh-name') || state.user?.name?.split(' ')[0] || '');
        const share = p.options.map((o, i) => [cs[i], n ? count(o) || .02 : 1]);
        setHTML(el, html`<div class="poll" style="--g1:${n ? cs[p.options.indexOf(top)] : host.color};--g2:${cs[1]}">${pageBar('На компанию', { sub: p.closed ? 'голосование закрыто' : '', right: html`<button type="button" class="rbtn" data-share aria-label="Позвать друзей">${icon('share')}</button>` })}
          <div class="poll__cols"><div>
          <div class="poll__ring"><img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">${bowl('bowl--lg', share)}
            ${p.votes.slice(0, 10).map((v, i, all) => { const a = (i / Math.max(all.length, 5)) * 2 * Math.PI - Math.PI * .75; return html`<span class="guest ${v.me ? 'guest--me' : ''}" style="left:${(50 + 46 * Math.cos(a)).toFixed(1)}%;top:${(50 + 44 * Math.sin(a)).toFixed(1)}%;--c:${HUES[i % 6]}"><i>${[...v.name][0].toUpperCase()}</i><b>${v.me ? 'Вы' : v.name}</b></span>`; })}</div>
          <div class="poll__head"><h1>${p.closed || (n > 1 && !tie) ? top.mix.name : p.title || 'Что забьём?'}</h1>
            <p>${!n ? `${p.host} зовёт выбрать микс. Голосов пока нет, начните вы.` : p.closed || (n > 1 && !tie) ? `${p.closed ? 'Выбрали' : 'Лидирует'}: ${best} из ${n} ${plural(n, 'голоса', 'голосов', 'голосов')}` : tie && n > 1 ? `Пока ничья, ${n} ${plural(n, 'голос', 'голоса', 'голосов')}` : `${n} ${plural(n, 'голос', 'голоса', 'голосов')}, ждём остальных`}</p></div></div>
          <div class="poll__main">
          ${open ? html`<p class="poll__q">Отметьте всё, что вам по вкусу</p>` : ''}
          <div class="poll__list">${(open ? p.options : ranked).map((o) => { const i = p.options.indexOf(o), c = count(o), on = picks.has(o.pos); return html`<button type="button" class="popt ${open && on ? 'on' : ''}" ${open ? html`data-pos="${o.pos}" aria-pressed="${on}"` : html`data-href="${href(o.mix)}"`} style="--g1:${cs[i]};--w:${n ? c / n * 100 : 0}%;--s:${stops(segments(o.mix.ingredients))}">
              ${bowl('bowl--sm')}<span><b>${o.mix.name}</b><small>${o.mix.ingredients.map((x) => x.tobacco).join(', ')}</small></span>
              <em>${open ? icon(on ? 'check' : 'plus') : html`${c}<small>/${n}</small>`}</em></button>`; })}</div>
          ${open ? html`<div class="poll__me"><input class="input" id="vn" maxlength="20" placeholder="Как вас зовут?" value="${name}" autocomplete="given-name"><button type="button" class="btn btn--accent btn--lg" data-vote ${picks.size || me ? '' : 'disabled'}>${me ? 'Изменить голос' : 'Проголосовать'}</button></div>`
            : html`<div class="poll__btns">${p.closed || p.owner || n > 1 ? html`<a class="btn btn--accent btn--lg" href="#/cook?id=${encodeURIComponent(top.mix.id)}">${icon('flame')} Забиваем</a>` : html`<button type="button" class="btn btn--accent btn--lg" data-share>${icon('share')} Позвать ещё</button>`}
                ${p.closed ? '' : html`<button type="button" class="btn btn--lg" data-edit>Переголосовать</button>`}</div>`}
          ${p.owner && !p.closed && n ? html`<button type="button" class="btn btn--link" data-close-poll>Закрыть голосование</button>` : ''}
          ${!state.user && me ? html`<a class="sharkcard poll__join" href="#/ask" style="--g1:${host.color}">${figure(host)}<b>А что забить вам?</b><span>${host.name} придумает микс за пару вопросов</span></a>` : ''}
          </div></div></div>`);
    }
    async function load(first) {
        try {
            const next = await getPoll(slug, voter);
            if (!alive) return;
            if (!next) { clearInterval(timer); setHTML(el, html`${pageBar('На компанию')}${emptyCrew('kozlina', 'Такого голосования нет', 'Проверьте ссылку или соберите своё', html`<a class="btn btn--accent" href="#/top?order=rating">Выбрать миксы</a>`)}`); return; }
            const s = JSON.stringify([next.votes, next.closed, next.owner]);
            if (s === snap && !first) return;
            snap = s; p = next;
            p.options.forEach((o) => rememberIngredients(o.mix.id, o.mix.ingredients));
            const typing = document.activeElement?.id === 'vn';
            paint();
            if (typing) { const i = el.querySelector('#vn'); i?.focus(); i?.setSelectionRange(99, 99); }
        } catch (e) { if (first && alive) setHTML(el, html`${pageBar('На компанию')}${emptyCrew('dev', 'Не удалось загрузить', e.message || 'Проверьте соединение', html`<button type="button" class="btn" data-retry>Повторить</button>`)}`); }
    }
    el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-back]')) { goBack('#/'); return; }
        const b = e.target.closest('button');
        if (!b || busy) return;
        const d = b.dataset;
        if ('retry' in d) load(true);
        else if ('share' in d) sharePoll(slug, p.title);
        else if (d.pos) { const k = +d.pos; picks.has(k) ? picks.delete(k) : picks.add(k); try { navigator.vibrate?.(8); } catch { /* нет вибро */ } paint(); }
        else if ('edit' in d) { editing = true; picks = null; paint(); }
        else if ('vote' in d || 'closePoll' in d) {
            busy = true; b.disabled = true;
            try {
                if ('vote' in d) { const name = el.querySelector('#vn').value.trim(); if (name) ls.set('hh-name', name); await votePoll(slug, voter, name, [...picks]); editing = false; picks = null; toast('Голос учтён'); }
                else { await closePoll(slug); toast('Голосование закрыто'); }
                await load(true);
            } catch (er) { toast(er.message || 'Не получилось', 'err'); b.disabled = false; }
            busy = false;
        }
    });
    setHTML(el, html`${pageBar('На компанию')}<div class="skel detail__skel"></div>`);
    load(true);
    timer = setInterval(() => { if (document.visibilityState === 'visible' && !busy && p && !p.closed) load(); }, 4000);
    return () => { alive = false; clearInterval(timer); };
}
