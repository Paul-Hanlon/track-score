import { Component, inject, OnInit, OnDestroy, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { SessionService } from '../../core/services/session.service';
import { AuthService } from '../../core/services/auth.service';
import { ScoreControlsComponent } from './score-controls.component';

const COLOR_MAP: Record<string, { bg: string; text: string }> = {
  blue: { bg: '#1565c0', text: '#ffffff' },
  black: { bg: '#212121', text: '#ffffff' },
  white: { bg: '#fafafa', text: '#212121' },
};

@Component({
  selector: 'app-scoreboard',
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    ScoreControlsComponent,
  ],
  template: `
    <mat-toolbar color="primary">
      <span>Scoreboard</span>
      <span class="spacer"></span>
      @if (sessionService.isHost()) {
        <button mat-icon-button (click)="goToLobby()">
          <mat-icon>settings</mat-icon>
        </button>
      }
      <button mat-icon-button (click)="leave()">
        <mat-icon>exit_to_app</mat-icon>
      </button>
    </mat-toolbar>

    @if (session(); as s) {
      @if (s.status === 'closed') {
        <div class="closed-banner">
          <mat-icon>info</mat-icon>
          This session has been closed by the host.
          <button mat-button (click)="leave()">Return Home</button>
        </div>
      }

      <div class="scoreboard" [class.three-team]="!!s.teams.team3">
        @if (s.teams.team3 && roomCode()) {
          <div class="room-code-pill">{{ roomCode() }}</div>
        }

        <div
          class="team-panel"
          [style.background-color]="getColor(s.teams.team1.color).bg"
          [style.color]="getColor(s.teams.team1.color).text"
        >
          <div class="team-name">{{ s.teams.team1.name }}</div>
          <div class="team-score">{{ s.teams.team1.score }}</div>
          @if (sessionService.myTeams().includes('team1')) {
            <app-score-controls team="team1" />
          }
        </div>

        @if (!s.teams.team3) {
          <div class="divider">
            <span class="vs">VS</span>
            @if (roomCode()) {
              <div class="room-code-display">{{ roomCode() }}</div>
            }
          </div>
        }

        <div
          class="team-panel"
          [style.background-color]="getColor(s.teams.team2.color).bg"
          [style.color]="getColor(s.teams.team2.color).text"
        >
          <div class="team-name">{{ s.teams.team2.name }}</div>
          <div class="team-score">{{ s.teams.team2.score }}</div>
          @if (sessionService.myTeams().includes('team2')) {
            <app-score-controls team="team2" />
          }
        </div>

        @if (s.teams.team3; as team3) {
          <div
            class="team-panel"
            [style.background-color]="getColor(team3.color).bg"
            [style.color]="getColor(team3.color).text"
          >
            <div class="team-name">{{ team3.name }}</div>
            <div class="team-score">{{ team3.score }}</div>
            @if (sessionService.myTeams().includes('team3')) {
              <app-score-controls team="team3" />
            }
          </div>
        }
      </div>
    }
  `,
  styles: `
    .spacer { flex: 1 1 auto; }

    .closed-banner {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 16px;
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }

    .scoreboard {
      display: flex;
      min-height: calc(100vh - 64px);
      align-items: stretch;
      position: relative;
    }

    .scoreboard.three-team {
      height: calc(100vh - 64px);
      min-height: 0;
      overflow: hidden;
    }

    .room-code-pill {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      padding: 4px 14px;
      border-radius: 999px;
      background: var(--mat-sys-surface-variant);
      color: var(--mat-sys-on-surface-variant);
      font-family: monospace;
      font-size: 14px;
      letter-spacing: 3px;
      z-index: 2;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
    }

    .team-panel {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      transition: background-color 0.3s ease;
    }

    .team-name {
      font-size: 24px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 2px;
      margin-bottom: 16px;
    }

    .team-score {
      font-size: 120px;
      font-weight: bold;
      line-height: 1;
      font-family: monospace;
    }

    .divider {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 0 16px;
      background: var(--mat-sys-surface-variant);
    }

    .vs {
      font-size: 24px;
      font-weight: bold;
      color: var(--mat-sys-on-surface-variant);
    }

    .room-code-display {
      margin-top: 8px;
      font-size: 12px;
      font-family: monospace;
      color: var(--mat-sys-on-surface-variant);
      letter-spacing: 2px;
    }

    @media (max-width: 600px) {
      .scoreboard {
        flex-direction: column;
      }

      .team-score {
        font-size: 72px;
      }

      .team-panel {
        min-height: 40vh;
      }

      .scoreboard.three-team .team-panel {
        min-height: 0;
      }

      .scoreboard.three-team .team-score {
        font-size: 56px;
      }

      .scoreboard.three-team .team-name {
        font-size: 18px;
        margin-bottom: 8px;
      }

      .divider {
        padding: 8px;
        flex-direction: row;
        gap: 16px;
      }
    }
  `,
})
export class ScoreboardComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  sessionService = inject(SessionService);

  session = this.sessionService.currentSession;
  roomCode = this.sessionService.roomCode;

  ngOnInit(): void {
    const sessionId = this.route.snapshot.paramMap.get('sessionId')!;
    this.sessionService.listenToSession(sessionId);
  }

  ngOnDestroy(): void {
    this.sessionService.stopListening();
  }

  getColor(color: string): { bg: string; text: string } {
    return COLOR_MAP[color] ?? COLOR_MAP['white'];
  }

  goToLobby(): void {
    const id = this.sessionService.sessionId();
    this.router.navigate(['/session', id, 'lobby']);
  }

  leave(): void {
    this.router.navigate(['/home']);
  }
}
