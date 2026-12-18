import { Component, computed, inject, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { TeamKey } from '../../core/models/session.model';
import { parsePlayers, SCRIM_LETTERS, SCRIM_TEAMS } from '../../core/scrim/scrim';
import { sessionTeams, teamLabel } from '../../core/scrim/scrim-invite';

/** Host-only roster editor for one team (Intrascrim or scrim): paste or type players, move them to another team, remove them. */
@Component({
  selector: 'app-scrim-roster-editor',
  imports: [MatIconModule],
  template: `
    <div class="roster">
      <span class="label">Players ({{ players().length }})</span>
      @if (players().length) {
        <ul class="list">
          @for (p of players(); track $index; let i = $index) {
            <li>
              <span class="num">{{ p.number || '–' }}</span>
              <span class="name">{{ p.name }}</span>
              @for (o of otherTeams(); track o.key) {
                <button
                  type="button"
                  class="move"
                  (click)="move(i, o.key)"
                  [attr.aria-label]="'Move ' + p.name + ' to ' + o.name"
                  [title]="'Move to ' + o.name"
                >
                  → {{ o.letter }}
                </button>
              }
              <button
                type="button"
                class="remove"
                (click)="remove(i)"
                [attr.aria-label]="'Remove ' + p.name"
              >
                <mat-icon>close</mat-icon>
              </button>
            </li>
          }
        </ul>
      }
      <textarea
        rows="3"
        [value]="draft()"
        (input)="draft.set($any($event.target).value)"
        placeholder="One per line, number first: 12 Jane Smith"
        [attr.aria-label]="'Add players to ' + teamLabel()"
      ></textarea>
      <button type="button" class="pill" [disabled]="!toAdd().length" (click)="add()">
        <mat-icon>person_add</mat-icon>
        Add {{ toAdd().length || '' }} {{ toAdd().length === 1 ? 'player' : 'players' }}
      </button>
    </div>
  `,
  styles: `
    .roster {
      display: flex;
      flex-direction: column;
      gap: var(--space-sm);
    }

    .label {
      font-size: 12px;
      color: var(--color-text-secondary);
    }

    .list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 220px;
      overflow-y: auto;

      li {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: 3px 0;
        border-bottom: 1px solid var(--color-border);
      }
    }

    .num {
      min-width: 2.5rem;
      font-family: var(--font-mono);
      font-weight: 700;
      color: var(--color-primary);
    }

    .name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .move {
      padding: 2px 7px;
      border: 1px solid var(--color-border-strong);
      border-radius: 999px;
      background: none;
      font: inherit;
      font-size: 12px;
      font-weight: 700;
      color: var(--color-primary);
      cursor: pointer;
      white-space: nowrap;
    }

    .remove {
      display: inline-flex;
      padding: 2px;
      border: none;
      background: none;
      color: var(--color-text-muted);
      cursor: pointer;

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    textarea {
      font: inherit;
      font-size: 0.875rem;
      padding: 8px;
      border: 1.5px solid var(--color-border-strong);
      border-radius: var(--radius-sm);
      resize: vertical;
    }
  `,
})
export class ScrimRosterEditorComponent {
  private sessionService = inject(SessionService);

  team = input.required<TeamKey>();
  teamLabel = input('');

  draft = signal('');
  toAdd = computed(() => parsePlayers(this.draft()));
  players = computed(() => this.sessionService.currentSession()?.teams[this.team()]?.players ?? []);

  otherTeams = computed(() => {
    const session = this.sessionService.currentSession();
    if (!session) return [];
    return sessionTeams(session)
      .filter((t) => t !== this.team())
      .map((key) => ({
        key,
        letter: session.scrim ? SCRIM_LETTERS[key] : String(SCRIM_TEAMS.indexOf(key) + 1),
        name: teamLabel(session, key),
      }));
  });

  add(): void {
    const added = this.toAdd();
    if (!added.length) return;
    this.sessionService.setTeamPlayers(this.team(), [...this.players(), ...added]);
    this.draft.set('');
  }

  move(index: number, to: TeamKey): void {
    this.sessionService.movePlayer(this.team(), index, to);
  }

  remove(index: number): void {
    this.sessionService.setTeamPlayers(
      this.team(),
      this.players().filter((_, i) => i !== index),
    );
  }
}
