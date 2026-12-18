import { Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Previous jam / "Jam done · next jam N" bar: a jam counter for whoever keeps score. */
@Component({
  selector: 'app-jam-step',
  imports: [MatIconModule],
  template: `
    <div class="jam-bar" data-testid="jam-step">
      <button
        type="button"
        class="pill"
        [disabled]="jam() <= 1"
        (click)="step.emit(-1)"
        aria-label="Previous jam"
      >
        <mat-icon>undo</mat-icon>
      </button>
      <button
        type="button"
        class="pill pill-primary grow"
        (click)="step.emit(1)"
        aria-label="Next jam"
      >
        <span class="text">
          <span>Jam done · next jam {{ jam() + 1 }}</span>
          @if (sub()) {
            <span class="sub">{{ sub() }}</span>
          }
        </span>
        <mat-icon>skip_next</mat-icon>
      </button>
    </div>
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
export class JamStepComponent {
  jam = input.required<number>();
  sub = input('');
  step = output<1 | -1>();
}
