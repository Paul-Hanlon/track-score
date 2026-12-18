import { SessionStatusComponent } from '../../shared/components/session-status.component';
import { Component, inject, OnInit, OnDestroy, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { SessionService } from '../../core/services/session.service';
import { AuthService } from '../../core/services/auth.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { TeamConfigComponent } from './team-config.component';
import { ScrimPosterComponent } from './scrim-poster.component';
import { TeamKey } from '../../core/models/session.model';
import { SCRIM_TEAMS, keeperTeamOf, scrimHasScores, scrimTeamName } from '../../core/scrim/scrim';
import { BrandHeaderComponent } from '../../shared/components/brand-header.component';

@Component({
  selector: 'app-session-lobby',
  imports: [
    SessionStatusComponent,
    MatIconModule,
    MatListModule,
    MatMenuModule,
    MatSnackBarModule,
    TeamConfigComponent,
    BrandHeaderComponent,
    ScrimPosterComponent,
  ],
  template: `
    <app-brand-header [tagline]="session()?.scrim ? 'scrim lobby' : 'session lobby'">
      <button type="button" class="icon-btn" (click)="closeSession()" aria-label="End session">
        <mat-icon>close</mat-icon>
      </button>
    </app-brand-header>

    @if (session(); as s) {
      <main class="lobby-container">
        @if (!s.scrim) {
        <section class="room-code-hero">
          <span class="kicker-light">Room code</span>
          <div class="room-code">{{ s.roomCode }}</div>
          <div class="room-code-actions">
            <button type="button" class="pill pill-accent" (click)="copyRoomCode(s.roomCode)">
              <mat-icon>content_copy</mat-icon> Copy code
            </button>
            <button type="button" class="pill pill-ghost-on-ink" (click)="shareLink(s.roomCode)">
              <mat-icon>share</mat-icon> Share link
            </button>
          </div>
        </section>
        }

        @if (s.scrim) {
          <app-scrim-poster />
        } @else {
          <div class="teams-row">
            <article class="team-card">
              <div class="team-card-head">
                <span class="kicker">Team 1</span>
                @if (!s.teams.team1.name && !team1Config.showNameField()) {
                  <button type="button" class="icon-btn icon-btn-sm" (click)="team1Config.showNameField.set(true)" aria-label="Name team 1">
                    <mat-icon>edit</mat-icon>
                  </button>
                }
              </div>
              <app-team-config #team1Config teamKey="team1" [team]="s.teams.team1" />
            </article>

            <article class="team-card">
              <div class="team-card-head">
                <span class="kicker">Team 2</span>
                @if (!s.teams.team2.name && !team2Config.showNameField()) {
                  <button type="button" class="icon-btn icon-btn-sm" (click)="team2Config.showNameField.set(true)" aria-label="Name team 2">
                    <mat-icon>edit</mat-icon>
                  </button>
                }
              </div>
              <app-team-config #team2Config teamKey="team2" [team]="s.teams.team2" />
            </article>

            @if (s.teams.team3; as team3) {
              <article class="team-card">
                <div class="team-card-head">
                  <span class="kicker">Team 3</span>
                  @if (!team3.name && !team3Config.showNameField()) {
                    <button type="button" class="icon-btn icon-btn-sm" (click)="team3Config.showNameField.set(true)" aria-label="Name team 3">
                      <mat-icon>edit</mat-icon>
                    </button>
                  }
                </div>
                <app-team-config #team3Config teamKey="team3" [team]="team3" />
              </article>
            }
          </div>
        }

        @if (!s.scrim && !s.teams.team3 && sessionService.isHost()) {
          <div class="add-team-row">
            <button type="button" class="pill" (click)="addTeam3()">
              <mat-icon>group_add</mat-icon>
              Add Team 3
            </button>
          </div>
        }

        <section class="participants-card">
          <div class="section-head">
            <span class="kicker">Roster</span>
            <h2>Participants ({{ participantList().length }})</h2>
          </div>
          <mat-list class="participant-list">
            @for (p of participantList(); track p.uid) {
              <mat-list-item>
                <span matListItemTitle class="participant-name">{{ p.displayName }}</span>
                <span matListItemMeta class="participant-meta">
                  @if (p.role === 'host') {
                    <span class="chip chip-ink">Host</span>
                  } @else {
                    @if (s.scrim && p.role === 'scoreKeeper') {
                      <span class="chip chip-keeper">Scorer · {{ scrimKeeperTeamName(p.uid) }}</span>
                    } @else if (p.role === 'scoreKeeper') {
                      <span class="chip chip-keeper">
                        @if (s.teams.team1.scoreKeeperUid === p.uid) {
                          <span class="color-dot" [style.background]="colorMap[s.teams.team1.color]"></span>
                        }
                        @if (s.teams.team2.scoreKeeperUid === p.uid) {
                          <span class="color-dot" [style.background]="colorMap[s.teams.team2.color]"></span>
                        }
                        @if (s.teams.team3 && s.teams.team3.scoreKeeperUid === p.uid) {
                          <span class="color-dot" [style.background]="colorMap[s.teams.team3.color]"></span>
                        }
                        Score Keeper
                      </span>
                    } @else {
                      <span class="chip">Viewer</span>
                    }
                    <button
                      type="button"
                      mat-icon-button
                      class="icon-btn icon-btn-sm"
                      [matMenuTriggerFor]="roleMenu"
                      aria-label="Change role"
                    >
                      <mat-icon>more_vert</mat-icon>
                    </button>
                    <mat-menu #roleMenu="matMenu">
                      @if (s.scrim) {
                        @for (t of scrimTeams; track t) {
                          <button mat-menu-item (click)="assignScrim(p.uid, t)">
                            <mat-icon>edit_note</mat-icon>
                            Scorer · {{ teamName(t) }}
                          </button>
                        }
                        <button mat-menu-item (click)="demote(p.uid)">Viewer</button>
                      } @else {
                        <button mat-menu-item (click)="promote(p.uid, 'team1')">
                          <span class="color-dot" [style.background]="colorMap[s.teams.team1.color]"></span>
                          Score Keeper{{ s.teams.team1.name ? ' - ' + s.teams.team1.name : '' }}
                        </button>
                        <button mat-menu-item (click)="promote(p.uid, 'team2')">
                          <span class="color-dot" [style.background]="colorMap[s.teams.team2.color]"></span>
                          Score Keeper{{ s.teams.team2.name ? ' - ' + s.teams.team2.name : '' }}
                        </button>
                        @if (s.teams.team3; as team3) {
                          <button mat-menu-item (click)="promote(p.uid, 'team3')">
                            <span class="color-dot" [style.background]="colorMap[team3.color]"></span>
                            Score Keeper{{ team3.name ? ' - ' + team3.name : '' }}
                          </button>
                        }
                        <button mat-menu-item (click)="promoteAll(p.uid)">
                          <mat-icon>groups</mat-icon>
                          Score Keeper - All teams
                        </button>
                        <button mat-menu-item (click)="demote(p.uid)">
                          Viewer
                        </button>
                      }
                    </mat-menu>
                  }
                </span>
              </mat-list-item>
            }
          </mat-list>
        </section>

        <div class="actions">
          <button type="button" class="pill pill-primary" (click)="goToScoreboard()">
            @if (s.scrim && !scrimStarted()) {
              <mat-icon>sports</mat-icon>
              Start scrim
            } @else {
              <mat-icon>scoreboard</mat-icon>
              Go to Scoreboard
            }
          </button>
          <button type="button" class="pill pill-warn" (click)="closeSession()">
            <mat-icon>cancel</mat-icon>
            Close Session
          </button>
        </div>
      </main>
    } @else {
      <app-session-status />
    }
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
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
      transition: transform 0.08s ease, box-shadow 0.08s ease;

      &:hover {
        transform: translate(1px, 1px);
        box-shadow: 0 1px 0 rgba(11, 16, 38, 0.9);
      }
    }

    .icon-btn-sm {
      width: 32px;
      height: 32px;
    }

    .lobby-container {
      max-width: 960px;
      margin: 0 auto;
      padding: var(--space-xl) var(--space-md) var(--space-2xl);
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);
    }

    .room-code-hero {
      background: var(--color-text);
      color: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: var(--space-lg) var(--space-xl);
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .kicker-light {
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--color-accent);
    }

    .room-code {
      font-family: var(--font-mono);
      font-size: clamp(2.5rem, 8vw, 3.5rem);
      font-weight: 700;
      letter-spacing: 0.25em;
      line-height: 1;
      margin: var(--space-xs) 0 var(--space-md);
    }

    .room-code-actions {
      display: flex;
      gap: var(--space-sm);
      flex-wrap: wrap;
    }

    .pill-ghost-on-ink {
      background: transparent;
      color: var(--color-surface);
      border-color: rgba(255, 255, 255, 0.4);
      box-shadow: 0 2px 0 rgba(0, 0, 0, 0.5);
    }

    .teams-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: var(--space-lg);
    }

    .team-card {
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .team-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
    }

    .add-team-row {
      display: flex;
      justify-content: center;
    }

    .participants-card {
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .section-head {
      display: flex;
      flex-direction: column;
      gap: var(--space-xs);

      h2 {
        font-family: var(--font-display);
        font-size: 1.25rem;
      }
    }

    .participant-list {
      padding: 0;
    }

    .participant-name {
      font-family: var(--font-display);
      font-weight: 600;
      color: var(--color-text);
    }

    .participant-meta {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: var(--radius-chip);
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-surface-alt);
      color: var(--color-text);
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .chip-ink {
      background: var(--color-text);
      color: var(--color-accent);
    }

    .chip-keeper {
      background: var(--color-accent);
      color: var(--color-accent-ink);
    }

    .color-dot {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      border: 1px solid rgba(11, 16, 38, 0.4);
    }

    .actions {
      display: flex;
      gap: var(--space-md);
      justify-content: center;
      flex-wrap: wrap;
    }

    .pill-warn {
      background: var(--color-error);
      color: #fff;
    }
  `,
})
export class SessionLobbyComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private snackBar = inject(MatSnackBar);
  sessionService = inject(SessionService);
  private authService = inject(AuthService);
  private analyticsService = inject(AnalyticsService);

  session = this.sessionService.currentSession;

  colorMap: Record<string, string> = {
    blue: '#1565c0',
    black: '#212121',
    white: '#fafafa',
  };

  scrimTeams = SCRIM_TEAMS;

  scrimStarted = computed(() => {
    const scrim = this.session()?.scrim;
    return (
      !!scrim &&
      (scrimHasScores(scrim) ||
        scrim.phase === 'finished' ||
        scrim.currentPeriod > 1 ||
        (scrim.currentJam ?? 1) > 1)
    );
  });

  participantList = computed(() => {
    const session = this.session();
    if (!session) return [];
    return Object.entries(session.participants).map(([uid, p]) => ({
      uid,
      ...p,
    }));
  });

  ngOnInit(): void {
    const sessionId = this.route.snapshot.paramMap.get('sessionId')!;
    this.sessionService.listenToSession(sessionId);
  }

  ngOnDestroy(): void {
    this.sessionService.stopListening();
  }

  copyRoomCode(code: string): void {
    navigator.clipboard.writeText(code);
    this.snackBar.open('Room code copied!', 'OK', { duration: 2000 });
    this.analyticsService.trackCopyCode(code);
  }

  async shareLink(roomCode: string): Promise<void> {
    const url = `${window.location.origin}/home?code=${roomCode}`;
    if (navigator.share) {
      await navigator.share({ title: 'Join my Track Score session', url });
    } else {
      await navigator.clipboard.writeText(url);
      this.snackBar.open('Link copied to clipboard!', 'OK', { duration: 2000 });
    }
    this.analyticsService.trackShareLink(roomCode);
  }

  promote(uid: string, team: TeamKey): void {
    this.sessionService.promoteToScoreKeeper(uid, team);
  }

  promoteAll(uid: string): void {
    this.sessionService.promoteToScoreKeeperAllTeams(uid);
  }

  demote(uid: string): void {
    this.sessionService.demoteToViewer(uid);
  }

  assignScrim(uid: string, team: TeamKey): void {
    this.sessionService.assignScrimKeeper(uid, team);
  }

  teamName(team: TeamKey): string {
    const s = this.session();
    return s ? scrimTeamName(s, team) : '';
  }

  scrimKeeperTeamName(uid: string): string {
    const scrim = this.session()?.scrim;
    const team = scrim ? keeperTeamOf(scrim, uid) : null;
    return team ? this.teamName(team) : '';
  }

  addTeam3(): void {
    this.sessionService.addTeam3();
  }

  goToScoreboard(): void {
    const id = this.sessionService.sessionId();
    this.router.navigate(['/session', id]);
  }

  async closeSession(): Promise<void> {
    await this.sessionService.closeSession();
    this.router.navigate(['/home']);
  }
}
