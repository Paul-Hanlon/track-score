import { Component, computed, inject } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { jamMatchup, jamsPerTurn, offTeam, scrimTeamName } from '../../core/scrim/scrim';

/**
 * Jams format: hand-over to the next jam. Shown to the team scoring this jam and to the host;
 * moving on passes the score controls to the team sitting out the next jam.
 */
@Component({
  selector: 'app-scrim-jam-bar',
  imports: [MatIconModule],
  template: `
    @if (jam(); as j) {
      @let next = upNext();
      <div class="jam-bar">
        <button
          type="button"
          class="pill"
          [disabled]="j <= 1"
          (click)="change(-1)"
          aria-label="Previous jam"
        >
          <mat-icon>undo</mat-icon>
        </button>
        <button
          type="button"
          class="pill pill-primary grow"
          (click)="change(1)"
          aria-label="Next jam"
        >
          <span class="text">
            <span>Jam done · next jam {{ j + 1 }}</span>
            <span class="sub"
              >{{ name(next.teams[0]) }} v {{ name(next.teams[1]) }} ·
              {{ name(nextOff()) }} scores</span
            >
          </span>
          <mat-icon>skip_next</mat-icon>
        </button>
      </div>
    }
  `,
  styles: `
    .jam-bar {
      display: flex;
      gap: var(--space-sm);
      padding: var(--space-sm) var(--space-md);
      background: var(--color-surface-alt);
      border-top: var(--stroke) solid var(--color-border-strong);
    }

    .grow {
      flex: 1;
      min-width: 0;
    }

    .text {
      display: flex;
      flex-direction: column;
      align-items: center;
      min-width: 0;
      line-height: 1.2;
    }

    .sub {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: var(--font-mono);
      font-size: 0.6875rem;
      font-weight: 500;
      text-transform: none;
      letter-spacing: 0.02em;
      opacity: 0.9;
    }
  `,
})
export class ScrimJamBarComponent {
  private sessionService = inject(SessionService);

  jam = computed(() => this.sessionService.currentSession()?.scrim?.currentJam ?? null);
  upNext = computed(() =>
    jamMatchup((this.jam() ?? 0) + 1, jamsPerTurn(this.sessionService.currentSession()?.scrim)),
  );
  nextOff = computed(() => offTeam(this.upNext()));

  name(team: TeamKey): string {
    const s = this.sessionService.currentSession();
    return s ? scrimTeamName(s, team) : '';
  }

  change(delta: 1 | -1): void {
    this.sessionService.changeScrimJam(delta);
  }
}
