import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatDividerModule } from '@angular/material/divider';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatDividerModule,
  ],
  template: `
    <div class="login-container">
      <mat-card class="login-card">
        <mat-card-header>
          <mat-card-title>Track Score</mat-card-title>
          <mat-card-subtitle>Real-time scorekeeping</mat-card-subtitle>
        </mat-card-header>

        <mat-card-content>
          <button mat-raised-button class="google-btn" (click)="signInWithGoogle()">
            <mat-icon>login</mat-icon>
            Sign in with Google
          </button>

          <mat-divider />

          <p class="or-text">Or join anonymously</p>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Display Name</mat-label>
            <input matInput [(ngModel)]="displayName" placeholder="Enter your name" />
          </mat-form-field>

          <button
            mat-raised-button
            color="primary"
            class="full-width"
            [disabled]="!displayName.trim()"
            (click)="signInAnonymously()"
          >
            Join as Guest
          </button>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: `
    .login-container {
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      padding: 16px;
    }

    .login-card {
      max-width: 400px;
      width: 100%;
    }

    mat-card-content {
      display: flex;
      flex-direction: column;
      gap: 16px;
      padding-top: 16px;
    }

    .google-btn {
      width: 100%;
    }

    .or-text {
      text-align: center;
      color: var(--mat-sys-on-surface-variant);
      margin: 0;
    }

    .full-width {
      width: 100%;
    }
  `,
})
export class LoginComponent {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  displayName = '';

  private get returnUrl(): string {
    return this.route.snapshot.queryParamMap.get('returnUrl') || '/home';
  }

  async signInWithGoogle(): Promise<void> {
    await this.authService.signInWithGoogle();
    this.router.navigateByUrl(this.returnUrl);
  }

  async signInAnonymously(): Promise<void> {
    await this.authService.signInAsAnonymous(this.displayName.trim());
    this.router.navigateByUrl(this.returnUrl);
  }
}
