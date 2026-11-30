/** Tiny synthesized sound effects. No audio files; everything is generated with Web Audio. */
let ctx: AudioContext | null = null;
let muted = false;

/**
 * A phone that backgrounds the tab for a while - the screen locked, another app brought up, or the browser just
 * trimming an idle page - can close the sound system on its own to save power, not merely suspend it. A closed
 * context never comes back from `resume()`, so without this it would stay silent for the rest of the visit even
 * though every tap still calls this function. Anything built on the old context (the crowd and effects buses, the
 * music gain) is tied to that dead context too and has to be let go so it is rebuilt fresh on the new one.
 */
function dropClosedContext(): void {
  if (ctx && ctx.state === 'closed') {
    ctx = null;
    busNode.crowd = undefined;
    busNode.fx = undefined;
    paGainNode = null;
    musicGain = null;
  }
}

export function unlockAudio(): void {
  try {
    dropClosedContext();
    if (!ctx) ctx = new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    // Safari has a state of its own, 'interrupted', for a phone call, Siri, or another app briefly taking the
    // speaker - not the standard 'suspended', so checking only for that left an interrupted context stuck forever,
    // never asked to resume. Anything other than already-running gets a resume attempt.
    if ((ctx.state as string) !== 'running') ctx.resume().catch(() => undefined);
    // An iPhone can answer that resume() worked and still keep the speaker shut until a sound has actually been
    // started inside the tap itself. A silent, one-sample buffer played right here - every single tap, not just
    // the first - is the standard trick that gets it to truly open up, and costs nothing on a device that never
    // needed it.
    const kick = ctx.createBufferSource();
    kick.buffer = ctx.createBuffer(1, 1, 22050);
    kick.connect(ctx.destination);
    kick.start(0);
  } catch {
    ctx = null;
  }
}
// A reload sometimes isn't a reload at all: coming back to a tab the browser froze while it was hidden fires this
// instead, with the game's own JavaScript (and its closed, suspended or Safari-interrupted AudioContext) still
// sitting in memory. Catching that moment means sound is already back by the time the next tap happens, instead of
// depending on that tap to notice and fix it.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    dropClosedContext();
    if (ctx && (ctx.state as string) !== 'running') ctx.resume().catch(() => undefined);
  });
}
export function setMuted(m: boolean): void {
  muted = m;
  if (m) ambience.stop();
}

/**
 * The mixer. Four volumes: the crowd (cheers, chants, the band and the murmur of the stands), effects (whistle, hits,
 * buttons), the menu music and the announcer. Each is 0 to 1; the starting values are what the game was balanced at.
 */
export type Bus = 'crowd' | 'fx' | 'music' | 'pa';
export const MIX_DEFAULT: Readonly<Record<Bus, number>> = { crowd: 0.5, fx: 0.7, music: 0.6, pa: 1 };
const mix: Record<Bus, number> = { ...MIX_DEFAULT };
const busNode: { crowd?: GainNode; fx?: GainNode } = {};
/** Which bus the simple tone and noise makers feed: effects, unless a crowd or band sound is being built. */
let routing: 'crowd' | 'fx' = 'fx';
const busGain = (b: 'crowd' | 'fx'): number => mix[b] / MIX_DEFAULT[b];
function bus(b: 'crowd' | 'fx' = routing): AudioNode {
  const c = ctx!;
  let n = busNode[b];
  if (!n) {
    n = c.createGain();
    n.gain.value = busGain(b);
    n.connect(c.destination);
    busNode[b] = n;
  }
  return n;
}
const MUSIC_GAIN = 0.16;
const PA_VOLUME = 0.95;
export function setLevel(b: Bus, v: number): void {
  mix[b] = Math.max(0, Math.min(1, v));
  if (b === 'crowd' || b === 'fx') { const n = busNode[b]; if (n && ctx) n.gain.setTargetAtTime(busGain(b), ctx.currentTime, 0.03); }
  if (b === 'music' && musicGain && ctx) musicGain.gain.setTargetAtTime(MUSIC_GAIN * mix.music / MIX_DEFAULT.music, ctx.currentTime, 0.03);
  if (b === 'pa' && paGainNode && ctx) paGainNode.gain.setTargetAtTime(PA_VOLUME * mix.pa, ctx.currentTime, 0.03);
}
export const levelOf = (b: Bus): number => mix[b];
/** Runs a sound builder with its tones and noise sent to the crowd's volume. */
function inCrowd<T extends unknown[], R>(f: (...a: T) => R): (...a: T) => R {
  return (...a: T): R => {
    const was = routing;
    routing = 'crowd';
    try { return f(...a); } finally { routing = was; }
  };
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0, slide = 0): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.linearRampToValueAtTime(freq + slide, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus());
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.06, 'square', 0.04),
  snap: () => tone(180, 0.07, 'square', 0.06),
  tackle: () => tone(90, 0.16, 'sawtooth', 0.09, 0, -50),
  whistle: () => { tone(2100, 0.22, 'square', 0.03); tone(2300, 0.22, 'square', 0.02, 0.02); },
  kick: () => tone(140, 0.12, 'triangle', 0.1, 0, -80),
  first: () => { tone(523, 0.08, 'square', 0.04); tone(784, 0.12, 'square', 0.04, 0.09); },
  score: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.05, i * 0.13)),
  bad: () => { tone(330, 0.18, 'sawtooth', 0.05); tone(220, 0.3, 'sawtooth', 0.05, 0.16); },
};

// ---------------------------------------------------------------- atmosphere
// Chants, the band and the PA. All made on the spot with Web Audio; there are no sound files.

interface NoteLike { f: number; t: number; d: number }

let noise: AudioBuffer | null = null;
let paOn = true;

function noiseBuffer(): AudioBuffer | null {
  if (!ctx) return null;
  if (noise) return noise;
  const len = ctx.sampleRate * 2;
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noise.getChannelData(0);
  // Brown-ish noise: a crowd is mostly low rumble.
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.045 * white) / 1.045;
    data[i] = last * 4.2 + white * 0.12;
  }
  return noise;
}

/** A burst of crowd: `bright` for a cheer, dark and falling for a groan. */
function swell(gain: number, dur: number, from: number, to: number, delay = 0): void {
  if (!ctx || muted) return;
  const buf = noiseBuffer();
  if (!buf) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 0.7;
  f.frequency.setValueAtTime(from, t);
  f.frequency.linearRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + Math.min(0.25, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus('crowd'));
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

function burst(freq: number, dur: number, gain: number, delay: number, q = 1.2): void {
  if (!ctx || muted) return;
  const buf = noiseBuffer();
  if (!buf) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus());
  src.start(t, Math.random());
  src.stop(t + dur + 0.02);
}
/** A few hundred hands, never quite together. */
const clap = (delay: number, gain = 0.5): void => { for (let i = 0; i < 4; i++) burst(1300 + i * 260, 0.07, gain * 0.3, delay + i * 0.012); };
const stomp = (delay: number, gain = 0.14): void => { tone(72, 0.16, 'sine', gain, delay, -24); burst(160, 0.09, gain * 1.2, delay, 0.8); };
const snare = (delay: number, gain = 0.22): void => { burst(2400, 0.09, gain, delay, 0.6); tone(190, 0.05, 'triangle', gain * 0.2, delay); };

/** The stands shouting one syllable: a bank of voices on no particular note through a vowel. */
function shout(delay: number, dur: number, vowel: readonly [number, number], gain = 0.05): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.linearRampToValueAtTime(gain, t + 0.05);
  out.gain.setValueAtTime(gain, t + dur * 0.6);
  out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  out.connect(bus('crowd'));
  for (const formant of vowel) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = formant;
    f.Q.value = 5;
    f.connect(out);
    for (let v = 0; v < 5; v++) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(105 + v * 27 + Math.random() * 14, t);
      o.frequency.linearRampToValueAtTime(98 + v * 25, t + dur);
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.03);
    }
  }
  swell(gain * 1.5, dur, 900, 700, delay);
}

const EE = [320, 2400] as const;
const EH = [560, 1850] as const;

export const crowd = {
  /** A drum roll as the kicker runs up, for `secs` seconds. */
  rise: (secs: number): void => {
    for (let i = 0; i < 6; i++) snare(i * (secs / 7), 0.1 + i * 0.02);
  },
  /** "DE-FENSE" (stomp, stomp), three times. */
  defense: (): void => {
    for (let r = 0; r < 3; r++) {
      const t = r * 1.7;
      shout(t, 0.34, EE);
      shout(t + 0.42, 0.5, EH);
      stomp(t + 1.05);
      stomp(t + 1.3);
    }
  },
  /** Clap, clap, clap-clap-clap, twice. */
  letsGo: (): void => {
    for (let r = 0; r < 2; r++) [0, 0.42, 0.84, 1.05, 1.26].forEach((d) => clap(r * 2.1 + d));
  },
};

function brass(freq: number, dur: number, delay: number, gain: number): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(700, t);
  f.frequency.linearRampToValueAtTime(2300, t + 0.04);
  f.frequency.linearRampToValueAtTime(1500, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.025);
  g.gain.setValueAtTime(gain * 0.8, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  f.connect(g).connect(bus('crowd'));
  // A section, not a soloist: three players a hair apart, and the tubas an octave down.
  for (const [mult, type, detune] of [[1, 'sawtooth', -7], [1, 'sawtooth', 6], [1, 'square', 0], [0.5, 'square', 3]] as const) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq * mult;
    o.detune.value = detune;
    o.connect(f);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
}

/**
 * The murmur of the stands: a quiet bed of filtered noise that rises and falls slowly, under everything else during a
 * game. It follows the crowd volume, and at the starting level it is barely there.
 */
let bed: { src: AudioBufferSourceNode; lfo: OscillatorNode; gain: GainNode } | null = null;
const BED_GAIN = 0.03;
export const ambience = {
  start(): void {
    if (!ctx || muted || bed) return;
    const buf = noiseBuffer();
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 850;
    low.Q.value = 0.4;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 180;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(BED_GAIN, ctx.currentTime + 1.5);
    // The stands breathe: the level drifts by a third every eight seconds or so.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const depth = ctx.createGain();
    depth.gain.value = BED_GAIN * 0.35;
    lfo.connect(depth).connect(gain.gain);
    src.connect(low).connect(high).connect(gain).connect(bus('crowd'));
    src.start(0, Math.random());
    lfo.start();
    bed = { src, lfo, gain };
  },
  stop(): void {
    const b = bed;
    if (!b) return;
    bed = null;
    try {
      if (ctx) b.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
      window.setTimeout(() => { try { b.src.stop(); b.lfo.stop(); b.gain.disconnect(); } catch { /* already stopped */ } }, 900);
    } catch { /* already stopped */ }
  },
  get playing(): boolean { return bed !== null; },
};

export const band = {
  /** Plays a tune with the drum line under it. Returns how long it lasts, in seconds. */
  play: (song: readonly NoteLike[], beat: number, times = 1, gain = 0.035): number => {
    const length = song.length ? song[song.length - 1].t + song[song.length - 1].d : 0;
    const bar = Math.ceil(length / beat) * beat;
    for (let r = 0; r < times; r++) {
      const at = r * bar;
      for (const n of song) brass(n.f, n.d, at + n.t, gain);
      for (let b = 0; b * beat < bar - 0.01; b++) {
        if (b % 2 === 0) stomp(at + b * beat, 0.1);
        else snare(at + b * beat, 0.12);
        if (b % 4 === 3) snare(at + (b + 0.5) * beat, 0.08);
      }
    }
    return bar * times;
  },
  /** The drum line on its own: four bars of cadence. */
  cadence: (beat: number): number => {
    for (let b = 0; b < 16; b++) {
      if (b % 4 === 0) stomp(b * beat * 0.5, 0.12);
      snare(b * beat * 0.5, b % 2 ? 0.07 : 0.13);
      if (b % 8 === 6) { snare((b + 0.33) * beat * 0.5, 0.07); snare((b + 0.66) * beat * 0.5, 0.07); }
    }
    return 8 * beat;
  },
  /** Three notes up from the horns for a first down. */
  stab: (song: readonly NoteLike[]): void => {
    const f = song.length ? song[0].f : 233;
    brass(f, 0.12, 0, 0.03);
    brass(f * 1.26, 0.12, 0.14, 0.03);
    brass(f * 1.5, 0.3, 0.28, 0.035);
    snare(0.28, 0.12);
  },
};

export function setPa(on: boolean): void {
  paOn = on;
  if (!on) try { window.speechSynthesis?.cancel(); } catch { /* no speech here */ }
  if (!on) hushRecordedPa();
}

/** Voices that sound like a person, best first. What is installed differs on every phone and computer. */
const GOOD_VOICES = [/natural/i, /neural/i, /premium/i, /enhanced/i, /^Google US English$/, /^Samantha$/, /^Alex$/, /^Daniel$/, /^Google UK English Male$/, /Aria|Guy|Jenny|Davis/];
let voice: SpeechSynthesisVoice | null | undefined;
function pickVoice(): SpeechSynthesisVoice | null {
  const all = window.speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
  if (!all.length) return null;
  for (const want of GOOD_VOICES) {
    const hit = all.find((v) => want.test(v.name) && /US/i.test(v.lang)) ?? all.find((v) => want.test(v.name));
    if (hit) return hit;
  }
  return all.find((v) => /US/i.test(v.lang)) ?? all[0];
}

/**
 * The public address announcer. It speaks with the most natural English voice the browser has, at an
 * ordinary pitch and pace. Silent where the browser has no speech.
 */
export function announce(text: string): void {
  if (muted || !paOn) return;
  try {
    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
    // The list of voices arrives late in some browsers: look again until one turns up.
    if (!voice) voice = pickVoice();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }
    u.rate = 1;
    u.pitch = 1;
    u.volume = 0.9 * mix.pa;
    synth.speak(u);
  } catch { /* no speech here */ }
}

/** Mute also stops the announcer in mid-sentence. */
export function refreshAtmosphere(): void {
  if (muted) try { window.speechSynthesis?.cancel(); } catch { /* no speech here */ }
  if (muted) hushRecordedPa();
}

// ------------------------------------------------------------------ music

/**
 * The menu theme: an original eight-bar march in C, written here as notes and played by three synthesized voices
 * (a bass, a chord pattern and a lead). There is no audio file. It plays on the menus and stops for a game.
 */
const BPM = 116;
const STEP = 60 / BPM / 2; // an eighth note
/** One entry per bar: the bass note and the three chord notes, as MIDI numbers. C G Am F / C G F G. */
const BARS: readonly { bass: number; chord: readonly number[] }[] = [
  { bass: 36, chord: [60, 64, 67] }, { bass: 43, chord: [59, 62, 67] }, { bass: 45, chord: [60, 64, 69] }, { bass: 41, chord: [60, 65, 69] },
  { bass: 36, chord: [60, 64, 67] }, { bass: 43, chord: [59, 62, 67] }, { bass: 41, chord: [60, 65, 69] }, { bass: 43, chord: [62, 67, 71] },
];
/** The lead: eight eighth-notes a bar, 0 for a rest. */
const LEAD: readonly (readonly number[])[] = [
  [72, 0, 76, 79, 0, 76, 72, 0], [74, 0, 79, 83, 0, 79, 74, 0], [76, 0, 81, 84, 0, 81, 76, 0], [77, 0, 81, 84, 81, 77, 76, 74],
  [72, 0, 76, 79, 0, 84, 79, 0], [74, 0, 79, 83, 0, 86, 83, 0], [84, 0, 81, 77, 0, 81, 84, 0], [83, 0, 79, 74, 79, 83, 86, 0],
];
const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

let musicOn = true;
let musicGain: GainNode | null = null;
let musicTimer = 0;
let nextStep = 0;
let nextTime = 0;

function note(freq: number, at: number, dur: number, type: OscillatorType, gain: number): void {
  if (!ctx || !musicGain) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(musicGain);
  o.start(at);
  o.stop(at + dur + 0.03);
}

function schedule(): void {
  if (!ctx || !musicGain) return;
  // Stay a quarter of a second ahead of the clock, so a busy page does not make the tune stumble.
  while (nextTime < ctx.currentTime + 0.25) {
    const bar = Math.floor(nextStep / 8) % BARS.length;
    const beat = nextStep % 8;
    const b = BARS[bar]!;
    if (beat === 0 || beat === 4) note(hz(b.bass), nextTime, STEP * 1.8, 'triangle', 0.5);
    if (beat === 3 || beat === 6) note(hz(b.bass + 12), nextTime, STEP * 0.9, 'triangle', 0.28);
    if (beat % 2 === 1) for (const n of b.chord) note(hz(n), nextTime, STEP * 0.8, 'square', 0.05);
    const lead = LEAD[bar]![beat]!;
    if (lead) note(hz(lead), nextTime, STEP * 0.95, 'square', 0.14);
    nextStep++;
    nextTime += STEP;
  }
}

export const music = {
  /** Starts the menu theme if music is on, the sound is on and it is not already playing. */
  start(): void {
    if (!ctx || muted || !musicOn || musicTimer) return;
    musicGain = ctx.createGain();
    musicGain.gain.value = MUSIC_GAIN * mix.music / MIX_DEFAULT.music;
    musicGain.connect(ctx.destination);
    nextStep = 0;
    nextTime = ctx.currentTime + 0.08;
    schedule();
    musicTimer = window.setInterval(schedule, 90);
  },
  /** Stops it, with a short fade so it does not click. */
  stop(): void {
    if (!musicTimer) return;
    window.clearInterval(musicTimer);
    musicTimer = 0;
    const g = musicGain;
    musicGain = null;
    if (ctx && g) {
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
      window.setTimeout(() => g.disconnect(), 500);
    }
  },
  setOn(on: boolean): void {
    musicOn = on;
    if (!on) music.stop();
  },
  get playing(): boolean { return musicTimer !== 0; },
};

// ------------------------------------------------------------------ recorded announcer

/**
 * The recorded public address announcer: short clips kept beside the game page, three takes of each line.
 * A line with no recording (or a copy of the game with no clips beside it) falls back to the device's voice.
 */
const PA_DIR = 'pa/';
/** The takes on hand for each line: 'td_home' → ['td_home_1', 'td_home_2', 'td_home_3']. */
const paTakes = new Map<string, string[]>();
const paLast = new Map<string, string>();
let paUrgent = false;

/** Finds out which lines have been recorded. Safe to call anywhere: with no clips beside the page nothing changes. */
export function loadRecordedPa(): void {
  if (typeof fetch !== 'function' || !location.protocol.startsWith('http')) { paIndex = 'not available here (the page was not loaded from a website)'; return; }
  if (paIndex === 'loading') return;
  paIndex = 'loading';
  // Never a stale list: the list and the clips change together.
  fetch(`${PA_DIR}index.json`, { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error(`the list of lines answered ${r.status}`);
    return r.json();
  }).then((names: unknown) => {
    if (!Array.isArray(names)) throw new Error('the list of lines is not a list');
    paTakes.clear();
    for (const n of names) {
      if (typeof n !== 'string' || !/^[a-z0-9_]+_[0-9]+$/.test(n)) continue;
      const line = n.replace(/_[0-9]+$/, '');
      paTakes.set(line, [...(paTakes.get(line) ?? []), n]);
    }
    paIndex = 'ok';
  }).catch((e: unknown) => { paIndex = `failed: ${e instanceof Error ? e.message : String(e)}`; });
}
/** Where the list of recorded lines stands, and what happened to the last clip asked for: for the announcer check. */
let paIndex = 'not asked for yet';
let paLastClip = 'none asked for yet';
export interface PaStatus { lines: number; takes: number; index: string; sound: boolean; announcer: boolean; volume: number; audio: string; last: string; played: number }
export function paStatus(): PaStatus {
  let takes = 0;
  for (const t of paTakes.values()) takes += t.length;
  return { lines: paTakes.size, takes, index: paIndex, sound: !muted, announcer: paOn, volume: Math.round(mix.pa * 100), audio: ctx ? ctx.state : 'not started', last: paLastClip, played: paStarted };
}
/** Says the welcome, whatever else is going on, so the coach can hear whether the announcer works. Looks for the lines again if there are none. */
export function testAnnouncer(): void {
  unlockAudio();
  if (!paTakes.size) loadRecordedPa();
  hushRecordedPa();
  if (paTakes.has('welcome')) say('welcome', true);
  else paLastClip = 'no recorded lines to play';
}

/** How many lines have a recording. */
export const recordedLines = (): number => paTakes.size;
export const hasRecording = (line: string): boolean => paTakes.has(line);

/**
 * Closes the sound system the way a phone does on its own after the tab sits hidden for a while, so an automated
 * check can confirm the next tap brings it back rather than staying silent. For the automated checks.
 */
export function debugCloseAudio(): Promise<void> {
  const c = ctx;
  return c ? c.close().catch(() => undefined) : Promise.resolve();
}

/**
 * Suspends the sound system without closing it, the nearest a Chromium-based check can get to Safari's own
 * 'interrupted' state (a phone call, Siri, or another app briefly taking the speaker), which only WebKit has and
 * nothing in this toolkit can trigger directly. For the automated checks.
 */
export function debugSuspendAudio(): Promise<void> {
  const c = ctx;
  return c ? c.suspend().catch(() => undefined) : Promise.resolve();
}

/**
 * Says a line over the public address: the recording if there is one, picking a different take from last time,
 * else `fallback` in the device's voice. A routine line (`urgent` false) never talks over a big call still playing.
 */
export function call(line: string, fallback = '', urgent = true): void {
  if (muted || !paOn) return;
  const takes = paTakes.get(line);
  if (!takes?.length) {
    if (fallback) announce(fallback);
    return;
  }
  if (paBusy && paUrgent && !urgent) return;
  // A story with only a few seconds left is allowed to finish: a routine line is not worth cutting it off for.
  if (!urgent && paBusy && paLong && ctx && paEndsAt - ctx.currentTime < 3) return;
  // The booth is not talked over by a routine line: a reply of hers, the score or a jersey being read out is let
  // finish, and the routine line waits its turn behind it.
  if (!urgent && paBusy && (BOOTH.test(paSaying) || paQueue.some((q) => BOOTH.test(q.line)))) {
    if (paQueue.length < 6) paQueue.push({ line });
    return;
  }
  paQueue = [];
  say(line, urgent);
}
/** Lines that come in pieces or in two voices, and the line being said now. */
const BOOTH = /^(rach_|re_|bant|num$|score_is$|home_team$|visitors$|number$|pos_)/;
let paSaying = '';

/** Lines waiting for the one being spoken to finish: "Touchdown!" and then "The home team takes the lead!". */
let paQueue: { line: string; take?: string; from?: number }[] = [];
/**
 * The recorded clips are played through Web Audio, the same way as the whistle and the crowd, and not as <audio>
 * elements. A phone only lets an <audio> element start inside a tap; Web Audio keeps working once the first tap has
 * unlocked it, which is the only way a line can be spoken when a play ends by itself.
 */
const paClips = new Map<string, Promise<AudioBuffer | null>>();
let paSource: AudioBufferSourceNode | null = null;
let paGainNode: GainNode | null = null;
/** True from the moment a line is asked for until it and everything queued behind it has been spoken. */
let paBusy = false;
/** Goes up every time the announcer starts or stops a line, so a clip that arrives late knows it is no longer wanted. */
let paTurn = 0;
let paStarted = 0;
/** How many recorded clips have actually started playing: for the checks. */
export const recordedPlays = (): number => paStarted;

function clip(take: string): Promise<AudioBuffer | null> {
  let c = paClips.get(take);
  if (!c) {
    c = fetch(`${PA_DIR}${take}.mp3`)
      .then((r) => { if (!r.ok) paLastClip = `${take}: the file answered ${r.status}`; return r.ok ? r.arrayBuffer() : null; })
      // The callback form, which every browser has.
      .then((b) => (b && ctx ? new Promise<AudioBuffer | null>((done) => { ctx!.decodeAudioData(b, done, () => { paLastClip = `${take}: could not be decoded`; done(null); }); }) : null))
      .catch((e: unknown) => { paLastClip = `${take}: could not be fetched (${e instanceof Error ? e.message : String(e)})`; return null; });
    // Keep the clips already heard; forget the oldest when there are a lot of them.
    if (paClips.size >= 120) paClips.delete(paClips.keys().next().value as string);
    paClips.set(take, c);
  }
  return c;
}

function say(line: string, urgent: boolean, only?: string, from = 0): void {
  const takes = paTakes.get(line);
  if (!takes?.length) return;
  // Never the take that was used last time for this line.
  const pool = takes.length > 1 ? takes.filter((t) => t !== paLast.get(line)) : takes;
  const take = only ?? pool[Math.floor(Math.random() * pool.length)]!;
  paLast.set(line, take);
  paUsed.add(take);
  unlockAudio();
  if (!ctx) { paLastClip = `${take}: the sound system has not started`; return; }
  try { window.speechSynthesis?.cancel(); } catch { /* no speech here */ }
  // A story stopped in the middle is remembered, with how far he had got, so he can pick it up again.
  if (paSource && paLong && ctx.currentTime < paEndsAt - 2 && paNowPlaying) {
    paCut = true;
    const had = paStory && paStory.take === paNowPlaying.take ? paStory.times : 0;
    paStory = { ...paNowPlaying, at: paNowPlaying.from + (ctx.currentTime - paNowPlaying.started), times: had + 1 };
  }
  paLong = false;
  paNowPlaying = null;
  stopSource();
  const turn = ++paTurn;
  paSaying = line;
  paBusy = true;
  paUrgent = urgent;
  const next = (): void => {
    if (turn !== paTurn) return;
    paSource = null;
    // A story told to the end is not owed anything.
    if (paStory && paNowPlaying && paStory.take === paNowPlaying.take) paStory = null;
    const done = paNowPlaying;
    paNowPlaying = null;
    const n = paQueue.shift();
    if (n) say(n.line, urgent, n.take, n.from ?? 0);
    else {
      paBusy = false;
      paIdleSince = performance.now();
      // The stands come back up when he stops, and a little louder after a big call.
      duckCrowd(urgent ? 1.3 : 1, 0.25);
      if (urgent) window.setTimeout(() => { if (!paBusy) duckCrowd(1, 0.8); }, 1800);
      // His partner may have something to say about what he just said.
      if (done && paEnded) { try { paEnded(done.line, done.take); } catch { /* the booth carries on */ } }
    }
  };
  void clip(take).then((buf) => {
    if (turn !== paTurn) return;
    // A clip that will not load is skipped in silence: the announcer never changes voice in the middle of a game.
    if (!buf || !ctx || muted || !paOn) return next();
    if (!paGainNode) {
      paGainNode = ctx.createGain();
      paGainNode.connect(ctx.destination);
    }
    paGainNode.gain.value = PA_VOLUME * mix.pa;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(paGainNode);
    src.onended = next;
    paSource = src;
    paStarted++;
    paLastClip = `${take}: playing (${buf.duration.toFixed(1)} seconds)`;
    const start = Math.max(0, Math.min(from, buf.duration - 0.5));
    paLong = buf.duration > 7;
    paEndsAt = ctx.currentTime + buf.duration - start;
    paNowPlaying = { line, take, buf, from: start, started: ctx.currentTime };
    paLog.push(start > 0 ? `${take}@${start.toFixed(1)}` : take);
    if (paLog.length > 60) paLog.shift();
    // The crowd drops under his voice, the way a broadcast mixes it.
    duckCrowd(0.55, 0.08);
    src.start(0, start);
  });
}

function stopSource(): void {
  const s = paSource;
  paSource = null;
  if (s) { s.onended = null; try { s.stop(); } catch { /* already stopped */ } }
}

/** Called when a line has been said to the end and nothing is waiting behind it. */
let paEnded: ((line: string, take: string) => void) | null = null;
export function onPaEnd(f: (line: string, take: string) => void): void { paEnded = f; }
/**
 * Several clips said one after another: "The score:", "home team,", "twenty one", "visitors,", "fourteen". Each is a
 * line, or a line and one particular take of it. Waits behind whatever is being said now; dropped whole if any part of
 * it has no recording.
 */
export function sequence(parts: (string | [string, string])[]): boolean {
  if (muted || !paOn) return false;
  const items = parts.map((x) => (typeof x === 'string' ? { line: x } : { line: x[0], take: x[1] }));
  if (!items.length || items.some((i) => (i.take ? !hasTake(i.line, i.take) : !paTakes.get(i.line)?.length))) return false;
  if (paBusy) { if (paQueue.length > 8) return false; paQueue.push(...items); return true; }
  const [first, ...rest] = items;
  paQueue = rest;
  say(first!.line, false, first!.take);
  return true;
}
/**
 * The home stands spell out the school's letters: the announcer's shouted letters, a dozen of them at once and none
 * quite together, pushed back into the crowd.
 */
export function chant(word: string, rounds = 3): boolean {
  const letters = [...word.toUpperCase().replace(/[^A-Z]/g, '')].slice(0, 5);
  if (muted || !ctx || letters.length < 2) return false;
  const takes = letters.map((ch) => `letter_${ch.charCodeAt(0) - 64}`);
  if (takes.some((t) => !hasTake('letter', t))) return false;
  paLog.push(`chant:${letters.join('')}`);
  void Promise.all(takes.map(clip)).then((bufs) => {
    const c = ctx;
    if (!c || muted || bufs.some((b) => !b)) return;
    const out = c.createGain();
    out.gain.value = 0.16;
    const far = c.createBiquadFilter();
    far.type = 'bandpass'; far.frequency.value = 950; far.Q.value = 0.45;
    far.connect(out); out.connect(bus('crowd'));
    const beat = 0.52;
    let t = c.currentTime + 0.15;
    for (let r = 0; r < rounds; r++) {
      for (const b of bufs) {
        for (let v = 0; v < 12; v++) {
          const src = c.createBufferSource();
          src.buffer = b!;
          src.playbackRate.value = 0.82 + Math.random() * 0.5;
          src.connect(far);
          src.start(t + Math.random() * 0.1);
        }
        t += beat;
      }
      t += beat;
    }
  });
  return true;
}
/** The last clips started, oldest first, with where in the clip a resumed one began: for the checks. */
const paLog: string[] = [];
export const recordedLog = (): string[] => [...paLog];
/** The clip playing now, and the story that was cut off and can be picked up again. */
let paNowPlaying: { line: string; take: string; buf: AudioBuffer; from: number; started: number } | null = null;
let paStory: { line: string; take: string; buf: AudioBuffer; at: number; times: number } | null = null;
/** The crowd under the announcer: 1 is its own level. */
function duckCrowd(level: number, seconds: number): void {
  const n = busNode.crowd;
  if (n && ctx) n.gain.setTargetAtTime(busGain('crowd') * level, ctx.currentTime, seconds);
}
/** The last pause in a clip before time `t`: where a sentence or a phrase begins, so a story is not picked up mid-word. */
function pauseBefore(buf: AudioBuffer, t: number): number {
  const d = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const win = Math.floor(sr * 0.02);
  let quiet = 0;
  for (let i = Math.floor((t - 0.2) * sr); i > win && i > (t - 9) * sr; i -= win) {
    let sum = 0;
    for (let k = i - win; k < i; k++) sum += d[k]! * d[k]!;
    if (Math.sqrt(sum / win) < 0.012) { if (++quiet >= 9) return (i + win * 8) / sr; } else quiet = 0;
  }
  return Math.max(0, t - 2.5);
}
/**
 * Picks a cut-off story up where he left it: a word to lead back in ("So, back to what I was saying"), then the story
 * from the last pause before the interruption. Gives up on a story that has been cut off three times.
 */
export function resumeStory(): boolean {
  const s = paStory;
  if (!s || muted || !paOn || paBusy || !ctx) return false;
  paStory = null;
  paCut = false;
  if (s.times > 3 || s.buf.duration - s.at < 2) return false;
  const lead = paTakes.get('resume')?.length ? 'resume' : paTakes.get('back')?.length ? 'back' : '';
  const from = pauseBefore(s.buf, s.at);
  paStory = { ...s, at: from };   // kept until it is really under way, in case the lead-in is cut off too
  if (lead) { paQueue = [{ line: s.line, take: s.take, from }]; say(lead, false); }
  else { paQueue = []; say(s.line, false, s.take, from); }
  return true;
}
/** Whether a story is waiting to be picked up. */
export const storyWaiting = (): boolean => paStory !== null;

/** Whether the clip playing now is a long one (a story), when it ends, and whether one was cut off since last asked. */
let paLong = false;
let paEndsAt = 0;
let paCut = false;
/** True once after a story was cut off by another line: for the "Anyway. Where was I?" that follows. */
export function storyWasCut(): boolean { const c = paCut; paCut = false; return c; }
/** Whether a particular take has been recorded. */
export const hasTake = (line: string, take: string): boolean => (paTakes.get(line) ?? []).includes(take);
/** Says one particular take of a line, if the announcer is free: for stories told in order. */
export function callTake(line: string, take: string): boolean {
  if (muted || !paOn || paBusy || !hasTake(line, take)) return false;
  paQueue = [];
  say(line, false, take);
  return true;
}

/** The takes used in this game, so a joke or an advertisement is not heard twice in one night. */
const paUsed = new Set<string>();
let paIdleSince = 0;
/** A new game: every line is fresh again. */
export function resetPaGame(): void { paUsed.clear(); }
/** How long the announcer has been quiet, in milliseconds. Zero while he is speaking. */
export const paIdleFor = (): number => (paBusy ? 0 : performance.now() - paIdleSince);
/**
 * Says a take of this line that has not been heard in this game, if the announcer is free and there is one left.
 * For filler, advertisements and jokes: never over another line, never the same one twice in a night.
 */
export function callFresh(line: string): boolean {
  if (muted || !paOn || paBusy) return false;
  const fresh = (paTakes.get(line) ?? []).filter((t) => !paUsed.has(t));
  if (!fresh.length) return false;
  paQueue = [];
  say(line, false, fresh[Math.floor(Math.random() * fresh.length)]!);
  return true;
}

/**
 * A second line, said after the one being spoken now, or at once if the announcer is quiet. It is dropped if there is
 * no recording of it, and a new `call` clears whatever is waiting.
 */
export function follow(line: string): void {
  if (muted || !paOn || !paTakes.get(line)?.length) return;
  if (paBusy) {
    if (paQueue.length < 2) paQueue.push({ line });
    return;
  }
  say(line, false);
}

/** Stops the announcer in mid-line. */
export function hushRecordedPa(): void {
  paQueue = [];
  paTurn++;
  if (paBusy) paIdleSince = performance.now();
  paBusy = false;
  stopSource();
}

// The claps, stomps and drums of the crowd and the band follow the crowd volume, not the effects volume.
for (const group of [crowd, band] as Record<string, unknown>[]) {
  for (const k of Object.keys(group)) {
    const f = group[k];
    if (typeof f === 'function') group[k] = inCrowd(f as (...a: unknown[]) => unknown);
  }
}
