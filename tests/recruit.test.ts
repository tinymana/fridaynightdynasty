import { describe, expect, it } from 'vitest';
import { overall } from '@fnd/core';
import {
  RECRUIT_BONUS, RECRUIT_GROUPS, RECRUIT_PICKS, cleanRecruitPicks, createDynasty, incomingOf, loadDynasty, nextSeason, playWeek, programOf, seasonOver, seededRecruits,
  setRecruits, takeJob, jobOffers, teamNeeds, type Dynasty,
} from '@fnd/league';

function seasonDone(seed = 7): Dynasty {
  let d = createDynasty('TX', seed, 0, { quarterMinutes: 4 });
  while (!seasonOver(d)) d = playWeek(d);
  return d;
}

describe('recruiting', () => {
  it('keeps choices to real groups, no repeats, no more than allowed', () => {
    expect(cleanRecruitPicks(['qb', 'qb', 'ol', 'db'])).toEqual(['qb', 'ol']);
    expect(cleanRecruitPicks(['nonsense', 7, null, 'lb'])).toEqual(['lb']);
    expect(cleanRecruitPicks('qb')).toEqual([]);
    expect(RECRUIT_PICKS).toBe(2);
  });

  it('gives every school two groups from the seed, the same every time, and none before the first season', () => {
    for (let s = 2; s < 30; s++) {
      const picks = seededRecruits(99, 'sch_3', s);
      expect(picks).toHaveLength(2);
      expect(picks[0]).not.toBe(picks[1]);
      expect(seededRecruits(99, 'sch_3', s)).toEqual(picks);
    }
    expect(seededRecruits(99, 'sch_3', 1)).toEqual([]);
    expect(seededRecruits(99, 'sch_3', -2)).toEqual([]);
  });

  it('makes the freshmen at a recruited position better, and leaves the rest of the class alone', { timeout: 120_000 }, () => {
    const d = seasonDone();
    expect(() => setRecruits(createDynasty('TX', 7, 0), ['qb'])).toThrow();
    const none = setRecruits(d, []);
    const line = setRecruits(d, ['ol', 'qb']);
    const a = incomingOf(none, d.user);
    const b = incomingOf(line, d.user);
    expect(b.map((p) => p.id)).toEqual(a.map((p) => p.id));
    for (let i = 0; i < a.length; i++) {
      const hit = b[i].pos === 'OL' || b[i].pos === 'QB';
      expect(!!b[i].recruited).toBe(hit);
      expect(!!a[i].recruited).toBe(false);
      for (const k of Object.keys(a[i].ratings) as (keyof typeof a[0]['ratings'])[]) {
        const gain = b[i].ratings[k] - a[i].ratings[k];
        // Ratings stop at 99 and 15, so a bonus can be clipped but never more than itself.
        if (hit) expect(gain).toBeGreaterThanOrEqual(0); else expect(gain).toBe(0);
        expect(gain).toBeLessThanOrEqual(RECRUIT_BONUS);
      }
      if (hit) expect(overall(b[i])).toBeGreaterThan(overall(a[i]));
    }
    // The choice carries into the new season and through a save, and the class keeps it as it grows up.
    const y2 = loadDynasty(JSON.parse(JSON.stringify(nextSeason(line))))!;
    expect(y2.recruits?.[2]).toEqual(['ol', 'qb']);
    const frosh = programOf(y2, y2.user).filter((p) => p.year === 1 && !p.origin);
    expect(frosh.filter((p) => p.recruited).map((p) => p.pos).sort()).toEqual(['OL', 'OL', 'OL', 'OL', 'QB']);
  });

  it('is forgotten once the class has graduated, and when the coach takes another job', { timeout: 300_000 }, () => {
    let d = setRecruits(seasonDone(11), ['db']);
    for (let y = 0; y < 5; y++) {
      d = nextSeason(d);
      while (!seasonOver(d)) d = playWeek(d);
    }
    expect(d.recruits?.[2]).toBeUndefined();
    let e = seasonDone(7);
    for (let i = 0; i < 6 && !jobOffers(e).length; i++) { e = nextSeason(e); while (!seasonOver(e)) e = playWeek(e); }
    const offers = jobOffers(e);
    if (offers.length) expect(takeJob(setRecruits(e, ['qb']), offers[0].school).recruits).toBeUndefined();
  });
});

describe('team needs', () => {
  it('ranks every group, worst first, with two high and two low', { timeout: 120_000 }, () => {
    const d = seasonDone();
    for (let school = 0; school < 8; school++) {
      const needs = teamNeeds(d, school);
      expect(needs.map((n) => n.group).sort()).toEqual(RECRUIT_GROUPS.map((g) => g.id).sort());
      expect(needs[0].need).toBe('high');
      expect(needs[1].need).toBe('high');
      expect(needs[needs.length - 1].need).toBe('low');
      for (const n of needs) {
        expect(n.leaving).toBeLessThanOrEqual(n.starters);
        expect(n.returning).toBeGreaterThanOrEqual(0);
      }
      // Worst first: a group that cannot fill its places, then by how good next year's starters are.
      const set = needs.filter((n) => n.next > 0 && n.need !== 'high');
      for (let i = 1; i < set.length; i++) expect(set[i].next).toBeGreaterThanOrEqual(set[i - 1].next);
    }
  });
});
