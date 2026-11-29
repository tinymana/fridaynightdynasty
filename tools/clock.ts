/** Clock management over many AI games: timeouts used, two-minute warnings, scoring. Usage: npx tsx tools/clock.ts [games] [minutes] */
import { exhibitionTeams } from '@fnd/core';
import { AutoCoach, Game, gameHash } from '@fnd/match-sim';
const N = Number(process.argv[2] ?? 100);
const minutes = Number(process.argv[3] ?? 8);
let used = 0, warnings = 0, points = 0, close = 0, lateTo = 0, ot = 0, hash = '';
for (let g = 0; g < N; g++) {
  const game = new Game(g + 1, exhibitionTeams(g + 1), { setup: { quarterMinutes: minutes as 8 } });
  const coach = new AutoCoach(g + 1);
  while (game.state.phase !== 'final') {
    const def = coach.defense(game);
    const q = game.state.quarter;
    game.begin(coach.audible(game, coach.offense(game), def), def);
    if (game.lastTimeoutBy !== null) { used++; if (q === 4) lateTo++; }
    while (!game.tick()) { /* step */ }
    if (game.warning) warnings++;
  }
  points += game.state.score[0] + game.state.score[1];
  if (Math.abs(game.state.score[0] - game.state.score[1]) <= 8) close++;
  if (game.overtime > 0) ot++;
  if (g === 0) hash = gameHash(game);
}
console.log(`${N} games, ${minutes}-minute quarters: ${(used / N).toFixed(1)} timeouts a game (${(lateTo / N).toFixed(1)} in the fourth), ${(warnings / N).toFixed(2)} warnings, ${(points / N).toFixed(1)} points, ${close} within a score, ${ot} overtime; first hash ${hash}`);
