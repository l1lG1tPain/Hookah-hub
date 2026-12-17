// Миксы, которые придумали персонажи. Хранятся на устройстве (hh-ideas), id начинается с «i-».
// В каталог идея попадает, только если человек сам создаст по ней микс.
//   { id, at, crew, name, quote, scheme, tags, want, src, ing: [{ id, tobacco, brand, percent, role, tags }],
//     score?, sent?, votes?, avg?, pub? (id в каталоге), mix? (свой микс по идее), base? (id исходного микса у «повторить, но…») }
import { getMix } from './api.js';
import { changed } from './bus.js';

const KEY = 'hh-ideas', MAX = 60;
export const ideas = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
const save = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, MAX))); changed(); } catch { /* память заполнена */ } };
export const isIdea = (id) => String(id || '').startsWith('i-');
export const getIdea = (id) => ideas().find((x) => x.id === id) || null;
export function addIdea(x) { const i = { id: `i-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, at: new Date().toISOString(), ...x }; save([i, ...ideas()]); return i; }
export function patchIdea(id, p) { save(ideas().map((x) => (x.id === id ? { ...x, ...p } : x))); }

/** Идея в виде обычного микса: для чаши, «Забить» и экрана кальянщику */
export const asMix = (x) => ({ type: 'mix', id: x.id, name: x.name, tags: x.tags, description: '', votes: 0, avg_score: null, cover_url: null, ingredients: x.ing });
export const loadMix = async (id) => { if (!isIdea(id)) return getMix(id); const x = getIdea(id); return x && asMix(x); };
