import { inject } from '@angular/core';
import {
  CanActivateFn,
  Router,
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
} from '@angular/router';
import { AuthService } from '../services/auth.service';

/**
 * Pages that need a signed-in user. Waits for Firebase to restore a saved sign-in first, so
 * refreshing the page keeps you signed in (and keeps your host or scorer role) instead of
 * sending you to log in again as a new user.
 */
export const authGuard: CanActivateFn = async (
  route: ActivatedRouteSnapshot,
  state: RouterStateSnapshot,
) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.ready();
  if (authService.isLoggedIn()) {
    return true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url },
  });
};

/** The login page: someone already signed in goes straight on to where they were heading. */
export const loginGuard: CanActivateFn = async (route: ActivatedRouteSnapshot) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  await authService.ready();
  if (!authService.isLoggedIn()) {
    return true;
  }
  return router.parseUrl(route.queryParamMap.get('returnUrl') || '/home');
};
