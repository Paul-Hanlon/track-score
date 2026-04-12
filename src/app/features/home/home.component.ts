import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatChipsModule } from '@angular/material/chips';
import { AuthService } from '../../core/services/auth.service';
import { SessionService } from '../../core/services/session.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { SavedSession } from '../../core/models/session.model';

@Component({
  selector: 'app-home',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatToolbarModule,
    MatListModule,
    MatChipsModule,
  ],
  template: `
    <mat-toolbar color="primary">
      <span>Track Score</span>
      <span class="spacer"></span>
      <span class="user-name">{{ authService.displayName() }}</span>
      <button mat-icon-button (click)="signOut()">
        <mat-icon>logout</mat-icon>
      </button>
    </mat-toolbar>

    <div class="home-container">
      <mat-card class="action-card">
        <mat-card-header>
          <mat-card-title>Create Session</mat-card-title>
          <mat-card-subtitle>Start a new scoring session</mat-card-subtitle>
        </mat-card-header>
        <mat-card-actions>
          <button mat-raised-button color="primary" (click)="createSession()">
            <mat-icon>add_circle</mat-icon>
            Create
          </button>
        </mat-card-actions>
      </mat-card>

      <mat-card class="action-card">
        <mat-card-header>
          <mat-card-title>Join Session</mat-card-title>
          <mat-card-subtitle>Enter a room code to join</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Room Code</mat-label>
            <input
              matInput
              [(ngModel)]="roomCode"
              placeholder="e.g. A3X9K2"
              maxlength="6"
              (input)="roomCode = roomCode.toUpperCase()"
            />
          </mat-form-field>
        </mat-card-content>
        <mat-card-actions>
          <button
            mat-raised-button
            color="accent"
            [disabled]="roomCode.length !== 6"
            (click)="joinSession()"
          >
            <mat-icon>group_add</mat-icon>
            Join
          </button>
        </mat-card-actions>
      </mat-card>
    </div>

    @if (activeSessions().length > 0) {
      <div class="previous-sessions">
        <mat-card class="sessions-card">
          <mat-card-header>
            <mat-card-title>Previous Sessions</mat-card-title>
          </mat-card-header>
          <mat-card-content>
            <mat-list>
              @for (s of activeSessions(); track s.sessionId) {
                <mat-list-item class="session-item" (click)="rejoinSession(s)">
                  <span matListItemTitle class="session-code">{{ s.roomCode }}</span>
                  <span matListItemMeta>
                    <mat-chip>{{ s.role === 'host' ? 'Host' : 'Viewer' }}</mat-chip>
                    <mat-icon>chevron_right</mat-icon>
                  </span>
                </mat-list-item>
              }
            </mat-list>
          </mat-card-content>
        </mat-card>
      </div>
    }
  `,
  styles: `
    .spacer {
      flex: 1 1 auto;
    }

    .user-name {
      margin-right: 8px;
      font-size: 14px;
    }

    .home-container {
      display: flex;
      justify-content: center;
      gap: 24px;
      padding: 48px 16px;
      flex-wrap: wrap;
    }

    .action-card {
      max-width: 360px;
      width: 100%;
    }

    .full-width {
      width: 100%;
    }

    mat-card-content {
      padding-top: 16px;
    }

    .previous-sessions {
      display: flex;
      justify-content: center;
      padding: 0 16px 48px;
    }

    .sessions-card {
      max-width: 744px;
      width: 100%;
    }

    .session-item {
      cursor: pointer;
    }

    .session-code {
      font-family: monospace;
      font-size: 16px;
      letter-spacing: 2px;
    }
  `,
})
export class HomeComponent implements OnInit {
  authService = inject(AuthService);
  private sessionService = inject(SessionService);
  private analyticsService = inject(AnalyticsService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  roomCode = '';
  activeSessions = signal<SavedSession[]>([]);

  async ngOnInit(): Promise<void> {
    const code = this.route.snapshot.queryParamMap.get('code');
    if (code) {
      this.roomCode = code.toUpperCase();
      this.joinSession();
      return;
    }

    const sessions = await this.sessionService.getActiveSessions();
    this.activeSessions.set(sessions);
  }

  async createSession(): Promise<void> {
    const sessionId = await this.sessionService.createSession();
    this.router.navigate(['/session', sessionId, 'lobby']);
  }

  async joinSession(): Promise<void> {
    const sessionId = await this.sessionService.joinSession(this.roomCode);
    if (sessionId) {
      this.router.navigate(['/session', sessionId]);
    }
  }

  rejoinSession(saved: SavedSession): void {
    this.analyticsService.trackSessionRejoin(saved.role);
    if (saved.role === 'host') {
      this.router.navigate(['/session', saved.sessionId, 'lobby']);
    } else {
      this.router.navigate(['/session', saved.sessionId]);
    }
  }

  async signOut(): Promise<void> {
    await this.authService.signOut();
    this.router.navigate(['/login']);
  }
}
