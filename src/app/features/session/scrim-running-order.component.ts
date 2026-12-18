import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { Matchup, ScrimFormat, TeamKey } from '../../core/models/session.model';
import {
  DEFAULT_SCRIM_PERIODS,
  MAX_JAMS_PER_TURN,
  jamsPerTurn,
  jamCycleTurns,
  turnLabel,
  MAX_SCRIM_PERIODS,
  MIN_SCRIM_PERIODS,
  SCRIM_SCHEDULE,
  isValidTime,
  offTeam,
  periodMatchup,
  periodTimeLabel,
  scrimFormat,
  scrimHasScores,
  scrimTeamName,
  scrimTops,
  topFor,
  TopColour,
} from '../../core/scrim/scrim';

/**
 * Lobby running order for a scrim. The host picks the format (one matchup per period, or
 * matchups rotating every jam), how many periods, and each period's time.
 */
@Component({
  selector: 'app-scrim-running-order',
  imports: [MatIconModule],
  template: `
    @if (scrim(); as scrim) {
      @let count = scrim.periods.length;
      <section class="card-section" data-testid="scrim-schedule">
        <div class="section-head">
          <span class="kicker">Running order</span>
          <h2>
            {{ count }} {{ count === 1 ? 'period' : 'periods' }} ·
            @if (!jams()) {
              off team keeps score
            } @else if (perTurn() === 1) {
              teams rotate every jam
            } @else {
              teams rotate every {{ perTurn() }} jams
            }
          </h2>
        </div>

        @if (isHost()) {
          <div class="format-row">
            <div class="seg" role="radiogroup" aria-label="Running order type">
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="!jams()"
                [disabled]="locked()"
                (click)="setFormat('periods')"
              >
                By period
              </button>
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="jams()"
                [disabled]="locked()"
                (click)="setFormat('jams')"
              >
                By jam
              </button>
            </div>
            <div class="stepper">
              <button
                type="button"
                aria-label="Fewer periods"
                [disabled]="locked() || count <= min"
                (click)="setCount(count - 1)"
              >
                <mat-icon>remove</mat-icon>
              </button>
              <span class="count" data-testid="period-count">{{ count }}</span>
              <button
                type="button"
                aria-label="More periods"
                [disabled]="locked() || count >= max"
                (click)="setCount(count + 1)"
              >
                <mat-icon>add</mat-icon>
              </button>
            </div>
          </div>
          @if (jams()) {
            <div class="format-row">
              <span class="row-label">Jams in a row per pair</span>
              <div class="stepper">
                <button
                  type="button"
                  aria-label="Fewer jams in a row"
                  [disabled]="locked() || perTurn() <= 1"
                  (click)="setPerTurn(perTurn() - 1)"
                >
                  <mat-icon>remove</mat-icon>
                </button>
                <span class="count" data-testid="jams-per-turn">{{ perTurn() }}</span>
                <button
                  type="button"
                  aria-label="More jams in a row"
                  [disabled]="locked() || perTurn() >= maxPerTurn"
                  (click)="setPerTurn(perTurn() + 1)"
                >
                  <mat-icon>add</mat-icon>
                </button>
              </div>
            </div>
          }
          <p class="hint">
            @if (locked()) {
              Scoring has started, so the running order is locked.
            } @else if (jams() && perTurn() === 1) {
              Every jam the next pair is up: A v B, then B v C, then C v A. The team sitting out
              that jam refs and scores. It carries on across periods.
            } @else if (jams()) {
              Each pair plays {{ perTurn() }} jams in a row, then the next pair is up: A v B, then B
              v C, then C v A. The team sitting out refs and scores those jams. It carries on across
              periods.
            } @else {
              Each period is one matchup and the third team scores. Extra periods repeat the same
              order.
            }
          </p>
        }

        @if (jams()) {
          <div class="rotation" data-testid="jam-rotation">
            <span class="sub"
              >Jam rotation · repeats every {{ rotation().length * perTurn() }} jams</span
            >
            <ol>
              @for (m of rotation(); track $index; let i = $index) {
                <li>
                  <span class="pn">{{ turnLabel(i + 1, perTurn()) }}</span>
                  <span class="match">
                    @for (t of m.teams; track t; let first = $first) {
                      @if (!first) {
                        <span class="v">v</span>
                      }
                      <span class="side">
                        <span class="jersey-dot" [style.background]="topOf(m, t).hex"></span
                        >{{ teamName(t) }}
                      </span>
                    }
                  </span>
                  <span class="scorer"><mat-icon>edit_note</mat-icon>{{ teamName(off(m)) }}</span>
                </li>
              }
            </ol>
          </div>
        }

        <ol class="schedule-list">
          @for (p of scrim.periods; track $index; let i = $index) {
            <li [class.current]="i + 1 === scrim.currentPeriod">
              <span class="pn">P{{ i + 1 }}</span>
              @if (!jams()) {
                @let m = matchup(p);
                <span class="match">
                  @for (t of m.teams; track t; let first = $first) {
                    @if (!first) {
                      <span class="v">v</span>
                    }
                    <span class="side">
                      <span class="jersey-dot" [style.background]="topOf(m, t).hex"></span
                      >{{ teamName(t) }}
                    </span>
                  }
                </span>
                <span class="scorer"><mat-icon>edit_note</mat-icon>{{ teamName(off(m)) }}</span>
              }
              <span class="timing" data-testid="period-timing">
                @if (isHost()) {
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
                  @if (timeLabel(p); as label) {
                    <span class="ends">→ {{ label.split('–')[1] }}</span>
                  }
                } @else {
                  {{ timeLabel(p) || 'No time set' }}
                }
              </span>
            </li>
          }
        </ol>
      </section>
    }
  `,
  styles: `
    .card-section {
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

    .format-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
    }

    .seg,
    .stepper {
      display: inline-flex;
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      box-shadow: var(--shadow-hard);
      overflow: hidden;
      background: var(--color-surface);

      button {
        display: inline-flex;
        align-items: center;
        padding: 6px 12px;
        border: none;
        background: none;
        font: inherit;
        font-family: var(--font-display);
        font-weight: 700;
        color: var(--color-text);
        cursor: pointer;

        &:disabled {
          opacity: 0.4;
          cursor: default;
        }
      }
    }

    .seg button[aria-checked='true'] {
      background: var(--color-text);
      color: var(--color-surface);
    }

    .stepper {
      align-items: center;

      button {
        padding: 6px 8px;
      }

      .count {
        min-width: 2ch;
        text-align: center;
        font-family: var(--font-mono);
        font-weight: 700;
      }
    }

    .row-label {
      font-family: var(--font-display);
      font-weight: 600;
      font-size: 0.875rem;
    }

    .hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--color-text-muted);
    }

    .sub {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      color: var(--color-text-muted);
    }

    ol {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    li {
      display: grid;
      grid-template-columns: 2.25rem 1fr auto;
      align-items: center;
      gap: var(--space-sm);
      padding: 8px var(--space-sm);
      border-bottom: 1px solid var(--color-border);
      border-radius: var(--radius-sm);

      &:last-child {
        border-bottom: none;
      }

      &.current {
        background: var(--color-accent);
        border-bottom-color: transparent;
      }
    }

    .rotation li {
      grid-template-columns: 3.75rem 1fr auto;
      padding: 4px var(--space-sm);
    }

    .pn {
      font-family: var(--font-mono);
      font-weight: 700;
      font-size: 0.8125rem;
    }

    .match {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-family: var(--font-display);
      font-weight: 600;
      min-width: 0;
    }

    .side {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .v {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      color: var(--color-text-muted);
    }

    .timing {
      grid-column: 2 / -1;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-family: var(--font-mono);
      font-size: 0.8125rem;
      color: var(--color-text-secondary);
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

    .scorer {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      font-size: 0.8125rem;
      color: var(--color-text-secondary);

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    .jersey-dot {
      flex: none;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 1.5px solid var(--color-border-strong);
    }
  `,
})
export class ScrimRunningOrderComponent {
  private sessionService = inject(SessionService);
  private session = this.sessionService.currentSession;

  isHost = this.sessionService.isHost;
  scrim = computed(() => this.session()?.scrim ?? null);
  jams = computed(() => {
    const scrim = this.scrim();
    return !!scrim && scrimFormat(scrim) === 'jams';
  });
  locked = computed(() => {
    const scrim = this.scrim();
    return !!scrim && scrimHasScores(scrim);
  });

  perTurn = computed(() => jamsPerTurn(this.scrim()));
  maxPerTurn = MAX_JAMS_PER_TURN;
  turnLabel = turnLabel;

  min = MIN_SCRIM_PERIODS;
  max = MAX_SCRIM_PERIODS;
  rotation = computed(() => SCRIM_SCHEDULE.slice(0, jamCycleTurns(this.scrim())));
  matchup = periodMatchup;
  off = offTeam;
  timeLabel = periodTimeLabel;

  private tops = computed(() => scrimTops(this.scrim()));

  topOf(m: Matchup, team: TeamKey): TopColour {
    return topFor(this.tops(), m, team);
  }

  teamName(team: TeamKey): string {
    const s = this.session();
    return s ? scrimTeamName(s, team) : '';
  }

  setFormat(format: ScrimFormat): void {
    const scrim = this.scrim();
    if (!scrim || scrimFormat(scrim) === format) return;
    // A new format starts from its own default length.
    this.sessionService.setScrimFormat(format, DEFAULT_SCRIM_PERIODS[format]);
  }

  setCount(count: number): void {
    const scrim = this.scrim();
    if (!scrim) return;
    this.sessionService.setScrimFormat(scrimFormat(scrim), count);
  }

  setPerTurn(perTurn: number): void {
    this.sessionService.setScrimJamsPerTurn(perTurn);
  }

  setStart(index: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const period = this.scrim()?.periods[index];
    if (!period || !isValidTime(value)) return;
    this.sessionService.setScrimPeriodTiming(index, value, period.minutes ?? 15);
  }

  setMinutes(index: number, event: Event): void {
    const minutes = Math.round(Number((event.target as HTMLInputElement).value));
    const period = this.scrim()?.periods[index];
    if (!period?.start || !(minutes >= 1 && minutes <= 120)) return;
    this.sessionService.setScrimPeriodTiming(index, period.start, minutes);
  }
}
