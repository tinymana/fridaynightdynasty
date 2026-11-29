import { gradeChip, gradeKey, gradeLine } from './grades';
import { GROUPS, WEATHER, overall, type GameSetup, type PlayEvent, type Team } from '@fnd/core';
import {
  CLASS_NAMES, CLASS_SHORT, MAX_CALL_UPS, RECORD_DEFS, FINAL_WEEK, FOCUSES, OUT_FOR_SEASON, seasonOver, lastWeek as finalWeekOf, REGULAR_WEEKS, RIVALRY_WEEK, STATES, campNews, jobOffers, signings, takeJob, teamHonors, isRivalryGame, rivalries, weeklyPaper, replayResult, PRACTICES, practiceOf, setPractice, storylines, seasonGoals, milestones, newMilestones, careerGoals, type Goal, setQuarterMinutes, setRecruits, seededRecruits, teamNeeds, RECRUIT_PICKS, RECRUIT_BONUS, type RecruitId, leagueNews, career, emptyLine, incomingOf, newsText, occasionFor, openings, programOf, schoolOfPlayer, seasonYear, statsOf, recordOf, setCallUp, createDynasty, createLeague, editSchool, gameSeed, gameSetup, loadDynasty, nextSeason, playWeek, standings, stateByCode, matchTeams, userGame, weekGames, winnerOf,
  type BoxScore, type FocusId, type Paper, type Incident, type LeagueNews, type Dynasty, type GameResult, type Honoree, type ProgramPlayer, type RecordNews, type SeasonAwards, type StatLine,
} from '@fnd/league';
import { bindSchoolForm, schoolFormHtml } from './school-form';
import { renderGamebook } from './gamebook';
import { scoutHtml } from './scouting';
import { recruitingHtml, toggleRecruit } from './recruiting';
import { officeHtml, supportHtml } from './office';
import { banners, extraMatch, nationalOf, nationalPoll, recordExtra, showcaseOf, simulateExtra, type ExtraGame, type ExtraKind } from '@fnd/league';
import { buyFacility, firedOffers, hireAssistant, officeOf, settleOffice, type FacilityId, type RoleId } from '@fnd/league';
import { replayGame, type GameOptions, type LoggedDecision } from '@fnd/match-sim';

/**
 * The solo dynasty screen: pick a state and a school, then play a season a week at a time.
 * The save is small (seed, results, prestige): rosters and AI games are rebuilt from it.
 */

/** The season's goals as a short list: a tick for one met, a cross for one that has gone, a dot for one still open. */
function goalsHtml(goals: readonly Goal[], title: string): string {
  const met = goals.filter((g) => g.done).length;
  return `<div class="dy-goals"><h3>${title} <small>${met} of ${goals.length} met</small></h3>${goals.map((g) => `<div class="goal${g.done ? ' done' : g.failed ? ' failed' : ''}"><span class="mk" aria-hidden="true">${g.done ? '\u2713' : g.failed ? '\u2717' : '\u2022'}</span><span>${esc(g.text)}<span class="sr"> ${g.done ? '(met)' : g.failed ? '(missed)' : '(open)'}</span></span><span class="pr">${esc(g.progress)}</span></div>`).join('')}</div>`;
}

/** Where a kept game book is filed: one league, one season, one game. */
const bookKey = (d: Dynasty, g: { week: number; home: number; away: number }): string => `${d.league.state}:${d.league.seed}:${d.year}:${g.week}:${g.home}-${g.away}`;

export interface DynastyGame {
  seed: number;
  teams: [Team, Team];
  /** Which of the two the coach runs. */
  user: 0 | 1;
  setup: GameSetup;
  week: number;
  home: number;
  away: number;
  label: string;
  /** Set for the game against the school's rival: what they play for. */
  rivalry?: string;
  /** A game outside the league: the showcase against another state, or the national championship. */
  extra?: ExtraKind;
}

export interface DynastyHost {
  load(): unknown;
  save(d: Dynasty | null): void;
  /** Quarter length for a new dynasty. */
  quarterMinutes(): GameSetup['quarterMinutes'];
  /** How well the AI coach on the other sideline calls a game: the choices as <option>s with the current one selected, and the setter. */
  levelOptions?(): string;
  setLevel?(level: string): void;
  /** The quarter lengths as <option>s, each with how long a game takes. */
  quarterOptions?(): string;
  play(g: DynastyGame): void;
  back(): void;
  /** A league with friends: call-ups are made on the server. Resolves when the book has been refreshed; rejects with the reason if refused. */
  callUp?(playerId: string, up: boolean): Promise<void>;
  /** Keeps and finds the calls of the coach's own games on this device, so their game books can be shown later. */
  keepBook?(key: string, book: KeptBook): void;
  keptBook?(key: string): KeptBook | null;
}

/** A game the coach called himself: its seed, every decision, and what both sidelines brought. Replaying it gives the game book. */
export interface KeptBook {
  seed: number;
  log: LoggedDecision[];
  opts: GameOptions;
}

const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
/** Why a player is not dressing and when he is back, in a few words. */
const outText = (o: Incident): string => {
  const why = o.kind === 'grades' ? 'ineligible' : o.kind === 'suspension' ? 'suspended' : `out: ${o.what.replace(/^an? /, '')}`;
  return o.back >= OUT_FOR_SEASON ? `${why}, season` : `${why}, back ${o.back < REGULAR_WEEKS ? `week ${o.back + 1}` : o.back === REGULAR_WEEKS ? 'for the playoffs' : 'next year'}`;
};
/** Whether the dynasty on screen ends its season with a bracket; set each time the page is drawn. */
let BRACKET = false;
const weekName = (w: number): string => (w < REGULAR_WEEKS ? `Week ${w + 1}` : BRACKET && w === REGULAR_WEEKS ? 'Semifinals' : 'Championship');

export class DynastyScreen {
  private d: Dynasty | null;
  /** The quarter length chosen for a new dynasty, if the coach changed it. */
  private pickQuarter: GameSetup['quarterMinutes'] | null = null;
  private pickState = 'TX';
  private pickSeed = 1;
  private busy = false;
  private editing = -1;
  /** Which page of the dynasty is showing: the season, or the program (varsity, junior varsity, classes). */
  private view: 'season' | 'program' | 'stats' | 'records' | 'awards' | 'book' | 'paper' | 'news' | 'off' = 'season';
  /** Where the coach is in the off-season, and what he has picked for spring practice. Not saved: reopening starts at the banquet. */
  private offStep = 0;
  private offFocus: FocusId = FOCUSES[0].id;
  /** The paper already written for a week, so opening it twice does not replay the games twice. */
  private paperFor: { key: string; paper: Paper } | null = null;
  /** The finished game whose book is open. */
  private bookGame: GameResult | null = null;
  /** Which school's record book is open. */
  private bookOf = -1;
  /** Record calls already made in the game being played, so each is made once. */
  private called = new Set<string>();

  constructor(private readonly root: HTMLElement, private readonly title: HTMLElement, private readonly host: DynastyHost, newSeed: () => number) {
    this.d = loadDynasty(host.load());
    this.newSeed = newSeed;
    this.pickSeed = newSeed();
  }
  private readonly newSeed: () => number;

  /** Reads the dynasty again from where it is kept, after a save has been loaded over it. */
  reload(): void {
    this.d = loadDynasty(this.host.load());
    this.view = 'season';
    this.bookOf = -1;
    this.editing = -1;
    this.called.clear();
  }

  get active(): Dynasty | null {
    return this.d;
  }

  /** One line for the main menu. */
  summary(): string {
    const d = this.d;
    if (!d) return 'Run a school season after season in the state of your choice.';
    const s = d.league.schools[d.user];
    const c = career(d);
    return `${s.name} ${s.mascot}, ${stateByCode(d.league.state).name} · year ${d.year}${c.seasons ? ` · ${c.wins}-${c.losses}${c.ties ? `-${c.ties}` : ''}, ${c.championships} ${c.championships === 1 ? 'title' : 'titles'}` : ''}`;
  }

  render(): void {
    BRACKET = !!this.d?.bracket;
    if (this.d && this.view === 'program') this.renderProgram(this.d);
    else if (this.d && this.view === 'stats') this.renderStats(this.d);
    else if (this.d && this.view === 'records') this.renderRecords(this.d);
    else if (this.d && this.view === 'awards') this.renderAwards(this.d);
    else if (this.d && this.view === 'book' && this.bookGame) this.renderBook(this.d, this.bookGame);
    else if (this.d && this.view === 'paper' && this.d.week > 0) this.renderPaper(this.d);
    else if (this.d && this.view === 'news') this.renderNews(this.d);
    else if (this.d && this.view === 'off' && seasonOver(this.d)) this.renderOff(this.d);
    else if (this.d) this.renderSeason(this.d);
    else this.renderNew();
    this.renderTabs();
  }

  /**
   * The row of tabs across the top of every dynasty page, so any page is one tap from any other. The off-season
   * and a game book are steps of their own and keep their own way back.
   */
  private renderTabs(): void {
    const d = this.d;
    const shown = this.view === 'off' && d && seasonOver(d) ? 'off' : this.view === 'paper' && d && d.week === 0 ? 'season' : this.view;
    if (!d || shown === 'off') return;
    const tabs: [id: string, view: string, label: string][] = [['dyHome', 'season', 'Season'], ['dyProgram', 'program', 'Team'], ['dyNews', 'news', 'News']];
    if (d.week > 0) tabs.push(['dyPaper', 'paper', 'Paper']);
    tabs.push(['dyStats', 'stats', 'Stats'], ['dyRecords', 'records', 'Records'], ['dyAwards', 'awards', 'Awards']);
    const at = shown === 'book' ? 'season' : shown;
    this.root.insertAdjacentHTML('afterbegin', `<nav class="dy-tabs" aria-label="Dynasty pages">${tabs.map(([id, view, label]) => `<button class="seg${view === at ? ' on' : ''}" id="${id}"${view === at ? ' aria-current="page"' : ''}>${label}</button>`).join('')}<button class="seg dy-menu" id="dyBack">${d.shared ? 'League' : 'Menu'}</button></nav>`);
    for (const [id, view] of tabs) {
      this.root.querySelector(`#${id}`)!.addEventListener('click', () => {
        this.view = view as typeof this.view;
        if (view === 'records') this.bookOf = d.user;
        this.render();
        this.root.scrollIntoView({ block: 'start' });
      });
    }
    this.root.querySelector('#dyBack')!.addEventListener('click', () => this.host.back());
  }

  /** Records the coach's finished game and plays the rest of that week. */
  finishGame(g: DynastyGame, score: readonly [number, number], box?: BoxScore, kept?: KeptBook): { won: boolean | null; text: string; records: string[] } {
    const d = this.d!;
    if (g.extra) {
      // A game outside the league: only the score is written down. The league week is still to play.
      const us = score[g.user];
      const them = score[1 - g.user];
      this.d = recordExtra(d, g.extra, us, them);
      this.host.save(this.d);
      const me = d.league.schools[d.user].name;
      const text = g.extra === 'national'
        ? (us > them ? `${me} are national champions!` : us < them ? 'So close. Runners-up in the national championship.' : 'The national championship ends level.')
        : (us > them ? 'A showcase win over a team from another state. The pollsters noticed.' : us < them ? 'The showcase goes the other way. The league season starts next.' : 'The showcase ends level.');
      return { won: us === them ? null : us > them, text, records: [] };
    }
    if (kept) this.host.keepBook?.(bookKey(d, g), kept);
    const mine: GameResult = { week: g.week, home: g.home, away: g.away, score: [score[0], score[1]] };
    this.d = playWeek(d, mine, box);
    this.host.save(this.d);
    this.called.clear();
    // Records my school set tonight, and at the end of the season the season and career marks too.
    const me = d.league.schools[d.user].name;
    const records = (this.d.stats?.news ?? []).filter((n) => n.school === d.user && n.year === seasonYear(d.year) && (n.week === g.week || (g.week === finalWeekOf(d) && n.week === -1))).map((n) => newsText(n, me));
    const done = (r: { won: boolean | null; text: string }): { won: boolean | null; text: string; records: string[] } => ({ ...r, records });
    const us = g.user === 0 ? score[0] : score[1];
    const them = g.user === 0 ? score[1] : score[0];
    if (d.bracket && g.week === REGULAR_WEEKS) {
      const through = winnerOf(mine) === d.user;
      const tie = us === them ? ' A tie goes to the home team, which finished higher.' : '';
      return done({ won: through, text: through ? `${me} are through to the championship game!${tie}` : `The season ends in the semifinals.${tie}` });
    }
    if (g.week === finalWeekOf(d)) {
      const champ = winnerOf(mine) === d.user;
      return done({ won: champ, text: champ ? `${d.league.schools[d.user].name} are ${stateByCode(d.league.state).name} champions!${us === them ? ' A tie goes to the home team, which finished first.' : ''}` : `Runners-up. ${us === them ? 'A tie goes to the home team, which finished first.' : 'So close.'}` });
    }
    return done({ won: us === them ? null : us > them, text: `${weekName(g.week)} is in the books.` });
  }

  /**
   * Record watch, called after every play of the coach's own game. Says so once when one of his players
   * passes a school record for a game, a season or a career, and once when a yardage record is within reach.
   */
  watch(g: DynastyGame, box: BoxScore): string[] {
    const d = this.d;
    if (!d || g.extra) return [];
    const stats = statsOf(d);
    const book = stats.books[d.user];
    const out: string[] = [];
    const team = g.teams[g.user];
    for (const [id, line] of Object.entries(box.players[g.user])) {
      const name = team.roster.find((p) => p.id === id)?.name ?? 'Unknown';
      const before = stats.season[id] ?? emptyLine();
      const earlier = stats.career[id] ?? emptyLine();
      for (const def of RECORD_DEFS) {
        const spans: [string, string, number][] = [['game', 'in a game', line[def.key]], ['season', 'in a season', before[def.key] + line[def.key]], ['career', 'in a career', earlier[def.key] + before[def.key] + line[def.key]]];
        for (const [scope, words, value] of spans) {
          const old = book[`${scope}:${def.key}`];
          const tag = `${id}:${scope}:${def.key}`;
          if (value > old.value && !this.called.has(tag)) {
            this.called.add(tag);
            out.push(`School record! ${name} now has ${value} ${def.unit} ${words}, passing ${old.name}'s ${old.value} from ${old.year}.`);
          } else if (scope === 'game' && def.key.endsWith('Yds') && value <= old.value && value >= old.value * 0.85 && !this.called.has(`near:${tag}`)) {
            this.called.add(`near:${tag}`);
            out.push(`Record watch: ${name} is ${old.value - value + 1} ${def.unit} from the school record (${old.name}, ${old.value}, ${old.year}).`);
          }
        }
      }
    }
    return out;
  }

  private renderNew(): void {
    this.title.textContent = 'Start a dynasty';
    const league = createLeague(this.pickState, this.pickSeed);
    const jobs = openings(league);
    const others = league.schools.map((s, i) => ({ s, i })).filter((x) => !jobs.some((j) => j.school === x.i));
    const posting = (j: (typeof jobs)[number]): string => {
      const s = league.schools[j.school];
      const varsity = programOf({ league, year: 1 }, j.school).filter((p) => p.squad === 'varsity');
      const seniors = varsity.filter((p) => p.year === 4).length;
      const star = varsity.filter((p) => p.pos !== 'K' && p.pos !== 'P').sort((a, b) => overall(b) - overall(a))[0];
      const tier = s.prestige >= 60 ? 'Powerhouse' : s.prestige >= 58 ? 'Contender' : s.prestige >= 56 ? 'Middle of the pack' : 'Rebuilding';
      return `<div class="job"><div class="swatch" style="background:linear-gradient(90deg, ${css(s.colors.jersey)} 0 60%, ${css(s.colors.trim)} 60% 80%, ${css(s.colors.helmet)} 80%)"></div>
        <div class="job-body"><div class="nm">${esc(s.name)} ${esc(s.mascot)} <span class="tier">${tier}</span></div>
        <div class="why">${j.reason}</div>
        <div class="facts">Last season ${j.lastRecord[0]}-${j.lastRecord[1]}. ${seniors} seniors on the varsity. Best player: ${CLASS_NAMES[star.year - 1].toLowerCase()} ${star.pos} ${esc(star.name)}, ${gradeChip(overall(star))}.</div>
        <div class="facts">${j.expects}</div></div>
        <button class="seg on" data-school="${j.school}">Take the job</button></div>`;
    };
    this.root.innerHTML = `<p>Pick a state and see who is hiring. Take a job and the program is yours: seven league games a season, then first plays second for the state title.</p>
      <div class="orow center"><label class="pick">State <select id="dyState">${STATES.map((s) => `<option value="${s.code}"${s.code === this.pickState ? ' selected' : ''}>${s.name}</option>`).join('')}</select></label>
      ${this.host.quarterOptions ? `<label class="pick">Games <select id="dyQuarter" aria-label="Quarter length for every game in this dynasty">${this.host.quarterOptions()}</select></label>` : ''}
      <button class="seg" id="dyShuffle">Draw new schools</button><button class="seg" id="dyBack">Back</button></div>
      <p class="sl-note" style="text-align:center">Quarter length is set for the whole dynasty. Longer quarters mean more plays and more realistic scores.</p>
      <h3>Head coach wanted: ${jobs.length} schools in ${esc(stateByCode(this.pickState).name)}</h3>
      <div class="dy-pick jobs">${jobs.map(posting).join('')}</div>
      <p class="sl-note" style="text-align:center">Also in the league, and not hiring: ${others.map((x) => `${esc(x.s.name)} ${esc(x.s.mascot)}`).join(', ')}.</p>`;
    const q = (id: string): HTMLElement => this.root.querySelector(`#${id}`) as HTMLElement;
    (q('dyState') as HTMLSelectElement).addEventListener('change', (e) => { this.pickState = (e.target as HTMLSelectElement).value; this.render(); });
    q('dyShuffle').addEventListener('click', () => { this.pickSeed = this.newSeed(); this.render(); });
    const quarter = this.root.querySelector<HTMLSelectElement>('#dyQuarter');
    if (quarter) {
      // Eight-minute quarters are the suggestion for a dynasty: realistic enough scores in about a quarter of an hour.
      quarter.value = String(this.pickQuarter ?? 8);
      quarter.addEventListener('change', () => { this.pickQuarter = Number(quarter.value) as GameSetup['quarterMinutes']; });
    }
    q('dyBack').addEventListener('click', () => this.host.back());
    this.root.querySelectorAll<HTMLElement>('[data-school]').forEach((el) => el.addEventListener('click', () => {
      this.d = createDynasty(this.pickState, this.pickSeed, Number(el.dataset.school), { quarterMinutes: this.pickQuarter ?? (this.host.quarterOptions ? 8 : this.host.quarterMinutes()) });
      this.host.save(this.d);
      this.render();
    }));
  }

  /** One season's awards as a block: the three player awards, coach of the year and the all-league team. */
  private awardsHtml(d: Dynasty, a: SeasonAwards, full: boolean): string {
    const schools = d.league.schools;
    const who = (h: Honoree | null): string => (h ? `<b>${esc(h.name)}</b>, ${CLASS_NAMES[h.year - 1].toLowerCase()} ${h.pos}, ${esc(schools[h.school].name)} <small>${esc(h.line)}</small>` : 'Not awarded');
    const row = (label: string, body: string, mine: boolean): string => `<div class="award${mine ? ' me' : ''}"><span class="lbl">${label}</span><span>${body}</span></div>`;
    const team = full ? `<div class="allteam">${a.allLeague.map((h) => `<span class="${h.school === d.user ? 'me' : ''}">${h.pos} ${esc(h.name)} <small>${esc(schools[h.school].abbr)}</small></span>`).join('')}</div>` : '';
    const mineOnTeam = a.allLeague.filter((h) => h.school === d.user).length;
    return row('Player of the year', who(a.player), a.player?.school === d.user)
      + row('Defensive player of the year', who(a.defender), a.defender?.school === d.user)
      + row('Newcomer of the year', who(a.newcomer), a.newcomer?.school === d.user)
      + row('Coach of the year', a.coach === d.user ? '<b>You.</b> Your school won more than anyone expected.' : `The coach at ${esc(schools[a.coach].name)}`, a.coach === d.user)
      + row('All-league team', full ? team : `${a.allLeague.length} players named, ${mineOnTeam} of them yours.`, mineOnTeam > 0);
  }

  /** Every season's awards, newest first. */
  private renderAwards(d: Dynasty): void {
    this.title.textContent = `${stateByCode(d.league.state).name} awards`;
    const all = [...(d.awards ?? [])].reverse();
    const ms = milestones(d);
    const [met, of] = careerGoals(d);
    const miles = d.shared ? '' : `<h3>Coach milestones <small>${ms.filter((m) => m.year !== null).length} of ${ms.length}${of ? ` \u00b7 season goals met ${met} of ${of}` : ''}</small></h3>
      <div class="miles">${ms.map((m) => `<div class="mile${m.year !== null ? ' got' : ''}"><b>${m.name}</b><small>${m.desc}${m.year !== null ? ` <span class="yr">${seasonYear(m.year)}</span>` : ''}</small></div>`).join('')}</div>`;
    this.root.innerHTML = `<div class="orow center"><button class="seg" id="awRecords">Record book</button></div>
      ${miles}
      ${all.length ? all.map((a) => `<h3>${seasonYear(a.year)} season</h3>${this.awardsHtml(d, a, true)}`).join('') : '<p>The awards are voted when the title game has been played. Finish a season and they will be here.</p>'}`;
    (this.root.querySelector('#awRecords') as HTMLElement).addEventListener('click', () => { this.view = 'records'; this.bookOf = d.user; this.render(); });
  }

  /** The latest records to fall around the league, newest first. */
  /** The off-season, one stop at a time: banquet, signing day, the carousel, spring practice, fall camp. */
  private renderOff(d: Dynasty): void {
    // A league with friends holds the banquet and signing day here; jobs, spring practice and the new year are run from the league page.
    const league = !!this.host.callUp;
    // The season is counted in the office the first time the off-season is opened: booster money and the town's support.
    if (!league && !d.shared) {
      const settled = settleOffice(d);
      if (settled !== d) { d = settled; this.d = d; this.host.save(d); }
    }
    const schools = d.league.schools;
    const me = schools[d.user];
    const STEPS = league ? ['Awards banquet', 'Signing day'] : ['Awards banquet', 'Signing day', 'Coaching carousel', 'The boosters', 'Recruiting', 'Spring practice', 'Fall camp'];
    // A coach the board has let go gets no further than the carousel until he has taken a job.
    const fired = !league && !!officeOf(d).fired;
    const step = Math.max(0, Math.min(fired ? 2 : STEPS.length - 1, this.offStep));
    this.title.textContent = `${seasonYear(d.year)} off-season · ${STEPS[step]}`;
    const h = d.history[d.history.length - 1];
    const who = (x: Honoree | null): string => (x ? `<b>${esc(x.name)}</b>, ${CLASS_NAMES[x.year - 1].toLowerCase()} ${x.pos} <small>${esc(x.line)}</small>` : 'Not awarded');
    const row = (label: string, body: string): string => `<div class="award"><span class="lbl">${label}</span><span>${body}</span></div>`;
    let body = '';
    if (step === 0) {
      const t = teamHonors(d);
      const a = d.awards?.find((x) => x.year === d.year);
      body = `<p>The season is over. ${esc(me.name)} finished ${h.record[0]}-${h.record[1]}${h.record[2] ? `-${h.record[2]}` : ''}, in place ${h.place}${h.champion === d.user ? ', and won the state championship' : ''}. Tonight the team hands out its own awards and says goodbye to ${t.seniors} seniors.</p>
        <h3>${esc(me.name)} team awards</h3>${row('Most valuable on offense', who(t.offense))}${row('Most valuable on defense', who(t.defense))}${row('Best young player', who(t.newcomer))}
        ${league ? '' : goalsHtml(seasonGoals(d, true), 'What the boosters asked for')}
        ${league ? '' : supportHtml(d)}
        ${league || !newMilestones(d).length ? '' : `<h3>Milestones this year</h3><div class="miles">${newMilestones(d).map((m) => `<div class="mile got"><b>${m.name}</b><small>${m.desc}</small></div>`).join('')}</div>`}
        ${a ? `<h3>League awards</h3>${this.awardsHtml(d, a, false)}` : ''}`;
    } else if (step === 1) {
      const list = signings(d);
      body = `<p>Most high school players have played their last game. ${list.length ? `${list.length === 1 ? 'One senior is' : `${list.length} seniors are`} going on to play in college.` : 'Nobody from this class is going on to play in college.'}</p>
        ${list.map((x) => row(`${esc(x.name)} <small>${x.pos}</small> ${gradeChip(x.overall)}`, `<b>${esc(x.college)}</b> <small>${x.level}</small>`)).join('')}`;
    } else if (step === 2 && fired) {
      const offers = [...jobOffers(d), ...firedOffers(d)].filter((o, i, all) => all.findIndex((x) => x.school === o.school) === i);
      body = `<p><b>The board has let you go.</b> Two seasons in a row ended with the town's support at the bottom, and ${esc(me.name)} is looking for a new coach. Your career record goes with you. These schools will have you:</p>
        ${offers.map((o) => `<div class="dy-next"><div class="big">${esc(schools[o.school].name)} ${esc(schools[o.school].mascot)}</div><div>${esc(o.pitch)}</div><div class="orow"><button class="seg on" data-job="${o.school}">Take the ${esc(schools[o.school].name)} job</button></div></div>`).join('')}`;
    } else if (step === 2) {
      const offers = jobOffers(d);
      body = offers.length
        ? `<p>The phone rang. You can stay at ${esc(me.name)} as long as you like, or take a new job. Your career record goes with you; your players stay.</p>
          ${offers.map((o) => `<div class="dy-next"><div class="big">${esc(schools[o.school].name)} ${esc(schools[o.school].mascot)}</div><div>${esc(o.pitch)}</div><div class="orow"><button class="seg" data-job="${o.school}">Take the ${esc(schools[o.school].name)} job</button></div></div>`).join('')}`
        : `<p>No other school called this year. Schools that have had a losing season go looking for a coach who has just had a winning one.</p>`;
    } else if (step === 3) {
      body = officeHtml(d);
    } else if (step === 4) {
      body = `<p>Recruiting. Put your winter into up to ${RECRUIT_PICKS} position groups. The freshmen who enrol there next autumn will be about ${RECRUIT_BONUS} rating points better at everything, for all four years. Every other school is recruiting too.</p>
        <h3>${esc(me.name)} team needs for ${seasonYear(d.year + 1)}</h3>
        ${recruitingHtml(teamNeeds(d, d.user), d.recruits?.[d.year + 1] ?? null, seededRecruits(d.league.seed, me.id, d.year + 1))}`;
    } else if (step === 5) {
      body = `<p>Pick what the team works on this spring. Every returning player comes back a point better in what you choose. Next year's freshmen were not there for it.</p>
        ${FOCUSES.map((f) => `<label class="dy-focus${f.id === this.offFocus ? ' on' : ''}"><input type="radio" name="offFocus" value="${f.id}"${f.id === this.offFocus ? ' checked' : ''}> <b>${f.name}</b><span>${f.desc}</span></label>`).join('')}`;
    } else {
      const camp = campNews(d);
      const incoming = incomingOf(d, d.user).sort((a, b) => b.ceiling - a.ceiling);
      const frosh = incoming.slice(0, 5);
      const brought = incoming.filter((p) => p.recruited);
      const cost = (d.callUps ?? []).length;
      body = `<p>Summer is over and fall camp opens. ${FOCUSES.find((f) => f.id === this.offFocus)!.name} was the work of the spring.</p>
        ${camp.length ? `<h3>Comings and goings</h3>${camp.map((n) => `<div class="dy-game"><span>${esc(n.text)}</span></div>`).join('')}` : ''}
        <h3>Freshmen to watch</h3>${frosh.map((p) => `<div class="dy-game"><span>${esc(p.name)} <small>${p.pos}${p.phenom ? ', phenom' : ''}${p.recruited ? ', recruited' : ''}</small></span><span>${gradeChip(p.ceiling)} as a senior</span></div>`).join('')}
        ${brought.length ? `<p>Your recruiting brought in ${brought.map((p) => `${esc(p.name)} (${p.pos})`).join(', ')}.</p>` : ''}
        ${cost ? `<p class="dy-out">${cost === 1 ? 'One player is' : `${cost} players are`} still on the varsity only because you called ${cost === 1 ? 'him' : 'them'} up. A year on the sideline instead of playing junior varsity costs ${cost === 1 ? 'him' : 'each of them'} a rating point for good.</p>` : ''}`;
    }
    this.root.innerHTML = `<div class="off-steps">${STEPS.map((s, i) => `<span class="${i === step ? 'on' : i < step ? 'done' : ''}">${i + 1}. ${s}</span>`).join('')}</div>
      <div class="off-body">${body}</div>
      <div class="orow center" style="margin-top:14px">
        <button class="seg" id="offBack">${step === 0 ? 'Back to the season' : 'Back'}</button>
        ${fired && step === 2 ? '<span class="sl-note">Take a job to go on.</span>' : step < STEPS.length - 1 ? `<button class="seg on" id="offNext">Next: ${STEPS[step + 1].toLowerCase()}</button>` : league ? '<button class="seg on" id="offDone">Back to the league book</button>' : `<button class="seg on" id="dyNext">Start year ${d.year + 1}</button>`}
      </div>`;
    const q = (id: string): HTMLElement | null => this.root.querySelector(`#${id}`);
    q('offBack')!.addEventListener('click', () => {
      if (step === 0) this.view = 'season';
      else this.offStep = step - 1;
      this.render();
    });
    q('offNext')?.addEventListener('click', () => { this.offStep = step + 1; this.render(); });
    q('offDone')?.addEventListener('click', () => { this.view = 'season'; this.offStep = 0; this.render(); });
    q('dyNext')?.addEventListener('click', () => {
      this.d = nextSeason(d, this.offFocus);
      this.host.save(this.d);
      this.view = 'season';
      this.offStep = 0;
      this.render();
    });
    this.root.querySelectorAll<HTMLElement>('[data-recruit]').forEach((el) => el.addEventListener('click', () => {
      this.d = setRecruits(d, toggleRecruit(d.recruits?.[d.year + 1] ?? null, el.dataset.recruit as RecruitId));
      this.host.save(this.d);
      this.render();
    }));
    const spend = (f: () => Dynasty): void => {
      try { this.d = f(); this.host.save(this.d); } catch { /* not enough money: the button was already disabled */ }
      this.render();
    };
    this.root.querySelectorAll<HTMLElement>('[data-build]').forEach((el) => el.addEventListener('click', () => spend(() => buyFacility(d, el.dataset.build as FacilityId))));
    this.root.querySelectorAll<HTMLElement>('[data-hire]').forEach((el) => el.addEventListener('click', () => {
      const [role, grade] = el.dataset.hire!.split(':');
      spend(() => hireAssistant(d, role as RoleId, Number(grade)));
    }));
    this.root.querySelectorAll<HTMLInputElement>('input[name="offFocus"]').forEach((el) => el.addEventListener('change', () => { this.offFocus = el.value as FocusId; this.render(); }));
    this.root.querySelectorAll<HTMLElement>('[data-job]').forEach((el) => el.addEventListener('click', () => {
      this.d = takeJob(d, Number(el.dataset.job));
      this.host.save(this.d);
      this.offStep = step + 1;
      this.render();
    }));
  }

  /** Saturday morning's sports page for the week just played. */
  private renderPaper(d: Dynasty): void {
    const key = `${d.league.seed}:${d.year}:${d.week}`;
    if (this.paperFor?.key !== key) {
      const paper = weeklyPaper(d);
      this.paperFor = paper ? { key, paper } : null;
    }
    const p = this.paperFor?.paper;
    this.title.textContent = p?.name ?? 'The paper';
    const story = (s: { headline: string; body: string[] }, lead: boolean): string => `<article class="${lead ? 'np-lead' : 'np-story'}"><h3>${esc(s.headline)}</h3>${s.body.map((b) => `<p>${esc(b)}</p>`).join('')}</article>`;
    this.root.innerHTML = `${p ? `<div class="paper"><div class="np-mast"><b>${esc(p.name)}</b><span>${esc(p.edition)}</span></div>
        ${story(p.lead, true)}
        <div class="np-cols"><div>${p.stories.map((s) => story(s, false)).join('')}</div>
        <div><h4>Standings</h4>${p.table.map((t) => `<div class="np-row">${esc(t)}</div>`).join('')}
        ${p.notes.length ? `<h4>Notebook</h4>${p.notes.map((n) => `<p class="np-note">${esc(n)}</p>`).join('')}` : ''}
        ${p.next ? `<h4>Coming up</h4><p class="np-note">${esc(p.next)}</p>` : ''}</div></div></div>` : '<p style="text-align:center">No paper yet: the season has not started.</p>'}`;
  }

  /** The coach's own game, played again from the calls kept on this device. Null when they are not here or do not give the recorded score. */
  private ownBook(d: Dynasty, g: GameResult): { events: PlayEvent[]; teams: [Team, Team] } | null {
    const kept = this.host.keptBook?.(bookKey(d, g));
    if (!kept) return null;
    try {
      const teams = matchTeams(d, g.home, g.away, g.week);
      const game = replayGame(kept.seed, teams, kept.log, kept.opts);
      if (game.state.phase !== 'final' || game.state.score[0] !== g.score[0] || game.state.score[1] !== g.score[1]) return null;
      return { events: [...game.events], teams };
    } catch {
      return null;
    }
  }

  /** The game book of a finished game, played again from its seed. */
  private renderBook(d: Dynasty, g: GameResult): void {
    const schools = d.league.schools;
    this.title.textContent = `${weekName(g.week)} · ${schools[g.away].name} at ${schools[g.home].name}`;
    const replay = replayResult(d, g) ?? this.ownBook(d, g);
    this.root.innerHTML = `<div class="orow center"><button class="seg on" id="bkBack">Back to the season</button></div>
      <div class="result" style="text-align:center">${esc(schools[g.home].abbr)} ${g.score[0]}  –  ${g.score[1]} ${esc(schools[g.away].abbr)}</div>
      ${replay ? '<div id="dyBook" class="gamebook"></div>' : '<p style="text-align:center">The book for this game was not kept.</p>'}`;
    this.root.querySelector('#bkBack')!.addEventListener('click', () => { this.view = 'season'; this.bookGame = null; this.render(); });
    if (replay) renderGamebook(this.root.querySelector<HTMLElement>('#dyBook')!, replay.events, replay.teams, 'summary');
  }

  /** The injury report and the comings and goings: my program's, and anything the whole league is talking about. */
  private programNewsHtml(d: Dynasty): string {
    const all = leagueNews(d);
    const mine = all.filter((n) => n.school === d.user).slice(0, 7);
    const around = all.filter((n) => n.school !== d.user && n.big).slice(0, 3);
    if (!mine.length && !around.length) return '';
    const when = (w: number): string => (w < 0 ? 'Fall camp' : `After ${weekName(w).toLowerCase()}`);
    const line = (n: LeagueNews, withSchool: boolean): string => `<div class="dy-game${n.school === d.user ? ' me' : ''}"><span>${withSchool ? `${esc(d.league.schools[n.school].name)}: ` : ''}${esc(n.text)}</span><span>${when(n.week)}</span></div>`;
    return `${mine.length ? `<h3>Team news</h3>${mine.map((n) => line(n, false)).join('')}` : ''}${around.length ? `<h3>Around the league</h3>${around.map((n) => line(n, true)).join('')}` : ''}`;
  }

  /** The news page: my team's news, the league's, records that have fallen, and the trophy case. */
  private renderNews(d: Dynasty): void {
    const schools = d.league.schools;
    this.title.textContent = `${stateByCode(d.league.state).name} · Year ${d.year}`;
    const past = d.history.length ? `<h3>Trophy case</h3>${[...d.history].reverse().slice(0, 12).map((h) => `<div class="dy-game${h.champion === d.user ? ' me' : ''}"><span>Year ${h.year}: ${esc(schools[h.champion].name)} beat ${esc(schools[h.runnerUp].name)}</span><span>${d.shared ? '' : `you ${h.record[0]}-${h.record[1]}${h.record[2] ? `-${h.record[2]}` : ''}`}</span></div>`).join('')}` : '';
    const tales = storylines(d);
    const stories = tales.length ? `<h3>Storylines</h3>${tales.map((t) => `<div class="story"><b>${esc(t.headline)}</b><span>${esc(t.text)}</span></div>`).join('')}` : '';
    const body = `${d.shared ? '' : this.bannersHtml(d)}${stories}${d.shared ? '' : this.pollHtml(d)}${this.programNewsHtml(d)}${this.newsHtml(d)}${past}`;
    this.root.innerHTML = body || '<p style="text-align:center">Nothing to report yet. Injuries, comings and goings, fallen records and past champions will show here.</p>';
  }

  /** The gym wall: a banner for every title this school has won under the coach. */
  private bannersHtml(d: Dynasty): string {
    const list = banners(d);
    const me = d.league.schools[d.user];
    const hung = list.map((b) => `<div class="banner ${b.kind}" style="--b1:${css(me.colors.jersey)};--b2:${css(me.colors.trim)}"><small>${esc(me.name)}</small><b>${b.title}</b><i>${seasonYear(b.year)}</i></div>`).join('');
    return `<h3>The rafters</h3><div class="rafters" role="img" aria-label="${list.length ? `${list.length} ${list.length === 1 ? 'banner hangs' : 'banners hang'} in the gym` : 'No banners yet'}"><div class="beam"></div>
      <div class="hang">${hung || '<p class="bare">Bare rafters. Win the regular season, the state or the national championship and a banner goes up here.</p>'}</div><div class="stands"></div></div>`;
  }

  /** The national top 25, with the league's own schools marked. */
  private pollHtml(d: Dynasty): string {
    const poll = nationalPoll(d);
    const mine = poll.find((r) => r.league === d.user)!;
    const row = (r: (typeof poll)[number]): string => `<tr class="${r.league === d.user ? 'me' : r.league >= 0 ? 'ours' : ''}"><td>${r.rank}</td><td>${esc(r.name)} ${esc(r.mascot)}</td><td>${r.state}</td><td><b>${r.record[0]}-${r.record[1]}</b></td></tr>`;
    return `<h3>National top 25</h3><p class="sl-note">An invented poll of the best high school teams in the country. Schools from your league are marked. ${mine.rank <= 25 ? `You are number ${mine.rank}.` : `You are number ${mine.rank} of ${poll.length}, outside the top 25.`}</p>
      <table class="poll"><tr><th>#</th><th>School</th><th>State</th><th>Record</th></tr>${poll.slice(0, 25).map(row).join('')}${mine.rank > 25 ? row(mine) : ''}</table>`;
  }

  /** The card for a game outside the league: who, where, and the buttons to coach it or have it played. */
  private extraHtml(d: Dynasty, g: ExtraGame): string {
    const m = extraMatch(d, g);
    const them = `${esc(m.opponent.name)} ${esc(m.opponent.mascot)} of ${esc(m.opponent.state)}`;
    const national = g.kind === 'national';
    if (g.score) {
      const [us, th] = g.score;
      return `<div class="dy-next extra done"><div>${national ? 'National championship' : 'Showcase'}: ${us > th ? 'beat' : us < th ? 'lost to' : 'tied'} ${them}, <b>${us}–${th}</b>.</div></div>`;
    }
    return `<div class="dy-next extra"><div class="big">${national ? `The national championship: ${them}` : `Showcase: ${g.home ? 'home to' : 'away at'} ${them}`}</div>
      <div>${national ? 'State champions without a loss. You are invited to play the best team in the rest of the country for the national title, on a neutral field.' : 'One game against a strong program from another state before the league season. It does not count in the standings; the national poll is watching.'}</div>
      <div class="orow"><button class="seg on" data-extra="${g.kind}:play">${national ? 'Coach the national championship' : 'Coach the showcase'}</button><button class="seg" data-extra="${g.kind}:sim">Let my assistant coach it</button></div></div>`;
  }

  private newsHtml(d: Dynasty): string {
    const news = (d.stats?.news ?? []).slice(0, 4);
    if (!news.length) return '';
    const line = (n: RecordNews): string => `<div class="dy-game${n.school === d.user ? ' me' : ''}"><span>${esc(newsText(n, d.league.schools[n.school].name))}</span><span>${n.year}</span></div>`;
    return `<h3>Records that have fallen</h3>${news.map(line).join('')}`;
  }

  /** Season statistics: my team's leaders and the league's. */
  private renderStats(d: Dynasty): void {
    const schools = d.league.schools;
    const me = schools[d.user];
    this.title.textContent = `${seasonYear(d.year)} statistics`;
    const stats = statsOf(d);
    const who = new Map<string, { name: string; pos: string; year: number; school: number }>();
    for (let i = 0; i < schools.length; i++) for (const p of programOf(d, i)) who.set(p.id, { name: p.name, pos: p.pos, year: p.year, school: i });
    const all = Object.entries(stats.season).map(([id, l]) => ({ id, l, p: who.get(id) })).filter((x): x is { id: string; l: StatLine; p: { name: string; pos: string; year: number; school: number } } => !!x.p);
    const mine = all.filter((x) => x.p.school === d.user);
    const nm = (x: (typeof all)[number], league = false): string => `${esc(x.p.name)} <span class="cls c${x.p.year}">${CLASS_SHORT[x.p.year - 1]}</span>${league ? ` <small>${esc(schools[x.p.school].abbr)}</small>` : ''}`;
    const table = (title: string, head: string[], rows: (typeof all), cells: (x: (typeof all)[number]) => (string | number)[], league = false): string => (rows.length
      ? `<h3>${title}</h3><table><tr><th>Player</th>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((x) => `<tr class="${league && x.p.school === d.user ? 'me' : ''}"><td>${nm(x, league)}</td>${cells(x).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>` : '');
    const top = (list: typeof all, key: keyof StatLine, n: number): typeof all => list.filter((x) => x.l[key] > 0).sort((a, b) => b.l[key] - a.l[key] || (a.id < b.id ? -1 : 1)).slice(0, n);
    const avg = (y: number, a: number): string => (a ? (y / a).toFixed(1) : '0.0');
    const passing = (x: (typeof all)[number]): (string | number)[] => [`${x.l.passComp}/${x.l.passAtt}`, x.l.passYds, x.l.passTd, x.l.passInt];
    const rushing = (x: (typeof all)[number]): (string | number)[] => [x.l.rushAtt, x.l.rushYds, avg(x.l.rushYds, x.l.rushAtt), x.l.rushTd];
    const receiving = (x: (typeof all)[number]): (string | number)[] => [x.l.rec, x.l.recYds, avg(x.l.recYds, x.l.rec), x.l.recTd];
    const defense = (x: (typeof all)[number]): (string | number)[] => [x.l.tackles, x.l.sacks, x.l.ints];
    const kicking = (x: (typeof all)[number]): (string | number)[] => [`${x.l.fgMade}/${x.l.fgAtt}`, x.l.xpMade, x.l.fgMade * 3 + x.l.xpMade];
    const empty = !all.length;
    this.root.innerHTML = `<div class="orow center"><button class="seg" id="stRecords">Record book</button></div>
      ${empty ? '<p>No games have been played yet this season. The numbers start with week 1.</p>' : ''}
      <div class="dy-cols prog"><div><h2 class="colhead">${esc(me.name)} ${esc(me.mascot)}</h2>
        ${table('Passing', ['C/A', 'Yds', 'TD', 'Int'], top(mine, 'passAtt', 3), passing)}
        ${table('Rushing', ['Att', 'Yds', 'Avg', 'TD'], top(mine, 'rushYds', 6), rushing)}
        ${table('Receiving', ['Rec', 'Yds', 'Avg', 'TD'], top(mine, 'recYds', 7), receiving)}
        ${table('Defense', ['Tkl', 'Sacks', 'Int'], top(mine, 'tackles', 10), defense)}
        ${table('Kicking', ['FG', 'XP', 'Pts'], top(mine, 'xpMade', 2), kicking)}</div>
      <div><h2 class="colhead">${esc(stateByCode(d.league.state).name)} leaders</h2>
        ${table('Passing yards', ['C/A', 'Yds', 'TD', 'Int'], top(all, 'passYds', 5), passing, true)}
        ${table('Rushing yards', ['Att', 'Yds', 'Avg', 'TD'], top(all, 'rushYds', 5), rushing, true)}
        ${table('Receiving yards', ['Rec', 'Yds', 'Avg', 'TD'], top(all, 'recYds', 5), receiving, true)}
        ${table('Tackles', ['Tkl', 'Sacks', 'Int'], top(all, 'tackles', 5), defense, true)}
        ${table('Sacks', ['Tkl', 'Sacks', 'Int'], top(all, 'sacks', 5), defense, true)}
        ${table('Interceptions', ['Tkl', 'Sacks', 'Int'], top(all, 'ints', 5), defense, true)}</div></div>`;
    (this.root.querySelector('#stRecords') as HTMLElement).addEventListener('click', () => { this.view = 'records'; this.bookOf = d.user; this.render(); });
  }

  /** A school's record book: single game, season and career, with who holds each and since when. */
  private renderRecords(d: Dynasty): void {
    const schools = d.league.schools;
    const at = this.bookOf >= 0 && this.bookOf < schools.length ? this.bookOf : d.user;
    const s = schools[at];
    this.title.textContent = `${s.name} ${s.mascot} record book`;
    const stats = statsOf(d);
    const book = stats.books[at];
    const mineEra = seasonYear(1);
    const cell = (k: string): string => {
      const e = book[k];
      return `<td class="${e.year >= mineEra ? 'fresh' : ''}"><b>${e.value}</b> ${esc(e.name)} <small>${e.year}</small></td>`;
    };
    const rows = RECORD_DEFS.map((def) => `<tr><td>${def.label}</td>${cell(`game:${def.key}`)}${cell(`season:${def.key}`)}${cell(`career:${def.key}`)}</tr>`).join('');
    const pts = book['game:teamPoints'];
    const fallen = stats.news.filter((n) => n.school === at).slice(0, 12);
    this.root.innerHTML = `<p>Every mark in the book belongs to somebody. Beat it and your player's name goes in. Records set since you took the job in ${mineEra} are shown in gold.</p>
      <div class="orow center"><button class="seg" id="rcStats">Statistics</button>
        <label class="pick">School <select id="rcSchool">${schools.map((x, i) => `<option value="${i}"${i === at ? ' selected' : ''}>${esc(x.name)} ${esc(x.mascot)}${i === d.user ? ' (yours)' : ''}</option>`).join('')}</select></label></div>
      <div class="prog recbook"><table><tr><th>Record</th><th>Game</th><th>Season</th><th>Career</th></tr>${rows}
        <tr><td>Points by the team</td><td class="${pts.year >= mineEra ? 'fresh' : ''}"><b>${pts.value}</b> ${pts.name ? `against ${esc(pts.name)} ` : ''}<small>${pts.year}</small></td><td></td><td></td></tr></table></div>
      ${(() => {
        // The school's honours: everyone it has put on the all-league team, and its award winners.
        const lines: string[] = [];
        for (const a of [...(d.awards ?? [])].reverse()) {
          const tag = (h: Honoree | null, what: string): void => { if (h && h.school === at) lines.push(`<div class="dy-game me"><span>${what}: ${esc(h.name)}, ${h.pos}. ${esc(h.line)}</span><span>${seasonYear(a.year)}</span></div>`); };
          tag(a.player, 'Player of the year');
          tag(a.defender, 'Defensive player of the year');
          tag(a.newcomer, 'Newcomer of the year');
          const team = a.allLeague.filter((h) => h.school === at);
          if (team.length) lines.push(`<div class="dy-game"><span>All-league: ${team.map((h) => `${h.pos} ${esc(h.name)}`).join(', ')}</span><span>${seasonYear(a.year)}</span></div>`);
        }
        return lines.length ? `<h3>Honors at ${esc(s.name)}</h3>${lines.slice(0, 16).join('')}` : '';
      })()}
      ${fallen.length ? `<h3>Records broken at ${esc(s.name)}</h3>${fallen.map((n) => `<div class="dy-game me"><span>${esc(newsText(n, s.name))}</span><span>${n.year}</span></div>`).join('')}` : `<p class="sl-note" style="text-align:center">Nobody has broken a ${esc(s.name)} record since ${mineEra - 1}.</p>`}`;
    (this.root.querySelector('#rcStats') as HTMLElement).addEventListener('click', () => { this.view = 'stats'; this.render(); });
    (this.root.querySelector('#rcSchool') as HTMLSelectElement).addEventListener('change', (e) => { this.bookOf = Number((e.target as HTMLSelectElement).value); this.render(); });
  }

  /** The program page: who is on the varsity, who is on the junior varsity, and who is coming. */
  private renderProgram(d: Dynasty): void {
    const schools = d.league.schools;
    const me = schools[d.user];
    const over = seasonOver(d);
    this.title.textContent = `${me.name} ${me.mascot} · the program`;
    const all = programOf(d, d.user);
    const varsity = all.filter((p) => p.squad === 'varsity');
    const jv = all.filter((p) => p.squad === 'jv');
    const ups = d.callUps ?? [];
    const order = (a: ProgramPlayer, b: ProgramPlayer): number => GROUPS.indexOf(a.pos) - GROUPS.indexOf(b.pos) || overall(b) - overall(a);
    const cls = (p: ProgramPlayer): string => `<span class="cls c${p.year}" title="${CLASS_NAMES[p.year - 1]}">${CLASS_SHORT[p.year - 1]}</span>`;
    const tags = (p: ProgramPlayer): string => `${p.calledUp ? ' <span class="tag-up">called up</span>' : ''}${p.phenom ? ' <span class="tag-star" title="The rare freshman who is ready now">phenom</span>' : ''}${p.origin === 'walkon' ? ` <span class="tag-new" title="Walked on from ${esc(p.from ?? '')}">walk-on</span>` : p.origin === 'transfer' ? ` <span class="tag-new" title="Transferred in from ${esc(p.from ?? '')}">transfer</span>` : ''}${p.out ? ` <span class="tag-out">${esc(outText(p.out))}</span>` : ''}`;
    const row = (p: ProgramPlayer, action: string): string => `<tr class="${p.out ? 'is-out' : ''}"><td>${p.pos}</td><td>${esc(p.name)}${tags(p)}${gradeLine(p)}</td><td>${cls(p)}</td><td>${gradeChip(overall(p))}</td><td>${p.year < 4 ? gradeChip(p.ceiling) : ''}</td><td>${action}</td></tr>`;
    const head = '<tr><th>Pos</th><th>Player</th><th>Class</th><th>Now</th><th title="His grade as a senior if he keeps developing">Senior</th><th></th></tr>';
    const full = ups.length >= MAX_CALL_UPS;
    const count = (list: ProgramPlayer[]): string => [4, 3, 2, 1].map((y) => `${list.filter((p) => p.year === y).length} ${CLASS_SHORT[y - 1]}`).join(' · ');
    const jvRec = recordOf((d.jv ?? []).map((g) => ({ ...g, week: Math.min(g.week, REGULAR_WEEKS - 1) })), d.user);
    const jvLast = (d.jv ?? []).filter((g) => g.home === d.user || g.away === d.user).slice(-1)[0];
    const jvLine = jvLast ? ` Last time out: ${jvLast.home === d.user ? 'home to' : 'away at'} ${esc(schools[jvLast.home === d.user ? jvLast.away : jvLast.home].name)}, ${jvLast.home === d.user ? `${jvLast.score[0]}–${jvLast.score[1]}` : `${jvLast.score[1]}–${jvLast.score[0]}`}.` : '';
    let turnover = '';
    if (over) {
      const seniors = all.filter((p) => p.year === 4).sort((a, b) => overall(b) - overall(a));
      const frosh = incomingOf(d, d.user).sort((a, b) => b.ceiling - a.ceiling);
      const names = (list: ProgramPlayer[], f: (p: ProgramPlayer) => number): string => list.slice(0, 5).map((p) => `${esc(p.name)} (${p.pos}) ${gradeChip(f(p))}`).join(', ');
      turnover = `<div class="dy-next"><div class="big">${seniors.length} seniors graduate. ${frosh.length} freshmen arrive.</div>
        <div><b>Leaving:</b> ${names(seniors, overall)}.</div><div><b>Freshmen to watch:</b> ${names(frosh, (p) => p.ceiling)} as seniors.</div></div>`;
    }
    this.root.innerHTML = `<p>You coach the varsity on Friday night. Everyone else plays junior varsity on Thursday. Players move up a class every year and seniors graduate.
      Call a junior varsity player up and the weakest varsity player at his position goes down in his place. A call-up has a price: a player who still needs your call at the end of the season spent it on the sideline instead of playing every Thursday, and comes back a rating point short of where he would have been.</p>
      ${turnover}
      <div class="orow center"></div>
      ${gradeKey()}
      <div class="dy-cols prog"><div><h3>Varsity <small>${varsity.length} players · ${count(varsity)}</small></h3>
        <table>${head}${[...varsity].sort(order).map((p) => row(p, p.calledUp ? `<button class="seg mini" data-down="${p.id}">Send down</button>` : '')).join('')}</table></div>
      <div><h3>Junior varsity <small>${jv.length} players · ${count(jv)}</small></h3>
        <p class="sl-note">JV record ${jvRec[0]}-${jvRec[1]}${jvRec[2] ? `-${jvRec[2]}` : ''}.${jvLine} Call-ups used: ${ups.length} of ${MAX_CALL_UPS}.</p>
        <table>${head}${[...jv].sort(order).map((p) => row(p, p.out ? '' : `<button class="seg mini" data-up="${p.id}"${full ? ' disabled' : ''}>Call up</button>`)).join('')}</table></div></div>
      <div id="dyMsg" class="sl-note" role="status" aria-live="polite" style="text-align:center"></div>`;
    const say = (e: unknown): void => { (this.root.querySelector('#dyMsg') as HTMLElement).textContent = e instanceof Error ? e.message : String(e); };
    const move = (id: string, up: boolean): void => {
      if (this.host.callUp) {
        // The server makes the change and sends the book back.
        this.host.callUp(id, up).then(() => { this.d = loadDynasty(this.host.load()); this.render(); }, say);
        return;
      }
      try {
        this.d = setCallUp(d, id, up);
        this.host.save(this.d);
        this.render();
      } catch (e) {
        say(e);
      }
    };
    this.root.querySelectorAll<HTMLElement>('[data-up]').forEach((el) => el.addEventListener('click', () => move(el.dataset.up!, true)));
    this.root.querySelectorAll<HTMLElement>('[data-down]').forEach((el) => el.addEventListener('click', () => move(el.dataset.down!, false)));
  }

  private renderSeason(d: Dynasty): void {
    const schools = d.league.schools;
    const me = schools[d.user];
    const state = stateByCode(d.league.state);
    const over = seasonOver(d);
    this.title.textContent = `${state.name} · Year ${d.year}`;
    const table = standings(d.results);
    const dot = (i: number): string => `<span class="chip-sq" style="background:${css(schools[i].colors.jersey)}"></span>`;
    // The bracket: who is in, who has played and who is through.
    const seedOf = (school: number): number => table.findIndex((r) => r.school === school) + 1;
    const tie = (g: GameResult | undefined, hm: number, aw: number, label: string): string => `<div class="dy-game${hm === d.user || aw === d.user ? ' me' : ''}"><span>${label}: #${seedOf(aw)} ${esc(schools[aw].name)} at #${seedOf(hm)} ${esc(schools[hm].name)}</span><b>${g ? `${g.score[1]}–${g.score[0]}` : ''}</b></div>`;
    let bracketHtml = '';
    if (d.bracket) {
      if (d.week < REGULAR_WEEKS) bracketHtml = `<p class="dy-rivalline">The top four in the standings make the playoffs: first hosts fourth and second hosts third, and the winners meet for the championship.</p>`;
      else {
        const semis = d.week === REGULAR_WEEKS ? weekGames(d) : d.results.filter((g) => g.week === REGULAR_WEEKS).map((g) => [g.home, g.away] as [number, number]);
        const played = (hm: number, aw: number, wk: number): GameResult | undefined => d.results.find((g) => g.week === wk && g.home === hm && g.away === aw);
        const fin = d.week === FINAL_WEEK ? weekGames(d)[0] : d.results.filter((g) => g.week === FINAL_WEEK).map((g) => [g.home, g.away] as [number, number])[0];
        bracketHtml = `<h3>Playoffs</h3>${semis.map(([hm, aw]) => tie(played(hm, aw, REGULAR_WEEKS), hm, aw, 'Semifinal')).join('')}${fin ? tie(played(fin[0], fin[1], FINAL_WEEK), fin[0], fin[1], 'Championship') : '<div class="dy-game"><span>Championship: the two semifinal winners</span><b></b></div>'}`;
      }
    }
    const rows = table.map((r, i) => `<tr class="${r.school === d.user ? 'me' : ''}${d.bracket && i === 3 ? ' cut' : ''}"><td>${i + 1}</td><td>${dot(r.school)}${esc(schools[r.school].name)} ${esc(schools[r.school].mascot)}</td><td><b>${r.wins}-${r.losses}${r.ties ? `-${r.ties}` : ''}</b></td><td>${r.pointsFor}</td><td>${r.pointsAgainst}</td></tr>`).join('');
    const mineGame = (g: GameResult): boolean => g.home === d.user || g.away === d.user;
    const line = (g: GameResult): string => `<div class="dy-game${mineGame(g) ? ' me' : ''}"><span>${esc(schools[g.away].name)} at ${esc(schools[g.home].name)}</span><span>${mineGame(g) && !this.host.keptBook?.(bookKey(d, g)) ? '' : `<button class="seg mini" data-book="${g.home}-${g.away}">Game book</button> `}<b>${g.score[1]}–${g.score[0]}</b></span></div>`;
    const lastWeek = d.week - 1;
    const last = lastWeek >= 0 ? d.results.filter((g) => g.week === lastWeek) : [];
    const own = over ? null : userGame(d);
    const c = career(d);
    const myRivalry = rivalries(d).find((r) => r.a === d.user || r.b === d.user)!;
    const rival = myRivalry.a === d.user ? myRivalry.b : myRivalry.a;
    const mineWins = myRivalry.a === d.user ? myRivalry.series[0] : myRivalry.series[1];
    const theirWins = myRivalry.a === d.user ? myRivalry.series[1] : myRivalry.series[0];
    const seriesText = `${mineWins === theirWins ? `the series is level at ${mineWins}` : mineWins > theirWins ? `you lead the series ${mineWins}-${theirWins}` : `they lead the series ${theirWins}-${mineWins}`}${myRivalry.series[2] ? `-${myRivalry.series[2]}` : ''}`;
    // Varsity players who cannot play this week.
    const sidelined = over ? [] : programOf(d, d.user).filter((p) => p.out && p.squad === 'varsity');

    let next = '';
    if (over) {
      const h = d.history[d.history.length - 1];
      next = `<div class="dy-next"><div class="big">${h.champion === d.user ? `State champions! ${esc(me.name)} ${esc(me.mascot)} win it all.` : `${esc(schools[h.champion].name)} ${esc(schools[h.champion].mascot)} are ${state.name} champions.`}</div>
        <div>You finished the regular season in place ${h.place} at ${h.record[0]}-${h.record[1]}${h.record[2] ? `-${h.record[2]}` : ''} overall.</div>
        <div class="orow"><button class="seg on" id="dyOff">${this.host.callUp ? 'Awards banquet and signing day' : 'Go to the off-season'}</button></div></div>`;
    } else if (own) {
      const [hm, aw] = own;
      const opp = hm === d.user ? aw : hm;
      const wx = WEATHER[gameSetup(d, d.week, hm, aw).weather];
      const oppRow = table.find((r) => r.school === opp)!;
      const night = occasionFor(d.week, hm);
      const nightText = night === 'homecoming' ? `Homecoming at ${esc(schools[hm].name)}. ` : night === 'seniorNight' ? `Senior night at ${esc(schools[hm].name)}. ` : night === 'opener' ? `Home opener for ${esc(schools[hm].name)}. ` : '';
      next = `<div class="dy-next"><div class="big">${weekName(d.week)}: ${hm === d.user ? 'home to' : 'away at'} ${esc(schools[opp].name)} ${esc(schools[opp].mascot)}</div>
        <div>${nightText}They are ${oppRow.wins}-${oppRow.losses}${oppRow.ties ? `-${oppRow.ties}` : ''}. Forecast: ${wx.name.toLowerCase()}. ${d.setup.quarterMinutes}-minute quarters.</div>
        ${wx.name === 'Clear' ? '' : `<div class="dy-wx"><b>${wx.name}:</b> ${wx.desc} ${wx.advice}</div>`}
        ${isRivalryGame(d.week, hm, aw) ? `<div class="dy-rival">Rivalry week. You play for ${esc(myRivalry.trophy)}; ${esc(schools[myRivalry.holder].name)} holds it and ${seriesText}.</div>` : ''}
        ${sidelined.length ? `<div class="dy-out">Not dressing: ${sidelined.map((p) => `${p.pos} ${esc(p.name)} (${esc(outText(p.out!))})`).join(', ')}.</div>` : ''}
        ${scoutHtml(matchTeams(d, hm, aw)[hm === d.user ? 1 : 0])}
        ${d.shared ? '' : `<div class="dy-prac"><div class="t">This week's practice${d.practice?.[d.week] ? '' : ' <small>your assistant picked</small>'}</div><div class="opts">${PRACTICES.map((p) => `<button class="seg${practiceOf(d, d.user, d.week) === p.id ? ' on' : ''}" data-practice="${p.id}" title="${p.desc}">${p.name}</button>`).join('')}</div><small>${PRACTICES.find((p) => p.id === practiceOf(d, d.user, d.week))!.desc}</small></div>`}
        ${this.host.levelOptions ? `<div class="orow"><label class="pick">Their coach <select id="dyLevel" aria-label="How well the other coach calls the game">${this.host.levelOptions()}</select></label></div>` : ''}
        <div class="orow"><button class="seg on" id="dyPlay">Coach the game</button><button class="seg" id="dySim">Let my assistant coach it</button></div></div>`;
    } else {
      next = `<div class="dy-next"><div class="big">${weekName(d.week)}: ${weekGames(d).map(([hm, aw]) => `${esc(schools[aw].name)} at ${esc(schools[hm].name)}`).join(', ')}</div><div>Your season is over. Watch how it ends.</div>
        <div class="orow"><button class="seg on" id="dySim">Play the ${weekName(d.week).toLowerCase()}</button></div></div>`;
    }

    const upcoming = over ? '' : `<h3>${weekName(d.week)}</h3>${weekGames(d).map(([hm, aw]) => `<div class="dy-game${hm === d.user || aw === d.user ? ' me' : ''}"><span>${esc(schools[aw].name)} at ${esc(schools[hm].name)}</span><span>${WEATHER[gameSetup(d, d.week, hm, aw).weather].name}</span></div>`).join('')}`;
    // The latest thing worth knowing from my own team, with the rest on the News tab.
    const top = leagueNews(d).filter((n) => n.school === d.user)[0];
    const headline = top ? `<p class="dy-headline"><b>Team news:</b> ${esc(top.text)} <button class="seg mini" id="dyMore">All news</button></p>` : '';

    // Games outside the league: the showcase before week one, and the national championship for an unbeaten champion.
    const extras = d.shared ? '' : `${d.week === 0 || (d.week === 1 && showcaseOf(d).score) ? this.extraHtml(d, showcaseOf(d)) : ''}${over && nationalOf(d) ? this.extraHtml(d, nationalOf(d)!) : ''}`;
    next = extras + next;
    this.root.innerHTML = `<p>${dot(d.user)}Coach of the ${esc(me.name)} ${esc(me.mascot)}${c.seasons && !d.shared ? ` · career ${c.wins}-${c.losses}${c.ties ? `-${c.ties}` : ''} · ${c.championships} ${c.championships === 1 ? 'championship' : 'championships'}` : ''}</p>
      ${next}
      ${d.shared ? '' : goalsHtml(seasonGoals(d, over), `${seasonYear(d.year)} goals`)}
      ${d.shared ? '' : supportHtml(d)}
      ${headline}
      ${over && d.awards?.length && d.awards[d.awards.length - 1].year === d.year ? `<h3>${seasonYear(d.year)} awards</h3>${this.awardsHtml(d, d.awards[d.awards.length - 1], false)}` : ''}
      <div class="dy-cols"><div><h3>Standings</h3><table><tr><th>#</th><th>School</th><th>Record</th><th>PF</th><th>PA</th></tr>${rows}</table></div>
      <div>${upcoming}${last.length ? `<h3>${weekName(lastWeek)} results</h3>${last.map(line).join('')}` : ''}</div></div>
      ${this.editing >= 0 ? schoolFormHtml(schools[this.editing]) : ''}
      <p class="dy-rivalline">Your rival: ${dot(rival)}${esc(schools[rival].name)} ${esc(schools[rival].mascot)}. You play for ${esc(myRivalry.trophy)} in week ${RIVALRY_WEEK + 1}; ${myRivalry.holder === d.user ? 'you hold it' : 'they hold it'} and ${seriesText}.</p>
      ${bracketHtml}
      <details class="dy-manage"><summary>Manage this dynasty</summary>
        ${this.editing >= 0 ? '' : `<div class="orow center dy-rename"><label class="pick">Rename a school <select id="dyEdit"><option value="">Choose\u2026</option>${schools.map((s, i) => `<option value="${i}">${esc(s.name)} ${esc(s.mascot)}</option>`).join('')}</select></label></div>`}
        ${d.shared ? '' : `<div class="orow center"><label class="pick">Games <select id="dyLength"${d.week === 0 ? '' : ' disabled'}>${this.host.quarterOptions?.() ?? ''}</select></label></div>
        <p class="sl-note" style="text-align:center">${d.week === 0 ? 'Quarter length can be changed now, before the first game. School records set in longer games stay in the book.' : 'Quarter length can be changed before the first game of next season.'}</p>`}
        <div class="orow center"><button class="seg" id="dyQuit">Abandon this dynasty</button></div></details>
      <div id="dyMsg" class="sl-note" role="status" aria-live="polite" style="text-align:center"></div>`;
    const q = (id: string): HTMLElement | null => this.root.querySelector(`#${id}`);
    this.root.querySelectorAll<HTMLElement>('[data-book]').forEach((el) => el.addEventListener('click', () => {
      const [h, a] = el.dataset.book!.split('-').map(Number);
      this.bookGame = last.find((g) => g.home === h && g.away === a) ?? null;
      if (this.bookGame) { this.view = 'book'; this.render(); }
    }));
    q('dyMore')?.addEventListener('click', () => { this.view = 'news'; this.render(); });
    const length = q('dyLength') as HTMLSelectElement | null;
    if (length) {
      length.value = String(d.setup.quarterMinutes);
      length.addEventListener('change', () => {
        this.d = setQuarterMinutes(d, Number(length.value));
        this.host.save(this.d);
        this.render();
      });
    }
    q('dyEdit')?.addEventListener('change', (e) => {
      const i = (e.target as HTMLSelectElement).value;
      if (i === '') return;
      this.editing = Number(i);
      this.render();
    });
    if (this.editing >= 0) {
      const i = this.editing;
      bindSchoolForm(this.root, schools.filter((_, k) => k !== i), (identity) => {
        this.d = { ...d, league: editSchool(d.league, i, identity) };
        this.host.save(this.d);
        this.editing = -1;
        this.render();
      }, () => { this.editing = -1; this.render(); });
    }
    q('dyQuit')!.addEventListener('click', (e) => {
      const el = e.currentTarget as HTMLElement;
      if (el.dataset.sure !== '1') {
        el.dataset.sure = '1';
        el.textContent = 'Really abandon? This cannot be undone';
        return;
      }
      this.d = null;
      this.view = 'season';
      this.host.save(null);
      this.pickSeed = this.newSeed();
      this.render();
    });
    q('dyOff')?.addEventListener('click', () => { this.view = 'off'; this.offStep = 0; this.render(); });
    this.root.querySelectorAll<HTMLElement>('[data-extra]').forEach((el) => el.addEventListener('click', () => {
      const [kind, how] = el.dataset.extra!.split(':') as [ExtraKind, string];
      const g = kind === 'national' ? nationalOf(d) : showcaseOf(d);
      if (!g || g.score) return;
      if (how === 'sim') {
        this.d = simulateExtra(d, kind);
        this.host.save(this.d);
        this.render();
        return;
      }
      const m = extraMatch(d, g);
      this.host.play({
        seed: m.seed, teams: m.teams, user: m.user, setup: m.setup, extra: kind,
        // Not a league week: no homecoming or senior night for the showcase, and a title-game night for the national final.
        week: kind === 'national' ? FINAL_WEEK : -1, home: d.user, away: -1,
        label: kind === 'national' ? `National championship, year ${d.year}` : `Showcase against ${m.opponent.name}, year ${d.year}`,
      });
    }));
    this.root.querySelectorAll<HTMLElement>('[data-practice]').forEach((el) => el.addEventListener('click', () => {
      this.d = setPractice(d, el.dataset.practice);
      this.host.save(this.d);
      this.render();
    }));
    q('dyLevel')?.addEventListener('change', (e) => this.host.setLevel?.((e.target as HTMLSelectElement).value));
    q('dyPlay')?.addEventListener('click', () => {
      const [hm, aw] = own!;
      this.host.play({
        seed: gameSeed(d, d.week, hm, aw), teams: matchTeams(d, hm, aw), user: hm === d.user ? 0 : 1, setup: gameSetup(d, d.week, hm, aw),
        week: d.week, home: hm, away: aw, label: `${state.name} year ${d.year}, ${weekName(d.week).toLowerCase()}`, ...(isRivalryGame(d.week, hm, aw) ? { rivalry: myRivalry.trophy } : {}),
      });
    });
    q('dySim')?.addEventListener('click', () => {
      if (this.busy) return;
      this.busy = true;
      q('dyMsg')!.textContent = 'Playing the games…';
      // Let the message paint before the games are worked out.
      window.setTimeout(() => {
        this.d = playWeek(d);
        this.host.save(this.d);
        this.busy = false;
        this.render();
      }, 30);
    });
  }
}
