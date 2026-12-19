import { JamClock, Penalty } from '../models/session.model';

export const JAM_MS = 120_000;
export const LINEUP_MS = 30_000;
export const PENALTY_MS = 30_000;
/** The lineup's last seconds are flagged as the warning before the whistle. */
export const WARNING_MS = 5_000;
/** A penalty's last seconds: the skater stands up, ready to go back. */
export const PENALTY_STAND_MS = 10_000;

export function newClock(previous?: Partial<JamClock>): JamClock {
  return {
    phase: 'idle',
    seq: previous?.seq ?? 0,
    jamMs: previous?.jamMs ?? JAM_MS,
    lineupMs: previous?.lineupMs ?? LINEUP_MS,
    penaltyMs: previous?.penaltyMs ?? PENALTY_MS,
    jamStart: null,
    endedAt: null,
    lineupStart: null,
    lineupFrom: previous?.lineupMs ?? LINEUP_MS,
    pausedLeft: null,
    used: false,
  };
}

/** A stretch of jam time, in which penalties count down. */
export interface JamWindow {
  seq: number;
  start: number;
  end: number;
}

function windowOf(c: JamClock): JamWindow | null {
  if (c.jamStart === null || c.phase === 'idle') return null;
  const natural = c.jamStart + c.jamMs;
  return {
    seq: c.seq,
    start: c.jamStart,
    end: c.phase === 'jam' ? natural : Math.min(c.endedAt ?? natural, natural),
  };
}

function startJam(c: JamClock, at: number): JamClock {
  return {
    ...c,
    phase: 'jam',
    seq: c.seq + 1,
    jamStart: at,
    endedAt: null,
    lineupStart: null,
    lineupFrom: c.lineupMs,
    pausedLeft: null,
    used: true,
  };
}

export interface Settled {
  clock: JamClock;
  /** How many times the jam number moves on. */
  advance: number;
  /** Jam time from the stored clock's jam onwards, for penalties. */
  windows: JamWindow[];
}

/**
 * What the clock shows at `now`: a jam whose time is up becomes lineup, and a lineup that has
 * counted down starts the next jam (at most one, so each write moves the jam number by one).
 */
export function settle(clock: JamClock, now: number): Settled {
  let c = clock;
  let advance = 0;
  const windows: JamWindow[] = [];
  for (let i = 0; i < 4; i++) {
    if (c.phase === 'jam' && c.jamStart !== null && now >= c.jamStart + c.jamMs) {
      const end = c.jamStart + c.jamMs;
      c = { ...c, phase: 'lineup', endedAt: null, lineupStart: end, lineupFrom: c.lineupMs };
      continue;
    }
    if (
      c.phase === 'lineup' &&
      c.lineupStart !== null &&
      advance === 0 &&
      now >= c.lineupStart + c.lineupFrom
    ) {
      const w = windowOf(c);
      if (w) windows.push(w);
      if (c.used) advance++;
      c = startJam(c, c.lineupStart + c.lineupFrom);
      continue;
    }
    break;
  }
  const last = windowOf(c);
  if (last) windows.push(last);
  return { clock: c, advance, windows };
}

export type ClockAction =
  | { type: 'start' }
  | { type: 'lineup' }
  | { type: 'end' }
  | { type: 'resume' }
  | { type: 'pause' }
  | { type: 'restart'; fromMs: number }
  | { type: 'reset'; keepUsed: boolean }
  | { type: 'settings'; jamMs: number; lineupMs: number; penaltyMs: number };

/** True when the jam timer can go back into a jam they ended early. */
export function canResume(c: JamClock, now: number): boolean {
  return (
    (c.phase === 'lineup' || c.phase === 'paused') &&
    c.endedAt !== null &&
    c.jamStart !== null &&
    now < c.jamStart + c.jamMs
  );
}

/** Applies a jam timer's tap to a settled clock. Returns null when it does nothing. */
export function applyAction(
  c: JamClock,
  action: ClockAction,
  now: number,
): { clock: JamClock; advance: number } | null {
  switch (action.type) {
    case 'start':
      if (c.phase === 'jam') return null;
      return { clock: startJam(c, now), advance: c.used ? 1 : 0 };
    case 'lineup':
      // A new period (or the first jam): count the lineup down, then the jam starts itself.
      if (c.phase !== 'idle') return null;
      return {
        clock: {
          ...c,
          phase: 'lineup',
          jamStart: null,
          endedAt: null,
          lineupStart: now,
          lineupFrom: c.lineupMs,
          pausedLeft: null,
        },
        advance: 0,
      };
    case 'end':
      if (c.phase !== 'jam') return null;
      return {
        clock: { ...c, phase: 'lineup', endedAt: now, lineupStart: now, lineupFrom: c.lineupMs },
        advance: 0,
      };
    case 'resume':
      if (!canResume(c, now)) return null;
      // The jam's clock never stopped: back in, it shows the time as if it had not ended.
      return {
        clock: { ...c, phase: 'jam', endedAt: null, lineupStart: null, pausedLeft: null },
        advance: 0,
      };
    case 'pause':
      if (c.phase !== 'lineup' || c.lineupStart === null) return null;
      return {
        clock: {
          ...c,
          phase: 'paused',
          pausedLeft: Math.max(0, c.lineupStart + c.lineupFrom - now),
          lineupStart: null,
        },
        advance: 0,
      };
    case 'restart':
      if (c.phase !== 'lineup' && c.phase !== 'paused') return null;
      return {
        clock: {
          ...c,
          phase: 'lineup',
          lineupStart: now,
          lineupFrom: action.fromMs,
          pausedLeft: null,
        },
        advance: 0,
      };
    case 'reset':
      return {
        clock: { ...newClock(c), used: action.keepUsed ? c.used : false },
        advance: 0,
      };
    case 'settings':
      return {
        clock: {
          ...c,
          jamMs: action.jamMs,
          lineupMs: action.lineupMs,
          penaltyMs: action.penaltyMs,
          lineupFrom: c.phase === 'idle' ? action.lineupMs : c.lineupFrom,
        },
        advance: 0,
      };
  }
}

/** What to show for the clock at `now`. */
export interface ClockView {
  phase: 'idle' | 'jam' | 'lineup' | 'paused';
  /** Time left on the jam or lineup (ms). */
  leftMs: number;
  /** In the lineup's last seconds. */
  warning: boolean;
  canResume: boolean;
  /** The jam number moves on by this much once the write lands. */
  pending: number;
}

export function clockView(clock: JamClock, now: number): ClockView {
  const { clock: c, advance } = settle(clock, now);
  let leftMs = 0;
  if (c.phase === 'jam' && c.jamStart !== null) leftMs = c.jamStart + c.jamMs - now;
  else if (c.phase === 'lineup' && c.lineupStart !== null)
    leftMs = c.lineupStart + c.lineupFrom - now;
  else if (c.phase === 'paused') leftMs = c.pausedLeft ?? 0;
  leftMs = Math.max(0, leftMs);
  return {
    phase: c.phase,
    leftMs,
    warning: c.phase === 'lineup' && leftMs <= WARNING_MS,
    canResume: canResume(c, now),
    pending: advance,
  };
}

/** Penalty time served by `at`: with a jam clock only jam time counts, else wall time. */
export function served(p: Penalty, windows: JamWindow[] | null, at: number): number {
  if (!windows) return p.paused ? p.servedMs : p.servedMs + Math.max(0, at - p.since);
  let ms = p.servedMs;
  for (const w of windows) {
    if (w.seq < p.seq) continue;
    ms += Math.max(0, Math.min(w.end, at) - Math.max(p.since, w.start));
  }
  return ms;
}

/**
 * No jam timer: pause (or restart) every penalty clock, e.g. when the jam ends. Paused
 * penalties keep the time they've served.
 */
export function pausePenalties(
  penalties: Record<string, Penalty>,
  pause: boolean,
  now: number,
): Record<string, Penalty> {
  const out: Record<string, Penalty> = {};
  for (const [id, p] of Object.entries(penalties)) {
    // Only change the ones that need it: restarting a running clock would lose its time.
    if (!!p.paused === pause) out[id] = p;
    else
      out[id] = pause
        ? { ...p, servedMs: served(p, null, now), since: now, paused: true }
        : { ...p, since: now, paused: false };
  }
  return out;
}

/** Penalty time left at `now` (never below 0). */
export function penaltyLeft(
  p: Penalty,
  clock: JamClock | undefined,
  now: number,
  fallbackMs = PENALTY_MS,
): number {
  const windows = clock ? settle(clock, now).windows : null;
  const total = (clock?.penaltyMs ?? fallbackMs) * (p.count ?? 1);
  return Math.max(0, total - served(p, windows, now));
}

/**
 * Before a new jam starts (or the clock resets), carry every penalty's served time forward so
 * it keeps counting from the new jam.
 */
export function carryPenalties(
  penalties: Record<string, Penalty>,
  before: JamClock | undefined,
  after: JamClock,
  at: number,
): Record<string, Penalty> {
  const windows = before ? settle(before, at).windows : null;
  const out: Record<string, Penalty> = {};
  for (const [id, p] of Object.entries(penalties)) {
    out[id] = {
      ...p,
      servedMs: Math.min(after.penaltyMs, served(p, windows, at)),
      // Never earlier than it started: a penalty begun just after a jam started counts from then.
      since: Math.max(p.since, after.jamStart ?? at),
      seq: after.seq,
      // From here the jam clock decides when penalty time runs.
      paused: false,
    };
  }
  return out;
}

/** m:ss for a countdown, rounding up so 0:00 only shows at the end. */
export function formatClock(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/** Penalties before a skater fouls out, unless the host sets otherwise. */
export const DEFAULT_MAX_PENALTIES = 7;

/** A skater's key in the penalty tally: their label with anything but letters and digits as _. */
export function penaltyKey(player: string): string {
  return player.replace(/[^A-Za-z0-9]/g, '_') || '_';
}
