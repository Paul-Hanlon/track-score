import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth.service';
import { SessionService } from '../../core/services/session.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { SavedSession } from '../../core/models/session.model';
import { BrandHeaderComponent } from '../../shared/components/brand-header.component';

@Component({
  selector: 'app-home',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatIconModule, BrandHeaderComponent],
  template: `
    <app-brand-header>
      <span class="user-name">{{ authService.displayName() }}</span>
      <button type="button" class="icon-btn" (click)="signOut()" aria-label="Sign out">
        <mat-icon>logout</mat-icon>
      </button>
    </app-brand-header>

    <main class="page">
      <section class="hero">
        <span class="kicker">New bout</span>
        <h1>Ready when you are.</h1>
        <p class="lede">Spin up a scoring session or jump into one with a room code.</p>
      </section>

      <article class="action-card">
        <div class="action-header">
          <span class="action-kicker">Join</span>
          <h2>Enter a room</h2>
          <p>Use the 6-character code shared by the host.</p>
        </div>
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
        <button
          type="button"
          class="pill pill-accent"
          [disabled]="roomCode.length !== 6"
          (click)="joinSession()"
        >
          <mat-icon>group_add</mat-icon>
          Join
        </button>
      </article>

      @if (activeSessions().length > 0) {
        <section class="sessions">
          <span class="kicker">Previous sessions</span>
          <h2 class="sessions-title">Jump back in</h2>
          <ul class="session-list">
            @for (s of activeSessions(); track s.sessionId) {
              <li>
                <button type="button" class="session-row" (click)="rejoinSession(s)">
                  <span class="session-code">{{ s.roomCode }}</span>
                  <span class="session-role chip" [class.chip-ink]="s.role === 'host'">
                    {{ s.role === 'host' ? 'Host' : 'Viewer' }}
                  </span>
                  <mat-icon class="chevron">chevron_right</mat-icon>
                </button>
              </li>
            }
          </ul>
        </section>
      }

      <article class="action-card">
        <div class="action-header">
          <span class="action-kicker">Host</span>
          <h2>Host a room</h2>
          <p>Pick what you're running, then share the code with your crew.</p>
        </div>
        <div class="host-options">
          <button type="button" class="host-option host-scrim" (click)="createScrim()">
            <mat-icon>sports</mat-icon>
            <span class="option-text">
              <span class="option-title">Set up an Intrascrim</span>
              <span class="option-desc">
                3 teams round-robin, by period or jam. The off team crews. One QR code gets everyone
                in.
              </span>
            </span>
          </button>
          <button type="button" class="host-option host-game" (click)="createSession()">
            <mat-icon>scoreboard</mat-icon>
            <span class="option-text">
              <span class="option-title">Start a scrim</span>
              <span class="option-desc">
                Two teams, one scoreboard. Name the teams, pick colours, share one QR code.
              </span>
            </span>
          </button>
        </div>
      </article>
    </main>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: var(--color-bg);
    }

    .user-name {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--color-text-muted);
      margin-right: var(--space-sm);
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

    .page {
      max-width: 560px;
      margin: 0 auto;
      padding: var(--space-xl) var(--space-md) var(--space-2xl);
      display: flex;
      flex-direction: column;
      gap: var(--space-xl);
    }

    .hero {
      padding: var(--space-xl) 0 var(--space-sm);

      h1 {
        font-family: var(--font-display);
        font-size: clamp(2rem, 6vw, 3rem);
        letter-spacing: -0.02em;
        margin-top: var(--space-xs);
      }

      .lede {
        margin-top: var(--space-sm);
        color: var(--color-text-secondary);
        max-width: 44ch;
      }
    }

    .action-card {
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .action-header {
      display: flex;
      flex-direction: column;
      gap: var(--space-xs);

      h2 {
        font-family: var(--font-display);
        font-size: 1.375rem;
      }

      p {
        color: var(--color-text-secondary);
        font-size: 0.9rem;
      }
    }

    .action-kicker {
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--color-primary);
    }

    .host-options {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .host-option {
      display: flex;
      align-items: flex-start;
      gap: var(--space-sm);
      padding: var(--space-md);
      text-align: left;
      font: inherit;
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-hard);
      cursor: pointer;

      mat-icon {
        flex: none;
      }
    }

    .host-scrim {
      background: var(--color-text);
      color: #fff;

      mat-icon,
      .option-title {
        color: var(--color-accent);
      }
    }

    .host-game {
      background: var(--color-primary);
      color: #fff;
    }

    .option-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .option-title {
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 1rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .option-desc {
      font-size: 0.8125rem;
      line-height: 1.35;
      opacity: 0.9;
    }

    .full-width {
      width: 100%;
    }

    .pill {
      align-self: stretch;
    }

    .sessions {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .sessions-title {
      font-family: var(--font-display);
      font-size: 1.5rem;
    }

    .session-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .session-row {
      width: 100%;
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: var(--space-md);
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-md);
      box-shadow: var(--shadow-hard);
      cursor: pointer;
      text-align: left;
      transition:
        transform 0.08s ease,
        box-shadow 0.08s ease;

      &:hover {
        transform: translate(1px, 1px);
        box-shadow: 0 1px 0 rgba(11, 16, 38, 0.9);
      }
    }

    .session-code {
      flex: 1;
      font-family: var(--font-mono);
      font-size: 1.125rem;
      letter-spacing: 0.2em;
      font-weight: 700;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: var(--radius-chip);
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-surface-alt);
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

    .chevron {
      color: var(--color-text-muted);
    }

    @media (max-width: 480px) {
      .hero {
        padding-top: var(--space-md);
      }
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

  async createScrim(): Promise<void> {
    const sessionId = await this.sessionService.createSession('scrim');
    this.router.navigate(['/session', sessionId, 'lobby']);
  }

  async joinSession(): Promise<void> {
    const joined = await this.sessionService.joinSession(this.roomCode);
    if (joined) {
      // Newcomers start on the team rosters so they can see who plays with whom (and, in an
      // Intrascrim, when), then go on to the scoreboard.
      this.router.navigate(['/session', joined.id, 'teams']);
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
