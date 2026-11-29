import { WEATHER, type GameSetup, type Weather } from '@fnd/core';
import { FOCUSES, RECRUIT_PICKS, REGULAR_WEEKS, STATES, stateByCode, type RecruitId } from '@fnd/league';
import type { SchoolIdentity } from '@fnd/league';
import type { LeagueView, RoomView } from '@fnd/online';
import { bindSchoolForm, schoolFormHtml } from './school-form';
import { recruitingHtml, toggleRecruit } from './recruiting';

/**
 * Dynasty with friends: a league on the server where each coach runs a school.
 * This screen only shows what the server says and sends button presses; the server runs the league.
 */

export interface SharedApi {
  create(state: string, setup: GameSetup): Promise<LeagueView>;
  get(code: string): Promise<LeagueView>;
  claim(code: string, school: number): Promise<LeagueView>;
  /** Gives up my school; the AI runs it from here. */
  leave(code: string): Promise<LeagueView>;
  /** Commissioner: takes a school away from its coach. */
  remove(code: string, school: number): Promise<LeagueView>;
  /** Commissioner: makes the coach of a school the commissioner. */
  handOver(code: string, school: number): Promise<LeagueView>;
  start(code: string): Promise<LeagueView>;
  force(code: string): Promise<LeagueView>;
  next(code: string): Promise<LeagueView>;
  play(code: string): Promise<RoomView>;
  edit(code: string, school: number, identity: SchoolIdentity): Promise<LeagueView>;
  /** Chooses what my school works on in spring practice. */
  focus(code: string, focus: string): Promise<LeagueView>;
  /** Chooses the position groups to recruit for next season's freshmen. */
  recruit(code: string, picks: string[]): Promise<LeagueView>;
  /** Takes a job another school has offered, between seasons. */
  job(code: string, school: number): Promise<LeagueView>;
}

export interface SharedHost {
  api: SharedApi;
  setup(): GameSetup;
  /** Hands a game room to the online game screen. */
  openRoom(room: RoomView): void;
  back(): void;
  errorText(e: unknown): string;
  /** Shares a link that opens this league, and says what happened (copied, or nothing when a share sheet took it). */
  invite?(code: string): Promise<string>;
  /** How often to ask the server for news, in milliseconds. */
  pollMs(): number;
  remember(code: string | null): void;
  /** Opens the league's book: statistics, records, awards, the paper and the news, to read. */
  openBook(code: string): void;
}

const css = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
/** Whether the league on screen ends its season with a bracket; set each time the page is drawn. */
let BRACKET = false;
const weekName = (w: number): string => (w < REGULAR_WEEKS ? `Week ${w + 1}` : BRACKET && w === REGULAR_WEEKS ? 'Semifinals' : 'Championship');
const rec = (r: readonly [number, number, number] | { wins: number; losses: number; ties: number }): string => {
  const [w, l, t] = Array.isArray(r) ? r : [(r as { wins: number }).wins, (r as { losses: number }).losses, (r as { ties: number }).ties];
  return `${w}-${l}${t ? `-${t}` : ''}`;
};

export class SharedLeagueScreen {
  private view: LeagueView | null = null;
  private timer = 0;
  private busy = false;
  private drawn = '';
  private pickState = 'TX';
  private message = '';
  /** The school the commissioner is renaming, or -1. The screen is not redrawn while the form is open. */
  private editing = -1;
  /** What happened the last time the invite link was shared. */
  private inviteMsg = '';
  /** The commissioner has pressed the force button once and is being asked to confirm. Kept here so a redraw does not lose it. */
  private forceArmed = false;
  /** A league-office button pressed once and waiting for the second press: 'leave', 'remove:3' or 'hand:3'. */
  private armed = '';
  private lastWeek = -1;

  constructor(private readonly root: HTMLElement, private readonly title: HTMLElement, private readonly host: SharedHost) {}

  get code(): string | null {
    return this.view?.code ?? null;
  }
  get current(): LeagueView | null {
    return this.view;
  }

  /** Shows the form for starting a league. */
  openNew(): void {
    this.close();
    this.title.textContent = 'Dynasty with friends';
    this.root.innerHTML = `<p>Start a league and share its code. Each friend takes a school; the AI runs the rest. When two coaches meet, both have to be online to play.</p>
      <div class="orow center"><label class="pick">State <select id="shState">${STATES.map((s) => `<option value="${s.code}"${s.code === this.pickState ? ' selected' : ''}>${s.name}</option>`).join('')}</select></label>
      <button class="seg on" id="shCreate">Start the league</button><button class="seg" id="shBack">Back</button></div>
      <p>Quarter length comes from the main menu: ${this.host.setup().quarterMinutes} minutes.</p><div id="shMsg" class="sl-note" role="status" aria-live="polite" style="text-align:center"></div>`;
    const q = (id: string): HTMLElement => this.root.querySelector(`#${id}`) as HTMLElement;
    (q('shState') as HTMLSelectElement).addEventListener('change', (e) => { this.pickState = (e.target as HTMLSelectElement).value; });
    q('shBack').addEventListener('click', () => this.host.back());
    q('shCreate').addEventListener('click', () => void this.act(() => this.host.api.create(this.pickState, this.host.setup())));
  }

  /** Opens a league by its code and keeps it up to date. */
  async open(code: string): Promise<boolean> {
    this.close();
    this.title.textContent = 'Dynasty with friends';
    this.root.innerHTML = '<div class="waiting">Opening the league</div>';
    try {
      this.take(await this.host.api.get(code));
      return true;
    } catch (e) {
      this.root.innerHTML = `<p>${esc(this.host.errorText(e))}</p><div class="orow center"><button class="seg" id="shBack">Back</button></div>`;
      this.root.querySelector('#shBack')!.addEventListener('click', () => this.host.back());
      return false;
    }
  }

  /** Stops asking the server for news (the coach has left the screen or gone into a game). */
  close(): void {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.view = null;
    this.drawn = '';
    this.message = '';
    this.editing = -1;
  }

  private take(v: LeagueView): void {
    this.view = v;
    this.host.remember(v.code);
    if (!this.timer) this.timer = window.setInterval(() => void this.poll(), this.host.pollMs());
    this.render();
  }

  private async poll(): Promise<void> {
    if (this.busy || !this.view) return;
    try {
      const v = await this.host.api.get(this.view.code);
      if (this.view) this.take(v);
    } catch {
      // A missed check-in is fine; the next one will catch up.
    }
  }

  private async act(fn: () => Promise<LeagueView>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.message = '';
      this.take(await fn());
    } catch (e) {
      this.message = this.host.errorText(e);
      const el = this.root.querySelector('#shMsg');
      if (el) el.textContent = this.message;
    } finally {
      this.busy = false;
    }
  }

  private render(): void {
    const v = this.view;
    if (!v) return;
    // Only redraw when something changed, so a button is never replaced under the coach's finger.
    if (v.week !== this.lastWeek) this.forceArmed = false;
    this.lastWeek = v.week;
    const stamp = JSON.stringify(v) + this.message + this.editing + this.forceArmed + this.armed;
    if (stamp === this.drawn || (this.editing >= 0 && this.root.querySelector('#sf'))) return;
    this.drawn = stamp;
    const state = stateByCode(v.stateCode);
    this.title.textContent = v.state === 'lobby' ? `${state.name} league` : `${state.name} · Year ${v.year}`;
    const dot = (i: number): string => `<span class="chip-sq" style="background:${css(v.schools[i].colors.jersey)}"></span>`;
    const who = (i: number): string => (v.schools[i].coach ? ` <small>(${esc(v.schools[i].coach!)})</small>` : '');
    const head = `<p>League code <b class="sh-code">${v.code}</b> · commissioner ${esc(v.commissioner)} · ${v.quarterMinutes}-minute quarters ${this.host.invite ? `<button class="seg mini" id="shInvite">Invite link</button>` : ''}${this.inviteMsg ? ` <small role="status">${esc(this.inviteMsg)}</small>` : ''}</p>`;
    const editor = v.isCommissioner
      ? (this.editing >= 0 ? schoolFormHtml(v.schools[this.editing]) : `<div class="orow center" style="margin-top:12px"><label class="pick">Commissioner: rename a school <select id="shEdit"><option value="">Choose\u2026</option>${v.schools.map((s, i) => `<option value="${i}">${esc(s.name)} ${esc(s.mascot)}</option>`).join('')}</select></label></div>`)
      : '';
    BRACKET = v.bracket;
    // The league office: leaving, and the commissioner's tools for coaches who have gone quiet.
    const others = v.schools.map((s, i) => ({ s, i })).filter(({ s, i }) => s.coach && i !== v.you);
    const sure = (id: string, label: string, ask: string): string => `<button class="seg mini${this.armed === id ? ' on' : ''}" data-office="${id}">${this.armed === id ? ask : label}</button>`;
    const officeRows = [
      v.you >= 0 ? `<div class="sl-job"><span>You coach ${esc(v.schools[v.you].name)}. If you leave, the AI runs the school and your games so far stand.</span>${sure('leave', 'Give up my school', 'Really leave?')}</div>` : '',
      ...(v.isCommissioner ? others.map(({ s, i }) => `<div class="sl-job"><span><b>${esc(s.coach!)}</b>, ${esc(s.name)}</span><span class="orow">${sure(`remove:${i}`, 'Remove', 'Really remove?')}${sure(`hand:${i}`, 'Make commissioner', 'Really hand over?')}</span></div>`) : []),
    ].filter(Boolean);
    const office = officeRows.length ? `<details class="sh-office"${this.armed ? ' open' : ''}><summary>League office</summary>${v.isCommissioner && others.length ? '<p class="sl-note">Removing a coach gives his school to the AI. A new coach can take it over with the league code.</p>' : ''}${officeRows.join('')}</details>` : '';
    const join = v.state === 'season' && v.you < 0 && v.schools.some((s) => !s.coach)
      ? `<div class="dy-next"><div class="big">Join this league</div><div>Take over a school the AI is running. You get its record so far and play from this week on.</div><div class="orow">${v.schools.map((s, i) => (s.coach ? '' : `<button class="seg" data-take="${i}">${esc(s.name)} ${esc(s.mascot)}</button>`)).join('')}</div></div>` : '';
    const foot = `${office}${editor}<div class="orow center" style="margin-top:14px">${v.state === 'season' ? '<button class="seg on" id="shBook">League book: stats, records, awards, the paper</button>' : ''}<button class="seg" id="shBack">Main menu</button></div><div id="shMsg" class="sl-note" role="status" aria-live="polite" style="text-align:center">${esc(this.message)}</div>`;

    if (v.state === 'lobby') {
      const coaches = v.schools.filter((s) => s.coach).length;
      this.root.innerHTML = `${head}<p>Share the code. Each coach signs in, joins with it and takes a school. Schools nobody takes are run by the AI.</p>
        <div class="dy-pick">${v.schools.map((s, i) => `<button class="team-card${i === v.you ? ' me' : ''}" data-school="${i}" ${s.coach && i !== v.you ? 'disabled' : ''}><div class="swatch" style="background:linear-gradient(90deg, ${css(s.colors.jersey)} 0 60%, ${css(s.colors.trim)} 60% 80%, ${css(s.colors.helmet)} 80%)"></div><div class="nm">${esc(s.name)} ${esc(s.mascot)}</div><div class="sub">${s.coach ? `Coach ${esc(s.coach)}${i === v.you ? ' (you)' : ''}` : 'Open · AI for now'}</div></button>`).join('')}</div>
        <div class="orow center" style="margin-top:12px">${v.isCommissioner ? `<button class="seg on" id="shStart" ${coaches ? '' : 'disabled'}>Start the season (${coaches} ${coaches === 1 ? 'coach' : 'coaches'})</button>` : '<span class="sl-note">Waiting for the commissioner to start the season.</span>'}</div>${foot}`;
      this.root.querySelectorAll<HTMLButtonElement>('[data-school]').forEach((el) => el.addEventListener('click', () => { if (!el.disabled) void this.act(() => this.host.api.claim(v.code, Number(el.dataset.school))); }));
      this.root.querySelector('#shStart')?.addEventListener('click', () => void this.act(() => this.host.api.start(v.code)));
    } else {
      const rows = v.standings.map((r, i) => `<tr class="${r.school === v.you ? 'me' : ''}"><td>${i + 1}</td><td>${dot(r.school)}${esc(v.schools[r.school].name)} ${esc(v.schools[r.school].mascot)}${who(r.school)}</td><td><b>${rec(r)}</b></td><td>${r.pointsFor}</td><td>${r.pointsAgainst}</td></tr>`).join('');
      const mine = v.games.find((g) => g.home === v.you || g.away === v.you) ?? null;
      let next = '';
      if (v.over) {
        const h = v.history[v.history.length - 1];
        next = `<div class="dy-next"><div class="big">${h.champion === v.you ? 'State champions! You win it all.' : `${esc(v.schools[h.champion].name)} ${esc(v.schools[h.champion].mascot)} are ${state.name} champions${v.schools[h.champion].coach ? `, coached by ${esc(v.schools[h.champion].coach!)}` : ''}.`}</div>
          <div>${v.you >= 0 ? `You finished ${rec(v.record)}.` : ''}</div>
          ${v.you >= 0 ? `<div class="sl-spring"><b>Spring practice.</b> Pick what your team works on before next season. Every returning player comes back a point better in it.${v.plan.next ? '' : ' If you pick nothing, the league decides for you.'}
            <div class="orow">${FOCUSES.map((f) => `<button class="seg${v.plan.next === f.id ? ' on' : ''}" data-focus="${f.id}" title="${f.desc}">${f.name}</button>`).join('')}</div></div>` : ''}
          ${v.you >= 0 && (v.needs ?? []).length ? `<div class="sl-spring"><b>Recruiting.</b> Put your winter into up to ${RECRUIT_PICKS} position groups. Next autumn's freshmen at those positions will be better players for all four years.
            ${recruitingHtml(v.needs, v.plan.recruits, [])}</div>` : ''}
          ${(v.jobs ?? []).length ? `<div class="sl-spring"><b>The phone rang.</b> You can stay where you are, or take a new job before next season. The school you leave goes to the AI; your record goes with you.
            ${v.jobs.map((o) => `<div class="sl-job"><span>${esc(o.pitch)}</span><button class="seg" data-job="${o.school}">Take the ${esc(v.schools[o.school].name)} job</button></div>`).join('')}</div>` : ''}
          <div class="orow">${v.isCommissioner ? `<button class="seg on" id="shNext">Start year ${v.year + 1}</button>` : '<span class="sl-note">The commissioner starts the next year.</span>'}</div></div>`;
      } else if (mine && !mine.score) {
        const opp = mine.home === v.you ? mine.away : mine.home;
        const oppCoach = v.schools[opp].coach;
        next = `<div class="dy-next"><div class="big">${weekName(v.week)}: ${mine.home === v.you ? 'home to' : 'away at'} ${esc(v.schools[opp].name)} ${esc(v.schools[opp].mascot)}</div>
          <div>${oppCoach ? `Coached by ${esc(oppCoach)}. You both have to be here to play${mine.open ? ', and a coach is already waiting in the game' : ''}.` : 'Run by the AI. Play it whenever you like.'} Forecast: ${WEATHER[mine.weather as Weather].name.toLowerCase()}.</div>
          <div class="orow"><button class="seg on" id="shPlay">${oppCoach ? (mine.open ? 'Join the game' : 'Open the game and wait') : 'Coach the game'}</button></div></div>`;
      } else {
        const left = v.games.filter((g) => !g.score);
        next = `<div class="dy-next"><div class="big">${mine ? 'Your game is in.' : v.you >= 0 ? 'No game for you this week.' : 'You are watching this league.'}</div>
          <div>${left.length ? `Waiting on ${left.map((g) => `${esc(v.schools[g.away].name)} at ${esc(v.schools[g.home].name)}`).join(', ')}.` : 'Finishing the week…'}</div></div>`;
      }
      const games = v.over ? '' : `<h3>${weekName(v.week)}</h3>${v.games.map((g) => `<div class="dy-game${g.home === v.you || g.away === v.you ? ' me' : ''}"><span>${esc(v.schools[g.away].name)} at ${esc(v.schools[g.home].name)}</span>${g.score ? `<b>${g.score[1]}–${g.score[0]}</b>` : `<span>${g.human[0] || g.human[1] ? (g.open ? 'In the room' : 'Waiting for coaches') : 'AI game'}</span>`}</div>`).join('')}`;
      const last = v.lastWeek.length ? `<h3>${weekName(v.week - 1)} results</h3>${v.lastWeek.map((g) => `<div class="dy-game${g.home === v.you || g.away === v.you ? ' me' : ''}"><span>${esc(v.schools[g.away].name)} at ${esc(v.schools[g.home].name)}</span><b>${g.score[1]}–${g.score[0]}</b></div>`).join('')}` : '';
      const past = v.history.length ? `<h3>Champions</h3>${[...v.history].reverse().slice(0, 8).map((h) => `<div class="dy-game${h.champion === v.you ? ' me' : ''}"><span>Year ${h.year}: ${esc(v.schools[h.champion].name)}${who(h.champion)}</span><span>beat ${esc(v.schools[h.runnerUp].name)}</span></div>`).join('')}` : '';
      const force = v.isCommissioner && !v.over && v.games.some((g) => !g.score && (g.human[0] || g.human[1]))
        ? `<div class="orow center" style="margin-top:10px"><button class="seg" id="shForce">${v.forced ? 'Moving the week on…' : this.forceArmed ? 'Really? Coaches who have not played get an AI result' : 'Commissioner: let the AI finish this week'}</button></div>` : '';
      this.root.innerHTML = `${head}${join}${next}<div class="dy-cols"><div><h3>Standings</h3><table><tr><th>#</th><th>School</th><th>Record</th><th>PF</th><th>PA</th></tr>${rows}</table></div><div>${games}${last}${past}</div></div>${force}${foot}`;
      this.root.querySelector('#shNext')?.addEventListener('click', () => void this.act(() => this.host.api.next(v.code)));
      this.root.querySelectorAll<HTMLElement>('[data-recruit]').forEach((el) => el.addEventListener('click', () => void this.act(() => this.host.api.recruit(v.code, toggleRecruit(v.plan.recruits, el.dataset.recruit as RecruitId)))));
      this.root.querySelectorAll<HTMLElement>('[data-job]').forEach((el) => el.addEventListener('click', () => void this.act(() => this.host.api.job(v.code, Number(el.dataset.job)))));
      this.root.querySelectorAll<HTMLElement>('[data-focus]').forEach((el) => el.addEventListener('click', () => void this.act(() => this.host.api.focus(v.code, el.dataset.focus!))));
      this.root.querySelector('#shForce')?.addEventListener('click', (e) => {
        const el = e.currentTarget as HTMLElement;
        if (v.forced) return;
        if (!this.forceArmed) {
          this.forceArmed = true;
          el.textContent = 'Really? Coaches who have not played get an AI result';
          return;
        }
        this.forceArmed = false;
        void this.act(() => this.host.api.force(v.code));
      });
      this.root.querySelector('#shPlay')?.addEventListener('click', () => {
        if (this.busy) return;
        this.busy = true;
        this.host.api.play(v.code).then((room) => {
          this.busy = false;
          window.clearInterval(this.timer);
          this.timer = 0;
          this.host.openRoom(room);
        }).catch((e: unknown) => {
          this.busy = false;
          this.message = this.host.errorText(e);
          this.drawn = '';
          this.render();
        });
      });
    }
    this.root.querySelector('#shBack')!.addEventListener('click', () => { this.close(); this.host.back(); });
    this.root.querySelectorAll<HTMLElement>('[data-take]').forEach((el) => el.addEventListener('click', () => void this.act(() => this.host.api.claim(v.code, Number(el.dataset.take)))));
    this.root.querySelectorAll<HTMLElement>('[data-office]').forEach((el) => el.addEventListener('click', () => {
      const id = el.dataset.office!;
      // The first press asks; the second does it.
      if (this.armed !== id) { this.armed = id; this.render(); return; }
      this.armed = '';
      const [what, n] = id.split(':');
      void this.act(() => (what === 'leave' ? this.host.api.leave(v.code) : what === 'remove' ? this.host.api.remove(v.code, Number(n)) : this.host.api.handOver(v.code, Number(n))));
    }));
    this.root.querySelector('#shInvite')?.addEventListener('click', () => { void this.host.invite?.(v.code).then((msg) => { this.inviteMsg = msg; this.render(); }); });
    this.root.querySelector('#shBook')?.addEventListener('click', () => { this.close(); this.host.openBook(v.code); });
    this.root.querySelector('#shEdit')?.addEventListener('change', (e) => {
      const i = (e.target as HTMLSelectElement).value;
      if (i === '') return;
      this.editing = Number(i);
      this.drawn = '';
      this.render();
    });
    if (this.editing >= 0 && this.root.querySelector('#sf')) {
      const i = this.editing;
      const done = (): void => { this.editing = -1; this.drawn = ''; this.render(); };
      bindSchoolForm(this.root, v.schools.filter((_, k) => k !== i), async (identity) => {
        try {
          const next = await this.host.api.edit(v.code, i, identity);
          this.editing = -1;
          this.drawn = '';
          this.take(next);
        } catch (e) {
          throw new Error(this.host.errorText(e));
        }
      }, done);
    }
  }
}
