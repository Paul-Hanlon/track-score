import { Component, OnDestroy, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { teamLabel } from '../../core/scrim/scrim-invite';
import { scrimTops, topFor } from '../../core/scrim/scrim';
import { TEAM_COLOURS } from './score-bar.component';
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
      <!-- Each skater is one box: tap to start their penalty, which then counts down in it -->
      @for (g of groups(); track g.team) {
        <h3>{{ name(g.team) }} · tap to start</h3>
        <div class="players">
          @for (k of g.skaters; track k.label) {
            @let p = k.penalty;
            <div
              class="skater"
              [attr.data-testid]="p ? 'penalty' : 'skater'"
              [class.in]="!!p"
              [class.stand]="p && p.left > 0 && p.left <= stand"
              [class.done]="p && p.left === 0"
              [class.holding]="!!p && holding() === p.id"
            >
              <button
                type="button"
                class="tap"
                [disabled]="!!p && p.left > 0"
                [attr.aria-label]="p && p.left === 0 ? 'Release ' + k.label : k.label"
                (click)="tapped(g.team, k.label, p?.id ?? null, $event)"
                (pointerdown)="p && p.left === 0 && hold(p.id)"
                (pointerup)="letGo()"
                (pointerleave)="letGo()"
                (pointercancel)="letGo()"
                (contextmenu)="p && p.left === 0 && $event.preventDefault()"
              >
                <span class="name">{{ k.label }}</span>
                @if (p) {
                  <span class="left">
                    @if (p.left === 0) {
                      <small>{{ holding() === p.id ? 'Keep holding' : 'Hold to release' }}</small>
                    } @else if (p.paused) {
                      <small>Paused</small>
                    } @else if (p.left <= stand) {
                      <small>Stand</small>
                    }
                    {{ fmt(p.left) }}
                  </span>
                }
              </button>
              @if (p && p.left > 0) {
                <button
                  type="button"
                  class="x"
                  (click)="crew.release(p.id)"
                  [attr.aria-label]="'Cancel ' + k.label"
                >
                  <mat-icon>close</mat-icon>
                </button>
              }
              @if (p && p.left === 0) {
                <!-- Fills while held; the skater is released when it's full -->
                <span class="hold-fill"></span>
              }
              <span class="stripe" [style.background]="colour(g.team)"></span>
            </div>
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
export class PenaltyBoxComponent implements OnDestroy {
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
  box = computed(() => {
    const s = this.session();
    const now = this.crew.now();
    return Object.entries(s?.penalties ?? {}).map(([id, p]) => ({
      id,
      ...p,
      left: penaltyLeft(p, s?.clock, now),
    }));
  });

  /** Everyone in the box, both teams: pausing is for the whole box. */
  total = computed(() => Object.keys(this.session()?.penalties ?? {}).length);

  /**
   * The skaters to show, team by team: the teams I watch, plus any team that has come off track
   * with someone still in the box, so nobody is left there unseen. A penalty for a skater no
   * longer on the roster still gets its box.
   */
  groups = computed(() => {
    const s = this.session();
    if (!s) return [];
    const playing = this.playing();
    const watching = this.watching();
    const box = this.box();
    const teams = [...watching];
    for (const p of box)
      if (!playing.includes(p.team) && !teams.includes(p.team)) teams.push(p.team);
    return teams.map((team) => {
      const pens = box.filter((p) => p.team === team);
      const labels = (s.teams[team]?.players ?? []).map(
        (pl) => (pl.number ? '#' + pl.number + ' ' : '') + pl.name,
      );
      for (const p of pens) if (!labels.includes(p.player)) labels.push(p.player);
      return {
        team,
        skaters: labels.map((label) => ({
          label,
          penalty: pens.find((p) => p.player === label) ?? null,
        })),
      };
    });
  });

  /** The penalty being held down to release, and its timer. */
  holding = signal<string | null>(null);
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  static readonly HOLD_MS = 800;

  /** Released only by holding, so a stray tap can't let someone out early. */
  hold(id: string): void {
    this.letGo();
    this.holding.set(id);
    this.holdTimer = setTimeout(() => {
      this.holdTimer = null;
      this.holding.set(null);
      navigator.vibrate?.([40]);
      void this.crew.release(id);
    }, PenaltyBoxComponent.HOLD_MS);
  }

  letGo(): void {
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
    this.holding.set(null);
  }

  tapped(team: TeamKey, label: string, id: string | null, e: MouseEvent): void {
    if (!id) void this.crew.startPenalty(team, label);
    // Keyboard (Enter/Space) has no hold: it releases straight away.
    else if (e.detail === 0) void this.crew.release(id);
  }

  ngOnDestroy(): void {
    this.letGo();
  }

  /** The team's colour now: its top in an intrascrim (grey when off track), else its team colour. */
  colour(t: TeamKey): string {
    const s = this.session();
    if (!s) return '';
    if (s.scrim) {
      const m = this.sessions.scrimMatchup();
      return m?.teams.includes(t) ? topFor(scrimTops(s.scrim), m, t).hex : '#9e9e9e';
    }
    return (TEAM_COLOURS[s.teams[t]?.color ?? ''] ?? TEAM_COLOURS['white']).bg;
  }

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
