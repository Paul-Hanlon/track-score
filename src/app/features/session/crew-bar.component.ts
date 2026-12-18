import { Component, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { CrewService } from '../../core/services/crew.service';
import { SessionService } from '../../core/services/session.service';
import { CrewRole, RoleRequest, TeamKey } from '../../core/models/session.model';
import { sessionTeams, teamLabel } from '../../core/scrim/scrim-invite';
import { ScrimSheetComponent } from './scrim-sheet.component';
import { PenaltyBoxComponent } from './penalty-box.component';

const ROLE_NAMES: Record<CrewRole, string> = {
  scorer: 'Scorer',
  jamTimer: 'Jam timer',
  penalties: 'Penalty tracker',
};

/** Role requests waiting for the host, with approve and decline. Used in the lobby too. */
@Component({
  selector: 'app-role-requests',
  imports: [MatIconModule],
  template: `
    @for (r of crew.requests(); track r.uid) {
      <div class="req" data-testid="role-request">
        <span class="txt"
          ><b>{{ r.name }}</b> offers to be {{ describe(r) }}</span
        >
        <button
          type="button"
          class="pill pill-accent"
          (click)="crew.approve(r.uid)"
          [attr.aria-label]="'Approve ' + r.name"
        >
          <mat-icon>check</mat-icon>
        </button>
        <button
          type="button"
          class="pill"
          (click)="crew.decline(r.uid)"
          [attr.aria-label]="'Decline ' + r.name"
        >
          <mat-icon>close</mat-icon>
        </button>
      </div>
    } @empty {
      <p class="none">No one waiting.</p>
    }
  `,
  styles: `
    .req {
      display: flex;
      align-items: center;
      gap: var(--space-sm);
      padding: var(--space-sm) 0;
      border-bottom: 1px dashed var(--color-border);
    }
    .txt {
      flex: 1;
      min-width: 0;
    }
    .none {
      margin: 0;
      color: var(--color-text-muted);
    }
  `,
})
export class RoleRequestsComponent {
  crew = inject(CrewService);
  private sessions = inject(SessionService);

  describe(r: RoleRequest): string {
    const s = this.sessions.currentSession();
    const role = ROLE_NAMES[r.role].toLowerCase();
    if (r.role !== 'scorer' || !r.team || !s) return role;
    return `${role} for ${r.team === 'all' ? 'all teams' : teamLabel(s, r.team)}`;
  }
}

/**
 * A strip of crew buttons: volunteer for a role, the penalty box for trackers, and waiting
 * volunteers for the host.
 */
@Component({
  selector: 'app-crew-bar',
  imports: [MatIconModule, ScrimSheetComponent, PenaltyBoxComponent, RoleRequestsComponent],
  styleUrl: './crew-bar.component.scss',
  template: `
    @if (session(); as s) {
      <div class="bar">
        @if (sessions.isHost()) {
          @if (crew.requests().length) {
            <button type="button" class="pill pill-accent" (click)="open.set('requests')">
              <mat-icon>front_hand</mat-icon> Volunteers ({{ crew.requests().length }})
            </button>
          }
        } @else {
          @for (r of myRoles(); track r) {
            <span class="chip chip-ink" data-testid="my-role">{{ r }}</span>
          }
          @if (crew.myRequest(); as req) {
            <span class="chip" data-testid="my-request"
              >Offered: {{ roleName(req.role) }} · waiting for host</span
            >
            <button type="button" class="link" (click)="crew.withdraw()">Take back</button>
          } @else {
            <button type="button" class="pill" (click)="open.set('volunteer')">
              <mat-icon>volunteer_activism</mat-icon> Volunteer
            </button>
          }
        }
        @if (
          (crew.amPenaltyTracker() && crew.amJamTimer()) ||
          (sessions.isHost() && !crew.amPenaltyTracker() && penaltyCount() > 0)
        ) {
          <button type="button" class="pill pill-ink" (click)="open.set('box')">
            <mat-icon>timer</mat-icon> Penalty box ({{ penaltyCount() }})
          </button>
        }
      </div>

      @switch (open()) {
        @case ('volunteer') {
          <app-scrim-sheet heading="Volunteer for a role" (closed)="open.set(null)">
            <p class="lead">Pick a job. The host approves it.</p>
            <div class="choices">
              @for (t of teams(); track t) {
                <button type="button" class="choice" (click)="offer('scorer', t)">
                  <mat-icon>edit_note</mat-icon> Score for {{ name(t) }}
                </button>
              }
              @if (!s.scrim) {
                <button type="button" class="choice" (click)="offer('scorer', 'all')">
                  <mat-icon>groups</mat-icon> Score for all teams
                </button>
              }
              <button type="button" class="choice" (click)="offer('jamTimer')">
                <mat-icon>timer</mat-icon> Jam timer
              </button>
              <button type="button" class="choice" (click)="offer('penalties')">
                <mat-icon>gavel</mat-icon> Penalty tracker
              </button>
            </div>
          </app-scrim-sheet>
        }
        @case ('requests') {
          <app-scrim-sheet heading="Volunteers" (closed)="open.set(null)">
            <app-role-requests />
          </app-scrim-sheet>
        }
        @case ('box') {
          <app-scrim-sheet heading="Penalty box" (closed)="open.set(null)">
            <app-penalty-box />
          </app-scrim-sheet>
        }
      }
    }
  `,
})
export class CrewBarComponent {
  crew = inject(CrewService);
  sessions = inject(SessionService);
  session = this.sessions.currentSession;
  open = signal<'volunteer' | 'requests' | 'box' | null>(null);

  teams = computed(() => {
    const s = this.session();
    return s ? sessionTeams(s) : [];
  });

  penaltyCount = computed(() => Object.keys(this.session()?.penalties ?? {}).length);

  /** The jobs I hold now, as chips. */
  myRoles = computed(() => {
    const roles: string[] = [];
    if (this.sessions.myScrimTeam() || this.sessions.myTeams().length) roles.push('Scorer');
    if (this.crew.amJamTimer()) roles.push('Jam timer');
    if (this.crew.amPenaltyTracker()) roles.push('Penalty tracker');
    return roles.length ? roles : ['Spectator'];
  });

  roleName(r: CrewRole): string {
    return ROLE_NAMES[r];
  }

  name(t: TeamKey): string {
    const s = this.session();
    return s ? teamLabel(s, t) : t;
  }

  async offer(role: CrewRole, team?: TeamKey | 'all'): Promise<void> {
    await this.crew.volunteer(role, team);
    this.open.set(null);
  }
}
