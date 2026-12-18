import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import {
  posterTitle,
  sessionTeams,
  teamBlockColours,
  teamLabel,
} from '../../core/scrim/scrim-invite';
import { ScrimSheetComponent } from './scrim-sheet.component';
import { ScrimInviteCardComponent } from './scrim-invite-card.component';
import { TeamConfigComponent } from './team-config.component';
import { ScrimRosterEditorComponent } from './scrim-roster-editor.component';
import { GamePeriodsComponent } from './game-periods.component';
import { periodTimeLabel } from '../../core/scrim/scrim';

const COLOUR_NAMES: Record<string, string> = { blue: 'Blue', black: 'Black', white: 'White' };

/**
 * The scrim lobby (two teams, one scoreboard) as a poster, like the Intrascrim's: the teams as
 * colour blocks to tap and edit, then a QR code to join.
 */
@Component({
  selector: 'app-game-poster',
  imports: [
    MatIconModule,
    ScrimSheetComponent,
    ScrimInviteCardComponent,
    TeamConfigComponent,
    ScrimRosterEditorComponent,
    GamePeriodsComponent,
  ],
  template: `
    @if (session(); as s) {
      <section class="poster" data-testid="game-poster">
        <header class="poster-head">
          <span class="kicker">Scrim · {{ teams().length }} teams</span>
          <h2>{{ title() }}</h2>
        </header>

        <div class="teams" [style.grid-template-columns]="'repeat(' + teams().length + ', 1fr)'">
          @for (t of teams(); track t; let i = $index) {
            @let col = colours()[i];
            <button
              type="button"
              class="team"
              data-testid="poster-team"
              [style.background]="col.hex"
              [style.color]="col.ink"
              (click)="open.set(t)"
              [attr.aria-label]="'Edit ' + label(t)"
            >
              <span class="team-letter">Team {{ i + 1 }} · {{ colourName(t) }}</span>
              <span class="team-name">{{ label(t) }}</span>
              <span class="team-meta">{{ playerCount(t) }}</span>
              <span class="team-meta">{{ scorerText(t) }}</span>
              <mat-icon class="edit-mark" aria-hidden="true">edit</mat-icon>
            </button>
          }
        </div>

        <article class="panel" data-testid="poster-periods" (click)="openPeriods.set(true)">
          <div class="panel-head">
            <span class="kicker">Running order</span>
            <button
              type="button"
              class="edit-btn"
              (click)="openPeriods.set(true); $event.stopPropagation()"
            >
              <mat-icon>tune</mat-icon>
              Edit periods
            </button>
          </div>
          @if (s.game; as g) {
            <ol class="rows">
              @for (p of g.periods; track $index; let i = $index) {
                <li>
                  <span class="row-label">P{{ i + 1 }}</span>
                  <span class="row-time">{{ timeLabel(p) || 'No time set' }}</span>
                </li>
              }
            </ol>
          } @else {
            <p class="poster-hint">No periods yet. Tap Edit periods to add them.</p>
          }
          <span class="tops-note">One running score · Next jam counts each jam</span>
        </article>

        <p class="poster-hint">
          Tap a team to name it, change its colour or add its players. Pick scorers in Participants
          below: anyone who's joined can score, and one person can score both teams.
        </p>

        <app-scrim-invite-card />
      </section>

      @if (openPeriods()) {
        <app-scrim-sheet heading="Running order" (closed)="openPeriods.set(false)">
          <app-game-periods />
        </app-scrim-sheet>
      }

      @if (open(); as t) {
        <app-scrim-sheet [heading]="label(t)" (closed)="open.set(null)">
          <div class="sheet-card">
            <app-team-config [teamKey]="t" [team]="s.teams[t]!" [alwaysShowName]="true" />
          </div>
          <div class="sheet-card" data-testid="scrim-team-card">
            <app-scrim-roster-editor [team]="t" [teamLabel]="label(t)" />
          </div>
        </app-scrim-sheet>
      }
    }
  `,
  styleUrl: './scrim-poster.component.scss',
  styles: `
    .team {
      min-height: 150px;
    }

    .team-name {
      font-size: 1.375rem;
    }

    .rows li {
      grid-template-columns: 3.5rem 1fr;
    }

    .poster-hint {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--color-text-secondary);
    }

    .sheet-card {
      padding: var(--space-lg);
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
    }
  `,
})
export class GamePosterComponent {
  private sessionService = inject(SessionService);
  session = this.sessionService.currentSession;
  open = signal<TeamKey | null>(null);
  openPeriods = signal(false);
  timeLabel = periodTimeLabel;

  teams = computed(() => {
    const s = this.session();
    return s ? sessionTeams(s) : [];
  });
  title = computed(() => {
    const s = this.session();
    return s ? posterTitle(s) : '';
  });
  colours = computed(() => {
    const s = this.session();
    return this.teams().map((t) => (s ? teamBlockColours(s, t) : { hex: '', ink: '' }));
  });

  label(team: TeamKey): string {
    const s = this.session();
    return s ? teamLabel(s, team) : '';
  }

  colourName(team: TeamKey): string {
    return COLOUR_NAMES[this.session()?.teams[team]?.color ?? ''] ?? '';
  }

  playerCount(team: TeamKey): string {
    const n = this.session()?.teams[team]?.players?.length ?? 0;
    return n === 0 ? 'Add players' : `${n} player${n === 1 ? '' : 's'}`;
  }

  scorerText(team: TeamKey): string {
    const s = this.session();
    const uid = s?.teams[team]?.scoreKeeperUid;
    if (!s || !uid) return 'No scorer yet';
    return `Scorer: ${s.participants[uid]?.displayName ?? 'Unknown'}`;
  }
}
