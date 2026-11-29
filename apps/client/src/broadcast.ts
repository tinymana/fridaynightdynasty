import type { PlayEvent, Player, Team } from '@fnd/core';
import { boxScore, type StatLine } from '@fnd/league';

/**
 * The broadcast layer: what a Friday night telecast puts on screen around a play. A lower third names the player who
 * made the play and gives his line for the night, and a drive summary follows a score. Everything here is read from
 * the play-by-play; nothing changes the game.
 */

const POSITIONS: Record<string, string> = { QB: 'Quarterback', RB: 'Running back', WR: 'Receiver', TE: 'Tight end', OL: 'Lineman', DL: 'Defensive line', LB: 'Linebacker', DB: 'Defensive back', K: 'Kicker', P: 'Punter' };
const YEARS = ['', 'Freshman', 'Sophomore', 'Junior', 'Senior'];
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export interface LowerThird {
  team: 0 | 1;
  player: Player;
  /** His line for the night, as a telecast would read it. */
  line: string;
}

/** A player's night in one line, leading with what he does most. */
export function statLine(l: StatLine): string {
  const parts: string[] = [];
  if (l.passAtt) parts.push(`${l.passComp} of ${l.passAtt}, ${plural(l.passYds, 'yard')}${l.passTd ? `, ${l.passTd} TD` : ''}${l.passInt ? `, ${l.passInt} INT` : ''}`);
  if (l.rushAtt && !(l.passAtt && l.rushAtt < 3)) parts.push(`${plural(l.rushAtt, 'carry', 'carries')}, ${plural(l.rushYds, 'yard')}${l.rushTd ? `, ${l.rushTd} TD` : ''}`);
  if (l.rec) parts.push(`${plural(l.rec, 'catch', 'catches')}, ${plural(l.recYds, 'yard')}${l.recTd ? `, ${l.recTd} TD` : ''}`);
  const d: string[] = [];
  if (l.tackles) d.push(plural(l.tackles, 'tackle'));
  if (l.sacks) d.push(plural(l.sacks, 'sack'));
  if (l.ints) d.push(plural(l.ints, 'interception'));
  if (d.length) parts.push(d.join(', '));
  if (l.fgAtt) parts.push(`${l.fgMade} of ${l.fgAtt} field goals`);
  return parts.slice(0, 2).join(' · ');
}

/** Who the camera finds after this play, if anyone: the scorer, the thief, the man with the sack, the back who broke one. */
export function lowerThird(e: PlayEvent, events: readonly PlayEvent[], teams: readonly [Team, Team]): LowerThird | null {
  const f = e.flags;
  const off = e.offense;
  const def = (1 - off) as 0 | 1;
  let pick: { team: 0 | 1; id: string | undefined } | null = null;
  if (e.type === 'pass' && f.interception) pick = { team: def, id: e.tackler };
  else if (e.type === 'pass' && f.sack) pick = { team: def, id: e.tackler };
  else if (f.touchdown && !f.defensiveTouchdown && (e.type === 'run' || e.type === 'pass')) pick = { team: off, id: e.type === 'pass' ? e.receiver : e.rusher };
  else if (e.type === 'pass' && f.complete && e.yards >= 18) pick = { team: off, id: e.receiver };
  else if (e.type === 'run' && e.yards >= 12) pick = { team: off, id: e.rusher };
  else if (e.type === 'fieldGoal' && f.good) pick = { team: off, id: e.kicker };
  if (!pick?.id) return null;
  const player = teams[pick.team].roster.find((p) => p.id === pick!.id);
  const line = boxScore(events).players[pick.team][pick.id];
  if (!player || !line) return null;
  // A touchdown pass is the quarterback's night as much as the receiver's.
  const passer = e.type === 'pass' && f.touchdown && e.passer ? boxScore(events).players[off][e.passer] : null;
  const text = statLine(line) || (passer ? statLine(passer) : '');
  return text ? { team: pick.team, player, line: text } : null;
}

export function lowerThirdHtml(l: LowerThird, colour: string): string {
  const p = l.player;
  const year = p.year ? ` · ${YEARS[p.year] ?? ''}` : '';
  return `<div class="l3" style="--l3:${colour}"><b>#${p.number} ${esc(p.name)}</b><i>${POSITIONS[p.pos] ?? p.pos}${year}</i><span>${l.line}</span></div>`;
}

export interface Drive {
  plays: number;
  yards: number;
  seconds: number;
}

/** The drive that ended with event `e`: every scrimmage play by the same team since it got the ball. */
export function driveOf(e: PlayEvent, events: readonly PlayEvent[], quarterSeconds: number): Drive | null {
  const end = events.lastIndexOf(e);
  if (end < 0) return null;
  let plays = 0, yards = 0;
  let first = e;
  for (let i = end; i >= 0; i--) {
    const p = events[i]!;
    const scrimmage = p.type === 'run' || p.type === 'pass' || p.type === 'kneel' || p.type === 'penalty' || p.type === 'fieldGoal';
    if (!scrimmage || p.offense !== e.offense) break;
    // The play before this drive ended the other team's, or this team's last one: a turnover or a score stops the walk.
    if (i !== end && (p.flags.touchdown || p.flags.interception || p.flags.fumbleLost || p.flags.turnoverOnDowns || p.flags.safety || p.type === 'fieldGoal')) break;
    if (p.type === 'run' || p.type === 'pass' || p.type === 'kneel') { plays++; yards += p.yards; }
    first = p;
  }
  // From the first snap to the end of the last play, across a change of quarter. Overtime has no clock.
  const seconds = e.quarter > 4 ? 0 : Math.max(0, (e.quarter - first.quarter) * quarterSeconds + (first.clock - e.clock) + e.seconds);
  return plays >= 2 ? { plays, yards, seconds } : null;
}

export function driveText(d: Drive): string {
  const m = Math.floor(d.seconds / 60);
  const s = String(Math.round(d.seconds % 60)).padStart(2, '0');
  return `Drive: ${plural(d.plays, 'play')}, ${plural(d.yards, 'yard')}${d.seconds > 0 ? `, ${m}:${s}` : ''}`;
}
