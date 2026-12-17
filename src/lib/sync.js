/* Полка, список покупок, дневник, идеи и битвы — в аккаунте (RPC hh_state_*, миграция 20261218).
   Хранилища по-прежнему работают с localStorage и ничего не ждут от сети. Здесь — трёхстороннее слияние по элементам:
   база (что было при прошлой синхронизации) ↔ устройство ↔ сервер. Меняли с двух сторон разное — останется всё.
     hh-sync — { user, rev: { ключ: версия }, base: { ключ: { id: отпечаток } } } */
import { supabase, DEMO } from './supabase.js';
import { state, subscribe, beforeSignOut } from './store.js';
import { quietly } from './bus.js';

const META = 'hh-sync';
const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const arr = (k) => { const v = get(k, []); return Array.isArray(v) ? v : []; };

/* Каждое хранилище ↔ Map(id → значение) */
const STORES = {
    shelf: {
        read: () => { const info = get('hh-shelf-info', {}); return new Map(arr('hh-shelf').map((id) => [String(id), info[id] || {}])); },
        write: (m) => set('hh-shelf-info', Object.fromEntries(m)) && set('hh-shelf', [...m.keys()]),
    },
    shop: { read: () => new Map(arr('hh-shop').map((x) => [`${x.b || ''}|${x.n}`, x])), write: (m) => set('hh-shop', [...m.values()]) },
    journal: { read: () => new Map(arr('hh-journal').map((x) => [x.id, x])), write: (m) => set('hh-journal', byDate([...m.values()]).slice(0, 300)) },
    ideas: { read: () => new Map(arr('hh-ideas').map((x) => [x.id, x])), write: (m) => set('hh-ideas', byDate([...m.values()]).slice(0, 60)) },
    battle: { read: () => new Map(Object.entries(get('hh-battle', {}))), write: (m) => set('hh-battle', Object.fromEntries(m)) },
};
const byDate = (l) => l.sort((a, b) => String(b.at).localeCompare(String(a.at)));

// jsonb меняет порядок ключей, поэтому сравниваем в каноническом виде
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join()}]` : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join()}}` : JSON.stringify(v) ?? 'null');
const print = (v) => { if (v === undefined) return undefined; let h = 5381; for (const c of canon(v)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); };

/** base — { id: отпечаток }. Изменили и там и тут: правка важнее удаления, из двух правок — сделанная на этом устройстве */
export function merge(base, local, remote, first = false) {
    const out = new Map();
    for (const id of new Set([...local.keys(), ...remote.keys()])) {
        const l = local.get(id), r = remote.get(id), pl = print(l), pr = print(r), pb = base[id];
        const v = pl === pr || pr === pb ? l : pl === pb ? r : l === undefined ? r : r === undefined ? l : first ? r : l;
        if (v !== undefined) out.set(id, v);
    }
    return out;
}
const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.has(k) && print(v) === print(b.get(k)));

let running = null, again = false, off = false, last = 0;
/** 'off' — вход не выполнен или база ещё без миграции, 'ok', 'wait', 'err' */
export const syncInfo = { status: 'off', at: 0 };
const tell = (status) => { syncInfo.status = status; if (status === 'ok') syncInfo.at = Date.now(); window.dispatchEvent(new Event('hh-sync-status')); };

async function run() {
    const uid = state.user?.id;
    if (DEMO || !uid || off) return;
    tell('wait');
    let meta = get(META, null);
    // другой человек на этом же устройстве: чужую полку ему не подмешиваем
    // (но то, что добавили уже после его выхода, — ничьё, забираем)
    const other = !!meta?.user && meta.user !== uid, past = other ? meta.base : {};
    if (!meta || other) meta = { user: uid, rev: {}, base: {} };
    const { data, error } = await supabase.rpc('hh_state_get');
    if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') { off = true; tell('off'); return; }
        throw error;
    }
    const touched = [];
    for (const [key, st] of Object.entries(STORES)) {
        let remote = new Map(data[key]?.data || []), rev = data[key]?.rev || 0;
        for (let i = 0; i < 4; i++) {
            if (state.user?.id !== uid) return;
            const local = other && !i ? new Map([...st.read()].filter(([k]) => !(k in (past[key] || {})))) : st.read(), first = !meta.base[key];
            const m = merge(meta.base[key] || {}, local, remote, first);
            if (other || !same(m, local)) { quietly(() => st.write(m)); touched.push(key); }
            const now = st.read();
            if (!same(now, remote)) {
                const { data: r, error: e } = await supabase.rpc('hh_state_put', { p_key: key, p_data: [...now], p_rev: rev });
                if (e) throw e;
                if (!r.ok) { remote = new Map(r.data || []); rev = r.rev; continue; }
                rev = r.rev;
            }
            meta.base[key] = Object.fromEntries([...now].map(([k, v]) => [k, print(v)]));
            meta.rev[key] = rev;
            break;
        }
    }
    meta.user = uid;
    set(META, meta);
    last = Date.now();
    tell('ok');
    if (touched.length) window.dispatchEvent(new CustomEvent('hh-synced', { detail: touched }));
}

export function syncNow() {
    if (running) { again = true; return running; }
    running = run().catch((e) => { console.warn('sync', e); tell('err'); }).finally(() => { running = null; if (again) { again = false; syncNow(); } });
    return running;
}

export function initSync(onReady) {
    if (DEMO) return;
    let timer = null, user = null;
    window.addEventListener('hh-store', () => { clearTimeout(timer); timer = setTimeout(syncNow, 1500); });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') { if (timer) { clearTimeout(timer); timer = null; syncNow(); } }
        else if (Date.now() - last > 30000) syncNow();
    });
    window.addEventListener('online', () => syncNow());
    beforeSignOut(() => Promise.race([syncNow(), new Promise((r) => setTimeout(r, 3000))]));
    const check = () => { const id = state.user?.id || null; if (id === user) return; user = id; if (id) syncNow().then(() => onReady?.()); else tell('off'); };
    subscribe(check); check();
}
