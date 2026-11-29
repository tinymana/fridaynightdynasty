import { Rng, clamp, hashString, teamPlan, type GameSetup, type Team } from '@fnd/core';
import { simulateGame } from '@fnd/match-sim';
import { LEAGUE_SIZE, REGULAR_WEEKS, STATES, createLeague, seasonOver, standings, stateByCode, teamFor, type Dynasty, type League } from './index';

/**
 * Beyond the state line. Every other state has a league of its own invented schools; the two strongest programs in each
 * are followed through the season, and with the coach's own league they make a national top 25. Once a season the
 * coach's school plays one of them in a showcase game, and a state champion who has not lost is invited to play the
 * best of the rest for a national championship. None of it is real: the schools, the poll and the title are made up.
 *
 * The other states are not simulated play by play. Each followed team wins or loses each week by a coin weighted by
 * how good the program is, always the same way for the same dynasty, so the poll costs nothing to work out.
 */

export type ExtraKind = 'showcase' | 'national';
export interface ExtraGame {
  kind: ExtraKind;
  year: number;
  /** The opponent: a state and one of its schools. */
  state: string;
  school: number;
  /** The coach's school is the home side. The national championship is played on a neutral field. */
  home: boolean;
  /** Once played: the coach's points, then the opponent's. */
  score?: [number, number];
}

interface Followed {
  state: string;
  school: number;
  name: string;
  mascot: string;
  prestige: number;
}

const leagues = new Map<string, League>();
function leagueOf(state: string, seed: number): League {
  const key = `${seed}:${state}`;
  let l = leagues.get(key);
  if (!l) {
    l = createLeague(state, seed);
    if (leagues.size > 400) leagues.clear();
    leagues.set(key, l);
  }
  return l;
}

/** The two strongest programs of every other state. */
function followed(d: Pick<Dynasty, 'league'>): Followed[] {
  const out: Followed[] = [];
  for (const s of STATES) {
    if (s.code === d.league.state) continue;
    const l = leagueOf(s.code, d.league.seed);
    l.schools.map((x, i) => ({ x, i })).sort((a, b) => b.x.prestige - a.x.prestige || a.i - b.i).slice(0, 2)
      .forEach(({ x, i }) => out.push({ state: s.code, school: i, name: x.name, mascot: x.mascot, prestige: x.prestige }));
  }
  return out;
}

/** How good a followed team is this particular year, beyond its program: some years the seniors are special. */
const yearOf = (seed: number, t: Followed, year: number): number => Rng.stream(hashString(`${seed}:${t.state}:${t.school}`), `class:${year}`).range(-0.08, 0.26);
/** A followed team's wins and losses after `games` games. */
function recordOf(seed: number, t: Followed, year: number, games: number): [number, number] {
  const p = clamp(0.5 + (t.prestige - 58) * 0.05 + yearOf(seed, t, year), 0.1, 0.94);
  const rng = Rng.stream(hashString(`${seed}:${t.state}:${t.school}`), `season:${year}`);
  let w = 0;
  for (let i = 0; i < games; i++) if (rng.chance(p)) w++;
  return [w, games - w];
}

/** What an average year's class is worth to a followed team in the poll: the league's own schools get the same, so the pre-season poll is fair to them. */
const LEAGUE_CLASS = 0.36;

export interface PollRow {
  rank: number;
  name: string;
  mascot: string;
  /** Two-letter state. */
  state: string;
  record: [number, number];
  /** The school's index in the coach's own league, or -1 for a school from another state. */
  league: number;
}

const extraOf = (d: Pick<Dynasty, 'extras' | 'year'>, kind: ExtraKind): ExtraGame | undefined => d.extras?.find((g) => g.kind === kind && g.year === d.year);

/**
 * The national poll as it stands: every followed team and all eight schools of the coach's league, best first.
 * Wins count, losses count for more, and a strong program gets the benefit of the doubt early in the year.
 */
export function nationalPoll(d: Dynasty): PollRow[] {
  const seed = d.league.seed;
  // Followed teams have played as many games as the coach's league: the regular season, then two playoff weeks.
  const games = Math.min(d.week, REGULAR_WEEKS + 2);
  const rows: (PollRow & { score: number })[] = followed(d).map((t) => {
    const record = recordOf(seed, t, d.year, games);
    return { rank: 0, name: t.name, mascot: t.mascot, state: t.state, record, league: -1, score: record[0] - record[1] * 1.6 + (t.prestige - 54) * 0.25 + yearOf(seed, t, d.year) * 4 };
  });
  const table = standings(d.results);
  const show = extraOf(d, 'showcase');
  const title = extraOf(d, 'national');
  d.league.schools.forEach((s, i) => {
    const r = table.find((x) => x.school === i);
    let w = r?.wins ?? 0, l = r?.losses ?? 0;
    const diff = r ? r.pointsFor - r.pointsAgainst : 0;
    if (i === d.user) for (const g of [show, title]) if (g?.score) { if (g.score[0] > g.score[1]) w++; else if (g.score[0] < g.score[1]) l++; }
    rows.push({ rank: 0, name: s.name, mascot: s.mascot, state: d.league.state, record: [w, l], league: i, score: w - l * 1.6 + (s.prestige - 54) * 0.25 + LEAGUE_CLASS + clamp(diff / 60, -1.5, 1.5) });
  });
  // The national championship settles the top of the poll.
  if (title?.score && title.score[0] !== title.score[1]) {
    const won = title.score[0] > title.score[1];
    const mine = rows.find((r) => r.league === d.user)!;
    const theirs = rows.find((r) => r.league < 0 && r.state === title.state && r.name === leagueOf(title.state, seed).schools[title.school]!.name)!;
    (won ? mine : theirs).score = 1000;
    (won ? theirs : mine).score = 999;
    if (won) theirs.record = [theirs.record[0], theirs.record[1] + 1]; else theirs.record = [theirs.record[0] + 1, theirs.record[1]];
  }
  rows.sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1));
  return rows.map(({ score: _s, ...r }, i) => ({ ...r, rank: i + 1 }));
}

/** This season's showcase: one game against a strong program from another state, home one year and away the next. */
export function showcaseOf(d: Dynasty): ExtraGame {
  const had = extraOf(d, 'showcase');
  if (had) return had;
  const pool = followed(d);
  const t = pool[Rng.stream(d.league.seed, `showcase:${d.year}:${d.user}`).int(0, pool.length - 1)]!;
  return { kind: 'showcase', year: d.year, state: t.state, school: t.school, home: d.year % 2 === 1 };
}

/**
 * The invitation to the national championship game, if there is one: the coach's school won its state without a loss
 * or a tie, and plays the best team from anywhere else.
 */
export function nationalOf(d: Dynasty): ExtraGame | null {
  if (d.shared || !seasonOver(d)) return null;
  const had = extraOf(d, 'national');
  if (had) return had;
  const h = d.history[d.history.length - 1];
  if (!h || h.year !== d.year || h.champion !== d.user || h.record[1] !== 0 || h.record[2] !== 0) return null;
  const best = nationalPoll(d).find((r) => r.league < 0)!;
  const school = leagueOf(best.state, d.league.seed).schools.findIndex((s) => s.name === best.name);
  return { kind: 'national', year: d.year, state: best.state, school, home: true };
}

export interface ExtraMatch {
  /** Home side first. In the national championship the coach's school is listed first but nobody is at home. */
  teams: [Team, Team];
  /** Which of the two is the coach's. */
  user: 0 | 1;
  seed: number;
  setup: GameSetup;
  /** The opponent's school and state, for the scoreboard and the page. */
  opponent: { name: string; mascot: string; state: string };
}

/** The two teams of a showcase or national championship game. */
export function extraMatch(d: Dynasty, g: ExtraGame): ExtraMatch {
  const other = leagueOf(g.state, d.league.seed);
  const mine = teamFor(d, d.user, undefined);
  const theirs = teamFor({ league: other, year: d.year }, g.school, undefined);
  const user = g.home ? 0 : 1;
  return {
    teams: user === 0 ? [mine, theirs] : [theirs, mine], user,
    seed: hashString(`${d.league.seed}:${d.year}:${g.kind}:${d.user}`), setup: { ...d.setup, weather: 'clear' },
    opponent: { name: other.schools[g.school]!.name, mascot: other.schools[g.school]!.mascot, state: stateByCode(g.state).name },
  };
}

const kept = (d: Dynasty, g: ExtraGame): Dynasty => ({ ...d, extras: [...(d.extras ?? []).filter((x) => !(x.kind === g.kind && x.year === g.year)), g] });

/** Writes down a showcase or national championship game the coach has played: his points, then theirs. */
export function recordExtra(d: Dynasty, kind: ExtraKind, us: number, them: number): Dynasty {
  const g = kind === 'showcase' ? showcaseOf(d) : nationalOf(d);
  if (!g) throw new Error('there is no such game this season');
  if (g.score) throw new Error('that game has already been played');
  if (kind === 'showcase' && d.week !== 0) throw new Error('the showcase is played before the league season');
  return kept(d, { ...g, score: [us, them] });
}

/** Plays a showcase or national championship game without the coach, the same way every time. */
export function simulateExtra(d: Dynasty, kind: ExtraKind): Dynasty {
  const g = kind === 'showcase' ? showcaseOf(d) : nationalOf(d);
  if (!g || g.score) return d;
  const m = extraMatch(d, g);
  const s = simulateGame(m.seed, m.teams, { setup: m.setup, plans: [teamPlan(m.teams[0]), teamPlan(m.teams[1])] }).state.score;
  return kept(d, { ...g, score: [s[m.user], s[1 - m.user]] });
}

const letter = (g: ExtraGame | undefined): 'w' | 'l' | 't' | undefined => (!g?.score ? undefined : g.score[0] > g.score[1] ? 'w' : g.score[0] < g.score[1] ? 'l' : 't');
/** How this season's showcase and national championship came out, for the line kept with the season. */
export function extrasLine(d: Dynasty): { showcase?: 'w' | 'l' | 't'; national?: 'w' | 'l' | 't' } {
  const s = letter(extraOf(d, 'showcase'));
  const n = letter(extraOf(d, 'national'));
  return { ...(s ? { showcase: s } : {}), ...(n ? { national: n } : {}) };
}

/** Saved extra games made safe to use. */
export function cleanExtras(raw: unknown, year: number): ExtraGame[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ExtraGame[] = [];
  for (const g of raw as Partial<ExtraGame>[]) {
    if (!g || (g.kind !== 'showcase' && g.kind !== 'national') || g.year !== year || !STATES.some((s) => s.code === g.state)) continue;
    if (!Number.isInteger(g.school) || g.school! < 0 || g.school! >= LEAGUE_SIZE || out.some((x) => x.kind === g.kind)) continue;
    const score = Array.isArray(g.score) && g.score.length === 2 && g.score.every((n) => Number.isInteger(n) && n >= 0 && n < 400) ? [g.score[0], g.score[1]] as [number, number] : undefined;
    out.push({ kind: g.kind, year, state: g.state!, school: g.school!, home: g.home === true, ...(score ? { score } : {}) });
  }
  return out.length ? out : undefined;
}

export interface Banner {
  year: number;
  kind: 'national' | 'state' | 'unbeaten' | 'league' | 'rival';
  title: string;
}
/**
 * The banners a school has earned under this coach, oldest first: a national championship, a state championship, a
 * season without a loss, first place in the regular season. They hang where the coach is now; banners won at another
 * school stayed in that school's gym.
 */
export function banners(d: Pick<Dynasty, 'history' | 'user'>): Banner[] {
  const out: Banner[] = [];
  for (const h of d.history) {
    if ((h.school ?? d.user) !== d.user) continue;
    if (h.national === 'w') out.push({ year: h.year, kind: 'national', title: 'National champions' });
    if (h.champion === d.user) out.push({ year: h.year, kind: 'state', title: 'State champions' });
    if (h.record[1] === 0 && h.record[2] === 0 && h.record[0] > 0) out.push({ year: h.year, kind: 'unbeaten', title: 'Undefeated season' });
    else if (h.place === 1) out.push({ year: h.year, kind: 'league', title: 'Regular season champions' });
  }
  return out;
}
