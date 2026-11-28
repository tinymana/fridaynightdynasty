import { describe, expect, it } from 'vitest';
import { COUNTED, MemoryStore, createApi } from '@fnd/online';

describe('anonymous play counts', () => {
  it('adds one to a tally for a known event, without a sign-in, and refuses anything else', async () => {
    const store = new MemoryStore();
    const api = createApi(store, () => 1);
    const call = async (body: Record<string, unknown>) => (await api(body)).data as { ok: boolean; error?: { code: string } };
    for (const e of COUNTED) expect((await call({ action: 'count', event: e })).ok).toBe(true);
    await call({ action: 'count', event: 'open' });
    expect(store.counts.get('open')).toBe(2);
    expect(store.counts.get('first_call')).toBe(1);
    for (const bad of ['nonsense', '', 7, null, 'open; drop table', 'OPEN']) expect((await call({ action: 'count', event: bad })).ok).toBe(false);
    // Only the tallies were touched: no coach, no session, no room.
    expect(store.coaches.size + store.sessions.size + store.rooms.size).toBe(0);
    expect([...store.counts.keys()].sort()).toEqual([...COUNTED].sort());
  });
});
