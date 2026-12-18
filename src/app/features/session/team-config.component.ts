import { Component, inject, input, signal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { SessionService } from '../../core/services/session.service';
import { Team, TeamKey, TeamColor } from '../../core/models/session.model';

@Component({
  selector: 'app-team-config',
  imports: [FormsModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatButtonToggleModule, MatIconModule],
  template: `
    <div class="team-config">
      @if (alwaysShowName() || showNameField() || team().name) {
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Team Name</mat-label>
          <input
            matInput
            [value]="team().name"
            (change)="onNameChange($event)"
          />
        </mat-form-field>
      }

      @if (showColor()) {
        <div class="color-picker">
          <label>Team Colour</label>
          <mat-button-toggle-group
            [value]="team().color"
            (change)="onColorChange($event.value)"
          >
            <mat-button-toggle value="blue">
              <span class="color-dot" style="background: #1565c0"></span> Blue
            </mat-button-toggle>
            <mat-button-toggle value="black">
              <span class="color-dot" style="background: #212121"></span> Black
            </mat-button-toggle>
            <mat-button-toggle value="white">
              <span class="color-dot" style="background: #fafafa"></span> White
            </mat-button-toggle>
          </mat-button-toggle-group>
        </div>
      }
    </div>
  `,
  styles: `
    .team-config {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .full-width {
      width: 100%;
    }

    .color-picker label {
      display: block;
      margin-bottom: 8px;
      font-size: 12px;
      color: var(--mat-sys-on-surface-variant);
    }

    .color-dot {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      margin-right: 4px;
      vertical-align: middle;
      border: 1px solid #ccc;
    }
  `,
})
export class TeamConfigComponent {
  private sessionService = inject(SessionService);

  teamKey = input.required<TeamKey>();
  team = input.required<Team>();
  /** Scrims hide this: jerseys come from the period schedule. */
  showColor = input(true);
  /** Show the name field even before the team has a name (the lobby's edit sheet). */
  alwaysShowName = input(false);
  showNameField = signal(false);

  onNameChange(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.sessionService.setTeamName(this.teamKey(), value);
  }

  onColorChange(color: TeamColor): void {
    this.sessionService.setTeamColor(this.teamKey(), color);
  }
}
