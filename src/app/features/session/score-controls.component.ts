import { Component, inject, input, computed } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { ScoreService } from '../../core/services/score.service';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { periodScore } from '../../core/scrim/scrim';

@Component({
  selector: 'app-score-controls',
  imports: [MatIconModule],
  template: `
    <div class="controls">
      <button
        type="button"
        class="score-btn decrement"
        [disabled]="scoreIsZero()"
        (click)="decrement()"
        aria-label="Decrement score"
      >
        <mat-icon>remove</mat-icon>
      </button>
      <button
        type="button"
        class="score-btn increment"
        (click)="increment()"
        aria-label="Increment score"
      >
        <mat-icon>add</mat-icon>
      </button>
    </div>
  `,
  styles: `
    .controls {
      display: flex;
      gap: clamp(12px, 3vmin, 20px);
      justify-content: center;
    }

    .score-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: clamp(44px, 9vmin, 64px);
      height: clamp(44px, 9vmin, 64px);
      border-radius: 999px;
      border: var(--stroke) solid var(--color-border-strong);
      box-shadow: var(--shadow-hard);
      cursor: pointer;
      touch-action: manipulation;
      transition: transform 0.08s ease, box-shadow 0.08s ease;

      &:not(:disabled):active {
        transform: translate(1px, 2px);
        box-shadow: 0 0 0 rgba(11, 16, 38, 0.9);
      }

      &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      mat-icon {
        font-size: clamp(20px, 5vmin, 32px);
        width: clamp(20px, 5vmin, 32px);
        height: clamp(20px, 5vmin, 32px);
      }
    }

    .increment {
      background: var(--color-accent);
      color: var(--color-accent-ink);
    }

    .decrement {
      background: var(--color-surface);
      color: var(--color-text);
    }
  `,
})
export class ScoreControlsComponent {
  private scoreService = inject(ScoreService);
  private sessionService = inject(SessionService);

  team = input.required<TeamKey>();
  /** Set for scrims: the period whose isolated score these buttons change. */
  period = input<number | null>(null);

  scoreIsZero = computed(() => {
    const session = this.sessionService.currentSession();
    const period = this.period();
    const score =
      period !== null && session?.scrim
        ? periodScore(session.scrim, period, this.team())
        : session?.teams[this.team()]?.score;
    return score === undefined || score <= 0;
  });

  increment(): void {
    const id = this.sessionService.sessionId();
    if (!id) return;
    const period = this.period();
    if (period !== null) this.scoreService.adjustScrimScore(id, period, this.team(), 1);
    else this.scoreService.incrementScore(id, this.team());
  }

  decrement(): void {
    const id = this.sessionService.sessionId();
    if (!id) return;
    const period = this.period();
    if (period !== null) this.scoreService.adjustScrimScore(id, period, this.team(), -1);
    else this.scoreService.decrementScore(id, this.team());
  }
}
