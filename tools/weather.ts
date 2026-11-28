/** What each kind of weather does to a game, over many AI games. Usage: npx tsx tools/weather.ts [games] */
import { WEATHERS, cleanSetup, exhibitionTeams } from '@fnd/core';
import { simulateGame, summarize } from '@fnd/match-sim';
const N = Number(process.argv[2] ?? 120);
for (const weather of WEATHERS) {
  let pts = 0, comp = 0, att = 0, to = 0, passYds = 0, rushYds = 0, fgGood = 0, fgAtt = 0, rushAtt = 0;
  for (let i = 1; i <= N; i++) {
    const g = simulateGame(i * 7919, exhibitionTeams(i * 7919), { setup: cleanSetup({ quarterMinutes: 12, weather }) });
    pts += g.state.score[0] + g.state.score[1];
    for (const t of summarize(g.events)) { comp += t.passComp; att += t.passAtt; to += t.turnovers; passYds += t.passYds; rushYds += t.rushYds; rushAtt += t.rushAtt; }
    for (const e of g.events) if (e.type === 'fieldGoal') { fgAtt++; if (e.flags.good) fgGood++; }
  }
  console.log(`${weather.padEnd(6)} ${(pts / N).toFixed(1)} pts  ${(100 * comp / att).toFixed(0)}% complete  pass share ${(100 * att / (att + rushAtt)).toFixed(0)}%  ${(passYds / N).toFixed(0)} pass yds  ${(rushYds / N).toFixed(0)} rush yds  ${(to / N).toFixed(1)} turnovers  FG ${(100 * fgGood / Math.max(1, fgAtt)).toFixed(0)}%`);
}
