import { Component, computed, inject } from '@angular/core';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import {
  SCRIM_TEAMS,
  offTeam,
  scoreAt,
  scrimTeamName,
  scrimTops,
  topFor,
} from '../../core/scrim/scrim';

export const TEAM_COLOURS: Record<string, { bg: string; text: string }> = {
  blue: { bg: '#1565c0', text: '#ffffff' },
  black: { bg: '#212121', text: '#ffffff' },
  white: { bg: '#fafafa', text: '#212121' },
};

interface ScoreCell {
  team: TeamKey;
  name: string;
  score: number;
  bg: string;
  ink: string;
  /** Intrascrim: points in the period or jam being played now. */
  now: number | null;
  crewing: boolean;
}

/**
 * One line of every team's score, for officials (jam timer, penalty tracker) whose own
 * controls take the rest of the screen. Intrascrim: all three teams' running totals, the
 * two on track in their tops, the third crewing. Scrim: both teams.
 */
@Component({
  selector: 'app-score-bar',
  template: `
    <div class="bar" data-testid="score-bar">
      @for (c of cells(); track c.team) {
        <div
          class="cell"
          [class.crewing]="c.crewing"
          [style.background]="c.crewing ? null : c.bg"
          [style.color]="c.crewing ? null : c.ink"
          data-testid="score-bar-team"
        >
          <span class="name">{{ c.name }}</span>
          <span class="score" data-testid="score-bar-score">{{ c.score }}</span>
          @if (c.crewing) {
            <span class="tag">Crewing</span>
          } @else if (c.now !== null) {
            <span class="tag">{{ c.now }} now</span>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      flex: 0 0 auto;
    }

    .bar {
      display: flex;
      border-bottom: var(--stroke) solid var(--color-border-strong);
    }

    .cell {
      flex: 1 1 0;
      min-width: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 6px var(--space-xs);
      line-height: 1.1;
    }

    .cell + .cell {
      border-left: var(--stroke) solid var(--color-border-strong);
    }

    .cell.crewing {
      background: var(--color-surface-alt);
      color: var(--color-text-muted);
    }

    .name {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: 0.6875rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .score {
      font-family: var(--font-display);
      font-size: 1.75rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }

    .tag {
      font-family: var(--font-mono);
      font-size: 0.625rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      opacity: 0.85;
    }
  `,
})
export class ScoreBarComponent {
  private sessionService = inject(SessionService);

  cells = computed<ScoreCell[]>(() => {
    const s = this.sessionService.currentSession();
    if (!s) return [];
    const scrim = s.scrim;
    if (scrim) {
      const m = this.sessionService.scrimMatchup();
      const key = this.sessionService.scrimScoreKey();
      const tops = scrimTops(scrim);
      const off = m ? offTeam(m) : null;
      return SCRIM_TEAMS.map((team) => {
        const top = m ? topFor(tops, m, team) : null;
        const playing = !!m && team !== off;
        return {
          team,
          name: scrimTeamName(s, team),
          score: Object.values(scrim.scores ?? {}).reduce((sum, e) => sum + (e?.[team] ?? 0), 0),
          bg: top?.hex ?? '',
          ink: top?.ink ?? '',
          now: playing && key ? scoreAt(scrim, key, team) : null,
          crewing: team === off,
        };
      });
    }
    const keys: TeamKey[] = s.teams.team3 ? ['team1', 'team2', 'team3'] : ['team1', 'team2'];
    return keys.map((team, i) => {
      const t = s.teams[team]!;
      const colour = TEAM_COLOURS[t.color] ?? TEAM_COLOURS['white'];
      return {
        team,
        name: t.name || `Team ${i + 1}`,
        score: t.score,
        bg: colour.bg,
        ink: colour.text,
        now: null,
        crewing: false,
      };
    });
  });
}
