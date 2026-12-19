import { CrewBarComponent } from './crew-bar.component';
import { CrewService } from '../../core/services/crew.service';
import { SessionStatusComponent } from '../../shared/components/session-status.component';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import {
  SCRIM_LETTERS,
  SCRIM_TEAMS,
  periodTimeLabel,
  scrimFormat,
  teamJamCycle,
  jamsPerTurn,
  jamCycleTurns,
  teamRunningOrder,
} from '../../core/scrim/scrim';
import { BrandHeaderComponent } from '../../shared/components/brand-header.component';
import { AuthService } from '../../core/services/auth.service';
import { sessionTeams, teamBlockColours, teamLabel } from '../../core/scrim/scrim-invite';

/**
 * Swipe-through team cards: each team's players and, for an Intrascrim, its running order (who it
 * plays, in which jersey, when it's off scoring), by period or by jam. Shown when someone
 * first joins, and from the scoreboard's Rosters button.
 */
@Component({
  selector: 'app-scrim-rosters',
  imports: [SessionStatusComponent, MatIconModule, BrandHeaderComponent, CrewBarComponent],
  template: `
    <app-brand-header tagline="team rosters">
      <button type="button" class="icon-btn" (click)="leave()" aria-label="Leave">
        <mat-icon>exit_to_app</mat-icon>
      </button>
    </app-brand-header>

    @if (session(); as s) {
      <div class="intro">
        @if (s.scrim; as scrim) {
          <span class="kicker">Intrascrim · 3 teams · {{ scrim.periods.length }} periods</span>
          <p>Swipe to see each team's skaters and when they're on.</p>
        } @else {
          <span class="kicker">Scrim · {{ teams().length }} teams</span>
          <p>Swipe to see each team's skaters.</p>
        }
      </div>

      <div class="slides" #slides (scroll)="onScroll()" data-testid="roster-slides">
        @for (team of teams(); track team) {
          @let players = s.teams[team]?.players ?? [];
          <article
            class="slide"
            data-testid="roster-slide"
            [attr.aria-label]="name(team) + ' roster'"
          >
            <div class="card">
              <header class="card-head">
                <span
                  class="letter"
                  [style.background]="badge(team)?.hex"
                  [style.color]="badge(team)?.ink"
                  >{{ letter(team) }}</span
                >
                <div>
                  <h2>{{ name(team) }}</h2>
                  <span class="count">
                    {{ players.length }} {{ players.length === 1 ? 'skater' : 'skaters' }}
                    @if (iScoreFor(team)) {
                      · you score for this team
                    }
                  </span>
                </div>
              </header>

              <section>
                <h3>Roster</h3>
                <ul class="players" data-testid="roster-players">
                  @for (p of players; track $index) {
                    <li>
                      <span class="num">{{ p.number || '–' }}</span>
                      <span class="pname">{{ p.name }}</span>
                    </li>
                  } @empty {
                    <li class="empty">Players haven't been added yet.</li>
                  }
                </ul>
              </section>

              @if (s.scrim; as scrim) {
                @if (isJams()) {
                  <section>
                    <h3>Jam rotation</h3>
                    <ol class="games cycle" data-testid="team-jam-cycle">
                      @for (g of jamCycle(team); track g.n) {
                        <li [class.off]="!g.playing">
                          <span class="pn">{{ g.label }}</span>

                          @if (g.playing) {
                            <span class="what">
                              <span class="jersey-dot" [style.background]="g.top!.hex"></span>
                              {{ g.top!.name }} v
                              {{ name(g.opponent!) }}
                            </span>
                          } @else {
                            <span class="what"><mat-icon>edit_note</mat-icon> Off · crewing</span>
                          }
                        </li>
                      }
                    </ol>
                    <p class="count">
                      Repeats every {{ cycleTurns() * perTurn() }} jams, right through
                      {{ scrim.periods.length }}
                      {{ scrim.periods.length === 1 ? 'period' : 'periods' }}
                      @if (periodTimes(); as times) {
                        ({{ times }})
                      }
                    </p>
                  </section>
                } @else {
                  <section>
                    <h3>Periods in order</h3>
                    <ol class="games">
                      @for (g of order(team); track g.n) {
                        <li [class.off]="!g.playing" [class.current]="g.n === scrim.currentPeriod">
                          <span class="pn">P{{ g.n }}</span>
                          <span class="time">{{ g.period.start ?? '' }}</span>
                          @if (g.playing) {
                            <span class="what">
                              <span class="jersey-dot" [style.background]="g.top!.hex"></span>
                              {{ g.top!.name }} v
                              {{ name(g.opponent!) }}
                            </span>
                          } @else {
                            <span class="what"><mat-icon>edit_note</mat-icon> Off · crewing</span>
                          }
                        </li>
                      }
                    </ol>
                  </section>
                }
              }
            </div>
          </article>
        }
      </div>

      <nav class="pager">
        <button
          type="button"
          class="pill"
          [disabled]="index() === 0"
          (click)="goTo(index() - 1)"
          aria-label="Previous team"
        >
          <mat-icon>chevron_left</mat-icon>
        </button>
        <div class="dots">
          @for (team of teams(); track team; let i = $index) {
            <button
              type="button"
              class="dot"
              [class.active]="i === index()"
              (click)="goTo(i)"
              [attr.aria-label]="'Show ' + name(team)"
            >
              {{ letter(team) }}
            </button>
          }
        </div>
        <button
          type="button"
          class="pill"
          [disabled]="index() === teams().length - 1"
          (click)="goTo(index() + 1)"
          aria-label="Next team"
        >
          <mat-icon>chevron_right</mat-icon>
        </button>
      </nav>

      <app-crew-bar />
      <div class="cta">
        <button type="button" class="pill pill-primary" (click)="toScoreboard()">
          @if (crew.amJamTimer()) {
            <mat-icon>timer</mat-icon>
            Go to Jam timer
          } @else {
            <mat-icon>scoreboard</mat-icon>
            Go to scoreboard
          }
        </button>
      </div>
    } @else {
      <app-session-status />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100dvh;
      overflow: hidden;
      background: var(--color-bg);
    }

    .icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      border-radius: var(--radius-sm);
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: var(--shadow-hard);
      cursor: pointer;
    }

    .intro {
      padding: var(--space-md) var(--space-md) 0;
      max-width: 560px;
      width: 100%;
      margin: 0 auto;
      box-sizing: border-box;

      p {
        margin: 4px 0 0;
        font-size: 0.875rem;
        color: var(--color-text-secondary);
      }
    }

    .slides {
      flex: 1 1 0;
      min-height: 0;
      display: flex;
      overflow-x: auto;
      overflow-y: hidden;
      scroll-snap-type: x mandatory;
      scrollbar-width: none;
      overscroll-behavior-x: contain;

      &::-webkit-scrollbar {
        display: none;
      }
    }

    .slide {
      flex: 0 0 100%;
      min-width: 0;
      scroll-snap-align: start;
      overflow-y: auto;
      padding: var(--space-md);
      box-sizing: border-box;
    }

    .card {
      max-width: 560px;
      margin: 0 auto;
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);

      h3 {
        font-family: var(--font-mono);
        font-size: 0.6875rem;
        font-weight: 500;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: var(--color-primary);
        margin-bottom: var(--space-sm);
      }
    }

    .card-head {
      display: flex;
      align-items: center;
      gap: var(--space-md);

      h2 {
        font-family: var(--font-display);
        font-size: 1.5rem;
      }
    }

    .letter {
      flex: none;
      width: 48px;
      height: 48px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      border-radius: 50%;
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-accent);
      color: var(--color-accent-ink);
      font-family: var(--font-display);
      font-weight: 800;
      font-size: 1.375rem;
    }

    .count {
      font-size: 0.8125rem;
      color: var(--color-text-muted);
    }

    .games {
      list-style: none;
      margin: 0;
      padding: 0;

      li {
        display: grid;
        grid-template-columns: 2.25rem 3.25rem 1fr;
        align-items: center;
        gap: var(--space-sm);
        padding: 7px var(--space-sm);
        border-radius: var(--radius-sm);
        border-bottom: 1px solid var(--color-border);
        font-family: var(--font-display);
        font-weight: 600;

        &:last-child {
          border-bottom: none;
        }

        &.off {
          color: var(--color-text-muted);
          font-weight: 500;
        }

        &.current {
          background: var(--color-accent);
          color: var(--color-accent-ink);
        }
      }

      .pn,
      .time {
        font-family: var(--font-mono);
        font-size: 0.8125rem;
      }

      .what {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;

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
    }

    .games.cycle li {
      grid-template-columns: 3.75rem 1fr;
    }

    .players {
      list-style: none;
      margin: 0;
      padding: 0;
      columns: 2 130px;
      column-gap: var(--space-lg);

      li {
        display: flex;
        align-items: baseline;
        gap: var(--space-sm);
        padding: 5px 0;
        break-inside: avoid;
      }

      .num {
        flex: none;
        min-width: 2.5rem;
        font-family: var(--font-mono);
        font-weight: 700;
        color: var(--color-primary);
      }

      .pname {
        font-weight: 600;
      }

      .empty {
        color: var(--color-text-muted);
        font-size: 0.875rem;
      }
    }

    .pager {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: var(--space-md);
      padding: var(--space-sm) var(--space-md) 0;
    }

    .dots {
      display: flex;
      gap: var(--space-sm);
    }

    .dot {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      border: var(--stroke) solid var(--color-border-strong);
      background: var(--color-surface);
      font-family: var(--font-display);
      font-weight: 700;
      cursor: pointer;

      &.active {
        background: var(--color-text);
        color: var(--color-accent);
      }
    }

    .cta {
      display: flex;
      justify-content: center;
      padding: var(--space-sm) var(--space-md) calc(var(--space-md) + env(safe-area-inset-bottom));

      .pill {
        width: 100%;
        max-width: 560px;
      }
    }
  `,
})
export class ScrimRostersComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private sessionService = inject(SessionService);
  crew = inject(CrewService);

  session = this.sessionService.currentSession;
  myTeam = this.sessionService.myScrimTeam;
  private authService = inject(AuthService);
  teams = computed(() => {
    const s = this.session();
    return s ? sessionTeams(s) : SCRIM_TEAMS;
  });
  index = signal(0);

  private slides = viewChild<ElementRef<HTMLElement>>('slides');
  private sessionIdParam = '';

  private orders = computed(() => {
    const scrim = this.session()?.scrim;
    const out = {} as Record<TeamKey, ReturnType<typeof teamRunningOrder>>;
    for (const t of SCRIM_TEAMS) out[t] = scrim ? teamRunningOrder(scrim, t) : [];
    return out;
  });

  isJams = computed(() => {
    const scrim = this.session()?.scrim;
    return !!scrim && scrimFormat(scrim) === 'jams';
  });

  jamCycle(team: TeamKey) {
    const scrim = this.session()?.scrim;
    return scrim ? teamJamCycle(scrim, team) : [];
  }

  perTurn = computed(() => jamsPerTurn(this.session()?.scrim));
  cycleTurns = computed(() => jamCycleTurns(this.session()?.scrim));

  periodTimes = computed(() =>
    (this.session()?.scrim?.periods ?? []).map(periodTimeLabel).filter(Boolean).join(', '),
  );

  ngOnInit(): void {
    this.sessionIdParam = this.route.snapshot.paramMap.get('sessionId')!;
    this.sessionService.listenToSession(this.sessionIdParam);
  }

  ngOnDestroy(): void {
    this.sessionService.stopListening();
  }

  order(team: TeamKey) {
    return this.orders()[team];
  }

  name(team: TeamKey): string {
    const s = this.session();
    return s ? teamLabel(s, team) : '';
  }

  /** A for an Intrascrim team, 1 or 2 for a scrim team. */
  letter(team: TeamKey): string {
    return this.session()?.scrim ? SCRIM_LETTERS[team] : String(SCRIM_TEAMS.indexOf(team) + 1);
  }

  /** A scrim team's badge takes its colour; Intrascrim badges keep the accent. */
  badge(team: TeamKey): { hex: string; ink: string } | null {
    const s = this.session();
    return s && !s.scrim ? teamBlockColours(s, team) : null;
  }

  iScoreFor(team: TeamKey): boolean {
    const s = this.session();
    if (s?.scrim) return this.myTeam() === team;
    const uid = this.authService.uid();
    return !!uid && s?.teams[team]?.scoreKeeperUid === uid;
  }

  onScroll(): void {
    const el = this.slides()?.nativeElement;
    if (!el || !el.clientWidth) return;
    this.index.set(Math.round(el.scrollLeft / el.clientWidth));
  }

  goTo(i: number): void {
    const el = this.slides()?.nativeElement;
    if (!el) return;
    const target = Math.max(0, Math.min(this.teams().length - 1, i));
    this.index.set(target);
    el.scrollTo({ left: target * el.clientWidth, behavior: 'smooth' });
  }

  toScoreboard(): void {
    this.router.navigate(['/session', this.sessionIdParam]);
  }

  leave(): void {
    this.router.navigate(['/home']);
  }
}
