import { Component, computed, inject } from '@angular/core';
import { SessionService } from '../../core/services/session.service';
import {
  SCRIM_TEAMS,
  TOP_COLOURS,
  scrimTeamName,
  scrimTops,
  topColour,
  withColour,
  withCount,
} from '../../core/scrim/scrim';

/**
 * Lobby: the scrim's top colours. With 2, teams swap between them through the running
 * order; with 3, each team keeps its own top. Only the host can change them.
 */
@Component({
  selector: 'app-scrim-tops',
  template: `
    @let t = tops();
    <section class="card-section" data-testid="scrim-tops">
      <div class="section-head">
        <span class="kicker">Tops</span>
        <h2>
          {{ t.count }} colours ·
          {{ t.count === 3 ? 'each team keeps its own top' : 'teams swap between two' }}
        </h2>
      </div>

      @if (isHost()) {
        <div class="seg" role="radiogroup" aria-label="Number of top colours">
          @for (n of counts; track n) {
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="t.count === n"
              (click)="setCount(n)"
            >
              {{ n }} colours
            </button>
          }
        </div>
      }

      @for (slot of slots(); track slot.label; let i = $index) {
        @let current = colour(t.colours[i]);
        <div class="slot" data-testid="top-slot">
          <span class="slot-label">
            <span class="swatch" [style.background]="current.hex"></span>
            {{ slot.label }} · <b>{{ current.name }}</b>
          </span>
          @if (isHost()) {
            <div class="palette" role="group" [attr.aria-label]="slot.label + ' colour'">
              @for (c of palette; track c.key) {
                <button
                  type="button"
                  class="swatch pick"
                  [style.background]="c.hex"
                  [class.on]="c.key === t.colours[i]"
                  [attr.aria-pressed]="c.key === t.colours[i]"
                  [attr.aria-label]="slot.label + ': ' + c.name"
                  [title]="c.name"
                  (click)="pick(i, c.key)"
                ></button>
              }
            </div>
          }
        </div>
      }

      <p class="hint">
        @if (t.count === 3) {
          Nobody changes tops: the running order shows each team in its own colour.
        } @else {
          The running order shows who wears which top each {{ jams() ? 'jam' : 'period' }}.
        }
      </p>
    </section>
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

    .seg {
      align-self: flex-start;
      display: inline-flex;
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      box-shadow: var(--shadow-hard);
      overflow: hidden;

      button {
        padding: 6px 12px;
        border: none;
        background: var(--color-surface);
        font: inherit;
        font-family: var(--font-display);
        font-weight: 700;
        color: var(--color-text);
        cursor: pointer;
      }

      button[aria-checked='true'] {
        background: var(--color-text);
        color: var(--color-surface);
      }
    }

    .slot {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .slot-label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-family: var(--font-display);
      font-size: 0.9375rem;
    }

    .palette {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .swatch {
      flex: none;
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 1.5px solid var(--color-border-strong);
    }

    .pick {
      width: 30px;
      height: 30px;
      padding: 0;
      cursor: pointer;

      &.on {
        outline: 3px solid var(--color-primary);
        outline-offset: 2px;
      }
    }

    .hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--color-text-muted);
    }
  `,
})
export class ScrimTopsComponent {
  private sessionService = inject(SessionService);
  private session = this.sessionService.currentSession;

  isHost = this.sessionService.isHost;
  counts = [2, 3] as const;
  palette = TOP_COLOURS;
  colour = topColour;

  tops = computed(() => scrimTops(this.session()?.scrim));
  jams = computed(() => this.session()?.scrim?.format === 'jams');

  /** What each colour is for: two tops to swap between, or one per team. */
  slots = computed(() => {
    const s = this.session();
    if (this.tops().count === 2) return [{ label: 'Top 1' }, { label: 'Top 2' }];
    return SCRIM_TEAMS.map((t) => ({ label: s ? scrimTeamName(s, t) : t }));
  });

  setCount(count: 2 | 3): void {
    if (count === this.tops().count) return;
    this.sessionService.setScrimTops(withCount(this.tops(), count));
  }

  pick(slot: number, key: string): void {
    if (this.tops().colours[slot] === key) return;
    this.sessionService.setScrimTops(withColour(this.tops(), slot, key));
  }
}
