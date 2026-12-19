import { SessionStatusComponent } from '../../shared/components/session-status.component';
import { Component, inject, OnInit, OnDestroy, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { SessionService } from '../../core/services/session.service';
import { AuthService } from '../../core/services/auth.service';
import { GamePosterComponent } from './game-poster.component';
import { ScrimPosterComponent } from './scrim-poster.component';
import { TeamKey } from '../../core/models/session.model';
import { SCRIM_TEAMS, keeperTeamOf, scrimHasScores, scrimTeamName } from '../../core/scrim/scrim';
import { BrandHeaderComponent } from '../../shared/components/brand-header.component';
import { CrewService } from '../../core/services/crew.service';
import { RoleRequestsComponent } from './crew-bar.component';
import { DEFAULT_MAX_PENALTIES } from '../../core/scrim/jam-clock';

@Component({
  selector: 'app-session-lobby',
  imports: [
    SessionStatusComponent,
    MatIconModule,
    MatListModule,
    MatMenuModule,
    GamePosterComponent,
    BrandHeaderComponent,
    ScrimPosterComponent,
    RoleRequestsComponent,
  ],
  template: `
    <app-brand-header [tagline]="session()?.scrim ? 'intrascrim lobby' : 'scrim lobby'">
      <button type="button" class="icon-btn" (click)="closeSession()" aria-label="End session">
        <mat-icon>close</mat-icon>
      </button>
    </app-brand-header>

    @if (session(); as s) {
      <main class="lobby-container">
        @if (s.scrim) {
          <app-scrim-poster />
        } @else {
          <app-game-poster />
        }

        @if (crew.requests().length) {
          <section class="participants-card" data-testid="lobby-requests">
            <div class="section-head">
              <span class="kicker">Volunteers</span>
              <h2>Waiting for you ({{ crew.requests().length }})</h2>
            </div>
            <app-role-requests />
          </section>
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
                      <span class="chip chip-keeper"
                        >Scorer · {{ scrimKeeperTeamName(p.uid) }}</span
                      >
                    } @else if (p.role === 'scoreKeeper') {
                      <span class="chip chip-keeper">
                        @if (s.teams.team1.scoreKeeperUid === p.uid) {
                          <span
                            class="color-dot"
                            [style.background]="colorMap[s.teams.team1.color]"
                          ></span>
                        }
                        @if (s.teams.team2.scoreKeeperUid === p.uid) {
                          <span
                            class="color-dot"
                            [style.background]="colorMap[s.teams.team2.color]"
                          ></span>
                        }
                        @if (s.teams.team3 && s.teams.team3.scoreKeeperUid === p.uid) {
                          <span
                            class="color-dot"
                            [style.background]="colorMap[s.teams.team3.color]"
                          ></span>
                        }
                        Score Keeper
                      </span>
                    } @else if (!isCrew(p.uid)) {
                      <span class="chip">Spectator</span>
                    }
                    @if (s.crew?.jamTimer === p.uid) {
                      <span class="chip chip-crew">Jam timer</span>
                    }
                    @if (s.crew?.penalties?.includes(p.uid)) {
                      <span class="chip chip-crew">Penalties</span>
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
                      } @else {
                        <button mat-menu-item (click)="promote(p.uid, 'team1')">
                          <span
                            class="color-dot"
                            [style.background]="colorMap[s.teams.team1.color]"
                          ></span>
                          Score Keeper{{ s.teams.team1.name ? ' - ' + s.teams.team1.name : '' }}
                        </button>
                        <button mat-menu-item (click)="promote(p.uid, 'team2')">
                          <span
                            class="color-dot"
                            [style.background]="colorMap[s.teams.team2.color]"
                          ></span>
                          Score Keeper{{ s.teams.team2.name ? ' - ' + s.teams.team2.name : '' }}
                        </button>
                        @if (s.teams.team3; as team3) {
                          <button mat-menu-item (click)="promote(p.uid, 'team3')">
                            <span
                              class="color-dot"
                              [style.background]="colorMap[team3.color]"
                            ></span>
                            Score Keeper{{ team3.name ? ' - ' + team3.name : '' }}
                          </button>
                        }
                        <button mat-menu-item (click)="promoteAll(p.uid)">
                          <mat-icon>groups</mat-icon>
                          Score Keeper - All teams
                        </button>
                      }
                      <button mat-menu-item (click)="crew.appointJamTimer(p.uid)">
                        <mat-icon>timer</mat-icon>
                        Jam timer
                      </button>
                      <button mat-menu-item (click)="crew.appointPenaltyTracker(p.uid)">
                        <mat-icon>gavel</mat-icon>
                        Penalty tracker
                      </button>
                      <button mat-menu-item (click)="demote(p.uid)">
                        <mat-icon>visibility</mat-icon>
                        Spectator (no role)
                      </button>
                    </mat-menu>
                  }
                </span>
              </mat-list-item>
            }
          </mat-list>
        </section>

        @if (sessionService.isHost()) {
          <section class="participants-card">
            <div class="section-head">
              <span class="kicker">Penalties</span>
              <h2>Foul out</h2>
            </div>
            <label class="max-pens">
              Penalties per skater
              <select #maxPens (change)="crew.setMaxPenalties(+maxPens.value)">
                @for (n of maxChoices; track n) {
                  <option [value]="n" [selected]="n === (s.maxPenalties ?? defaultMax)">
                    {{ n }}{{ n === defaultMax ? ' (default)' : '' }}
                  </option>
                }
              </select>
            </label>
          </section>
        }

        <div class="actions">
          <button type="button" class="pill pill-primary" (click)="goToScoreboard()">
            @if (!started()) {
              <mat-icon>sports</mat-icon>
              {{ s.scrim ? 'Start Intrascrim' : 'Start scrim' }}
            } @else {
              @if (crew.amJamTimer()) {
                <mat-icon>timer</mat-icon>
                Go to Jam timer
              } @else {
                <mat-icon>scoreboard</mat-icon>
                Go to Scoreboard
              }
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
      transition:
        transform 0.08s ease,
        box-shadow 0.08s ease;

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

    .max-pens {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-md);
      font-weight: 600;

      select {
        padding: 8px;
        font: inherit;
        border: var(--stroke) solid var(--color-border-strong);
        border-radius: var(--radius-sm);
      }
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

    .chip-crew {
      background: #ffd27a;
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
  sessionService = inject(SessionService);
  private authService = inject(AuthService);

  session = this.sessionService.currentSession;

  colorMap: Record<string, string> = {
    blue: '#1565c0',
    black: '#212121',
    white: '#fafafa',
  };

  scrimTeams = SCRIM_TEAMS;

  /** Play has begun: any points scored, or an Intrascrim moved past its first period or jam. */
  started = computed(() => {
    const s = this.session();
    if (s && !s.scrim)
      return [s.teams.team1, s.teams.team2, s.teams.team3].some((t) => (t?.score ?? 0) > 0);
    const scrim = s?.scrim;
    return (
      !!scrim &&
      (scrimHasScores(scrim) ||
        scrim.phase === 'finished' ||
        scrim.currentPeriod > 1 ||
        (scrim.currentJam ?? 1) > 1)
    );
  });

  crew = inject(CrewService);
  maxChoices = [3, 4, 5, 6, 7, 8, 9, 10];
  defaultMax = DEFAULT_MAX_PENALTIES;

  isCrew(uid: string): boolean {
    const c = this.session()?.crew;
    return c?.jamTimer === uid || !!c?.penalties?.includes(uid);
  }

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

  goToScoreboard(): void {
    const id = this.sessionService.sessionId();
    this.router.navigate(['/session', id]);
  }

  async closeSession(): Promise<void> {
    await this.sessionService.closeSession();
    this.router.navigate(['/home']);
  }
}
