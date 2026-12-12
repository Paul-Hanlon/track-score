import { Injectable, inject } from '@angular/core';
import { Analytics, logEvent, setUserId } from '@angular/fire/analytics';
import { TeamKey, TeamColor, Role, SessionType } from '../models/session.model';

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  private analytics = inject(Analytics);

  // Auth
  trackSignIn(method: 'google' | 'anonymous'): void {
    logEvent(this.analytics, 'sign_in', { method });
  }

  setUser(uid: string | null): void {
    setUserId(this.analytics, uid);
  }

  // Session
  trackSessionCreate(roomCode: string, type: SessionType = 'standard'): void {
    logEvent(this.analytics, 'session_create', { room_code: roomCode, session_type: type });
  }

  // Scrim
  trackScrimPeriod(period: number): void {
    logEvent(this.analytics, 'scrim_period', { period });
  }

  trackScrimFinish(): void {
    logEvent(this.analytics, 'scrim_finish');
  }

  trackSessionJoin(roomCode: string): void {
    logEvent(this.analytics, 'session_join', { room_code: roomCode });
  }

  trackSessionRejoin(role: Role): void {
    logEvent(this.analytics, 'session_rejoin', { role });
  }

  trackSessionClose(): void {
    logEvent(this.analytics, 'session_close');
  }

  trackShareLink(roomCode: string): void {
    logEvent(this.analytics, 'session_share_link', { room_code: roomCode });
  }

  trackCopyCode(roomCode: string): void {
    logEvent(this.analytics, 'session_copy_code', { room_code: roomCode });
  }

  // Roles
  trackPromoteScoreKeeper(team: TeamKey): void {
    logEvent(this.analytics, 'promote_score_keeper', { team });
  }

  trackPromoteAllTeams(): void {
    logEvent(this.analytics, 'promote_all_teams');
  }

  trackDemoteToViewer(): void {
    logEvent(this.analytics, 'demote_to_viewer');
  }

  trackAddTeam3(): void {
    logEvent(this.analytics, 'add_team3');
  }

  // Scoring
  trackScoreIncrement(team: TeamKey): void {
    logEvent(this.analytics, 'score_increment', { team });
  }

  trackScoreDecrement(team: TeamKey): void {
    logEvent(this.analytics, 'score_decrement', { team });
  }

  // Customisation
  trackTeamNameChange(team: TeamKey): void {
    logEvent(this.analytics, 'team_name_change', { team });
  }

  trackTeamColorChange(team: TeamKey, color: TeamColor): void {
    logEvent(this.analytics, 'team_color_change', { team, color });
  }
}
