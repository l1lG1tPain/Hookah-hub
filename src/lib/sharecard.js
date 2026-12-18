/* Картинка-карточка для шаринга (canvas → PNG) */
import { fmtScore } from './ui.js';
import { hasRating } from './rating.js';
import { drawQr } from './qr.js';
import { segments } from './looks.js';

const W = 1080, H = 1440;
const css = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;

const tone = (n, d) => css('--card-' + n, css('--' + n, d));

function loadImg(src) {
    return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.crossOrigin = 'anonymous'; i.src = src; });
}
function wrap(ctx, text, x, y, maxW, lh, maxLines) {
    const words = String(text).split(' '); let line = ''; const lines = [];
    for (const w of words) {
        const t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
    }
    lines.push(line);
    lines.slice(0, maxLines).forEach((l, i) => ctx.fillText(i === maxLines - 1 && lines.length > maxLines ? l.replace(/.?$/, '…') : l, x, y + i * lh));
    return Math.min(lines.length, maxLines);
}
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

/* Градиент и свечения: цвета берутся из темы, значения по умолчанию — Old (Ember Lounge) */
function paintBg(ctx, h, glowY) {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, css('--card-bg-1', '#2a1710')); bg.addColorStop(1, css('--card-bg-2', '#120d0a'));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, h);
    const spot = (x, y, rgb, alpha) => {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 700);
        g.addColorStop(0, `rgba(${rgb},${alpha})`); g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
    };
    spot(W * .85, h * glowY, css('--card-glow', '255,122,61'), .38);
    const second = css('--card-glow-2', '');
    if (second) spot(W * .05, h * .92, second, .18);
}

async function paintBackdrop(ctx) {
    paintBg(ctx, H, .08);

    const shark = await loadImg('/icons/shark.webp');
    if (shark) {
        // у картинки жёсткий нижний край — плавно растворяем его
        const o = Object.assign(document.createElement('canvas'), { width: 230, height: 230 }), oc = o.getContext('2d');
        oc.drawImage(shark, 0, 0, 230, 230);
        const g = oc.createLinearGradient(0, 0, 0, 230); g.addColorStop(0.72, '#000'); g.addColorStop(1, 'transparent');
        oc.globalCompositeOperation = 'destination-in'; oc.fillStyle = g; oc.fillRect(0, 0, 230, 230);
        ctx.drawImage(o, W - 300, 50);
    }
}

const PNG = (c) => new Promise((r) => c.toBlob(r, 'image/png'));

/* Подвал: QR (если есть url) + «Hookah Hub» */
async function paintFooter(ctx, url, accent) {
    const qrSize = 210, qy = H - 70 - qrSize;
    let tx = 80;
    if (url) {
        drawQr(ctx, 80, qy, qrSize, url, await loadImg('/icons/hub.webp'));
        tx = 80 + qrSize + 36;
    }
    ctx.textAlign = 'left'; ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.font = '800 48px "Unbounded Variable", sans-serif';
    ctx.fillText('Hookah', tx, qy + 78);
    ctx.fillStyle = accent; ctx.fillText('Hub', tx + ctx.measureText('Hookah ').width, qy + 78);
    ctx.fillStyle = css('--card-muted', '#b9a595'); ctx.font = '600 30px "Manrope Variable", sans-serif';
    ctx.fillText(url ? 'Наведите камеру, чтобы открыть' : 'hookahhub.netlify.app', tx, qy + 128);
    ctx.fillText('hookahhub.netlify.app', tx, qy + 172);
}

/* Карточка личной страницы: аватар, имя, @ник, статистика и крупный QR */
export async function makeProfileCard(a, url, stats = '') {
    await document.fonts?.ready;
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = c.getContext('2d');
    const accent = tone('accent', '#ff7a3d'), accent2 = tone('accent-2', '#ffb547');
    await paintBackdrop(ctx);
    ctx.textBaseline = 'alphabetic';

    const R = 90, cx = 80 + R, cy = 130 + R;
    const img = a.avatar_url ? await loadImg(a.avatar_url) : null;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    if (img) ctx.drawImage(img, cx - R, cy - R, R * 2, R * 2);
    else {
        const g = ctx.createLinearGradient(0, cy - R, 0, cy + R); g.addColorStop(0, accent2); g.addColorStop(1, accent);
        ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        ctx.fillStyle = css('--card-ink', '#1d0f06'); ctx.font = '800 96px "Unbounded Variable", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText((a.name || '?').trim().slice(0, 1).toUpperCase(), cx, cy + 34); ctx.textAlign = 'left';
    }
    ctx.restore();
    ctx.strokeStyle = accent; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = accent2; ctx.font = '700 34px "Manrope Variable", sans-serif';
    ctx.fillText('АВТОР МИКСОВ', 80, 400);
    ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.font = '800 76px "Unbounded Variable", sans-serif';
    const n = wrap(ctx, a.name, 80, 490, W - 160, 90, 2);
    let y = 490 + n * 90 - 20;
    if (a.handle) { ctx.fillStyle = accent; ctx.font = '700 46px "Manrope Variable", sans-serif'; ctx.fillText('@' + a.handle, 80, y + 50); y += 60; }
    if (stats) { ctx.fillStyle = css('--card-muted', '#b9a595'); ctx.font = '600 38px "Manrope Variable", sans-serif'; ctx.fillText(stats, 80, y + 50); }

    const qs = 520, qx = (W - qs) / 2, qy = 760;
    drawQr(ctx, qx, qy, qs, url, await loadImg('/icons/hub.webp'));
    ctx.textAlign = 'center'; ctx.fillStyle = css('--card-text-2', '#d8c7b8'); ctx.font = '600 34px "Manrope Variable", sans-serif';
    ctx.fillText('Отсканируйте — все миксы автора', W / 2, qy + qs + 60);
    ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.font = '800 44px "Unbounded Variable", sans-serif';
    const w1 = ctx.measureText('Hookah ').width, w2 = ctx.measureText('Hub').width, bx = (W - w1 - w2) / 2;
    ctx.textAlign = 'left'; ctx.fillText('Hookah', bx, H - 70);
    ctx.fillStyle = accent; ctx.fillText('Hub', bx + w1, H - 70);
    return PNG(c);
}

/* «QR на стол»: название заведения, призыв и крупный QR. W×H задаёт формат (1080×1440 или A6 1240×1748). */
export async function makeTableCard(v, url, { w = W, h = H } = {}) {
    await document.fonts?.ready;
    const k = w / W;
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = c.getContext('2d');
    ctx.scale(k, k);
    const hh = h / k; // высота в «логических» координатах шаблона
    const accent = tone('accent', '#ff7a3d'), accent2 = tone('accent-2', '#ffb547');
    paintBg(ctx, hh, .06);
    ctx.textBaseline = 'alphabetic';

    // лого заведения (круг) или инициал
    const R = 80, cx = W / 2, cy = 150 + R;
    const img = v.logo_url ? await loadImg(v.logo_url) : null;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
    if (img) ctx.drawImage(img, cx - R, cy - R, R * 2, R * 2);
    else {
        const g = ctx.createLinearGradient(0, cy - R, 0, cy + R); g.addColorStop(0, accent2); g.addColorStop(1, accent);
        ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
        ctx.fillStyle = css('--card-ink', '#1d0f06'); ctx.font = '800 84px "Unbounded Variable", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText((v.name || '?').trim().slice(0, 1).toUpperCase(), cx, cy + 30);
    }
    ctx.restore();
    ctx.strokeStyle = accent; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, Math.PI * 2); ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.font = '800 72px "Unbounded Variable", sans-serif';
    const n = wrapCenter(ctx, v.name, W / 2, 400, W - 160, 86, 2);
    let y = 400 + n * 86 - 10;
    if (v.city) { ctx.fillStyle = accent2; ctx.font = '700 38px "Manrope Variable", sans-serif'; ctx.fillText(v.city.toUpperCase(), W / 2, y + 40); y += 50; }

    const qs = 560, qx = (W - qs) / 2, qy = Math.max(y + 60, hh - 70 - 180 - qs - 90);
    drawQr(ctx, qx, qy, qs, url, await loadImg('/icons/hub.webp'));
    ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.font = '800 46px "Unbounded Variable", sans-serif';
    ctx.fillText('Сканируй — меню миксов', W / 2, qy + qs + 78);
    ctx.fillStyle = css('--card-text-2', '#d8c7b8'); ctx.font = '600 38px "Manrope Variable", sans-serif';
    ctx.fillText('и оценки', W / 2, qy + qs + 130);

    ctx.font = '800 40px "Unbounded Variable", sans-serif'; ctx.textAlign = 'left';
    const w1 = ctx.measureText('Hookah ').width, w2 = ctx.measureText('Hub').width, bx = (W - w1 - w2) / 2;
    ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.fillText('Hookah', bx, hh - 60);
    ctx.fillStyle = accent; ctx.fillText('Hub', bx + w1, hh - 60);
    return PNG(c);
}

function wrapCenter(ctx, text, x, y, maxW, lh, maxLines) { return wrap(ctx, text, x, y, maxW, lh, maxLines); }

export async function makeShareCard(x, type, url) {
    await document.fonts?.ready;
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = c.getContext('2d');
    const accent = tone('accent', '#ff7a3d'), accent2 = tone('accent-2', '#ffb547');

    await paintBackdrop(ctx);

    ctx.textBaseline = 'alphabetic'; ctx.fillStyle = accent2;
    ctx.font = '700 34px "Manrope Variable", sans-serif';
    ctx.fillText((type === 'mix' ? 'МИКС' : 'ТАБАК') + (x.brand_name ? ' · ' + x.brand_name.toUpperCase() : ''), 80, 150);

    ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.font = '800 80px "Unbounded Variable", sans-serif';
    const n = wrap(ctx, x.name, 80, 270, W - 160, 96, 2);

    let y = 270 + n * 96 + 20;
    if (hasRating(x)) {
        ctx.fillStyle = accent; ctx.font = '800 120px "Unbounded Variable", sans-serif';
        ctx.fillText(fmtScore(x.avg_score), 80, y + 110);
        const w = ctx.measureText(fmtScore(x.avg_score)).width;
        ctx.fillStyle = css('--card-muted', '#b9a595'); ctx.font = '600 40px "Manrope Variable", sans-serif';
        ctx.fillText('/ 5 · ' + x.votes + ' оц.', 80 + w + 24, y + 108);
        y += 170;
    }

    if (x.ingredients?.length) {
        const cols = segments(x.ingredients).map(([c]) => c);
        // полоска состава
        let px = 80; const bw = W - 160;
        x.ingredients.forEach((ing, i) => {
            const w = bw * (ing.percent / 100);
            ctx.fillStyle = cols[i % 6]; rr(ctx, px, y, Math.max(w - 6, 6), 22, 11); ctx.fill(); px += w;
        });
        y += 80;
        x.ingredients.slice(0, 6).forEach((ing, i) => {
            ctx.fillStyle = cols[i % 6]; ctx.beginPath(); ctx.arc(94, y - 12, 12, 0, 7); ctx.fill();
            ctx.fillStyle = css('--card-text', '#fff6ee'); ctx.font = '700 40px "Manrope Variable", sans-serif';
            const label = (ing.brand ? ing.brand + ' ' : '') + (ing.tobacco || ing.custom_title || '');
            let t = label; while (ctx.measureText(t).width > 640 && t.length > 4) t = t.slice(0, -2);
            ctx.fillText(t === label ? t : t + '…', 126, y);
            ctx.fillStyle = css('--card-muted', '#b9a595'); ctx.textAlign = 'right'; ctx.fillText(ing.percent + '%', W - 80, y); ctx.textAlign = 'left';
            y += 66;
        });
    } else if (x.description) {
        ctx.fillStyle = css('--card-text-2', '#d8c7b8'); ctx.font = '500 44px "Manrope Variable", sans-serif';
        wrap(ctx, x.description, 80, y + 30, W - 160, 62, 6);
    }

    // QR на страницу микса/табака + подпись
    await paintFooter(ctx, url, accent);

    return PNG(c);
}

/* осветляем тёмный цвет вкуса, чтобы подпись читалась на тёмном фоне */
function light(hex) {
    const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), l = (0.299 * v[0] + 0.587 * v[1] + 0.114 * v[2]) / 255, k = l < .62 ? .62 - l + .1 : 0;
    return '#' + v.map((c) => Math.round(c + (255 - c) * Math.min(.7, k * 1.3)).toString(16).padStart(2, '0')).join('');
}

/* Список покупок: крупные бренд и название, граммы справа, цвет вкуса слева. Высота растёт с длиной списка */
export async function makeShopCard(list, url = '') {
    await document.fonts?.ready;
    const { tobaccoColor } = await import('./looks.js');
    const MAX = 12, shown = list.slice(0, MAX), more = list.length - shown.length;
    const ROW = 128, GAP = 14, TOP = 400, FOOT = 330;
    const h = Math.max(H, TOP + shown.length * (ROW + GAP) + (more > 0 ? 80 : 0) + FOOT);
    const c = Object.assign(document.createElement('canvas'), { width: W, height: h });
    const ctx = c.getContext('2d');
    const accent = tone('accent', '#ff7a3d'), accent2 = tone('accent-2', '#ffb547');
    const text = css('--card-text', '#fff6ee'), muted = css('--card-muted', '#b9a595'), text2 = css('--card-text-2', '#d8c7b8');
    paintBg(ctx, h, .06);
    ctx.textBaseline = 'alphabetic';

    const total = list.reduce((s, x) => s + (Number(x.g) || 0), 0);
    ctx.fillStyle = text; ctx.font = '800 72px "Unbounded Variable", sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('Список', 80, 160); ctx.fillStyle = accent; ctx.fillText('покупок', 80, 248);
    ctx.fillStyle = text2; ctx.font = '700 38px "Manrope Variable", sans-serif';
    const n = list.length, word = n % 10 === 1 && n % 100 !== 11 ? 'позиция' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'позиции' : 'позиций';
    ctx.fillText(`${n} ${word} · ${new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}`, 80, 312);
    if (total) {
        ctx.textAlign = 'right'; ctx.fillStyle = accent2; ctx.font = '800 120px "Unbounded Variable", sans-serif';
        const unit = ' г'; ctx.font = '600 52px "Unbounded Variable", sans-serif'; const uw = ctx.measureText(unit).width;
        ctx.fillStyle = muted; ctx.fillText(unit, W - 80, 250);
        ctx.font = '800 120px "Unbounded Variable", sans-serif'; ctx.fillStyle = accent2; ctx.fillText(String(total), W - 80 - uw, 250);
        ctx.font = '700 32px "Manrope Variable", sans-serif'; ctx.fillStyle = muted; ctx.fillText('всего', W - 80, 312);
        ctx.textAlign = 'left';
    }

    shown.forEach((x, i) => {
        const y = TOP + i * (ROW + GAP), col = tobaccoColor({ name: x.n });
        const g = ctx.createLinearGradient(80, y, W - 80, y + ROW);
        g.addColorStop(0, col + '55'); g.addColorStop(0.55, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(255,255,255,.04)');
        rr(ctx, 80, y, W - 160, ROW, 36); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 2; ctx.stroke();
        rr(ctx, 104, y + 24, 20, ROW - 48, 10); ctx.fillStyle = col; ctx.fill();

        const gx = x.g ? 200 : 0;
        const maxW = W - 160 - 70 - 24 - gx - 50;
        ctx.fillStyle = text; let fs = 44; ctx.font = `800 ${fs}px "Manrope Variable", sans-serif`;
        while (ctx.measureText(x.n).width > maxW && fs > 36) { fs -= 2; ctx.font = `800 ${fs}px "Manrope Variable", sans-serif`; }
        const two = ctx.measureText(x.n).width > maxW;
        if (two) { ctx.font = '800 34px "Manrope Variable", sans-serif'; wrap(ctx, x.n, 150, y + 42, maxW, 36, 2); }
        else ctx.fillText(x.n, 150, y + (x.b ? 62 : 78));
        if (x.b) { ctx.fillStyle = light(col); ctx.font = '800 32px "Manrope Variable", sans-serif'; ctx.fillText(x.b.slice(0, 30), 150, y + (two ? 118 : 106)); }
        if (x.g) {
            ctx.textAlign = 'right'; ctx.font = '600 28px "Unbounded Variable", sans-serif'; const gw = ctx.measureText(' г').width;
            ctx.fillStyle = muted; ctx.fillText(' г', W - 120, y + 80);
            ctx.font = '700 52px "Unbounded Variable", sans-serif'; ctx.fillStyle = text; ctx.fillText(String(x.g).replace('.', ','), W - 120 - gw, y + 80);
            ctx.textAlign = 'left';
        }
    });
    if (more > 0) { ctx.fillStyle = muted; ctx.font = '700 36px "Manrope Variable", sans-serif'; ctx.fillText(`и ещё ${more}…`, 80, TOP + shown.length * (ROW + GAP) + 44); }

    /* подвал */
    const qs = 190, qy = h - 60 - qs;
    let tx = 80;
    if (url) { drawQr(ctx, 80, qy, qs, url, await loadImg('/icons/hub.webp')); tx = 80 + qs + 36; }
    ctx.fillStyle = text; ctx.font = '800 46px "Unbounded Variable", sans-serif';
    ctx.fillText('Hookah', tx, qy + 74); ctx.fillStyle = accent; ctx.fillText('Hub', tx + ctx.measureText('Hookah ').width, qy + 74);
    ctx.fillStyle = muted; ctx.font = '600 30px "Manrope Variable", sans-serif';
    ctx.fillText('Миксы и табаки с оценками', tx, qy + 122); ctx.fillText('hookahhub.netlify.app', tx, qy + 164);
    return PNG(c);
}
