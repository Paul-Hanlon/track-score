import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { periodTimeLabel } from '../../core/scrim/scrim';
import { JamStepComponent } from './jam-step.component';
import { CrewService } from '../../core/services/crew.service';

/** Scrim (two teams): which period and jam it is, above the scoreboard. */
@Component({
  selector: 'app-game-period-bar',
  template: `
    @if (game(); as g) {
      <div class="period-bar">
        <div class="period-count" data-testid="game-period">
          <span class="label">Period</span>
          <strong>{{ g.currentPeriod }}</strong>
          <span class="of">/ {{ g.periods.length }}</span>
        </div>
        @if (showTime()) {
          @if (time(); as t) {
            <span class="time" data-testid="game-period-time">{{ t }}</span>
          }
        }
        @if (showJam()) {
          <strong class="jam" data-testid="game-jam">Jam {{ g.currentJam }}</strong>
        }
        <ng-content />
      </div>
    }
  `,
  styles: `
    .period-bar {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      min-height: 28px;
      padding: 3px var(--space-md);
      background: var(--color-text);
      color: #fff;
      font-family: var(--font-mono);
    }

    .period-count {
      display: flex;
      align-items: baseline;
      gap: 6px;

      .label {
        font-size: 0.625rem;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        opacity: 0.75;
      }

      strong {
        font-size: 1.125rem;
        line-height: 1;
        color: var(--color-accent);
      }

      .of {
        opacity: 0.75;
      }
    }

    .time {
      font-size: 0.8125rem;
      opacity: 0.85;
    }

    .jam {
      margin-left: auto;
      padding: 1px 8px;
      border-radius: var(--radius-chip);
      background: var(--color-accent);
      color: var(--color-accent-ink);
      font-size: 0.8125rem;
    }
  `,
})
export class GamePeriodBarComponent {
  private sessionService = inject(SessionService);
  showTime = input(true);
  showJam = input(true);
  game = computed(() => this.sessionService.currentSession()?.game ?? null);
  time = computed(() => {
    const g = this.game();
    const p = g?.periods[g.currentPeriod - 1];
    return p ? periodTimeLabel(p) : '';
  });
}

/** Scrim (two teams): jam counter for scorers and the host; period changes for the host. */
@Component({
  selector: 'app-game-controls',
  imports: [MatIconModule, JamStepComponent],
  template: `
    @if (game(); as g) {
      @if (sessionService.canCountGameJams()) {
        <app-jam-step
          [jam]="g.currentJam"
          [sub]="'Period ' + g.currentPeriod + ' of ' + g.periods.length"
          (step)="sessionService.changeGameJam($event)"
        />
      }
      <!-- With a jam timer appointed, periods move on from their pad, not the host's -->
      @if (sessionService.isHost() && !crew.hasJamTimer()) {
        <div class="host-bar">
          <button
            type="button"
            class="pill"
            [disabled]="g.currentPeriod <= 1"
            (click)="crew.setPeriod(g.currentPeriod - 1)"
            aria-label="Previous period"
          >
            <mat-icon>chevron_left</mat-icon>
          </button>
          @if (g.currentPeriod < g.periods.length) {
            @let next = g.periods[g.currentPeriod];
            <button
              type="button"
              class="pill pill-ink grow"
              (click)="crew.setPeriod(g.currentPeriod + 1)"
            >
              <span
                >Next: period {{ g.currentPeriod + 1
                }}{{ next.start ? ' · ' + next.start : '' }}</span
              >
              <mat-icon>chevron_right</mat-icon>
            </button>
          } @else {
            <span class="last">Final period</span>
          }
        </div>
      }
    }
  `,
  styles: `
    .host-bar {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      padding: var(--space-sm) var(--space-md);
      background: var(--color-surface-alt);
      border-top: 1px dashed var(--color-border);
    }

    .grow {
      flex: 1;
      min-width: 0;
      justify-content: center;
    }

    .last {
      flex: 1;
      text-align: center;
      font-family: var(--font-mono);
      font-size: 0.8125rem;
      color: var(--color-text-secondary);
    }
  `,
})
export class GameControlsComponent {
  sessionService = inject(SessionService);
  crew = inject(CrewService);
  game = computed(() => this.sessionService.currentSession()?.game ?? null);
}
