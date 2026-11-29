import {
  FACILITIES, FACILITY_COST, OFFICE_MAX, STAFF_GRADES, STAFF_ROLES, SUPPORT_FLOOR, boosterIncome, officeOf, planned, seasonLine, staffCandidates,
  type Dynasty,
} from '@fnd/league';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const pips = (n: number): string => `<span class="pips" aria-label="Level ${n} of ${OFFICE_MAX}">${Array.from({ length: OFFICE_MAX }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;

/** How the town feels about the coach, in a phrase. */
export function supportWord(n: number): string {
  return n >= 80 ? 'The town loves you' : n >= 60 ? 'The town is behind you' : n >= 40 ? 'The town is watching' : n > SUPPORT_FLOOR ? 'The town is restless' : 'The board is unhappy';
}

export function supportHtml(d: Dynasty): string {
  const o = officeOf(d);
  const warn = o.fired ? '' : o.heat >= 1 ? ' One more season like the last and the board will let you go.' : o.support <= SUPPORT_FLOOR + 14 ? ' Meet the season\'s goals to win it back.' : '';
  return `<div class="support"><div class="support-top"><b>Community support</b><span>${supportWord(o.support)}</span></div>
    <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${o.support}" aria-label="Community support"><i style="width:${o.support}%" class="${o.support <= SUPPORT_FLOOR ? 'low' : o.support < 40 ? 'mid' : ''}"></i></div>
    <small>${o.support} of 100.${warn}</small></div>`;
}

/** The boosters' meeting after the season: what came in, and what it can buy for next year. */
export function officeHtml(d: Dynasty): string {
  const o = officeOf(d);
  const p = planned(o);
  const income = boosterIncome(seasonLine(d));
  const money = (n: number): string => `$${n}k`;
  const facilities = FACILITIES.map((f) => {
    const now = o.facilities[f.id];
    const at = p.facilities[f.id];
    const cost = at < OFFICE_MAX ? FACILITY_COST[at]! : 0;
    const button = at >= OFFICE_MAX ? '<span class="sl-note">As good as it gets</span>' : `<button class="seg" data-build="${f.id}" ${o.money >= cost ? '' : 'disabled'}>Build level ${at + 1} · ${money(cost)}</button>`;
    return `<div class="of-row"><div><b>${f.name}</b> ${pips(at)}<small>${f.desc} ${at ? f.effect(at) : 'Nothing built yet.'}${at > now ? ' Opens next season.' : ''}${at < OFFICE_MAX ? ` Next level: ${f.effect(at + 1).toLowerCase()}` : ''}</small></div>${button}</div>`;
  }).join('');
  const staff = STAFF_ROLES.map((r) => {
    const has = p.staff[r.id];
    const list = staffCandidates(d, r.id).map((c) => {
      const same = has?.name === c.name && has.grade === c.grade;
      return `<button class="seg${same ? ' on' : ''}" data-hire="${r.id}:${c.grade}" ${same || o.money < c.cost ? 'disabled' : ''}>${esc(c.name)} · ${STAFF_GRADES[c.grade]} · ${money(c.cost)}</button>`;
    }).join('');
    return `<div class="of-row staff"><div><b>${r.name}</b><small>${has ? `${esc(has.name)}, ${STAFF_GRADES[has.grade]!.toLowerCase()}. ${r.effect(has.grade)}` : 'Nobody in the job.'} Hiring replaces him.</small></div><div class="orow">${list}</div></div>`;
  }).join('');
  return `<p>The boosters have met. What they give depends on the season you had, and it buys buildings and assistant coaches for next year. None of it is needed to win; all of it at its best is worth about two rating points.</p>
    <div class="of-money"><div class="big">${money(o.money)} to spend</div>${income.lines.map((l) => `<div class="dy-game"><span>${l.text}</span><b>+${money(l.money)}</b></div>`).join('')}</div>
    ${supportHtml(d)}
    <h3>Facilities</h3>${facilities}
    <h3>Assistant coaches</h3>${staff}`;
}
