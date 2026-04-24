import { Injectable, inject } from '@angular/core';
import { Firestore, doc, updateDoc, increment } from '@angular/fire/firestore';
import { TeamKey } from '../models/session.model';
import { SessionService } from './session.service';
import { AnalyticsService } from './analytics.service';

@Injectable({ providedIn: 'root' })
export class ScoreService {
  private firestore = inject(Firestore);
  private sessionService = inject(SessionService);
  private analyticsService = inject(AnalyticsService);

  async incrementScore(sessionId: string, team: TeamKey): Promise<void> {
    const docRef = doc(this.firestore, 'sessions', sessionId);
    await updateDoc(docRef, { [`teams.${team}.score`]: increment(1) });
    this.analyticsService.trackScoreIncrement(team);
  }

  async decrementScore(sessionId: string, team: TeamKey): Promise<void> {
    const session = this.sessionService.currentSession();
    const currentScore = session?.teams[team]?.score;
    if (currentScore !== undefined && currentScore <= 0) return;
    const docRef = doc(this.firestore, 'sessions', sessionId);
    await updateDoc(docRef, { [`teams.${team}.score`]: increment(-1) });
    this.analyticsService.trackScoreDecrement(team);
  }
}
