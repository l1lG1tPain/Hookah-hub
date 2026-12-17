// Сигнал «локальные данные изменились» — чтобы хранилища не знали о синхронизации (sync.js)
let muted = false;
export const changed = () => { if (!muted) window.dispatchEvent(new Event('hh-store')); };
export function quietly(fn) { muted = true; try { return fn(); } finally { muted = false; } }
