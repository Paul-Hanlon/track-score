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
} from '@angular/fire/firestore';
import { AuthService } from './auth.service';
import { AnalyticsService } from './analytics.service';
import { Session, TeamKey, TeamColor, SavedSession } from '../models/session.model';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private firestore = inject(Firestore);
  private authService = inject(AuthService);
  private analyticsService = inject(AnalyticsService);
  private unsubscribe: Unsubscribe | null = null;

  currentSession = signal<Session | null>(null);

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

  roomCode = computed(() => this.currentSession()?.roomCode ?? '');

  async createSession(): Promise<string> {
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
      teams: {
        team1: { name: '', color: 'blue', score: 0, scoreKeeperUid: null },
        team2: { name: '', color: 'white', score: 0, scoreKeeperUid: null },
      },
      participants: {
        [uid]: { displayName, role: 'host' },
      },
    };

    await setDoc(docRef, session);
    this.saveToHistory(docRef.id, roomCode, 'host');
    this.analyticsService.trackSessionCreate(roomCode);
    return docRef.id;
  }

  async joinSession(roomCode: string): Promise<string | null> {
    const uid = this.authService.uid();
    const displayName = this.authService.displayName();
    if (!uid) throw new Error('Not authenticated');

    const sessionsRef = collection(this.firestore, 'sessions');
    const q = query(
      sessionsRef,
      where('roomCode', '==', roomCode.toUpperCase()),
      where('status', '==', 'active')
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
    return sessionDoc.id;
  }

  listenToSession(sessionId: string): void {
    this.stopListening();
    this.sessionId.set(sessionId);

    const docRef = doc(this.firestore, 'sessions', sessionId);
    this.unsubscribe = onSnapshot(docRef, (snapshot) => {
      if (snapshot.exists()) {
        this.currentSession.set({ id: snapshot.id, ...snapshot.data() } as Session);
      } else {
        this.currentSession.set(null);
      }
    });
  }

  async setTeamName(team: TeamKey, name: string): Promise<void> {
    const id = this.sessionId();
    if (!id) return;
    const docRef = doc(this.firestore, 'sessions', id);
    await updateDoc(docRef, { [`teams.${team}.name`]: name });
    this.analyticsService.trackTeamNameChange(team);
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

  async demoteToViewer(uid: string): Promise<void> {
    const id = this.sessionId();
    const session = this.currentSession();
    if (!id || !session) return;

    const updates: Record<string, unknown> = {
      [`participants.${uid}.role`]: 'viewer',
    };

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
