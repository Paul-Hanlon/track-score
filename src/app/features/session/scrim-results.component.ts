import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { Matchup, TeamKey } from '../../core/models/session.model';
import {
  Standing,
  TopColour,
  computeScrimResults,
  ordinal,
  scrimTeamName,
  scrimTops,
  topFor,
} from '../../core/scrim/scrim';
import { SocialImage, generateScrimSocials } from '../../core/scrim/scrim-socials';
import { ScrimSocialsPanelComponent } from './scrim-socials-panel.component';

@Component({
  selector: 'app-scrim-results',
  imports: [MatIconModule, ScrimSocialsPanelComponent],
  template: `
    @if (results(); as r) {
      <main class="results">
        <section class="hero">
          <span class="kicker"
            >Full time · {{ r.bouts.length }} {{ r.unit
            }}{{ r.bouts.length === 1 ? '' : 's' }}</span
          >
          <h1>Intrascrim results</h1>
        </section>

        <section class="podium" aria-label="Podium">
          @for (s of podium(); track s.team) {
            <div
              class="step"
              [class.step-1]="s.rank === 1"
              [class.step-2]="s.rank === 2"
              data-testid="podium-step"
            >
              <div class="step-name">{{ name(s.team) }}</div>
              <div class="step-points">{{ s.pointsFor }}<span>pts</span></div>
              <div class="step-block">{{ ordinal(s.rank) }}</div>
            </div>
          }
        </section>

        <section class="card">
          <div class="section-head">
            <span class="kicker">Totals</span>
            <h2>Standings</h2>
          </div>
          <table class="standings" data-testid="standings">
            <thead>
              <tr>
                <th></th>
                <th class="left">Team</th>
                <th title="Points scored">For</th>
                <th title="Points conceded">Agst</th>
                <th title="Points difference">+/-</th>
                <th [title]="r.unit === 'jam' ? 'Jams won-lost-tied' : 'Periods won-lost-tied'">
                  W-L-T
                </th>
              </tr>
            </thead>
            <tbody>
              @for (s of r.standings; track s.team) {
                <tr>
                  <td class="rank">{{ ordinal(s.rank) }}</td>
                  <td class="left team">{{ name(s.team) }}</td>
                  <td class="strong">{{ s.pointsFor }}</td>
                  <td>{{ s.pointsAgainst }}</td>
                  <td>{{ s.diff > 0 ? '+' : '' }}{{ s.diff }}</td>
                  <td>{{ s.won }}-{{ s.lost }}-{{ s.tied }}</td>
                </tr>
              }
            </tbody>
          </table>
          <p class="note">Ranked on total points, then points difference, then head-to-head.</p>
        </section>

        <section class="card">
          <div class="section-head">
            <span class="kicker">Head to head</span>
            <h2>Between teams</h2>
          </div>
          <div class="h2h-list">
            @for (h of r.headToHead; track $index) {
              <div class="h2h" data-testid="head-to-head">
                <div class="h2h-line">
                  <span class="h2h-team" [class.lead]="h.leader === h.teams[0]">{{
                    name(h.teams[0])
                  }}</span>
                  <span class="h2h-score">{{ h.points[0] }} – {{ h.points[1] }}</span>
                  <span class="h2h-team right" [class.lead]="h.leader === h.teams[1]">{{
                    name(h.teams[1])
                  }}</span>
                </div>
                <div class="h2h-periods">
                  @if (r.unit === 'jam') {
                    <span>{{ h.bouts.length }} jams</span>
                  } @else {
                    @for (n of h.bouts; track n) {
                      @let p = r.bouts[n - 1];
                      <span
                        >P{{ n }}: {{ p.scores[p.teams.indexOf(h.teams[0])] }}–{{
                          p.scores[p.teams.indexOf(h.teams[1])]
                        }}</span
                      >
                    }
                  }
                </div>
              </div>
            }
          </div>
        </section>

        <section class="card">
          <div class="section-head">
            <span class="kicker">{{ r.unit === 'jam' ? 'Jam by jam' : 'Period by period' }}</span>
            <h2>Every {{ r.unit }}</h2>
          </div>
          <ol class="period-list">
            @for (p of r.bouts; track p.n) {
              <li>
                <span class="pn">{{ r.unit === 'jam' ? 'J' : 'P' }}{{ p.n }}</span>
                <span class="pt" [class.lead]="p.winner === p.teams[0]">
                  <span class="dot" [style.background]="topOf(p, p.teams[0]).hex"></span
                  >{{ name(p.teams[0]) }}
                </span>
                <span class="ps">{{ p.scores[0] }} – {{ p.scores[1] }}</span>
                <span class="pt right" [class.lead]="p.winner === p.teams[1]">
                  {{ name(p.teams[1])
                  }}<span class="dot" [style.background]="topOf(p, p.teams[1]).hex"></span>
                </span>
              </li>
            }
          </ol>
        </section>

        @if (sessionService.isHost()) {
          <div class="actions">
            <button type="button" class="pill" (click)="makeSocials()" [disabled]="busy()">
              <mat-icon>photo_camera</mat-icon>
              {{ busy() ? 'Making images…' : 'Socials' }}
            </button>
            <button type="button" class="pill" (click)="reopen()">
              <mat-icon>undo</mat-icon>
              Back to period {{ lastPeriod() }}
            </button>
          </div>

          @if (socials().length) {
            <app-scrim-socials-panel [images]="socials()" />
          }
        }
      </main>
    }
  `,
  styles: `
    :host {
      flex: 1 1 0;
      min-height: 0;
      overflow-y: auto;
      display: block;
      border-top: var(--stroke) solid var(--color-border-strong);
    }

    .results {
      max-width: 720px;
      margin: 0 auto;
      padding: var(--space-lg) var(--space-md) var(--space-2xl);
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);
    }

    .hero h1 {
      font-family: var(--font-display);
      font-size: clamp(1.75rem, 6vw, 2.5rem);
      margin-top: var(--space-xs);
    }

    .podium {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      align-items: end;
      gap: var(--space-sm);
    }

    .step {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      min-width: 0;
    }

    .step-name {
      font-family: var(--font-display);
      font-weight: 700;
      text-align: center;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .step-points {
      font-family: var(--font-mono);
      font-size: 1.5rem;
      font-weight: 700;
      line-height: 1;

      span {
        font-size: 0.75rem;
        margin-left: 2px;
        opacity: 0.7;
      }
    }

    .step-block {
      width: 100%;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      padding-top: var(--space-sm);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-sm) var(--radius-sm) 0 0;
      box-shadow: var(--shadow-hard);
      font-family: var(--font-display);
      font-weight: 700;
      font-size: 1.25rem;
      background: var(--color-surface-alt);
      height: 56px;
    }

    .step-1 .step-block {
      background: var(--color-accent);
      color: var(--color-accent-ink);
      height: 104px;
    }

    .step-2 .step-block {
      background: var(--color-surface);
      height: 80px;
    }

    .card {
      background: var(--color-surface);
      border: var(--stroke) solid var(--color-border-strong);
      border-radius: var(--radius-card);
      box-shadow: var(--shadow-hard);
      padding: var(--space-lg);
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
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

    .standings {
      width: 100%;
      border-collapse: collapse;
      font-family: var(--font-mono);
      font-size: 0.9375rem;

      th,
      td {
        padding: 8px 4px;
        text-align: center;
        border-bottom: 1px solid var(--color-border);
      }

      th {
        font-size: 0.6875rem;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--color-text-muted);
        font-weight: 500;
      }

      .left {
        text-align: left;
      }

      .team {
        font-family: var(--font-display);
        font-weight: 700;
      }

      .rank {
        font-weight: 700;
        color: var(--color-primary);
      }

      .strong {
        font-weight: 700;
      }

      tbody tr:last-child td {
        border-bottom: none;
      }
    }

    .note {
      font-size: 0.8125rem;
      color: var(--color-text-muted);
      margin: 0;
    }

    .h2h-list {
      display: flex;
      flex-direction: column;
      gap: var(--space-md);
    }

    .h2h {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-bottom: var(--space-md);
      border-bottom: 1px solid var(--color-border);

      &:last-child {
        padding-bottom: 0;
        border-bottom: none;
      }
    }

    .h2h-line {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: var(--space-sm);
    }

    .h2h-team {
      font-family: var(--font-display);
      font-weight: 600;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;

      &.right {
        text-align: right;
      }
    }

    .lead {
      font-weight: 800;
      color: var(--color-primary-dark);
    }

    .h2h-score {
      font-family: var(--font-mono);
      font-size: 1.25rem;
      font-weight: 700;
    }

    .h2h-periods {
      display: flex;
      justify-content: center;
      gap: var(--space-md);
      font-family: var(--font-mono);
      font-size: 0.75rem;
      color: var(--color-text-muted);
    }

    .period-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;

      li {
        display: grid;
        grid-template-columns: 2.5rem 1fr auto 1fr;
        align-items: center;
        gap: var(--space-sm);
        padding: 8px 0;
        border-bottom: 1px solid var(--color-border);

        &:last-child {
          border-bottom: none;
        }
      }
    }

    .pn {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      color: var(--color-text-muted);
    }

    .pt {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      font-family: var(--font-display);
      overflow: hidden;
      white-space: nowrap;

      &.right {
        justify-content: flex-end;
      }
    }

    .ps {
      font-family: var(--font-mono);
      font-weight: 700;
    }

    .dot {
      flex: none;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      border: 1.5px solid var(--color-border-strong);
      background: #fafafa;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: var(--space-sm);
    }
  `,
})
export class ScrimResultsComponent implements OnDestroy {
  sessionService = inject(SessionService);
  ordinal = ordinal;

  results = computed(() => {
    const scrim = this.sessionService.currentSession()?.scrim;
    return scrim ? computeScrimResults(scrim) : null;
  });

  /** Classic podium layout: 2nd, 1st, 3rd. */
  podium = computed<Standing[]>(() => {
    const s = this.results()?.standings ?? [];
    return s.length === 3 ? [s[1], s[0], s[2]] : s;
  });

  lastPeriod = computed(() => this.sessionService.currentSession()?.scrim?.periods.length ?? 0);

  private tops = computed(() => scrimTops(this.sessionService.currentSession()?.scrim));

  topOf(m: Matchup, team: TeamKey): TopColour {
    return topFor(this.tops(), m, team);
  }

  name(team: TeamKey): string {
    const s = this.sessionService.currentSession();
    return s ? scrimTeamName(s, team) : '';
  }

  socials = signal<SocialImage[]>([]);
  busy = signal(false);
  async makeSocials(): Promise<void> {
    const session = this.sessionService.currentSession();
    if (!session) return;
    this.busy.set(true);
    try {
      this.revoke();
      this.socials.set(await generateScrimSocials(session));
    } finally {
      this.busy.set(false);
    }
  }

  ngOnDestroy(): void {
    this.revoke();
  }

  private revoke(): void {
    this.socials().forEach((i) => URL.revokeObjectURL(i.url));
  }

  reopen(): void {
    this.sessionService.setScrimPeriod(this.lastPeriod());
  }
}
