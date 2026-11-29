import { describe, expect, it } from 'vitest';
import { RULES, exhibitionTeams, type Situation } from '@fnd/core';
import { aiOffense, canKneelOut, wantsTimeout } from '@fnd/football-ai';
import { AutoCoach, Game, gameHash, replayGame } from '@fnd/match-sim';
import { Rng } from '@fnd/core';

const sit = (over: Partial<Situation>): Situation => ({
  phase: 'scrimmage', quarter: 4, clock: 90, down: 1, distance: 10, yardLine: 40, scoreDiff: 0,
  timeouts: 3, oppTimeouts: 3, clockRunning: true, kicking: 70, ...over,
});

describe('the two-minute warning', () => {
  it('stops the clock at 2:00 of the second and fourth quarters, and nowhere else', () => {
    let seen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const game = new Game(seed, exhibitionTeams(seed), { setup: { quarterMinutes: 8 } });
      const coach = new AutoCoach(seed);
      const stopped = new Set<number>();
      while (game.state.phase !== 'final') {
        const q = game.state.quarter;
        const before = game.state.clock;
        const def = coach.defense(game);
        game.begin(coach.audible(game, coach.offense(game), def), def);
        while (!game.tick()) { /* step */ }
        if (!game.warning) continue;
        seen++;
        expect(q === 2 || q === 4).toBe(true);
        expect(stopped.has(q)).toBe(false);
        stopped.add(q);
        expect(before).toBeGreaterThan(RULES.warningSeconds);
        expect(game.state.clock).toBeLessThanOrEqual(RULES.warningSeconds);
      }
      // Every half passes through 2:00 one way or another; a score or a change of possession may already have stopped it.
      expect(stopped.size).toBeLessThanOrEqual(2);
    }
    expect(seen).toBeGreaterThan(8);
  });

  it('a snap that would run through 2:00 comes from exactly 2:00', () => {
    let checked = 0;
    for (let seed = 1; seed <= 40 && checked < 3; seed++) {
      const game = new Game(seed, exhibitionTeams(seed), { setup: { quarterMinutes: 8 } });
      const coach = new AutoCoach(seed);
      while (game.state.phase !== 'final') {
        const s = game.state;
        const due = (s.quarter === 2 || s.quarter === 4) && s.phase === 'scrimmage' && s.clockRunning && s.clock > 120 && s.clock - RULES.hurrySeconds <= 120;
        const def = coach.defense(game);
        const off = coach.audible(game, coach.offense(game), def);
        const events = game.events.length;
        game.begin(off, def);
        // No timeout and no flag before the snap: the run-off stopped at the warning.
        if (due && game.lastTimeoutBy === null && off && off.kind !== 'kneel' && game.events.length === events) {
          expect(game.warning).toBe(true);
          expect(game.state.clock).toBe(RULES.warningSeconds);
          checked++;
        }
        while (!game.tick()) { /* step */ }
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('replays to the same game', () => {
    const game = new Game(9, exhibitionTeams(9), { setup: { quarterMinutes: 8 } });
    const coach = new AutoCoach(9);
    while (game.state.phase !== 'final') {
      const def = coach.defense(game);
      game.begin(coach.audible(game, coach.offense(game), def), def);
      while (!game.tick()) { /* step */ }
    }
    expect(gameHash(replayGame(9, exhibitionTeams(9), game.log, { setup: { quarterMinutes: 8 } }))).toBe(gameHash(game));
  });
});

describe('coach clock management', () => {
  it('a trailing offense hurries first and keeps its timeouts for the end', () => {
    expect(wantsTimeout(sit({ scoreDiff: -4, clock: 200 }), true)).toBe(false);
    expect(wantsTimeout(sit({ scoreDiff: -4, clock: 80 }), true)).toBe(true);
    const book = new Game(1, exhibitionTeams(1)).bookPlays(0);
    const call = aiOffense(sit({ scoreDiff: -4, clock: 200 }), book, Rng.stream(1, 't'));
    expect(call.kind === 'play' && call.hurry === true && !call.timeout).toBe(true);
  });

  it('a trailing defense stops the clock to get the ball back, a leading one never does', () => {
    expect(wantsTimeout(sit({ scoreDiff: -3, clock: 150 }), false)).toBe(true);
    expect(wantsTimeout(sit({ scoreDiff: 3, clock: 150 }), false)).toBe(false);
    expect(wantsTimeout(sit({ scoreDiff: -3, clock: 150, timeouts: 0 }), false)).toBe(false);
    // Three scores down, the timeouts change nothing.
    expect(wantsTimeout(sit({ scoreDiff: -21, clock: 150 }), false)).toBe(false);
  });

  it('nobody burns a timeout just before the warning', () => {
    expect(wantsTimeout(sit({ scoreDiff: -3, clock: 128 }), false)).toBe(false);
    expect(wantsTimeout(sit({ scoreDiff: -3, clock: 119 }), false)).toBe(true);
  });

  it('before the half the defense wants the ball back from a team pinned deep', () => {
    expect(wantsTimeout(sit({ quarter: 2, clock: 60, down: 3, distance: 8, yardLine: 20 }), false)).toBe(true);
    expect(wantsTimeout(sit({ quarter: 2, clock: 60, down: 1, distance: 10, yardLine: 20 }), false)).toBe(false);
    expect(wantsTimeout(sit({ quarter: 1, clock: 60, down: 3, distance: 8, yardLine: 20 }), false)).toBe(false);
  });

  it('kicks on the last snap of a half instead of running out of time', () => {
    const book = new Game(1, exhibitionTeams(1)).bookPlays(0);
    const rng = Rng.stream(2, 't');
    // Tied, in range, six seconds left and the clock running: timeout and kick.
    const a = aiOffense(sit({ clock: 6, yardLine: 85, down: 2 }), book, rng);
    expect(a.kind).toBe('fieldGoal');
    expect(a.kind === 'fieldGoal' && a.timeout).toBe(true);
    // No timeouts and the clock running: kick while the team can still line up.
    expect(aiOffense(sit({ clock: 45, yardLine: 85, down: 2, timeouts: 0 }), book, rng).kind).toBe('fieldGoal');
    // Plenty of time: keep playing.
    expect(aiOffense(sit({ clock: 40, yardLine: 85, down: 2 }), book, rng).kind).toBe('play');
    // Ahead by a touchdown, a field goal is not the point.
    expect(aiOffense(sit({ clock: 6, yardLine: 85, down: 2, scoreDiff: -7 }), book, rng).kind).toBe('play');
  });

  it('counts the warning as a stop when deciding whether kneeling ends the game', () => {
    const s = sit({ scoreDiff: 3, down: 1, oppTimeouts: 0 });
    expect(canKneelOut({ ...s, clock: 90 })).toBe(true);
    expect(canKneelOut({ ...s, clock: 3 * 3 + 3 * RULES.runoffSeconds })).toBe(true);
    expect(canKneelOut({ ...s, clock: 130, oppTimeouts: 2 })).toBe(false);
  });
});
