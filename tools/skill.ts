/** How much the AI coach's level matters: team 0 at each level against a normal coach, same players. Usage: npx tsx tools/skill.ts [games] */
import { exhibitionTeams } from '@fnd/core';
import { simulateGame, type CoachSkill } from '@fnd/match-sim';
const N = Number(process.argv[2] ?? 200);
for (const lvl of ['easy', 'normal', 'hard'] as CoachSkill[]) {
  let w = 0, l = 0, pf = 0, pa = 0;
  for (let i = 1; i <= N; i++) {
    const seed = i * 7919;
    const t = exhibitionTeams(seed);
    // Swap sidelines every other game so home edge and the toss even out.
    const flip = i % 2 === 0;
    const g = simulateGame(seed, t, { skill: flip ? ['normal', lvl] : [lvl, 'normal'] });
    const [a, b] = flip ? [g.state.score[1], g.state.score[0]] : [g.state.score[0], g.state.score[1]];
    pf += a; pa += b; if (a > b) w++; else if (b > a) l++;
  }
  console.log(`${lvl} coach vs normal: ${w}-${l}, ${(pf / N).toFixed(1)} to ${(pa / N).toFixed(1)} points`);
}
