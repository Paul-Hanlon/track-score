import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { Matchup, ScrimPeriod, TeamKey } from '../../core/models/session.model';
import {
  addMinutes,
  nextOffJam,
  offTeam,
  periodMatchup,
  periodTimeLabel,
  jamKey,
  jamMatchup,
  jamsPerTurn,
  scoreAt,
  scoringPeriodsFor,
  scrimFormat,
  scrimTeamName,
  scrimTops,
  topFor,
  TopColour,
} from '../../core/scrim/scrim';
import { ScoreControlsComponent } from './score-controls.component';
import { ScrimResultsComponent } from './scrim-results.component';
import { ScrimJamBarComponent } from './scrim-jam-bar.component';
import { JamStepComponent } from './jam-step.component';
import { JamClockComponent } from './jam-clock.component';
import { ScoreBarComponent } from './score-bar.component';
import { CrewService } from '../../core/services/crew.service';

@Component({
  selector: 'app-scrim-board',
  styleUrl: './scrim-board-official.scss',
  host: { '[class.official]': 'official()' },
  imports: [
    MatIconModule,
    ScoreControlsComponent,
    ScrimResultsComponent,
    ScrimJamBarComponent,
    JamStepComponent,
    JamClockComponent,
    ScoreBarComponent,
  ],
  template: `
    @if (session(); as s) {
      @if (s.scrim; as scrim) {
        @if (scrim.phase === 'finished') {
          <app-scrim-results />
        } @else {
          @let period = scrim.periods[scrim.currentPeriod - 1];
          @let n = scrim.currentPeriod;
          @let m = sessionService.scrimMatchup()!;
          @let key = sessionService.scrimScoreKey()!;
          @let jam = scrim.currentJam ?? 1;
          @let periodJam = scrim.periodJam ?? 1;

          @if (official()) {
            <!-- Officials: period, jam and clock in one row; the crewing team is in the score bar -->
            <div class="period-bar one-row">
              <div class="period-count" data-testid="scrim-period">
                <span class="period-label">Period</span>
                <strong>{{ n }}</strong>
                <span class="period-of">/ {{ scrim.periods.length }}</span>
              </div>
              @if (!crew.hasJamTimer() || crew.amJamTimer()) {
                <b class="row-jam" data-testid="scrim-jam">Jam {{ isJams() ? jam : periodJam }}</b>
              } @else {
                <app-jam-clock [inline]="true" />
              }
            </div>
          } @else {
            <div class="period-bar">
              <div class="period-count" data-testid="scrim-period">
                <span class="period-label">Period</span>
                <strong>{{ n }}</strong>
                <span class="period-of">/ {{ scrim.periods.length }}</span>
              </div>
              <div class="period-off">
                @if (timeLabel(period); as time) {
                  <span class="period-time" data-testid="scrim-period-time">{{ time }}</span>
                }
                <span class="off-line">
                  <mat-icon>edit_note</mat-icon>
                  <span>
                    <b data-testid="scrim-jam">Jam {{ isJams() ? jam : periodJam }}</b> ·
                    {{ name(offTeam(m)) }} crewing</span
                  >
                </span>
              </div>
              <div class="room-code-tag">{{ s.roomCode }}</div>
            </div>

            <app-jam-clock />
          }

          @if (official()) {
            <app-score-bar />
          } @else {
            @if (myTeam(); as team) {
              @if (sessionService.amScrimScoring()) {
                <div class="duty duty-on" data-testid="scrim-duty">
                  <mat-icon>sports</mat-icon>
                  @if (isJams()) {
                    You're crewing jam {{ jam }}
                  } @else {
                    You're crewing period {{ n }}
                    @if (endTime(period); as end) {
                      · until {{ end }}
                    }
                  }
                </div>
              } @else {
                <div class="duty" data-testid="scrim-duty">
                  <mat-icon>schedule</mat-icon>
                  @if (isJams()) {
                    {{ name(team) }} playing · you crew jam {{ nextJamDuty(jam, team, perTurn()) }}
                  } @else if (nextDuty(); as next) {
                    {{ name(team) }} playing · you crew period {{ next }}
                    @if (scrim.periods[next - 1].start; as start) {
                      at {{ start }}
                    }
                  } @else {
                    {{ name(team) }} playing · crewing duty done
                  }
                </div>
              }
            }

            <div class="scrim-board">
              @for (team of m.teams; track team; let first = $first) {
                @let top = topOf(m, team);
                <div class="team-panel" [style.background]="top.hex" [style.color]="top.ink">
                  <span class="jersey-tag">{{ top.name }}</span>
                  <div class="team-name">{{ name(team) }}</div>
                  <div class="team-score">{{ score(key, team) }}</div>
                  @if (isJams()) {
                    <div class="matchup-total" data-testid="matchup-total">
                      {{ matchupTotal(team, m.teams[first ? 1 : 0]) }} in all
                    </div>
                  }
                  @if (sessionService.amScrimScoring()) {
                    <app-score-controls [team]="team" [scoreKey]="key" />
                  }
                </div>
                @if (first) {
                  <div class="divider"><span class="vs">VS</span></div>
                }
              }
            </div>

            <!-- With a jam timer appointed, jams move on from their pad alone -->
            @if (
              (sessionService.amScrimScoring() || sessionService.isHost()) &&
              !sessionService.hasJamTimer()
            ) {
              @if (isJams()) {
                <app-scrim-jam-bar />
              } @else {
                <app-jam-step
                  [jam]="periodJam"
                  [sub]="'Period ' + n + ' · ' + name(offTeam(m)) + ' crewing'"
                  (step)="sessionService.changePeriodJam($event)"
                />
              }
            }
          }

          <!-- With a jam timer appointed the host keeps only Finish, on the last period -->
          @if (
            sessionService.isHost() && (!sessionService.hasJamTimer() || n >= scrim.periods.length)
          ) {
            <div class="host-bar">
              @if (!sessionService.hasJamTimer()) {
                <button
                  type="button"
                  class="pill"
                  [disabled]="n <= 1"
                  (click)="goTo(n - 1)"
                  aria-label="Previous period"
                >
                  <mat-icon>chevron_left</mat-icon>
                </button>
              }
              @if (n < scrim.periods.length) {
                @let next = scrim.periods[n];
                <button type="button" class="pill pill-primary grow" (click)="goTo(n + 1)">
                  <span class="next-text">
                    <span>Next: period {{ n + 1 }}</span>
                    @if (isJams()) {
                      @if (next.start) {
                        <span class="next-matchup">{{ next.start }}</span>
                      }
                    } @else {
                      @let nm = matchup(next);
                      <span class="next-matchup"
                        >{{ next.start ? next.start + ' · ' : '' }}{{ name(nm.teams[0]) }} v
                        {{ name(nm.teams[1]) }}</span
                      >
                    }
                  </span>
                  <mat-icon>chevron_right</mat-icon>
                </button>
              } @else {
                <button type="button" class="pill pill-accent grow" (click)="finish()">
                  <mat-icon>emoji_events</mat-icon>
                  Finish Intrascrim &amp; show results
                </button>
              }
            </div>
          }
        }
      }
    }
  `,
  styles: `
    :host {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    :host(.official) {
      flex: 0 0 auto;
    }

    .period-bar {
      display: flex;
      align-items: center;
      gap: var(--space-md);
      padding: 5px var(--space-md);
      background: var(--color-text);
      color: var(--color-surface);
      border-top: var(--stroke) solid var(--color-border-strong);
    }

    .period-count {
      display: flex;
      align-items: baseline;
      gap: 6px;
      font-family: var(--font-mono);

      .period-label {
        font-size: 0.6875rem;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: var(--color-accent);
      }

      strong {
        font-size: 1.375rem;
        line-height: 1;
        color: var(--color-accent);
      }

      .period-of {
        font-size: 0.875rem;
        opacity: 0.7;
      }
    }

    .period-off {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-family: var(--font-display);
      font-size: 0.8125rem;
      font-weight: 600;

      .period-time {
        font-family: var(--font-mono);
        font-weight: 700;
        color: var(--color-accent);
        letter-spacing: 0.04em;
      }

      .off-line {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        opacity: 0.85;

        span {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      }

      mat-icon {
        flex: none;
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    .room-code-tag {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.2em;
      color: var(--color-accent);
    }

    .duty {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 8px var(--space-md);
      background: var(--color-surface-alt);
      border-top: var(--stroke) solid var(--color-border-strong);
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 0.875rem;
      text-align: center;
    }

    .duty-on {
      background: var(--color-accent);
      color: var(--color-accent-ink);
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .scrim-board {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      align-items: stretch;
      border-top: var(--stroke) solid var(--color-border-strong);
      overflow: hidden;
    }

    .team-panel {
      flex: 1 1 0;
      min-width: 0;
      min-height: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: clamp(8px, 2vmin, 24px);
      gap: clamp(6px, 2vmin, 16px);
      background: #fafafa;
      color: #212121;
      position: relative;
      overflow: hidden;
    }

    .jersey-tag {
      position: absolute;
      top: 10px;
      left: 10px;
      padding: 2px 10px;
      border-radius: 999px;
      border: 1.5px solid currentColor;
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      letter-spacing: 0.15em;
      text-transform: uppercase;
      opacity: 0.75;
    }

    .team-name {
      font-family: var(--font-display);
      font-size: clamp(0.875rem, 3vmin, 1.5rem);
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.15em;
      text-align: center;
    }

    .matchup-total {
      padding: 2px 10px;
      border-radius: 999px;
      border: 1.5px solid currentColor;
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      letter-spacing: 0.05em;
      opacity: 0.75;
    }

    .team-score {
      font-family: var(--font-mono);
      font-size: clamp(2.5rem, 14vmin, 8rem);
      font-weight: 700;
      line-height: 1;
      letter-spacing: -0.04em;
    }

    .divider {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 0 var(--space-md);
      background: var(--color-text);
      color: var(--color-accent);
      border-left: var(--stroke) solid var(--color-border-strong);
      border-right: var(--stroke) solid var(--color-border-strong);
    }

    .vs {
      font-family: var(--font-display);
      font-size: 1.25rem;
      font-weight: 700;
      letter-spacing: 0.2em;
    }

    .host-bar {
      display: flex;
      gap: var(--space-sm);
      padding: var(--space-sm) var(--space-md) calc(var(--space-sm) + env(safe-area-inset-bottom));
      background: var(--color-surface);
      border-top: var(--stroke) solid var(--color-border-strong);

      .grow {
        flex: 1;
        min-width: 0;
      }
    }

    .next-text {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 0;
      line-height: 1.2;
    }

    .next-matchup {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      font-weight: 500;
      text-transform: none;
      letter-spacing: 0.02em;
      opacity: 0.9;
    }

    @media (orientation: portrait) {
      .scrim-board {
        flex-direction: column;
      }

      .divider {
        padding: 4px;
        border-left: none;
        border-right: none;
        border-top: var(--stroke) solid var(--color-border-strong);
        border-bottom: var(--stroke) solid var(--color-border-strong);
      }
    }
  `,
})
export class ScrimBoardComponent {
  sessionService = inject(SessionService);
  crew = inject(CrewService);
  /** Jam timer and penalty trackers get their own page below: one line of all three scores. */
  official = computed(() => this.crew.amJamTimer() || this.crew.amPenaltyTracker());
  session = this.sessionService.currentSession;
  myTeam = this.sessionService.myScrimTeam;

  offTeam = offTeam;
  timeLabel = periodTimeLabel;
  matchup = periodMatchup;
  nextJamDuty = nextOffJam;

  private tops = computed(() => scrimTops(this.session()?.scrim));

  topOf(m: Matchup, team: TeamKey): TopColour {
    return topFor(this.tops(), m, team);
  }

  perTurn = computed(() => jamsPerTurn(this.session()?.scrim));

  isJams = computed(() => {
    const scrim = this.session()?.scrim;
    return !!scrim && scrimFormat(scrim) === 'jams';
  });

  /** Jams format: everything a team has scored against this opponent so far. */
  matchupTotal(team: TeamKey, opponent: TeamKey): number {
    const scrim = this.session()?.scrim;
    if (!scrim) return 0;
    let total = 0;
    for (let n = 1; n <= (scrim.currentJam ?? 1); n++) {
      const m = jamMatchup(n, this.perTurn());
      if (m.teams.includes(team) && m.teams.includes(opponent)) {
        total += scoreAt(scrim, jamKey(n), team);
      }
    }
    return total;
  }

  /** The next period (from now) in which my team sits out and I keep score. */
  nextDuty = computed(() => {
    const scrim = this.session()?.scrim;
    const team = this.myTeam();
    if (!scrim || !team) return null;
    return scoringPeriodsFor(scrim, team).find((p) => p > scrim.currentPeriod) ?? null;
  });

  endTime(period: ScrimPeriod): string {
    return period.start && period.minutes ? addMinutes(period.start, period.minutes) : '';
  }

  name(team: TeamKey): string {
    const s = this.session();
    return s ? scrimTeamName(s, team) : '';
  }

  score(key: string, team: TeamKey): number {
    const scrim = this.session()?.scrim;
    return scrim ? scoreAt(scrim, key, team) : 0;
  }

  goTo(n: number): void {
    void this.crew.setPeriod(n);
  }

  finish(): void {
    this.sessionService.finishScrim();
  }
}
