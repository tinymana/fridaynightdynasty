import { describe, expect, it } from 'vitest';
import { PRACTICES, createDynasty, loadDynasty, matchTeams, nextSeason, playWeek, practiceOf, practised, programOf, seasonOver, seededPractice, setPractice, storylines, teamFor, type Dynasty } from '@fnd/league';

describe('practice week', () => {
  it('gives every school a week of practice from the seed, the same every time', () => {
    const seen = new Set<string>();
    for (let week = 0; week < 9; week++) for (let s = 0; s < 8; s++) {
      const id = seededPractice(5, `sch_${s}`, 3, week);
      expect(seededPractice(5, `sch_${s}`, 3, week)).toBe(id);
      seen.add(id);
    }
    expect(seen.size).toBe(PRACTICES.length);
  });

  it('lifts only the players and ratings it is aimed at, for the game it was chosen for', () => {
    const d = createDynasty('TX', 9, 2, { quarterMinutes: 4 });
    const plain = teamFor(d, 2, 0);
    for (const p of PRACTICES) {
      const t = practised(plain, p.id);
      t.roster.forEach((pl, i) => {
        const was = plain.roster[i];
        for (const k of Object.keys(pl.ratings) as (keyof typeof pl.ratings)[]) {
          const gain = pl.ratings[k] - was.ratings[k];
          const aimed = (p.groups as readonly string[]).includes(pl.pos) && (p.keys as readonly string[]).includes(k);
          if (aimed) expect(gain === p.bonus || pl.ratings[k] === 99).toBe(true); else expect(gain).toBe(0);
        }
      });
    }
    // The coach's choice is used for his own school this week; next week is his assistant's again.
    const chosen = setPractice(d, 'rest');
    expect(practiceOf(chosen, 2, 0)).toBe('rest');
    expect(practiceOf(chosen, 2, 1)).toBe(seededPractice(d.league.seed, d.league.schools[2].id, 1, 1));
    expect(practiceOf(chosen, 3, 0)).toBe(seededPractice(d.league.seed, d.league.schools[3].id, 1, 0));
    const game = d.league.schools.map((_, i) => i).find((i) => i !== 2)!;
    const rested = matchTeams(chosen, 2, game, 0)[0];
    const other = matchTeams(setPractice(d, 'runD'), 2, game, 0)[0];
    expect(rested.roster.reduce((n, p) => n + p.ratings.stamina, 0)).toBeGreaterThan(other.roster.reduce((n, p) => n + p.ratings.stamina, 0));
    expect(() => setPractice(d, 'nonsense')).toThrow();
  });

  it('survives a save and is cleared for the new season', { timeout: 120_000 }, () => {
    let d: Dynasty = setPractice(createDynasty('TX', 9, 2, { quarterMinutes: 4 }), 'passD');
    d = loadDynasty(JSON.parse(JSON.stringify(d)))!;
    expect(d.practice).toEqual({ 0: 'passD' });
    expect(loadDynasty({ ...JSON.parse(JSON.stringify(d)), practice: { 0: 'nonsense', 99: 'rest', x: 'rest' } })!.practice).toBeUndefined();
    while (!seasonOver(d)) d = playWeek(d);
    expect(() => setPractice(d, 'rest')).toThrow();
    expect(nextSeason(d).practice).toBeUndefined();
  });
});

describe('storylines', () => {
  it('tells up to four stories about real players, and the same ones every time', { timeout: 120_000 }, () => {
    let d: Dynasty = createDynasty('TX', 9, 2, { quarterMinutes: 4 });
    const start = storylines(d);
    expect(start.length).toBeGreaterThanOrEqual(2);
    expect(start.length).toBeLessThanOrEqual(4);
    expect(storylines(d)).toEqual(start);
    expect(start.some((s) => s.id === 'rival')).toBe(true);
    const ids = new Set(programOf(d, 2).map((p) => p.id));
    for (const s of start) {
      expect(s.headline.length).toBeGreaterThan(3);
      expect(s.text).not.toMatch(/undefined|NaN/);
      if (s.player) expect(ids.has(s.player)).toBe(true);
    }
    while (!seasonOver(d)) d = playWeek(d);
    const end = storylines(d);
    // The rivalry has been played by the end, and the senior's story has his numbers or his goodbye.
    expect(end.find((s) => s.id === 'rival')!.text).toMatch(/beat|won it|finished level/);
    expect(end.find((s) => s.id === 'senior')!.text).not.toEqual(start.find((s) => s.id === 'senior')!.text);
    for (const s of end) expect(s.text).not.toMatch(/undefined|NaN/);
  });
});
