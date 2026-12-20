import { Injectable, inject, signal, computed, OnDestroy } from '@angular/core';
import {
  Firestore,
  collection,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  query,
  where,
  getDocs,
  onSnapshot,
  Timestamp,
  Unsubscribe,
  arrayUnion,
  arrayRemove,
} from '@angular/fire/firestore';
import { AuthService } from './auth.service';
import { AnalyticsService } from './analytics.service';
import {
  Player,
  Session,
  TeamKey,
  TeamColor,
  SavedSession,
  SessionType,
  ScrimFormat,
  ScrimTops,
} from '../models/session.model';
import {
  SCRIM_TEAMS,
  createScrim,
  currentMatchup,
  currentScoreKey,
  jamKey,
  jamSeed,
  jamsPerTurn,
  MAX_JAMS_PER_TURN,
  keeperTeamOf,
  offTeam,
  scrimFormat,
  scrimHasScores,
  gameClock,
  periodJamMove,
} from '../scrim/scrim';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private firestore = inject(Firestore);
  private authService = inject(AuthService);
  private analyticsService = inject(AnalyticsService);
  private unsubscribe: Unsubscribe | null = null;

  currentSession = signal<Session | null>(null);
  /** Where loading the current session has got to, so pages never just sit blank. */
  sessionStatus = signal<'idle' | 'loading' | 'ready' | 'missing' | 'error'>('idle');

  sessionId = signal<string | null>(null);

  myRole = computed(() => {
    const session = this.currentSession();
    const uid = this.authService.uid();
    if (!session || !uid) return 'viewer';
    return session.participants[uid]?.role ?? 'viewer';
  });

  myTeams = computed<TeamKey[]>(() => {
    const session = this.currentSession();
    const uid = this.authService.uid();
    if (!session || !uid) return [];
    const teams: TeamKey[] = [];
    if (session.teams.team1.scoreKeeperUid === uid) teams.push('team1');
    if (session.teams.team2.scoreKeeperUid === uid) teams.push('team2');
    if (session.teams.team3?.scoreKeeperUid === uid) teams.push('team3');
    return teams;
  });

  isHost = computed(() => this.myRole() === 'host');

  isScrim = computed(() => !!this.currentSession()?.scrim);

  /** The scrim period currently being played (null outside a scrim). */
  scrimPeriod = computed(() => {
    const scrim = this.currentSession()?.scrim;
    return scrim ? (scrim.periods[scrim.currentPeriod - 1] ?? null) : null;
  });

  /** The team I keep score for in a scrim, whichever period it is. */
  myScrimTeam = computed<TeamKey | null>(() => {
    const scrim = this.currentSession()?.scrim;
    const uid = this.authService.uid();
    return scrim && uid ? keeperTeamOf(scrim, uid) : null;
  });

  /** Who is playing right now: the current period's teams, or the current jam's. */
  scrimMatchup = computed(() => {
    const scrim = this.currentSession()?.scrim;
    return scrim ? currentMatchup(scrim) : null;
  });

  /** The scores entry being played right now (`pN` or `jN`). */
  scrimScoreKey = computed(() => {
    const scrim = this.currentSession()?.scrim;
    return scrim ? currentScoreKey(scrim) : null;
  });

  /** True while my team is the one sitting out, so my phone should show score controls. */
  amScrimScoring = computed(() => {
    const scrim = this.currentSession()?.scrim;
    const matchup = this.scrimMatchup();
    const team = this.myScrimTeam();
    return !!scrim && scrim.phase === 'live' && !!matchup && !!team && offTeam(matchup) === team;
  });

  roomCode = computed(() => this.currentSession()?.roomCode ?? '');

  async createSession(type: SessionType = 'standard'): Promise<string> {
    const uid = this.authService.uid();
    const displayName = this.authService.displayName();
    if (!uid) throw new Error('Not authenticated');

    const roomCode = this.generateRoomCode();
    const sessionsRef = collection(this.firestore, 'sessions');
    const docRef = doc(sessionsRef);

    const session: Omit<Session, 'id'> = {
      roomCode,
      hostUid: uid,
      status: 'active',
      createdAt: Timestamp.now(),
      type,
      teams: {
        team1: { name: '', color: 'blue', score: 0, scoreKeeperUid: null },
        team2: { name: '', color: 'white', score: 0, scoreKeeperUid: null },
      },
      participants: {
        [uid]: { displayName, role: 'host' },
      },
    };

    if (type === 'scrim') {
      // Jerseys change every period, so team colours come from the scrim schedule.
      session.teams = {
        team1: { name: '', color: 'white', score: 0, scoreKeeperUid: null },
        team2: { name: '', color: 'black', score: 0, scoreKeeperUid: null },
        team3: { name: '', color: 'white', score: 0, scoreKeeperUid: null },
      };
      session.scrim = createScrim();
    } else {
      session.game = gameClock();
    }

    await setDoc(docRef, session);
    this.saveToHistory(docRef.id, roomCode, 'host');
    this.analyticsService.trackSessionCreate(roomCode, type);
    return docRef.id;
  }

  async joinSession(roomCode: string): Promise<{ id: string; isScrim: boolean } | null> {
    const uid = this.authService.uid();
    const displayName = this.authService.displayName();
    if (!uid) throw new Error('Not authenticated');

    const sessionsRef = collection(this.firestore, 'sessions');
    const q = query(
      sessionsRef,
      where('roomCode', '==', roomCode.toUpperCase()),
      where('status', '==', 'active'),
    );
    const snapshot = await getDocs(q);

    if (snapshot.empty) return null;

    const sessionDoc = snapshot.docs[0];
    const sessionData = sessionDoc.data() as Session;

    // Don't overwrite if already a participant
    if (!sessionData.participants[uid]) {
      await updateDoc(sessionDoc.ref, {
        [`participants.${uid}`]: { displayName, role: 'viewer' },
      });
    }

    this.saveToHistory(sessionDoc.id, roomCode.toUpperCase(), 'viewer');
    this.analyticsService.trackSessionJoin(roomCode.toUpperCase());
    return { id: sessionDoc.id, isScrim: !!sessionData.scrim };
  }

  listenToSession(sessionId: string): void {
    this.stopListening();
    this.sessionId.set(sessionId);

    this.sessionStatus.set('loading');

    const docRef = doc(this.firestore, 'sessions', sessionId);
    this.unsubscribe = onSnapshot(
      docRef,
      (snapshot) => {
        if (snapshot.exists()) {
          this.currentSession.set({ id: snapshot.id, ...snapshot.data() } as Session);
          this.sessionStatus.set('ready');
        } else {
          this.currentSession.set(null);
          this.sessionStatus.set('missing');
        }
      },
      (err) => {
        // The listener stops after an error (e.g. permissions, or offline too long): say so
        // and let the user retry rather than leaving an empty page.
        console.warn('Session listener failed', err);
        this.sessionStatus.set('error');
      },
    );
  }

  /** Start listening again after a failure. */
  retrySession(): void {
    const id = this.sessionId();
    if (id) this.listenToSession(id);
  }

  async setTeamName(team: TeamKey, name: string): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, { [`teams.${team}.name`]: name });
    this.analyticsService.trackTeamNameChange(team);
  }

  async setTeamPlayers(team: TeamKey, players: Player[]): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    await updateDoc(doc(this.firestore, 'sessions', id), { [`teams.${team}.players`]: players });
  }

  /** Move one player between teams in a single write, so nobody sees them on both or neither. */
  async movePlayer(from: TeamKey, index: number, to: TeamKey): Promise<void> {
    const id = this.sessionId();
    const teams = this.currentSession()?.teams;
    if (!id || !teams || from === to) return;
    const source = teams[from]?.players ?? [];
    const player = source[index];
    if (!player) return;
    await updateDoc(doc(this.firestore, 'sessions', id), {
      [`teams.${from}.players`]: source.filter((_, i) => i !== index),
      [`teams.${to}.players`]: [...(teams[to]?.players ?? []), player],
    });
  }

  async setTeamColor(team: TeamKey, color: TeamColor): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, { [`teams.${team}.color`]: color });
    this.analyticsService.trackTeamColorChange(team, color);
  }

  async promoteToScoreKeeper(uid: string, team: TeamKey): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, {
      [`participants.${uid}.role`]: 'scoreKeeper',
      [`teams.${team}.scoreKeeperUid`]: uid,
    });
    this.analyticsService.trackPromoteScoreKeeper(team);
  }

  async promoteToScoreKeeperAllTeams(uid: string): Promise<void> {
    const id = this.sessionId();
    const session = this.currentSession();
    if (!id || !session) return;

    const updates: Record<string, unknown> = {
      [`participants.${uid}.role`]: 'scoreKeeper',
      'teams.team1.scoreKeeperUid': uid,
      'teams.team2.scoreKeeperUid': uid,
    };
    if (session.teams.team3) {
      updates['teams.team3.scoreKeeperUid'] = uid;
    }

    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, updates);
    this.analyticsService.trackPromoteAllTeams();
  }

  /** Make someone a scrim scorer for their team: they score every period their team is off. */
  async assignScrimKeeper(uid: string, team: TeamKey): Promise<void> {
    const id = this.sessionId();
    if (!id || !this.currentSession()?.scrim) return;
    const updates: Record<string, unknown> = {
      [`participants.${uid}.role`]: 'scoreKeeper',
      [`scrim.keepers.${team}`]: arrayUnion(uid),
    };
    for (const other of SCRIM_TEAMS.filter((t) => t !== team)) {
      updates[`scrim.keepers.${other}`] = arrayRemove(uid);
    }
    await updateDoc(doc(this.firestore, 'sessions', id), updates);
    this.analyticsService.trackPromoteScoreKeeper(team);
  }

  /**
   * Host switches the running order between periods and jams, or changes how many periods
   * there are. Only before any point is scored; scorers and team names are kept.
   */
  async setScrimFormat(format: ScrimFormat, count: number): Promise<void> {
    const id = this.sessionId();
    const scrim = this.currentSession()?.scrim;
    if (!id || !scrim || scrimHasScores(scrim)) return;
    await updateDoc(doc(this.firestore, 'sessions', id), {
      scrim: createScrim(format, count, scrim),
    });
  }

  /**
   * Jams format: how many jams in a row each pair plays. Only before any point is scored;
   * the jam count restarts so every seeded jam matches the new rotation.
   */
  async setScrimJamsPerTurn(perTurn: number): Promise<void> {
    const id = this.sessionId();
    const scrim = this.currentSession()?.scrim;
    if (!id || !scrim || scrimHasScores(scrim)) return;
    const k = Math.min(MAX_JAMS_PER_TURN, Math.max(1, Math.round(perTurn)));
    await updateDoc(doc(this.firestore, 'sessions', id), {
      'scrim.jamsPerTurn': k,
      'scrim.currentJam': 1,
      'scrim.scores': { [jamKey(1)]: jamSeed(1, k) },
    });
  }

  /** Host sets how many top colours there are and which. Display only, so allowed any time. */
  async setScrimTops(tops: ScrimTops): Promise<void> {
    const id = this.sessionId();
    if (!id || !this.currentSession()?.scrim) return;
    await updateDoc(doc(this.firestore, 'sessions', id), { 'scrim.tops': tops });
  }

  /**
   * Jams format: move to the next (or previous) jam. The current scorers and the host can do
   * this. A jam reached for the first time gets zero scores for its two teams.
   */
  async changeScrimJam(delta: 1 | -1): Promise<void> {
    const id = this.sessionId();
    const scrim = this.currentSession()?.scrim;
    if (!id || !scrim || scrimFormat(scrim) !== 'jams' || scrim.phase !== 'live') return;
    const next = (scrim.currentJam ?? 1) + delta;
    if (next < 1) return;
    const updates: Record<string, unknown> = { 'scrim.currentJam': next, ...this.unplayed() };
    if (!scrim.scores[jamKey(next)]) {
      updates[`scrim.scores.${jamKey(next)}`] = jamSeed(next, jamsPerTurn(scrim));
    }
    try {
      await updateDoc(doc(this.firestore, 'sessions', id), updates);
    } catch (err) {
      // Someone else moved the jam first; the snapshot brings us up to date.
      console.warn('Jam change rejected', err);
    }
  }

  /**
   * Periods format: count the jam within the period on (or back). Scores stay per period. The
   * current scorers and the host can do this.
   */
  async changePeriodJam(delta: 1 | -1): Promise<void> {
    const id = this.sessionId();
    const scrim = this.currentSession()?.scrim;
    if (!id || !scrim || scrimFormat(scrim) !== 'periods' || scrim.phase !== 'live') return;
    const next = (scrim.periodJam ?? 1) + delta;
    if (next < 1) return;
    try {
      await updateDoc(doc(this.firestore, 'sessions', id), {
        'scrim.periodJam': next,
        ...this.unplayed(),
      });
    } catch (err) {
      console.warn('Jam change rejected', err);
    }
  }

  /**
   * The host moved the jam number by hand: with a jam clock running, the jam now on show has
   * not been played, so the clock's next start keeps it rather than moving on again.
   */
  private unplayed(): Record<string, unknown> {
    return this.currentSession()?.clock && this.isHost() ? { 'clock.used': false } : {};
  }

  /** Once a jam timer is appointed, the jam number moves with their clock, not scorers' taps. */
  hasJamTimer = computed(() => !!this.currentSession()?.crew?.jamTimer);

  /**
   * Scrim: who may move the jam counter on: the host and scorers, until a jam timer is
   * appointed. From then the jam timer's phone alone moves jams and periods on.
   */
  canCountGameJams = computed(
    () => (this.isHost() || this.myTeams().length > 0) && !this.hasJamTimer(),
  );

  /** Scrim: host sets how many periods there are (keeping times already set). */
  async setGamePeriodCount(count: number): Promise<void> {
    const id = this.sessionId();
    const s = this.currentSession();
    if (!id || !s || s.scrim) return;
    await updateDoc(doc(this.firestore, 'sessions', id), { game: gameClock(count, s.game) });
  }

  /** Scrim: host changes one period's first whistle and length. */
  async setGamePeriodTiming(index: number, start: string, minutes: number): Promise<void> {
    const id = this.sessionId();
    const game = this.currentSession()?.game;
    if (!id || !game?.periods[index]) return;
    const periods = game.periods.map((p, i) => (i === index ? { start, minutes } : p));
    await updateDoc(doc(this.firestore, 'sessions', id), { 'game.periods': periods });
  }

  /**
   * Scrim: host moves to another period. A new period starts at jam 1; one already played
   * returns to the jam it was left on.
   */
  async setGamePeriod(n: number): Promise<void> {
    const id = this.sessionId();
    const game = this.currentSession()?.game;
    if (!id || !game || n < 1 || n > game.periods.length) return;
    const m = periodJamMove(game.currentPeriod, game.currentJam, n, game.periodEndJams);
    await updateDoc(doc(this.firestore, 'sessions', id), {
      'game.currentPeriod': n,
      'game.currentJam': m.jam,
      'game.periodEndJams': m.ends,
    });
  }

  /** Scrim: count the jam on (or back). The score itself is untouched. */
  async changeGameJam(delta: 1 | -1): Promise<void> {
    const id = this.sessionId();
    const game = this.currentSession()?.game;
    if (!id || !game) return;
    const next = game.currentJam + delta;
    if (next < 1) return;
    try {
      await updateDoc(doc(this.firestore, 'sessions', id), {
        'game.currentJam': next,
        ...this.unplayed(),
      });
    } catch (err) {
      console.warn('Jam change rejected', err);
    }
  }

  async setScrimPeriod(n: number): Promise<void> {
    const id = this.sessionId();
    const scrim = this.currentSession()?.scrim;
    if (!id || !scrim || n < 1 || n > scrim.periods.length) return;
    // The jam count starts again each period, or returns to where a played period was left.
    const m = periodJamMove(scrim.currentPeriod, scrim.periodJam ?? 1, n, scrim.periodEndJams);
    await updateDoc(doc(this.firestore, 'sessions', id), {
      'scrim.currentPeriod': n,
      'scrim.phase': 'live',
      'scrim.periodJam': m.jam,
      'scrim.periodEndJams': m.ends,
    });
    this.analyticsService.trackScrimPeriod(n);
  }

  /** Host changes one period's scheduled first whistle and length. */
  async setScrimPeriodTiming(index: number, start: string, minutes: number): Promise<void> {
    const id = this.sessionId();
    const scrim = this.currentSession()?.scrim;
    if (!id || !scrim || !scrim.periods[index]) return;
    const periods = scrim.periods.map((p, i) => (i === index ? { ...p, start, minutes } : p));
    await updateDoc(doc(this.firestore, 'sessions', id), { 'scrim.periods': periods });
  }

  async finishScrim(): Promise<void> {
    const id = this.sessionId();
    if (!id || !this.currentSession()?.scrim) return;
    await updateDoc(doc(this.firestore, 'sessions', id), { 'scrim.phase': 'finished' });
    this.analyticsService.trackScrimFinish();
  }

  async demoteToViewer(uid: string): Promise<void> {
    const id = this.sessionId();
    const session = this.currentSession();
    if (!id || !session) return;

    const updates: Record<string, unknown> = {
      [`participants.${uid}.role`]: 'viewer',
    };

    if (session.scrim) {
      for (const team of SCRIM_TEAMS) {
        updates[`scrim.keepers.${team}`] = arrayRemove(uid);
      }
    }

    if (session.crew?.penalties?.includes(uid)) {
      updates['crew.penalties'] = arrayRemove(uid);
    }
    if (session.crew?.jamTimer === uid) {
      updates['crew.jamTimer'] = null;
    }

    if (session.teams.team1.scoreKeeperUid === uid) {
      updates['teams.team1.scoreKeeperUid'] = null;
    }
    if (session.teams.team2.scoreKeeperUid === uid) {
      updates['teams.team2.scoreKeeperUid'] = null;
    }
    if (session.teams.team3?.scoreKeeperUid === uid) {
      updates['teams.team3.scoreKeeperUid'] = null;
    }

    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, updates);
    this.analyticsService.trackDemoteToViewer();
  }

  async addTeam3(): Promise<void> {
    const id = this.sessionId();
    const session = this.currentSession();
    if (!id || !session || session.teams.team3) return;
    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, {
      'teams.team3': { name: '', color: 'black', score: 0, scoreKeeperUid: null },
    });
    this.analyticsService.trackAddTeam3();
  }

  async closeSession(): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, { status: 'closed' });
    this.analyticsService.trackSessionClose();
  }

  stopListening(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.currentSession.set(null);
    this.sessionId.set(null);
    this.sessionStatus.set('idle');
  }

  private readonly STORAGE_KEY = 'track-score-sessions';

  private saveToHistory(sessionId: string, roomCode: string, role: 'host' | 'viewer'): void {
    const history = this.getHistory();
    const existing = history.find((s) => s.sessionId === sessionId);
    if (!existing) {
      history.push({ sessionId, roomCode, role, createdAt: Date.now() });
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(history));
    }
  }

  private getHistory(): SavedSession[] {
    const raw = localStorage.getItem(this.STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  }

  private setHistory(sessions: SavedSession[]): void {
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(sessions));
  }

  async getActiveSessions(): Promise<SavedSession[]> {
    const history = this.getHistory();
    if (history.length === 0) return [];

    const active: SavedSession[] = [];
    for (const saved of history) {
      const docRef = doc(this.firestore, 'sessions', saved.sessionId);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists() && (snapshot.data() as Session).status === 'active') {
        active.push(saved);
      }
    }

    // Prune inactive from storage
    this.setHistory(active);
    return active;
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }
}
