import { Rng, clamp, hashString, type Group, type Ratings, type Team } from '@fnd/core';

/**
 * Running the program: the part of a head coach's job that is not on the field. Booster money comes in after each
 * season, and buys facilities and assistant coaches. The community keeps score too: meet the season's goals and it is
 * behind the coach, miss them year after year and the board lets him go.
 *
 * Everything here belongs to a solo dynasty. It is small on purpose: every facility and assistant at its best is worth
 * about two rating points to the team, so the league stays a contest.
 */

export const OFFICE_MAX = 3;
export const FACILITIES = [
  { id: 'weights', name: 'Weight room', desc: 'Stronger players who last longer.', effect: (n: number) => `Every player: +${n} power and +${n} stamina.` },
  { id: 'film', name: 'Film room', desc: 'The week of practice counts for more.', effect: (n: number) => `Your weekly practice is worth ${n} more.` },
  { id: 'stadium', name: 'Stadium', desc: 'A louder Friday night at home.', effect: (n: number) => `At home, every player: +${n} awareness.` },
] as const;
export type FacilityId = (typeof FACILITIES)[number]['id'];
/** What the next level costs, by the level a facility is at now. */
export const FACILITY_COST = [4, 8, 12] as const;

export const STAFF_ROLES = [
  { id: 'oc', name: 'Offensive coordinator', effect: (n: number) => `Offense: +${n} awareness.` },
  { id: 'dc', name: 'Defensive coordinator', effect: (n: number) => `Defense: +${n} awareness.` },
  { id: 'rc', name: 'Recruiting coordinator', effect: (n: number) => `Freshmen arrive ${n} ${n === 1 ? 'point' : 'points'} better across the board in their first year.` },
] as const;
export type RoleId = (typeof STAFF_ROLES)[number]['id'];
/** What an assistant costs to hire, by grade 1 to 3. */
export const STAFF_COST = [0, 3, 6, 10] as const;
export const STAFF_GRADES = ['', 'Steady', 'Sharp', 'Outstanding'] as const;

export interface Assistant {
  name: string;
  /** 1 to 3. */
  grade: number;
}
export interface Office {
  /** Booster money in hand. */
  money: number;
  facilities: Record<FacilityId, number>;
  staff: Record<RoleId, Assistant | null>;
  /** How far the community is behind the coach, 0 to 100. */
  support: number;
  /** Seasons in a row that ended with support at the bottom. */
  heat: number;
  /** The last season whose booster money and support have been counted. */
  settled?: number;
  /** The board has let the coach go: he has to take another job before next season. */
  fired?: boolean;
  /**
   * What has been bought since the season ended. It is built over the summer and takes effect when the next season
   * starts, so the season just played is still the one that was played.
   */
  next?: { facilities: Record<FacilityId, number>; staff: Record<RoleId, Assistant | null> };
}
/** The office as it will be next season: what is there now, with this off-season's building and hiring. */
export const planned = (o: Office): NonNullable<Office['next']> => o.next ?? { facilities: o.facilities, staff: o.staff };
/** The start of a season: the summer's work is finished. */
export function openSeason(o: Office): Office {
  const { next, ...rest } = o;
  return next ? { ...rest, facilities: next.facilities, staff: next.staff } : rest;
}

export const SUPPORT_START = 50;
/** At or below this at the end of a season, the board is unhappy. Two such seasons in a row and the coach is let go. */
export const SUPPORT_FLOOR = 20;

export const newOffice = (): Office => ({ money: 2, facilities: { weights: 0, film: 0, stadium: 0 }, staff: { oc: null, dc: null, rc: null }, support: SUPPORT_START, heat: 0 });

const level = (n: unknown): number => (Number.isInteger(n) ? clamp(n as number, 0, OFFICE_MAX) : 0);
/** A saved office made safe to use, or a fresh one. */
export function cleanOffice(raw: unknown): Office {
  const o = raw as Partial<Office> | null;
  const out = newOffice();
  if (!o || typeof o !== 'object') return out;
  if (Number.isInteger(o.money)) out.money = clamp(o.money!, 0, 999);
  for (const f of FACILITIES) out.facilities[f.id] = level((o.facilities as Record<string, unknown> | undefined)?.[f.id]);
  for (const r of STAFF_ROLES) {
    const a = (o.staff as Record<string, Partial<Assistant> | null> | undefined)?.[r.id];
    if (a && typeof a.name === 'string' && level(a.grade) >= 1) out.staff[r.id] = { name: a.name.slice(0, 40), grade: level(a.grade) };
  }
  if (typeof o.support === 'number' && Number.isFinite(o.support)) out.support = clamp(Math.round(o.support), 0, 100);
  if (Number.isInteger(o.heat)) out.heat = clamp(o.heat!, 0, 9);
  if (Number.isInteger(o.settled)) out.settled = o.settled;
  if (o.fired === true) out.fired = true;
  if (o.next && typeof o.next === 'object') {
    const n = cleanOffice({ facilities: o.next.facilities, staff: o.next.staff });
    out.next = { facilities: n.facilities, staff: n.staff };
  }
  return out;
}

export interface SeasonLine {
  wins: number;
  /** He played in the semifinals or the final. */
  playoffs: boolean;
  champion: boolean;
  /** Goals met, and goals set. */
  goals: [number, number];
}

export interface Income {
  lines: { text: string; money: number }[];
  total: number;
}
/** What the boosters give after a season. */
export function boosterIncome(s: SeasonLine): Income {
  const lines = [
    { text: 'The boosters\' yearly gift', money: 2 },
    { text: `${s.wins} ${s.wins === 1 ? 'win' : 'wins'}`, money: Math.floor(s.wins / 2) },
    ...(s.playoffs ? [{ text: 'A playoff season', money: 2 }] : []),
    ...(s.champion ? [{ text: 'State champions', money: 3 }] : []),
    ...(s.goals[0] ? [{ text: `${s.goals[0]} of ${s.goals[1]} goals met`, money: s.goals[0] }] : []),
  ];
  return { lines, total: lines.reduce((n, l) => n + l.money, 0) };
}

/** How the community's support moves after a season: up for each goal met, down for each missed, and a title is remembered. */
export function supportAfter(support: number, s: SeasonLine): number {
  const met = s.goals[0];
  const missed = s.goals[1] - s.goals[0];
  return clamp(support + met * 8 - missed * 4 + (s.champion ? 10 : 0), 0, 100);
}

/** Counts a finished season once: the money comes in, support moves, and a coach at the bottom twice running is let go. */
export function settle(o: Office, year: number, s: SeasonLine): Office {
  if (o.settled !== undefined && o.settled >= year) return o;
  const support = supportAfter(o.support, s);
  const heat = support <= SUPPORT_FLOOR ? o.heat + 1 : 0;
  return { ...o, money: o.money + boosterIncome(s).total, support, heat, settled: year, ...(heat >= 2 ? { fired: true } : {}) };
}

const FIRST = ['Bill', 'Ray', 'Tom', 'Gus', 'Hank', 'Dale', 'Walt', 'Earl', 'Marcus', 'Luis', 'Andre', 'Kenji', 'Sam', 'Vic', 'Otis', 'Pete', 'Reggie', 'Manny', 'Curt', 'Lonnie'];
const LAST = ['Novak', 'Castillo', 'Whitfield', 'Okafor', 'Brandt', 'Yamada', 'Ruiz', 'Hollis', 'Pruitt', 'Dawson', 'Kowalski', 'Mendez', 'Stokes', 'Tran', 'Abbott', 'Greer', 'Lindqvist', 'Boone', 'Farrow', 'Nakai'];

export interface StaffCandidate extends Assistant {
  cost: number;
}
/** The three coaches looking for that job this off-season: one of each grade, the same three every time it is asked. */
export function candidates(leagueSeed: number, year: number, school: number, role: RoleId): StaffCandidate[] {
  const rng = Rng.stream(hashString(`${leagueSeed}:${school}`), `staff:${year}:${role}`);
  return [1, 2, 3].map((grade) => ({ name: `${FIRST[rng.int(0, FIRST.length - 1)]} ${LAST[rng.int(0, LAST.length - 1)]}`, grade, cost: STAFF_COST[grade]! }));
}

export function upgradeFacility(o: Office, id: FacilityId): Office {
  const p = planned(o);
  const at = p.facilities[id];
  if (at === undefined) throw new Error('no such facility');
  if (at >= OFFICE_MAX) throw new Error('that is as good as it gets');
  const cost = FACILITY_COST[at]!;
  if (o.money < cost) throw new Error('the boosters have not given enough for that');
  return { ...o, money: o.money - cost, next: { ...p, facilities: { ...p.facilities, [id]: at + 1 } } };
}

export function hire(o: Office, role: RoleId, c: StaffCandidate): Office {
  if (o.money < c.cost) throw new Error('the boosters have not given enough for that');
  const p = planned(o);
  return { ...o, money: o.money - c.cost, next: { ...p, staff: { ...p.staff, [role]: { name: c.name, grade: c.grade } } } };
}

const OFFENSE: readonly Group[] = ['QB', 'RB', 'WR', 'TE', 'OL'];
const DEFENSE: readonly Group[] = ['DL', 'LB', 'CB', 'S'];
const add = (r: Ratings, key: keyof Ratings, n: number): void => { r[key] = Math.min(99, r[key] + n); };

/** The team as the office has built it: the weight room, the coordinators and the freshman class the recruiter brought in. */
export function officeTeam(team: Team, o: Office): Team {
  const w = o.facilities.weights;
  const oc = o.staff.oc?.grade ?? 0;
  const dc = o.staff.dc?.grade ?? 0;
  const rc = o.staff.rc?.grade ?? 0;
  if (!w && !oc && !dc && !rc) return team;
  return {
    ...team,
    roster: team.roster.map((p) => {
      const r = { ...p.ratings };
      if (w) { add(r, 'power', w); add(r, 'stamina', w); }
      if (oc && OFFENSE.includes(p.pos)) add(r, 'awareness', oc);
      if (dc && DEFENSE.includes(p.pos)) add(r, 'awareness', dc);
      if (rc && p.year === 1) for (const k of Object.keys(r) as (keyof Ratings)[]) if (k !== 'stamina') add(r, k, rc);
      return { ...p, ratings: r };
    }),
  };
}

/** The same team on its own field: the stadium is worth a little awareness to everyone in the home colours. */
export function officeHome(team: Team, o: Office): Team {
  const s = o.facilities.stadium;
  if (!s) return team;
  return { ...team, roster: team.roster.map((p) => { const r = { ...p.ratings }; add(r, 'awareness', s); return { ...p, ratings: r }; }) };
}

/** How much more a week of practice is worth with the film room. */
export const filmBonus = (o: Office): number => o.facilities.film;
