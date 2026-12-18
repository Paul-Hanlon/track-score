import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import {
  DEFAULT_GAME_PERIODS,
  MAX_SCRIM_PERIODS,
  MIN_SCRIM_PERIODS,
  isValidTime,
  periodTimeLabel,
} from '../../core/scrim/scrim';

/** Scrim (two teams) running order: how many periods, and each one's first whistle and length. */
@Component({
  selector: 'app-game-periods',
  imports: [MatIconModule],
  template: `
    <section class="card-section" data-testid="game-periods">
      <div class="row">
        <span class="row-label">Periods</span>
        <div class="stepper">
          <button
            type="button"
            aria-label="Fewer periods"
            [disabled]="count() <= min"
            (click)="setCount(count() - 1)"
          >
            <mat-icon>remove</mat-icon>
          </button>
          <span class="count" data-testid="game-period-count">{{ count() }}</span>
          <button
            type="button"
            aria-label="More periods"
            [disabled]="count() >= max"
            (click)="setCount(count() + 1)"
          >
            <mat-icon>add</mat-icon>
          </button>
        </div>
      </div>
      <p class="hint">
        One running score across all periods. Scorers tap Next jam as each jam ends; you move on to
        the next period from the scoreboard.
      </p>
      <ol class="periods">
        @for (p of periods(); track $index; let i = $index) {
          <li data-testid="game-period-timing">
            <span class="pn">P{{ i + 1 }}</span>
            <input
              type="time"
              class="time-input"
              [value]="p.start ?? ''"
              (change)="setStart(i, $event)"
              [attr.aria-label]="'Period ' + (i + 1) + ' first whistle'"
            />
            <input
              type="number"
              class="minutes-input"
              min="1"
              max="120"
              [value]="p.minutes ?? ''"
              (change)="setMinutes(i, $event)"
              [attr.aria-label]="'Period ' + (i + 1) + ' length in minutes'"
            />
            <span class="unit">min</span>
            @if (label(p); as l) {
              <span class="ends">→ {{ l.split('–')[1] }}</span>
            }
          </li>
        }
      </ol>
    </section>
  `,
  styles: `
    .card-section {
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .row-label {
      font-family: var(--font-display);
      font-weight: 600;
    }

    .stepper {
      display: inline-flex;
      align-items: center;
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      box-shadow: var(--shadow-hard);
      background: var(--color-surface);
      overflow: hidden;

      button {
        display: inline-flex;
        padding: 6px 8px;
        border: none;
        background: none;
        color: var(--color-text);
        cursor: pointer;

        &:disabled {
          opacity: 0.35;
          cursor: default;
        }
      }

      .count {
        min-width: 2ch;
        text-align: center;
        font-family: var(--font-mono);
        font-weight: 700;
      }
    }

    .hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--color-text-secondary);
    }

    .periods {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);

      li {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        font-family: var(--font-mono);
        font-size: 0.875rem;
      }
    }

    .pn {
      font-weight: 700;
      min-width: 2.5ch;
    }

    .time-input,
    .minutes-input {
      font-family: var(--font-mono);
      font-size: 0.875rem;
      padding: 2px 6px;
      border: 1.5px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      background: var(--color-surface);
      color: var(--color-text);
    }

    .minutes-input {
      width: 4em;
    }

    .unit,
    .ends {
      color: var(--color-text-secondary);
    }
  `,
})
export class GamePeriodsComponent {
  private sessionService = inject(SessionService);
  private game = computed(() => this.sessionService.currentSession()?.game ?? null);

  min = MIN_SCRIM_PERIODS;
  max = MAX_SCRIM_PERIODS;
  label = periodTimeLabel;
  periods = computed(() => this.game()?.periods ?? []);
  count = computed(() => this.periods().length || DEFAULT_GAME_PERIODS);

  setCount(n: number): void {
    this.sessionService.setGamePeriodCount(n);
  }

  setStart(i: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const p = this.periods()[i];
    if (!p || !isValidTime(value)) return;
    this.sessionService.setGamePeriodTiming(i, value, p.minutes ?? 30);
  }

  setMinutes(i: number, event: Event): void {
    const minutes = Math.round(Number((event.target as HTMLInputElement).value));
    const p = this.periods()[i];
    if (!p?.start || !(minutes >= 1 && minutes <= 120)) return;
    this.sessionService.setGamePeriodTiming(i, p.start, minutes);
  }
}
