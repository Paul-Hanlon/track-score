import { Component, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { formatClock } from '../../core/scrim/jam-clock';
import { ClockSettingsComponent } from './clock-settings.component';

/**
 * The jam clock everyone sees once a jam timer is appointed, with the jam timer's (and the
 * host's) controls: start, end early, back into the jam, pause and restart the lineup.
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
        @if (crew.canRunClock()) {
          <div class="controls">
            @switch (v.phase) {
              @case ('idle') {
                <button
                  type="button"
                  class="pill pill-accent big"
                  (click)="act('lineup')"
                  [attr.aria-label]="'Start lineup for jam ' + crew.nextJam()"
                >
                  <mat-icon>play_arrow</mat-icon> Start lineup
                </button>
                <button
                  type="button"
                  class="pill"
                  (click)="settingsOpen.set(true)"
                  aria-label="Clock settings"
                >
                  <mat-icon>tune</mat-icon>
                </button>
              }
              @case ('jam') {
                <button type="button" class="pill pill-warn big" (click)="act('end')">
                  <mat-icon>stop</mat-icon> End jam
                </button>
              }
              @default {
                @if (v.canResume) {
                  <button
                    type="button"
                    class="pill"
                    (click)="act('resume')"
                    [attr.aria-label]="'Back into jam ' + crew.jamNumber()"
                  >
                    <mat-icon>undo</mat-icon> Back to jam {{ crew.jamNumber() }}
                  </button>
                }
                @if (v.phase === 'lineup') {
                  <button type="button" class="pill" (click)="act('pause')">
                    <mat-icon>pause</mat-icon> Pause lineup
                  </button>
                } @else {
                  <button
                    type="button"
                    class="pill"
                    (click)="restart(30)"
                    aria-label="Restart lineup from 0:30"
                  >
                    <mat-icon>replay</mat-icon> 0:30
                  </button>
                  <button
                    type="button"
                    class="pill"
                    (click)="restart(10)"
                    aria-label="Restart lineup from 0:10"
                  >
                    <mat-icon>replay_10</mat-icon> 0:10
                  </button>
                }
                <button
                  type="button"
                  class="pill pill-accent"
                  (click)="act('start')"
                  [attr.aria-label]="'Start jam ' + crew.nextJam() + ' now'"
                >
                  <mat-icon>play_arrow</mat-icon> Start now
                </button>
              }
            }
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

  act(type: 'start' | 'lineup' | 'end' | 'resume' | 'pause'): void {
    void this.crew.clockAction({ type });
  }

  restart(seconds: number): void {
    void this.crew.clockAction({ type: 'restart', fromMs: seconds * 1000 });
  }
}
