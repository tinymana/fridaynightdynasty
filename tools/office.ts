/**
 * What the office is worth. The coach's school is played by the AI for many seasons with an office that never spends,
 * and again with one that has everything; the difference in wins is what the facilities and the staff buy.
 * Usage: npx tsx tools/office.ts [dynasties] [seasons]
 */
import { createDynasty, nextSeason, seasonOver, playWeek, newOffice, type Dynasty, type Office } from '@fnd/league';
const N = Number(process.argv[2] ?? 6);
const SEASONS = Number(process.argv[3] ?? 5);
const full: Office = { ...newOffice(), facilities: { weights: 3, film: 3, stadium: 3 }, staff: { oc: { name: 'A', grade: 3 }, dc: { name: 'B', grade: 3 }, rc: { name: 'C', grade: 3 } } };
function run(office: Office | null): { wins: number; games: number; titles: number; fired: number } {
  const out = { wins: 0, games: 0, titles: 0, fired: 0 };
  for (let k = 0; k < N; k++) {
    let d: Dynasty = createDynasty('OH', 100 + k, k % 8, { quarterMinutes: 8 });
    for (let y = 0; y < SEASONS; y++) {
      if (office) d = { ...d, office: { ...office, support: d.office?.support ?? 50, heat: d.office?.heat ?? 0, settled: d.office?.settled } };
      while (!seasonOver(d)) d = playWeek(d);
      const h = d.history[d.history.length - 1]!;
      out.wins += h.record[0]; out.games += h.record[0] + h.record[1] + h.record[2];
      if (h.champion === d.user) out.titles++;
      d = nextSeason(d);
      if (d.office?.heat === 0 && d.office.support === 35) out.fired++;
    }
  }
  return out;
}
const base = run(null);
const best = process.argv[4] === 'base' ? base : run(full);
const pct = (r: { wins: number; games: number }): string => `${((100 * r.wins) / r.games).toFixed(1)}%`;
console.log(`${N} dynasties x ${SEASONS} seasons. Empty office: ${pct(base)} wins, ${base.titles} titles, let go ${base.fired} times. Everything at its best: ${pct(best)} wins, ${best.titles} titles.`);
