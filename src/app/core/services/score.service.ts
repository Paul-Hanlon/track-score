import { Injectable, inject } from '@angular/core';
import { Firestore, doc, updateDoc, increment } from '@angular/fire/firestore';
import { TeamKey } from '../models/session.model';
import { scoreAt } from '../scrim/scrim';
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
   * Scrim scores live per period (`pN`) or per jam (`jN`). Security rules only accept the
   * write while `key` is still the one being played, so taps that race a move to the next
   * period or jam are rejected rather than landing in the wrong one.
   */
  async adjustScrimScore(
    sessionId: string,
    key: string,
    team: TeamKey,
    delta: 1 | -1,
  ): Promise<void> {
    const scrim = this.sessionService.currentSession()?.scrim;
    if (!scrim) return;
    if (delta < 0 && scoreAt(scrim, key, team) <= 0) return;
    const docRef = doc(this.firestore, 'sessions', sessionId);
    try {
      await updateDoc(docRef, { [`scrim.scores.${key}.${team}`]: increment(delta) });
    } catch (err) {
      console.warn('Scrim score update rejected', err);
      return;
    }
    if (delta > 0) this.analyticsService.trackScoreIncrement(team);
    else this.analyticsService.trackScoreDecrement(team);
  }
}
