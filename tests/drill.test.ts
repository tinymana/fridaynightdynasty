import { describe, expect, it } from 'vitest';
import { RULES, exhibitionTeams, scoutTeam, starters, teamPlan, unitRatings, overall, type OffDecision } from '@fnd/core';
import { wantsHurry } from '@fnd/football-ai';
import { AutoCoach, Game, gameHash, passTendency, replayGame, simulateGame } from '@fnd/match-sim';
import { MemoryStore, createApi, type RoomView } from '@fnd/online';

/** Plays AI calls until the offense faces a scrimmage down with the clock running, then returns the game. */
function runningClock(seed: number): { game: Game; coach: AutoCoach } {
  const game = new Game(seed, exhibitionTeams(seed));
  const coach = new AutoCoach(seed);
  for (let i = 0; i < 400; i++) {
    const s = game.state;
    if (s.phase === 'scrimmage' && s.clockRunning && s.down < 3 && s.clock > 200) return { game, coach };
    const def = coach.defense(game);
    game.begin(coach.audible(game, coach.offense(game), def), def);
    while (!game.tick()) { /* step */ }
  }
  throw new Error('no running clock found');
}

describe('the two-minute drill', () => {
  it('a hurried snap runs ten seconds off, not twenty-nine', () => {
    for (const seed of [3, 8, 21]) {
      const { game, coach } = runningClock(seed);
      const book = game.bookPlays(game.state.possession);
      const run = book.find((p) => p.kind === 'run')!;
      const clockOf = (off: OffDecision): number | null => {
        const g = replayGame(seed, exhibitionTeams(seed), game.log, {});
        const before = g.state.clock;
        g.begin(off, coach.defense(g));
        // A flag before the snap throws the call away: no time comes off.
        if (g.lastEvent?.type === 'penalty' && g.events.length && g.state.clock === before) return null;
        return before - g.state.clock;
      };
      const slow = clockOf({ kind: 'play', playId: run.id });
      const fast = clockOf({ kind: 'play', playId: run.id, hurry: true });
      if (slow === null || fast === null) continue;
      expect(slow - fast).toBe(RULES.runoffSeconds - RULES.hurrySeconds);
    }
  });

  it('a spike stops the clock and costs the down', () => {
    const { game } = runningClock(5);
    const s = game.state;
    const [down, clock, spot] = [s.down, s.clock, s.yardLine];
    game.begin({ kind: 'spike' }, null);
    expect(game.state.clockRunning).toBe(false);
    expect(game.state.down).toBe(down + 1);
    expect(game.state.yardLine).toBe(spot);
    expect(clock - game.state.clock).toBe(RULES.spikeSeconds + 1);
    const e = game.lastEvent!;
    expect(e.flags.spike).toBe(true);
    expect(e.flags.incomplete).toBe(true);
    // It is in the log like any call, so the game replays.
    expect(gameHash(replayGame(5, exhibitionTeams(5), game.log, {}))).toBe(gameHash(game));
  });

  it('the AI hurries when it is behind late and not otherwise', () => {
    const base = { phase: 'scrimmage' as const, quarter: 4, clock: 100, down: 1, distance: 10, yardLine: 40, scoreDiff: -4, timeouts: 0, oppTimeouts: 3, clockRunning: true, kicking: 60 };
    expect(wantsHurry(base)).toBe(true);
    expect(wantsHurry({ ...base, scoreDiff: 7 })).toBe(false);
    expect(wantsHurry({ ...base, clockRunning: false })).toBe(false);
    expect(wantsHurry({ ...base, quarter: 1 })).toBe(false);
    expect(wantsHurry({ ...base, quarter: 2, clock: 50, yardLine: 55, scoreDiff: 7 })).toBe(true);
  });
});

describe('coach levels', () => {
  it('leave a normal coach calling exactly as before, and change the other two', () => {
    const t = exhibitionTeams(42);
    expect(gameHash(simulateGame(42, t, { skill: ['normal', 'normal'] }))).toBe(gameHash(simulateGame(42, t)));
    expect(gameHash(simulateGame(42, t, { skill: ['easy', 'normal'] }))).not.toBe(gameHash(simulateGame(42, t)));
    // The same level gives the same game every time.
    expect(gameHash(simulateGame(42, t, { skill: ['hard', 'easy'] }))).toBe(gameHash(simulateGame(42, t, { skill: ['hard', 'easy'] })));
  });

  it('a hard coach only leans on calls he has actually seen', () => {
    const g = new Game(9, exhibitionTeams(9));
    expect(passTendency(g, 0, 1, 10)).toBeUndefined();
    const done = simulateGame(9, exhibitionTeams(9));
    const seen = passTendency(done, 0, 1, 10);
    expect(seen).toBeGreaterThanOrEqual(0);
    expect(seen).toBeLessThanOrEqual(1);
  });
});

describe('the scouting report', () => {
  it('sizes a team up from its starters and tells its coach what to lean on', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const team of exhibitionTeams(seed)) {
        const r = scoutTeam(team);
        expect(starters(team)).toHaveLength(24);
        expect(r.units[r.strength]).toBeGreaterThanOrEqual(r.units[r.weakness]);
        expect(r.stars).toHaveLength(3);
        expect(overall(r.stars[0])).toBeGreaterThanOrEqual(overall(r.stars[2]));
        const u = unitRatings(team);
        expect(Math.sign(teamPlan(team).passBias)).toBe(Math.sign(Math.round((u.pass - u.run) / 4)));
        expect(Math.abs(teamPlan(team).passBias)).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('play again', () => {
  it('starts a new game in the same room once both coaches ask', { timeout: 120_000 }, async () => {
    let clock = 1_000_000;
    const api = createApi(new MemoryStore(), () => clock);
    const call = async (body: Record<string, unknown>) => (await api(body)).data as { ok: boolean; error?: { code: string }; room?: RoomView; token?: string };
    const a = (await call({ action: 'enter', name: 'COACH A', pin: '1234' })).token as string;
    const b = (await call({ action: 'enter', name: 'COACH B', pin: '1234' })).token as string;
    const pin = (await call({ action: 'host', token: a, team: 0, setup: { quarterMinutes: 4 } })).room!.pin;
    await call({ action: 'join', token: b, pin });
    let v = (await call({ action: 'start', token: a, pin })).room!;
    expect((await call({ action: 'rematch', token: a, pin })).error?.code).toBe('in_progress');
    // Nobody calls anything: the server's coach makes every call as each deadline passes.
    for (let i = 0; i < 2000 && v.state !== 'done'; i++) {
      clock += 60_000;
      v = (await call({ action: 'game', token: a, pin, have: v.logSize })).room!;
    }
    expect(v.state).toBe('done');
    const first = v.seed;
    v = (await call({ action: 'rematch', token: a, pin })).room!;
    expect(v.state).toBe('done');
    expect(v.again).toEqual([true, false]);
    v = (await call({ action: 'rematch', token: b, pin })).room!;
    expect(v.state).toBe('playing');
    expect(v.seed).not.toBe(first);
    expect(v.turn).toBe(0);
    expect(v.logSize).toBe(0);
    expect(v.again).toEqual([false, false]);
    expect(v.score).toEqual([0, 0]);
  });
});
