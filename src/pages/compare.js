import { html, icon, setHTML, sheet, debounce, fmtScore, votesText, cover } from '../lib/ui.js';
import { getMix, listMixes } from '../lib/api.js';
import { hasRating } from '../lib/rating.js';
import { href, pageBar, goBack, tag, tobHref, stretch } from '../components.js';
import { look, coal, stack, segments, character, CHARACTER } from '../lib/looks.js';


/** Шторка выбора микса для сравнения */
export function pickMix(onPick, excludeId) {
    const s = sheet(html`<div class="picker"><h2 class="h2">С каким миксом сравнить?</h2>
        <label class="search search--sm">${icon('search')}<input id="mq" type="search" placeholder="Название микса" autocomplete="off"></label>
        <div class="picker__list" id="ml"></div></div>`);
    const input = s.body.querySelector('#mq'), list = s.body.querySelector('#ml');
    let seq = 0;
    const load = async () => {
        const my = ++seq;
        try {
            const items = (await listMixes({ q: input.value.trim(), sort: input.value.trim() ? 'popular' : 'top', limit: 30 })).filter((m) => m.id !== excludeId);
            if (my !== seq) return;
            setHTML(list, items.length ? items.map((m) => html`<button type="button" class="picker__item" data-id="${m.id}">${m.name}${hasRating(m) ? html` <small>${fmtScore(m.avg_score)}</small>` : ''}</button>`)
                : html`<div class="muted small">Ничего не нашли</div>`);
        } catch { setHTML(list, html`<div class="muted small">Не удалось загрузить</div>`); }
    };
    list.addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) { onPick(b.dataset.id); s.close(); } });
    input.addEventListener('input', debounce(load, 200));
    load();
    setTimeout(() => input.focus(), 80);
}

export function ComparePage(el, params) {
    const a = params.get('a'), b = params.get('b');
    setHTML(el, html`${pageBar('Сравнение')}<div id="cmp"><div class="panel skel" style="height:260px"></div></div>`);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) goBack(); });
    const box = el.querySelector('#cmp');
    const go = (x, y) => { location.hash = `#/compare?a=${encodeURIComponent(x)}${y ? `&b=${encodeURIComponent(y)}` : ''}`; };

    (async () => {
        if (!a) { setHTML(box, html`<div class="empty"><b>Выберите первый микс</b><button class="btn btn--accent" id="p1">Выбрать</button></div>`); box.querySelector('#p1').onclick = () => pickMix((id) => go(id)); return; }
        const [ma, mb] = await Promise.all([getMix(a), b ? getMix(b) : null]).catch(() => [null, null]);
        if (!ma) { setHTML(box, html`<div class="empty"><b>Микс не найден</b><a class="btn" href="#/">В каталог</a></div>`); return; }

        const shared = new Set(mb ? (ma.ingredients || []).map((i) => i.tobacco).filter((t) => (mb.ingredients || []).some((j) => j.tobacco === t)) : []);
        const tagsB = new Set(mb?.tags || []);
        const col = (m, other) => !m ? html`<div class="cmp__col cmp__col--empty"><button class="btn btn--accent" id="pick2">${icon('plus')} Выбрать второй микс</button></div>` : html`
          <div class="cmp__col" ${look(m)}>
            <a class="cmp__cover" href="${href(m)}" tabindex="-1" aria-hidden="true">${cover(m)}</a>
            <a class="cmp__title" href="${href(m)}">${m.name}</a>
            ${m.description ? html`<p class="cmp__desc">${m.description}</p>` : ''}
            <div class="cmp__score">${hasRating(m) ? html`${coal(m.avg_score)}<b>${fmtScore(m.avg_score)}</b><small>${votesText(m.votes)}</small>` : html`<small>Мало оценок</small>`}</div>
            <div class="card__tags">${(m.tags || []).map((t) => tag(t, other && (other.tags || []).includes(t) ? 'tag--common' : ''))}</div>
            ${stack(segments(m.ingredients))}
            <ul class="ing ing--sm">${(m.ingredients || []).map((x, i) => html`<li class="lnk ${shared.has(x.tobacco) ? 'ing--shared' : ''}">${stretch(tobHref(x.brand, x.tobacco), x.tobacco)}
              <span class="ing__dot" style="background:${segments(m.ingredients)[i][0]}"></span>
              <span class="ing__name"><b>${x.tobacco}</b>${x.brand ? html`<small>${x.brand}</small>` : ''}</span><span class="ing__pct">${x.percent}%</span></li>`)}</ul>
          </div>`;
        const ca = character(ma.ingredients), cb = mb && character(mb.ingredients);
        setHTML(box, html`<div class="cmp">${col(ma, mb)}${col(mb, ma)}</div>
          ${ca && cb ? html`<section class="panel versus">${CHARACTER.map(([n, c], i) => html`<div><b>${ca[i]}</b><i class="l"><u style="width:${ca[i]}%;${ca[i] >= cb[i] ? `background:${c}` : ''}"></u></i><span>${n}</span><i><u style="width:${cb[i]}%;${cb[i] >= ca[i] ? `background:${c}` : ''}"></u></i><b>${cb[i]}</b></div>`)}</section>` : ''}
          ${mb ? html`<p class="hint">${shared.size ? `Общие табаки подсвечены: ${[...shared].join(', ')}.` : 'Общих табаков нет.'}
            ${[...tagsB].some((t) => (ma.tags || []).includes(t)) ? 'Общие вкусы выделены.' : ''}</p>
            <div class="create__row-actions"><button class="btn btn--sm" id="swap">Поменять местами</button><button class="btn btn--sm btn--ghost" id="pick2">Другой микс</button></div>` : ''}`);
        box.querySelector('#pick2')?.addEventListener('click', () => pickMix((id) => go(a, id), a));
        box.querySelector('#swap')?.addEventListener('click', () => go(b, a));
    })();
}
