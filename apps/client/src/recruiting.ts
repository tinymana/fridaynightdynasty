import { RECRUIT_GROUPS, RECRUIT_PICKS, type RecruitId, type TeamNeed } from '@fnd/league';
import { gradeChip } from './grades';

const NEED_WORD = { high: 'High need', medium: 'Some need', low: 'Set' } as const;

/**
 * Team needs and the recruiting choice in one list: each position group with who is leaving, how good the players
 * coming back are, and a button to recruit it. `chosen` is what the coach has picked; `auto` is what his assistant
 * will recruit if he picks nothing.
 */
export function recruitingHtml(needs: readonly TeamNeed[], chosen: readonly RecruitId[] | null, auto: readonly RecruitId[]): string {
  const picked = chosen ?? [];
  const rows = needs.map((n) => {
    const on = picked.includes(n.group);
    const next = n.next ? gradeChip(n.next) : '<b class="gr-none">none</b>';
    return `<button class="rc-row need-${n.need}${on ? ' on' : ''}" data-recruit="${n.group}" aria-pressed="${on}">
      <span class="rc-name">${n.name}</span>
      <span class="rc-need">${NEED_WORD[n.need]}</span>
      <span class="rc-line">${n.leaving ? `${n.leaving} of ${n.starters} ${n.starters === 1 ? 'starter' : 'starters'} graduating` : 'No starter graduating'} · ${n.returning} coming back · next year's starters ${next}</span>
      <span class="rc-pick">${on ? 'Recruiting' : 'Recruit'}</span>
    </button>`;
  }).join('');
  const names = (ids: readonly RecruitId[]): string => ids.map((id) => RECRUIT_GROUPS.find((g) => g.id === id)!.name.toLowerCase()).join(' and ');
  const status = picked.length
    ? `You are recruiting ${names(picked)}.${picked.length < RECRUIT_PICKS ? ` You can pick ${RECRUIT_PICKS - picked.length} more.` : ''}`
    : `Pick up to ${RECRUIT_PICKS}.${auto.length ? ` If you pick nothing your assistant recruits ${names(auto)}.` : ' If you pick nothing your assistant chooses for you.'}`;
  return `<div class="rc"><div class="rc-list">${rows}</div><p class="rc-status" role="status">${status}</p></div>`;
}

/** The new list of choices after a group is tapped: off if it was on, on if there is room, and the oldest choice gives way if not. */
export function toggleRecruit(chosen: readonly RecruitId[] | null, id: RecruitId): RecruitId[] {
  const now = [...(chosen ?? [])];
  if (now.includes(id)) return now.filter((x) => x !== id);
  return [...now, id].slice(-RECRUIT_PICKS);
}
