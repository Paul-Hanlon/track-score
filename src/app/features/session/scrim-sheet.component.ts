import {
  Component,
  ElementRef,
  HostListener,
  afterNextRender,
  inject,
  input,
  output,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** A panel that slides up from the bottom of the screen over the lobby, for editing one thing. */
@Component({
  selector: 'app-scrim-sheet',
  imports: [MatIconModule],
  template: `
    <div class="backdrop" (click)="closed.emit()"></div>
    <section
      class="sheet"
      role="dialog"
      aria-modal="true"
      [attr.aria-label]="heading()"
      tabindex="-1"
    >
      <header class="sheet-head">
        <h2>{{ heading() }}</h2>
        <button type="button" class="pill pill-ink done" (click)="closed.emit()">
          <mat-icon>check</mat-icon>
          Done
        </button>
      </header>
      <div class="sheet-body">
        <ng-content />
      </div>
    </section>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
      z-index: 100;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }

    .backdrop {
      position: absolute;
      inset: 0;
      background: rgb(11 16 38 / 55%);
      animation: fade 0.2s ease-out;
    }

    .sheet {
      position: relative;
      width: 100%;
      max-width: 640px;
      max-height: 88vh;
      display: flex;
      flex-direction: column;
      background: var(--color-bg);
      border: var(--stroke) solid var(--color-border-strong);
      border-bottom: none;
      border-radius: var(--radius-card) var(--radius-card) 0 0;
      animation: rise 0.25s ease-out;
      outline: none;
    }

    .sheet-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-sm);
      padding: var(--space-md) var(--space-lg);
      border-bottom: var(--stroke) solid var(--color-border-strong);

      h2 {
        margin: 0;
        font-family: var(--font-display);
        font-size: 1.125rem;
      }
    }

    .done {
      padding: 6px 14px;
    }

    .sheet-body {
      overflow-y: auto;
      padding: var(--space-lg);
      padding-bottom: calc(var(--space-xl) + env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      gap: var(--space-lg);
    }

    @keyframes rise {
      from {
        transform: translateY(40%);
        opacity: 0;
      }
    }

    @keyframes fade {
      from {
        opacity: 0;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .sheet,
      .backdrop {
        animation: none;
      }
    }
  `,
})
export class ScrimSheetComponent {
  heading = input.required<string>();
  closed = output<void>();

  constructor() {
    const host = inject(ElementRef<HTMLElement>);
    afterNextRender(() => host.nativeElement.querySelector('.sheet')?.focus());
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.closed.emit();
  }
}
