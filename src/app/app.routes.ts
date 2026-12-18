import { Routes } from '@angular/router';
import { authGuard, loginGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'home', pathMatch: 'full' },
  {
    path: 'login',
    loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
    canActivate: [loginGuard],
  },
  {
    path: 'home',
    loadComponent: () => import('./features/home/home.component').then((m) => m.HomeComponent),
    canActivate: [authGuard],
  },
  {
    path: 'session/:sessionId/lobby',
    loadComponent: () =>
      import('./features/session/session-lobby.component').then((m) => m.SessionLobbyComponent),
    canActivate: [authGuard],
  },
  {
    path: 'session/:sessionId/teams',
    loadComponent: () =>
      import('./features/session/scrim-rosters.component').then((m) => m.ScrimRostersComponent),
    canActivate: [authGuard],
  },
  {
    path: 'session/:sessionId',
    loadComponent: () =>
      import('./features/session/scoreboard.component').then((m) => m.ScoreboardComponent),
    canActivate: [authGuard],
  },
];
