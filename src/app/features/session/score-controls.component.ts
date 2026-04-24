import { Component, inject, input, computed } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ScoreService } from '../../core/services/score.service';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';

@Component({
  selector: 'app-score-controls',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <div class="controls">
      <button mat-fab color="warn" [disabled]="scoreIsZero()" (click)="decrement()">
        <mat-icon>remove</mat-icon>
      </button>
      <button mat-fab color="primary" (click)="increment()">
        <mat-icon>add</mat-icon>
      </button>
    </div>
  `,
  styles: `
    .controls {
      display: flex;
      gap: 16px;
      justify-content: center;
      margin-top: 16px;
    }

    .controls button {
      touch-action: manipulation;
    }
  `,
})
export class ScoreControlsComponent {
  private scoreService = inject(ScoreService);
  private sessionService = inject(SessionService);

  team = input.required<TeamKey>();

  scoreIsZero = computed(() => {
    const session = this.sessionService.currentSession();
    const score = session?.teams[this.team()]?.score;
    return score === undefined || score <= 0;
  });

  increment(): void {
    const id = this.sessionService.sessionId();
    if (id) this.scoreService.incrementScore(id, this.team());
  }

  decrement(): void {
    const id = this.sessionService.sessionId();
    if (id) this.scoreService.decrementScore(id, this.team());
  }
}
