import { Component, inject, OnInit, OnDestroy, computed } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatChipsModule } from '@angular/material/chips';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { SessionService } from '../../core/services/session.service';
import { AuthService } from '../../core/services/auth.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { TeamConfigComponent } from './team-config.component';
import { TeamKey } from '../../core/models/session.model';

@Component({
  selector: 'app-session-lobby',
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatToolbarModule,
    MatListModule,
    MatMenuModule,
    MatChipsModule,
    MatSnackBarModule,
    TeamConfigComponent,
  ],
  template: `
    <mat-toolbar color="primary">
      <span>Session Lobby</span>
      <span class="spacer"></span>
      <button mat-icon-button (click)="closeSession()">
        <mat-icon>close</mat-icon>
      </button>
    </mat-toolbar>

    @if (session(); as s) {
      <div class="lobby-container">
        <mat-card class="room-code-card">
          <mat-card-header>
            <mat-card-title>Room Code</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <div class="room-code">{{ s.roomCode }}</div>
            <div class="room-code-actions">
              <button mat-button (click)="copyRoomCode(s.roomCode)">
                <mat-icon>content_copy</mat-icon> Copy Code
              </button>
              <button mat-button (click)="shareLink(s.roomCode)">
                <mat-icon>share</mat-icon> Share Link
              </button>
            </div>
          </mat-card-content>
        </mat-card>

        <div class="teams-row">
          <mat-card class="team-card">
            <mat-card-header>
              <mat-card-title>Team 1</mat-card-title>
              @if (!s.teams.team1.name && !team1Config.showNameField()) {
                <button mat-icon-button (click)="team1Config.showNameField.set(true)">
                  <mat-icon>edit</mat-icon>
                </button>
              }
            </mat-card-header>
            <mat-card-content>
              <app-team-config #team1Config teamKey="team1" [team]="s.teams.team1" />
            </mat-card-content>
          </mat-card>

          <mat-card class="team-card">
            <mat-card-header>
              <mat-card-title>Team 2</mat-card-title>
              @if (!s.teams.team2.name && !team2Config.showNameField()) {
                <button mat-icon-button (click)="team2Config.showNameField.set(true)">
                  <mat-icon>edit</mat-icon>
                </button>
              }
            </mat-card-header>
            <mat-card-content>
              <app-team-config #team2Config teamKey="team2" [team]="s.teams.team2" />
            </mat-card-content>
          </mat-card>

          @if (s.teams.team3; as team3) {
            <mat-card class="team-card">
              <mat-card-header>
                <mat-card-title>Team 3</mat-card-title>
                @if (!team3.name && !team3Config.showNameField()) {
                  <button mat-icon-button (click)="team3Config.showNameField.set(true)">
                    <mat-icon>edit</mat-icon>
                  </button>
                }
              </mat-card-header>
              <mat-card-content>
                <app-team-config #team3Config teamKey="team3" [team]="team3" />
              </mat-card-content>
            </mat-card>
          }
        </div>

        @if (!s.teams.team3 && sessionService.isHost()) {
          <div class="add-team-row">
            <button mat-stroked-button (click)="addTeam3()">
              <mat-icon>group_add</mat-icon>
              Add Team 3
            </button>
          </div>
        }

        <mat-card class="participants-card">
          <mat-card-header>
            <mat-card-title>Participants ({{ participantList().length }})</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <mat-list>
              @for (p of participantList(); track p.uid) {
                <mat-list-item>
                  <span matListItemTitle>{{ p.displayName }}</span>
                  <span matListItemMeta>
                    @if (p.role === 'host') {
                      <mat-chip>Host</mat-chip>
                    } @else {
                      @if (p.role === 'scoreKeeper') {
                        <mat-chip>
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
                        </mat-chip>
                      } @else {
                        <mat-chip>Viewer</mat-chip>
                      }
                      <button mat-icon-button [matMenuTriggerFor]="roleMenu">
                        <mat-icon>more_vert</mat-icon>
                      </button>
                      <mat-menu #roleMenu="matMenu">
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
                      </mat-menu>
                    }
                  </span>
                </mat-list-item>
              }
            </mat-list>
          </mat-card-content>
        </mat-card>

        <div class="actions">
          <button mat-raised-button color="primary" (click)="goToScoreboard()">
            <mat-icon>scoreboard</mat-icon>
            Go to Scoreboard
          </button>
          <button mat-raised-button color="warn" (click)="closeSession()">
            <mat-icon>cancel</mat-icon>
            Close Session
          </button>
        </div>
      </div>
    }
  `,
  styles: `
    .spacer { flex: 1 1 auto; }

    .lobby-container {
      max-width: 800px;
      margin: 24px auto;
      padding: 0 16px;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .room-code-card mat-card-content {
      display: flex;
      align-items: center;
      gap: 16px;
      padding-top: 16px;
      flex-wrap: wrap;
    }

    .room-code-actions {
      display: flex;
      gap: 8px;
    }

    .room-code {
      font-size: 36px;
      font-weight: bold;
      letter-spacing: 8px;
      font-family: monospace;
    }

    .teams-row {
      display: flex;
      gap: 24px;
      flex-wrap: wrap;
    }

    .team-card {
      flex: 1;
      min-width: 280px;
    }

    .add-team-row {
      display: flex;
      justify-content: center;
    }

    .team-card mat-card-header {
      display: flex;
      align-items: center;
    }

    .team-card mat-card-content {
      padding-top: 16px;
    }

    .participants-card mat-card-content {
      padding-top: 8px;
    }

    .color-dot {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 1px solid #ccc;
      margin-right: 8px;
      vertical-align: middle;
    }

    .actions {
      display: flex;
      gap: 16px;
      justify-content: center;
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
