// «Я попробовал»: оценка придуманного микса уходит в общую копилку (hh_idea_rate). Три удачные пробы — и микс в каталоге.
import { rateIdea } from './api.js';
import { state } from './store.js';
import { ideas, patchIdea, getIdea } from './ideas.js';

export const NEED = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;
/** Доработанные вручную составы (base) и табаки вне каталога в общую копилку не идут */
export const canSend = (x) => !x.base && x.ing.every((i) => UUID.test(String(i.id)) || /^t\d+$/.test(String(i.id)));

export async function scoreIdea(id, score) {
    patchIdea(id, { score, sent: false });
    const x = getIdea(id);
    if (!x || !state.user || !canSend(x)) return x;
    try {
        const r = await rateIdea(x, score);
        patchIdea(id, { sent: true, votes: r.votes, avg: r.avg, pub: r.mix_id || null });
    } catch (e) { console.warn('idea', e); }
    return getIdea(id);
}
/** Пробы, сделанные до входа или без связи */
export async function sendPending() {
    for (const x of ideas().filter((i) => i.score && i.sent === false && canSend(i)).slice(0, 5)) await scoreIdea(x.id, x.score);
}
