/**
 * Client for the Friday Night Dynasty online API (a Supabase Edge Function).
 *
 * Nothing here can report a score or a result. A coach sends his own sideline's
 * call; the server runs the play and both browsers replay it from the shared log.
 */
import type { DefDecision, DefPlay, GamePlan, GameSetup, OffDecision, OffPlay } from '@fnd/core';
import type { Career, LeagueView, RoomView, SaveMeta } from '@fnd/online';

const DEFAULT_URL = 'https://epvpekylasvxoipxyvku.supabase.co/functions/v1/fnd';
/** Tests point the game at a local mock server by setting window.__fndOnlineUrl before the page loads. */
export const onlineUrl = (): string => (window as unknown as { __fndOnlineUrl?: string }).__fndOnlineUrl ?? DEFAULT_URL;

export class OnlineError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

async function post<T>(body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(onlineUrl(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new OnlineError('offline', 'The online server cannot be reached from here. Online play works on the game’s website.');
  }
  let data: { ok?: boolean; error?: { code: string; message: string } } & Record<string, unknown>;
  try {
    data = await res.json();
  } catch {
    throw new OnlineError('server', 'The online server sent an unreadable reply.');
  }
  if (!data.ok) throw new OnlineError(data.error?.code ?? 'server', data.error?.message ?? 'Something went wrong.');
  return data as T;
}

/** A WebRTC connection message for the other coach. */
export interface VoiceSignal {
  to: string;
  data: Record<string, unknown>;
}

export interface Signed {
  token: string;
  created: boolean;
  coach: { id: string; name: string };
}

export const online = {
  enter: (name: string, pin: string) => post<Signed>({ action: 'enter', name, pin }),
  /** A coach brings his eight-play book and his own designs. The server checks every design again before seating him. */
  host: (token: string, team: 0 | 1, book: string[], plays: OffPlay[] = [], defenses: DefPlay[] = [], setup?: GameSetup, school: unknown = null) => post<{ room: RoomView }>({ action: 'host', token, team, book, plays, defenses, setup, school }),
  join: (token: string, pin: string, book: string[], plays: OffPlay[] = [], defenses: DefPlay[] = [], have = 0, school: unknown = null) => post<{ room: RoomView }>({ action: 'join', token, pin, book, plays, defenses, have, school }),
  profile: (token: string) => post<{ career: Career | null }>({ action: 'profile', token }),
  hall: () => post<{ hall: Career[] }>({ action: 'hall' }),
  /** Adds one to an anonymous tally on the server. Nothing about the player is sent. */
  count: (event: string) => post<{ counted: boolean }>({ action: 'count', event }),
  leagueCallUp: (token: string, code: string, player: string, up: boolean) => post<{ dynasty: unknown }>({ action: 'leagueCallUp', token, code, player, up }),
  leagueRecruit: (token: string, code: string, picks: string[]) => post<{ league: LeagueView }>({ action: 'leagueRecruit', token, code, picks }),
  leagueJob: (token: string, code: string, school: number) => post<{ league: LeagueView }>({ action: 'leagueJob', token, code, school }),
  leagueFocus: (token: string, code: string, focus: string) => post<{ league: LeagueView }>({ action: 'leagueFocus', token, code, focus }),
  leagueBook: (token: string, code: string) => post<{ dynasty: unknown }>({ action: 'leagueBook', token, code }),
  // Permanent saves: one per coach, kept on the server.
  saveInfo: (token: string) => post<{ save: SaveMeta | null }>({ action: 'saveInfo', token }),
  saveLoad: (token: string) => post<{ save: SaveMeta | null; data: unknown }>({ action: 'saveLoad', token }),
  /** `base` is the revision this browser last saw. If the server holds another, nothing is written and `conflict` is true. */
  saveStore: (token: string, data: unknown, label: string, base: number | null, force = false) => post<{ save: SaveMeta; conflict: boolean }>({ action: 'saveStore', token, data, label, base, force }),
  // Dynasty with friends.
  leagueCreate: (token: string, state: string, setup: GameSetup) => post<{ league: LeagueView }>({ action: 'leagueCreate', token, state, setup }),
  league: (token: string, code: string) => post<{ league: LeagueView }>({ action: 'league', token, code }),
  leagueClaim: (token: string, code: string, school: number) => post<{ league: LeagueView }>({ action: 'leagueClaim', token, code, school }),
  leagueEdit: (token: string, code: string, school: number, identity: unknown) => post<{ league: LeagueView }>({ action: 'leagueEdit', token, code, school, identity }),
  leagueLeave: (token: string, code: string) => post<{ league: LeagueView }>({ action: 'leagueLeave', token, code }),
  leagueRemove: (token: string, code: string, school: number) => post<{ league: LeagueView }>({ action: 'leagueRemove', token, code, school }),
  leagueHandOver: (token: string, code: string, school: number) => post<{ league: LeagueView }>({ action: 'leagueHandOver', token, code, school }),
  leagueStart: (token: string, code: string) => post<{ league: LeagueView }>({ action: 'leagueStart', token, code }),
  leagueForce: (token: string, code: string) => post<{ league: LeagueView }>({ action: 'leagueForce', token, code }),
  leagueNext: (token: string, code: string) => post<{ league: LeagueView }>({ action: 'leagueNext', token, code }),
  leaguePlay: (token: string, code: string, book: string[], plays: OffPlay[], defenses: DefPlay[]) => post<{ room: RoomView }>({ action: 'leaguePlay', token, code, book, plays, defenses }),
  leave: (token: string, pin: string) => post<object>({ action: 'leave', token, pin }),
  start: (token: string, pin: string) => post<{ room: RoomView }>({ action: 'start', token, pin }),
  game: (token: string, pin: string, have: number) => post<{ room: RoomView }>({ action: 'game', token, pin, have }),
  call: (token: string, pin: string, turn: number, call: OffDecision | DefDecision, have: number) => post<{ room: RoomView }>({ action: 'call', token, pin, turn, call, have }),
  manage: (token: string, pin: string, change: Record<string, unknown>, have: number) => post<{ room: RoomView }>({ action: 'manage', token, pin, change, have }),
  voice: (token: string, pin: string, on: boolean, send: VoiceSignal[]) => post<{ peers: string[]; signals: { from: string; data: Record<string, unknown> }[] }>({ action: 'voice', token, pin, on, send }),
  /** Asks to play the same coach again once a game is over. The new game starts when both have asked. */
  rematch: (token: string, pin: string) => post<{ room: RoomView }>({ action: 'rematch', token, pin, have: 0 }),
  /** The toss winner's choice: kick off and take the ball after halftime, or receive. */
  toss: (token: string, pin: string, kick: boolean, have: number) => post<{ room: RoomView }>({ action: 'toss', token, pin, kick, have }),
  plan: (token: string, pin: string, plan: GamePlan, have: number) => post<{ room: RoomView }>({ action: 'plan', token, pin, plan, have }),
};
