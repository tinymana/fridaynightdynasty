import type { DefDecision, DefFront, DefScheme, GamePlan, KickStyle, OffDecision, OffPlay, PlayTag, Rng, SchemeKind, Situation } from '@fnd/core';
import { RULES } from '@fnd/core';

/** Coach AI: play calls, fourth-down choices, tries, kneel-downs and timeouts. Depends only on the game situation. */

export const DEFAULT_PLAN: GamePlan = { passBias: 0, aggression: 1 };
/** Seconds run off between snaps while the clock runs, and the length of a kneel-down. Mirrors the rules constants. */
const RUNOFF = RULES.runoffSeconds;
const KNEEL_SECONDS = 3;
const WARNING = RULES.warningSeconds;

export const fieldGoalDistance = (yardLine: number): number => 100 - yardLine + 17;
/** High school kickers: a good one is reliable to about 40 yards. */
export const fieldGoalRange = (kicking: number): number => 22 + kicking * 0.25;

export function passChance(s: Situation, plan: GamePlan = DEFAULT_PLAN): number {
  let p: number;
  // High school football is run first: about six snaps in ten on the ground.
  if (s.down === 1) p = 0.29;
  else if (s.down === 2) p = s.distance >= 7 ? 0.5 : s.distance <= 3 ? 0.2 : 0.34;
  else p = s.distance >= 6 ? 0.8 : s.distance >= 3 ? 0.5 : 0.16;
  if (s.quarter === 4 && s.clock < 300) p += s.scoreDiff < 0 ? 0.36 : s.scoreDiff > 0 ? -0.3 : 0;
  if (s.quarter === 2 && s.clock < 45) p += 0.3;
  if (s.yardLine >= 97) p -= 0.15;
  p += plan.passBias * 0.08;
  return p < 0.05 ? 0.05 : p > 0.95 ? 0.95 : p;
}

/** True when the offense can end the game (or half) by kneeling on every remaining down. */
export function canKneelOut(s: Situation): boolean {
  // Overtime has no clock to run out.
  if (s.quarter > 4) return false;
  const kneels = 4 - s.down;
  if (kneels <= 0) return false;
  // The two-minute warning stops the clock once, like a timeout the offense did not ask for.
  const stops = s.oppTimeouts + (s.clock > WARNING ? 1 : 0);
  const burn = kneels * KNEEL_SECONDS + Math.max(0, kneels - stops) * RUNOFF;
  return s.clock <= burn;
}

/**
 * Clock management. Timeouts are kept for when they are worth the most: the offense hurries first and stops the clock
 * late, the defense stops it to get the ball back, and nobody burns one just before the two-minute warning.
 */
export function wantsTimeout(s: Situation, onOffense: boolean): boolean {
  if (!s.clockRunning || s.timeouts <= 0 || s.quarter > 4 || s.phase !== 'scrimmage') return false;
  const half = s.quarter === 2;
  const late = s.quarter === 4;
  if (!half && !late) return false;
  // The warning is about to stop the clock for free.
  if (s.clock > WARNING && s.clock - WARNING <= 15) return false;
  if (onOffense) {
    if (late && s.scoreDiff < 0) return s.clock <= 100;
    if (late && s.scoreDiff === 0) return s.clock <= 45 && s.yardLine > 40;
    return half && s.clock <= 60 && s.yardLine > 45;
  }
  // On defense: every stop is a chance to get the ball back with time to use it.
  if (late && s.scoreDiff < 0) return s.scoreDiff >= -16 && s.clock <= 200;
  if (late && s.scoreDiff === 0) return s.clock <= 100 && s.down >= 3 && s.yardLine < 50;
  return half && s.clock <= 75 && s.down >= 3 && s.distance >= 4 && s.yardLine < 40;
}

/** The last kick of a half: in range, and the clock about to run out on a chance at points that matter. */
function lastKick(s: Situation, inRange: boolean): OffDecision | null {
  if (!inRange || s.phase !== 'scrimmage' || s.down === 4) return null;
  const matters = s.quarter === 2 || (s.quarter === 4 && s.scoreDiff <= 0 && s.scoreDiff >= -3);
  if (!matters) return null;
  // Clock stopped, or a timeout to stop it: run plays until there is only time for the kick.
  if (!s.clockRunning || s.timeouts > 0) return s.clock <= 8 ? { kind: 'fieldGoal', timeout: s.clockRunning } : null;
  // No way to stop it: the kicking team has to run on while there is still time to line up.
  return s.clock <= RUNOFF + 25 ? { kind: 'fieldGoal' } : null;
}

function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rng: Rng): T {
  let total = 0;
  for (const it of items) total += weight(it);
  let roll = rng.float() * total;
  for (const it of items) {
    roll -= weight(it);
    if (roll < 0) return it;
  }
  return items[items.length - 1];
}

function playWeight(p: OffPlay, s: Situation, desperate: boolean): number {
  const has = (t: PlayTag): boolean => p.tags.includes(t);
  let w = 1;
  if (p.kind === 'run') {
    if (s.distance <= 2 || s.yardLine >= 95) w *= has('power') ? 3 : has('outside') ? 0.6 : 1.2;
    else if (has('power') && s.distance >= 8) w *= 0.6;
    if (has('outside') && s.down === 1) w *= 1.2;
  } else {
    const long = s.distance >= 12 || desperate;
    if (long) w *= has('deep') ? 2.5 : has('mid') ? 2 : has('quick') ? 0.35 : 0.6;
    else if (s.distance <= 4) w *= has('quick') ? 2.5 : has('short') ? 2 : has('deep') ? 0.4 : 1;
    else w *= has('mid') ? 1.6 : 1;
    if (s.yardLine >= 85 && has('deep')) w *= 0.2;
  }
  return w;
}

/** Picks a play from the book for the situation, honouring the run-pass lean of the game plan. */
export function choosePlay(s: Situation, book: readonly OffPlay[], rng: Rng, plan: GamePlan = DEFAULT_PLAN): OffPlay {
  const desperate = s.quarter === 4 && s.clock < 300 && s.scoreDiff < 0;
  const wantPass = rng.chance(passChance(s, plan));
  const pool = book.filter((p) => p.kind === (wantPass ? 'pass' : 'run'));
  return weightedPick(pool.length ? pool : book, (p) => playWeight(p, s, desperate), rng);
}

function goForIt(s: Situation, plan: GamePlan): boolean {
  const a = plan.aggression;
  if (a <= 0) return s.distance <= 1 && s.yardLine >= 60;
  if (a === 1) return (s.distance <= 3 && s.yardLine >= 55) || (s.distance <= 1 && s.yardLine >= 40);
  return (s.distance <= 3 && s.yardLine >= 45) || (s.distance <= 1 && s.yardLine >= 30);
}

/** True when the offense should rush to the line: behind or level late in the game, or driving as the half runs out. */
export function wantsHurry(s: Situation): boolean {
  if (!s.clockRunning || s.phase !== 'scrimmage') return false;
  if (s.quarter === 4 && s.scoreDiff < 0 && s.clock < 240) return true;
  if (s.quarter === 4 && s.scoreDiff === 0 && s.clock < 90) return true;
  return s.quarter === 2 && s.clock < 75 && s.yardLine > 40;
}

export function aiOffense(s: Situation, book: readonly OffPlay[], rng: Rng, plan: GamePlan = DEFAULT_PLAN): OffDecision {
  const d = offenseCall(s, book, rng, plan);
  // Out of timeouts, or saving them: hurry instead of letting the clock run.
  return d.kind === 'play' && !d.timeout && wantsHurry(s) ? { ...d, hurry: true } : d;
}

function offenseCall(s: Situation, book: readonly OffPlay[], rng: Rng, plan: GamePlan): OffDecision {
  const play = choosePlay(s, book, rng, plan);

  if (s.phase === 'conversion') {
    // scoreDiff already includes the touchdown.
    const late = s.quarter === 4;
    const chart = s.scoreDiff === -2 || s.scoreDiff === -5 || s.scoreDiff === -10 || s.scoreDiff === 1 || s.scoreDiff === 5;
    const chase = (late && chart) || (plan.aggression >= 2 && s.quarter >= 3 && (s.scoreDiff === -2 || s.scoreDiff === 1));
    return chase ? { kind: 'play', playId: play.id } : { kind: 'patKick' };
  }

  if (s.scoreDiff > 0 && s.quarter === 4 && canKneelOut(s)) return { kind: 'kneel' };
  const fgDist = fieldGoalDistance(s.yardLine);
  const inRange = fgDist <= fieldGoalRange(s.kicking);
  if (s.quarter === 2 && s.clock <= 15 && !inRange && s.yardLine < 50 && s.down < 4) return { kind: 'kneel' };

  const kick = lastKick(s, inRange);
  if (kick) return kick;
  const timeout = wantsTimeout(s, true);
  // Overtime from the ten: on fourth down take the field goal unless only a touchdown keeps the game alive. Never punt.
  if (s.quarter > 4 && s.down === 4) return s.scoreDiff < -3 ? { kind: 'play', playId: play.id } : { kind: 'fieldGoal' };
  if (s.down === 4) {
    const desperate = s.quarter === 4 && s.clock < 300 && s.scoreDiff < 0;
    if (desperate && (s.scoreDiff < -3 || !inRange)) return { kind: 'play', playId: play.id, timeout };
    if (s.quarter === 2 && s.clock < 20 && inRange) return { kind: 'fieldGoal', timeout };
    const go = goForIt(s, plan);
    if (inRange) {
      const shortGoal = s.distance <= 1 && s.yardLine >= 95 && plan.aggression >= 1;
      if (shortGoal || (go && plan.aggression >= 2 && s.distance <= 2)) return { kind: 'play', playId: play.id, timeout };
      return { kind: 'fieldGoal', timeout };
    }
    if (go) return { kind: 'play', playId: play.id, timeout };
    // Too far to kick, too close to punt.
    if (s.yardLine >= 65 && plan.aggression >= 1) return { kind: 'play', playId: play.id, timeout };
    return { kind: 'punt', timeout };
  }
  return { kind: 'play', playId: play.id, timeout };
}

/** Fronts that load the box, and the one that empties it. */
const HEAVY_FRONTS: readonly string[] = ['52', '44'];
const LIGHT_FRONTS: readonly string[] = ['nickel'];
/** How often a quarterback who sees the wrong look gets out of the play. */
export const AUDIBLE_RATE = 0.18;

/**
 * The check at the line. A run called into a loaded box becomes a quick or short pass; a pass called against
 * a light box on a makeable down becomes a run. Only plays from the formation already lined up. Null: run the call.
 */
export function aiAudible(s: Situation, called: OffPlay, frontId: string, book: readonly OffPlay[], rng: Rng, rate = AUDIBLE_RATE): string | null {
  const same = book.filter((p) => p.formation === called.formation && p.id !== called.id);
  let pool: OffPlay[] = [];
  if (called.kind === 'run' && HEAVY_FRONTS.includes(frontId) && s.distance >= 5 && s.yardLine < 95) {
    pool = same.filter((p) => p.kind === 'pass' && (p.tags.includes('quick') || p.tags.includes('short')));
  } else if (called.kind === 'pass' && LIGHT_FRONTS.includes(frontId) && s.distance <= 6 && !(s.quarter === 4 && s.clock < 300 && s.scoreDiff < 0)) {
    pool = same.filter((p) => p.kind === 'run');
  }
  if (!pool.length || !rng.chance(rate)) return null;
  return pool[rng.int(0, pool.length - 1)].id;
}

/** Kickoff call: onside when behind late, a squib to kill the last seconds of a half, deep otherwise. */
export function aiKickoff(quarter: number, clock: number, lead: number): KickStyle {
  if (quarter >= 4 && lead < 0 && (clock <= 150 || (clock <= 300 && lead <= -9))) return 'onside';
  if ((quarter === 2 || quarter >= 4) && clock <= 15 && lead >= 0) return 'squib';
  return 'deep';
}

/**
 * `lean` is what a sharp defensive coach has learned from this offense's calls so far in the game: how often it
 * has thrown in spots like this one. Given, it counts for more than what any offense would do here.
 */
export function aiDefense(s: Situation, fronts: readonly DefFront[], schemes: readonly DefScheme[], rng: Rng, lean?: number, trust = 0.7): DefDecision {
  // The defense sees the same situation from the other sideline: scoreDiff is its own.
  const offenseView: Situation = { ...s, scoreDiff: -s.scoreDiff };
  const p = lean === undefined ? passChance(offenseView) : passChance(offenseView) * (1 - trust) + lean * trust;
  const short = s.distance <= 2 && s.down >= 3;
  const goalLine = s.yardLine >= 96;
  const prevent = s.quarter === 4 && s.scoreDiff > 0 && s.clock < 120 && s.distance >= 8;

  let w: Record<SchemeKind, number>;
  if (prevent) w = { pass: 0.8, balanced: 0.2, blitz: 0, run: 0 };
  else if (short || goalLine) w = { run: 0.6, balanced: 0.25, blitz: 0.15, pass: 0 };
  else if (p > 0.7) w = { pass: 0.5, blitz: 0.25, balanced: 0.25, run: 0 };
  else if (p < 0.4) w = { run: 0.4, balanced: 0.45, blitz: 0.15, pass: 0 };
  else w = { balanced: 0.4, run: 0.2, pass: 0.25, blitz: 0.15 };
  // Prevent is for protecting a late lead and almost nothing else.
  // The lean is by kind of call, shared among the calls of that kind, so a bigger call sheet does not change the mix.
  const ofKind = (k: SchemeKind): number => schemes.reduce((n, c) => n + (c.kind === k ? (c.id === 'prevent' ? (prevent ? 3 : 0.05) : 1) : 0), 0);
  const scheme = weightedPick(schemes, (c) => (w[c.kind] * (c.id === 'prevent' ? (prevent ? 3 : 0.05) : 1)) / ofKind(c.kind), rng);

  let fw: Record<string, number>;
  if (prevent) fw = { nickel: 0.9, '43': 0.1 };
  else if (short || goalLine) fw = { '52': 0.6, '44': 0.25, '43': 0.15 };
  else if (p > 0.7) fw = { nickel: 0.7, '43': 0.2, '34': 0.1 };
  else if (p < 0.4) fw = { '43': 0.35, '52': 0.25, '44': 0.2, '34': 0.2 };
  else fw = { '43': 0.4, '34': 0.25, nickel: 0.15, '44': 0.1, '52': 0.1 };
  const front = weightedPick(fronts, (f) => fw[f.id] ?? 0.0001, rng);

  // Fourth and long outside scoring range is a punt almost every time: now and then, come after it.
  const block = s.down === 4 && s.distance >= 5 && s.yardLine < 60 && rng.chance(0.1);
  return block ? { frontId: front.id, callId: scheme.id, timeout: wantsTimeout(s, false), block: true } : { frontId: front.id, callId: scheme.id, timeout: wantsTimeout(s, false) };
}
