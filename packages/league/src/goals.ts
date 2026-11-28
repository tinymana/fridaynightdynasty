import { Rng } from '@fnd/core';
import { REGULAR_WEEKS, career, rivalOf, rivalries, standings, type Dynasty, type GameResult, type SeasonRecord } from './index';

/** Something the boosters expect of the coach this season. */
export interface Goal {
  id: string;
  text: string;
  done: boolean;
  /** Out of reach now, or the season ended without it. */
  failed: boolean;
  /** Where it stands, in a few words. */
  progress: string;
}

const mine = (d: Pick<Dynasty, 'results' | 'user'>): GameResult[] => d.results.filter((g) => g.home === d.user || g.away === d.user);
const scored = (g: GameResult, school: number): [number, number] => (g.home === school ? [g.score[0], g.score[1]] : [g.score[1], g.score[0]]);

/** Where the coach's school stands among the eight before a ball is snapped: 1 is the strongest program. */
export function preseasonRank(d: Pick<Dynasty, 'league' | 'user'>): number {
  const s = d.league.schools;
  return 1 + s.filter((x, i) => i !== d.user && (x.prestige > s[d.user].prestige || (x.prestige === s[d.user].prestige && i < d.user))).length;
}

const EXTRAS = [
  { id: 'score28', text: 'Score 28 or more in a game', test: (f: number, _a: number) => f >= 28 },
  { id: 'hold7', text: 'Hold an opponent to 7 or fewer', test: (_f: number, a: number) => a <= 7 },
  { id: 'by14', text: 'Win a game by 14 or more', test: (f: number, a: number) => f - a >= 14 },
  { id: 'shutout', text: 'Shut an opponent out', test: (_f: number, a: number) => a === 0 },
] as const;

/**
 * The four goals of the season. They are set before the first game from how strong the program is, so a
 * rebuilding job is asked for less than a powerhouse, and they do not move during the year.
 */
export function seasonGoals(d: Dynasty, over = false): Goal[] {
  const rank = preseasonRank(d);
  const games = mine(d);
  const regular = games.filter((g) => g.week < REGULAR_WEEKS);
  const left = REGULAR_WEEKS - regular.length;
  const wins = regular.filter((g) => { const [f, a] = scored(g, d.user); return f > a; }).length;
  const need = rank <= 2 ? 6 : rank <= 5 ? 4 : 3;
  const out: Goal[] = [];
  out.push({ id: 'wins', text: `Win ${need} regular-season games`, done: wins >= need, failed: wins + left < need, progress: `${wins} of ${need}` });

  const table = standings(d.results.filter((g) => g.week < REGULAR_WEEKS));
  const place = table.findIndex((r) => r.school === d.user) + 1;
  const seasonDone = left === 0;
  const last = d.history[d.history.length - 1];
  const finished = over && !!last && last.year === d.year;
  if (rank <= 2) {
    const won = finished && last.champion === d.user;
    out.push({ id: 'title', text: 'Win the state championship', done: won, failed: finished ? !won : seasonDone && d.bracket !== false && place > 4, progress: won ? 'Champions' : finished ? 'Not this year' : seasonDone ? (place <= 4 ? 'In the playoffs' : 'Missed the playoffs') : `Place ${place || '-'} now` });
  } else {
    const top = rank <= 5 ? 4 : 6;
    out.push({ id: `top${top}`, text: top === 4 ? 'Make the playoffs: finish in the top four' : 'Finish sixth or better', done: seasonDone && place <= top, failed: seasonDone && place > top, progress: games.length ? `Place ${place} now` : 'Not started' });
  }

  const rival = rivalOf(d.user);
  const trophy = rivalries(d).find((r) => r.a === d.user || r.b === d.user)!.trophy;
  const rg = regular.find((g) => g.home === rival || g.away === rival);
  const beat = !!rg && scored(rg, d.user)[0] > scored(rg, d.user)[1];
  out.push({ id: 'rival', text: `Beat ${d.league.schools[rival].name} for ${trophy}`, done: beat, failed: !!rg && !beat, progress: rg ? (beat ? 'Won it' : 'Lost it') : 'Still to play' });

  const extra = EXTRAS[Rng.stream(d.league.seed, `goal:${d.year}:${d.user}`).int(0, EXTRAS.length - 1)]!;
  const hit = games.some((g) => { const [f, a] = scored(g, d.user); return extra.test(f, a) && (extra.id === 'score28' || extra.id === 'hold7' || extra.id === 'shutout' ? true : f > a); });
  out.push({ id: extra.id, text: extra.text, done: hit, failed: !hit && finished, progress: hit ? 'Done' : 'Not yet' });
  return out;
}

/** How many of a finished season's goals were met, for the line kept with the season. */
export function goalsMet(d: Dynasty): [number, number] {
  const g = seasonGoals(d, true);
  return [g.filter((x) => x.done).length, g.length];
}

/** A mark a coach's career passes once. */
export interface Milestone {
  id: string;
  name: string;
  desc: string;
  /** The season it was earned in, or null if it has not been. */
  year: number | null;
}

/**
 * The milestones of a career, earned or not, worked out from the seasons on record. Nothing is stored: the
 * same history always gives the same list.
 */
export function milestones(d: Pick<Dynasty, 'history'>): Milestone[] {
  const h = d.history;
  // The first season in which a running tally reaches a mark.
  const reach = (count: (s: SeasonRecord, i: number) => number, mark: number): number | null => {
    let n = 0;
    for (let i = 0; i < h.length; i++) { n += count(h[i], i); if (n >= mark) return h[i].year; }
    return null;
  };
  const first = (test: (s: SeasonRecord, i: number) => boolean): number | null => { const i = h.findIndex(test); return i < 0 ? null : h[i].year; };
  const champ = (s: SeasonRecord): boolean => s.school !== undefined && s.champion === s.school;
  const run = (test: (s: SeasonRecord) => boolean, len: number): number | null => {
    let n = 0;
    for (const s of h) { n = test(s) ? n + 1 : 0; if (n >= len) return s.year; }
    return null;
  };
  const twoSchools = (): number | null => {
    const seen = new Set<number>();
    for (const s of h) if (champ(s)) { seen.add(s.school!); if (seen.size >= 2) return s.year; }
    return null;
  };
  const wins = (mark: number): number | null => reach((s) => s.record[0], mark);
  return [
    { id: 'win1', name: 'First win', desc: 'Win a game as a head coach.', year: wins(1) },
    { id: 'win10', name: '10 wins', desc: 'Ten career wins.', year: wins(10) },
    { id: 'win25', name: '25 wins', desc: 'Twenty-five career wins.', year: wins(25) },
    { id: 'win50', name: '50 wins', desc: 'Fifty career wins.', year: wins(50) },
    { id: 'win100', name: '100 wins', desc: 'A hundred career wins.', year: wins(100) },
    { id: 'winning', name: 'Winning season', desc: 'Finish a season with more wins than losses.', year: first((s) => s.record[0] > s.record[1]) },
    { id: 'playoffs', name: 'Playoff coach', desc: 'Finish the regular season in the top four.', year: first((s) => s.place >= 1 && s.place <= 4) },
    { id: 'title1', name: 'State champion', desc: 'Win a state championship.', year: first(champ) },
    { id: 'repeat', name: 'Back to back', desc: 'Win the championship two years running.', year: run(champ, 2) },
    { id: 'title3', name: 'Dynasty', desc: 'Win three state championships.', year: reach((s) => (champ(s) ? 1 : 0), 3) },
    { id: 'perfect', name: 'Perfect season', desc: 'Go through a whole season without a loss or a tie.', year: first((s) => s.record[0] >= REGULAR_WEEKS && s.record[1] === 0 && s.record[2] === 0) },
    { id: 'rival3', name: 'Owner of the trophy', desc: 'Beat your rival three years running.', year: run((s) => s.rival === 'w', 3) },
    { id: 'goals', name: 'Everything asked', desc: 'Meet every goal of a season.', year: first((s) => !!s.goals && s.goals[1] > 0 && s.goals[0] === s.goals[1]) },
    { id: 'two', name: 'Winner anywhere', desc: 'Win championships at two different schools.', year: twoSchools() },
    { id: 'ten', name: 'Ten years in', desc: 'Coach ten seasons.', year: h.length >= 10 ? h[9].year : null },
    { id: 'twentyfive', name: 'Lifer', desc: 'Coach twenty-five seasons.', year: h.length >= 25 ? h[24].year : null },
  ];
}

/** Milestones earned in the season that has just finished. */
export function newMilestones(d: Pick<Dynasty, 'history'>): Milestone[] {
  const last = d.history[d.history.length - 1];
  return last ? milestones(d).filter((m) => m.year === last.year) : [];
}

/** Goals met across a career, of those set. Seasons from before goals were kept do not count. */
export function careerGoals(d: Pick<Dynasty, 'history'>): [number, number] {
  let met = 0, of = 0;
  for (const s of d.history) if (s.goals) { met += s.goals[0]; of += s.goals[1]; }
  return [met, of];
}

export { career };
