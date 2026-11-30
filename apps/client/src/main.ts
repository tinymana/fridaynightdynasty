import {
  BOOK_MIN, BOOK_SIZE, CUSTOM_FRONT, QUARTER_MINUTES, WEATHER, WEATHERS, cleanSetup, DEFAULT_BOOK, DEFENSE_FRONTS, DEFENSE_SCHEMES, FORMATIONS, MAX_CUSTOM_DEFENSES, MAX_CUSTOM_PLAYS, OFFENSE_PLAYS, RULES, U,
  defAssignment, draftFromDefense, draftFromFront, draftFromPlay, EXHIBITION_TEAMS, exhibitionTeams, formationOf, frontById, newDesignId, overall, playById, schemeById,
  teamPlan, toFront, toScheme, validateBook, validateDefPlay, validateOffPlay,
  type DefDecision, type DefFront, type GamePlan, type DefPlay, type DefScheme, type GameSetup, type Group, type KickStyle, type ManageAction, type OffAssign, type OffDecision, type OffPlay, type PlayEvent, type Team,
} from '@fnd/core';
import { DEFAULT_PLAN, fieldGoalDistance } from '@fnd/football-ai';
import { AutoCoach, COACH_SKILLS, type CoachSkill, Game, gameHash, tossWinner, type GameOptions, replayGame, simulateGame, summarize, type LoggedDecision, type MoveKind, type PlaySim, type ReturnSim } from '@fnd/match-sim';
import { leagueTeams, type Career, type RoomView, type SaveMeta } from '@fnd/online';
import { REGULAR_WEEKS, STATES, boxScore, cleanPick, matchupTeams, occasionFor, pickableSchools, type Occasion, type StatLine, type TeamPick } from '@fnd/league';
import { FIGHT_SONG_BEAT, chantFor, fightSong, halftimeShow, type CrowdInput, type Note } from './atmosphere';
import { OnlineError, online } from './net/online';
import { cutinFor, tossCutin } from './cutins';
import { gradeChip, gradeLine } from './grades';
import { scoutHtml } from './scouting';
import { renderGamebook } from './gamebook';
import { MAX_KEPT_GAMES, cleanGames, makeSave, readSave, saveFileName, saveLabel, type SaveContents } from './saves';
import wxRainUrl from './assets/wx-rain.png';
import wxSnowUrl from './assets/wx-snow.png';
import wxFogUrl from './assets/wx-fog.png';
import wxLeavesUrl from './assets/wx-leaves.png';
import menuArtUrl from './assets/menu-stadium.webp';
import menuWideUrl from './assets/menu-wide.webp';
import pressStartUrl from '@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2';
import jerseyUrl from '@fontsource/jersey-15/files/jersey-15-latin-400-normal.woff2';
import { DynastyScreen, type DynastyGame, type KeptBook } from './dynasty';
import { SharedLeagueScreen } from './shared-league';
import { openDefenseDesigner, openOffenseDesigner, practiceTeams, type DesignerHost } from './designer';
import { voice } from './net/voice';
import { FieldScene, createGame, type FieldView, type ViewPlayer } from './scene';
import type { Player } from '@fnd/core';
import { driveOf, driveText, lowerThird, lowerThirdHtml } from './broadcast';
import { ambience, announce, band, call, callFresh, callTake, chant as lettersChant, crowd, debugCloseAudio, debugSuspendAudio, follow, onPaEnd, sequence, hasTake, paIdleFor, recordedLog, resumeStory, storyWaiting, storyWasCut, paStatus, resetPaGame, recordedPlays, testAnnouncer, hasRecording, levelOf, loadRecordedPa, MIX_DEFAULT, music, recordedLines, refreshAtmosphere, setLevel as setMixLevel, setMuted, setPa, sfx, unlockAudio, type Bus } from './audio';
import titleUrl from './assets/title.jpg';
import logoUrl from './assets/logo.webp';
import devnotes from '../../../site/devnotes.json';

/** Client controller: turns the coach's choices into engine decisions and engine state into a view. */

const W_YD = 53.333;
const CY_YD = W_YD / 2;
const PLAY_CLOCK_MS = 20000;
const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const other = (t: 0 | 1): 0 | 1 => (t === 0 ? 1 : 0);
const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const ord = (n: number): string => ['', '1st', '2nd', '3rd', '4th'][n] ?? `${n}th`;

type Mode = 'menu' | 'choose' | 'wait' | 'presnap' | 'flag' | 'live' | 'return' | 'replay' | 'kick' | 'post' | 'final';

/** An online game in progress. The server owns the result; this browser replays the shared log to draw it. */
interface Net {
  token: string;
  pin: string;
  view: RoomView;
  /** Log entries received from the server but not yet shown. */
  queue: LoggedDecision[];
  /** How many log entries this browser has received. */
  received: number;
  timer: number;
  busy: boolean;
  sync: 'ok' | 'bad';
}
interface KickAnim {
  x0: number; x1: number; y0: number; y1: number; t: number;
  /** Time the ball is in the air, then time the return takes (0 when there is none). */
  T: number; R: number;
  e: PlayEvent;
  /** Where everyone stood at the kick, the kicking team, and the returner's index among them (-1 for none). */
  start: ViewPlayer[]; kicking: 0 | 1; returner: number;
  /** When a return follows: where each drawn player has to be when the ball comes down, so the return starts without a jump. */
  to: ({ x: number; y: number } | null)[] | null;
  /** Field yards the return covers, along x toward the kicking team's side. */
  run: number;
}

/** What a save holds. A change to any of these is a change to the save. */
const SAVED_KEYS = ['fnd.dynasty.v1', 'fnd.plays.v1', 'fnd.defs.v1', 'fnd.book.v2', 'fnd.mybooks.v1'];
/** Set while a loaded save is being written into this browser, so that writing it does not count as a new change. */
let applyingSave = false;
let savedChanged: () => void = () => {};

/** Small per-browser conveniences. Storage can be missing or throw, so every access is guarded. */
const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch { /* not available: the choice lasts for this visit only */ }
    if (SAVED_KEYS.includes(key)) savedChanged();
  },
};

let teams: readonly [Team, Team];
let game: Game;
let coach: AutoCoach;
let seed = 1;
let user: 0 | 1 = 0;
let mode: Mode = 'menu';
let speed = 1; // 1 normal, 4 fast, 0 skip
let timer = 0;
/** A flag thrown before the snap, waiting for the teams to be shown at the line. */
let flagged: PlayEvent | null = null;
let holdLine = false;
let acc = 0;
let frame = 0;
let viewSim: PlaySim | null = null;
let viewOffense: 0 | 1 = 0;
let lineup: ViewPlayer[] = [];
let spot = { x: 50, y: CY_YD };
let marks: { los: number; toGain: number } | null = null;
/** Poses for the drawing: who threw the ball and when, who is fending a tackler off, and which team is celebrating. */
let thrower = -1;
let armUntil = new Map<unknown, number>();
let spinUntil = new Map<unknown, number>();
/** Who had the ball last frame in the play being shown, and the man who has just handed it off. */
let heldBy: { sim: unknown; idx: number } | null = null;
let gave: { sim: unknown; idx: number; until: number } | null = null;
/** The play being shown was called as a run. */
let viewRun = false;
/** A move drawn with its own picture (a truck, a juke, a dive), and the frame it lasts until. */
let moveUntil = new Map<unknown, { pose: 'truck' | 'juke' | 'pylon'; until: number }>();
const movePose = (player: unknown): 'truck' | 'juke' | 'pylon' | undefined => { const m = moveUntil.get(player); return m && m.until > frame ? m.pose : undefined; };
let cheerTeam: 0 | 1 | null = null;
let official: 'td' | 'point' | 'flag' | null = null;
let kick: KickAnim | null = null;
/** A kick, punt or turnover being run back: the real return, replayed from the game. */
let viewReturn: { sim: ReturnSim; frame: 0 | 1; then: (() => void) | null; hold: number } | null = null;
let pendingOff: OffDecision | null = null;
/** Solo: your offense is at the line with this call, facing this defense. */
let atLine: { off: OffDecision & { kind: 'play' }; def: DefDecision } | null = null;
let pendingEvent: PlayEvent | null = null;
let wantTimeout = false;
/** Hurry to the line on the next snap: only ten seconds run off, at the risk of a false start. */
let wantHurry = false;
/** Fourth down on defense: sell out for the block. */
let wantBlock = false;
let lastQuarter = 1;
/** Atmosphere for the game being played: what night it is, the home school's fight song, and a snap counter for chants. */
let occasion: Occasion = null;
let fightTune: Note[] = [];
let snapCount = 0;
let chantUntil = 0;
let firstDowns = 0;
let keyHandler: ((k: string) => void) | null = null;
/** Designs are kept in this browser. They are checked again every time they are loaded, and again by the engine and the server. */
function loadDesigns<T>(key: string, max: number, check: (raw: unknown) => { ok: true; value: T } | { ok: false }): T[] {
  const raw = store.get<unknown>(key, []);
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  for (const x of raw.slice(0, max)) {
    const r = check(x);
    if (r.ok) out.push(r.value);
  }
  return out;
}
let myPlays: OffPlay[] = loadDesigns('fnd.plays.v1', MAX_CUSTOM_PLAYS, validateOffPlay);
let myDefs: DefPlay[] = loadDesigns('fnd.defs.v1', MAX_CUSTOM_DEFENSES, validateDefPlay);
/** A play by id outside a game: one of this coach's designs, or a library play. */
const myPlay = (id: string): OffPlay => myPlays.find((p) => p.id === id) ?? playById(id);
let book: string[] = (() => {
  const saved = store.get<string[]>('fnd.book.v2', [...DEFAULT_BOOK]);
  return Array.isArray(saved) && validateBook(saved, myPlays) === null ? saved : [...DEFAULT_BOOK];
})();
/** A practice run being watched from the designer. */
let practiceRun: { make: (seed: number) => PlaySim; n: number; pause: number; told: boolean } | null = null;
let career: Career | null = null;
let bookDraft: string[] = [];
/** The dynasty game being played, if this game is one. */
let dynastyGame: DynastyGame | null = null;
/** Cut-in artwork after big plays. Off in tests that only want the football. */
let showCutins = store.get<boolean>('fnd.cutins.v1', true);
/** The broadcast touches: slow-motion replays of the big plays, player lines and drive summaries. */
let broadcastOn = store.get<boolean>('fnd.broadcast.v1', true);
let replaysInChecks = false;
/** A big play waiting for its slow-motion replay once the result has been read, and the field lines it was run on. */
let replayDue: { marks: { los: number; toGain: number } | null; spot: { x: number; y: number } } | null = null;
let slowReplay = false;
/** The run back that followed the play being replayed, still to be shown. */
let replayReturn: Game['lastReturn'] = null;
/**
 * Anonymous play counts: when the game is opened and when a game starts or ends, the server adds one to a tally.
 * Nothing about the player goes with it. Off in Settings, and never from an automated browser or a local file.
 */
let tallyOn = store.get<boolean>('fnd.tally.v1', true);
/** What kind of game is being played, for the tally, and whether its first call has been counted. */
let tallyMode: 'exhibition' | 'dynasty' | 'online' | 'league' = 'exhibition';
let tallyCalled = false;
function tally(event: string): void {
  if (!tallyOn || navigator.webdriver || !location.protocol.startsWith('http')) return;
  online.count(event).catch(() => undefined);
}
/** Menu music. */
let musicWanted = store.get<boolean>('fnd.music.v1', true);
music.setOn(musicWanted);
/** Less movement on screen: no falling flag, no crowd pictures, no pop-in animations. Starts from what the device asks for. */
let calm = store.get<boolean | null>('fnd.calm.v1', null) ?? (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
document.documentElement.classList.toggle('calm', calm);
/** Whether a phone that can vibrate should. */
let buzzOn = store.get<boolean>('fnd.buzz.v1', true);
/** Quarter length and weather for the next game this coach starts or hosts. */
let setup: GameSetup = cleanSetup(store.get<unknown>('fnd.setup.v1', null));
/** How well the AI coach on the other sideline calls a game. It changes his calls, never what the players can do. */
let level: CoachSkill = ((): CoachSkill => { const l = store.get<string>('fnd.level.v1', 'normal'); return (COACH_SKILLS as readonly string[]).includes(l) ? (l as CoachSkill) : 'normal'; })();
const LEVEL_NAMES: Record<CoachSkill, string> = { easy: 'Easy: does not read the down', normal: 'Normal: plays the situation', hard: 'Hard: learns your tendencies' };
const levelOptions = (): string => COACH_SKILLS.map((l) => `<option value="${l}"${l === level ? ' selected' : ''}>${LEVEL_NAMES[l]}</option>`).join('');
function setLevel(l: string): void {
  if (!(COACH_SKILLS as readonly string[]).includes(l)) return;
  level = l as CoachSkill;
  store.set('fnd.level.v1', level);
  ($('levelPick') as HTMLSelectElement).innerHTML = levelOptions();
}

/** What each quarter length means for an evening: how long a game takes at normal speed, and how much scoring to expect. */
const QUARTER_NOTES: Record<number, string> = { 4: 'about 8 minutes, low scoring', 6: 'about 12 minutes', 8: 'about 16 minutes', 10: 'about 20 minutes', 12: 'full game, about 25 minutes' };
const quarterOptions = (): string => QUARTER_MINUTES.map((m) => `<option value="${m}">${m}-minute quarters (${QUARTER_NOTES[m] ?? ''})</option>`).join('');
const setupLine = (s: GameSetup): string => `${s.quarterMinutes}-minute quarters \u00b7 ${WEATHER[s.weather].name}`;
/** The formation tab open on the offense panel. */
let offTab = FORMATIONS[0].id;
/** On fourth down the call sheet opens on special teams, until the coach picks a formation for that snap. */
let stAuto = true;
let frontId: string = DEFENSE_FRONTS[0].id;
let useClock = store.get<boolean>('fnd.clock.v1', true);
/** The schools on the two exhibition sidelines, and the school this coach brings to a game against a friend. Null is the classic school. */
const exPicks: [TeamPick | null, TeamPick | null] = (() => {
  const raw = store.get<unknown>('fnd.expicks.v1', null);
  return Array.isArray(raw) ? [cleanPick(raw[0]), cleanPick(raw[1])] : [null, null];
})();
let myPick: TeamPick | null = cleanPick(store.get<unknown>('fnd.pick.v1', null));
let clockLeft = 0;
let clockOn = false;
let sidelineOpen = false;
let pauseOpen = false;
let sidelineTab: 'depth' | 'plan' | 'scout' = 'depth';
let sidelineGroup: Group = 'RB';
let net: Net | null = null;
/** Test-only: shortens the pauses between plays and polls faster. */
let turbo = false;
let session = store.get<{ token: string; name: string } | null>('fnd.session.v1', null);

const scene = new FieldScene();
scene.onFrame = (dt) => step(dt);
createGame('phaser', scene);

// ------------------------------------------------------------------ geometry

/** The front last picked, or the first library front while a designed defense is selected. */
const libraryFront = (): string => (frontId === CUSTOM_FRONT ? DEFENSE_FRONTS[0].id : frontId);
const abs = (team: 0 | 1, x: number, y: number): [number, number] => (team === 0 ? [x, y] : [100 - x, W_YD - y]);

/** Between plays both teams huddle: the offense seven yards behind the ball, the defense five yards off it. */
/** A star: graded A- or better overall. He gets a star over his head, not the arrow, when the ball is his. */
let starOverall = 72;
const isStar = (p: Player): boolean => overall(p) >= starOverall;

function scrimmageLineup(off: 0 | 1, los: number, lined = false): ViewPlayer[] {
  const out: ViewPlayer[] = [];
  if (lined) {
    // Lined up: used when the coach is trying fronts on the call sheet and wants to see them.
    const formation = formationOf(game.playOf(off, game.books[off][0]));
    const front = frontById(off === user ? DEFENSE_FRONTS[0].id : libraryFront());
    for (const slot of formation.slots) {
      const [x, y] = abs(off, los + slot.at[0], CY_YD + slot.at[1]);
      out.push({ team: off, x, y, moving: false, down: false, hasBall: false, pose: slot.group === 'OL' ? 'line' : undefined });
    }
    for (const slot of front.slots) {
      const [x, y] = abs(off, Math.min(los + slot.at[0], 108), CY_YD + slot.at[1]);
      out.push({ team: other(off), x, y, moving: false, down: false, hasBall: false, pose: slot.group === 'DL' ? 'line' : 'crouch' });
    }
    return out;
  }
  const ring = (team: 0 | 1, depth: number, rx: number, ry: number): void => {
    for (let i = 0; i < 11; i++) {
      // One man (the quarterback, or the middle linebacker) stands in the middle; the other ten close round him.
      const a = (i / 10) * Math.PI * 2;
      const dx = i === 10 ? 0 : Math.cos(a) * rx;
      const dy = i === 10 ? 0 : Math.sin(a) * ry;
      const [x, y] = abs(off, Math.max(-8, Math.min(los + depth + dx, 108)), CY_YD + dy);
      out.push({ team, x, y, moving: false, down: false, hasBall: false });
    }
  };
  ring(off, -7, 1.7, 2.6);
  ring(other(off), 5, 1.7, 2.6);
  return out;
}

function kickoffLineup(kicking: 0 | 1, from: number): ViewPlayer[] {
  const out: ViewPlayer[] = [];
  for (let i = 0; i < 11; i++) {
    const [x, y] = abs(kicking, i === 5 ? from - 4 : from - 1, 4 + i * 4.5);
    out.push({ team: kicking, x, y, moving: false, down: false, hasBall: false });
  }
  const rows: [number, number][] = [[15, 5], [28, 4], [48, 2]];
  for (const [depth, n] of rows) for (let i = 0; i < n; i++) {
    const [x, y] = abs(kicking, Math.min(from + depth, 96), (W_YD * (i + 1)) / (n + 1));
    out.push({ team: other(kicking), x, y, moving: false, down: false, hasBall: false });
  }
  return out;
}

function setStatic(lined = false): void {
  const s = game.state;
  viewSim = null;
  viewReturn = null;
  if (s.phase === 'kickoff') {
    lineup = kickoffLineup(s.kicking, s.kickFrom);
    marks = null;
    spot = { x: abs(s.kicking, s.kickFrom, CY_YD)[0], y: CY_YD };
  } else if (s.phase !== 'final') {
    const los = s.phase === 'conversion' ? RULES.twoPointFrom : s.yardLine;
    const off = s.possession;
    lineup = scrimmageLineup(off, los, lined);
    const a = abs(off, los, CY_YD)[0];
    marks = { los: a, toGain: s.phase === 'conversion' ? abs(off, 100, CY_YD)[0] : abs(off, Math.min(los + s.distance, 100), CY_YD)[0] };
    spot = { x: a, y: CY_YD };
  }
}

/** Shows the return on the last play, if there was one and plays are being watched, then carries on. */
function startReturn(then: () => void): void {
  const r = game.lastReturn;
  if (!r || speed === 0) return then();
  viewReturn = { sim: r.make(), frame: r.frame, then, hold: 350 };
  kick = null;
  mode = 'return';
  acc = 0;
}

const MOVE_WORDS: Record<MoveKind, string> = { stiffArm: 'STIFF ARM!', truck: 'TRUCKED!', juke: 'JUKE!', spin: 'SPIN!', dive: 'DIVES!' };
const movesShown = new WeakMap<object, number>();
/** The play whose fumble is being shown, and the frame the ball came out. */
let fumbleSim: object | null = null;
let fumbleFrame = 0;
/** Puts a word up over the field for a moment, the way a broken tackle is called. */
function showTag(text: string): void {
  if (speed === 0) return;
  const el = $('moveTag');
  el.textContent = text;
  el.classList.remove('hidden');
  moveTimer = 1100;
}
let moveTimer = 0;

/** Calls out a broken tackle or a dive as it happens. */
function showMoves(dt: number): void {
  const el = $('moveTag');
  if (moveTimer > 0 && (moveTimer -= dt) <= 0) el.classList.add('hidden');
  const sim = viewReturn?.sim ?? viewSim;
  if (!sim || speed === 0) return;
  const seen = movesShown.get(sim) ?? 0;
  if (sim.moves.length <= seen) return;
  movesShown.set(sim, sim.moves.length);
  const m = sim.moves[sim.moves.length - 1];
  // A stiff arm or a truck is drawn as one for the next half second.
  if (m.kind === 'stiffArm') armUntil.set(m.carrier, frame + 30);
  // A spin turns the runner round for a moment.
  if (m.kind === 'spin') spinUntil.set(m.carrier, frame + 24);
  // A truck, a juke and a dive each have a picture of their own.
  if (m.kind === 'truck') moveUntil.set(m.carrier, { pose: 'truck', until: frame + 30 });
  if (m.kind === 'juke') moveUntil.set(m.carrier, { pose: 'juke', until: frame + 14 });
  if (m.kind === 'dive') moveUntil.set(m.carrier, { pose: 'pylon', until: frame + 36 });
  // A comic-book burst over the runner: the word, his number, a colour for each move. Rebuilding it restarts the pop.
  el.innerHTML = `<span class="burst"><b>${MOVE_WORDS[m.kind]}</b><small>#${m.carrier.number}</small></span>`;
  el.className = `k-${m.kind}`;
  const at = scene.carrierAt();
  el.style.left = `${Math.round(Math.max(0.14, Math.min(0.86, at.x)) * 100)}%`;
  el.style.top = `${Math.round(Math.max(0.3, Math.min(0.8, at.y - 0.13)) * 100)}%`;
  moveTimer = 950;
  sfx.tackle();
}

/** The man nearest the ball when it is kicked swings his leg through it. */
function kickPose(players: ViewPlayer[], k: KickAnim, f: number): void {
  // With the ball coming down, the returner settles under it.
  if (k.returner >= 0 && f > 0.55 && f < 1 && players[k.returner]) players[k.returner] = { ...players[k.returner], pose: 'field', moving: false };
  if (f > 0.35) return;
  let best = -1;
  let dist = 1e9;
  k.start.forEach((p, i) => {
    const d = Math.abs(p.x - k.x0) + Math.abs(p.y - k.y0);
    if (p.team === k.kicking && d < dist) { dist = d; best = i; }
  });
  if (best < 0 || !players[best]) return;
  const punt = k.e.type === 'punt';
  players[best] = { ...players[best], pose: punt ? (f < 0.12 ? 'punt0' : 'punt1') : f < 0.12 ? 'kick0' : 'kick1', moving: false };
  if (k.e.type !== 'fieldGoal' && k.e.type !== 'pat') return;
  // On a place kick the next man over is the holder, down on one knee with the ball.
  let holder = -1;
  dist = 1e9;
  k.start.forEach((p, i) => {
    const d = Math.abs(p.x - k.x0) + Math.abs(p.y - k.y0);
    if (i !== best && p.team === k.kicking && d < dist) { dist = d; holder = i; }
  });
  if (holder >= 0 && players[holder]) players[holder] = { ...players[holder], pose: 'hold', moving: false };
}

function buildView(): FieldView {
  if (viewReturn) {
    const { sim, frame: side } = viewReturn;
    const players: ViewPlayer[] = sim.players.map((p) => {
      const [x, y] = abs(side, p.x / U, p.y / U);
      const fending = p.idx === 0 && (armUntil.get(p.player) ?? 0) > frame;
      return { team: p.side === 0 ? other(side) : side, x, y, moving: p.x !== p.px || p.y !== p.py, down: p.idx === 0 && sim.done && !sim.result?.touchdown, hasBall: p.idx === 0, star: p.idx === 0 && isStar(p.player), pose: (p.idx === 0 ? movePose(p.player) : undefined) ?? (fending ? (frame % 12 < 6 ? 'arm0' : 'arm1') : undefined), spin: p.idx === 0 && (spinUntil.get(p.player) ?? 0) > frame };
    });
    const c = players[0];
    return { players, ball: { x: c.x, y: c.y, z: 0, visible: !(sim.done && !sim.result?.touchdown), held: true }, los: null, toGain: null, focusX: c.x, frame };
  }
  if (viewSim) {
    const sim = viewSim;
    const off = viewOffense;
    const b = sim.ball;
    if (b.state === 'held') thrower = b.holder;
    // A run: the quarterback turns and hands the ball off, he does not set up to throw.
    const isRun = !practiceRun && viewRun;
    if (b.state === 'held') {
      if (heldBy && heldBy.sim === sim && heldBy.idx !== b.holder && mode === 'live') gave = { sim, idx: heldBy.idx, until: frame + 20 };
      heldBy = { sim, idx: b.holder };
    }
    const giving = gave && gave.sim === sim && gave.until > frame ? gave.idx : -1;
    const players: ViewPlayer[] = sim.players.map((p) => {
      const [x, y] = abs(off, p.x / U, p.y / U);
      const team = p.side === 0 ? off : other(off);
      const moving = p.x !== p.px || p.y !== p.py;
      const hasBall = b.state === 'held' && b.holder === p.idx;
      const down = sim.tick < p.stunUntil || (sim.done && sim.result !== null && !sim.result.touchdown && b.holder === p.idx && !sim.result.incomplete && sim.result.turnover !== 'interception');
      let pose: ViewPlayer['pose'];
      const lineman = p.player.pos === 'OL' || p.player.pos === 'DL';
      // After a touchdown the man with the ball spikes it and his team throws its arms up.
      if (mode === 'post' && cheerTeam === team) pose = hasBall ? 'spike' : 'cheer';
      else if (b.state === 'air' && b.t < 16 && p.idx === thrower) pose = 'throw1';
      else if (p.idx === giving) pose = 'handoff';
      else if (hasBall && !moving && mode === 'live' && sim.tick > 12) pose = isRun ? 'ready' : 'throw0';
      else if (hasBall && movePose(p.player)) pose = movePose(p.player);
      else if (hasBall && (armUntil.get(p.player) ?? 0) > frame) pose = frame % 12 < 6 ? 'arm0' : 'arm1';
      // A man who is in the play and not running is blocking or being blocked: hands up, not down in a stance.
      // Linemen get down in a three-point stance before the snap, and drive into their man after it.
      else if (lineman && !hasBall && !down && sim.tick <= 8) pose = 'line';
      // Linebackers and the secondary wait in a crouch.
      else if (p.side === 1 && !lineman && !moving && sim.tick <= 8) pose = 'crouch';
      // The end of the play: the tackler is laid out where he made the stop, an interceptor has the ball above his head.
      else if (sim.done && sim.result?.tackler === p.player && !down) pose = 'tackle';
      else if (sim.done && hasBall && p.side === 1 && sim.result?.turnover === 'interception' && !moving) pose = 'pick';
      else if (lineman && !hasBall && !down && mode === 'live' && (p.engaged >= 0 || !moving)) pose = 'drive';
      else if (!moving && !hasBall && !down && mode === 'live' && sim.tick > 8) pose = 'ready';
      // Handing off, he faces the back behind him.
      const turned = p.idx === giving || (isRun && hasBall && p.idx === thrower && !moving && mode === 'live' && sim.tick <= 40);
      return { team, x, y, moving, down, hasBall, pose, star: hasBall && isStar(p.player), back: turned, spin: hasBall && (spinUntil.get(p.player) ?? 0) > frame };
    });
    // A pass that fell incomplete: the nearest receiver is laid out on the turf where he dived for it.
    if (sim.done && sim.result?.incomplete && sim.result.thrown) {
      let best = -1;
      let dist = U * 5;
      sim.players.forEach((p, i) => {
        const d = Math.abs(p.x - b.x) + Math.abs(p.y - b.y);
        if (p.side === 0 && p.idx !== thrower && p.player.pos !== 'OL' && d < dist) { dist = d; best = i; }
      });
      if (best >= 0 && !players[best].down) players[best] = { ...players[best], pose: 'dive', moving: false };
      // And the nearest defender has his hand up where he knocked it away.
      let near = -1;
      dist = U * 4;
      sim.players.forEach((p, i) => {
        const d = Math.abs(p.x - b.x) + Math.abs(p.y - b.y);
        if (p.side === 1 && d < dist) { dist = d; near = i; }
      });
      if (near >= 0 && !players[near].down) players[near] = { ...players[near], pose: 'swat', moving: false };
    }
    // With the ball nearly there, the nearest receiver turns and puts his hands up for it.
    if (b.state === 'air' && b.T > 0 && b.t / b.T > 0.7) {
      let best = -1;
      let dist = U * 4;
      sim.players.forEach((p, i) => {
        const d = Math.abs(p.x - b.x) + Math.abs(p.y - b.y);
        if (p.side === 0 && p.idx !== thrower && d < dist) { dist = d; best = i; }
      });
      if (best >= 0) players[best] = { ...players[best], pose: 'catch' };
    }
    let [bx, by] = abs(off, b.x / U, b.y / U);
    let z = b.state === 'air' && b.T > 0 ? Math.round(4 * Math.min(16, b.T * 0.3) * (b.t / b.T) * (1 - b.t / b.T)) : 0;
    // A fumble: the ball comes out when he is hit, bounces away from him and lies on the turf.
    let loose = false;
    if (sim.done && sim.result?.turnover === 'fumble') {
      if (fumbleSim !== sim) { fumbleSim = sim; fumbleFrame = frame; showTag('FUMBLE!'); }
      const t = Math.min(1, (frame - fumbleFrame) / 45);
      bx += (off === 0 ? -1 : 1) * 2.4 * t;
      by += 1.1 * t * ((sim.players.length + Math.round(b.x)) % 2 ? 1 : -1);
      z = Math.round(9 * Math.abs(Math.sin(t * Math.PI * 2.5)) * (1 - t));
      loose = true;
    }
    // In a runner's hands the ball is drawn on him; once he is down and the play is over it goes with him.
    const held = !loose && b.state === 'held';
    return { players, ball: { x: bx, y: by, z, visible: true, held: held && mode !== 'presnap' && !sim.done }, los: marks?.los ?? null, toGain: marks?.toGain ?? null, focusX: bx, frame, down: (game as Game | undefined)?.state.phase === 'scrimmage' ? game.state.down : 1, official: mode === 'post' ? official : null, cheering: mode === 'post' ? cheerTeam : null };
  }
  if (kick) {
    const k = kick;
    const f = k.T <= 0 ? 1 : Math.min(1, k.t / k.T);
    const g = k.R <= 0 ? 0 : Math.min(1, Math.max(0, (k.t - k.T) / k.R));
    const ballX = k.x0 + (k.x1 - k.x0) * f;
    const ballY = k.y0 + (k.y1 - k.y0) * f;
    // The returner's path: straight upfield with a little weave, easing to a stop where he is brought down.
    const ease = 1 - (1 - g) * (1 - g);
    const rx = k.x1 + k.run * ease;
    const ry = k.y1 + Math.sin(g * 6) * 2.2 * (1 - g);
    const scored = !!k.e.flags.touchdown;
    if (k.to) {
      // Everyone runs to where the return will start: the coverage down the field, the blockers back to their man.
      const ease = f * f * (3 - 2 * f);
      const players: ViewPlayer[] = k.start.map((p, i) => {
        const t = k.to![i];
        return t ? { ...p, x: p.x + (t.x - p.x) * ease, y: p.y + (t.y - p.y) * ease, moving: f < 1 } : p;
      });
      kickPose(players, k, f);
      return { players, ball: { x: ballX, y: ballY, z: Math.round(4 * 22 * f * (1 - f)), visible: true }, los: null, toGain: null, focusX: ballX, frame };
    }
    const players: ViewPlayer[] = k.start.map((p, i) => {
      if (i === k.returner) {
        // He settles under the ball while it is in the air, then runs it back.
        const x = g > 0 ? rx : p.x + (k.x1 - p.x) * f;
        const y = g > 0 ? ry : p.y + (k.y1 - p.y) * f;
        return { ...p, x, y, moving: f < 1 || (g > 0 && g < 1), hasBall: f >= 1, down: g >= 1 && !scored };
      }
      if (k.returner < 0) return p;
      if (p.team === k.kicking) {
        // Coverage: run downfield in lanes during the kick, then close on the ball carrier.
        const laneX = p.x + (k.x1 - p.x) * 0.55 * f;
        const close = 0.2 + 0.75 * ((i * 37) % 11) / 11;
        const x = laneX + (rx - laneX) * g * close;
        const y = p.y + (ry - p.y) * g * close;
        return { ...p, x, y, moving: g < 1, down: false };
      }
      // Blockers: fall back in front of the returner, then lead him upfield.
      const lead = Math.sign(k.x0 - k.x1) * (3 + (i % 4) * 2.5);
      const tx = k.x1 + lead + k.run * ease * 0.8;
      return { ...p, x: p.x + (tx - p.x) * Math.max(f * 0.5, g), y: p.y + ((k.y1 + ((i % 5) - 2) * 4) - p.y) * Math.max(f * 0.3, g * 0.7), moving: g < 1, down: false };
    });
    const flying = f < 1 || k.returner < 0;
    kickPose(players, k, f);
    return {
      players, ball: { x: flying ? ballX : rx, y: flying ? ballY : ry, z: flying ? Math.round(4 * 22 * f * (1 - f)) : 0, visible: flying },
      los: null, toGain: null, focusX: flying ? ballX : rx, frame,
    };
  }
  return { players: lineup, ball: { x: spot.x, y: spot.y, z: 0, visible: mode !== 'menu' }, los: marks?.los ?? null, toGain: marks?.toGain ?? null, focusX: spot.x, frame };
}

// ---------------------------------------------------------------- game loop

function step(dt: number): FieldView | null {
  // The game menu stops the clock and the play, except in a game against a friend, which cannot wait.
  if (pauseOpen && !net) dt = 0;
  tickClock(Math.min(dt, 100));
  if (practiceRun) return stepPractice(Math.min(dt, 100));
  if (mode === 'menu' || !game) return null;
  dt = Math.min(dt, 100);
  switch (mode) {
    case 'choose':
      if (net) {
        // Online, the server's clock is the one that counts; this is only its display.
        clockLeft = Math.max(0, clockLeft - dt);
        showPlayClock();
      } else if (clockOn && !sidelineOpen && !tipOpen && !pauseOpen) {
        clockLeft -= dt;
        showPlayClock();
        if (clockLeft <= 0) playClockExpired();
      }
      break;
    case 'flag':
      // The teams are at the line; then somebody moves.
      timer -= dt;
      if (timer <= 0) {
        const e = flagged;
        flagged = null;
        mode = 'post';
        holdLine = true;
        showResult(e);
        holdLine = false;
      }
      break;
    case 'presnap':
      timer -= dt;
      if (timer <= 0) {
        mode = 'live';
        acc = 0;
        sfx.snap();
        // The play itself is not silent: he says what is happening as the ball is snapped.
        if (snapLine && !quiet()) call(snapLine, '', false);
        snapLine = '';
      }
      break;
    case 'live': {
      let done = false;
      if (speed === 0) {
        while (!game.tick()) { /* run to the whistle */ }
        done = true;
      } else {
        acc += dt * speed;
        for (let n = 0; acc >= 16.667 && n < 16 && !done; n++) {
          acc -= 16.667;
          frame++;
          done = game.tick();
        }
      }
      if (done) startReturn(() => playOver(game.lastEvent));
      break;
    }
    case 'return': {
      const v = viewReturn;
      if (!v) break;
      if (!v.sim.done) {
        acc += dt * Math.max(1, speed);
        for (let n = 0; acc >= 16.667 && n < 16 && !v.sim.done; n++) {
          acc -= 16.667;
          frame++;
          v.sim.step();
        }
      } else if ((v.hold -= dt) <= 0 && v.then) {
        // The picture of the tackle stays up until the next snap is set.
        const then = v.then;
        v.then = null;
        then();
      }
      break;
    }
    case 'replay': {
      // A replay of a play already seen runs at half speed, and holds on the last frame for a moment.
      acc += slowReplay ? dt * 0.5 : dt;
      // The play, and then the run back if there was one: an interception is not over when it is caught.
      const part = viewReturn?.sim ?? viewSim;
      for (let n = 0; acc >= 16.667 && n < 4 && part && !part.done; n++) {
        acc -= 16.667;
        frame++;
        part.step();
      }
      if (viewSim?.done && !viewReturn && replayReturn) {
        viewReturn = { sim: replayReturn.make(), frame: replayReturn.frame, then: null, hold: 0 };
        replayReturn = null;
        break;
      }
      const over = !viewSim || (viewSim.done && (!viewReturn || viewReturn.sim.done));
      if (slowReplay) {
        if (over) timer -= dt;
        if (!viewSim || timer <= 0) endSlowReplay();
      } else if (over) {
        $('tag').classList.add('hidden');
        viewReturn = null;
        showResult(pendingEvent);
      }
      break;
    }
    case 'kick':
      if (kick) {
        kick.t += dt;
        if (kick.t >= kick.T + kick.R) {
          const e = kick.e;
          startReturn(() => {
            kick = null;
            setStatic();
            showResult(e);
          });
        }
      }
      break;
    case 'post':
      timer -= dt;
      if (timer <= 0) { if (!startSlowReplay()) next(); }
      break;
    default:
      break;
  }
  showMoves(dt);
  return buildView();
}

/** One practice run from the designer, drawn on the real field. */
function stepPractice(dt: number): FieldView {
  const run = practiceRun!;
  const sim = viewSim!;
  if (run.pause > 0) run.pause -= dt;
  else if (!sim.done) {
    acc += dt;
    for (let n = 0; acc >= 16.667 && n < 8 && !sim.done; n++) {
      acc -= 16.667;
      frame++;
      sim.step();
    }
  } else if (!run.told) {
    run.told = true;
    const r = sim.result!;
    const what = r.touchdown ? 'Touchdown' : r.turnover === 'interception' ? 'Intercepted' : r.turnover ? 'Fumble lost' : r.sack ? `Sacked for a loss of ${-r.yards}` : r.incomplete ? 'Incomplete' : `${r.kind === 'pass' ? 'Complete' : 'Run'} for ${r.yards} ${Math.abs(r.yards) === 1 ? 'yard' : 'yards'}`;
    $('prompt').textContent = '';
    $('banner').className = '';
    $('banner').innerHTML = `${what}<small>Practice run ${run.n}</small>`;
    $('banner').classList.remove('hidden');
  }
  return buildView();
}

function startPractice(make: (seed: number) => PlaySim, label: string): void {
  unlockAudio();
  practiceRun = { make, n: 0, pause: 0, told: false };
  mode = 'menu';
  scene.setTeams(practiceTeams);
  scene.resetTurf('grass');
  $('game').classList.add('practice');
  show('game');
  $('panel').innerHTML = `<div class="wide"><button class="act" id="prAgain">Run it again</button><button class="act" id="prBack">Back to the designer</button></div><div class="waiting">${label.replace(/[&<>]/g, '')} on the practice field</div>`;
  $('prAgain').addEventListener('click', nextPractice);
  $('prBack').addEventListener('click', () => {
    practiceRun = null;
    viewSim = null;
    $('game').classList.remove('practice');
    $('banner').classList.add('hidden');
    show('designer');
  });
  nextPractice();
  scene.snapCamera(30);
}

function nextPractice(): void {
  if (!practiceRun) return;
  practiceRun.n++;
  practiceRun.pause = 700;
  practiceRun.told = false;
  viewSim = practiceRun.make(practiceRun.n * 7919 + (Date.now() & 0xffff));
  viewOffense = 0;
  marks = { los: 30, toGain: 40 };
  acc = 0;
  $('banner').classList.add('hidden');
}

function next(): void {
  $('banner').classList.add('hidden');
  $('cutin').classList.add('hidden');
  $('calls').classList.add('hidden');
  const s = game.state;
  if (s.phase === 'final') return showFinal();
  atmosphereBeforeSnap();
  if (net) return onlineNext();
  updateBug();
  if (s.phase === 'kickoff') {
    setStatic();
    if (s.kicking === user) {
      startPlayClock();
      showKickPanel();
    } else runKickoff(coach.offense(game));
    return;
  }
  setStatic();
  wantTimeout = false;
  wantHurry = false;
  wantBlock = false;
  stAuto = true;
  if (offTab === '@st') offTab = FORMATIONS[0].id;
  if (s.possession === user) {
    startPlayClock();
    showOffensePanel();
  } else {
    pendingOff = coach.offense(game)!;
    if (pendingOff.kind !== 'play') commit(pendingOff, { frontId: libraryFront(), callId: 'base' });
    else {
      startPlayClock();
      showDefensePanel();
    }
  }
}

/** Runs a kickoff and shows it. */
function runKickoff(off: OffDecision | null): void {
  const k = game.state.kicking;
  const from = game.state.kickFrom;
  keyHandler = null;
  clockOn = false;
  $('pclock').classList.add('hidden');
  setPanelWaiting('Kickoff');
  if (!quiet()) crowd.rise(speed === 1 ? 1.2 : 0.5);
  game.begin(off, null);
  game.tick();
  const e = game.lastEvent!;
  startKick(k, from, Math.min(from + e.yards, 104), CY_YD, e);
}

/** The kicking coach's three choices. */
function showKickPanel(): void {
  mode = 'choose';
  coachTip('kick');
  const late = game.onsideExpected();
  $('prompt').textContent = 'Call the kickoff';
  const opt = (style: KickStyle, key: string, name: string, text: string): string => `<button class="act" data-act="k:${style}">${name} <kbd>[${key}]</kbd><small>${text}</small></button>`;
  $('panel').innerHTML = `<div class="wide">${opt('deep', '1', 'Kick deep', 'Pin them back. A return can break loose.')}${opt('squib', '2', 'Squib kick', 'Low and short. No big return, better field position for them.')}${opt('onside', '3', 'Onside kick', late ? 'They are expecting it: about 1 in 9 to recover.' : 'A surprise: about 1 in 4 to recover. Miss and they start near midfield.')}</div>`;
  const pick = (style: KickStyle) => (): void => {
    const off: OffDecision = { kind: 'kickoff', style };
    if (net) void sendCall(off);
    else runKickoff(off);
  };
  bind({ 'k:deep': pick('deep'), 'k:squib': pick('squib'), 'k:onside': pick('onside') }, (k) => (k === '1' ? 'k:deep' : k === '2' ? 'k:squib' : k === '3' ? 'k:onside' : null));
  showPlayClock();
}

function startPlayClock(): void {
  clockOn = useClock;
  clockLeft = PLAY_CLOCK_MS;
  showPlayClock();
}

function showPlayClock(): void {
  const el = $('pclock');
  el.classList.toggle('hidden', !clockOn || mode !== 'choose');
  const secs = Math.max(0, Math.ceil(clockLeft / 1000));
  el.textContent = `:${String(secs).padStart(2, '0')}`;
  el.classList.toggle('low', secs <= 5);
}

/** Time is up: the AI coach makes the call from your game plan. */
function playClockExpired(): void {
  clockOn = false;
  if (mode !== 'choose' || net) return;
  closeSideline();
  if (atLine) {
    const l = atLine;
    atLine = null;
    return commit(l.off, l.def);
  }
  if (game.state.phase === 'kickoff') return runKickoff(coach.offense(game));
  if (game.state.possession === user) commit(coach.offense(game)!, coach.defense(game)!);
  else commit(pendingOff!, coach.defense(game)!);
}

function commit(off: OffDecision, def: DefDecision): void {
  fillCount = 0;
  playsSinceAd++;
  playsSinceTale++;
  sorePlays++;
  const s = game.state;
  const offTeam = s.possession;
  const los = s.phase === 'conversion' ? RULES.twoPointFrom : s.yardLine;
  keyHandler = null;
  clockOn = false;
  $('pclock').classList.add('hidden');
  game.begin(off, def);
  const tb = game.lastTimeoutBy;
  if (tb !== null && !quiet()) {
    // The last one a team has is worth saying so.
    const none = game.state.timeouts[tb] === 0 && hasRecording(tb === 0 ? 'last_timeout_home' : 'last_timeout_visitors');
    call(none ? (tb === 0 ? 'last_timeout_home' : 'last_timeout_visitors') : tb === 0 ? 'timeout_home' : 'timeout_visitors', '', false);
    if (Math.random() < 0.5 * TALK[talk]!) follow('fill_timeout');
  }
  // Fourth down and the offense is staying out there.
  else if (off.kind === 'play' && s.phase === 'scrimmage' && s.down === 4 && !quiet() && game.live) call('go_for_it', '', false);
  // The kicker comes on: a long one is worth saying so.
  else if (off.kind === 'fieldGoal' && !quiet() && Math.random() < 0.7) call(100 - los + 17 >= 42 && hasRecording('fg_long') ? 'fg_long' : 'fg_try', '', false);
  if (game.live) {
    viewSim = game.live;
    viewOffense = offTeam;
    viewRun = off.kind === 'play' && game.playOf(offTeam, off.audible ?? off.playId).kind === 'run';
    const checked = off.kind === 'play' && off.audible !== undefined && off.audible !== off.playId;
    const play = off.kind === 'play' ? game.playOf(offTeam, off.audible ?? off.playId) : null;
    // What he will say at the snap, or how they line up, said now. Not both: the snap would cut the formation off.
    snapLine = '';
    if (play && !quiet() && s.phase === 'scrimmage') {
      const form = { single: 'singleback', iform: 'iform', gun: 'shotgun', spread: 'spread', heavy: 'heavy' }[play.formation as string];
      if (form && paIdleFor() > 600 && Math.random() < 0.15 * TALK[talk]!) call(`form_${form}`, '', false);
      else if (Math.random() < 0.6 * TALK[talk]!) snapLine = Math.random() < 0.25 ? 'snap' : play.kind === 'pass' ? 'snap_pass' : 'snap_run';
    }
    const called = game.defenseOf(other(offTeam), def);
    const defName = def.frontId === CUSTOM_FRONT ? called.scheme.name : `${called.front.name} ${called.scheme.name}`;
    const subs = game.lastSubs.filter((x) => x.team === user).map((x) => `${x.slot}: #${x.out.number} resting, #${x.in.number} in`);
    const calls = $('calls');
    calls.innerHTML = `${teams[offTeam].abbr} <b>${play?.name ?? ''}</b>${checked ? ' <span class="aud">AUDIBLE</span>' : ''}<br>${teams[other(offTeam)].abbr} <b>${defName}</b>`
      + (game.caughtBlocking ? '<br>Caught going for the block!' : '') + (tb !== null ? `<br>Timeout ${teams[tb].abbr}` : '') + (subs.length ? `<br>${subs.slice(0, 3).join('<br>')}` : '');
    calls.classList.remove('hidden');
    setPanelWaiting(`${checked ? 'Audible! ' : ''}${play?.name ?? ''} against ${defName}`);
    if (checked) sfx.select();
    updateBug();
    // While the play runs, the scoreboard clock runs with it, for the few seconds any play takes, so the true time afterwards is never later than what was shown.
    liveClock = game.state.phase !== 'conversion' && !game.overtime;
    const st = game.state;
    const warned = (st.quarter === 2 || st.quarter === RULES.quarters) && st.clock > RULES.warningSeconds ? RULES.warningSeconds : 0;
    clockFloor = liveClock ? Math.max(0, warned, st.clock - 4) : st.clock;
    mode = 'presnap';
    timer = speed === 0 ? 0 : speed === 1 ? 650 : 300;
    return;
  }
  game.tick();
  const e = game.lastEvent;
  if (e && e.type === 'penalty' && speed !== 0 && s.phase !== 'final') {
    // A flag before the snap: show the teams lined up where the ball was, and only then the flag.
    viewSim = null;
    viewReturn = null;
    lineup = scrimmageLineup(offTeam, los, true);
    const a = abs(offTeam, los, CY_YD)[0];
    marks = { los: a, toGain: marks?.toGain ?? a };
    spot = { x: a, y: CY_YD };
    setPanelWaiting('At the line');
    flagged = e;
    mode = 'flag';
    timer = speed === 1 ? 1100 : 450;
    return;
  }
  if (!e || e.type === 'kneel' || e.type === 'penalty' || e.flags.spike) return showResult(e);
  setPanelWaiting(e.type === 'punt' ? 'Punt' : e.type === 'fieldGoal' ? 'Field goal attempt' : 'Extra point');
  lineup = scrimmageLineup(offTeam, los, true);
  if (e.type === 'punt') startKick(offTeam, los - 10, Math.min(los + e.yards, 104), CY_YD, e);
  else startKick(offTeam, los - 7, 110, e.flags.good ? CY_YD : CY_YD + 13, e);
}

function startKick(team: 0 | 1, from: number, to: number, toY: number, e: PlayEvent): void {
  const [x0, y0] = abs(team, from, CY_YD);
  const [x1, y1] = abs(team, to, toY);
  // A return is run back on the field: the nearest receiver fields the kick and the coverage closes on him.
  const start = lineup.map((p) => ({ ...p }));
  const yards = (e.type === 'kickoff' || e.type === 'punt') && !e.flags.onside && !e.flags.blocked ? e.returnYards ?? 0 : 0;
  let returner = -1;
  if (yards > 0) {
    let best = Infinity;
    start.forEach((p, i) => {
      const d = Math.abs(p.x - x1) + Math.abs(p.y - y1) * 0.5;
      if (p.team !== team && d < best) { best = d; returner = i; }
    });
  }
  const run = returner >= 0 ? Math.sign(x0 - x1) * yards : 0;
  const pace = speed === 1 ? 1 : 0.4;
  // A real return follows: pair every man on the field with his place at the start of it, nearest lanes together,
  // and bring the ball down on the returner.
  let dest: ({ x: number; y: number } | null)[] | null = null;
  let landX = x1;
  let landY = y1;
  const ret = (e.type === 'kickoff' || e.type === 'punt') && speed !== 0 ? game.lastReturn : null;
  if (ret) {
    const sim = ret.make();
    const spots = sim.players.map((p) => {
      const [x, y] = abs(ret.frame, p.x / U, p.y / U);
      return { x, y, team: (p.side === 0 ? other(ret.frame) : ret.frame) as 0 | 1, idx: p.idx };
    });
    const places: ({ x: number; y: number } | null)[] = start.map(() => null);
    dest = places;
    for (const side of [0, 1] as const) {
      const men = start.map((p, i) => ({ p, i })).filter((m) => m.p.team === side).sort((a, b) => a.p.y - b.p.y);
      const want = spots.filter((sp) => sp.team === side && sp.idx !== 0).sort((a, b) => a.y - b.y);
      const carrier = spots.find((sp) => sp.team === side && sp.idx === 0);
      if (carrier) {
        // The deepest man on the receiving side fields it.
        const deep = men.reduce((best, m) => (Math.abs(m.p.x - carrier.x) < Math.abs(best.p.x - carrier.x) ? m : best), men[0]);
        places[deep.i] = carrier;
        men.splice(men.indexOf(deep), 1);
        landX = carrier.x;
        landY = carrier.y;
      }
      // Any man without a place in the return (the kicker) stays where he is.
      const spare = men.length - want.length;
      const skip = spare > 0 ? new Set(men.filter((m) => m.p.team === team).sort((a, b) => Math.abs(a.p.y - CY_YD) - Math.abs(b.p.y - CY_YD)).slice(0, spare).map((m) => m.i)) : new Set<number>();
      let k = 0;
      for (const m of men) {
        if (skip.has(m.i) || k >= want.length) continue;
        places[m.i] = want[k++];
      }
    }
  }
  kick = {
    x0, x1: landX, y0, y1: landY, t: 0, T: speed === 0 ? 0 : Math.round(1200 * pace), R: 0,
    e, start, kicking: team, returner, run, to: dest,
  };
  mode = 'kick';
  sfx.kick();
}

/** After the result of a big play has been read: the same play again, slowly. False if there is none to show. */
function startSlowReplay(): boolean {
  const due = replayDue;
  replayDue = null;
  if (!due || game.state.phase === 'final') return false;
  const r = game.replayLast();
  if (!r) return false;
  viewSim = r.sim;
  viewReturn = null;
  replayReturn = game.lastReturn;
  viewOffense = r.offense;
  viewRun = pendingEvent?.type === 'run';
  marks = due.marks;
  spot = due.spot;
  cheerTeam = null;
  official = null;
  acc = 0;
  timer = 700;
  slowReplay = true;
  $('tag').classList.remove('hidden');
  $('cutin').classList.add('hidden');
  // The result steps aside so the play can be seen; it is written under the field instead.
  $('banner').classList.add('hidden');
  setPanelWaiting(`Replay: ${pendingEvent?.text ?? ''} Tap the field to skip.`);
  mode = 'replay';
  return true;
}

function endSlowReplay(): void {
  slowReplay = false;
  viewSim = null;
  viewReturn = null;
  replayReturn = null;
  $('tag').classList.add('hidden');
  next();
}

function playOver(e: PlayEvent | null): void {
  pendingEvent = e;
  const big = !!e && (e.flags.touchdown || e.flags.blocked || e.flags.recovered || e.flags.interception || e.flags.fumbleLost || e.flags.safety || (e.type === 'twoPoint' && e.flags.good));
  // At normal speed the big scrimmage plays come back in slow motion once the result has been read.
  replayDue = big && speed === 1 && broadcastOn && !net && !turbo && !calm && (!navigator.webdriver || replaysInChecks) && (e!.type === 'run' || e!.type === 'pass') ? { marks, spot } : null;
  // Scoring plays and turnovers are always shown at normal speed: replay them if they were fast-forwarded.
  if (big && speed !== 1) {
    const r = game.replayLast();
    if (r) {
      viewSim = r.sim;
      viewReturn = null;
      replayReturn = game.lastReturn;
      viewOffense = r.offense;
      viewRun = e?.type === 'run';
      acc = 0;
      $('tag').classList.remove('hidden');
      mode = 'replay';
      return;
    }
  }
  showResult(e);
}

function situationText(): string {
  const s = game.state;
  if (s.phase === 'final') return 'Final';
  if (s.phase === 'kickoff') return `${teams[s.kicking].abbr} to kick off`;
  if (s.phase === 'conversion') return `${teams[s.possession].abbr} try after touchdown`;
  const goal = s.yardLine + s.distance >= 100;
  return `${teams[s.possession].abbr} ${ord(s.down)} & ${goal ? 'goal' : s.distance} at ${ballOn()}`;
}

function ballOn(): string {
  const s = game.state;
  if (s.yardLine === 50) return 'the 50';
  return s.yardLine < 50 ? `${teams[s.possession].abbr} ${s.yardLine}` : `${teams[other(s.possession)].abbr} ${100 - s.yardLine}`;
}

/**
 * What a play leaves on the field. On a dry night the turf scuffs along the line and where the runner went down;
 * in the rain it turns to mud and puddles; in snow the cover is trampled off. Worked out from the play alone, so
 * a rejoined or reloaded game shows the same field.
 */
let wornTo = -1;
function wearFrom(e: PlayEvent): void {
  if ((e.type !== 'run' && e.type !== 'pass') || e.seq <= wornTo) return;
  wornTo = e.seq;
  const w = game.setup.weather;
  const kind = w === 'rain' ? 'mud' : 'scuff';
  // A cheap, steady scatter from the play's own number.
  const r = (k: number): number => (((e.seq * 2654435761 + k * 40503) >>> 0) % 1000) / 1000;
  const [lx] = abs(e.offense, e.yardLine, CY_YD);
  const lateral = CY_YD + (r(1) - 0.5) * 14;
  const marks = w === 'rain' ? 3 : w === 'snow' ? 4 : 2;
  for (let i = 0; i < marks; i++) scene.addWear(lx + (r(10 + i) - 0.5) * 1.6, lateral + (i - (marks - 1) / 2) * 2.4 + (r(20 + i) - 0.5), kind, e.seq + i);
  if (!e.flags.incomplete) {
    const [ex] = abs(e.offense, Math.max(1, Math.min(99, e.yardLine + e.yards)), CY_YD);
    scene.addWear(ex, lateral + (r(2) - 0.5) * 20, kind, e.seq + 7);
  }
  if (w === 'rain' && e.seq % 5 === 0) scene.addWear(lx + (r(3) - 0.5) * 12, CY_YD + (r(4) - 0.5) * 34, 'puddle', e.seq);
}

/** Lays the field for this game's weather and marks it with every play already run. */
function startTurf(): void {
  const w = game.setup.weather;
  scene.resetTurf(w === 'snow' ? 'snow' : 'grass');
  wornTo = -1;
  for (const e of game.events) wearFrom(e);
}

/** Sets up the stands and the band for a new game. Team 0 is at home. */
function startAtmosphere(): void {
  startTurf();
  const lg = net?.view.league;
  occasion = dynastyGame ? occasionFor(dynastyGame.week, dynastyGame.home) : lg ? occasionFor(lg.week, lg.home) : null;
  let h = 0;
  for (const ch of `${teams[0].id}:${teams[0].name}`) h = (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0;
  fightTune = fightSong(h);
  snapCount = 0;
  chantUntil = 0;
  firstDowns = 0;
}

function crowdInput(): CrowdInput {
  const s = game.state;
  return { possession: s.phase === 'kickoff' ? other(s.kicking) : s.possession, down: s.phase === 'scrimmage' ? s.down : 1, yardLine: s.phase === 'scrimmage' ? s.yardLine : 50, quarter: s.quarter, homeLead: s.score[0] - s.score[1], occasion };
}
const quiet = (): boolean => speed === 0 || turbo;

/** Before each snap: sometimes the stands start a chant. */
function atmosphereBeforeSnap(): void {
  scene.showBand(false);
  const s = game.state;
  if (s.phase === 'final') return;
  if (quiet() || s.phase !== 'scrimmage') return;
  const chant = chantFor(crowdInput(), snapCount++);
  const now = performance.now();
  if (chant && now >= chantUntil) {
    crowd[chant]();
    chantUntil = now + 9000;
  }
}

/** Floats a small emoji up from a spot on the field view. `x` and `y` are fractions of the view. */
function emote(face: string, x: number, y: number, delay = 0, top = 0.2): void {
  window.setTimeout(() => {
    const el = document.createElement('span');
    el.className = 'emote';
    el.textContent = face;
    el.setAttribute('aria-hidden', 'true');
    el.style.left = `${Math.round(Math.max(0.05, Math.min(0.95, x)) * 100)}%`;
    el.style.top = `${Math.round(Math.max(top, Math.min(0.94, y)) * 100)}%`;
    $('stage').appendChild(el);
    window.setTimeout(() => el.remove(), 1600);
  }, delay);
}
/** Where each team's bench reads on screen: home on the left, visitors on the right. */
const benchAt = (team: 0 | 1): [number, number] => [team === 0 ? 0.24 : 0.76, 0.9];

/**
 * Feelings. Now and then a player or a bench shows how the last play felt: joy at a touchdown, despair at a
 * turnover, a flexed arm after a sack. Chosen from the play's own number, so it is not on every snap.
 */
function feelings(e: PlayEvent): void {
  const f = e.flags;
  const at = scene.carrierAt();
  const sometimes = (n: number): boolean => e.seq % n === 0;
  const off = e.offense;
  const def = other(off);
  const pick = (faces: string[]): string => faces[e.seq % faces.length];
  if (f.touchdown || f.defensiveTouchdown) {
    const scorer = f.defensiveTouchdown ? def : off;
    emote(pick(['🎉', '🙌', '🔥']), at.x, at.y - 0.08);
    emote(pick(['🙌', '🥳', '💪']), ...benchAt(scorer), 250);
    emote(pick(['😞', '😩', '🤦']), ...benchAt(other(scorer)), 400);
  } else if (f.interception || f.fumbleLost) {
    emote(pick(['😱', '😬']), at.x, at.y - 0.08);
    emote(pick(['😤', '💪', '🙌']), ...benchAt(def), 250);
    emote(pick(['🤦', '😖']), ...benchAt(off), 400);
  } else if (f.sack) {
    emote('💪', at.x, at.y - 0.08);
    if (sometimes(2)) emote('😖', ...benchAt(off), 300);
  } else if (e.type === 'penalty') {
    if (sometimes(2)) emote('🤦', ...benchAt(f.foul === 'offside' || f.foul === 'interference' ? def : off));
  } else if (e.type === 'fieldGoal' || e.type === 'pat') {
    if (!f.good) emote(pick(['😬', '😩']), ...benchAt(off));
    else if (sometimes(2)) emote('👍', ...benchAt(off));
  } else if (f.turnoverOnDowns) {
    emote('🧱', at.x, at.y - 0.08);
    emote('😤', ...benchAt(def), 250);
  } else if ((e.type === 'run' || e.type === 'pass') && e.yards >= 15) {
    emote(pick(['🔥', '💨', '😎']), at.x, at.y - 0.08);
    if (sometimes(2)) emote('😮', ...benchAt(def), 300);
  } else if ((e.type === 'run' || e.type === 'pass') && e.yards <= -3 && sometimes(2)) {
    emote('😵', at.x, at.y - 0.08);
  } else if (f.incomplete && e.down >= 3 && sometimes(2)) {
    emote('😮‍💨', ...benchAt(def));
  }
  crowdFeels(e);
}

/** A yellow penalty flag, drawn here: a square of cloth with a weighted knot at one corner. */
const FLAG_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 14" shape-rendering="crispEdges"><path d="M2 3h11v1h2v2h1v4h-2v2h-3v1H5v-1H3v-2H2V8H1V5h1z" fill="#f5c400"/><path d="M4 4h7v1H4zM3 6h5v1H3z" fill="#ffe66a"/><path d="M10 9h4v1h-4zM6 11h5v1H6zM13 6h2v3h-2z" fill="#c89600"/><path d="M0 1h3v3H0z" fill="#8a6a00"/></svg>`;
/**
 * A flag on the play: one big flag is thrown across the screen from the far corner and two small ones follow it.
 * Where they land comes from the play's own number, so it is the same on both coaches' screens.
 */
function flagDrop(e: PlayEvent): void {
  if (calm) return;
  const stage = $('stage');
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const fromLeft = e.seq % 2 === 0;
  // One flag, big enough to read from the top row.
  const el = document.createElement('div');
  el.className = 'flagdrop';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = FLAG_SVG;
  const size = 0.13;
  const land = 0.3 + ((e.seq * 17) % 30) / 100;
  el.style.setProperty('--fw', `${Math.round(w * size)}px`);
  el.style.setProperty('--x0', `${Math.round(fromLeft ? -w * 0.14 : w * 1.02)}px`);
  el.style.setProperty('--x1', `${Math.round(w * (fromLeft ? land : 1 - land - size))}px`);
  el.style.setProperty('--y1', `${Math.round(h * (0.4 + ((e.seq * 7) % 16) / 100))}px`);
  el.style.setProperty('--ft', '1.5s');
  stage.appendChild(el);
  window.setTimeout(() => el.remove(), 2400);
}

const CROWD_UP = ['🎉', '🙌', '👏', '📣', '🥳', '😆'];
const CROWD_DOWN = ['😩', '😱', '🤦', '😬', '😤'];
/**
 * The stands are the home crowd. A handful of faces pop up out of the seats after the plays that matter: happy when
 * the play helped the home team, unhappy when it hurt. Where and which come from the play's own number.
 */
function crowdFeels(e: PlayEvent): void {
  if (calm) return;
  const f = e.flags;
  const def = other(e.offense);
  let helped: 0 | 1 | null = null;
  let n = 0;
  if (f.touchdown || f.defensiveTouchdown) [helped, n] = [f.defensiveTouchdown ? def : e.offense, 6];
  else if (f.interception || f.fumbleLost || f.safety) [helped, n] = [def, 4];
  else if (f.blocked) [helped, n] = [def, 4];
  else if (e.type === 'fieldGoal') [helped, n] = [f.good ? e.offense : def, 3];
  else if (e.type === 'pat') [helped, n] = [f.good ? e.offense : def, f.good ? 1 : 2];
  else if (f.turnoverOnDowns) [helped, n] = [def, 3];
  else if (f.sack) [helped, n] = [def, 2];
  else if ((e.type === 'run' || e.type === 'pass') && e.yards >= 15) [helped, n] = [e.offense, e.yards >= 30 ? 4 : 2];
  else if (f.firstDown && e.down >= 3) [helped, n] = [e.offense, 1];
  else if (f.incomplete && e.down >= 3 && e.seq % 2 === 0) [helped, n] = [def, 1];
  if (helped === null) return;
  const faces = helped === 0 ? CROWD_UP : CROWD_DOWN;
  for (let i = 0; i < n; i++) {
    const x = (5 + ((e.seq * 37 + i * 53) % 90)) / 100;
    const y = (3 + ((e.seq * 13 + i * 29) % 10)) / 100;
    emote(faces[(e.seq + i * 7) % faces.length], x, y, 150 + i * 130, 0.02);
  }
}

/** After each play: the band answers a home score or first down, and the PA calls the big moments. */
function atmosphereAfterPlay(e: PlayEvent | null, half: boolean): void {
  if (quiet()) return;
  const s = game.state;
  const later = (ms: number, f: () => void): void => { window.setTimeout(() => { if (!quiet() && mode !== 'menu') f(); }, ms); };
  if (e) {
    const f = e.flags;
    const scorer = f.defensiveTouchdown ? other(e.offense) : e.offense;
    if (f.touchdown || f.defensiveTouchdown) {
      if (scorer === 0) later(500, () => band.play(fightTune, FIGHT_SONG_BEAT));
    } else if ((e.type === 'fieldGoal' || e.type === 'pat' || e.type === 'twoPoint') && f.good && e.offense === 0) band.stab(fightTune);
    else if (f.firstDown && e.offense === 0 && e.type !== 'penalty') {
      if (firstDowns++ % 2 === 0) band.stab(fightTune);
    }
    paAfterPlay(e);
  }
  if (s.phase === 'final') {
    if (s.score[0] > s.score[1]) later(700, () => band.play(fightTune, FIGHT_SONG_BEAT, 2));
    const title = occasion === 'championship';
    const line = s.score[0] === s.score[1] ? 'final_tie' : s.score[0] > s.score[1] ? (title ? 'final_title_home' : 'final_home_win') : title ? 'final_title_visitors' : 'final_visitors_win';
    const plain = s.score[0] === s.score[1] ? 'final_tie' : s.score[0] > s.score[1] ? 'final_home_win' : 'final_visitors_win';
    // How it ended matters more than that it ended: overtime, a comeback, the rivalry trophy, a shutout.
    const homeWon = s.score[0] > s.score[1];
    const decided = s.score[0] !== s.score[1];
    const special = title || !decided ? null : s.quarter > 4 ? (homeWon ? 'final_ot_home' : 'final_ot_visitors') : homeWon && paWorstDeficit >= 14 ? 'comeback_home' : null;
    const say = special && hasRecording(special) ? special : hasRecording(line) ? line : plain;
    later(1500, () => {
      call(say, `Final score: ${teams[0].name} ${s.score[0]}, ${teams[1].name} ${s.score[1]}. Drive home safely.`);
      if (dynastyGame?.rivalry && decided) follow(homeWon ? 'rival_win' : 'rival_loss');
      else if (homeWon && s.score[1] === 0) follow('shutout_home');
      sayScore();
      // The sign-off, and the last word is hers.
      const bye = dynastyGame && hasRecording('dy_good_night') && Math.random() < 0.6 ? 'dy_good_night' : hasRecording('drive_safe') ? 'drive_safe' : '';
      if (bye) sequence([bye]);
      if (bye !== 'dy_good_night') sequence(['rach_close']);
    });
  } else if (half) {
    later(900, () => band.play(fightTune, FIGHT_SONG_BEAT, 2));
    later(300, () => {
      call('halftime', `At the half: ${teams[0].name} ${s.score[0]}, ${teams[1].name} ${s.score[1]}.`);
      follow(s.score[0] > s.score[1] ? 'half_lead_home' : s.score[0] < s.score[1] ? 'half_lead_visitors' : 'half_tied');
      sayScore();
      sequence(['rach_half']);
    });
  } else if (!e || s.quarter !== paQuarter) {
    // The other breaks: the end of the first and third quarters, and the start of overtime.
    if (s.quarter === 2 && paQuarter === 1) later(300, () => { call('end_q1', '', false); if (!sayScore()) follow('start_q2'); });
    else if (s.quarter === 4 && paQuarter === 3) later(300, () => { call('end_q3', '', false); follow('start_q4'); if (s.score[0] !== s.score[1] && Math.abs(s.score[0] - s.score[1]) <= 8) follow('one_score'); });
    else if (s.quarter === 5 && paQuarter === 4) later(300, () => call('overtime'));
  }
  // Two minutes to go in a half, said once as the clock passes it.
  if (s.phase !== 'final' && (s.quarter === 2 || s.quarter === 4) && s.quarter === paQuarter && s.clock <= 120 && paClock > 120) later(1800, () => call(game.warning && hasRecording('warning') ? 'warning' : s.quarter === 2 ? 'two_minutes_half' : 'two_minutes_game', '', false));
  paQuarter = s.quarter;
  paClock = s.clock;
}

/** The quarter and clock when the announcer last looked, to notice a quarter ending and the two-minute mark. */
let paQuarter = 1;
let paClock = 9999;
/** Whether the home team's drive has already been called inside the twenty. */
let paRedZone = false;
let paRedZoneAway = false;
/** The most the home team has trailed by tonight, for the comeback call. */
let paWorstDeficit = 0;

/**
 * The public address call for a play. The announcer is the home team's (team 0): loud for it, polite about the
 * visitors. Each line is a recording when there is one; the few written here with words fall back to the device's voice.
 */

/** Rachel, the other voice in the booth. She says little, and only after he has finished. */
let rachelSaid = 0;
let banterThisGame = 0;
let playsSinceBanter = 3;
let scoreRead = '';
/** A number from 0 to 99, as the clip of him saying it. */
const numTake = (n: number): [string, string] => ['num', `num_${n}`];
/** "The score: home team, twenty one. Visitors, fourteen." */
function sayScore(): boolean {
  const [h, v] = game.state.score;
  if (h > 99 || v > 99 || (h === 0 && v === 0)) return false;
  scoreRead = `${h}-${v}`;
  return sequence(['score_is', 'home_team', numTake(h), 'visitors', numTake(v)]);
}
/** A dry word from Rachel about where things stand: the margin, a streak, or the occasion. Not every time. */
function rachelSeason(): string | null {
  const [h, v] = game.state.score;
  const margin = Math.abs(h - v);
  const d = dynasty.active;
  const g = dynastyGame;
  const mine = g?.home;
  let line: string | null = null;
  if (occasion === 'championship' || g?.extra === 'national') line = 'rach_season_title';
  else if (margin >= 21) line = 'rach_season_blowout';
  else if (margin <= 3 && game.state.quarter >= 4) line = 'rach_season_close';
  else if (d && g && mine !== undefined) {
    const prior = d.results.filter((r) => r.week < REGULAR_WEEKS && (r.home === mine || r.away === mine)).sort((a, b) => a.week - b.week);
    const outcome = prior.map((r) => Math.sign((r.home === mine ? 1 : -1) * (r.score[0] - r.score[1])));
    const last = outcome[outcome.length - 1];
    let streak = 0;
    for (let i = outcome.length - 1; i >= 0 && outcome[i] === last; i--) streak++;
    if (streak >= 3) line = last! > 0 ? 'rach_season_streak_win' : 'rach_season_streak_lose';
    else if (margin > 0 && (h < v) !== (mine === 0) && Math.abs(h - v) <= 10) line = 'rach_season_comeback';
  }
  return line && hasRecording(line) ? line : null;
}
const POS_WORD: Record<string, string> = { QB: 'qb', RB: 'rb', WR: 'wr', TE: 'te', OL: 'ol', DL: 'dl', LB: 'lb', CB: 'db', S: 'db', K: 'k', P: 'k' };
/** "That is number twelve, the quarterback." Every player in every school has a number and a position, so this works for all of them. */
function sayJersey(n: number, pos: string): boolean {
  const word = POS_WORD[pos];
  return n >= 0 && n <= 99 && !!word && sequence(['number', numTake(n), `pos_${word}`]);
}
/** Something about where the season stands, for a dynasty game: one line, the most telling one. */
function dynastyLine(): string | null {
  const d = dynasty.active;
  const g = dynastyGame;
  if (!d || !g) return null;
  if (g.extra === 'national') return 'dy_national';
  if (g.extra === 'showcase') return 'dy_showcase';
  if (g.week >= REGULAR_WEEKS) return 'dy_playoffs';
  const me = g.home;
  const mine = d.results.filter((r) => r.week < REGULAR_WEEKS && (r.home === me || r.away === me)).sort((a, b) => a.week - b.week);
  const outcome = mine.map((r) => Math.sign((r.home === me ? 1 : -1) * (r.score[0] - r.score[1])));
  let streak = 0;
  for (let i = outcome.length - 1; i >= 0 && outcome[i] === outcome[outcome.length - 1]; i--) streak++;
  const last = outcome[outcome.length - 1] ?? 0;
  const pick: string[] = [];
  if (!mine.length) pick.push('dy_opener');
  if (mine.length >= 3 && outcome.every((o) => o > 0)) pick.push('dy_unbeaten');
  else if (last > 0 && streak >= 3) pick.push('dy_win_streak');
  if (last < 0 && streak >= 3) pick.push('dy_lose_streak');
  if (me === d.user && !d.shared && d.office && d.office.support <= 25) pick.push('dy_hot_seat');
  if (g.week === REGULAR_WEEKS - 1) pick.push('dy_last_week');
  if (d.history.length && d.history[d.history.length - 1]!.champion === me && mine.length <= 1) pick.push('dy_defending');
  if (!pick.length) {
    // An ordinary week: sometimes the boosters, the record book or a young starter.
    const young = g.teams[0].roster.some((x) => x.year === 1 && overall(x) >= 60);
    const r = Math.random();
    if (me === d.user && !d.shared && d.office && r < 0.2) pick.push('dy_boosters');
    else if (young && r < 0.45) pick.push('dy_freshman');
    else if (d.stats && mine.length >= 3 && r < 0.6) pick.push('dy_record');
  }
  return pick.find((l) => hasRecording(l)) ?? null;
}
/** What she makes of a play. Rarely: she is not paid by the word. */
function rachelAfter(e: PlayEvent): void {
  const f = e.flags;
  const mine = e.offense === 0;
  rachelSaid++;
  if (rachelSaid < 2 || Math.random() > [0.3, 0.45, 0.6][talk]!) return;
  const line = f.touchdown && mine ? 'rach_td'
    : mine && (f.interception || f.fumbleLost || f.sack || (e.type === 'penalty')) ? 'rach_bad'
    : !mine && (f.interception || f.fumbleLost || f.sack || f.turnoverOnDowns || ((e.type === 'run' || e.type === 'pass') && e.down >= 3 && !f.firstDown && !f.touchdown)) ? 'rach_stop'
    : mine && e.type === 'run' && e.yards >= 8 ? 'rach_run'
    : mine && e.type === 'pass' && !f.incomplete && e.yards >= 12 ? 'rach_pass'
    : !mine && (e.type === 'run' || e.type === 'pass') && e.yards >= 20 ? 'rach_bad' : '';
  if (!line || !hasRecording(line)) return;
  rachelSaid = 0;
  follow(line);
}
/** He has finished a story, a joke or an advertisement. She answers that very one if she has an answer, or sighs. */
onPaEnd((line, take) => {
  if (!game || mode === 'menu' || quiet() || line.startsWith('rach_') || line.startsWith('re_') || line.startsWith('bant')) return;
  if (!['tale', 'story', 'joke', 'ad', 'raquel', 'feud', 'bet'].includes(line)) return;
  // Her own answer to that story, when it has been recorded.
  if (hasTake(`re_${line}`, `re_${take}`)) { callTake(`re_${line}`, `re_${take}`); return; }
  const p = line === 'raquel' ? 0.9 : line === 'ad' ? 0.6 : 0.65;
  if (Math.random() < p) callFresh(line === 'raquel' ? 'rach_raquel' : line === 'ad' ? 'rach_ad' : 'rach_story');
});
function paAfterPlay(e: PlayEvent): void {
  playsSinceBanter++;
  paCalls(e);
  rachelAfter(e);
}
function paCalls(e: PlayEvent): void {
  const f = e.flags;
  const home = (t: 0 | 1): boolean => t === 0;
  const side = (t: 0 | 1): string => (home(t) ? 'home' : 'visitors');
  const def = other(e.offense);
  // How often he speaks follows the coach's setting.
  const chance = (p: number): boolean => Math.random() < p * TALK[talk]!;
  // The score before and after, as the home crowd sees it.
  const after = e.scoreAfter[0] - e.scoreAfter[1];
  const before = after - (e.points[0] - e.points[1]);
  paWorstDeficit = Math.max(paWorstDeficit, -after);
  if (e.points[1] > 0 || (home(e.offense) && (f.interception || f.fumbleLost || f.turnoverOnDowns))) sorePlays = 0;
  /** What a score did to the game: the first points of the night, a lead taken, or a tie. */
  const swing = (): void => {
    if (e.points[0] + e.points[1] === 0) return;
    const first = e.scoreAfter[0] + e.scoreAfter[1] === e.points[0] + e.points[1];
    if (after === 0) follow('tied');
    else if (Math.sign(after) !== Math.sign(before) || before === 0) follow(first ? (after > 0 ? 'first_points_home' : 'first_points_visitors') : after > 0 ? 'lead_home' : 'lead_visitors');
  };
  if (e.injured) return call('injury', '', false);
  if (f.touchdown || f.defensiveTouchdown) {
    const scorer = f.defensiveTouchdown ? def : e.offense;
    // How loud he gets follows the moment: one more on the pile, a long one, the lead late, the title.
    const late = game.state.quarter >= 4 && before <= 0 && after >= -2;
    const big = occasion === 'championship' || dynastyGame?.extra === 'national';
    const sized = !home(scorer) || f.defensiveTouchdown ? '' : late && big ? 'td_epic' : late ? 'td_unreal' : e.yards >= 35 ? (Math.random() < 0.5 ? 'td_wow' : 'td_home_big') : before >= 21 ? 'td_routine' : Math.random() < 0.2 ? 'td_strong' : '';
    const line = f.defensiveTouchdown ? `td_defense_${side(scorer)}` : sized && hasRecording(sized) ? sized : home(scorer) && e.yards >= 35 ? 'td_home_big' : `td_${side(scorer)}`;
    call(line, home(scorer) ? `Touchdown, ${teams[0].mascot}!` : `Touchdown, ${teams[1].name}.`);
    const who = e.type === 'pass' ? e.receiver : e.rusher;
    const p = who && !f.defensiveTouchdown ? teams[scorer].roster.find((x) => x.id === who) : undefined;
    swing();
    if (home(scorer) && p && isStar(p) && chance(0.6)) follow('star');
    else if (home(scorer) && p && chance(0.55)) sayJersey(p.number, p.pos);
    // And the stands spell it out.
    if (home(scorer) && Math.random() < 0.6) window.setTimeout(() => { if (!quiet() && mode !== 'menu') lettersChant(teams[0].abbr); }, 2600);
    return;
  }
  if (f.safety) { call('safety'); return swing(); }
  if (e.type === 'pat') { call(f.good ? 'pat_good' : 'pat_no_good', '', false); swing(); if (chance(0.6)) sayScore(); return; }
  if (e.type === 'twoPoint') { call(f.good ? 'two_good' : 'two_no_good'); swing(); if (chance(0.6)) sayScore(); return; }
  if (e.type === 'fieldGoal') { call(f.blocked ? 'fg_blocked' : f.good ? `fg_good_${side(e.offense)}` : 'fg_no_good', f.blocked && !home(e.offense) ? `${teams[0].mascot} ball!` : ''); swing(); if (f.good && chance(0.5)) sayScore(); return; }
  if (e.type === 'kneel') { if (chance(0.7)) call(game.state.quarter >= 4 && (home(e.offense) ? after > 0 : after < 0) && hasRecording('kneel_win') ? 'kneel_win' : 'kneel', '', false); return; }
  if (f.spike) return call('spike', '', false);
  if (f.interception) return call(`int_${side(def)}`, home(def) ? `${teams[0].mascot} ball!` : '');
  if (f.fumbleLost) return call(`fumble_${side(def)}`, home(def) ? `${teams[0].mascot} ball!` : '');
  // A long run back is its own call, whoever kicked.
  const ret = (e.type === 'punt' || e.type === 'kickoff') && !f.blocked && !f.onside ? e.returnYards ?? 0 : 0;
  if (e.type === 'punt') {
    // Three plays and a punt: the drive never got a first down.
    const ev = game.events;
    const i = ev.lastIndexOf(e);
    const drive: PlayEvent[] = [];
    for (let k = i - 1; k >= 0 && ev[k]!.offense === e.offense && (ev[k]!.type === 'run' || ev[k]!.type === 'pass'); k--) drive.push(ev[k]!);
    const threeOut = !f.blocked && drive.length === 3 && !drive.some((p) => p.flags.firstDown);
    call(f.blocked ? 'punt_blocked' : threeOut && hasRecording(`three_out_${side(def)}`) && chance(0.8) ? `three_out_${side(def)}` : f.touchback ? 'touchback' : 'punt', f.blocked && home(def) ? `${teams[0].mascot} ball!` : '', !!f.blocked);
    if (ret >= 25) follow(`return_big_${side(def)}`);
    return;
  }
  if (e.type === 'kickoff') {
    if (f.onside) { call('onside'); follow(f.recovered ? 'onside_got' : 'onside_lost'); }
    else if (ret >= 35) call(`return_big_${side(def)}`, '', false);
    else if (f.touchback) call('touchback', '', false);
    else if (f.squib && hasRecording('squib')) call('squib', '', false);
    else if (ret > 0 && chance(0.5)) call('return', '', false);
    return;
  }
  if (e.type === 'penalty') return call(f.foul === 'falseStart' ? 'false_start' : f.foul === 'offside' ? 'offside' : f.foul === 'holding' ? 'holding' : f.foul === 'interference' ? 'interference' : 'flag', '', false);
  // Stopped on fourth down inside the five with the home defense on the field: a goal line stand.
  if (f.turnoverOnDowns) return call(home(def) && e.yardLine >= 95 && hasRecording('stand_home') ? 'stand_home' : `downs_${side(def)}`, home(def) ? `${teams[0].mascot} ball!` : '');
  if (f.sack) return call(`sack_${side(def)}`, '', false);
  if (e.type !== 'run' && e.type !== 'pass') return;
  // They rushed the snap rather than taking their time. Said before the down and distance, not over it.
  if (f.hurry && hasRecording('hurry') && chance(0.4)) call('hurry', '', false);
  const s = game.state;
  const goal = s.phase === 'scrimmage' && s.yardLine + s.distance >= 100;
  if (e.yards >= 20) {
    call(`big_${side(e.offense)}`, '', false);
    const who = e.type === 'pass' ? e.receiver : e.rusher;
    const p = who ? teams[e.offense].roster.find((x) => x.id === who) : undefined;
    if (home(e.offense) && p && isStar(p) && chance(0.5)) follow('star');
    else if (goal && home(e.offense)) follow('first_goal');
    return;
  }
  if (f.firstDown) {
    // Made on fourth down: the drive was a play from over.
    if (e.down === 4 && hasRecording(`fourth_got_${side(e.offense)}`)) return call(`fourth_got_${side(e.offense)}`, '', false);
    // Every home first down would wear thin: about one in three, and fewer for the visitors.
    if (home(e.offense) ? firstDowns % 3 === 1 : chance(0.25)) {
      call(`first_${side(e.offense)}`, home(e.offense) ? `First down, ${teams[0].mascot}.` : '', false);
      if (goal && home(e.offense)) follow('first_goal');
    } else if (goal && home(e.offense)) call('first_goal', '', false);
    else if (chance(0.35)) call('first_ten', '', false);
    return;
  }
  if (s.phase !== 'scrimmage') return;
  // Inside the twenty: said once a drive, for either side.
  if (s.possession === 0 && s.yardLine >= 80 && !paRedZone) { paRedZone = true; return call('red_zone', '', false); }
  if (s.possession !== 0 || s.yardLine < 80) paRedZone = false;
  if (s.possession === 1 && s.yardLine >= 80 && !paRedZoneAway && hasRecording('red_zone_visitors')) { paRedZoneAway = true; return call('red_zone_visitors', '', false); }
  if (s.possession !== 1 || s.yardLine < 80) paRedZoneAway = false;
  // What the play was, some of the time: how far it went, a catch, a stop behind the line.
  let said = false;
  const say = (line: string): void => { if (!said && hasRecording(line)) { call(line, '', false); said = true; } };
  if (f.incomplete) { if (chance(0.5)) say('incomplete'); }
  else if (e.yards < 0) { if (chance(0.75)) say(home(def) ? 'loss_home' : 'loss_visitors'); }
  else if (e.yards === 0) { if (chance(0.7)) say('no_gain'); }
  else if (e.type === 'pass' && f.complete && chance(0.5)) { say(`complete_${side(e.offense)}`); if (e.yards <= 20 && chance(0.7)) follow(`gain_${e.yards}`); }
  else if (e.yards <= 2 && chance(0.4)) say('gain_short');
  else if (e.yards <= 20 && chance(0.6)) say(`gain_${e.yards}`);
  // A second sentence, some of the time: the block, the throw, the hit.
  const colour = e.type === 'run' ? (e.yards >= 5 ? 'color_run_good' : e.yards <= 0 ? (home(def) ? 'color_defense' : 'color_run_bad') : home(def) && e.yards <= 2 ? 'color_defense' : '')
    : f.incomplete ? 'color_pass_bad' : f.complete && e.yards >= 8 ? 'color_pass_good' : '';
  if (colour && hasRecording(colour) && chance(0.4)) { if (said) follow(colour); else call(colour, '', false); said = true; }
  // Then the down it leaves: fourth down always, third down often, second down now and then.
  const next = s.down === 4 ? (s.distance <= 2 ? 'fourth_short' : s.distance >= 8 ? 'fourth_long' : 'fourth_down')
    : s.down === 3 ? (s.distance <= 2 ? 'third_short' : s.distance >= 8 ? 'third_long' : 'third_down')
    : s.down === 2 ? (s.distance <= 3 ? 'second_short' : s.distance >= 9 ? 'second_long' : '') : '';
  const want = s.down === 4 ? 2 : s.down === 3 ? 0.8 : 0.45;
  if (next && chance(want)) {
    const line = hasRecording(next) ? next : s.down === 4 ? 'fourth_down' : s.down === 3 ? 'third_down' : '';
    if (line) { if (said) follow(line); else call(line, '', false); said = true; }
    // The visitors face a long third down in our stadium.
    if (s.down === 3 && s.possession === 1 && s.distance >= 6 && chance(0.35)) follow('get_loud');
  }
  // A quiet moment in the middle quarters: the stadium has announcements to make.
  if (!said && (s.quarter === 2 || s.quarter === 3) && chance(0.04)) call(`stands_${1 + Math.floor(Math.random() * 3)}`, '', false);
}

function showResult(e: PlayEvent | null): void {
  updateBug();
  // The team that just scored a touchdown throws its arms up.
  cheerTeam = e && (e.flags.touchdown || e.flags.defensiveTouchdown) ? (e.flags.defensiveTouchdown ? other(e.offense) : e.offense) : null;
  official = !e ? null : e.type === 'penalty' ? 'flag' : cheerTeam !== null ? 'td' : e.flags.firstDown ? 'point' : null;
  // A call sheet left up by a play that never ran (the clock ran out first) comes down.
  if ($('panel').querySelector('[data-act]')) setPanelWaiting('');
  if (!holdLine) setStaticIfIdle();
  const s = game.state;
  const banner = $('banner');
  let period = '';
  if (s.phase === 'final') period = 'End of game. ';
  else if (game.warning && s.quarter === lastQuarter) period = 'Two-minute warning: the clock is stopped. ';
  else if (s.quarter !== lastQuarter) period = lastQuarter === 2 ? 'Halftime. ' : lastQuarter === 4 ? 'End of regulation: overtime! Each team gets the ball at the ten. ' : lastQuarter > 4 ? 'Still level: another overtime. ' : `End of quarter ${lastQuarter}. `;
  const cut = showCutins && speed !== 0 ? cutinFor(e, s.phase === 'final' ? 'final' : s.quarter === lastQuarter ? null : lastQuarter === 2 ? 'half' : lastQuarter === 3 ? 'fourth' : lastQuarter >= 4 ? 'overtime' : null, s.score[0] + s.score[1] + s.quarter, { won: s.score[user] > s.score[other(user)], title: occasion === 'championship', homecoming: occasion === 'homecoming', rivalry: !!dynastyGame?.rivalry }) : null;
  const cutEl = $('cutin') as HTMLImageElement;
  cutEl.classList.toggle('hidden', !cut);
  if (cut) {
    cutEl.src = cut.url;
    cutEl.alt = cut.alt;
    // Restart the pop-in animation.
    cutEl.style.animation = 'none';
    void cutEl.offsetWidth;
    cutEl.style.animation = '';
    // The quarter and overtime banners are a flash, not a picture to hold on.
    if (cut.alt === 'Fourth quarter' || cut.alt === 'Overtime') window.setTimeout(() => { if (cutEl.alt === cut.alt) cutEl.classList.add('hidden'); }, 2000);
  }
  const lastQuarterWas = lastQuarter;
  lastQuarter = s.quarter;
  const big = !!e && (e.flags.touchdown || e.flags.blocked || e.flags.recovered || e.flags.interception || e.flags.fumbleLost || e.flags.safety || ((e.type === 'fieldGoal' || e.type === 'twoPoint') && !!e.flags.good));
  banner.className = big ? 'big' : e?.type === 'penalty' ? 'flag' : '';
  const half = s.phase !== 'final' && s.quarter !== lastQuarterWas && lastQuarterWas === 2;
  const show = half && speed !== 0 ? halftimeShow(game.seed, occasion, teams[0], teams[1]) : null;
  // The broadcast touches: the drive that ended in points, and the player the camera finds.
  const scored = !!e && ((e.flags.touchdown && !e.flags.defensiveTouchdown) || (e.type === 'fieldGoal' && !!e.flags.good));
  const drive = broadcastOn && scored && speed !== 0 ? driveOf(e!, game.events, game.setup.quarterMinutes * 60) : null;
  const third = broadcastOn && e && speed !== 0 ? lowerThird(e, game.events, teams) : null;
  banner.innerHTML = `${e ? e.text : 'Time runs out.'}<small>${period}${situationText()}${drive ? ` · ${driveText(drive)}` : ''}</small>`
    + (third ? lowerThirdHtml(third, css(teams[third.team].colors.jersey)) : '')
    + (show ? `<div class="show"><b>${show.title}</b>${show.lines.map((l) => `<span>${l}</span>`).join('')}</div>` : '');
  $('lastPlay').textContent = e ? `Last play: ${e.text}` : '';
  $('lastPlay').classList.toggle('hidden', !e);
  atmosphereAfterPlay(e, half);
  if (e && !quiet()) feelings(e);
  if (e && e.type === 'penalty' && speed !== 0) flagDrop(e);
  // At half time the home band takes the field.
  if (show) {
    scene.showBand(true, occasion === 'homecoming');
    // The panel gives way after a moment so the band can be seen.
    window.setTimeout(() => { if (mode === 'post') $('cutin').classList.add('hidden'); }, 2200);
  }
  if (e) wearFrom(e);
  // In a dynasty the record book is open on the bench: say so the moment a school record falls or comes within reach.
  let recordCalls = 0;
  if (dynastyGame && !turbo && e) {
    const calls = dynasty.watch(dynastyGame, boxScore(game.events));
    recordCalls = calls.length;
    if (calls.length) {
      banner.innerHTML += calls.map((c) => `<div class="rec">${c}</div>`).join('');
      if (calls[0].startsWith('School record') && !quiet()) call('record', calls[0]);
    }
  }
  if (e) {
    // A phone that can buzz does: long for a touchdown, a double knock for a turnover, a tap for a sack.
    if (e.flags.touchdown || e.flags.defensiveTouchdown) buzz([120, 60, 220]);
    else if (e.flags.interception || e.flags.fumbleLost || e.flags.safety) buzz([70, 50, 70]);
    else if (e.flags.sack) buzz(45);
    if (e.flags.touchdown || e.flags.defensiveTouchdown || ((e.type === 'fieldGoal' || e.type === 'pat' || e.type === 'twoPoint') && e.flags.good)) sfx.score();
    else if (e.flags.interception || e.flags.fumbleLost || e.flags.safety || e.flags.turnoverOnDowns) sfx.bad();
    else if (e.flags.firstDown) sfx.first();
    else if (e.flags.incomplete || e.type === 'punt' || e.type === 'kickoff' || e.type === 'kneel' || e.type === 'penalty') sfx.whistle();
    else sfx.tackle();
  }
  // A routine play does not hold the screen for long: the next call is what the coach is waiting for.
  const base = show ? 7000 : recordCalls ? 4500 : cut ? 3000 : big || period ? 2600 : e?.type === 'kneel' ? 900 : 1300;
  timer = turbo ? 40 : speed === 0 ? Math.min(base, 900) : speed === 1 ? base : Math.round(base * 0.5);
  mode = 'post';
}

/** Buzzes the phone, where the browser can (Android; not iPhones). Skipped when plays are being run through. */
function buzz(pattern: number | number[]): void {
  if (turbo || speed === 0 || !buzzOn) return;
  try { navigator.vibrate?.(pattern); } catch { /* not allowed here */ }
}

/** After a play with no field animation (a kneel-down), show the new spot straight away. */
function setStaticIfIdle(): void {
  if (!viewSim && !kick && !viewReturn) setStatic();
}

// ----------------------------------------------------------------- score bug

/**
 * The running clock on the scoreboard. The game only moves its clock when a play starts and when it ends; in between,
 * the scoreboard counts down a second at a time so it looks like a clock. It never runs past what the game will take
 * off, and the next true time from the game replaces it.
 */
let shownClock = 0;
let clockFloor = 0;
let clockPainted = -1;
function tickClock(dt: number): void {
  if (!game || net || game.overtime || mode === 'menu' || mode === 'final') return;
  const s = game.state;
  if (s.phase === 'final') return;
  const live = mode === 'live' && liveClock;
  const waiting = (mode === 'choose' || mode === 'presnap') && s.phase === 'scrimmage' && s.clockRunning;
  if (!live && !waiting) return;
  shownClock = Math.max(clockFloor, shownClock - (dt / 1000) * (live && speed > 1 ? speed : 1));
  const whole = Math.ceil(shownClock);
  if (whole === clockPainted) return;
  clockPainted = whole;
  $('mid').querySelector('.clk')!.textContent = `Q${s.quarter}  ${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}
/** Whether the clock runs during the play being shown: not on a try after a touchdown. */
let liveClock = false;

function updateBug(): void {
  const s = game.state;
  ([0, 1] as const).forEach((t) => {
    const el = $(`s${t}`);
    (el.querySelector('.chip') as HTMLElement).style.background = css(teams[t].colors.jersey);
    el.querySelector('.ab')!.textContent = teams[t].abbr + (t === user ? ' (you)' : net?.view.away[t] ? ' (AI)' : '');
    (el as HTMLElement).title = net ? `${net.view.coaches[t] ?? ''}` : '';
    el.querySelector('.sc')!.textContent = String(s.score[t]);
    el.querySelector('.to')!.textContent = '■'.repeat(s.timeouts[t]) + '□'.repeat(RULES.timeoutsPerHalf - s.timeouts[t]);
    el.classList.toggle('poss', s.phase !== 'final' && (s.phase === 'kickoff' ? other(s.kicking) : s.possession) === t);
  });
  // The clock on the scoreboard starts from the true time and is then ticked down by `tickClock` until the game says otherwise.
  shownClock = s.clock;
  const late = (s.quarter === 2 || s.quarter >= 4) && s.clock <= 180;
  const warn = (s.quarter === 2 || s.quarter === RULES.quarters) && s.clock > RULES.warningSeconds ? RULES.warningSeconds : 0;
  // Between plays it runs for as long as the least the next snap can take off: a spike late in a half, a full run-off otherwise.
  clockFloor = s.clockRunning && s.phase === 'scrimmage' ? Math.max(0, warn, s.clock - (late ? RULES.spikeSeconds : RULES.runoffSeconds)) : s.clock;
  const m = Math.floor(s.clock / 60);
  const sec = String(s.clock % 60).padStart(2, '0');
  const otName = game.overtime > 1 ? `${game.overtime}OT` : 'OT';
  $('mid').querySelector('.clk')!.textContent = s.phase === 'final' ? (game.overtime ? `FINAL ${otName}` : 'FINAL') : game.overtime ? `OVERTIME${game.overtime > 1 ? ` ${game.overtime}` : ''}` : `Q${s.quarter}  ${m}:${sec}`;
  let dd = '';
  if (s.phase === 'scrimmage') dd = `${ord(s.down)} & ${s.yardLine + s.distance >= 100 ? 'GOAL' : s.distance} · ${ballOn().replace('the ', '')}`;
  else if (s.phase === 'conversion') dd = 'TRY';
  else if (s.phase === 'kickoff') dd = 'KICKOFF';
  $('mid').querySelector('.dd')!.textContent = dd;
}

// ------------------------------------------------------------------ diagrams

const SX = (lateral: number): number => 50 + lateral * 2.05;

function offenseDiagram(p: OffPlay): string {
  const Y = (d: number): number => 35 - Math.max(-7.5, Math.min(d, 20)) * 1.55;
  const formation = formationOf(p);
  let dots = '';
  let paths = '';
  for (const slot of formation.slots) {
    const [d0, l0] = slot.at;
    const a: OffAssign = p.assign[slot.id] ?? { t: 'block' };
    const x = SX(l0);
    const y = Y(d0);
    if (slot.group === 'OL') dots += `<rect x="${x - 1.8}" y="${y - 1.8}" width="3.6" height="3.6" fill="#f3f1e7"/>`;
    else dots += `<circle cx="${x}" cy="${y}" r="2" fill="${a.t === 'carry' ? '#f2c14e' : a.t === 'qb' ? '#1c6b2c' : '#f3f1e7'}" stroke="#f3f1e7" stroke-width="0.8"/>`;
    if (a.t === 'route' || a.t === 'carry' || a.t === 'lead') {
      const pts: [number, number][] = [[d0, l0]];
      for (const [dx, dy] of a.pts) pts.push(a.t === 'route' ? [d0 + dx, l0 + dy] : [dx, dy]);
      const n = pts.length;
      if (a.t === 'carry') pts.push([pts[n - 1][0] + 5, pts[n - 1][1]]);
      else if (a.t === 'route' && a.go && n > 1) pts.push([pts[n - 1][0] + (pts[n - 1][0] - pts[n - 2][0]) * 0.8, pts[n - 1][1] + (pts[n - 1][1] - pts[n - 2][1]) * 0.8]);
      const colour = a.t === 'carry' ? '#f2c14e' : '#ffffff';
      const style = a.t === 'lead' ? 'stroke-dasharray="2 1.5"' : `marker-end="url(#ar${a.t === 'carry' ? 'c' : 'r'})"`;
      paths += `<polyline points="${pts.map(([d, l]) => `${SX(l).toFixed(1)},${Y(d).toFixed(1)}`).join(' ')}" fill="none" stroke="${colour}" stroke-width="${a.t === 'carry' ? 1.8 : 1.1}" stroke-linejoin="round" ${style}/>`;
    }
  }
  return `<svg viewBox="0 0 100 48" aria-hidden="true"><defs><marker id="arr" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L6 3L0 6z" fill="#fff"/></marker><marker id="arc" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="3.5" markerHeight="3.5" orient="auto"><path d="M0 0L6 3L0 6z" fill="#f2c14e"/></marker></defs><line x1="0" x2="100" y1="${Y(0)}" y2="${Y(0)}" stroke="#4f8ef7" stroke-width="0.7"/>${paths}${dots}</svg>`;
}

function defenseDiagram(front: DefFront, c: DefScheme): string {
  const Y = (d: number): number => 40 - d * 2.1;
  let out = '';
  for (const slot of front.slots) {
    const [d0, l0] = slot.at;
    const a = defAssignment(slot, c.id);
    const x = SX(l0);
    const y = Y(d0);
    if (a.t === 'rush') out += `<line x1="${x}" y1="${y}" x2="${SX(l0 * 0.6)}" y2="${Y(-2)}" stroke="#ff6b6b" stroke-width="1.3" marker-end="url(#ard)"/><circle cx="${x}" cy="${y}" r="2.1" fill="#ff6b6b"/>`;
    else if (a.t === 'zone') out += `<line x1="${x}" y1="${y}" x2="${SX(a.at[1])}" y2="${Y(a.at[0])}" stroke="#f2c14e" stroke-width="0.7"/><ellipse cx="${SX(a.at[1])}" cy="${Y(a.at[0])}" rx="9" ry="4.5" fill="rgba(242,193,78,0.2)" stroke="#f2c14e" stroke-width="0.7" stroke-dasharray="2 1.5"/><circle cx="${x}" cy="${y}" r="2.1" fill="#f2c14e"/>`;
    else out += `<circle cx="${x}" cy="${y}" r="2.1" fill="#f3f1e7"/>${a.t === 'read' ? `<circle cx="${x}" cy="${y}" r="3.6" fill="none" stroke="#f3f1e7" stroke-width="0.6"/>` : ''}`;
  }
  return `<svg viewBox="0 0 100 46" aria-hidden="true"><defs><marker id="ard" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="3.5" markerHeight="3.5" orient="auto"><path d="M0 0L6 3L0 6z" fill="#ff6b6b"/></marker></defs><line x1="0" x2="100" y1="${Y(0)}" y2="${Y(0)}" stroke="#4f8ef7" stroke-width="0.7"/>${out}</svg>`;
}

const playCard = (p: OffPlay, act: string, hint: string, extra = ''): string =>
  `<button class="card${extra}" data-act="${act}">${offenseDiagram(p)}<span class="nm">${p.name} <span class="kind">${p.kind}</span></span><span class="form">${p.slots ? 'Your design' : formationOf(p).name}</span><span class="ds">${p.desc}${hint}</span></button>`;

// -------------------------------------------------------------------- panels

function setPanelWaiting(text: string): void {
  hideCardTip();
  closeTip();
  $('panel').innerHTML = `<div class="waiting">${text}</div>`;
  $('prompt').textContent = '';
  keyHandler = null;
}

function timeoutButton(): string {
  const s = game.state;
  if (!s.clockRunning || s.timeouts[user] <= 0 || s.phase !== 'scrimmage') return '';
  return `<button class="act${wantTimeout ? ' on' : ''}" data-act="timeout">Timeout <kbd>[T]</kbd><small>${wantTimeout ? 'Will stop the clock before this snap' : `Clock is running. ${s.timeouts[user]} left`}</small></button>`;
}

function showOffensePanel(twoPointPick = false): void {
  const s = game.state;
  const panel = $('panel');
  mode = 'choose';
  coachTip(s.down === 4 && s.phase !== 'conversion' ? 'fourth' : 'offense');
  showPlayClock();
  if (s.phase === 'conversion' && !twoPointPick) {
    $('prompt').textContent = 'Touchdown! Choose the try';
    panel.innerHTML = `<div class="wide"><button class="act" data-act="pat">Kick extra point <kbd>[1]</kbd><small>1 point</small></button><button class="act" data-act="two">Go for two <kbd>[2]</kbd><small>One play from the 3</small></button></div>`;
    bind({ pat: () => submitOff({ kind: 'patKick' }), two: () => showOffensePanel(true) }, (k) => (k === '1' ? 'pat' : k === '2' ? 'two' : null));
    return;
  }
  $('prompt').textContent = s.phase === 'conversion' ? 'Two-point play' : s.down === 4 ? '4th down: go, punt or kick' : 'Call your play';
  // A big book is called by formation: pick the formation, then the play.
  const all = game.bookPlays(user);
  const tabKeys = ['Z', 'X', 'C', 'V', 'B', 'N'];
  const tabs = [...FORMATIONS.map((f) => ({ id: f.id, name: f.name, plays: all.filter((p) => !p.slots && p.formation === f.id) })), { id: '@mine', name: 'Mine', plays: all.filter((p) => !!p.slots) }].filter((t) => t.plays.length);
  if (!tabs.some((t) => t.id === offTab)) offTab = tabs[0].id;
  // Special teams have their own tab on the call sheet during a drive.
  const hasSt = s.phase === 'scrimmage';
  const onSt = hasSt && (offTab === '@st' || (s.down === 4 && stAuto));
  if (offTab === '@st' && !hasSt) offTab = tabs[0].id;
  if (hasSt) tabs.push({ id: '@st', name: 'Special teams', plays: [] });
  const shown = onSt ? '@st' : offTab === '@st' ? tabs[0].id : offTab;
  const plays = tabs.find((t) => t.id === shown)!.plays;
  const fgYards = fieldGoalDistance(s.yardLine);
  const stCards = !onSt ? '' : `<button class="card st" data-act="punt"><span class="nm">Punt <kbd>[P]</kbd></span><span class="ds">Kick it away and make them drive the field. They may come after it.</span></button>`
    + (fgYards <= 60 ? `<button class="card st" data-act="fg"><span class="nm">Field goal <kbd>[F]</kbd></span><span class="form">${fgYards} yards</span><span class="ds">${fgYards <= 30 ? 'A short one.' : fgYards <= 40 ? 'In range for a good high school kicker.' : 'A long one for a high school kicker.'} Three points.</span></button>` : '')
    + `<button class="card st" data-act="fake"><span class="nm">Fake it <kbd>[G]</kbd></span><span class="ds">Line up to kick, then run a real play. Pick the play next. It works when they sell out for the block.</span></button>`
    + ((s.quarter === 2 || s.quarter === 4) && s.down < 4 ? '<button class="card st" data-act="kneel"><span class="nm">Kneel <kbd>[K]</kbd></span><span class="ds">Lose a yard and keep the clock running.</span></button>' : '');
  let html = (tabs.length > 1 ? `<div class="fronts"><span class="lbl">Formation</span>${tabs.map((t, i) => `<button class="act${t.id === shown ? ' on' : ''}" data-act="tab:${t.id}">${t.name} <kbd>[${t.id === '@st' ? 'M' : tabKeys[i]}]</kbd><small>${t.id === '@st' ? 'punt, kick, fake' : `${t.plays.length} ${t.plays.length === 1 ? 'play' : 'plays'}`}</small></button>`).join('')}</div>` : '')
    + stCards + plays.map((p, i) => playCard(p, `p:${p.id}`, i < 9 ? ` <kbd>[${i + 1}]</kbd>` : '')).join('');
  if (s.phase === 'scrimmage') {
    const fg = fieldGoalDistance(s.yardLine);
    const canKneel = (s.quarter === 2 || s.quarter === 4) && s.down < 4;
    // The quick row under the plays; on the special teams tab the same calls are the cards above.
    const quick = onSt ? '' : `<button class="act" data-act="punt">Punt <kbd>[P]</kbd></button>${fg <= 60 ? `<button class="act" data-act="fg">Field goal <kbd>[F]</kbd><small>${fg} yards</small></button>` : ''}${canKneel ? '<button class="act" data-act="kneel">Kneel <kbd>[K]</kbd><small>Lose a yard, keep the clock running</small></button>' : ''}`;
    // The two-minute drill: with the clock running late in a half, hurry to the line or spike it.
    const late = s.clockRunning && s.phase === 'scrimmage' && (s.quarter === 2 || s.quarter >= 4) && s.clock <= 180;
    if (!late) wantHurry = false;
    const drill = late ? `<button class="act${wantHurry ? ' on' : ''}" data-act="hurry">Hurry up <kbd>[H]</kbd><small>${wantHurry ? 'Rushing to the line: 10 seconds run off, not 29' : 'Snap it fast. A false start is likelier.'}</small></button><button class="act" data-act="spike">Spike it <kbd>[X]</kbd><small>Stop the clock. Costs the down.</small></button>` : '';
    const tbtn = timeoutButton() + drill;
    if (quick || tbtn) html += `<div class="wide">${quick}${tbtn}</div>`;
  }
  panel.innerHTML = html;
  const acts: Record<string, () => void> = {
    punt: () => submitOff({ kind: 'punt', timeout: wantTimeout }),
    fg: () => submitOff({ kind: 'fieldGoal', timeout: wantTimeout }),
    kneel: () => submitOff({ kind: 'kneel' }),
    timeout: () => { wantTimeout = !wantTimeout; if (wantTimeout) wantHurry = false; showOffensePanel(twoPointPick); },
    hurry: () => { wantHurry = !wantHurry; if (wantHurry) wantTimeout = false; showOffensePanel(twoPointPick); },
    spike: () => submitOff({ kind: 'spike' }),
    // A fake is a real play called in a kicking situation: go and pick it.
    fake: () => { stAuto = false; if (offTab === '@st') offTab = tabs[0].id; showOffensePanel(twoPointPick); },
  };
  for (const p of plays) acts[`p:${p.id}`] = () => submitOff(wantHurry && !wantTimeout ? { kind: 'play', playId: p.id, hurry: true } : { kind: 'play', playId: p.id, timeout: wantTimeout });
  for (const t of tabs) acts[`tab:${t.id}`] = () => { offTab = t.id; stAuto = false; showOffensePanel(twoPointPick); };
  bind(acts, (k) => {
    const n = Number(k);
    if (n >= 1 && n <= Math.min(9, plays.length)) return `p:${plays[n - 1].id}`;
    const ti = tabKeys.indexOf(k.toUpperCase());
    if (ti >= 0 && ti < tabs.length && tabs[ti].id !== '@st') return `tab:${tabs[ti].id}`;
    if (k === 'm' && hasSt) return 'tab:@st';
    if (k === 'g' && onSt) return 'fake';
    return k === 'p' ? 'punt' : k === 'f' ? 'fg' : k === 'k' ? 'kneel' : k === 't' ? 'timeout' : k === 'h' ? 'hurry' : k === 'x' ? 'spike' : null;
  });
}

function showDefensePanel(): void {
  mode = 'choose';
  coachTip('defense');
  showPlayClock();
  $('prompt').textContent = game.state.phase === 'conversion' ? 'Defend the two-point try' : 'Pick a front, then call it';
  const mine = game.defenses[user];
  if (frontId === CUSTOM_FRONT && !mine.length) frontId = DEFENSE_FRONTS[0].id;
  const custom = frontId === CUSTOM_FRONT;
  const front = frontById(libraryFront());
  const fourth = game.state.phase === 'scrimmage' && game.state.down === 4;
  if (!fourth) wantBlock = false;
  const tb = timeoutButton() + (fourth ? `<button class="act${wantBlock ? ' on' : ''}" data-act="block">Go for the block <kbd>[G]</kbd><small>${wantBlock ? 'Selling out. A real play will catch you out of position.' : 'Rush a punt or field goal: a chance to block it, a risk of a flag, no return.'}</small></button>` : '');
  const withExtras = (d: DefDecision): DefDecision => (wantBlock ? { ...d, timeout: wantTimeout, block: true } : { ...d, timeout: wantTimeout });
  const keys = ['Q', 'W', 'E', 'R', 'Y'];
  const fronts = `<div class="fronts"><span class="lbl">Front</span>${DEFENSE_FRONTS.map((f, i) => `<button class="act${f.id === frontId ? ' on' : ''}" data-act="f:${f.id}" title="${f.desc}">${f.name} <kbd>[${keys[i]}]</kbd></button>`).join('')}${mine.length ? `<button class="act${custom ? ' on' : ''}" data-act="f:${CUSTOM_FRONT}" title="The defenses you designed">Mine <kbd>[A]</kbd></button>` : ''}</div>`;
  const kindLabel = { run: 'vs run', pass: 'vs pass', blitz: 'pressure', balanced: 'balanced' };
  if (custom) {
    $('panel').innerHTML = fronts
      + mine.map((d, i) => `<button class="card" data-act="m:${d.id}">${defenseDiagram(toFront(d), toScheme(d))}<span class="nm">${d.name} <span class="kind">${kindLabel[d.kind]}</span></span><span class="form">Your design</span><span class="ds">Designed defense <kbd>[${i + 1}]</kbd></span></button>`).join('')
      + (tb ? `<div class="wide">${tb}</div>` : '');
    const acts: Record<string, () => void> = { timeout: () => { wantTimeout = !wantTimeout; showDefensePanel(); }, block: () => { wantBlock = !wantBlock; showDefensePanel(); } };
    for (const f of DEFENSE_FRONTS) acts[`f:${f.id}`] = () => { frontId = f.id; setStatic(true); showDefensePanel(); };
    for (const d of mine) acts[`m:${d.id}`] = () => submitDef(withExtras({ frontId: CUSTOM_FRONT, callId: d.id }));
    bind(acts, (k) => {
      const n = Number(k);
      if (n >= 1 && n <= mine.length) return `m:${mine[n - 1].id}`;
      const fi = keys.indexOf(k.toUpperCase());
      if (fi >= 0) return `f:${DEFENSE_FRONTS[fi].id}`;
      return k === 't' ? 'timeout' : k === 'g' ? 'block' : null;
    });
    return;
  }
  $('panel').innerHTML = fronts
    + DEFENSE_SCHEMES.map((c, i) => `<button class="card" data-act="d:${c.id}">${defenseDiagram(front, c)}<span class="nm">${c.name} <span class="kind">${kindLabel[c.kind]}</span></span><span class="form">${front.name}: ${front.desc}</span><span class="ds">${c.desc} <kbd>[${i + 1}]</kbd></span></button>`).join('')
    + (tb ? `<div class="wide">${tb}</div>` : '');
  const acts: Record<string, () => void> = { timeout: () => { wantTimeout = !wantTimeout; showDefensePanel(); }, block: () => { wantBlock = !wantBlock; showDefensePanel(); } };
  for (const f of DEFENSE_FRONTS) acts[`f:${f.id}`] = () => { frontId = f.id; setStatic(true); showDefensePanel(); };
  acts[`f:${CUSTOM_FRONT}`] = () => { frontId = CUSTOM_FRONT; showDefensePanel(); };
  for (const c of DEFENSE_SCHEMES) acts[`d:${c.id}`] = () => submitDef(withExtras({ frontId, callId: c.id }));
  bind(acts, (k) => {
    const n = Number(k);
    if (n >= 1 && n <= DEFENSE_SCHEMES.length) return `d:${DEFENSE_SCHEMES[n - 1].id}`;
    if (k === 'a' && mine.length) return `f:${CUSTOM_FRONT}`;
    const fi = keys.indexOf(k.toUpperCase());
    if (fi >= 0) return `f:${DEFENSE_FRONTS[fi].id}`;
    return k === 't' ? 'timeout' : k === 'g' ? 'block' : null;
  });
}

/** A call made by the person at this screen. Offline it runs at once; online it goes to the server, hidden until the snap. */
function submitOff(off: OffDecision): void {
  if (!tallyCalled) { tallyCalled = true; tally('first_call'); }
  if (net) return void sendCall(off.kind === 'play' ? ({ ...off, look: true } as OffDecision) : off);
  const def = coach.defense(game)!;
  if (off.kind !== 'play') return commit(off, def);
  // A play goes to the line first: the defense shows its front and the call can still be changed.
  atLine = { off, def };
  const front = game.defenseOf(other(user), def).front;
  showLinePanel(off.playId, front.name, front.desc, front, (to) => {
    atLine = null;
    commit(to ? { ...off, audible: to } : off, def);
  });
}
function submitDef(def: DefDecision): void {
  if (!tallyCalled) { tallyCalled = true; tally('first_call'); }
  if (net) void sendCall(def);
  // The AI quarterback gets the same look at your front that you get at his.
  else commit(coach.audible(game, pendingOff, def)!, def);
}

/**
 * At the line. The defense has shown its front (never its call). Snap the play that was called, or check to
 * another play from the formation already lined up. Changing the play risks a false start.
 */
function showLinePanel(playId: string, frontName: string, frontDesc: string, front: DefFront | null, go: (audible: string | null) => void): void {
  const s = game.state;
  const off = s.possession;
  const called = game.playOf(off, playId);
  const others = game.bookPlays(off).filter((p) => p.formation === called.formation && p.id !== called.id).slice(0, 9);
  mode = 'choose';
  // Draw both sides as they line up.
  const los = s.phase === 'conversion' ? RULES.twoPointFrom : s.yardLine;
  const shown: ViewPlayer[] = [];
  for (const slot of formationOf(called).slots) {
    const [x, y] = abs(off, los + slot.at[0], CY_YD + slot.at[1]);
    shown.push({ team: off, x, y, moving: false, down: false, hasBall: false, pose: slot.group === 'OL' ? 'line' : undefined });
  }
  if (front) {
    for (const slot of front.slots) {
      const [x, y] = abs(off, Math.min(los + slot.at[0], 108), CY_YD + slot.at[1]);
      shown.push({ team: other(off), x, y, moving: false, down: false, hasBall: false, pose: slot.group === 'DL' ? 'line' : 'crouch' });
    }
    viewSim = null;
    viewReturn = null;
    lineup = shown;
  }
  showPlayClock();
  $('prompt').textContent = `At the line: they show ${frontName}`;
  coachTip('line');
  // One job on this screen: snap the play that was called. The audibles stay folded away until the coach asks for
  // them, so the sheet never reads as "pick another play".
  const draw = (open: boolean): void => {
    $('panel').innerHTML = `<div class="wide line"><button class="act on" data-act="snap">Snap it: ${called.name} <kbd>[Space]</kbd><small>${frontDesc || 'Run the play you called.'}</small></button>`
      + (others.length ? `<button class="act chg" data-act="aud">${open ? 'Keep the call' : 'Change the play'} <kbd>[A]</kbd><small>${open ? 'Fold the audibles away.' : 'Audible. It risks a false start.'}</small></button>` : '')
      + '</div>'
      + (open ? `<div class="wide audlbl"><b>Audible to</b> another play from the same formation.</div>` + others.map((p, i) => playCard(p, `a:${p.id}`, ` <kbd>[${i + 1}]</kbd>`)).join('') : '');
    const acts: Record<string, () => void> = { snap: () => go(null), aud: () => draw(!open) };
    if (open) for (const p of others) acts[`a:${p.id}`] = () => go(p.id);
    // The call sheet may have been scrolled down to reach the play: bring the snap button back into view.
    $('panel').scrollTop = 0;
    $('panel').querySelector<HTMLElement>('[data-act="snap"]')?.scrollIntoView({ block: 'nearest' });
    bind(acts, (k) => {
      const n = Number(k);
      if (open && n >= 1 && n <= others.length) return `a:${others[n - 1].id}`;
      // Space snaps the ball. S is the sideline everywhere, so it cannot also be the snap.
      return k === ' ' ? 'snap' : k === 'a' && others.length ? 'aud' : null;
    });
  };
  draw(false);
}

function bind(acts: Record<string, () => void>, keys: (k: string) => string | null): void {
  const run = (a: string | null): void => {
    if (!a || !acts[a] || mode !== 'choose' || sidelineOpen || pauseOpen) return;
    if ($('panel').querySelector(`[data-act="${a}"]`) === null) return;
    sfx.select();
    acts[a]();
  };
  hideCardTip();
  $('panel').querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
    el.addEventListener('click', () => {
      // The tap that ends a press-and-hold only closes the description.
      if (heldCard === el) { heldCard = null; return; }
      run(el.dataset.act ?? null);
    });
    if (el.classList.contains('card')) holdToRead(el);
  });
  keyHandler = (k) => run(keys(k));
}

// ------------------------------------------------------------------ first-game tips

/** One short explanation the first time each kind of decision comes up. A coach reads each once, or turns them off. */
const TIPS = {
  kick: ['The kickoff', 'Kick it deep most of the time. A squib is short and safe from a long return. An onside kick is a gamble to get the ball straight back.'],
  offense: ['Calling a play', 'Pick a formation along the top, then tap a play. RUN plays hand the ball off; PASS plays throw it. You have four downs to gain ten yards. Hold a play to read what it does.'],
  line: ['At the line', 'Your team is lined up and the defense has shown its front. Tap Snap it to run your play. Change the play only if you do not like what you see.'],
  defense: ['Calling a defense', 'Pick a front along the top: more linemen stop the run, more backs stop the pass. Then tap a call. Blitz sends extra rushers at the quarterback; zone and man cover the receivers.'],
  fourth: ['Fourth down', 'Last chance to make the line to gain. Punt to push them back, kick a field goal if you are close, or go for it. Miss and they take over right here.'],
} as const;
type TipId = keyof typeof TIPS;
const tipsSeen = new Set<string>(store.get<string[]>('fnd.tips.v1', []));
let tipsOn = store.get<boolean>('fnd.tipson.v1', true);
/** Turns the first-game tips on or off. Turning them on starts them over. */
function setTips(on: boolean): void {
  tipsOn = on;
  store.set('fnd.tipson.v1', on);
  if (on) {
    tipsSeen.clear();
    store.set('fnd.tips.v1', []);
  } else closeTip();
  ($('tipsToggle') as HTMLInputElement).checked = on;
}
/** Automated browsers skip the tips unless a check asks for them. */
let tipsInChecks = false;
let tipOpen = false;
function closeTip(): void {
  tipOpen = false;
  $('coachTip').classList.add('hidden');
}
function coachTip(id: TipId): void {
  if (!tipsOn || tipsSeen.has(id) || tipOpen || speed === 0 || (navigator.webdriver && !tipsInChecks)) return;
  tipsSeen.add(id);
  store.set('fnd.tips.v1', [...tipsSeen]);
  const [head, body] = TIPS[id];
  $('coachTip').innerHTML = `<b>${head}</b><p>${body}</p><div class="orow"><button class="seg on" id="tipOk">Got it</button><button class="seg" id="tipOff">No more tips</button></div>`;
  $('coachTip').classList.remove('hidden');
  tipOpen = true;
  $('tipOk').addEventListener('click', closeTip);
  $('tipOff').addEventListener('click', () => setTips(false));
}

/** The card whose description is showing because it was pressed and held. */
let heldCard: HTMLElement | null = null;
function hideCardTip(): void {
  $('cardTip').classList.add('hidden');
}
/** Press and hold a play card to read what it does. On a phone the cards are too small to carry the words. */
function holdToRead(el: HTMLElement): void {
  let t = 0;
  const cancel = (): void => { window.clearTimeout(t); };
  el.addEventListener('pointerdown', () => {
    cancel();
    heldCard = null;
    t = window.setTimeout(() => {
      const text = (sel: string): string => el.querySelector(sel)?.textContent?.replace(/\[[^\]]*\]/g, '').trim() ?? '';
      const name = el.querySelector('.nm')?.childNodes[0]?.textContent?.trim() ?? '';
      $('cardTip').innerHTML = `<b>${name}</b> <span class="kind">${text('.kind')}</span><div>${text('.form')}</div><div>${text('.ds')}</div><small>Tap the play to call it.</small>`;
      $('cardTip').classList.remove('hidden');
      heldCard = el;
    }, 420);
  });
  for (const ev of ['pointerleave', 'pointercancel', 'pointermove'] as const) el.addEventListener(ev, (e) => { if (ev !== 'pointermove' || Math.abs((e as PointerEvent).movementX) + Math.abs((e as PointerEvent).movementY) > 6) cancel(); });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ------------------------------------------------------------------ sideline

const DEPTH_GROUPS: Group[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S'];
const GROUP_NAMES: Record<Group, string> = { QB: 'Quarterbacks', RB: 'Running backs', WR: 'Receivers', TE: 'Tight ends', OL: 'Offensive line', DL: 'Defensive line', LB: 'Linebackers', CB: 'Cornerbacks', S: 'Safeties', K: 'Kicker', P: 'Punter' };
const STARTERS: Record<Group, number> = { QB: 1, RB: 2, WR: 4, TE: 2, OL: 5, DL: 5, LB: 4, CB: 3, S: 2, K: 1, P: 1 };

function openSideline(): void {
  if (!game || mode === 'menu' || mode === 'final') return;
  sidelineOpen = true;
  $('sideline').classList.remove('hidden');
  renderSideline();
}

declare const __FND_VERSION__: string;
/**
 * No dead air. While the coach is choosing a play and the announcer has nothing to say, he fills the gap: a line about
 * the game as it stands, and a few times a night an advertisement for a made-up sponsor or a joke. How often is the
 * coach's choice: less, normal or more.
 */
let talk = Math.max(0, Math.min(2, store.get<number>('fnd.talk.v1', 1)));
const TALK = [0.5, 1, 1.5] as const;
let fillTimer = 0;
let fillCount = 0;
let snapLine = '';
let raquelThisGame = 0;
const sagaTonight = new Set<string>();
let adsThisGame = 0;
let playsSinceAd = 4;
let talesThisGame = 0;
let playsSinceTale = 6;
/** Plays since the home team gave the ball away or was scored on: while it is fresh, he keeps to the football. */
let sorePlays = 9;
function scheduleFill(delay: number): void {
  if (fillTimer) return;
  fillTimer = window.setTimeout(() => { fillTimer = 0; fillAir(); }, delay);
}
function fillLine(sore = false): string {
  const s = game.state;
  const diff = s.score[0] - s.score[1];
  const close = s.quarter >= 3 && Math.abs(diff) <= 8;
  const r = Math.random();
  // Advertisements and jokes: a few a night, well apart, and not when the game is on the line.
  // A stoppage is the natural place for one: a kickoff to come, or the clock stopped.
  const stopped = s.phase === 'kickoff' || !s.clockRunning;
  if (!sore && adsThisGame < [2, 4, 7][talk]! && playsSinceAd >= 7 && !(close && s.quarter >= 4 && s.clock < 240) && r < (stopped ? 0.5 : 0.18)) {
    adsThisGame++;
    playsSinceAd = 0;
    return Math.random() < 0.5 ? 'ad' : 'joke';
  }
  if (s.phase !== 'scrimmage') return 'fill';
  let drive = 0;
  for (let k = game.events.length - 1; k >= 0 && game.events[k]!.offense === s.possession && (game.events[k]!.type === 'run' || game.events[k]!.type === 'pass'); k--) drive++;
  const q = Math.random();
  if (drive >= 8 && q < 0.4) return 'fill_long_drive';
  if (close && q < 0.35) return 'fill_close';
  if (diff >= 17 && q < 0.3) return 'fill_ahead';
  if (diff <= -17 && q < 0.3) return 'fill_behind';
  if (q < 0.6 && Math.random() < 0.5) return s.possession === 0 ? 'fill_home_ball' : 'fill_home_defense';
  return 'fill';
}
function fillAir(): void {
  if (!game || mode !== 'choose' || quiet() || pauseOpen || sidelineOpen || practiceRun || game.state.phase === 'final') return;
  // He is speaking, or has only just stopped: look again shortly.
  if (paIdleFor() < 1600) return scheduleFill(1400);
  if (fillCount >= [1, 2, 3][talk]!) return;
  // A story a play cut off comes first: he leads back in and picks it up from the last pause.
  if (storyWaiting()) {
    storyWasCut();
    if (resumeStory()) { fillCount++; return scheduleFill(7000 + Math.random() * 3000); }
  } else if (storyWasCut() && callFresh('back')) { fillCount++; return scheduleFill(6000 + Math.random() * 3000); }
  // He reads the room: no jokes, stories or advertisements straight after the home team has been hurt.
  const sore = sorePlays < 3;
  // The score, if it has changed since he last read it out.
  const now = `${game.state.score[0]}-${game.state.score[1]}`;
  if (now !== scoreRead && game.state.phase === 'kickoff' && sayScore()) { fillCount++; return scheduleFill(7000 + Math.random() * 3000); }
  // A dry word about the margin or the moment, once in a while, well clear of the score itself.
  if (now === scoreRead && Math.random() < 0.18) {
    const line = rachelSeason();
    if (line && follow(line)) { fillCount++; return scheduleFill(7000 + Math.random() * 3000); }
  }
  // The two of them: he sets it up, she ends it.
  if (!sore && banterThisGame < [3, 5, 8][talk]! && playsSinceBanter >= 4 && Math.random() < 0.6) {
    const seen = store.get<number[]>('fnd.banter.v1', []);
    const all = Array.from({ length: 38 }, (_, i) => i + 1).filter((n) => hasTake('bantr', `bantr_${n}`) && hasTake('bantd', `bantd_${n}`));
    const left = all.filter((n) => !seen.includes(n));
    const n = (left.length ? left : all)[Math.floor(Math.random() * (left.length ? left : all).length)];
    if (n && sequence([['bantr', `bantr_${n}`], ['bantd', `bantd_${n}`]])) {
      store.set('fnd.banter.v1', left.length ? [...seen, n] : [n]);
      banterThisGame++; playsSinceBanter = 0; fillCount++;
      return scheduleFill(9000 + Math.random() * 3000);
    }
  }
  // The home letters from the stands, when things are going well.
  if (game.state.score[0] > game.state.score[1] && Math.random() < 0.08) lettersChant(teams[0].abbr, 2);
  if (fillCount === 0 && Math.random() > [0.45, 0.7, 0.9][talk]!) {
    // He lets this one go by; the drum line keeps the stands awake.
    if (Math.random() < 0.5) band.cadence(FIGHT_SONG_BEAT);
    fillCount = 9;
    return;
  }
  // A coach who is taking his time gets a tall tale: a long one, once or twice a night. The play cuts it off.
  const tale = !sore && talesThisGame < [2, 4, 6][talk]! && (fillCount >= 1 || Math.random() < 0.08) && playsSinceTale >= 6;
  // The long ones: a tall tale, a story about the home team, or the next part of the divorce, told in order.
  if (tale) {
    const part = store.get<number>('fnd.raquel.v1', 1);
    const next = hasTake('raquel', `raquel_${part}`) ? part : hasTake('raquel', 'raquel_16') ? 1 : 0;
    // Raquel comes up when the game is quiet, not when it is on the line.
    const tense = game.state.quarter >= 4 && Math.abs(game.state.score[0] - game.state.score[1]) <= 8;
    if (next && !tense && raquelThisGame < (talk === 0 ? 1 : 2) && Math.random() < 0.4 && callTake('raquel', `raquel_${next}`)) {
      store.set('fnd.raquel.v1', next + 1);
      raquelThisGame++; talesThisGame++; playsSinceTale = 0; fillCount++;
      return scheduleFill(7000 + Math.random() * 4000);
    }
    // Gary in the other booth, and the nachos owed to the chain crew: each told in order, a part a night.
    for (const [saga, key] of [['feud', 'fnd.feud.v1'], ['bet', 'fnd.bet.v1']] as const) {
      const at = store.get<number>(key, 1);
      const part = hasTake(saga, `${saga}_${at}`) ? at : hasTake(saga, `${saga}_1`) ? 1 : 0;
      if (part && !sagaTonight.has(saga) && Math.random() < 0.2 && callTake(saga, `${saga}_${part}`)) {
        store.set(key, part + 1);
        sagaTonight.add(saga); talesThisGame++; playsSinceTale = 0; fillCount++;
        return scheduleFill(7000 + Math.random() * 4000);
      }
    }
  }
  const line = tale ? (Math.random() < 0.5 ? 'tale' : 'story') : fillLine(sore);
  if (callFresh(line) || (tale && callFresh(line === 'tale' ? 'story' : 'tale')) || (line !== 'fill' && callFresh('fill'))) {
    if (tale) { talesThisGame++; playsSinceTale = 0; }
    fillCount++;
    // Still thinking? He will find something else to say in a while.
    scheduleFill(7000 + Math.random() * 4000);
  }
}
function setTalk(n: number): void {
  talk = Math.max(0, Math.min(2, n));
  store.set('fnd.talk.v1', talk);
  document.querySelectorAll<HTMLElement>('[data-talk]').forEach((el) => el.classList.toggle('on', Number(el.dataset.talk) === talk));
}

/** The announcer check in the game menu: what the announcer has to work with, in words a coach can read out. */
function showPaInfo(): void {
  const p = paStatus();
  const why = !p.sound ? 'Sound is off, so he is silent.' : !p.announcer ? 'The announcer is switched off.' : p.volume === 0 ? 'The announcer volume is at zero.' : speed === 0 ? 'Plays are set to Skip, and he does not talk while plays are skipped.' : p.lines === 0 ? 'No recorded lines were found, so he has nothing to say.' : 'He should be talking.';
  $('paInfo').textContent = `${why} Recorded lines: ${p.lines} (${p.takes} takes). List of lines: ${p.index}. Sound system: ${p.audio}. Clips played this visit: ${p.played}. Last clip: ${p.last}. Version ${__FND_VERSION__}.`;
}

/** The game menu. Against the computer the game waits while it is open; a game against a friend carries on. */
function openPause(): void {
  if (!game || mode === 'menu' || practiceRun) return;
  closeSideline();
  pauseOpen = true;
  $('pause').classList.remove('hidden');
  $('pause').querySelector('.sl-head strong')!.textContent = net ? 'Game menu' : 'Game paused';
  showMixer('pmMixer');
  showPaInfo();
  $('pmClose').focus();
}

function closePause(): void {
  if (!pauseOpen) return;
  pauseOpen = false;
  $('pause').classList.add('hidden');
}

/** Where the call sheet goes: over the field (no scrolling) or below it (the field stays in view). */
let sheetOver = store.get<boolean>('fnd.sheet.v1', true);
let peeking = false;
function syncSheet(): void {
  const g = $('game');
  const p = $('panel');
  const calling = !!p.querySelector('[data-act]') && !p.querySelector('.line') && !practiceRun && mode !== 'menu' && mode !== 'final';
  // A call to make: if the announcer has nothing to say about the last play, he fills the air.
  if (p.querySelector('[data-act]') && mode !== 'menu') scheduleFill(1800 + Math.random() * 1200);
  if (!calling) peeking = false;
  const stage = $('stage');
  if (!g.classList.contains('sheet') && stage.offsetHeight > 0) g.style.setProperty('--stage-h', `${stage.offsetHeight}px`);
  g.classList.toggle('sheet', calling && sheetOver && !peeking);
  const peek = $('peekBtn');
  peek.classList.toggle('hidden', !(calling && sheetOver));
  peek.textContent = peeking ? 'Show plays' : 'Show field';
  peek.setAttribute('aria-pressed', String(peeking));
  $('sheetBtn').textContent = sheetOver ? 'Over the field' : 'Below the field';
}

function closeSideline(): void {
  if (!sidelineOpen) return;
  sidelineOpen = false;
  $('sideline').classList.add('hidden');
}

function renderSideline(): void {
  $('slTabs').innerHTML = `<button class="seg${sidelineTab === 'depth' ? ' on' : ''}" data-tab="depth">Depth chart</button><button class="seg${sidelineTab === 'plan' ? ' on' : ''}" data-tab="plan">Game plan</button><button class="seg${sidelineTab === 'scout' ? ' on' : ''}" data-tab="scout">Scouting</button>`;
  $('slTabs').querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => el.addEventListener('click', () => {
    sidelineTab = el.dataset.tab as 'depth' | 'plan' | 'scout';
    renderSideline();
  }));
  const body = $('slBody');
  if (sidelineTab === 'scout') {
    // Against a friend the lean is left out: his calls are his own.
    body.innerHTML = scoutHtml(teams[other(user)], !net);
    return;
  }
  if (sidelineTab === 'plan') {
    const plan = coach.plans[user];
    const seg = (name: string, value: number, labels: [number, string][]): string =>
      `<div class="opts">${labels.map(([v, l]) => `<button class="seg${v === value ? ' on' : ''}" data-${name}="${v}">${l}</button>`).join('')}</div>`;
    body.innerHTML = `<p class="sl-note">Your game plan is what the AI coach follows when the play clock runs out before you call a play.</p>`
      + `<div class="sl-field"><div class="t">Run or pass</div>${seg('bias', plan.passBias, [[-2, 'Run heavy'], [-1, 'Lean run'], [0, 'Balanced'], [1, 'Lean pass'], [2, 'Pass heavy']])}</div>`
      + `<div class="sl-field"><div class="t">Fourth downs and tries</div>${seg('agg', plan.aggression, [[0, 'Conservative'], [1, 'Normal'], [2, 'Aggressive']])}</div>`
      + `<div class="sl-field"><div class="t">Rest starters below ${game.subThreshold[user]}% energy</div>${seg('thr', game.subThreshold[user], [[0, 'Never'], [35, '35%'], [55, '55%'], [70, '70%']])}</div>`
      + `<p class="sl-note">A tired player is slower. A resting starter returns once he has recovered 20 points above the line.</p>`
      + `<div class="sl-field"><div class="t">Coaching tips</div>${seg('tips', tipsOn ? 1 : 0, [[1, 'On'], [0, 'Off']])}</div>`
      + `<p class="sl-note">A short note the first time each kind of call comes up. Turning them on starts them over.</p>`;
    const savePlan = (): void => { if (net) void netRequest(() => online.plan(net!.token, net!.pin, plan, net!.received)); renderSideline(); };
    body.querySelectorAll<HTMLElement>('[data-bias]').forEach((el) => el.addEventListener('click', () => { plan.passBias = Number(el.dataset.bias); savePlan(); }));
    body.querySelectorAll<HTMLElement>('[data-agg]').forEach((el) => el.addEventListener('click', () => { plan.aggression = Number(el.dataset.agg); savePlan(); }));
    body.querySelectorAll<HTMLElement>('[data-tips]').forEach((el) => el.addEventListener('click', () => { setTips(el.dataset.tips === '1'); renderSideline(); }));
    body.querySelectorAll<HTMLElement>('[data-thr]').forEach((el) => el.addEventListener('click', () => manage({ kind: 'threshold', team: user, value: Number(el.dataset.thr) })));
    return;
  }
  const ids = game.depth[user][sidelineGroup];
  const rows = ids.map((id, i) => {
    const p = game.player(id);
    const e = Math.round(game.energy[id]);
    return `<div class="sl-row${i < STARTERS[sidelineGroup] ? ' start' : ''}"><span class="rk">${i + 1}</span><span>#${p.number} ${p.name}${p.year ? ` <span class="cls c${p.year}">${['Fr', 'So', 'Jr', 'Sr'][p.year - 1]}</span>` : ''}</span><span>${gradeChip(overall(p))}</span>`
      + `<span class="bar${e < 40 ? ' low' : e < 65 ? ' mid' : ''}" title="${e}% energy"><i style="width:${e}%"></i></span>`
      + `<span class="mv"><button data-mv="${i}:-1" ${i === 0 ? 'disabled' : ''} aria-label="Move up">▲</button><button data-mv="${i}:1" ${i === ids.length - 1 ? 'disabled' : ''} aria-label="Move down">▼</button></span>${gradeLine(p)}</div>`;
  }).join('');
  body.innerHTML = `<div class="sl-groups">${DEPTH_GROUPS.map((g) => `<button class="seg${g === sidelineGroup ? ' on' : ''}" data-grp="${g}">${g}</button>`).join('')}</div>`
    + `<div class="sl-row" style="color:var(--dim)"><span></span><span>${GROUP_NAMES[sidelineGroup]}</span><span>Grade</span><span>Energy</span><span></span></div>${rows}`
    + `<p class="sl-note">The top ${STARTERS[sidelineGroup]} can start, depending on the formation. Changes take effect on the next snap.</p>`;
  body.querySelectorAll<HTMLElement>('[data-grp]').forEach((el) => el.addEventListener('click', () => { sidelineGroup = el.dataset.grp as Group; renderSideline(); }));
  body.querySelectorAll<HTMLElement>('[data-mv]').forEach((el) => el.addEventListener('click', () => {
    const [i, d] = (el.dataset.mv ?? '').split(':').map(Number);
    const order = [...game.depth[user][sidelineGroup]];
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    manage({ kind: 'depth', team: user, group: sidelineGroup, order });
  }));
}

/** A sideline change. Online it goes through the server so both browsers apply it in the same order. */
function manage(action: ManageAction): void {
  if (net) {
    void netRequest(() => online.manage(net!.token, net!.pin, action as unknown as Record<string, unknown>, net!.received));
    return;
  }
  game.manage(action);
  renderSideline();
}

// ---------------------------------------------------------- playbook builder

function showBookScreen(): void {
  bookDraft = [...book];
  show('bookScreen');
  renderBook();
}

function renderBook(): void {
  const problem = validateBook(bookDraft, myPlays);
  $('bookCount').textContent = `${bookDraft.length} plays${problem ? ` \u00b7 ${problem}` : ` (${BOOK_MIN} to ${BOOK_SIZE})`}`;
  ($('bookSave') as HTMLButtonElement).disabled = problem !== null;
  $('bookSave').style.opacity = problem ? '0.4' : '1';
  const tools = (kind: 'p' | 'd', id: string): string => `<div class="mine-tools"><button class="seg" data-edit="${kind}:${id}">Edit</button><button class="seg" data-del="${kind}:${id}">Delete</button></div>`;
  const minePlays = `<h3>My plays <span class="count">${myPlays.length} of ${MAX_CUSTOM_PLAYS}</span></h3>`
    + `<div class="book-grid">${myPlays.map((p) => `<div class="mine">${playCard(p, `b:${p.id}`, '', bookDraft.includes(p.id) ? ' sel' : '')}${tools('p', p.id)}</div>`).join('')}`
    + (myPlays.length < MAX_CUSTOM_PLAYS ? '<button class="card new" id="newPlay"><span class="plus">+</span><span class="nm">Design a play</span><span class="ds">Line up your eleven, draw the routes and try it on the practice field.</span></button>' : '') + '</div>';
  const mineDefs = `<h3>My defenses <span class="count">${myDefs.length} of ${MAX_CUSTOM_DEFENSES}</span></h3><p class="sub">Every defense you design comes to every game with you. Call one from the Mine tab on defense.</p>`
    + `<div class="book-grid">${myDefs.map((d) => `<div class="mine"><div class="card still">${defenseDiagram(toFront(d), toScheme(d))}<span class="nm">${d.name}</span><span class="form">Your design</span></div>${tools('d', d.id)}</div>`).join('')}`
    + (myDefs.length < MAX_CUSTOM_DEFENSES ? '<button class="card new" id="newDef"><span class="plus">+</span><span class="nm">Design a defense</span><span class="ds">Place your eleven and give each a job: rush, cover a man, drop to a zone or read.</span></button>' : '') + '</div>';
  $('bookList').innerHTML = minePlays + FORMATIONS.map((f) => {
    const plays = OFFENSE_PLAYS.filter((p) => p.formation === f.id);
    return `<h3>${f.name}</h3><div class="book-grid">${plays.map((p) => playCard(p, `b:${p.id}`, '', bookDraft.includes(p.id) ? ' sel' : '')).join('')}</div>`;
  }).join('') + mineDefs;
  $('bookList').querySelectorAll<HTMLElement>('[data-act]').forEach((el) => el.addEventListener('click', () => {
    const id = (el.dataset.act ?? '').slice(2);
    if (bookDraft.includes(id)) bookDraft = bookDraft.filter((x) => x !== id);
    else if (bookDraft.length < BOOK_SIZE) bookDraft.push(id);
    else return;
    sfx.select();
    renderBook();
  }));
  $('bookList').querySelector('#newPlay')?.addEventListener('click', () => designOffense(null));
  $('bookList').querySelector('#newDef')?.addEventListener('click', () => designDefense(null));
  $('bookList').querySelectorAll<HTMLElement>('[data-edit]').forEach((el) => el.addEventListener('click', () => {
    const [kind, id] = (el.dataset.edit ?? '').split(':');
    if (kind === 'p') designOffense(id);
    else designDefense(id);
  }));
  $('bookList').querySelectorAll<HTMLElement>('[data-del]').forEach((el) => el.addEventListener('click', () => {
    const [kind, id] = (el.dataset.del ?? '').split(':');
    if (el.dataset.sure !== '1') {
      el.dataset.sure = '1';
      el.textContent = 'Really delete?';
      return;
    }
    if (kind === 'p') {
      myPlays = myPlays.filter((p) => p.id !== id);
      store.set('fnd.plays.v1', myPlays);
      bookDraft = bookDraft.filter((x) => x !== id);
      settleBook();
    } else {
      myDefs = myDefs.filter((d) => d.id !== id);
      store.set('fnd.defs.v1', myDefs);
    }
    renderBook();
  }));
}

/** After a design changes or goes, the saved book must still be a legal book. */
function settleBook(): void {
  if (validateBook(book, myPlays) === null) return;
  book = [...DEFAULT_BOOK];
  store.set('fnd.book.v2', book);
}

const designerHost: DesignerHost = {
  saveOffense(play) {
    const i = myPlays.findIndex((p) => p.id === play.id);
    if (i >= 0) myPlays[i] = play;
    else if (myPlays.length < MAX_CUSTOM_PLAYS) myPlays.push(play);
    store.set('fnd.plays.v1', myPlays);
    settleBook();
    show('bookScreen');
    renderBook();
  },
  saveDefense(def) {
    const i = myDefs.findIndex((d) => d.id === def.id);
    if (i >= 0) myDefs[i] = def;
    else if (myDefs.length < MAX_CUSTOM_DEFENSES) myDefs.push(def);
    store.set('fnd.defs.v1', myDefs);
    show('bookScreen');
    renderBook();
  },
  close() {
    show('bookScreen');
    renderBook();
  },
  watch: startPractice,
};

function designOffense(id: string | null): void {
  const old = id ? myPlays.find((p) => p.id === id) : undefined;
  const draft = old ? draftFromPlay(old, old.id, old.name) : draftFromPlay(OFFENSE_PLAYS.find((p) => p.kind === 'pass') ?? OFFENSE_PLAYS[0], newDesignId(Math.random), `My play ${myPlays.length + 1}`);
  $('dsTitle').textContent = old ? 'Edit your play' : 'Design a play';
  show('designer');
  openOffenseDesigner($('dsRoot'), draft, designerHost);
}

function designDefense(id: string | null): void {
  const old = id ? myDefs.find((d) => d.id === id) : undefined;
  const draft = old ? draftFromDefense(old, old.id, old.name) : draftFromFront(DEFENSE_FRONTS[0], schemeById('base'), newDesignId(Math.random), `My defense ${myDefs.length + 1}`);
  $('dsTitle').textContent = old ? 'Edit your defense' : 'Design a defense';
  show('designer');
  openDefenseDesigner($('dsRoot'), draft, designerHost);
}

function bookSummary(): void {
  const runs = book.filter((id) => myPlay(id).kind === 'run').length;
  const starter = book.length === DEFAULT_BOOK.length && DEFAULT_BOOK.every((id) => book.includes(id));
  const own = book.filter((id) => myPlays.some((p) => p.id === id)).length;
  $('bookSummary').textContent = `Choose your plays and draw up your own. ${runs} runs, ${book.length - runs} passes${starter ? ' (starter book)' : ''}${own ? `, ${own} of your own` : ''}${myDefs.length ? ` \u00b7 ${myDefs.length} designed ${myDefs.length === 1 ? 'defense' : 'defenses'}` : ''}`;
}

// --------------------------------------------------------------- screens

function show(id: 'title' | 'setup' | 'game' | 'final' | 'bookScreen' | 'lobby' | 'designer' | 'hall' | 'dynasty' | 'shared'): void {
  for (const s of ['title', 'setup', 'game', 'final', 'bookScreen', 'lobby', 'designer', 'hall', 'dynasty', 'shared']) $(s).classList.toggle('hidden', s !== id);
  // The theme plays on the menus and makes way for the crowd during a game.
  if (id === 'game' || id === 'title') music.stop(); else music.start();
  // The stands murmur under a game, quietly.
  if (id === 'game' && !turbo) ambience.start(); else ambience.stop();
}

let dynastyDone = false;
/** The league to go back to after a league game. */
let leagueReturn: string | null = null;
const shared = new SharedLeagueScreen($('shBody'), $('shTitle'), {
  api: {
    create: async (state, s) => (await online.leagueCreate(session!.token, state, s)).league,
    get: async (code) => (await online.league(session!.token, code)).league,
    claim: async (code, school) => (await online.leagueClaim(session!.token, code, school)).league,
    leave: async (code) => (await online.leagueLeave(session!.token, code)).league,
    remove: async (code, school) => (await online.leagueRemove(session!.token, code, school)).league,
    handOver: async (code, school) => (await online.leagueHandOver(session!.token, code, school)).league,
    start: async (code) => (await online.leagueStart(session!.token, code)).league,
    force: async (code) => (await online.leagueForce(session!.token, code)).league,
    next: async (code) => (await online.leagueNext(session!.token, code)).league,
    play: async (code) => (await online.leaguePlay(session!.token, code, book, myPlays, myDefs)).room,
    edit: async (code, school, identity) => (await online.leagueEdit(session!.token, code, school, identity)).league,
    focus: async (code, focus) => (await online.leagueFocus(session!.token, code, focus)).league,
    job: async (code, school) => (await online.leagueJob(session!.token, code, school)).league,
    recruit: async (code, picks) => (await online.leagueRecruit(session!.token, code, picks)).league,
  },
  setup: () => setup,
  openRoom: (room) => openLobby(room),
  openBook: (code) => void openLeagueBook(code),
  invite: async (code) => {
    const url = inviteUrl('league', code);
    if (typeof navigator.share === 'function') { await navigator.share({ title: 'Friday Night Dynasty', text: `Join my league. League code ${code}.`, url }).catch(() => undefined); return ''; }
    if (navigator.clipboard) return navigator.clipboard.writeText(url).then(() => 'Link copied.', () => url);
    return url;
  },
  back: () => showSetup(false),
  errorText: (e) => (e instanceof OnlineError ? e.message : 'Something went wrong.'),
  pollMs: () => (turbo ? 150 : 2000),
  remember: (code) => {
    store.set('fnd.league.v1', code);
    renderLeagueRow();
  },
});

function renderLeagueRow(): void {
  const code = store.get<string | null>('fnd.league.v1', null);
  const el = $('lgMine');
  el.classList.toggle('hidden', !code);
  el.textContent = code ? `My league ${code}` : '';
}
/** A friends' league as a dynasty to read: the same pages as a solo dynasty, with nothing to press that would change it. */
let leagueBookData: unknown = null;
let leagueBookCode = '';
const leagueBook = new DynastyScreen($('dyBody'), $('dyTitle'), {
  load: () => leagueBookData,
  save: () => {},
  quarterMinutes: () => setup.quarterMinutes,
  play: () => {},
  callUp: async (id, up) => {
    try {
      leagueBookData = (await online.leagueCallUp(session!.token, leagueBookCode, id, up)).dynasty;
    } catch (e) {
      signedOutCheck(e);
      throw new Error(e instanceof OnlineError ? e.message : 'Something went wrong.');
    }
  },
  back: () => {
    $('dynasty').classList.remove('ro');
    show('shared');
    void shared.open(leagueBookCode);
  },
}, () => 1);
async function openLeagueBook(code: string): Promise<void> {
  if (!session) return;
  try {
    leagueBookData = (await online.leagueBook(session.token, code)).dynasty;
    leagueBookCode = code;
    leagueBook.reload();
    $('dynasty').classList.add('ro');
    leagueBook.render();
    show('dynasty');
  } catch (e) {
    signedOutCheck(e);
    show('shared');
    void shared.open(code);
  }
}
const dynasty = new DynastyScreen($('dyBody'), $('dyTitle'), {
  load: () => store.get<unknown>('fnd.dynasty.v1', null),
  save: (d) => {
    const was = store.get<{ history?: unknown[] } | null>('fnd.dynasty.v1', null);
    if (d && !was) tally('dynasty_new');
    else if (d && was && d.history.length > (was.history?.length ?? 0)) tally('season_end');
    store.set('fnd.dynasty.v1', d);
  },
  quarterMinutes: () => setup.quarterMinutes,
  quarterOptions,
  levelOptions,
  setLevel,
  play: (g) => {
    stopOnline();
    seed = g.seed;
    teams = g.teams;
    dynastyGame = g;
    dynastyDone = false;
    startGame(g.user, g.setup);
  },
  back: () => showSetup(),
  // The last twelve games the coach called. They are part of the save, so they follow him to another device.
  keepBook: (key, book) => {
    const all = store.get<{ key: string; book: KeptBook }[]>('fnd.mybooks.v1', []).filter((b) => b && b.key !== key);
    store.set('fnd.mybooks.v1', [...all, { key, book }].slice(-MAX_KEPT_GAMES));
  },
  keptBook: (key) => store.get<{ key: string; book: KeptBook }[]>('fnd.mybooks.v1', []).find((b) => b && b.key === key)?.book ?? null,
}, () => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0);

type SetupPage = 'menu' | 'exhibition' | 'online' | 'saves' | 'settings' | 'help';
let setupPage: SetupPage = 'menu';
/** Shows one page of the front end: the main menu, the exhibition setup, or the online desk. */
function setupGo(page: SetupPage): void {
  setupPage = page;
  $('setup').dataset.page = page;
  // Quarter length and weather are shared by an exhibition and a hosted online game: show them wherever you are.
  const slot = $('setup').querySelector(`.page[data-page="${page}"] .opts-slot`);
  if (slot) slot.appendChild($('gameOpts'));
  if (page === 'saves') renderSaves();
  if (page === 'settings') renderSettings();
  if (page === 'menu') $('savesLine').textContent = savesLine();
  if (page === 'menu') $('onlineLine').textContent = session ? `Signed in as ${session.name}. Host or join a game, or open your league.` : 'Coach against a friend with a game PIN, or run a league together.';
}

function showSetup(fresh = true, page: SetupPage = setupPage): void {
  unlockAudio();
  mode = 'menu';
  closeSideline();
  stopOnline();
  dynastyGame = null;
  if (fresh || !teams || teams[0].id !== 'sch_0001') {
    seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    teams = matchupTeams(seed, exPicks);
  }
  $('dynastyLine').textContent = dynasty.summary();
  $('dynastyName').textContent = dynasty.active ? 'Continue dynasty' : 'Dynasty';
  const qb = (t: Team) => t.roster.find((p) => p.id === t.depth.QB[0])!;
  $('teams').innerHTML = teams.map((t, i) => `<button class="team-card" data-team="${i}"><div class="swatch" style="background:linear-gradient(90deg, ${css(t.colors.jersey)} 0 60%, ${css(t.colors.trim)} 60% 80%, ${css(t.colors.helmet)} 80%)"></div><div class="nm">${t.name} ${t.mascot}</div><div class="sub">${i === 0 ? 'Home' : 'Visitors'} · QB ${qb(t).name} #${qb(t).number}</div></button>`).join('');
  $('teams').querySelectorAll<HTMLElement>('[data-team]').forEach((el) => el.addEventListener('click', () => startGame(Number(el.dataset.team) as 0 | 1)));
  for (const i of [0, 1] as const) {
    schoolPicker($(`exPick${i}`), exPicks[i], `${EXHIBITION_TEAMS[i].name} ${EXHIBITION_TEAMS[i].mascot}`, (pk) => {
      exPicks[i] = pk;
      store.set('fnd.expicks.v1', exPicks);
      teams = matchupTeams(seed, exPicks);
      showSetup(false);
    }, false);
  }
  ($('clockToggle') as HTMLInputElement).checked = useClock;
  ($('tipsToggle') as HTMLInputElement).checked = tipsOn;
  ($('levelPick') as HTMLSelectElement).innerHTML = levelOptions();
  bookSummary();
  // Back at the menu with something not yet matched to the server: settle it now.
  if (session && !cloudBusy && !cloudOther && !synced()) void syncSaves();
  renderOnlineBox();
  setupGo(page);
  show('setup');
}

function startGame(team: 0 | 1, conditions: GameSetup = setup): void {
  tallyMode = dynastyGame ? 'dynasty' : 'exhibition';
  tallyCalled = false;
  tally(`start_${tallyMode}`);
  unlockAudio();
  sfx.select();
  user = team;
  const books: [string[], string[]] = [[...DEFAULT_BOOK], [...DEFAULT_BOOK]];
  books[user] = [...book];
  const plays: [OffPlay[], OffPlay[]] = [[], []];
  const defenses: [DefPlay[], DefPlay[]] = [[], []];
  plays[user] = myPlays;
  defenses[user] = myDefs;
  const opts: GameOptions = { books, plays, defenses, setup: conditions };
  gameOpts = opts;
  game = new Game(seed, teams, opts);
  // The other coach plays to his team's strength, as well as the level chosen lets him. Mine follows my game plan.
  const them = other(user);
  const plans: [GamePlan, GamePlan] = [{ ...DEFAULT_PLAN }, { ...DEFAULT_PLAN }];
  plans[them] = teamPlan(teams[them]);
  const skill: [CoachSkill, CoachSkill] = ['normal', 'normal'];
  skill[them] = level;
  coach = new AutoCoach(seed, plans, skill);
  showWeather();
  startAtmosphere();
  lastQuarter = 1;
  $('lastPlay').classList.add('hidden');
  kick = null;
  viewSim = null;
  frontId = DEFENSE_FRONTS[0].id;
  scene.setTeams(teams);
  show('game');
  setStatic();
  scene.snapCamera(spot.x);
  updateBug();
  openingToss(opts);
}

/** What the current offline game was built with, kept so a dynasty game can be replayed for its game book. */
let gameOpts: GameOptions = {};

/** Set by the check scripts to walk through the coin toss; they skip it otherwise. */
let tossInChecks = false;

/**
 * The coin toss. The visitors call it, the seed decides who wins, and the winner picks: take the ball now, or
 * kick off and take it to open the second half. The AI coach always takes the ball.
 */
function openingToss(opts: GameOptions): void {
  const winner = tossWinner(seed);
  const banner = $('banner');
  const say = (head: string, small: string): void => {
    banner.className = '';
    banner.innerHTML = `${head}<small>${small}</small>`;
    banner.classList.remove('hidden');
  };
  const you = `You are coaching the ${teams[user].name} ${teams[user].mascot}. ${setupLine(game.setup)}.`;
  const kickoff = (lead: string): void => {
    const receiving = other(game.state.kicking);
    say(`${lead}${teams[receiving].name} will receive the opening kickoff.`, you);
    if (!quiet()) {
      // The welcome for the night it is, then the toss.
      paQuarter = 1;
      paClock = 9999;
      paRedZone = false;
      paRedZoneAway = false;
      paWorstDeficit = 0;
      resetPaGame();
      adsThisGame = 0;
      playsSinceAd = 4;
      talesThisGame = 0;
      playsSinceTale = 3;
      sorePlays = 9;
      raquelThisGame = 0;
      sagaTonight.clear();
      const night = occasion === 'championship' ? 'welcome_title' : dynastyGame?.rivalry ? 'welcome_rivalry' : occasion === 'homecoming' ? 'welcome_homecoming' : occasion === 'seniorNight' ? 'welcome_senior' : 'welcome';
      call(hasRecording(night) ? night : 'welcome');
      // And a word about the night itself.
      rachelSaid = 0; banterThisGame = 0; playsSinceBanter = 3; scoreRead = '';
      if (Math.random() < 0.9) sequence(['rach_open']);
      const season = dynastyLine();
      if (season) sequence([season]); else sequence([`wx_${game.setup.weather}`]);
      sequence([tossWinner(seed) === 0 ? 'toss_home' : 'toss_visitors']);
    }
    setPanelWaiting('Kickoff');
    const opening = showCutins && speed !== 0 ? cutinFor(null, 'opening', 0, { homecoming: occasion === 'homecoming', home: user === 0, rivalry: !!dynastyGame?.rivalry }) : null;
    const cutEl = $('cutin') as HTMLImageElement;
    if (opening) {
      cutEl.src = opening.url;
      cutEl.alt = opening.alt;
      cutEl.classList.remove('hidden');
    } else cutEl.classList.add('hidden');
    keyHandler = null;
    timer = opening ? 3200 : 2200;
    mode = 'post';
  };
  if (speed === 0 || (navigator.webdriver && !tossInChecks)) return kickoff('');
  const faces = ['Heads', 'Tails'] as const;
  const landed = (call: 0 | 1): void => {
    // The visitors (the second team) call it. The coin lands their way when the seed gave them the toss.
    const face = winner === 1 ? call : ((1 - call) as 0 | 1);
    const lead = `${teams[1].name} called ${faces[call].toLowerCase()}. It is ${faces[face].toLowerCase()}. `;
    if (winner !== user) return kickoff(`${lead}${teams[winner].name} won the toss. `);
    say(`${lead}You won the toss.`, 'Take the ball now, or kick off and take it to open the second half.');
    mode = 'choose';
    $('prompt').textContent = 'You won the toss';
    $('panel').innerHTML = '<div class="wide"><button class="act" data-act="toss:receive">Receive <kbd>[1]</kbd><small>Your offense starts the game.</small></button><button class="act" data-act="toss:kick">Kick off <kbd>[2]</kbd><small>Defense first. You get the ball after halftime.</small></button></div>';
    bind({
      'toss:receive': () => kickoff(''),
      'toss:kick': () => {
        gameOpts = { ...opts, receiver: other(user) };
        game = new Game(seed, teams, gameOpts);
        setStatic();
        updateBug();
        kickoff('');
      },
    }, (k) => (k === '1' ? 'toss:receive' : k === '2' ? 'toss:kick' : null));
  };
  const cutEl = $('cutin') as HTMLImageElement;
  if (showCutins) {
    cutEl.src = tossCutin;
    cutEl.alt = 'Coin toss';
    cutEl.classList.remove('hidden');
  }
  if (user !== 1) return landed(((seed >>> 5) & 1) as 0 | 1);
  say('Coin toss at midfield.', 'You are the visitors, so the call is yours.');
  mode = 'choose';
  $('prompt').textContent = 'Call it in the air';
  $('panel').innerHTML = '<div class="wide"><button class="act" data-act="toss:heads">Heads <kbd>[1]</kbd></button><button class="act" data-act="toss:tails">Tails <kbd>[2]</kbd></button></div>';
  bind({ 'toss:heads': () => landed(0), 'toss:tails': () => landed(1) }, (k) => (k === '1' ? 'toss:heads' : k === '2' ? 'toss:tails' : null));
}

/** Rain, snow, wind or heat over the field, and a small tag naming it. */
function showWeather(): void {
  const w = game.setup.weather;
  $('wx').className = w === 'clear' ? '' : w;
  // Rain, snow and blowing leaves from the weather sheet, with a drift of mist behind the rain and the snow.
  const sheet = w === 'rain' ? wxRainUrl : w === 'snow' ? wxSnowUrl : w === 'wind' ? wxLeavesUrl : '';
  $('wx').style.backgroundImage = sheet ? `url(${sheet})` : '';
  $('wx').style.setProperty('--mist', w === 'rain' || w === 'snow' ? `url(${wxFogUrl})` : 'none');
  $('wxTag').textContent = WEATHER[w].name;
  $('wxTag').classList.toggle('hidden', w === 'clear');
}

function showFinal(): void {
  if (mode !== 'final') tally(`end_${tallyMode}`);
  mode = 'final';
  closeSideline();
  const s = game.state;
  const [a, b] = summarize(game.events);
  const verdict = s.score[user] > s.score[other(user)] ? 'You win' : s.score[user] < s.score[other(user)] ? 'You lose' : 'Tie game';
  $('finalScore').textContent = `${teams[0].abbr} ${s.score[0]}  –  ${s.score[1]} ${teams[1].abbr}`;
  $('finalVerdict').textContent = `${verdict}${s.quarter > 4 ? ' in overtime' : ''}`;
  const row = (label: string, x: string | number, y: string | number): string => `<tr><td>${label}</td><td>${x}</td><td>${y}</td></tr>`;
  $('finalTable').innerHTML = `<tr><th>${verdict}</th><th>${teams[0].abbr}</th><th>${teams[1].abbr}</th></tr>`
    + row('Total yards', a.totalYds, b.totalYds) + row('Plays', a.plays, b.plays) + row('First downs', a.firstDowns, b.firstDowns)
    + row('Rushing', `${a.rushAtt} for ${a.rushYds}`, `${b.rushAtt} for ${b.rushYds}`)
    + row('Passing', `${a.passComp}/${a.passAtt} for ${a.passYds}`, `${b.passComp}/${b.passAtt} for ${b.passYds}`)
    + row('Sacks taken', a.sacksTaken, b.sacksTaken) + row('Turnovers', a.turnovers, b.turnovers);
  const official = net ? (net.sync === 'ok' && net.view.hash === gameHash(game) ? ' · matches the server' : ' · DOES NOT MATCH THE SERVER') : '';
  $('finalMeta').textContent = `Seed ${seed} · ${game.log.length} decisions · game fingerprint ${gameHash(game)}${official}`;
  // A game against a friend keeps listening after the final whistle, in case either coach asks to play again.
  const canRematch = !!net && !net.view.league;
  if (net && !canRematch) window.clearInterval(net.timer);
  $('rematch').classList.toggle('hidden', !canRematch);
  ($('rematch') as HTMLButtonElement).disabled = false;
  $('rematch').textContent = 'Play again';
  $('finalMsg').textContent = '';
  $('finalCareer').textContent = '';
  $('finalRecords').innerHTML = '';
  // The night's leaders for each team, from the box score.
  const box = boxScore(game.events);
  const leaders = ([0, 1] as const).map((t) => {
    const lines = Object.entries(box.players[t]);
    const name = (id: string): string => teams[t].roster.find((p) => p.id === id)?.name ?? '';
    const best = (key: keyof StatLine): [string, StatLine] | null => lines.filter(([, l]) => l[key] > 0).sort((x, y) => y[1][key] - x[1][key])[0] ?? null;
    const parts: string[] = [];
    const p = best('passAtt');
    if (p) parts.push(`${name(p[0])} ${p[1].passComp}/${p[1].passAtt} for ${p[1].passYds}${p[1].passTd ? `, ${p[1].passTd} TD` : ''}${p[1].passInt ? `, ${p[1].passInt} int` : ''}`);
    const r = best('rushYds');
    if (r) parts.push(`${name(r[0])} ${r[1].rushAtt} carries for ${r[1].rushYds}${r[1].rushTd ? `, ${r[1].rushTd} TD` : ''}`);
    const c = best('recYds');
    if (c) parts.push(`${name(c[0])} ${c[1].rec} catches for ${c[1].recYds}${c[1].recTd ? `, ${c[1].recTd} TD` : ''}`);
    const d = best('tackles');
    if (d) parts.push(`${name(d[0])} ${d[1].tackles} tackles${d[1].sacks ? `, ${d[1].sacks} ${d[1].sacks === 1 ? 'sack' : 'sacks'}` : ''}${d[1].ints ? `, ${d[1].ints} int` : ''}`);
    return `<div><b>${teams[t].abbr}</b> ${parts.join(' · ')}</div>`;
  });
  $('finalLeaders').innerHTML = leaders.join('');
  $('again').textContent = dynastyGame ? 'Back to the dynasty' : net?.view.league ? 'Back to the league' : 'New game';
  leagueReturn = net?.view.league?.code ?? null;
  if (net) void loadCareer(true);
  if (dynastyGame && !dynastyDone) {
    dynastyDone = true;
    const g = dynastyGame;
    const score: [number, number] = [s.score[0], s.score[1]];
    $('finalCareer').textContent = 'Playing the rest of the league\u2026';
    ($('again') as HTMLButtonElement).disabled = true;
    // Let the final score paint before the other games are worked out.
    window.setTimeout(() => {
      const done = dynasty.finishGame(g, score, boxScore(game.events), { seed, log: game.log.map((d) => JSON.parse(JSON.stringify(d)) as LoggedDecision), opts: gameOpts });
      $('finalCareer').textContent = done.text;
      $('finalRecords').innerHTML = done.records.map((r) => `<div>${r}</div>`).join('');
      if (done.records.length && !quiet()) announce(`A new school record. ${done.records[0]}`);
      ($('again') as HTMLButtonElement).disabled = false;
    }, 60);
  }
  $('log').innerHTML = game.events.filter((e) => e.points[0] + e.points[1] > 0).map((e) => `<div><b>${e.quarter > 4 ? (e.quarter > 5 ? `${e.quarter - 4}OT` : 'OT') : `Q${e.quarter} ${Math.floor(e.clock / 60)}:${String(e.clock % 60).padStart(2, '0')}`}</b> ${e.text} <b>${e.scoreAfter[0]}–${e.scoreAfter[1]}</b></div>`).join('') || '<div>No scoring.</div>';
  renderGamebook($('gamebook'), game.events, teams, 'summary');
  show('final');
}

// ------------------------------------------------------------------ online

const localTurn = (): number => game.log.filter((d) => !('manage' in d)).length;

function onlineMessage(where: 'oMsg' | 'lobbyMsg', e: unknown): void {
  $(where).textContent = e instanceof OnlineError ? e.message : 'Something went wrong.';
}

function renderOnlineBox(): void {
  $('oMsg').textContent = '';
  $('oSignedOut').classList.toggle('hidden', !!session);
  $('oSignedIn').classList.toggle('hidden', !session);
  $('oNote').classList.toggle('hidden', !!session);
  if (!session || !teams) return;
  $('oWho').textContent = `Signed in as ${session.name}`;
  renderCareer();
  void loadCareer(false);
  schoolPicker($('oSchool'), myPick, `${EXHIBITION_TEAMS[0].name} ${EXHIBITION_TEAMS[0].mascot}`, (p) => {
    myPick = p;
    store.set('fnd.pick.v1', p);
    renderOnlineBox();
  });
}

/**
 * A state and one of its eight schools. The first choice is the classic school, which is what a coach who never
 * touches the picker gets. Only the name and colours change: the two rosters are always rolled evenly.
 */
function schoolPicker(el: HTMLElement, pick: TeamPick | null, classic: string, on: (p: TeamPick | null) => void, swatch = true): void {
  const schools = pick ? pickableSchools(pick.state) : [];
  const now = pick ? schools[pick.school] : null;
  const chip = now && swatch ? `<span class="sp-chip" style="background:linear-gradient(90deg, ${css(now.colors.jersey)} 0 60%, ${css(now.colors.trim)} 60% 80%, ${css(now.colors.helmet)} 80%)"></span>` : '';
  el.innerHTML = `${chip}<select class="sp-state" aria-label="State"><option value="">Classic: ${classic}</option>${[...STATES].sort((a, b) => a.name.localeCompare(b.name)).map((s) => `<option value="${s.code}"${pick?.state === s.code ? ' selected' : ''}>${s.name}</option>`).join('')}</select>`
    + (pick ? `<select class="sp-school" aria-label="School">${schools.map((s, i) => `<option value="${i}"${i === pick.school ? ' selected' : ''}>${s.name} ${s.mascot}</option>`).join('')}</select>` : '');
  el.querySelector<HTMLSelectElement>('.sp-state')!.addEventListener('change', (ev) => {
    const code = (ev.target as HTMLSelectElement).value;
    on(code ? cleanPick({ state: code, school: 0 }) : null);
  });
  el.querySelector<HTMLSelectElement>('.sp-school')?.addEventListener('change', (ev) => on(cleanPick({ state: pick!.state, school: Number((ev.target as HTMLSelectElement).value) })));
}

async function hostGame(): Promise<void> {
  if (!session) return;
  try {
    openLobby((await online.host(session.token, 0, book, myPlays, myDefs, setup, myPick)).room);
  } catch (e) {
    signedOutCheck(e);
    onlineMessage('oMsg', e);
  }
}

const recordText = (c: Career): string => `${c.wins}-${c.losses}${c.ties ? `-${c.ties}` : ''}`;

function renderCareer(): void {
  const c = career;
  $('oCareer').innerHTML = !c ? '' : c.games === 0
    ? 'No online games yet. Your record starts with your first finished game.'
    : `<b>${recordText(c)}</b> career record \u00b7 <b>${c.championships}</b> ${c.championships === 1 ? 'championship' : 'championships'} \u00b7 ${c.pointsFor} points for, ${c.pointsAgainst} against \u00b7 best winning streak ${c.bestStreak}`;
}

/** Fetches this coach's record. After a game the server may still be writing it, so the final screen asks twice. */
async function loadCareer(final: boolean, again = true): Promise<void> {
  if (!session) return;
  try {
    career = (await online.profile(session.token)).career;
    renderCareer();
    if (final && career) $('finalCareer').textContent = `Coach ${career.name}: ${recordText(career)} career \u00b7 ${career.championships} ${career.championships === 1 ? 'championship' : 'championships'}`;
    if (final && again) window.setTimeout(() => void loadCareer(true, false), 2500);
  } catch (e) {
    signedOutCheck(e);
  }
}

async function showHall(): Promise<void> {
  show('hall');
  $('hallBody').innerHTML = '<div class="waiting">Loading the Hall of Fame</div>';
  try {
    const list = (await online.hall()).hall;
    $('hallBody').innerHTML = list.length === 0
      ? '<p>No finished online games yet. The first coach to finish one goes straight in.</p>'
      : `<table><tr><th>#</th><th>Coach</th><th>Record</th><th>Win %</th><th>Titles</th><th>Points</th><th>Best streak</th></tr>${list.map((c, i) => `<tr class="${session && c.name === session.name ? 'me' : ''}"><td>${i + 1}</td><td>${c.name.replace(/[&<>]/g, '')}</td><td><b>${recordText(c)}</b></td><td>${Math.round((100 * (c.wins + c.ties / 2)) / c.games)}</td><td>${c.championships}</td><td>${c.pointsFor}\u2013${c.pointsAgainst}</td><td>${c.bestStreak}</td></tr>`).join('')}</table>`;
  } catch (e) {
    $('hallBody').innerHTML = `<p>${e instanceof OnlineError ? e.message : 'Something went wrong.'}</p>`;
  }
}

function signedOutCheck(e: unknown): void {
  if (e instanceof OnlineError && e.code === 'signed_out') {
    session = null;
    career = null;
    store.set('fnd.session.v1', null);
    renderOnlineBox();
  }
}

async function signIn(from: 'o' | 'sv' = 'o'): Promise<void> {
  const name = ($(`${from}Name`) as HTMLInputElement).value;
  const pin = ($(`${from}Pin`) as HTMLInputElement).value;
  try {
    const r = await online.enter(name, pin);
    career = null;
    session = { token: r.token, name: r.coach.name };
    store.set('fnd.session.v1', session);
    renderOnlineBox();
    renderSaves();
    void syncSaves();
  } catch (e) {
    if (from === 'sv') $('svMsg').textContent = e instanceof OnlineError ? e.message : 'Something went wrong.';
    else onlineMessage('oMsg', e);
  }
}

// ---- Permanent saves: a copy on the server under the coach name, and a file to keep. ----

/** The server save this browser last matched: whose it was and which revision. */
let cloud = store.get<{ name: string; rev: number; at: number } | null>('fnd.cloud.v1', null);
/** True when this browser holds changes the server has not been given. */
let unsaved = store.get<boolean>('fnd.unsaved.v1', true);
/** A save on the server that is not the one this browser last saw: the coach has to choose. */
let cloudOther: SaveMeta | null = null;
let cloudBusy = false;
let cloudTimer = 0;
let cloudError = '';
let askYes: (() => void) | null = null;
/** Counts changes, so one made while a save is on its way up is not mistaken for saved. */
let changeSeq = 0;

const contents = (): SaveContents => ({ dynasty: dynasty.active, plays: myPlays, defs: myDefs, book, games: cleanGames(store.get<unknown>('fnd.mybooks.v1', [])) });
const hasLocal = (): boolean => !!dynasty.active || myPlays.length + myDefs.length > 0;
const whenText = (at: number): string => new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const synced = (): boolean => !!session && !!cloud && cloud.name === session.name && !unsaved && !cloudOther;

savedChanged = () => {
  if (applyingSave) return;
  changeSeq++;
  unsaved = true;
  try { localStorage.setItem('fnd.unsaved.v1', 'true'); } catch { /* this visit only */ }
  if (!session || cloudOther) return;
  // A few saves in a row (a week of games, a run of edits) go up as one.
  window.clearTimeout(cloudTimer);
  cloudTimer = window.setTimeout(() => void pushSave(), turbo ? 150 : 2500);
};

function setCloud(meta: SaveMeta): void {
  cloud = { name: session!.name, rev: meta.rev, at: meta.at };
  unsaved = false;
  cloudOther = null;
  cloudError = '';
  store.set('fnd.cloud.v1', cloud);
  store.set('fnd.unsaved.v1', false);
}

function saveProblem(e: unknown): void {
  signedOutCheck(e);
  cloudError = e instanceof OnlineError ? e.message : 'Something went wrong.';
}

/** Sends this browser's save up. An older copy never overwrites a newer one unless the coach says so (`force`). */
async function pushSave(force = false): Promise<void> {
  if (!session || cloudBusy) return;
  cloudBusy = true;
  try {
    const file = makeSave(contents(), Date.now());
    const base = cloud && cloud.name === session.name ? cloud.rev : null;
    const seq = changeSeq;
    const r = await online.saveStore(session.token, file, file.label, base, force);
    if (r.conflict) cloudOther = r.save;
    else if (session) {
      setCloud(r.save);
      if (seq !== changeSeq) {
        // Something changed while that one was on its way: it goes up next.
        unsaved = true;
        store.set('fnd.unsaved.v1', true);
        window.clearTimeout(cloudTimer);
        cloudTimer = window.setTimeout(() => void pushSave(), 1200);
      }
    }
  } catch (e) {
    saveProblem(e);
  }
  cloudBusy = false;
  refreshSaves();
}

/** Writes a save into this browser and into the running game. */
function applySave(c: SaveContents): void {
  applyingSave = true;
  store.set('fnd.dynasty.v1', c.dynasty);
  store.set('fnd.plays.v1', c.plays);
  store.set('fnd.defs.v1', c.defs);
  store.set('fnd.book.v2', c.book);
  store.set('fnd.mybooks.v1', c.games);
  applyingSave = false;
  myPlays = c.plays;
  myDefs = c.defs;
  book = c.book;
  dynasty.reload();
  if (!$('setup').classList.contains('hidden')) {
    $('dynastyLine').textContent = dynasty.summary();
    $('dynastyName').textContent = dynasty.active ? 'Continue dynasty' : 'Dynasty';
    bookSummary();
  }
}

/** True on the title screen and the menus: the only places a save may be swapped in under the coach. */
const atFront = (): boolean => !net && (!$('title').classList.contains('hidden') || !$('setup').classList.contains('hidden'));

/** Brings the server save down over what is in this browser. */
async function pullSave(): Promise<void> {
  if (!session || cloudBusy || !atFront()) return;
  cloudBusy = true;
  try {
    const r = await online.saveLoad(session.token);
    const c = r.save ? readSave(r.data) : null;
    if (!r.save) cloudError = 'There is no save on the server yet.';
    else if (!c) cloudError = 'The save on the server could not be read by this version of the game.';
    else if (!atFront()) { /* The coach went into a game while it was on its way: it is fetched the next time he is at the menu. */ }
    else {
      applySave(c);
      setCloud(r.save);
    }
  } catch (e) {
    saveProblem(e);
  }
  cloudBusy = false;
  refreshSaves();
}

/** After signing in, or on opening the game signed in: works out whether to send, fetch, or ask. */
async function syncSaves(): Promise<void> {
  if (!session || cloudBusy) return;
  let meta: SaveMeta | null;
  try {
    meta = (await online.saveInfo(session.token)).save;
  } catch (e) {
    saveProblem(e);
    return refreshSaves();
  }
  if (!session) return;
  cloudError = '';
  const mine = !!cloud && cloud.name === session.name;
  if (!meta) {
    cloudOther = null;
    if (hasLocal()) await pushSave();
  } else if (mine && cloud!.rev === meta.rev) {
    cloudOther = null;
    if (unsaved) await pushSave();
  } else if (!hasLocal() || (mine && !unsaved)) {
    // Nothing here to lose: this browser is empty, or holds an untouched older copy of the same save.
    await pullSave();
  } else cloudOther = meta;
  refreshSaves();
}

function savesLine(): string {
  if (cloudOther) return 'The server has a different save from this browser. Open to choose which to keep.';
  if (!session) return hasLocal() ? 'Saved in this browser only. Sign in to keep it on the server too.' : 'Keep your dynasty and playbook safe, and take them to another device.';
  if (synced()) return `Saved to the server as ${session.name}, ${whenText(cloud!.at)}.`;
  return cloudError ? `Not saved to the server: ${cloudError}` : hasLocal() ? `Signed in as ${session.name}. Saving to the server.` : `Signed in as ${session.name}. Nothing to save yet.`;
}

function ask(text: string, yes: string, no: string, onYes: () => void): void {
  $('svAskText').textContent = text;
  $('svYes').textContent = yes;
  $('svNo').textContent = no;
  askYes = onYes;
  delete $('svNo').dataset.keep;
  $('svAsk').classList.remove('hidden');
}

function renderSaves(): void {
  $('svLocal').textContent = hasLocal() ? `${saveLabel(contents())}.` : 'Nothing yet. Start a dynasty or design a play and it is kept here as you go.';
  $('svOut').classList.toggle('hidden', !!session);
  $('svIn').classList.toggle('hidden', !session);
  $('svCloud').textContent = !session
    ? 'Sign in with a coach name and a four-digit PIN and your save is kept on the server every time it changes. Sign in with the same name on another device and it is there. The same name and PIN you use to play online.'
    : cloudOther ? `Signed in as ${session.name}. The server holds a different save: ${cloudOther.label}, saved ${whenText(cloudOther.at)}.`
      : synced() ? `Signed in as ${session.name}. Saved ${whenText(cloud!.at)}. It saves again by itself whenever something changes.`
        : cloudError ? `Signed in as ${session.name}. Not saved: ${cloudError}`
          : `Signed in as ${session.name}. ${hasLocal() ? 'Not saved to the server yet.' : 'Nothing to save yet.'}`;
  // While a choice is waiting, the two buttons in the question are the only way to send or fetch.
  ($('svPush') as HTMLButtonElement).disabled = !!cloudOther;
  ($('svPull') as HTMLButtonElement).disabled = !!cloudOther || !cloud;
  ($('svDown') as HTMLButtonElement).disabled = !hasLocal();
  if (cloudOther && !askYes) {
    ask(`Which one do you want to keep? The server: ${cloudOther.label}. This browser: ${saveLabel(contents())}. The other one is replaced.`, 'Use the server save', 'Keep this browser\u2019s', () => void pullSave());
    $('svNo').dataset.keep = '1';
  }
}

/** Redraws whatever is showing a save status. */
function refreshSaves(): void {
  if ($('setup').classList.contains('hidden')) return;
  if (setupPage === 'saves') renderSaves();
  if (setupPage === 'menu') $('savesLine').textContent = savesLine();
}

function closeAsk(): void {
  askYes = null;
  delete $('svNo').dataset.keep;
  $('svAsk').classList.add('hidden');
}

function downloadSave(): void {
  const file = makeSave(contents(), Date.now());
  const url = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = saveFileName(file.label);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('svMsg').textContent = `Downloaded ${a.download}. Keep it somewhere safe.`;
}

async function loadSaveFile(f: File): Promise<void> {
  let c: SaveContents | null = null;
  try {
    if (f.size <= 3_000_000) c = readSave(JSON.parse(await f.text()));
  } catch { /* not a save */ }
  if (!c) {
    $('svMsg').textContent = 'That file is not a Friday Night Dynasty save.';
    return;
  }
  const loaded = c;
  const use = (): void => {
    applySave(loaded);
    // The file is now the save: it goes up over whatever the server had.
    unsaved = true;
    store.set('fnd.unsaved.v1', true);
    cloudOther = null;
    $('svMsg').textContent = `Loaded: ${saveLabel(loaded)}.`;
    if (session) void pushSave(true);
    renderSaves();
  };
  if (hasLocal()) ask(`The file holds: ${saveLabel(loaded)}. Loading it replaces what is in this browser${session ? ' and on the server' : ''}: ${saveLabel(contents())}.`, 'Load the file', 'Cancel', use);
  else use();
}

async function joinByPin(): Promise<void> {
  if (!session) return;
  try {
    openLobby((await online.join(session.token, ($('oJoinPin') as HTMLInputElement).value.trim(), book, myPlays, myDefs, 0, myPick)).room);
  } catch (e) {
    signedOutCheck(e);
    onlineMessage('oMsg', e);
  }
}

function openLobby(view: RoomView): void {
  stopOnline();
  net = { token: session!.token, pin: view.pin, view, queue: [...view.log], received: view.logSize, timer: 0, busy: false, sync: 'ok' };
  net.timer = window.setInterval(() => void poll(), turbo ? 120 : 1000);
  $('lobbyMsg').textContent = '';
  renderVoice();
  if (view.state === 'lobby') {
    show('lobby');
    renderLobby();
  } else enterOnlineGame();
}

function stopOnline(): void {
  voice.leave();
  if (!net) return;
  window.clearInterval(net.timer);
  net = null;
  renderVoice();
}

function renderLobby(): void {
  if (!net) return;
  const v = net.view;
  const lobbyTeams = v.league ? leagueTeams(v.league) : matchupTeams(v.seed, v.picks);
  $('lobbyPin').textContent = v.pin;
  $('lobbySetup').textContent = setupLine(cleanSetup(v.setup));
  $('lobbySeats').innerHTML = lobbyTeams.map((t, i) => `<div class="team-card seat${i === v.you ? ' me' : ''}"><div class="swatch" style="background:linear-gradient(90deg, ${css(t.colors.jersey)} 0 60%, ${css(t.colors.trim)} 60% 80%, ${css(t.colors.helmet)} 80%)"></div><div class="nm">${t.name} ${t.mascot}</div><div class="coach${v.coaches[i] ? '' : ' empty'}">${v.coaches[i] ? `${v.coaches[i]}${i === v.you ? ' (you)' : ''}` : 'Waiting for a coach…'}</div></div>`).join('');
  const ready = !!v.coaches[0] && !!v.coaches[1];
  const start = $('lobbyStart') as HTMLButtonElement;
  start.classList.toggle('hidden', !v.isHost || !!v.league);
  start.disabled = !ready;
  start.style.opacity = ready ? '1' : '0.4';
  $('lobbyHelp').textContent = v.league
    ? 'League game. It starts as soon as the other coach sits down: you both have to be here.'
    : v.isHost
    ? (ready ? 'Both coaches are here. Start when you are ready.' : 'Tell the other coach to sign in, type this PIN and press Join.')
    : 'You are in. Waiting for the host to start the game.';
}

/** Every reply carries the room, so every reply is also a poll. */
async function netRequest(fn: () => Promise<{ room: RoomView }>): Promise<boolean> {
  if (!net) return false;
  const mine = net;
  try {
    const r = await fn();
    if (net !== mine) return false;
    takeView(r.room);
    return true;
  } catch (e) {
    if (net !== mine) return false;
    if (e instanceof OnlineError && e.code === 'stale') return false;
    if (mode === 'menu') onlineMessage('lobbyMsg', e);
    else if (e instanceof OnlineError && e.code !== 'offline') console.warn('online', e.code, e.message);
    return false;
  }
}

async function poll(): Promise<void> {
  if (!net || net.busy) return;
  net.busy = true;
  const mine = net;
  await netRequest(() => online.game(mine.token, mine.pin, mine.received));
  mine.busy = false;
}

function takeView(view: RoomView): void {
  if (!net) return;
  const was = net.view.state;
  // Two replies can overlap; only take the entries that continue from what this browser already has.
  const start = view.logSize - view.log.length;
  if (start <= net.received && view.logSize > net.received) {
    const fresh = view.log.slice(net.received - start);
    net.queue.push(...fresh);
    net.received += fresh.length;
  }
  // Both coaches asked to play again: the room has started a new game. Start over from its first call.
  if (view.seed !== net.view.seed && view.state === 'playing') {
    net.view = view;
    net.queue = [...view.log];
    net.received = view.logSize;
    net.sync = 'ok';
    return enterOnlineGame();
  }
  // An older reply must not replace a newer picture of the room.
  if (view.logSize >= net.view.logSize) net.view = view;
  if (mode === 'final') showRematch();
  renderVoice();
  if (net.view.state === 'lobby') return renderLobby();
  if (was === 'lobby' || mode === 'menu') return enterOnlineGame();
  if (mode === 'choose' || mode === 'wait') {
    clockLeft = Math.max(0, net.view.deadlineInMs);
    updateBug();
    pump();
  }
}

/** Builds the local copy of the game. A game already under way is caught up without animation. */
function enterOnlineGame(): void {
  if (!net) return;
  const v = net.view;
  unlockAudio();
  seed = v.seed;
  teams = v.league ? leagueTeams(v.league) : matchupTeams(seed, v.picks);
  user = v.you;
  coach = new AutoCoach(seed, [v.plan, v.plan]);
  const catchUp = net.queue.length > 1 ? net.queue.splice(0, net.queue.length) : [];
  tallyMode = v.league ? 'league' : 'online';
  tallyCalled = catchUp.length > 0;
  if (!catchUp.length) tally(`start_${tallyMode}`);
  game = replayGame(seed, teams, catchUp, { books: v.books, plays: v.designs.plays, defenses: v.designs.defenses, setup: cleanSetup(v.setup), receiver: v.receiver ?? undefined });
  showWeather();
  startAtmosphere();
  lastQuarter = game.state.quarter;
  kick = null;
  viewSim = null;
  frontId = DEFENSE_FRONTS[0].id;
  scene.setTeams(teams);
  show('game');
  setStatic();
  scene.snapCamera(spot.x);
  updateBug();
  $('banner').className = '';
  $('banner').innerHTML = `${v.coaches[0] ?? ''} (${teams[0].abbr}) against ${v.coaches[1] ?? ''} (${teams[1].abbr})<small>${catchUp.length ? '' : `${teams[tossWinner(seed)].name} won the coin toss. `}You are coaching the ${teams[user].name} ${teams[user].mascot}. Game PIN ${v.pin}.</small>`;
  $('banner').classList.remove('hidden');
  setPanelWaiting(catchUp.length ? 'Rejoining the game' : 'Kickoff');
  timer = catchUp.length ? 1800 : 3000;
  mode = 'post';
}

/** Between plays online: show what the server has resolved, or ask for this sideline's call. */
function onlineNext(): void {
  if (!net) return;
  updateBug();
  setStatic();
  wantTimeout = false;
  wantHurry = false;
  wantBlock = false;
  stAuto = true;
  if (offTab === '@st') offTab = FORMATIONS[0].id;
  mode = 'wait';
  if (net.queue.length) return pump();
  showOnlinePanel();
}

function showOnlinePanel(): void {
  if (!net || game.state.phase === 'final') return;
  const v = net.view;
  if (v.turn !== localTurn()) {
    setPanelWaiting('Waiting for the server');
    return;
  }
  // The toss winner chose to kick: the opening kickoff goes the other way.
  if (v.receiver !== null && v.turn === 0 && game.state.openingReceiver !== v.receiver) {
    game = replayGame(seed, teams, game.log, { books: v.books, plays: v.designs.plays, defenses: v.designs.defenses, setup: cleanSetup(v.setup), receiver: v.receiver });
    setStatic();
    updateBug();
  }
  if (v.toss && v.toss.msLeft > 0) {
    clockOn = true;
    clockLeft = v.toss.msLeft;
    if (v.toss.winner !== user) {
      mode = 'wait';
      setPanelWaiting(`${teams[v.toss.winner].name} won the toss and is choosing`);
      return;
    }
    mode = 'choose';
    showPlayClock();
    $('prompt').textContent = 'You won the toss';
    $('panel').innerHTML = '<div class="wide"><button class="act" data-act="toss:receive">Receive <kbd>[1]</kbd><small>Your offense starts the game.</small></button><button class="act" data-act="toss:kick">Kick off <kbd>[2]</kbd><small>Defense first. You get the ball after halftime.</small></button></div>';
    const choose = (kick: boolean): void => { mode = 'wait'; setPanelWaiting('Kickoff'); if (net) void netRequest(() => online.toss(net!.token, net!.pin, kick, net!.received)); };
    bind({ 'toss:receive': () => choose(false), 'toss:kick': () => choose(true) }, (k) => (k === '1' ? 'toss:receive' : k === '2' ? 'toss:kick' : null));
    return;
  }
  clockOn = true;
  clockLeft = Math.max(0, v.deadlineInMs);
  if (v.line) {
    const mine = v.mine as OffDecision | null;
    if (game.state.possession === user && mine && 'kind' in mine && mine.kind === 'play' && v.line.front !== null) {
      const lib = v.line.front === CUSTOM_FRONT ? null : frontById(v.line.front);
      showLinePanel(mine.playId, lib ? lib.name : 'a defense of their own design', lib ? lib.desc : '', lib, (to) => void sendCall((to ? { kind: 'audible', playId: to } : { kind: 'snap' }) as unknown as OffDecision, to ? 'Audible called. Here comes the snap…' : 'Here comes the snap…'));
    } else {
      mode = 'wait';
      setPanelWaiting(game.state.possession === user ? 'Here comes the snap…' : 'The offense is at the line…');
    }
    return;
  }
  if (v.mine) {
    mode = 'wait';
    setPanelWaiting('Your call is in. Waiting for the other sideline…');
    return;
  }
  if (game.state.phase === 'kickoff') {
    if (game.state.kicking === user) showKickPanel();
    else {
      mode = 'wait';
      setPanelWaiting('The other coach is calling the kickoff');
    }
    return;
  }
  if (game.state.possession === user) showOffensePanel();
  else showDefensePanel();
}

async function sendCall(call: OffDecision | DefDecision, waiting = 'Your call is in. Waiting for the other sideline…'): Promise<void> {
  if (!net) return;
  const mine = net;
  mode = 'wait';
  keyHandler = null;
  $('pclock').classList.add('hidden');
  setPanelWaiting(waiting);
  const ok = await netRequest(() => online.call(mine.token, mine.pin, localTurn(), call, mine.received));
  // A refused call (the clock ran out first, say) simply leaves the server's result to arrive by polling.
  if (!ok && net === mine && mode === 'wait' && !mine.queue.length && mine.view.turn === localTurn() && !mine.view.mine) showOnlinePanel();
}

/** Applies what the server has resolved. Sideline changes apply at once; a play is shown, then the next waits its turn. */
function pump(): void {
  if (!net || (mode !== 'choose' && mode !== 'wait')) return;
  while (net.queue.length) {
    const entry = net.queue.shift()!;
    if ('manage' in entry) {
      game.manage(entry.manage);
      if (sidelineOpen) renderSideline();
      continue;
    }
    closeSideline();
    $('banner').classList.add('hidden');
    $('calls').classList.add('hidden');
    if (game.state.phase === 'kickoff') {
      setStatic();
      runKickoff(entry.off);
    } else {
      commit(entry.off!, entry.def!);
    }
    checkSync();
    return;
  }
  if (mode === 'wait' && game.state.phase !== 'final' && $('panel').querySelector('[data-act]') === null) showOnlinePanel();
  // The time to choose after the toss ran out, or the other coach kicked: move on.
  if (mode === 'choose' && !net.view.toss && $('panel').querySelector('[data-act^="toss:"]') !== null) showOnlinePanel();
}

/** Once this browser has everything the server has resolved, the two must agree exactly. */
function checkSync(): void {
  if (!net || net.queue.length || game.log.length !== net.view.logSize) return;
  // The play just begun is still being drawn here, so compare a finished copy built from the same log.
  const probe = replayGame(seed, teams, game.log, { books: net.view.books, plays: net.view.designs.plays, defenses: net.view.designs.defenses, setup: cleanSetup(net.view.setup), receiver: net.view.receiver ?? undefined });
  if (gameHash(probe) !== net.view.hash) {
    net.sync = 'bad';
    console.error('out of sync with the server', gameHash(probe), net.view.hash);
  }
}

// ------------------------------------------------------------------- voice

/** Voice chat buttons and status line, in the lobby and during the game. Audio goes browser to browser. */
function renderVoice(): void {
  const on = voice.state === 'on';
  const them = net ? (net.view.you === 0 ? 1 : 0) : 0;
  const name = net?.view.coaches[them] ?? 'the other coach';
  const peer = net ? voice.peerState(String(them)) : null;
  let text = '';
  let tone = '';
  if (voice.state === 'asking') text = 'Allow the microphone to talk.';
  else if (voice.state === 'blocked') { text = 'The microphone is blocked. Allow it in your browser settings to talk.'; tone = 'bad'; }
  else if (voice.state === 'unsupported') { text = 'This browser cannot do voice chat here.'; tone = 'bad'; }
  else if (on && peer === 'connected') { text = `Voice on: talking with ${name}${voice.micMuted ? ' (your mic is muted)' : ''}.`; tone = 'good'; }
  else if (on && peer === 'failed') { text = `Voice on, but the call to ${name} cannot get through. Some networks block direct calls. Still trying.`; tone = 'bad'; }
  else if (on && peer === 'connecting') text = `Voice on: connecting to ${name}\u2026`;
  else if (on) text = `Voice on: waiting for ${name} to turn voice on.`;
  else if (net?.view.voice[them]) text = `${name} has voice on. Press Voice chat to talk.`;
  for (const [btn, mic, line] of [['voiceBtn', 'micBtn', 'voiceState'], ['lobbyVoice', 'lobbyMic', 'lobbyVoiceState']] as const) {
    $(btn).classList.toggle('hidden', !net);
    $(btn).textContent = on ? 'Leave voice' : 'Voice chat';
    $(btn).classList.toggle('live', on);
    $(mic).classList.toggle('hidden', !net || !on);
    $(mic).textContent = voice.micMuted ? 'Unmute mic' : 'Mute mic';
    $(line).textContent = net ? text : '';
    $(line).className = `voice-state ${tone}`;
  }
}

function toggleVoice(): void {
  if (!net) return;
  if (voice.state === 'on' || voice.state === 'asking') voice.leave();
  else void voice.join(net.token, net.pin, String(net.view.you));
}

voice.onChange(renderVoice);

// ---------------------------------------------------------------- wiring

($('titleArt') as HTMLImageElement).src = titleUrl;
($('setupLogo') as HTMLImageElement).src = logoUrl;
($('menuArt') as HTMLImageElement).src = menuArtUrl;
$('mainMenu').style.setProperty('--title-art', `url(${menuWideUrl})`);
// Pixel faces for the menu, carried inside the page like everything else.
for (const [family, url, weight] of [['Press Start 2P', pressStartUrl, '400'], ['Jersey 15', jerseyUrl, '400']] as const) {
  try { void new FontFace(family, `url(${url}) format('woff2')`, { weight }).load().then((f) => document.fonts.add(f)); } catch { /* the fallback face is fine */ }
}
$('version').textContent = `v${devnotes.notes[0].version} · ${devnotes.notes[0].title}`;
$('title').addEventListener('click', () => { tally('open'); showSetup(true, 'menu'); followInvite(); });
$('goExhibition').addEventListener('click', () => { sfx.select(); setupGo('exhibition'); });
$('goOnline').addEventListener('click', () => { sfx.select(); setupGo('online'); });
$('setup').querySelectorAll<HTMLElement>('[data-menu]').forEach((el) => el.addEventListener('click', () => setupGo('menu')));
/** On the final screen of a game against a friend: who has asked to play again. */
function showRematch(): void {
  if (!net || net.view.league) return;
  const [mine, theirs] = [net.view.again[user], net.view.again[other(user)]];
  ($('rematch') as HTMLButtonElement).disabled = mine;
  $('rematch').textContent = mine ? 'Waiting for the other coach' : 'Play again';
  $('finalMsg').textContent = theirs && !mine ? 'The other coach wants to play again.' : mine && !theirs ? 'Asked. The game starts when the other coach agrees.' : '';
}
$('rematch').addEventListener('click', () => {
  if (!net) return;
  const mine = net;
  ($('rematch') as HTMLButtonElement).disabled = true;
  void netRequest(() => online.rematch(mine.token, mine.pin));
});

/** Shares the final score through the phone's share sheet, or copies it where there is none. */
$('shareBtn').addEventListener('click', () => {
  const s = game.state;
  const [w, l] = s.score[0] >= s.score[1] ? [0, 1] as const : [1, 0] as const;
  const text = `${teams[w].name} ${s.score[w]}, ${teams[l].name} ${s.score[l]}${s.quarter > 4 ? ' in overtime' : ''}. I coached the ${teams[user].name} ${teams[user].mascot} in Friday Night Dynasty.`;
  const url = 'https://tinymana.github.io/fridaynightdynasty/';
  const done = (msg: string): void => { $('finalMsg').textContent = msg; };
  if (typeof navigator.share === 'function') {
    navigator.share({ title: 'Friday Night Dynasty', text, url }).catch(() => undefined);
  } else if (navigator.clipboard) {
    navigator.clipboard.writeText(`${text} ${url}`).then(() => done('Copied. Paste it anywhere.'), () => done(`${text} ${url}`));
  } else done(`${text} ${url}`);
});

$('again').addEventListener('click', () => {
  if (leagueReturn && session) {
    const code = leagueReturn;
    leagueReturn = null;
    stopOnline();
    mode = 'menu';
    show('shared');
    void shared.open(code);
    return;
  }
  if (!dynastyGame) return showSetup();
  dynastyGame = null;
  mode = 'menu';
  $('dynasty').classList.remove('ro');
  dynasty.render();
  show('dynasty');
});
$('dynastyBtn').addEventListener('click', () => {
  unlockAudio();
  $('dynasty').classList.remove('ro');
  dynasty.render();
  show('dynasty');
});
$('editBook').addEventListener('click', showBookScreen);
$('bookReset').addEventListener('click', () => { bookDraft = [...DEFAULT_BOOK]; renderBook(); });
$('bookSave').addEventListener('click', () => {
  if (validateBook(bookDraft, myPlays) !== null) return;
  book = [...bookDraft];
  store.set('fnd.book.v2', book);
  showSetup(false);
});
function setClock(on: boolean): void {
  useClock = on;
  store.set('fnd.clock.v1', useClock);
  ($('clockToggle') as HTMLInputElement).checked = on;
}
$('clockToggle').addEventListener('change', (ev) => setClock((ev.target as HTMLInputElement).checked));
$('oEnter').addEventListener('click', () => void signIn());
$('goSaves').addEventListener('click', () => { sfx.select(); $('svMsg').textContent = ''; setupGo('saves'); });
$('svEnter').addEventListener('click', () => void signIn('sv'));
$('svPin').addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter') void signIn('sv'); });
$('svPush').addEventListener('click', () => { $('svMsg').textContent = ''; void pushSave(); });
$('svPull').addEventListener('click', () => {
  $('svMsg').textContent = '';
  if (hasLocal() && unsaved) ask(`Loading the server save replaces what is in this browser: ${saveLabel(contents())}.`, 'Load the server save', 'Cancel', () => void pullSave());
  else void pullSave();
});
$('svYes').addEventListener('click', () => { const go = askYes; closeAsk(); go?.(); });
$('svNo').addEventListener('click', () => {
  // Turning down the server's save in a conflict means this browser's goes up over it.
  const keepMine = $('svNo').dataset.keep === '1';
  closeAsk();
  if (keepMine) { cloudOther = null; void pushSave(true); }
});
$('svSignOut').addEventListener('click', () => { closeAsk(); $('oOut').click(); renderSaves(); });
$('svDown').addEventListener('click', downloadSave);
$('svUp').addEventListener('click', () => ($('svFile') as HTMLInputElement).click());
$('svFile').addEventListener('change', () => {
  const input = $('svFile') as HTMLInputElement;
  const f = input.files?.[0];
  input.value = '';
  if (f) void loadSaveFile(f);
});
if (session) void syncSaves();
$('oPin').addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter') void signIn(); });
const quarterPick = $('quarterPick') as HTMLSelectElement;
const weatherPick = $('weatherPick') as HTMLSelectElement;
quarterPick.innerHTML = quarterOptions();
weatherPick.innerHTML = WEATHERS.map((w) => `<option value="${w}">${WEATHER[w].name}</option>`).join('');
const showSetupPicks = (): void => {
  quarterPick.value = String(setup.quarterMinutes);
  weatherPick.value = setup.weather;
  $('weatherNote').textContent = `${WEATHER[setup.weather].desc}${setup.weather === 'clear' ? '' : ` ${WEATHER[setup.weather].advice}`}`;
};
const readSetupPicks = (): void => {
  setup = cleanSetup({ quarterMinutes: Number(quarterPick.value), weather: weatherPick.value });
  store.set('fnd.setup.v1', setup);
  showSetupPicks();
};
quarterPick.addEventListener('change', readSetupPicks);
weatherPick.addEventListener('change', readSetupPicks);
showSetupPicks();
$('lgNew').addEventListener('click', () => {
  if (!session) return;
  show('shared');
  shared.openNew();
});
const openLeague = (code: string): void => {
  if (!session || !/^[A-Za-z]{5}$/.test(code)) {
    $('oMsg').textContent = 'A league code is five letters.';
    return;
  }
  $('oMsg').textContent = '';
  show('shared');
  void shared.open(code.toUpperCase());
};
$('lgJoin').addEventListener('click', () => openLeague(($('lgCode') as HTMLInputElement).value.trim()));
$('lgMine').addEventListener('click', () => openLeague(store.get<string | null>('fnd.league.v1', null) ?? ''));
renderLeagueRow();
for (const id of ['hallBtn', 'hallBtn2']) $(id).addEventListener('click', () => void showHall());
$('hallBack').addEventListener('click', () => showSetup(false));
$('oOut').addEventListener('click', () => { session = null; career = null; cloudOther = null; cloudError = ''; store.set('fnd.session.v1', null); renderOnlineBox(); });
$('oJoin').addEventListener('click', () => void joinByPin());
$('oHost').addEventListener('click', () => void hostGame());
$('oJoinPin').addEventListener('keydown', (ev) => { if ((ev as KeyboardEvent).key === 'Enter') void joinByPin(); });
$('lobbyStart').addEventListener('click', () => { if (net) void netRequest(() => online.start(net!.token, net!.pin)); });
$('lobbyLeave').addEventListener('click', () => {
  if (net) void online.leave(net.token, net.pin).catch(() => undefined);
  showSetup(false);
});
for (const id of ['voiceBtn', 'lobbyVoice']) $(id).addEventListener('click', toggleVoice);
for (const id of ['micBtn', 'lobbyMic']) $(id).addEventListener('click', () => voice.toggleMic());
$('sidelineBtn').addEventListener('click', openSideline);
$('slClose').addEventListener('click', closeSideline);
$('menuBtn').addEventListener('click', openPause);
$('pmClose').addEventListener('click', closePause);
document.querySelectorAll<HTMLElement>('[data-talk]').forEach((el) => el.addEventListener('click', () => setTalk(Number(el.dataset.talk))));
setTalk(talk);
$('paTest').addEventListener('click', () => { testAnnouncer(); showPaInfo(); window.setTimeout(showPaInfo, 1500); window.setTimeout(showPaInfo, 4000); });
$('pause').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget) closePause(); });
$('peekBtn').addEventListener('click', () => { peeking = !peeking; syncSheet(); });
$('sheetBtn').addEventListener('click', () => { sheetOver = !sheetOver; store.set('fnd.sheet.v1', sheetOver); peeking = false; syncSheet(); });
new MutationObserver(syncSheet).observe($('panel'), { childList: true });
// A tap on the field skips a slow-motion replay.
$('stage').addEventListener('click', () => { if (mode === 'replay' && slowReplay) endSlowReplay(); });
window.addEventListener('resize', () => { if (!$('game').classList.contains('sheet')) syncSheet(); });
document.querySelectorAll<HTMLElement>('[data-speed]').forEach((el) => el.addEventListener('click', () => {
  speed = Number(el.dataset.speed);
  // The bar says so when plays are not being watched at normal speed: at Skip the announcer and the crowd are silent.
  $('menuBtn').textContent = speed === 1 ? 'Menu' : speed === 0 ? 'Menu · Skip' : 'Menu · Fast';
  document.querySelectorAll('[data-speed]').forEach((x) => x.classList.toggle('on', x === el));
}));
let muted = store.get<boolean>('fnd.mute.v1', false);
function setSound(on: boolean): void {
  muted = !on;
  store.set('fnd.mute.v1', muted);
  setMuted(muted);
  refreshAtmosphere();
  if (muted) music.stop(); else if (mode === 'menu') music.start(); else if (!$('game').classList.contains('hidden')) ambience.start();
  $('mute').textContent = muted ? 'Sound off' : 'Sound on';
}
setMuted(muted);
$('mute').textContent = muted ? 'Sound off' : 'Sound on';
$('mute').addEventListener('click', () => setSound(muted));
/** The close view of the field. On by default on a phone, where the whole view is too small to follow. */
let closeView = store.get<boolean | null>('fnd.close.v1', null) ?? (typeof matchMedia === 'function' && matchMedia('(max-width: 600px)').matches);
function showCloseView(): void {
  scene.setClose(closeView);
  $('zoomBtn').textContent = closeView ? 'Close view' : 'Wide view';
  $('zoomBtn').setAttribute('aria-pressed', String(closeView));
}
function setCloseView(on: boolean): void {
  closeView = on;
  store.set('fnd.close.v1', closeView);
  showCloseView();
}
$('zoomBtn').addEventListener('click', () => setCloseView(!closeView));
showCloseView();
$('tipsToggle').addEventListener('change', (ev) => setTips((ev.target as HTMLInputElement).checked));
$('levelPick').addEventListener('change', (ev) => setLevel((ev.target as HTMLSelectElement).value));
let paOn = true;
try { paOn = localStorage.getItem('fnd.pa') !== 'off'; } catch { /* private mode */ }
const showPa = (): void => {
  setPa(paOn);
  $('pa').textContent = `Announcer ${paOn ? 'on' : 'off'}`;
  $('pa').classList.toggle('on', paOn);
};
showPa();
function setAnnouncer(on: boolean): void {
  paOn = on;
  try { localStorage.setItem('fnd.pa', paOn ? 'on' : 'off'); } catch { /* private mode */ }
  showPa();
}
$('pa').addEventListener('click', () => setAnnouncer(!paOn));

/** The mixer: four sliders, in the game menu and on the settings page. They are the same four volumes in both places. */
const MIX_ROWS: readonly [Bus, string, string][] = [
  ['crowd', 'Crowd', 'The stands: the murmur during a game, cheers, chants and the band.'],
  ['fx', 'Effects', 'The whistle, the hits and the buttons.'],
  ['pa', 'Announcer', 'The stadium voice.'],
  ['music', 'Music', 'The theme on the menus.'],
];
const savedMix = store.get<Partial<Record<Bus, number>>>('fnd.mix.v1', {});
for (const [b] of MIX_ROWS) { const v = savedMix[b]; if (typeof v === 'number' && v >= 0 && v <= 1) setMixLevel(b, v); }
function mixerHtml(): string {
  return MIX_ROWS.map(([b, name, note]) => `<label class="mix-row"><b>${name}</b><input type="range" min="0" max="100" step="5" value="${Math.round(levelOf(b) * 100)}" data-mix="${b}" aria-label="${name} volume"><output>${Math.round(levelOf(b) * 100)}</output><small>${note}</small></label>`).join('')
    + '<button class="seg" data-mix-reset>Reset volumes</button>';
}
function bindMixer(root: HTMLElement): void {
  root.querySelectorAll<HTMLInputElement>('[data-mix]').forEach((el) => {
    el.addEventListener('input', () => {
      const b = el.dataset.mix as Bus;
      setMixLevel(b, Number(el.value) / 100);
      (el.nextElementSibling as HTMLElement).textContent = el.value;
      store.set('fnd.mix.v1', Object.fromEntries(MIX_ROWS.map(([k]) => [k, levelOf(k)])));
    });
    // A sound to judge the new level by.
    el.addEventListener('change', () => { const b = el.dataset.mix; if (b === 'fx') sfx.select(); else if (b === 'crowd') crowd.letsGo(); });
  });
  root.querySelector('[data-mix-reset]')?.addEventListener('click', () => {
    for (const [b] of MIX_ROWS) setMixLevel(b, MIX_DEFAULT[b]);
    store.set('fnd.mix.v1', {});
    root.innerHTML = mixerHtml();
    bindMixer(root);
  });
}
function showMixer(id: string): void {
  const root = $(id);
  root.innerHTML = mixerHtml();
  bindMixer(root);
}

/** Every setting in one place. Each row is the same switch that lives elsewhere in the game, so changing it here changes it there. */
function renderSettings(): void {
  const sw = (id: string, on: boolean): string => `<div class="opts" role="group"><button class="seg${on ? ' on' : ''}" data-set="${id}:1" aria-pressed="${on}">On</button><button class="seg${on ? '' : ' on'}" data-set="${id}:0" aria-pressed="${!on}">Off</button></div>`;
  const row = (name: string, control: string, note: string): string => `<div class="set-row"><b>${name}</b>${control}<small>${note}</small></div>`;
  $('settingsBody').innerHTML = row('Sound', sw('sound', !muted), 'Everything you hear. Off silences the music and the announcer too.')
    + row('Music', sw('music', musicWanted), 'The theme on the menus. It stops for a game.')
    + '<div class="set-row mixer"><b>Volumes</b><div id="setMixer" class="mix"></div></div>'
    + row('Announcer', sw('pa', paOn), 'The stadium voice that calls the big plays.')
    + row('Vibration', sw('buzz', buzzOn), 'A buzz on touchdowns, turnovers and sacks. Android phones only.')
    + row('Cut-in scenes', sw('cutins', showCutins), 'The full-screen pictures on big plays and at the breaks.')
    + row('Broadcast', sw('broadcast', broadcastOn), 'Slow-motion replays of touchdowns and turnovers, the player\'s line for the night after a big play, and a drive summary after a score.')
    + row('Reduce motion', sw('calm', calm), 'No falling flags, crowd pictures or pop-in animations. Starts from your device setting.')
    + row('Close view', sw('close', closeView), 'Shows the field nearer and follows the ball. Best on a phone.')
    + row('Play clock', sw('clock', useClock), 'Twenty seconds to call each play. When it runs out your assistant calls it.')
    + row('Coaching tips', sw('tips', tipsOn), 'A short note the first time each kind of decision comes up. Turning them on starts them over.')
    + row('Play counts', sw('tally', tallyOn), 'Sends an anonymous count when you open the game and when a game starts or ends, so we can see what gets played. Nothing about you or your device is sent.')
    + row('Their coach', `<select id="setLevel" aria-label="How well the other coach calls the game">${levelOptions()}</select>`, 'How well the AI coach on the other sideline calls a game. It never changes what his players can do.');
  const apply: Record<string, (on: boolean) => void> = {
    sound: setSound, pa: setAnnouncer, close: setCloseView, clock: setClock, tips: setTips,
    buzz: (on) => { buzzOn = on; store.set('fnd.buzz.v1', on); if (on) { try { navigator.vibrate?.(60); } catch { /* not allowed here */ } } },
    cutins: (on) => { showCutins = on; store.set('fnd.cutins.v1', on); },
    broadcast: (on) => { broadcastOn = on; store.set('fnd.broadcast.v1', on); },
    tally: (on) => { tallyOn = on; store.set('fnd.tally.v1', on); },
    music: (on) => { musicWanted = on; store.set('fnd.music.v1', on); music.setOn(on); if (on) music.start(); },
    calm: (on) => { calm = on; store.set('fnd.calm.v1', on); document.documentElement.classList.toggle('calm', on); },
  };
  $('settingsBody').querySelectorAll<HTMLElement>('[data-set]').forEach((el) => el.addEventListener('click', () => {
    const [id, v] = el.dataset.set!.split(':');
    apply[id]?.(v === '1');
    sfx.select();
    renderSettings();
  }));
  $('setLevel').addEventListener('change', (ev) => setLevel((ev.target as HTMLSelectElement).value));
  showMixer('setMixer');
}
$('goSettings').addEventListener('click', () => { sfx.select(); setupGo('settings'); });
$('goHelp').addEventListener('click', () => { sfx.select(); setupGo('help'); });

/** The address that opens the game straight at a friend's game or league. */
function inviteUrl(kind: 'join' | 'league', code: string): string {
  const base = location.protocol.startsWith('http') ? `${location.origin}${location.pathname}` : 'https://tinymana.github.io/fridaynightdynasty/play/index.html';
  return `${base}?${kind}=${encodeURIComponent(code)}`;
}
/** Shares a link through the phone's share sheet, or copies it. Says what happened in `where`. */
function shareLink(text: string, url: string, where: HTMLElement): void {
  if (typeof navigator.share === 'function') navigator.share({ title: 'Friday Night Dynasty', text, url }).catch(() => undefined);
  else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => { where.textContent = 'Link copied. Send it to your friend.'; }, () => { where.textContent = url; });
  else where.textContent = url;
}
$('lobbyInvite').addEventListener('click', () => { if (net) shareLink(`Play me at Friday Night Dynasty. Game PIN ${net.pin}.`, inviteUrl('join', net.pin), $('lobbyMsg')); });

/** An invite link was followed: the game PIN or league code it carried, until it has been shown on the online page. */
let invite: { kind: 'join' | 'league'; code: string } | null = ((): { kind: 'join' | 'league'; code: string } | null => {
  try {
    const q = new URLSearchParams(location.search);
    const join = q.get('join');
    const league = q.get('league');
    if (join && /^[0-9]{5}$/.test(join)) return { kind: 'join', code: join };
    if (league && /^[A-Za-z0-9]{5}$/.test(league)) return { kind: 'league', code: league.toUpperCase() };
  } catch { /* no address to read */ }
  return null;
})();
/** Takes a coach who followed an invite link to the online page with the PIN or code filled in. */
function followInvite(): boolean {
  if (!invite) return false;
  const inv = invite;
  invite = null;
  setupGo('online');
  renderOnlineBox();
  if (inv.kind === 'join') ($('oJoinPin') as HTMLInputElement).value = inv.code;
  else ($('lgCode') as HTMLInputElement).value = inv.code;
  const what = inv.kind === 'join' ? `game ${inv.code}` : `league ${inv.code}`;
  $('oMsg').textContent = session ? `You were invited to ${what}. Press ${inv.kind === 'join' ? 'Join a game' : 'Open league'}.` : `You were invited to ${what}. Sign in first, then press ${inv.kind === 'join' ? 'Join a game' : 'Open league'}.`;
  return true;
}
window.addEventListener('keydown', (ev) => {
  if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const k = ev.key.toLowerCase();
  if (!$('title').classList.contains('hidden')) {
    if (k === 'enter' || k === ' ') {
      ev.preventDefault();
      showSetup(true, 'menu');
    }
    return;
  }
  if (!$('setup').classList.contains('hidden')) {
    const typing = ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement;
    if (k === 'escape' && setupPage !== 'menu') setupGo('menu');
    else if (setupPage === 'menu' && !typing && k >= '1' && k <= '6') ($('mainMenu').querySelectorAll('.mi')[Number(k) - 1] as HTMLElement).click();
    return;
  }
  if ($('game').classList.contains('hidden')) return;
  if (k === 'escape' && sidelineOpen) return closeSideline();
  if (k === 'escape' && game && mode !== 'menu') return pauseOpen ? closePause() : openPause();
  if (pauseOpen) return;
  if (k === 's') return sidelineOpen ? closeSideline() : openSideline();
  if (mode === 'choose' && keyHandler && !sidelineOpen) {
    // Space is a call here, not a page scroll or a press of whatever button has the focus.
    if (k === ' ') ev.preventDefault();
    keyHandler(k);
  }
});

/** Debug hooks used by the browser checks. */
window.addEventListener('pointerdown', () => hideCardTip(), true);
loadRecordedPa();
// Tap a letter grade to see the number behind it; tap again for the letter. A mouse shows it on hover.
document.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement | null)?.closest?.('.gr') as HTMLElement | null;
  if (!el || !el.dataset.n || el.closest('.gr-key')) return;
  const showing = el.dataset.g !== undefined;
  if (showing) { el.textContent = el.dataset.g ?? ''; delete el.dataset.g; } else { el.dataset.g = el.textContent ?? ''; el.textContent = el.dataset.n; }
});
// Keep the game on the device so it opens without a connection. Only where it is served from the website.
if (location.protocol === 'https:' && location.hostname.endsWith('github.io')) {
  // The home-screen details live beside the website, so they are only linked there.
  for (const [rel, href] of [['manifest', '../manifest.webmanifest'], ['apple-touch-icon', '../assets/icon-192.png']] as const) {
    const link = document.createElement('link');
    link.rel = rel;
    link.href = href;
    document.head.appendChild(link);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('../sw.js').catch(() => undefined);
}
(window as unknown as Record<string, unknown>).__fnd = {
  /** Sends the band out or brings it off. For the automated checks. */
  band: (on: boolean, court = false) => scene.showBand(on, court),
  /** Shows the first-game tips in an automated browser, which skips them otherwise. */
  tips: (on = true) => { tipsInChecks = on; },
  /** Walks through the coin toss in an automated browser, which skips it otherwise. */
  toss: (on = true) => { tossInChecks = on; },
  /** Throws the penalty flags. For the automated checks. */
  flag: (seq = 4) => flagDrop({ seq } as PlayEvent),
  /** Shows the crowd's reaction to a made-up play. For the automated checks. */
  crowd: (e: Partial<PlayEvent>) => crowdFeels({ seq: 7, offense: 0, down: 1, yards: 0, type: 'run', flags: {}, ...e } as PlayEvent),
  /** Where every drawn player is right now, in field yards. For the automated checks. */
  view: () => (game && mode !== 'menu' ? buildView().players.map((p) => ({ team: p.team, x: p.x, y: p.y, pose: p.pose ?? null, back: !!p.back, ball: p.hasBall, star: !!p.star })) : null),
  selftest: (s: number): string => gameHash(simulateGame(s, exhibitionTeams(s))),
  starAt: (n: number) => { starOverall = n; },
  replays: (on: boolean) => { replaysInChecks = on; },
  pa: { call, callTake, follow, resumeStory, storyWaiting, sequence, chant: lettersChant, score: () => sayScore(), jersey: (n: number, pos: string) => sayJersey(n, pos), dynastyLine: () => dynastyLine() },
  state: () => ({ mode, returning: !!viewReturn, paLog: recordedLog(), paPlayed: recordedPlays(), speed, ambience: ambience.playing, music: music.playing, calm, paLines: recordedLines(), league: shared.current ? { code: shared.current.code, state: shared.current.state, year: shared.current.year, week: shared.current.week, you: shared.current.you, over: shared.current.over, played: shared.current.games.filter((g) => g.score).length } : null, dynasty: dynasty.active ? { year: dynasty.active.year, week: dynasty.active.week, user: dynasty.active.user, results: dynasty.active.results.length, history: dynasty.active.history.length } : null, cutin: $('cutin').classList.contains('hidden') ? null : ($('cutin') as HTMLImageElement).alt, setup: game?.setup ?? setup, myPlays: myPlays.length, myDefs: myDefs.length, career, practice: practiceRun ? { n: practiceRun.n, done: !!viewSim?.done } : null, phase: game?.state.phase, score: game?.state.score, quarter: game?.state.quarter, clock: game?.state.clock, sidelineOpen, playClock: clockOn ? Math.ceil(clockLeft / 1000) : null, book,
    online: net ? { pin: net.pin, state: net.view.state, turn: net.view.turn, you: net.view.you, sync: net.sync, serverHash: net.view.hash, localHash: game ? gameHash(game) : '', queued: net.queue.length, serverScore: net.view.score, mine: !!net.view.mine, voice: voice.state, peer: voice.peerState(String(net.view.you === 0 ? 1 : 0)), voiceSeen: net.view.voice } : null }),
  setSpeed: (n: number) => { speed = n; },
  setTurbo: (on: boolean) => { turbo = on; },
  setPlayClock: (on: boolean) => { useClock = on; clockOn = clockOn && on; },
  /** Closes the sound system the way a backgrounded phone does on its own. For the automated checks. */
  closeAudio: () => debugCloseAudio(),
  /** Suspends the sound system without closing it. For the automated checks. */
  suspendAudio: () => debugSuspendAudio(),
  /** What the sound system is doing right now: for the automated checks. */
  audioStatus: () => paStatus().audio,
};
