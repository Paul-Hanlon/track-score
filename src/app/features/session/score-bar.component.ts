import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { jamPoints, jamTally, JamBase } from '../../core/scrim/jam-tally';
import { SCRIM_TEAMS, offTeam, scrimTeamName, scrimTops, topFor } from '../../core/scrim/scrim';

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
  /** Points in the current jam; null for the crewing team. */
  jam: number | null;
  crewing: boolean;
}

/**
 * One line of every team's score, for officials (jam timer, penalty trackers) whose own
 * controls take the rest of the screen: the running total, big, with a tiny +N for the jam
 * being played. Teams are told apart by their colours; the crewing team is greyed out.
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
          [attr.aria-label]="
            c.name + ' ' + c.score + (c.crewing ? ', crewing' : ', +' + c.jam + ' this jam')
          "
          [title]="c.name"
          data-testid="score-bar-team"
        >
          <span class="score" data-testid="score-bar-score">{{ c.score }}</span>
          @if (c.jam !== null) {
            <span class="jam" data-testid="score-bar-jam">+{{ c.jam }}</span>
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
      align-items: baseline;
      justify-content: center;
      gap: 4px;
      padding: 4px var(--space-xs);
    }

    .cell + .cell {
      border-left: var(--stroke) solid var(--color-border-strong);
    }

    .cell.crewing {
      background: var(--color-surface-alt);
      color: var(--color-text-muted);
    }

    .score {
      font-family: var(--font-display);
      font-size: 1.75rem;
      font-weight: 800;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }

    .jam {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      font-weight: 700;
      opacity: 0.8;
    }
  `,
})
export class ScoreBarComponent {
  private sessionService = inject(SessionService);

  private tally = computed(() => {
    const s = this.sessionService.currentSession();
    return s ? jamTally(s) : null;
  });

  /**
   * Where each team's points stood when this jam was first seen on this device. Kept per
   * session and jam in sessionStorage, so a refresh mid-jam keeps the count.
   */
  private base = signal<JamBase | null>(null);

  constructor() {
    effect(() => {
      const t = this.tally();
      const sessionId = this.sessionService.sessionId();
      if (!t || t.exact || !sessionId) return;
      if (untracked(this.base)?.id === t.id) return;
      const storeKey = `ts-jambase:${sessionId}:${t.id}`;
      let points = t.points;
      try {
        const saved = sessionStorage.getItem(storeKey);
        if (saved) points = JSON.parse(saved);
        else sessionStorage.setItem(storeKey, JSON.stringify(points));
      } catch {
        // Private mode or storage full: count from now.
      }
      this.base.set({ id: t.id, points });
    });
  }

  private jamPoints(team: TeamKey): number {
    const t = this.tally();
    return t ? jamPoints(t, this.base(), team) : 0;
  }

  cells = computed<ScoreCell[]>(() => {
    const s = this.sessionService.currentSession();
    if (!s) return [];
    const scrim = s.scrim;
    if (scrim) {
      const m = this.sessionService.scrimMatchup();
      const tops = scrimTops(scrim);
      const off = m ? offTeam(m) : null;
      return SCRIM_TEAMS.map((team) => {
        const top = m ? topFor(tops, m, team) : null;
        const crewing = team === off;
        return {
          team,
          name: scrimTeamName(s, team),
          score: Object.values(scrim.scores ?? {}).reduce((sum, e) => sum + (e?.[team] ?? 0), 0),
          bg: top?.hex ?? '',
          ink: top?.ink ?? '',
          jam: crewing ? null : this.jamPoints(team),
          crewing,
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
        jam: this.jamPoints(team),
        crewing: false,
      };
    });
  });
}
