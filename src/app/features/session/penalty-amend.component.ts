import { Component, computed, inject, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { DEFAULT_MAX_PENALTIES } from '../../core/scrim/jam-clock';
import { ScrimSheetComponent } from './scrim-sheet.component';

/**
 * Put a skater's penalty record right: change how many they've had, or move one to the skater
 * who should have got it. Changes the record only; nobody goes into or out of the box.
 */
@Component({
  selector: 'app-penalty-amend',
  imports: [MatIconModule, ScrimSheetComponent],
  template: `
    <app-scrim-sheet [heading]="'Amend ' + player()" (closed)="closed.emit()">
      <div class="count">
        <span class="what">Penalties</span>
        <button
          type="button"
          class="step"
          [disabled]="given() === 0"
          (click)="crew.adjustPenalties(team(), player(), -1)"
          aria-label="One penalty fewer"
        >
          <mat-icon>remove</mat-icon>
        </button>
        <strong data-testid="amend-count">{{ given() }}</strong>
        <small>of {{ max() }}</small>
        <button
          type="button"
          class="step"
          (click)="crew.adjustPenalties(team(), player(), 1)"
          aria-label="One penalty more"
        >
          <mat-icon>add</mat-icon>
        </button>
      </div>
      <p class="hint">Changes their record only; it doesn't put anyone in the box.</p>

      <h3>Wrong skater? Move one penalty to</h3>
      <div class="others">
        @for (o of others(); track o.label) {
          <button
            type="button"
            [disabled]="given() === 0"
            (click)="crew.movePenalty(team(), player(), o.label)"
            [attr.aria-label]="'Move one penalty to ' + o.label"
          >
            <span>{{ o.label }}</span>
            <small>{{ o.given }}</small>
          </button>
        } @empty {
          <p class="hint">No one else on this team's roster.</p>
        }
      </div>
    </app-scrim-sheet>
  `,
  styles: `
    .count {
      display: flex;
      align-items: center;
      gap: var(--space-sm);

      .what {
        flex: 1;
        font-weight: 600;
      }

      strong {
        min-width: 2ch;
        font-family: var(--font-mono);
        font-size: 1.75rem;
        text-align: center;
      }
    }

    .step {
      display: grid;
      place-items: center;
      width: 48px;
      height: 48px;
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: 50%;
      background: var(--color-surface);
      cursor: pointer;

      &:disabled {
        opacity: 0.4;
      }
    }

    .hint {
      margin: var(--space-sm) 0 0;
      font-size: 0.8125rem;
      color: var(--color-text-muted);
    }

    h3 {
      margin: var(--space-lg) 0 var(--space-sm);
      font-size: 0.875rem;
    }

    .others {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: var(--space-sm);

      button {
        display: flex;
        justify-content: space-between;
        gap: var(--space-sm);
        padding: 12px 10px;
        font: inherit;
        text-align: left;
        border: var(--stroke) solid var(--color-border-strong);
        border-radius: var(--radius-sm);
        background: var(--color-surface);
        cursor: pointer;

        &:disabled {
          opacity: 0.4;
        }
      }

      small {
        font-family: var(--font-mono);
        color: var(--color-text-muted);
      }
    }
  `,
})
export class PenaltyAmendComponent {
  crew = inject(CrewService);
  private sessions = inject(SessionService);
  team = input.required<TeamKey>();
  player = input.required<string>();
  closed = output<void>();

  given = computed(() => {
    this.sessions.currentSession();
    return this.crew.penaltiesGiven(this.team(), this.player());
  });
  max = computed(() => this.sessions.currentSession()?.maxPenalties ?? DEFAULT_MAX_PENALTIES);

  others = computed(() => {
    const s = this.sessions.currentSession();
    const team = this.team();
    return (s?.teams[team]?.players ?? [])
      .map((pl) => (pl.number ? '#' + pl.number + ' ' : '') + pl.name)
      .filter((label) => label !== this.player())
      .map((label) => ({ label, given: this.crew.penaltiesGiven(team, label) }));
  });
}
