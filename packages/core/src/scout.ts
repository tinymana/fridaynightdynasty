import { clamp } from './math';
import { overall } from './teamgen';
import type { GamePlan, Group, Player, Team } from './types';

/** How many players at each position are on the field enough to count when sizing a team up. */
export const STARTERS: Record<Group, number> = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 2, S: 2, K: 1, P: 1 };

/** The four things a team does, and the positions that do them. */
export const UNITS = [
  { id: 'pass', name: 'Passing game', groups: ['QB', 'WR', 'TE'] },
  { id: 'run', name: 'Running game', groups: ['RB', 'OL'] },
  { id: 'runD', name: 'Run defense', groups: ['DL', 'LB'] },
  { id: 'passD', name: 'Pass defense', groups: ['CB', 'S'] },
] as const satisfies readonly { id: string; name: string; groups: readonly Group[] }[];
export type UnitId = (typeof UNITS)[number]['id'];

/** The players who start: the best at each position, as many as line up there. Injured players are off the roster already. */
export function starters(team: Team): Player[] {
  const out: Player[] = [];
  for (const g of Object.keys(STARTERS) as Group[]) {
    out.push(...team.roster.filter((p) => p.pos === g).sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1)).slice(0, STARTERS[g]));
  }
  return out;
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** A rating for each unit: the average of its starters. */
export function unitRatings(team: Team): Record<UnitId, number> {
  const first = starters(team);
  const out = {} as Record<UnitId, number>;
  for (const u of UNITS) out[u.id] = Math.round(mean(first.filter((p) => (u.groups as readonly Group[]).includes(p.pos)).map(overall)));
  return out;
}

/**
 * How an AI coach plays the team he has: a school that throws better than it runs throws more, and the other way
 * round. Four rating points of difference is one step of lean, to two steps either way.
 */
export function teamPlan(team: Team): GamePlan {
  const u = unitRatings(team);
  return { passBias: clamp(Math.round((u.pass - u.run) / 4), -2, 2), aggression: 1 };
}

export interface ScoutingReport {
  units: Record<UnitId, number>;
  /** Their best unit and their worst. */
  strength: UnitId;
  weakness: UnitId;
  /** -2 run heavy to +2 pass heavy: what their coach will lean on. */
  passBias: number;
  /** Their three best starters, kickers aside. */
  stars: Player[];
}

/** What a coach knows about the other team before kickoff. */
export function scoutTeam(team: Team): ScoutingReport {
  const units = unitRatings(team);
  const ids = UNITS.map((u) => u.id);
  const by = [...ids].sort((a, b) => units[b] - units[a] || ids.indexOf(a) - ids.indexOf(b));
  const stars = starters(team).filter((p) => p.pos !== 'K' && p.pos !== 'P').sort((a, b) => overall(b) - overall(a) || (a.id < b.id ? -1 : 1)).slice(0, 3);
  return { units, strength: by[0], weakness: by[by.length - 1], passBias: teamPlan(team).passBias, stars };
}
