import { describe, expect, it } from 'vitest';
import type { DefDecision, OffDecision } from '@fnd/core';
import { REGULAR_WEEKS, leagueNews, loadDynasty, programOf, rivalries, weeklyPaper, type Dynasty } from '@fnd/league';
import { gameHash, replayGame } from '@fnd/match-sim';
import { MemoryStore, createApi, leagueTeams, type Career, type LeagueView, type RoomView } from '@fnd/online';

/** Dynasty with friends: a shared league where coaches run rival schools. */

type Reply = { ok: boolean; error?: { code: string; message: string }; room?: RoomView; league?: LeagueView; token?: string; career?: Career };
function world() {
  const store = new MemoryStore();
  let clock = 1_000_000;
  const api = createApi(store, () => clock);
  const call = async (body: Record<string, unknown>): Promise<Reply> => (await api(body)).data as Reply;
  const enter = async (name: string): Promise<string> => (await call({ action: 'enter', name, pin: '1234' })).token as string;
  return { store, call, enter, advance: (ms: number) => { clock += ms; } };
}
type World = ReturnType<typeof world>;

function callFor(v: RoomView): OffDecision | DefDecision {
  if (v.need.phase === 'kickoff') return { kind: 'kickoff', style: 'deep' };
  if (v.you !== v.need.offense) return { frontId: '43', callId: 'base' };
  if (v.need.phase === 'conversion') return { kind: 'patKick' };
  return { kind: 'play', playId: v.books[v.you][v.turn % 8] };
}

/** Plays a room to the end with whichever coaches are given, returning every public log entry. */
async function playOut(w: World, pin: string, tokens: string[]): Promise<{ view: RoomView; log: unknown[] }> {
  const log: unknown[] = [];
  let view = (await w.call({ action: 'game', token: tokens[0], pin, have: 0 })).room!;
  log.push(...view.log);
  for (let i = 0; i < 600 && view.state !== 'done'; i++) {
    for (const t of tokens) {
      const v = (await w.call({ action: 'game', token: t, pin, have: log.length })).room!;
      if (v.state === 'playing') await w.call({ action: 'call', token: t, pin, turn: v.turn, call: callFor(v) });
    }
    w.advance(1000);
    view = (await w.call({ action: 'game', token: tokens[0], pin, have: log.length })).room!;
    log.push(...view.log);
  }
  return { view, log };
}

/** A league with three coaches: A (school 0) and B (school 7) meet in week 1; C (school 1) plays an AI school. */
async function league(quarterMinutes = 4) {
  const w = world();
  const [a, b, c] = [await w.enter('COACH A'), await w.enter('COACH B'), await w.enter('COACH C')];
  const made = (await w.call({ action: 'leagueCreate', token: a, state: 'TX', setup: { quarterMinutes }, school: 0 })).league!;
  const code = made.code;
  expect((await w.call({ action: 'leagueClaim', token: b, code, school: 7 })).league!.you).toBe(7);
  expect((await w.call({ action: 'leagueClaim', token: c, code, school: 1 })).league!.you).toBe(1);
  return { w, a, b, c, code };
}
const poll = async (w: World, token: string, code: string, times = 1): Promise<LeagueView> => {
  let v!: LeagueView;
  for (let i = 0; i < times; i++) v = (await w.call({ action: 'league', token, code })).league!;
  return v;
};

describe('gathering a league', () => {
  it('makes a league with a five-letter code, eight schools and a commissioner', async () => {
    const w = world();
    const a = await w.enter('COACH A');
    const v = (await w.call({ action: 'leagueCreate', token: a, state: 'OH', setup: { quarterMinutes: 6 } })).league!;
    expect(v.code).toMatch(/^[A-Z]{5}$/);
    expect(v.schools.length).toBe(8);
    expect(v.state).toBe('lobby');
    expect(v.isCommissioner).toBe(true);
    expect(v.you).toBe(-1);
    expect(v.quarterMinutes).toBe(6);
    expect((await w.call({ action: 'leagueCreate', token: a, state: 'ZZ' })).error!.code).toBe('bad_request');
    expect((await w.call({ action: 'league', token: a, code: 'QQQQQ' })).error!.code).toBe('no_league');
    expect((await w.call({ action: 'league', token: 'nope', code: v.code })).error!.code).toBe('signed_out');
  });
  it('one coach per school; a coach can move before the season starts but not after', async () => {
    const { w, a, b, c, code } = await league();
    expect((await w.call({ action: 'leagueClaim', token: b, code, school: 0 })).error!.code).toBe('taken');
    const moved = (await w.call({ action: 'leagueClaim', token: c, code, school: 3 })).league!;
    expect(moved.schools[1].coach).toBeNull();
    expect(moved.schools[3].coach).toBe('COACH C');
    expect((await w.call({ action: 'leagueStart', token: b, code })).error!.code).toBe('not_host');
    expect((await w.call({ action: 'leagueStart', token: a, code })).league!.state).toBe('season');
    expect((await w.call({ action: 'leagueClaim', token: c, code, school: 4 })).error!.code).toBe('in_progress');
  });
});

describe('the league office', () => {
  it('a coach can join after the season starts by taking over a school the AI runs', async () => {
    const { w, a, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const d = await w.enter('COACH D');
    const e = await w.enter('COACH E');
    const before = (await w.call({ action: 'league', token: d, code })).league!;
    expect(before.you).toBe(-1);
    const free = before.schools.findIndex((s) => !s.coach);
    const joined = (await w.call({ action: 'leagueClaim', token: d, code, school: free })).league!;
    expect(joined.you).toBe(free);
    expect(joined.schools[free].coach).toBe('COACH D');
    // One school each, and nobody takes a school that has a coach.
    expect((await w.call({ action: 'leagueClaim', token: d, code, school: joined.schools.findIndex((s) => !s.coach) })).error!.code).toBe('in_progress');
    expect((await w.call({ action: 'leagueClaim', token: e, code, school: free })).error!.code).toBe('taken');
    // He plays this week's game unless the AI had already played it before he arrived.
    const sat = await w.call({ action: 'leaguePlay', token: d, code });
    const played = joined.games.find((g) => g.home === free || g.away === free)!.score !== null;
    if (played) expect(sat.error!.code).toBe('bad_request'); else expect(sat.room).toBeTruthy();
    // A school in the middle of a game cannot be taken until the game ends.
    const mine = joined.games.find((g) => g.home === joined.schools.findIndex((s) => s.coach === 'COACH C') || g.away === joined.schools.findIndex((s) => s.coach === 'COACH C'))!;
    const cSchool = joined.schools.findIndex((s) => s.coach === 'COACH C');
    const opp = mine.home === cSchool ? mine.away : mine.home;
    if (!joined.schools[opp].coach) {
      await w.call({ action: 'leaguePlay', token: c, code });
      expect((await w.call({ action: 'leagueClaim', token: e, code, school: opp })).error!.code).toBe('in_progress');
    }
  });

  it('a coach can leave, and the commissioner can remove a coach; the AI takes the school', async () => {
    const { w, a, b, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const v = (await w.call({ action: 'league', token: a, code })).league!;
    const bSchool = v.schools.findIndex((s) => s.coach === 'COACH B');
    const cSchool = v.schools.findIndex((s) => s.coach === 'COACH C');
    expect((await w.call({ action: 'leagueRemove', token: b, code, school: cSchool })).error!.code).toBe('not_host');
    expect((await w.call({ action: 'leagueRemove', token: a, code, school: v.you })).error!.code).toBe('bad_request');
    expect((await w.call({ action: 'leagueRemove', token: a, code, school: v.schools.findIndex((s) => !s.coach) })).error!.code).toBe('bad_request');
    // The commissioner is waiting in a game for a coach who never comes: removing him frees the game.
    expect((await w.call({ action: 'leaguePlay', token: a, code })).room!.state).toBe('lobby');
    const after = (await w.call({ action: 'leagueRemove', token: a, code, school: bSchool })).league!;
    expect(after.schools[bSchool].coach).toBeNull();
    const game = after.games.find((g) => g.home === v.you || g.away === v.you)!;
    expect(game.open).toBe(false);
    expect(game.human.filter(Boolean).length).toBe(1);
    expect((await w.call({ action: 'leaguePlay', token: a, code })).room!.state).not.toBe('lobby');
    expect((await w.call({ action: 'league', token: b, code })).league!.you).toBe(-1);
    // Leaving is the coach's own choice, once.
    expect((await w.call({ action: 'leagueLeave', token: c, code })).league!.schools[cSchool].coach).toBeNull();
    expect((await w.call({ action: 'leagueLeave', token: c, code })).error!.code).toBe('bad_request');
    // A removed coach can come back to a school the AI is running.
    expect((await w.call({ action: 'leagueClaim', token: b, code, school: cSchool })).league!.you).toBe(cSchool);
  });

  it('the commissioner can hand the league to another coach', async () => {
    const { w, a, b, code } = await league();
    const v = (await w.call({ action: 'league', token: a, code })).league!;
    const bSchool = v.schools.findIndex((s) => s.coach === 'COACH B');
    expect((await w.call({ action: 'leagueHandOver', token: b, code, school: v.you })).error!.code).toBe('not_host');
    expect((await w.call({ action: 'leagueHandOver', token: a, code, school: v.schools.findIndex((s) => !s.coach) })).error!.code).toBe('bad_request');
    expect((await w.call({ action: 'leagueHandOver', token: a, code, school: v.you })).error!.code).toBe('bad_request');
    const handed = (await w.call({ action: 'leagueHandOver', token: a, code, school: bSchool })).league!;
    expect(handed.isCommissioner).toBe(false);
    expect(handed.commissioner).toBe('COACH B');
    expect((await w.call({ action: 'leagueStart', token: a, code })).error!.code).toBe('not_host');
    expect((await w.call({ action: 'leagueStart', token: b, code })).league!.state).toBe('season');
  });
});

describe('a week with coaches in it', () => {
  it('a game between two coaches starts only when both sit down, and its result goes in the league and both careers', async () => {
    const { w, a, b, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const first = (await w.call({ action: 'leaguePlay', token: a, code })).room!;
    expect(first.state).toBe('lobby');
    expect(first.league!.home).toBe(0);
    expect(first.league!.away).toBe(7);
    expect(first.you).toBe(0);
    // Polling does not start it, and the league shows the game as open.
    w.advance(5000);
    expect((await w.call({ action: 'game', token: a, pin: first.pin })).room!.state).toBe('lobby');
    expect((await poll(w, b, code)).games.find((g) => g.home === 0)!.open).toBe(true);
    const second = (await w.call({ action: 'leaguePlay', token: b, code })).room!;
    expect(second.pin).toBe(first.pin);
    expect(second.state).toBe('playing');
    expect(second.you).toBe(1);
    expect(second.setup.quarterMinutes).toBe(4);

    const { view, log } = await playOut(w, first.pin, [a, b]);
    expect(view.state).toBe('done');
    // Each browser rebuilds the two schools from the league details in the room and lands on the server's result.
    const local = replayGame(view.seed, leagueTeams(view.league!), log as never, { books: view.books, setup: view.setup });
    expect(gameHash(local)).toBe(view.hash);
    expect(local.teams[0].name).toBe((await poll(w, a, code)).schools[0].name);

    const lv = await poll(w, a, code);
    expect(lv.games.find((g) => g.home === 0)!.score).toEqual(view.score);
    expect(lv.games.find((g) => g.home === 0)!.open).toBe(false);
    const ca = (await w.call({ action: 'profile', token: a })).career!;
    const cb = (await w.call({ action: 'profile', token: b })).career!;
    expect(ca.games).toBe(1);
    expect(cb.games).toBe(1);
    expect(ca.wins + cb.wins + ca.ties).toBe(1);
    // The game cannot be played twice.
    expect((await w.call({ action: 'leaguePlay', token: a, code })).error!.code).toBe('bad_request');
  });

  it('a coach who opened the game and walked away does not get an AI playing for him: it waits until both are there', async () => {
    const { w, a, b, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const first = (await w.call({ action: 'leaguePlay', token: a, code })).room!;
    w.advance(15_000);
    const second = (await w.call({ action: 'leaguePlay', token: b, code })).room!;
    expect(second.state).toBe('lobby');
    w.advance(1000);
    expect((await w.call({ action: 'game', token: b, pin: first.pin })).room!.state).toBe('lobby');
    // The first coach comes back: now both are here and it kicks off.
    expect((await w.call({ action: 'game', token: a, pin: first.pin })).room!.state).toBe('playing');
  });

  it('a game against an AI school starts at once, counts in the league, and stays out of the Hall of Fame', async () => {
    const { w, a, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const room = (await w.call({ action: 'leaguePlay', token: c, code })).room!;
    expect(room.state).toBe('playing');
    expect(room.coaches.filter(Boolean).length).toBe(2);
    expect(room.coaches).toContain('AI coach');
    const { view } = await playOut(w, room.pin, [c]);
    expect(view.state).toBe('done');
    const lv = await poll(w, c, code);
    const mine = lv.games.find((g) => g.home === 1 || g.away === 1)!;
    expect(mine.score).toEqual(view.score);
    expect((await w.call({ action: 'profile', token: c })).career!.games).toBe(0);
    expect(lv.record[0] + lv.record[1] + lv.record[2]).toBe(1);
  });

  it('the week waits for coaches, the AI games are played a step at a time, and then the week moves on', async () => {
    const { w, a, b, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    // Two games have no coach in them: polling plays them, one per check-in, and then waits.
    const afterOne = await poll(w, a, code);
    expect(afterOne.games.filter((g) => g.score).length).toBe(1);
    const waiting = await poll(w, a, code, 6);
    expect(waiting.week).toBe(0);
    expect(waiting.games.filter((g) => g.score).length).toBe(2);
    expect(waiting.games.filter((g) => !g.score).every((g) => g.human[0] || g.human[1])).toBe(true);

    const ab = (await w.call({ action: 'leaguePlay', token: a, code })).room!;
    await w.call({ action: 'leaguePlay', token: b, code });
    await playOut(w, ab.pin, [a, b]);
    expect((await poll(w, a, code, 3)).week).toBe(0);
    const cr = (await w.call({ action: 'leaguePlay', token: c, code })).room!;
    await playOut(w, cr.pin, [c]);
    const moved = await poll(w, a, code, 2);
    expect(moved.week).toBe(1);
    expect(moved.lastWeek.length).toBe(4);
    // The next week's AI games may already have begun.
    expect(moved.standings.reduce((n, r) => n + r.wins + r.losses + r.ties, 0)).toBeGreaterThanOrEqual(8);
  });

  it('only the commissioner can move a stuck week on; the AI then plays the missing games', async () => {
    const { w, a, b, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    expect((await w.call({ action: 'leagueForce', token: b, code })).error!.code).toBe('not_host');
    expect((await w.call({ action: 'leagueForce', token: a, code })).league!.forced).toBe(true);
    const v = await poll(w, b, code, 6);
    expect(v.week).toBe(1);
    expect(v.forced).toBe(false);
    // Forced games were not played by the coaches, so no career changes.
    expect((await w.call({ action: 'profile', token: a })).career!.games).toBe(0);
  });

  it('someone outside the league cannot sit down to a game, and nobody can post a score', async () => {
    const { w, a, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const d = await w.enter('COACH D');
    expect((await w.call({ action: 'leaguePlay', token: d, code })).error!.code).toBe('bad_request');
    const before = await poll(w, a, code, 4);
    await w.call({ action: 'league', token: a, code, score: [99, 0], results: [{ week: 0, home: 0, away: 7, score: [99, 0] }], week: 5 });
    const after = await poll(w, a, code);
    expect(after.week).toBe(before.week);
    expect(after.games.find((g) => g.home === 0)!.score).toBeNull();
  });
});

describe('a whole shared season', () => {
  it('runs seven weeks and a bracket, credits a coach who wins it exactly once, keeps a book of it all, and starts year two', { timeout: 300_000 }, async () => {
    const { w, a, b, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    let v = await poll(w, a, code);
    expect(v.bracket).toBe(true);
    // The book can be opened at any moment, a week half played included.
    await w.call({ action: 'leagueForce', token: a, code });
    await poll(w, a, code, 2);
    const half = ((await w.call({ action: 'leagueBook', token: a, code })) as unknown as { dynasty: Dynasty }).dynasty;
    expect(loadDynasty(JSON.parse(JSON.stringify(half)))).not.toBeNull();
    v = await poll(w, a, code, 7);
    // A playoff game between two AI schools plays itself; every other week needs the commissioner to move it on.
    for (let n = 0; n <= REGULAR_WEEKS + 1 && !v.over; n++) {
      const week = v.week;
      await w.call({ action: 'leagueForce', token: a, code });
      v = await poll(w, a, code, 7);
      expect(v.week).toBeGreaterThan(week);
    }
    expect(v.over).toBe(true);
    expect(v.week).toBe(REGULAR_WEEKS + 2);
    expect(v.history.length).toBe(1);
    expect(v.games).toEqual([]);
    // The league's book: every game's numbers, the records, the awards, the rivalries, the news and the paper.
    const raw = ((await w.call({ action: 'leagueBook', token: b, code })) as unknown as { dynasty: Dynasty }).dynasty;
    const book = loadDynasty(JSON.parse(JSON.stringify(raw)))!;
    expect(book).not.toBeNull();
    expect(book.shared).toBe(true);
    expect(book.results.length).toBe(REGULAR_WEEKS * 4 + 3);
    expect(book.user).toBe(v.schools.findIndex((x) => x.coach === 'COACH B'));
    expect(Object.keys(book.stats!.season).length).toBeGreaterThan(150);
    expect(book.awards!.length).toBe(1);
    expect(book.awards![0].player).not.toBeNull();
    expect(book.rivals!.reduce((n, r) => n + r.w[0] + r.w[1] + r.w[2], 0)).toBe(4);
    expect(rivalries(book).length).toBe(4);
    expect(leagueNews(book).length).toBeGreaterThan(5);
    expect(weeklyPaper(book)!.edition).toContain('Championship edition');
    expect((await w.call({ action: 'leagueBook', token: 'nope', code })).error!.code).toBe('signed_out');
    const champ = v.history[0].champion;
    // More polling by everyone must not credit the title again.
    for (const t of [a, b, c]) await poll(w, t, code, 3);
    const titles = await Promise.all([a, b, c].map(async (t) => (await w.call({ action: 'profile', token: t })).career!.championships));
    const holder = v.schools[champ].coach;
    expect(titles.reduce((x, y) => x + y, 0)).toBe(holder ? 1 : 0);
    if (holder) expect(titles[['COACH A', 'COACH B', 'COACH C'].indexOf(holder)]).toBe(1);
    expect((await w.call({ action: 'leagueNext', token: b, code })).error!.code).toBe('not_host');
    const y2 = (await w.call({ action: 'leagueNext', token: a, code })).league!;
    expect(y2.year).toBe(2);
    expect(y2.week).toBe(0);
    expect(y2.over).toBe(false);
    expect(y2.history.length).toBe(1);
    expect(y2.schools.map((s) => s.coach)).toEqual(v.schools.map((s) => s.coach));
  });

  it('a league that began before brackets finishes its year with first against second, then gets one', { timeout: 300_000 }, async () => {
    const { w, a, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    // As it was stored before: no bracket, no shared flag, no statistics.
    const stored = w.store.leagues.get(code)!;
    delete stored.dynasty.bracket;
    delete stored.dynasty.shared;
    let v = await poll(w, a, code);
    expect(v.bracket).toBe(false);
    for (let n = 0; n <= REGULAR_WEEKS + 1 && !v.over; n++) {
      await w.call({ action: 'leagueForce', token: a, code });
      v = await poll(w, a, code, 7);
    }
    expect(v.over).toBe(true);
    expect(v.week).toBe(REGULAR_WEEKS + 1);
    expect(w.store.leagues.get(code)!.dynasty.results.length).toBe(REGULAR_WEEKS * 4 + 1);
    expect(w.store.leagues.get(code)!.dynasty.awards!.length).toBe(1);
    const y2 = (await w.call({ action: 'leagueNext', token: a, code })).league!;
    expect(y2.bracket).toBe(true);
    expect(y2.year).toBe(2);
  });
});

describe('each coach runs his own program', () => {
  type BookReply = { ok: boolean; error?: { code: string; message: string }; dynasty?: Dynasty };
  const bookOf = async (w: World, token: string, code: string): Promise<Dynasty> => loadDynasty(JSON.parse(JSON.stringify(((await w.call({ action: 'leagueBook', token, code })) as unknown as BookReply).dynasty)))!;

  it('a coach calls a player up for his own school only, within the limit, and the game he plays uses it', async () => {
    const { w, a, b, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const before = await bookOf(w, b, code);
    expect(before.user).toBe(7);
    const jv = programOf(before, 7).filter((p) => p.squad === 'jv' && !p.out);
    const kid = jv.find((p) => p.pos === 'WR')!;
    const r = (await w.call({ action: 'leagueCallUp', token: b, code, player: kid.id, up: true })) as unknown as BookReply;
    expect(r.ok).toBe(true);
    const mine = loadDynasty(JSON.parse(JSON.stringify(r.dynasty)))!;
    expect(programOf(mine, 7).find((p) => p.id === kid.id)!.calledUp).toBe(true);
    expect(mine.callUps).toEqual([kid.id]);
    expect((await poll(w, b, code)).plan.callUps).toBe(1);
    // Nobody else's program moves, and another coach cannot call up my player.
    expect((await poll(w, c, code)).plan.callUps).toBe(0);
    const theirs = await bookOf(w, c, code);
    expect(programOf(theirs, 1).some((p) => p.calledUp)).toBe(false);
    await w.call({ action: 'leagueCallUp', token: c, code, player: kid.id, up: true });
    expect((await poll(w, c, code)).plan.callUps).toBe(0);
    // The game room carries the plan, so both browsers and the server build the same roster.
    const room = (await w.call({ action: 'leaguePlay', token: b, code })).room!;
    const side = room.league!.home === 7 ? 0 : 1;
    expect(room.league!.plans![side]!.callUps).toEqual([kid.id]);
    expect(leagueTeams(room.league!)[side].roster.some((p) => p.id === kid.id)).toBe(true);
    // Six at most, and he can be sent back down.
    for (const p of jv.filter((x) => x.id !== kid.id).slice(0, 12)) await w.call({ action: 'leagueCallUp', token: b, code, player: p.id, up: true });
    expect((await poll(w, b, code)).plan.callUps).toBeLessThanOrEqual(6);
    const down = (await w.call({ action: 'leagueCallUp', token: b, code, player: kid.id, up: false })) as unknown as BookReply;
    expect(down.dynasty!.plans![7]!.callUps).not.toContain(kid.id);
    // Someone who is not in the league, or not signed in, changes nothing.
    const d = await w.enter('COACH D');
    expect((await w.call({ action: 'leagueCallUp', token: d, code, player: kid.id, up: true })).ok).toBe(false);
    expect((await w.call({ action: 'leagueCallUp', token: 'nope', code, player: kid.id, up: true })).error!.code).toBe('signed_out');
  });

  it('spring practice is chosen after the season, by each coach for his own school, and a call-up still costs a point', { timeout: 300_000 }, async () => {
    const { w, a, b, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    expect((await w.call({ action: 'leagueFocus', token: b, code, focus: 'speed' })).ok).toBe(false);
    const start = await bookOf(w, b, code);
    // A freshman a long way from earning a place: he will still need the call when the season ends.
    const kid = programOf(start, 7).filter((p) => p.squad === 'jv' && p.year === 1 && !p.out && !p.phenom).sort((x, y) => x.ceiling - y.ceiling)[0];
    await w.call({ action: 'leagueCallUp', token: b, code, player: kid.id, up: true });
    let v = await poll(w, a, code);
    for (let n = 0; n <= REGULAR_WEEKS + 1 && !v.over; n++) {
      await w.call({ action: 'leagueForce', token: a, code });
      v = await poll(w, a, code, 7);
    }
    expect(v.over).toBe(true);
    expect((await w.call({ action: 'leagueCallUp', token: b, code, player: kid.id, up: false })).ok).toBe(false);
    expect((await w.call({ action: 'leagueFocus', token: b, code, focus: 'nonsense' })).ok).toBe(false);
    expect((await w.call({ action: 'leagueFocus', token: b, code, focus: 'speed' })).league!.plan.next).toBe('speed');
    expect((await w.call({ action: 'leagueFocus', token: b, code, focus: 'passing' })).league!.plan.next).toBe('passing');
    expect((await w.call({ action: 'leagueFocus', token: c, code, focus: 'strength' })).league!.plan.next).toBe('strength');
    expect((await poll(w, a, code)).plan.next).toBeNull();
    await w.call({ action: 'leagueNext', token: a, code });
    expect((await poll(w, b, code)).plan).toMatchObject({ focus: 'passing', next: null });
    expect((await poll(w, c, code)).plan.focus).toBe('strength');
    expect((await poll(w, a, code)).plan.focus).toBeNull();
    const y2 = await bookOf(w, b, code);
    expect(y2.year).toBe(2);
    expect(y2.plans![7]!.focus).toBe('passing');
    expect(y2.plans![1]!.focus).toBe('strength');
    // The freshman who sat on the varsity bench all year is a point short for good.
    expect(y2.plans![7]!.dev).toEqual({ [kid.id]: -1 });
  });
});

describe('the commissioner renames schools and picks colours', () => {
  const identity = { name: 'Tiny Mana Prep', mascot: 'Wizards', abbr: 'tmp', colors: { jersey: 0x112233, helmet: 0xffffff, pants: 0x000000, trim: 0xff8800 } };
  it('only the commissioner can, the change is checked, and everyone sees it', async () => {
    const { w, a, b, code } = await league();
    expect((await w.call({ action: 'leagueEdit', token: b, code, school: 7, identity })).error!.code).toBe('not_host');
    const v = (await w.call({ action: 'leagueEdit', token: a, code, school: 0, identity })).league!;
    expect(v.schools[0]).toMatchObject({ name: 'Tiny Mana Prep', mascot: 'Wizards', abbr: 'TMP', colors: identity.colors, coach: 'COACH A' });
    expect((await poll(w, b, code)).schools[0].name).toBe('Tiny Mana Prep');
    // Refused: a name already used, a bad short name, a bad colour, a name that is not a name, a school that does not exist.
    for (const bad of [
      { school: 1, identity },
      { school: 1, identity: { ...identity, name: 'Other Prep' } },
      { school: 1, identity: { ...identity, name: 'Other Prep', abbr: 'X' } },
      { school: 1, identity: { ...identity, name: 'Other Prep', abbr: 'OPW', colors: { ...identity.colors, jersey: 0x1000000 } } },
      { school: 1, identity: { ...identity, name: '<script>', abbr: 'OPW' } },
      { school: 9, identity: { ...identity, name: 'Other Prep', abbr: 'OPW' } },
    ]) expect((await w.call({ action: 'leagueEdit', token: a, code, ...bad })).error!.code).toBe('bad_request');
    // Strength and the coach of the school are not part of what can be sent.
    const before = (await poll(w, a, code)).schools[1];
    const after = (await w.call({ action: 'leagueEdit', token: a, code, school: 1, identity: { ...identity, name: 'Other Prep', abbr: 'OPW', prestige: 99, coach: 'COACH A' } })).league!.schools[1];
    expect(after.prestige).toBe(before.prestige);
    expect(after.coach).toBe(before.coach);
    expect(after.name).toBe('Other Prep');
  });
  it('a league game is played by the renamed school with the same players', async () => {
    const { w, a, c, code } = await league();
    const plain = (await w.call({ action: 'leagueStart', token: a, code })).league!;
    await w.call({ action: 'leagueEdit', token: a, code, school: 1, identity });
    const room = (await w.call({ action: 'leaguePlay', token: c, code })).room!;
    const teams = leagueTeams(room.league!);
    const mine = teams[room.you];
    expect(mine.name).toBe('Tiny Mana Prep');
    expect(mine.abbr).toBe('TMP');
    expect(mine.colors).toEqual(identity.colors);
    // Same roster as the school had under its old name.
    const old = leagueTeams({ ...room.league!, identity: undefined });
    expect(old[room.you].name).toBe(plain.schools[1].name);
    expect(mine.roster.map((p) => p.name)).toEqual(old[room.you].roster.map((p) => p.name));
    const { view, log } = await playOut(w, room.pin, [c]);
    expect(gameHash(replayGame(view.seed, leagueTeams(view.league!), log as never, { books: view.books, setup: view.setup }))).toBe(view.hash);
  });
});

describe('the coaching carousel in a league with friends', () => {
  it('lets a winning coach take a losing school that has no coach, and hands his old school to the AI', { timeout: 600_000 }, async () => {
    const { w, a, b, c, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    const tokens = [a, b, c];
    expect((await w.call({ action: 'leagueJob', token: a, code, school: 3 })).ok).toBe(false);
    let taken = false;
    for (let season = 0; season < 6 && !taken; season++) {
      let v = await poll(w, a, code);
      for (let n = 0; n <= REGULAR_WEEKS + 3 && !v.over; n++) {
        await w.call({ action: 'leagueForce', token: a, code });
        v = await poll(w, a, code, 7);
      }
      expect(v.over).toBe(true);
      for (const t of tokens) {
        const mine = await poll(w, t, code);
        // Only schools without a coach of their own ever call, and never the coach's own.
        for (const o of mine.jobs) {
          expect(mine.schools[o.school].coach).toBeNull();
          expect(o.school).not.toBe(mine.you);
        }
        if (taken || !mine.jobs.length) continue;
        const to = mine.jobs[0].school;
        await w.call({ action: 'leagueFocus', token: t, code, focus: 'speed' });
        // A school that did not call cannot be taken.
        const other = [0, 1, 2, 3, 4, 5, 6, 7].find((s) => s !== mine.you && !mine.jobs.some((o) => o.school === s))!;
        expect((await w.call({ action: 'leagueJob', token: t, code, school: other })).ok).toBe(false);
        const moved = (await w.call({ action: 'leagueJob', token: t, code, school: to })).league!;
        expect(moved.you).toBe(to);
        expect(moved.schools[mine.you].coach).toBeNull();
        expect(moved.schools[to].coach).not.toBeNull();
        expect(moved.plan.next).toBeNull();
        // The job is gone for everyone else.
        for (const u of tokens.filter((x) => x !== t)) expect((await w.call({ action: 'leagueJob', token: u, code, school: to })).ok).toBe(false);
        taken = true;
      }
      expect((await w.call({ action: 'leagueNext', token: a, code })).ok).toBe(true);
    }
    expect(taken).toBe(true);
    // The league carries on with him at his new school.
    const after = await poll(w, a, code);
    expect(after.over).toBe(false);
    expect(after.schools.filter((s) => s.coach !== null)).toHaveLength(3);
    await w.call({ action: 'leagueForce', token: a, code });
    expect((await poll(w, a, code, 7)).week).toBeGreaterThan(0);
  });
});

describe('recruiting in a league with friends', () => {
  it('lets each coach recruit once the season is over, and brings those freshmen in next year', { timeout: 300_000 }, async () => {
    const { w, a, b, code } = await league();
    await w.call({ action: 'leagueStart', token: a, code });
    expect((await w.call({ action: 'leagueRecruit', token: b, code, picks: ['qb'] })).ok).toBe(false);
    let v = await poll(w, a, code);
    for (let n = 0; n <= REGULAR_WEEKS + 3 && !v.over; n++) {
      await w.call({ action: 'leagueForce', token: a, code });
      v = await poll(w, a, code, 7);
    }
    const mine = await poll(w, b, code);
    expect(mine.needs).toHaveLength(8);
    expect(mine.plan.recruits).toBeNull();
    expect((await w.call({ action: 'leagueRecruit', token: b, code, picks: ['nonsense'] })).ok).toBe(false);
    const set = (await w.call({ action: 'leagueRecruit', token: b, code, picks: ['ol', 'db', 'qb'] })).league!;
    expect(set.plan.recruits).toEqual(['ol', 'db']);
    // The other coach's choice is his own.
    expect((await poll(w, a, code)).plan.recruits).toBeNull();
    await w.call({ action: 'leagueNext', token: a, code });
    const book = ((await w.call({ action: 'leagueBook', token: b, code })) as unknown as { dynasty: Dynasty }).dynasty;
    expect(book.plans?.[mine.you]?.recruits?.[2]).toEqual(['ol', 'db']);
    const frosh = programOf(book, mine.you).filter((p) => p.year === 1 && p.recruited);
    expect([...new Set(frosh.map((p) => p.pos))].sort()).toEqual(['CB', 'OL', 'S']);
    expect((await poll(w, b, code)).plan.recruits).toBeNull();
  });
});
