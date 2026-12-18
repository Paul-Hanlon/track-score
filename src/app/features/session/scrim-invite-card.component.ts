import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { SessionService } from '../../core/services/session.service';
import { AnalyticsService } from '../../core/services/analytics.service';
import { drawInvitePoster, inviteUrl, qrDataUrl } from '../../core/scrim/scrim-invite';

/** The join panel on the lobby poster (Intrascrim or scrim): a QR code to scan, the room code, and an invite to share. */
@Component({
  selector: 'app-scrim-invite-card',
  imports: [MatIconModule, MatSnackBarModule],
  template: `
    @if (session(); as s) {
      <section class="invite" data-testid="scrim-invite">
        <div class="qr">
          @if (qr(); as src) {
            <img
              [src]="src"
              width="132"
              height="132"
              alt="QR code to join this scrim"
              data-testid="join-qr"
            />
          } @else {
            <div class="qr-placeholder" aria-hidden="true"></div>
          }
        </div>
        <div class="join">
          <span class="kicker-light">Scan to join</span>
          <div class="room-code">{{ s.roomCode }}</div>
          <span class="or">or enter the code on the home screen</span>
        </div>
        <div class="buttons">
          <button
            type="button"
            class="pill pill-accent"
            (click)="shareInvite()"
            [disabled]="busy()"
          >
            <mat-icon>ios_share</mat-icon>
            {{ busy() ? 'Making invite…' : 'Share invite' }}
          </button>
          <button type="button" class="pill pill-ghost-on-ink" (click)="copyCode(s.roomCode)">
            <mat-icon>content_copy</mat-icon>
            Copy code
          </button>
        </div>
      </section>
    }
  `,
  styles: `
    .invite {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: var(--space-md);
      align-items: center;
      padding: var(--space-lg);
      background: var(--color-text);
      color: #fff;
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
    }

    .qr img,
    .qr-placeholder {
      display: block;
      width: 132px;
      height: 132px;
      border-radius: var(--radius-sm);
      background: #fff;
    }

    .join {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }

    .kicker-light {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: var(--color-accent);
    }

    .room-code {
      font-family: var(--font-mono);
      font-weight: 700;
      font-size: clamp(1.75rem, 9vw, 2.5rem);
      letter-spacing: 0.12em;
      line-height: 1.1;
    }

    .or {
      font-size: 0.75rem;
      color: rgb(255 255 255 / 65%);
    }

    .pill-ghost-on-ink {
      background: transparent;
      color: #fff;
      border-color: rgb(255 255 255 / 40%);
      box-shadow: 0 2px 0 rgb(0 0 0 / 50%);
    }

    .buttons {
      grid-column: 1 / -1;
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-sm);

      .pill {
        flex: 1 1 140px;
        justify-content: center;
      }
    }
  `,
})
export class ScrimInviteCardComponent {
  private sessionService = inject(SessionService);
  private analytics = inject(AnalyticsService);
  private snackBar = inject(MatSnackBar);
  session = this.sessionService.currentSession;

  private url = computed(() => {
    const code = this.session()?.roomCode;
    return code ? inviteUrl(code) : '';
  });
  qr = signal<string | null>(null);
  busy = signal(false);

  constructor() {
    effect(() => {
      const url = this.url();
      if (!url) return;
      qrDataUrl(url, 264).then(
        (src) => this.qr.set(src),
        (err) => {
          console.warn('QR code failed', err);
          this.qr.set(null);
        },
      );
    });
  }

  copyCode(code: string): void {
    navigator.clipboard?.writeText(code);
    this.snackBar.open('Room code copied!', 'OK', { duration: 2000 });
    this.analytics.trackCopyCode(code);
  }

  /** Shares the poster picture and the join link; falls back to downloading it and copying the link. */
  async shareInvite(): Promise<void> {
    const s = this.session();
    if (!s || this.busy()) return;
    this.busy.set(true);
    try {
      const url = this.url();
      const blob = await drawInvitePoster(s, await qrDataUrl(url, 480));
      const kind = s.scrim ? 'Intrascrim' : 'scrim';
      const file = new File([blob], `${kind.toLowerCase()}-invite-${s.roomCode}.png`, {
        type: 'image/png',
      });
      const text = `Join our ${kind} on Track Score: code ${s.roomCode}`;
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text, url }).catch(() => undefined);
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        await navigator.clipboard?.writeText(`${text} ${url}`).catch(() => undefined);
        this.snackBar.open('Invite saved and link copied', 'OK', { duration: 2500 });
      }
      this.analytics.trackShareLink(s.roomCode);
    } finally {
      this.busy.set(false);
    }
  }
}
