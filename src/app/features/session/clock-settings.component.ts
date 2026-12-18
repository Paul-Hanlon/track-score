import { Component, inject, output } from '@angular/core';
import { CrewService } from '../../core/services/crew.service';
import { formatClock } from '../../core/scrim/jam-clock';
import { ScrimSheetComponent } from './scrim-sheet.component';

/** Jam, lineup and penalty lengths, set before the first whistle. */
@Component({
  selector: 'app-clock-settings',
  imports: [ScrimSheetComponent],
  template: `
    @if (crew.clock(); as c) {
      <app-scrim-sheet heading="Clock settings" (closed)="closed.emit()">
        <div class="settings">
          <label>
            Jam length
            <select
              #jam
              [value]="c.jamMs / 1000"
              (change)="save(+jam.value, c.lineupMs / 1000, c.penaltyMs / 1000)"
            >
              @for (s of jamChoices; track s) {
                <option [value]="s">{{ fmt(s * 1000) }}</option>
              }
            </select>
          </label>
          <label>
            Lineup
            <select
              #lineup
              [value]="c.lineupMs / 1000"
              (change)="save(c.jamMs / 1000, +lineup.value, c.penaltyMs / 1000)"
            >
              @for (s of lineupChoices; track s) {
                <option [value]="s">{{ fmt(s * 1000) }}</option>
              }
            </select>
          </label>
          <label>
            Penalty
            <select
              #pen
              [value]="c.penaltyMs / 1000"
              (change)="save(c.jamMs / 1000, c.lineupMs / 1000, +pen.value)"
            >
              @for (s of penaltyChoices; track s) {
                <option [value]="s">{{ fmt(s * 1000) }}</option>
              }
            </select>
          </label>
        </div>
      </app-scrim-sheet>
    }
  `,
  styles: `
    .settings {
      display: grid;
      gap: var(--space-md);

      label {
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-weight: 600;
      }

      select {
        min-width: 8rem;
        padding: 8px;
        font: inherit;
        border: var(--stroke) solid var(--color-border-strong);
        border-radius: var(--radius-sm);
      }
    }
  `,
})
export class ClockSettingsComponent {
  crew = inject(CrewService);
  closed = output<void>();
  jamChoices = [60, 90, 120, 150, 180];
  lineupChoices = [15, 20, 30, 45, 60];
  penaltyChoices = [30, 45, 60];
  fmt = formatClock;

  save(jam: number, lineup: number, penalty: number): void {
    void this.crew.clockAction({
      type: 'settings',
      jamMs: jam * 1000,
      lineupMs: lineup * 1000,
      penaltyMs: penalty * 1000,
    });
  }
}
