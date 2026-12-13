import { Component, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import {
  SCRIM_LETTERS,
  SCRIM_TEAMS,
  isValidTime,
  offTeam,
  periodTimeLabel,
  scoringPeriodsFor,
  scrimTeamName,
} from '../../core/scrim/scrim';
import { TeamConfigComponent } from './team-config.component';
import { ScrimRosterEditorComponent } from './scrim-roster-editor.component';

/** Lobby section for a scrim: running order, team names and each team's scorers. */
@Component({
  selector: 'app-scrim-setup',
  imports: [MatIconModule, TeamConfigComponent, ScrimRosterEditorComponent],
  template: `
    @if (session(); as s) {
      @if (s.scrim; as scrim) {
        <section class="card-section schedule" data-testid="scrim-schedule">
          <div class="section-head">
            <span class="kicker">Running order</span>
            <h2>{{ scrim.periods.length }} periods · off team keeps score</h2>
          </div>
          <ol class="schedule-list">
            @for (p of scrim.periods; track $index; let i = $index) {
              <li [class.current]="i + 1 === scrim.currentPeriod">
                <span class="pn">P{{ i + 1 }}</span>
                <span class="match">
                  @for (t of p.teams; track t; let first = $first) {
                    @if (!first) {
                      <span class="v">v</span>
                    }
                    <span class="side">
                      <span class="jersey-dot" [class.black]="p.white !== t"></span
                      >{{ teamName(t) }}
                    </span>
                  }
                </span>
                <span class="scorer">
                  <mat-icon>edit_note</mat-icon>{{ teamName(offTeam(p)) }}
                </span>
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

        <div class="teams-row">
          @for (t of scrimTeams; track t) {
            <article class="team-card" data-testid="scrim-team-card">
              <div class="team-card-head">
                <span class="kicker">Team {{ letters[t] }}</span>
                @if (!s.teams[t]?.name && !cfg.showNameField()) {
                  <button
                    type="button"
                    class="icon-btn"
                    (click)="cfg.showNameField.set(true)"
                    [attr.aria-label]="'Name team ' + letters[t]"
                  >
                    <mat-icon>edit</mat-icon>
                  </button>
                }
              </div>
              <app-team-config #cfg [teamKey]="t" [team]="s.teams[t]!" [showColor]="false" />
              @if (isHost()) {
                <app-scrim-roster-editor [team]="t" [teamLabel]="teamName(t)" />
              }
              <div class="scorers">
                <span class="scorers-label">
                  Scorers · periods {{ scoringPeriods(t).join(' & ') }}
                </span>
                <div class="scorer-chips">
                  @for (uid of scrim.keepers[t]; track uid) {
                    <span class="chip chip-keeper">
                      {{ s.participants[uid]?.displayName ?? 'Unknown' }}
                      <button
                        type="button"
                        class="chip-x"
                        (click)="removeScorer(uid)"
                        aria-label="Remove scorer"
                      >
                        <mat-icon>close</mat-icon>
                      </button>
                    </span>
                  } @empty {
                    <span class="hint">Pick 1–2 people from this team in the roster below.</span>
                  }
                </div>
              </div>
            </article>
          }
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);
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

    .teams-row {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: var(--space-lg);
    }

    .team-card {
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .team-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
    }

    .icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border-radius: var(--radius-sm);
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: var(--shadow-hard);
      cursor: pointer;
    }

    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 10px;
      border-radius: var(--radius-chip);
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-accent);
      color: var(--color-accent-ink);
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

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

    .schedule-list {
      list-style: none;
      margin: 0;
      padding: 0;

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
    }

    .jersey-dot {
      flex: none;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      border: 1.5px solid var(--color-border-strong);
      background: #fafafa;

      &.black {
        background: #212121;
      }
    }

    .scorers {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .scorers-label {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .scorer-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .chip-x {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      margin: 0 -4px 0 2px;
      border: none;
      background: transparent;
      color: inherit;
      cursor: pointer;

      mat-icon {
        font-size: 16px;
        width: 16px;
        height: 16px;
      }
    }

    .hint {
      font-size: 0.8125rem;
      color: var(--color-text-muted);
    }
  `,
})
export class ScrimSetupComponent {
  private sessionService = inject(SessionService);
  session = this.sessionService.currentSession;

  scrimTeams = SCRIM_TEAMS;
  letters = SCRIM_LETTERS;
  offTeam = offTeam;

  teamName(team: TeamKey): string {
    const s = this.session();
    return s ? scrimTeamName(s, team) : '';
  }

  scoringPeriods(team: TeamKey): number[] {
    const scrim = this.session()?.scrim;
    return scrim ? scoringPeriodsFor(scrim, team) : [];
  }

  isHost = this.sessionService.isHost;
  timeLabel = periodTimeLabel;

  setStart(index: number, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    const period = this.session()?.scrim?.periods[index];
    if (!period || !isValidTime(value)) return;
    this.sessionService.setScrimPeriodTiming(index, value, period.minutes ?? 15);
  }

  setMinutes(index: number, event: Event): void {
    const minutes = Math.round(Number((event.target as HTMLInputElement).value));
    const period = this.session()?.scrim?.periods[index];
    if (!period?.start || !(minutes >= 1 && minutes <= 120)) return;
    this.sessionService.setScrimPeriodTiming(index, period.start, minutes);
  }

  removeScorer(uid: string): void {
    this.sessionService.demoteToViewer(uid);
  }
}
