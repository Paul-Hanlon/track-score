import { Component, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { formatClock } from '../../core/scrim/jam-clock';
import { ClockSettingsComponent } from './clock-settings.component';

/**
 * The jam clock everyone but the jam timer sees once a jam timer is appointed: a readout only,
 * as the clock runs from the jam timer's pad.
 */
@Component({
  selector: 'app-jam-clock',
  imports: [MatIconModule, ClockSettingsComponent],
  styleUrl: './jam-clock.component.scss',
  host: { '[class.inline]': 'inline()' },
  template: `
    @if (crew.hasJamTimer() && !crew.amJamTimer() && crew.view(); as v) {
      <section
        data-testid="jam-clock"
        [class]="'clock phase-' + v.phase"
        [class.warning]="v.warning"
      >
        <div class="readout">
          <span class="label" data-testid="clock-label">{{ label() }}</span>
          <strong class="time" data-testid="clock-time">{{
            v.phase === 'idle' ? '–:––' : fmt(v.leftMs)
          }}</strong>
        </div>
        <!-- The clock runs from the jam timer's pad only. The host keeps the settings, for the
             penalty length, before the first whistle. -->
        @if (sessions.isHost() && v.phase === 'idle') {
          <div class="controls">
            <button
              type="button"
              class="pill"
              (click)="settingsOpen.set(true)"
              aria-label="Clock settings"
            >
              <mat-icon>tune</mat-icon>
            </button>
          </div>
        }
      </section>

      @if (settingsOpen()) {
        <app-clock-settings (closed)="settingsOpen.set(false)" />
      }
    }
  `,
})
export class JamClockComponent {
  /** Officials: just the readout, sitting in the period bar's row. */
  inline = input(false);
  crew = inject(CrewService);
  sessions = inject(SessionService);
  settingsOpen = signal(false);
  fmt = formatClock;

  label = this.crew.clockLabel;
}
