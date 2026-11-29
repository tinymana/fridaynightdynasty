import { describe, expect, it } from 'vitest';
import {
  banners, createDynasty, extraMatch, loadDynasty, nationalOf, nationalPoll, nextSeason, playWeek, recordExtra, seasonOver, showcaseOf, simulateExtra, type Dynasty,
} from '@fnd/league';

const season = (d: Dynasty): Dynasty => { while (!seasonOver(d)) d = playWeek(d); return d; };

describe('the showcase game', () => {
  it('is against a school from another state, the same one every time, home one year and away the next', () => {
    const d = createDynasty('OH', 11, 3, { quarterMinutes: 4 });
    const g = showcaseOf(d);
    expect(g.state).not.toBe('OH');
    expect(showcaseOf(d)).toEqual(g);
    expect(g.home).toBe(true);
    const m = extraMatch(d, g);
    expect(m.user).toBe(0);
    expect(m.teams[0].name).toBe(d.league.schools[3]!.name);
    expect(m.teams[1].name).toBe(m.opponent.name);
    expect(m.teams[1].roster.length).toBeGreaterThan(30);
    expect(showcaseOf({ ...d, year: 2 }).home).toBe(false);
  });

  it('can be played by the coach before the league season, once', () => {
    const d = createDynasty('OH', 11, 3, { quarterMinutes: 4 });
    const played = recordExtra(d, 'showcase', 21, 14);
    expect(showcaseOf(played).score).toEqual([21, 14]);
    expect(() => recordExtra(played, 'showcase', 7, 0)).toThrow();
    // His result stands when the week is played.
    expect(showcaseOf(playWeek(played)).score).toEqual([21, 14]);
    expect(() => recordExtra(playWeek(d), 'showcase', 7, 0)).toThrow();
  });

  it('is played for a coach who skips it, the same way every time, and goes into the season\'s line', { timeout: 240_000 }, () => {
    const d = createDynasty('OH', 11, 3, { quarterMinutes: 4 });
    const a = playWeek(d);
    expect(showcaseOf(a).score).toBeDefined();
    expect(showcaseOf(playWeek(d)).score).toEqual(showcaseOf(a).score);
    const back = loadDynasty(JSON.parse(JSON.stringify(a)))!;
    expect(back.extras).toEqual(a.extras);
    const over = season(a);
    const y2 = nextSeason(over);
    expect(y2.extras).toBeUndefined();
    expect(['w', 'l', 't']).toContain(y2.history[0]!.showcase);
    // A league with friends has no games outside the league.
    expect(playWeek({ ...createDynasty('OH', 11, 3, { quarterMinutes: 4 }), shared: true, plans: [] }).extras).toBeUndefined();
  });
});

describe('the national poll', () => {
  it('ranks the followed teams and all eight league schools, and is the same every time', { timeout: 240_000 }, () => {
    const d = createDynasty('TX', 5, 0, { quarterMinutes: 4 });
    const pre = nationalPoll(d);
    expect(pre.length).toBe(49 * 2 + 8);
    expect(pre.map((r) => r.rank)).toEqual(pre.map((_, i) => i + 1));
    expect(pre.filter((r) => r.league >= 0).length).toBe(8);
    expect(pre.every((r) => r.record[0] === 0 && r.record[1] === 0)).toBe(true);
    expect(nationalPoll(d)).toEqual(pre);
    const mid = nationalPoll(playWeek(playWeek(d)));
    expect(mid.find((r) => r.league < 0)!.record[0] + mid.find((r) => r.league < 0)!.record[1]).toBe(2);
    // Winning moves a team up: the best record in the league outranks the worst.
    const done = season(d);
    const poll = nationalPoll(done);
    const mine = poll.filter((r) => r.league >= 0).sort((a, b) => a.rank - b.rank);
    expect(mine[0]!.record[0]).toBeGreaterThan(mine[mine.length - 1]!.record[0]);
    expect(poll[0]!.record[0]).toBeGreaterThanOrEqual(7);
  });
});

describe('the national championship and the banners', () => {
  it('invites only an unbeaten state champion, and the winner tops the poll and hangs a banner', { timeout: 240_000 }, () => {
    let d = season(createDynasty('TX', 5, 0, { quarterMinutes: 4 }));
    const h = d.history[0]!;
    // Whatever happened, make it the season in question: champions without a loss.
    d = { ...d, history: [{ ...h, champion: d.user, record: [9, 0, 0], place: 1 }] };
    const g = nationalOf(d)!;
    expect(g.kind).toBe('national');
    expect(g.state).not.toBe('TX');
    expect(nationalOf({ ...d, history: [{ ...h, champion: d.user, record: [8, 1, 0] }] })).toBeNull();
    expect(nationalOf({ ...d, history: [{ ...h, champion: (d.user + 1) % 8, record: [9, 0, 0] }] })).toBeNull();
    const won = recordExtra(d, 'national', 28, 20);
    const poll = nationalPoll(won);
    expect(poll[0]!.league).toBe(d.user);
    expect(poll[1]!.state).toBe(g.state);
    const lost = nationalPoll(recordExtra(d, 'national', 7, 20));
    expect(lost[0]!.league).toBe(-1);
    expect(lost[1]!.league).toBe(d.user);
    const y2 = nextSeason(won);
    expect(y2.history[0]!.national).toBe('w');
    expect(banners(y2).map((b) => b.kind)).toEqual(['national', 'state', 'unbeaten']);
    // An invitation he did not take up is played for him.
    expect(['w', 'l', 't']).toContain(nextSeason(d).history[0]!.national);
    expect(simulateExtra(d, 'national').extras!.find((x) => x.kind === 'national')!.score).toBeDefined();
    // Banners stay with the school: a coach who moves starts with bare rafters.
    expect(banners({ history: y2.history.map((x) => ({ ...x, school: 0 })), user: 4 })).toEqual([]);
  });
});
