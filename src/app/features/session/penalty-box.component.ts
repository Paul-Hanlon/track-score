import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { teamLabel } from '../../core/scrim/scrim-invite';
import { PENALTY_STAND_MS, formatClock, penaltyLeft } from '../../core/scrim/jam-clock';
import { buzz, keepScreenAwake } from '../../shared/device';

/**
 * The penalty tracker's screen: pick the playing team(s) you're watching, tap a skater to start
 * their penalty, and release them when it reaches 0. Penalty time only runs during jams.
 */
@Component({
  selector: 'app-penalty-box',
  imports: [MatIconModule],
  styleUrl: './penalty-box.component.scss',
  host: { '[class.pad]': 'pad()' },
  template: `
    @if (session(); as s) {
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
      @if (pad() && crew.hasJamTimer()) {
        <p class="status" [class.live]="crew.view()?.phase === 'jam'" data-testid="box-status">
          {{
            crew.view()?.phase === 'jam'
              ? crew.clockLabel() + ' · penalty clocks running'
              : 'Between jams · penalty clocks paused'
          }}
        </p>
      }

      <div class="roster">
        @for (t of shown(); track t) {
          <h3>{{ name(t) }} · tap to start</h3>
          <div class="players">
            @for (pl of s.teams[t]?.players ?? []; track $index) {
              @let label = (pl.number ? '#' + pl.number + ' ' : '') + pl.name;
              <button
                type="button"
                class="player"
                [disabled]="inBox().has(t + label)"
                (click)="start(t, label)"
              >
                {{ label }}
              </button>
            } @empty {
              <p class="hint">No roster for this team yet.</p>
            }
          </div>
        }
      </div>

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
                <button type="button" class="pill pill-accent release" (click)="release(p.id)">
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
                  [class.confirm]="confirming() === p.id"
                  (click)="cancel(p.id)"
                  [attr.aria-label]="
                    (confirming() === p.id ? 'Confirm cancel ' : 'Cancel ') + p.player
                  "
                >
                  @if (confirming() === p.id) {
                    Cancel?
                  } @else {
                    <mat-icon>close</mat-icon>
                  }
                </button>
              }
            </li>
          }
        </ol>
      }

      @if (!crew.hasJamTimer()) {
        @if (total()) {
          @if (crew.penaltiesPaused()) {
            <button
              type="button"
              class="pill pill-accent pause"
              (click)="crew.pausePenaltyClocks(false)"
            >
              <mat-icon>play_arrow</mat-icon> Jam on · resume penalty clocks
            </button>
          } @else {
            <button
              type="button"
              class="pill pill-ink pause"
              (click)="crew.pausePenaltyClocks(true)"
            >
              <mat-icon>pause</mat-icon> Jam over · pause penalty clocks
            </button>
          }
        }
        <p class="hint">No jam timer: pause the penalty clocks when a jam ends.</p>
      }
    }
  `,
})
export class PenaltyBoxComponent {
  crew = inject(CrewService);
  /** Full screen for the penalty tracker's thumb, rather than a sheet. */
  pad = input(false);
  confirming = signal<string | null>(null);
  private confirmTimer: ReturnType<typeof setTimeout> | undefined;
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

  constructor() {
    // Buzz when one of my skaters should stand, and again when they can go.
    let last = new Map<string, 'run' | 'stand' | 'done'>();
    effect(() => {
      const now = new Map(
        this.box().map(
          (p) =>
            [p.id, p.left === 0 ? 'done' : p.left <= PENALTY_STAND_MS ? 'stand' : 'run'] as const,
        ),
      );
      if (this.crew.amPenaltyTracker()) {
        const went = (state: string) =>
          [...now].some(([id, st]) => st === state && last.has(id) && last.get(id) !== state);
        if (went('done')) buzz([300, 100, 300, 100, 300]);
        else if (went('stand')) buzz([200]);
      }
      last = now;
    });
    const awake = keepScreenAwake(inject(DestroyRef), () => this.pad());
    effect(() => {
      if (this.pad()) awake();
    });
  }

  start(t: TeamKey, label: string): void {
    buzz([25]);
    void this.crew.startPenalty(t, label);
  }

  release(id: string): void {
    buzz([25]);
    void this.crew.release(id);
  }

  /** Two taps to cancel: one-handed, a slip shouldn't let a skater out early. */
  cancel(id: string): void {
    clearTimeout(this.confirmTimer);
    if (this.confirming() === id) {
      this.confirming.set(null);
      this.release(id);
      return;
    }
    this.confirming.set(id);
    this.confirmTimer = setTimeout(() => this.confirming.set(null), 3000);
  }

  toggle(t: TeamKey): void {
    const now = this.watching();
    const next = now.includes(t) ? now.filter((x) => x !== t) : [...now, t];
    this.chosen.set(next.length ? next : null);
  }
}
