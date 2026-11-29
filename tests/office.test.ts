import { describe, expect, it } from 'vitest';
import {
  FACILITY_COST, SUPPORT_FLOOR, boosterIncome, buyFacility, cleanOffice, createDynasty, firedOffers, hireAssistant, matchTeams, newOffice, nextSeason, officeOf, planned,
  playWeek, loadDynasty, seasonOver, settle, settleOffice, staffCandidates, supportAfter, takeJob, teamFor, type Dynasty, type Office,
} from '@fnd/league';

const season = (d: Dynasty): Dynasty => { while (!seasonOver(d)) d = playWeek(d); return d; };
const good = { wins: 8, playoffs: true, champion: true, goals: [4, 4] as [number, number] };
const bad = { wins: 1, playoffs: false, champion: false, goals: [0, 4] as [number, number] };

describe('booster money and support', () => {
  it('a better season brings in more, and every season brings in something', () => {
    expect(boosterIncome(bad).total).toBe(2);
    expect(boosterIncome(good).total).toBe(2 + 4 + 2 + 3 + 4);
    expect(boosterIncome({ ...bad, wins: 5, goals: [2, 4] }).total).toBe(2 + 2 + 2);
  });

  it('support rises with goals met and falls with goals missed, inside 0 to 100', () => {
    expect(supportAfter(50, good)).toBe(92);
    expect(supportAfter(50, bad)).toBe(34);
    expect(supportAfter(50, { ...bad, goals: [2, 4] })).toBe(58);
    expect(supportAfter(95, good)).toBe(100);
    expect(supportAfter(10, bad)).toBe(0);
  });

  it('a season is counted once, and two in a row at the bottom cost the coach his job', () => {
    let o = settle(newOffice(), 1, bad);
    expect(o.money).toBe(4);
    expect(settle(o, 1, bad)).toBe(o);
    expect(o.heat).toBe(0);
    o = settle(o, 2, bad);
    expect(o.support).toBeLessThanOrEqual(SUPPORT_FLOOR);
    expect(o.heat).toBe(1);
    expect(o.fired).toBeUndefined();
    // A good year in between buys time.
    expect(settle(o, 3, good).heat).toBe(0);
    o = settle(o, 3, bad);
    expect(o.heat).toBe(2);
    expect(o.fired).toBe(true);
  });
});

describe('the office in a dynasty', () => {
  it('counts the season when it ends, and what is bought opens next season, not this one', { timeout: 120_000 }, () => {
    let d = season(createDynasty('OH', 7, 2, { quarterMinutes: 4 }));
    expect(d.office).toBeUndefined();
    d = settleOffice(d);
    const money = d.office!.money;
    expect(money).toBeGreaterThanOrEqual(4);
    expect(settleOffice(d)).toBe(d);
    // Give him enough to build with, then build and hire.
    d = { ...d, office: { ...d.office!, money: 40 } };
    const before = teamFor(d, d.user);
    d = buyFacility(d, 'weights');
    d = hireAssistant(d, 'oc', 3);
    expect(d.office!.money).toBe(40 - FACILITY_COST[0] - 10);
    expect(planned(d.office!).facilities.weights).toBe(1);
    expect(d.office!.facilities.weights).toBe(0);
    // The season that was played is still the season that was played.
    expect(teamFor(d, d.user)).toEqual(before);
    expect(() => hireAssistant(d, 'oc', 7)).toThrow();
    const y2 = nextSeason(d);
    expect(y2.office!.facilities.weights).toBe(1);
    expect(y2.office!.staff.oc!.name).toBe(staffCandidates(d, 'oc')[2]!.name);
    expect(y2.office!.next).toBeUndefined();
    // Nothing is bought during a season.
    expect(() => buyFacility(y2, 'film')).toThrow();
  });

  it('the weight room, the coordinators, the film room and the stadium each show up in the team that takes the field', () => {
    const d0 = createDynasty('OH', 7, 2, { quarterMinutes: 4 });
    const plain = teamFor(d0, 2);
    const office: Office = { ...newOffice(), facilities: { weights: 2, film: 3, stadium: 1 }, staff: { oc: { name: 'A', grade: 3 }, dc: { name: 'B', grade: 1 }, rc: { name: 'C', grade: 2 } } };
    const d = { ...d0, office };
    const built = teamFor(d, 2);
    const at = (pos: string): number => plain.roster.findIndex((p) => p.pos === pos);
    const qb = at('QB'), lb = at('LB');
    expect(built.roster[qb]!.ratings.power).toBe(Math.min(99, plain.roster[qb]!.ratings.power + 2));
    const fresh = plain.roster[qb]!.year === 1 ? 2 : 0;
    expect(built.roster[qb]!.ratings.awareness).toBe(Math.min(99, plain.roster[qb]!.ratings.awareness + 3 + fresh));
    expect(built.roster[lb]!.ratings.awareness).toBe(Math.min(99, plain.roster[lb]!.ratings.awareness + 1 + (plain.roster[lb]!.year === 1 ? 2 : 0)));
    // A freshman is two points better at everything but stamina, on top of the rest.
    const f = plain.roster.findIndex((p) => p.year === 1 && p.pos === 'K');
    if (f >= 0) expect(built.roster[f]!.ratings.speed).toBe(Math.min(99, plain.roster[f]!.ratings.speed + 2));
    // Another school is untouched, and so is the coach's school as a visitor's opponent sees its own team.
    expect(teamFor(d, 3)).toEqual(teamFor(d0, 3));
    // At home the stadium adds awareness for everyone; away it does not.
    const [home] = matchTeams(d, 2, 3, 0);
    const [, away] = matchTeams(d, 3, 2, 0);
    const [home0] = matchTeams(d0, 2, 3, 0);
    const [, away0] = matchTeams(d0, 3, 2, 0);
    const sum = (t: { roster: { ratings: { awareness: number; power: number } }[] }, k: 'awareness' | 'power'): number => t.roster.reduce((n, p) => n + p.ratings[k], 0);
    expect(sum(home, 'awareness') - sum(home0, 'awareness')).toBeGreaterThan(sum(away, 'awareness') - sum(away0, 'awareness'));
    expect(sum(away, 'power')).toBeGreaterThan(sum(away0, 'power'));
  });

  it('a coach who is let go has somewhere to go, and starts there with a fresh office', { timeout: 120_000 }, () => {
    let d = season(createDynasty('OH', 9, 1, { quarterMinutes: 4 }));
    d = settleOffice(d);
    d = { ...d, office: { ...d.office!, fired: true, heat: 2, support: 5, facilities: { weights: 3, film: 0, stadium: 0 } } };
    const offers = firedOffers(d);
    expect(offers.length).toBe(2);
    expect(offers.every((o) => o.school !== d.user)).toBe(true);
    const moved = takeJob(d, offers[0]!.school);
    expect(moved.user).toBe(offers[0]!.school);
    expect(officeOf(moved).fired).toBeUndefined();
    expect(officeOf(moved).facilities.weights).toBe(0);
    expect(officeOf(moved).support).toBe(50);
    // The season he was let go after is not paid for again at his new school.
    expect(settleOffice(moved)).toBe(moved);
    expect(nextSeason(moved).office!.money).toBe(2);
    // A coach who is not fired gets no such calls.
    expect(firedOffers({ ...d, office: { ...d.office!, fired: undefined } })).toEqual([]);
  });

  it('survives a save and a load, and bad values are made safe', { timeout: 120_000 }, () => {
    let d = season(createDynasty('OH', 7, 2, { quarterMinutes: 4 }));
    d = buyFacility({ ...settleOffice(d), office: { ...settleOffice(d).office!, money: 30 } }, 'stadium');
    const back = loadDynasty(JSON.parse(JSON.stringify(d)))!;
    expect(back.office).toEqual(d.office);
    const junk = cleanOffice({ money: -5, facilities: { weights: 99, film: 'x' }, staff: { oc: { name: 7 }, dc: { name: 'Ray Novak', grade: 9 } }, support: 1000, heat: -1 });
    expect(junk.money).toBe(0);
    expect(junk.facilities).toEqual({ weights: 3, film: 0, stadium: 0 });
    expect(junk.staff.oc).toBeNull();
    expect(junk.staff.dc).toEqual({ name: 'Ray Novak', grade: 3 });
    expect(junk.support).toBe(100);
    expect(junk.heat).toBe(0);
  });
});
