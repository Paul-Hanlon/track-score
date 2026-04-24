import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatIconModule],
  template: `
    <main class="login-container">
      <section class="hero-card">
        <div class="hero-mark">
          <svg class="logo" viewBox="0 0 40 40" aria-hidden="true" fill="none">
            <ellipse
              cx="20"
              cy="20"
              rx="18"
              ry="12"
              stroke="var(--color-accent)"
              stroke-width="2"
              stroke-dasharray="3 3"
            />
            <path
              d="M20 8l2.6 5.3 5.9.8-4.2 4.2 1 5.9L20 21.4l-5.3 2.8 1-5.9-4.2-4.2 5.9-.8z"
              fill="var(--color-primary)"
            />
          </svg>
          <span class="kicker">Welcome to</span>
        </div>
        <h1 class="wordmark">TRACK SCORE</h1>
        <p class="lede">Real-time bout scoring for derby crews and crowds.</p>

        <div class="actions">
          <button type="button" class="pill pill-accent google-btn" (click)="signInWithGoogle()">
            <mat-icon>login</mat-icon>
            Sign in with Google
          </button>

          <div class="divider">
            <span>or join as a guest</span>
          </div>

          <mat-form-field appearance="outline" class="full-width name-field">
            <mat-label>Display Name</mat-label>
            <input matInput [(ngModel)]="displayName" placeholder="Enter your name" />
          </mat-form-field>

          <button
            type="button"
            class="pill pill-primary full-width"
            [disabled]="!displayName.trim()"
            (click)="signInAnonymously()"
          >
            Join as Guest
          </button>
        </div>
      </section>
    </main>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100dvh;
      padding: var(--space-md);
      background: var(--color-bg);
      overflow: hidden;
    }

    .login-container {
      display: flex;
      width: 100%;
      max-height: 100%;
      justify-content: center;
    }

    .hero-card {
      max-width: 420px;
      width: 100%;
      max-height: 100%;
      overflow: auto;
      background: var(--color-text);
      color: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: clamp(var(--space-md), 4vmin, var(--space-xl)) var(--space-lg);
    }

    .hero-mark {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: var(--space-sm);
    }

    .logo {
      width: 36px;
      height: 36px;
    }

    .kicker {
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--color-accent);
    }

    .wordmark {
      font-family: var(--font-display);
      font-weight: 700;
      font-size: clamp(1.75rem, 6vw, 2.5rem);
      letter-spacing: -0.02em;
      color: var(--color-surface);
    }

    .lede {
      margin: var(--space-sm) 0 var(--space-lg);
      font-size: 0.95rem;
      color: rgba(255, 255, 255, 0.72);
      line-height: 1.5;
    }

    .actions {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    // Collapse non-essential chrome on short viewports (landscape phones,
    // very small screens) so the form still fits without scrolling.
    @media (max-height: 640px) {
      .lede {
        display: none;
      }

      .hero-mark {
        margin-bottom: var(--space-xs);
      }

      .wordmark {
        font-size: 1.5rem;
        margin-bottom: var(--space-sm);
      }

      .actions {
        gap: var(--space-sm);
      }
    }

    @media (max-height: 480px) {
      .hero-mark,
      .divider {
        display: none;
      }

      .wordmark {
        font-size: 1.25rem;
      }
    }

    .google-btn {
      width: 100%;
    }

    .full-width {
      width: 100%;
    }

    .divider {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: rgba(255, 255, 255, 0.5);

      &::before,
      &::after {
        content: '';
        flex: 1;
        height: 1px;
        background: rgba(255, 255, 255, 0.2);
      }
    }

    // Reshape Material form field for the navy card
    .name-field {
      --mat-sys-on-surface: var(--color-surface);
      --mat-sys-surface: transparent;
      --mat-sys-outline: rgba(255, 255, 255, 0.35);
      --mat-sys-outline-variant: rgba(255, 255, 255, 0.2);
      --mat-sys-on-surface-variant: rgba(255, 255, 255, 0.7);
      --mat-sys-primary: var(--color-accent);
    }

    .name-field ::ng-deep .mdc-text-field--outlined .mdc-notched-outline__leading,
    .name-field ::ng-deep .mdc-text-field--outlined .mdc-notched-outline__notch,
    .name-field ::ng-deep .mdc-text-field--outlined .mdc-notched-outline__trailing {
      border-color: rgba(255, 255, 255, 0.35);
    }

    .name-field ::ng-deep input {
      color: var(--color-surface);
      caret-color: var(--color-accent);
    }
  `,
})
export class LoginComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  displayName = '';

  private get returnUrl(): string {
    return this.route.snapshot.queryParamMap.get('returnUrl') || '/home';
  }

  async signInWithGoogle(): Promise<void> {
    await this.authService.signInWithGoogle();
    this.router.navigateByUrl(this.returnUrl);
  }

  async signInAnonymously(): Promise<void> {
    await this.authService.signInAsAnonymous(this.displayName.trim());
    this.router.navigateByUrl(this.returnUrl);
  }
}
