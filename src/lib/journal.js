// Дневник сессий. Хранится на устройстве: [{ id, mix, name, at, min, score, notes: [], ing }]
import { changed } from './bus.js';
const KEY = 'hh-journal', MAX = 300;
export const journal = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
const save = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); changed(); } catch { /* память заполнена */ } };
export function addSession(x) { save([{ id: Date.now().toString(36), at: new Date().toISOString(), ...x }, ...journal()]); }
export function removeSession(id) { save(journal().filter((x) => x.id !== id)); }
