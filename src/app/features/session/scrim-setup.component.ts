import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import {
  SCRIM_LETTERS,
  SCRIM_TEAMS,
  nextOffJam,
  jamsPerTurn,
  scoringPeriodsFor,
  scrimFormat,
  scrimTeamName,
} from '../../core/scrim/scrim';
import { TeamConfigComponent } from './team-config.component';
import { ScrimRosterEditorComponent } from './scrim-roster-editor.component';
import { ScrimRunningOrderComponent } from './scrim-running-order.component';
import { ScrimTopsComponent } from './scrim-tops.component';

/** Lobby section for a scrim: running order, team names, rosters and each team's scorers. */
@Component({
  selector: 'app-scrim-setup',
  imports: [
    MatIconModule,
    TeamConfigComponent,
    ScrimRosterEditorComponent,
    ScrimRunningOrderComponent,
    ScrimTopsComponent,
  ],
  template: `
    @if (session(); as s) {
      @if (s.scrim; as scrim) {
        <app-scrim-running-order />
        <app-scrim-tops />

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
                  @if (isJams()) {
                    @if (perTurn() === 1) {
                      Scorers · every 3rd jam, starting jam {{ firstOffJam(t) }}
                    } @else {
                      Scorers · {{ perTurn() }} jams in a row every {{ 3 * perTurn() }}, starting
                      jam {{ firstOffJam(t) }}
                    }
                  } @else {
                    Scorers · periods {{ scoringPeriods(t).join(', ') }}
                  }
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

  teamName(team: TeamKey): string {
    const s = this.session();
    return s ? scrimTeamName(s, team) : '';
  }

  scoringPeriods(team: TeamKey): number[] {
    const scrim = this.session()?.scrim;
    return scrim ? scoringPeriodsFor(scrim, team) : [];
  }

  isJams = computed(() => {
    const scrim = this.session()?.scrim;
    return !!scrim && scrimFormat(scrim) === 'jams';
  });

  perTurn = computed(() => jamsPerTurn(this.session()?.scrim));

  firstOffJam(team: TeamKey): number {
    return nextOffJam(0, team, this.perTurn());
  }

  isHost = this.sessionService.isHost;

  removeScorer(uid: string): void {
    this.sessionService.demoteToViewer(uid);
  }
}
