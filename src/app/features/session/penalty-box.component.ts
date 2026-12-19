import { Component, OnDestroy, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { teamLabel } from '../../core/scrim/scrim-invite';
import { scrimTops, topFor } from '../../core/scrim/scrim';
import { TEAM_COLOURS } from './score-bar.component';
import { PenaltyAmendComponent } from './penalty-amend.component';
import { DEFAULT_MAX_PENALTIES, PENALTY_STAND_MS, formatClock } from '../../core/scrim/jam-clock';

/**
 * The penalty tracker's screen: pick the playing team(s) you're watching, tap a skater to start
 * their penalty, and release them when it reaches 0. Penalty time only runs during jams.
 */
@Component({
  selector: 'app-penalty-box',
  imports: [MatIconModule, PenaltyAmendComponent],
  styleUrls: ['./penalty-box.component.scss', './penalty-timer.scss'],
  host: {
    '[class.page]': 'page()',
    // Tapping anywhere but the timer or its list hides the list again
    '(document:pointerdown)': 'hideQueueUnlessInside($event)',
  },
  template: `
    @if (session(); as s) {
      <!-- Each skater is one box: tap to start their penalty, which then counts down in it -->
      @for (g of groups(); track g.team) {
        <div class="players" role="group" [attr.aria-label]="name(g.team)">
          @for (k of g.skaters; track k.label) {
            @let p = k.penalty;
            <div
              class="skater"
              [attr.data-testid]="p ? 'penalty' : 'skater'"
              [class.in]="!!p"
              [class.stand]="p && p.left <= stand"
              [class.ready]="queue().length > 0"
              [class.holding]="holding() === (p ? p.id : amendKey(g.team, k.label))"
            >
              <!-- Out: tap starts a penalty, hold amends their record.
                   In: tap adds another, hold lets them out early. -->
              <button
                type="button"
                class="tap"
                [attr.aria-label]="k.label"
                [attr.aria-description]="
                  p
                    ? 'Tap to give them the next timer, hold to release early'
                    : 'Tap to give them the next timer, hold to amend their record'
                "
                (click)="tapped(g.team, k.label)"
                (pointerdown)="p ? holdRelease(p.id) : holdAmend(g.team, k.label)"
                (pointerup)="letGo()"
                (pointerleave)="letGo()"
                (pointercancel)="letGo()"
                (contextmenu)="$event.preventDefault()"
              >
                <span class="name">{{ k.label }}</span>
                @if (p) {
                  <span class="left">
                    @if (holding() === p.id) {
                      <small>Releasing…</small>
                    } @else if (p.paused) {
                      <small>Paused</small>
                    } @else if (p.left <= stand) {
                      <small>Stand</small>
                    }
                    <span class="time">
                      {{ fmt(p.left) }}
                      @if ((p.count ?? 1) > 1) {
                        <b class="times" data-testid="penalty-count">×{{ p.count }}</b>
                      }
                    </span>
                  </span>
                }
              </button>
              @if (p) {
                <button
                  type="button"
                  class="x"
                  (click)="crew.cancelPenalty(p.id)"
                  [attr.aria-label]="'Cancel ' + k.label"
                >
                  <mat-icon>close</mat-icon>
                </button>
              }
              <!-- One half-circle per penalty allowed, sitting on the team line; filled for each one given -->
              <span
                [class]="'dots ' + level(k.given)"
                data-testid="penalty-dots"
                [attr.aria-label]="k.given + ' of ' + max() + ' penalties'"
              >
                @for (i of dots(); track i) {
                  <i [class.on]="i < k.given"></i>
                }
              </span>
              <!-- Fills while held: release (in the box) or amend (out) when full -->
              <span class="hold-fill"></span>
              <span class="stripe" [style.background]="colour(g.team)"></span>
            </div>
          } @empty {
            <p class="hint">No roster for this team yet.</p>
          }
        </div>
      }

      @if (amending(); as a) {
        <app-penalty-amend [team]="a.team" [player]="a.player" (closed)="amending.set(null)" />
      }

      <!-- Room to scroll the last skaters clear of the timer button -->
      <div class="timer-room"></div>

      <!-- In thumb reach: which teams I track, and (no jam timer) the whole-box pause -->
      <div class="dock" [class.with-pause]="!crew.hasJamTimer() && total()">
        <!-- The penalty timer: tap as the skater sits, then tap who it was. Taps queue up. -->
        <div class="timer-zone">
          @if (showQueue() && queue().length) {
            <ol class="queue" data-testid="penalty-queue" aria-label="Timers waiting for a skater">
              @for (q of queue(); track q.id; let first = $first) {
                <li [class.next]="first">
                  <span>{{ first ? 'Next' : '' }} {{ fmt(q.left) }}</span>
                  <button
                    type="button"
                    (click)="crew.dropQueued(q.id)"
                    [attr.aria-label]="'Drop timer ' + ($index + 1)"
                  >
                    <mat-icon>close</mat-icon>
                  </button>
                </li>
              }
            </ol>
          } @else if (nudge() && !queue().length) {
            <p class="nudge" role="status">Tap the timer first, then the skater</p>
          }
          <button
            type="button"
            class="timer"
            data-testid="penalty-timer"
            (click)="timerTapped()"
            (pointerdown)="timerDown()"
            (pointerup)="timerUp()"
            (pointerleave)="timerUp()"
            (pointercancel)="timerUp()"
            (contextmenu)="$event.preventDefault()"
            [attr.aria-label]="
              'Start a penalty timer' + (queue().length ? ', ' + queue().length + ' waiting' : '')
            "
          >
            <mat-icon>timer</mat-icon>
            @if (queue().length) {
              <span class="badge" data-testid="queue-count">{{ queue().length }}</span>
            }
          </button>
        </div>
        <div class="watch" role="group" aria-label="Show one team">
          @for (t of playing(); track t) {
            <button
              type="button"
              class="chip-btn"
              [class.on]="filter() === t"
              [attr.aria-pressed]="filter() === t"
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
  /** The team I've filtered to, if it's still on track (null: no filter). */
  filter = computed(() => this.chosen()?.find((t) => this.playing().includes(t)) ?? null);
  /** Teams to show: the filtered one, or both. */
  watching = computed(() => {
    const f = this.filter();
    return f ? [f] : this.playing();
  });
  box = computed(() => {
    const s = this.session();
    const now = this.crew.now();
    return Object.entries(s?.penalties ?? {})
      .filter(([, p]) => !p.queued)
      .map(([id, p]) => ({ id, ...p, left: this.crew.penaltyLeft(p, now) }));
  });

  /** My timers waiting for a skater, oldest (next to assign) first, with time left. */
  queue = computed(() => {
    const now = this.crew.now();
    return this.crew.myQueue().map((q) => ({ ...q, left: this.crew.penaltyLeft(q, now) }));
  });

  /** The list of waiting timers, shown by holding the timer. */
  showQueue = signal(false);
  private timerHold: ReturnType<typeof setTimeout> | null = null;
  private timerHeld = false;

  /** Holding the timer shows the waiting timers (with ✕ to drop one) instead of adding one. */
  timerDown(): void {
    this.timerHeld = false;
    this.timerHold = setTimeout(() => {
      this.timerHold = null;
      this.timerHeld = true;
      navigator.vibrate?.([20]);
      this.showQueue.set(true);
    }, 500);
  }

  hideQueueUnlessInside(e: PointerEvent): void {
    if (!this.showQueue()) return;
    const t = e.target as Element | null;
    if (!t?.closest?.('.timer-zone')) this.showQueue.set(false);
  }

  timerUp(): void {
    if (this.timerHold) clearTimeout(this.timerHold);
    this.timerHold = null;
  }

  timerTapped(): void {
    if (this.timerHeld) {
      this.timerHeld = false;
      return;
    }
    this.showQueue.set(false);
    void this.crew.queuePenalty();
  }

  /** A skater tapped with no timer waiting: show how it works for a moment. */
  nudge = signal(false);
  private nudgeTimer: ReturnType<typeof setTimeout> | null = null;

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
          given: this.crew.penaltiesGiven(team, label),
        })),
      };
    });
  });

  /** The penalty being held down to release, and its timer. */
  holding = signal<string | null>(null);
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  static readonly HOLD_MS = 800;

  /** Set when a hold has done its job (or been held a while), so the click after it is ignored. */
  private swallowClick = false;
  private heldSince = 0;

  /** The skater whose record is open for amending. */
  amending = signal<{ team: TeamKey; player: string } | null>(null);

  amendKey(team: TeamKey, player: string): string {
    return `amend:${team}:${player}`;
  }

  /** Early release only by holding, so a stray tap can't let someone out. */
  holdRelease(id: string): void {
    this.hold(id, () => void this.crew.release(id));
  }

  /** Holding a skater who isn't in the box opens their record to put a mistake right. */
  holdAmend(team: TeamKey, player: string): void {
    this.hold(this.amendKey(team, player), () => this.amending.set({ team, player }));
  }

  private hold(key: string, done: () => void): void {
    this.letGo();
    this.swallowClick = false;
    this.heldSince = Date.now();
    this.holding.set(key);
    this.holdTimer = setTimeout(() => {
      this.holdTimer = null;
      this.holding.set(null);
      this.swallowClick = true;
      navigator.vibrate?.([40]);
      done();
    }, PenaltyBoxComponent.HOLD_MS);
  }

  letGo(): void {
    // A hold given up part-way is not a tap: don't add a penalty for it.
    if (this.holdTimer && Date.now() - this.heldSince > 250) this.swallowClick = true;
    if (this.holdTimer) clearTimeout(this.holdTimer);
    this.holdTimer = null;
    this.holding.set(null);
  }

  tapped(team: TeamKey, label: string): void {
    if (this.swallowClick) {
      this.swallowClick = false;
      return;
    }
    if (this.crew.myQueue().length) {
      void this.crew.assignPenalty(team, label);
      return;
    }
    this.nudge.set(true);
    if (this.nudgeTimer) clearTimeout(this.nudgeTimer);
    this.nudgeTimer = setTimeout(() => this.nudge.set(false), 2500);
  }

  ngOnDestroy(): void {
    this.letGo();
  }

  /** Penalties before fouling out, as the host has set it. */
  max = computed(() => this.session()?.maxPenalties ?? DEFAULT_MAX_PENALTIES);
  dots = computed(() => Array.from({ length: this.max() }, (_, i) => i));

  /**
   * Warning colour for a skater's record, counted back from the limit: two short is yellow,
   * one short orange, at the limit red (5, 6 and 7 when the limit is 7).
   */
  level(given: number): string {
    const max = this.max();
    if (given >= max) return 'red';
    if (given > 0 && given === max - 1) return 'orange';
    if (given > 0 && given === max - 2) return 'yellow';
    return '';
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

  /** Tap a team to show only them; tap them again to show both; tap the other to switch. */
  toggle(t: TeamKey): void {
    this.chosen.set(this.filter() === t ? null : [t]);
  }
}
