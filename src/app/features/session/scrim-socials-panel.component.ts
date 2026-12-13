import { Component, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SocialImage } from '../../core/scrim/scrim-socials';

/** Previews the generated scrim images with share and download actions. */
@Component({
  selector: 'app-scrim-socials-panel',
  imports: [MatIconModule],
  template: `
    <section class="card" data-testid="socials">
      <div class="section-head">
        <span class="kicker">Instagram · 1080 × 1350</span>
        <h2>Socials</h2>
      </div>
      <div class="social-grid">
        @for (img of images(); track img.key) {
          <figure class="social" data-testid="social-image">
            <img [src]="img.url" [alt]="img.title + ' results image'" />
            <figcaption>
              <span>{{ img.title }}</span>
              <span class="social-actions">
                @if (canShare()) {
                  <button
                    type="button"
                    class="icon-btn"
                    (click)="share([img])"
                    [attr.aria-label]="'Share ' + img.title"
                  >
                    <mat-icon>ios_share</mat-icon>
                  </button>
                }
                <a
                  class="icon-btn"
                  [href]="img.url"
                  [attr.download]="img.filename"
                  [attr.aria-label]="'Download ' + img.title"
                >
                  <mat-icon>download</mat-icon>
                </a>
              </span>
            </figcaption>
          </figure>
        }
      </div>
      <div class="actions">
        @if (canShare()) {
          <button type="button" class="pill" (click)="share(images())">
            <mat-icon>ios_share</mat-icon>
            Share all 4
          </button>
        }
        <button type="button" class="pill" (click)="downloadAll()">
          <mat-icon>download</mat-icon>
          Download all
        </button>
      </div>
      <p class="note">On a phone, Share sends the images straight to Instagram or Photos.</p>
    </section>
  `,
  styles: `
    :host {
      display: block;
    }

    .card {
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

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-sm);
    }

    .note {
      font-size: 0.8125rem;
      color: var(--color-text-muted);
      margin: 0;
    }

    .social-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: var(--space-md);
    }

    .social {
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;

      img {
        width: 100%;
        aspect-ratio: 4 / 5;
        border: var(--stroke) solid var(--color-border-strong);
        border-radius: var(--radius-sm);
      }

      figcaption {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 4px;
        font-family: var(--font-display);
        font-weight: 600;
        font-size: 0.875rem;
        min-width: 0;
      }
    }

    .social-actions {
      display: flex;
      flex: none;
    }

    .icon-btn {
      display: inline-flex;
      padding: 4px;
      border: none;
      background: none;
      color: var(--color-text);
      cursor: pointer;
    }
  `,
})
export class ScrimSocialsPanelComponent {
  images = input.required<SocialImage[]>();

  canShare = signal(
    typeof navigator !== 'undefined' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [new File([''], 'x.png', { type: 'image/png' })] }),
  );

  async share(images: SocialImage[]): Promise<void> {
    const files = images.map((i) => new File([i.blob], i.filename, { type: 'image/png' }));
    try {
      await navigator.share({ files });
    } catch {
      // cancelled, or the browser refused: the download links still work
    }
  }

  downloadAll(): void {
    for (const img of this.images()) {
      const a = document.createElement('a');
      a.href = img.url;
      a.download = img.filename;
      a.click();
    }
  }
}
