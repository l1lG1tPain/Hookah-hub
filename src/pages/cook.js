/* «Забить»: граммовка → угли → прогрев → сессия → оценка. Таймер переживает перезагрузку (hh-cook). */
import { html, icon, setHTML, toast, sheet, plural } from '../lib/ui.js';
import { scoreIdea } from '../lib/ideaRate.js';
import { loadMix, isIdea, getIdea } from '../lib/ideas.js';
import { crewById, madeBy, face, onScore } from '../lib/crew.js';
import { state, setRating, myScore } from '../lib/store.js';
import { pageBar, goBack, coalScale, tobHref, stretch } from '../components.js';
import { look, bowl, jar, tobaccoColor, rememberIngredients } from '../lib/looks.js';
import { findOnShelf, ensureShelfInfo, setGrams, FULL } from '../lib/shelf.js';
import { addSession } from '../lib/journal.js';

const BOWLS = [15, 18, 20, 25];
const PHASES = [
    { k: 'coals', t: 'Угли', sec: 7 * 60, d: 'Три угля до серого налёта со всех сторон' },
    { k: 'heat', t: 'Прогрев', sec: 4 * 60, d: 'Положите угли и не тяните, пусть чаша прогреется' },
    { k: 'session', t: 'Сессия', sec: 55 * 60, d: 'Через 25–30 минут проверьте угли: переверните или замените' },
];
const NOTES = ['в самый раз', 'слаще', 'кислее', 'меньше холода', 'крепче'];
const KEY = 'hh-cook';
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const gram = (v) => Math.round(v * 2) / 2;
const num = (v) => String(v).replace('.', ',');
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
const store = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch { /* не критично */ } };

export function CookPage(el, params) {
    const id = params.get('id');
    let mix = null, tick = null, lock = null, alive = true;
    // st: { id, step: 'prep' | 0..2 | 'rate', bowl, end (мс) | null, left (с), began }
    const saved = load();
    let st = saved && saved.id === id && Date.now() - (saved.began || saved.at) < 3 * 36e5 ? saved : { id, step: 'prep', bowl: 20, end: null, left: 0, began: null };
    let score = 0; const notes = new Set();

    const page = () => `#/${isIdea(id) ? 'idea' : 'mix'}?id=${encodeURIComponent(id)}`;
    const keep = () => store({ ...st, at: Date.now() });
    const left = () => (st.end ? Math.max(0, Math.round((st.end - Date.now()) / 1000)) : st.left);
    async function wake(on) {
        try { if (on) lock ??= await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { lock = null; }
    }
    const onVisible = () => { if (document.visibilityState === 'visible' && st.end) { lock = null; wake(true); } };
    document.addEventListener('visibilitychange', onVisible);

    function startPhase(i, run = true) {
        st.step = i; st.left = PHASES[i].sec; st.end = run ? Date.now() + st.left * 1000 : null;
        st.began ??= Date.now();
        keep(); paint();
    }

    function prep() {
        const ing = mix.ingredients || [];
        setHTML(el, html`<div class="cookp" ${look(mix)}>${pageBar(mix.name, { sub: isIdea(id) ? (getIdea(id)?.base ? 'Доработанный состав' : madeBy(crewById(getIdea(id)?.crew))) : 'Взвесьте и забейте' })}
          <div class="cookp__bowl">${bowl('bowl--lg')}</div>
          <div class="cookp__g"><b>${st.bowl}</b><small>г</small></div>
          <div class="bowls" role="group" aria-label="Размер чаши">${BOWLS.map((g) => html`<button type="button" class="chip ${g === st.bowl ? 'on' : ''}" data-bowl="${g}" aria-pressed="${g === st.bowl}">${g} г</button>`)}</div>
          ${ing.length ? html`<ul class="ing panel">${ing.map((i) => { const h = findOnShelf(i.brand, i.tobacco); const need = gram(st.bowl * i.percent / 100);
              return html`<li class="lnk">${stretch(tobHref(i.brand, i.tobacco), i.tobacco)}${jar(tobaccoColor(i), h ? (h.grams == null ? 1 : h.grams / FULL) : 1, 'jar--s')}<span class="ing__name"><b>${i.tobacco}</b><small class="${h?.grams != null && h.grams < need ? 'low' : ''}">${h?.grams != null && h.grams < need ? `на полке только ${num(h.grams)} г` : i.brand || 'свой табак'}</small></span><span class="ing__pct">${num(need)}<small>г</small></span></li>`; })}</ul>` : ''}
          <p class="note">Забивайте слоями и не утрамбовывайте, до края оставьте 2–3 мм. Натяните фольгу без складок или накройте колпаком.</p>
          <button type="button" class="btn btn--accent btn--lg" data-go="0">${icon('flame')} Чаша готова, греем угли</button>
          <p class="note note--c">Курение вредит здоровью.<br>Но для калика мы сделали исключение))</p></div>`);
    }

    function timer() {
        const p = PHASES[st.step], R = 164, C = 2 * Math.PI * R;
        setHTML(el, html`<div class="cookp cookp--t"><img class="smoke" src="/looks/smoke.webp" alt="" draggable="false">
          ${pageBar(mix.name, { sub: 'Экран не погаснет, пока идёт таймер' })}
          <div class="ring"><svg viewBox="0 0 358 358" aria-hidden="true"><defs><linearGradient id="em" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD36B"/><stop offset=".5" stop-color="#FF8A3D"/><stop offset="1" stop-color="#FF4F86"/></linearGradient></defs>
            <circle cx="179" cy="179" r="${R}" class="ring__bg"/><circle cx="179" cy="179" r="${R}" class="ring__fg" id="rg" stroke-dasharray="${C}" transform="rotate(-90 179 179)"/></svg>
            <img src="/looks/coals.webp" alt="" id="rc" draggable="false"></div>
          <div class="cookp__time"><span>${p.t}</span><b role="timer" id="tv">${fmt(left())}</b><p>${p.d}</p></div>
          <div class="phases">${PHASES.map((x, i) => html`<button type="button" data-go="${i}" style="flex:${[1, .8, 2][i]}" class="${i < st.step ? 'done' : i === st.step ? 'on' : ''}"><i></i>${x.t}, ${x.sec / 60} мин</button>`)}</div>
          <div class="cookp__b"><button type="button" class="rbtn rbtn--xl" data-tog aria-label="${st.end ? 'Пауза' : 'Продолжить'}">${icon(st.end ? 'pause' : 'play')}</button>
            <button type="button" class="btn btn--lg" data-add>+5 мин</button>
            ${st.step < 2 ? html`<button type="button" class="btn btn--light btn--lg" data-go="${st.step + 1}">${st.step ? 'Начать сессию' : 'Угли готовы'}</button>`
                : html`<button type="button" class="btn btn--light btn--lg" data-done>${icon('check')} Докурили</button>`}</div></div>`);
        const draw = () => {
            const l = left(), f = Math.min(1, l / p.sec), tv = el.querySelector('#tv');
            if (!tv) return;
            tv.textContent = fmt(l);
            el.querySelector('#rg').setAttribute('stroke-dasharray', `${(C * f).toFixed(1)} ${C.toFixed(1)}`);
            el.querySelector('#rc').style.opacity = (st.step === 0 ? 1 - .5 * f : .5 + .5 * f).toFixed(2);
            if (st.end && !l) {
                st.end = null; st.left = 0; keep();
                try { navigator.vibrate?.([200, 100, 200]); } catch {}
                toast(`${p.t}: время вышло`);
                paint();
            }
        };
        draw();
        clearInterval(tick);
        if (st.end) tick = setInterval(draw, 500);
        wake(!!st.end);
    }

    function rateView() {
        const min = Math.max(1, Math.round((Date.now() - (st.began || Date.now())) / 60000));
        st.min ??= min; keep();
        const use = (mix.ingredients || []).map((i) => ({ i, h: findOnShelf(i.brand, i.tobacco), g: gram(st.bowl * i.percent / 100) })).filter((x) => x.h?.grams != null);
        setHTML(el, html`<div class="cookp cookp--r" ${look(mix)}><header class="pbar bar"><span></span><div></div><button type="button" class="rbtn" data-cancel aria-label="Закрыть без сохранения">${icon('x')}</button></header>
          <div class="cookp__mini">${bowl('')}</div><p class="note note--c">${mix.name}, ${st.min} ${plural(st.min, 'минута', 'минуты', 'минут')}</p><h1>Как покурили?</h1>
          ${coalScale(score, 'cs')}
          ${score ? html`<p class="said said--c">${face(crewById(onScore(score)[0]))}<span>${onScore(score)[1]}</span></p>` : ''}
          <h2>Что поменять в следующий раз</h2><div class="chips chips--wrap">${NOTES.map((n) => html`<button type="button" class="chip ${notes.has(n) ? 'on' : ''}" data-note="${n}" aria-pressed="${notes.has(n)}">${n}</button>`)}</div>
          ${use.length ? html`<div class="panel"><h2>Спишем с полки</h2><div class="spent">${use.map(({ i, h, g }) => html`<span>${jar(tobaccoColor(i), Math.max(0, h.grams - g) / FULL, 'jar--s')}<span><b>−${num(g)} г</b><small>останется ${num(Math.max(0, h.grams - g))} г</small></span></span>`)}</div></div>` : ''}
          <button type="button" class="btn btn--accent btn--lg" data-save>${icon('check')} Сохранить в дневник</button>
          ${state.user || isIdea(id) ? '' : html`<p class="note note--c">Дневник хранится на этом устройстве. Чтобы оценка попала в рейтинг, нужно войти.</p>`}</div>`);
        el.dataset.use = '1';
        rateView.use = use;
    }

    function paint() {
        clearInterval(tick);
        if (st.step === 'prep') { wake(false); prep(); }
        else if (st.step === 'rate') { wake(false); rateView(); }
        else timer();
    }

    el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-back]')) {
            // назад с таймера — к граммовке, таймер при этом останавливаем только явно
            goBack(page()); return;
        }
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if (d.bowl) { st.bowl = +d.bowl; keep(); prep(); }
        else if (d.go != null) startPhase(+d.go);
        else if ('tog' in d) { if (st.end) { st.left = left(); st.end = null; } else { const l = st.left || PHASES[st.step].sec; st.left = l; st.end = Date.now() + l * 1000; } keep(); paint(); }
        else if ('add' in d) { if (st.end) st.end += 3e5; else st.left += 300; keep(); paint(); }
        else if ('done' in d) { st.step = 'rate'; st.end = null; score = myScore('mix', id); keep(); paint(); }
        else if (d.cs) { score = +d.cs; rateView(); }
        else if (d.note) { notes.has(d.note) ? notes.delete(d.note) : notes.add(d.note); rateView(); }
        else if ('cancel' in d) {
            const s = sheet(html`<div class="confirm"><h2 class="h2">Не сохранять сессию?</h2><p class="muted">Запись не попадёт в дневник, граммы не спишутся.</p>
              <div class="confirm__btns"><button type="button" class="btn btn--lg" data-close>Вернуться</button><button type="button" class="btn btn--lg btn--danger" id="yes">Не сохранять</button></div></div>`);
            s.body.querySelector('#yes').onclick = () => { store(null); s.close(); location.hash = page(); };
        } else if ('save' in d) {
            b.disabled = true;
            (rateView.use || []).forEach(({ h, g }) => setGrams(h.id, Math.max(0, h.grams - g)));
            addSession({ mix: id, name: mix.name, min: st.min, score: score || null, notes: [...notes], g: st.bowl, ing: (mix.ingredients || []).map((i) => ({ tobacco: i.tobacco, brand: i.brand || '', percent: i.percent, tags: i.tags })) });
            store(null);
            if (isIdea(id)) { if (score) await scoreIdea(id, score); }
            else if (score && state.user) await setRating('mix', id, score).catch(() => toast('Оценку сохраним позже: нет связи', 'err'));
            toast('Сохранили в дневник');
            location.hash = isIdea(id) ? page() : '#/journal';
        }
    });

    (async () => {
        setHTML(el, html`<div class="cookp"><div class="skel detail__skel"></div></div>`);
        mix = id ? await loadMix(id).catch(() => null) : null;
        await ensureShelfInfo().catch(() => {});
        if (!alive) return;
        if (!mix) { setHTML(el, html`<div class="empty empty--page"><b>Не нашли микс</b><a class="btn" href="#/catalog">В каталог</a></div>`); return; }
        rememberIngredients(mix.id, mix.ingredients);
        document.title = `Забить ${mix.name} — Hookah Hub`;
        paint();
    })();
    return () => { alive = false; clearInterval(tick); wake(false); document.removeEventListener('visibilitychange', onVisible); document.title = 'Hookah Hub'; };
}
