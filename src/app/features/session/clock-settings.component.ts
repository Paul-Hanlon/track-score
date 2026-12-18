import { Component, inject, output } from '@angular/core';
import { CrewService } from '../../core/services/crew.service';
import { JAM_MS, LINEUP_MS, PENALTY_MS, formatClock } from '../../core/scrim/jam-clock';
import { SessionService } from '../../core/services/session.service';
import { ScrimSheetComponent } from './scrim-sheet.component';

/** Jam and lineup lengths (and, for the host, penalty length), set before the first whistle. */
@Component({
  selector: 'app-clock-settings',
  imports: [ScrimSheetComponent],
  template: `
    @if (crew.clock(); as c) {
      <app-scrim-sheet heading="Clock settings" (closed)="closed.emit()">
        <div class="settings">
          <label>
            Jam length
            <select #jam (change)="save(+jam.value, c.lineupMs / 1000, c.penaltyMs / 1000)">
              @for (s of jamChoices; track s) {
                <option [value]="s" [selected]="s * 1000 === c.jamMs">
                  {{ fmt(s * 1000) }}{{ s * 1000 === defaults.JAM_MS ? ' (default)' : '' }}
                </option>
              }
            </select>
          </label>
          <label>
            Lineup
            <select #lineup (change)="save(c.jamMs / 1000, +lineup.value, c.penaltyMs / 1000)">
              @for (s of lineupChoices; track s) {
                <option [value]="s" [selected]="s * 1000 === c.lineupMs">
                  {{ fmt(s * 1000) }}{{ s * 1000 === defaults.LINEUP_MS ? ' (default)' : '' }}
                </option>
              }
            </select>
          </label>
          <!-- Penalty length is the host's call, not the jam timer's -->
          @if (sessions.isHost()) {
            <label>
              Penalty
              <select #pen (change)="save(c.jamMs / 1000, c.lineupMs / 1000, +pen.value)">
                @for (s of penaltyChoices; track s) {
                  <option [value]="s" [selected]="s * 1000 === c.penaltyMs">
                    {{ fmt(s * 1000) }}{{ s * 1000 === defaults.PENALTY_MS ? ' (default)' : '' }}
                  </option>
                }
              </select>
            </label>
          }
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
  sessions = inject(SessionService);
  defaults = { JAM_MS, LINEUP_MS, PENALTY_MS };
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
