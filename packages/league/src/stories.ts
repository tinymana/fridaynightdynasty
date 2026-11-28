import { overall } from '@fnd/core';
import { CLASS_NAMES, REGULAR_WEEKS, programOf, rivalOf, rivalries, seasonOver, type Dynasty } from './index';
import type { StatLine } from './stats';

/** Something to follow through a season: one player or one game, with a line that changes as the weeks go by. */
export interface Story {
  id: string;
  headline: string;
  text: string;
  /** The player it is about, if it is about one. */
  player?: string;
}

const ZERO: StatLine = { games: 0, passAtt: 0, passComp: 0, passYds: 0, passTd: 0, passInt: 0, rushAtt: 0, rushYds: 0, rushTd: 0, rec: 0, recYds: 0, recTd: 0, tackles: 0, sacks: 0, ints: 0, fgMade: 0, fgAtt: 0, xpMade: 0, retYds: 0 };

/** What a player has done this season, in the words that suit his position. Empty before he has played. */
function lineOf(pos: string, l: StatLine): string {
  if (!l.games) return '';
  if (pos === 'QB') return `${l.passYds} yards passing and ${l.passTd} ${l.passTd === 1 ? 'touchdown' : 'touchdowns'}`;
  if (pos === 'RB') return `${l.rushYds} yards rushing and ${l.rushTd} ${l.rushTd === 1 ? 'touchdown' : 'touchdowns'}`;
  if (pos === 'WR' || pos === 'TE') return `${l.rec} ${l.rec === 1 ? 'catch' : 'catches'} for ${l.recYds} yards`;
  if (pos === 'K') return `${l.fgMade} of ${l.fgAtt} field goals`;
  if (pos === 'OL' || pos === 'P') return '';
  return `${l.tackles} tackles${l.sacks ? `, ${l.sacks} ${l.sacks === 1 ? 'sack' : 'sacks'}` : ''}${l.ints ? `, ${l.ints} ${l.ints === 1 ? 'interception' : 'interceptions'}` : ''}`;
}

/**
 * The stories of the coach's season, up to four, worked out from who is on the team and what they have done so
 * far. Nothing is stored: the same season at the same week always tells the same stories.
 *  - The senior leader, and what he has done in his last year.
 *  - The newcomer: a walk-on or a transfer, and whether he has won a place.
 *  - The young one: a phenom or a called-up underclassman on the varsity.
 *  - The rivalry: the trophy held or lost, and the game coming or gone.
 */
export function storylines(d: Dynasty): Story[] {
  if (d.shared) return [];
  const out: Story[] = [];
  const team = programOf(d, d.user);
  const school = d.league.schools[d.user];
  const stat = (id: string): StatLine => d.stats?.season[id] ?? ZERO;
  const over = seasonOver(d);
  const played = d.results.filter((g) => g.home === d.user || g.away === d.user).length;
  const best = <T extends { id: string }>(list: T[], score: (p: T) => number): T | undefined => [...list].sort((a, b) => score(b) - score(a) || (a.id < b.id ? -1 : 1))[0];
  const skill = (p: { pos: string }): boolean => p.pos !== 'OL' && p.pos !== 'P' && p.pos !== 'K';

  const senior = best(team.filter((p) => p.year === 4 && p.squad === 'varsity' && skill(p)), overall);
  if (senior) {
    const done = lineOf(senior.pos, stat(senior.id));
    const text = senior.out
      ? `${senior.name} is out, and his last season may already be over. ${school.name} has to find a way without its senior ${senior.pos}.`
      : !played
        ? `${senior.name} has one season left. The senior ${senior.pos} is the best player ${school.name} has, and everyone knows it.`
        : over
          ? `${senior.name} played his last game for ${school.name}.${done ? ` He finished with ${done}.` : ''}`
          : `${senior.name} is ${played} ${played === 1 ? 'game' : 'games'} into his last season${done ? ` with ${done}` : ''}.`;
    out.push({ id: 'senior', headline: `${senior.name}'s last ride`, text, player: senior.id });
  }

  const newcomer = best(team.filter((p) => p.origin && p.year !== 1 && skill(p)), overall) ?? best(team.filter((p) => !!p.origin), overall);
  if (newcomer) {
    const how = newcomer.origin === 'transfer' ? `transferred in${newcomer.from ? ` from ${newcomer.from}` : ''}` : `walked on${newcomer.from ? ` from ${newcomer.from}` : ''}`;
    const done = lineOf(newcomer.pos, stat(newcomer.id));
    const text = newcomer.squad === 'varsity'
      ? `${newcomer.name} ${how} and has won a place on the varsity at ${newcomer.pos}.${done ? ` So far: ${done}.` : ''}`
      : `${newcomer.name} ${how}. The ${CLASS_NAMES[newcomer.year - 1].toLowerCase()} ${newcomer.pos} is on the junior varsity for now, trying to earn a look.`;
    out.push({ id: 'newcomer', headline: newcomer.origin === 'transfer' ? `The new kid: ${newcomer.name}` : `From nowhere: ${newcomer.name}`, text, player: newcomer.id });
  }

  const young = best(team.filter((p) => p.year <= 2 && p.squad === 'varsity' && (p.phenom || p.calledUp) && p.id !== newcomer?.id), (p) => p.ceiling);
  if (young) {
    const done = lineOf(young.pos, stat(young.id));
    out.push({
      id: 'young', headline: young.phenom ? `The phenom: ${young.name}` : `Thrown in early: ${young.name}`, player: young.id,
      text: `${young.name} is a ${CLASS_NAMES[young.year - 1].toLowerCase()} ${young.pos} playing varsity football${young.phenom ? ' because he is already good enough' : ' because you called him up'}.${done ? ` So far: ${done}.` : ' He has not got on the field yet.'}`,
    });
  }

  const rival = rivalOf(d.user);
  const r = rivalries(d).find((x) => x.a === d.user || x.b === d.user)!;
  const rg = d.results.find((g) => g.week < REGULAR_WEEKS && ((g.home === d.user && g.away === rival) || (g.home === rival && g.away === d.user)));
  const last = d.history[d.history.length - 1];
  const rn = d.league.schools[rival].name;
  let text: string;
  if (rg) {
    const [f, a] = rg.home === d.user ? [rg.score[0], rg.score[1]] : [rg.score[1], rg.score[0]];
    text = f > a ? `${school.name} beat ${rn} ${f}-${a}. ${r.trophy} stays, or comes, home.` : f < a ? `${rn} won it ${a}-${f}. ${r.trophy} is theirs until next year.` : `${school.name} and ${rn} finished level at ${f}. ${r.trophy} stays where it was.`;
  } else if (last?.rival === 'l') text = `${rn} won ${r.trophy} last year, and nobody at ${school.name} has forgotten. They meet in week ${REGULAR_WEEKS}.`;
  else if (last?.rival === 'w') text = `${school.name} holds ${r.trophy} after last year. ${rn} wants it back in week ${REGULAR_WEEKS}.`;
  else text = `${school.name} plays ${rn} for ${r.trophy} in week ${REGULAR_WEEKS}. ${r.holder === d.user ? `${school.name} holds it.` : `${rn} holds it.`}`;
  out.push({ id: 'rival', headline: `${r.trophy}`, text });
  return out;
}
