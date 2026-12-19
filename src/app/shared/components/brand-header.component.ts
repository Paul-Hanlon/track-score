import { Component, input } from '@angular/core';

@Component({
  selector: 'app-brand-header',
  template: `
    <header class="brand-header">
      <div class="brand-inner">
        <div class="brand-mark">
          <svg class="logo" viewBox="0 0 40 40" aria-hidden="true" fill="none">
            <ellipse
              cx="20"
              cy="20"
              rx="18"
              ry="12"
              stroke="var(--color-text)"
              stroke-width="2"
              stroke-dasharray="3 3"
            />
            <path
              d="M20 8l2.6 5.3 5.9.8-4.2 4.2 1 5.9L20 21.4l-5.3 2.8 1-5.9-4.2-4.2 5.9-.8z"
              fill="var(--color-primary)"
            />
          </svg>
          <div class="brand-text">
            <span class="wordmark">TRACK SCORE</span>
            @if (tagline()) {
              <span class="tagline">{{ tagline() }}</span>
            }
          </div>
        </div>
        <div class="brand-actions">
          <ng-content></ng-content>
        </div>
      </div>
    </header>
  `,
  styles: `
    .brand-header {
      position: sticky;
      top: 0;
      z-index: 20;
      background: var(--color-surface);
      border-bottom: var(--stroke) solid var(--color-border-strong);
      box-shadow: var(--shadow-md);
    }

    .brand-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-md);
      max-width: var(--max-width);
      margin: 0 auto;
      padding: 6px var(--space-md);
      min-height: var(--header-height);
    }

    .brand-mark {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    .logo {
      width: 30px;
      height: 30px;
      flex-shrink: 0;
    }

    .brand-text {
      display: flex;
      flex-direction: column;
      line-height: 1;
      min-width: 0;
    }

    .wordmark {
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 1.05rem;
      letter-spacing: -0.01em;
      color: var(--color-text);
    }

    .tagline {
      margin-top: 2px;
      font-family: var(--font-mono);
      font-size: 0.625rem;
      letter-spacing: 0.15em;
      text-transform: uppercase;
      color: var(--color-text-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .brand-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    // Header buttons, whichever page puts them here: compact, so the bar stays one slim line
    .brand-actions ::ng-deep .icon-btn {
      width: 34px;
      height: 34px;
      box-shadow: none;

      .mat-icon {
        width: 20px;
        height: 20px;
        font-size: 20px;
      }

      &:hover {
        transform: none;
        box-shadow: none;
      }
    }

    @media (max-width: 480px) {
      .tagline {
        display: none;
      }

      .wordmark {
        font-size: 0.95rem;
      }

      .logo {
        width: 26px;
        height: 26px;
      }

      .brand-inner {
        min-height: 46px;
        padding: 4px 12px;
      }
    }

    // Claim back vertical space on short-height landscape phones
    @media (orientation: landscape) and (max-height: 500px) {
      .brand-inner {
        min-height: 40px;
        padding: 3px var(--space-md);
      }

      .logo {
        width: 24px;
        height: 24px;
      }

      .wordmark {
        font-size: 0.9rem;
      }

      .tagline {
        display: none;
      }
    }
  `,
})
export class BrandHeaderComponent {
  tagline = input<string>('real-time bout scoring');
}
