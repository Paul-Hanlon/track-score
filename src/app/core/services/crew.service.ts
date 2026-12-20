import { Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  Firestore,
  arrayRemove,
  arrayUnion,
  deleteField,
  doc,
  increment,
  runTransaction,
  updateDoc,
} from '@angular/fire/firestore';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';
import { CrewRole, JamClock, Penalty, Session, TeamKey } from '../models/session.model';
import {
  ClockAction,
  applyAction,
  carryPenalties,
  clockView,
  newClock,
  pausePenalties,
  penaltyKey,
  penaltyLeft,
  PENALTY_MS,
  settle,
} from '../scrim/jam-clock';
import {
  jamKey,
  jamSeed,
  jamsPerTurn,
  periodJamMove,
  periodWindow,
  scrimFormat,
} from '../scrim/scrim';

/** What a period change replaced, so the jam timer can take it back for a few seconds. */
interface PeriodUndo {
  /** The period moved to. */
  to: number;
  /** When the move was made (this phone's clock). */
  at: number;
  clock: JamClock;
  penalties: Record<string, Penalty>;
  /** The period and jam fields as they were (deleteField() for ones that were absent). */
  fields: Record<string, unknown>;
}

/** How long Undo stays on offer after a period change. */
export const PERIOD_UNDO_MS = 10_000;

/**
 * Officials beyond scorers: the jam timer and penalty trackers, and the volunteer requests the
 * host approves.
 */
@Injectable({ providedIn: 'root' })
export class CrewService {
  private firestore = inject(Firestore);
  private auth = inject(AuthService);
  private sessions = inject(SessionService);

  /** Wall time, ticking so countdowns redraw. */
  readonly now = signal(Date.now());

  private session = this.sessions.currentSession;
  crew = computed(() => this.session()?.crew ?? {});
  jamTimerUid = computed(() => this.crew().jamTimer ?? null);
  amJamTimer = computed(() => !!this.auth.uid() && this.jamTimerUid() === this.auth.uid());
  amPenaltyTracker = computed(() => {
    const uid = this.auth.uid();
    return !!uid && (this.crew().penalties ?? []).includes(uid);
  });
  /** Who may run the clock: the jam timer, and the host who keeps every right. */
  canRunClock = computed(() => this.amJamTimer() || this.sessions.isHost());
  /** With a jam timer the jam number moves on with the clock, not with scorers' buttons. */
  hasJamTimer = computed(() => !!this.jamTimerUid());

  clock = computed(() => this.session()?.clock ?? null);
  /**
   * The clock penalty time follows: only while someone is appointed jam timer. A clock left
   * behind after the jam timer is removed is never run, so penalties go by wall time instead.
   */
  penaltyClock = computed(() => (this.hasJamTimer() ? this.clock() : null));

  /** Time left on a penalty, keeping the host's penalty length even with no jam timer. */
  penaltyLeft(p: Penalty, now: number): number {
    return penaltyLeft(
      p,
      this.penaltyClock() ?? undefined,
      now,
      this.clock()?.penaltyMs ?? PENALTY_MS,
    );
  }
  view = computed(() => {
    const c = this.clock();
    return c ? clockView(c, this.now()) : null;
  });

  /** The jam number on show (moving on as soon as the clock starts the next jam). */
  jamNumber = computed(() => {
    const s = this.session();
    let n = 1;
    if (s?.scrim)
      n = scrimFormat(s.scrim) === 'jams' ? (s.scrim.currentJam ?? 1) : (s.scrim.periodJam ?? 1);
    else if (s?.game) n = s.game.currentJam;
    return n + (this.view()?.pending ?? 0);
  });

  /** The jam the Start button starts: this one if it hasn't been played yet. */
  nextJam = computed(() => this.jamNumber() + (this.clock()?.used ? 1 : 0));

  /** Period count and the period on now, whichever room this is. */
  periods = computed(() => {
    const s = this.session();
    if (s?.scrim) return { n: s.scrim.currentPeriod, of: s.scrim.periods.length };
    if (s?.game) return { n: s.game.currentPeriod, of: s.game.periods.length };
    return null;
  });

  /** The period on now's scheduled first whistle and end (null without times set). */
  periodWindow = computed(() => {
    const s = this.session();
    const p = this.periods();
    if (!s || !p) return null;
    const period = s.scrim ? s.scrim.periods[p.n - 1] : s.game?.periods[p.n - 1];
    return periodWindow(period, this.now());
  });

  /**
   * The period's scheduled time has run out and it has had a jam: no more jams should start.
   * (A period that is running late but hasn't had its first jam yet isn't over.)
   */
  periodOver = computed(() => {
    const w = this.periodWindow();
    return !!w && this.now() >= w.end && this.clock()?.jamStart != null;
  });

  /** What the clock is doing, in words. */
  clockLabel = computed(() => {
    const v = this.view();
    const n = this.jamNumber();
    const p = this.periods();
    if (this.periodOver() && v && v.phase !== 'jam') {
      return p && p.n >= p.of ? 'Final period over' : `Period ${p?.n ?? ''} over`.trim();
    }
    switch (v?.phase) {
      case 'jam':
        return `Jam ${n}`;
      case 'lineup':
        if (v.warning) return `Jam ${this.nextJam()} · 5 second warning`;
        // No jam yet since the clock was reset (a new period): this lineup leads into the first
        return this.clock()?.jamStart == null
          ? `Lineup · jam ${this.nextJam()} next`
          : `Lineup · jam ${n} over`;
      case 'paused':
        return 'Lineup paused';
      default:
        // Back in a period already played: say where it was left.
        return this.clock()?.used
          ? `Jam ${n} over · jam ${this.nextJam()} next`
          : `Waiting for jam ${this.nextJam()}`;
    }
  });

  myRequest = computed(() => {
    const uid = this.auth.uid();
    return uid ? (this.session()?.requests?.[uid] ?? null) : null;
  });
  requests = computed(() => {
    const s = this.session();
    return Object.entries(s?.requests ?? {}).map(([uid, r]) => ({
      uid,
      ...r,
      name: s?.participants[uid]?.displayName || 'Someone',
    }));
  });

  /** The playing teams this penalty tracker watches (null: both). Kept on this phone only. */
  penaltyTeams = signal<TeamKey[] | null>(null);

  private persisting = false;

  constructor() {
    setInterval(() => this.now.set(Date.now()), 250);
    // When the lineup counts down to 0 (or the jam runs out), write the new state so the jam
    // number moves on for everyone. The jam timer's phone does it, and the host's as a backup.
    effect(() => {
      const c = this.clock();
      const now = this.now();
      if (!c || !this.canRunClock() || this.persisting) return;
      const s = settle(c, now);
      if (s.advance > 0 || s.clock.phase !== c.phase) void this.runClock(null);
    });
    // A skater whose penalty time is up leaves the box by themselves. Any penalty tracker's
    // phone (or the jam timer's, or the host's) does it; deleting twice is harmless.
    effect(() => {
      const now = this.now();
      if (!this.amPenaltyTracker() && !this.canRunClock()) return;
      const s = this.session();
      for (const [id, p] of Object.entries(s?.penalties ?? {})) {
        // A queued timer waits for its skater, so their record still gets the penalty.
        if (p.queued || this.autoReleased.has(id) || this.penaltyLeft(p, now) > 0) continue;
        this.autoReleased.add(id);
        void this.release(id).catch(() => this.autoReleased.delete(id));
      }
    });
  }

  /** Penalties this phone has already let out, so it asks once. */
  private autoReleased = new Set<string>();

  private ref() {
    const id = this.sessions.sessionId();
    return id ? doc(this.firestore, 'sessions', id) : null;
  }

  /** Moves the jam number on by `n` in whichever counter this room uses. */
  private advanceUpdates(s: Session, n: number): Record<string, unknown> {
    const u: Record<string, unknown> = {};
    if (n <= 0) return u;
    if (s.scrim) {
      if (scrimFormat(s.scrim) === 'jams') {
        const next = (s.scrim.currentJam ?? 1) + n;
        u['scrim.currentJam'] = next;
        if (!s.scrim.scores[jamKey(next)]) {
          u[`scrim.scores.${jamKey(next)}`] = jamSeed(next, jamsPerTurn(s.scrim));
        }
      } else {
        u['scrim.periodJam'] = (s.scrim.periodJam ?? 1) + n;
      }
    } else if (s.game) {
      u['game.currentJam'] = s.game.currentJam + n;
    }
    return u;
  }

  /**
   * Reads the clock, lets it catch up to now, applies the tap (if any) and writes it all in one
   * transaction, so two phones can never move the jam on twice.
   */
  private async runClock(
    action: ClockAction | null,
    extra?: (s: Session, c: JamClock, advance: number) => Record<string, unknown>,
  ): Promise<void> {
    const ref = this.ref();
    if (!ref || this.persisting) return;
    this.persisting = true;
    try {
      await runTransaction(this.firestore, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const s = snap.data() as Session;
        const stored = s.clock ?? newClock();
        const now = Date.now();
        const settled = settle(stored, now);
        let clock = settled.clock;
        let advance = settled.advance;
        let startedAt = advance > 0 || clock.seq !== stored.seq ? clock.jamStart : null;
        if (action) {
          const r = applyAction(clock, action, now);
          if (r) {
            if (r.clock.seq !== clock.seq) startedAt = r.clock.jamStart;
            clock = r.clock;
            advance += r.advance;
          }
        }
        if (!action && advance === 0 && clock.phase === stored.phase && s.clock) return;
        const updates: Record<string, unknown> = {
          clock,
          ...this.advanceUpdates(s, advance),
          ...(extra ? extra(s, clock, advance) : {}),
        };
        const pens = s.penalties ?? {};
        const reset = action?.type === 'reset';
        if (Object.keys(pens).length && (startedAt !== null || reset)) {
          updates['penalties'] = carryPenalties(
            pens,
            s.clock,
            clock,
            reset ? now : (startedAt ?? now),
          );
        }
        tx.update(ref, updates);
      });
    } catch (err) {
      console.warn('Clock update rejected', err);
    } finally {
      this.persisting = false;
    }
  }

  async clockAction(action: ClockAction): Promise<void> {
    // A background catch-up write may be in flight: wait for it rather than drop the tap.
    while (this.persisting) await new Promise((r) => setTimeout(r, 50));
    return this.runClock(action);
  }

  /**
   * Moves to another period (host, or the jam timer). The clock goes back to waiting for the
   * first whistle and penalties are carried over, paused. A new period starts at jam 1; going
   * back to one already played returns to the jam it was left on, so the next start moves on
   * from there.
   */
  async setPeriod(n: number): Promise<void> {
    const s = this.session();
    if (!s) return;
    if (!s.clock) {
      return s.scrim ? this.sessions.setScrimPeriod(n) : this.sessions.setGamePeriod(n);
    }
    while (this.persisting) await new Promise((r) => setTimeout(r, 50));
    const jams = !!s.scrim && scrimFormat(s.scrim) === 'jams';
    let undo: PeriodUndo | null = null;
    await this.runClock({ type: 'reset', keepUsed: jams }, (doc, clock, advance) => {
      // Rerun on each transaction attempt: keep only what the committed one replaced.
      undo = this.undoFor(doc, n);
      // Whether a jam got under way in the period being left (read before the reset).
      const played = !!doc.clock?.used || advance > 0;
      if (doc.scrim) {
        if (n < 1 || n > doc.scrim.periods.length) return {};
        // The jams format counts jams across the whole scrim: nothing to remember.
        if (jams) return { 'scrim.currentPeriod': n, 'scrim.periodJam': 1 };
        const from = doc.scrim.currentPeriod;
        const jam = (doc.scrim.periodJam ?? 1) + advance;
        const m = periodJamMove(from, jam, n, doc.scrim.periodEndJams, played);
        return {
          'scrim.currentPeriod': n,
          'scrim.periodJam': m.jam,
          'scrim.periodEndJams': m.ends,
          ...(m.resumed ? { clock: { ...clock, used: true } } : {}),
        };
      }
      if (!doc.game || n < 1 || n > doc.game.periods.length) return {};
      const jam = doc.game.currentJam + advance;
      const m = periodJamMove(doc.game.currentPeriod, jam, n, doc.game.periodEndJams, played);
      return {
        'game.currentPeriod': n,
        'game.currentJam': m.jam,
        'game.periodEndJams': m.ends,
        ...(m.resumed ? { clock: { ...clock, used: true } } : {}),
      };
    });
    if (undo) this.periodUndo.set(undo);
  }

  /** The last period change, while it can still be taken back. */
  private periodUndo = signal<PeriodUndo | null>(null);
  undoablePeriodMove = computed(() => {
    const u = this.periodUndo();
    return u && this.now() - u.at < PERIOD_UNDO_MS ? { to: u.to } : null;
  });

  private undoFor(doc: Session, to: number): PeriodUndo | null {
    const del = deleteField();
    let fields: Record<string, unknown>;
    if (doc.scrim) {
      if (to < 1 || to > doc.scrim.periods.length) return null;
      fields = {
        'scrim.currentPeriod': doc.scrim.currentPeriod,
        'scrim.periodJam': doc.scrim.periodJam ?? del,
        'scrim.periodEndJams': doc.scrim.periodEndJams ?? del,
        ...(doc.scrim.currentJam != null ? { 'scrim.currentJam': doc.scrim.currentJam } : {}),
      };
    } else if (doc.game) {
      if (to < 1 || to > doc.game.periods.length) return null;
      fields = {
        'game.currentPeriod': doc.game.currentPeriod,
        'game.currentJam': doc.game.currentJam,
        'game.periodEndJams': doc.game.periodEndJams ?? del,
      };
    } else return null;
    return {
      to,
      at: Date.now(),
      clock: doc.clock ?? newClock(),
      penalties: doc.penalties ?? {},
      fields,
    };
  }

  /**
   * Takes the last period change back: the period, its jam and the clock as they were. The
   * clock's times are wall times, so a jam that was running carries on as if never stopped, and
   * penalties pick up their time from before. Does nothing once the new period has got going.
   */
  async undoPeriodMove(): Promise<void> {
    const u = this.periodUndo();
    const ref = this.ref();
    this.periodUndo.set(null);
    if (!u || !ref) return;
    while (this.persisting) await new Promise((r) => setTimeout(r, 50));
    this.persisting = true;
    try {
      await runTransaction(this.firestore, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const s = snap.data() as Session;
        const cur = s.scrim ? s.scrim.currentPeriod : s.game?.currentPeriod;
        if (cur !== u.to || s.clock?.phase !== 'idle') return;
        // Penalties carried over by the move get their time back; ones added since stay.
        const penalties: Record<string, Penalty> = {};
        for (const [id, p] of Object.entries(s.penalties ?? {})) {
          const b = u.penalties[id];
          penalties[id] = b
            ? { ...p, servedMs: b.servedMs, since: b.since, seq: b.seq, paused: !!b.paused }
            : p;
        }
        tx.update(ref, { ...u.fields, clock: u.clock, penalties });
      });
    } catch (err) {
      console.warn('Undo rejected', err);
    } finally {
      this.persisting = false;
    }
  }

  // ---- Volunteering ----

  async volunteer(role: CrewRole, team?: TeamKey | 'all'): Promise<void> {
    const ref = this.ref();
    const uid = this.auth.uid();
    if (!ref || !uid) return;
    await updateDoc(ref, { [`requests.${uid}`]: team ? { role, team } : { role } });
  }

  async withdraw(): Promise<void> {
    const ref = this.ref();
    const uid = this.auth.uid();
    if (!ref || !uid) return;
    await updateDoc(ref, { [`requests.${uid}`]: deleteField() });
  }

  async decline(uid: string): Promise<void> {
    const ref = this.ref();
    if (ref) await updateDoc(ref, { [`requests.${uid}`]: deleteField() });
  }

  /** Host: give the volunteer the role they asked for. */
  async approve(uid: string): Promise<void> {
    const s = this.session();
    const r = s?.requests?.[uid];
    if (!s || !r) return;
    if (r.role === 'scorer') {
      if (s.scrim) {
        if (r.team && r.team !== 'all') await this.sessions.assignScrimKeeper(uid, r.team);
      } else if (r.team === 'all') {
        await this.sessions.promoteToScoreKeeperAllTeams(uid);
      } else if (r.team) {
        await this.sessions.promoteToScoreKeeper(uid, r.team);
      }
      await this.decline(uid);
    } else if (r.role === 'jamTimer') {
      await this.appointJamTimer(uid);
    } else {
      await this.appointPenaltyTracker(uid);
    }
  }

  /** Host: make someone the jam timer (one at a time). Also clears their request. */
  async appointJamTimer(uid: string): Promise<void> {
    const ref = this.ref();
    const s = this.session();
    if (!ref || !s) return;
    const u: Record<string, unknown> = {
      'crew.jamTimer': uid,
      [`requests.${uid}`]: deleteField(),
    };
    if (!s.clock) u['clock'] = newClock();
    await updateDoc(ref, u);
  }

  async appointPenaltyTracker(uid: string): Promise<void> {
    const ref = this.ref();
    if (!ref) return;
    await updateDoc(ref, {
      'crew.penalties': arrayUnion(uid),
      [`requests.${uid}`]: deleteField(),
    });
  }

  /** Host: take someone off the jam timer and penalty tracker jobs. */
  async removeFromCrew(uid: string): Promise<void> {
    const ref = this.ref();
    if (!ref) return;
    const u: Record<string, unknown> = { 'crew.penalties': arrayRemove(uid) };
    if (this.jamTimerUid() === uid) u['crew.jamTimer'] = null;
    await updateDoc(ref, u);
  }

  // ---- Penalties ----

  /**
   * The penalty timer: a skater has sat down, so their time starts now. It waits in this
   * tracker's queue until they tap who it was.
   */
  async queuePenalty(): Promise<void> {
    const ref = this.ref();
    const uid = this.auth.uid();
    if (!ref || !uid) return;
    const c = this.penaltyClock();
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const p: Penalty = {
      team: 'team1',
      player: '',
      queued: true,
      servedMs: 0,
      since: Date.now(),
      seq: c?.seq ?? 0,
      startedBy: uid,
      // Between jams with the clocks paused, a new penalty waits too.
      ...(this.penaltiesPaused() ? { paused: true } : {}),
    };
    await updateDoc(ref, { [`penalties.${id}`]: p });
  }

  /** My timers waiting for a skater, oldest first: the next tap takes the first. */
  myQueue = computed(() => {
    const uid = this.auth.uid();
    return Object.entries(this.session()?.penalties ?? {})
      .filter(([, p]) => p.queued && p.startedBy === uid)
      .sort(([a, p], [b, q]) => p.since - q.since || a.localeCompare(b))
      .map(([id, p]) => ({ id, ...p }));
  });

  /**
   * Gives the oldest queued timer to this skater. Already in the box, it stacks onto their
   * penalty (served back to back); otherwise the queued timer becomes theirs, time and all.
   */
  async assignPenalty(team: TeamKey, player: string): Promise<boolean> {
    const ref = this.ref();
    const next = this.myQueue()[0];
    if (!ref || !next) return false;
    const pens = this.session()?.penalties ?? {};
    const inBox = Object.entries(pens).find(
      ([, p]) => !p.queued && p.team === team && p.player === player,
    );
    if (inBox) {
      const [id, p] = inBox;
      await updateDoc(ref, {
        [`penalties.${id}.count`]: (p.count ?? 1) + 1,
        [`penalties.${next.id}`]: deleteField(),
        ...this.tally(team, player, 1),
      });
    } else {
      await updateDoc(ref, {
        [`penalties.${next.id}.team`]: team,
        [`penalties.${next.id}.player`]: player,
        [`penalties.${next.id}.queued`]: deleteField(),
        ...this.tally(team, player, 1),
      });
    }
    return true;
  }

  /** A timer started by mistake: drop it from the queue. */
  async dropQueued(id: string): Promise<void> {
    const ref = this.ref();
    if (ref) await updateDoc(ref, { [`penalties.${id}`]: deleteField() });
  }

  /** The update that counts (or, for a mistake, uncounts) one penalty on a skater's record. */
  private tally(team: TeamKey, player: string, by: 1 | -1): Record<string, unknown> {
    return { [`penaltyTally.${team}.${penaltyKey(player)}`]: increment(by) };
  }

  /** Host: how many penalties a skater may get before fouling out. */
  async setMaxPenalties(n: number): Promise<void> {
    const ref = this.ref();
    if (ref) await updateDoc(ref, { maxPenalties: n });
  }

  /** Amend a skater's record by one (never below 0); nobody goes in or out of the box. */
  async adjustPenalties(team: TeamKey, player: string, by: 1 | -1): Promise<void> {
    const ref = this.ref();
    if (!ref || (by < 0 && this.penaltiesGiven(team, player) <= 0)) return;
    await updateDoc(ref, this.tally(team, player, by));
  }

  /** The wrong skater was picked: move one penalty from their record to the right one's. */
  async movePenalty(team: TeamKey, from: string, to: string): Promise<void> {
    const ref = this.ref();
    if (!ref || from === to || this.penaltiesGiven(team, from) <= 0) return;
    await updateDoc(ref, { ...this.tally(team, from, -1), ...this.tally(team, to, 1) });
  }

  /** Penalties given to a skater so far this game. */
  penaltiesGiven(team: TeamKey, player: string): number {
    return Math.max(0, this.session()?.penaltyTally?.[team]?.[penaltyKey(player)] ?? 0);
  }

  /**
   * True while the penalty clocks are paused (only without a jam timer). Any paused penalty
   * counts, so one started by the other tracker mid-tap still gets a Resume button.
   */
  penaltiesPaused = computed(() => {
    const s = this.session();
    return !this.penaltyClock() && Object.values(s?.penalties ?? {}).some((p) => p.paused);
  });

  /**
   * No jam timer: the penalty tracker pauses or restarts every penalty clock. Reads the box
   * fresh, so a penalty the other tracker has just started is included.
   */
  async pausePenaltyClocks(pause: boolean): Promise<void> {
    const ref = this.ref();
    if (!ref) return;
    try {
      await runTransaction(this.firestore, async (tx) => {
        const snap = await tx.get(ref);
        const s = snap.data() as Session | undefined;
        if (!s || (s.clock && s.crew?.jamTimer) || !s.penalties) return;
        const next = pausePenalties(s.penalties, pause, Date.now());
        const u: Record<string, unknown> = {};
        for (const [id, p] of Object.entries(next)) {
          if (p !== s.penalties[id]) u[`penalties.${id}`] = p;
        }
        if (Object.keys(u).length) tx.update(ref, u);
      });
    } catch (err) {
      console.warn('Penalty pause rejected', err);
    }
  }

  /** Takes one penalty off (a mistaken tap); the last one lets them out. */
  async cancelPenalty(id: string): Promise<void> {
    const ref = this.ref();
    const p = this.session()?.penalties?.[id];
    if (!ref || !p) return;
    const undo = this.tally(p.team, p.player, -1);
    if ((p.count ?? 1) > 1) {
      await updateDoc(ref, { [`penalties.${id}.count`]: (p.count ?? 1) - 1, ...undo });
    } else {
      await updateDoc(ref, { [`penalties.${id}`]: deleteField(), ...undo });
    }
  }

  async release(id: string): Promise<void> {
    const ref = this.ref();
    if (ref) await updateDoc(ref, { [`penalties.${id}`]: deleteField() });
  }
}
