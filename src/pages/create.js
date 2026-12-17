import { html, icon, setHTML, toast, sheet, toNode, debounce, esc } from '../lib/ui.js';
import { listAllTobaccos, getMix, createMix, updateMix, attachImage } from '../lib/api.js';
import { DEMO } from '../lib/supabase.js';
import { photoField, bindPhoto } from '../lib/photo.js';
import { openTobaccoSheet } from '../lib/tobaccoForm.js';
import { state, subscribe, refreshUser } from '../lib/store.js';
import { TASTE_GROUPS, TASTE_COLOR } from '../lib/tastes.js';
import { pageBar, goBack, tasteChip } from '../components.js';
import { bowl, jar, stops, segments, tobaccoColor, character, CHARACTER, rememberIngredients } from '../lib/looks.js';
import { getIdea, patchIdea } from '../lib/ideas.js';
import { crewById, face, figure } from '../lib/crew.js';
import { diagnose } from '../lib/mixer.js';
import { shelfItems, ensureShelfInfo, resetIngredients } from '../lib/shelf.js';

const MAX = 6;
let catalog = null;

export function CreatePage(el, params) {
    const editId = params?.get('id') || null;
    let mode = '';
    const paint = () => {
        const next = !state.ready ? 'loading' : state.user ? 'form' : 'guest';
        if (next === mode) return;
        mode = next;
        if (next === 'loading') setHTML(el, html`<div class="narrow"><div class="skel detail__skel"></div></div>`);
        else if (next === 'guest') setHTML(el, html`<div class="empty empty--crew empty--page">${figure(crewById('zumer'))}
            <b>${editId ? 'Войдите, чтобы изменить микс' : 'Войдите, чтобы создать микс'}</b><span>Ваши миксы будут подписаны вашим именем, а другие смогут их оценить</span>
            <a class="btn btn--accent" href="#/profile">Войти</a></div>`);
        else if (editId) openEdit();
        else form(el, null, getIdea(params?.get('idea')));
    };
    // форму правки открываем только автору и только когда загружены микс и каталог
    const openEdit = async () => {
        setHTML(el, html`<div class="narrow"><div class="skel detail__skel"></div></div>`);
        let mix = null, failed = false;
        try {
            mix = await getMix(editId);
            if (mix && !catalog) catalog = await listAllTobaccos();
            await ensureShelfInfo().catch(() => {});
        } catch (e) { console.error(e); failed = true; }
        if (mode !== 'form') return;
        const mine = mix?.author_id && state.user?.id === mix.author_id;
        if (failed || !mine) {
            setHTML(el, html`<div class="empty empty--crew empty--page">${figure(crewById('zumer'))}
              <b>${failed ? 'Не удалось загрузить' : mix ? 'Это не ваш микс' : 'Не нашли такую позицию'}</b>
              <a class="btn" href="#/">На главную</a></div>`);
            return;
        }
        form(el, mix);
    };
    paint();
    return subscribe(paint);
}

/* Состав приходит без tobacco_id — ищем табак по «бренд + название» */
function toRow(i) {
    const t = catalog.find((x) => x.name === i.tobacco && x.brand_name === (i.brand || ''));
    // без бренда и вне каталога — «свой табак»; пропавший из каталога придётся выбрать заново
    return { t: t || (i.brand ? null : { id: null, name: i.tobacco, brand_name: '' }), p: i.percent };
}

function form(el, mix = null, idea = null) {
    const st = {
        tags: new Set(mix?.tags),
        rows: mix?.ingredients.length ? mix.ingredients.map(toRow) : idea ? idea.ing.map((i) => ({ t: { id: i.id, name: i.tobacco, brand_name: i.brand, tags: i.tags }, p: i.percent })) : [{ t: null, p: 50 }, { t: null, p: 50 }],
    };
    const submitText = mix ? 'Сохранить изменения' : 'Опубликовать микс';

    // вкусы подставляем по табакам, пока человек не выбрал сам
    let autoTags = !mix;

    setHTML(el, html`<div class="create">${pageBar(mix ? 'Правка микса' : 'Новый микс')}
      <form id="f" class="create__form" novalidate>
       <div class="create__art"><div id="live">${bowl('bowl--lg')}</div><p class="create__sum"><b id="sumN"></b><span id="sum"></span></p></div>
       <div class="create__main">
        ${idea ? html`<p class="made made--row">${face(crewById(idea.crew))}<span><b>Идея: ${crewById(idea.crew).name}</b><small>Меняйте что угодно, автором будете вы</small></span></p>` : ''}
        <section class="panel"><div class="rows-edit" id="rows"></div>
          <div class="create__row-actions"><button type="button" class="btn" id="add">${icon('search')} Добавить табак</button><button type="button" class="btn" id="even">Поровну</button></div></section>
        <section id="fromShelf" hidden><h2 class="h2">Добавить с полки</h2><div class="hscroll" id="shelfRow"></div></section>
        <section class="panel panel--lime"><h2 class="h2">Каким получится</h2><div id="chars"></div>
          <div class="field"><span class="field__label">Вкусы <small class="muted" id="tagNote"></small></span><div class="chips chips--wrap" id="tags"></div>
          <button type="button" class="btn btn--link" id="moreTags">Выбрать самому</button></div></section>
        <label class="field"><span class="field__label">Название</span>
          <input class="input" name="title" maxlength="60" placeholder="Например, Ягодный лимонад" required autocomplete="off"></label>
        <label class="field"><span class="field__label">Как забивать <small class="muted">необязательно</small></span>
          <textarea class="input input--area" name="description" maxlength="1000" rows="4" placeholder="Слои, чаша, чем хорош, с чем пить"></textarea></label>
        ${DEMO || mix ? '' : html`<div class="field"><span class="field__label">Фото <small class="muted">необязательно, без него покажем чашу</small></span>${photoField('Добавить фото микса')}</div>`}
        ${mix ? html`<p class="note">Оценки, избранное и ссылка на микс сохранятся. Фото меняется на странице микса.</p>` : ''}
        <button class="btn btn--accent btn--lg" type="submit" id="submit">${submitText}</button>
       </div>
      </form></div>`);

    const $ = (s) => el.querySelector(s);
    const photo = DEMO || mix ? null : bindPhoto(el);
    if (mix) {
        $('[name=title]').value = mix.name;
        $('[name=description]').value = mix.description;
    }
    if (idea) $('[name=title]').value = idea.name;
    const sum = () => st.rows.reduce((a, r) => a + (Number(r.p) || 0), 0);

    // доля для нового табака: свободный остаток, а если его нет — забираем у самого большого
    const freeShare = () => {
        const left = 100 - sum();
        if (left >= 5) return left;
        const big = st.rows.reduce((a, r) => (+r.p > +a.p ? r : a), st.rows[0]);
        const take = +big.p >= 40 ? 20 : +big.p >= 20 ? 10 : 0;
        big.p = +big.p - take;
        return take || 5;
    };
    const full = () => st.rows.filter((r) => r.t).map((r) => ({ tobacco: r.t.name, brand: r.t.brand_name, tags: r.t.tags || [], percent: Number(r.p) || 0 }));
    const gramsIn = (p) => String(Math.round(20 * (Number(p) || 0) / 10) / 10).replace('.', ',');

    function paintRows() {
        setHTML($('#rows'), st.rows.map((r, i) => html`
          <div class="rowedit">
            <button type="button" class="rowedit__pick ${r.t ? '' : 'empty'}" data-pick="${i}">
              ${jar(r.t ? tobaccoColor(r.t) : '#6b5a72', r.t ? 1 : .015, 'jar--s')}
              <span>${r.t ? html`<b>${r.t.name}</b><small id="g${i}">${gramsIn(r.p)} г из 20</small>` : html`<b>Выбрать табак</b>`}</span>
            </button>
            <div class="pct">
              <button type="button" data-dec="${i}" aria-label="Меньше">${icon('minus')}</button>
              <input inputmode="numeric" data-pct="${i}" value="${r.p}" aria-label="Процент">
              <button type="button" data-inc="${i}" aria-label="Больше">${icon('plus')}</button>
            </div>
            <button type="button" class="rowedit__x" data-del="${i}" aria-label="Убрать" ${st.rows.length < 2 ? 'disabled' : ''}>${icon('x')}</button>
          </div>`));
        $('#add').disabled = st.rows.length >= MAX;
        paintSum(); paintShelf();
    }
    function paintSum() {
        const s = sum(), ing = full();
        $('#sumN').textContent = `${s}%`;
        $('#sumN').className = s === 100 ? 'ok' : 'warn';
        $('#sum').textContent = s === 100 ? 'сходится' : s < 100 ? `добавьте ещё ${100 - s}%` : `лишние ${s - 100}%`;
        $('#live .bowl').style.setProperty('--s', stops(segments(ing)));
        st.rows.forEach((r, i) => { const g = $(`#g${i}`); if (g) g.textContent = `${gramsIn(r.p)} г из 20`; });
        const c = character(ing), tip = diagnose(ing);
        setHTML($('#chars'), c ? html`<div class="mini">${CHARACTER.map(([n, col], i) => html`<div><i><b style="width:${c[i]}%;background:${col}"></b></i><span>${n}</span></div>`)}</div>
            ${tip ? html`<p class="tip ${tip.ok ? '' : 'tip--no'}">${face(crewById('dev'))}<span>${tip.text}</span></p>` : ''}` : html`<p class="muted small">Выберите табаки, и здесь появится характер микса</p>`);
        if (autoTags) {
            const w = new Map();
            ing.forEach((i) => i.tags.forEach((t) => w.set(t, (w.get(t) || 0) + i.percent * (TASTE_COLOR[t] ? 1 : .8))));
            st.tags = new Set([...w].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => t));
        }
        paintTags();
    }
    let allTags = !!mix;
    function paintTags() {
        $('#tagNote').textContent = autoTags ? 'подобрали по табакам' : 'до 4';
        $('#moreTags').hidden = allTags;
        setHTML($('#tags'), allTags ? TASTE_GROUPS.flatMap(([, ts]) => ts).map((t) => tasteChip(t, st.tags.has(t)))
            : st.tags.size ? [...st.tags].map((t) => tasteChip(t, true)) : html`<span class="muted small">Появятся, когда выберете табаки</span>`);
    }
    function paintShelf() {
        const used = new Set(st.rows.map((r) => r.t?.id && String(r.t.id)));
        const items = shelfItems().filter((t) => t.name && !used.has(t.id) && !t.id.startsWith('c:'));
        $('#fromShelf').hidden = !items.length || (st.rows.length >= MAX && st.rows.every((r) => r.t));
        setHTML($('#shelfRow'), items.map((t) => html`<button type="button" class="shelfchip" data-shelf="${t.id}">${jar(tobaccoColor(t), t.grams == null ? 1 : t.grams / 100, 'jar--s')}${t.name}</button>`));
    }

    el.addEventListener('click', (e) => {
        if (e.target.closest('[data-back]')) { goBack(mix ? `#/mix?id=${encodeURIComponent(mix.id)}` : '#/catalog'); return; }
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if (d.shelf) {
            const x = shelfItems().find((t) => t.id === d.shelf), t = catalog?.find((c) => String(c.id) === d.shelf) || x;
            const free = st.rows.find((r) => !r.t);
            if (free) free.t = t; else st.rows.push({ t, p: freeShare() });
            paintRows(); return;
        }
        if (b.id === 'moreTags') { allTags = true; paintTags(); return; }
        if (d.pick != null) return pickTobacco((t) => { st.rows[+d.pick].t = t; paintRows(); });
        if (d.del != null) { st.rows.splice(+d.del, 1); paintRows(); }
        else if (d.inc != null) { st.rows[+d.inc].p = Math.min(100, (+st.rows[+d.inc].p || 0) + 5); paintRows(); }
        else if (d.dec != null) { st.rows[+d.dec].p = Math.max(5, (+st.rows[+d.dec].p || 0) - 5); paintRows(); }
        else if (d.tag) {
            autoTags = false;
            if (st.tags.has(d.tag)) st.tags.delete(d.tag);
            else if (st.tags.size < 4) st.tags.add(d.tag);
            else toast('Не больше 4 вкусов');
            paintTags();
        } else if (b.id === 'add' && st.rows.length < MAX) {
            // строка появляется только после выбора: закрыли шторку — состав не изменился
            pickTobacco((t) => { st.rows.push({ t, p: freeShare() }); paintRows(); });
        } else if (b.id === 'even') {
            const n = st.rows.length, base = Math.floor(100 / n / 5) * 5;
            st.rows.forEach((r, i) => { r.p = base; });
            st.rows[0].p += 100 - base * n;
            paintRows();
        }
    });
    el.addEventListener('input', (e) => {
        const i = e.target.dataset.pct;
        if (i == null) return;
        st.rows[+i].p = Math.max(0, Math.min(100, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0));
        paintSum();
    });

    $('#f').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const title = String(fd.get('title') || '').trim();
        if (title.length < 2) { toast('Введите название'); $('[name=title]').focus(); return; }
        if (st.rows.some((r) => !r.t)) { toast('Выберите табак в каждой строке'); return; }
        if (sum() !== 100) { toast('Сумма процентов должна быть 100'); return; }
        const ids = st.rows.filter((r) => r.t.id).map((r) => r.t.id);
        if (new Set(ids).size !== ids.length) { toast('Один табак добавлен дважды'); return; }

        const btn = $('#submit');
        btn.disabled = true; btn.textContent = mix ? 'Сохраняем…' : 'Публикуем…';
        try {
            const data = {
                title,
                description: String(fd.get('description') || '').trim(),
                tags: [...st.tags],
                ingredients: st.rows.map((r) => (r.t.id ? { tobacco_id: r.t.id, percent: +r.p } : { custom_title: r.t.name, percent: +r.p })),
            };
            let id = mix?.id;
            if (mix) await updateMix(id, data);
            else id = await createMix(data);
            const img = photo?.get();
            if (img) { try { await attachImage('mix', id, img); } catch (er) { toast(er.message || 'Фото не загрузилось', 'err'); } }
            if (idea) patchIdea(idea.id, { mix: id });
            resetIngredients(); rememberIngredients(id, full());
            toast(mix ? 'Изменения сохранены' : 'Микс опубликован');
            refreshUser();
            location.hash = `#/mix?id=${encodeURIComponent(id)}`;
        } catch (err) {
            toast(err?.message || 'Не удалось сохранить', 'err');
            btn.disabled = false; btn.textContent = submitText;
        }
    });

    paintRows();
    ensureShelfInfo().then(paintShelf).catch(() => {});
    if (!catalog) listAllTobaccos().then((c) => { catalog = c; }).catch(console.error);
}

/* Выбор табака: поиск по каталогу + «свой табак» */
function pickTobacco(onPick) {
    const s = sheet(html`<div class="picker">
        <h2 class="h2">Выберите табак</h2>
        <label class="search search--sm">${icon('search')}<input id="pq" type="search" placeholder="Название или бренд" autocomplete="off"></label>
        <div class="picker__list" id="pl"><div class="muted small">Загрузка…</div></div>
      </div>`);
    const input = s.body.querySelector('#pq');
    const list = s.body.querySelector('#pl');

    const render = async () => {
        if (!catalog) { try { catalog = await listAllTobaccos(); } catch (e) { console.error(e); } }
        const q = input.value.trim().toLowerCase();
        const found = (catalog || []).filter((t) => !q || t.name.toLowerCase().includes(q) || t.brand_name.toLowerCase().includes(q)).slice(0, 80);
        const groups = new Map();
        found.forEach((t) => { const b = t.brand_name || 'Другое'; if (!groups.has(b)) groups.set(b, []); groups.get(b).push(t); });
        setHTML(list, html`
          ${[...groups].map(([b, ts]) => html`<div class="picker__group"><div class="picker__brand">${b}</div>
            ${ts.map((t) => html`<button type="button" class="picker__item" data-id="${t.id}">${jar(tobaccoColor(t), 1, 'jar--xs')}${t.name}</button>`)}</div>`)}
          ${q.length >= 2 ? html`<button type="button" class="picker__custom" data-custom="1">${icon('plus')} Добавить «${input.value.trim()}» как свой табак</button>` : ''}
          ${!found.length && q.length < 2 ? html`<div class="muted small">Ничего не нашли</div>` : ''}
          <button type="button" class="picker__custom picker__custom--new" data-new="1">${icon('plus')} Нет в каталоге? Добавить табак и бренд</button>`);
    };

    list.addEventListener('click', (e) => {
        const it = e.target.closest('[data-id]');
        if (it) { onPick(catalog.find((t) => String(t.id) === it.dataset.id)); s.close(); return; }
        if (e.target.closest('[data-new]')) {
            const name = input.value.trim();
            s.close();
            openTobaccoSheet({ name, onCreated: (t) => { catalog?.push(t); onPick(t); } });
            return;
        }
        if (e.target.closest('[data-custom]')) {
            onPick({ id: null, name: input.value.trim().slice(0, 60), brand_name: '' });
            s.close();
        }
    });
    input.addEventListener('input', debounce(render, 120));
    render();
    setTimeout(() => input.focus(), 80);
}
