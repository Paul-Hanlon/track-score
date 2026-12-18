import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { Matchup, TeamKey } from '../../core/models/session.model';
import {
  SCRIM_LETTERS,
  SCRIM_TEAMS,
  offTeam,
  periodTimeLabel,
  scrimFormat,
  scrimTeamName,
  scrimTops,
  topColour,
  topFor,
} from '../../core/scrim/scrim';
import { posterRows, posterTitle, teamBlockColours } from '../../core/scrim/scrim-invite';
import { ScrimSheetComponent } from './scrim-sheet.component';
import { ScrimRunningOrderComponent } from './scrim-running-order.component';
import { ScrimTopsComponent } from './scrim-tops.component';
import { ScrimTeamEditorComponent } from './scrim-team-editor.component';
import { ScrimInviteCardComponent } from './scrim-invite-card.component';

type Sheet = 'order' | 'tops' | TeamKey | null;

/**
 * The scrim lobby as one fixture poster: the three teams, the running order, the tops and a QR
 * code to join. Tapping any part opens its editor in a sheet, so every setting is one tap away.
 */
@Component({
  selector: 'app-scrim-poster',
  imports: [
    MatIconModule,
    ScrimSheetComponent,
    ScrimRunningOrderComponent,
    ScrimTopsComponent,
    ScrimTeamEditorComponent,
    ScrimInviteCardComponent,
  ],
  template: `
    @if (session(); as s) {
      <section class="poster" data-testid="scrim-poster">
        <header class="poster-head">
          <span class="kicker">Intrascrim · 3 teams</span>
          <h2>{{ title() }}</h2>
        </header>

        <div class="teams">
          @for (t of teams; track t; let i = $index) {
            @let col = blockColours()[i];
            <button
              type="button"
              class="team"
              data-testid="poster-team"
              [style.background]="col.hex"
              [style.color]="col.ink"
              (click)="open.set(t)"
              [attr.aria-label]="'Edit ' + teamName(t)"
            >
              <span class="team-letter">Team {{ letters[t] }}</span>
              <span class="team-name">{{ teamName(t) }}</span>
              <span class="team-meta">{{ playerCount(t) }}</span>
              <span class="team-meta">{{ scorerText(t) }}</span>
              <mat-icon class="edit-mark" aria-hidden="true">edit</mat-icon>
            </button>
          }
        </div>

        <article class="panel order" data-testid="poster-order" (click)="open.set('order')">
          <div class="panel-head">
            <span class="kicker">{{ jams() ? 'Jam rotation' : 'Running order' }}</span>
            <button
              type="button"
              class="edit-btn"
              (click)="open.set('order'); $event.stopPropagation()"
            >
              <mat-icon>tune</mat-icon>
              Edit running order
            </button>
          </div>
          <ol class="rows">
            @for (r of rows(); track r.label) {
              <li>
                <span class="row-label">{{ r.label }}</span>
                @if (!jams()) {
                  <span class="row-time">{{ r.time }}</span>
                }
                <span class="row-match">
                  @for (t of matchTeams(r.m); track t; let first = $first) {
                    @if (!first) {
                      <span class="v">v</span>
                    }
                    <span class="team-chip">
                      <span class="dot" [style.background]="topOf(r.m, t)"></span>
                      {{ letters[t] }}
                    </span>
                  }
                </span>
                <span class="row-off" [attr.aria-label]="'Team ' + letters[off(r.m)] + ' scores'">
                  <mat-icon aria-hidden="true">sports</mat-icon>{{ letters[off(r.m)] }}
                </span>
              </li>
            }
          </ol>
          @if (jams()) {
            <p class="times">
              @for (p of s.scrim!.periods; track $index) {
                <span>Period {{ $index + 1 }} · {{ timeLabel(p) }}</span>
              }
            </p>
          }
        </article>

        <button
          type="button"
          class="panel tops"
          data-testid="poster-tops"
          (click)="open.set('tops')"
          aria-label="Edit tops"
        >
          <span class="kicker">Tops</span>
          <span class="swatches">
            @for (c of topList(); track $index) {
              <span class="swatch"
                ><span class="dot big" [style.background]="c.hex"></span>{{ c.name }}</span
              >
            }
          </span>
          <span class="tops-note">{{ topsNote() }}</span>
        </button>

        <app-scrim-invite-card />
      </section>

      @switch (open()) {
        @case ('order') {
          <app-scrim-sheet heading="Running order" (closed)="open.set(null)">
            <app-scrim-running-order />
          </app-scrim-sheet>
        }
        @case ('tops') {
          <app-scrim-sheet heading="Tops" (closed)="open.set(null)">
            <app-scrim-tops />
          </app-scrim-sheet>
        }
      }
      @if (openTeam(); as t) {
        <app-scrim-sheet [heading]="teamName(t)" (closed)="open.set(null)">
          <app-scrim-team-editor [team]="t" />
        </app-scrim-sheet>
      }
    }
  `,
  styleUrl: './scrim-poster.component.scss',
})
export class ScrimPosterComponent {
  private sessionService = inject(SessionService);
  session = this.sessionService.currentSession;

  teams = SCRIM_TEAMS;
  letters = SCRIM_LETTERS;
  off = offTeam;
  timeLabel = periodTimeLabel;
  open = signal<Sheet>(null);

  openTeam = computed(() => {
    const o = this.open();
    return o === 'order' || o === 'tops' ? null : o;
  });

  private scrim = computed(() => this.session()?.scrim ?? null);
  private tops = computed(() => scrimTops(this.scrim()));
  jams = computed(() => {
    const scrim = this.scrim();
    return !!scrim && scrimFormat(scrim) === 'jams';
  });
  title = computed(() => {
    const s = this.session();
    return s ? posterTitle(s) : '';
  });
  rows = computed(() => {
    const s = this.session();
    return s ? posterRows(s) : [];
  });
  blockColours = computed(() => {
    const s = this.session();
    return SCRIM_TEAMS.map((t) => (s ? teamBlockColours(s, t) : { hex: '', ink: '' }));
  });
  topList = computed(() => this.tops().colours.slice(0, this.tops().count).map(topColour));
  topsNote = computed(() => {
    if (this.tops().count === 2) return 'Teams swap between two tops';
    const s = this.session();
    return SCRIM_TEAMS.map(
      (t, i) => `${s ? scrimTeamName(s, t) : ''} ${this.topList()[i]?.name ?? ''}`,
    ).join(' · ');
  });

  matchTeams(m: Matchup): TeamKey[] {
    return m.teams;
  }

  topOf(m: Matchup, team: TeamKey): string {
    return topFor(this.tops(), m, team).hex;
  }

  teamName(team: TeamKey): string {
    const s = this.session();
    return s ? scrimTeamName(s, team) : '';
  }

  playerCount(team: TeamKey): string {
    const n = this.session()?.teams[team]?.players?.length ?? 0;
    return n === 0 ? 'Add players' : `${n} player${n === 1 ? '' : 's'}`;
  }

  scorerText(team: TeamKey): string {
    const s = this.session();
    const scrim = s?.scrim;
    if (!s || !scrim) return '';
    const names = (scrim.keepers[team] ?? []).map(
      (uid) => s.participants[uid]?.displayName ?? 'Unknown',
    );
    return names.length ? `Scorers: ${names.join(', ')}` : 'No scorers yet';
  }
}
