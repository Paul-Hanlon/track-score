import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { teamLabel } from '../../core/scrim/scrim-invite';
import { PENALTY_STAND_MS, formatClock, penaltyLeft } from '../../core/scrim/jam-clock';

/**
 * The penalty tracker's screen: pick the playing team(s) you're watching, tap a skater to start
 * their penalty, and release them when it reaches 0. Penalty time only runs during jams.
 */
@Component({
  selector: 'app-penalty-box',
  imports: [MatIconModule],
  styleUrl: './penalty-box.component.scss',
  host: { '[class.page]': 'page()' },
  template: `
    @if (session(); as s) {
      @if (box().length) {
        <ol class="in-box" data-testid="penalty-list">
          @for (p of box(); track p.id) {
            <li
              data-testid="penalty"
              [class.stand]="p.left > 0 && p.left <= stand"
              [class.done]="p.left === 0"
            >
              <span class="who">
                <b>{{ p.player }}</b>
                <small>{{ name(p.team) }}</small>
              </span>
              @if (p.left === 0) {
                <button type="button" class="pill pill-accent release" (click)="crew.release(p.id)">
                  <mat-icon>logout</mat-icon> Release
                </button>
              } @else {
                <span class="left">
                  @if (p.paused) {
                    <small>Paused</small>
                  } @else if (p.left <= stand) {
                    <small>Stand</small>
                  }
                  {{ fmt(p.left) }}
                </span>
                <button
                  type="button"
                  class="x"
                  (click)="crew.release(p.id)"
                  [attr.aria-label]="'Cancel ' + p.player"
                >
                  <mat-icon>close</mat-icon>
                </button>
              }
            </li>
          }
        </ol>
      }

      @for (t of shown(); track t) {
        <h3>{{ name(t) }} · tap to start</h3>
        <div class="players">
          @for (pl of s.teams[t]?.players ?? []; track $index) {
            @let label = (pl.number ? '#' + pl.number + ' ' : '') + pl.name;
            <button
              type="button"
              class="player"
              [disabled]="inBox().has(t + label)"
              (click)="crew.startPenalty(t, label)"
            >
              {{ label }}
            </button>
          } @empty {
            <p class="hint">No roster for this team yet.</p>
          }
        </div>
      }

      <!-- In thumb reach: which teams I track, and (no jam timer) the whole-box pause -->
      <div class="dock" [class.with-pause]="!crew.hasJamTimer() && total()">
        <div class="watch" role="group" aria-label="Teams I track">
          @for (t of playing(); track t) {
            <button
              type="button"
              class="chip-btn"
              [class.on]="watching().includes(t)"
              [attr.aria-pressed]="watching().includes(t)"
              (click)="toggle(t)"
            >
              {{ name(t) }}
            </button>
          }
        </div>
        @if (!crew.hasJamTimer() && total()) {
          @if (crew.penaltiesPaused()) {
            <button
              type="button"
              class="pill pill-accent pause"
              (click)="crew.pausePenaltyClocks(false)"
              aria-label="Jam on · resume penalty clocks"
            >
              <mat-icon>play_arrow</mat-icon> Resume
            </button>
          } @else {
            <button
              type="button"
              class="pill pill-ink pause"
              (click)="crew.pausePenaltyClocks(true)"
              aria-label="Jam over · pause penalty clocks"
              title="No jam timer: pause the penalty clocks when a jam ends"
            >
              <mat-icon>pause</mat-icon> Pause
            </button>
          }
        }
      </div>
    }
  `,
})
export class PenaltyBoxComponent {
  crew = inject(CrewService);
  /** The tracker's own page under the scores, rather than a sheet. */
  page = input(false);
  private sessions = inject(SessionService);
  session = this.sessions.currentSession;
  stand = PENALTY_STAND_MS;
  fmt = formatClock;

  /** The two teams on track now. */
  playing = computed<TeamKey[]>(() => {
    const s = this.session();
    if (!s) return [];
    if (s.scrim) return [...(this.sessions.scrimMatchup()?.teams ?? [])];
    return ['team1', 'team2'];
  });

  private chosen = this.crew.penaltyTeams;
  /** Teams I've picked, out of the ones playing (both until I pick). */
  watching = computed(() => {
    const picked = (this.chosen() ?? []).filter((t) => this.playing().includes(t));
    return picked.length ? picked : this.playing();
  });
  shown = computed(() => this.watching());

  box = computed(() => {
    const s = this.session();
    const now = this.crew.now();
    const playing = this.playing();
    const watching = this.watching();
    return (
      Object.entries(s?.penalties ?? {})
        // With one tracker per team, each sees only their own team's skaters. A team that has
        // since come off track stays listed so nobody is left in the box unseen.
        .filter(([, p]) => !playing.includes(p.team) || watching.includes(p.team))
        .map(([id, p]) => ({ id, ...p, left: penaltyLeft(p, s?.clock, now) }))
        .sort((a, b) => a.left - b.left)
    );
  });

  /** Everyone in the box, both teams: pausing is for the whole box. */
  total = computed(() => Object.keys(this.session()?.penalties ?? {}).length);

  inBox = computed(() => new Set(this.box().map((p) => p.team + p.player)));

  name(t: TeamKey): string {
    const s = this.session();
    return s ? teamLabel(s, t) : t;
  }

  toggle(t: TeamKey): void {
    const now = this.watching();
    const next = now.includes(t) ? now.filter((x) => x !== t) : [...now, t];
    this.chosen.set(next.length ? next : null);
  }
}
