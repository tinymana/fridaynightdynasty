import { Rng, hashString, type Group, type Ratings, type Team } from '@fnd/core';

/**
 * What a team works on in the week before a game. It lasts one game: the players it is aimed at play a little
 * above themselves that night. Every school practises; one with nobody choosing for it gets its week from the seed.
 */
export const PRACTICES = [
  { id: 'runD', name: 'Stop the run', desc: 'Tackling drills for the front seven. Linemen and linebackers tackle and take on blocks better this week.', groups: ['DL', 'LB'], keys: ['tackling', 'power'], bonus: 2 },
  { id: 'passD', name: 'Stop the pass', desc: 'Seven-on-seven against their routes. Linebackers and the secondary cover better this week.', groups: ['LB', 'CB', 'S'], keys: ['coverage'], bonus: 3 },
  { id: 'offense', name: 'Sharpen the offense', desc: 'Run the script until it is clean. Throwing, catching and blocking are all a little better this week.', groups: ['QB', 'RB', 'WR', 'TE', 'OL'], keys: ['throwAccuracy', 'hands', 'runBlock', 'passBlock'], bonus: 1 },
  { id: 'rest', name: 'Rest the legs', desc: 'Light work and no pads. Everyone tires more slowly on Friday.', groups: ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'], keys: ['stamina'], bonus: 10 },
] as const satisfies readonly { id: string; name: string; desc: string; groups: readonly Group[]; keys: readonly (keyof Ratings)[]; bonus: number }[];
export type PracticeId = (typeof PRACTICES)[number]['id'];
export const isPractice = (x: unknown): x is PracticeId => PRACTICES.some((p) => p.id === x);

/** The week of practice a school gets when nobody chooses: the same for a given school, season and week every time. */
export function seededPractice(leagueSeed: number, schoolId: string, season: number, week: number): PracticeId {
  return PRACTICES[Rng.stream(hashString(`${leagueSeed}:${schoolId}`), `practice:${season}:${week}`).int(0, PRACTICES.length - 1)]!.id;
}

/** The team as it plays after that week of practice. */
export function practised(team: Team, id: PracticeId, extra = 0): Team {
  const p = PRACTICES.find((x) => x.id === id)!;
  const groups = p.groups as readonly Group[];
  return {
    ...team,
    roster: team.roster.map((pl) => {
      if (!groups.includes(pl.pos)) return pl;
      const ratings = { ...pl.ratings };
      for (const k of p.keys as readonly (keyof Ratings)[]) ratings[k] = Math.min(99, ratings[k] + p.bonus + extra);
      return { ...pl, ratings };
    }),
  };
}
