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

const COLOUR_NAMES: Record<string, string> = { blue: 'Blue', black: 'Black', white: 'White' };

/**
 * The scrim lobby (two teams, one scoreboard) as a poster, like the Intrascrim's: the teams as
 * colour blocks to tap and edit, then a QR code to join.
 */
@Component({
  selector: 'app-game-poster',
  imports: [MatIconModule, ScrimSheetComponent, ScrimInviteCardComponent, TeamConfigComponent],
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
              <span class="team-meta">{{ scorerText(t) }}</span>
              <mat-icon class="edit-mark" aria-hidden="true">edit</mat-icon>
            </button>
          }
        </div>

        <p class="poster-hint">
          Tap a team to name it or change its colour. Give each team a scorer in Participants below;
          one person can score both.
        </p>

        <app-scrim-invite-card />
      </section>

      @if (open(); as t) {
        <app-scrim-sheet [heading]="label(t)" (closed)="open.set(null)">
          <div class="sheet-card">
            <app-team-config [teamKey]="t" [team]="s.teams[t]!" [alwaysShowName]="true" />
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

  scorerText(team: TeamKey): string {
    const s = this.session();
    const uid = s?.teams[team]?.scoreKeeperUid;
    if (!s || !uid) return 'No scorer yet';
    return `Scorer: ${s.participants[uid]?.displayName ?? 'Unknown'}`;
  }
}
