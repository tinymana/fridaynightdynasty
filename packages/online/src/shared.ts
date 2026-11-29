import { cleanSetup, type GameSetup, type Team, type TeamColors } from '@fnd/core';
import {
  LEAGUE_SIZE, STATES, isFocus, jobOffersFor, setPlanCallUp, closeWeek, createDynasty, createLeague, editSchool, gameSeed, gameSetup, lastWeek, nextSeason, recordLeagueGame, recordOf, seasonOver, settleSeason, simulateWithBox, standings, matchTeams, weekComplete, weekGames,
  type BoxScore, type Dynasty, type FocusId, type JobOffer, type SchoolPlan, type SchoolIdentity, type SeasonRecord, type Standing,
  cleanRecruitPicks, isRecruitId, teamNeeds, type RecruitId, type TeamNeed,
} from '@fnd/league';
import { RoomError, type Coach } from './room';

/**
 * A dynasty shared by friends. Pure state transitions, like the game room: no clock, no storage.
 * Each coach runs one school. A game between two coaches is played in a game room with both of them
 * present; a game against an AI school is played in a room against the AI; games between two AI
 * schools are simulated here, one per check-in so no single request does much work.
 */

export const LEAGUE_CODE = /^[A-Z]{5}$/;

/** A league saved before these fields existed is brought up to date the first time it is touched. */
function normal(l: SharedLeague): void {
  if (!l.dynasty.shared) l.dynasty = { ...l.dynasty, shared: true };
}

/**
 * The whole league as a dynasty, for a coach's read-only book: statistics, records, awards, the paper, the news.
 * `user` is his school, so the pages that have a point of view take his.
 */
export function leagueBook(l: SharedLeague, coachId: string): Dynasty {
  normal(l);
  const you = l.coaches.findIndex((c) => c?.id === coachId);
  // A book is of finished weeks: this week's games that are already in wait for the rest (their numbers are already counted).
  return { ...l.dynasty, results: l.dynasty.results.filter((g) => g.week < l.dynasty.week), user: you >= 0 ? you : 0, callUps: [...(l.dynasty.plans?.[you]?.callUps ?? [])] };
}

export interface SharedLeague {
  code: string;
  state: 'lobby' | 'season';
  dynasty: Dynasty;
  commissioner: Coach;
  /** The coach of each school, by school index; null means the AI runs it. */
  coaches: (Coach | null)[];
  /** Open game rooms for this week's games, keyed "home-away". */
  rooms: Record<string, string>;
  /** Set by the commissioner: the AI finishes this week's unplayed games. */
  forced?: boolean;
  /** What each coach has chosen for next spring's practice, by school index, until the next season starts. */
  nextFocus?: Record<number, FocusId>;
  /** What each coach is recruiting for next season's freshman class, by school. */
  nextRecruits?: Record<number, RecruitId[]>;
  /** Coach ids already credited with a championship, as "year:coach", so a title counts once. */
  credited?: string[];
  createdAt: number;
  updatedAt: number;
}

/** What the game room needs to rebuild the two teams of a league game. */
export interface RoomLeague {
  code: string;
  state: string;
  seed: number;
  year: number;
  week: number;
  home: number;
  away: number;
  prestige: [number, number];
  /** Names and colours of the two schools, when the commissioner has changed them. */
  identity?: [SchoolIdentity, SchoolIdentity];
  /** Each school's call-ups, spring focus and player gains and losses as they stood when the game was opened. */
  plans?: [SchoolPlan | null, SchoolPlan | null];
}

export function leagueTeams(l: RoomLeague): [Team, Team] {
  const league = createLeague(l.state, l.seed);
  league.schools[l.home] = { ...league.schools[l.home], ...l.identity?.[0], prestige: l.prestige[0] };
  league.schools[l.away] = { ...league.schools[l.away], ...l.identity?.[1], prestige: l.prestige[1] };
  // The week is part of it: a player who is hurt or ineligible that week does not dress, for a coach's game as for a simulated one.
  const plans: (SchoolPlan | null | undefined)[] = [];
  plans[l.home] = l.plans?.[0];
  plans[l.away] = l.plans?.[1];
  const d = { league, year: l.year, week: l.week, shared: true, plans };
  return matchTeams(d, l.home, l.away);
}

export function createShared(code: string, coach: Coach, stateCode: unknown, seed: number, setup: unknown, now: number): SharedLeague {
  if (!STATES.some((s) => s.code === stateCode)) throw new RoomError('bad_request', 'Choose a state.');
  return {
    code, state: 'lobby', dynasty: { ...createDynasty(stateCode as string, seed, 0, { quarterMinutes: cleanSetup(setup).quarterMinutes }), shared: true },
    commissioner: coach, coaches: Array<Coach | null>(LEAGUE_SIZE).fill(null), rooms: {}, createdAt: now, updatedAt: now,
  };
}

const identityOf = (s: SchoolIdentity): SchoolIdentity => ({ name: s.name, mascot: s.mascot, abbr: s.abbr, colors: { ...s.colors } });

/** Commissioner only: rename a school or change its colours, at any time. Players, strength and results stay as they are. */
export function editLeagueSchool(l: SharedLeague, coachId: string, school: unknown, identity: unknown, now: number): void {
  if (l.commissioner.id !== coachId) throw new RoomError('not_host', 'Only the commissioner can rename schools.', 403);
  try {
    l.dynasty = { ...l.dynasty, league: editSchool(l.dynasty.league, typeof school === 'number' ? school : -1, identity) };
  } catch (e) {
    throw new RoomError('bad_request', e instanceof Error ? e.message : 'That change is not allowed.');
  }
  l.updatedAt = now;
}

export const schoolOf = (l: SharedLeague, coachId: string): number => l.coaches.findIndex((c) => c?.id === coachId);

/** True while one of this week's games involving the school is being played in a room. */
const inGame = (l: SharedLeague, school: number): boolean => Object.keys(l.rooms).some((k) => k.split('-').map(Number).includes(school));

/** The school goes back to the AI: its coach's choices for next year go with him, and nobody is left to make his call-ups. */
function vacate(l: SharedLeague, school: number): void {
  l.coaches[school] = null;
  for (const k of Object.keys(l.rooms)) if (k.split('-').map(Number).includes(school)) delete l.rooms[k];
  if (l.nextFocus) { const { [school]: _f, ...rest } = l.nextFocus; l.nextFocus = rest; }
  if (l.nextRecruits) { const { [school]: _r, ...rest } = l.nextRecruits; l.nextRecruits = rest; }
  if (l.dynasty.plans) l.dynasty = { ...l.dynasty, plans: l.dynasty.plans.map((p, i) => (p && i === school ? { ...p, callUps: [] } : p)) };
}

/**
 * Takes a school. While the league is gathering a coach may also move to another one. Once the season has started a
 * coach without a school may still join: he takes over a school the AI was running, with its record so far.
 */
export function claimSchool(l: SharedLeague, coach: Coach, school: unknown, now: number): void {
  if (typeof school !== 'number' || !Number.isInteger(school) || school < 0 || school >= LEAGUE_SIZE) throw new RoomError('bad_request', 'Choose a school.');
  if (l.coaches[school] && l.coaches[school]!.id !== coach.id) throw new RoomError('taken', 'Another coach already has that school.');
  if (l.state !== 'lobby') {
    if (schoolOf(l, coach.id) >= 0) throw new RoomError('in_progress', 'You already coach a school. Schools change hands between seasons.');
    if (inGame(l, school)) throw new RoomError('in_progress', 'That school is in the middle of a game. Try again when it ends.');
    l.coaches[school] = coach;
    l.updatedAt = now;
    return;
  }
  const had = schoolOf(l, coach.id);
  if (had >= 0) l.coaches[had] = null;
  l.coaches[school] = coach;
  l.updatedAt = now;
}

/** A coach gives up his school. The AI runs it from here; his games so far stand. */
export function leaveLeague(l: SharedLeague, coachId: string, now: number): void {
  const school = schoolOf(l, coachId);
  if (school < 0) throw new RoomError('bad_request', 'You do not coach a school in this league.');
  vacate(l, school);
  l.updatedAt = now;
}

/** Commissioner only: takes a school away from its coach and gives it to the AI. */
export function removeCoach(l: SharedLeague, coachId: string, school: unknown, now: number): void {
  if (l.commissioner.id !== coachId) throw new RoomError('not_host', 'Only the commissioner can remove a coach.', 403);
  if (typeof school !== 'number' || !Number.isInteger(school) || school < 0 || school >= LEAGUE_SIZE || !l.coaches[school]) throw new RoomError('bad_request', 'No coach has that school.');
  if (l.coaches[school]!.id === coachId) throw new RoomError('bad_request', 'To give up your own school, leave the league.');
  vacate(l, school);
  l.updatedAt = now;
}

/** Commissioner only: hands the league to the coach of another school. */
export function handOverLeague(l: SharedLeague, coachId: string, school: unknown, now: number): void {
  if (l.commissioner.id !== coachId) throw new RoomError('not_host', 'Only the commissioner can hand the league over.', 403);
  const to = typeof school === 'number' && Number.isInteger(school) ? l.coaches[school] ?? null : null;
  if (!to || to.id === coachId) throw new RoomError('bad_request', 'Choose another coach in the league.');
  l.commissioner = { ...to };
  l.updatedAt = now;
}

export function startSeason(l: SharedLeague, coachId: string, now: number): void {
  if (l.commissioner.id !== coachId) throw new RoomError('not_host', 'Only the commissioner can start the season.', 403);
  if (l.state !== 'lobby') throw new RoomError('in_progress', 'The season has already started.');
  if (!l.coaches.some((c) => c !== null)) throw new RoomError('no_opponent', 'At least one coach must take a school.');
  l.state = 'season';
  l.updatedAt = now;
}

const key = (home: number, away: number): string => `${home}-${away}`;
const played = (l: SharedLeague, home: number, away: number): boolean => l.dynasty.results.some((g) => g.week === l.dynasty.week && g.home === home && g.away === away);

/** The game a coach has this week, if any, and whether it is still to be played. */
export function gameOf(l: SharedLeague, coachId: string): { home: number; away: number; done: boolean } | null {
  const school = schoolOf(l, coachId);
  if (school < 0 || l.state !== 'season') return null;
  const g = weekGames(l.dynasty).find(([h, a]) => h === school || a === school);
  return g ? { home: g[0], away: g[1], done: played(l, g[0], g[1]) } : null;
}

/** Everything a game room needs for one of this week's games. */
export function roomLeague(l: SharedLeague, home: number, away: number): { league: RoomLeague; seed: number; setup: GameSetup } {
  const d = l.dynasty;
  return {
    league: {
      code: l.code, state: d.league.state, seed: d.league.seed, year: d.year, week: d.week, home, away, prestige: [d.league.schools[home].prestige, d.league.schools[away].prestige],
      identity: [identityOf(d.league.schools[home]), identityOf(d.league.schools[away])],
      plans: [d.plans?.[home] ?? null, d.plans?.[away] ?? null],
    },
    seed: gameSeed(d, d.week, home, away), setup: gameSetup(d, d.week, home, away),
  };
}

/** Records a finished room game. A result for a week that has moved on, or a game already in, is ignored. */
export function recordGame(l: SharedLeague, r: RoomLeague, score: readonly [number, number], now: number, box?: BoxScore): boolean {
  normal(l);
  if (l.state !== 'season' || r.year !== l.dynasty.year || r.week !== l.dynasty.week || played(l, r.home, r.away)) return false;
  l.dynasty = recordLeagueGame(l.dynasty, { week: r.week, home: r.home, away: r.away, score: [score[0], score[1]] }, box);
  delete l.rooms[key(r.home, r.away)];
  l.updatedAt = now;
  return true;
}

/**
 * Moves the league along by one small step: simulates one game that no coach will play, or closes a finished week.
 * Returns the coach who has just won a championship, if this step decided one.
 */
export function stepLeague(l: SharedLeague, now: number): { champion: Coach | null; changed: boolean } {
  normal(l);
  if (l.state !== 'season' || seasonOver(l.dynasty)) return { champion: null, changed: false };
  for (const [h, a] of weekGames(l.dynasty)) {
    if (played(l, h, a)) continue;
    const human = l.coaches[h] !== null || l.coaches[a] !== null;
    // A game with a coach in it waits for him, unless the commissioner has moved the week on.
    if (human && !l.forced) continue;
    if (human && l.rooms[key(h, a)]) delete l.rooms[key(h, a)];
    const sim = simulateWithBox(l.dynasty, l.dynasty.week, h, a);
    l.dynasty = recordLeagueGame(l.dynasty, sim.result, sim.box);
    l.updatedAt = now;
    return { champion: null, changed: true };
  }
  if (!weekComplete(l.dynasty)) return { champion: null, changed: false };
  const wasFinal = l.dynasty.week === lastWeek(l.dynasty);
  // The last game of the season settles the record books and the awards.
  if (wasFinal) l.dynasty = settleSeason(l.dynasty);
  l.dynasty = closeWeek(l.dynasty);
  l.rooms = {};
  l.forced = false;
  l.updatedAt = now;
  if (!wasFinal) return { champion: null, changed: true };
  const h = l.dynasty.history[l.dynasty.history.length - 1];
  const coach = l.coaches[h.champion];
  const tag = coach ? `${h.year}:${coach.id}` : '';
  if (!coach || l.credited?.includes(tag)) return { champion: null, changed: true };
  l.credited = [...(l.credited ?? []), tag];
  return { champion: coach, changed: true };
}

export function forceWeek(l: SharedLeague, coachId: string, now: number): void {
  if (l.commissioner.id !== coachId) throw new RoomError('not_host', 'Only the commissioner can move the week on.', 403);
  if (l.state !== 'season' || seasonOver(l.dynasty)) throw new RoomError('bad_request', 'There is no week in progress.');
  l.forced = true;
  l.updatedAt = now;
}

export function nextSharedSeason(l: SharedLeague, coachId: string, now: number): void {
  if (l.commissioner.id !== coachId) throw new RoomError('not_host', 'Only the commissioner can start the next season.', 403);
  if (l.state !== 'season' || !seasonOver(l.dynasty)) throw new RoomError('bad_request', 'The season is not over.');
  // A league that began before brackets finishes its year with first against second and gets a bracket from here on.
  const { bracket: _was, ...rest } = l.dynasty;
  // Each coach's spring choice goes in; a school whose coach chose nothing works on what the league decides.
  l.dynasty = nextSeason(rest, undefined, l.nextFocus ?? {}, l.nextRecruits ?? {});
  l.nextFocus = {};
  l.nextRecruits = {};
  l.rooms = {};
  l.forced = false;
  l.updatedAt = now;
}

/** A coach calls a junior varsity player up, or sends one back down. It counts from the next game that is opened. */
export function setLeagueCallUp(l: SharedLeague, coachId: string, playerId: unknown, up: unknown, now: number): void {
  normal(l);
  const school = schoolOf(l, coachId);
  if (school < 0) throw new RoomError('bad_request', 'You do not coach a school in this league.', 403);
  if (l.state !== 'season' || seasonOver(l.dynasty)) throw new RoomError('bad_request', 'Call-ups are made during the season.');
  if (typeof playerId !== 'string' || playerId.length > 60) throw new RoomError('bad_request', 'Choose a player.');
  try {
    l.dynasty = setPlanCallUp(l.dynasty, school, playerId, up === true);
  } catch (e) {
    throw new RoomError('bad_request', e instanceof Error ? `${e.message[0]!.toUpperCase()}${e.message.slice(1)}.` : 'That call-up is not allowed.');
  }
  l.updatedAt = now;
}

/** A coach chooses the position groups he recruits for next season's freshmen. Chosen once the season is over. */
export function setLeagueRecruits(l: SharedLeague, coachId: string, picks: unknown, now: number): void {
  normal(l);
  const school = schoolOf(l, coachId);
  if (school < 0) throw new RoomError('bad_request', 'You do not coach a school in this league.', 403);
  if (l.state !== 'season' || !seasonOver(l.dynasty)) throw new RoomError('bad_request', 'Recruiting is done once the season is over.');
  if (!Array.isArray(picks) || picks.some((p) => !isRecruitId(p))) throw new RoomError('bad_request', 'Choose the positions to recruit.');
  l.nextRecruits = { ...(l.nextRecruits ?? {}), [school]: cleanRecruitPicks(picks) };
  l.updatedAt = now;
}

/** A coach chooses what his school works on in spring practice. Chosen once the season is over, used when the next one starts. */
export function setLeagueFocus(l: SharedLeague, coachId: string, focus: unknown, now: number): void {
  normal(l);
  const school = schoolOf(l, coachId);
  if (school < 0) throw new RoomError('bad_request', 'You do not coach a school in this league.', 403);
  if (l.state !== 'season' || !seasonOver(l.dynasty)) throw new RoomError('bad_request', 'Spring practice is chosen once the season is over.');
  if (!isFocus(focus)) throw new RoomError('bad_request', 'Choose what to work on.');
  l.nextFocus = { ...(l.nextFocus ?? {}), [school]: focus };
  l.updatedAt = now;
}

/** The jobs a coach has been offered once the season is over: losing schools that have no coach of their own. */
export function leagueJobs(l: SharedLeague, coachId: string): JobOffer[] {
  const school = schoolOf(l, coachId);
  if (school < 0 || l.state !== 'season') return [];
  return jobOffersFor(l.dynasty, school, (s) => l.coaches[s] === null);
}

/**
 * A coach takes another school's job between seasons. The school he leaves goes to the AI, with its players and
 * everything they have gained; the spring practice he had chosen is dropped, and he chooses again at his new school.
 * Two coaches may be offered the same job: the first to take it gets it.
 */
export function takeLeagueJob(l: SharedLeague, coach: Coach, school: unknown, now: number): void {
  normal(l);
  const had = schoolOf(l, coach.id);
  if (had < 0) throw new RoomError('bad_request', 'You do not coach a school in this league.', 403);
  if (l.state !== 'season' || !seasonOver(l.dynasty)) throw new RoomError('bad_request', 'Jobs open once the season is over.');
  if (typeof school !== 'number' || !Number.isInteger(school) || !leagueJobs(l, coach.id).some((o) => o.school === school)) {
    throw new RoomError(typeof school === 'number' && l.coaches[school] ? 'taken' : 'bad_request', typeof school === 'number' && l.coaches[school] ? 'Another coach has just taken that job.' : 'That school has not offered you the job.');
  }
  l.coaches[had] = null;
  l.coaches[school] = coach;
  if (l.nextFocus) {
    const { [had]: _old, [school]: _new, ...rest } = l.nextFocus;
    l.nextFocus = rest;
  }
  if (l.nextRecruits) {
    const { [had]: _o, [school]: _n, ...rest } = l.nextRecruits;
    l.nextRecruits = rest;
  }
  // Nobody is left to make the old school's call-ups, and the new school starts with none of his.
  if (l.dynasty.plans) l.dynasty = { ...l.dynasty, plans: l.dynasty.plans.map((p, i) => (p && (i === had || i === school) ? { ...p, callUps: [] } : p)) };
  l.updatedAt = now;
}

export interface LeagueGameView {
  home: number;
  away: number;
  score: [number, number] | null;
  /** True for each side run by a coach rather than the AI. */
  human: [boolean, boolean];
  /** A room is open for this game: someone is in it or waiting. */
  open: boolean;
  weather: string;
}

export interface LeagueView {
  code: string;
  state: SharedLeague['state'];
  /** This season ends with semifinals and a final. */
  bracket: boolean;
  stateCode: string;
  seed: number;
  year: number;
  week: number;
  over: boolean;
  quarterMinutes: number;
  schools: { name: string; mascot: string; abbr: string; colors: TeamColors; prestige: number; coach: string | null }[];
  /** Your school, or -1 if you have not taken one. */
  you: number;
  isCommissioner: boolean;
  commissioner: string;
  standings: Standing[];
  games: LeagueGameView[];
  lastWeek: { home: number; away: number; score: [number, number] }[];
  history: SeasonRecord[];
  /** Your own record this season. */
  record: [number, number, number];
  /** Your own plan: what you worked on this spring (null if the league decided), what you have chosen for next spring, and how many call-ups you have made. */
  plan: { focus: FocusId | null; next: FocusId | null; callUps: number; recruits: RecruitId[] | null };
  /** What your school needs for next season, once this one is over: worst first. */
  needs: TeamNeed[];
  forced: boolean;
  /** Jobs you have been offered, once the season is over. */
  jobs: JobOffer[];
}

export function viewLeague(l: SharedLeague, coachId: string): LeagueView {
  normal(l);
  const d = l.dynasty;
  const over = seasonOver(d);
  const you = schoolOf(l, coachId);
  const games: LeagueGameView[] = l.state === 'season' && !over ? weekGames(d).map(([h, a]) => {
    const r = d.results.find((g) => g.week === d.week && g.home === h && g.away === a);
    return { home: h, away: a, score: r ? [r.score[0], r.score[1]] : null, human: [l.coaches[h] !== null, l.coaches[a] !== null], open: !!l.rooms[key(h, a)], weather: gameSetup(d, d.week, h, a).weather };
  }) : [];
  return {
    code: l.code, state: l.state, bracket: !!d.bracket, stateCode: d.league.state, seed: d.league.seed, year: d.year, week: d.week, over, quarterMinutes: d.setup.quarterMinutes,
    schools: d.league.schools.map((s, i) => ({ name: s.name, mascot: s.mascot, abbr: s.abbr, colors: s.colors, prestige: s.prestige, coach: l.coaches[i]?.name ?? null })),
    you, isCommissioner: l.commissioner.id === coachId, commissioner: l.commissioner.name,
    standings: standings(d.results), games,
    lastWeek: d.week > 0 ? d.results.filter((g) => g.week === d.week - 1).map((g) => ({ home: g.home, away: g.away, score: [g.score[0], g.score[1]] })) : [],
    history: d.history, record: you >= 0 ? recordOf(d.results, you) : [0, 0, 0], forced: !!l.forced,
    jobs: over ? leagueJobs(l, coachId) : [],
    plan: { focus: d.plans?.[you]?.focus ?? null, next: l.nextFocus?.[you] ?? null, callUps: d.plans?.[you]?.callUps?.length ?? 0, recruits: l.nextRecruits?.[you] ?? null },
    needs: over && you >= 0 ? teamNeeds(d, you) : [],
  };
}

export const roomKey = key;
