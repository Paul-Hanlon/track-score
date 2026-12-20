import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { formatClock } from '../../core/scrim/jam-clock';
import { periodKey, scrimFormat } from '../../core/scrim/scrim';
import { SessionService } from '../../core/services/session.service';
import { ClockCue, ClockSoundService } from '../../core/services/clock-sound.service';
import { ClockSettingsComponent } from './clock-settings.component';

type Tap = 'start' | 'lineup' | 'end' | 'resume' | 'pause' | 'restart30' | 'restart10';

/**
 * The jam timer's screen, for one thumb (the other hand holds the whistle): a big countdown
 * and one giant button at the bottom that does the next thing, with the rarer taps just above.
 * Keeps the screen awake and buzzes on the 5 second warning and when jam time runs out.
 */
@Component({
  selector: 'app-jam-timer-pad',
  imports: [MatIconModule, ClockSettingsComponent],
  styleUrl: './jam-timer-pad.component.scss',
  host: { '[class.active]': 'crew.amJamTimer()' },
  template: `
    @if (crew.amJamTimer() && crew.view(); as v) {
      <section
        class="pad"
        data-testid="jam-timer-pad"
        [class]="'pad phase-' + v.phase"
        [class.warning]="v.warning"
      >
        <div class="top">
          @if (crew.periods(); as p) {
            <div class="periods">
              <button
                type="button"
                class="mini"
                [disabled]="p.n <= 1"
                (click)="askPeriod(p.n - 1)"
                aria-label="Previous period"
              >
                <mat-icon>chevron_left</mat-icon>
              </button>
              <span>P{{ p.n }}/{{ p.of }}</span>
              <button
                type="button"
                class="mini"
                [disabled]="p.n >= p.of"
                (click)="askPeriod(p.n + 1)"
                aria-label="Next period"
              >
                <mat-icon>chevron_right</mat-icon>
              </button>
              @if (periodTime(); as t) {
                <span class="period-time" [class.over]="t.over" data-testid="period-time">{{
                  t.text
                }}</span>
              }
            </div>
          }
          <div class="tools">
            <button
              type="button"
              class="mini"
              (click)="toggleSound()"
              aria-label="Sound"
              [attr.aria-pressed]="sound.enabled()"
            >
              <mat-icon>{{ sound.enabled() ? 'volume_up' : 'volume_off' }}</mat-icon>
            </button>
            @if (v.phase === 'idle') {
              <button
                type="button"
                class="mini"
                (click)="settingsOpen.set(true)"
                aria-label="Clock settings"
              >
                <mat-icon>tune</mat-icon>
              </button>
            }
          </div>
        </div>

        @if (periodMove(); as m) {
          <!-- Friction: a period change resets the clock, so it takes a second, deliberate tap.
               The jam controls below keep working while this is up. -->
          <div
            class="confirm"
            role="alertdialog"
            aria-labelledby="period-confirm-title"
            data-testid="period-confirm"
          >
            <p id="period-confirm-title">
              <strong>{{ m.back ? 'Back to' : 'On to' }} period {{ m.to }}?</strong>
              {{ m.jam > 1 ? 'Returns to jam ' + m.jam + '.' : 'Starts at jam 1.' }}
              @if (v.phase === 'jam') {
                <em>Jam {{ crew.jamNumber() }} is still running and will be stopped.</em>
              } @else {
                The clock resets.
              }
            </p>
            <div class="confirm-actions">
              <button type="button" (click)="cancelPeriod()">Cancel</button>
              <button type="button" class="yes" (click)="confirmPeriod(m.to)">
                Go to P{{ m.to }}
              </button>
            </div>
          </div>
        }

        @if (crew.undoablePeriodMove(); as u) {
          <div class="undo" role="status" data-testid="period-undo">
            <span>Moved to period {{ u.to }}</span>
            <button type="button" (click)="undoPeriod()"><mat-icon>undo</mat-icon> Undo</button>
          </div>
        }

        <span class="label" data-testid="clock-label">{{ crew.clockLabel() }}</span>
        <strong class="time" data-testid="clock-time">{{
          v.phase === 'idle' ? '–:––' : fmt(v.leftMs)
        }}</strong>

        <div class="secondary">
          @if (v.canResume) {
            <button
              type="button"
              (click)="tap('resume')"
              [attr.aria-label]="'Back into jam ' + crew.jamNumber()"
            >
              <mat-icon>undo</mat-icon> Back to jam {{ crew.jamNumber() }}
            </button>
          }
          @if (v.phase === 'paused') {
            <button type="button" (click)="tap('restart10')" aria-label="Restart lineup from 0:10">
              <mat-icon>replay_10</mat-icon> From 0:10
            </button>
          }
          @if (v.phase === 'lineup' || v.phase === 'paused') {
            <button
              type="button"
              (click)="tap('start')"
              [attr.aria-label]="'Start jam ' + crew.nextJam() + ' now'"
            >
              <mat-icon>play_arrow</mat-icon> Start now
            </button>
          }
        </div>

        @if (nextPeriodReady(); as n) {
          <!-- The period's time is up: the next thing to do is move on (Undo covers a slip). -->
          <button
            type="button"
            class="primary go"
            (click)="startPeriod(n)"
            [attr.aria-label]="'Start period ' + n"
          >
            <mat-icon>skip_next</mat-icon> Start period {{ n }}
          </button>
        } @else {
          @switch (v.phase) {
            @case ('idle') {
              <!-- A period starts with its lineup count; the jam then starts itself -->
              <button
                type="button"
                class="primary go"
                (click)="tap('lineup')"
                [attr.aria-label]="'Start lineup for jam ' + crew.nextJam()"
              >
                <mat-icon>play_arrow</mat-icon> Start lineup
              </button>
            }
            @case ('jam') {
              <button type="button" class="primary stop" (click)="tap('end')">
                <mat-icon>stop</mat-icon> End jam
              </button>
            }
            @case ('lineup') {
              <button type="button" class="primary" (click)="tap('pause')">
                <mat-icon>pause</mat-icon> Pause lineup
              </button>
            }
            @case ('paused') {
              <button
                type="button"
                class="primary"
                (click)="tap('restart30')"
                aria-label="Restart lineup from 0:30"
              >
                <mat-icon>replay</mat-icon> Restart 0:30
              </button>
            }
          }
        }
      </section>

      @if (settingsOpen()) {
        <app-clock-settings (closed)="settingsOpen.set(false)" />
      }
    }
  `,
})
export class JamTimerPadComponent {
  crew = inject(CrewService);
  sound = inject(ClockSoundService);
  private sessions = inject(SessionService);
  settingsOpen = signal(false);
  fmt = formatClock;

  private wakeLock: { release(): Promise<void> } | null = null;
  private onVisible = () => {
    if (document.visibilityState === 'visible') void this.keepAwake();
  };

  /**
   * 'over' once the period's time is up (outside a jam), 'warning' for the lineup's last 5 s,
   * 'ended' for a jam ended by a tap, else the phase.
   */
  private moment = computed(() => {
    const v = this.crew.view();
    if (!v) return null;
    if (this.crew.periodOver() && v.phase !== 'jam') return 'over';
    if (v.warning) return 'warning';
    // Ended by a tap (can still go back) vs. time ran out.
    if (v.phase === 'lineup' && v.canResume) return 'ended';
    return v.phase;
  });

  constructor() {
    let last: string | null = null;
    effect(() => {
      const m = this.moment();
      if (!this.crew.amJamTimer()) return;
      if (m === 'warning' && last !== 'warning') this.cue('warning', [200, 100, 200]);
      // Jam time ran out on its own (not ended by a tap): the clock went straight to lineup.
      if (m === 'lineup' && last === 'jam') this.cue('timeout', [400]);
      if (m === 'over' && last !== 'over' && last !== null) {
        this.cue('periodOver', [300, 100, 300, 100, 600]);
      }
      last = m;
    });
    // Period time is up: hold the lineup so the next jam doesn't start itself. Once per period,
    // so the jam timer can still run another jam if the schedule is loose.
    const held = new Set<number>();
    effect(() => {
      const v = this.crew.view();
      const p = this.crew.periods();
      if (!this.crew.amJamTimer() || !this.crew.periodOver() || !v || !p) return;
      if (v.phase === 'lineup' && !held.has(p.n)) {
        held.add(p.n);
        void this.crew.clockAction({ type: 'pause' });
      }
    });
    effect(() => {
      if (this.crew.amJamTimer()) void this.keepAwake();
    });
    document.addEventListener('visibilitychange', this.onVisible);
    inject(DestroyRef).onDestroy(() => {
      document.removeEventListener('visibilitychange', this.onVisible);
      if (this.pendingTimer) clearTimeout(this.pendingTimer);
      void this.wakeLock?.release().catch(() => undefined);
    });
  }

  /** The period the jam timer asked to move to, waiting for their confirming tap. */
  pendingPeriod = signal<number | null>(null);
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;

  /** What confirming would do: where it lands, and on which jam. */
  periodMove = computed(() => {
    const to = this.pendingPeriod();
    const p = this.crew.periods();
    const s = this.sessions.currentSession();
    if (to === null || !p || !s) return null;
    const ends = s.scrim ? s.scrim.periodEndJams : s.game?.periodEndJams;
    const jams = !!s.scrim && scrimFormat(s.scrim) === 'jams';
    return {
      to,
      back: to < p.n,
      jam: jams ? this.crew.jamNumber() : (ends?.[periodKey(to)] ?? 1),
    };
  });

  /** The period's scheduled time, next to its number: when it starts, time left, or over. */
  periodTime = computed(() => {
    const w = this.crew.periodWindow();
    if (!w) return null;
    const now = this.crew.now();
    if (now < w.start) {
      const d = new Date(w.start);
      const hhmm = `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
      return { text: `starts ${hhmm}`, over: false };
    }
    if (now < w.end) return { text: `${formatClock(w.end - now)} left`, over: false };
    return { text: 'time up', over: true };
  });

  /** With the period's time up and no jam on: the period to move on to (null on the last). */
  nextPeriodReady = computed(() => {
    const v = this.crew.view();
    const p = this.crew.periods();
    if (!v || !p || !this.crew.periodOver() || v.phase === 'jam' || p.n >= p.of) return null;
    return p.n + 1;
  });

  startPeriod(n: number): void {
    this.cancelPeriod();
    this.cue(null, [25, 50, 25]);
    void this.crew.setPeriod(n);
  }

  undoPeriod(): void {
    this.cue(null, [25]);
    void this.crew.undoPeriodMove();
  }

  toggleSound(): void {
    this.sound.toggle();
  }

  askPeriod(n: number): void {
    this.cue(null, [25]);
    this.pendingPeriod.set(n);
    // Left alone, the question goes away again rather than lingering as a trap.
    if (this.pendingTimer) clearTimeout(this.pendingTimer);
    this.pendingTimer = setTimeout(() => this.cancelPeriod(), 8_000);
  }

  cancelPeriod(): void {
    if (this.pendingTimer) clearTimeout(this.pendingTimer);
    this.pendingTimer = null;
    this.pendingPeriod.set(null);
  }

  confirmPeriod(n: number): void {
    this.cancelPeriod();
    this.cue(null, [25, 50, 25]);
    void this.crew.setPeriod(n);
  }

  tap(t: Tap): void {
    this.cue(null, [25]);
    if (t === 'restart30' || t === 'restart10') {
      void this.crew.clockAction({ type: 'restart', fromMs: t === 'restart30' ? 30_000 : 10_000 });
    } else {
      void this.crew.clockAction({ type: t });
    }
  }

  /**
   * A buzz, and a beep when there's a cue to sound. Taps pass no cue: they only buzz, and wake
   * the audio up (browsers allow sound only after a tap) so the clock's own cues can play.
   */
  private cue(cue: ClockCue | null, pattern: number[]): void {
    // Android buzzes; iPhone browsers have no vibration, so this does nothing there.
    navigator.vibrate?.(pattern);
    if (cue) this.sound.play(cue);
    else this.sound.unlock();
  }

  /** Stop the screen going to sleep mid-jam (needs a recent browser; ignored otherwise). */
  private async keepAwake(): Promise<void> {
    const wl = (
      navigator as Navigator & {
        wakeLock?: { request(type: 'screen'): Promise<{ release(): Promise<void> }> };
      }
    ).wakeLock;
    if (!wl || document.visibilityState !== 'visible') return;
    try {
      this.wakeLock = await wl.request('screen');
    } catch {
      // Not allowed right now (e.g. battery saver); the clock still works.
    }
  }
}
