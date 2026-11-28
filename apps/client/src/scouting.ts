import { UNITS, scoutTeam, type Team, type UnitId } from '@fnd/core';
import { gradeChip, gradeLine } from './grades';
import { overall } from '@fnd/core';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

const LEAN: Record<string, string> = {
  '-2': 'They run it nearly every down.',
  '-1': 'They lean on the run.',
  '0': 'They mix run and pass evenly.',
  '1': 'They lean on the pass.',
  '2': 'They throw it all over the field.',
};

/** What to do about the weakest thing they do. */
const ATTACK: Record<UnitId, string> = {
  runD: 'Run the ball at them.',
  passD: 'Throw on them.',
  run: 'They struggle to run: play the pass.',
  pass: 'They struggle to throw: load up against the run.',
};

/**
 * The scouting report on a team: what it leans on, how good each part of it is, where to attack, and its three
 * best players. `lean` is left out when a person is coaching them, because his calls are his own.
 */
export function scoutHtml(team: Team, lean = true): string {
  const r = scoutTeam(team);
  const unit = (id: UnitId): string => `<span class="sc-unit">${UNITS.find((u) => u.id === id)!.name} ${gradeChip(r.units[id])}</span>`;
  return `<div class="scout">
    <div class="sc-head">Scouting report: ${esc(team.name)} ${esc(team.mascot)}</div>
    ${lean ? `<div>${LEAN[String(r.passBias)] ?? LEAN['0']}</div>` : ''}
    <div class="sc-units">${UNITS.map((u) => unit(u.id)).join('')}</div>
    <div><b>Where to attack:</b> ${ATTACK[r.weakness]} <b>Watch out for:</b> their ${UNITS.find((u) => u.id === r.strength)!.name.toLowerCase()}.</div>
    <div class="sc-stars">${r.stars.map((p) => `<div class="sc-star"><span>${p.pos} #${p.number} ${esc(p.name)} ${gradeChip(overall(p))}</span>${gradeLine(p)}</div>`).join('')}</div>
  </div>`;
}
