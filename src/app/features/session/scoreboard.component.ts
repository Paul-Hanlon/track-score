import { SessionStatusComponent } from '../../shared/components/session-status.component';
import { Component, inject, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { CrewService } from '../../core/services/crew.service';
import { ScoreControlsComponent } from './score-controls.component';
import { BrandHeaderComponent } from '../../shared/components/brand-header.component';
import { ScrimBoardComponent } from './scrim-board.component';
import { GameControlsComponent, GamePeriodBarComponent } from './game-clock.component';
import { JamClockComponent } from './jam-clock.component';
import { CrewBarComponent } from './crew-bar.component';
import { JamTimerPadComponent } from './jam-timer-pad.component';
import { PenaltyBoxComponent } from './penalty-box.component';

const COLOR_MAP: Record<string, { bg: string; text: string }> = {
  blue: { bg: '#1565c0', text: '#ffffff' },
  black: { bg: '#212121', text: '#ffffff' },
  white: { bg: '#fafafa', text: '#212121' },
};

@Component({
  selector: 'app-scoreboard',
  imports: [
    SessionStatusComponent,
    MatIconModule,
    ScoreControlsComponent,
    BrandHeaderComponent,
    ScrimBoardComponent,
    GamePeriodBarComponent,
    GameControlsComponent,
    JamClockComponent,
    CrewBarComponent,
    JamTimerPadComponent,
    PenaltyBoxComponent,
  ],
  template: `
    <app-brand-header [tagline]="sessionService.isScrim() ? 'intrascrim' : 'scrim'">
      <button type="button" class="icon-btn" (click)="goToRosters()" aria-label="Team rosters">
        <mat-icon>groups</mat-icon>
      </button>
      @if (sessionService.isHost()) {
        <button type="button" class="icon-btn" (click)="goToLobby()" aria-label="Lobby settings">
          <mat-icon>settings</mat-icon>
        </button>
      }
      <button type="button" class="icon-btn" (click)="leave()" aria-label="Leave">
        <mat-icon>exit_to_app</mat-icon>
      </button>
    </app-brand-header>

    @if (session(); as s) {
      @if (s.status === 'closed') {
        <div class="closed-banner">
          <mat-icon>info</mat-icon>
          This session has been closed by the host.
          <button type="button" class="pill pill-primary" (click)="leave()">Return Home</button>
        </div>
      }

      @if (s.scrim) {
        <app-scrim-board />
      } @else {
        <app-game-period-bar />
        <app-jam-clock />
        <div
          class="scoreboard"
          [class.three-team]="!!s.teams.team3"
          [class.compact]="crew.amJamTimer() || crew.amPenaltyTracker()"
        >
          @if (s.teams.team3 && roomCode()) {
            <div class="room-code-pill">{{ roomCode() }}</div>
          }

          <div
            class="team-panel"
            [style.background-color]="getColor(s.teams.team1.color).bg"
            [style.color]="getColor(s.teams.team1.color).text"
          >
            <div class="team-name">{{ s.teams.team1.name || 'Team 1' }}</div>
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
            <div class="team-name">{{ s.teams.team2.name || 'Team 2' }}</div>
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
              <div class="team-name">{{ team3.name || 'Team 3' }}</div>
              <div class="team-score">{{ team3.score }}</div>
              @if (sessionService.myTeams().includes('team3')) {
                <app-score-controls team="team3" />
              }
            </div>
          }
        </div>
        <app-game-controls />
      }
      @if (s.scrim?.phase !== 'finished') {
        @if ((!crew.amJamTimer() && !crew.amPenaltyTracker()) || sessionService.isHost()) {
          <app-crew-bar />
        }
        <!-- Last, so it sits under the jam timer's thumb -->
        <app-jam-timer-pad />
        @if (crew.amPenaltyTracker() && !crew.amJamTimer()) {
          <app-penalty-box [page]="true" data-testid="penalty-page" />
        }
      }
    } @else {
      <app-session-status />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100dvh;
      overflow: hidden;
      background: var(--color-bg);
    }

    .icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      border-radius: var(--radius-sm);
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: var(--shadow-hard);
      cursor: pointer;
      transition:
        transform 0.08s ease,
        box-shadow 0.08s ease;

      &:hover {
        transform: translate(1px, 1px);
        box-shadow: 0 1px 0 rgba(11, 16, 38, 0.9);
      }
    }

    .closed-banner {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-sm);
      padding: var(--space-md);
      background: var(--color-error);
      color: #fff;
      font-family: var(--font-display);
      font-weight: 600;

      .pill {
        margin-left: var(--space-sm);
      }
    }

    .scoreboard {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      align-items: stretch;
      position: relative;
      border-top: var(--stroke) solid var(--color-border-strong);
      overflow: hidden;
    }

    .room-code-pill {
      position: absolute;
      top: 12px;
      left: 50%;
      transform: translateX(-50%);
      padding: 6px 16px;
      border-radius: 999px;
      background: var(--color-text);
      color: var(--color-accent);
      border: var(--stroke) solid var(--color-accent);
      font-family: var(--font-mono);
      font-size: 0.8125rem;
      font-weight: 700;
      letter-spacing: 0.25em;
      z-index: 2;
      box-shadow: var(--shadow-hard);
    }

    .team-panel {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: clamp(8px, 2vmin, 24px);
      gap: clamp(8px, 2vmin, 16px);
      transition: background-color 0.3s ease;
      position: relative;
      overflow: hidden;
    }

    .team-panel + .team-panel {
      border-left: var(--stroke) solid var(--color-border-strong);
    }

    .team-name {
      font-family: var(--font-display);
      font-size: clamp(0.875rem, 3vmin, 1.5rem);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.15em;
      text-align: center;
      margin: 0;
    }

    .team-score {
      font-family: var(--font-mono);
      font-size: clamp(2.5rem, 14vmin, 8rem);
      font-weight: 700;
      line-height: 1;
      letter-spacing: -0.04em;
    }

    /* The jam timer's eyes are on the clock: scores shrink to one line. */
    .scoreboard.compact {
      flex: 0 0 auto;
      flex-direction: row !important;

      .team-panel {
        flex-direction: row;
        gap: var(--space-sm);
        padding: 6px var(--space-md);
      }

      .team-panel + .team-panel {
        border-top: none;
        border-left: var(--stroke) solid var(--color-border-strong);
      }

      .team-name {
        font-size: 0.75rem;
        letter-spacing: 0.08em;
      }

      .team-score {
        font-size: 1.75rem;
      }

      .divider,
      .room-code-pill {
        display: none;
      }
    }

    .divider {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 0 var(--space-md);
      background: var(--color-text);
      color: var(--color-accent);
      border-left: var(--stroke) solid var(--color-border-strong);
      border-right: var(--stroke) solid var(--color-border-strong);
    }

    .vs {
      font-family: var(--font-display);
      font-size: 1.5rem;
      font-weight: 700;
      letter-spacing: 0.2em;
    }

    .room-code-display {
      margin-top: var(--space-sm);
      font-family: var(--font-mono);
      font-size: 0.75rem;
      letter-spacing: 0.25em;
      color: var(--color-accent);
    }

    @media (orientation: portrait) {
      .scoreboard {
        flex-direction: column;
      }

      .team-panel + .team-panel {
        border-left: none;
        border-top: var(--stroke) solid var(--color-border-strong);
      }

      .divider {
        padding: var(--space-sm);
        flex-direction: row;
        gap: var(--space-md);
        border-left: none;
        border-right: none;
        border-top: var(--stroke) solid var(--color-border-strong);
        border-bottom: var(--stroke) solid var(--color-border-strong);
      }
    }
  `,
})
export class ScoreboardComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  sessionService = inject(SessionService);
  crew = inject(CrewService);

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

  goToRosters(): void {
    const id = this.sessionService.sessionId();
    this.router.navigate(['/session', id, 'teams']);
  }

  goToLobby(): void {
    const id = this.sessionService.sessionId();
    this.router.navigate(['/session', id, 'lobby']);
  }

  leave(): void {
    this.router.navigate(['/home']);
  }
}
