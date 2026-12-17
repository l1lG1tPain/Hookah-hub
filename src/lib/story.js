/* Картинки 1080×1920 для сторис: паспорт вкуса и итоги месяца (canvas → PNG) */
import { toast } from './ui.js';

const W = 1080, H = 1920;
const img = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const layer = (s) => { const c = Object.assign(document.createElement('canvas'), { width: s, height: s }); return [c, c.getContext('2d')]; };
const UNB = '"Unbounded Variable", sans-serif', MAN = '"Manrope Variable", sans-serif';
const rgba = (h, a) => `rgba(${[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join()},${a})`;

/** Та же чаша, что в CSS: рендер × сектора + переплетённые пряди */
async function drawBowl(ctx, x, y, size, segs) {
    const [bowl, strands] = await Promise.all([img('/looks/bowl.webp'), img('/looks/strands.webp')]);
    ctx.save(); ctx.fillStyle = '#120D17'; ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size * .08, 0, 7); ctx.fill(); ctx.restore();
    if (bowl) ctx.drawImage(bowl, x, y, size, size);
    const d = Math.round(size * .736), off = size * .132, total = segs.reduce((s, [, p]) => s + p, 0) || 1;
    const sectors = (turn) => {
        const [c, o] = layer(d), g = o.createConicGradient(-Math.PI / 2 + turn * Math.PI / 180, d / 2, d / 2);
        let at = 0;
        segs.forEach(([col, p]) => { const q = p / total, k = Math.min(.011, q * .3); g.addColorStop(Math.min(1, at + k), col); g.addColorStop(Math.min(1, at + q - k), col); at += q; });
        o.fillStyle = g; o.fillRect(0, 0, d, d);
        o.globalCompositeOperation = 'destination-in';
        return [c, o];
    };
    const ring = (o) => { const g = o.createRadialGradient(d / 2, d / 2, 0, d / 2, d / 2, d / 2); g.addColorStop(.275, 'transparent'); g.addColorStop(.285, '#000'); g.addColorStop(.99, '#000'); g.addColorStop(1, 'transparent'); o.fillStyle = g; o.fillRect(0, 0, d, d); };
    const [a, ao] = sectors(-9); ring(ao);
    if (strands) { const [b, bo] = sectors(9); bo.drawImage(strands, 0, 0, d, d); ao.globalCompositeOperation = 'source-atop'; ao.drawImage(b, 0, 0); }
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(a, x + off, y + off); ctx.restore();
}

function fit(ctx, text, max, size, font) { do { ctx.font = font.replace('$', size); if (ctx.measureText(text).width <= max) return size; size -= 2; } while (size > 20); return size; }

/** { segs, crew, kicker, title: [строки], stats: [[число, подпись]], foot } */
export async function makeStory({ segs, crew, kicker, title, stats, foot }) {
    await document.fonts?.ready;
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = c.getContext('2d');
    const c1 = segs[0]?.[0] || '#A56BE0', c2 = (segs[1] || segs[0])?.[0] || '#FF4F86';
    ctx.fillStyle = '#0D0911'; ctx.fillRect(0, 0, W, H);
    const spot = (x, y, r, col, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
    spot(W * .6, 900, 900, c1, .55); spot(40, 1500, 760, c2, .38); spot(W, 120, 560, c2, .25);
    const smoke = await img('/looks/smoke.webp');
    if (smoke) { ctx.save(); ctx.globalAlpha = .6; ctx.drawImage(smoke, -120, 160, 1320, 1320); ctx.restore(); }
    ctx.textBaseline = 'alphabetic';
    const logo = await img('/icons/hub.webp');
    if (logo) ctx.drawImage(logo, 72, 92, 84, 84);
    ctx.fillStyle = '#FBF4F9'; ctx.font = `700 40px ${UNB}`; ctx.fillText('Hookah Hub', 176, 148);
    ctx.fillStyle = '#D6C6D6'; ctx.font = `700 42px ${MAN}`; ctx.fillText(kicker, 72, 290);
    ctx.fillStyle = '#FBF4F9'; ctx.letterSpacing = '-5px';
    const size = Math.min(...title.map((t) => fit(ctx, t, W - 144, 118, `700 $px ${UNB}`)));
    ctx.font = `700 ${size}px ${UNB}`; title.forEach((t, i) => ctx.fillText(t, 68, 290 + size * 1.12 * (i + 1)));
    ctx.letterSpacing = '0px';
    await drawBowl(ctx, 330, 640, 800, segs);
    const who = crew && await img(`/crew/${crew}.webp`);
    if (who) { const w = 720, h = w * who.height / who.width; ctx.drawImage(who, -70, 1490 - h, w, h); }
    // плашка с числами
    ctx.fillStyle = '#17101D'; ctx.strokeStyle = 'rgba(255,225,245,.16)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(60, 1440, W - 120, 250, 56); ctx.fill(); ctx.stroke();
    const cw = (W - 120) / stats.length;
    stats.forEach(([n, l], i) => {
        const x = 60 + cw * i + 44, m = cw - 64;
        ctx.fillStyle = i ? '#FBF4F9' : '#C8F04B'; ctx.letterSpacing = '-3px'; fit(ctx, String(n), m, 76, `700 $px ${UNB}`); ctx.fillText(String(n), x, 1566); ctx.letterSpacing = '0px';
        ctx.fillStyle = '#D6C6D6'; fit(ctx, l, m, 34, `700 $px ${MAN}`); ctx.fillText(l, x, 1628);
    });
    ctx.fillStyle = '#D6C6D6'; ctx.font = `700 36px ${MAN}`; ctx.textAlign = 'center'; ctx.fillText(foot, W / 2, 1790);
    return new Promise((r) => c.toBlob(r, 'image/png'));
}

/** Системное меню «Поделиться» с картинкой, а где его нет — скачивание */
export async function shareStory(opts, name) {
    const blob = await makeStory(opts), file = new File([blob], `${name}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); } catch (e) { if (e?.name !== 'AbortError') throw e; } return; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: file.name });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Картинка сохранена');
}
