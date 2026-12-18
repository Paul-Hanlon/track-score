import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';

/** Shown in place of a session page while it loads, or when it can't be loaded. */
@Component({
  selector: 'app-session-status',
  imports: [MatIconModule],
  template: `
    @switch (sessionService.sessionStatus()) {
      @case ('missing') {
        <div class="status" role="alert" data-testid="session-status">
          <mat-icon>event_busy</mat-icon>
          <h2>Session not found</h2>
          <p>It may have been closed by the host, or the link is wrong.</p>
          <button type="button" class="pill pill-primary" (click)="home()">
            <mat-icon>home</mat-icon>
            Back home
          </button>
        </div>
      }
      @case ('error') {
        <div class="status" role="alert" data-testid="session-status">
          <mat-icon>wifi_off</mat-icon>
          <h2>Couldn't load the session</h2>
          <p>Check your connection and try again.</p>
          <div class="actions">
            <button type="button" class="pill pill-primary" (click)="retry()">
              <mat-icon>refresh</mat-icon>
              Try again
            </button>
            <button type="button" class="pill" (click)="home()">Back home</button>
          </div>
        </div>
      }
      @default {
        <div class="status" aria-live="polite" data-testid="session-status">
          <div class="spinner" aria-hidden="true"></div>
          <p>Loading session…</p>
        </div>
      }
    }
  `,
  styles: `
    :host {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: var(--space-xl) var(--space-md);
    }

    .status {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-sm);
      text-align: center;
      max-width: 320px;

      h2 {
        font-family: var(--font-display);
        font-size: 1.25rem;
      }

      p {
        margin: 0;
        color: var(--color-text-muted);
      }

      mat-icon {
        font-size: 40px;
        width: 40px;
        height: 40px;
      }
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-sm);
    }

    .spinner {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      border: 4px solid var(--color-border);
      border-top-color: var(--color-primary);
      animation: spin 0.8s linear infinite;
    }

    @keyframes spin {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class SessionStatusComponent {
  sessionService = inject(SessionService);
  private router = inject(Router);

  retry(): void {
    this.sessionService.retrySession();
  }

  home(): void {
    this.router.navigate(['/home']);
  }
}
