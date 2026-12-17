/* «Что забьём»: персонаж задаёт по одному вопросу на экран и придумывает микс по формуле (lib/mixer.js).
   Персонаж и вопросы каждый раз новые. Результат — страница #/idea. */
import { html, icon, setHTML, plural, toast } from '../lib/ui.js';
import { pageBar, goBack } from '../components.js';
import { bowl, coal, jar, stops } from '../lib/looks.js';
import { ensureShelfInfo, shelfItems } from '../lib/shelf.js';
import { CREW, crewById, nextCrew, any, face, figure, emptyCrew } from '../lib/crew.js';
import { makeQuiz } from '../lib/questions.js';
import { mergeWant } from '../lib/mixer.js';
import { compose, mixerData } from '../lib/compose.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function AskPage(el) {
    let crew = nextCrew(), quiz = makeQuiz(), i = 0, alive = true, busy = false, line = any(crew.hello);
    const own = new Map([[crew.id, quiz]]);       // набор вопросов у каждого персонажа свой
    const ans = [];                     // ответы: индекс или массив индексов (ban)
    const shelf = shelfItems().length;
    const srcQ = shelf >= 2 && { id: 'src', kind: 'src', q: 'Из чего мешаем?', o: [{ l: 'Только с моей полки', s: `${shelf} ${plural(shelf, 'банка', 'банки', 'банок')} дома`, v: 'shelf' }, { l: 'Полка и одна покупка', s: 'выбор шире, докупить чуть-чуть', v: 'plus' }, { l: 'Весь каталог', s: 'фантазируем без границ', v: 'any' }] };
    if (srcQ) quiz.push(srcQ);
    // каталог тянем, пока человек отвечает
    const data = Promise.all([mixerData(), ensureShelfInfo().catch(() => [])]);
    data.catch(() => {});

    const coalsRow = () => html`<div class="qz__p" role="img" aria-label="Вопрос ${i + 1} из ${quiz.length}">${quiz.map((_, k) => html`<span class="${k < i ? 'done' : k === i ? 'now' : ''}">${coal(k < i ? 5 : k === i ? 3 : 1)}</span>`)}</div>`;

    function body(q) {
        const a = ans[i];
        if (q.kind === 'cards') return html`<div class="qz__cards">${q.o.map((x, k) => html`<button type="button" class="qcard ${a === k ? 'on' : ''}" data-o="${k}" style="--g1:${x.s[0][0]};--g2:${x.s[1][0]}"><b>${x.l}</b>${bowl('', x.s)}</button>`)}</div>`;
        if (q.kind === 'duel') return html`<div class="qz__duel">${q.o.map((x, k) => html`<button type="button" class="qduel ${a === k ? 'on' : ''}" data-o="${k}" style="--g1:${x.s};--g2:${x.s}">${jar(x.s, 1)}<b>${x.l}</b></button>`)}<i>или</i></div>`;
        if (q.kind === 'ban') return html`<div class="qz__ban">${q.o.map((x, k) => html`<button type="button" class="chip ${(a || []).includes(k) ? 'no' : ''}" data-ban="${k}" aria-pressed="${(a || []).includes(k)}"><i class="dot" style="background:${x.s}"></i>${x.l}</button>`)}</div>
            <button type="button" class="btn btn--accent btn--lg" data-next>${(a || []).length ? 'Вычеркнуть и дальше' : 'Ем всё, дальше'}</button>`;
        if (q.kind === 'src') return html`<div class="qz__src">${q.o.map((x, k) => html`<button type="button" class="qsrc" data-o="${k}"><span>${icon(['jars', 'cart', 'grid'][k])}</span><span><b>${x.l}</b><small>${x.s}</small></span>${icon('chevron')}</button>`)}</div>`;
        const v = a ?? 1;
        return html`<div class="qz__dial"><div class="qz__bowl" id="dialBowl">${bowl('bowl--lg', q.seg(v))}${q.coals ? html`<span id="dialCoal">${coal(v + 2)}</span>` : ''}</div>
            <b id="dialL" aria-live="polite">${q.o[v].l}</b>
            <input type="range" min="0" max="3" step="1" value="${v}" id="dial" aria-label="${q.q}" style="--v:${v / 3}">
            <button type="button" class="btn btn--accent btn--lg" data-next>Вот так</button></div>`;
    }

    function paint() {
        const q = quiz[i];
        setHTML(el, html`<div class="qz" style="--g1:${crew.color};--g2:#FF4F86">${pageBar('Что забьём', { right: i ? html`<button type="button" class="rbtn" data-restart aria-label="Начать заново">${icon('swap')}</button>` : html`<a class="rbtn" href="#/lab" aria-label="Миксы на пробе">${icon('flask')}</a>` })}
          ${coalsRow()}
          <div class="qz__cols"><div class="qz__host"><img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">${figure(crew)}
            <div class="bubble"><small>${line}</small><h1>${q.q}</h1></div></div>
          <div class="qz__step">${body(q)}
            ${i ? '' : html`<div class="qz__who"><span>Советует ${crew.name}, ${crew.about}</span><div>${CREW.map((c) => html`<button type="button" class="${c === crew ? 'on' : ''}" data-crew="${c.id}" style="--c:${c.color}" aria-label="${c.name}: ${c.about}" aria-pressed="${c === crew}">${face(c)}</button>`)}</div></div>`}</div></div></div>`);
    }

    function go(dir) {
        const st = el.querySelector('.qz__step'), b = el.querySelector('.bubble');
        const next = () => { busy = false; i += dir; if (i >= quiz.length) return finish(); paint(); el.querySelector('.qz').classList.add(dir > 0 ? 'in-r' : 'in-l'); window.scrollTo({ top: 0 }); };
        if (calm() || !st) return next();
        busy = true;
        st.classList.add(dir > 0 ? 'out-l' : 'out-r'); b?.classList.add('out');
        setTimeout(next, 190);
    }
    function answer(v) {
        if (busy) return;
        ans[i] = v; line = any(crew.react);
        try { navigator.vibrate?.(8); } catch { /* нет вибро */ }
        go(1);
    }

    async function finish() {
        const picked = quiz.flatMap((q, k) => (q.kind === 'src' ? [] : q.kind === 'ban' ? (ans[k] || []).map((n) => q.o[n].w) : [q.o[ans[k]].w]));
        const at = quiz.findIndex((q) => q.kind === 'src'), src = at < 0 ? 'any' : quiz[at].o[ans[at]].v;
        const want = mergeWant(...picked), cs = quiz.flatMap((q, k) => (Array.isArray(q.o[ans[k]]?.s) ? q.o[ans[k]].s.map((x) => x[0]) : /^#/.test(q.o[ans[k]]?.s) ? [q.o[ans[k]].s] : [])).slice(0, 4);
        setHTML(el, html`<div class="qz qz--stir" style="--g1:${crew.color};--g2:#FF4F86"><div class="stir">${bowl('bowl--lg', (cs.length ? cs : ['#F24183', '#FFE636', '#7FDFFF']).map((c) => [c, 30]))}<img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">${figure(crew)}</div>
          <h1>${any(crew.stir)}…</h1><p class="muted">Подбираем основу, поддержку и акцент</p></div>`);
        try {
            const [known] = (await Promise.all([data, new Promise((r) => setTimeout(r, calm() ? 200 : 1700))]))[0];
            if (!alive) return;
            const x = compose({ ...known, crew, want, src });
            if (!x) { toast('С такими условиями не собралось, ослабьте запреты'); i = 0; paint(); return; }
            location.replace(`#/idea?id=${encodeURIComponent(x.id)}`);
        } catch (e) {
            console.error(e);
            if (alive) setHTML(el, html`${pageBar('Что забьём')}${emptyCrew(crew.id, 'Не удалось загрузить табаки', 'Проверьте соединение', html`<button type="button" class="btn btn--accent" data-restart>Ещё раз</button>`)}`);
        }
    }

    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-back]')) { if (i && i < quiz.length) { if (!busy) go(-1); } else goBack(); return; }
        const b = e.target.closest('button');
        if (!b || busy) return;
        const d = b.dataset;
        if (d.o != null) answer(+d.o);
        else if (d.ban != null) { const s = new Set(ans[i] || []), k = +d.ban; s.has(k) ? s.delete(k) : s.size < 4 ? s.add(k) : toast('Хватит четырёх, а то мешать будет нечего'); ans[i] = [...s]; paint(); }
        else if ('next' in d) answer(quiz[i].kind === 'ban' ? ans[i] || [] : +el.querySelector('#dial').value);
        else if (d.crew) {
            if (d.crew === crew.id) return;
            crew = crewById(d.crew);
            if (!own.has(crew.id)) { const q = makeQuiz(own.size < 5 ? [...own.values()].map((x) => x[0].id) : []); if (srcQ) q.push(srcQ); own.set(crew.id, q); }
            quiz = own.get(crew.id); ans.length = 0;
            line = any(crew.hello); try { localStorage.setItem('hh-crew', crew.id); } catch { /* не критично */ } paint(); el.querySelector('.qz').classList.add('in-r'); }
        else if ('restart' in d) restart();
    });
    el.addEventListener('input', (e) => {
        if (e.target.id !== 'dial') return;
        const q = quiz[i], v = +e.target.value;
        e.target.style.setProperty('--v', v / 3);
        el.querySelector('#dialL').textContent = q.o[v].l;
        el.querySelector('#dialBowl .bowl').style.setProperty('--s', stops(q.seg(v)));
        const c = el.querySelector('#dialCoal'); if (c) setHTML(c, coal(v + 2));
    });
    function restart() {
        crew = nextCrew(); quiz = makeQuiz(); if (srcQ) quiz.push(srcQ);
        own.clear(); own.set(crew.id, quiz);
        ans.length = 0; i = 0; line = any(crew.hello); paint();
    }

    paint();
    return () => { alive = false; };
}
