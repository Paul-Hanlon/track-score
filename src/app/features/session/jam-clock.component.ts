import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { formatClock } from '../../core/scrim/jam-clock';
import { ScrimSheetComponent } from './scrim-sheet.component';

const JAM_CHOICES = [60, 90, 120, 150, 180];
const LINEUP_CHOICES = [15, 20, 30, 45, 60];
const PENALTY_CHOICES = [30, 45, 60];

/**
 * The jam clock everyone sees once a jam timer is appointed, with the jam timer's (and the
 * host's) controls: start, end early, back into the jam, pause and restart the lineup.
 */
@Component({
  selector: 'app-jam-clock',
  imports: [MatIconModule, ScrimSheetComponent],
  styleUrl: './jam-clock.component.scss',
  template: `
    @if (crew.hasJamTimer() && crew.view(); as v) {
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
                <button type="button" class="pill pill-accent big" (click)="act('start')">
                  <mat-icon>play_arrow</mat-icon> Start jam {{ crew.nextJam() }}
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
          @if (crew.amJamTimer() && !sessions.isHost() && crew.periods(); as p) {
            <div class="periods">
              <button
                type="button"
                class="pill"
                [disabled]="p.n <= 1"
                (click)="crew.setPeriod(p.n - 1)"
                aria-label="Previous period"
              >
                <mat-icon>chevron_left</mat-icon>
              </button>
              <span>Period {{ p.n }} / {{ p.of }}</span>
              <button
                type="button"
                class="pill"
                [disabled]="p.n >= p.of"
                (click)="crew.setPeriod(p.n + 1)"
                aria-label="Next period"
              >
                <mat-icon>chevron_right</mat-icon>
              </button>
            </div>
          }
        }
      </section>

      @if (settingsOpen() && crew.clock(); as c) {
        <app-scrim-sheet heading="Clock settings" (closed)="settingsOpen.set(false)">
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
    }
  `,
})
export class JamClockComponent {
  crew = inject(CrewService);
  sessions = inject(SessionService);
  settingsOpen = signal(false);
  jamChoices = JAM_CHOICES;
  lineupChoices = LINEUP_CHOICES;
  penaltyChoices = PENALTY_CHOICES;
  fmt = formatClock;

  label = computed(() => {
    const v = this.crew.view();
    const n = this.crew.jamNumber();
    switch (v?.phase) {
      case 'jam':
        return `Jam ${n}`;
      case 'lineup':
        return v.warning
          ? `Jam ${this.crew.nextJam()} · 5 second warning`
          : `Lineup · jam ${n} over`;
      case 'paused':
        return 'Lineup paused';
      default:
        return `Waiting for jam ${this.crew.nextJam()}`;
    }
  });

  act(type: 'start' | 'end' | 'resume' | 'pause'): void {
    void this.crew.clockAction({ type });
  }

  restart(seconds: number): void {
    void this.crew.clockAction({ type: 'restart', fromMs: seconds * 1000 });
  }

  save(jam: number, lineup: number, penalty: number): void {
    void this.crew.clockAction({
      type: 'settings',
      jamMs: jam * 1000,
      lineupMs: lineup * 1000,
      penaltyMs: penalty * 1000,
    });
  }
}
