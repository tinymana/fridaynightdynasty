import { describe, expect, it } from 'vitest';
import { exhibitionTeams, type PlayEvent } from '@fnd/core';
import { AutoCoach, Game } from '@fnd/match-sim';
import { boxScore } from '@fnd/league';
import { driveOf, driveText, lowerThird, statLine } from '../apps/client/src/broadcast';

function played(seed: number): { game: Game; events: PlayEvent[] } {
  const game = new Game(seed, exhibitionTeams(seed), { setup: { quarterMinutes: 8 } });
  const coach = new AutoCoach(seed);
  while (game.state.phase !== 'final') {
    const def = coach.defense(game);
    game.begin(coach.audible(game, coach.offense(game), def), def);
    while (!game.tick()) { /* step */ }
  }
  return { game, events: game.events };
}

describe('the broadcast layer', () => {
  it('finds the player who made a big play and reads his line for the night so far', () => {
    let thirds = 0;
    for (const seed of [3, 4, 5]) {
      const { game, events } = played(seed);
      events.forEach((e, i) => {
        const soFar = events.slice(0, i + 1);
        const l = lowerThird(e, soFar, game.teams);
        if (!l) return;
        thirds++;
        // He is on the roster of the team named, and the line is his own from the box score at that moment.
        expect(game.teams[l.team].roster).toContain(l.player);
        const mine = boxScore(soFar).players[l.team][l.player.id]!;
        expect(l.line.length).toBeGreaterThan(0);
        if (e.flags.interception) expect(mine.ints).toBeGreaterThan(0);
        if (e.type === 'run' && e.flags.touchdown) expect(l.line).toMatch(/carr(y|ies).*TD/);
      });
      // Routine plays get none: a telecast does not put a name up after every three-yard run.
      expect(events.filter((e, i) => lowerThird(e, events.slice(0, i + 1), game.teams)).length).toBeLessThan(events.length / 2);
    }
    expect(thirds).toBeGreaterThan(10);
  });

  it('sums a scoring drive from the first snap after the team got the ball', () => {
    let drives = 0;
    for (const seed of [3, 4, 5, 6]) {
      const { events } = played(seed);
      events.forEach((e, i) => {
        if (!(e.flags.touchdown && !e.flags.defensiveTouchdown && (e.type === 'run' || e.type === 'pass'))) return;
        const d = driveOf(e, events.slice(0, i + 1), 8 * 60);
        if (!d) return;
        drives++;
        // Count it the long way: back to the last play that was not this team's scrimmage play.
        let j = i;
        while (j > 0 && events[j - 1]!.offense === e.offense && ['run', 'pass', 'kneel', 'penalty'].includes(events[j - 1]!.type) && !events[j - 1]!.flags.touchdown && !events[j - 1]!.flags.interception && !events[j - 1]!.flags.fumbleLost && !events[j - 1]!.flags.turnoverOnDowns && !events[j - 1]!.flags.safety) j--;
        const mine = events.slice(j, i + 1).filter((p) => p.type !== 'penalty');
        expect(d.plays).toBe(mine.length);
        expect(d.yards).toBe(mine.reduce((n, p) => n + p.yards, 0));
        expect(d.seconds).toBeGreaterThanOrEqual(0);
        expect(d.seconds).toBeLessThan(8 * 60 * 2);
        expect(driveText(d)).toMatch(/^Drive: \d+ plays, -?\d+ yards?/);
      });
    }
    expect(drives).toBeGreaterThan(4);
  });

  it('reads a stat line the way a telecast does', () => {
    const z = { games: 1, passAtt: 0, passComp: 0, passYds: 0, passTd: 0, passInt: 0, rushAtt: 0, rushYds: 0, rushTd: 0, rec: 0, recYds: 0, recTd: 0, tackles: 0, sacks: 0, ints: 0, fgMade: 0, fgAtt: 0, xpMade: 0, retYds: 0 };
    expect(statLine({ ...z, passAtt: 11, passComp: 8, passYds: 124, passTd: 2 })).toBe('8 of 11, 124 yards, 2 TD');
    expect(statLine({ ...z, rushAtt: 1, rushYds: 1 })).toBe('1 carry, 1 yard');
    expect(statLine({ ...z, rec: 3, recYds: 61, recTd: 1 })).toBe('3 catches, 61 yards, 1 TD');
    expect(statLine({ ...z, tackles: 4, sacks: 1 })).toBe('4 tackles, 1 sack');
    expect(statLine(z)).toBe('');
  });
});
