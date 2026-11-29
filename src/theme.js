const KEY = 'hh-theme'; // 'auto' | 'dark' | 'light' | 'old-dark' | 'old-light'

// цвет системной панели под фон темы (1.1: dark/light — «Neon Lounge», old-* — прежний «Ember Lounge»)
const BAR = { dark: '#110a15', light: '#f8f0f6', 'old-dark': '#16110e', 'old-light': '#f5efe7' };

export function getTheme() {
    try { return localStorage.getItem(KEY) || 'dark'; } catch { return 'dark'; }
}

export function resolveTheme(t = getTheme()) {
    if (t === 'auto') return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return BAR[t] ? t : 'dark';
}

export function applyTheme(t = getTheme()) {
    const r = resolveTheme(t);
    document.documentElement.dataset.theme = r;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[r]);
}

export function setTheme(t) {
    try { localStorage.setItem(KEY, t); } catch {}
    applyTheme(t);
}

matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme());
