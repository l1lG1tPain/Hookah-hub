/* Шторка «Сколько осталось»: быстрые значения и ползунок, банка меняется на глазах */
import { html, sheet, toast } from './ui.js';
import { jar, tobaccoColor } from './looks.js';
import { gramsOf, setGrams, FULL } from './shelf.js';

export function openGrams(t, done) {
    const start = gramsOf(t.id) ?? 50;
    const s = sheet(html`<div class="grams"><h2 class="h2">Сколько осталось?</h2><p class="muted">${[t.brand_name, t.name].filter(Boolean).join(' ')}</p>
      <div class="grams__v">${jar(tobaccoColor(t), start / FULL)}<b><span id="gv">${start}</span><small>г</small></b></div>
      <input type="range" id="gr" min="0" max="250" step="5" value="${start}" aria-label="Граммы">
      <div class="grams__q">${[25, 50, 100, 200, 250].map((g) => html`<button type="button" class="chip" data-g="${g}">${g} г</button>`)}</div>
      <button type="button" class="btn btn--accent btn--lg" id="gs">Сохранить</button></div>`);
    const $ = (q) => s.body.querySelector(q), r = $('#gr');
    const sync = () => { $('#gv').textContent = r.value; $('.jar').style.setProperty('--lvl', Math.max(.015, Math.min(1, r.value / FULL))); };
    r.addEventListener('input', sync);
    s.body.addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { r.value = b.dataset.g; sync(); } });
    $('#gs').onclick = () => { setGrams(t.id, Number(r.value)); s.close(); toast('Записали'); done?.(); };
}
