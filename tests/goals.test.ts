import { describe, expect, it } from 'vitest';
import { careerGoals, createDynasty, loadDynasty, milestones, newMilestones, nextSeason, playWeek, preseasonRank, seasonGoals, seasonOver, type Dynasty, type SeasonRecord } from '@fnd/league';

const season = (year: number, w: number, l: number, extra: Partial<SeasonRecord> = {}): SeasonRecord => ({ year, champion: 5, runnerUp: 6, record: [w, l, 0], place: 5, school: 0, ...extra });
const earned = (h: SeasonRecord[]): Record<string, number | null> => Object.fromEntries(milestones({ history: h }).map((m) => [m.id, m.year]));

describe('season goals', () => {
  it('sets four goals before the first game that do not change as the season goes on', { timeout: 120_000 }, () => {
    let d: Dynasty = createDynasty('TX', 31, 2, { quarterMinutes: 4 });
    const start = seasonGoals(d);
    expect(start).toHaveLength(4);
    expect(start.every((g) => !g.done && !g.failed)).toBe(true);
    expect(preseasonRank(d)).toBeGreaterThanOrEqual(1);
    expect(preseasonRank(d)).toBeLessThanOrEqual(8);
    while (!seasonOver(d)) {
      d = playWeek(d);
      expect(seasonGoals(d).map((g) => g.text)).toEqual(start.map((g) => g.text));
    }
    const end = seasonGoals(d, true);
    // Once the season is over every goal is settled one way or the other.
    expect(end.every((g) => g.done !== g.failed)).toBe(true);
    const last = d.history[d.history.length - 1];
    expect(last.goals).toEqual([end.filter((g) => g.done).length, 4]);
    expect(['w', 'l', 't']).toContain(last.rival);
    // It survives a save, and a new year sets new goals.
    const back = loadDynasty(JSON.parse(JSON.stringify(d)))!;
    expect(back.history[back.history.length - 1].goals).toEqual(last.goals);
    expect(careerGoals(back)).toEqual(last.goals);
    expect(seasonGoals(nextSeason(back)).every((g) => !g.done && !g.failed)).toBe(true);
  });

  it('asks more of a strong program than of a weak one', () => {
    const d = createDynasty('TX', 31, 0);
    const byRank = [0, 1, 2, 3, 4, 5, 6, 7].map((u) => ({ rank: preseasonRank({ ...d, user: u }), goals: seasonGoals({ ...d, user: u }) }));
    expect(byRank.map((x) => x.rank).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const need = (x: { goals: { text: string }[] }): number => Number(/Win (\d)/.exec(x.goals[0].text)![1]);
    expect(need(byRank.find((x) => x.rank === 1)!)).toBeGreaterThan(need(byRank.find((x) => x.rank === 8)!));
    expect(byRank.find((x) => x.rank === 1)!.goals[1].text).toContain('championship');
  });
});

describe('career milestones', () => {
  it('are earned in the season a tally first reaches the mark', () => {
    const h = [season(1, 4, 3), season(2, 5, 2), season(3, 2, 5)];
    const e = earned(h);
    expect(e['win1']).toBe(1);
    expect(e['win10']).toBe(3);
    expect(e['win25']).toBeNull();
    expect(e['winning']).toBe(1);
    expect(e['title1']).toBeNull();
    expect(newMilestones({ history: h }).map((m) => m.id)).toEqual(['win10']);
    expect(newMilestones({ history: [] })).toEqual([]);
  });

  it('know titles, repeats, rivalry runs, perfect seasons and winning at two schools', () => {
    const champ = (year: number, school = 0, extra: Partial<SeasonRecord> = {}): SeasonRecord => season(year, 9, 0, { champion: school, school, place: 1, rival: 'w', goals: [4, 4], ...extra });
    const e = earned([season(1, 3, 4, { rival: 'w' }), champ(2), champ(3), season(4, 6, 2, { rival: 'l', place: 2 }), champ(5, 3)]);
    expect(e['title1']).toBe(2);
    expect(e['repeat']).toBe(3);
    expect(e['title3']).toBe(5);
    expect(e['perfect']).toBe(2);
    expect(e['rival3']).toBe(3);
    expect(e['goals']).toBe(2);
    expect(e['two']).toBe(5);
    expect(e['playoffs']).toBe(2);
    expect(e['ten']).toBeNull();
    // A season saved before schools were recorded cannot be counted as a title.
    expect(earned([{ year: 1, champion: 0, runnerUp: 1, record: [8, 0, 0], place: 1 }])['title1']).toBeNull();
  });
});
