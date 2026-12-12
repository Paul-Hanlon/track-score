import { Injectable, inject } from '@angular/core';
import { Firestore, doc, updateDoc, increment } from '@angular/fire/firestore';
import { TeamKey } from '../models/session.model';
import { periodKey, periodScore } from '../scrim/scrim';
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

  /**
   * Scrim scores live per period. Security rules only accept the write while
   * `period` is still the current one, so taps that race the host moving to the
   * next period are rejected rather than landing in the wrong period.
   */
  async adjustScrimScore(sessionId: string, period: number, team: TeamKey, delta: 1 | -1): Promise<void> {
    const scrim = this.sessionService.currentSession()?.scrim;
    if (!scrim) return;
    if (delta < 0 && periodScore(scrim, period, team) <= 0) return;
    const docRef = doc(this.firestore, 'sessions', sessionId);
    try {
      await updateDoc(docRef, { [`scrim.scores.${periodKey(period)}.${team}`]: increment(delta) });
    } catch (err) {
      console.warn('Scrim score update rejected', err);
      return;
    }
    if (delta > 0) this.analyticsService.trackScoreIncrement(team);
    else this.analyticsService.trackScoreDecrement(team);
  }
}
